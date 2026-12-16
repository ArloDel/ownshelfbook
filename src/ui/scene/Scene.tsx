import { OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Plane, Vector3 } from 'three';
import { clampShelfToRoom, overlappingIds, snapPosition } from '../../domain/shelves';
import { blocksWalk, sanitizeFurniture } from '../../domain/furniture';
import type { Furniture, Shelf } from '../../domain/types';
import { useDataStore } from '../../store/dataStore';
import { useUiStore } from '../../store/uiStore';
import { BooksMesh } from './BooksMesh';
import { FurnitureMesh } from './FurnitureMesh';
import { CameraFocus } from './CameraFocus';
import { ShelfSpots } from './ShelfSpots';
import { ExploreControls } from './ExploreControls';
import { Lights } from './Lights';
import { RoomMesh } from './RoomMesh';
import { ShelfMesh } from './ShelfMesh';
import { setPhotoTaker } from './photo';
import { SlotHits } from './SlotHits';
import { hitFirst, isClick } from './clicks';

const FLOOR = new Plane(new Vector3(0, 1, 0), 0);
const TINT_SELECTED = '#2f8a6d';
const BACKGROUND = '#e9e2d6';
const NIGHT_BACKGROUND = '#14161d';
const background = (night: boolean) => (night ? NIGHT_BACKGROUND : BACKGROUND);
const TINT_OVERLAP = '#d0392b';

interface Drag {
  kind: 'shelf' | 'furniture';
  id: string;
  offset: { x: number; z: number };
}

function SceneContent() {
  const room = useDataStore((s) => s.room);
  const shelves = useDataStore((s) => s.shelves);
  const furniture = useDataStore((s) => s.furniture);
  const openings = useDataStore((s) => s.openings);
  const updateFurniture = useDataStore((s) => s.updateFurniture);
  const books = useDataStore((s) => s.books);
  const covers = useDataStore((s) => s.covers);
  const fronts = useDataStore((s) => s.fronts);
  const updateShelf = useDataStore((s) => s.updateShelf);
  const mode = useUiStore((s) => s.mode);
  const selectedShelfId = useUiStore((s) => s.selectedShelfId);
  const selectShelf = useUiStore((s) => s.selectShelf);
  const selectedFurnitureId = useUiStore((s) => s.selectedFurnitureId);
  const selectFurniture = useUiStore((s) => s.selectFurniture);
  const highlightId = useUiStore((s) => s.highlightBookId);
  const selectedSlot = useUiStore((s) => s.selectedSlot);
  const selectSlot = useUiStore((s) => s.selectSlot);
  const exploring = useUiStore((s) => s.exploring);
  // While exploring, a floor click is a spot to walk to; ExploreControls reads it each frame.
  const walkTarget = useRef<{ x: number; z: number } | null>(null);
  const walkTo = (p: { x: number; z: number }) => {
    walkTarget.current = p;
    useUiStore.getState().setExploreCard(null);
  };

  const controls = useThree((s) => s.controls) as unknown as { enabled: boolean } | null;
  const { raycaster, pointer, camera } = useThree();
  const drag = useRef<Drag | null>(null);
  const [preview, setPreview] = useState<{ kind: 'shelf' | 'furniture'; id: string; x: number; z: number } | null>(null);
  const hit = useMemo(() => new Vector3(), []);
  const previewRef = useRef(preview);
  previewRef.current = preview;

  const shown: Shelf[] = useMemo(
    () => (preview?.kind === 'shelf' ? shelves.map((s) => (s.id === preview.id ? { ...s, position: { x: preview.x, z: preview.z } } : s)) : shelves),
    [shelves, preview],
  );
  const shownFurniture: Furniture[] = useMemo(
    () => (preview?.kind === 'furniture' ? furniture.map((f) => (f.id === preview.id ? { ...f, position: { x: preview.x, z: preview.z } } : f)) : furniture),
    [furniture, preview],
  );
  const overlaps = useMemo(() => overlappingIds(shown), [shown]);

  const floorPointCm = () => {
    raycaster.setFromCamera(pointer, camera);
    return raycaster.ray.intersectPlane(FLOOR, hit) ? { x: hit.x * 100, z: hit.z * 100 } : null;
  };

  useFrame(() => {
    const d = drag.current;
    if (!d) return;
    const p = floorPointCm();
    const item = d.kind === 'shelf' ? shelves.find((s) => s.id === d.id) : furniture.find((f) => f.id === d.id);
    if (!p || !item) return;
    const moved = { ...item, position: snapPosition({ x: p.x + d.offset.x, z: p.z + d.offset.z }) };
    const pos = d.kind === 'shelf' ? clampShelfToRoom(moved as Shelf, room).position : sanitizeFurniture(moved as Furniture, room).position;
    if (!preview || preview.x !== pos.x || preview.z !== pos.z) setPreview({ kind: d.kind, id: d.id, ...pos });
  });

  useEffect(() => {
    const up = () => {
      const d = drag.current;
      if (!d) return;
      drag.current = null;
      if (controls) controls.enabled = true;
      document.body.style.cursor = '';
      const p = previewRef.current;
      if (p) {
        const save = p.kind === 'shelf' ? updateShelf : updateFurniture;
        void save(p.id, { position: { x: p.x, z: p.z } }).then(() => setPreview(null));
      }
    };
    window.addEventListener('pointerup', up);
    return () => window.removeEventListener('pointerup', up);
  }, [controls, updateShelf, updateFurniture]);

  const onShelfDown = (shelf: Shelf) => (e: ThreeEvent<PointerEvent>) => {
    if (exploring) {
      // Clicking a shelf body while exploring only lets go of a pinned book card.
      if (useUiStore.getState().exploreCard?.pinned) useUiStore.getState().setExploreCard(null);
      return;
    }
    if (mode !== 'tata' || e.button !== 0) return;
    e.stopPropagation();
    selectShelf(shelf.id);
    const p = floorPointCm();
    if (!p) return;
    drag.current = { kind: 'shelf', id: shelf.id, offset: { x: shelf.position.x - p.x, z: shelf.position.z - p.z } };
    if (controls) controls.enabled = false;
    document.body.style.cursor = 'grabbing';
  };

  const onFurnitureDown = (item: Furniture) => (e: ThreeEvent<PointerEvent>) => {
    // Outside Tata nothing happens and the event is not stopped, so slot clicks still reach SlotHits.
    if (exploring) {
      // Like a shelf body, it lets go of a pinned book card; the event is not stopped.
      if (useUiStore.getState().exploreCard?.pinned) useUiStore.getState().setExploreCard(null);
      return;
    }
    if (mode !== 'tata' || e.button !== 0) return;
    e.stopPropagation();
    selectFurniture(item.id);
    const p = floorPointCm();
    if (!p) return;
    drag.current = { kind: 'furniture', id: item.id, offset: { x: item.position.x - p.x, z: item.position.z - p.z } };
    if (controls) controls.enabled = false;
    document.body.style.cursor = 'grabbing';
  };

  // A rug (or other thing you can walk over) must not swallow a click-to-walk on the floor under it.
  const onFurnitureClick = (item: Furniture) => (e: ThreeEvent<MouseEvent>) => {
    if (!exploring || blocksWalk(item) || !hitFirst(e) || !isClick(e)) return;
    e.stopPropagation();
    walkTo({ x: e.point.x * 100, z: e.point.z * 100 });
  };

  return (
    <>
      <Lights />
      <ShelfSpots shelves={shown} books={books} />
      <group scale={0.01}>
        <RoomMesh room={room} openings={openings} showGrid={mode === 'tata' && !exploring} closed={exploring} onFloorClick={(p) => (exploring ? walkTo(p) : mode === 'tata' && selectShelf(null))} />
        {shown.map((s) => (
          <ShelfMesh
            key={s.id}
            shelf={s}
            tint={mode !== 'tata' || exploring ? null : overlaps.has(s.id) ? TINT_OVERLAP : s.id === selectedShelfId ? TINT_SELECTED : null}
            onPointerDown={onShelfDown(s)}
          >
            {mode === 'isi' && !exploring && <SlotHits shelf={s} books={books} selected={selectedSlot} onSelect={selectSlot} />}
          </ShelfMesh>
        ))}
        {shownFurniture.map((f) => (
          <FurnitureMesh
            key={f.id}
            item={f}
            tint={mode === 'tata' && !exploring && f.id === selectedFurnitureId ? TINT_SELECTED : null}
            onPointerDown={onFurnitureDown(f)}
            onClick={onFurnitureClick(f)}
          />
        ))}
        <BooksMesh books={books} shelves={shown} highlightId={highlightId} covers={covers} fronts={fronts} pickable={exploring} />
      </group>
      {exploring ? <ExploreControls walkTarget={walkTarget} /> : <CameraFocus />}
      <OrbitControls
        enabled={!exploring}
        makeDefault
        // The first touch on the room puts out a book lit by search.
        onStart={() => useUiStore.getState().highlightBookId && useUiStore.getState().focusBook(null)}
        target={[0, 0.8, 0]}
        maxPolarAngle={Math.PI / 2 - 0.05}
        minDistance={0.3}
        maxDistance={15}
      />
    </>
  );
}

