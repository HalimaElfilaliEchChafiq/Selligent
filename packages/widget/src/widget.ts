/**
 * widget.ts — Selligent Chat Widget entry point.
 *
 * Reads configuration from the <script> tag's data attributes,
 * creates a Shadow DOM host on document.body,
 * authenticates with the backend,
 * establishes a WebSocket connection,
 * and renders the Preact chat UI inside the Shadow DOM.
 *
 * Usage:
 *   <script
 *     src="https://widget.selligent.com/v1/widget.js"
 *     data-api-key="pk_<tenantId>"
 *     data-position="bottom-right"
 *     data-theme="auto"
 *     async
 *   ></script>
 */
import { render, h } from 'preact';
import { initWidget } from './core/auth';
import { WidgetConnection } from './core/connection';
import { initAnalytics, trackImpression } from './core/analytics';
import { getStyles } from './ui/styles';
import { ChatWindow } from './ui/ChatWindow';

// ── Read config from the script tag ──────────────────────────────────────────

function getCurrentScript(): HTMLScriptElement | null {
  // document.currentScript works during synchronous script execution
  if (document.currentScript) {
    return document.currentScript as HTMLScriptElement;
  }
  // Fallback for async scripts — find by src pattern
  const scripts = Array.from(document.querySelectorAll('script[data-api-key]'));
  return (scripts[scripts.length - 1] as HTMLScriptElement) ?? null;
}

const scriptEl = getCurrentScript();
const apiKey = scriptEl?.dataset.apiKey ?? '';
const position = (scriptEl?.dataset.position as string) || 'bottom-right';
const apiBase = scriptEl?.dataset.apiBase || 'https://api.selligent.io';

if (!apiKey) {
  console.warn('[Selligent] No data-api-key found on script tag. Widget will not load.');
} else {
  init();
}

// ── Main initialization ──────────────────────────────────────────────────────

async function init(): Promise<void> {
  // Create Shadow DOM host — appended to body, completely isolated
  const host = document.createElement('div');
  host.id = 'selligent-widget-root';
  host.style.cssText =
    'position:fixed;z-index:999999;top:0;left:0;width:0;height:0;pointer-events:none;';
  document.body.appendChild(host);

  const shadow = host.attachShadow({ mode: 'closed' });

  // Inject styles into shadow root with a temporary placeholder color
  // (real primaryColor comes from /init response)
  const styleEl = document.createElement('style');
  styleEl.textContent = getStyles('#6366f1');
  shadow.appendChild(styleEl);

  // Widget container inside shadow (pointer-events re-enabled here)
  const container = document.createElement('div');
  container.style.cssText = 'pointer-events:auto;';
  shadow.appendChild(container);

  // Track impression immediately (before auth)
  initAnalytics(apiBase, '');
  trackImpression();

  // ── Authenticate ─────────────────────────────────────────────────────────
  let widgetToken: string;
  let visitorId: string;
  let config: Awaited<ReturnType<typeof initWidget>>['config'];

  try {
    const result = await initWidget(apiKey, apiBase);
    widgetToken = result.token;
    visitorId = result.visitorId;
    config = result.config;

    // Re-initialize analytics now that we have the visitor ID
    initAnalytics(apiBase, visitorId);

    // Update styles with the real primary color from tenant config
    styleEl.textContent = getStyles(config.primaryColor);
  } catch (err: unknown) {
    console.warn('[Selligent] Widget initialization failed:', (err as Error).message);
    return;
  }

  // ── WebSocket connection ─────────────────────────────────────────────────
  const connection = new WidgetConnection(apiBase, widgetToken);

  try {
    await connection.connect();
  } catch (err: unknown) {
    console.warn('[Selligent] WebSocket connection failed:', (err as Error).message);
    // Render widget in offline mode — users can still see the chat but won't connect
  }

  // ── Create a new conversation via REST ───────────────────────────────────
  async function requestNewConversation(): Promise<string> {
    // For widget visitors, create an anonymous prospect + conversation via REST
    const resp = await fetch(`${apiBase}/api/v1/widget/conversation`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${widgetToken}`,
      },
      body: JSON.stringify({ visitorId }),
    });

    if (!resp.ok) {
      throw new Error(`Failed to create conversation (${resp.status})`);
    }

    const data = (await resp.json()) as { conversationId: string };
    return data.conversationId;
  }

  // ── Render Preact app ─────────────────────────────────────────────────────
  render(
    h(ChatWindow, {
      connection: connection.isConnected ? connection : null,
      config: { ...config, position },
      conversationId: null,
      onRequestConversation: requestNewConversation,
    }),
    container,
  );
}
