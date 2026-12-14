import { createFurniture } from '../../src/domain/furniture';
import { createShelf, shelfSize } from '../../src/domain/shelves';
import { bobOffset, eyeHeightCm, isBlocked, look, moveWithCollision, startPoint, stepBob, stepEye, stepToward } from '../../src/ui/scene/walk';

const room = { widthCm: 500, depthCm: 400, heightCm: 260 };

test('eyes at 160 cm, lower in a low room', () => {
  expect(eyeHeightCm(room)).toBe(160);
  expect(eyeHeightCm({ ...room, heightCm: 150 })).toBe(130);
});

test('a stool lifts the eye 45 cm, still 20 cm under the ceiling', () => {
  expect(eyeHeightCm(room, true)).toBe(205);
  expect(eyeHeightCm({ ...room, heightCm: 190 }, true)).toBe(170);
  expect(eyeHeightCm({ ...room, heightCm: 150 }, true)).toBe(130);
});

test('the eye moves 150 cm/s toward its height, at once with reduced motion', () => {
  expect(stepEye(160, 205, 0.1, false)).toBeCloseTo(175);
  expect(stepEye(200, 205, 0.1, false)).toBe(205);
  expect(stepEye(205, 160, 0.1, false)).toBeCloseTo(190);
  expect(stepEye(160, 205, 0.01, true)).toBe(205);
});

describe('isBlocked', () => {
  const kubus = createShelf('kubus', 'K');
  const { width, depth } = shelfSize(kubus);

  test('walls keep a 25 cm body inside the room', () => {
    expect(isBlocked({ x: 0, z: 0 }, room, [])).toBe(false);
    expect(isBlocked({ x: 240, z: 0 }, room, [])).toBe(true);
    expect(isBlocked({ x: 220, z: 0 }, room, [])).toBe(false);
  });

  test('a shelf blocks its footprint plus the body radius', () => {
    expect(isBlocked({ x: 0, z: 0 }, room, [kubus])).toBe(true);
    expect(isBlocked({ x: 0, z: depth / 2 + 20 }, room, [kubus])).toBe(true);
    expect(isBlocked({ x: 0, z: depth / 2 + 30 }, room, [kubus])).toBe(false);
  });

  test('a turned shelf blocks its real footprint, not the box around it', () => {
    const turned = { ...kubus, rotationY: 45 };
    // Along the shelf's own length: blocked.
    const along = width / 2 - 5;
    const c = Math.cos(Math.PI / 4);
    expect(isBlocked({ x: along * c, z: -along * c }, room, [turned])).toBe(true);
    // Same distance along world x is off the turned footprint, though inside its bounding box.
    expect(isBlocked({ x: along, z: 0 }, room, [turned])).toBe(false);
  });
});

test('walking into a shelf slides along its side', () => {
  const kubus = createShelf('kubus', 'K');
  const p = moveWithCollision({ x: 0, z: 60 }, 10, -30, room, [kubus]);
  expect(p).toEqual({ x: 10, z: 60 });
});

describe('startPoint', () => {
  test('150 cm in front of the shelf nearest the middle, facing it', () => {
    const k = createShelf('kubus', 'K', { x: 0, z: -150 });
    const s = startPoint(room, [k]);
    expect(s.x).toBeCloseTo(0);
    expect(s.z).toBeCloseTo(0);
    expect(s.yaw).toBeCloseTo(0);
  });

  test('an empty room starts in the middle facing the back wall', () => {
    expect(startPoint(room, [])).toEqual({ x: 0, z: 0, yaw: 0 });
  });

  test('when the spot in front is blocked, the nearest free spot is used', () => {
    const small = { widthCm: 300, depthCm: 300, heightCm: 260 };
    const s = startPoint(small, [createShelf('kubus', 'K')]);
    expect(isBlocked(s, small, [createShelf('kubus', 'K')])).toBe(false);
  });

  test('a room with no free spot falls back to its middle', () => {
    const tiny = { widthCm: 60, depthCm: 60, heightCm: 260 };
    const s = startPoint(tiny, [createShelf('kubus', 'K')]);
    expect([s.x, s.z]).toEqual([0, 0]);
  });
});

test('looking up and down stops at 60 degrees', () => {
  const down = look(0, 0, 0, 10_000);
  expect(down.pitch).toBeCloseTo(-Math.PI / 3);
  const right = look(0, 0, 4, 0);
  expect(right.yaw).toBeCloseTo((-4 * 0.25 * Math.PI) / 180);
});

