import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseVatNumber } from '../src/parseVatNumber.js';

describe('parseVatNumber', () => {
  it('splits a VAT number into country code and number', () => {
    assert.deepEqual(parseVatNumber('DE123456789'), { countryCode: 'DE', number: '123456789' });
    assert.deepEqual(parseVatNumber('IE6388047V'), { countryCode: 'IE', number: '6388047V' });
  });

  it('ignores spaces, hyphens and lower case', () => {
    const expected = { countryCode: 'DE', number: '123456789' };
    assert.deepEqual(parseVatNumber(' de 123-456 789 '), expected);
  });

  it('accepts EL for Greece and rejects codes VIES does not know', () => {
    assert.equal(parseVatNumber('EL123456789').countryCode, 'EL');
    for (const input of ['GR123456789', 'US123456789', '123456789']) {
      assert.equal(parseVatNumber(input), null, input);
    }
  });

  it('rejects numbers with a wrong length or wrong characters', () => {
    assert.notEqual(parseVatNumber('DE12'), null);
    assert.notEqual(parseVatNumber('DE123456789012'), null);
    for (const input of ['', 'DE', 'DE1', 'DE1234567890123', 'DE12345/789']) {
      assert.equal(parseVatNumber(input), null, input);
    }
  });

  it('rejects input that is not a string', () => {
    assert.equal(parseVatNumber(undefined), null);
    assert.equal(parseVatNumber(123456789), null);
  });
});
