import { NextResponse } from "next/server";
import { prisma } from "@/infrastructure/database/prisma";
import { requireUser } from "@/lib/api-auth";
import { enqueueSearchRun } from "@/infrastructure/queue/queues";
import { runSearchPipeline } from "@/modules/searches/orchestrator";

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
    await enqueueSearchRun(id, "manual");
    return NextResponse.json({ queued: true });
  } catch {
    const result = await runSearchPipeline(id, "manual-inline");
    return NextResponse.json({ queued: false, inline: true, ...result });
  }
}
