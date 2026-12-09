interface ImageItem {
  image: string;
}

const isInline = (image: string) => image.startsWith('data:');

/** Replace every image in a backup text that `pick` selects with `map(image)`, calling `map` once per distinct image. */
async function mapImages(text: string, pick: (image: string) => boolean, map: (image: string) => Promise<string>) {
  const data = JSON.parse(text) as { covers?: ImageItem[]; fronts?: ImageItem[] };
  const items = [...(data.fronts ?? []), ...(data.covers ?? [])].filter((i) => pick(i.image));
  const distinct = [...new Set(items.map((i) => i.image))];
  const mapped = new Map(await Promise.all(distinct.map(async (img) => [img, await map(img)] as const)));
  for (const i of items) i.image = mapped.get(i.image)!;
  return JSON.stringify(data);
}

/** Images out, refs from `save` in: keeps the cloud row small. */
export const refImages = (text: string, save: (dataUrl: string) => Promise<string>) => mapImages(text, isInline, save);

/** Refs out, images from `load` in. Images still inline (rows saved before images moved out) stay. */
export const inlineImages = (text: string, load: (ref: string) => Promise<string>) => mapImages(text, (i) => !isInline(i), load);
