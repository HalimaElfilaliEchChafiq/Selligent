/** @jsxImportSource preact */
import { h } from 'preact';

interface Props {
  role: 'user' | 'assistant';
  content: string;
  createdAt?: string;
  agentAvatar?: string | null;
}

function formatTime(iso?: string): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function MessageBubble({ role, content, createdAt, agentAvatar }: Props) {
  return (
    <div class={`slg-msg ${role}`}>
      {role === 'assistant' && (
        <div class="slg-msg-avatar">
          {agentAvatar ? (
            <img
              src={agentAvatar}
              alt="Agent"
              width="28"
              height="28"
              style={{ borderRadius: '50%', objectFit: 'cover' }}
            />
          ) : (
            '🤖'
          )}
        </div>
      )}
      <div>
        <div class="slg-msg-bubble">{content}</div>
        {createdAt && <div class="slg-msg-time">{formatTime(createdAt)}</div>}
      </div>
    </div>
  );
}
