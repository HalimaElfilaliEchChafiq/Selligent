import type { Metadata } from 'next';
import { ComingSoonPage } from '@/components/shared/coming-soon';

export const metadata: Metadata = {
  title: 'Pricing',
  description: 'Simple, transparent pricing for teams of all sizes.',
};

export default function PricingPage() {
  return (
    <ComingSoonPage
      title="Pricing"
      description="We're finalising our plans and pricing. Selligent will offer a 14-day free trial with no credit card required."
    />
  );
}
