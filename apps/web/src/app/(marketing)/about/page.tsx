import type { Metadata } from 'next';
import { ComingSoonPage } from '@/components/shared/coming-soon';

export const metadata: Metadata = {
  title: 'About',
  description: 'Learn about the team and mission behind Selligent.',
};

export default function AboutPage() {
  return (
    <ComingSoonPage
      title="About Us"
      description="We're crafting our story. Stay tuned to learn about the team building the future of AI-powered sales."
    />
  );
}
