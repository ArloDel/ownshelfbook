import { normalizeIsbn, parseTitleVolume } from '../../src/domain/isbn';

test('an ISBN-13 with dashes or spaces is cleaned', () => {
  expect(normalizeIsbn('978-1-4215-0620-3')).toBe('9781421506203');
  expect(normalizeIsbn(' 978 1421506203 ')).toBe('9781421506203');
});

test('an ISBN-10 becomes ISBN-13, including an X check digit', () => {
  expect(normalizeIsbn('1-4215-0620-3')).toBe('9781421506203');
  expect(normalizeIsbn('043942089X')).toBe('9780439420891');
  expect(normalizeIsbn('043942089x')).toBe('9780439420891');
});

test('a wrong check digit, length or character is refused', () => {
  expect(normalizeIsbn('9781421506204')).toBeNull();
  expect(normalizeIsbn('1421506208')).toBeNull();
  expect(normalizeIsbn('97814215062')).toBeNull();
  expect(normalizeIsbn('97814215062AB')).toBeNull();
  expect(normalizeIsbn('')).toBeNull();
});

test('a title with a volume is split into series and volume', () => {
  expect(parseTitleVolume('Claymore, Volume 3')).toEqual({ series: 'Claymore', volume: 3 });
  expect(parseTitleVolume('Naruto, Vol. 12')).toEqual({ series: 'Naruto', volume: 12 });
  expect(parseTitleVolume('One Piece vol 100')).toEqual({ series: 'One Piece', volume: 100 });
  expect(parseTitleVolume('Detektif Conan 98')).toEqual({ series: 'Detektif Conan', volume: 98 });
  expect(parseTitleVolume('Laskar Pelangi')).toEqual({ series: undefined, volume: undefined });
  // A year is not a volume.
  expect(parseTitleVolume('Indonesia 1945')).toEqual({ series: undefined, volume: undefined });
});
