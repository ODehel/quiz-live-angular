import { BuzzerFieldValues, invalidFields } from './buzzer-fields';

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
});
