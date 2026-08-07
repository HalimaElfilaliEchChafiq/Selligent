import { ToolDefinition } from '../providers/ai-provider.interface';

export const SEARCH_PRODUCTS_TOOL: ToolDefinition = {
  name: 'search_products',
  description:
    'Search the product catalog for specific items. Use this when the prospect asks about ' +
    'specific products, features, or pricing for items you do not have in context.',
  parameters: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description: 'Search query (product name, feature, or category)',
      },
      category: {
        type: 'string',
        description: 'Optional product category to filter results',
      },
      max_results: {
        type: 'integer',
        description: 'Maximum number of results to return (default: 5)',
        minimum: 1,
        maximum: 20,
      },
    },
    required: ['query'],
  },
};

export interface SearchProductsArgs {
  query: string;
  category?: string;
  max_results?: number;
}
