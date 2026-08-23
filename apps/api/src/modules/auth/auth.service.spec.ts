/**
 * AuthService — unit tests
 *
 * Coverage targets:
 *  - register():        new user, email collision, tenant slug collision
 *  - login():           success, wrong password, locked account, deactivated user, MFA
 *  - refreshTokens():   rotation, expired token, revoked token, inactive user
 *  - logout():          all sessions revoked
 *  - validateUser():    active user, inactive user, unknown user
 *  - generateTokens():  shape and fields
 */
import { Test, TestingModule } from '@nestjs/testing';
import {
  UnauthorizedException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';

// Mock bcrypt at module level to avoid ESM spyOn restrictions
jest.mock('bcrypt', () => ({
  hash: jest.fn().mockResolvedValue('$2b$12$mocked-hash'),
  compare: jest.fn().mockResolvedValue(true),
}));
import * as bcrypt from 'bcrypt';

import { AuthService } from './auth.service';
import { User, UserRole, UserStatus } from '../users/entities/user.entity';
import { Tenant } from '../tenants/entities/tenant.entity';
import { RefreshToken } from './entities/refresh-token.entity';
import { AuditLog } from '../../common/entities/audit-log.entity';
import {
  makeUser,
  makeTenant,
  makeRefreshToken,
  makeAuthTokens,
} from '../../test/helpers/factories';
import { makeMockConfigService } from '../../test/helpers/mocks';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeUserRepo(overrides: Record<string, unknown> = {}) {
  return {
    findOne: jest.fn(),
    update: jest.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

function makeRefreshTokenRepo(overrides: Record<string, unknown> = {}) {
  return {
    findOne: jest.fn(),
    create: jest.fn().mockImplementation((data) => data),
    save: jest.fn().mockResolvedValue({}),
    update: jest.fn().mockResolvedValue(undefined),
  };
}

function makeAuditLogRepo() {
  return {
    create: jest.fn().mockImplementation((data) => data),
    save: jest.fn().mockResolvedValue({}),
  };
}

function makeDataSource(
  user: Record<string, unknown>,
  tenant: Record<string, unknown>,
) {
  const manager = {
    findOne: jest.fn().mockImplementation((_entity, opts) => {
      if (opts?.where?.slug) return Promise.resolve(null); // No slug collision
      if (opts?.where?.email) return Promise.resolve(null); // No email collision
      return Promise.resolve(null);
    }),
    create: jest.fn().mockImplementation((_entity, data) => data),
    save: jest
      .fn()
      .mockResolvedValueOnce(tenant) // save(Tenant)
      .mockResolvedValueOnce(user) // save(User)
      .mockResolvedValue({}), // save(RefreshToken, AuditLog)
    update: jest.fn().mockResolvedValue(undefined),
    getRepository: jest.fn().mockReturnValue({
      create: jest.fn().mockImplementation((data) => data),
      save: jest.fn().mockResolvedValue({}),
    }),
  };
  return {
    transaction: jest.fn().mockImplementation((cb) => cb(manager)),
    query: jest.fn().mockResolvedValue([]),
  };
}

// ─── Suite ────────────────────────────────────────────────────────────────────

describe('AuthService', () => {
  let service: AuthService;
  let userRepo: ReturnType<typeof makeUserRepo>;
  let refreshTokenRepo: ReturnType<typeof makeRefreshTokenRepo>;
  let auditLogRepo: ReturnType<typeof makeAuditLogRepo>;
  let jwtService: jest.Mocked<JwtService>;
  let dataSource: ReturnType<typeof makeDataSource>;

  const validUser = makeUser() as unknown as User;
  const validTenant = makeTenant() as unknown as Tenant;
  const validRefreshToken = makeRefreshToken({
    user: validUser,
  }) as unknown as RefreshToken;

  beforeEach(async () => {
    userRepo = makeUserRepo();
    refreshTokenRepo = makeRefreshTokenRepo();
    auditLogRepo = makeAuditLogRepo();
    dataSource = makeDataSource(
      makeUser() as Record<string, unknown>,
      makeTenant() as Record<string, unknown>,
    );

    jwtService = {
      sign: jest.fn().mockReturnValue('signed-jwt'),
      verify: jest.fn(),
      decode: jest.fn(),
    } as unknown as jest.Mocked<JwtService>;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: DataSource, useValue: dataSource },
        { provide: getRepositoryToken(User), useValue: userRepo },
        {
          provide: getRepositoryToken(RefreshToken),
          useValue: refreshTokenRepo,
        },
        { provide: getRepositoryToken(AuditLog), useValue: auditLogRepo },
        { provide: JwtService, useValue: jwtService },
        { provide: ConfigService, useValue: makeMockConfigService() },
      ],
    }).compile();

    service = module.get(AuthService);
  });

  afterEach(() => jest.clearAllMocks());

  // ─── register() ─────────────────────────────────────────────────────────────

  describe('register()', () => {
    const dto = {
      companyName: 'Acme Corp',
      email: 'admin@acme.com',
      password: 'P@ssw0rd!',
      firstName: 'Alice',
      lastName: 'Smith',
    };

    it('creates a tenant and admin user, returns tokens and profile', async () => {
      const result = await service.register(dto as never);
      expect(result).toHaveProperty('tokens');
      expect(result).toHaveProperty('user');
      expect(result.user.email).toBe('admin@acme.com');
    });

    it('returns tokens with accessToken and refreshToken fields', async () => {
      const result = await service.register(dto as never);
      expect(result.tokens).toHaveProperty('accessToken');
      expect(result.tokens).toHaveProperty('refreshToken');
      expect(result.tokens.expiresIn).toBe(900);
    });

    it('throws ConflictException when email already exists for tenant', async () => {
      // Simulate existing user found in manager.findOne for email
      const managerWithUser = {
        findOne: jest.fn().mockImplementation((_entity, opts) => {
          if (opts?.where?.slug) return Promise.resolve(null);
          if (opts?.where?.email) return Promise.resolve(validUser);
          return Promise.resolve(null);
        }),
        create: jest.fn().mockImplementation((_entity, data) => data),
        save: jest.fn().mockResolvedValue(validTenant),
        update: jest.fn().mockResolvedValue(undefined),
        getRepository: jest.fn().mockReturnValue({
          create: jest.fn().mockImplementation((data) => data),
          save: jest.fn().mockResolvedValue({}),
        }),
      };
      dataSource.transaction.mockImplementation((cb) => cb(managerWithUser));

      await expect(service.register(dto as never)).rejects.toThrow(
        ConflictException,
      );
    });
  });

  // ─── login() ────────────────────────────────────────────────────────────────

  describe('login()', () => {
    const dto = { email: 'admin@acme.com', password: 'P@ssw0rd!' };

    it('returns tokens and profile on valid credentials', async () => {
      userRepo.findOne.mockResolvedValue(validUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      refreshTokenRepo.create.mockReturnValue({} as never);

      const result = await service.login(dto as never);
      expect(result).toHaveProperty('tokens');
      expect(result.user.email).toBe('admin@acme.com');
    });

    it('throws UnauthorizedException when user not found', async () => {
      userRepo.findOne.mockResolvedValue(null);
      (bcrypt.hash as jest.Mock).mockResolvedValue('hashed');

      await expect(service.login(dto as never)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('throws UnauthorizedException when password is wrong', async () => {
      userRepo.findOne.mockResolvedValue(validUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(service.login(dto as never)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('throws UnauthorizedException when account is deactivated', async () => {
      const deactivatedUser = makeUser({
        status: UserStatus.DEACTIVATED,
      }) as unknown as User;
      userRepo.findOne.mockResolvedValue(deactivatedUser);

      await expect(service.login(dto as never)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('throws ForbiddenException when account is locked', async () => {
      const lockedUser = makeUser({
        accountLockedUntil: new Date(Date.now() + 10 * 60 * 1000), // locked for 10 more min
      }) as unknown as User;
      userRepo.findOne.mockResolvedValue(lockedUser);

      await expect(service.login(dto as never)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('locks account after 5 consecutive wrong passwords', async () => {
      const almostLockedUser = makeUser({
        failedLoginAttempts: 4,
      }) as unknown as User;
      userRepo.findOne.mockResolvedValue(almostLockedUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(service.login(dto as never)).rejects.toThrow(
        ForbiddenException,
      );
      expect(userRepo.update).toHaveBeenCalledWith(
        almostLockedUser.id,
        expect.objectContaining({
          failedLoginAttempts: 5,
          accountLockedUntil: expect.any(Date),
        }),
      );
    });

    it('resets failed attempt counter on successful login', async () => {
      const userWithAttempts = makeUser({
        failedLoginAttempts: 3,
      }) as unknown as User;
      userRepo.findOne.mockResolvedValue(userWithAttempts);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      refreshTokenRepo.create.mockReturnValue({} as never);

      await service.login(dto as never);
      expect(userRepo.update).toHaveBeenCalledWith(
        userWithAttempts.id,
        expect.objectContaining({
          failedLoginAttempts: 0,
          accountLockedUntil: null,
        }),
      );
    });

    it('throws UnauthorizedException requiring MFA code when mfaEnabled', async () => {
      const mfaUser = makeUser({ mfaEnabled: true }) as unknown as User;
      userRepo.findOne.mockResolvedValue(mfaUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      // Login without mfaCode
      await expect(service.login({ ...dto } as never)).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  // ─── refreshTokens() ────────────────────────────────────────────────────────

  describe('refreshTokens()', () => {
    const rawToken = 'raw-refresh-token-value';

    it('returns new token pair on valid refresh token', async () => {
      refreshTokenRepo.findOne.mockResolvedValue(validRefreshToken);
      refreshTokenRepo.create.mockReturnValue({} as never);

      const result = await service.refreshTokens(rawToken, 'user-uuid-1');
      expect(result).toHaveProperty('accessToken');
      expect(result).toHaveProperty('refreshToken');
    });

    it('throws UnauthorizedException when token not found or already revoked', async () => {
      refreshTokenRepo.findOne.mockResolvedValue(null);

      await expect(
        service.refreshTokens(rawToken, 'user-uuid-1'),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('throws UnauthorizedException and marks revoked when token is expired', async () => {
      const expiredToken = makeRefreshToken({
        expiresAt: new Date(Date.now() - 1000),
        user: validUser,
      }) as unknown as RefreshToken;
      refreshTokenRepo.findOne.mockResolvedValue(expiredToken);

      await expect(
        service.refreshTokens(rawToken, 'user-uuid-1'),
      ).rejects.toThrow(UnauthorizedException);
      expect(refreshTokenRepo.update).toHaveBeenCalledWith(expiredToken.id, {
        isRevoked: true,
      });
    });

    it('throws UnauthorizedException when associated user is inactive', async () => {
      const tokenWithInactiveUser = makeRefreshToken({
        user: makeUser({ status: UserStatus.DEACTIVATED }),
      }) as unknown as RefreshToken;
      refreshTokenRepo.findOne.mockResolvedValue(tokenWithInactiveUser);

      await expect(
        service.refreshTokens(rawToken, 'user-uuid-1'),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('revokes old token before issuing new pair (rotation)', async () => {
      refreshTokenRepo.findOne.mockResolvedValue(validRefreshToken);
      refreshTokenRepo.create.mockReturnValue({} as never);

      await service.refreshTokens(rawToken, 'user-uuid-1');
      expect(refreshTokenRepo.update).toHaveBeenCalledWith(
        validRefreshToken.id,
        { isRevoked: true },
      );
    });
  });

  // ─── logout() ───────────────────────────────────────────────────────────────

  describe('logout()', () => {
    it('revokes all active sessions for the user', async () => {
      await service.logout('user-uuid-1');
      expect(refreshTokenRepo.update).toHaveBeenCalledWith(
        { userId: 'user-uuid-1', isRevoked: false },
        { isRevoked: true },
      );
    });

    it('writes an audit log entry for the logout', async () => {
      await service.logout('user-uuid-1');
      expect(auditLogRepo.save).toHaveBeenCalled();
    });
  });

  // ─── validateUser() ─────────────────────────────────────────────────────────

  describe('validateUser()', () => {
    it('returns the user when active', async () => {
      userRepo.findOne.mockResolvedValue(validUser);
      const result = await service.validateUser({
        sub: 'user-uuid-1',
      } as never);
      expect(result?.id).toBe('user-uuid-1');
    });

    it('returns null when user not found', async () => {
      userRepo.findOne.mockResolvedValue(null);
      const result = await service.validateUser({ sub: 'unknown' } as never);
      expect(result).toBeNull();
    });

    it('returns null when user is deactivated', async () => {
      userRepo.findOne.mockResolvedValue(
        makeUser({ status: UserStatus.DEACTIVATED }) as unknown as User,
      );
      const result = await service.validateUser({
        sub: 'user-uuid-1',
      } as never);
      expect(result).toBeNull();
    });
  });

  // ─── generateTokens() ───────────────────────────────────────────────────────

  describe('generateTokens()', () => {
    it('returns accessToken, refreshToken, and expiresIn', async () => {
      const tokens = await service.generateTokens(validUser);
      expect(tokens).toHaveProperty('accessToken');
      expect(tokens).toHaveProperty('refreshToken');
      expect(tokens.expiresIn).toBe(900);
    });

    it('signs access token with jwt.accessSecret', async () => {
      await service.generateTokens(validUser);
      expect(jwtService.sign).toHaveBeenCalledWith(
        expect.objectContaining({
          sub: validUser.id,
          tenantId: validUser.tenantId,
        }),
        expect.objectContaining({ secret: 'test-access-secret' }),
      );
    });

    it('includes permissions in JWT payload based on user role', async () => {
      await service.generateTokens(validUser);
      const [payload] = (jwtService.sign as jest.Mock).mock.calls[0];
      expect(payload).toHaveProperty('permissions');
      expect(Array.isArray(payload.permissions)).toBe(true);
    });
  });
});
