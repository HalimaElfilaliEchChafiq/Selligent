/**
 * Widget CSS — injected into Shadow DOM for full style isolation.
 * Uses CSS custom properties for theming (primary color, dark mode).
 */
export function getStyles(primaryColor: string): string {
  return `
    :host {
      all: initial;
      display: block;
      --slg-primary: ${primaryColor};
      --slg-primary-dark: color-mix(in srgb, ${primaryColor} 80%, black);
      --slg-bg: #ffffff;
      --slg-bg-secondary: #f8f9fa;
      --slg-text: #1a1a2e;
      --slg-text-muted: #6b7280;
      --slg-border: #e5e7eb;
      --slg-shadow: 0 8px 32px rgba(0,0,0,0.12);
      --slg-radius: 16px;
      --slg-user-bubble: var(--slg-primary);
      --slg-user-text: #ffffff;
      --slg-ai-bubble: #f3f4f6;
      --slg-ai-text: #1a1a2e;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      font-size: 14px;
      line-height: 1.5;
    }

    @media (prefers-color-scheme: dark) {
      :host {
        --slg-bg: #1e1e2e;
        --slg-bg-secondary: #2a2a3e;
        --slg-text: #e2e8f0;
        --slg-text-muted: #94a3b8;
        --slg-border: #374151;
        --slg-ai-bubble: #2a2a3e;
        --slg-ai-text: #e2e8f0;
      }
    }

    *, *::before, *::after { box-sizing: border-box; }

    /* ── Launcher Button ── */
    .slg-launcher {
      position: fixed;
      bottom: 24px;
      right: 24px;
      width: 56px;
      height: 56px;
      border-radius: 50%;
      background: var(--slg-primary);
      border: none;
      cursor: pointer;
      box-shadow: var(--slg-shadow);
      display: flex;
      align-items: center;
      justify-content: center;
      transition: transform 0.2s ease, box-shadow 0.2s ease;
      z-index: 999998;
      padding: 0;
    }
    .slg-launcher:hover {
      transform: scale(1.08);
      box-shadow: 0 12px 40px rgba(0,0,0,0.2);
    }
    .slg-launcher:active { transform: scale(0.96); }
    .slg-launcher svg { width: 24px; height: 24px; fill: #ffffff; transition: opacity 0.2s; }
    .slg-launcher.open .slg-icon-chat { opacity: 0; position: absolute; }
    .slg-launcher:not(.open) .slg-icon-close { opacity: 0; position: absolute; }

    /* ── Chat Window ── */
    .slg-window {
      position: fixed;
      bottom: 92px;
      right: 24px;
      width: 368px;
      height: 560px;
      max-height: calc(100vh - 108px);
      background: var(--slg-bg);
      border-radius: var(--slg-radius);
      box-shadow: var(--slg-shadow);
      display: flex;
      flex-direction: column;
      overflow: hidden;
      z-index: 999997;
      border: 1px solid var(--slg-border);
      transform-origin: bottom right;
      transition: transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1),
                  opacity 0.2s ease;
    }
    .slg-window.hidden {
      transform: scale(0.85);
      opacity: 0;
      pointer-events: none;
    }
    @media (max-width: 480px) {
      .slg-window {
        width: 100vw;
        height: 100dvh;
        bottom: 0;
        right: 0;
        border-radius: 0;
        max-height: 100dvh;
      }
      .slg-launcher { bottom: 16px; right: 16px; }
    }

    /* ── Header ── */
    .slg-header {
      background: var(--slg-primary);
      color: #ffffff;
      padding: 14px 16px;
      display: flex;
      align-items: center;
      gap: 10px;
      flex-shrink: 0;
    }
    .slg-header-avatar {
      width: 36px;
      height: 36px;
      border-radius: 50%;
      background: rgba(255,255,255,0.2);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 16px;
      flex-shrink: 0;
    }
    .slg-header-info { flex: 1; min-width: 0; }
    .slg-header-name {
      font-weight: 600;
      font-size: 15px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .slg-header-status {
      font-size: 12px;
      opacity: 0.85;
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .slg-status-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #4ade80;
      animation: pulse 2s infinite;
    }
    @keyframes pulse {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.4; }
    }

    /* ── Messages Area ── */
    .slg-messages {
      flex: 1;
      overflow-y: auto;
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      scroll-behavior: smooth;
    }
    .slg-messages::-webkit-scrollbar { width: 4px; }
    .slg-messages::-webkit-scrollbar-track { background: transparent; }
    .slg-messages::-webkit-scrollbar-thumb {
      background: var(--slg-border);
      border-radius: 4px;
    }

    /* ── Message Bubbles ── */
    .slg-msg { display: flex; gap: 8px; align-items: flex-end; }
    .slg-msg.user { flex-direction: row-reverse; }
    .slg-msg-avatar {
      width: 28px;
      height: 28px;
      border-radius: 50%;
      background: var(--slg-bg-secondary);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 13px;
      flex-shrink: 0;
    }
    .slg-msg.user .slg-msg-avatar { display: none; }
    .slg-msg-bubble {
      max-width: 78%;
      padding: 10px 13px;
      border-radius: 18px;
      line-height: 1.45;
      word-break: break-word;
      white-space: pre-wrap;
    }

    .slg-link {
      color: inherit;
      text-decoration: underline;
      word-break: break-all;
      font-weight: 600;
    }
    .slg-msg.user .slg-msg-bubble {
      background: var(--slg-user-bubble);
      color: var(--slg-user-text);
      border-bottom-right-radius: 4px;
    }
    .slg-msg.assistant .slg-msg-bubble {
      background: var(--slg-ai-bubble);
      color: var(--slg-ai-text);
      border-bottom-left-radius: 4px;
    }
    .slg-msg-sender { font-size: 11px; font-weight: 600; opacity: 0.7; margin: 0 0 2px 2px; }
    .slg-msg-time {
      font-size: 10px;
      color: var(--slg-text-muted);
      margin-top: 4px;
      padding: 0 4px;
      text-align: right;
    }
    .slg-msg.assistant .slg-msg-time { text-align: left; }

    /* ── Greeting ── */
    .slg-greeting {
      text-align: center;
      padding: 20px 16px 8px;
      color: var(--slg-text-muted);
      font-size: 13px;
    }

    /* ── Typing indicator ── */
    .slg-typing {
      display: flex;
      align-items: flex-end;
      gap: 8px;
    }
    .slg-typing-dots {
      background: var(--slg-ai-bubble);
      border-radius: 18px;
      border-bottom-left-radius: 4px;
      padding: 12px 16px;
      display: flex;
      gap: 4px;
      align-items: center;
    }
    .slg-typing-dots span {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--slg-text-muted);
      animation: typing 1.2s infinite ease-in-out;
    }
    .slg-typing-dots span:nth-child(2) { animation-delay: 0.2s; }
    .slg-typing-dots span:nth-child(3) { animation-delay: 0.4s; }
    @keyframes typing {
      0%, 80%, 100% { transform: translateY(0); opacity: 0.4; }
      40% { transform: translateY(-5px); opacity: 1; }
    }

    /* ── Input Bar ── */
    .slg-input-bar {
      border-top: 1px solid var(--slg-border);
      padding: 12px;
      background: var(--slg-bg);
      display: flex;
      gap: 8px;
      align-items: flex-end;
      flex-shrink: 0;
    }
    .slg-textarea {
      flex: 1;
      background: var(--slg-bg-secondary);
      border: 1px solid var(--slg-border);
      border-radius: 22px;
      padding: 10px 16px;
      font-size: 14px;
      font-family: inherit;
      color: var(--slg-text);
      resize: none;
      outline: none;
      max-height: 120px;
      min-height: 40px;
      line-height: 1.4;
      transition: border-color 0.15s;
    }
    .slg-textarea:focus { border-color: var(--slg-primary); }
    .slg-textarea::placeholder { color: var(--slg-text-muted); }
    .slg-textarea:disabled { opacity: 0.6; cursor: not-allowed; }
    .slg-send-btn {
      width: 40px;
      height: 40px;
      border-radius: 50%;
      background: var(--slg-primary);
      border: none;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      transition: background 0.15s, transform 0.1s;
    }
    .slg-send-btn:hover { background: var(--slg-primary-dark); }
    .slg-send-btn:active { transform: scale(0.92); }
    .slg-send-btn:disabled { opacity: 0.5; cursor: not-allowed; }
    .slg-send-btn svg { width: 18px; height: 18px; fill: #ffffff; }

    /* ── Powered by ── */
    .slg-footer {
      text-align: center;
      font-size: 10px;
      color: var(--slg-text-muted);
      padding: 6px;
      border-top: 1px solid var(--slg-border);
      flex-shrink: 0;
    }
    .slg-footer a { color: var(--slg-primary); text-decoration: none; }
  `;
}
