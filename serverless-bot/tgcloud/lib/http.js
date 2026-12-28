// Shared by the web sources.

export const BROWSER_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
    + '(KHTML, like Gecko) Chrome/130.0 Safari/537.36',
  'Accept-Language': 'fa-IR,fa;q=0.9,en;q=0.8',
};

/** The platform docs don't mention URLSearchParams. */
export function withQuery(url, params) {
  const query = Object.entries(params).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
  return `${url}${url.includes('?') ? '&' : '?'}${query}`;
}

/** Throws for HTTP errors. The address is shown without its query, which may contain an API key. */
export function checkStatus(res, url) {
  if (res.status >= 400) throw new Error(`HTTP ${res.status} (${url.split('?')[0]})`);
}
