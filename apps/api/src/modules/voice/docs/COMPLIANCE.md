# Voice AI — Regulatory Compliance Guide

## TCPA (Telephone Consumer Protection Act) — United States

### Requirements for Automated Calling

1. **Prior Express Written Consent**
   - Required before making any automated or pre-recorded calls to cell phones
   - Consent must be obtained in writing (electronic signatures accepted)
   - Must clearly disclose that automated calls/texts will be sent
   - Cannot be a condition of purchase

2. **Calling Hours**
   - Calls may only be placed between **8:00 AM and 9:00 PM** (recipient's local time)
   - System must detect recipient timezone from area code

3. **Do-Not-Call (DNC) Compliance**
   - Maintain an internal DNC list
   - Honor requests to stop calling within **30 days**
   - Scrub against the **National DNC Registry** every 31 days
   - Record the date and source of every DNC request

4. **Caller ID**
   - Must transmit accurate caller ID information
   - Must provide a valid callback number

5. **Opt-Out Mechanism**
   - Provide an automated opt-out option at the **beginning** of each call
   - Example: "Press 1 to be removed from our call list"
   - Process opt-outs immediately

### Implementation Checklist

- [ ] Store consent records with timestamp, IP, and consent text
- [ ] Implement timezone detection from phone number area code
- [ ] Enforce 8AM-9PM calling window per recipient timezone
- [ ] Maintain internal DNC list with scrubbing
- [ ] Add opt-out IVR prompt to all outbound calls
- [ ] Log all call attempts for audit trail
- [ ] Implement consent revocation via API and voice command

---

## GDPR (General Data Protection Regulation) — European Union

### Requirements for Voice AI

1. **Lawful Basis**
   - Obtain **explicit consent** before making automated calls
   - Or demonstrate **legitimate interest** with documented assessment
   - Consent must be freely given, specific, informed, and unambiguous

2. **Right to Be Informed**
   - Inform the recipient at the start of each call:
     - That the call is being recorded
     - That AI/automation is being used
     - The purpose of the call
     - How to opt out

3. **Recording Consent**
   - Must obtain consent before recording a call
   - Play a recording disclosure message at the start
   - Example: "This call may be recorded for quality and training purposes"

4. **Data Retention**
   - Define and enforce retention periods for call recordings
   - Default: **90 days** (configurable per tenant)
   - Automatically delete recordings after retention period

5. **Right to Access / Erasure**
   - Provide call recording transcripts on request
   - Delete recordings and transcripts upon erasure request
   - Complete erasure within **30 days**

6. **Data Processing Agreement (DPA)**
   - Required with all sub-processors (Twilio, OpenAI, ElevenLabs)
   - Document data flows between services

### Implementation Checklist

- [ ] Record consent with ISO 8601 timestamp and method
- [ ] Play AI disclosure and recording notice at call start
- [ ] Implement configurable retention periods per tenant
- [ ] Build automated retention cleanup job (cron)
- [ ] Support DSAR (Data Subject Access Request) for call data
- [ ] Support Right to Erasure for call recordings
- [ ] Document sub-processor data flows

---

## Environment Variables

```env
# Telephony (Twilio)
TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=your_auth_token
TWILIO_PHONE_NUMBER=+1234567890

# Speech-to-Text (Whisper)
OPENAI_API_KEY=sk-xxx              # Shared with AI module
WHISPER_MODEL=whisper-1

# Text-to-Speech (ElevenLabs)
ELEVENLABS_API_KEY=your_api_key
ELEVENLABS_DEFAULT_VOICE_ID=21m00Tcm4TlvDq8ikWAM
ELEVENLABS_MODEL=eleven_multilingual_v2

# Recording Storage
VOICE_S3_BUCKET=selligent-call-recordings
VOICE_S3_REGION=us-east-1

# Pipeline Configuration
VOICE_TARGET_LATENCY_MS=500
VOICE_RETENTION_DAYS=90

# Application
APP_URL=https://your-domain.com
```

## Sub-Processor Data Flows

| Provider         | Data Sent                 | Purpose           | DPA Required |
| ---------------- | ------------------------- | ----------------- | ------------ |
| Twilio           | Phone numbers, call audio | Telephony routing | ✅ Yes       |
| OpenAI (Whisper) | Call audio chunks         | Speech-to-text    | ✅ Yes       |
| ElevenLabs       | AI response text          | Text-to-speech    | ✅ Yes       |
| AWS S3           | Call recordings           | Storage           | ✅ Yes       |
