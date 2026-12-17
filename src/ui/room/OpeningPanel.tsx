import { Copy, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/native-select';
import { hasHinge, hasSwing, isDoor, OPENING_MIN_CM, OPENING_PRESETS, wallLength } from '../../domain/openings';
import type { Opening, WallSide } from '../../domain/types';
import { useDataStore } from '../../store/dataStore';
import { useUiStore } from '../../store/uiStore';
import { NumberField } from '../common/NumberField';

const WALLS: { value: WallSide; label: string }[] = [
  { value: 'back', label: 'Belakang' },
  { value: 'left', label: 'Kiri' },
  { value: 'front', label: 'Depan' },
  { value: 'right', label: 'Kanan' },
];

export function OpeningPanel() {
  const selectedId = useUiStore((s) => s.selectedOpeningId);
  const selectOpening = useUiStore((s) => s.selectOpening);
  const o = useDataStore((s) => s.openings.find((x) => x.id === selectedId));
  const room = useDataStore((s) => s.room);
  const { updateOpening, duplicateOpening, deleteOpening } = useDataStore.getState();

  if (!o) return null;
  const set = (patch: Partial<Opening>) => void updateOpening(o.id, patch);
  const half = wallLength(room, o.wall) / 2;
  const round = o.kind === 'jendela-bulat';

  return (
    <div className="shelf-panel" key={o.id}>
      <h3 className="text-base font-semibold tracking-tight">{OPENING_PRESETS[o.kind].label}</h3>
      <p className="meta">
        {o.widthCm} × {o.heightCm} cm
      </p>

      <h4>Letak</h4>
      <div className="row wrap">
        <label className="field">
          <span>Dinding</span>
          <NativeSelect aria-label="Dinding" value={o.wall} onChange={(e) => set({ wall: e.target.value as WallSide })}>
            {WALLS.map((w) => (
              <option key={w.value} value={w.value}>
                {w.label}
              </option>
            ))}
          </NativeSelect>
        </label>
        <NumberField label="Posisi di dinding" value={o.alongCm} min={-half} max={half} suffix="cm" onChange={(v) => set({ alongCm: v })} />
      </div>

      <h4>Ukuran</h4>
      <div className="row">
        {round ? (
          <NumberField label="Diameter" value={o.widthCm} min={OPENING_MIN_CM} suffix="cm" onChange={(v) => set({ widthCm: v, heightCm: v })} />
        ) : (
          <>
            <NumberField label="Lebar" value={o.widthCm} min={OPENING_MIN_CM} suffix="cm" onChange={(v) => set({ widthCm: v })} />
            <NumberField label="Tinggi" value={o.heightCm} min={OPENING_MIN_CM} suffix="cm" onChange={(v) => set({ heightCm: v })} />
          </>
        )}
      </div>
      {!isDoor(o.kind) && (
        <div className="row">
          <NumberField label="Ketinggian dari lantai" value={o.elevationCm} min={0} max={room.heightCm} suffix="cm" onChange={(v) => set({ elevationCm: v })} />
        </div>
      )}

      <div className="row wrap">
        {hasHinge(o.kind) && (
          <label className="field">
            <span>Engsel</span>
            <NativeSelect aria-label="Engsel" value={o.hinge ?? 'left'} onChange={(e) => set({ hinge: e.target.value as 'left' | 'right' })}>
              <option value="left">Kiri</option>
              <option value="right">Kanan</option>
            </NativeSelect>
          </label>
        )}
        {hasSwing(o.kind) && (
          <label className="field">
            <span>Arah buka</span>
            <NativeSelect aria-label="Arah buka" value={o.swing ?? 'in'} onChange={(e) => set({ swing: e.target.value as 'in' | 'out' })}>
              <option value="in">Ke dalam</option>
              <option value="out">Ke luar</option>
            </NativeSelect>
          </label>
        )}
        <label className="field">
          <span>Warna</span>
          <input type="color" aria-label="Warna kusen" value={o.color} onChange={(e) => set({ color: e.target.value })} />
        </label>
      </div>

      <div className="row panel-actions">
        <Button
          variant="ghost"
          onClick={async () => {
            selectOpening(await duplicateOpening(o.id));
          }}
        >
          <Copy data-icon="inline-start" aria-hidden />
          Duplikat
        </Button>
        <span className="spacer" />
        <Button
          variant="ghost"
          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
          onClick={() => {
            selectOpening(null);
            void deleteOpening(o.id);
          }}
        >
          <Trash2 data-icon="inline-start" aria-hidden />
          Hapus pintu/jendela
        </Button>
      </div>
    </div>
  );
}
