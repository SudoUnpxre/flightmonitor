import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/infrastructure/database/prisma";
import { redisPing } from "@/infrastructure/redis/client";
import { auth } from "@/lib/auth";
import { StatCard } from "@/components/ui/stat-card";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const session = await auth();
  if (session?.user.role !== "ADMIN") redirect("/dashboard");

  let database: "ok" | "error" = "error";
  try {
    await prisma.$queryRaw`SELECT 1`;
    database = "ok";
  } catch {
    database = "error";
  }
  const redis = await redisPing();

  const [searches, providers, notifications, errors] = await Promise.all([
    prisma.search.count(),
    prisma.provider.count(),
    prisma.notification.count(),
    prisma.providerRun.count({ where: { status: { in: ["FAILED", "TIMEOUT"] } } }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold">Admin</h1>
        <p className="muted">Saúde do sistema e operação.</p>
      </div>

      <div className="grid-stats">
        <StatCard
          label="PostgreSQL"
          value={database.toUpperCase()}
          tone={database === "ok" ? "good" : "bad"}
        />
        <StatCard
          label="Redis"
          value={redis.toUpperCase()}
          tone={redis === "ok" ? "good" : "bad"}
          hint={redis !== "ok" ? "Workers/filas degradados; busca inline ativa" : undefined}
        />
        <StatCard label="Buscas" value={String(searches)} />
        <StatCard label="Providers" value={String(providers)} />
        <StatCard label="Notificações" value={String(notifications)} />
        <StatCard label="Erros provider" value={String(errors)} tone={errors ? "bad" : "default"} />
      </div>

      <div className="flex flex-wrap gap-3">
        <Link className="btn btn-secondary" href="/admin/providers">
          Providers
        </Link>
        <Link className="btn btn-secondary" href="/api/health">
          Health JSON
        </Link>
      </div>
    </div>
  );
}
