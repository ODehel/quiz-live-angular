import { BuzzerFieldValues, configurationOf, invalidFields } from './buzzer-fields';

// Des valeurs valides, que chaque test fait varier d'un champ.
const valid: BuzzerFieldValues = { wifiSsid: 'Livebox-7A3C', wifiPassword: 'mot-de-passe', accountName: '', accountPassword: '' };

describe('invalidFields (US-ANG-012 CA-7)', () => {
  it('accepts a Wi-Fi without any account', () => {
    expect(invalidFields(valid)).toEqual([]);
  });

  it.each([
    ['an empty name', '', ['wifiSsid']],
    ['a name of 1 byte', 'a', []],
    ['a name of 32 bytes', 'a'.repeat(32), []],
    ['a name of 33 bytes', 'a'.repeat(33), ['wifiSsid']],
    ['a name of 16 two-byte characters (32 bytes)', 'é'.repeat(16), []],
    ['a name of 17 two-byte characters (34 bytes)', 'é'.repeat(17), ['wifiSsid']],
  ])('judges the Wi-Fi name in UTF-8 bytes: %s', (_, wifiSsid, expected) => {
    expect(invalidFields({ ...valid, wifiSsid })).toEqual(expected);
  });

  it.each([
    ['7 bytes', 'a'.repeat(7), ['wifiPassword']],
    ['8 bytes', 'a'.repeat(8), []],
    ['63 bytes', 'a'.repeat(63), []],
    ['64 bytes', 'a'.repeat(64), ['wifiPassword']],
  ])('judges the Wi-Fi password in UTF-8 bytes: %s', (_, wifiPassword, expected) => {
    expect(invalidFields({ ...valid, wifiPassword })).toEqual(expected);
  });

  describe('the account, both fields or none', () => {
    const account = { accountName: 'quiz_buzzer_03', accountPassword: 'a'.repeat(12) };

    it('accepts a full account within its bounds', () => {
      expect(invalidFields({ ...valid, ...account })).toEqual([]);
    });

    it.each([
      ['an empty name beside a password', { accountName: '' }, ['accountName']],
      ['an empty password beside a name', { accountPassword: '' }, ['accountPassword']],
      ['a name of 64 bytes', { accountName: 'a'.repeat(64) }, []],
      ['a name of 65 bytes', { accountName: 'a'.repeat(65) }, ['accountName']],
      ['a password of 11 bytes', { accountPassword: 'a'.repeat(11) }, ['accountPassword']],
      ['a password of 72 bytes', { accountPassword: 'a'.repeat(72) }, []],
      ['a password of 73 bytes', { accountPassword: 'a'.repeat(73) }, ['accountPassword']],
    ])('judges the account in UTF-8 bytes: %s', (_, change, expected) => {
      expect(invalidFields({ ...valid, ...account, ...change })).toEqual(expected);
    });

    it('lists the faulty fields in the order of the contract', () => {
      expect(invalidFields({ wifiSsid: '', wifiPassword: '', accountName: 'a'.repeat(65), accountPassword: 'court' }))
        .toEqual(['wifiSsid', 'wifiPassword', 'accountName', 'accountPassword']);
    });
  });
});

describe('configurationOf (US-ANG-013 CA-5)', () => {
  it('fits the longest configuration in 386 bytes, under the 512 of a write', () => {
    const longest = { wifiSsid: 'a'.repeat(32), wifiPassword: 'a'.repeat(63), accountName: 'a'.repeat(64), accountPassword: 'a'.repeat(72) };

    expect(new TextEncoder().encode(JSON.stringify(configurationOf(longest, '3f'.repeat(32))))).toHaveLength(386);
  });

  it('US-ANG-012 CA-18: writes the character chosen after the fingerprint, and none when unchanged', () => {
    const fingerprint = '3f'.repeat(32);

    expect(Object.entries(configurationOf(valid, fingerprint, 'female')).map(([key]) => key)).toEqual(['wifiSsid', 'wifiPassword', 'hubFingerprint', 'character']);
    expect(configurationOf(valid, fingerprint, 'male')).toMatchObject({ character: 'male' });
    expect(configurationOf(valid, fingerprint, null)).not.toHaveProperty('character');
    expect(configurationOf(valid, fingerprint)).not.toHaveProperty('character');
  });

  it('US-ANG-012 CA-18: fits the longest configuration with the character in 407 bytes, under the 512 of a write', () => {
    const longest = { wifiSsid: 'a'.repeat(32), wifiPassword: 'a'.repeat(63), accountName: 'a'.repeat(64), accountPassword: 'a'.repeat(72) };

    expect(new TextEncoder().encode(JSON.stringify(configurationOf(longest, '3f'.repeat(32), 'female')))).toHaveLength(407);
  });
});
