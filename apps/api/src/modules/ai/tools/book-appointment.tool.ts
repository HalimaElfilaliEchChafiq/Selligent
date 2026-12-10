/**
 * book_appointment — books a real appointment in the tenant calendar.
 */
import { ToolDefinition } from '../providers/ai-provider.interface';

export const BOOK_APPOINTMENT_TOOL: ToolDefinition = {
  name: 'book_appointment',
  description:
    'Book a meeting, technical visit or call with the prospect in the team calendar. ' +
    'Call it only once the prospect agreed on a precise date and time AND you already saved ' +
    'their name and email with save_contact_info. Use check_availability first if unsure.',
  parameters: {
    type: 'object',
    properties: {
      title: {
        type: 'string',
        description: 'Meeting title, e.g. "Visite technique - Kit Villa"',
      },
      start_datetime: {
        type: 'string',
        description:
          'Local start date and time in the company time zone, format YYYY-MM-DDTHH:mm ' +
          '(e.g. "2026-12-15T10:00"). Convert relative dates like "mardi prochain à 10h" using today\'s date.',
      },
      duration_minutes: {
        type: 'integer',
        description: 'Duration in minutes (default: 60)',
        minimum: 15,
        maximum: 240,
      },
      meeting_type: {
        type: 'string',
        description: 'Type of meeting',
        enum: ['demo', 'call', 'meeting', 'follow_up', 'onboarding', 'other'],
      },
      notes: {
        type: 'string',
        description: 'Address, needs or anything the team should know',
      },
    },
    required: ['title', 'start_datetime'],
  },
};

export interface BookAppointmentArgs {
  title: string;
  start_datetime: string;
  duration_minutes?: number;
  meeting_type?: string;
  notes?: string;
}
