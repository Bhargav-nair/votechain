'use client';

import { CreateElectionWizard } from '@/components/admin/CreateElectionWizard';
import { AdminGuard } from '@/components/admin/AdminGuard';

export default function NewElectionPage() {
  return (
    <AdminGuard>
      <CreateElectionWizard />
    </AdminGuard>
  );
}
