/**
 * search_products — semantic search in the tenant's product catalogue.
 */
import { ToolDefinition } from '../providers/ai-provider.interface';

export const SEARCH_PRODUCTS_TOOL: ToolDefinition = {
  name: 'search_products',
  description:
    'Search the product catalogue (names, prices, warranties, installation delays). ' +
    'Use it when the prospect asks about products or prices that are not in your context.',
  parameters: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description: 'What the prospect is looking for',
      },
      max_results: {
        type: 'integer',
        description: 'Maximum number of results (default: 3)',
        minimum: 1,
        maximum: 10,
      },
    },
    required: ['query'],
  },
};

export interface SearchProductsArgs {
  query: string;
  max_results?: number;
}
