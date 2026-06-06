import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();

    const existing = await prisma.transaction.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: "Introuvable" }, { status: 404 });

    const newType        = body.type        ?? existing.type;
    const newAmount      = body.amount      ?? existing.amount;
    const newAccountId   = body.accountId   ?? existing.accountId;
    const newToAccountId = body.toAccountId !== undefined ? (body.toAccountId || null) : existing.toAccountId;

    if (typeof newAmount !== "number" || newAmount <= 0) {
      return NextResponse.json({ error: "Le montant doit être un nombre positif" }, { status: 400 });
    }

    await prisma.$transaction(async (client) => {
      // Reverse old effects
      if (existing.type === "income") {
        await client.account.update({ where: { id: existing.accountId }, data: { balance: { decrement: existing.amount } } });
      } else if (existing.type === "expense") {
        await client.account.update({ where: { id: existing.accountId }, data: { balance: { increment: existing.amount } } });
      } else if (existing.type === "transfer" && existing.toAccountId) {
        await client.account.update({ where: { id: existing.accountId },   data: { balance: { increment: existing.amount } } });
        await client.account.update({ where: { id: existing.toAccountId }, data: { balance: { decrement: existing.amount } } });
      }

      // Apply new effects
      if (newType === "income") {
        await client.account.update({ where: { id: newAccountId }, data: { balance: { increment: newAmount } } });
      } else if (newType === "expense") {
        await client.account.update({ where: { id: newAccountId }, data: { balance: { decrement: newAmount } } });
      } else if (newType === "transfer" && newToAccountId) {
        await client.account.update({ where: { id: newAccountId },   data: { balance: { decrement: newAmount } } });
        await client.account.update({ where: { id: newToAccountId }, data: { balance: { increment: newAmount } } });
      }

      await client.transaction.update({
        where: { id },
        data: {
          type:        newType,
          amount:      newAmount,
          description: body.description ?? existing.description,
          category:    body.category    ?? existing.category,
          date:        body.date ? new Date(body.date) : existing.date,
          accountId:   newAccountId,
          toAccountId: newToAccountId,
          notes:       body.notes !== undefined ? body.notes : existing.notes,
        },
      });
    });

    const updated = await prisma.transaction.findUnique({
      where: { id },
      include: { account: { select: { name: true, color: true } } },
    });
    return NextResponse.json(updated);
  } catch {
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const tx = await prisma.transaction.findUnique({ where: { id } });
    if (!tx) return NextResponse.json({ error: "Introuvable" }, { status: 404 });

    await prisma.$transaction(async (client) => {
      await client.transaction.delete({ where: { id } });
      if (tx.type === "income") {
        await client.account.update({ where: { id: tx.accountId }, data: { balance: { decrement: tx.amount } } });
      } else if (tx.type === "expense") {
        await client.account.update({ where: { id: tx.accountId }, data: { balance: { increment: tx.amount } } });
      } else if (tx.type === "transfer" && tx.toAccountId) {
        await client.account.update({ where: { id: tx.accountId },   data: { balance: { increment: tx.amount } } });
        await client.account.update({ where: { id: tx.toAccountId }, data: { balance: { decrement: tx.amount } } });
      }
    });

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
