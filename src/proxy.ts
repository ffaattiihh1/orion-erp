import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// kota.orionarastirma.com yalnızca SPV kota linklerini (/k/...) ve gizli anahtarlı yönetimi (/yonetim) açar; ERP ekranları ve
// API'leri bu alan adından erişilemez. Diğer alan adlarında hiçbir şey değişmez.
export function proxy(request: NextRequest) {
  const host = (request.headers.get('x-forwarded-host') || request.headers.get('host') || '').toLowerCase();
  if (host.startsWith('basvuru.')) return basvuruHost(request);
  if (!host.startsWith('kota.')) return NextResponse.next();

  const { pathname } = request.nextUrl;
  if (pathname.startsWith('/k/') || pathname.startsWith('/api/kota/')) return NextResponse.next();
  if (pathname === '/yonetim') {
    const url = request.nextUrl.clone();
    url.pathname = '/kota/yonetim';
    return NextResponse.rewrite(url);
  }
  if (pathname.startsWith('/api/')) {
    return NextResponse.json({ success: false, error: 'Bulunamadı' }, { status: 404 });
  }
  const url = request.nextUrl.clone();
  url.pathname = '/kota';
  url.search = '';
  return NextResponse.rewrite(url);
}

// basvuru.orionarastirma.com: ana sayfa = saha ekibi başvuru formu, /yonetim = gizli anahtarlı başvuru listesi.
function basvuruHost(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname.startsWith('/api/basvuru') || pathname === '/orion-logo-white.png') return NextResponse.next();
  if (pathname.startsWith('/api/')) {
    return NextResponse.json({ success: false, error: 'Bulunamadı' }, { status: 404 });
  }
  const url = request.nextUrl.clone();
  url.pathname = pathname === '/yonetim' ? '/basvuru/yonetim' : '/basvuru';
  if (pathname !== '/yonetim') url.search = '';
  return NextResponse.rewrite(url);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icon-192.svg|icon-512.svg|robots.txt).*)'],
};
