# Meta App Review — WhatsApp Business API Approval Process

## Overview

WhatsApp Business API access requires a Meta-approved business account and app review.
This document covers the full setup and approval process.

## Prerequisites

1. **Meta Business Account** — [business.facebook.com](https://business.facebook.com)
2. **Meta Developer Account** — [developers.facebook.com](https://developers.facebook.com)
3. **Verified Business** — Your business must be verified by Meta
4. **Phone Number** — A dedicated phone number not already registered with WhatsApp

## Step-by-Step Setup

### 1. Create a Meta App

1. Go to [developers.facebook.com/apps](https://developers.facebook.com/apps)
2. Click **"Create App"**
3. Select **"Business"** as the app type
4. Fill in the app name and select your Meta Business Account
5. On the dashboard, find **"WhatsApp"** and click **"Set Up"**

### 2. Configure WhatsApp Business

1. In the app dashboard, navigate to **WhatsApp > Getting Started**
2. You'll receive a **temporary access token** (valid 24h — for testing only)
3. Note your **Phone Number ID** and **WhatsApp Business Account ID**
4. Add a test phone number (your personal number) to the **allowed list**

### 3. Set Up Webhooks

1. Navigate to **WhatsApp > Configuration > Webhooks**
2. Set the callback URL to: `https://your-domain.com/api/v1/channels/webhook/whatsapp`
3. Set the **Verify Token** (same value as `WHATSAPP_VERIFY_TOKEN` env var)
4. Subscribe to these webhook fields:
   - `messages` — incoming messages
   - `message_template_status_update` — template approval/rejection notifications

### 4. Generate a Permanent Access Token

The temporary token expires in 24h. For production:

1. Go to **Business Settings > System Users**
2. Create a **System User** (Admin role)
3. Click **"Generate New Token"**
4. Select your WhatsApp app
5. Grant these permissions:
   - `whatsapp_business_management`
   - `whatsapp_business_messaging`
6. Copy the **permanent token** → set as `WHATSAPP_ACCESS_TOKEN`

### 5. Business Verification

Required for production access (sending to non-test numbers):

1. Go to **Business Settings > Security Center**
2. Click **"Start Verification"**
3. Provide:
   - Legal business name
   - Business address
   - Phone number
   - Website URL
   - Business documents (certificate of incorporation, utility bill, etc.)
4. Verification typically takes **2-7 business days**

### 6. Request Advanced Access (App Review)

After business verification:

1. Go to **App Dashboard > App Review > Permissions and Features**
2. Request these permissions:
   - `whatsapp_business_management` — manage templates and phone numbers
   - `whatsapp_business_messaging` — send and receive messages
3. For each permission, provide:
   - **Use case description** — explain why your app needs this access
   - **Screencast/video** — demonstrate the user flow (how messages are sent/received)
   - **Privacy policy URL** — must be publicly accessible
   - **Terms of service URL** — must be publicly accessible
4. Submit for review

### 7. App Review Timeline

| Stage                 | Duration           |
| --------------------- | ------------------ |
| Business Verification | 2-7 business days  |
| App Review submission | Same day           |
| App Review processing | 1-5 business days  |
| Total                 | 3-12 business days |

## Environment Variables

After approval, configure these in your `.env`:

```env
# WhatsApp Business API
WHATSAPP_PHONE_NUMBER_ID=123456789012345
WHATSAPP_ACCESS_TOKEN=EAAG...permanent_token
WHATSAPP_APP_SECRET=abc123def456
WHATSAPP_VERIFY_TOKEN=my-custom-verify-token
WHATSAPP_API_VERSION=v17.0
```

## Message Template Approval

Templates are required for outbound messages outside the 24h customer service window.

### Submitting Templates

1. Go to **WhatsApp Manager > Message Templates**
2. Click **"Create Template"**
3. Fill in:
   - **Name** — lowercase, underscores (e.g. `order_confirmation`)
   - **Category** — MARKETING, UTILITY, or AUTHENTICATION
   - **Language** — e.g. `en_US`
   - **Components** — Header, Body (with `{{1}}` variables), Footer, Buttons
4. Submit for review

### Template Review Guidelines

- **No promotional language** in UTILITY templates
- **Include opt-out instructions** in MARKETING templates
- **Variables must have sample values** for review
- Templates are typically approved within **24-48 hours**
- Rejected templates include a reason — fix and resubmit

### Template Categories

| Category       | Use Case                                                     | Review Speed      |
| -------------- | ------------------------------------------------------------ | ----------------- |
| UTILITY        | Order updates, appointment reminders, shipping notifications | Fast (often <24h) |
| MARKETING      | Promotions, newsletters, product announcements               | Standard (24-48h) |
| AUTHENTICATION | OTP codes, login verification                                | Fast (often <24h) |

## Rate Limits

| Tier   | Messages/day | Requirements        |
| ------ | ------------ | ------------------- |
| Tier 1 | 1,000        | New accounts        |
| Tier 2 | 10,000       | Good quality rating |
| Tier 3 | 100,000      | Maintained quality  |
| Tier 4 | Unlimited    | Top quality rating  |

Quality rating is based on:

- User blocks/reports
- Template message quality
- Response time to customer messages

## Compliance Notes

- **24-Hour Rule**: Freeform messages only allowed within 24h of last customer message
- **Opt-in Required**: Users must explicitly opt-in to receive WhatsApp messages
- **Opt-out**: Must provide clear opt-out mechanism
- **Data Privacy**: Comply with GDPR/CCPA for user phone numbers and message content
- **Content Policy**: No spam, scams, or prohibited content per Meta's Commerce Policy
