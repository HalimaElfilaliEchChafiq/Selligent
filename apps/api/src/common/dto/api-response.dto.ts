/**
 * API response wrapper types.
 * Generic TypeScript types for standardized API response envelopes.
 * These mirror the shape produced by TransformInterceptor and exception filters.
 */
import { PaginationMeta } from './pagination.dto';

export interface SuccessResponse<T> {
  success: true;
  data: T;
  meta: {
    timestamp: string;
    correlationId?: string;
    pagination?: PaginationMeta;
  };
}

export interface ErrorResponse {
  success: false;
  error: {
    statusCode: number;
    message: string | string[];
    error: string;
    correlationId?: string;
    timestamp: string;
    path: string;
  };
}

export type ApiResponse<T> = SuccessResponse<T> | ErrorResponse;

/** Helper to create a paginated data wrapper for service layer use */
export function paginated<T>(
  data: T[],
  total: number,
  page: number,
  pageSize: number,
): {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
} {
  return {
    items: data,
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  };
}
