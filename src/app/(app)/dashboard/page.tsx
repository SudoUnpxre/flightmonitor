import Link from "next/link";
import { prisma } from "@/infrastructure/database/prisma";
import { auth } from "@/lib/auth";
import { formatBRL, toNumber } from "@/lib/utils";
import { StatCard } from "@/components/ui/stat-card";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await auth();
  const userId = session!.user.id;

  const searches = await prisma.search.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    include: {
      alerts: { take: 1, orderBy: { triggeredAt: "desc" } },
    },
  });

  const active = searches.filter((s) => s.status === "ACTIVE").length;
  const alertsCount = await prisma.alert.count({
    where: { search: { userId } },
  });
  const lowest = searches
    .map((s) => toNumber(s.currentLowestPrice))
    .filter((v): v is number => v !== null);
  const best = lowest.length ? Math.min(...lowest) : null;
  const potentialSavings = searches.reduce((acc, s) => {
    const avg = toNumber(s.averagePrice);
    const cur = toNumber(s.currentLowestPrice);
    if (avg && cur && avg > cur) return acc + (avg - cur);
    return acc;
  }, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Dashboard</h1>
          <p className="muted">Monitoramento contínuo das suas rotas.</p>
        </div>
        <Link href="/dashboard/new" className="btn btn-primary">
          Nova busca
        </Link>
      </div>

      <div className="grid-stats">
        <StatCard label="Buscas ativas" value={String(active)} />
        <StatCard label="Rotas monitoradas" value={String(searches.length)} />
        <StatCard label="Menor preço agora" value={formatBRL(best)} tone="good" />
        <StatCard
          label="Economia potencial"
          value={formatBRL(potentialSavings)}
          hint="vs média histórica"
        />
        <StatCard label="Alertas" value={String(alertsCount)} />
      </div>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Minhas buscas</h2>
        {searches.length === 0 ? (
          <div className="card">
            <p>Nenhuma busca ainda.</p>
            <Link href="/dashboard/new" className="btn btn-primary mt-4 inline-flex">
              Criar primeira busca
            </Link>
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {searches.map((search) => {
              const drop =
                toNumber(search.averagePrice) && toNumber(search.currentLowestPrice)
                  ? ((toNumber(search.averagePrice)! -
                      toNumber(search.currentLowestPrice)!) /
                      toNumber(search.averagePrice)!) *
                    100
                  : null;
              return (
                <Link
                  key={search.id}
                  href={`/dashboard/search/${search.id}`}
                  className="card block transition hover:border-[var(--accent-2)]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-lg font-semibold">
                        {search.origin} → {search.destination}
                      </p>
                      <p className="muted text-sm">
                        {search.departureDate.toISOString().slice(0, 10)}
                        {search.returnDate
                          ? ` · volta ${search.returnDate.toISOString().slice(0, 10)}`
                          : ""}
                      </p>
                    </div>
                    <span
                      className={`badge ${
                        search.monitoringEnabled ? "badge-ok" : "badge-warn"
                      }`}
                    >
                      {search.status}
                    </span>
                  </div>
                  <div className="mt-4 flex flex-wrap items-end gap-4">
                    <div>
                      <p className="muted text-xs">Preço atual</p>
                      <p className="text-2xl font-semibold">
                        {formatBRL(search.currentLowestPrice)}
                      </p>
                    </div>
                    {drop !== null && drop > 0 ? (
                      <p className="text-[var(--success)]">↓ {drop.toFixed(0)}%</p>
                    ) : null}
                    {search.lastDealScore != null ? (
                      <p className="muted text-sm">Deal Score {search.lastDealScore}</p>
                    ) : null}
                  </div>
                  {search.alerts[0] ? (
                    <p className="mt-3 text-sm text-[var(--accent-2)]">
                      {search.alerts[0].title}
                    </p>
                  ) : null}
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
