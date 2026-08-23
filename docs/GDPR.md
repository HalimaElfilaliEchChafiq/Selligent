# Selligent GDPR Compliance Guide

## Overview

This document describes how Selligent implements GDPR (General Data Protection Regulation) obligations for the data stored in the platform.

Selligent is a **data processor** on behalf of its tenants. Each tenant is a **data controller** responsible for their own processing of prospect/customer data.

---

## Data Export (Article 20 — Portability)

**Endpoint:** `GET /api/v1/gdpr/export`  
**Auth:** Bearer JWT (requires `gdpr:export` permission)

Exports all prospect data belonging to the authenticated tenant as a structured JSON file. The file is returned as a downloadable attachment.

### What is exported

| Field                    | Included | Notes                                                   |
| ------------------------ | -------- | ------------------------------------------------------- |
| `id`                     | ✅       | UUID                                                    |
| `name`                   | ✅       | Full name                                               |
| `email`                  | ✅       | May be null if previously anonymised                    |
| `phone`                  | ✅       | May be null if previously anonymised                    |
| `company`                | ✅       |                                                         |
| `country`, `city`        | ✅       |                                                         |
| `source`                 | ✅       | Acquisition channel                                     |
| `status`                 | ✅       | CRM status                                              |
| `consentGivenAt`         | ✅       | Consent timestamp                                       |
| `consentMethod`          | ✅       | How consent was obtained                                |
| `consentScope`           | ✅       | What was consented to                                   |
| `createdAt`, `updatedAt` | ✅       | Timestamps                                              |
| Conversation messages    | ❌       | Not included in v1 — extend `GdprService`               |
| AI scores                | ❌       | Non-personal aggregate — available via analytics export |

### Export format

```json
{
  "exportedAt": "2026-08-23T00:00:00.000Z",
  "tenantId": "uuid",
  "totals": { "prospects": 150 },
  "prospects": [
    {
      "id": "uuid",
      "name": "Jane Doe",
      "email": "jane@example.com",
      ...
    }
  ]
}
```

**Tenant isolation:** The export query is scoped by `tenantId` from the authenticated JWT. A tenant cannot export another tenant's data.

---

## Data Erasure (Article 17 — Right to Erasure)

**Endpoint:** `DELETE /api/v1/gdpr/erase/:id`  
**Auth:** Bearer JWT (requires `gdpr:erase` permission)

Anonymises personally identifiable information for a specific prospect.

### What is anonymised vs preserved

| Field             | Action                            | Reason                            |
| ----------------- | --------------------------------- | --------------------------------- |
| `name`            | Replaced with `[Deleted-<token>]` | PII                               |
| `email`           | Set to `NULL`                     | PII                               |
| `phone`           | Set to `NULL`                     | PII                               |
| `company`         | Set to `NULL`                     | Business-linked PII               |
| `city`, `country` | Set to `NULL`                     | Location data                     |
| `language`        | Set to `NULL`                     | May identify individuals          |
| `source`          | **Preserved**                     | Non-personal (channel type)       |
| `status`          | **Preserved**                     | Non-personal (CRM state)          |
| `ai_score`        | **Preserved**                     | Non-personal (aggregate ML)       |
| `created_at`      | **Preserved**                     | Needed for retention compliance   |
| Conversations     | Soft-deleted                      | Preserved structure for analytics |

**Note:** After anonymisation, the record remains in the database. The retention job (see below) performs physical deletion of anonymised records after the configured retention period.

### Audit trail

All erasure operations are logged with:

- `tenantId` — who performed the erasure
- `prospectId` — which record was affected
- Timestamp (via Winston structured log)

Cross-tenant erasure attempts are logged and rejected with HTTP 403.

---

## Consent Tracking

### Database columns (added via migration `1724374800000-AddProspectConsent`)

