import { OwnerHome } from '@/components/home/owner-home';
import { ParentHome } from '@/components/home/parent-home';
import { StudentHome } from '@/components/home/student-home';
import { useApp } from '@/lib/app-state';

export default function Home() {
  const { mode } = useApp();
  if (mode === 'owner') return <OwnerHome />;
  if (mode === 'parent') return <ParentHome />;
  return <StudentHome />;
}
