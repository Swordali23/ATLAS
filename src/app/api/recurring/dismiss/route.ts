import { z } from "zod";
import { route } from "@/lib/server/api";
import { prisma } from "@/lib/prisma";

export const POST = route(async ({ body }) => {
  const { key } = await body(z.object({ key: z.string().min(1).max(200) }));
  const s = await prisma.setting.findUnique({ where: { key: "recurring:dismissed" } });
  const value = JSON.stringify([...new Set([...(s ? JSON.parse(s.value) : []), key])]);
  await prisma.setting.upsert({ where: { key: "recurring:dismissed" }, update: { value }, create: { key: "recurring:dismissed", value } });
});
