/**
 * Conversation and messaging types shared between backend and frontend.
 */

/** Communication channels */
export enum ConversationChannel {
  WEB = 'WEB',
  WHATSAPP = 'WHATSAPP',
  FACEBOOK = 'FACEBOOK',
  INSTAGRAM = 'INSTAGRAM',
  TELEGRAM = 'TELEGRAM',
  EMAIL = 'EMAIL',
  SMS = 'SMS',
  VOICE = 'VOICE',
}

/** Conversation lifecycle status */
export enum ConversationStatus {
  ACTIVE = 'ACTIVE',
  CLOSED = 'CLOSED',
  TRANSFERRED = 'TRANSFERRED',
}

/** Message sender role */
export enum MessageRole {
  USER = 'USER',
  ASSISTANT = 'ASSISTANT',
  SYSTEM = 'SYSTEM',
}

/** Message content types */
export enum MessageContentType {
  TEXT = 'TEXT',
  IMAGE = 'IMAGE',
  AUDIO = 'AUDIO',
  VIDEO = 'VIDEO',
  FILE = 'FILE',
  LOCATION = 'LOCATION',
  BUTTON = 'BUTTON',
  CAROUSEL = 'CAROUSEL',
}

/** AI model used for a conversation */
export interface ConversationAiConfig {
  provider: string;
  model: string;
  temperature?: number;
}

/** Metadata attached to a conversation */
export interface ConversationMetadata {
  ipAddress?: string;
  userAgent?: string;
  referrerUrl?: string;
  utmSource?: string;
  pageUrl?: string;
  customFields?: Record<string, unknown>;
}

/** Media attachment on a message */
export interface MessageAttachment {
  type: 'image' | 'audio' | 'video' | 'file';
  url: string;
  mimeType: string;
  fileName?: string;
  sizeBytes?: number;
}

/** Conversation entity */
export interface Conversation {
  id: string;
  tenantId: string;
  prospectId?: string;
  visitorId?: string;
  assignedTo?: string;
  channel: ConversationChannel;
  status: ConversationStatus;
  language: string;
  aiConfig?: ConversationAiConfig;
  summary?: string;
  sentiment?: 'positive' | 'neutral' | 'negative';
  metadata: ConversationMetadata;
  startedAt: Date | string;
  closedAt?: Date | string;
  createdAt: Date | string;
  updatedAt: Date | string;
}

/** Message entity */
export interface Message {
  id: string;
  conversationId: string;
  tenantId: string;
  role: MessageRole;
  contentType: MessageContentType;
  content: string;
  attachments: MessageAttachment[];
  tokensUsed?: number;
  metadata?: Record<string, unknown>;
  createdAt: Date | string;
}

/** Real-time typing indicator payload */
export interface TypingIndicator {
  conversationId: string;
  userId?: string;
  isTyping: boolean;
}

/** Socket.IO event names for conversations */
export const ConversationSocketEvents = {
  JOIN_CONVERSATION: 'conversation:join',
  LEAVE_CONVERSATION: 'conversation:leave',
  MESSAGE_SEND: 'conversation:message:send',
  MESSAGE_RECEIVE: 'conversation:message:receive',
  TYPING_START: 'conversation:typing:start',
  TYPING_STOP: 'conversation:typing:stop',
  STATUS_CHANGE: 'conversation:status:change',
} as const;
