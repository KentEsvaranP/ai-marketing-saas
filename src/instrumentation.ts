import * as Sentry from "@sentry/nextjs";

/** Layer 12: server + edge error tracking. Disabled when SENTRY_DSN is not set. */
export async function register() {
  if (!process.env.SENTRY_DSN) return;
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
    release: process.env.VERCEL_GIT_COMMIT_SHA,
    tracesSampleRate: 0.2,
    sendDefaultPii: false,
    beforeSend(event) {
      // Never ship request bodies (prompts may contain customer data) or cookies.
      if (event.request) { delete event.request.data; delete event.request.cookies; }
      return event;
    }
  });
}

export const onRequestError = Sentry.captureRequestError;
