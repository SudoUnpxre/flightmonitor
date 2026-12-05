import { NextResponse } from "next/server";
import { z } from "zod";
import { clampMonitoringIntervalMinutes } from "@/config/runtime";
import { prisma } from "@/infrastructure/database/prisma";
import { requireUser } from "@/lib/api-auth";
import { buildSearchHash } from "@/lib/search-hash";
import { createSearchSchema } from "@/modules/searches/schemas";
import { DEFAULT_ALERT_RULES } from "@/types/flights";
import { scheduleSearchMonitoring } from "@/infrastructure/queue/queues";
import { isWorkerOnline } from "@/infrastructure/queue/worker-status";
import { dispatchSearchRun } from "@/modules/searches/run";
import { AirportRole } from "@/generated/prisma/client";

export async function GET() {
  const { session, error } = await requireUser();
  if (error) return error;

  const searches = await prisma.search.findMany({
    where: { userId: session!.user.id },
    orderBy: { updatedAt: "desc" },
    include: {
      alerts: { take: 3, orderBy: { triggeredAt: "desc" } },
      searchRuns: { take: 1, orderBy: { createdAt: "desc" } },
    },
  });

  return NextResponse.json({ searches });
}

export async function POST(request: Request) {
  const { session, error } = await requireUser();
  if (error) return error;

  try {
    const body = await request.json();
    const data = createSearchSchema.parse(body);

    if (data.origin === data.destination) {
      return NextResponse.json(
        { error: "Origem e destino devem ser diferentes" },
        { status: 400 },
      );
    }

    const searchHash = buildSearchHash({
      origin: data.origin,
      destination: data.destination,
      departureDate: data.departureDate,
      returnDate: data.returnDate,
      adults: data.adults,
      children: data.children,
      infants: data.infants,
      cabinClass: data.cabinClass,
      directOnly: data.directOnly,
      checkedBaggage: data.checkedBaggage,
      currency: data.currency,
    });

    const search = await prisma.search.create({
      data: {
        userId: session!.user.id,
        origin: data.origin,
        destination: data.destination,
        departureDate: new Date(`${data.departureDate}T00:00:00.000Z`),
        returnDate: data.returnDate
          ? new Date(`${data.returnDate}T00:00:00.000Z`)
          : null,
        flexibleDates: data.flexibleDates,
        flexibleStartDate: data.flexibleStartDate
          ? new Date(`${data.flexibleStartDate}T00:00:00.000Z`)
          : null,
        flexibleEndDate: data.flexibleEndDate
          ? new Date(`${data.flexibleEndDate}T00:00:00.000Z`)
          : null,
        cabinClass: data.cabinClass,
        adults: data.adults,
        children: data.children,
        infants: data.infants,
        directOnly: data.directOnly,
        checkedBaggage: data.checkedBaggage,
        maxStops: data.maxStops ?? null,
        currency: data.currency,
        targetPrice: data.targetPrice ?? null,
        maxPrice: data.maxPrice ?? null,
        preferredAirlines: data.preferredAirlines,
        excludedAirlines: data.excludedAirlines,
        monitoringEnabled: data.monitoringEnabled,
        monitoringInterval: clampMonitoringIntervalMinutes(data.monitoringInterval),
        alertCooldownMinutes: data.alertCooldownMinutes,
        alertRules: { ...DEFAULT_ALERT_RULES, ...data.alertRules },
        searchHash,
        nextRunAt: new Date(),
        airports: {
          create: [
            { iata: data.origin, role: AirportRole.ORIGIN },
            { iata: data.destination, role: AirportRole.DESTINATION },
            ...data.originAlternatives.map((iata) => ({
              iata: iata.toUpperCase(),
              role: AirportRole.ORIGIN_ALTERNATIVE,
            })),
            ...data.destinationAlternatives.map((iata) => ({
              iata: iata.toUpperCase(),
              role: AirportRole.DESTINATION_ALTERNATIVE,
            })),
          ],
        },
        passengers: {
          create: [
            { type: "adult", count: data.adults },
            { type: "child", count: data.children },
            { type: "infant", count: data.infants },
          ],
        },
      },
    });

    // Worker offline (free tier): executa inline. Com worker: enfileira.
    const dispatch = await dispatchSearchRun(search.id, "create");
    if (search.monitoringEnabled && (await isWorkerOnline())) {
      try {
        await scheduleSearchMonitoring(search.id, search.monitoringInterval);
      } catch {
        // monitoramento 24/7 exige worker; busca inicial já rodou
      }
    }

    return NextResponse.json(
      { search, dispatch: dispatch.mode },
      { status: 201 },
    );
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Dados inválidos", details: err.flatten() }, { status: 400 });
    }
    return NextResponse.json({ error: "Falha ao criar busca" }, { status: 500 });
  }
}
