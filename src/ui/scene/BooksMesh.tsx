import { Text } from '@react-three/drei';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useUiStore } from '../../store/uiStore';
import { hitFirst, isClick, isDragging } from './clicks';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Color, Group, InstancedMesh, Matrix4, Object3D, SRGBColorSpace, Texture, TextureLoader, Vector3 } from 'three';
import { seriesKey } from '../../domain/covers';
import { booksInSlot } from '../../domain/placement';
import { canDoubleStack, columnCount, riserOf, slotRect } from '../../domain/shelves';
import type { Book, Layer, Shelf } from '../../domain/types';
import { BOOK_DEPTH, PAPER_COLOR, bandColor, heightFactor, leanBook, pageBlock, spineBands, type Band } from './bookLook';
import { picturesOf, sideFrame, sideLabel, splitByCover, splitSides, spineLabelText, volumeFontSize } from './covers3d';
import { backBookDepth, backBookZ, backSpace, riserBox } from './layers';
import { layoutBooksInSlot, type SlotBox } from './layout';
import { prefersReducedMotion } from './motion';
import { footOnScreen, pulledPose, stepPull } from './pull';

const LABEL_DISTANCE_M = 2.5;

export interface PlacedBook {
  book: Book;
  shelf: Shelf;
  /** Book center in shelf-local cm. */
  local: [number, number, number];
  size: [number, number, number];
  /** Lean around the shelf's z axis (radians, counter-clockwise seen from the front). */
  tilt: number;
  layer: Layer;
  /** The right-hand side (the cover) is in view: last book of a layer with room beside it, or the one it leans away from. */
  sideOpen: boolean;
}

/** Free width (cm) beside the last book from which its side counts as in view. */
const SIDE_OPEN_GAP = 1;

export interface Riser {
  shelf: Shelf;
  position: [number, number, number];
  size: [number, number, number];
}

/** Lay out one layer of a slot: books stand left to right, the last one leans when there is room. */
function placeLayer(
  out: PlacedBook[],
  byId: Map<string, Book>,
  shelf: Shelf,
  rect: SlotBox,
  inSlot: Book[],
  layer: Layer,
  depthAndZ: (bookDepth: number) => { depth: number; z: number },
) {
  if (!inSlot.length || rect.height <= 0) return;
  const boxes = layoutBooksInSlot(inSlot, rect);
  const shown = boxes.filter((b) => b.visible);
  // A layer with overflow is full: nothing can lean.
  const leanLast = shown.length === boxes.length;
  shown.forEach((box, i) => {
    const book = byId.get(box.id)!;
    const { depth, z } = depthAndZ(Math.max(2, Math.min(BOOK_DEPTH[book.type], shelf.depthCm - 2)));
    const height = box.height * heightFactor(book.id);
    const width = box.width * 0.96;
    const upright = { left: box.x - width / 2, bottom: box.y, width, height };
    const last = leanLast && i === shown.length - 1;
    const pose = last
      ? leanBook(upright, rect.x + rect.width, rect.y + rect.height)
      : { cx: box.x, cy: box.y + height / 2, tilt: 0 };
    const sideOpen = last && (pose.tilt > 0 || rect.x + rect.width - (upright.left + width) >= SIDE_OPEN_GAP);
    // Leaning away, the last book leaves the side of the one before it in view.
    if (last && pose.tilt > 0 && i > 0) out[out.length - 1].sideOpen = true;
    out.push({ book, shelf, local: [pose.cx, pose.cy, z], size: [width, height, depth], tilt: pose.tilt, layer, sideOpen });
  });
}

