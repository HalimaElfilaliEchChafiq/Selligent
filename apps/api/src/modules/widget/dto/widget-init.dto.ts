import {
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class WidgetInitDto {
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  apiKey!: string;

  @IsOptional()
  @IsUUID()
  visitorId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2048)
  url?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2048)
  referrer?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  language?: string;
}

export interface WidgetInitResponse {
  widgetJwt: string;
  visitorId: string;
  config: {
    greeting: string;
    agentName: string;
    primaryColor: string;
    position: string;
    logoUrl: string | null;
    avatarUrl: string | null;
    inputPlaceholder: string;
    theme: string;
  };
}
