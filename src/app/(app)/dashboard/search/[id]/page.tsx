import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/infrastructure/database/prisma";
import { auth } from "@/lib/auth";
import { formatBRL, toNumber } from "@/lib/utils";
import { StatCard } from "@/components/ui/stat-card";
import { PriceChart } from "@/components/price-chart";
import { ProviderSourceBadge } from "@/components/provider-source-badge";
import { SearchActions } from "@/components/search-actions";
import { SearchTabs } from "@/components/search-tabs";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export default async function SearchDetailPage({ params }: Props) {
  const session = await auth();
  const { id } = await params;

  const search = await prisma.search.findFirst({
    where: { id, userId: session!.user.id },
    include: {
      offers: {
        orderBy: [{ totalPrice: "asc" }, { collectedAt: "desc" }],
        take: 40,
        include: { flight: true },
      },
      alerts: { orderBy: { triggeredAt: "desc" }, take: 10 },
      searchRuns: { orderBy: { createdAt: "desc" }, take: 5 },
      providerRuns: {
        orderBy: { createdAt: "desc" },
        take: 20,
        include: { provider: true },
      },
    },
  });

  if (!search) notFound();

  const history = await prisma.priceHistory.findMany({
    where: { searchId: id },
    orderBy: { timestamp: "asc" },
    take: 500,
  });

  const prices = history.map((h) => Number(h.price));
  const avg = prices.length ? prices.reduce((a, b) => a + b, 0) / prices.length : null;
  const min = prices.length ? Math.min(...prices) : null;
  const max = prices.length ? Math.max(...prices) : null;
  const lastRun = search.searchRuns[0];
  // Referência estável (sem Date.now) — usa timestamp da própria busca/oferta.
  const referenceTimeMs = (
    lastRun?.finishedAt ??
    search.offers[0]?.collectedAt ??
    search.updatedAt
  ).getTime();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="muted text-sm">
            <Link href="/dashboard">Dashboard</Link> / busca
          </p>
          <h1 className="text-3xl font-semibold">
            {search.origin} → {search.destination}
          </h1>
          <p className="muted">
            {search.departureDate.toISOString().slice(0, 10)}
            {search.returnDate
              ? ` · volta ${search.returnDate.toISOString().slice(0, 10)}`
              : " · só ida"}
            {" · "}
            {search.adults} adulto(s) · {search.cabinClass}
          </p>
        </div>
        <SearchActions
          searchId={search.id}
          monitoringEnabled={search.monitoringEnabled}
        />
      </div>

      <SearchTabs searchId={search.id} active="resumo" />

      {search.offers[0]?.providerSlug === "mock" ||
      (!search.offers[0] && (process.env.PROVIDER_MODE ?? "mock") === "mock") ? (
        <section className="rounded-xl border border-[rgba(227,179,65,0.35)] bg-[rgba(227,179,65,0.1)] px-4 py-3 text-sm">
          <p className="font-semibold text-[var(--warning)]">Preços do app estão simulados (Mock)</p>
          <p className="muted mt-1">
            Eles <strong>não</strong> são os preços do Kayak, Decolar ou Google Flights.
            Para ver o valor real em cada site, use a aba <strong>Todos os sites</strong>.
          </p>
        </section>
      ) : null}

      <section className="card flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold">Conferir preço real nos sites</p>
          <p className="muted text-sm">
            Google Flights, Skyscanner, Kayak, Decolar, LATAM, GOL, Azul e mais —
            mesma rota e datas (preço ao vivo no site).
          </p>
        </div>
        <Link href={`/dashboard/search/${search.id}/sites`} className="btn btn-primary">
          Abrir sites
        </Link>
      </section>

      <div className="grid-stats">
        <StatCard
          label={
            search.offers[0]?.providerSlug === "mock"
              ? "Preço atual (simulado)"
              : "Preço atual"
          }
          value={formatBRL(search.currentLowestPrice)}
          tone="good"
        />
        <StatCard label="Menor histórico" value={formatBRL(search.historicalLowestPrice)} />
        <StatCard label="Média" value={formatBRL(search.averagePrice)} />
        <StatCard
          label="Deal Score"
          value={search.lastDealScore != null ? `${search.lastDealScore}/100` : "—"}
        />
        <StatCard label="Alvo" value={formatBRL(search.targetPrice)} />
      </div>

      {(() => {
        const best = search.offers[0];
        if (!best) return null;
        const expired =
          best.expiresAt != null && new Date(best.expiresAt).getTime() < referenceTimeMs;
        const expiresLabel = best.expiresAt
          ? new Date(best.expiresAt).toLocaleTimeString("pt-BR", {
              hour: "2-digit",
              minute: "2-digit",
              timeZone: "UTC",
            })
          : null;
        const updatedLabel = new Date(best.collectedAt).toLocaleTimeString("pt-BR", {
          hour: "2-digit",
          minute: "2-digit",
        });
        return (
          <section className="card grid gap-2 text-sm sm:grid-cols-2 md:grid-cols-4">
            <p className="flex flex-wrap items-center gap-2">
              <span className="muted">Fonte:</span>
              <ProviderSourceBadge providerSlug={best.providerSlug} />
            </p>
            <p>
              <span className="muted">Status:</span>{" "}
              {best.providerSlug === "duffel"
                ? "Ao vivo"
                : best.providerSlug === "mock"
                  ? "Simulado (não é preço de site)"
                  : "—"}
            </p>
            <p>
              <span className="muted">Última atualização:</span> {updatedLabel}
            </p>
            <p>
              <span className="muted">Oferta expira:</span>{" "}
              {expiresLabel ? (
                expired ? (
                  <span className="text-[var(--danger)]">expirada ({expiresLabel} UTC)</span>
                ) : (
                  `${expiresLabel} UTC`
                )
              ) : (
                "—"
              )}
            </p>
            {expired ? (
              <p className="muted sm:col-span-2 md:col-span-4">
                Preço não garantido — oferta Duffel expirada. Execute nova busca.
              </p>
            ) : null}
          </section>
        );
      })()}

      <section className="card space-y-3">
        <h2 className="text-xl font-semibold">Histórico de preços</h2>
        <PriceChart
          data={history.map((h) => ({
            timestamp: h.timestamp.toISOString(),
            price: Number(h.price),
          }))}
          average={avg}
          min={min}
          max={max}
        />
      </section>

      <section className="card space-y-3">
        <h2 className="text-xl font-semibold">Última execução</h2>
        {lastRun ? (
          <div className="grid gap-2 text-sm sm:grid-cols-2 md:grid-cols-4">
            <p>
              <span className="muted">Status:</span> {lastRun.status}
            </p>
            <p>
              <span className="muted">Duração:</span>{" "}
              {lastRun.durationMs ? `${(lastRun.durationMs / 1000).toFixed(1)}s` : "—"}
            </p>
            <p>
              <span className="muted">Providers OK:</span> {lastRun.providersOk}/
              {lastRun.providersTotal}
            </p>
            <p>
              <span className="muted">Resultados:</span> {lastRun.resultsCount}
            </p>
          </div>
        ) : (
          <p className="muted">Ainda sem execuções.</p>
        )}
        <div className="flex flex-wrap gap-2">
          {search.providerRuns.slice(0, 12).map((run) => (
            <span
              key={run.id}
              className={`badge ${
                run.status === "SUCCESS"
                  ? "badge-ok"
                  : run.status === "SKIPPED"
                    ? "badge-warn"
                    : "badge-err"
              }`}
            >
              {run.provider.name}: {run.status}
            </span>
          ))}
        </div>
      </section>

      <section className="card space-y-3 overflow-x-auto">
        <h2 className="text-xl font-semibold">Ofertas</h2>
        {search.offers.length === 0 ? (
          <p className="muted text-sm">
            Nenhuma oferta ainda. Clique em <strong>Pesquisar agora</strong> e
            aguarde a página recarregar.
          </p>
        ) : null}
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="muted">
            <tr>
              <th className="pb-2">Provider</th>
              <th className="pb-2">Companhia</th>
              <th className="pb-2">Horário</th>
              <th className="pb-2">Duração</th>
              <th className="pb-2">Escalas</th>
              <th className="pb-2">Bagagem</th>
              <th className="pb-2">Preço</th>
              <th className="pb-2">Score</th>
              <th className="pb-2">Expira</th>
              <th className="pb-2">Link</th>
            </tr>
          </thead>
          <tbody>
            {search.offers.map((offer) => {
              const expired =
                offer.expiresAt != null && new Date(offer.expiresAt).getTime() < referenceTimeMs;
              return (
              <tr key={offer.id} className="border-t border-[var(--border)]">
                <td className="py-2">
                  <ProviderSourceBadge providerSlug={offer.providerSlug} />
                  {offer.providerSlug === "mock" ? (
                    <span className="muted block text-xs">não vem de site real</span>
                  ) : offer.sourceCount > 1 ? (
                    <span className="muted block text-xs">
                      Encontrado em {offer.sourceCount} fontes
                    </span>
                  ) : null}
                </td>
                <td className="py-2">
                  {offer.flight.airline}
                  <span className="muted block text-xs">{offer.flight.flightNumber}</span>
                </td>
                <td className="py-2">
                  {new Date(offer.flight.departureDateTime).toLocaleString("pt-BR", {
                    hour: "2-digit",
                    minute: "2-digit",
                    day: "2-digit",
                    month: "2-digit",
                    timeZone: "UTC",
                  })}
                </td>
                <td className="py-2">
                  {offer.flight.durationMinutes
                    ? `${Math.floor(offer.flight.durationMinutes / 60)}h ${
                        offer.flight.durationMinutes % 60
                      }m`
                    : "—"}
                </td>
                <td className="py-2">{offer.flight.stops}</td>
                <td className="py-2">
                  {offer.baggageIncluded == null
                    ? "—"
                    : offer.baggageIncluded
                      ? "Sim"
                      : "Não"}
                </td>
                <td className="py-2 font-medium">
                  {formatBRL(offer.totalPrice)}
                  <span className="muted block text-xs">
                    base {formatBRL(offer.basePrice)} + taxas{" "}
                    {formatBRL((toNumber(offer.taxes) ?? 0) + (toNumber(offer.fees) ?? 0))}
                    {expired ? " · não garantido" : ""}
                  </span>
                </td>
                <td className="py-2">{offer.dealScore ?? "—"}</td>
                <td className="py-2">
                  {offer.expiresAt
                    ? new Date(offer.expiresAt).toLocaleTimeString("pt-BR", {
                        hour: "2-digit",
                        minute: "2-digit",
                        timeZone: "UTC",
                      })
                    : "—"}
                </td>
                <td className="py-2">
                  <Link
                    className="text-[var(--accent-2)]"
                    href={`/dashboard/search/${search.id}/sites`}
                  >
                    Ver nos sites
                  </Link>
                </td>
              </tr>
            );
            })}
          </tbody>
        </table>
      </section>

      <section className="card space-y-3">
        <h2 className="text-xl font-semibold">Alertas</h2>
        {search.alerts.length === 0 ? (
          <p className="muted">Nenhum alerta ainda.</p>
        ) : (
          <ul className="space-y-2">
            {search.alerts.map((alert) => (
              <li key={alert.id} className="rounded-xl border border-[var(--border)] p-3">
                <p className="font-medium">{alert.title}</p>
                <p className="muted text-sm">{alert.message}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
