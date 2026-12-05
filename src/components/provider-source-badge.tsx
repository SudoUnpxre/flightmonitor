type Props = {
  providerSlug: string;
};

export function ProviderSourceBadge({ providerSlug }: Props) {
  if (providerSlug === "mock") {
    return (
      <span className="inline-flex items-center rounded bg-[rgba(227,179,65,0.2)] px-2 py-0.5 text-xs font-semibold text-[var(--warning)]">
        SIMULADO
      </span>
    );
  }
  if (providerSlug === "duffel") {
    return (
      <span className="inline-flex items-center rounded bg-[rgba(31,157,122,0.2)] px-2 py-0.5 text-xs font-semibold text-[var(--accent)]">
        LIVE · Duffel
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded bg-[rgba(61,184,255,0.15)] px-2 py-0.5 text-xs font-semibold text-[var(--accent-2)]">
      {providerSlug}
    </span>
  );
}
