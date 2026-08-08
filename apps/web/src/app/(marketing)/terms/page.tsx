import type { Metadata } from 'next';
import { ComingSoonPage } from '@/components/shared/coming-soon';

export const metadata: Metadata = {
  title: 'Terms of Service',
  description: 'Terms and conditions for using the Selligent platform.',
};

export default function TermsPage() {
  return (
    <ComingSoonPage
      title="Terms of Service"
      description="Our terms of service are being finalised. Check back before launch."
    />
  );
}
