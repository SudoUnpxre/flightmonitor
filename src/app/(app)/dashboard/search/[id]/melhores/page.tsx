import Link from "next/link";
import { notFound } from "next/navigation";
import { BestPricesGuideView } from "@/components/best-prices-guide";
import { CompareSitesPanel } from "@/components/compare-sites-panel";
import { SearchTabs } from "@/components/search-tabs";
import { prisma } from "@/infrastructure/database/prisma";
import { auth } from "@/lib/auth";
import { formatBRL } from "@/lib/utils";
import { buildBestPricesGuide } from "@/modules/flights/best-prices";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export default async function SearchBestPricesPage({ params }: Props) {
  const session = await auth();
  const { id } = await params;

  const search = await prisma.search.findFirst({
    where: { id, userId: session!.user.id },
    include: {
      searchRuns: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  });

  if (!search) notFound();

  const lastRun = search.searchRuns[0];
  const runStartedAt = lastRun?.startedAt ?? null;
  const offers = await prisma.flightOffer.findMany({
    where: {
      searchId: id,
      ...(runStartedAt ? { collectedAt: { gte: runStartedAt } } : {}),
    },
    orderBy: [{ totalPrice: "asc" }, { collectedAt: "desc" }],
    take: 200,
    include: {
      flight: {
        select: {
          id: true,
          airline: true,
          flightNumber: true,
          departureDateTime: true,
          durationMinutes: true,
          stops: true,
        },
      },
    },
  });

  const guide = buildBestPricesGuide(
    offers.map((o) => ({
      id: o.id,
      providerSlug: o.providerSlug,
      totalPrice: o.totalPrice,
      dealScore: o.dealScore,
      bookingUrl: o.bookingUrl,
      expiresAt: o.expiresAt,
      collectedAt: o.collectedAt,
      sourceCount: o.sourceCount,
      isBestPrice: o.isBestPrice,
      baggageIncluded: o.baggageIncluded,
      flight: o.flight,
    })),
  );
  const referenceTimeMs = (
    lastRun?.finishedAt ??
    offers[0]?.collectedAt ??
    search.updatedAt
  ).getTime();

  return (
    <div className="space-y-6">
      <div>
        <p className="muted text-sm">
          <Link href="/dashboard">Dashboard</Link>
          {" / "}
          <Link href={`/dashboard/search/${search.id}`}>busca</Link>
          {" / melhores preços"}
        </p>
        <h1 className="text-3xl font-semibold">
          {search.origin} → {search.destination}
        </h1>
        <p className="muted">
          Guia com os melhores preços entre os sites que responderam nesta busca.
        </p>
      </div>

      <SearchTabs searchId={search.id} active="melhores" />

      <BestPricesGuideView
        guide={guide}
        referenceTimeMs={referenceTimeMs}
        origin={search.origin}
        destination={search.destination}
        adults={search.adults}
        cabinClass={search.cabinClass}
        emptyHint="Rode a busca nesta rota. Quando houver mais de um provider ativo (ex.: Mock + Duffel), a comparação entre sites aparece aqui."
      />

      <CompareSitesPanel
        input={{
          origin: search.origin,
          destination: search.destination,
          departureDate: search.departureDate.toISOString().slice(0, 10),
          returnDate: search.returnDate?.toISOString().slice(0, 10) ?? null,
          adults: search.adults,
          children: search.children,
          infants: search.infants,
          cabinClass: search.cabinClass,
        }}
        monitoredPrice={
          guide.absoluteBest
            ? formatBRL(guide.absoluteBest.totalPrice)
            : formatBRL(search.currentLowestPrice)
        }
        monitoredProvider={guide.absoluteBest?.providerSlug ?? null}
      />
    </div>
  );
}
