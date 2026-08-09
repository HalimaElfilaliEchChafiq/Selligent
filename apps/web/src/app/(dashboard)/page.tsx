import { redirect } from 'next/navigation';

/**
 * Root dashboard route — redirects to the overview dashboard.
 */
export default function RootPage() {
  redirect('/dashboard');
}
