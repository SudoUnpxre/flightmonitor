import { NextResponse } from "next/server";
import { prisma } from "@/infrastructure/database/prisma";
import { requireUser } from "@/lib/api-auth";
import { scheduleSearchMonitoring } from "@/infrastructure/queue/queues";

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

  const updated = await prisma.search.update({
    where: { id },
    data: { monitoringEnabled: true, status: "ACTIVE" },
  });

  try {
    await scheduleSearchMonitoring(id, updated.monitoringInterval);
  } catch {
    // ignore
  }

  return NextResponse.json({ search: updated });
}
