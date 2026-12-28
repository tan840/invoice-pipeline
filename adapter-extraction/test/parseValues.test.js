import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseCents, parseCurrency, parseDate, parseNumber } from '../src/parseValues.js';

describe('parseValues', () => {
  it('reads amounts in European and English style', () => {
    const cases = {
      '1.234,50 €': 123450, 'EUR 1,234.50': 123450, '1 234,50': 123450, "1'234.50": 123450,
      '1.234.567,89': 123456789, '1.234': 123400, '80.00': 8000, '3,5': 350, 12: 1200,
      '-15,00 €': -1500, '-€15.00': -1500, '19,99': 1999,
    };
    for (const [text, cents] of Object.entries(cases)) assert.equal(parseCents(text), cents, text);
  });

  it('returns null when there is no number', () => {
    for (const text of ['', 'I', 'abc', null, undefined, 5]) assert.equal(parseNumber(text), null);
    assert.equal(parseCents(null), null);
  });

  it('reads dates day first, and with month names', () => {
    const cases = {
      '2026-12-03': '2026-12-03', '05/06/2026': '2026-06-05', '3.12.26': '2026-12-03',
      '3 December 2026': '2026-12-03', 'December 3, 2026': '2026-12-03', '3rd Dec 2026': '2026-12-03',
      '10. Dezember 2026': '2026-12-10', '15 novembre 2026': '2026-11-15', '3 de marzo de 2026': '2026-03-03',
    };
    for (const [text, date] of Object.entries(cases)) assert.equal(parseDate(text), date, text);
  });

  it('returns null for dates that are not real or not understood', () => {
    for (const text of ['30.02.2026', '12/31/2026', '3 Foo 2026', 'soon', '', null]) {
      assert.equal(parseDate(text), null, String(text));
    }
  });

  it('turns currency symbols into codes', () => {
    assert.equal(parseCurrency('€'), 'EUR');
    assert.equal(parseCurrency('eur'), 'EUR');
    assert.equal(parseCurrency('kr'), 'kr');
  });
});
