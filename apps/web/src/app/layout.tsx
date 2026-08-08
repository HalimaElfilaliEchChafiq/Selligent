import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { QueryProvider } from '@/providers/query-provider';
import { AuthProvider } from '@/providers/auth-provider';
import { TenantProvider } from '@/providers/tenant-provider';
import { ThemeProvider } from '@/providers/theme-provider';
import { WebSocketProvider } from '@/providers/websocket-provider';
import { ToastProvider } from '@/components/ui/toast';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'Selligent — AI Sales Agent',
    template: '%s | Selligent',
  },
  description:
    'Selligent is a multi-tenant AI Sales Agent SaaS platform that automates prospect engagement, pipeline management, and deal closing.',
  keywords: ['AI sales agent', 'sales automation', 'CRM', 'pipeline management', 'SaaS'],
  authors: [{ name: 'Selligent Team' }],
  creator: 'Selligent',
  openGraph: {
    type: 'website',
    locale: 'en_US',
    siteName: 'Selligent',
    title: 'Selligent — AI Sales Agent',
    description: 'Automate your sales pipeline with AI-powered agents.',
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={inter.variable}
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
      <body>
        <QueryProvider>
          <AuthProvider>
            <TenantProvider>
              <ThemeProvider defaultTheme="system">
                <WebSocketProvider>
                  <ToastProvider>{children}</ToastProvider>
                </WebSocketProvider>
              </ThemeProvider>
            </TenantProvider>
          </AuthProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
