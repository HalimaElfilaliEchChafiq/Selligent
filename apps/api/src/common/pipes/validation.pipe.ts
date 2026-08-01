/**
 * Global validation pipe configuration.
 * Re-exports the configured ValidationPipe for use in AppModule bootstrapping.
 */
import { ValidationPipe } from '@nestjs/common';

export const globalValidationPipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  transformOptions: {
    enableImplicitConversion: true,
  },
});
