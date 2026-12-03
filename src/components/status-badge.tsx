import { Badge } from '@/components/ui';
import { STATUS_LABEL, STATUS_TONE } from '@/lib/attendance';
import type { AttendanceStatus, JoinStatus } from '@/lib/types';

export function StatusBadge({ status }: { status: JoinStatus }) {
  if (status === 'approved') return <Badge tone="success" label="Active" />;
  if (status === 'pending') return <Badge tone="warning" label="Waiting for approval" />;
  return <Badge tone="danger" label="Not approved" />;
}

export function AttendanceBadge({ status }: { status: AttendanceStatus | null | undefined }) {
  if (!status) return <Badge label="Not checked in" />;
  return <Badge tone={STATUS_TONE[status]} label={STATUS_LABEL[status]} />;
}