/** Every visible placed book with its shelf-local box, plus the risers under back layers that hold books. */
export function placedLayout(books: Book[], shelves: Shelf[]): { placed: PlacedBook[]; risers: Riser[] } {
  const placed: PlacedBook[] = [];
  const risers: Riser[] = [];
  const byId = new Map(books.map((b) => [b.id, b]));
  for (const shelf of shelves) {
    const double = canDoubleStack(shelf);
    for (let r = 0; r < shelf.rowHeightsCm.length; r++) {
      for (let c = 0; c < columnCount(shelf, r); c++) {
        const slot = { shelfId: shelf.id, row: r, col: c };
        const rect = slotRect(shelf, r, c);
        const start = placed.length;
        // Front layer: flush with the front edge, as before.
        placeLayer(placed, byId, shelf, rect, booksInSlot(books, slot, 'depan'), 'depan', (d) => ({
          depth: d,
          z: shelf.depthCm / 2 - d / 2 - 1,
        }));
        const back = double ? booksInSlot(books, slot, 'belakang') : [];
        if (!back.length) continue;
        const frontDeepest = Math.max(0, ...placed.slice(start).map((p) => p.size[2]));
        const space = backSpace(shelf, frontDeepest);
        const riser = riserOf(shelf);
        const backRect = { ...rect, y: rect.y + riser, height: Math.max(0, rect.height - riser) };
        placeLayer(placed, byId, shelf, backRect, back, 'belakang', (d) => {
          const depth = backBookDepth(d, space);
          return { depth, z: backBookZ(depth, space) };
        });
        const box = riserBox(rect, space, riser);
        if (box) risers.push({ shelf, ...box });
      }
    }
  }
  return { placed, risers };
}

/** Every visible placed book with its shelf-local box. */
export function placedBookBoxes(books: Book[], shelves: Shelf[]): PlacedBook[] {
  return placedLayout(books, shelves).placed;
}

const dummy = new Object3D();
const shelfMatrix = new Matrix4();
const bookMatrix = new Matrix4();
const partMatrix = new Matrix4();
const tmp = new Color();

function shelfWorld(s: Shelf, m: Matrix4) {
  dummy.position.set(s.position.x, s.elevationCm, s.position.z);
  dummy.rotation.set(0, (s.rotationY * Math.PI) / 180, 0);
  dummy.scale.set(1, 1, 1);
  dummy.updateMatrix();
  return m.copy(dummy.matrix);
}

const NO_COVERS: Record<string, string> = {};
const HIGHLIGHT = '#ffd54a';
const NONE: ReadonlySet<string> = new Set();

/** Book frame in world space: shelf -> book centre -> lean. */
function bookWorld(p: PlacedBook, out: Matrix4) {
  shelfWorld(p.shelf, shelfMatrix);
  dummy.position.set(...p.local);
  dummy.rotation.set(0, 0, p.tilt);
  dummy.scale.set(1, 1, 1);
  dummy.updateMatrix();
  return out.multiplyMatrices(shelfMatrix, dummy.matrix);
}

