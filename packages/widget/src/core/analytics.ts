/**
 * analytics.ts — lightweight widget event tracking.
 * Uses navigator.sendBeacon for non-blocking fire-and-forget analytics.
 * Falls back to fetch() if sendBeacon is not available.
 */

let apiBase = '';
let visitorId = '';
let sessionStart = Date.now();

export function initAnalytics(base: string, visitor: string): void {
  apiBase = base;
  visitorId = visitor;
  sessionStart = Date.now();
}

function send(event: string, data: Record<string, unknown> = {}): void {
  // Only track in production — skip on localhost
  if (!apiBase || location.hostname === 'localhost') return;

  const payload = JSON.stringify({
    event,
    visitorId,
    url: location.href,
    timestamp: new Date().toISOString(),
    ...data,
  });

  const endpoint = `${apiBase}/api/v1/widget/analytics`;

  if (navigator.sendBeacon) {
    navigator.sendBeacon(endpoint, new Blob([payload], { type: 'application/json' }));
  } else {
    // Fallback — best effort, no await
    fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
    }).catch(() => {});
  }
}

/** Widget script was loaded and rendered on page */
export function trackImpression(): void {
  send('widget_impression');
}

/** User opened the chat window */
export function trackOpen(): void {
  send('widget_open', { sessionDurationMs: Date.now() - sessionStart });
}

/** User closed the chat window */
export function trackClose(): void {
  send('widget_close', { sessionDurationMs: Date.now() - sessionStart });
}

/** User sent a message */
export function trackMessage(): void {
  send('widget_message_sent');
}
