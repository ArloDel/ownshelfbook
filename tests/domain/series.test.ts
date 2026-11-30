import { missingVolumes, volumeRanges } from '../../src/domain/series';

test('gaps between owned volumes are missing', () => {
  expect(missingVolumes([1, 2, 4, 5])).toEqual([3]);
  expect(missingVolumes([2, 6])).toEqual([1, 3, 4, 5]);
});

test('volumes after the last owned one count up to the last published', () => {
  expect(missingVolumes([1, 2, 3], 6)).toEqual([4, 5, 6]);
  // A last published below what is owned changes nothing.
  expect(missingVolumes([1, 2, 3], 2)).toEqual([]);
});

test('duplicates, unnumbered and non-whole volumes are ignored', () => {
  expect(missingVolumes([1, 1, undefined, 3, 2.5])).toEqual([2]);
});

test('a group without numbered volumes has nothing missing', () => {
  expect(missingVolumes([undefined])).toEqual([]);
  expect(missingVolumes([], 5)).toEqual([]);
});

test('volumes 0 and below are not counted', () => {
  expect(missingVolumes([0, 2])).toEqual([1]);
});

test('ranges are written short', () => {
  expect(volumeRanges([3])).toBe('3');
  expect(volumeRanges([3, 7, 8, 9])).toBe('3, 7–9');
  expect(volumeRanges([1, 2, 4, 5, 6, 10])).toBe('1–2, 4–6, 10');
  expect(volumeRanges([])).toBe('');
});
