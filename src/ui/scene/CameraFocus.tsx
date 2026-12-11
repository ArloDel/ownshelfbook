import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Vector3 } from 'three';
import { columnCount, shelfSize, slotRect } from '../../domain/shelves';
import type { Shelf } from '../../domain/types';
import { useDataStore } from '../../store/dataStore';
import { useUiStore } from '../../store/uiStore';
import { placedBookBoxes } from './BooksMesh';
import { prefersReducedMotion } from './motion';

const DURATION = 0.7;

/** Seconds for the camera flight; 0 = jump straight there. */
export const focusDuration = (reducedMotion: boolean) => (reducedMotion ? 0 : DURATION);

const BOOK_DISTANCE = 0.6;

/** Where the camera stands to look at a book: in front of the shelf, close by. `local` is the book centre in shelf-local cm. */
export function bookView(shelf: Pick<Shelf, 'position' | 'elevationCm' | 'rotationY'>, [x, y, z]: [number, number, number], distance = BOOK_DISTANCE) {
  const rot = (shelf.rotationY * Math.PI) / 180;
  const [c, s] = [Math.cos(rot), Math.sin(rot)];
  const target = new Vector3(shelf.position.x + x * c + z * s, shelf.elevationCm + y, shelf.position.z - x * s + z * c).divideScalar(100);
  const front = new Vector3(s, 0.15, c).normalize();
  return { target, position: target.clone().addScaledVector(front, distance) };
}

/**
 * Where the camera stands to look at one slot: in front of its middle, just far enough to see all of it.
 * `aspect` is the view's width / height: a narrow view shows less across, so the camera steps back.
 */
export function slotView(shelf: Shelf, row: number, col: number, aspect = 1) {
  const rect = slotRect(shelf, row, col);
  // A 50° view shows about 0.93 × its distance top to bottom: 1.6 × the slot leaves a margin around it.
  const distance = Math.max(0.4, (Math.max(rect.height, rect.width / aspect) / 100) * 1.6);
  return bookView(shelf, [rect.x + rect.width / 2, rect.y + rect.height / 2, 0], distance);
}

interface Controls {
  target: Vector3;
  update(): void;
}

/**
 * Flies the camera to the shelf named by `focusShelfId`, then clears it: close to the lit book when it stands there,
 * else close to the selected slot when it is on that shelf, else to the whole shelf.
 */
export function CameraFocus() {
  const focusShelfId = useUiStore((s) => s.focusShelfId);
  const controls = useThree((s) => s.controls) as unknown as Controls | null;
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const anim = useRef<{ t: number; fromPos: Vector3; toPos: Vector3; fromTarget: Vector3; toTarget: Vector3 } | null>(null);

  useEffect(() => {
    if (!focusShelfId || !controls) return;
    const shelf = useDataStore.getState().shelves.find((s) => s.id === focusShelfId);
    if (!shelf) return;
    const { books, shelves } = useDataStore.getState();
    const lit = useUiStore.getState().highlightBookId;
    const book = lit ? placedBookBoxes(books, shelves).find((p) => p.book.id === lit && p.shelf.id === shelf.id) : undefined;
    const slot = useUiStore.getState().selectedSlot;
    let view;
    if (book) view = bookView(shelf, book.local);
    else if (slot?.shelfId === shelf.id && slot.col < columnCount(shelf, slot.row)) view = slotView(shelf, slot.row, slot.col, size.width / size.height);
    else {
      const { width, height } = shelfSize(shelf);
      const target = new Vector3(shelf.position.x / 100, (shelf.elevationCm + height / 2) / 100, shelf.position.z / 100);
      const rot = (shelf.rotationY * Math.PI) / 180;
      const distance = Math.max(1.1, (Math.max(width, height) / 100) * 1.4);
      const front = new Vector3(Math.sin(rot), 0.15, Math.cos(rot)).normalize();
      view = { target, position: target.clone().addScaledVector(front, distance) };
    }
    anim.current = {
      t: 0,
      fromPos: camera.position.clone(),
      toPos: view.position,
      fromTarget: controls.target.clone(),
      toTarget: view.target,
    };
  }, [focusShelfId, controls, camera, size]);

  useFrame((_, delta) => {
    const a = anim.current;
    if (!a || !controls) return;
    const duration = focusDuration(prefersReducedMotion());
    a.t = duration === 0 ? 1 : Math.min(1, a.t + delta / duration);
    const k = 1 - Math.pow(1 - a.t, 3);
    camera.position.lerpVectors(a.fromPos, a.toPos, k);
    controls.target.lerpVectors(a.fromTarget, a.toTarget, k);
    controls.update();
    if (a.t >= 1) {
      anim.current = null;
      useUiStore.getState().focusShelf(null);
    }
  });

  return null;
}
