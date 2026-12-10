/**
 * auth.ts — Widget authentication with the Selligent backend.
 * Calls POST /api/v1/widget/init to exchange an API key for a widget JWT.
 */
import { getStoredVisitorId, saveVisitorId, saveToken, getToken, clearToken } from './storage';

export interface WidgetConfig {
  greeting: string;
  agentName: string;
  primaryColor: string;
  position: string;
  logoUrl: string | null;
  avatarUrl: string | null;
  inputPlaceholder: string;
  theme: string;
}

export interface InitResult {
  token: string;
  visitorId: string;
  config: WidgetConfig;
}

/**
 * Initialize the widget — call once on load.
 * Sends the API key to the backend and receives a widget JWT + config.
 */
export async function initWidget(apiKey: string, apiBase: string): Promise<InitResult> {
  const visitorId = getStoredVisitorId();

  const response = await fetch(`${apiBase}/api/v1/widget/init`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      apiKey,
      visitorId: visitorId ?? undefined,
      url: location.href,
      referrer: document.referrer || undefined,
      language: navigator.language || undefined,
    }),
  });

  if (!response.ok) {
    clearToken();
    const err = (await response.json().catch(() => ({}))) as {
      message?: string;
      error?: { message?: string };
    };
    throw new Error(err.error?.message ?? err.message ?? `Widget init failed (${response.status})`);
  }

  const data = unwrap<{
    widgetJwt: string;
    visitorId: string;
    config: WidgetConfig;
  }>(await response.json());

  // Persist for future visits
  saveVisitorId(data.visitorId);
  saveToken(data.widgetJwt);

  return {
    token: data.widgetJwt,
    visitorId: data.visitorId,
    config: data.config,
  };
}

/** The API wraps successful payloads in { success, data, meta } */
export function unwrap<T>(body: unknown): T {
  if (body && typeof body === 'object' && 'success' in body && 'data' in body) {
    return (body as { data: T }).data;
  }
  return body as T;
}

/** Get the stored widget token (for reconnection after page navigation) */
export { getToken };