export function BooksMesh({
  books,
  shelves,
  highlightId,
  covers = NO_COVERS,
  fronts = NO_COVERS,
  pickable = false,
}: {
  books: Book[];
  shelves: Shelf[];
  highlightId?: string | null;
  covers?: Record<string, string>;
  /** Front covers by book id, shown on open book sides. */
  fronts?: Record<string, string>;
  /** While exploring: books can be pointed at and clicked to show their card. */
  pickable?: boolean;
}) {
  const pointedId = useUiStore((s) => (pickable ? (s.exploreCard?.bookId ?? null) : null));
  // Books out of the shelf: the one pointed at, and the ones still on their way back. Their place on the shelf is empty.
  const [away, setAway] = useState(NONE);
  if (pointedId && !away.has(pointedId)) setAway(new Set([...away, pointedId]));
  if (!pickable && away.size) setAway(NONE);
  const onBack = useCallback((id: string) => setAway((a) => new Set([...a].filter((x) => x !== id))), []);
  const { placed, risers } = useMemo(() => placedLayout(books, shelves), [books, shelves]);
  const { plain, covered } = useMemo(() => splitByCover(placed, covers, highlightId), [placed, covers, highlightId]);
  const sides = useMemo(() => splitSides(placed, fronts, highlightId, away), [placed, fronts, highlightId, away]);
  const ref = useRef<InstancedMesh>(null);
  const bandsRef = useRef<InstancedMesh>(null);
  const capacity = Math.max(1, placed.length);
  // A page block per book, two spine bands per plain spine, four frame strips per plain open side.
  const bandCapacity = Math.max(1, placed.length + plain.length * 2 + sides.plain.length * 4);

  useLayoutEffect(() => {
    const mesh = ref.current;
    const bands = bandsRef.current;
    if (!mesh || !bands) return;
    // Every book body; spine images are laid over the front face separately.
    const here = placed.filter((p) => !away.has(p.book.id));
    here.forEach((p, i) => {
      bookWorld(p, bookMatrix);
      mesh.setMatrixAt(i, partMatrix.multiplyMatrices(bookMatrix, partMatrix.makeScale(...p.size)));
      mesh.setColorAt(i, tmp.set(p.book.id === highlightId ? HIGHLIGHT : p.book.color));
    });
    // Spine bands on books without an image, and a frame on open sides without a front cover.
    let n = 0;
    const strips = (list: PlacedBook[], shape: (size: [number, number, number]) => Band[], paper = false) =>
      list.forEach((p) => {
        if (away.has(p.book.id)) return;
        bookWorld(p, bookMatrix);
        const color = paper ? PAPER_COLOR : bandColor(p.book.id === highlightId ? HIGHLIGHT : p.book.color);
        for (const band of shape(p.size)) {
          dummy.position.set(...band.position);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(...band.size);
          dummy.updateMatrix();
          bands.setMatrixAt(n, partMatrix.multiplyMatrices(bookMatrix, dummy.matrix));
          bands.setColorAt(n++, tmp.set(color));
        }
      });
    strips(placed, (size) => [pageBlock(size)], true);
    strips(plain, spineBands);
    strips(sides.plain, sideFrame);
    mesh.count = here.length;
    bands.count = n;
    for (const m of [mesh, bands]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
    }
  }, [placed, plain, sides, highlightId, away]);

  return (
    <>
      {pickable && <BookPicker placed={placed} />}
      <instancedMesh key={capacity} ref={ref} args={[undefined, undefined, capacity]} castShadow raycast={() => null}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.7} />
      </instancedMesh>
      <instancedMesh key={`bands-${bandCapacity}`} ref={bandsRef} args={[undefined, undefined, bandCapacity * 2]} raycast={() => null}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.6} />
      </instancedMesh>
      {[...covered].map(([key, items]) => (
        <CoveredSpines key={key} items={items} image={covers[key]} highlightId={highlightId} away={away} />
      ))}
      {[...sides.covered].map(([bookId, p]) => (
        <CoveredSpines key={`side-${bookId}`} items={[p]} image={fronts[bookId]} face="side" away={away} />
      ))}
      <SpineLabels placed={placed} shelves={shelves} covers={covers} away={away} />
      <SideLabels items={sides.plain} shelves={shelves} away={away} />
      {placed
        .filter((p) => away.has(p.book.id))
        .map((p) => (
          <PulledBook
            key={p.book.id}
            p={p}
            out={p.book.id === pointedId}
            {...picturesOf(p.book, covers, fronts)}
            highlighted={p.book.id === highlightId}
            onBack={onBack}
          />
        ))}
      {risers.map((r, i) => (
        <group key={`riser-${r.shelf.id}-${i}`} position={[r.shelf.position.x, r.shelf.elevationCm, r.shelf.position.z]} rotation-y={(r.shelf.rotationY * Math.PI) / 180}>
          <mesh position={r.position} castShadow receiveShadow raycast={() => null}>
            <boxGeometry args={r.size} />
            <meshStandardMaterial color={bandColor(r.shelf.color)} roughness={0.8} />
          </mesh>
        </group>
      ))}
    </>
  );
}

/**
 * A book on its way out of the shelf, in front of it, or on its way back; `onBack` tells when it stands in its place again.
 * The parts are the ones used on the shelf, drawn for a copy of the book that stands at the origin.
 */
