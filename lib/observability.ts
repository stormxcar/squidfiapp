import * as Sentry from "@sentry/react-native";

let initialized = false;
export function initObservability() {
  if (initialized) return;
  initialized = true;
  const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
  if (!dsn) return;
  Sentry.init({
    dsn,
    tracesSampleRate: 0.05,
    beforeSend: (event) => {
      // Financial notes, emails and request payloads are never sent to the crash vendor.
      delete event.user;
      delete event.request;
      delete event.breadcrumbs;
      delete event.extra;
      if (event.message) event.message = redact(event.message);
      return event;
    },
  });
}

export function captureException(error: unknown, operation?: string) {
  if (!process.env.EXPO_PUBLIC_SENTRY_DSN) return;
  Sentry.captureException(error instanceof Error ? error : new Error(String(error)), { tags: operation ? { operation } : undefined });
}

export function safeLog(level: "info" | "warn", message: string, operation?: string) {
  const clean = redact(message);
  if (__DEV__) console[level](`[${operation ?? "app"}] ${clean}`);
}

function redact(value: string) {
  return value.replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, "[email]").replace(/\b\+?\d[\d\s().-]{7,}\b/g, "[phone]").replace(/\b[0-9a-f]{8}-[0-9a-f-]{27,}\b/gi, "[id]");
}

initObservability();
