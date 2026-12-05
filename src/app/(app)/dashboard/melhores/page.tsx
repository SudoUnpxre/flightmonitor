import Link from "next/link";
import { StatCard } from "@/components/ui/stat-card";
import { prisma } from "@/infrastructure/database/prisma";
import { auth } from "@/lib/auth";
import { formatBRL, toNumber } from "@/lib/utils";
import { providerDisplayName } from "@/modules/flights/best-prices";

export const dynamic = "force-dynamic";

export default async function GlobalBestPricesPage() {
  const session = await auth();
  const userId = session!.user.id;

  const searches = await prisma.search.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    include: {
      offers: {
        where: { isBestPrice: true },
        orderBy: { collectedAt: "desc" },
        take: 1,
        include: { flight: true },
      },
      searchRuns: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  });

  const rows = searches
    .map((search) => {
      const best = search.offers[0];
      const price = toNumber(best?.totalPrice ?? search.currentLowestPrice);
      if (price == null) return null;
      return { search, best, price };
    })
    .filter((r): r is NonNullable<typeof r> => r != null)
    .sort((a, b) => a.price - b.price);

  const absolute = rows[0] ?? null;
  const withDeal = rows.filter((r) => (r.best?.dealScore ?? 0) >= 70).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Melhores preços</h1>
          <p className="muted">
            Visão geral do menor preço em cada rota que você monitora.
          </p>
        </div>
        <Link href="/dashboard/new" className="btn btn-primary">
          Nova busca
        </Link>
      </div>

      <div className="grid-stats">
        <StatCard label="Rotas com preço" value={String(rows.length)} />
        <StatCard
          label="Melhor oferta geral"
          value={formatBRL(absolute?.price)}
          tone="good"
        />
        <StatCard label="Deals fortes (≥70)" value={String(withDeal)} />
      </div>

      {rows.length === 0 ? (
        <section className="card">
          <p className="font-medium">Nenhuma oferta ainda.</p>
          <p className="muted mt-2 text-sm">
            Crie uma busca e execute para ver o ranking aqui.
          </p>
          <Link href="/dashboard/new" className="btn btn-primary mt-4 inline-flex">
            Criar busca
          </Link>
        </section>
      ) : (
        <section className="card space-y-3 overflow-x-auto">
          <h2 className="text-xl font-semibold">Ranking das suas rotas</h2>
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="muted">
              <tr>
                <th className="pb-2">#</th>
                <th className="pb-2">Rota</th>
                <th className="pb-2">Melhor preço</th>
                <th className="pb-2">Site</th>
                <th className="pb-2">Voo</th>
                <th className="pb-2">Score</th>
                <th className="pb-2">Detalhe</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={row.search.id} className="border-t border-[var(--border)]">
                  <td className="py-2.5 font-medium">{index + 1}</td>
                  <td className="py-2.5">
                    {row.search.origin} → {row.search.destination}
                    <span className="muted block text-xs">
                      {row.search.departureDate.toISOString().slice(0, 10)}
                    </span>
                  </td>
                  <td className="py-2.5 font-medium text-[var(--accent)]">
                    {formatBRL(row.price)}
                  </td>
                  <td className="py-2.5">
                    {row.best
                      ? providerDisplayName(row.best.providerSlug)
                      : "—"}
                  </td>
                  <td className="py-2.5">
                    {row.best?.flight.airline ?? "—"}
                    {row.best?.flight.flightNumber ? (
                      <span className="muted block text-xs">
                        {row.best.flight.flightNumber}
                      </span>
                    ) : null}
                  </td>
                  <td className="py-2.5">{row.best?.dealScore ?? "—"}</td>
                  <td className="py-2.5">
                    <Link
                      className="text-[var(--accent-2)]"
                      href={`/dashboard/search/${row.search.id}/melhores`}
                    >
                      Comparar sites
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
