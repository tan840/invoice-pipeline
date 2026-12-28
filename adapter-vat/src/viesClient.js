// VIES client interface: the real client below and the fakes used in tests
// must both return an object with exactly this function.
//
//   async checkVat(countryCode, number) -> 'valid' | 'invalid' | 'unavailable'
//
// 'unavailable' means VIES gave no usable answer (down, too slow, or an error).
// It must never be reported as 'invalid'. This is the only file that knows
// what VIES requests and replies look like.
//
// API description:
// https://ec.europa.eu/assets/taxud/vow-information/swagger_publicVAT.yaml

const DEFAULT_URL = 'https://ec.europa.eu/taxation_customs/vies/rest-api/check-vat-number';
const DEFAULT_TIMEOUT_MS = 5000;

// VIES sends this error when a number breaks its country's own format rules.
// The code is not in the API description; it was seen in a real reply.
const NUMBER_FORMAT_ERROR = 'VOW-ERR-2600';

/**
 * @param {object} [options]
 * @param {string} [options.url] VIES endpoint to call.
 * @param {number} [options.timeoutMs] How long to wait for VIES.
 */
export function createViesClient({
  url = process.env.VIES_URL || DEFAULT_URL,
  timeoutMs = Number(process.env.VIES_TIMEOUT_MS || DEFAULT_TIMEOUT_MS),
} = {}) {
  if (!Number.isInteger(timeoutMs) || timeoutMs <= 0) {
    throw new TypeError('The VIES timeout must be a positive whole number of milliseconds');
  }

  return {
    async checkVat(countryCode, number) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ countryCode, vatNumber: number }),
          signal: AbortSignal.timeout(timeoutMs),
        });
        // VIES can report an error with HTTP 200, so the body decides, not the status
        const reply = await res.json();

        if (res.ok && reply?.valid === true) return 'valid';
        if (res.ok && reply?.valid === false) return 'invalid';

        const code = reply?.errorWrappers?.[0]?.error;
        if (code === NUMBER_FORMAT_ERROR) return 'invalid';

        console.warn(`VIES gave no answer: ${code ?? `unexpected reply, HTTP ${res.status}`}`);
        return 'unavailable';
      } catch (err) {
        // Timeout, network failure, or a reply that is not JSON
        console.warn(`VIES could not be reached or understood: ${err.message}`);
        return 'unavailable';
      }
    },
  };
}
