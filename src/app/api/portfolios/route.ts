import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const PORTFOLIO_TYPES = ["PEA", "CTO", "CRYPTO", "EPARGNE", "ASSURANCE_VIE", "OTHER"] as const;

const portfolioSchema = z.object({
  name: z.string().min(1),
  type: z.enum(PORTFOLIO_TYPES),
  description: z.string().optional(),
  currency: z.string().default("EUR"),
  color: z.string().default("#10b981"),
  assuranceVie: z.object({
    assureur: z.string().min(1),
    dateOuverture: z.string(),
    versementsTotal: z.number().default(0),
    valeurRachat: z.number().default(0),
    tauxRendement: z.number().optional(),
    typeFond: z.enum(["euros", "UC", "mixte"]).default("mixte"),
    fraisGestion: z.number().default(0.8),
  }).optional(),
});

export async function GET() {
  try {
    const portfolios = await prisma.portfolio.findMany({
      where: { isArchived: false },
      include: {
        holdings: true,
        assuranceVie: true,
        _count: { select: { transactions: true } },
      },
      orderBy: { createdAt: "asc" },
    });
    return NextResponse.json(portfolios);
  } catch {
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { assuranceVie, ...portfolioData } = portfolioSchema.parse(body);
    const portfolio = await prisma.portfolio.create({
      data: {
        ...portfolioData,
        ...(assuranceVie && {
          assuranceVie: {
            create: {
              ...assuranceVie,
              dateOuverture: new Date(assuranceVie.dateOuverture),
            },
          },
        }),
      },
      include: { assuranceVie: true },
    });
    return NextResponse.json(portfolio, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.errors }, { status: 400 });
    }
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
