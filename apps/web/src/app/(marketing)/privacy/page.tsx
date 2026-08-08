import type { Metadata } from 'next';
import { ComingSoonPage } from '@/components/shared/coming-soon';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: 'How Selligent collects, uses, and protects your data.',
};

export default function PrivacyPage() {
  return (
    <ComingSoonPage
      title="Privacy Policy"
      description="Our privacy policy is being prepared. We take your data protection seriously."
    />
  );
}
