import { setTimeout as delay } from 'node:timers/promises';
import * as cheerio from 'cheerio';
import { CodechefFetchResult } from './types';

const CODECHEF_TIMEOUT = 8000; // 8 seconds
const CODECHEF_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const MAX_RETRIES = 2;
const RETRY_DELAY_MS = 1000;

interface CodechefParsingResult {
  rating: number | null;
  stars: string | null;
  globalRank: string | null;
  solved: number;
  isValid: boolean;
}

/**
 * Parse CodeChef HTML response to extract stats
 * Uses targeted selectors to avoid false positives from scripts or unrelated widgets
 */
function parseCodechefHtml(html: string): CodechefParsingResult {
  const $ = cheerio.load(html);

  let rating: number | null = null;
  let stars: string | null = null;
  let globalRank: string | null = null;
  let solved: number | null = null;

  // Detect whether this is actually a CodeChef user profile page
  const hasProfileMarkers =
    $('.user-details').length > 0 ||
    $('.problems-solved').length > 0 ||
    $('.rating-header').length > 0;

  // Parse rating - use targeted profile rating selectors
  const ratingSelectors = [
    '.rating-header .rating-number',
    '.rating-number',
    '[data-testid="rating-number"]',
    '.cc_hth_rating',
  ];

  for (const selector of ratingSelectors) {
    const elems = $(selector);
    for (let i = 0; i < elems.length; i++) {
      const ratingText = $(elems[i]).text().trim();
      const match = ratingText.match(/^(\d{3,4})\b/);
      if (match && match[1]) {
        const parsed = parseInt(match[1], 10);
        if (!isNaN(parsed) && parsed >= 200 && parsed <= 5000) {
          rating = parsed;
          break;
        }
      }
    }
    if (rating !== null) break;
  }

  // Parse stars (only from rating star elements containing actual star glyphs)
  const starSelectors = [
    '.rating-header .rating-star',
    '.rating-star',
    '[data-testid="rating-star"]',
  ];
  for (const selector of starSelectors) {
    const starText = $(selector).first().text().trim();
    if (starText && /★/.test(starText)) {
      stars = starText;
      break;
    }
  }

  // Parse global rank (first entry in .rating-ranks; "Inactive" yields null)
  const rankSelectors = [
    '.rating-ranks li:first-child strong',
    '.rating-ranks strong',
    '[data-testid="global-rank"]',
  ];
  for (const selector of rankSelectors) {
    const rankText = $(selector).first().text().trim().replace(/,/g, '');
    if (rankText && /^\d+$/.test(rankText)) {
      globalRank = rankText;
      break;
    }
  }

  // A displayed zero or empty "Total Problems Solved:" is valid for a new/unrated profile.
  const headings = $('h2, h3, h4, h5, h6, span')
    .toArray()
    .map((element) => $(element).text().trim());

  const solvedLabel = headings.find((label) =>
    /^(?:Fully Solved|Total Problems Solved)\s*[:(]?\s*[\d,]+/i.test(label)
  );
  const solvedMatch =
    solvedLabel?.replace(/,/g, '').match(/\d+/) ??
    html.match(/Fully Solved\s*\(([\d,]+)\)/i);

  if (solvedMatch) {
    const rawCount = (solvedMatch[1] ?? solvedMatch[0]).replace(/,/g, '');
    const parsedSolved = Number(rawCount);
    if (Number.isFinite(parsedSolved) && parsedSolved >= 0) {
      solved = parsedSolved;
    }
  } else if (
    hasProfileMarkers &&
    headings.some((label) => /^(?:Fully Solved|Total Problems Solved)\s*:?\s*$/i.test(label))
  ) {
    solved = 0;
  }

  return {
    rating,
    stars,
    globalRank,
    solved: solved ?? 0,
    isValid: hasProfileMarkers || rating !== null || solved !== null,
  };
}

/**
 * Fetch CodeChef stats and report failures so callers can preserve saved stats.
 */
export async function fetchCodechefStats(username: string): Promise<CodechefFetchResult> {
  const trimmed = username.trim();
  if (!trimmed) {
    return { rating: null, stars: null, globalRank: null, solved: 0 };
  }

  const cleanUsername = trimmed
    .replace(/^https?:\/\/(?:www\.)?codechef\.com\/users\//i, '')
    .replace(/^@/, '')
    .split(/[/?#]/)[0]
    .toLowerCase();

  if (!cleanUsername) {
    return { rating: null, stars: null, globalRank: null, solved: 0 };
  }

  const url = `https://www.codechef.com/users/${encodeURIComponent(cleanUsername)}`;
  const signal = AbortSignal.timeout(CODECHEF_TIMEOUT);

  for (let attempt = 0; ; attempt++) {
    let notFound = false;
    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'User-Agent': CODECHEF_USER_AGENT,
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.5',
        },
        signal,
        next: { revalidate: 3600 },
      });

      // CodeChef redirects nonexistent user URLs to the homepage with HTTP 200.
      const redirectedAway =
        Boolean(response.url) && !response.url.toLowerCase().includes('/users/');

      notFound = response.status === 404 || redirectedAway;
      if (notFound) {
        throw new Error(`CodeChef user "${cleanUsername}" was not found`);
      }

      if (response.ok) {
        const parsed = parseCodechefHtml(await response.text());
        if (parsed.isValid) {
          const { rating, stars, globalRank, solved } = parsed;
          return { rating, stars, globalRank, solved };
        }
        throw new Error(`Could not extract CodeChef stats for "${cleanUsername}"`);
      }

      throw new Error(`CodeChef returned HTTP ${response.status}`);
    } catch (error) {
      if (notFound || attempt >= MAX_RETRIES || signal.aborted) throw error;
      await delay(RETRY_DELAY_MS * 2 ** attempt, undefined, { signal });
    }
  }
}
