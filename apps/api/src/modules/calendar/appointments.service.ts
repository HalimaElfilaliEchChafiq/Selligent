/**
 * AppointmentsService — full calendar and appointment management.
 *
 * Responsibilities:
 *  - Appointment CRUD (create, reschedule, cancel, complete)
 *  - Availability checking with round-robin organizer assignment
 *  - Bidirectional sync with Google Calendar & Outlook
 *  - Reminder sending (email at 24h + 1h before)
 *  - AI tool: bookFromContext() for conversation-driven booking
 *  - Calendar connection management (connect/disconnect/refresh)
 *
 * Architecture:
 *  - All times stored UTC in DB
 *  - Token encryption via TokenEncryptionUtil (AES-256-GCM)
 *  - External events synced via Google/OutlookCalendarService
 */
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, LessThan, MoreThan, Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import * as nodemailer from 'nodemailer';
import {
  Appointment,
  AppointmentStatus,
  AppointmentType,
} from './entities/appointment.entity';
import {
  CalendarConnection,
  CalendarProvider,
} from './entities/calendar-connection.entity';
import { CreateAppointmentDto } from './dto/create-appointment.dto';
import {
  ListAppointmentsQueryDto,
  AvailabilityQueryDto,
} from './dto/list-appointments-query.dto';
import {
  RescheduleAppointmentDto,
  CancelAppointmentDto,
} from './dto/update-appointment.dto';
import { GoogleCalendarService } from './google-calendar.service';
import { OutlookCalendarService } from './outlook-calendar.service';
import { TokenEncryptionUtil } from './token-encryption.util';
import { SortOrder } from '../../common/dto/pagination.dto';
import { User, UserStatus } from '../users/entities/user.entity';

// ─── Time-slot types ──────────────────────────────────────────────────────────

export interface TimeSlot {
  start: Date;
  end: Date;
  organizerId: string;
  organizerName: string;
}

