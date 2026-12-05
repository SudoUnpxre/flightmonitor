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

  const { searchParams } = new URL(request.url);
  const sort = searchParams.get("sort") ?? "price";
  const airline = searchParams.get("airline");
  const maxStops = searchParams.get("maxStops");
  const provider = searchParams.get("provider");

  const offers = await prisma.flightOffer.findMany({
    where: {
      searchId: id,
      ...(airline ? { flight: { airline: { contains: airline, mode: "insensitive" } } } : {}),
      ...(maxStops ? { flight: { stops: { lte: Number(maxStops) } } } : {}),
      ...(provider ? { providerSlug: provider } : {}),
    },
    include: { flight: true, provider: true },
    orderBy:
      sort === "duration"
        ? { flight: { durationMinutes: "asc" } }
        : sort === "stops"
          ? { flight: { stops: "asc" } }
          : sort === "score"
            ? { dealScore: "desc" }
            : { totalPrice: "asc" },
    take: 100,
  });

  return NextResponse.json({ offers });
}
