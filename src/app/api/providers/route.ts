import { NextResponse } from "next/server";
import { prisma } from "@/infrastructure/database/prisma";
import { requireUser } from "@/lib/api-auth";
import { getProviderRegistry } from "@/providers/_base/registry";

export async function GET() {
  const { error } = await requireUser();
  if (error) return error;

  const dbProviders = await prisma.provider.findMany({ orderBy: { name: "asc" } });
  const runtime = getProviderRegistry();
  const runtimeMap = new Map(runtime.map((p) => [p.id, p]));

  const providers = dbProviders.map((p) => {
    const rt = runtimeMap.get(p.slug);
    return {
      ...p,
      runtimeStatus: rt?.status ?? p.status,
      capabilitiesRuntime: rt?.capabilities ?? null,
    };
  });

  return NextResponse.json({
    providers,
    mode: process.env.PROVIDER_MODE ?? "mock",
  });
}
