import Link from 'next/link';
import { ArrowLeft, Clock } from 'lucide-react';

interface ComingSoonPageProps {
  title: string;
  description: string;
}

/**
 * Reusable "Coming Soon" page component for unbuilt marketing routes.
 * Shows a styled placeholder instead of a hard 404.
 */
export function ComingSoonPage({ title, description }: ComingSoonPageProps) {
  return (
    <section className="flex flex-col items-center justify-center text-center px-6 py-32 lg:py-40">
      {/* Animated clock icon */}
      <div
        className="w-16 h-16 rounded-2xl flex items-center justify-center mb-6"
        style={{
          background: 'hsl(258 90% 66% / 0.1)',
          color: 'var(--color-primary)',
        }}
      >
        <Clock className="w-8 h-8 animate-pulse" />
      </div>

      <h1 className="text-3xl lg:text-4xl font-bold mb-3" style={{ color: 'var(--color-text)' }}>
        {title}
      </h1>

      <p
        className="max-w-md text-base leading-relaxed mb-8"
        style={{ color: 'var(--color-text-muted)' }}
      >
        {description}
      </p>

      <Link
        href="/"
        className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold transition-all hover:shadow-md hover:-translate-y-0.5 active:scale-[0.98]"
        style={{
          background: 'var(--color-primary)',
          color: '#fff',
        }}
      >
        <ArrowLeft className="w-4 h-4" />
        Back to home
      </Link>
    </section>
  );
}
