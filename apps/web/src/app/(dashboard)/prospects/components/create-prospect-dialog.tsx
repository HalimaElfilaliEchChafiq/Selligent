'use client';

import { useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { useCreateProspect, useUpdateProspect } from '../hooks/use-prospects';
import { ProspectSource, type Prospect, type DuplicateMatch } from '../types';

// ─── Zod Schema ───────────────────────────────────────────────────────────────

const prospectSchema = z.object({
  name: z.string().min(1, 'Name is required').max(255),
  email: z.string().email('Invalid email').max(255).optional().or(z.literal('')),
  phone: z.string().max(20).optional().or(z.literal('')),
  company: z.string().max(255).optional().or(z.literal('')),
  country: z.string().max(100).optional().or(z.literal('')),
  city: z.string().max(100).optional().or(z.literal('')),
  source: z.nativeEnum(ProspectSource).optional(),
  jobTitle: z.string().max(255).optional().or(z.literal('')),
  industry: z.string().max(100).optional().or(z.literal('')),
  companySize: z.string().max(50).optional().or(z.literal('')),
  annualRevenue: z.coerce.number().min(0).optional(),
  linkedinUrl: z.string().url('Invalid URL').optional().or(z.literal('')),
  website: z.string().url('Invalid URL').optional().or(z.literal('')),
  budgetConfirmed: z.boolean().optional(),
  isDecisionMaker: z.boolean().optional(),
  hasExpressedNeed: z.boolean().optional(),
  timelineWithin3Months: z.boolean().optional(),
});

type ProspectFormData = z.infer<typeof prospectSchema>;

// ─── Component ────────────────────────────────────────────────────────────────

interface CreateProspectDialogProps {
  open: boolean;
  onClose: () => void;
  editProspect?: Prospect | null;
}

export function CreateProspectDialog({ open, onClose, editProspect }: CreateProspectDialogProps) {
  const isEdit = !!editProspect;
  const createMutation = useCreateProspect();
  const updateMutation = useUpdateProspect();
  const [duplicates, setDuplicates] = useState<DuplicateMatch[]>([]);

  const {
    register,
    handleSubmit,
    control,
    reset,
    formState: { errors, isSubmitting },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } = useForm<ProspectFormData>({
    resolver: zodResolver(prospectSchema) as any,
    defaultValues: isEdit
      ? {
          name: editProspect.name,
          email: editProspect.email ?? '',
          phone: editProspect.phone ?? '',
          company: editProspect.company ?? '',
          country: editProspect.country ?? '',
          city: editProspect.city ?? '',
          source: editProspect.source,
          jobTitle: editProspect.jobTitle ?? '',
          industry: editProspect.industry ?? '',
          companySize: editProspect.companySize ?? '',
          linkedinUrl: editProspect.linkedinUrl ?? '',
          website: editProspect.website ?? '',
        }
      : { source: ProspectSource.MANUAL },
  });

  const onSubmit = async (data: ProspectFormData) => {
    // Clean empty strings to undefined
    const cleaned = Object.fromEntries(
      Object.entries(data).filter(([, v]) => v !== '' && v !== undefined),
    ) as ProspectFormData;

    if (isEdit) {
      await updateMutation.mutateAsync({ id: editProspect.id, dto: cleaned });
      onClose();
      reset();
    } else {
      const result = await createMutation.mutateAsync(cleaned);
      if (result.duplicates?.length > 0) {
        setDuplicates(result.duplicates);
      } else {
        onClose();
        reset();
        setDuplicates([]);
      }
    }
  };

  const handleClose = () => {
    onClose();
    reset();
    setDuplicates([]);
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title={isEdit ? 'Edit Prospect' : 'Create Prospect'}
      description={isEdit ? 'Update prospect information.' : 'Add a new prospect to your pipeline.'}
      size="xl"
      footer={
        <>
          <Button variant="outline" onClick={handleClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button onClick={handleSubmit(onSubmit)} isLoading={isSubmitting}>
            {isEdit ? 'Save Changes' : 'Create Prospect'}
          </Button>
        </>
      }
    >
      <form className="space-y-6" onSubmit={handleSubmit(onSubmit)}>
        {/* Duplicate Warning */}
        {duplicates.length > 0 && (
          <div className="rounded-lg border border-[var(--color-warning)] bg-[hsl(var(--warning)/0.08)] p-4">
            <p className="text-sm font-medium text-[var(--color-warning)] mb-2">
              ⚠️ Potential duplicates found
            </p>
            {duplicates.map((d) => (
              <p key={d.prospectId} className="text-xs text-[var(--color-text-muted)]">
                {d.name} ({d.email ?? d.phone}) — {d.matchType} ({Math.round(d.confidence * 100)}%
                match)
              </p>
            ))}
            <div className="flex gap-2 mt-3">
              <Button variant="outline" size="sm" onClick={handleClose}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setDuplicates([]);
                  handleClose();
                }}
              >
                Keep Anyway
              </Button>
            </div>
          </div>
        )}

        {/* Basic Info */}
        <div>
          <h4 className="text-sm font-semibold text-[var(--color-text)] mb-3">Basic Information</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Name"
              placeholder="Karim El Amrani"
              error={errors.name?.message}
              {...register('name')}
            />
            <Input
              label="Email"
              type="email"
              placeholder="karim@example.com"
              error={errors.email?.message}
              {...register('email')}
            />
            <Input
              label="Phone"
              placeholder="+212600000000"
              error={errors.phone?.message}
              {...register('phone')}
            />
            <Controller
              name="source"
              control={control}
              render={({ field }) => (
                <Select
                  label="Source"
                  value={field.value ?? ''}
                  onChange={(e) => field.onChange(e.target.value || undefined)}
                >
                  <option value="">Select source…</option>
                  {Object.values(ProspectSource).map((s) => (
                    <option key={s} value={s}>
                      {s.charAt(0).toUpperCase() + s.slice(1)}
                    </option>
                  ))}
                </Select>
              )}
            />
          </div>
        </div>

        {/* Company Info */}
        <div>
          <h4 className="text-sm font-semibold text-[var(--color-text)] mb-3">Company</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Company"
              placeholder="Acme Corp"
              error={errors.company?.message}
              {...register('company')}
            />
            <Input
              label="Job Title"
              placeholder="CTO"
              error={errors.jobTitle?.message}
              {...register('jobTitle')}
            />
            <Input
              label="Industry"
              placeholder="Technology"
              error={errors.industry?.message}
              {...register('industry')}
            />
            <Input
              label="Company Size"
              placeholder="51-200"
              error={errors.companySize?.message}
              {...register('companySize')}
            />
          </div>
        </div>

        {/* Location */}
        <div>
          <h4 className="text-sm font-semibold text-[var(--color-text)] mb-3">Location</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Country"
              placeholder="Morocco"
              error={errors.country?.message}
              {...register('country')}
            />
            <Input
              label="City"
              placeholder="Casablanca"
              error={errors.city?.message}
              {...register('city')}
            />
          </div>
        </div>

        {/* Links */}
        <div>
          <h4 className="text-sm font-semibold text-[var(--color-text)] mb-3">Links</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="LinkedIn URL"
              placeholder="https://linkedin.com/in/…"
              error={errors.linkedinUrl?.message}
              {...register('linkedinUrl')}
            />
            <Input
              label="Website"
              placeholder="https://example.com"
              error={errors.website?.message}
              {...register('website')}
            />
          </div>
        </div>

        {/* BANT Scoring */}
        <div>
          <h4 className="text-sm font-semibold text-[var(--color-text)] mb-3">BANT Scoring</h4>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { name: 'budgetConfirmed' as const, label: 'Budget' },
              { name: 'isDecisionMaker' as const, label: 'Authority' },
              { name: 'hasExpressedNeed' as const, label: 'Need' },
              { name: 'timelineWithin3Months' as const, label: 'Timeline' },
            ].map(({ name, label }) => (
              <Controller
                key={name}
                name={name}
                control={control}
                render={({ field }) => (
                  <label
                    className={`
                      flex items-center gap-2 rounded-lg border p-3 cursor-pointer transition-all duration-200
                      ${
                        field.value
                          ? 'border-[var(--color-primary)] bg-[hsl(var(--primary)/0.06)]'
                          : 'border-[var(--color-border)] hover:border-[var(--color-text-muted)]'
                      }
                    `}
                  >
                    <input
                      type="checkbox"
                      checked={!!field.value}
                      onChange={(e) => field.onChange(e.target.checked)}
                      className="sr-only"
                    />
                    <div
                      className={`w-4 h-4 rounded border-2 flex items-center justify-center transition-colors ${
                        field.value
                          ? 'bg-[var(--color-primary)] border-[var(--color-primary)]'
                          : 'border-[var(--color-border)]'
                      }`}
                    >
                      {field.value && (
                        <svg
                          className="w-3 h-3 text-white"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth={3}
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                        </svg>
                      )}
                    </div>
                    <span className="text-sm font-medium text-[var(--color-text)]">{label}</span>
                  </label>
                )}
              />
            ))}
          </div>
        </div>
      </form>
    </Dialog>
  );
}
