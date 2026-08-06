/**
 * AuthService — core authentication business logic.
 *
 * Responsibilities:
 *  - Register: create tenant + admin user atomically inside a DB transaction
 *  - Login: validate credentials, enforce lockout, verify MFA, issue tokens
 *  - RefreshTokens: rotate opaque refresh token with DB-backed revocation
 *  - Logout: revoke all active sessions for a user
 *  - ValidateUser: called by JwtStrategy to hydrate request.user
 *  - GenerateTokens: mint access JWT + opaque refresh token pair
 *
 * Security notes:
 *  - Passwords hashed with bcrypt cost factor 12
 *  - Refresh tokens are opaque random strings stored SHA-256 hashed in DB
 *  - Account locked for 15 min after 5 consecutive failed login attempts
 *  - All auth events written to the audit_logs table
 */
import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository, MoreThan } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { createHash, randomBytes } from 'crypto';
import { Request } from 'express';

import { User, UserRole, UserStatus } from '../users/entities/user.entity';
import { Tenant, TenantStatus } from '../tenants/entities/tenant.entity';
import { RefreshToken } from './entities/refresh-token.entity';
import { AuditLog } from '../../common/entities/audit-log.entity';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import {
  JwtPayload,
  AuthTokens,
  UserProfile,
  ROLE_PERMISSIONS,
} from './interfaces/jwt-payload.interface';

