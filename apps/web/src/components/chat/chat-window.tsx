'use client';

import { useState, useRef, useEffect, type KeyboardEvent } from 'react';
import { Send, Paperclip, X, Minimize2, Maximize2 } from 'lucide-react';
import { MessageBubble, type MessageRole } from '@/components/chat/message-bubble';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  timestamp: string;
  senderName?: string;
  status?: 'sent' | 'delivered' | 'read' | 'error';
}

export interface ChatWindowProps {
  messages?: ChatMessage[];
  isTyping?: boolean;
  onSend?: (content: string) => void;
  onClose?: () => void;
  title?: string;
  subtitle?: string;
  className?: string;
  isLoading?: boolean;
}

function ChatWindow({
  messages = [],
  isTyping = false,
  onSend,
  onClose,
  title = 'AI Sales Agent',
  subtitle = 'Online',
  className,
  isLoading,
}: ChatWindowProps) {
  const [input, setInput] = useState('');
  const [minimized, setMinimized] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  // Auto-resize textarea
  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = `${Math.min(ta.scrollHeight, 120)}px`;
  }, [input]);

  const handleSend = () => {
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;
    onSend?.(trimmed);
    setInput('');
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div
      className={cn(
        'flex flex-col rounded-2xl overflow-hidden',
        'border border-[var(--color-border)] shadow-[var(--shadow-xl)]',
        'bg-[var(--color-surface)]',
        'transition-all duration-300',
        minimized ? 'h-14' : 'h-[600px]',
        className,
      )}
    >
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3 bg-[var(--color-primary)] text-white shrink-0">
        <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center text-sm font-bold">
          S
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-sm leading-tight truncate">{title}</p>
          <p className="text-xs text-white/70 leading-tight">{subtitle}</p>
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            className="text-white hover:bg-white/20"
            onClick={() => setMinimized((v) => !v)}
            aria-label={minimized ? 'Expand chat' : 'Minimize chat'}
          >
            {minimized ? <Maximize2 className="w-4 h-4" /> : <Minimize2 className="w-4 h-4" />}
          </Button>
          {onClose && (
            <Button
              variant="ghost"
              size="icon-sm"
              className="text-white hover:bg-white/20"
              onClick={onClose}
              aria-label="Close chat"
            >
              <X className="w-4 h-4" />
            </Button>
          )}
        </div>
      </div>

      {!minimized && (
        <>
          {/* Messages */}
          <div
            className="flex-1 overflow-y-auto p-4 space-y-3 scroll-smooth"
            role="log"
            aria-label="Chat messages"
            aria-live="polite"
          >
            {messages.length === 0 && !isLoading && (
              <div className="flex flex-col items-center justify-center h-full text-center gap-2">
                <div className="w-12 h-12 rounded-full bg-[hsl(var(--primary)/0.1)] flex items-center justify-center text-[var(--color-primary)]">
                  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
                    />
                  </svg>
                </div>
                <p className="text-sm font-medium text-[var(--color-text)]">Start a conversation</p>
                <p className="text-xs text-[var(--color-text-muted)]">
                  Your AI agent is ready to help
                </p>
              </div>
            )}

            {messages.map((msg) => (
              <MessageBubble
                key={msg.id}
                role={msg.role}
                content={msg.content}
                timestamp={msg.timestamp}
                senderName={msg.senderName}
                status={msg.status}
              />
            ))}

            {isTyping && <MessageBubble role="agent" content="" isTyping senderName="Agent" />}

            <div ref={bottomRef} />
          </div>

          {/* Input */}
          <div className="shrink-0 border-t border-[var(--color-border)] p-3">
            <div className="flex items-end gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-2)] px-3 py-2 focus-within:ring-2 focus-within:ring-[var(--color-primary)] focus-within:border-transparent transition-all">
              <textarea
                ref={textareaRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Type a message… (Enter to send)"
                rows={1}
                className="flex-1 resize-none bg-transparent text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:outline-none leading-relaxed"
                aria-label="Message input"
              />
              <div className="flex items-center gap-1 shrink-0">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="text-[var(--color-text-muted)]"
                  aria-label="Attach file"
                  type="button"
                >
                  <Paperclip className="w-4 h-4" />
                </Button>
                <Button
                  variant="primary"
                  size="icon-sm"
                  onClick={handleSend}
                  disabled={!input.trim() || isLoading}
                  aria-label="Send message"
                  type="button"
                >
                  <Send className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export { ChatWindow };
