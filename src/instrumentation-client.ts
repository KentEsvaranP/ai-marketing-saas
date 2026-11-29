import * as Sentry from "@sentry/nextjs";

// Layer 12: browser error tracking (public DSN is safe to expose).
if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
  Sentry.init({ dsn: process.env.NEXT_PUBLIC_SENTRY_DSN, tracesSampleRate: 0.1, sendDefaultPii: false });
}
