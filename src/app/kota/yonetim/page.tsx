import type { Metadata } from 'next';
import KotaAdminView from '@/components/kota/KotaAdminView';

export const metadata: Metadata = { title: 'Kota Yönetimi | Orion' };

export default function KotaAdminPage() {
  return <KotaAdminView />;
}
