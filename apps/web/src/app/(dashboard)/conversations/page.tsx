'use client';

import { useState, useEffect, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  MessageSquare,
  Plus,
  Search,
  X,
  ArrowLeftRight,
  CheckCircle2,
  Clock,
  Loader2,
  User as UserIcon,
  Bot,
} from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import { ChatWindow, type ChatMessage } from '@/components/chat/chat-window';
import { useWebSocket } from '@/hooks/use-websocket';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

// ─── Types ──────────────────────────────────────────────────────────────────

interface Conversation {
  id: string;
  prospectId: string;
  channel: string;
  status: 'active' | 'closed' | 'transferred';
  aiHandled: boolean;
  lastMessage?: string;
  lastMessageAt?: string;
  prospect?: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    company?: string;
  };
  createdAt: string;
  updatedAt: string;
}

interface Message {
  id: string;
  conversationId: string;
  role: 'user' | 'agent' | 'system';
  content: string;
  senderName?: string;
  createdAt: string;
}

interface PaginatedResult<T> {
  data: T[];
  meta: { total: number; page: number; pageSize: number; totalPages: number };
}

// ─── API Functions ──────────────────────────────────────────────────────────

async function fetchConversations(params: {
  status?: string;
  search?: string;
  page?: number;
}): Promise<PaginatedResult<Conversation>> {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== ''),
  );
  const { data } = await apiClient.get<PaginatedResult<Conversation>>('/conversations', {
    params: { pageSize: 50, ...cleanParams },
  });
  return data;
}

async function fetchMessages(conversationId: string, page = 1): Promise<PaginatedResult<Message>> {
  const { data } = await apiClient.get<PaginatedResult<Message>>(
    `/conversations/${conversationId}/messages`,
    { params: { page, pageSize: 100 } },
  );
  return data;
}

async function sendMessage(conversationId: string, content: string): Promise<Message> {
  const { data } = await apiClient.post<Message>(`/conversations/${conversationId}/messages`, {
    content,
    role: 'user',
  });
  return data;
}

async function closeConversation(id: string): Promise<void> {
  await apiClient.patch(`/conversations/${id}/close`);
}

// ─── Status helpers ─────────────────────────────────────────────────────────

const statusConfig: Record<string, { label: string; color: string; icon: typeof Clock }> = {
  active: { label: 'Active', color: 'bg-emerald-500', icon: MessageSquare },
  closed: { label: 'Closed', color: 'bg-gray-400', icon: CheckCircle2 },
  transferred: { label: 'Transferred', color: 'bg-amber-500', icon: ArrowLeftRight },
};

// ─── Main Component ─────────────────────────────────────────────────────────

