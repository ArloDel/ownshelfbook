import { Euler, PerspectiveCamera, Vector3 } from 'three';
import { createBook } from '../../src/domain/books';
import { placeBooks } from '../../src/domain/placement';
import { createShelf } from '../../src/domain/shelves';
import type { Layer } from '../../src/domain/types';
import { placedBookBoxes, type PlacedBook } from '../../src/ui/scene/BooksMesh';
import { picturesOf } from '../../src/ui/scene/covers3d';
import { footOnScreen, pulledPose, stepPull } from '../../src/ui/scene/pull';
import { PLAYER_RADIUS_CM } from '../../src/ui/scene/walk';

const shelf = createShelf('rak-buku', 'R');
const FRONT_EDGE = shelf.depthCm / 2;

/** Two books per layer on a real shelf; the last one of a layer leans. */
function boxes(thicknessCm = 2): PlacedBook[] {
  const make = () => ({ ...createBook({ title: 'X', type: 'buku' }), thicknessCm });
  let books = Array.from({ length: 4 }, make);
  const put = (from: number, layer: Layer) => {
    books = placeBooks(books, books.slice(from, from + 2).map((b) => b.id), { shelfId: shelf.id, row: 0, col: 0 }, layer);
  };
  put(0, 'depan');
  put(2, 'belakang');
  return placedBookBoxes(books, [shelf]);
}
const front = (thicknessCm?: number) => boxes(thicknessCm).find((p) => p.layer === 'depan' && p.tilt === 0)!;
const leaning = () => boxes().find((p) => p.layer === 'depan' && p.tilt > 0)!;
const back = () => boxes().find((p) => p.layer === 'belakang' && p.tilt === 0)!;

const STEPS = Array.from({ length: 21 }, (_, i) => i / 20);
/** How far the turned box reaches from its centre along the shelf's depth. */
const reach = (pose: ReturnType<typeof pulledPose>) =>
  (Math.abs(Math.cos(pose.rotation[1])) * pose.size[2] + Math.abs(Math.sin(pose.rotation[1])) * pose.size[0]) / 2;

test('at 0 the book is exactly where it stands on the shelf', () => {
  for (const p of boxes()) {
    const pose = pulledPose(p, 0);
    pose.position.forEach((v, i) => expect(v).toBeCloseTo(p.local[i]));
    expect(pose.size).toEqual(p.size);
    expect(pose.rotation[1]).toBeCloseTo(0);
    expect(pose.rotation[2]).toBeCloseTo(p.tilt);
  }
});

test('at 1 the cover (right side) faces the front, with the spine on its left', () => {
  const turn = new Euler(...pulledPose(front(), 1).rotation);
  const cover = new Vector3(1, 0, 0).applyEuler(turn);
  const spine = new Vector3(0, 0, 1).applyEuler(turn);
  expect(cover.z).toBeCloseTo(1);
  expect(spine.x).toBeCloseTo(-1);
});

test('the book turns only once it is wholly out of the shelf, whatever its thickness', () => {
  for (const p of [front(1), front(10), leaning(), back()])
    for (const t of STEPS) {
      const pose = pulledPose(p, t);
      if (pose.rotation[1] !== 0) expect(pose.position[2] - reach(pose)).toBeGreaterThan(FRONT_EDGE);
    }
});

test('a leaning book stands up straight before it turns, its foot staying on the board', () => {
  const p = leaning();
  const foot = (t: number) => {
    const { position, size, rotation } = pulledPose(p, t);
    return position[1] - (size[0] * Math.sin(rotation[2]) + size[1] * Math.cos(rotation[2])) / 2;
  };
  for (const t of STEPS) {
    const { rotation } = pulledPose(p, t);
    if (rotation[1] !== 0) expect(rotation[2]).toBeCloseTo(0);
    else expect(foot(t)).toBeCloseTo(foot(0));
  }
});

test('a back book, drawn thin on the shelf, comes out at full depth', () => {
  const p = back();
  expect(p.size[2]).toBeLessThan(15);
  expect(pulledPose(p, 1).size).toEqual([p.size[0], p.size[1], 15]);
});

