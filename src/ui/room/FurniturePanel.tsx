import { Copy, RotateCcw, RotateCw, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FURNITURE_MAX_CM, FURNITURE_MIN_CM, FURNITURE_PRESETS } from '../../domain/furniture';
import { snapRotation } from '../../domain/shelves';
import { useDataStore } from '../../store/dataStore';
import { useUiStore } from '../../store/uiStore';
import { NumberField } from '../common/NumberField';

export function FurniturePanel() {
  const selectedId = useUiStore((s) => s.selectedFurnitureId);
  const selectFurniture = useUiStore((s) => s.selectFurniture);
  const f = useDataStore((s) => s.furniture.find((x) => x.id === selectedId));
  const roomHeight = useDataStore((s) => s.room.heightCm);
  const { updateFurniture, duplicateFurniture, deleteFurniture } = useDataStore.getState();

  if (!f) return null;
  const set = (patch: Parameters<typeof updateFurniture>[1]) => void updateFurniture(f.id, patch);

  return (
    <div className="shelf-panel" key={f.id}>
      <h3 className="text-base font-semibold tracking-tight">{FURNITURE_PRESETS[f.kind].label}</h3>
      <p className="meta">
        {f.widthCm} × {f.depthCm} × {f.heightCm} cm
      </p>

      <h4>Ukuran</h4>
      <div className="row">
        <NumberField label="Lebar" value={f.widthCm} min={FURNITURE_MIN_CM} max={FURNITURE_MAX_CM} suffix="cm" onChange={(v) => set({ widthCm: v })} />
        <NumberField label="Dalam" value={f.depthCm} min={FURNITURE_MIN_CM} max={FURNITURE_MAX_CM} suffix="cm" onChange={(v) => set({ depthCm: v })} />
      </div>
      <div className="row">
        <NumberField label="Tinggi" value={f.heightCm} min={FURNITURE_MIN_CM} max={FURNITURE_MAX_CM} suffix="cm" onChange={(v) => set({ heightCm: v })} />
      </div>

      <h4>Letak</h4>
      <div className="row">
        <Button variant="ghost" size="icon" aria-label="Putar kiri 15°" onClick={() => set({ rotationY: snapRotation(f.rotationY - 15) })}>
          <RotateCcw aria-hidden />
        </Button>
        <NumberField label="Rotasi" value={f.rotationY} min={0} max={359} suffix="°" onChange={(v) => set({ rotationY: v })} />
        <Button variant="ghost" size="icon" aria-label="Putar kanan 15°" onClick={() => set({ rotationY: snapRotation(f.rotationY + 15) })}>
          <RotateCw aria-hidden />
        </Button>
      </div>
      <div className="row">
        <NumberField label="Ketinggian dari lantai" value={f.elevationCm} min={0} max={roomHeight} suffix="cm" onChange={(v) => set({ elevationCm: v })} />
        <label className="field">
          <span>Warna</span>
          <input type="color" aria-label="Warna furnitur" value={f.color} onChange={(e) => set({ color: e.target.value })} />
        </label>
      </div>

      <div className="row panel-actions">
        <Button
          variant="ghost"
          onClick={async () => {
            selectFurniture(await duplicateFurniture(f.id));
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
            selectFurniture(null);
            void deleteFurniture(f.id);
          }}
        >
          <Trash2 data-icon="inline-start" aria-hidden />
          Hapus furnitur
        </Button>
      </div>
    </div>
  );
}
