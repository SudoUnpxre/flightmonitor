import { NextResponse } from "next/server";
import { z } from "zod";
import { clampMonitoringIntervalMinutes } from "@/config/runtime";
import { prisma } from "@/infrastructure/database/prisma";
import { requireUser } from "@/lib/api-auth";
import { updateSearchSchema } from "@/modules/searches/schemas";
import {
  scheduleSearchMonitoring,
  unscheduleSearchMonitoring,
} from "@/infrastructure/queue/queues";

type Params = { params: Promise<{ id: string }> };

async function ownedSearch(userId: string, id: string) {
  return prisma.search.findFirst({ where: { id, userId } });
}

export async function GET(_request: Request, { params }: Params) {
  const { session, error } = await requireUser();
  if (error) return error;
  const { id } = await params;

  const search = await prisma.search.findFirst({
    where: { id, userId: session!.user.id },
    include: {
      airports: true,
      alerts: { orderBy: { triggeredAt: "desc" }, take: 20 },
      searchRuns: { orderBy: { createdAt: "desc" }, take: 10 },
      offers: {
        orderBy: [{ totalPrice: "asc" }, { collectedAt: "desc" }],
        take: 50,
        include: { flight: true, provider: true },
      },
    },
  });

  if (!search) {
    return NextResponse.json({ error: "Busca não encontrada" }, { status: 404 });
  }

  return NextResponse.json({ search });
}

export async function PATCH(request: Request, { params }: Params) {
  const { session, error } = await requireUser();
  if (error) return error;
  const { id } = await params;

  const existing = await ownedSearch(session!.user.id, id);
  if (!existing) {
    return NextResponse.json({ error: "Busca não encontrada" }, { status: 404 });
  }

  try {
    const body = await request.json();
    const data = updateSearchSchema.parse(body);

    const search = await prisma.search.update({
      where: { id },
      data: {
        ...(data.targetPrice !== undefined ? { targetPrice: data.targetPrice } : {}),
        ...(data.maxPrice !== undefined ? { maxPrice: data.maxPrice } : {}),
        ...(data.monitoringEnabled !== undefined
          ? { monitoringEnabled: data.monitoringEnabled }
          : {}),
        ...(data.monitoringInterval !== undefined
          ? {
              monitoringInterval: clampMonitoringIntervalMinutes(
                data.monitoringInterval,
              ),
            }
          : {}),
        ...(data.alertCooldownMinutes !== undefined
          ? { alertCooldownMinutes: data.alertCooldownMinutes }
          : {}),
        ...(data.alertRules
          ? {
              alertRules: {
                ...((existing.alertRules as object) ?? {}),
                ...data.alertRules,
              },
            }
          : {}),
        ...(data.directOnly !== undefined ? { directOnly: data.directOnly } : {}),
        ...(data.checkedBaggage !== undefined
          ? { checkedBaggage: data.checkedBaggage }
          : {}),
      },
    });

    try {
      if (search.monitoringEnabled) {
        await scheduleSearchMonitoring(search.id, search.monitoringInterval);
      } else {
        await unscheduleSearchMonitoring(search.id);
      }
    } catch {
      // redis opcional
    }

    return NextResponse.json({ search });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });
    }
    return NextResponse.json({ error: "Falha ao atualizar" }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  const { session, error } = await requireUser();
  if (error) return error;
  const { id } = await params;

  const existing = await ownedSearch(session!.user.id, id);
  if (!existing) {
    return NextResponse.json({ error: "Busca não encontrada" }, { status: 404 });
  }

  try {
    await unscheduleSearchMonitoring(id);
  } catch {
    // ignore
  }

  await prisma.search.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
