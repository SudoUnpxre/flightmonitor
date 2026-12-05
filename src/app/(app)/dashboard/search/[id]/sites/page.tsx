import Link from "next/link";
import { notFound } from "next/navigation";
import { CompareSitesPanel } from "@/components/compare-sites-panel";
import { SearchTabs } from "@/components/search-tabs";
import { prisma } from "@/infrastructure/database/prisma";
import { auth } from "@/lib/auth";
import { formatBRL } from "@/lib/utils";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export default async function SearchSitesPage({ params }: Props) {
  const session = await auth();
  const { id } = await params;

  const search = await prisma.search.findFirst({
    where: { id, userId: session!.user.id },
    include: {
      offers: {
        orderBy: [{ totalPrice: "asc" }, { collectedAt: "desc" }],
        take: 1,
      },
    },
  });

  if (!search) notFound();

  const best = search.offers[0];

  return (
    <div className="space-y-6">
      <div>
        <p className="muted text-sm">
          <Link href="/dashboard">Dashboard</Link>
          {" / "}
          <Link href={`/dashboard/search/${search.id}`}>busca</Link>
          {" / todos os sites"}
        </p>
        <h1 className="text-3xl font-semibold">
          {search.origin} → {search.destination}
        </h1>
        <p className="muted">
          Confira o preço desta rota em cada site. Datas:{" "}
          {search.departureDate.toISOString().slice(0, 10)}
          {search.returnDate
            ? ` · volta ${search.returnDate.toISOString().slice(0, 10)}`
            : " · só ida"}
          .
        </p>
      </div>

      <SearchTabs searchId={search.id} active="sites" />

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
        monitoredPrice={best ? formatBRL(best.totalPrice) : formatBRL(search.currentLowestPrice)}
        monitoredProvider={best?.providerSlug ?? null}
      />
    </div>
  );
}
