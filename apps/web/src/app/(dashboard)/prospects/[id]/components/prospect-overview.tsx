'use client';

import {
  Mail,
  Phone,
  Globe,
  Link2,
  Building,
  Briefcase,
  Factory,
  Users,
  DollarSign,
  MapPin,
  Tag,
  CheckCircle,
  XCircle,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { Prospect } from '../../types';

interface ProspectOverviewProps {
  prospect: Prospect;
}

function InfoRow({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Mail;
  label: string;
  value: string | null | undefined;
}) {
  if (!value) return null;
  return (
    <div className="flex items-start gap-3 py-2">
      <Icon className="w-4 h-4 mt-0.5 text-[var(--color-text-muted)] shrink-0" />
      <div className="min-w-0">
        <p className="text-xs text-[var(--color-text-muted)]">{label}</p>
        <p className="text-sm text-[var(--color-text)] break-all">{value}</p>
      </div>
    </div>
  );
}

function BantIndicator({ label, value }: { label: string; value: boolean }) {
  return (
    <div
      className={`
        flex items-center gap-2 rounded-lg border p-3 transition-colors
        ${
          value
            ? 'border-[hsl(var(--success)/0.3)] bg-[hsl(var(--success)/0.06)]'
            : 'border-[var(--color-border)] bg-[var(--color-surface)]'
        }
      `}
    >
      {value ? (
        <CheckCircle className="w-4 h-4 text-[var(--color-success)]" />
      ) : (
        <XCircle className="w-4 h-4 text-[var(--color-text-muted)]" />
      )}
      <span className="text-sm font-medium text-[var(--color-text)]">{label}</span>
    </div>
  );
}

export function ProspectOverview({ prospect }: ProspectOverviewProps) {
  const metadata = prospect.metadata as Record<string, unknown> & {
    bant?: {
      budgetConfirmed?: boolean;
      isDecisionMaker?: boolean;
      hasExpressedNeed?: boolean;
      timelineWithin3Months?: boolean;
    };
    tags?: string[];
  };

  const bant = metadata?.bant ?? {};
  const tags = metadata?.tags ?? [];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Contact Details */}
        <Card>
          <CardHeader>
            <CardTitle>Contact Information</CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-[var(--color-border)]">
            <InfoRow icon={Mail} label="Email" value={prospect.email} />
            <InfoRow icon={Phone} label="Phone" value={prospect.phone} />
            <InfoRow icon={Link2} label="LinkedIn" value={prospect.linkedinUrl} />
            <InfoRow icon={Globe} label="Website" value={prospect.website} />
            <InfoRow
              icon={MapPin}
              label="Location"
              value={[prospect.city, prospect.country].filter(Boolean).join(', ') || null}
            />
            {!prospect.email && !prospect.phone && !prospect.linkedinUrl && !prospect.website && (
              <p className="text-sm text-[var(--color-text-muted)] py-4">
                No contact information available.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Company Details */}
        <Card>
          <CardHeader>
            <CardTitle>Company Details</CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-[var(--color-border)]">
            <InfoRow icon={Building} label="Company" value={prospect.company} />
            <InfoRow icon={Briefcase} label="Job Title" value={prospect.jobTitle} />
            <InfoRow icon={Factory} label="Industry" value={prospect.industry} />
            <InfoRow icon={Users} label="Company Size" value={prospect.companySize} />
            <InfoRow
              icon={DollarSign}
              label="Annual Revenue"
              value={
                prospect.annualRevenue
                  ? new Intl.NumberFormat('en-US', {
                      style: 'currency',
                      currency: 'USD',
                      notation: 'compact',
                    }).format(prospect.annualRevenue)
                  : null
              }
            />
            {!prospect.company && !prospect.jobTitle && !prospect.industry && (
              <p className="text-sm text-[var(--color-text-muted)] py-4">
                No company details available.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* BANT Scoring */}
      <Card>
        <CardHeader>
          <CardTitle>BANT Qualification</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <BantIndicator label="Budget" value={!!bant.budgetConfirmed} />
            <BantIndicator label="Authority" value={!!bant.isDecisionMaker} />
            <BantIndicator label="Need" value={!!bant.hasExpressedNeed} />
            <BantIndicator label="Timeline" value={!!bant.timelineWithin3Months} />
          </div>
        </CardContent>
      </Card>

      {/* Tags */}
      {tags.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Tags</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2 flex-wrap">
              {tags.map((tag: string) => (
                <Badge key={tag} variant="default">
                  <Tag className="w-3 h-3" />
                  {tag}
                </Badge>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
