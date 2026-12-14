import { useFrame, useThree, type RootState } from '@react-three/fiber';
import { useEffect, useRef, type MutableRefObject } from 'react';
import { Vector3 } from 'three';
import { blocksWalk } from '../../domain/furniture';
import { useDataStore } from '../../store/dataStore';
import { useUiStore } from '../../store/uiStore';
import { prefersReducedMotion } from './motion';
import {
  bobOffset,
  eyeHeightCm,
  isTypingTarget,
  look,
  moveWithCollision,
  RUN_SPEED_CM,
  startPoint,
  stepBob,
  stepEye,
  stepToward,
  WALK_SPEED_CM,
  walkKey,
  walkStraight,
  type Bob,
  type Floor,
} from './walk';

interface Orbit {
  target: Vector3;
  update(): void;
}

/**
 * First-person walking while exploring: keys walk, the locked mouse (or a drag) looks, a clicked floor spot is walked to.
 * The orbit controls stay mounted but disabled; on leaving, the orbit camera comes back as it was.
 */
export function ExploreControls({ walkTarget }: { walkTarget: MutableRefObject<Floor | null> }) {
  const camera = useThree((s) => s.camera);
  const dom = useThree((s) => s.gl.domElement);
  const orbit = useThree((s) => s.controls) as unknown as Orbit | null;
  const get = useThree((s) => s.get);
  const pos = useRef<Floor>({ x: 0, z: 0 });
  const view = useRef({ yaw: 0, pitch: 0 });
  const held = useRef(new Set<string>());
  const run = useRef(false);
  const reduced = useRef(prefersReducedMotion());
  const eye = useRef(eyeHeightCm(useDataStore.getState().room));
  const bob = useRef<Bob>({ phase: 0, amp: 0 });

  // Enter: remember the orbit camera, stand at the start point. Leave: put the orbit camera back.
  useEffect(() => {
    const saved = { position: camera.position.clone(), rotation: camera.rotation.clone() };
    const { room, shelves, furniture } = useDataStore.getState();
    const start = startPoint(room, [...shelves, ...furniture.filter(blocksWalk)]);
    pos.current = { x: start.x, z: start.z };
    view.current = { yaw: start.yaw, pitch: 0 };
    walkTarget.current = null;
    camera.rotation.order = 'YXZ';
    return () => {
      camera.position.copy(saved.position);
      camera.rotation.copy(saved.rotation);
      orbit?.update();
      walkTarget.current = null;
    };
  }, [camera, orbit, walkTarget]);

  // Keys walk; a walking key cancels a walk to a clicked spot. Typing in a field never walks.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return;
      if (e.key === 'Shift') run.current = true;
      const dir = walkKey(e);
      if (!dir) return;
      e.preventDefault();
      held.current.add(dir);
      walkTarget.current = null;
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === 'Shift') run.current = false;
      const dir = walkKey({ code: e.code, ctrlKey: false, metaKey: false, altKey: false });
      if (dir) held.current.delete(dir);
    };
    const blur = () => {
      held.current.clear();
      run.current = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, [walkTarget]);

  // The first mouse click locks the pointer and does nothing else: it is not a walk or a pick.
  // Touch has no pointer lock and keeps dragging to look.
  useEffect(() => {
    let swallow = false;
    const downC = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || document.pointerLockElement === dom) return;
      swallow = true;
      e.stopPropagation();
      void dom.requestPointerLock()?.catch?.(() => {});
    };
    const clickC = (e: MouseEvent) => {
      if (!swallow) return;
      swallow = false;
      e.stopPropagation();
    };
    dom.addEventListener('pointerdown', downC);
    dom.addEventListener('click', clickC);
    return () => {
      dom.removeEventListener('pointerdown', downC);
      dom.removeEventListener('click', clickC);
      if (document.pointerLockElement === dom) document.exitPointerLock();
    };
  }, [dom]);

  // Locked, there is no cursor: books and the floor are pointed at from the middle of the screen.
  useEffect(() => {
    const own = get().events.compute;
    const centre = (_e: unknown, state: RootState) => {
      state.pointer.set(0, 0);
      state.raycaster.setFromCamera(state.pointer, state.camera);
    };
    const onLock = () => get().setEvents({ compute: document.pointerLockElement === dom ? centre : own });
    document.addEventListener('pointerlockchange', onLock);
    return () => {
      document.removeEventListener('pointerlockchange', onLock);
      get().setEvents({ compute: own });
    };
  }, [dom, get]);

  // Moving the locked mouse, or dragging on the canvas (touch, or a mouse not locked), turns the view.
  useEffect(() => {
    let last: { x: number; y: number } | null = null;
    const downP = (e: PointerEvent) => {
      last = { x: e.clientX, y: e.clientY };
    };
    const moveP = (e: PointerEvent) => {
      // Locked: the mouse turns the view by how far it moves, no button needed.
      if (document.pointerLockElement === dom) {
        view.current = look(view.current.yaw, view.current.pitch, e.movementX, e.movementY);
        return;
      }
      if (!last) return;
      view.current = look(view.current.yaw, view.current.pitch, e.clientX - last.x, e.clientY - last.y);
      last = { x: e.clientX, y: e.clientY };
    };
    const upP = () => {
      last = null;
    };
    dom.addEventListener('pointerdown', downP);
    window.addEventListener('pointermove', moveP);
    window.addEventListener('pointerup', upP);
    window.addEventListener('pointercancel', upP);
    // OrbitControls set touch-action on this canvas; give it back exactly as it was.
    const touchBefore = dom.style.touchAction;
    dom.style.touchAction = 'none';
    return () => {
      dom.removeEventListener('pointerdown', downP);
      window.removeEventListener('pointermove', moveP);
      window.removeEventListener('pointerup', upP);
      window.removeEventListener('pointercancel', upP);
      dom.style.touchAction = touchBefore;
    };
  }, [dom]);

  useFrame((_, delta) => {
    const { room, shelves, furniture } = useDataStore.getState();
    const things = [...shelves, ...furniture.filter(blocksWalk)];
    const dt = Math.min(delta, 0.1);
    const speed = (run.current ? RUN_SPEED_CM : WALK_SPEED_CM) * dt;
    const { yaw, pitch } = view.current;
    const h = held.current;
    const before = pos.current;
    const f = (h.has('fwd') ? 1 : 0) - (h.has('back') ? 1 : 0);
    const r = (h.has('right') ? 1 : 0) - (h.has('left') ? 1 : 0);
    if (f || r) {
      // Forward is where the camera faces on the floor; yaw 0 faces −z.
      const fx = -Math.sin(yaw);
      const fz = -Math.cos(yaw);
      const len = Math.hypot(f, r);
      const dx = ((fx * f + Math.cos(yaw) * r) / len) * speed;
      const dz = ((fz * f - Math.sin(yaw) * r) / len) * speed;
      pos.current = moveWithCollision(pos.current, dx, dz, room, things);
    } else if (walkTarget.current && reduced.current) {
      // No animation: arrive at once, but still stopped by whatever is in the way.
      pos.current = walkStraight(pos.current, walkTarget.current, room, things);
      walkTarget.current = null;
    } else if (walkTarget.current) {
      const target = walkTarget.current;
      const step = stepToward(pos.current, target, speed);
      const next = moveWithCollision(pos.current, step.pos.x - pos.current.x, step.pos.z - pos.current.z, room, things);
      const stuck = next.x === pos.current.x && next.z === pos.current.z;
      pos.current = next;
      if (step.done || stuck) walkTarget.current = null;
    }
    eye.current = stepEye(eye.current, eyeHeightCm(room, useUiStore.getState().onStool), dt, reduced.current);
    const moved = Math.hypot(pos.current.x - before.x, pos.current.z - before.z);
    bob.current = stepBob(bob.current, moved, dt, run.current, reduced.current);
    const { up, side } = bobOffset(bob.current);
    // Sway goes along the camera's right, which on the floor is (cos yaw, −sin yaw).
    camera.position.set(
      (pos.current.x + Math.cos(yaw) * side) / 100,
      (eye.current + up) / 100,
      (pos.current.z - Math.sin(yaw) * side) / 100,
    );
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
    // Walking with the keys changes what is in the middle without a mouse event: point again.
    // ponytail: one raycast a frame while locked; only on movement if rooms ever get huge.
    if (document.pointerLockElement === dom) get().events.update?.();
  });

  return null;
}
