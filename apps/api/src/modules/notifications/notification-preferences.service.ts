/**
 * NotificationPreferencesService — per-user notification channel preferences.
 *
 * Manages which notification types a user receives and via which channels.
 * Supports quiet hours (notifications are queued, not suppressed).
 */
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { NotificationPreference } from './entities/notification-preference.entity';
import {
  NotificationChannel,
  NotificationType,
} from './entities/notification.entity';
import { PreferenceItemDto } from './dto/update-preferences.dto';

@Injectable()
export class NotificationPreferencesService {
  private readonly logger = new Logger(NotificationPreferencesService.name);

  constructor(
    @InjectRepository(NotificationPreference)
    private readonly prefsRepo: Repository<NotificationPreference>,
  ) {}

  /**
   * Get all notification preferences for a user.
   * Creates default preferences if none exist yet.
   */
  async getPreferences(
    tenantId: string,
    userId: string,
  ): Promise<NotificationPreference[]> {
    let prefs = await this.prefsRepo.find({
      where: { tenantId, userId },
      order: { type: 'ASC' },
    });

    // Initialize defaults on first access
    if (prefs.length === 0) {
      prefs = await this.createDefaults(tenantId, userId);
    }

    return prefs;
  }

  /**
   * Upsert preferences for a user — bulk update per notification type.
   */
  async upsertPreferences(
    tenantId: string,
    userId: string,
    items: PreferenceItemDto[],
  ): Promise<NotificationPreference[]> {
    const results: NotificationPreference[] = [];

    for (const item of items) {
      let pref = await this.prefsRepo.findOne({
        where: { tenantId, userId, type: item.type },
      });

      if (pref) {
        pref.channels = item.channels;
        pref.isEnabled = item.isEnabled;
        pref.quietHoursStart = item.quietHoursStart ?? null;
        pref.quietHoursEnd = item.quietHoursEnd ?? null;
        pref.timezone = item.timezone ?? null;
      } else {
        pref = this.prefsRepo.create({
          tenantId,
          userId,
          type: item.type,
          channels: item.channels,
          isEnabled: item.isEnabled,
          quietHoursStart: item.quietHoursStart ?? null,
          quietHoursEnd: item.quietHoursEnd ?? null,
          timezone: item.timezone ?? null,
        });
      }

      results.push(await this.prefsRepo.save(pref));
    }

    this.logger.log(
      `Updated ${results.length} notification preferences for user ${userId}`,
    );
    return results;
  }

  /**
   * Check if a user should receive a notification of a given type on a given channel.
   * Returns true if the preference is enabled and the channel is opted-in.
   * Returns true by default if no preference record exists (opt-out model).
   */
  async shouldNotify(
    tenantId: string,
    userId: string,
    type: NotificationType,
    channel: NotificationChannel,
  ): Promise<boolean> {
    const pref = await this.prefsRepo.findOne({
      where: { tenantId, userId, type },
    });

    // No preference → default to enabled (opt-out model)
    if (!pref) {
      return true;
    }

    // Master toggle off → suppress all channels for this type
    if (!pref.isEnabled) {
      return false;
    }

    // Check channel-specific setting
    const channelMap: Record<NotificationChannel, keyof typeof pref.channels> =
      {
        [NotificationChannel.EMAIL]: 'email',
        [NotificationChannel.SMS]: 'sms',
        [NotificationChannel.WHATSAPP]: 'whatsapp',
        [NotificationChannel.PUSH]: 'push',
        [NotificationChannel.IN_APP]: 'inApp',
      };

    const channelKey = channelMap[channel];
    const channelEnabled = pref.channels[channelKey];

    // Undefined channel preference → default to enabled
    return channelEnabled !== false;
  }

  /**
   * Check if the current time falls within the user's quiet hours.
   * When in quiet hours, notifications should be queued for later delivery.
   */
  async isInQuietHours(
    tenantId: string,
    userId: string,
    type: NotificationType,
  ): Promise<boolean> {
    const pref = await this.prefsRepo.findOne({
      where: { tenantId, userId, type },
    });

    if (!pref?.quietHoursStart || !pref?.quietHoursEnd) {
      return false;
    }

    const now = new Date();

    // Determine the user's local time (fall back to UTC)
    const tz = pref.timezone ?? 'UTC';
    let localTimeStr: string;
    try {
      localTimeStr = now.toLocaleTimeString('en-GB', {
        timeZone: tz,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
    } catch {
      // Invalid timezone → assume not in quiet hours
      return false;
    }

    const currentMinutes = this.timeToMinutes(localTimeStr);
    const startMinutes = this.timeToMinutes(pref.quietHoursStart);
    const endMinutes = this.timeToMinutes(pref.quietHoursEnd);

    // Handle overnight quiet hours (e.g. 22:00 → 08:00)
    if (startMinutes <= endMinutes) {
      return currentMinutes >= startMinutes && currentMinutes < endMinutes;
    } else {
      return currentMinutes >= startMinutes || currentMinutes < endMinutes;
    }
  }

  /**
   * Create default preferences for all notification types.
   * All channels enabled, no quiet hours.
   */
  async createDefaults(
    tenantId: string,
    userId: string,
  ): Promise<NotificationPreference[]> {
    const types = Object.values(NotificationType);
    const defaults = types.map((type) =>
      this.prefsRepo.create({
        tenantId,
        userId,
        type,
        channels: {
          enabled: true,
          email: true,
          sms: false,
          whatsapp: false,
          push: false,
          inApp: true,
        },
        isEnabled: true,
        quietHoursStart: null,
        quietHoursEnd: null,
        timezone: null,
      }),
    );

    const saved = await this.prefsRepo.save(defaults);
    this.logger.log(
      `Created ${saved.length} default notification preferences for user ${userId}`,
    );
    return saved;
  }

  // ── Private helpers ────────────────────────────────────────────────────────

  /**
   * Convert HH:MM string to total minutes since midnight.
   */
  private timeToMinutes(time: string): number {
    const [hours, minutes] = time.split(':').map(Number);
    return hours * 60 + minutes;
  }
}
