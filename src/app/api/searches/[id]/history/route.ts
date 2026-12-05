import { NextResponse } from "next/server";
import { prisma } from "@/infrastructure/database/prisma";
import { requireUser } from "@/lib/api-auth";

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
  const { session, error } = await requireUser();
  if (error) return error;
  const { id } = await params;

  const search = await prisma.search.findFirst({
    where: { id, userId: session!.user.id },
  });
  if (!search) {
    return NextResponse.json({ error: "Busca não encontrada" }, { status: 404 });
  }

  const range = new URL(request.url).searchParams.get("range") ?? "30d";
  const now = Date.now();
  const rangeMs: Record<string, number | null> = {
    "24h": 24 * 60 * 60 * 1000,
    "7d": 7 * 24 * 60 * 60 * 1000,
    "30d": 30 * 24 * 60 * 60 * 1000,
    "90d": 90 * 24 * 60 * 60 * 1000,
    all: null,
  };
  const window = range in rangeMs ? rangeMs[range] : rangeMs["30d"];

  const history = await prisma.priceHistory.findMany({
    where: {
      searchId: id,
      ...(window
        ? { timestamp: { gte: new Date(now - window) } }
        : {}),
    },
    orderBy: { timestamp: "asc" },
    take: 2000,
  });

  const prices = history.map((h) => Number(h.price));
  const summary = {
    current: prices.at(-1) ?? null,
    min: prices.length ? Math.min(...prices) : null,
    max: prices.length ? Math.max(...prices) : null,
    avg: prices.length
      ? prices.reduce((a, b) => a + b, 0) / prices.length
      : null,
  };

  return NextResponse.json({ history, summary, range });
}
