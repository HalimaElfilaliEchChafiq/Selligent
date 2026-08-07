import { ToolDefinition } from '../providers/ai-provider.interface';

export const CREATE_QUOTE_TOOL: ToolDefinition = {
  name: 'create_quote',
  description:
    'Create a price quote for the prospect. Use this when the prospect asks for pricing, ' +
    'a proposal, or wants to know the cost of specific products/services.',
  parameters: {
    type: 'object',
    properties: {
      title: {
        type: 'string',
        description:
          'Brief title for the quote (e.g. "Software License Proposal for Acme Corp")',
      },
      items: {
        type: 'array',
        description: 'List of products or services to include in the quote',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string', description: 'Product or service name' },
            description: { type: 'string', description: 'Brief description' },
            quantity: { type: 'number', description: 'Quantity', minimum: 1 },
            unit_price: {
              type: 'number',
              description: 'Price per unit in EUR',
              minimum: 0,
            },
          },
          required: ['name', 'quantity', 'unit_price'],
        },
      },
      discount_percent: {
        type: 'number',
        description: 'Optional discount percentage (0-100)',
        minimum: 0,
        maximum: 100,
      },
      valid_days: {
        type: 'integer',
        description: 'Number of days the quote is valid for (default: 30)',
        minimum: 1,
        maximum: 365,
      },
      notes: {
        type: 'string',
        description: 'Additional notes or terms to include in the quote',
      },
    },
    required: ['title', 'items'],
  },
};

export interface CreateQuoteArgs {
  title: string;
  items: Array<{
    name: string;
    description?: string;
    quantity: number;
    unit_price: number;
  }>;
  discount_percent?: number;
  valid_days?: number;
  notes?: string;
}
