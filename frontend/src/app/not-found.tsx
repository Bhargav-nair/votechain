import Link from 'next/link';
import { Compass } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';

export default function NotFound() {
  return (
    <EmptyState
      icon={<Compass className="h-6 w-6" aria-hidden="true" />}
      title="Page not found"
      description="The page does not exist or has moved."
      action={
        <Link
          href="/"
          className="inline-flex h-10 items-center justify-center rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white shadow-sm hover:bg-indigo-700"
        >
          Back to elections
        </Link>
      }
    />
  );
}
