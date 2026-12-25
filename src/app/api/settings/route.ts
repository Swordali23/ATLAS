import { z } from "zod";
import { route } from "@/lib/server/api";
import { prisma } from "@/lib/prisma";

const KEY = /^(allocation:target|mapping:.{1,2000}|import:lastAccount|retirement|mortgage|outlook)$/;

export const GET = route(async ({ query }) => {
  const key = query.get("key") ?? "";
  const s = KEY.test(key) ? await prisma.setting.findUnique({ where: { key } }) : null;
  return { value: s ? JSON.parse(s.value) : null };
});
export const PUT = route(async ({ body }) => {
  const { key, value } = await body(z.object({ key: z.string().regex(KEY), value: z.unknown() }));
  const json = JSON.stringify(value ?? null);
  await prisma.setting.upsert({ where: { key }, update: { value: json }, create: { key, value: json } });
});
