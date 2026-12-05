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

  const dispatch = await dispatchSearchRun(id, "manual");
  if (dispatch.mode === "queued") {
    return NextResponse.json({ queued: true, inline: false });
  }
  return NextResponse.json({
    queued: false,
    inline: true,
    ...dispatch.result,
  });
}
