/**
 * Quote and proposal types shared between backend and frontend.
 */

/** Quote lifecycle status */
export enum QuoteStatus {
  DRAFT = 'DRAFT',
  SENT = 'SENT',
  VIEWED = 'VIEWED',
  ACCEPTED = 'ACCEPTED',
  REJECTED = 'REJECTED',
  EXPIRED = 'EXPIRED',
}

/** Individual line item on a quote */
export interface QuoteLineItem {
  id: string;
  quoteId: string;
  productId?: string;
  description: string;
  quantity: number;
  unitPrice: number;
  discount?: number;
  discountType?: 'percentage' | 'fixed';
  taxRate?: number;
  subtotal: number;
  total: number;
  sortOrder: number;
}

/** Quote entity */
export interface Quote {
  id: string;
  tenantId: string;
  quoteNumber: string;
  prospectId?: string;
  assignedTo?: string;
  status: QuoteStatus;
  title: string;
  notes?: string;
  currency: string;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  total: number;
  validUntil?: Date | string;
  sentAt?: Date | string;
  viewedAt?: Date | string;
  acceptedAt?: Date | string;
  rejectedAt?: Date | string;
  lineItems: QuoteLineItem[];
  createdAt: Date | string;
  updatedAt: Date | string;
}

/** Create quote request */
export interface CreateQuoteRequest {
  title: string;
  prospectId?: string;
  currency: string;
  notes?: string;
  validUntil?: string;
  lineItems: Omit<QuoteLineItem, 'id' | 'quoteId' | 'subtotal' | 'total'>[];
}

/** Update quote request */
export type UpdateQuoteRequest = Partial<
  Pick<Quote, 'title' | 'notes' | 'currency' | 'validUntil' | 'status'>
> & {
  lineItems?: Omit<QuoteLineItem, 'id' | 'quoteId' | 'subtotal' | 'total'>[];
};
