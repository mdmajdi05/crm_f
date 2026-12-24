import { newCsrfToken, setCsrfCookie } from "@/lib/auth";
import { CSRF_COOKIE, json, route } from "@/lib/handler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const token = req.cookies.get(CSRF_COOKIE)?.value || newCsrfToken();
  const response = json({ csrfToken: token });
  setCsrfCookie(response, token);
  return response;
});
