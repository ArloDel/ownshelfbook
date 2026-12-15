export type BookType = 'komik' | 'buku';

/** Which row of books in a slot: the front one, or the back one on a riser. */
export type Layer = 'depan' | 'belakang';

export type ShelfModel = 'rak-buku' | 'kubus' | 'dinding' | 'rendah';

export interface Book {
  id: string;
  title: string;
  series?: string;
  volume?: number;
  type: BookType;
  author?: string;
  notes?: string;
  /** ISBN-13, digits only. */
  isbn?: string;
  color: string;
  thicknessCm: number;
  heightCm: number;
  placement: null | {
    shelfId: string;
    row: number;
    col: number;
    order: number;
    /** Missing on older data: read it as 'depan'. */
    layer?: Layer;
  };
  createdAt: number;
}

export type Placement = NonNullable<Book['placement']>;

export interface SlotRef {
  shelfId: string;
  row: number;
  col: number;
}

export interface Shelf {
  id: string;
  name: string;
  model: ShelfModel;
  position: { x: number; z: number };
  rotationY: number;
  elevationCm: number;
  rowHeightsCm: number[];
  /** Width between the two side boards. Every row fills it exactly. */
  innerWidthCm: number;
  /** colWidthsCm[row] = column widths of that row, left→right. */
  colWidthsCm: number[][];
  depthCm: number;
  boardThicknessCm: number;
  color: string;
  /** Height (cm) of the riser the back layer stands on. Missing = 5. */
  backRiserCm?: number;
}

/** Shelf as stored before per-row columns (DB v1, backup v1). */
export type ShelfV1 = Omit<Shelf, 'colWidthsCm' | 'innerWidthCm'> & { colWidthsCm: number[] };

export interface Room {
  widthCm: number;
  depthCm: number;
  heightCm: number;
}

/** A series spine image, stored as a data URL. `key` is the series (or the title of a book without one). */
export interface Cover {
  key: string;
  image: string;
}

/** One book's own front cover, shown on its side when it stands last in a row. */
export interface BookFront {
  bookId: string;
  image: string;
}

/** The last volume of a series that has come out, so volumes not bought yet show as missing. */
export interface LastPublished {
  key: string;
  volume: number;
}

export type FurnitureKind =
  | 'meja' | 'kursi' | 'kasur' | 'lemari' | 'tv' | 'sofa' | 'karpet' | 'lampu' | 'nakas' | 'tanaman'
  | 'lampu-tidur' | 'lampu-belajar';

export interface Furniture {
  id: string;
  kind: FurnitureKind;
  position: { x: number; z: number };
  rotationY: number;
  elevationCm: number;
  widthCm: number;
  depthCm: number;
  heightCm: number;
  color: string;
}

export interface AppData {
  room: Room;
  shelves: Shelf[];
  books: Book[];
  /** Missing when a backup carries no images: the images already saved stay. */
  covers?: Cover[];
  /** Front covers per book. Missing when a backup carries none: the ones already saved stay. */
  fronts?: BookFront[];
  /** Missing when a backup carries none: the ones already saved stay. */
  lastPublished?: LastPublished[];
  /** Missing when a backup carries none: the ones already saved stay. */
  furniture?: Furniture[];
}
