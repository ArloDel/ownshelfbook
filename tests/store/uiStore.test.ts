import { createUiStore } from '../../src/store/uiStore';

test('switching mode clears the selected slot', () => {
  const s = createUiStore();
  s.getState().selectSlot({ shelfId: 'a', row: 0, col: 0 });
  s.getState().setMode('tata');
  expect(s.getState().selectedSlot).toBeNull();
});

test('toggleChecked adds and removes ids', () => {
  const s = createUiStore();
  s.getState().toggleChecked('x');
  s.getState().toggleChecked('y');
  s.getState().toggleChecked('x');
  expect(s.getState().checkedBookIds).toEqual(['y']);
  s.getState().clearChecked();
  expect(s.getState().checkedBookIds).toEqual([]);
});

test('focusBook sets the book and its shelf', () => {
  const s = createUiStore();
  s.getState().focusBook('b1', 'shelf1');
  expect(s.getState()).toMatchObject({ highlightBookId: 'b1', focusShelfId: 'shelf1' });
});

test('a slot opens on its back layer unless a layer is named', () => {
  const s = createUiStore();
  expect(s.getState().slotLayer).toBe('belakang');
  s.getState().selectSlot({ shelfId: 'a', row: 0, col: 0 }, 'depan');
  expect(s.getState().slotLayer).toBe('depan');
  s.getState().selectSlot({ shelfId: 'a', row: 1, col: 0 });
  expect(s.getState().slotLayer).toBe('belakang');
  s.getState().setSlotLayer('depan');
  expect(s.getState().slotLayer).toBe('depan');
});

describe('exploring', () => {
  test('entering clears what was selected; leaving clears the book card', () => {
    const s = createUiStore();
    s.getState().selectSlot({ shelfId: 'a', row: 0, col: 0 });
    s.getState().focusShelf('a');
    s.getState().startExplore();
    expect(s.getState()).toMatchObject({ exploring: true, selectedShelfId: null, selectedSlot: null, focusShelfId: null });
    s.getState().setExploreCard({ bookId: 'b', x: 1, y: 2, pinned: true });
    s.getState().stopExplore();
    expect(s.getState()).toMatchObject({ exploring: false, exploreCard: null });
  });

  test('a walk always starts on the floor, off the stool', () => {
    const s = createUiStore();
    s.getState().startExplore();
    s.getState().setOnStool(true);
    expect(s.getState().onStool).toBe(true);
    s.getState().stopExplore();
    s.getState().startExplore();
    expect(s.getState().onStool).toBe(false);
  });

  test('going to the collection ends exploring', () => {
    const s = createUiStore();
    s.getState().startExplore();
    s.getState().setExploreCard({ bookId: 'b', x: 1, y: 2, pinned: false });
    s.getState().setPage('collection');
    expect(s.getState()).toMatchObject({ exploring: false, exploreCard: null, page: 'collection' });
  });
});

test('the collection query stays when the page changes', () => {
  const s = createUiStore();
  expect(s.getState().collectionQuery).toBe('');
  s.getState().setCollectionQuery('Naruto');
  s.getState().setPage('room');
  expect(s.getState().collectionQuery).toBe('Naruto');
});

test('a series opens over the catalog and closes back to it, on its own tab when given', () => {
  const s = createUiStore();
  expect(s.getState()).toMatchObject({ collectionType: 'komik', openSeries: null });
  s.getState().setCollectionType('buku');
  s.getState().openSeriesView('Naruto');
  expect(s.getState()).toMatchObject({ collectionType: 'buku', openSeries: 'Naruto' });
  s.getState().setPage('room');
  expect(s.getState().openSeries).toBe('Naruto');
  s.getState().closeSeries('komik');
  expect(s.getState()).toMatchObject({ collectionType: 'komik', openSeries: null });
  s.getState().closeSeries();
  expect(s.getState().collectionType).toBe('komik');
});

test('night light is remembered for the next visit', () => {
  localStorage.clear();
  expect(createUiStore().getState().night).toBe(false);
  createUiStore().getState().setNight(true);
  expect(createUiStore().getState().night).toBe(true);
  localStorage.clear();
});

test('shelf spotlights are remembered for the next visit', () => {
  localStorage.clear();
  expect(createUiStore().getState().spot).toBe(false);
  createUiStore().getState().setSpot(true);
  expect(createUiStore().getState().spot).toBe(true);
  localStorage.clear();
});

describe('one thing is selected at a time', () => {
  test('selecting furniture clears the selected shelf and slot', () => {
    const s = createUiStore();
    s.getState().selectShelf('a');
    s.getState().selectFurniture('f');
    expect(s.getState()).toMatchObject({ selectedShelfId: null, selectedFurnitureId: 'f' });
  });

  test('selecting a shelf clears the selected furniture', () => {
    const s = createUiStore();
    s.getState().selectFurniture('f');
    s.getState().selectShelf('a');
    expect(s.getState()).toMatchObject({ selectedShelfId: 'a', selectedFurnitureId: null });
  });

  test('selecting a slot clears the selected furniture', () => {
    const s = createUiStore();
    s.getState().selectFurniture('f');
    s.getState().selectSlot({ shelfId: 'a', row: 0, col: 0 });
    expect(s.getState()).toMatchObject({ selectedFurnitureId: null, selectedShelfId: 'a' });
  });

  test('selecting furniture clears the selected slot', () => {
    const s = createUiStore();
    s.getState().selectSlot({ shelfId: 'a', row: 0, col: 0 });
    s.getState().selectFurniture('f');
    expect(s.getState().selectedSlot).toBeNull();
  });

  test('clearing the selection with null clears both', () => {
    const s = createUiStore();
    s.getState().selectFurniture('f');
    s.getState().selectFurniture(null);
    expect(s.getState().selectedFurnitureId).toBeNull();
    s.getState().selectShelf('a');
    s.getState().selectShelf(null);
    expect(s.getState()).toMatchObject({ selectedShelfId: null, selectedFurnitureId: null });
  });
});

describe('opening selection', () => {
  test('selecting an opening clears shelf, slot and furniture', () => {
    const s = createUiStore();
    s.getState().selectSlot({ shelfId: 'a', row: 0, col: 0 });
    s.getState().selectOpening('o1');
    expect(s.getState()).toMatchObject({ selectedOpeningId: 'o1', selectedShelfId: null, selectedSlot: null, selectedFurnitureId: null });
    s.getState().selectFurniture('f1');
    expect(s.getState().selectedOpeningId).toBeNull();
  });

  test('selecting a shelf or slot clears the opening', () => {
    const s = createUiStore();
    s.getState().selectOpening('o1');
    s.getState().selectShelf('a');
    expect(s.getState().selectedOpeningId).toBeNull();
    s.getState().selectOpening('o1');
    s.getState().selectSlot({ shelfId: 'a', row: 0, col: 0 });
    expect(s.getState().selectedOpeningId).toBeNull();
  });
});
