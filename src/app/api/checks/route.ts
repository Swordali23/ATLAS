import { z } from "zod";
import { route } from "@/lib/server/api";
import { dismissCheck } from "@/lib/server/queries";

export const POST = route(async ({ body }) => {
  const { id, dismissed } = await body(z.object({ id: z.string().min(1).max(2000), dismissed: z.boolean() }));
  await dismissCheck(id, dismissed);
});
