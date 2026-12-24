import { timingSafeEqual as cryptoTimingSafeEqual } from "node:crypto";
import { type NextRequest, NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { getEnv } from "./env";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown[];

  constructor(status: number, code: string, details: unknown[] = [], message?: string) {
    super(message ?? code);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const CSRF_COOKIE = "csrf_token";
const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export interface RouteContext<P extends Record<string, string> = Record<string, string>> {
  params: Promise<P>;
}

export type RouteHandler<P extends Record<string, string> = Record<string, string>> = (
  req: NextRequest,
  context: RouteContext<P>,
) => Promise<Response>;

interface RouteOptions {
  /** Set to false only for routes with their own authentication (public, webhooks). */
  csrf?: boolean;
}

/**
 * Wraps a route handler with the shared pipeline pieces: CSRF for mutations and
 * conversion of thrown errors into the documented error envelope.
 */
export function route<P extends Record<string, string> = Record<string, string>>(
  handler: RouteHandler<P>,
  options: RouteOptions = {},
): RouteHandler<P> {
  return async (req, context) => {
    try {
      if (options.csrf !== false) assertCsrf(req);
      return withNoStore(await handler(req, context));
    } catch (error) {
      return errorResponse(error);
    }
  };
}

export function json(data: unknown, init?: { status?: number; meta?: unknown }): NextResponse {
  const body = init?.meta === undefined ? { data } : { data, meta: init.meta };
  return NextResponse.json(body, { status: init?.status ?? 200 });
}

export function paged<T>(
  items: T[],
  meta: { page: number; limit: number; total: number },
): NextResponse {
  return json(items, {
    meta: { ...meta, totalPages: Math.max(1, Math.ceil(meta.total / meta.limit)) },
  });
}

export async function readJson<T = Record<string, unknown>>(
  req: NextRequest,
  maxBytes = 1_000_000,
): Promise<T> {
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new ApiError(413, "PAYLOAD_TOO_LARGE", [{ maxBytes }]);
  }

  const contentType = req.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new ApiError(415, "UNSUPPORTED_MEDIA_TYPE");
  }

  const text = await req.text();
  if (Buffer.byteLength(text, "utf8") > maxBytes) {
    throw new ApiError(413, "PAYLOAD_TOO_LARGE", [{ maxBytes }]);
  }
  if (!text.trim()) throw new ApiError(400, "BAD_JSON");

  try {
    return JSON.parse(text) as T;
  } catch {
    throw new ApiError(400, "BAD_JSON");
  }
}

export function listQuery(
  url: URL,
  defaults: { limit?: number } = {},
): { page: number; limit: number; skip: number; q?: string; sort?: string; order: "asc" | "desc" } {
  const page = clampInt(url.searchParams.get("page"), 1, 1);
  const limit = clampInt(url.searchParams.get("limit"), defaults.limit ?? 20, 100);
  const q = url.searchParams.get("q")?.trim() || undefined;
  const sort = url.searchParams.get("sort")?.trim() || undefined;
  const order = url.searchParams.get("order") === "asc" ? "asc" : "desc";
  return { page, limit, skip: (page - 1) * limit, q, sort, order };
}

function clampInt(raw: string | null, fallback: number, max: number): number {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return Math.min(Math.floor(parsed), max);
}

export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

export function assertCsrf(req: NextRequest): void {
  if (!MUTATING.has(req.method.toUpperCase())) return;

  const path = new URL(req.url).pathname;
  if (path.includes("/api/v1/public/") || path.includes("/api/v1/webhooks/")) return;

  const { APP_ORIGIN } = getEnv();
  const origin = req.headers.get("origin");
  if (!origin || origin !== APP_ORIGIN) {
    throw new ApiError(403, "CSRF_ORIGIN_MISMATCH");
  }

  const cookie = req.cookies.get(CSRF_COOKIE)?.value;
  const header = req.headers.get("x-csrf-token");
  if (!cookie || !header || !timingSafeEqual(cookie, header)) {
    throw new ApiError(403, "CSRF_INVALID");
  }
}

export function timingSafeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return cryptoTimingSafeEqual(left, right);
}

export function withNoStore(response: Response): Response {
  try {
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch {
    const headers = new Headers(response.headers);
    headers.set("Cache-Control", "no-store");
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }
}

export function errorResponse(error: unknown): NextResponse {
  if (error instanceof ApiError) {
    return NextResponse.json(
      {
        error: {
          code: error.code,
          message: error.message,
          details: error.details,
        },
      },
      { status: error.status, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      return errorEnvelope(409, "CONFLICT", "A record with these values already exists.", []);
    }
    if (error.code === "P2025") {
      return errorEnvelope(404, "NOT_FOUND", "Record not found.", []);
    }
    if (error.code === "P2003") {
      return errorEnvelope(409, "CONFLICT", "Related record does not exist.", []);
    }
  }

  console.error("[api] unhandled error", error);
  return errorEnvelope(500, "INTERNAL_ERROR", "Something went wrong.", []);
}

export function errorEnvelope(
  status: number,
  code: string,
  message: string,
  details: unknown[] = [],
): NextResponse {
  return NextResponse.json(
    { error: { code, message, details } },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export function requireJsonContentType(req: NextRequest): void {
  if (!(req.headers.get("content-type") ?? "").toLowerCase().includes("application/json")) {
    throw new ApiError(415, "UNSUPPORTED_MEDIA_TYPE");
  }
}
