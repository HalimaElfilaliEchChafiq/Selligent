/**
 * Communication channel constants and metadata.
 */
import { ConversationChannel } from '../types/conversation.types';

export interface ChannelConfig {
  label: string;
  icon: string;
  supportsMedia: boolean;
  supportsVoice: boolean;
  requiresPhoneNumber: boolean;
  requiresEmail: boolean;
  maxMessageLength: number;
}

export const CHANNEL_CONFIG: Record<ConversationChannel, ChannelConfig> = {
  [ConversationChannel.WEB]: {
    label: 'Web Chat',
    icon: 'chat-bubble',
    supportsMedia: true,
    supportsVoice: false,
    requiresPhoneNumber: false,
    requiresEmail: false,
    maxMessageLength: 4000,
  },
  [ConversationChannel.WHATSAPP]: {
    label: 'WhatsApp',
    icon: 'whatsapp',
    supportsMedia: true,
    supportsVoice: true,
    requiresPhoneNumber: true,
    requiresEmail: false,
    maxMessageLength: 4096,
  },
  [ConversationChannel.FACEBOOK]: {
    label: 'Facebook Messenger',
    icon: 'facebook',
    supportsMedia: true,
    supportsVoice: false,
    requiresPhoneNumber: false,
    requiresEmail: false,
    maxMessageLength: 2000,
  },
  [ConversationChannel.INSTAGRAM]: {
    label: 'Instagram DM',
    icon: 'instagram',
    supportsMedia: true,
    supportsVoice: false,
    requiresPhoneNumber: false,
    requiresEmail: false,
    maxMessageLength: 1000,
  },
  [ConversationChannel.TELEGRAM]: {
    label: 'Telegram',
    icon: 'telegram',
    supportsMedia: true,
    supportsVoice: true,
    requiresPhoneNumber: true,
    requiresEmail: false,
    maxMessageLength: 4096,
  },
  [ConversationChannel.EMAIL]: {
    label: 'Email',
    icon: 'email',
    supportsMedia: true,
    supportsVoice: false,
    requiresPhoneNumber: false,
    requiresEmail: true,
    maxMessageLength: 50000,
  },
  [ConversationChannel.SMS]: {
    label: 'SMS',
    icon: 'sms',
    supportsMedia: false,
    supportsVoice: false,
    requiresPhoneNumber: true,
    requiresEmail: false,
    maxMessageLength: 160,
  },
  [ConversationChannel.VOICE]: {
    label: 'Voice',
    icon: 'phone',
    supportsMedia: false,
    supportsVoice: true,
    requiresPhoneNumber: true,
    requiresEmail: false,
    maxMessageLength: 0,
  },
};

/** All active channels for UI dropdowns */
export const ALL_CHANNELS = Object.values(ConversationChannel);
