/**
 * Pages fallback for the Tracker's browser routes (for example /hrt/settings
 * and /hrt/share). Static files are excluded from Functions by _routes.json.
 */
export async function onRequest({ request, env }) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return env.ASSETS.fetch(request);
  }

  const indexUrl = new URL('/hrt/', request.url);
  const response = await env.ASSETS.fetch(new Request(indexUrl, request));
  if (new URL(request.url).pathname.startsWith('/hrt/share')) {
    const headers = new Headers(response.headers);
    headers.set('Referrer-Policy', 'no-referrer');
    headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  }
  return response;
}