export default function ConversationsPage() {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [isTyping, setIsTyping] = useState(false);

  // WebSocket for real-time
  const { socket, isConnected } = useWebSocket({ namespace: '/conversations' });

  // ── Fetch conversations list ──
  const { data: conversationsData, isLoading: listLoading } = useQuery({
    queryKey: ['conversations', statusFilter, search],
    queryFn: () =>
      fetchConversations({ status: statusFilter || undefined, search: search || undefined }),
  });
  const conversations = conversationsData?.data ?? [];

  // ── Fetch messages for selected conversation ──
  const { data: messagesData, isLoading: messagesLoading } = useQuery({
    queryKey: ['messages', selectedId],
    queryFn: () => fetchMessages(selectedId!),
    enabled: !!selectedId,
  });
  const messages: ChatMessage[] = (messagesData?.data ?? []).map((m) => ({
    id: m.id,
    role: m.role,
    content: m.content,
    timestamp: new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    senderName: m.senderName ?? (m.role === 'agent' ? 'AI Agent' : undefined),
    status: 'delivered' as const,
  }));

  // ── Send message mutation ──
  const sendMutation = useMutation({
    mutationFn: (content: string) => sendMessage(selectedId!, content),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['messages', selectedId] });
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    },
  });

  // ── Close conversation mutation ──
  const closeMutation = useMutation({
    mutationFn: (id: string) => closeConversation(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
      setSelectedId(null);
    },
  });

  // ── WebSocket real-time listeners ──
  useEffect(() => {
    if (!socket) return;

    const handleNewMessage = (msg: Message) => {
      queryClient.invalidateQueries({ queryKey: ['messages', msg.conversationId] });
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    };
    const handleTyping = (data: { conversationId: string }) => {
      if (data.conversationId === selectedId) {
        setIsTyping(true);
        setTimeout(() => setIsTyping(false), 3000);
      }
    };

    socket.on('message:new', handleNewMessage);
    socket.on('agent:typing', handleTyping);

    return () => {
      socket.off('message:new', handleNewMessage);
      socket.off('agent:typing', handleTyping);
    };
  }, [socket, selectedId, queryClient]);

  const selectedConversation = conversations.find((c) => c.id === selectedId);

  const handleSend = useCallback(
    (content: string) => {
      if (selectedId) {
        sendMutation.mutate(content);
        // Emit typing event via websocket
        socket?.emit('message:send', { conversationId: selectedId, content });
      }
    },
    [selectedId, sendMutation, socket],
  );

  return (
    <div className="flex h-[calc(100vh-7rem)] gap-0 rounded-2xl overflow-hidden border border-[var(--color-border)] bg-[var(--color-surface)]">
      {/* ── Left Panel: Conversation list ── */}
      <div className="w-80 shrink-0 flex flex-col border-r border-[var(--color-border)]">
        {/* Header */}
        <div className="p-4 border-b border-[var(--color-border)] space-y-3">
          <div className="flex items-center justify-between">
            <h1 className="text-lg font-bold text-[var(--color-text)]">Conversations</h1>
            <div className="flex items-center gap-2">
              {isConnected && (
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" title="Live" />
              )}
            </div>
          </div>
          <Input
            placeholder="Search conversations…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="w-4 h-4" />}
          />
          <div className="flex gap-1.5">
            {['', 'active', 'closed', 'transferred'].map((s) => (
              <button
                key={s}
                onClick={() => setStatusFilter(s)}
                className={cn(
                  'px-2.5 py-1 text-xs rounded-full font-medium transition-all',
                  statusFilter === s
                    ? 'bg-[var(--color-primary)] text-white'
                    : 'bg-[var(--color-surface-2)] text-[var(--color-text-muted)] hover:bg-[var(--color-border)]',
                )}
              >
                {s === '' ? 'All' : s.charAt(0).toUpperCase() + s.slice(1)}
              </button>
            ))}
          </div>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto">
          {listLoading ? (
            <div className="p-3 space-y-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-16 rounded-xl" />
              ))}
            </div>
          ) : conversations.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center p-6">
              <MessageSquare className="w-10 h-10 text-[var(--color-text-muted)] mb-3 opacity-40" />
              <p className="text-sm font-medium text-[var(--color-text-muted)]">
                No conversations yet
              </p>
              <p className="text-xs text-[var(--color-text-muted)] mt-1">
                Conversations will appear here when prospects start chatting.
              </p>
            </div>
          ) : (
            <div className="p-2 space-y-0.5">
              {conversations.map((conv) => {
                const prospect = conv.prospect;
                const name = prospect
                  ? `${prospect.firstName} ${prospect.lastName}`
                  : 'Unknown Prospect';
                const cfg = statusConfig[conv.status] ?? statusConfig.active;
                const isSelected = conv.id === selectedId;

                return (
                  <button
                    key={conv.id}
                    onClick={() => setSelectedId(conv.id)}
                    className={cn(
                      'w-full text-left p-3 rounded-xl transition-all duration-150',
                      'hover:bg-[var(--color-surface-2)]',
                      isSelected &&
                        'bg-[hsl(var(--primary)/0.08)] ring-1 ring-[var(--color-primary)]',
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-full bg-[hsl(var(--primary)/0.12)] flex items-center justify-center text-[var(--color-primary)] shrink-0 text-xs font-bold">
                        {prospect ? prospect.firstName[0] + prospect.lastName[0] : '??'}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-medium text-[var(--color-text)] truncate">
                            {name}
                          </span>
                          <span className={cn('w-2 h-2 rounded-full shrink-0', cfg.color)} />
                        </div>
                        <p className="text-xs text-[var(--color-text-muted)] truncate mt-0.5">
                          {conv.lastMessage ?? 'No messages yet'}
                        </p>
                        <div className="flex items-center gap-2 mt-1">
                          <Badge variant="secondary" className="text-[9px] px-1.5 py-0">
                            {conv.channel}
                          </Badge>
                          {conv.aiHandled && (
                            <Badge variant="secondary" className="text-[9px] px-1.5 py-0">
                              <Bot className="w-2.5 h-2.5 mr-0.5" /> AI
                            </Badge>
                          )}
                          {conv.lastMessageAt && (
                            <span className="text-[10px] text-[var(--color-text-muted)] ml-auto">
                              {new Date(conv.lastMessageAt).toLocaleDateString()}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ── Right Panel: Chat window ── */}
      <div className="flex-1 flex flex-col">
        {selectedId && selectedConversation ? (
          <>
            {/* Chat header */}
            <div className="flex items-center justify-between px-5 py-3 border-b border-[var(--color-border)] bg-[var(--color-surface)]">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-[hsl(var(--primary)/0.12)] flex items-center justify-center text-[var(--color-primary)] text-xs font-bold">
                  {selectedConversation.prospect
                    ? selectedConversation.prospect.firstName[0] +
                      selectedConversation.prospect.lastName[0]
                    : '??'}
                </div>
                <div>
                  <p className="text-sm font-semibold text-[var(--color-text)]">
                    {selectedConversation.prospect
                      ? `${selectedConversation.prospect.firstName} ${selectedConversation.prospect.lastName}`
                      : 'Unknown'}
                  </p>
                  <p className="text-xs text-[var(--color-text-muted)]">
                    {selectedConversation.prospect?.email} · {selectedConversation.channel}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {selectedConversation.status === 'active' && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => closeMutation.mutate(selectedId)}
                    disabled={closeMutation.isPending}
                  >
                    <CheckCircle2 className="w-4 h-4 mr-1" />
                    Close
                  </Button>
                )}
                <Button variant="ghost" size="icon-sm" onClick={() => setSelectedId(null)}>
                  <X className="w-4 h-4" />
                </Button>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {messagesLoading ? (
                <div className="flex items-center justify-center h-full">
                  <Loader2 className="w-6 h-6 animate-spin text-[var(--color-text-muted)]" />
                </div>
              ) : (
                <ChatWindow
                  messages={messages}
                  isTyping={isTyping}
                  onSend={handleSend}
                  isLoading={sendMutation.isPending}
                  title={
                    selectedConversation.prospect
                      ? `${selectedConversation.prospect.firstName} ${selectedConversation.prospect.lastName}`
                      : 'Chat'
                  }
                  subtitle={selectedConversation.status}
                  className="h-full border-0 shadow-none rounded-none"
                />
              )}
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center justify-center h-full text-center gap-3">
            <div className="w-16 h-16 rounded-2xl bg-[hsl(var(--primary)/0.08)] flex items-center justify-center">
              <MessageSquare className="w-8 h-8 text-[var(--color-primary)] opacity-60" />
            </div>
            <p className="text-base font-semibold text-[var(--color-text)]">
              Select a conversation
            </p>
            <p className="text-sm text-[var(--color-text-muted)] max-w-xs">
              Choose a conversation from the list to view messages and reply.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
