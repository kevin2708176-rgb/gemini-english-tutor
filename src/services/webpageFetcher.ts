export interface WebpageExtractResult {
  url: string;
  title: string;
  summary: string;
  hostname: string;
  fetchedLive: boolean;
}

export function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function getHostname(raw: string): string {
  try {
    return new URL(normalizeUrl(raw)).hostname.replace(/^www\./, '');
  } catch {
    return raw.trim();
  }
}

/**
 * Fetches readable text from a public webpage using Jina Reader (CORS-friendly).
 * Falls back gracefully if blocked or offline so the user can always paste a snippet.
 */
export async function fetchWebpageSummary(rawUrl: string): Promise<WebpageExtractResult> {
  const url = normalizeUrl(rawUrl);
  const hostname = getHostname(url);

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 9000);

  try {
    const readerUrl = `https://r.jina.ai/${url}`;
    const res = await fetch(readerUrl, {
      signal: controller.signal,
      headers: {
        Accept: 'text/plain',
      },
    });
    window.clearTimeout(timeout);

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const rawText = await res.text();

    // Parse Title line if present ("Title: ...")
    const titleMatch = rawText.match(/^Title:\s*(.+)$/m);
    const title = titleMatch?.[1]?.trim() || `${hostname} Article`;

    // Extract body after "Markdown Content:" if present
    const contentIdx = rawText.indexOf('Markdown Content:');
    let body = contentIdx >= 0 ? rawText.slice(contentIdx + 'Markdown Content:'.length) : rawText;

    // Clean up markdown links/images and excess whitespace for clean prompt injection
    body = body
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/#{1,6}\s*/g, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    const summary = body.slice(0, 1800) + (body.length > 1800 ? '...' : '');

    if (!summary) {
      throw new Error('Empty content');
    }

    return {
      url,
      title,
      summary,
      hostname,
      fetchedLive: true,
    };
  } catch {
    window.clearTimeout(timeout);
    return {
      url,
      title: `${hostname} 网页内容`,
      summary: '',
      hostname,
      fetchedLive: false,
    };
  }
}
