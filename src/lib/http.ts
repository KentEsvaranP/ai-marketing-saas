import "server-only";
import * as Sentry from "@sentry/nextjs";
import { log } from "@/lib/logger";

/** Typed API errors so every route returns the RIGHT status code (Layer 2). */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public headers: Record<string, string> = {}
  ) {
    super(message);
  }
}

export const badRequest = (m = "Invalid input") => new ApiError(400, m);
export const unauthorized = () => new ApiError(401, "Login required");
export const forbidden = (m = "Not allowed") => new ApiError(403, m);
export const notFound = (m = "Not found") => new ApiError(404, m);

export function json(data: unknown, init: ResponseInit = {}) {
  return Response.json(data, init);
}

type Handler<C> = (req: Request, ctx: C) => Promise<Response>;

/**
 * Wraps a route: known errors -> clean status + message; unknown errors ->
 * generic 500 to the user, full details to logs and Sentry (Layers 2 & 12).
 */
export function route<C = unknown>(handler: Handler<C>): Handler<C> {
  return async (req, ctx) => {
    const requestId = req.headers.get("x-request-id") ?? crypto.randomUUID();
    try {
      return await handler(req, ctx);
    } catch (err) {
      if (err instanceof ApiError) {
        return Response.json(
          { error: err.message, requestId },
          { status: err.status, headers: err.headers }
        );
      }
      log.error("unhandled_route_error", { requestId, url: req.url, err: String(err) });
      Sentry.captureException(err, { tags: { requestId } });
      return Response.json(
        { error: "Something went wrong. Please try again.", requestId },
        { status: 500 }
      );
    }
  };
}

export async function parseJson<T>(req: Request, schema: { parse: (v: unknown) => T }): Promise<T> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw badRequest("Body must be valid JSON");
  }
  try {
    return schema.parse(body);
  } catch (e) {
    const issues = (e as { issues?: { path: (string | number)[]; message: string }[] }).issues;
    throw badRequest(issues?.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") || "Invalid input");
  }
}

export function clientIp(req: Request): string {
  return (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "anon";
}
