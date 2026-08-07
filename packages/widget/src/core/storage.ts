/**
 * storage.ts — localStorage-based visitor persistence.
 * Stores visitor ID and active conversation ID across page loads.
 */

const VISITOR_KEY = 'slg_visitor_id';
const SESSION_KEY = 'slg_session_id';
const TOKEN_KEY = 'slg_widget_jwt';

/** Get existing visitor ID or null (creation is handled by auth.ts after /init) */
export function getStoredVisitorId(): string | null {
  try {
    return localStorage.getItem(VISITOR_KEY);
  } catch {
    return null;
  }
}

/** Persist visitor ID returned by the backend */
export function saveVisitorId(visitorId: string): void {
  try {
    localStorage.setItem(VISITOR_KEY, visitorId);
  } catch {
    // localStorage may be blocked in private/incognito; silently ignore
  }
}

/** Persist the active conversation ID so returning visitors resume chat */
export function saveSession(conversationId: string): void {
  try {
    sessionStorage.setItem(SESSION_KEY, conversationId);
  } catch {
    // ignore
  }
}

/** Retrieve the saved conversation ID for this browser session */
export function getSession(): string | null {
  try {
    return sessionStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

/** Clear session (on conversation close) */
export function clearSession(): void {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}

/** Store widget JWT */
export function saveToken(jwt: string): void {
  try {
    sessionStorage.setItem(TOKEN_KEY, jwt);
  } catch {
    // ignore
  }
}

/** Retrieve stored widget JWT */
export function getToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

/** Clear stored token */
export function clearToken(): void {
  try {
    sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore
  }
}
