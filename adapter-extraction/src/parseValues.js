// Turns text printed on an invoice into numbers, dates and currency codes.

/**
 * Reads the first number in a text, in European or English style.
 * '1.234,50 €' and '1,234.50' both give 1234.5. Returns null if there is none.
 */
export function parseNumber(text) {
  if (typeof text !== 'string') return null;
  // Remove spaces and apostrophes used between thousands: 1 234,50 or 1'234.50
  const compact = text.replace(/(\d)[\s'’](?=\d{3}(?!\d))/g, '$1');
  const match = compact.match(/([-−]\s*)?(?:[€$£]\s*)?(\d[\d.,]*)/);
  if (!match) return null;

  let digits = match[2].replace(/[.,]+$/, '');
  // The last separator marks decimals, unless exactly 3 digits follow it (1.234)
  const decimals = digits.match(/[.,](\d+)$/);
  if (decimals && decimals[1].length !== 3) {
    const whole = digits.slice(0, -decimals[0].length).replace(/[.,]/g, '');
    digits = `${whole}.${decimals[1]}`;
  } else {
    digits = digits.replace(/[.,]/g, '');
  }
  const number = Number(digits);
  return match[1] ? -number : number;
}

/** Same as parseNumber, but in whole cents: '1.234,50 €' gives 123450. */
export function parseCents(text) {
  const number = parseNumber(text);
  return number === null ? null : Math.round(number * 100);
}

// Month names in some common languages, e.g. 'dezember' -> 12
const MONTHS = new Map();
for (const language of ['en', 'de', 'it', 'fr', 'es']) {
  for (const style of ['long', 'short']) {
    const format = new Intl.DateTimeFormat(language, { month: style, timeZone: 'UTC' });
    for (let month = 0; month < 12; month += 1) {
      const name = format.format(Date.UTC(2026, month, 1)).toLowerCase().replace('.', '');
      MONTHS.set(name, month + 1);
    }
  }
}

/**
 * Turns a printed date into YYYY-MM-DD. 05/06/2026 is read as 5 June, the
 * European way. Returns null if the date is not understood.
 */
export function parseDate(text) {
  if (typeof text !== 'string') return null;
  const s = text.trim().toLowerCase();
  let year, month, day, m;

  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) {
    [, year, month, day] = m;
  } else if ((m = s.match(/^(\d{1,2})[./-]\s?(\d{1,2})[./-]\s?(\d{4}|\d{2})$/))) {
    [, day, month, year] = m;
    if (year.length === 2) year = `20${year}`;
  } else if ((m = s.match(/^(\d{1,2})(?:st|nd|rd|th|\.|er)?\s+(?:de\s+)?(\p{L}+)\.?,?\s+(?:de\s+)?(\d{4})$/u))) {
    [, day, month, year] = m;
    month = MONTHS.get(month);
  } else if ((m = s.match(/^(\p{L}+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/u))) {
    [, month, day, year] = m;
    month = MONTHS.get(month);
  }
  if (!m || !month) return null;

  const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  // Reject impossible dates such as 2026-02-30
  const date = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso) ? iso : null;
}

const CURRENCY_SYMBOLS = { '€': 'EUR', $: 'USD', '£': 'GBP', 'zł': 'PLN', 'kč': 'CZK' };

/** '€' gives 'EUR' and 'eur' gives 'EUR'. Other text is returned unchanged. */
export function parseCurrency(text) {
  const s = text.trim();
  if (CURRENCY_SYMBOLS[s.toLowerCase()]) return CURRENCY_SYMBOLS[s.toLowerCase()];
  return /^[a-z]{3}$/i.test(s) ? s.toUpperCase() : s;
}
