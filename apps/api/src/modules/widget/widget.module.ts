import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';

import { WidgetConfig } from './entities/widget-config.entity';
import { Visitor } from './entities/visitor.entity';
import { Tenant } from '../tenants/entities/tenant.entity';
import { Prospect } from '../prospects/entities/prospect.entity';
import { Conversation } from '../conversations/entities/conversation.entity';
import { WidgetService } from './widget.service';
import { WidgetController } from './widget.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      WidgetConfig,
      Visitor,
      Tenant,
      Prospect,
      Conversation,
    ]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret:
          config.get<string>('jwt.accessSecret') ??
          config.get<string>('JWT_ACCESS_SECRET') ??
          '',
        signOptions: { expiresIn: '24h' },
      }),
    }),
  ],
  controllers: [WidgetController],
  providers: [WidgetService],
  exports: [WidgetService],
})
export class WidgetModule {}
