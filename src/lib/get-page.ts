import { appVersion, sourceCode } from '@/lib/about-app';

/** Longer than any page with a recipe on it. */
const longest = 10_000_000;

/** Fetches a web page as text, and says who's asking. When that fails, `problem` says why and what to do. */
export async function getPage(address: string): Promise<{ text: string } | { problem: string }> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 20_000);
  try {
    const response = await fetch(address, {
      headers: { 'User-Agent': `OpenFitness/${appVersion} (${sourceCode})`, Accept: 'text/html' },
      credentials: 'omit',
      signal: stop.signal,
    });
    if (response.status === 404 || response.status === 410) return { problem: 'There’s no page at this address.' };
    if ([401, 402, 403, 429].includes(response.status)) {
      return { problem: 'This site doesn’t let apps read its pages. Copy the ingredients there and paste them here.' };
    }
    if (!response.ok) return { problem: `The site has a problem (${response.status}). Try again later.` };
    if (Number(response.headers.get('content-length')) > longest) return { problem: 'This page is too big to read.' };
    return { text: await response.text() };
  } catch {
    return { problem: 'The page couldn’t be reached. Check the address and your connection.' };
  } finally {
    clearTimeout(timer);
  }
}
