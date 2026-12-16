import type { Metadata } from 'next';
import KotaPointView from '@/components/kota/KotaPointView';

export const metadata: Metadata = { title: 'Kota Takip | Orion', robots: { index: false, follow: false } };

export default async function KotaPointPage({ params }: PageProps<'/k/[token]'>) {
  const { token } = await params;
  return <KotaPointView token={token} />;
}
