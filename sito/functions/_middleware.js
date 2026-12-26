// Il sito vetrina in inglese per tutti, in italiano per chi lo apre
// dall'Italia (founder, 02/12/2026). The EN/IT switch in the footer asks for
// /?lingua=xx: the choice is kept in a cookie and wins over the country.
const LANGS = ['en', 'it'];
const COOKIE = 'us_lingua';
// The pages in two languages: the address people share, and its Italian file.
const ITALIAN = { '/': '/it', '/iphone': '/iphone-it' };

export function pickLanguage(request) {
  const cookie = request.headers.get('Cookie') || '';
  const kept = cookie.match(/(?:^|;\s*)us_lingua=(en|it)(?:;|$)/);
  if (kept) return kept[1];
  const country = request.cf && request.cf.country;
  return country === 'IT' ? 'it' : 'en';
}

export async function onRequest(context) {
  const { request, next, env } = context;
  const url = new URL(request.url);
  const italian = Object.hasOwn(ITALIAN, url.pathname) ? ITALIAN[url.pathname] : '';
  if (!italian || (request.method !== 'GET' && request.method !== 'HEAD')) return next();

  const asked = url.searchParams.get('lingua');
  if (LANGS.includes(asked)) {
    return new Response(null, {
      status: 302,
      headers: {
        Location: url.pathname,
        'Set-Cookie': `${COOKIE}=${asked}; Path=/; Max-Age=31536000; SameSite=Lax; Secure`,
        'Cache-Control': 'no-store',
      },
    });
  }

  const lang = pickLanguage(request);
  const page = lang === 'it' ? await env.ASSETS.fetch(new URL(italian, url)) : await next();
  const response = new Response(page.body, page);
  response.headers.set('Content-Language', lang);
  response.headers.set('Vary', 'Cookie');
  response.headers.set('Cache-Control', 'private, no-cache');
  return response;
}