/** Lets the "Foto rak" button take a picture: render a fresh frame and read it back before the buffer clears. */
function PhotoTaker() {
  const { gl, scene, camera } = useThree();
  useEffect(
    () =>
      setPhotoTaker(async () => {
        gl.render(scene, camera);
        // The page colour behind the canvas is CSS, not part of the frame: paint it under the picture.
        const src = gl.domElement;
        const out = document.createElement('canvas');
        out.width = src.width;
        out.height = src.height;
        const ctx = out.getContext('2d');
        if (!ctx) return null;
        ctx.fillStyle = background(useUiStore.getState().night);
        ctx.fillRect(0, 0, out.width, out.height);
        ctx.drawImage(src, 0, 0);
        return new Promise<Blob | null>((resolve) => out.toBlob(resolve, 'image/png'));
      }),
    [gl, scene, camera],
  );
  return null;
}

export function Scene() {
  const room = useDataStore.getState().room;
  const night = useUiStore((s) => s.night);
  return (
    <Canvas
      shadows="soft"
      camera={{ position: [room.widthCm / 200, 1.9, room.depthCm / 100], fov: 50, near: 0.05, far: 100 }}
      style={{ background: background(night) }}
      // A click on nothing interactive (a wall, the ceiling) lets go of a pinned book card.
      onPointerMissed={() => {
        const ui = useUiStore.getState();
        if (ui.exploring && ui.exploreCard?.pinned) ui.setExploreCard(null);
      }}
    >
      <SceneContent />
      <PhotoTaker />
    </Canvas>
  );
}
