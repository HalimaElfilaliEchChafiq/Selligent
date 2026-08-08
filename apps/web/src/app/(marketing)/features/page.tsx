import type { Metadata } from 'next';
import { ComingSoonPage } from '@/components/shared/coming-soon';

export const metadata: Metadata = {
  title: 'Features',
  description: 'Explore the powerful features of Selligent — AI-powered sales automation.',
};

export default function FeaturesPage() {
  return (
    <ComingSoonPage
      title="Features"
      description="We're preparing a detailed breakdown of every feature Selligent offers. Check back soon!"
    />
  );
}
