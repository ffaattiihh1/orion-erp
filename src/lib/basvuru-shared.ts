// basvuru.orionarastirma.com saha ekibi başvuru formu: alanlar hem formda hem sunucu doğrulamasında kullanılır.

export type FieldKind = 'text' | 'email' | 'tel' | 'date' | 'radio' | 'checkbox' | 'textarea' | 'consent';

export interface Field {
  key: string;
  label: string;
  kind: FieldKind;
  required?: boolean;
  help?: string;
  options?: string[];
  other?: boolean;          // radio: "Diğer" + metin
  pattern?: RegExp;
  patternMsg?: string;
  placeholder?: string;
  max?: number;
}

export interface Section {
  title: string;
  intro?: string;
  fields: Field[];
}

export const KVKK_TEXT = [
  'Orion Araştırma olarak, bu formda paylaştığınız kimlik, iletişim, eğitim, dil, deneyim ve müsaitlik bilgilerinizi; başvurunuzu değerlendirmek, sizinle iletişime geçmek, saha ekibini planlamak ve araştırma kalite standartlarının (ISO 20252) gerektirdiği anketör kayıtlarını tutmak amacıyla işliyoruz.',
  'Verileriniz, 6698 sayılı Kişisel Verilerin Korunması Kanunu ve KKTC 89/2007 sayılı Kişisel Verilerin Korunması Yasası kapsamında, iş ilişkisi kurulması için gerekli olması ve meşru menfaat hukuki sebeplerine dayanılarak işlenir. Bilgileriniz yalnızca Orion Araştırma yetkilileri tarafından görülür, yalnızca ilgili araştırma projesinin yürütülmesi için gerekli olduğu ölçüde iş ortaklarımızla paylaşılabilir ve başvuru tarihinden itibaren en fazla 2 yıl saklandıktan sonra silinir.',
  'Verilerinize erişme, düzeltilmesini veya silinmesini isteme haklarınızı info@orionarastirma.com adresine yazarak kullanabilirsiniz.',
];

