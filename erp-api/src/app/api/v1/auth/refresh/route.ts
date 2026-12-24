import { REFRESH_COOKIE, rotateSession, setSessionCookies } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { serializeMe } from "@/modules/auth/serializer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = route(async (req) => {
  const refreshToken = req.cookies.get(REFRESH_COOKIE)?.value;
  const { user, tokens } = await rotateSession(refreshToken);

  const response = json(serializeMe(user));
  setSessionCookies(response, tokens);
  return response;
});
