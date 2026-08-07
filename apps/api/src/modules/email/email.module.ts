/**
 * Email module.
 * Provides EmailService backed by nodemailer (SMTP → Mailpit in dev).
 * Export EmailService so any feature module can inject it.
 */
import { Module } from '@nestjs/common';
import { EmailService } from './email.service';

@Module({
  providers: [EmailService],
  exports: [EmailService],
})
export class EmailModule {}
