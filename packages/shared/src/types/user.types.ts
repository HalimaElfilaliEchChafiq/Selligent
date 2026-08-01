/**
 * User types shared between backend and frontend.
 */

/** Platform roles */
export enum UserRole {
  SAAS_ADMIN = 'SAAS_ADMIN',
  COMPANY_ADMIN = 'COMPANY_ADMIN',
  COMMERCIAL = 'COMMERCIAL',
}

/** User account lifecycle status */
export enum UserStatus {
  ACTIVE = 'ACTIVE',
  INVITED = 'INVITED',
  DEACTIVATED = 'DEACTIVATED',
}

/** User entity */
export interface User {
  id: string;
  tenantId: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  avatarUrl?: string;
  phone?: string;
  mfaEnabled: boolean;
  status: UserStatus;
  lastLoginAt?: Date | string;
  createdAt: Date | string;
  updatedAt: Date | string;
}

/** Computed display name helper type */
export type UserDisplayName = Pick<User, 'firstName' | 'lastName' | 'email'>;

/** User invitation request */
export interface InviteUserRequest {
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
}

/** Update user profile request */
export interface UpdateUserRequest {
  firstName?: string;
  lastName?: string;
  phone?: string;
  avatarUrl?: string;
  role?: UserRole;
}

/** Change password request */
export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}
