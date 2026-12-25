import { NextResponse, type NextRequest } from 'next/server';
import { siteTarget } from '@/lib/site';
import { appHost, sitesDomain } from '@/lib/site-environment';

// Clinic sites and our app share one server. A clinic's address only ever
// reaches the pages under app/site, and our own address never does.
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const target = siteTarget(
    request.headers.get('host') ?? '',
    pathname,
    sitesDomain,
    appHost,
  );
  const url = request.nextUrl.clone();
  if (!target) {
    if (!/^\/site(\/|$)/.test(pathname)) return NextResponse.next();
    url.pathname = '/not-found';
    return NextResponse.rewrite(url);
  }
  // The icon is in the page itself.
  if (pathname === '/favicon.ico')
    return new NextResponse(null, { status: 404 });
  url.pathname = target.path;
  // The not-found page gets no route parameters, so it reads this.
  const headers = new Headers(request.headers);
  headers.set('x-site-lang', target.lang);
  return NextResponse.rewrite(url, { request: { headers } });
}

export const config = { matcher: '/((?!_next/|__nextjs).*)' };