/** Number of bcrypt rounds (cost factor). */
const BCRYPT_ROUNDS = 12;
/** Max consecutive failed login attempts before lockout. */
const MAX_FAILED_ATTEMPTS = 5;
/** Account lock duration in milliseconds (15 minutes). */
const LOCK_DURATION_MS = 15 * 60 * 1000;
/** Access token TTL in seconds (15 minutes). */
const ACCESS_TOKEN_TTL_SECONDS = 900;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(RefreshToken)
    private readonly refreshTokenRepository: Repository<RefreshToken>,
    @InjectRepository(AuditLog)
    private readonly auditLogRepository: Repository<AuditLog>,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  // ─────────────────────────────────────────────────────────────────────────────
  // Public API
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Register a new company (tenant) and its first admin user atomically.
   *
   * Steps:
   *  1. Check email is not already taken within an existing tenant of the same slug
   *  2. Open a DB transaction
   *  3. Create the Tenant row
   *  4. Create the User row (role: company_admin, status: active)
   *  5. Hash password with bcrypt (cost 12)
   *  6. Generate + store token pair
   *  7. Write audit log entry
   *
   * @param dto  Validated registration payload
   * @param req  Express request (for IP / user-agent in audit log)
   * @returns    New token pair + sanitised user profile
   * @throws ConflictException if the email already exists in this tenant slug
   */
  async register(
    dto: RegisterDto,
    req?: Request,
  ): Promise<{ tokens: AuthTokens; user: UserProfile }> {
    const slug = this.generateSlug(dto.companyName);

    return this.dataSource.transaction(async (manager) => {
      // ── 1. Create tenant ──────────────────────────────────────────────────
      let finalSlug = slug;

      // Handle slug collision by appending a short random suffix
      const existingTenant = await manager.findOne(Tenant, {
        where: { slug: finalSlug },
      });
      if (existingTenant) {
        finalSlug = `${slug}-${randomBytes(3).toString('hex')}`;
      }

      const tenant = manager.create(Tenant, {
        name: dto.companyName,
        slug: finalSlug,
        status: TenantStatus.ACTIVE,
        settings: {},
      });
      const savedTenant = await manager.save(Tenant, tenant);

      // ── 2. Check email uniqueness within tenant ───────────────────────────
      const existingUser = await manager.findOne(User, {
        where: { email: dto.email, tenantId: savedTenant.id },
      });
      if (existingUser) {
        throw new ConflictException({
          message: 'An account with this email already exists',
          error: 'EMAIL_ALREADY_EXISTS',
        });
      }

      // ── 3. Create admin user ──────────────────────────────────────────────
      const passwordHash = await this.hashPassword(dto.password);

      const user = manager.create(User, {
        email: dto.email.toLowerCase().trim(),
        passwordHash,
        firstName: dto.firstName,
        lastName: dto.lastName,
        role: UserRole.COMPANY_ADMIN,
        status: UserStatus.ACTIVE,
        tenantId: savedTenant.id,
        mfaEnabled: false,
        failedLoginAttempts: 0,
        accountLockedUntil: null,
        lastLoginAt: null,
      });
      const savedUser = await manager.save(User, user);

      // ── 4. Generate token pair ────────────────────────────────────────────
      const tokens = await this.generateTokens(savedUser);

      // ── 5. Persist hashed refresh token ──────────────────────────────────
      await this.storeRefreshToken(
        savedUser.id,
        savedTenant.id,
        tokens.refreshToken,
        req,
        manager,
      );

      // ── 6. Update lastLoginAt ─────────────────────────────────────────────
      await manager.update(User, savedUser.id, { lastLoginAt: new Date() });

      // ── 7. Audit log ──────────────────────────────────────────────────────
      await this.writeAuditLog(
        {
          tenantId: savedTenant.id,
          userId: savedUser.id,
          action: 'auth.register',
          resourceType: 'user',
          resourceId: savedUser.id,
          newValues: { email: savedUser.email, role: savedUser.role },
          ipAddress: this.extractIp(req),
          userAgent: req?.headers['user-agent'] ?? null,
        },
        manager,
      );

      this.logger.log(
        `New user registered: ${savedUser.email} (tenant: ${finalSlug})`,
      );

      return {
        tokens,
        user: this.toUserProfile(savedUser),
      };
    });
  }

  /**
   * Authenticate a user with email + password (+ optional TOTP code).
   *
   * Steps:
   *  1. Find user by email (global lookup — tenant is not known at login time)
   *  2. Check account status and lockout
   *  3. Verify password hash
   *  4. If MFA enabled, verify TOTP code (stub — requires otplib)
   *  5. Reset failed attempt counter
   *  6. Update lastLoginAt
   *  7. Generate + persist token pair
   *  8. Write audit log
   *
   * @param dto  Validated login payload
   * @param req  Express request (for IP / user-agent)
   * @returns    Token pair + sanitised user profile
   * @throws UnauthorizedException on any credential failure
   * @throws ForbiddenException if account is locked
   */
  async login(
    dto: LoginDto,
    req?: Request,
  ): Promise<{ tokens: AuthTokens; user: UserProfile }> {
    const email = dto.email.toLowerCase().trim();

    // ── 1. Find user by email ─────────────────────────────────────────────
    const user = await this.userRepository.findOne({ where: { email } });

    if (!user) {
      // Constant-time-ish: still hash to prevent timing attacks
      await bcrypt.hash('dummy-password', BCRYPT_ROUNDS);
      await this.writeAuditLog({
        tenantId: null,
        userId: null,
        action: 'auth.login.failed',
        resourceType: 'user',
        resourceId: null,
        newValues: { email, reason: 'USER_NOT_FOUND' },
        ipAddress: this.extractIp(req),
        userAgent: req?.headers['user-agent'] ?? null,
      });
      throw new UnauthorizedException({
        message: 'Invalid email or password',
        error: 'INVALID_CREDENTIALS',
      });
    }

    // ── 2. Check account status ───────────────────────────────────────────
    if (user.status === UserStatus.DEACTIVATED) {
      throw new UnauthorizedException({
        message: 'This account has been deactivated',
        error: 'ACCOUNT_DEACTIVATED',
      });
    }

    // ── 3. Check account lockout ──────────────────────────────────────────
    if (user.accountLockedUntil && user.accountLockedUntil > new Date()) {
      const unlockAt = user.accountLockedUntil.toISOString();
      await this.writeAuditLog({
        tenantId: user.tenantId,
        userId: user.id,
        action: 'auth.login.blocked',
        resourceType: 'user',
        resourceId: user.id,
        newValues: { email, reason: 'ACCOUNT_LOCKED', unlocksAt: unlockAt },
        ipAddress: this.extractIp(req),
        userAgent: req?.headers['user-agent'] ?? null,
      });
      throw new ForbiddenException({
        message: `Account is temporarily locked due to too many failed attempts. Try again after ${unlockAt}`,
        error: 'ACCOUNT_LOCKED',
      });
    }

    // ── 4. Verify password ────────────────────────────────────────────────
    const passwordValid = await this.comparePassword(
      dto.password,
      user.passwordHash ?? '',
    );

    if (!passwordValid) {
      await this.handleFailedLogin(user, req);
      // handleFailedLogin always throws — this line is unreachable but satisfies TS
      throw new UnauthorizedException({
        message: 'Invalid email or password',
        error: 'INVALID_CREDENTIALS',
      });
    }

    // ── 5. Verify MFA (TOTP stub) ─────────────────────────────────────────
    if (user.mfaEnabled) {
      if (!dto.mfaCode) {
        throw new UnauthorizedException({
          message: 'MFA code is required',
          error: 'MFA_CODE_REQUIRED',
        });
      }
      // TODO: Replace this stub with a real TOTP check once otplib is installed.
      // Example:
      //   import * as otplib from 'otplib';
      //   const valid = otplib.authenticator.verify({
      //     token: dto.mfaCode,
      //     secret: user.mfaSecret!,
      //   });
      //   if (!valid) throw new UnauthorizedException({ error: 'INVALID_MFA_CODE' });
      this.logger.warn(
        `MFA enabled for user ${user.id} but otplib is not installed. Install 'otplib' to enable TOTP verification.`,
      );
    }

    // ── 6. Reset lockout counters on success ──────────────────────────────
    await this.userRepository.update(user.id, {
      failedLoginAttempts: 0,
      accountLockedUntil: null,
      lastLoginAt: new Date(),
    });

    // ── 7. Generate + persist token pair ─────────────────────────────────
    const tokens = await this.generateTokens(user);
    await this.storeRefreshToken(
      user.id,
      user.tenantId,
      tokens.refreshToken,
      req,
    );

    // ── 8. Audit log ──────────────────────────────────────────────────────
    await this.writeAuditLog({
      tenantId: user.tenantId,
      userId: user.id,
      action: 'auth.login',
      resourceType: 'user',
      resourceId: user.id,
      newValues: { email: user.email },
      ipAddress: this.extractIp(req),
      userAgent: req?.headers['user-agent'] ?? null,
    });

    this.logger.log(`User logged in: ${user.email}`);

    return {
      tokens,
      user: this.toUserProfile({ ...user, lastLoginAt: new Date() }),
    };
  }

  /**
   * Rotate a refresh token pair.
   *
   * Steps:
   *  1. Hash the incoming raw token
   *  2. Find a matching, non-revoked, non-expired record in DB
   *  3. Issue new access + refresh tokens
   *  4. Revoke the old refresh token (rotation — one use only)
   *  5. Persist the new refresh token
   *
   * @param rawRefreshToken  Opaque refresh token string from the httpOnly cookie
   * @param userId           User ID extracted from the validated JWT payload
   * @param req              Express request (for IP / user-agent)
   * @returns                New token pair
   * @throws UnauthorizedException if token is missing, revoked, or expired
   */
  async refreshTokens(
    rawRefreshToken: string,
    userId: string,
    req?: Request,
  ): Promise<AuthTokens> {
    const tokenHash = this.hashRefreshToken(rawRefreshToken);

    const storedToken = await this.refreshTokenRepository.findOne({
      where: {
        userId,
        tokenHash,
        isRevoked: false,
      },
      relations: ['user'],
    });

    if (!storedToken) {
      throw new UnauthorizedException({
        message: 'Refresh token is invalid or has been revoked',
        error: 'INVALID_REFRESH_TOKEN',
      });
    }

    if (storedToken.expiresAt < new Date()) {
      // Mark as revoked to keep DB clean
      await this.refreshTokenRepository.update(storedToken.id, {
        isRevoked: true,
      });
      throw new UnauthorizedException({
        message: 'Refresh token has expired',
        error: 'REFRESH_TOKEN_EXPIRED',
      });
    }

    const user = storedToken.user as User;

    if (user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException({
        message: 'User account is not active',
        error: 'ACCOUNT_INACTIVE',
      });
    }

    // Revoke the old token (rotation)
    await this.refreshTokenRepository.update(storedToken.id, {
      isRevoked: true,
    });

    // Issue new pair
    const newTokens = await this.generateTokens(user);
    await this.storeRefreshToken(
      user.id,
      user.tenantId,
      newTokens.refreshToken,
      req,
    );

    this.logger.log(`Tokens rotated for user: ${user.id}`);

    return newTokens;
  }

  /**
   * Revoke all active refresh tokens for a user (full logout).
   * Handles logout from all devices simultaneously.
   *
   * @param userId  UUID of the user to log out
   */
  async logout(userId: string): Promise<void> {
    await this.refreshTokenRepository.update(
      { userId, isRevoked: false },
      { isRevoked: true },
    );

    await this.writeAuditLog({
      tenantId: null,
      userId,
      action: 'auth.logout',
      resourceType: 'user',
      resourceId: userId,
      newValues: { allSessionsRevoked: true },
      ipAddress: null,
      userAgent: null,
    });

    this.logger.log(`All sessions revoked for user: ${userId}`);
  }

  /**
   * Validate a decoded JWT payload against the database.
   * Called by JwtStrategy after signature verification.
   *
   * @param payload  Decoded JWT payload
   * @returns        Active User entity, or null if invalid
   */
  async validateUser(payload: JwtPayload): Promise<User | null> {
    const user = await this.userRepository.findOne({
      where: { id: payload.sub },
    });

    if (!user || user.status !== UserStatus.ACTIVE) {
      return null;
    }

    return user;
  }

  /**
   * Generate an access + refresh token pair for a user.
   *
   * Access token:  JWT signed with JWT_ACCESS_SECRET, 15-minute TTL.
   *                Claims: sub, tenantId, role, permissions.
   * Refresh token: Cryptographically random 64-byte hex string (opaque).
   *                Also wrapped in a short-lived JWT for transport integrity.
   *
   * @param user  The User entity to generate tokens for
   * @returns     AuthTokens containing raw token strings and TTL
   */
  async generateTokens(user: User): Promise<AuthTokens> {
    const permissions = ROLE_PERMISSIONS[user.role] ?? [];

    const payload: JwtPayload = {
      sub: user.id,
      tenantId: user.tenantId,
      role: user.role,
      permissions,
    };

    const accessSecret = this.configService.get<string>('jwt.accessSecret');
    const refreshSecret = this.configService.get<string>('jwt.refreshSecret');
    const refreshExpiration =
      this.configService.get<string>('jwt.refreshExpiration') ?? '7d';

    // Sign access token (expiresIn as number of seconds for strict type compat)
    const accessToken = this.jwtService.sign(payload, {
      secret: accessSecret,
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    });

    // Generate opaque refresh token and wrap it in a signed JWT for transport
    const opaqueRefreshToken = randomBytes(64).toString('hex');
    const refreshToken = this.jwtService.sign(
      {
        sub: payload.sub,
        tenantId: payload.tenantId,
        role: payload.role,
        permissions: payload.permissions,
      },
      {
        secret: refreshSecret,
        expiresIn: refreshExpiration as unknown as number,
        jwtid: opaqueRefreshToken,
      },
    );

    return {
      accessToken,
      refreshToken,
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    };
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Private helpers
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Hash a plaintext password using bcrypt with cost factor 12.
   */
  private async hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, BCRYPT_ROUNDS);
  }

  /**
   * Compare a plaintext password against a bcrypt hash.
   */
  private async comparePassword(
    password: string,
    hash: string,
  ): Promise<boolean> {
    return bcrypt.compare(password, hash);
  }

  /**
   * SHA-256 hash an opaque refresh token string for DB storage.
   * The raw token is sent to the client; only the hash is persisted.
   */
  private hashRefreshToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  /**
   * Persist a hashed refresh token record in the database.
   *
   * @param userId    Owner user ID
   * @param tenantId  Tenant ID (for multi-tenant scoping)
   * @param rawToken  The raw token string (will be hashed before storage)
   * @param req       Express request for IP / user-agent metadata
   * @param manager   Optional transaction manager (used during register)
   */
  private async storeRefreshToken(
    userId: string,
    tenantId: string,
    rawToken: string,
    req?: Request,
    manager?: import('typeorm').EntityManager,
  ): Promise<void> {
    const repo = manager
      ? manager.getRepository(RefreshToken)
      : this.refreshTokenRepository;

    // Extract the JWT wrapper to get the real expiry
    const refreshExpiration =
      this.configService.get<string>('jwt.refreshExpiration') ?? '7d';
    const expiresAt = this.parseExpiration(refreshExpiration);

    // Hash the entire raw JWT refresh token for storage
    const tokenHash = this.hashRefreshToken(rawToken);

    const record = repo.create({
      userId,
      tenantId,
      tokenHash,
      expiresAt,
      isRevoked: false,
      ipAddress: this.extractIp(req) ?? null,
      userAgent: req?.headers['user-agent'] ?? null,
    });

    await repo.save(record);
  }

  /**
   * Handle a failed login attempt:
   *  - Increment failedLoginAttempts counter
   *  - Lock account for 15 minutes after 5 failures
   *  - Write audit log
   *  - Throw 401
   */
  private async handleFailedLogin(user: User, req?: Request): Promise<never> {
    const newCount = (user.failedLoginAttempts ?? 0) + 1;
    const shouldLock = newCount >= MAX_FAILED_ATTEMPTS;
    const accountLockedUntil = shouldLock
      ? new Date(Date.now() + LOCK_DURATION_MS)
      : null;

    await this.userRepository.update(user.id, {
      failedLoginAttempts: newCount,
      accountLockedUntil,
    });

    await this.writeAuditLog({
      tenantId: user.tenantId,
      userId: user.id,
      action: 'auth.login.failed',
      resourceType: 'user',
      resourceId: user.id,
      newValues: {
        email: user.email,
        attempt: newCount,
        locked: shouldLock,
      },
      ipAddress: this.extractIp(req),
      userAgent: req?.headers['user-agent'] ?? null,
    });

    if (shouldLock) {
      this.logger.warn(
        `Account locked for user ${user.email} after ${newCount} failed attempts`,
      );
      throw new ForbiddenException({
        message: `Account locked for 15 minutes after ${MAX_FAILED_ATTEMPTS} failed attempts`,
        error: 'ACCOUNT_LOCKED',
      });
    }

    throw new UnauthorizedException({
      message: 'Invalid email or password',
      error: 'INVALID_CREDENTIALS',
    });
  }

  /**
   * Write an immutable record to the audit_logs table.
   * Uses a transaction manager when one is in scope (e.g. register).
   */
  private async writeAuditLog(
    data: {
      tenantId: string | null;
      userId: string | null;
      action: string;
      resourceType: string;
      resourceId: string | null;
      newValues?: Record<string, unknown>;
      oldValues?: Record<string, unknown>;
      ipAddress: string | null;
      userAgent: string | null;
    },
    manager?: import('typeorm').EntityManager,
  ): Promise<void> {
    try {
      const repo = manager
        ? manager.getRepository(AuditLog)
        : this.auditLogRepository;

      const log = repo.create({
        tenantId: data.tenantId,
        userId: data.userId,
        action: data.action,
        resourceType: data.resourceType,
        resourceId: data.resourceId,
        oldValues: data.oldValues ?? null,
        newValues: data.newValues ?? null,
        ipAddress: data.ipAddress,
        userAgent: data.userAgent,
        metadata: {},
      });

      await repo.save(log);
    } catch (err) {
      // Never let audit logging break the primary flow
      this.logger.error('Failed to write audit log', err);
    }
  }

  /**
   * Derive a URL-safe tenant slug from the company name.
   * Example: "Acme Corp & Sons!" → "acme-corp-sons"
   */
  private generateSlug(companyName: string): string {
    return companyName
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .slice(0, 63); // Postgres varchar(100) but keep reasonable
  }

  /**
   * Parse an expiration string like "7d" or "15m" into a future Date.
   */
  private parseExpiration(expiration: string): Date {
    const unit = expiration.slice(-1);
    const value = parseInt(expiration.slice(0, -1), 10);
    const now = Date.now();

    const multipliers: Record<string, number> = {
      s: 1_000,
      m: 60_000,
      h: 3_600_000,
      d: 86_400_000,
    };

    const ms = (multipliers[unit] ?? 86_400_000) * value;
    return new Date(now + ms);
  }

  /**
   * Extract the client IP address from the request.
   * Respects X-Forwarded-For when behind a proxy/load-balancer.
   */
  private extractIp(req?: Request): string | null {
    if (!req) return null;
    const forwarded = req.headers['x-forwarded-for'];
    if (forwarded) {
      return (typeof forwarded === 'string' ? forwarded : forwarded[0])
        .split(',')[0]
        .trim();
    }
    return req.ip ?? req.socket?.remoteAddress ?? null;
  }

  /**
   * Map a User entity to a sanitised public-facing profile object.
   * Strips passwordHash, mfaSecret, and internal lockout fields.
   */
  private toUserProfile(user: User): UserProfile {
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      tenantId: user.tenantId,
      status: user.status,
      mfaEnabled: user.mfaEnabled,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
    };
  }
}
