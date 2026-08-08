import type { Metadata } from 'next';
import { ComingSoonPage } from '@/components/shared/coming-soon';

export const metadata: Metadata = {
  title: 'Security',
  description: 'How Selligent keeps your data safe and secure.',
};

export default function SecurityPage() {
  return (
    <ComingSoonPage
      title="Security"
      description="We're documenting our security practices. Selligent uses encryption, RBAC, and regular audits to protect your data."
    />
  );
}
