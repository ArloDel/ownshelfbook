import { inlineImages, refImages } from '../../src/persistence/cloudImages';

const library = (front: string, spine: string) =>
  JSON.stringify({ version: 3, books: [], fronts: [{ bookId: 'b1', image: front }, { bookId: 'b2', image: front }], covers: [{ key: 's', image: spine }] });

test('images leave the library text as refs, each distinct image saved once', async () => {
  const saved: string[] = [];
  const text = await refImages(library('data:image/jpeg;base64,AAA', 'data:image/png;base64,BBB'), async (img) => {
    saved.push(img);
    return `ref-${saved.length}`;
  });
  expect(saved).toEqual(['data:image/jpeg;base64,AAA', 'data:image/png;base64,BBB']);
  expect(JSON.parse(text).fronts.map((f: { image: string }) => f.image)).toEqual(['ref-1', 'ref-1']);
  expect(JSON.parse(text).covers[0].image).toBe('ref-2');
});

test('refs come back as images; images already inline stay', async () => {
  const text = await inlineImages(library('ref-1', 'data:image/png;base64,BBB'), async (ref) => `data:image/jpeg;base64,${ref}`);
  expect(JSON.parse(text).fronts[1].image).toBe('data:image/jpeg;base64,ref-1');
  expect(JSON.parse(text).covers[0].image).toBe('data:image/png;base64,BBB');
});

test('a library without images passes through', async () => {
  const text = JSON.stringify({ version: 3, books: [] });
  expect(JSON.parse(await refImages(text, async () => 'x'))).toEqual({ version: 3, books: [] });
});
