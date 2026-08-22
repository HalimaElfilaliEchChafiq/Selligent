/**
 * DTO for updating notification preferences.
 * Accepts an array of per-type preference updates.
 */
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  ValidateNested,
} from 'class-validator';
import { NotificationType } from '../entities/notification.entity';
import { NotificationChannelPreference } from '../entities/notification-preference.entity';

export class ChannelPreferenceDto implements NotificationChannelPreference {
  @ApiPropertyOptional({
    description: 'Master toggle for this notification type',
  })
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional({ description: 'Receive via email' })
  @IsOptional()
  @IsBoolean()
  email?: boolean;

  @ApiPropertyOptional({ description: 'Receive via SMS' })
  @IsOptional()
  @IsBoolean()
  sms?: boolean;

  @ApiPropertyOptional({ description: 'Receive via WhatsApp' })
  @IsOptional()
  @IsBoolean()
  whatsapp?: boolean;

  @ApiPropertyOptional({ description: 'Receive via push notification' })
  @IsOptional()
  @IsBoolean()
  push?: boolean;

  @ApiPropertyOptional({ description: 'Receive as in-app notification' })
  @IsOptional()
  @IsBoolean()
  inApp?: boolean;
}

export class PreferenceItemDto {
  @ApiProperty({
    enum: NotificationType,
    description: 'Notification event type',
  })
  @IsEnum(NotificationType)
  type!: NotificationType;

  @ApiProperty({
    type: ChannelPreferenceDto,
    description: 'Channel opt-in/opt-out settings',
  })
  @ValidateNested()
  @Type(() => ChannelPreferenceDto)
  channels!: ChannelPreferenceDto;

  @ApiProperty({
    description: 'Enable/disable this notification type entirely',
  })
  @IsBoolean()
  isEnabled!: boolean;

  @ApiPropertyOptional({
    description: 'Quiet hours start time in HH:MM format (24h)',
    example: '22:00',
  })
  @IsOptional()
  @IsString()
  @Matches(/^\d{2}:\d{2}$/, {
    message: 'quietHoursStart must be in HH:MM format',
  })
  quietHoursStart?: string;

  @ApiPropertyOptional({
    description: 'Quiet hours end time in HH:MM format (24h)',
    example: '08:00',
  })
  @IsOptional()
  @IsString()
  @Matches(/^\d{2}:\d{2}$/, {
    message: 'quietHoursEnd must be in HH:MM format',
  })
  quietHoursEnd?: string;

  @ApiPropertyOptional({
    description: 'IANA timezone for quiet hours (e.g. Africa/Casablanca)',
    example: 'Africa/Casablanca',
  })
  @IsOptional()
  @IsString()
  timezone?: string;
}

export class UpdatePreferencesDto {
  @ApiProperty({
    type: [PreferenceItemDto],
    description: 'Array of per-type preference updates',
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PreferenceItemDto)
  preferences!: PreferenceItemDto[];
}
