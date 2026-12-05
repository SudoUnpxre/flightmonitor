import {
  buildAllSiteSearchLinks,
  type BookingLinkInput,
  type SiteSearchLink,
} from "@/lib/booking-links";

const CATEGORY_LABEL: Record<SiteSearchLink["category"], string> = {
  comparadores: "Comparadores",
  otas: "Agências e OTAs",
  companhias: "Companhias aéreas",
  outros: "Alertas e promoções",
};

type Props = {
  input: BookingLinkInput;
  /** true quando o preço do app veio do Mock (não bate com sites reais) */
  simulatedMonitoring?: boolean;
};

export function CompareSitesPanel({ input, simulatedMonitoring = false }: Props) {
  const links = buildAllSiteSearchLinks(input);
  const groups = (["comparadores", "otas", "companhias", "outros"] as const).map(
    (category) => ({
      category,
      label: CATEGORY_LABEL[category],
      items: links.filter((l) => l.category === category),
    }),
  );

  return (
    <section className="card space-y-4">
      <div>
        <h2 className="text-xl font-semibold">Conferir preço real nos sites</h2>
        <p className="muted mt-1 text-sm">
          Cada botão abre a busca de{" "}
          <strong>
            {input.origin.toUpperCase()} → {input.destination.toUpperCase()}
          </strong>{" "}
          com as mesmas datas. O preço que você vê <em>dentro do site</em> é o
          preço real daquele site.
        </p>
        {simulatedMonitoring ? (
          <p className="mt-2 rounded-lg border border-[rgba(227,179,65,0.35)] bg-[rgba(227,179,65,0.1)] px-3 py-2 text-sm text-[var(--warning)]">
            O valor mostrado no app agora é <strong>Mock (simulado)</strong> —
            ele <strong>não</strong> vem do Kayak, Decolar, Google Flights etc.
            Use os botões abaixo para ver o preço de verdade em cada site.
          </p>
        ) : (
          <p className="muted mt-2 text-sm">
            O preço monitorado no app vem só dos providers conectados (ex.:
            Duffel). Estes links são para cruzar com outros sites.
          </p>
        )}
      </div>

      {groups.map((group) => (
        <div key={group.category} className="space-y-2">
          <h3 className="text-sm font-semibold uppercase tracking-[0.08em] text-[var(--muted)]">
            {group.label}
          </h3>
          <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
            {group.items.map((site) => (
              <a
                key={site.slug}
                href={site.url}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[rgba(11,18,32,0.35)] px-3 py-3 text-sm transition hover:border-[var(--accent-2)]"
              >
                <span className="font-medium">{site.name}</span>
                <span className="muted text-xs">
                  {site.kind === "search" ? "Ver preço →" : "Abrir site →"}
                </span>
              </a>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}