function PulledBook({
  p,
  out,
  spine,
  front,
  highlighted,
  onBack,
}: {
  p: PlacedBook;
  out: boolean;
  /** The series' spine image. */
  spine?: string;
  /** The book's own front cover. */
  front?: string;
  highlighted: boolean;
  onBack(id: string): void;
}) {
  const pinned = useUiStore((s) => !!s.exploreCard?.pinned && s.exploreCard.bookId === p.book.id);
  const ref = useRef<Group>(null);
  const t = useRef(0);
  const [reduced] = useState(prefersReducedMotion);
  const loose = useMemo<PlacedBook>(
    () => ({ ...p, shelf: { ...p.shelf, position: { x: 0, z: 0 }, elevationCm: 0, rotationY: 0 }, local: [0, 0, 0], size: pulledPose(p, 1).size, tilt: 0 }),
    [p],
  );
  const items = useMemo(() => [loose], [loose]);
  const color = highlighted ? HIGHLIGHT : p.book.color;

  useFrame(({ camera, size }, delta) => {
    t.current = stepPull(t.current, out, Math.min(delta, 0.1), reduced);
    const pose = pulledPose(p, t.current);
    ref.current?.position.set(...pose.position);
    ref.current?.rotation.set(...pose.rotation);
    // On the shelf the book may be drawn thinner than it is.
    ref.current?.scale.set(1, 1, pose.size[2] / loose.size[2]);
    if (t.current === 0 && !out) onBack(p.book.id);
    // The card stays under the book while you turn or walk.
    const { exploreCard: card, setExploreCard } = useUiStore.getState();
    const at = card?.bookId === p.book.id ? footOnScreen(p, camera, size) : null;
    if (card && at && Math.hypot(at.x - card.x, at.y - card.y) > 0.5) setExploreCard({ ...card, ...at });
  });

  return (
    <group position={[p.shelf.position.x, p.shelf.elevationCm, p.shelf.position.z]} rotation-y={(p.shelf.rotationY * Math.PI) / 180}>
      <group ref={ref}>
        <mesh castShadow raycast={() => null}>
          <boxGeometry args={loose.size} />
          <meshStandardMaterial color={color} roughness={0.7} />
        </mesh>
        {/* A click on a pinned book is for that book, not for what is behind it. */}
        <mesh position={pageBlock(loose.size).position} raycast={() => null}>
          <boxGeometry args={pageBlock(loose.size).size} />
          <meshStandardMaterial color={PAPER_COLOR} roughness={0.6} />
        </mesh>
        {pinned && (
          <mesh visible={false} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
            <boxGeometry args={loose.size} />
          </mesh>
        )}
        {spine && !highlighted && <CoveredSpines items={items} image={spine} />}
        {front && <CoveredSpines items={items} image={front} face="side" />}
        {[...(spine && !highlighted ? [] : spineBands(loose.size)), ...(front ? [] : sideFrame(loose.size))].map((band, i) => (
          <mesh key={i} position={band.position} raycast={() => null}>
            <boxGeometry args={band.size} />
            <meshStandardMaterial color={bandColor(color)} roughness={0.6} />
          </mesh>
        ))}
        {loose.size[0] >= 1 && <SpineLabel p={loose} hasCover={!!spine} />}
        {!front && <SideLabel p={loose} />}
      </group>
    </group>
  );
}

/**
 * What the pointer touches while exploring: an unseen box at every book's place on the shelf.
 * It is apart from the drawn books, so a book can move or hide without changing what is pointed at.
 */
function BookPicker({ placed }: { placed: PlacedBook[] }) {
  const gl = useThree((s) => s.gl);
  const ref = useRef<InstancedMesh>(null);
  const capacity = Math.max(1, placed.length);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    placed.forEach((p, i) => {
      bookWorld(p, bookMatrix);
      mesh.setMatrixAt(i, partMatrix.multiplyMatrices(bookMatrix, partMatrix.makeScale(...p.size)));
    });
    mesh.count = placed.length;
    mesh.computeBoundingSphere();
  }, [placed]);

  const placedAt = (e: ThreeEvent<PointerEvent | MouseEvent>) => (e.instanceId === undefined ? undefined : placed[e.instanceId]);
  const show = (e: ThreeEvent<PointerEvent | MouseEvent>, p: PlacedBook, pinned: boolean) => {
    const pointer = { x: e.nativeEvent.clientX, y: e.nativeEvent.clientY };
    const at = footOnScreen(p, e.camera, gl.domElement.getBoundingClientRect()) ?? pointer;
    useUiStore.getState().setExploreCard({ bookId: p.book.id, ...at, pinned });
  };
  const onMove = (e: ThreeEvent<PointerEvent>) => {
    if (isDragging(e)) return;
    const p = placedAt(e);
    // A book behind a shelf board is not pointed at through it.
    if (!p || !hitFirst(e)) return;
    e.stopPropagation();
    if (!useUiStore.getState().exploreCard?.pinned) show(e, p, false);
  };
  const onOut = () => {
    const ui = useUiStore.getState();
    if (ui.exploreCard && !ui.exploreCard.pinned) ui.setExploreCard(null);
  };
  const onPick = (e: ThreeEvent<MouseEvent>) => {
    const p = placedAt(e);
    if (!p || !hitFirst(e)) return;
    e.stopPropagation();
    if (isClick(e)) show(e, p, true);
  };

  // Not visible, so never drawn; the pointer is still tested against it.
  return (
    <instancedMesh
      key={capacity}
      ref={ref}
      args={[undefined, undefined, capacity]}
      visible={false}
      onPointerMove={onMove}
      onPointerOut={onOut}
      onClick={onPick}
    >
      <boxGeometry args={[1, 1, 1]} />
      <meshBasicMaterial />
    </instancedMesh>
  );
}

