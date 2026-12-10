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
import { initWidget, unwrap } from './core/auth';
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
  // Ensure document.body exists (async scripts may fire before DOM is ready)
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => init());
  } else {
    init();
  }
}

// ── Main initialization ──────────────────────────────────────────────────────

async function init(): Promise<void> {
  // Create Shadow DOM host — full viewport overlay, but pointer-events: none
  // so it does not block page interactions. The actual launcher and chat window
  // re-enable pointer-events on themselves.
  const host = document.createElement('div');
  host.id = 'selligent-widget-root';
  host.style.cssText =
    'position:fixed;z-index:999999;top:0;left:0;width:100%;height:100%;pointer-events:none;';
  document.body.appendChild(host);

  const shadow = host.attachShadow({ mode: 'closed' });

  // Inject placeholder styles immediately so the launcher renders at once
  const styleEl = document.createElement('style');
  styleEl.textContent = getStyles('#6366f1');
  shadow.appendChild(styleEl);

  // Widget container inside shadow (pointer-events re-enabled here)
  const container = document.createElement('div');
  container.style.cssText = 'pointer-events:auto;';
  shadow.appendChild(container);

  // ── Default config — shown while auth is in-flight ───────────────────────
  const defaultConfig = {
    greeting: '👋 Hi! How can we help you today?',
    agentName: 'Selligent AI',
    primaryColor: '#6366f1',
    position,
    logoUrl: null,
    avatarUrl: null,
    inputPlaceholder: 'Type your message…',
    theme: 'auto',
  };

  // Render the launcher button immediately with default config
  // (user sees the bubble right away; auth happens in the background)
  interface WidgetDisplayConfig {
    greeting: string;
    agentName: string;
    primaryColor: string;
    position: string;
    logoUrl: string | null;
    avatarUrl: string | null;
    inputPlaceholder: string;
    theme: string;
  }
  let connection: WidgetConnection | null = null;
  let activeConfig: WidgetDisplayConfig = { ...defaultConfig };

  function renderApp(
    conn: WidgetConnection | null,
    cfg: WidgetDisplayConfig,
    convId: string | null,
    reqConv: (() => Promise<string>) | null,
    errorMsg?: string,
  ) {
    render(
      h(ChatWindow, {
        connection: conn,
        config: cfg,
        conversationId: convId,
        onRequestConversation:
          reqConv ?? (() => Promise.reject(new Error(errorMsg ?? 'Widget not initialized'))),
      }),
      container,
    );
  }

  // Initial render — launcher is visible, chat will show error if opened before auth
  renderApp(null, activeConfig, null, null, 'Connecting to Selligent…');

  // Track impression
  initAnalytics(apiBase, '');
  trackImpression();

  // ── Authenticate in background ───────────────────────────────────────────
  let widgetToken: string;
  let visitorId: string;

  try {
    const result = await initWidget(apiKey, apiBase);
    widgetToken = result.token;
    visitorId = result.visitorId;
    activeConfig = { ...result.config, position };

    // Update styles with tenant's real primary color
    styleEl.textContent = getStyles(activeConfig.primaryColor);
    initAnalytics(apiBase, visitorId);
  } catch (err: unknown) {
    console.warn('[Selligent] Widget initialization failed:', (err as Error).message);
    // Re-render with error state — launcher stays visible, chat shows error
    renderApp(null, activeConfig, null, null, 'Unable to connect. Please try again later.');
    return;
  }

  // ── WebSocket connection ─────────────────────────────────────────────────
  connection = new WidgetConnection(apiBase, widgetToken);

  try {
    await connection.connect();
  } catch (err: unknown) {
    console.warn('[Selligent] WebSocket connection failed:', (err as Error).message);
  }

  // ── Create a new conversation via REST ───────────────────────────────────
  async function requestNewConversation(): Promise<string> {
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

    const data = unwrap<{ conversationId: string }>(await resp.json());
    return data.conversationId;
  }

  // ── Final render with real connection + config ────────────────────────────
  renderApp(connection.isConnected ? connection : null, activeConfig, null, requestNewConversation);
}
