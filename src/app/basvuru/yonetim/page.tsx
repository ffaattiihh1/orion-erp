import type { Metadata } from 'next';
import BasvuruAdminView from '@/components/basvuru/BasvuruAdminView';

export const metadata: Metadata = { title: 'Başvurular | Orion', robots: { index: false, follow: false } };

export default function BasvuruAdminPage() {
  return <BasvuruAdminView />;
}
