import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

import { EmailChannelHandler } from './email-channel.handler';
import { ChannelType } from '../interfaces/channel-handler.interface';

// ─── Nodemailer mock ──────────────────────────────────────────────────────────

jest.mock('nodemailer', () => ({
  createTransport: jest.fn().mockReturnValue({
    sendMail: jest.fn().mockResolvedValue({ messageId: 'test-msg-id' }),
  }),
}));

const mockSendMail = jest.fn().mockResolvedValue({ messageId: 'test-msg-id' });
(nodemailer.createTransport as jest.Mock).mockReturnValue({
  sendMail: mockSendMail,
});

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('EmailChannelHandler', () => {
  let handler: EmailChannelHandler;
  let configGet: jest.Mock;

  beforeEach(async () => {
    configGet = jest.fn((key: string, def?: unknown) => {
      const vals: Record<string, unknown> = {
        EMAIL_PROVIDER: 'smtp',
        SMTP_HOST: 'localhost',
        SMTP_PORT: 587,
        SMTP_USER: 'user',
        SMTP_PASS: 'pass',
        SMTP_FROM: 'Selligent <noreply@selligent.io>',
      };
      return vals[key] ?? def;
    });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EmailChannelHandler,
        { provide: ConfigService, useValue: { get: configGet } },
      ],
    }).compile();

    handler = module.get<EmailChannelHandler>(EmailChannelHandler);
    mockSendMail.mockClear();
  });

  it('should have the correct channelType', () => {
    expect(handler.channelType).toBe(ChannelType.EMAIL);
  });

  // ── parseInbound — SendGrid format ─────────────────────────────────────────

  describe('parseInbound (SendGrid)', () => {
    const sendGridPayload = {
      from: 'John Doe <john@example.com>',
      to: 'support@company.com',
      subject: 'Hello there',
      text: 'I need help with my order.',
      'message-id': '<msg-sg-001@example.com>',
      timestamp: '1700000000',
    };

    it('should parse a valid SendGrid payload', async () => {
      const result = await handler.parseInbound(sendGridPayload, {});

      expect(result).not.toBeNull();
      expect(result?.channel).toBe(ChannelType.EMAIL);
      expect(result?.from).toBe('john@example.com');
      expect(result?.fromName).toBe('John Doe');
      expect(result?.to).toBe('support@company.com');
      expect(result?.body).toBe('I need help with my order.');
      expect(result?.subject).toBe('Hello there');
      expect(result?.externalMessageId).toBe('<msg-sg-001@example.com>');
      expect(result?.attachments).toEqual([]);
    });

    it('should lowercase and trim the from email', async () => {
      const result = await handler.parseInbound(
        { ...sendGridPayload, from: 'JOHN@EXAMPLE.COM' },
        {},
      );
      expect(result?.from).toBe('john@example.com');
    });

    it('should return null when body is empty', async () => {
      const result = await handler.parseInbound(
        { ...sendGridPayload, text: '', html: '' },
        {},
      );
      expect(result).toBeNull();
    });

    it('should return null when from is empty', async () => {
      const result = await handler.parseInbound(
        { ...sendGridPayload, from: '' },
        {},
      );
      expect(result).toBeNull();
    });

    it('should fall back to html body when text is absent', async () => {
      const result = await handler.parseInbound(
        { ...sendGridPayload, text: undefined, html: '<p>Hello world</p>' },
        {},
      );
      expect(result?.body).toBe('Hello world');
    });

    it('should generate a fallback externalMessageId when message-id is absent', async () => {
      const result = await handler.parseInbound(
        { ...sendGridPayload, 'message-id': undefined },
        {},
      );
      expect(result?.externalMessageId).toMatch(/^sg-/);
    });
  });

  // ── parseInbound — Postmark format ──────────────────────────────────────────

  describe('parseInbound (Postmark)', () => {
    beforeEach(() => {
      configGet.mockImplementation((key: string, def?: unknown) => {
        if (key === 'EMAIL_PROVIDER') return 'postmark';
        return def;
      });
    });

    const postmarkPayload = {
      FromFull: { Email: 'alice@example.com', Name: 'Alice' },
      To: 'support@company.com',
      Subject: 'Postmark test',
      TextBody: 'Hello from Postmark',
      MessageID: 'pm-00001',
      Date: '2024-01-15T12:00:00Z',
      Attachments: [
        {
          Name: 'doc.pdf',
          ContentType: 'application/pdf',
          ContentLength: 1024,
          Content: Buffer.from('pdf-content').toString('base64'),
        },
      ],
    };

    it('should parse a valid Postmark payload', async () => {
      const result = await handler.parseInbound(postmarkPayload, {});

      expect(result).not.toBeNull();
      expect(result?.channel).toBe(ChannelType.EMAIL);
      expect(result?.from).toBe('alice@example.com');
      expect(result?.fromName).toBe('Alice');
      expect(result?.body).toBe('Hello from Postmark');
      expect(result?.externalMessageId).toBe('pm-00001');
      expect(result?.attachments).toHaveLength(1);
      expect(result?.attachments[0].filename).toBe('doc.pdf');
    });

    it('should return null when TextBody is absent', async () => {
      const result = await handler.parseInbound(
        { ...postmarkPayload, TextBody: undefined },
        {},
      );
      expect(result).toBeNull();
    });
  });

  // ── Webhook verification ─────────────────────────────────────────────────

  describe('verifyWebhook', () => {
    it('should return true when no secret is configured (dev mode)', () => {
      configGet.mockReturnValue(undefined);
      const result = handler.verifyWebhook(Buffer.from('test'), {});
      expect(result).toBe(true);
    });

    it('should verify SendGrid HMAC signature', () => {
      const secret = 'my-sendgrid-secret';
      const rawBody = Buffer.from('{"event":"inbound"}');
      const timestamp = '1700000000';

      // Compute expected HMAC
      const crypto = require('crypto') as typeof import('crypto');
      const expected = crypto
        .createHmac('sha256', secret)
        .update(timestamp + rawBody.toString())
        .digest('base64');

      configGet.mockImplementation((key: string) => {
        if (key === 'EMAIL_WEBHOOK_SECRET') return secret;
        if (key === 'EMAIL_PROVIDER') return 'smtp';
        return undefined;
      });

      const result = handler.verifyWebhook(rawBody, {
        'x-twilio-email-event-webhook-timestamp': timestamp,
        'x-twilio-email-event-webhook-signature': expected,
      });

      expect(result).toBe(true);
    });

    it('should reject an invalid SendGrid signature', () => {
      configGet.mockImplementation((key: string) => {
        if (key === 'EMAIL_WEBHOOK_SECRET') return 'correct-secret';
        if (key === 'EMAIL_PROVIDER') return 'smtp';
        return undefined;
      });

      const result = handler.verifyWebhook(Buffer.from('body'), {
        'x-twilio-email-event-webhook-timestamp': '123',
        'x-twilio-email-event-webhook-signature': 'wrong-signature-padded123==',
      });

      expect(result).toBe(false);
    });
  });

  // ── sendOutbound ─────────────────────────────────────────────────────────

  describe('sendOutbound', () => {
    it('should call nodemailer sendMail with the correct options', async () => {
      await handler.sendOutbound({
        channel: ChannelType.EMAIL,
        to: 'recipient@example.com',
        body: 'Hello!',
        subject: 'Test Subject',
      });

      expect(mockSendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'recipient@example.com',
          subject: 'Test Subject',
          text: 'Hello!',
        }),
      );
    });

    it('should set In-Reply-To header when replyToMessageId is given', async () => {
      await handler.sendOutbound({
        channel: ChannelType.EMAIL,
        to: 'recipient@example.com',
        body: 'Reply body',
        replyToMessageId: '<original-msg-id@example.com>',
      });

      expect(mockSendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          inReplyTo: '<original-msg-id@example.com>',
          references: '<original-msg-id@example.com>',
        }),
      );
    });

    it('should use (No Subject) when subject is omitted', async () => {
      await handler.sendOutbound({
        channel: ChannelType.EMAIL,
        to: 'recipient@example.com',
        body: 'Body without subject',
      });

      expect(mockSendMail).toHaveBeenCalledWith(
        expect.objectContaining({ subject: '(No Subject)' }),
      );
    });
  });
});
