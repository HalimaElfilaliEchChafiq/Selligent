import { ToolDefinition } from '../providers/ai-provider.interface';

export const TRANSFER_TO_HUMAN_TOOL: ToolDefinition = {
  name: 'transfer_to_human',
  description:
    'Transfer the conversation to a human sales agent. Use this when: ' +
    '(1) the prospect is frustrated or explicitly asks for a human, ' +
    '(2) the question involves legal/contractual matters, ' +
    '(3) the deal value is very large, ' +
    '(4) you cannot help after multiple attempts.',
  parameters: {
    type: 'object',
    properties: {
      reason: {
        type: 'string',
        description:
          'Reason for the transfer — this will be shown to the human agent taking over',
      },
      urgency: {
        type: 'string',
        description: 'Transfer urgency level',
        enum: ['low', 'medium', 'high'],
      },
      summary: {
        type: 'string',
        description:
          'Brief summary of the conversation so far to help the human agent get up to speed quickly',
      },
      preferred_agent: {
        type: 'string',
        description: 'Optional: name or ID of a specific agent to route to',
      },
    },
    required: ['reason', 'urgency'],
  },
};

export interface TransferToHumanArgs {
  reason: string;
  urgency: 'low' | 'medium' | 'high';
  summary?: string;
  preferred_agent?: string;
}
