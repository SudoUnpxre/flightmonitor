import { clampMonitoringIntervalMinutes } from "@/config/runtime";
import { prisma } from "@/infrastructure/database/prisma";
import { cacheGet, cacheSet } from "@/infrastructure/redis/cache";
import { acquireLock, releaseLock } from "@/infrastructure/redis/lock";
import { enqueueNotification } from "@/infrastructure/queue/queues";
import { logger } from "@/lib/logger";
import { toNumber } from "@/lib/utils";
import { buildDedupeKey, deduplicateOffers } from "@/modules/flights/dedupe";
import { evaluateAlerts, isInCooldown } from "@/modules/monitoring/alerts";
import { calculateDealScore } from "@/modules/pricing/deal-score";
import { ensureCoreProviders } from "@/modules/providers/ensure";
import { executeProvidersInParallel } from "@/providers/_base/executor";
import { getExecutableProviders } from "@/providers/_base/registry";
import type { AlertRuleConfig, FlightSearchRequest } from "@/types/flights";
import {
  AlertType,
  CabinClass,
  NotificationChannel,
  NotificationStatus,
  ProviderRunStatus,
  SearchRunStatus,
} from "@/generated/prisma/client";

function mapCabin(value: string): CabinClass {
  switch (value) {
    case "PREMIUM_ECONOMY":
      return CabinClass.PREMIUM_ECONOMY;
    case "BUSINESS":
      return CabinClass.BUSINESS;
    case "FIRST":
      return CabinClass.FIRST;
    default:
      return CabinClass.ECONOMY;
  }
}

function mapAlertType(
  type:
    | "ANY_DROP"
    | "PRICE_DROP_PERCENTAGE"
    | "PRICE_BELOW_TARGET"
    | "NEW_HISTORICAL_LOW"
    | "PRICE_BELOW_AVERAGE"
    | "DEAL_SCORE_ABOVE",
): AlertType {
  switch (type) {
    case "ANY_DROP":
      return AlertType.ANY_DROP;
    case "PRICE_DROP_PERCENTAGE":
      return AlertType.PRICE_DROP_PERCENTAGE;
    case "PRICE_BELOW_TARGET":
      return AlertType.PRICE_BELOW_TARGET;
    case "NEW_HISTORICAL_LOW":
      return AlertType.NEW_HISTORICAL_LOW;
    case "PRICE_BELOW_AVERAGE":
      return AlertType.PRICE_BELOW_AVERAGE;
    case "DEAL_SCORE_ABOVE":
      return AlertType.DEAL_SCORE_ABOVE;
    default: {
      const _exhaustive: never = type;
      return _exhaustive;
    }
  }
}

