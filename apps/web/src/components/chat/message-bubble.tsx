'use client';

import { cn } from '@/lib/utils';
import { type HTMLAttributes } from 'react';

export type MessageRole = 'user' | 'agent' | 'system';

export interface MessageBubbleProps extends HTMLAttributes<HTMLDivElement> {
  role: MessageRole;
  content: string;
  timestamp?: string;
  senderName?: string;
  senderAvatar?: string;
  isTyping?: boolean;
  status?: 'sent' | 'delivered' | 'read' | 'error';
}

function MessageBubble({
  role,
  content,
  timestamp,
  senderName,
  isTyping,
  status,
  className,
  ...props
}: MessageBubbleProps) {
  const isUser = role === 'user';
  const isSystem = role === 'system';

  if (isSystem) {
    return (
      <div className={cn('flex justify-center my-2', className)} {...props}>
        <span className="text-xs text-[var(--color-text-muted)] bg-[var(--color-surface-2)] px-3 py-1 rounded-full border border-[var(--color-border)]">
          {content}
        </span>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'flex items-end gap-2 max-w-[80%]',
        isUser ? 'ml-auto flex-row-reverse' : 'mr-auto',
        className,
      )}
      {...props}
    >
      <div className={cn('flex flex-col gap-1', isUser ? 'items-end' : 'items-start')}>
        {senderName && (
          <span className="text-xs font-medium text-[var(--color-text-muted)] px-1">
            {senderName}
          </span>
        )}

        <div
          className={cn(
            'relative px-4 py-2.5 rounded-2xl text-sm leading-relaxed max-w-full',
            'transition-all duration-200',
            isUser
              ? ['bg-[var(--color-primary)] text-white', 'rounded-br-sm']
              : [
                  'bg-[var(--color-surface-2)] text-[var(--color-text)]',
                  'border border-[var(--color-border)]',
                  'rounded-bl-sm',
                ],
          )}
        >
          {isTyping ? (
            <span className="flex items-center gap-1 h-5 px-1" aria-label="Typing…">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className="w-1.5 h-1.5 rounded-full bg-current opacity-60 animate-bounce"
                  style={{ animationDelay: `${i * 0.15}s` }}
                />
              ))}
            </span>
          ) : (
            <p className="whitespace-pre-wrap break-words">{content}</p>
          )}
        </div>

        <div className="flex items-center gap-1.5 px-1">
          {timestamp && (
            <span className="text-[10px] text-[var(--color-text-muted)]">{timestamp}</span>
          )}
          {isUser && status && (
            <span
              className={cn(
                'text-[10px]',
                status === 'error' ? 'text-[var(--color-error)]' : 'text-[var(--color-text-muted)]',
              )}
              aria-label={`Message ${status}`}
            >
              {status === 'sent' && '✓'}
              {status === 'delivered' && '✓✓'}
              {status === 'read' && <span className="text-[var(--color-primary)]">✓✓</span>}
              {status === 'error' && '⚠'}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

export { MessageBubble };
