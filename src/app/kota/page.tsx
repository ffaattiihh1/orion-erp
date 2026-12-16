import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Orion Kota Takip' };

export default function KotaHome() {
  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <div className="max-w-sm text-center space-y-3">
        <h1 className="text-xl font-bold">Orion Kota Takip</h1>
        <p className="text-gray-600">
          Bu sayfa yalnızca size gönderilen kota linkiyle açılır. Linkiniz yoksa ya da çalışmıyorsa
          Orion Araştırma ile iletişime geçin.
        </p>
      </div>
    </main>
  );
}
