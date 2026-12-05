import { ProviderSourceBadge } from "@/components/provider-source-badge";
import { resolveBookingUrl } from "@/lib/booking-links";
import { formatBRL } from "@/lib/utils";
import {
  providerDisplayName,
  type BestPricesGuide,
} from "@/modules/flights/best-prices";

type Props = {
  guide: BestPricesGuide;
  referenceTimeMs: number;
  emptyHint?: string;
  origin: string;
  destination: string;
  adults?: number;
  cabinClass?: string;
  returnDepartureFallback?: Date | null;
};

function formatDuration(minutes: number | null): string {
  if (minutes == null) return "—";
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

function formatDepart(dt: Date): string {
  return dt.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  });
}

function offerLink(
  bookingUrl: string | null | undefined,
  ctx: {
    origin: string;
    destination: string;
    departureDateTime: Date;
    adults?: number;
    cabinClass?: string;
  },
): string {
  return resolveBookingUrl({
    bookingUrl,
    origin: ctx.origin,
    destination: ctx.destination,
    departureDateTime: ctx.departureDateTime,
    adults: ctx.adults,
    cabinClass: ctx.cabinClass,
  });
}

export function BestPricesGuideView({
  guide,
  referenceTimeMs,
  emptyHint,
  origin,
  destination,
  adults,
  cabinClass,
}: Props) {
  if (guide.offerCount === 0) {
    return (
      <section className="card">
        <p className="font-medium">Ainda sem preços para comparar.</p>
        <p className="muted mt-2 text-sm">
          {emptyHint ??
            "Execute uma busca para montar o ranking entre os sites disponíveis."}
        </p>
      </section>
    );
  }

  const best = guide.absoluteBest!;
  const bestExpired =
    best.expiresAt != null && best.expiresAt.getTime() < referenceTimeMs;

  return (
    <div className="space-y-6">
      <section className="card relative overflow-hidden">
        <div
          className="pointer-events-none absolute inset-0 opacity-40"
          style={{
            background:
              "radial-gradient(600px 200px at 0% 0%, rgba(31,157,122,0.35), transparent 60%)",
          }}
          aria-hidden
        />
        <div className="relative space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
            Melhor preço monitorado
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <ProviderSourceBadge providerSlug={best.providerSlug} />
          </div>
          <p className="text-3xl font-semibold tracking-tight sm:text-4xl">
            {formatBRL(best.totalPrice)}
          </p>
          <p className="text-sm">
            {providerDisplayName(best.providerSlug)} · {best.flight.airline}
            {best.flight.flightNumber ? ` ${best.flight.flightNumber}` : ""} ·{" "}
            {formatDepart(best.flight.departureDateTime)} UTC
          </p>
          <p className="muted text-sm">
            {best.providerSlug === "mock"
              ? "Valor simulado — não representa preço de Kayak/Decolar/Google. Use “Todos os sites” para conferir o real."
              : `${guide.providerCount} provider(s) · ${guide.offerCount} oferta(s)`}
            {bestExpired ? " · oferta expirada — rode de novo para confirmar" : ""}
          </p>
          {best.providerSlug !== "mock" ? (
            <a
              className="btn btn-primary mt-2 inline-flex"
              href={offerLink(best.bookingUrl, {
                origin,
                destination,
                departureDateTime: best.flight.departureDateTime,
                adults,
                cabinClass,
              })}
              target="_blank"
              rel="noreferrer"
            >
              Abrir busca da rota
            </a>
          ) : null}
        </div>
      </section>

      <section className="card space-y-3">
        <h2 className="text-xl font-semibold">Ranking por provider conectado</h2>
        <p className="muted text-sm">
          Só entram providers com API ativa (ex.: Mock, Duffel). Não inventamos
          preço de Kayak/Decolar aqui — use a aba Todos os sites para isso.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead className="muted">
              <tr>
                <th className="pb-2">#</th>
                <th className="pb-2">Site</th>
                <th className="pb-2">Melhor preço</th>
                <th className="pb-2">Média</th>
                <th className="pb-2">Ofertas</th>
                <th className="pb-2">vs líder</th>
              </tr>
            </thead>
            <tbody>
              {guide.providerLeaderboard.map((row, index) => {
                const leader = guide.providerLeaderboard[0]!.bestPrice;
                const delta = row.bestPrice - leader;
                return (
                  <tr key={row.providerSlug} className="border-t border-[var(--border)]">
                    <td className="py-2.5 font-medium">{index + 1}</td>
                    <td className="py-2.5">
                      {providerDisplayName(row.providerSlug)}
                      {index === 0 ? (
                        <span className="ml-2 rounded bg-[rgba(31,157,122,0.2)] px-2 py-0.5 text-xs text-[var(--accent)]">
                          líder
                        </span>
                      ) : null}
                    </td>
                    <td className="py-2.5 font-medium">{formatBRL(row.bestPrice)}</td>
                    <td className="py-2.5">{formatBRL(row.avgPrice)}</td>
                    <td className="py-2.5">{row.offerCount}</td>
                    <td className="py-2.5">
                      {delta === 0 ? (
                        <span className="text-[var(--success)]">melhor</span>
                      ) : (
                        <span className="text-[var(--warning)]">+{formatBRL(delta)}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card space-y-3">
        <h2 className="text-xl font-semibold">Mesmo voo, vários sites</h2>
        <p className="muted text-sm">
          Compare o preço do mesmo voo entre as fontes que retornaram resultado.
        </p>
        <div className="space-y-3">
          {guide.flightComparisons.slice(0, 20).map((flight) => (
            <article
              key={flight.flightId}
              className="rounded-xl border border-[var(--border)] bg-[rgba(11,18,32,0.35)] p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">
                    {flight.airline}
                    {flight.flightNumber ? ` ${flight.flightNumber}` : ""}
                  </p>
                  <p className="muted text-sm">
                    {formatDepart(flight.departureDateTime)} UTC ·{" "}
                    {formatDuration(flight.durationMinutes)} · {flight.stops} escala(s)
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-lg font-semibold text-[var(--accent)]">
                    {formatBRL(flight.bestPrice)}
                  </p>
                  <p className="muted text-xs">
                    melhor em {providerDisplayName(flight.bestProviderSlug)}
                  </p>
                </div>
              </div>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {flight.byProvider.map((p) => (
                  <li
                    key={`${flight.flightId}-${p.providerSlug}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] px-3 py-2 text-sm"
                  >
                    <span>{providerDisplayName(p.providerSlug)}</span>
                    <span className="flex items-center gap-2">
                      <span className="font-medium">{formatBRL(p.price)}</span>
                      {p.deltaVsBest > 0 ? (
                        <span className="muted text-xs">+{formatBRL(p.deltaVsBest)}</span>
                      ) : (
                        <span className="text-xs text-[var(--success)]">melhor</span>
                      )}
                      <a
                        className="text-[var(--accent-2)]"
                        href={offerLink(p.bookingUrl, {
                          origin,
                          destination,
                          departureDateTime: flight.departureDateTime,
                          adults,
                          cabinClass,
                        })}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Abrir
                      </a>
                    </span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>

      <section className="card space-y-3 overflow-x-auto">
        <h2 className="text-xl font-semibold">Todas as ofertas (baratas → caras)</h2>
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead className="muted">
            <tr>
              <th className="pb-2">#</th>
              <th className="pb-2">Site</th>
              <th className="pb-2">Voo</th>
              <th className="pb-2">Horário</th>
              <th className="pb-2">Escalas</th>
              <th className="pb-2">Preço</th>
              <th className="pb-2">Score</th>
              <th className="pb-2">Link</th>
            </tr>
          </thead>
          <tbody>
            {guide.rankedOffers.slice(0, 40).map((offer, index) => {
              const expired =
                offer.expiresAt != null && offer.expiresAt.getTime() < referenceTimeMs;
              return (
                <tr key={offer.id} className="border-t border-[var(--border)]">
                  <td className="py-2">{index + 1}</td>
                  <td className="py-2">
                    {providerDisplayName(offer.providerSlug)}
                    {offer.isBestPrice || index === 0 ? (
                      <span className="muted block text-xs">melhor geral</span>
                    ) : null}
                  </td>
                  <td className="py-2">
                    {offer.flight.airline}
                    <span className="muted block text-xs">{offer.flight.flightNumber}</span>
                  </td>
                  <td className="py-2">{formatDepart(offer.flight.departureDateTime)}</td>
                  <td className="py-2">{offer.flight.stops}</td>
                  <td className="py-2 font-medium">
                    {formatBRL(offer.totalPrice)}
                    {expired ? (
                      <span className="muted block text-xs">não garantido</span>
                    ) : null}
                  </td>
                  <td className="py-2">{offer.dealScore ?? "—"}</td>
                  <td className="py-2">
                    <a
                      className="text-[var(--accent-2)]"
                      href={offerLink(offer.bookingUrl, {
                        origin,
                        destination,
                        departureDateTime: offer.flight.departureDateTime,
                        adults,
                        cabinClass,
                      })}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Abrir
                    </a>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </div>
  );
}
