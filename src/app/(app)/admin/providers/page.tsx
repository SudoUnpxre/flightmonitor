import { redirect } from "next/navigation";
import { prisma } from "@/infrastructure/database/prisma";
import { auth } from "@/lib/auth";
import { getProviderRegistry } from "@/providers/_base/registry";

export const dynamic = "force-dynamic";

export default async function AdminProvidersPage() {
  const session = await auth();
  if (session?.user.role !== "ADMIN") redirect("/dashboard");

  const providers = await prisma.provider.findMany({ orderBy: { name: "asc" } });
  const runtime = getProviderRegistry();
  const runtimeMap = new Map(runtime.map((p) => [p.id, p]));

  const recentRuns = await prisma.providerRun.groupBy({
    by: ["providerId", "status"],
    _count: { _all: true },
    _avg: { durationMs: true },
  });

  const lastRuns = await prisma.providerRun.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
    include: { provider: true },
  });
  const lastByProvider = new Map<string, (typeof lastRuns)[number]>();
  for (const run of lastRuns) {
    if (!lastByProvider.has(run.providerId)) {
      lastByProvider.set(run.providerId, run);
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-semibold">Providers</h1>
      <p className="muted">
        Modo atual: <strong>{process.env.PROVIDER_MODE ?? "mock"}</strong>
        {process.env.PROVIDERS_ENABLED
          ? ` · allowlist: ${process.env.PROVIDERS_ENABLED}`
          : null}
        . Tokens nunca são exibidos nesta tela.
      </p>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[960px] text-left text-sm">
          <thead className="muted">
            <tr>
              <th className="pb-2">Provider</th>
              <th className="pb-2">Categoria</th>
              <th className="pb-2">Status DB</th>
              <th className="pb-2">Runtime</th>
              <th className="pb-2">Última execução</th>
              <th className="pb-2">Latência</th>
              <th className="pb-2">Resultados</th>
              <th className="pb-2">Último erro</th>
              <th className="pb-2">Runs</th>
            </tr>
          </thead>
          <tbody>
            {providers.map((p) => {
              const rt = runtimeMap.get(p.slug);
              const runs = recentRuns.filter((r) => r.providerId === p.id);
              const ok = runs.find((r) => r.status === "SUCCESS")?._count._all ?? 0;
              const fail =
                (runs.find((r) => r.status === "FAILED")?._count._all ?? 0) +
                (runs.find((r) => r.status === "TIMEOUT")?._count._all ?? 0);
              const last = lastByProvider.get(p.id);
              const avgLatency = runs.find((r) => r.status === "SUCCESS")?._avg.durationMs;
              return (
                <tr key={p.id} className="border-t border-[var(--border)]">
                  <td className="py-2">
                    <p className="font-medium">{p.name}</p>
                    <p className="muted text-xs">{p.slug}</p>
                  </td>
                  <td className="py-2">{p.category}</td>
                  <td className="py-2">
                    <span
                      className={`badge ${
                        p.status === "AVAILABLE"
                          ? "badge-ok"
                          : p.status === "NOT_CONFIGURED"
                            ? "badge-warn"
                            : "badge-err"
                      }`}
                    >
                      {p.status}
                    </span>
                  </td>
                  <td className="py-2">{rt?.status ?? "—"}</td>
                  <td className="py-2">
                    {last
                      ? `${last.status} · ${last.createdAt.toLocaleString("pt-BR")}`
                      : "—"}
                  </td>
                  <td className="py-2">
                    {last?.durationMs != null
                      ? `${last.durationMs} ms`
                      : avgLatency != null
                        ? `${Math.round(avgLatency)} ms avg`
                        : p.avgLatencyMs != null
                          ? `${p.avgLatencyMs} ms`
                          : "—"}
                  </td>
                  <td className="py-2">{last?.resultsCount ?? "—"}</td>
                  <td className="py-2 max-w-[220px] truncate" title={last?.errorMessage ?? p.lastError ?? ""}>
                    {last?.errorMessage ?? p.lastError ?? "—"}
                  </td>
                  <td className="py-2">
                    OK {ok} · Fail {fail}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
