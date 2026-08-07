/**
 * Web parser — fetches a URL and extracts its main text content using cheerio.
 *
 * Removes noise elements (scripts, styles, navs, ads) and extracts the
 * page title + body text. Returns page title as first line for context.
 */
import * as cheerio from 'cheerio';

/** Elements to strip before extracting text */
const NOISE_SELECTORS = [
  'script',
  'style',
  'noscript',
  'nav',
  'header',
  'footer',
  'aside',
  'form',
  'button',
  'svg',
  'img',
  '[aria-hidden="true"]',
  '.cookie-banner',
  '.advertisement',
  '#cookie-notice',
].join(', ');

/**
 * Parse an already-fetched HTML string (from URL or file).
 * @param html Raw HTML string
 * @param sourceUrl Used for context in the returned text
 */
export async function parseHtml(
  html: string,
  sourceUrl?: string,
): Promise<string> {
  const $ = cheerio.load(html);

  // Remove noise elements
  $(NOISE_SELECTORS).remove();

  // Extract title
  const title =
    $('title').first().text().trim() ||
    $('h1').first().text().trim() ||
    sourceUrl ||
    'Untitled';

  // Extract text from meaningful content areas
  const contentSelectors = [
    'article',
    'main',
    '[role="main"]',
    '.content',
    '#content',
    'body',
  ];

  let bodyText = '';
  for (const selector of contentSelectors) {
    const el = $(selector).first();
    if (el.length) {
      bodyText = el.text();
      break;
    }
  }

  // Normalize whitespace
  const cleaned = bodyText
    .replace(/\t/g, ' ')
    .replace(/ {2,}/g, ' ')
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return `${title}\n\n${cleaned}`;
}

/**
 * Fetch a URL and parse its HTML content.
 * Uses the built-in fetch API (Node 18+).
 */
export async function parseUrl(url: string): Promise<string> {
  const response = await fetch(url, {
    headers: {
      'User-Agent': 'Selligent-KnowledgeBase-Bot/1.0',
      Accept: 'text/html,application/xhtml+xml',
    },
    signal: AbortSignal.timeout(30_000),
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch URL ${url}: HTTP ${response.status}`);
  }

  const html = await response.text();
  return parseHtml(html, url);
}
