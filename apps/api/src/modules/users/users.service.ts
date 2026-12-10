/**
 * UsersService — user management business logic.
 *
 * Responsibilities:
 *  - findAll:            Paginated, filterable user list (tenant-scoped)
 *  - findById:           Single user lookup (tenant-scoped)
 *  - findByEmail:        Used internally by auth flows
 *  - invite:             Create user with status=INVITED, generate invitation
 *                        JWT, send email via EmailService, write audit log
 *  - update:             Partial profile update (name, phone, avatar)
 *  - updateRole:         Change user role (Company Admin only)
 *  - deactivate:         Set status=DEACTIVATED, revoke all JWT sessions
 *  - reactivate:         Set status=ACTIVE
 *  - acceptInvitation:   Verify invitation JWT, set password, activate account
 *
 * Security notes:
 *  - All mutations are tenant-scoped — users can never cross tenant boundaries
 *  - Invitation tokens are short-lived JWTs (72 h) with purpose claim
 *  - Passwords hashed with bcrypt cost factor 12 (same as AuthService)
 *  - Deactivation revokes ALL active refresh tokens (all-device logout)
 */
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';

import { User, UserRole, UserStatus } from './entities/user.entity';
import { RefreshToken } from '../auth/entities/refresh-token.entity';
import { Tenant } from '../tenants/entities/tenant.entity';
import { AuditLog } from '../../common/entities/audit-log.entity';
import { EmailService } from '../email/email.service';
import { InviteUserDto } from './dto/invite-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { AcceptInvitationDto } from './dto/accept-invitation.dto';
import { ListUsersQueryDto } from './dto/list-users-query.dto';
import { paginated } from '../../common/dto/api-response.dto';

/** Bcrypt cost factor — matches AuthService. */
const BCRYPT_ROUNDS = 12;

/** Invitation JWT TTL in seconds (72 hours). */
const INVITATION_TOKEN_TTL_SECONDS = 72 * 60 * 60;

/** Claim embedded in invitation JWTs to distinguish them from access tokens. */
const INVITATION_PURPOSE = 'invitation';

