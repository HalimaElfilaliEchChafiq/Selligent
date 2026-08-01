/**
 * Authentication and authorization types shared between backend and frontend.
 */

/** Login request body */
export interface LoginRequest {
  email: string;
  password: string;
  mfaCode?: string;
}

/** Registration request body */
export interface RegisterRequest {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  companyName: string;
  timezone?: string;
  language?: string;
}

/** Token pair returned after successful authentication */
export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

/** JWT payload embedded in the access token */
export interface JwtPayload {
  /** User ID */
  sub: string;
  /** Tenant ID */
  tenantId: string;
  /** User role */
  role: string;
  /** Granted permissions list */
  permissions: string[];
  /** Email address */
  email: string;
  /** Issued at timestamp */
  iat: number;
  /** Expiry timestamp */
  exp: number;
}

/** JWT payload for the widget (visitor-facing) */
export interface WidgetJwtPayload {
  tenantId: string;
  visitorId: string;
  permissions: ['widget:chat'];
  iat: number;
  exp: number;
}

/** Refresh token request body */
export interface RefreshTokenRequest {
  refreshToken: string;
}

/** Authenticated user attached to the request context */
export interface AuthenticatedUser {
  id: string;
  tenantId: string;
  email: string;
  role: string;
  permissions: string[];
}
