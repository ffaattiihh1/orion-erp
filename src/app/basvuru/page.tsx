import type { Metadata } from 'next';
import { Inter, Space_Grotesk } from 'next/font/google';
import BasvuruForm from '@/components/basvuru/BasvuruForm';

const inter = Inter({ subsets: ['latin', 'latin-ext'], variable: '--font-inter' });
const grotesk = Space_Grotesk({ subsets: ['latin', 'latin-ext'], variable: '--font-grotesk' });

export const metadata: Metadata = {
  title: 'Saha Ekibi Başvuru Formu | Orion Araştırma',
  description: 'Orion Araştırma KKTC saha ekibi (anketör) başvuru formu.',
  robots: { index: false, follow: false },
  openGraph: {
    title: 'Saha Ekibi Başvuru Formu | Orion Araştırma',
    description: 'KKTC genelinde tüketici araştırması projemiz için anketör arıyoruz.',
    images: ['/orion-logo-white.png'],
  },
};

export default function BasvuruPage() {
  return (
    <div className={`${inter.variable} ${grotesk.variable}`}>
      <BasvuruForm />
    </div>
  );
}
