'use client';

import { RotateCcw, TriangleAlert } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';
import { Button } from '@/components/ui/Button';

export default function AppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <EmptyState
      tone="error"
      icon={<TriangleAlert className="h-6 w-6" aria-hidden="true" />}
      title="Something went wrong"
      description="An unexpected error interrupted this page. Try loading it again."
      action={
        <Button onClick={reset} leftIcon={<RotateCcw className="h-5 w-5" aria-hidden="true" />}>
          Try again
        </Button>
      }
    />
  );
}