/**
 * One series' picture laid just outside a face of each of its books: the spine image on the spine,
 * or the front cover on the right side. Seen from the right, the cover's left edge is at the spine.
 */
function CoveredSpines({
  items,
  image,
  highlightId,
  face = 'spine',
  away = NONE,
}: {
  items: PlacedBook[];
  image: string;
  highlightId?: string | null;
  face?: 'spine' | 'side';
  /** Books out of the shelf, left out here. */
  away?: ReadonlySet<string>;
}) {
  const ref = useRef<InstancedMesh>(null);
  const capacity = Math.max(1, items.length);
  // Null until the picture is there: the book shows its own colour instead of a black or white flash.
  const [texture, setTexture] = useState<Texture | null>(null);
  useEffect(() => {
    let wanted = true;
    const t = new TextureLoader().load(image, () => wanted && setTexture(t));
    t.colorSpace = SRGBColorSpace;
    return () => {
      wanted = false;
      setTexture(null);
      t.dispose();
    };
  }, [image]);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const here = items.filter((p) => !away.has(p.book.id));
    here.forEach((p, i) => {
      bookWorld(p, bookMatrix);
      const [w, h, d] = p.size;
      if (face === 'spine') {
        dummy.position.set(0, 0, d / 2 + 0.03);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(w, h, 1);
      } else {
        // A quarter turn faces the plane right; its left edge then sits at the front, by the spine.
        dummy.position.set(w / 2 + 0.03, 0, 0);
        dummy.rotation.set(0, Math.PI / 2, 0);
        dummy.scale.set(d, h, 1);
      }
      dummy.updateMatrix();
      mesh.setMatrixAt(i, partMatrix.multiplyMatrices(bookMatrix, dummy.matrix));
      // A book highlighted from search glows warm; others show the picture as it is.
      mesh.setColorAt(i, tmp.set(p.book.id === highlightId ? '#ffe9a0' : '#ffffff'));
    });
    mesh.count = here.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items, highlightId, face, away, texture]);

  if (!texture) return null;

  return (
    <instancedMesh key={capacity} ref={ref} args={[undefined, undefined, capacity]} raycast={() => null}>
      <planeGeometry args={[1, 1]} />
      <meshStandardMaterial map={texture} roughness={0.75} />
    </instancedMesh>
  );
}

/** Ids of shelves close to the camera, checked a few times a second: text is drawn only there (it is expensive). */
function useNearShelves(shelves: Shelf[]): Set<string> {
  const [near, setNear] = useState<Set<string>>(new Set());
  const acc = useRef(0);
  const v = useMemo(() => new Vector3(), []);

  useFrame(({ camera }, delta) => {
    acc.current += delta;
    if (acc.current < 0.4) return;
    acc.current = 0;
    const next = new Set<string>();
    for (const s of shelves) {
      v.set(s.position.x / 100, s.elevationCm / 100 + 0.8, s.position.z / 100);
      if (v.distanceTo(camera.position) < LABEL_DISTANCE_M) next.add(s.id);
    }
    const same = next.size === near.size && [...next].every((id) => near.has(id));
    if (!same) setNear(next);
  });
  return near;
}

/** Spine text only for shelves close to the camera. */
function SpineLabels({
  placed,
  shelves,
  covers,
  away,
}: {
  placed: PlacedBook[];
  shelves: Shelf[];
  covers: Record<string, string>;
  away: ReadonlySet<string>;
}) {
  const near = useNearShelves(shelves);
  return (
    <>
      {placed
        .filter((p) => near.has(p.shelf.id) && p.size[0] >= 1)
        .map((p) => (
          <SpineLabel key={p.book.id} p={p} hasCover={!!covers[seriesKey(p.book)]} hidden={away.has(p.book.id)} />
        ))}
    </>
  );
}

