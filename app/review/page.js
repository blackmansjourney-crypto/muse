import { notFound } from 'next/navigation';
import Screens from './screens';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'MUSE · design review', robots: { index: false } };

// Sample data only, for checking screens on a preview deploy. Never served in production.
export default function Review({ searchParams }) {
  if (process.env.VERCEL_ENV === 'production') notFound();
  return <Screens />;
}
