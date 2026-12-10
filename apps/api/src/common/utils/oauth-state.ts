/**
 * Signed OAuth "state" parameter.
 *
 * The state travels through the third-party consent screen and comes back on
 * the (public) callback. It identifies the tenant and user, so it must not be
 * forgeable: base64(JSON) + HMAC-SHA256, with a short expiry.
 */
import { createHmac, timingSafeEqual } from 'crypto';
import { BadRequestException } from '@nestjs/common';

const TTL_MS = 15 * 60 * 1000;

export interface OAuthStatePayload {
  tenantId: string;
  userId: string;
  provider: string;
}

function sign(data: string, secret: string): string {
  return createHmac('sha256', secret).update(data).digest('base64url');
}

export function signOAuthState(
  payload: OAuthStatePayload,
  secret: string,
): string {
  const data = Buffer.from(
    JSON.stringify({ ...payload, exp: Date.now() + TTL_MS }),
  ).toString('base64url');
  return `${data}.${sign(data, secret)}`;
}

export function verifyOAuthState(
  state: string | undefined,
  secret: string,
  expectedProvider?: string,
): OAuthStatePayload {
  const invalid = () =>
    new BadRequestException({
      message: 'Invalid or expired OAuth state',
      error: 'INVALID_OAUTH_STATE',
    });
  if (!state || !state.includes('.')) throw invalid();
  const [data, mac] = state.split('.', 2) as [string, string];
  const expected = Buffer.from(sign(data, secret));
  const given = Buffer.from(mac);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
    throw invalid();
  }
  let parsed: OAuthStatePayload & { exp: number };
  try {
    parsed = JSON.parse(
      Buffer.from(data, 'base64url').toString('utf8'),
    ) as OAuthStatePayload & { exp: number };
  } catch {
    throw invalid();
  }
  if (!parsed.exp || parsed.exp < Date.now()) throw invalid();
  if (expectedProvider && parsed.provider !== expectedProvider) throw invalid();
  return {
    tenantId: parsed.tenantId,
    userId: parsed.userId,
    provider: parsed.provider,
  };
}
