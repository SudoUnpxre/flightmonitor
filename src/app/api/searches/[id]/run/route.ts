import { NextResponse } from "next/server";
import { prisma } from "@/infrastructure/database/prisma";
import { requireUser } from "@/lib/api-auth";
import { dispatchSearchRun } from "@/modules/searches/run";

type Params = { params: Promise<{ id: string }> };

export async function POST(_request: Request, { params }: Params) {
  const { session, error } = await requireUser();
  if (error) return error;
  const { id } = await params;

  const search = await prisma.search.findFirst({
    where: { id, userId: session!.user.id },
  });
  if (!search) {
    return NextResponse.json({ error: "Busca não encontrada" }, { status: 404 });
  }

  try {
    const dispatch = await dispatchSearchRun(id, "manual");
    if (dispatch.mode === "queued") {
      return NextResponse.json({ queued: true, inline: false });
    }

    const offersCount = await prisma.flightOffer.count({ where: { searchId: id } });
    const latest = await prisma.search.findUnique({
      where: { id },
      select: { currentLowestPrice: true, lastDealScore: true },
    });

    return NextResponse.json({
      queued: false,
      inline: true,
      searchRunId: dispatch.result.searchRunId,
      status: dispatch.result.status,
      offersCount,
      currentLowestPrice: latest?.currentLowestPrice ?? null,
      lastDealScore: latest?.lastDealScore ?? null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Falha ao executar busca";
    const status = message.includes("já em execução") ? 409 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
