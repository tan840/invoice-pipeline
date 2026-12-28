// Country codes VIES accepts: the EU members plus XI (Northern Ireland).
// Greece is EL here, not GR.
const COUNTRY_CODES = new Set([
  'AT', 'BE', 'BG', 'CY', 'CZ', 'DE', 'DK', 'EE', 'EL', 'ES', 'FI', 'FR', 'HR', 'HU',
  'IE', 'IT', 'LT', 'LU', 'LV', 'MT', 'NL', 'PL', 'PT', 'RO', 'SE', 'SI', 'SK', 'XI',
]);

// The general pattern from the VIES documentation. It is the same for every
// country; VIES itself rejects numbers that break a country's own rules.
const NUMBER_PATTERN = /^[0-9A-Z+*.]{2,12}$/;

/**
 * Checks the format of a VAT number and splits it. Never calls VIES.
 * Spaces and hyphens are ignored, and lower case is accepted.
 * @param {string} input For example 'DE123456789' or 'de 123 456 789'.
 * @returns {{ countryCode: string, number: string } | null}
 *   For example { countryCode: 'DE', number: '123456789' },
 *   or null if the format is wrong.
 */
export function parseVatNumber(input) {
  if (typeof input !== 'string') return null;

  const cleaned = input.replace(/[\s-]/g, '').toUpperCase();
  const countryCode = cleaned.slice(0, 2);
  const number = cleaned.slice(2);

  if (!COUNTRY_CODES.has(countryCode) || !NUMBER_PATTERN.test(number)) {
    return null;
  }
  return { countryCode, number };
}