/** `hidden` keeps the laid-out text, so it is there the moment the book is back. */
const SpineLabel = memo(function SpineLabel({ p, hasCover, hidden = false }: { p: PlacedBook; hasCover: boolean; hidden?: boolean }) {
  const text = spineLabelText(p.book, hasCover);
  const at: [number, number, number] = [p.shelf.position.x, p.shelf.elevationCm, p.shelf.position.z];
  const turn = (p.shelf.rotationY * Math.PI) / 180;
  if (hasCover && p.book.volume !== undefined) {
    // Volume number, upright near the foot of the spine, on a dark band so it reads over the picture.
    const size = volumeFontSize(p.size[0], text);
    return (
      <group visible={!hidden} position={at} rotation-y={turn}>
        <group position={[p.local[0], p.local[1], p.local[2] + p.size[2] / 2 + 0.06]} rotation-z={p.tilt}>
          <mesh position={[0, -p.size[1] * 0.35, 0]}>
            <planeGeometry args={[p.size[0] * 0.92, size * 1.3]} />
            <meshBasicMaterial color="#000000" transparent opacity={0.6} />
          </mesh>
          <Text position={[0, -p.size[1] * 0.35, 0.02]} fontSize={size} color="#ffffff" anchorX="center" anchorY="middle">
            {text}
          </Text>
        </group>
      </group>
    );
  }
  return (
    <group visible={!hidden} position={at} rotation-y={turn}>
      <Text
        position={[p.local[0], p.local[1], p.local[2] + p.size[2] / 2 + 0.05]}
        rotation-z={p.tilt - Math.PI / 2}
        fontSize={Math.min(p.size[0] * 0.55, 1.4)}
        maxWidth={p.size[1] - 2.6}
        color={readableOn(p.book.color)}
        anchorX="center"
        anchorY="middle"
        overflowWrap="break-word"
        whiteSpace="nowrap"
        clipRect={[-(p.size[1] - 2.6) / 2, -p.size[0], (p.size[1] - 2.6) / 2, p.size[0]]}
      >
        {text}
      </Text>
    </group>
  );
});

/** Title and volume printed on plain open covers, only on shelves close to the camera. */
function SideLabels({ items, shelves, away }: { items: PlacedBook[]; shelves: Shelf[]; away: ReadonlySet<string> }) {
  const near = useNearShelves(shelves);
  return (
    <>
      {items
        .filter((p) => near.has(p.shelf.id))
        .map((p) => (
          <SideLabel key={p.book.id} p={p} hidden={away.has(p.book.id)} />
        ))}
    </>
  );
}

const SideLabel = memo(function SideLabel({ p, hidden = false }: { p: PlacedBook; hidden?: boolean }) {
  const [w, h, d] = p.size;
  const { title, volume } = sideLabel(p.book);
  const color = readableOn(p.book.color);
  const room = d - 2.4;
  return (
    <group visible={!hidden} position={[p.shelf.position.x, p.shelf.elevationCm, p.shelf.position.z]} rotation-y={(p.shelf.rotationY * Math.PI) / 180}>
      <group position={p.local} rotation-z={p.tilt}>
        {/* A quarter turn faces the text right, reading from the spine edge backwards. */}
        <group position={[w / 2 + 0.06, 0, 0]} rotation-y={Math.PI / 2}>
          <Text
            position={[0, h * 0.25, 0]}
            fontSize={Math.min(1.6, room * 0.16)}
            maxWidth={room}
            textAlign="center"
            color={color}
            anchorX="center"
            anchorY="middle"
          >
            {title}
          </Text>
          {volume && (
            <Text position={[0, -h * 0.3, 0]} fontSize={Math.min(1.1, room * 0.11)} color={color} anchorX="center" anchorY="middle">
              {volume}
            </Text>
          )}
        </group>
      </group>
    </group>
  );
});

function readableOn(hex: string): string {
  tmp.set(hex);
  const l = 0.2126 * tmp.r + 0.7152 * tmp.g + 0.0722 * tmp.b;
  return l > 0.5 ? '#1d1a16' : '#f6f1e7';
}
