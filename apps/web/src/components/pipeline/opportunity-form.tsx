'use client';

import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { PipelineStage, Opportunity } from '@/lib/pipeline-api';

// ─── Form value types (all from inputs — string-first, coerced on submit) ──────
interface FormValues {
  title: string;
  stageId: string;
  prospectId: string;
  value: string;
  currency: string;
  probability: string;
  closeDate: string;
  description: string;
  assignedToId: string;
}

export interface SubmitPayload {
  title: string;
  stageId: string;
  prospectId: string;
  value?: number;
  currency: string;
  probability?: number;
  closeDate?: string;
  description?: string;
  assignedToId?: string;
}

interface OpportunityFormProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (values: import('@/lib/pipeline-api').CreateOpportunityPayload) => Promise<void>;
  stages: PipelineStage[];
  defaultStageId?: string;
  initialValues?: Partial<Opportunity>;
  isSubmitting?: boolean;
}

function FieldLabel({ htmlFor, children }: { htmlFor: string; children: React.ReactNode }) {
  return (
    <label
      htmlFor={htmlFor}
      className="block text-xs font-semibold text-[var(--color-text-muted)] mb-1 uppercase tracking-wider"
    >
      {children}
    </label>
  );
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="mt-1 text-xs text-[var(--color-error)]">{message}</p>;
}

export function OpportunityForm({
  open,
  onClose,
  onSubmit,
  stages,
  defaultStageId,
  initialValues,
  isSubmitting = false,
}: OpportunityFormProps) {
  const isEditing = Boolean(initialValues?.id);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<FormValues>({
    defaultValues: {
      title: initialValues?.title ?? '',
      stageId: initialValues?.stageId ?? defaultStageId ?? stages[0]?.id ?? '',
      prospectId: initialValues?.prospectId ?? '',
      value: initialValues?.value != null ? String(initialValues.value) : '',
      currency: initialValues?.currency ?? 'USD',
      probability: initialValues?.probability != null ? String(initialValues.probability) : '',
      closeDate: initialValues?.closeDate ? initialValues.closeDate.slice(0, 10) : '',
      description: initialValues?.description ?? '',
      assignedToId: initialValues?.assignedToId ?? '',
    },
  });

  // Re-initialise when opportunity changes
  useEffect(() => {
    if (open) {
      reset({
        title: initialValues?.title ?? '',
        stageId: initialValues?.stageId ?? defaultStageId ?? stages[0]?.id ?? '',
        prospectId: initialValues?.prospectId ?? '',
        value: initialValues?.value != null ? String(initialValues.value) : '',
        currency: initialValues?.currency ?? 'USD',
        probability: initialValues?.probability != null ? String(initialValues.probability) : '',
        closeDate: initialValues?.closeDate ? initialValues.closeDate.slice(0, 10) : '',
        description: initialValues?.description ?? '',
        assignedToId: initialValues?.assignedToId ?? '',
      });
    }
  }, [open, initialValues, defaultStageId, stages, reset]);

  const onFormSubmit = async (raw: FormValues) => {
    // Coerce string inputs to the correct types for SubmitPayload
    const payload: import('@/lib/pipeline-api').CreateOpportunityPayload & {
      assignedToId?: string;
    } = {
      title: raw.title.trim(),
      stageId: raw.stageId,
      prospectId: raw.prospectId.trim(),
      currency: raw.currency.trim().toUpperCase() || 'USD',
      value: raw.value !== '' ? parseFloat(raw.value) : undefined,
      probability: raw.probability !== '' ? parseFloat(raw.probability) : undefined,
      closeDate: raw.closeDate || undefined,
      description: raw.description || undefined,
      assignedToId: raw.assignedToId || undefined,
    };
    await onSubmit(payload);
    reset();
  };

  const inputClass =
    'w-full h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-2)] px-3 text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent transition-all';

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={isEditing ? 'Edit Opportunity' : 'New Opportunity'}
      description={
        isEditing
          ? 'Update the deal details below.'
          : 'Fill in the details to create a new deal in your pipeline.'
      }
      size="lg"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            type="submit"
            form="opportunity-form"
            isLoading={isSubmitting}
            disabled={!isDirty && isEditing}
            id="opportunity-form-submit"
          >
            {isEditing ? 'Save changes' : 'Create opportunity'}
          </Button>
        </>
      }
    >
      <form
        id="opportunity-form"
        onSubmit={(e) => {
          void handleSubmit(onFormSubmit)(e);
        }}
        noValidate
      >
        <div className="space-y-4 pt-2">
          {/* Title */}
          <div>
            <FieldLabel htmlFor="opp-title">Title *</FieldLabel>
            <Input
              id="opp-title"
              placeholder="e.g. Enterprise plan upgrade"
              {...register('title')}
              className={cn(errors.title && 'border-[var(--color-error)]')}
            />
            <FieldError message={errors.title?.message} />
          </div>

          {/* Stage */}
          <div>
            <FieldLabel htmlFor="opp-stage">Pipeline Stage *</FieldLabel>
            <select id="opp-stage" className={inputClass} {...register('stageId')}>
              {stages
                .filter((s) => s.isActive)
                .map((stage) => (
                  <option key={stage.id} value={stage.id}>
                    {stage.name} ({stage.probability}%)
                  </option>
                ))}
            </select>
            <FieldError message={errors.stageId?.message} />
          </div>

          {/* Prospect ID (UUID input — in a real app this would be a combobox) */}
          <div>
            <FieldLabel htmlFor="opp-prospect">Prospect ID *</FieldLabel>
            <Input
              id="opp-prospect"
              placeholder="Paste prospect UUID"
              {...register('prospectId')}
              className={cn(errors.prospectId && 'border-[var(--color-error)]')}
            />
            <FieldError message={errors.prospectId?.message} />
          </div>

          {/* Value + Currency */}
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <FieldLabel htmlFor="opp-value">Deal Value</FieldLabel>
              <Input
                id="opp-value"
                type="number"
                min={0}
                step="0.01"
                placeholder="e.g. 12500"
                {...register('value')}
              />
            </div>
            <div>
              <FieldLabel htmlFor="opp-currency">Currency</FieldLabel>
              <Input
                id="opp-currency"
                placeholder="USD"
                maxLength={3}
                {...register('currency')}
                className="uppercase"
              />
            </div>
          </div>

          {/* Probability + Close date */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="opp-probability">Probability (%)</FieldLabel>
              <Input
                id="opp-probability"
                type="number"
                min={0}
                max={100}
                placeholder="e.g. 70"
                {...register('probability')}
              />
            </div>
            <div>
              <FieldLabel htmlFor="opp-close-date">Expected Close</FieldLabel>
              <Input id="opp-close-date" type="date" {...register('closeDate')} />
            </div>
          </div>

          {/* Description */}
          <div>
            <FieldLabel htmlFor="opp-description">Notes</FieldLabel>
            <textarea
              id="opp-description"
              rows={3}
              placeholder="Add any notes or context about this deal…"
              className={cn(inputClass, 'h-auto py-2.5 resize-none')}
              {...register('description')}
            />
          </div>
        </div>
      </form>
    </Dialog>
  );
}
