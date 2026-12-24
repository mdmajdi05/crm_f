import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { getProfile, updateProfile } from "@/modules/users/profile";
import { profileRules } from "@/modules/users/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const user = await getSessionUser(req);
  return json(await getProfile(user.id));
});

export const PATCH = route(async (req) => {
  const user = await getSessionUser(req);
  const input = await validate<{ name?: string; phone?: string }>(req, profileRules);
  return json(await updateProfile(user.id, input));
});
