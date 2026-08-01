import type { Metadata } from 'next';
import Link from 'next/link';
import { Zap, ArrowRight, CheckCircle } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Selligent — AI Sales Agent for Modern Sales Teams',
  description:
    'Automate prospect engagement, manage your pipeline, and close more deals with Selligent — the multi-tenant AI Sales Agent SaaS.',
};

const FEATURES = [
  'AI-powered prospect engagement',
  'Automated follow-ups & reminders',
  'Real-time pipeline management',
  'Smart quote generation',
  'Multi-channel conversations',
  'Deep analytics & insights',
];

export default function MarketingLandingPage() {
  return (
    <>
      {/* Hero */}
      <section className="relative flex flex-col items-center text-center px-6 py-24 lg:py-32 overflow-hidden">
        {/* Background glow */}
        <div
          className="absolute inset-0 pointer-events-none"
          aria-hidden="true"
          style={{
            background:
              'radial-gradient(ellipse 80% 50% at 50% -20%, hsl(258 90% 66% / 0.18) 0%, transparent 60%)',
          }}
        />

        <div
          className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border text-sm font-medium mb-8"
          style={{
            background: 'hsl(258 90% 66% / 0.08)',
            borderColor: 'hsl(258 90% 66% / 0.3)',
            color: 'var(--color-primary)',
          }}
        >
          <Zap className="w-3.5 h-3.5" aria-hidden="true" />
          Introducing Selligent v1.0
        </div>

        <h1
          className="max-w-4xl text-5xl lg:text-7xl font-extrabold tracking-tight leading-tight"
          style={{ color: 'var(--color-text)' }}
        >
          The AI Sales Agent that{' '}
          <span style={{ color: 'var(--color-primary)' }}>closes deals</span> while you sleep
        </h1>

        <p
          className="mt-6 max-w-2xl text-lg lg:text-xl leading-relaxed"
          style={{ color: 'var(--color-text-muted)' }}
        >
          Selligent automates prospect engagement, follow-ups, and pipeline management — so your
          team can focus on what matters most: relationships.
        </p>

        <div className="mt-10 flex flex-col sm:flex-row items-center gap-4">
          <Link
            href="/register"
            id="hero-cta-primary"
            className="inline-flex items-center gap-2 px-8 py-4 rounded-xl text-base font-semibold text-white shadow-lg transition-all hover:shadow-xl hover:-translate-y-0.5 active:scale-[0.98]"
            style={{ background: 'linear-gradient(135deg, hsl(258 90% 66%), hsl(258 90% 50%))' }}
          >
            Start for free
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
          <Link
            href="#features"
            id="hero-cta-secondary"
            className="inline-flex items-center gap-2 px-8 py-4 rounded-xl text-base font-semibold border transition-all hover:shadow-md"
            style={{
              borderColor: 'var(--color-border)',
              color: 'var(--color-text)',
              background: 'var(--color-surface)',
            }}
          >
            See how it works
          </Link>
        </div>

        <p className="mt-4 text-sm" style={{ color: 'var(--color-text-muted)' }}>
          14-day free trial · No credit card · Cancel anytime
        </p>
      </section>

      {/* Features */}
      <section id="features" className="py-24 px-6 lg:px-12" aria-label="Features">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl lg:text-4xl font-bold" style={{ color: 'var(--color-text)' }}>
              Everything your sales team needs
            </h2>
            <p
              className="mt-4 text-lg max-w-2xl mx-auto"
              style={{ color: 'var(--color-text-muted)' }}
            >
              Selligent combines AI intelligence with powerful sales tools in one platform.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURES.map((feature) => (
              <div
                key={feature}
                className="flex items-start gap-3 p-6 rounded-2xl border transition-all hover:shadow-md"
                style={{
                  background: 'var(--color-surface)',
                  borderColor: 'var(--color-border)',
                }}
              >
                <CheckCircle
                  className="w-5 h-5 mt-0.5 shrink-0"
                  style={{ color: 'var(--color-success)' }}
                  aria-hidden="true"
                />
                <span className="text-sm font-medium" style={{ color: 'var(--color-text)' }}>
                  {feature}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Banner */}
      <section className="py-20 px-6">
        <div
          className="max-w-4xl mx-auto rounded-3xl p-12 text-center text-white"
          style={{
            background: 'linear-gradient(135deg, hsl(258 90% 50%), hsl(258 90% 35%))',
          }}
        >
          <h2 className="text-3xl lg:text-4xl font-bold">Ready to supercharge your sales?</h2>
          <p className="mt-4 text-lg opacity-80">
            Join hundreds of teams using Selligent to close more deals.
          </p>
          <Link
            href="/register"
            id="bottom-cta"
            className="inline-flex items-center gap-2 mt-8 px-8 py-4 rounded-xl bg-white font-semibold text-base transition-all hover:shadow-lg hover:-translate-y-0.5"
            style={{ color: 'hsl(258 90% 50%)' }}
          >
            Get started — it&apos;s free
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      </section>
    </>
  );
}
