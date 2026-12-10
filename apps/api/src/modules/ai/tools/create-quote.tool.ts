/**
 * create_quote — builds a real quote from the tenant's product catalogue.
 *
 * The model only names the products and quantities: prices, taxes and
 * currency always come from the catalogue, never from the model.
 */
import { ToolDefinition } from '../providers/ai-provider.interface';

export const CREATE_QUOTE_TOOL: ToolDefinition = {
  name: 'create_quote',
  description:
    'Create a formal quote (devis) for the prospect from the product catalogue and email it as a PDF. ' +
    'Call it only after the prospect asked for a quote AND you already saved their name and email ' +
    'with save_contact_info. Never invent prices: prices are taken from the catalogue.',
  parameters: {
    type: 'object',
    properties: {
      title: {
        type: 'string',
        description: 'Short title for the quote, in the prospect language',
      },
      items: {
        type: 'array',
        description: 'Products to include in the quote',
        items: {
          type: 'object',
          properties: {
            product: {
              type: 'string',
              description: 'Exact product name or SKU from the catalogue',
            },
            quantity: { type: 'number', description: 'Quantity', minimum: 1 },
          },
          required: ['product', 'quantity'],
        },
      },
      notes: {
        type: 'string',
        description: 'Optional notes (installation city, roof type...)',
      },
    },
    required: ['title', 'items'],
  },
};

export interface CreateQuoteArgs {
  title: string;
  items: Array<{
    product?: string;
    /** Older argument names, still accepted */
    name?: string;
    quantity?: number;
  }>;
  notes?: string;
}
