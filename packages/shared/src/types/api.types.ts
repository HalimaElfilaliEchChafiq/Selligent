/**
 * Generic API response types shared between backend and frontend.
 */

/** Pagination metadata attached to list responses */
export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

/** Standard successful API response envelope */
export interface ApiResponse<T> {
  success: true;
  data: T;
  meta?: {
    timestamp: string;
    correlationId?: string;
    pagination?: PaginationMeta;
  };
}

/** Standard error API response envelope */
export interface ApiError {
  success: false;
  error: {
    code: string;
    message: string | string[];
    statusCode: number;
    timestamp: string;
    correlationId: string;
    path?: string;
  };
}

/** Union of success and error responses */
export type ApiResult<T> = ApiResponse<T> | ApiError;

/** Paginated list response */
export type PaginatedResponse<T> = {
  success: true;
  data: T[];
  meta: {
    timestamp: string;
    correlationId?: string;
    pagination: PaginationMeta;
  };
};

/** Sort order for list queries */
export type SortOrder = 'asc' | 'desc';

/** Generic query filter for list endpoints */
export interface ListQuery {
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortOrder?: SortOrder;
  search?: string;
}