describe('stepToward', () => {
  test('takes at most one step', () => {
    expect(stepToward({ x: 0, z: 0 }, { x: 100, z: 0 }, 20)).toEqual({ pos: { x: 20, z: 0 }, done: false });
  });
  test('stops 30 cm before the spot', () => {
    expect(stepToward({ x: 60, z: 0 }, { x: 100, z: 0 }, 50)).toEqual({ pos: { x: 70, z: 0 }, done: true });
    expect(stepToward({ x: 75, z: 0 }, { x: 100, z: 0 }, 50)).toEqual({ pos: { x: 75, z: 0 }, done: true });
  });
});

import { isTypingTarget } from '../../src/ui/scene/walk';

test('keys typed into a text field do not walk; keys on a button do', () => {
  expect(isTypingTarget(document.createElement('input'))).toBe(true);
  expect(isTypingTarget(document.createElement('textarea'))).toBe(true);
  const editable = document.createElement('div');
  editable.setAttribute('contenteditable', 'true');
  document.body.append(editable);
  expect(isTypingTarget(editable)).toBe(true);
  expect(isTypingTarget(document.createElement('button'))).toBe(false);
  expect(isTypingTarget(null)).toBe(false);
});

import { walkKey, walkStraight } from '../../src/ui/scene/walk';

describe('review fixes', () => {
  const kubus = createShelf('kubus', 'K');

  test('a jump-free walk to a spot behind a shelf stops in front of it', () => {
    const p = walkStraight({ x: 0, z: 80 }, { x: 0, z: -150 }, room, [kubus]);
    expect(p.z).toBeGreaterThan(17.5 + 25 - 0.01);
    expect(isBlocked(p, room, [kubus])).toBe(false);
  });

  test('someone standing inside a shelf can still walk out', () => {
    const p = moveWithCollision({ x: 0, z: 0 }, 0, 10, room, [kubus]);
    expect(p).toEqual({ x: 0, z: 10 });
  });

  test('walking keys with Ctrl, Cmd or Alt belong to the browser', () => {
    expect(walkKey({ code: 'KeyW', ctrlKey: false, metaKey: false, altKey: false })).toBe('fwd');
    expect(walkKey({ code: 'ArrowLeft', ctrlKey: false, metaKey: false, altKey: false })).toBe('left');
    expect(walkKey({ code: 'KeyW', ctrlKey: true, metaKey: false, altKey: false })).toBeNull();
    expect(walkKey({ code: 'KeyS', ctrlKey: false, metaKey: true, altKey: false })).toBeNull();
    expect(walkKey({ code: 'KeyQ', ctrlKey: false, metaKey: false, altKey: false })).toBeNull();
  });
});

describe('head bob', () => {
  const still = { phase: 0, amp: 0 };
  /** Walk for `s` seconds at `cmPerS`, 60 frames a second. */
  const walk = (b: typeof still, s: number, cmPerS: number, running = false, reduced = false) => {
    for (let i = 0; i < s * 60; i++) b = stepBob(b, cmPerS / 60, 1 / 60, running, reduced);
    return b;
  };

  test('standing still never bobs', () => {
    const b = walk(still, 1, 0);
    expect(b.amp).toBe(0);
    expect(bobOffset(b)).toEqual({ up: 0, side: 0 });
  });

  test('walking eases the bob in, and stopping eases it out', () => {
    const first = stepBob(still, 140 / 60, 1 / 60, false, false);
    const walking = walk(still, 1, 140);
    expect(first.amp).toBeGreaterThan(0);
    expect(first.amp).toBeLessThan(walking.amp / 2);
    const justStopped = stepBob(walking, 0, 1 / 60, false, false);
    expect(justStopped.amp).toBeGreaterThan(walking.amp / 2);
    expect(walk(walking, 1, 0).amp).toBeLessThan(0.05);
  });

  test('running bobs bigger and faster', () => {
    const walking = walk(still, 1, 140);
    const running = walk(still, 1, 280, true);
    expect(running.amp).toBeGreaterThan(walking.amp);
    expect(running.phase).toBeGreaterThan(walking.phase);
  });

  test('reduced motion never bobs', () => {
    const b = walk(still, 1, 280, true, true);
    expect(b.amp).toBe(0);
    expect(bobOffset(b)).toEqual({ up: 0, side: 0 });
  });
});

test('furniture blocks walking', () => {
  expect(isBlocked({ x: 0, z: 0 }, room, [createFurniture('kasur')])).toBe(true);
  const meja = { ...createFurniture('meja'), rotationY: 90 };
  expect(isBlocked({ x: 0, z: 70 }, room, [meja])).toBe(true);
});
