/**
 * TypeORM database configuration factory.
 * Reads connection parameters from environment via ConfigService.
 */
import { registerAs } from '@nestjs/config';

export const databaseConfig = registerAs('database', () => ({
  host: process.env.DATABASE_HOST || 'localhost',
  port: parseInt(process.env.DATABASE_PORT || '5432', 10),
  username: process.env.DATABASE_USERNAME || 'selligent',
  password: process.env.DATABASE_PASSWORD || '',
  name: process.env.DATABASE_NAME || 'selligent_dev',
  synchronize: process.env.NODE_ENV === 'development',
  logging: process.env.NODE_ENV === 'development',
}));
