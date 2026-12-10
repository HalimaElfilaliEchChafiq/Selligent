/** @jsxImportSource preact */
import { h, Fragment } from 'preact';
import { useState, useEffect, useRef, useCallback } from 'preact/hooks';
import { MessageBubble } from './MessageBubble';
import { InputBar } from './InputBar';
import type { WidgetConnection, ChatMessage } from '../core/connection';
import type { WidgetConfig } from '../core/auth';
import { trackOpen, trackClose, trackMessage } from '../core/analytics';
import { saveSession, getSession } from '../core/storage';

interface Props {
  connection: WidgetConnection | null;
  config: WidgetConfig;
  conversationId: string | null;
  onRequestConversation: () => Promise<string>;
}

interface DisplayMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt?: string;
  streaming?: boolean;
  senderName?: string;
}

/** Display name of a team member's reply (human takeover), if any. */
function humanSender(m: ChatMessage): string | undefined {
  if (m.sentBy === 'human' || m.metadata?.sentBy === 'human') {
    return m.senderName ?? m.metadata?.senderName ?? 'Conseiller';
  }
  return undefined;
}

export function ChatWindow({ connection, config, conversationId, onRequestConversation }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<DisplayMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [activeConvId, setActiveConvId] = useState<string | null>(conversationId);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const streamingIdRef = useRef<string | null>(null);

  // Auto-scroll to latest message
  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  // Wire up WebSocket event handlers
  useEffect(() => {
    if (!connection || !isOpen) return;

    const cleanups: Array<() => void> = [];

    cleanups.push(
      connection.onChunk((chunk, done) => {
        if (done) return;
        setMessages((prev) => {
          const id = streamingIdRef.current ?? 'streaming';
          const existing = prev.find((m) => m.id === id);
          if (existing) {
            return prev.map((m) => (m.id === id ? { ...m, content: m.content + chunk } : m));
          }
          const newId = `stream_${Date.now()}`;
          streamingIdRef.current = newId;
          return [...prev, { id: newId, role: 'assistant', content: chunk, streaming: true }];
        });
      }),
    );

    cleanups.push(
      connection.onDone((fullText) => {
        setIsStreaming(false);
        streamingIdRef.current = null;
        setMessages((prev) =>
          prev.map((m) =>
            m.streaming
              ? { ...m, content: fullText, streaming: false, createdAt: new Date().toISOString() }
              : m,
          ),
        );
      }),
    );

    // Replies written by a team member from the dashboard (human takeover)
    cleanups.push(
      connection.onMessage((m) => {
        const sender = humanSender(m);
        if (m.role !== 'assistant' || !sender) return;
        setMessages((prev) =>
          prev.some((x) => x.id === m.id)
            ? prev
            : [
                ...prev,
                {
                  id: m.id,
                  role: 'assistant',
                  content: m.content,
                  createdAt: m.createdAt,
                  senderName: sender,
                },
              ],
        );
      }),
    );

    return () => cleanups.forEach((fn) => fn());
  }, [connection, isOpen]);

  // Join or create conversation when window opens
  const handleOpen = async () => {
    setIsOpen(true);
    trackOpen();

    if (!connection) return;

    // Try to resume saved session
    const savedConvId = activeConvId ?? getSession();

    if (savedConvId && connection.isConnected) {
      connection.joinConversation(savedConvId, (history: ChatMessage[]) => {
        setMessages(
          history
            .filter((m) => m.role !== 'system')
            .map((m) => ({
              id: m.id,
              role: m.role as 'user' | 'assistant',
              content: m.content,
              createdAt: m.createdAt,
              senderName: humanSender(m),
            })),
        );
      });
      setActiveConvId(savedConvId);
      return;
    }

    // Create a new conversation
    setIsConnecting(true);
    try {
      const newConvId = await onRequestConversation();
      setActiveConvId(newConvId);
      saveSession(newConvId);
      connection.joinConversation(newConvId, (history: ChatMessage[]) => {
        setMessages(
          history
            .filter((m) => m.role !== 'system')
            .map((m) => ({
              id: m.id,
              role: m.role as 'user' | 'assistant',
              content: m.content,
              createdAt: m.createdAt,
              senderName: humanSender(m),
            })),
        );
        // Show greeting if no history
        if (history.length === 0) {
          setMessages([
            {
              id: 'greeting',
              role: 'assistant',
              content: config.greeting,
              createdAt: new Date().toISOString(),
            },
          ]);
        }
      });
    } catch {
      setMessages([
        {
          id: 'err',
          role: 'assistant',
          content: 'Sorry, I could not connect. Please try again.',
          createdAt: new Date().toISOString(),
        },
      ]);
    } finally {
      setIsConnecting(false);
    }
  };

  const handleClose = () => {
    setIsOpen(false);
    trackClose();
  };

  const handleSend = () => {
    const text = inputValue.trim();
    if (!text || isStreaming || !connection || !activeConvId) return;

    const userMsg: DisplayMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: text,
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputValue('');
    setIsStreaming(true);
    trackMessage();
    connection.sendMessage(text);
  };

  const handleTyping = () => {
    if (!connection) return;
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    connection.emitTyping();
    typingTimeoutRef.current = setTimeout(() => {}, 2000);
  };

  return (
    <Fragment>
      {/* Floating launcher button */}
      <button
        class={`slg-launcher ${isOpen ? 'open' : ''}`}
        onClick={isOpen ? handleClose : handleOpen}
        aria-label={isOpen ? 'Close chat' : 'Open chat'}
        style={config.position === 'bottom-left' ? { right: 'auto', left: '24px' } : {}}
      >
        {/* Chat icon */}
        <svg class="slg-icon-chat" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
          <path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z" />
        </svg>
        {/* Close icon */}
        <svg class="slg-icon-close" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
          <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
        </svg>
      </button>

      {/* Chat window */}
      <div
        class={`slg-window ${isOpen ? '' : 'hidden'}`}
        style={
          config.position === 'bottom-left'
            ? { right: 'auto', left: '24px', transformOrigin: 'bottom left' }
            : {}
        }
        role="dialog"
        aria-label="Chat with us"
      >
        {/* Header */}
        <div class="slg-header">
          <div class="slg-header-avatar">
            {config.avatarUrl ? (
              <img
                src={config.avatarUrl}
                alt="Agent"
                width="36"
                height="36"
                style={{ borderRadius: '50%', objectFit: 'cover' }}
              />
            ) : (
              '🤖'
            )}
          </div>
          <div class="slg-header-info">
            <div class="slg-header-name">{config.agentName}</div>
            <div class="slg-header-status">
              <span class="slg-status-dot" />
              {isConnecting ? 'Connecting…' : 'Online'}
            </div>
          </div>
        </div>

        {/* Messages */}
        <div class="slg-messages">
          {messages.length === 0 && !isConnecting && (
            <div class="slg-greeting">Start a conversation — we're here to help!</div>
          )}
          {messages.map((msg) => (
            <MessageBubble
              key={msg.id}
              role={msg.role}
              content={msg.content}
              createdAt={msg.createdAt}
              agentAvatar={config.avatarUrl}
              senderName={msg.senderName}
            />
          ))}
          {isStreaming && !messages.some((m) => m.streaming) && (
            <div class="slg-typing">
              <div class="slg-msg-avatar">🤖</div>
              <div class="slg-typing-dots">
                <span />
                <span />
                <span />
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input */}
        <InputBar
          value={inputValue}
          onChange={setInputValue}
          onSend={handleSend}
          onTyping={handleTyping}
          disabled={isStreaming || isConnecting || !activeConvId}
          placeholder={config.inputPlaceholder}
        />

        {/* Footer */}
        <div class="slg-footer">
          Powered by{' '}
          <a href="https://halimaelfilaliechchafiq.github.io/selligent-site/" target="_blank" rel="noopener">
            Selligent
          </a>
        </div>
      </div>
    </Fragment>
  );
}
