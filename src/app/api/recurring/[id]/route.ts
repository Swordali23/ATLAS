import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await request.json();
  const item = await prisma.recurringTransaction.update({
    where: { id },
    data: body,
    include: { account: { select: { id: true, name: true, color: true } } },
  });
  return NextResponse.json(item);
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  await prisma.recurringTransaction.delete({ where: { id } });
  return NextResponse.json({ success: true });
}
