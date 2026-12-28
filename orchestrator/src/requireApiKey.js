import { createHash, timingSafeEqual } from 'node:crypto';

const hash = (text) => createHash('sha256').update(text).digest();

/**
 * Only lets requests through that send the right key in the X-API-Key header.
 * @param {string} apiKey The right key.
 */
export function requireApiKey(apiKey) {
  if (typeof apiKey !== 'string' || apiKey === '') {
    throw new TypeError('An API key is required');
  }
  const expected = hash(apiKey);

  return (req, res, next) => {
    // Comparing hashes takes the same time for every wrong key, so the time
    // does not reveal how much of a guess was right
    if (timingSafeEqual(hash(req.get('X-API-Key') ?? ''), expected)) return next();
    res.status(401).json({ error: 'Missing or wrong API key' });
  };
}