/** Shape of an invitation JWT payload. */
interface InvitationTokenPayload {
  sub: string;
  tenantId: string;
  purpose: typeof INVITATION_PURPOSE;
  iat?: number;
  exp?: number;
}

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,

    @InjectRepository(RefreshToken)
    private readonly refreshTokenRepository: Repository<RefreshToken>,

    @InjectRepository(AuditLog)
    private readonly auditLogRepository: Repository<AuditLog>,

    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly emailService: EmailService,
  ) {}

  // ─────────────────────────────────────────────────────────────────────────────
  // Queries
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Return a paginated, filtered list of users scoped to the given tenant.
   *
   * Filters:
   *  - search: case-insensitive partial match on firstName, lastName, or email
   *  - role:   exact match on UserRole enum
   *  - status: exact match on UserStatus enum
   *
   * @param tenantId  Tenant UUID (from JWT)
   * @param query     Pagination + filter parameters
   */
  async findAll(
    tenantId: string,
    query: ListUsersQueryDto,
  ): Promise<ReturnType<typeof paginated<User>>> {
    const {
      page = 1,
      pageSize = 20,
      search,
      role,
      status,
      sortBy = 'createdAt',
      sortOrder = 'DESC',
    } = query;

    const qb = this.userRepository
      .createQueryBuilder('user')
      .where('user.tenantId = :tenantId', { tenantId })
      .andWhere('user.deletedAt IS NULL');

    if (search) {
      const term = `%${search.toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(user.firstName) LIKE :term OR LOWER(user.lastName) LIKE :term OR LOWER(user.email) LIKE :term)',
        { term },
      );
    }

    if (role) {
      qb.andWhere('user.role = :role', { role });
    }

    if (status) {
      qb.andWhere('user.status = :status', { status });
    }

    // Whitelist sortable columns to prevent SQL injection
    const allowedSortFields: Record<string, string> = {
      createdAt: 'user.createdAt',
      firstName: 'user.firstName',
      lastName: 'user.lastName',
      email: 'user.email',
      role: 'user.role',
      status: 'user.status',
    };
    const orderColumn = allowedSortFields[sortBy] ?? 'user.createdAt';
    qb.orderBy(orderColumn, sortOrder as 'ASC' | 'DESC');

    const offset = (page - 1) * pageSize;
    qb.skip(offset).take(pageSize);

    const [items, total] = await qb.getManyAndCount();

    return paginated(items, total, page, pageSize);
  }

  /**
   * Find a single user by ID, scoped to the tenant.
   * Throws NotFoundException if no match.
   */
  async findById(id: string, tenantId: string): Promise<User> {
    const user = await this.userRepository.findOne({
      where: { id, tenantId },
    });

    if (!user) {
      throw new NotFoundException({
        message: 'User not found',
        error: 'USER_NOT_FOUND',
      });
    }

    return user;
  }

  /**
   * Find a user by email address within a tenant.
   * Returns null if not found (no exception — used internally by auth).
   */
  async findByEmail(email: string, tenantId: string): Promise<User | null> {
    return this.userRepository.findOne({
      where: { email: email.toLowerCase().trim(), tenantId },
    });
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Mutations
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Invite a new team member.
   *
   * Steps:
   *  1. Check the email is not already taken within this tenant
   *  2. Create a User row with status=INVITED and no password
   *  3. Generate a signed invitation JWT (72 h TTL)
   *  4. Build the accept-invitation URL and send the email
   *  5. Write audit log
   *
   * @param dto         Invitation payload (email, role, optional name)
   * @param invitedById UUID of the admin who triggered the invite
   * @param tenantId    Tenant the new user will belong to
   * @returns           The created (INVITED) User entity
   */
  async invite(
    dto: InviteUserDto,
    invitedById: string,
    tenantId: string,
  ): Promise<User> {
    const email = dto.email.toLowerCase().trim();

    // ── 1. Email uniqueness check ────────────────────────────────────────────
    const existing = await this.userRepository.findOne({
      where: { email, tenantId },
    });

    if (existing) {
      throw new ConflictException({
        message: 'A user with this email already exists in this tenant',
        error: 'EMAIL_ALREADY_EXISTS',
      });
    }

    // ── 2. Create the invited user row ────────────────────────────────────────
    const user = this.userRepository.create({
      email,
      passwordHash: null,
      firstName: dto.firstName ?? '',
      lastName: dto.lastName ?? '',
      role: dto.role,
      status: UserStatus.INVITED,
      tenantId,
      mfaEnabled: false,
      failedLoginAttempts: 0,
      accountLockedUntil: null,
      lastLoginAt: null,
    });

    const savedUser = await this.userRepository.save(user);

    // ── 3. Generate invitation JWT ────────────────────────────────────────────
    const invitationToken = this.generateInvitationToken(
      savedUser.id,
      tenantId,
    );

    // ── 4. Build invite URL and send email ───────────────────────────────────
    const webUrl =
      this.configService.get<string>('WEB_URL') ?? 'http://localhost:3000';
    const inviteUrl = `${webUrl}/accept-invitation?token=${invitationToken}`;

    // Fetch the inviting admin's name for the email body
    const inviter = await this.userRepository.findOne({
      where: { id: invitedById },
    });
    const inviterName = inviter
      ? `${inviter.firstName} ${inviter.lastName}`.trim() || inviter.email
      : 'Your administrator';

    // Company name shown in the email (falls back to a generic label)
    const tenant = await this.userRepository.manager.findOne(Tenant, {
      where: { id: tenantId },
    });
    const companyName = tenant?.name ?? 'your team';

    // We intentionally do NOT await here — email delivery is best-effort and
    // must not block the HTTP response. Errors are caught inside EmailService.
    void this.emailService.sendInvitation(
      email,
      inviteUrl,
      inviterName,
      companyName,
    );

    // ── 5. Audit log ─────────────────────────────────────────────────────────
    await this.writeAuditLog({
      tenantId,
      userId: invitedById,
      action: 'user.invite',
      resourceType: 'user',
      resourceId: savedUser.id,
      newValues: { email, role: dto.role, status: UserStatus.INVITED },
    });

    this.logger.log(
      `User invited: ${email} (role: ${dto.role}, tenant: ${tenantId})`,
    );

    return savedUser;
  }

  /**
   * Update a user's profile (name, phone, avatar).
   * Only fields explicitly provided in the DTO are modified.
   *
   * @param id       User UUID to update
   * @param dto      Partial profile payload
   * @param tenantId Tenant scope (prevents cross-tenant writes)
   */
  async update(
    id: string,
    dto: UpdateUserDto,
    tenantId: string,
  ): Promise<User> {
    const user = await this.findById(id, tenantId);

    const oldValues = {
      firstName: user.firstName,
      lastName: user.lastName,
      phone: user.phone,
      avatarUrl: user.avatarUrl,
    };

    // Build a partial update — only touch supplied fields.
    // We deliberately use a plain object (not Partial<User>) to avoid
    // TypeORM's _QueryDeepPartialEntity complaining about the tenant relation.
    const changes: {
      firstName?: string;
      lastName?: string;
      phone?: string | null;
      avatarUrl?: string | null;
    } = {};
    if (dto.firstName !== undefined) changes.firstName = dto.firstName;
    if (dto.lastName !== undefined) changes.lastName = dto.lastName;
    if (dto.phone !== undefined) changes.phone = dto.phone;
    if (dto.avatarUrl !== undefined) changes.avatarUrl = dto.avatarUrl;

    await this.userRepository.update({ id, tenantId }, changes);

    await this.writeAuditLog({
      tenantId,
      userId: id,
      action: 'user.update',
      resourceType: 'user',
      resourceId: id,
      oldValues,
      newValues: changes,
    });

    return this.findById(id, tenantId);
  }

  /**
   * Change a user's role.
   * Requires users:manage permission (enforced by PermissionsGuard at controller layer).
   *
   * @param id       Target user UUID
   * @param dto      New role
   * @param tenantId Tenant scope
   * @param actorId  UUID of the admin performing the change (for audit log)
   */
  async updateRole(
    id: string,
    dto: UpdateRoleDto,
    tenantId: string,
    actorId: string,
  ): Promise<User> {
    const user = await this.findById(id, tenantId);

    const oldRole = user.role;

    await this.userRepository.update({ id, tenantId }, { role: dto.role });

    await this.writeAuditLog({
      tenantId,
      userId: actorId,
      action: 'user.updateRole',
      resourceType: 'user',
      resourceId: id,
      oldValues: { role: oldRole },
      newValues: { role: dto.role },
    });

    this.logger.log(
      `Role updated for user ${id}: ${oldRole} → ${dto.role} (by ${actorId})`,
    );

    return this.findById(id, tenantId);
  }

  /**
   * Deactivate a user.
   *
   * Steps:
   *  1. Verify user exists in this tenant
   *  2. Set status=DEACTIVATED
   *  3. Revoke ALL active refresh tokens (all-device logout)
   *  4. Write audit log
   *
   * @param id       Target user UUID
   * @param tenantId Tenant scope
   * @param actorId  UUID of the admin performing the deactivation
   */
  async deactivate(
    id: string,
    tenantId: string,
    actorId: string,
  ): Promise<void> {
    const user = await this.findById(id, tenantId);

    if (user.status === UserStatus.DEACTIVATED) {
      throw new BadRequestException({
        message: 'User is already deactivated',
        error: 'USER_ALREADY_DEACTIVATED',
      });
    }

    // Prevent admins from deactivating themselves
    if (id === actorId) {
      throw new BadRequestException({
        message: 'You cannot deactivate your own account',
        error: 'CANNOT_DEACTIVATE_SELF',
      });
    }

    // ── 1. Set status ────────────────────────────────────────────────────────
    await this.userRepository.update(
      { id, tenantId },
      { status: UserStatus.DEACTIVATED },
    );

    // ── 2. Revoke all active refresh tokens ──────────────────────────────────
    await this.refreshTokenRepository.update(
      { userId: id, isRevoked: false },
      { isRevoked: true },
    );

    // ── 3. Audit log ─────────────────────────────────────────────────────────
    await this.writeAuditLog({
      tenantId,
      userId: actorId,
      action: 'user.deactivate',
      resourceType: 'user',
      resourceId: id,
      oldValues: { status: user.status },
      newValues: { status: UserStatus.DEACTIVATED },
    });

    this.logger.log(`User deactivated: ${id} (by ${actorId})`);
  }

  /**
   * Reactivate a previously deactivated user.
   *
   * @param id       Target user UUID
   * @param tenantId Tenant scope
   * @param actorId  UUID of the admin performing the reactivation
   */
  async reactivate(
    id: string,
    tenantId: string,
    actorId: string,
  ): Promise<User> {
    const user = await this.findById(id, tenantId);

    if (user.status === UserStatus.ACTIVE) {
      throw new BadRequestException({
        message: 'User is already active',
        error: 'USER_ALREADY_ACTIVE',
      });
    }

    await this.userRepository.update(
      { id, tenantId },
      { status: UserStatus.ACTIVE },
    );

    await this.writeAuditLog({
      tenantId,
      userId: actorId,
      action: 'user.reactivate',
      resourceType: 'user',
      resourceId: id,
      oldValues: { status: user.status },
      newValues: { status: UserStatus.ACTIVE },
    });

    this.logger.log(`User reactivated: ${id} (by ${actorId})`);

    return this.findById(id, tenantId);
  }

  /**
   * Accept a team invitation: verify the token, set password, activate the account.
   *
   * Steps:
   *  1. Verify the invitation JWT (signature, expiry, purpose claim)
   *  2. Find the user by sub (ID) from the token payload
   *  3. Ensure the user is still in INVITED status
   *  4. Hash the password and save it + set status=ACTIVE
   *  5. Write audit log
   *
   * @param dto  AcceptInvitationDto (token + new password)
   * @returns    The now-active User entity
   */
  async acceptInvitation(dto: AcceptInvitationDto): Promise<User> {
    // ── 1. Verify invitation JWT ─────────────────────────────────────────────
    let payload: InvitationTokenPayload;
    try {
      const secret =
        this.configService.get<string>('jwt.accessSecret') ??
        this.configService.get<string>('JWT_ACCESS_SECRET');

      payload = this.jwtService.verify<InvitationTokenPayload>(dto.token, {
        secret,
      });
    } catch {
      throw new UnauthorizedException({
        message: 'Invitation token is invalid or has expired',
        error: 'INVALID_INVITATION_TOKEN',
      });
    }

    if (payload.purpose !== INVITATION_PURPOSE) {
      throw new UnauthorizedException({
        message: 'Invitation token is invalid or has expired',
        error: 'INVALID_INVITATION_TOKEN',
      });
    }

    // ── 2. Find user ─────────────────────────────────────────────────────────
    const user = await this.userRepository.findOne({
      where: { id: payload.sub, tenantId: payload.tenantId },
    });

    if (!user) {
      throw new NotFoundException({
        message: 'User not found',
        error: 'USER_NOT_FOUND',
      });
    }

    // ── 3. Ensure still in INVITED state ─────────────────────────────────────
    if (user.status !== UserStatus.INVITED) {
      throw new BadRequestException({
        message:
          user.status === UserStatus.ACTIVE
            ? 'This invitation has already been accepted'
            : 'This account has been deactivated',
        error: 'INVITATION_ALREADY_USED',
      });
    }

    // ── 4. Hash password + activate ──────────────────────────────────────────
    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);

    await this.userRepository.update(
      { id: user.id, tenantId: user.tenantId },
      {
        passwordHash,
        status: UserStatus.ACTIVE,
        lastLoginAt: null,
      },
    );

    // ── 5. Audit log ─────────────────────────────────────────────────────────
    await this.writeAuditLog({
      tenantId: user.tenantId,
      userId: user.id,
      action: 'user.acceptInvitation',
      resourceType: 'user',
      resourceId: user.id,
      newValues: { status: UserStatus.ACTIVE, email: user.email },
    });

    this.logger.log(`Invitation accepted by user: ${user.email}`);

    return this.findById(user.id, user.tenantId);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Private helpers
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Sign a short-lived invitation JWT.
   * Signed with the same secret as access tokens so no extra config is needed.
   */
  private generateInvitationToken(userId: string, tenantId: string): string {
    const secret =
      this.configService.get<string>('jwt.accessSecret') ??
      this.configService.get<string>('JWT_ACCESS_SECRET');

    const payload: InvitationTokenPayload = {
      sub: userId,
      tenantId,
      purpose: INVITATION_PURPOSE,
    };

    return this.jwtService.sign(payload, {
      secret,
      expiresIn: INVITATION_TOKEN_TTL_SECONDS,
    });
  }

  /**
   * Append an entry to the audit_logs table.
   * Errors are caught and logged so audit logging never breaks the primary flow.
   */
  private async writeAuditLog(data: {
    tenantId: string;
    userId: string;
    action: string;
    resourceType: string;
    resourceId: string;
    oldValues?: Record<string, unknown>;
    newValues?: Record<string, unknown>;
  }): Promise<void> {
    try {
      const log = this.auditLogRepository.create({
        tenantId: data.tenantId,
        userId: data.userId,
        action: data.action,
        resourceType: data.resourceType,
        resourceId: data.resourceId,
        oldValues: data.oldValues ?? null,
        newValues: data.newValues ?? null,
        ipAddress: null,
        userAgent: null,
        metadata: {},
      });
      await this.auditLogRepository.save(log);
    } catch (err) {
      this.logger.error('Failed to write audit log', err);
    }
  }
}