test('a book up to 5 cm thick never reaches someone standing against the shelf', () => {
  for (const p of [front(5), back()])
    for (const t of STEPS) {
      const pose = pulledPose(p, t);
      expect(pose.position[2] + reach(pose) - FRONT_EDGE).toBeLessThan(PLAYER_RADIUS_CM - 5);
    }
});

test('a time outside 0..1 counts as the nearest end', () => {
  const p = front();
  expect(pulledPose(p, -1)).toEqual(pulledPose(p, 0));
  expect(pulledPose(p, 2)).toEqual(pulledPose(p, 1));
});

test('a book takes 0.3 s to come out and 0.2 s to go back, and stops at the ends', () => {
  expect(stepPull(0, true, 0.15, false)).toBeCloseTo(0.5);
  expect(stepPull(0.9, true, 0.15, false)).toBe(1);
  expect(stepPull(1, false, 0.1, false)).toBeCloseTo(0.5);
  expect(stepPull(0.1, false, 0.1, false)).toBe(0);
});

test('with less motion a book is out or back at once', () => {
  expect(stepPull(0, true, 0.001, true)).toBe(1);
  expect(stepPull(1, false, 0.001, true)).toBe(0);
});

test('in the end the cover hangs close to the shelf, above the lower half of the neighbouring spines', () => {
  const p = front();
  const pose = pulledPose(p, 1);
  expect(pose.position[1] - pose.size[1] / 2).toBeGreaterThanOrEqual(p.local[1]);
  expect(pose.position[2] - reach(pose) - FRONT_EDGE).toBeLessThan(1);
});

describe('the foot of a book on the screen', () => {
  const SCREEN = { left: 10, top: 20, width: 800, height: 600 };
  /** A camera in metres, 1 m in front of the foot of `p`, looking along -z or +z. */
  const cameraAt = (x: number, y: number, z: number, yaw = 0) => {
    const c = new PerspectiveCamera(50, 800 / 600, 0.05, 100);
    c.position.set(x, y, z);
    c.rotation.set(0, yaw, 0);
    c.updateMatrixWorld();
    return c;
  };
  const p = front();
  const footY = p.local[1] - p.size[1] / 2;

  test('straight ahead it is the middle of the canvas', () => {
    const at = footOnScreen(p, cameraAt(p.local[0] / 100, footY / 100, FRONT_EDGE / 100 + 1), SCREEN)!;
    expect(at.x).toBeCloseTo(410);
    expect(at.y).toBeCloseTo(320);
  });

  test('seen from higher up it is lower on the screen', () => {
    const at = footOnScreen(p, cameraAt(p.local[0] / 100, footY / 100 + 0.2, FRONT_EDGE / 100 + 1), SCREEN)!;
    expect(at.y).toBeGreaterThan(320);
  });

  test('it follows a shelf that is moved, raised and turned', () => {
    const turned = { ...p, shelf: { ...shelf, position: { x: 100, z: 50 }, elevationCm: 30, rotationY: 90 } };
    // Turned a quarter, the front edge faces +x and the shelf's right side points to -z.
    const camera = cameraAt((100 + FRONT_EDGE) / 100 + 1, (30 + footY) / 100, (50 - p.local[0]) / 100, Math.PI / 2);
    const at = footOnScreen(turned, camera, SCREEN)!;
    expect(at.x).toBeCloseTo(410);
    expect(at.y).toBeCloseTo(320);
  });

  test('there is none when the foot is behind the camera', () => {
    expect(footOnScreen(p, cameraAt(p.local[0] / 100, footY / 100, FRONT_EDGE / 100 + 1, Math.PI), SCREEN)).toBeNull();
  });
});

test('a book shows its own cover and the spine image of its series', () => {
  const [v1, v2] = [1, 2].map((volume) => createBook({ title: 'Naruto', series: 'Naruto', volume, type: 'komik' }));
  const covers = { Naruto: 'spine' };
  const fronts = { [v1.id]: 'cover 1' };
  expect(picturesOf(v1, covers, fronts)).toEqual({ spine: 'spine', front: 'cover 1' });
  expect(picturesOf(v2, covers, fronts)).toEqual({ spine: 'spine', front: undefined });
  expect(picturesOf(createBook({ title: 'A', type: 'buku' }), covers, fronts)).toEqual({ spine: undefined, front: undefined });
});
