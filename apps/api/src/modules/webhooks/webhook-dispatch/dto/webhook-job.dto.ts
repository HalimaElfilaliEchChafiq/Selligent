/**
 * WebhookJobPayload — the data passed to the Bull queue for each delivery attempt.
 *
 * Includes all information the processor needs to:
 *  1. Build the signed HTTP request
 *  2. Make the delivery attempt
 *  3. Log the result to webhook_deliveries
 *  4. Decide whether to retry
 */
export interface WebhookJobPayload {
  /** The target endpoint UUID */
  endpointId: string;

  /** Owner tenant */
  tenantId: string;

  /** The endpoint's SHA-256(signingSecret) — used to verify we have the right hash */
  signingSecretHash: string;

  /** Event type string, e.g. "prospect.created" */
  eventType: string;

  /** Unique event ID (used in delivery deduplication and as X-Selligent-Delivery-Id header) */
  deliveryId: string;

  /** Full serialised event envelope */
  payload: WebhookEventEnvelope;

  /** Delivery attempt number (1 for first try, 2+ for retries) */
  attemptNumber: number;

  /** Custom headers configured by the tenant on this endpoint */
  customHeaders: Record<string, string>;

  /** Target URL */
  url: string;

  /** Request timeout in seconds */
  timeoutSeconds: number;

  /** Maximum number of retries allowed */
  maxRetries: number;
}

/**
 * Standard event envelope sent in the request body to the subscriber URL.
 *
 * Example:
 * ```json
 * {
 *   "id": "evt_01abc...",
 *   "type": "prospect.created",
 *   "tenantId": "uuid",
 *   "timestamp": "2026-08-10T15:00:00Z",
 *   "apiVersion": "2026-08-10",
 *   "data": { ... }
 * }
 * ```
 */
export interface WebhookEventEnvelope {
  /** Unique event identifier */
  id: string;

  /** Event type, e.g. "prospect.created" */
  type: string;

  /** Tenant that owns the data */
  tenantId: string;

  /** ISO 8601 timestamp of when the event occurred */
  timestamp: string;

  /** API version string for forward-compatibility */
  apiVersion: string;

  /** Event-specific data payload */
  data: Record<string, unknown>;
}
