import { siteOrigin } from '@/lib/site-environment';

// Pages say for themselves whether search engines may list them.
export async function GET(
  request: Request,
  { params }: { params: Promise<{ host: string }> },
) {
  const { host } = await params;
  const origin = siteOrigin(request.headers.get('host') ?? host);
  return new Response(
    `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`,
  );
}
