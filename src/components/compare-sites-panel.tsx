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
  monitoredPrice?: string | null;
  monitoredProvider?: string | null;
};

export function CompareSitesPanel({
  input,
  monitoredPrice,
  monitoredProvider,
}: Props) {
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
        <h2 className="text-xl font-semibold">Comparar em todos os sites</h2>
        <p className="muted mt-1 text-sm">
          Abra a mesma rota ({input.origin.toUpperCase()} →{" "}
          {input.destination.toUpperCase()}) em cada site para ver o preço real
          lá. O app só captura preço automático dos providers conectados
          {monitoredProvider ? ` (agora: ${monitoredProvider}` : ""}
          {monitoredPrice ? ` · ${monitoredPrice}` : ""}
          {monitoredProvider ? ")" : ""}.
        </p>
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
                  {site.kind === "search" ? "Buscar →" : "Abrir site →"}
                </span>
              </a>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}
