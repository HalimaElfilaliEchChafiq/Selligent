/**
 * save_contact_info — stores the details the visitor gives during the chat
 * on their prospect record (the widget creates an anonymous prospect).
 */
import { ToolDefinition } from '../providers/ai-provider.interface';

export const SAVE_CONTACT_INFO_TOOL: ToolDefinition = {
  name: 'save_contact_info',
  description:
    'Save the contact details the prospect just gave you (name, email, phone, company, city). ' +
    'Call it as soon as the prospect shares any of them. Only pass values the prospect actually wrote.',
  parameters: {
    type: 'object',
    properties: {
      name: { type: 'string', description: 'Full name' },
      email: { type: 'string', description: 'Email address' },
      phone: { type: 'string', description: 'Phone number' },
      company: { type: 'string', description: 'Company name, if any' },
      city: { type: 'string', description: 'City' },
    },
  },
};

export interface SaveContactInfoArgs {
  name?: string;
  email?: string;
  phone?: string;
  company?: string;
  city?: string;
}
