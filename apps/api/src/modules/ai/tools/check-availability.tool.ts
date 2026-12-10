/**
 * check_availability — lists the team's free slots for a given day.
 */
import { ToolDefinition } from '../providers/ai-provider.interface';

export const CHECK_AVAILABILITY_TOOL: ToolDefinition = {
  name: 'check_availability',
  description:
    'List the free appointment slots of the team for a given day. Use it when the prospect ' +
    'wants a meeting or a visit but has not chosen a precise time yet.',
  parameters: {
    type: 'object',
    properties: {
      date: {
        type: 'string',
        description: 'Day to check, format YYYY-MM-DD',
      },
    },
    required: ['date'],
  },
};

export interface CheckAvailabilityArgs {
  date: string;
}
