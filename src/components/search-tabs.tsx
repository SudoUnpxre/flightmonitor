import Link from "next/link";

type Props = {
  searchId: string;
  active: "resumo" | "melhores" | "sites";
};

export function SearchTabs({ searchId, active }: Props) {
  const base = `/dashboard/search/${searchId}`;
  const tabs = [
    { id: "resumo" as const, href: base, label: "Resumo" },
    { id: "melhores" as const, href: `${base}/melhores`, label: "Melhores preços" },
    { id: "sites" as const, href: `${base}/sites`, label: "Todos os sites" },
  ];

  return (
    <nav
      className="flex flex-wrap gap-2 border-b border-[var(--border)] pb-3"
      aria-label="Seções da busca"
    >
      {tabs.map((tab) => {
        const isActive = tab.id === active;
        return (
          <Link
            key={tab.id}
            href={tab.href}
            className={
              isActive
                ? "rounded-lg bg-[rgba(31,157,122,0.18)] px-3 py-2 text-sm font-semibold text-[var(--accent)]"
                : "rounded-lg px-3 py-2 text-sm text-[var(--muted)] hover:bg-[rgba(255,255,255,0.04)] hover:text-white"
            }
            aria-current={isActive ? "page" : undefined}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
