import type { ErrorEvent } from '@sentry/nextjs';

/**
 * Strips PII and sensitive auth/payment headers before sending events to Sentry.
 */
export function sanitizeSentryEvent(event: ErrorEvent): ErrorEvent {
  if (event.user) {
    delete event.user.email;
    delete event.user.ip_address;
    delete event.user.username;
  }

  if (event.request) {
    delete event.request.cookies;
    if (event.request.headers) {
      const headers = { ...event.request.headers };
      delete headers.authorization;
      delete headers.cookie;
      delete headers['x-signature'];
      delete headers['x-admin-key'];
      event.request.headers = headers;
    }
  }

  return event;
}