| Column             | Type           | Description                    |
| ------------------ | -------------- | ------------------------------ |
| `consent_given_at` | `TIMESTAMPTZ`  | When consent was captured      |
| `consent_method`   | `VARCHAR(100)` | How consent was obtained       |
| `consent_scope`    | `TEXT`         | What the prospect consented to |

### Consent methods (recommended values)

| Method            | Description                                   |
| ----------------- | --------------------------------------------- |
| `widget_checkbox` | Prospect ticked a checkbox in the chat widget |
| `email_opt_in`    | Double opt-in via email link                  |
| `phone_verbal`    | Verbal consent recorded by agent              |
| `import`          | Imported from CRM with pre-existing consent   |
| `api`             | Set programmatically via API                  |

### Consent scope (example values)

```
marketing,ai_processing,crm_storage
```

Scope is a free-text field; enforce a standard vocabulary in your business logic.

---

## Data Retention

### Configuration

Retention is configured **per tenant** in the `tenants.settings` JSONB column:

```json
{
  "gdpr": {
    "retentionDays": 730,
    "dpoEmail": "dpo@yourcompany.com",
    "dpaAcceptedAt": "2026-01-01T00:00:00.000Z",
    "dpaVersion": "1.0"
  }
}
```

| Field           | Default       | Description                                                |
| --------------- | ------------- | ---------------------------------------------------------- |
| `retentionDays` | 730 (2 years) | Days to retain anonymised records before physical deletion |
| `dpoEmail`      | —             | DPO contact for data subject requests                      |
| `dpaAcceptedAt` | —             | Timestamp of DPA acceptance                                |
| `dpaVersion`    | —             | Version of DPA accepted                                    |

### Retention job

**Schedule:** Daily at 02:00 UTC (`RetentionJob` via `@nestjs/schedule`)  
**File:** `apps/api/src/modules/gdpr/jobs/retention.job.ts`

The job:

1. Iterates all tenants
2. Reads each tenant's `gdpr.retentionDays` setting (default: 730)
3. Calculates the cutoff date
4. **Physically deletes** anonymised prospect records (`name LIKE '[Deleted-%'`) older than the cutoff
5. Logs the count of deleted records per tenant

**Only anonymised records are deleted** — records where `name` starts with `[Deleted-` (set during erasure). Live prospect records are never deleted by the retention job.

---

## Data Processing Agreement (DPA)

### Template

DPA settings are stored in the tenant's `settings.gdpr` object (see above). The DPA template content is maintained in:

```
apps/api/src/modules/gdpr/dpa-template.ts
```

### DPA acceptance flow

1. Admin user reviews the DPA at `/api/v1/gdpr/dpa` (future endpoint)
2. Acceptance is recorded via `PATCH /api/v1/tenants/:id/settings` with:
   ```json
   { "gdpr": { "dpaAcceptedAt": "<ISO timestamp>", "dpaVersion": "1.0" } }
   ```
3. The `dpaAcceptedAt` timestamp is included in the GDPR export

---

## GDPR Roles

| Actor                    | Role            | Responsibility                             |
| ------------------------ | --------------- | ------------------------------------------ |
| Selligent (the platform) | Data Processor  | Processes data on tenant's behalf          |
| Tenant (your customer)   | Data Controller | Determines purpose and means of processing |
| Prospect                 | Data Subject    | Has rights: access, portability, erasure   |

---

## Required Permissions

Add these permission scopes to your role definitions:

| Permission    | Description                          |
| ------------- | ------------------------------------ |
| `gdpr:export` | Can trigger data portability exports |
| `gdpr:erase`  | Can anonymise prospect PII           |

---

## Limitations

- Conversation message content is not included in the v1 GDPR export (extend `GdprService.exportTenantData`)
- The `DELETE /gdpr/erase/:id` endpoint anonymises one prospect at a time — bulk erasure is not yet implemented
- Virus scanning in `FileValidationService` uses EICAR detection only — a real AV scanner (ClamAV, etc.) must be integrated for production
