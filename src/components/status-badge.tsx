import { Badge } from '@/components/ui';
import type { JoinStatus } from '@/lib/types';

export function StatusBadge({ status }: { status: JoinStatus }) {
  if (status === 'approved') return <Badge tone="success" label="Active" />;
  if (status === 'pending') return <Badge tone="warning" label="Waiting for approval" />;
  return <Badge tone="danger" label="Not approved" />;
}
