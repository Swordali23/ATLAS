import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const goalSchema = z.object({
  name:          z.string().min(1),
  targetAmount:  z.number().positive(),
  currentAmount: z.number().min(0).default(0),
  deadline:      z.string().optional().nullable(),
  color:         z.string().default("#6366f1"),
  icon:          z.string().default("target"),
  accountId:     z.string().optional().nullable(),
});

export async function GET() {
  try {
    const goals = await prisma.savingsGoal.findMany({
      include: { account: { select: { id: true, name: true, balance: true } } },
      orderBy: { createdAt: "asc" },
    });
    return NextResponse.json(goals);
  } catch {
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { deadline, ...rest } = goalSchema.parse(body);
    const goal = await prisma.savingsGoal.create({
      data: { ...rest, deadline: deadline ? new Date(deadline) : null },
      include: { account: { select: { id: true, name: true, balance: true } } },
    });
    return NextResponse.json(goal, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.errors }, { status: 400 });
    }
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
