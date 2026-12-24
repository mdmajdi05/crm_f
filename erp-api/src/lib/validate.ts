import { type ContextRunner, matchedData, validationResult } from "express-validator";
import type { NextRequest } from "next/server";
import { ApiError, readJson } from "./handler";

interface ValidationOptions {
  maxBytes?: number;
}

/**
 * Runs express-validator chains against a plain object instead of an Express
 * request. Only fields declared by the chains reach the service (matchedData),
 * so mass assignment is impossible.
 */
export async function validate<T>(
  req: NextRequest,
  rules: ContextRunner[],
  params: Record<string, string> = {},
  options: ValidationOptions = {},
): Promise<T> {
  const hasBody =
    !["GET", "HEAD", "DELETE"].includes(req.method) &&
    rules.some((rule) => {
      const locations = (rule as unknown as { builder?: { locations?: string[] } }).builder
        ?.locations;
      return locations?.includes("body");
    });
  const body = hasBody ? await readJson(req, options.maxBytes) : {};
  const query = Object.fromEntries(new URL(req.url).searchParams);

  const input = {
    body,
    query,
    params,
    method: req.method,
    headers: Object.fromEntries(req.headers.entries()),
  } as unknown as Parameters<ContextRunner["run"]>[0];

  for (const rule of rules) await rule.run(input);

  const result = validationResult(input);
  if (!result.isEmpty()) {
    const details = result.array().map((error) => ({
      field: "path" in error ? error.path : "",
      message: error.msg,
    }));
    throw new ApiError(422, "VALIDATION_ERROR", details);
  }

  return matchedData(input) as T;
}