export interface AppointmentPage {
  data: Appointment[];
  meta: {
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

// ─── Working hours config ─────────────────────────────────────────────────────
const WORK_START_HOUR = 9; // 09:00 UTC
const WORK_END_HOUR = 18; // 18:00 UTC
const SLOT_STEP_MINS = 30; // granularity for slot generation

import {
  signOAuthState,
  verifyOAuthState,
} from '../../common/utils/oauth-state';
@Injectable()
export class AppointmentsService {
  private readonly logger = new Logger(AppointmentsService.name);
  private readonly transporter: nodemailer.Transporter;

  constructor(
    @InjectRepository(Appointment)
    private readonly appointmentRepository: Repository<Appointment>,
    @InjectRepository(CalendarConnection)
    private readonly connectionRepository: Repository<CalendarConnection>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly googleService: GoogleCalendarService,
    private readonly outlookService: OutlookCalendarService,
    private readonly configService: ConfigService,
  ) {
    this.transporter = nodemailer.createTransport({
      host: this.configService.get<string>('SMTP_HOST') ?? 'localhost',
      port: this.configService.get<number>('SMTP_PORT') ?? 1025,
      secure: false,
      ignoreTLS: true,
    });
  }

  // ─── Calendar connection management ─────────────────────────────────────────

  private get oauthSecret(): string {
    return this.configService.getOrThrow<string>('JWT_ACCESS_SECRET');
  }

  getGoogleAuthUrl(userId: string, tenantId: string): string {
    const state = signOAuthState(
      { userId, tenantId, provider: 'google' },
      this.oauthSecret,
    );
    return this.googleService.generateAuthUrl(state);
  }

  async getOutlookAuthUrl(userId: string, tenantId: string): Promise<string> {
    const state = signOAuthState(
      { userId, tenantId, provider: 'outlook' },
      this.oauthSecret,
    );
    return this.outlookService.generateAuthUrl(state);
  }

  async handleGoogleCallback(
    code: string,
    state: string,
  ): Promise<CalendarConnection> {
    const { userId, tenantId } = verifyOAuthState(
      state,
      this.oauthSecret,
      'google',
    );

    const tokens = await this.googleService.handleCallback(code);
    const encKey = this.getEncKey();

    // Upsert connection
    let connection = await this.connectionRepository.findOne({
      where: { userId, provider: CalendarProvider.GOOGLE, tenantId },
    });

    if (!connection) {
      connection = this.connectionRepository.create({
        userId,
        tenantId,
        provider: CalendarProvider.GOOGLE,
      });
    }

    connection.accessTokenEncrypted = TokenEncryptionUtil.encrypt(
      tokens.accessToken,
      encKey,
    );
    connection.refreshTokenEncrypted = tokens.refreshToken
      ? TokenEncryptionUtil.encrypt(tokens.refreshToken, encKey)
      : null;
    connection.tokenExpiresAt = tokens.expiresAt;
    connection.email = tokens.email;
    connection.externalUserId = tokens.externalUserId;
    connection.isActive = true;
    connection.lastSyncedAt = new Date();

    return this.connectionRepository.save(connection);
  }

  async handleOutlookCallback(
    code: string,
    state: string,
  ): Promise<CalendarConnection> {
    const { userId, tenantId } = verifyOAuthState(
      state,
      this.oauthSecret,
      'outlook',
    );

    const tokens = await this.outlookService.handleCallback(code);
    const encKey = this.getEncKey();

    let connection = await this.connectionRepository.findOne({
      where: { userId, provider: CalendarProvider.OUTLOOK, tenantId },
    });

    if (!connection) {
      connection = this.connectionRepository.create({
        userId,
        tenantId,
        provider: CalendarProvider.OUTLOOK,
      });
    }

    connection.accessTokenEncrypted = TokenEncryptionUtil.encrypt(
      tokens.accessToken,
      encKey,
    );
    connection.tokenExpiresAt = tokens.expiresAt;
    connection.email = tokens.email;
    connection.externalUserId = tokens.externalUserId;
    connection.isActive = true;

    return this.connectionRepository.save(connection);
  }

  async disconnectCalendar(
    userId: string,
    tenantId: string,
    provider: CalendarProvider,
  ): Promise<void> {
    await this.connectionRepository.update(
      { userId, tenantId, provider },
      { isActive: false },
    );
  }

  async getConnections(
    userId: string,
    tenantId: string,
  ): Promise<CalendarConnection[]> {
    return this.connectionRepository.find({
      where: { userId, tenantId, isActive: true },
      select: [
        'id',
        'provider',
        'email',
        'isActive',
        'lastSyncedAt',
        'createdAt',
      ],
    });
  }

  // ─── Availability ────────────────────────────────────────────────────────────

  /**
   * Find available time slots for the given date.
   * If no organizerId specified, uses round-robin across active team members.
   * Checks both DB appointments and external calendar busy times.
   */
  async getAvailableSlots(
    tenantId: string,
    query: AvailabilityQueryDto,
  ): Promise<TimeSlot[]> {
    const date = new Date(query.date);
    const duration = query.duration ?? 30;

    const dayStart = new Date(date);
    dayStart.setUTCHours(WORK_START_HOUR, 0, 0, 0);
    const dayEnd = new Date(date);
    dayEnd.setUTCHours(WORK_END_HOUR, 0, 0, 0);

    // Get organizers to check
    let organizers: User[];
    if (query.organizerId) {
      const user = await this.userRepository.findOne({
        where: { id: query.organizerId, tenantId },
      });
      organizers = user ? [user] : [];
    } else {
      organizers = await this.userRepository.find({
        where: { tenantId, status: UserStatus.ACTIVE },
      });
    }

    const allSlots: TimeSlot[] = [];

    for (const organizer of organizers) {
      const busyIntervals = await this.getBusyIntervalsForOrganizer(
        organizer.id,
        tenantId,
        dayStart,
        dayEnd,
      );

      // Generate candidate slots every SLOT_STEP_MINS minutes
      const slots = this.generateFreeSlots(
        dayStart,
        dayEnd,
        duration,
        busyIntervals,
      );

      for (const slot of slots) {
        allSlots.push({
          ...slot,
          organizerId: organizer.id,
          organizerName: `${organizer.firstName} ${organizer.lastName}`,
        });
      }
    }

    // Sort and deduplicate by start time for round-robin distribution
    allSlots.sort((a, b) => {
      if (a.start.getTime() !== b.start.getTime()) {
        return a.start.getTime() - b.start.getTime();
      }
      return a.organizerId.localeCompare(b.organizerId);
    });

    return allSlots;
  }

  private async getBusyIntervalsForOrganizer(
    organizerId: string,
    tenantId: string,
    from: Date,
    to: Date,
  ): Promise<Array<{ start: Date; end: Date }>> {
    // 1. DB appointments
    const dbAppointments = await this.appointmentRepository.find({
      where: {
        organizerId,
        tenantId,
        status: AppointmentStatus.SCHEDULED,
        startTime: Between(from, to),
      },
    });

    const busy: Array<{ start: Date; end: Date }> = dbAppointments.map((a) => ({
      start: a.startTime,
      end: a.endTime,
    }));

    // 2. External calendar busy times
    const encKey = this.getEncKey();
    const connections = await this.connectionRepository.find({
      where: { userId: organizerId, tenantId, isActive: true },
    });

    for (const conn of connections) {
      try {
        if (conn.provider === CalendarProvider.GOOGLE) {
          const { client } = await this.googleService.getValidClient(
            conn,
            encKey,
          );
          const intervals = await this.googleService.getBusyIntervals(
            client,
            from,
            to,
          );
          busy.push(...intervals);
        } else if (conn.provider === CalendarProvider.OUTLOOK) {
          const { accessToken } = await this.outlookService.getValidAccessToken(
            conn,
            encKey,
          );
          const intervals = await this.outlookService.getBusyIntervals(
            accessToken,
            from,
            to,
          );
          busy.push(...intervals);
        }
      } catch (err) {
        this.logger.warn(
          `Failed to get busy times from ${conn.provider} for ${organizerId}: ${String(err)}`,
        );
      }
    }

    return busy;
  }

  private generateFreeSlots(
    dayStart: Date,
    dayEnd: Date,
    durationMins: number,
    busyIntervals: Array<{ start: Date; end: Date }>,
  ): Array<{ start: Date; end: Date }> {
    const slots: Array<{ start: Date; end: Date }> = [];
    const stepMs = SLOT_STEP_MINS * 60_000;
    const durationMs = durationMins * 60_000;

    let cursor = dayStart.getTime();
    const endMs = dayEnd.getTime();

    while (cursor + durationMs <= endMs) {
      const slotStart = cursor;
      const slotEnd = cursor + durationMs;

      const isOverlapping = busyIntervals.some(
        (b) => slotStart < b.end.getTime() && slotEnd > b.start.getTime(),
      );

      if (!isOverlapping) {
        slots.push({ start: new Date(slotStart), end: new Date(slotEnd) });
      }

      cursor += stepMs;
    }

    return slots;
  }

  // ─── Appointment CRUD ────────────────────────────────────────────────────────

  async create(
    tenantId: string,
    dto: CreateAppointmentDto,
  ): Promise<Appointment> {
    const start = new Date(dto.startTime);
    const end = new Date(dto.endTime);

    if (end <= start) {
      throw new BadRequestException('End time must be after start time');
    }

    // Conflict check
    const conflict = await this.appointmentRepository.findOne({
      where: {
        organizerId: dto.organizerId,
        tenantId,
        status: AppointmentStatus.SCHEDULED,
        startTime: LessThan(end),
        endTime: MoreThan(start),
      },
    });
    if (conflict) {
      throw new BadRequestException(
        `Organizer already has an appointment from ${conflict.startTime.toISOString()} to ${conflict.endTime.toISOString()}`,
      );
    }

    const appointment = this.appointmentRepository.create({
      tenantId,
      organizerId: dto.organizerId,
      prospectId: dto.prospectId ?? null,
      type: dto.type ?? AppointmentType.MEETING,
      title: dto.title,
      description: dto.description ?? null,
      status: AppointmentStatus.SCHEDULED,
      startTime: start,
      endTime: end,
      timezone: dto.timezone ?? 'UTC',
      location: dto.location ?? null,
      meetingUrl: dto.meetingUrl ?? null,
      metadata: dto.metadata ?? {},
    });

    const saved = await this.appointmentRepository.save(appointment);

    // Sync to external calendar (async, don't block response)
    void this.syncToExternalCalendars(saved, tenantId);

    return this.findOne(tenantId, saved.id);
  }

  async findAll(
    tenantId: string,
    query: ListAppointmentsQueryDto,
  ): Promise<AppointmentPage> {
    const {
      page = 1,
      pageSize = 20,
      sortOrder = SortOrder.ASC,
      status,
      type,
      organizerId,
      prospectId,
      from,
      to,
    } = query;

    const qb = this.appointmentRepository
      .createQueryBuilder('appt')
      .leftJoinAndSelect('appt.organizer', 'organizer')
      .leftJoinAndSelect('appt.prospect', 'prospect')
      .where('appt.tenantId = :tenantId', { tenantId });

    if (status) qb.andWhere('appt.status = :status', { status });
    if (type) qb.andWhere('appt.type = :type', { type });
    if (organizerId)
      qb.andWhere('appt.organizerId = :organizerId', { organizerId });
    if (prospectId)
      qb.andWhere('appt.prospectId = :prospectId', { prospectId });
    if (from) qb.andWhere('appt.startTime >= :from', { from: new Date(from) });
    if (to) qb.andWhere('appt.endTime <= :to', { to: new Date(to) });

    qb.orderBy('appt.startTime', sortOrder === SortOrder.ASC ? 'ASC' : 'DESC');
    qb.skip((page - 1) * pageSize).take(pageSize);

    const [data, total] = await qb.getManyAndCount();
    const totalPages = Math.ceil(total / pageSize);

    return {
      data,
      meta: {
        total,
        page,
        pageSize,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
      },
    };
  }

  async findOne(tenantId: string, id: string): Promise<Appointment> {
    const appt = await this.appointmentRepository.findOne({
      where: { id, tenantId },
      relations: ['organizer', 'prospect'],
    });
    if (!appt) throw new NotFoundException(`Appointment ${id} not found`);
    return appt;
  }

  async reschedule(
    tenantId: string,
    id: string,
    dto: RescheduleAppointmentDto,
  ): Promise<Appointment> {
    const appt = await this.findOne(tenantId, id);

    if (
      [AppointmentStatus.COMPLETED, AppointmentStatus.CANCELLED].includes(
        appt.status,
      )
    ) {
      throw new BadRequestException(
        `Cannot reschedule a ${appt.status} appointment`,
      );
    }

    const start = new Date(dto.startTime);
    const end = new Date(dto.endTime);

    appt.startTime = start;
    appt.endTime = end;
    appt.status = AppointmentStatus.RESCHEDULED;
    if (dto.reason)
      appt.metadata = { ...appt.metadata, rescheduleReason: dto.reason };

    const saved = await this.appointmentRepository.save(appt);

    // Update external calendar event
    void this.updateExternalEvent(saved, tenantId);

    return saved;
  }

  async cancel(
    tenantId: string,
    id: string,
    dto: CancelAppointmentDto,
  ): Promise<Appointment> {
    const appt = await this.findOne(tenantId, id);

    if (appt.status === AppointmentStatus.CANCELLED) {
      throw new BadRequestException('Appointment is already cancelled');
    }

    appt.status = AppointmentStatus.CANCELLED;
    appt.cancelledAt = new Date();
    appt.cancellationReason = dto.reason ?? null;

    const saved = await this.appointmentRepository.save(appt);

    // Delete from external calendar
    void this.deleteExternalEvent(saved, tenantId);

    return saved;
  }

  async complete(tenantId: string, id: string): Promise<Appointment> {
    const appt = await this.findOne(tenantId, id);
    appt.status = AppointmentStatus.COMPLETED;
    return this.appointmentRepository.save(appt);
  }

  // ─── External calendar sync ──────────────────────────────────────────────────

  private async syncToExternalCalendars(
    appt: Appointment,
    tenantId: string,
  ): Promise<void> {
    const encKey = this.getEncKey();
    const connections = await this.connectionRepository.find({
      where: { userId: appt.organizerId, tenantId, isActive: true },
    });

    for (const conn of connections) {
      try {
        const event = {
          title: appt.title,
          description: appt.description ?? undefined,
          startTime: appt.startTime,
          endTime: appt.endTime,
          location: appt.location ?? undefined,
          meetingUrl: appt.meetingUrl ?? undefined,
          attendeeEmail: appt.prospect?.email ?? undefined,
        };

        let externalId: string | null = null;

        if (conn.provider === CalendarProvider.GOOGLE) {
          const { client, newAccessToken, newExpiresAt } =
            await this.googleService.getValidClient(conn, encKey);
          if (newAccessToken)
            await this.updateConnectionToken(
              conn,
              newAccessToken,
              newExpiresAt,
              encKey,
            );
          externalId = await this.googleService.createEvent(client, event);
        } else if (conn.provider === CalendarProvider.OUTLOOK) {
          const { accessToken, newExpiresAt } =
            await this.outlookService.getValidAccessToken(conn, encKey);
          if (newExpiresAt) conn.tokenExpiresAt = newExpiresAt;
          externalId = await this.outlookService.createEvent(
            accessToken,
            event,
          );
        }

        if (externalId) {
          appt.externalEventId = externalId;
          appt.calendarProvider = conn.provider;
          await this.appointmentRepository.save(appt);
        }

        await this.connectionRepository.update(conn.id, {
          lastSyncedAt: new Date(),
        });
      } catch (err) {
        this.logger.error(
          `Failed to sync appointment ${appt.id} to ${conn.provider}: ${String(err)}`,
        );
      }
    }
  }

  private async updateExternalEvent(
    appt: Appointment,
    tenantId: string,
  ): Promise<void> {
    if (!appt.externalEventId || !appt.calendarProvider) return;

    const encKey = this.getEncKey();
    const connections = await this.connectionRepository.find({
      where: {
        userId: appt.organizerId,
        tenantId,
        isActive: true,
        provider: appt.calendarProvider as CalendarProvider,
      },
    });

    for (const conn of connections) {
      try {
        const patch = { startTime: appt.startTime, endTime: appt.endTime };
        if (conn.provider === CalendarProvider.GOOGLE) {
          const { client } = await this.googleService.getValidClient(
            conn,
            encKey,
          );
          await this.googleService.updateEvent(
            client,
            appt.externalEventId,
            patch,
          );
        } else if (conn.provider === CalendarProvider.OUTLOOK) {
          const { accessToken } = await this.outlookService.getValidAccessToken(
            conn,
            encKey,
          );
          await this.outlookService.updateEvent(
            accessToken,
            appt.externalEventId,
            patch,
          );
        }
      } catch (err) {
        this.logger.error(`Failed to update external event: ${String(err)}`);
      }
    }
  }

  private async deleteExternalEvent(
    appt: Appointment,
    tenantId: string,
  ): Promise<void> {
    if (!appt.externalEventId || !appt.calendarProvider) return;

    const encKey = this.getEncKey();
    const connections = await this.connectionRepository.find({
      where: {
        userId: appt.organizerId,
        tenantId,
        isActive: true,
        provider: appt.calendarProvider as CalendarProvider,
      },
    });

    for (const conn of connections) {
      try {
        if (conn.provider === CalendarProvider.GOOGLE) {
          const { client } = await this.googleService.getValidClient(
            conn,
            encKey,
          );
          await this.googleService.deleteEvent(client, appt.externalEventId);
        } else if (conn.provider === CalendarProvider.OUTLOOK) {
          const { accessToken } = await this.outlookService.getValidAccessToken(
            conn,
            encKey,
          );
          await this.outlookService.deleteEvent(
            accessToken,
            appt.externalEventId,
          );
        }
      } catch (err) {
        this.logger.error(`Failed to delete external event: ${String(err)}`);
      }
    }
  }

  // ─── Reminder scheduler ──────────────────────────────────────────────────────

  /**
   * Runs every 15 minutes to check for upcoming appointments
   * needing a 24h or 1h reminder email.
   */
  @Cron('*/15 * * * *')
  async sendReminders(): Promise<void> {
    const now = new Date();
    const in24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    // Find scheduled appointments in the next 24h window that haven't had reminders sent
    const upcoming = await this.appointmentRepository.find({
      where: {
        status: AppointmentStatus.SCHEDULED,
        reminderSent: false,
        startTime: Between(now, in24h),
      },
      relations: ['organizer', 'prospect'],
    });

    for (const appt of upcoming) {
      try {
        await this.sendReminderEmail(appt);
        await this.appointmentRepository.update(appt.id, {
          reminderSent: true,
        });
      } catch (err) {
        this.logger.error(
          `Failed to send reminder for appointment ${appt.id}: ${String(err)}`,
        );
      }
    }
  }

  private async sendReminderEmail(appt: Appointment): Promise<void> {
    const from =
      this.configService.get<string>('SMTP_FROM') ?? 'noreply@selligent.local';
    const minsUntil = Math.round(
      (appt.startTime.getTime() - Date.now()) / 60_000,
    );
    const label = minsUntil > 90 ? '24 hours' : '1 hour';

    const subject = `Reminder: ${appt.title} — in ${label}`;
    const html = `
      <p>Hi ${appt.organizer.firstName},</p>
      <p>This is a reminder that <strong>${appt.title}</strong> starts in <strong>${label}</strong>.</p>
      <ul>
        <li>📅 <strong>When:</strong> ${appt.startTime.toUTCString()}</li>
        ${appt.location ? `<li>📍 <strong>Location:</strong> ${appt.location}</li>` : ''}
        ${appt.meetingUrl ? `<li>🎥 <strong>Join:</strong> <a href="${appt.meetingUrl}">${appt.meetingUrl}</a></li>` : ''}
      </ul>
    `;

    const recipients: string[] = [appt.organizer.email];
    if (appt.prospect?.email) recipients.push(appt.prospect.email);

    await this.transporter.sendMail({
      from: `"Selligent" <${from}>`,
      to: recipients.join(', '),
      subject,
      html,
    });
  }

  /** Email the prospect (advisor in copy) when the AI books an appointment. */
  private async sendBookingConfirmation(appt: Appointment): Promise<void> {
    if (!appt.prospect?.email) return;
    const tenant = (await this.appointmentRepository.manager.query(
      'SELECT name, default_language AS lang FROM tenants WHERE id = $1',
      [appt.tenantId],
    )) as Array<{ name: string; lang: string | null }>;
    const company = tenant[0]?.name ?? 'Selligent';
    const fr = (tenant[0]?.lang ?? 'en').startsWith('fr');
    const tz = appt.timezone || 'UTC';
    let when: string;
    try {
      when = new Intl.DateTimeFormat(fr ? 'fr-FR' : 'en-GB', {
        timeZone: tz,
        dateStyle: 'full',
        timeStyle: 'short',
      }).format(appt.startTime);
    } catch {
      when = appt.startTime.toUTCString();
    }
    const advisor = appt.organizer
      ? `${appt.organizer.firstName} ${appt.organizer.lastName}`
      : company;
    const esc = (v: string) =>
      v.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

    const subject = fr
      ? `Confirmation de votre rendez-vous — ${company}`
      : `Your appointment is confirmed — ${company}`;
    const html = `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#1f2937">
        <h2 style="margin-bottom:4px">${esc(company)}</h2>
        <p>${fr ? 'Bonjour' : 'Hello'} ${esc(appt.prospect.name ?? '')},</p>
        <p>${
          fr
            ? 'Votre rendez-vous est confirmé :'
            : 'Your appointment is confirmed:'
        }</p>
        <ul>
          <li><strong>${esc(appt.title)}</strong></li>
          <li>📅 ${esc(when)} (${esc(tz)})</li>
          <li>👤 ${fr ? 'Conseiller' : 'Advisor'} : ${esc(advisor)}</li>
          ${appt.description ? `<li>📝 ${esc(appt.description)}</li>` : ''}
        </ul>
        <p style="color:#6b7280;font-size:13px">${
          fr
            ? 'Pour modifier ou annuler, répondez simplement à cet email.'
            : 'To reschedule or cancel, simply reply to this email.'
        }</p>
      </div>`;

    const from =
      this.configService.get<string>('SMTP_FROM') ?? 'noreply@selligent.local';
    await this.transporter.sendMail({
      from: `"${company.replace(/"/g, '')}" <${from}>`,
      to: appt.prospect.email,
      cc: appt.organizer?.email,
      replyTo: appt.organizer?.email,
      subject,
      html,
    });
    this.logger.log(
      `Booking confirmation for ${appt.id} sent to ${appt.prospect.email}`,
    );
  }

  // ─── AI tool: book from conversation context ──────────────────────────────────

  /**
   * Called by the AI agent during a conversation to book an appointment.
   * Uses round-robin if no organizerId provided.
   * Returns the booked appointment + available slots for alternatives.
   */
  async bookFromContext(params: {
    tenantId: string;
    prospectId: string;
    title: string;
    startTime: string;
    endTime: string;
    organizerId?: string;
    type?: AppointmentType;
    timezone?: string;
    description?: string;
    meetingUrl?: string;
  }): Promise<{ appointment: Appointment; confirmationMessage: string }> {
    let organizerId = params.organizerId;

    // Round-robin if no organizer specified
    if (!organizerId) {
      organizerId =
        (await this.getNextRoundRobinOrganizer(
          params.tenantId,
          new Date(params.startTime),
          new Date(params.endTime),
        )) ?? undefined;
    }

    if (!organizerId) {
      throw new BadRequestException(
        'No advisor is available at the requested time',
      );
    }

    const dto: CreateAppointmentDto = {
      title: params.title,
      prospectId: params.prospectId,
      organizerId,
      type: params.type ?? AppointmentType.MEETING,
      startTime: params.startTime,
      endTime: params.endTime,
      timezone: params.timezone ?? 'UTC',
      description: params.description,
      meetingUrl: params.meetingUrl,
    };

    const appointment = await this.create(params.tenantId, dto);

    // Confirmation to the prospect (and the advisor in copy), non-blocking
    void this.sendBookingConfirmation(appointment).catch((err: unknown) =>
      this.logger.error(
        `Failed to send booking confirmation for ${appointment.id}: ${String(err)}`,
      ),
    );

    const start = appointment.startTime.toUTCString();
    const confirmationMessage =
      `Appointment booked: "${appointment.title}" on ${start}. ` +
      `Reference: ${appointment.id}`;

    return { appointment, confirmationMessage };
  }

  /**
   * Round-robin: pick the organizer with the fewest appointments
   * on the target day, breaking ties by user ID (stable order).
   */
  private async getNextRoundRobinOrganizer(
    tenantId: string,
    date: Date,
    end?: Date,
  ): Promise<string | null> {
    const dayStart = new Date(date);
    dayStart.setUTCHours(0, 0, 0, 0);
    const dayEnd = new Date(date);
    dayEnd.setUTCHours(23, 59, 59, 999);

    // Only active team members (not invited or deactivated accounts)
    const users = await this.userRepository.find({
      where: { tenantId, status: UserStatus.ACTIVE },
    });
    if (!users.length) return null;

    let minCount = Infinity;
    let selected: string | null = null;

    for (const user of users) {
      // Skip members who already have an appointment at that time
      if (end) {
        const busy = await this.appointmentRepository.count({
          where: {
            organizerId: user.id,
            tenantId,
            status: AppointmentStatus.SCHEDULED,
            startTime: LessThan(end),
            endTime: MoreThan(date),
          },
        });
        if (busy) continue;
      }

      const count = await this.appointmentRepository.count({
        where: {
          organizerId: user.id,
          tenantId,
          startTime: Between(dayStart, dayEnd),
          status: AppointmentStatus.SCHEDULED,
        },
      });

      if (
        count < minCount ||
        (count === minCount && user.id < (selected ?? ''))
      ) {
        minCount = count;
        selected = user.id;
      }
    }

    return selected;
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────────

  private getEncKey(): string {
    return (
      this.configService.get<string>('CALENDAR_ENCRYPTION_KEY') ??
      '0'.repeat(64)
    );
  }

  private async updateConnectionToken(
    conn: CalendarConnection,
    newToken: string,
    newExpiresAt: Date | undefined,
    encKey: string,
  ): Promise<void> {
    await this.connectionRepository.update(conn.id, {
      accessTokenEncrypted: TokenEncryptionUtil.encrypt(newToken, encKey),
      ...(newExpiresAt && { tokenExpiresAt: newExpiresAt }),
    });
  }
}
