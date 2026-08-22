/**
 * Query DTO for listing notifications.
 * Extends PaginationDto with notification-specific filters.
 */
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsOptional } from 'class-validator';
import { PaginationDto } from '../../../common/dto/pagination.dto';
import {
  NotificationStatus,
  NotificationType,
} from '../entities/notification.entity';

export class ListNotificationsQueryDto extends PaginationDto {
  @ApiPropertyOptional({
    enum: NotificationType,
    description: 'Filter by notification type',
  })
  @IsOptional()
  @IsEnum(NotificationType)
  type?: NotificationType;

  @ApiPropertyOptional({
    enum: NotificationStatus,
    description: 'Filter by notification status',
  })
  @IsOptional()
  @IsEnum(NotificationStatus)
  status?: NotificationStatus;

  @ApiPropertyOptional({
    description: 'Filter by read/unread state (true = read, false = unread)',
  })
  @IsOptional()
  @IsBoolean()
  isRead?: boolean;
}
