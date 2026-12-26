import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { DataSource, Repository } from 'typeorm';

import {
  ChannelRouterService,
  CHANNEL_MESSAGE_RECEIVED,
} from './channel-router.service';
import { EmailChannelHandler } from './email/email-channel.handler';
import { WhatsAppChannelHandler } from './whatsapp/whatsapp-channel.handler';
import { ChannelType } from './interfaces/channel-handler.interface';
import {
  Conversation,
  ConversationChannel,
  ConversationStatus,
} from '../conversations/entities/conversation.entity';
import { Message, MessageRole } from '../conversations/entities/message.entity';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function makeConversation(overrides: Partial<Conversation> = {}): Conversation {
  return {
    id: 'conv-1',
    tenantId: 'tenant-1',
    prospectId: 'prospect-1',
    channel: ConversationChannel.EMAIL,
    status: ConversationStatus.ACTIVE,
    aiHandled: true,
    subject: 'Test inquiry',
    assignedToId: null,
    sentimentScore: null,
    summary: null,
    metadata: {},
    closedAt: null,
    firstResponseAt: null,
    externalId: null,
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-01'),
    prospect: null as never,
    assignedTo: null,
    messages: [],
    ...overrides,
  };
}

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('ChannelRouterService', () => {
  let service: ChannelRouterService;
  let emailHandler: jest.Mocked<EmailChannelHandler>;
  let conversationRepo: jest.Mocked<Repository<Conversation>>;
  let messageRepo: jest.Mocked<Repository<Message>>;
  let dataSource: jest.Mocked<DataSource>;
  let eventEmitter: jest.Mocked<EventEmitter2>;

  beforeEach(async () => {
    emailHandler = {
      channelType: ChannelType.EMAIL,
      parseInbound: jest.fn(),
      sendOutbound: jest.fn(),
      verifyWebhook: jest.fn().mockReturnValue(true),
    } as unknown as jest.Mocked<EmailChannelHandler>;

    conversationRepo = {
      findOne: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
    } as unknown as jest.Mocked<Repository<Conversation>>;

    messageRepo = {
      create: jest.fn(),
      save: jest.fn(),
    } as unknown as jest.Mocked<Repository<Message>>;

    dataSource = {
      query: jest.fn(),
    } as unknown as jest.Mocked<DataSource>;

    eventEmitter = {
      emit: jest.fn(),
    } as unknown as jest.Mocked<EventEmitter2>;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ChannelRouterService,
        {
          provide: getRepositoryToken(Conversation),
          useValue: conversationRepo,
        },
        { provide: getRepositoryToken(Message), useValue: messageRepo },
        { provide: DataSource, useValue: dataSource },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, def?: unknown) => {
              const vals: Record<string, unknown> = {
                'redis.host': 'localhost',
                'redis.port': 6379,
              };
              return vals[key] ?? def;
            }),
          },
        },
        { provide: EventEmitter2, useValue: eventEmitter },
        { provide: EmailChannelHandler, useValue: emailHandler },
        {
          provide: WhatsAppChannelHandler,
          useValue: { channelType: ChannelType.WHATSAPP },
        },
      ],
    }).compile();

    service = module.get<ChannelRouterService>(ChannelRouterService);

    // Manually init without Redis (replace redis with a stub)
    (service as unknown as Record<string, unknown>)['redis'] = {
      set: jest.fn().mockResolvedValue('OK'), // 'OK' = key was new → not duplicate
      on: jest.fn(),
    };

    // Register the email handler
    service.registerHandler(emailHandler);
  });

  // ── Handler Registry ─────────────────────────────────────────────────────

  describe('handler registry', () => {
    it('should register and retrieve a handler by channel type', () => {
      const handler = service.getHandler(ChannelType.EMAIL);
      expect(handler).toBe(emailHandler);
    });

    it('should throw BadRequestException for unknown channel', () => {
      expect(() => service.getHandler(ChannelType.WHATSAPP)).toThrow(
        BadRequestException,
      );
    });
  });

  // ── Webhook verification ─────────────────────────────────────────────────

  describe('verifyWebhook', () => {
    it('should delegate verification to the channel handler', () => {
      const rawBody = Buffer.from('test');
      const headers = { 'x-signature': 'abc' };
      const result = service.verifyWebhook(ChannelType.EMAIL, rawBody, headers);
      expect(result).toBe(true);
      expect(emailHandler.verifyWebhook).toHaveBeenCalledWith(rawBody, headers);
    });

    it('should return false for an unregistered channel', () => {
      const result = service.verifyWebhook(
        ChannelType.WHATSAPP,
        Buffer.from(''),
        {},
      );
      expect(result).toBe(false);
    });
  });

  // ── Inbound routing ──────────────────────────────────────────────────────

  describe('routeInbound', () => {
    const rawPayload = {
      from: 'user@example.com',
      to: 'support@company.com',
      subject: 'Hello',
      text: 'Hi there',
      'message-id': 'msg-001',
      timestamp: '1700000000',
    };

    const inboundMessage = {
      channel: ChannelType.EMAIL,
      externalMessageId: 'msg-001',
      from: 'user@example.com',
      fromName: null,
      to: 'support@company.com',
      body: 'Hi there',
      subject: 'Hello',
      attachments: [],
      rawPayload,
      sentAt: new Date(),
    };

    beforeEach(() => {
      emailHandler.parseInbound.mockResolvedValue(inboundMessage);

      // Tenant resolution: return tenant-1
      dataSource.query
        .mockResolvedValueOnce([{ id: 'tenant-1' }]) // inbound email lookup
        .mockResolvedValueOnce([{ id: 'prospect-1' }]); // prospect lookup

      const conversation = makeConversation();
      conversationRepo.findOne.mockResolvedValue(null); // no existing conversation
      conversationRepo.create.mockReturnValue(conversation);
      conversationRepo.save.mockResolvedValue(conversation);

      const message: Message = {
        id: 'msg-1',
        tenantId: 'tenant-1',
        conversationId: 'conv-1',
        role: MessageRole.USER,
        content: 'Hi there',
        metadata: {},
        isHidden: false,
        parentMessageId: null,
        createdAt: new Date(),
        conversation: null as never,
      };
      messageRepo.create.mockReturnValue(message);
      messageRepo.save.mockResolvedValue(message);
    });

    it('should parse, route, and persist an inbound message', async () => {
      const result = await service.routeInbound(
        ChannelType.EMAIL,
        rawPayload,
        {},
      );
      expect(result).toMatchObject({
        conversationId: 'conv-1',
        messageId: 'msg-1',
      });
      expect(emailHandler.parseInbound).toHaveBeenCalledWith(rawPayload, {});
      expect(conversationRepo.save).toHaveBeenCalled();
      expect(messageRepo.save).toHaveBeenCalled();
    });

    it('should emit CHANNEL_MESSAGE_RECEIVED after routing', async () => {
      await service.routeInbound(ChannelType.EMAIL, rawPayload, {});
      expect(eventEmitter.emit).toHaveBeenCalledWith(
        CHANNEL_MESSAGE_RECEIVED,
        expect.objectContaining({
          channel: ChannelType.EMAIL,
          from: 'user@example.com',
          body: 'Hi there',
          conversationId: 'conv-1',
        }),
      );
    });

    it('should return null when parseInbound returns null (status event)', async () => {
      emailHandler.parseInbound.mockResolvedValue(null);
      const result = await service.routeInbound(
        ChannelType.EMAIL,
        rawPayload,
        {},
      );
      expect(result).toBeNull();
      expect(eventEmitter.emit).not.toHaveBeenCalled();
    });

    it('should return null when no tenant can be resolved', async () => {
      // Reset the mock to clear values queued by beforeEach before setting
      // test-specific return values — otherwise beforeEach values are consumed first.
      dataSource.query.mockReset();
      dataSource.query
        .mockResolvedValueOnce([]) // no tenant by email
        .mockResolvedValueOnce([]) // no tenant by domain
        .mockResolvedValueOnce([]); // no fallback tenant
      const result = await service.routeInbound(
        ChannelType.EMAIL,
        rawPayload,
        {},
      );
      expect(result).toBeNull();
    });

    it('should skip duplicate messages', async () => {
      (service as unknown as Record<string, Record<string, unknown>>)[
        'redis'
      ].set = jest.fn().mockResolvedValue(null); // null = key already existed
      const result = await service.routeInbound(
        ChannelType.EMAIL,
        rawPayload,
        {},
      );
      expect(result).toBeNull();
    });
  });

  // ── Outbound reply ───────────────────────────────────────────────────────

  describe('sendReply', () => {
    it('should delegate to the email handler sendOutbound', async () => {
      emailHandler.sendOutbound.mockResolvedValue(undefined);
      await service.sendReply(ChannelType.EMAIL, 'user@example.com', 'Hello!', {
        subject: 'Re: Test',
      });
      expect(emailHandler.sendOutbound).toHaveBeenCalledWith(
        expect.objectContaining({
          channel: ChannelType.EMAIL,
          to: 'user@example.com',
          body: 'Hello!',
          subject: 'Re: Test',
        }),
      );
    });
  });
});
