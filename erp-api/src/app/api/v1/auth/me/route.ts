import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { serializeMe } from "@/modules/auth/serializer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const user = await getSessionUser(req);
  return json(serializeMe(user));
});