export const SECTIONS: Section[] = [
  {
    title: 'Kişisel bilgiler',
    fields: [
      { key: 'adSoyad', label: 'Ad Soyad', kind: 'text', required: true, max: 80 },
      { key: 'kimlikNo', label: 'T.C. Kimlik No', kind: 'text', required: true, help: 'Yabancı uyruklu başvuranlar pasaport numarasını yazabilir.',
        pattern: /^([0-9]{11}|[A-Za-z0-9]{6,12})$/, patternMsg: '11 haneli T.C. Kimlik No ya da pasaport numaranızı yazın.', max: 12 },
      { key: 'dogumTarihi', label: 'Doğum tarihi', kind: 'date', required: true },
      { key: 'cinsiyet', label: 'Cinsiyet', kind: 'radio', required: true, options: ['Kadın', 'Erkek'] },
      { key: 'uyruk', label: 'Uyruk', kind: 'radio', required: true, options: ['T.C.', 'KKTC', 'T.C. ve KKTC'], other: true },
      { key: 'telefon', label: 'Cep telefonu (WhatsApp)', kind: 'tel', required: true, placeholder: '0548 123 45 67',
        pattern: /^[+0-9 ()-]{10,18}$/, patternMsg: 'Geçerli bir telefon numarası yazın.', max: 18 },
      { key: 'eposta', label: 'E-posta adresi', kind: 'email', required: true,
        pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, patternMsg: 'Geçerli bir e-posta adresi yazın.', max: 100 },
      { key: 'sehir', label: "KKTC'de yaşadığınız şehir", kind: 'radio', required: true,
        options: ['Lefkoşa', 'Girne', 'Gazimağusa', 'Güzelyurt', 'İskele', 'Lefke'], other: true },
      { key: 'mahalle', label: 'Yaşadığınız köy / mahalle', kind: 'text', required: true, max: 80 },
    ],
  },
  {
    title: 'Durum ve müsaitlik',
    fields: [
      { key: 'durum', label: 'Şu anki durumunuz', kind: 'radio', required: true,
        options: ['Üniversite öğrencisi', 'Çalışıyorum', 'Çalışmıyorum'], other: true },
      { key: 'okul', label: 'Öğrenciyseniz okulunuz, bölümünüz ve sınıfınız', kind: 'text', placeholder: 'Örnek: DAÜ, İşletme, 3. sınıf', max: 120 },
      { key: 'calismaSekli', label: 'Nasıl çalışmak istersiniz?', kind: 'radio', required: true,
        options: ['Tam zamanlı (her gün tam gün)', 'Yarı zamanlı (okul / iş sonrası, hafta sonu)'] },
      { key: 'gunler', label: 'Hangi günler çalışabilirsiniz?', kind: 'checkbox', required: true,
        options: ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'] },
      { key: 'saatler', label: 'Günün hangi saatlerinde çalışabilirsiniz?', kind: 'checkbox', required: true,
        options: ['Sabah (09:00-12:00)', 'Öğleden sonra (12:00-17:00)', 'Akşam (17:00-20:00)'] },
      { key: 'ocak', label: "Ocak ayının tamamında KKTC'de olup sahada çalışabilir misiniz?", kind: 'radio', required: true,
        help: 'Saha çalışması Ocak ayı sonuna kadar sürecek.',
        options: ['Evet, Ocak ayının tamamında çalışabilirim', 'Hayır, Ocak ayında bir süre burada olmayacağım'] },
      { key: 'egitim', label: "Aralık sonunda Girne'de yapılacak yüz yüze proje eğitimine katılabilir misiniz?", kind: 'radio', required: true,
        help: 'Eğitime katılım zorunludur. Gün ve saat ayrıca bildirilecek.', options: ['Evet', 'Hayır', 'Gün ve saate bağlı'] },
    ],
  },
  {
    title: 'Dil ve ekipman',
    fields: [
      { key: 'turkce', label: 'Türkçe seviyeniz', kind: 'radio', required: true, options: ['Anadil', 'Çok iyi', 'İyi', 'Orta'] },
      { key: 'ingilizce', label: 'İngilizce seviyeniz', kind: 'radio', required: true, help: 'Projede İngilizce yapılacak anketler de olacak.',
        options: ['Anadil', 'Çok iyi (rahat konuşurum)', 'İyi', 'Orta', 'Başlangıç', 'Bilmiyorum'] },
      { key: 'digerDil', label: 'Konuştuğunuz diğer yabancı diller ve seviyesi', kind: 'text', placeholder: 'Örnek: Rusça - iyi, Arapça - orta', max: 120 },
      { key: 'cihaz', label: 'Anketler tablet / telefon ile yapılır. Hangisine sahipsiniz?', kind: 'radio', required: true,
        options: ['Android telefonum var', 'Android tabletim var', 'iPhone kullanıyorum (tablet desteği gerekir)', 'Hiçbiri (tablet desteği gerekir)'] },
      { key: 'ehliyet', label: 'Ehliyet ve araç durumunuz', kind: 'radio', required: true,
        options: ['Ehliyetim ve aracım var', 'Sadece ehliyetim var', 'Ehliyetim yok'] },
    ],
  },
  {
    title: 'Deneyim',
    fields: [
      { key: 'anketorluk', label: 'Daha önce anketörlük yaptınız mı?', kind: 'radio', required: true,
        help: 'Deneyim şart değildir, proje öncesinde eğitim verilir.', options: ['Evet', 'Hayır'] },
      { key: 'anketorlukDetay', label: 'Evet ise hangi firma ya da projelerde, ne kadar süre çalıştınız?', kind: 'textarea', max: 600 },
      { key: 'yuzYuzeIs', label: 'Satış, mağaza, çağrı merkezi gibi insanlarla iletişim gerektiren bir işte çalıştınız mı? Kısaca yazınız.', kind: 'textarea', max: 600 },
      { key: 'arkadaslar', label: 'Birlikte çalışmak istediğiniz / birlikte başvurduğunuz arkadaşlarınız var mı? Varsa ad soyadlarını yazın.', kind: 'text',
        help: 'Arkadaşlarınızın da bu formu ayrı ayrı doldurması gerekir.', max: 200 },
      { key: 'kaynak', label: 'Bu ilanı nereden duydunuz?', kind: 'radio', required: true,
        options: ['Instagram', 'KıbrısCV', 'İş Kıbrıs', 'Facebook', 'WhatsApp / Telegram grubu', 'Arkadaş tavsiyesi'], other: true },
    ],
  },
  {
    title: 'Bilgilendirme ve onaylar',
    fields: [
      { key: 'kvkk', label: 'Kişisel verilerin korunması hakkındaki aydınlatma metnini okudum ve anladım.', kind: 'consent', required: true },
      { key: 'saklama', label: 'Bilgilerimin ileride açılacak diğer saha projeleri için de saklanmasına ve bu projeler için benimle iletişime geçilmesine',
        kind: 'radio', required: true, options: ['Onay veriyorum', 'Onay vermiyorum'] },
      { key: 'gizlilik', label: 'Çalışma süresince ve sonrasında; proje, müşteri, anket içeriği ve katılımcılara ait hiçbir bilgiyi üçüncü kişilerle paylaşmayacağımı taahhüt ederim.', kind: 'consent', required: true },
      { key: 'etik', label: 'Anketleri yalnızca gerçek katılımcılarla, eksiksiz ve dürüst şekilde yapacağımı; yaptığım anketlerin bir kısmının katılımcılar telefonla aranarak kontrol edileceğini ve kurallara aykırı anketlerin iptal edileceğini biliyorum.', kind: 'consent', required: true },
      { key: 'beyan', label: 'Bu formda verdiğim bilgilerin doğru olduğunu beyan ederim.', kind: 'consent', required: true },
    ],
  },
];

export const ALL_FIELDS: Field[] = SECTIONS.flatMap(s => s.fields);

export type Answers = Record<string, string | string[]>;

export const OTHER = 'Diğer';

/** Bir bölümün (ya da tümünün) hatalarını döner: { alan: mesaj }. */
export function validateFields(fields: Field[], a: Answers): Record<string, string> {
  const err: Record<string, string> = {};
  for (const f of fields) {
    const v = a[f.key];
    if (f.kind === 'checkbox') {
      const arr = Array.isArray(v) ? v : [];
      if (arr.some(x => !f.options!.includes(x))) err[f.key] = 'Geçersiz seçim';
      else if (f.required && arr.length === 0) err[f.key] = 'En az birini seçin';
      continue;
    }
    const s = typeof v === 'string' ? v.trim() : '';
    if (f.kind === 'consent') {
      if (f.required && s !== 'evet') err[f.key] = 'Devam etmek için onaylamanız gerekir';
      continue;
    }
    if (!s) { if (f.required) err[f.key] = 'Bu alan zorunlu'; continue; }
    if (f.max && s.length > f.max) { err[f.key] = `En fazla ${f.max} karakter`; continue; }
    if (f.kind === 'radio') {
      const ok = f.options!.includes(s) || (f.other && s.startsWith(OTHER + ': ') && s.length > OTHER.length + 2 && s.length <= 100);
      if (!ok) err[f.key] = f.other && s.startsWith(OTHER) ? 'Lütfen açıklayın' : 'Bir seçenek seçin';
      continue;
    }
    if (f.kind === 'date') {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
      const y = m ? +m[1] : 0;
      if (!m || y < 1940 || y > new Date().getFullYear() - 15) err[f.key] = 'Geçerli bir doğum tarihi girin';
      continue;
    }
    if (f.kind === 'textarea' && s.length > 600) { err[f.key] = 'Çok uzun'; continue; }
    if (f.pattern && !f.pattern.test(s)) err[f.key] = f.patternMsg || 'Geçersiz değer';
  }
  return err;
}

/** Sunucuya gidecek temiz cevaplar (yalnızca bilinen alanlar). */
export function cleanAnswers(a: Answers): Answers {
  const out: Answers = {};
  for (const f of ALL_FIELDS) {
    const v = a[f.key];
    if (f.kind === 'checkbox') out[f.key] = Array.isArray(v) ? v.filter(x => typeof x === 'string') : [];
    else out[f.key] = typeof v === 'string' ? v.trim() : '';
  }
  return out;
}

export const STATUSES = ['Yeni', 'Arandı', 'Uygun', 'Yedek', 'Elendi'] as const;
export type Status = (typeof STATUSES)[number];

export interface Application {
  id: string;
  createdAt: string;
  status: Status;
  note: string;
  answers: Answers;
}
