# Jelajahi: naik bangku — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Saat menjelajah, `Space` atau tombol di layar menaikkan mata 45 cm supaya buku lapis belakang di rak tinggi terlihat.

**Architecture:** Aturan tinggi mata dan geraknya murni di `walk.ts`. Status `onStool` di `uiStore` (dibaca tombol layar dan `ExploreControls`). `ExploreControls` menggerakkan tinggi mata ke target tiap frame.

**Tech Stack:** React, react-three-fiber, zustand, vitest.

**Spec:** `docs/superpowers/specs/2026-12-04-explore-stool-design.md`

## Global Constraints
- `STOOL_CM = 45`; mata = `min(160 + (onStool ? 45 : 0), room.heightCm − 20)`.
- Naik/turun ±0,3 dtk (150 cm/dtk); langsung bila reduced motion.
- Teks UI Bahasa Indonesia: tombol "Naik bangku" / "Turun"; petunjuk tambah "· Space naik bangku".
- Commit kecil, Conventional Commits, tanpa atribusi Claude.

## Review Focus
- `Space` saat mengetik di field tidak membalik bangku (pakai `isTypingTarget`) — Task 3.
- `Space` tidak menggulir halaman / menekan tombol yang sedang fokus (`preventDefault`) — Task 3.
- Plafon rendah (mis. 190 cm): mata naik paling tinggi 170 — Task 1.
- Keluar jelajah lalu masuk lagi mulai di lantai — Task 2.
- Klik tombol layar tidak dianggap klik lantai (tombol di luar canvas) — Task 3.

---

### Task 1: Aturan tinggi mata

**Files:** Modify `src/ui/scene/walk.ts`; Test `tests/ui/walk.test.ts`

**Interfaces — Produces:** `STOOL_CM = 45`; `eyeHeightCm(room: Room, onStool = false): number`; `stepEye(cur: number, target: number, dt: number, reduced: boolean): number`.

- [ ] Tes gagal:
```ts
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
```
- [ ] `npx vitest run tests/ui/walk.test.ts` → FAIL. Commit `test: ...`.
- [ ] Implementasi, `npm test` PASS. Commit `feat: ...`.

### Task 2: Status bangku di uiStore

**Files:** Modify `src/store/uiStore.ts`; Test `tests/store/uiStore.test.ts`

**Interfaces — Produces:** `onStool: boolean`, `setOnStool(on: boolean): void`. `startExplore`, `stopExplore`, dan `setPage` (non-room) set `onStool: false`.

- [ ] Tes gagal: `setOnStool(true)` → `onStool` true; `stopExplore()` lalu `startExplore()` → `onStool` false. Commit `test:`.
- [ ] Implementasi, PASS. Commit `feat:`.

### Task 3: Space, tombol layar, kamera

**Files:** Modify `src/ui/scene/ExploreControls.tsx`, `src/ui/room/RoomPage.tsx`, `src/styles.css`; Test `tests/ui/roomPage.test.tsx`

**Interfaces — Consumes:** Task 1, Task 2.

- [ ] Tes gagal di roomPage: saat menjelajah, tombol "Naik bangku" ada; klik → `onStool` true dan tombol jadi "Turun"; `keydown` `Space` di window membalik `onStool`; `Space` di `<input>` tidak. Commit `test:`.
- [ ] `RoomPage`: tombol (`aria-pressed={onStool}`, kelas `explore-stool`, di kiri atas, gaya sama `.explore-exit`) + petunjuk. Listener `Space` di `ExploreControls` (cek `isTypingTarget`, `e.repeat` diabaikan, `preventDefault`) memanggil `setOnStool(!onStool)`. Bila listener di komponen 3D tak ter-render di tes jsdom, pasang listener di `RoomPage` saat `exploring`.
- [ ] `ExploreControls.useFrame`: `eye.current = stepEye(eye.current, eyeHeightCm(room, onStool), dt, reduced)`; mulai `eyeHeightCm(room)`.
- [ ] `npm test` dan `npm run build` PASS. Commit `feat:` (boleh pecah: tombol+petunjuk, lalu kamera).
- [ ] Cek di browser: naik bangku, menunduk, buku belakang rak tinggi terlihat dan bisa ditunjuk.