export async function runSearchPipeline(
  searchId: string,
  triggeredBy = "manual",
): Promise<{ searchRunId: string; status: SearchRunStatus }> {
  const lockKey = `flight-search:${searchId}`;
  const lockToken = await acquireLock(lockKey, 5 * 60 * 1000);

  if (!lockToken) {
    logger.warn("search_skipped_locked", { searchId });
    throw new Error("Busca já em execução");
  }

  const isLocalLock = lockToken.startsWith("local-");

  const search = await prisma.search.findUnique({
    where: { id: searchId },
    include: { user: true },
  });

  if (!search) {
    if (!isLocalLock) await releaseLock(lockKey, lockToken).catch(() => undefined);
    throw new Error("Busca não encontrada");
  }

  const request: FlightSearchRequest = {
    origin: search.origin,
    destination: search.destination,
    departureDate: search.departureDate.toISOString().slice(0, 10),
    returnDate: search.returnDate?.toISOString().slice(0, 10) ?? null,
    adults: search.adults,
    children: search.children,
    infants: search.infants,
    cabinClass: search.cabinClass,
    directOnly: search.directOnly,
    checkedBaggage: search.checkedBaggage,
    currency: search.currency,
    maxPrice: toNumber(search.maxPrice),
    preferredAirlines: search.preferredAirlines,
    excludedAirlines: search.excludedAirlines,
    flexibleDates: search.flexibleDates,
    maxStops: search.maxStops,
  };

  const cacheKey = `search:${search.searchHash}`;
  const cached = await cacheGet<{ resultsCount: number; lowestPrice?: number | null }>(cacheKey);
  // Cache é informativo para freshness; nunca bloqueia busca manual.
  // Scheduler também continua buscando preço fresco — HIT só acelera telemetria.
  if (cached) {
    logger.info("CACHE HIT", {
      stage: "ORCHESTRATOR",
      searchId,
      cacheKey,
      triggeredBy,
      cachedResults: cached.resultsCount,
    });
  } else {
    logger.info("CACHE MISS", {
      stage: "ORCHESTRATOR",
      searchId,
      cacheKey,
      triggeredBy,
    });
  }

  const searchRun = await prisma.searchRun.create({
    data: {
      searchId,
      status: SearchRunStatus.RUNNING,
      startedAt: new Date(),
      triggeredBy,
    },
  });

  logger.info("START", {
    stage: "ORCHESTRATOR",
    searchId,
    searchRunId: searchRun.id,
    triggeredBy,
    origin: search.origin,
    destination: search.destination,
  });

  try {
    await ensureCoreProviders();
    const providers = getExecutableProviders();
    logger.info("providers_selected", {
      stage: "ORCHESTRATOR",
      searchId,
      searchRunId: searchRun.id,
      providers: providers.map((p) => p.id),
    });
    const dbProviders = await prisma.provider.findMany();
    const providerBySlug = new Map(dbProviders.map((p) => [p.slug, p]));

    const executions = await executeProvidersInParallel(providers, request);
    const allResults = executions.flatMap((e) => e.results);
    logger.info("normalize_start", {
      stage: "NORMALIZER",
      searchId,
      searchRunId: searchRun.id,
      rawResults: allResults.length,
    });
    const groups = deduplicateOffers(allResults);
    logger.info("dedupe_done", {
      stage: "NORMALIZER",
      searchId,
      searchRunId: searchRun.id,
      groups: groups.length,
      rawResults: allResults.length,
    });

    let providersOk = 0;
    let providersFailed = 0;

    for (const exec of executions) {
      const dbProvider = providerBySlug.get(exec.providerId);
      if (!dbProvider) continue;

      let status: ProviderRunStatus = ProviderRunStatus.FAILED;
      if (exec.status === "SUCCESS") {
        status = ProviderRunStatus.SUCCESS;
        providersOk += 1;
      } else if (exec.status === "TIMEOUT") {
        status = ProviderRunStatus.TIMEOUT;
        providersFailed += 1;
      } else if (exec.status === "SKIPPED") {
        status = ProviderRunStatus.SKIPPED;
      } else {
        providersFailed += 1;
      }

      await prisma.providerRun.create({
        data: {
          searchId,
          searchRunId: searchRun.id,
          providerId: dbProvider.id,
          status,
          startedAt: searchRun.startedAt,
          finishedAt: new Date(),
          durationMs: exec.durationMs,
          resultsCount: exec.results.length,
          errorMessage: exec.errorMessage,
        },
      });
    }

    const previousLowest = toNumber(search.currentLowestPrice);
    const historicalLowest = toNumber(search.historicalLowestPrice);
    const averagePrice = toNumber(search.averagePrice);

    let lowestPrice: number | null = null;
    let bestDealScore: number | null = null;
    let bestProviderSlug: string | null = null;

    for (const group of groups) {
      const cashOffers = group.offers.filter(
        (o) => o.priceType === "CASH" && o.totalPrice != null,
      );
      if (cashOffers.length === 0) continue;

      const anchor = group.bestOffer;
      const dedupeKey = group.dedupeKey || buildDedupeKey(anchor);
      const flight = await prisma.flight.upsert({
        where: {
          searchId_dedupeKey: { searchId, dedupeKey },
        },
        create: {
          searchId,
          dedupeKey,
          airline: anchor.airline,
          flightNumber: anchor.flightNumber,
          origin: anchor.origin,
          destination: anchor.destination,
          departureDateTime: new Date(anchor.departureDateTime),
          arrivalDateTime: anchor.arrivalDateTime ? new Date(anchor.arrivalDateTime) : null,
          returnDepartureDateTime: anchor.returnDepartureDateTime
            ? new Date(anchor.returnDepartureDateTime)
            : null,
          returnArrivalDateTime: anchor.returnArrivalDateTime
            ? new Date(anchor.returnArrivalDateTime)
            : null,
          durationMinutes: anchor.durationMinutes,
          stops: anchor.stops,
          cabinClass: mapCabin(anchor.cabinClass),
        },
        update: {
          airline: anchor.airline,
          flightNumber: anchor.flightNumber,
          durationMinutes: anchor.durationMinutes,
          stops: anchor.stops,
        },
      });

      for (const offer of cashOffers) {
        const deal = calculateDealScore({
          currentPrice: offer.totalPrice!,
          averagePrice,
          historicalLowestPrice: historicalLowest,
          previousPrice: previousLowest,
          stops: offer.stops,
          durationMinutes: offer.durationMinutes,
          baggageIncluded: offer.baggageIncluded,
          departureDate: request.departureDate,
        });

        if (lowestPrice === null || offer.totalPrice! < lowestPrice) {
          lowestPrice = offer.totalPrice!;
          bestDealScore = deal.score;
          bestProviderSlug = offer.provider;
        }

        const dbProvider = providerBySlug.get(offer.provider);
        if (!dbProvider) continue;

        await prisma.flightOffer.create({
          data: {
            searchId,
            flightId: flight.id,
            providerId: dbProvider.id,
            providerSlug: offer.provider,
            priceType: "CASH",
            basePrice: offer.price,
            taxes: offer.taxes,
            fees: offer.fees,
            baggagePrice: offer.baggagePrice,
            totalPrice: offer.totalPrice,
            currency: offer.currency,
            baggageIncluded: offer.baggageIncluded,
            fareClass: offer.fareClass,
            bookingUrl: offer.bookingUrl,
            dealScore: deal.score,
            dealClassification: deal.classification,
            rawResponseHash: offer.rawResponseHash,
            providerRequestId: offer.providerRequestId,
            providerResultId: offer.providerResultId,
            collectedAt: new Date(offer.collectedAt),
            expiresAt: offer.expiresAt ? new Date(offer.expiresAt) : null,
            sourceCount: group.sourceCount,
            isBestPrice: false,
          },
        });

        await prisma.priceHistory.create({
          data: {
            searchId,
            flightId: flight.id,
            providerId: dbProvider.id,
            providerSlug: offer.provider,
            price: offer.totalPrice!,
            currency: offer.currency,
            availability: true,
            metadata: {
              basePrice: offer.price,
              taxes: offer.taxes,
              fees: offer.fees,
              baggagePrice: offer.baggagePrice,
            },
          },
        });
      }
    }

    // marcar melhor oferta
    if (lowestPrice !== null) {
      const best = await prisma.flightOffer.findFirst({
        where: { searchId, totalPrice: lowestPrice },
        orderBy: { collectedAt: "desc" },
      });
      if (best) {
        await prisma.flightOffer.update({
          where: { id: best.id },
          data: { isBestPrice: true },
        });
      }
    }

    const historyAgg = await prisma.priceHistory.aggregate({
      where: { searchId },
      _avg: { price: true },
      _min: { price: true },
    });

    const newAverage = toNumber(historyAgg._avg.price);
    const newHistoricalLow = toNumber(historyAgg._min.price);
    const dealForAlerts =
      lowestPrice !== null
        ? calculateDealScore({
            currentPrice: lowestPrice,
            averagePrice: newAverage,
            historicalLowestPrice: historicalLowest,
            previousPrice: previousLowest,
            stops: 0,
            durationMinutes: null,
            baggageIncluded: null,
            departureDate: request.departureDate,
          })
        : null;

    const intervalMinutes = clampMonitoringIntervalMinutes(search.monitoringInterval);
    await prisma.search.update({
      where: { id: searchId },
      data: {
        lastRunAt: new Date(),
        nextRunAt: new Date(Date.now() + intervalMinutes * 60 * 1000),
        currentLowestPrice: lowestPrice,
        historicalLowestPrice: newHistoricalLow,
        averagePrice: newAverage,
        lastDealScore: bestDealScore,
        ...(intervalMinutes !== search.monitoringInterval
          ? { monitoringInterval: intervalMinutes }
          : {}),
      },
    });

    let runStatus: SearchRunStatus = SearchRunStatus.SUCCESS;
    if (providersOk === 0 && providersFailed > 0) {
      runStatus = SearchRunStatus.FAILED;
    } else if (providersFailed > 0 && providersOk > 0) {
      runStatus = SearchRunStatus.PARTIAL_SUCCESS;
    }

    const finishedAt = new Date();
    await prisma.searchRun.update({
      where: { id: searchRun.id },
      data: {
        status: runStatus,
        finishedAt,
        durationMs: finishedAt.getTime() - (searchRun.startedAt?.getTime() ?? finishedAt.getTime()),
        providersTotal: executions.length,
        providersOk,
        providersFailed,
        resultsCount: allResults.length,
        lowestPrice,
      },
    });

    await cacheSet(cacheKey, { resultsCount: allResults.length, lowestPrice }, 10 * 60);

    // Alertas + notificações
    if (lowestPrice !== null) {
      const lastAlert = await prisma.alert.findFirst({
        where: { searchId },
        orderBy: { triggeredAt: "desc" },
      });

      const rules = (search.alertRules ?? {}) as Partial<AlertRuleConfig>;
      if (!isInCooldown(lastAlert?.triggeredAt ?? null, search.alertCooldownMinutes)) {
        const evaluated = evaluateAlerts({
          searchId,
          currentPrice: lowestPrice,
          previousPrice: previousLowest,
          targetPrice: toNumber(search.targetPrice),
          averagePrice: newAverage,
          historicalLowestPrice: historicalLowest,
          dealScore: dealForAlerts,
          providerSlug: bestProviderSlug,
          origin: search.origin,
          destination: search.destination,
          rules,
        });

        for (const alert of evaluated) {
          try {
            const created = await prisma.alert.create({
              data: {
                searchId,
                type: mapAlertType(alert.type),
                title: alert.title,
                message: alert.message,
                previousPrice: alert.previousPrice,
                currentPrice: alert.currentPrice,
                dropPercent: alert.dropPercent,
                dealScore: alert.dealScore,
                providerSlug: alert.providerSlug,
                idempotencyKey: alert.idempotencyKey,
              },
            });

            const notification = await prisma.notification.create({
              data: {
                userId: search.userId,
                searchId,
                alertId: created.id,
                channel: NotificationChannel.IN_APP,
                status: NotificationStatus.PENDING,
                title: alert.title,
                body: alert.message,
                payload: {
                  previousPrice: alert.previousPrice,
                  currentPrice: alert.currentPrice,
                  dropPercent: alert.dropPercent,
                  dealScore: alert.dealScore,
                  providerSlug: alert.providerSlug,
                },
                idempotencyKey: `inapp-${alert.idempotencyKey}`,
              },
            });

            await enqueueNotification(notification.id).catch(() => {
              // se Redis estiver offline, marca como enviada in-app localmente
            });

            // email paralelo (fila)
            const emailNotif = await prisma.notification.create({
              data: {
                userId: search.userId,
                searchId,
                alertId: created.id,
                channel: NotificationChannel.EMAIL,
                status: NotificationStatus.PENDING,
                title: alert.title,
                body: alert.message,
                payload: {
                  origin: search.origin,
                  destination: search.destination,
                  departureDate: request.departureDate,
                  previousPrice: alert.previousPrice,
                  currentPrice: alert.currentPrice,
                  dropPercent: alert.dropPercent,
                  dealScore: alert.dealScore,
                  providerSlug: alert.providerSlug,
                },
                idempotencyKey: `email-${alert.idempotencyKey}`,
              },
            });
            await enqueueNotification(emailNotif.id).catch(() => undefined);
          } catch {
            // idempotência: alerta/notif já existe
          }
        }
      }
    }

    logger.info("PIPELINE RESULT", {
      stage: "ORCHESTRATOR",
      searchId,
      searchRunId: searchRun.id,
      route: `${search.origin} → ${search.destination}`,
      providers: executions.length,
      rawResults: allResults.length,
      normalized: allResults.length,
      duplicatesCollapsed: Math.max(0, allResults.length - groups.length),
      finalOffers: groups.length,
      lowestPrice,
      historicalLowest: newHistoricalLow,
      dealScore: bestDealScore,
      status: runStatus,
      durationMs: finishedAt.getTime() - (searchRun.startedAt?.getTime() ?? finishedAt.getTime()),
    });

    return { searchRunId: searchRun.id, status: runStatus };
  } catch (error) {
    await prisma.searchRun.update({
      where: { id: searchRun.id },
      data: {
        status: SearchRunStatus.FAILED,
        finishedAt: new Date(),
        errorMessage: error instanceof Error ? error.message : "Unknown error",
      },
    });
    logger.error("flight_search_failed", {
      searchId,
      message: error instanceof Error ? error.message : "unknown",
    });
    throw error;
  } finally {
    if (!isLocalLock) {
      await releaseLock(lockKey, lockToken).catch(() => undefined);
    }
  }
}
