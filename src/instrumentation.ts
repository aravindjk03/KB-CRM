import type { Instrumentation } from "next";

/** Runs once when a server starts. Skipped while building, when there is no configuration yet (Docker image build). */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PHASE !== "phase-production-build") {
    const { enforceEnv } = await import("./lib/env");
    enforceEnv("web server");
  }
}

/** Errors nobody caught (pages, layouts, routes without their own handling), logged with the request id. */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { logError } = await import("./lib/log");
    const id = request.headers["x-request-id"];
    const digest = typeof error === "object" && error !== null && "digest" in error ? String(error.digest) : undefined;
    // The route pattern, not the real path: portal and calendar addresses contain access tokens
    logError("request.unhandled", error, { requestId: Array.isArray(id) ? id[0] : id, method: request.method, route: context.routePath, routeType: context.routeType, digest });
  }
};
