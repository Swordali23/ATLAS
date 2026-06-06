import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const avSchema = z.object({
  assureur: z.string().min(1),
  dateOuverture: z.string(),
  versementsTotal: z.number().default(0),
  valeurRachat: z.number().default(0),
  tauxRendement: z.number().optional().nullable(),
  typeFond: z.enum(["euros", "UC", "mixte"]).default("mixte"),
  fraisGestion: z.number().default(0.8),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const data = avSchema.parse(body);

    const av = await prisma.assuranceVie.upsert({
      where: { portfolioId: id },
      update: { ...data, dateOuverture: new Date(data.dateOuverture) },
      create: { portfolioId: id, ...data, dateOuverture: new Date(data.dateOuverture) },
    });
    return NextResponse.json(av);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.errors }, { status: 400 });
    }
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
