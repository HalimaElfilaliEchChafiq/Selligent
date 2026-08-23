/**
 * Data Processing Agreement template — version 1.0
 *
 * This module exports the canonical DPA text as a structured TypeScript object.
 * It is the single source of truth for DPA content, preventing scattered hardcoded
 * text across the codebase.
 *
 * Usage:
 *   import { DPA_TEMPLATE, DPA_CURRENT_VERSION } from './dpa-template';
 *
 * To present the DPA to a tenant admin, render DPA_TEMPLATE.sections.
 * To record acceptance, store DPA_CURRENT_VERSION and the acceptance timestamp
 * in tenant.settings.gdpr.
 */

export const DPA_CURRENT_VERSION = '1.0';

export const DPA_TEMPLATE = {
  version: DPA_CURRENT_VERSION,
  effectiveDate: '2026-01-01',
  parties: {
    processor: 'Selligent SaaS (the "Processor")',
    controller: 'The subscribing tenant organisation (the "Controller")',
  },
  sections: [
    {
      id: '1',
      title: 'Subject Matter and Duration',
      content:
        'The Processor shall process personal data on behalf of the Controller ' +
        'for the duration of the service agreement. Processing ends when the ' +
        'Controller terminates their subscription or requests deletion.',
    },
    {
      id: '2',
      title: 'Nature and Purpose of Processing',
      content:
        'The Processor stores, retrieves, and analyses personal data (prospect and ' +
        'customer records) to provide the AI sales agent service. Processing includes ' +
        'generating embeddings for knowledge-base documents and CRM synchronisation.',
    },
    {
      id: '3',
      title: 'Types of Personal Data',
      content:
        'Name, email address, phone number, company, city, country, language, ' +
        'communication history (conversation transcripts), and behavioural data ' +
        'collected via the chat widget.',
    },
    {
      id: '4',
      title: 'Categories of Data Subjects',
      content:
        'Prospects and customers of the Controller who interact with the AI sales ' +
        'agent via embedded widget, email, WhatsApp, phone, or other channels.',
    },
    {
      id: '5',
      title: 'Processor Obligations',
      content:
        '(a) Process data only on documented instructions from the Controller. ' +
        '(b) Implement appropriate technical and organisational security measures. ' +
        '(c) Assist the Controller in responding to data subject rights requests. ' +
        '(d) Notify the Controller without undue delay of any data breach. ' +
        '(e) Delete or return all personal data upon termination.',
    },
    {
      id: '6',
      title: 'Sub-processors',
      content:
        'The Processor uses the following sub-processors: OpenAI (AI completions), ' +
        'AWS S3 / MinIO (file storage), and optionally Stripe (payment processing). ' +
        'The Controller will be notified of material changes to this list.',
    },
    {
      id: '7',
      title: 'Data Transfers',
      content:
        'Data may be transferred to sub-processors located outside the EEA. ' +
        'Such transfers are covered by Standard Contractual Clauses (SCCs) or ' +
        'equivalent adequacy mechanisms.',
    },
    {
      id: '8',
      title: 'Data Retention',
      content:
        'The Processor retains personal data for the period configured by the ' +
        'Controller (default: 2 years). Anonymised records are purged automatically ' +
        'by the nightly retention job after the configured period.',
    },
    {
      id: '9',
      title: 'Controller Rights',
      content:
        'The Controller may request a data export (GDPR Art.20), request erasure ' +
        "of specific records (GDPR Art.17), and audit the Processor's compliance " +
        'with reasonable notice.',
    },
  ],
} as const;
