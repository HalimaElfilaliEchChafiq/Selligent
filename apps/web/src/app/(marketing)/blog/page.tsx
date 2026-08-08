import type { Metadata } from 'next';
import { ComingSoonPage } from '@/components/shared/coming-soon';

export const metadata: Metadata = {
  title: 'Blog',
  description: 'Insights, tutorials, and updates from the Selligent team.',
};

export default function BlogPage() {
  return (
    <ComingSoonPage
      title="Blog"
      description="Our blog is on the way — expect sales tips, AI insights, and product updates."
    />
  );
}
