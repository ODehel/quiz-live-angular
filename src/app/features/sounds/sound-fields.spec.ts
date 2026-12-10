import { nameOf, uploadRefusal } from './sound-fields';

describe('uploadRefusal (US-ANG-005 CA-5)', () => {
  const fileOf = (name: string, type: string) => new File(['RIFF'], name, { type });

  it.each([
    ['audio/mpeg', 'intro.mp3'],
    ['audio/ogg', 'intro.ogg'],
    ['', 'intro'],
    ['image/jpeg', 'wav.jpg'],
  ])('refuses a file typed "%s" and named "%s": neither the type nor the extension is wav', (type, name) => {
    expect(uploadRefusal('Générique', fileOf(name, type))).toBe('INVALID_MEDIA_TYPE');
  });

  // #225 : les navigateurs ne déclarent pas tous le même type pour un wav (Windows en particulier) ; l'extension suffit, sans tenir compte de la casse.
  it.each([
    ['audio/wav', 'intro'],
    ['audio/x-wav', 'intro'],
    ['audio/wave', 'intro'],
    ['', 'intro.wav'],
    ['application/octet-stream', 'INTRO.WAV'],
  ])('accepts a file typed "%s" and named "%s"', (type, name) => {
    expect(uploadRefusal('Générique', fileOf(name, type))).toBeNull();
  });

  // « 10 Mo » = 10 × 1024 × 1024 octets, la limite du hub (US-017 CA-8, constat reporté d'office) ; jsdom ne fabrique pas 10 Mo, la taille est posée.
  const wavOfSize = (size: number) => Object.defineProperty(fileOf('intro.wav', 'audio/wav'), 'size', { value: size });

  it.each([
    ['exactly 10 MiB', 10 * 1024 * 1024, null],
    ['one byte more than 10 MiB', 10 * 1024 * 1024 + 1, 'FILE_TOO_LARGE'],
  ])('judges a wav of %s', (_case, size, refusal) => {
    expect(uploadRefusal('Générique', wavOfSize(size))).toBe(refusal);
  });

  it('names the type before the size, for a file that is neither a wav nor small enough', () => {
    const mp3 = Object.defineProperty(fileOf('intro.mp3', 'audio/mpeg'), 'size', { value: 10 * 1024 * 1024 + 1 });

    expect(uploadRefusal('Générique', mp3)).toBe('INVALID_MEDIA_TYPE');
  });

  // Constat reporté d'office : nom obligatoire, 100 caractères au plus, comptés en points de code une fois normalisé comme le hub (US-017 CA-3, CA-4).
  describe('name', () => {
    const wav = fileOf('intro.wav', 'audio/wav');

    it.each([
      ['empty', ''],
      ['blank', ' \t  '],
      ['101 characters long', 'a'.repeat(101)],
      ['101 characters long once its blanks are collapsed', `  ${'a'.repeat(50)}   ${'a'.repeat(50)}  `],
    ])('refuses a name that is %s', (_case, name) => {
      expect(uploadRefusal(name, wav)).toBe('VALIDATION_ERROR');
    });

    it.each([
      ['one character', 'a'],
      ['100 characters', 'a'.repeat(100)],
      ['100 characters counted as code points (200 UTF-16 units)', '🎵'.repeat(100)],
      ['100 characters once trimmed and its blanks collapsed', `   ${'a'.repeat(50)} \t  ${'a'.repeat(49)}   `],
    ])('accepts a name of %s', (_case, name) => {
      expect(uploadRefusal(name, wav)).toBeNull();
    });

    it('names an invalid name before a file that is not a wav', () => {
      expect(uploadRefusal('   ', fileOf('intro.mp3', 'audio/mpeg'))).toBe('VALIDATION_ERROR');
    });
  });
});

describe('nameOf (US-ANG-005 CA-4)', () => {
  it.each([
    ['generique.wav', 'generique'],
    ['Générique intro.WAV', 'Générique intro'],
    ['intro.final.wav', 'intro.final'],
    ['jingle', 'jingle'],
  ])('names the jingle of the file "%s" "%s": the name of the file without its extension', (fileName, name) => {
    expect(nameOf(new File(['RIFF'], fileName))).toBe(name);
  });
});
