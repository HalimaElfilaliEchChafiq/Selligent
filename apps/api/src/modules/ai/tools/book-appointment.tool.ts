import { ToolDefinition } from '../providers/ai-provider.interface';

export const BOOK_APPOINTMENT_TOOL: ToolDefinition = {
  name: 'book_appointment',
  description:
    'Schedule a meeting, demo, or call with the prospect. Use this when they express ' +
    'interest in seeing a demo, having a call, or setting up a follow-up meeting.',
  parameters: {
    type: 'object',
    properties: {
      title: {
        type: 'string',
        description:
          'Meeting title (e.g. "Product Demo with Acme Corp", "Follow-up Call")',
      },
      start_datetime: {
        type: 'string',
        description:
          'ISO 8601 datetime for the start of the meeting (e.g. "2024-02-15T14:00:00Z"). ' +
          'If the prospect gives a relative time like "tomorrow at 2pm", convert to ISO.',
      },
      duration_minutes: {
        type: 'integer',
        description: 'Duration of the meeting in minutes (default: 30)',
        minimum: 15,
        maximum: 240,
      },
      meeting_type: {
        type: 'string',
        description: 'Type of meeting',
        enum: [
          'demo',
          'discovery_call',
          'follow_up',
          'negotiation',
          'onboarding',
        ],
      },
      location: {
        type: 'string',
        description:
          'Meeting location or video call link. Leave empty to use default video conferencing.',
      },
      notes: {
        type: 'string',
        description: 'Additional agenda or preparation notes for the meeting',
      },
    },
    required: ['title', 'start_datetime'],
  },
};

export interface BookAppointmentArgs {
  title: string;
  start_datetime: string;
  duration_minutes?: number;
  meeting_type?:
    'demo' | 'discovery_call' | 'follow_up' | 'negotiation' | 'onboarding';
  location?: string;
  notes?: string;
}
