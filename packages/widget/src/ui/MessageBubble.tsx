/** @jsxImportSource preact */
import { h } from 'preact';

interface Props {
  role: 'user' | 'assistant';
  /** Name of the team member, for replies written by a human. */
  senderName?: string;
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

/**
 * Turn http(s) links — bare or written as markdown [label](url) — into
 * clickable anchors. Built as Preact nodes (never as HTML strings), so
 * message text cannot inject markup.
 */
const LINK_RE =
  /\[([^\]\n]{1,200})\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/g;

function renderContent(content: string) {
  const parts: Array<string | h.JSX.Element> = [];
  let last = 0;
  let match: RegExpExecArray | null;
  LINK_RE.lastIndex = 0;
  while ((match = LINK_RE.exec(content)) !== null) {
    if (match.index > last) parts.push(content.slice(last, match.index));
    const url = match[2] ?? match[3];
    const label = match[1] ?? match[3];
    parts.push(
      <a href={url} target="_blank" rel="noopener noreferrer" class="slg-link">
        {label}
      </a>,
    );
    last = match.index + match[0].length;
  }
  if (last < content.length) parts.push(content.slice(last));
  return parts;
}

export function MessageBubble({ role, content, createdAt, agentAvatar, senderName }: Props) {
  return (
    <div class={`slg-msg ${role}`}>
      {role === 'assistant' && (
        <div class="slg-msg-avatar">
          {senderName ? (
            '👤'
          ) : agentAvatar ? (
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
        {senderName && <div class="slg-msg-sender">{senderName}</div>}
        <div class="slg-msg-bubble">{renderContent(content)}</div>
        {createdAt && <div class="slg-msg-time">{formatTime(createdAt)}</div>}
      </div>
    </div>
  );
}
