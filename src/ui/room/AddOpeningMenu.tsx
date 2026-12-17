import { DoorOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { OPENING_PRESETS } from '../../domain/openings';
import type { OpeningKind } from '../../domain/types';
import { useDataStore } from '../../store/dataStore';
import { useUiStore } from '../../store/uiStore';

const KINDS = Object.keys(OPENING_PRESETS) as OpeningKind[];

export function AddOpeningMenu() {
  const addOpening = useDataStore((s) => s.addOpening);
  const selectOpening = useUiStore((s) => s.selectOpening);
  const setMode = useUiStore((s) => s.setMode);

  async function add(kind: OpeningKind) {
    const id = await addOpening(kind);
    setMode('tata');
    selectOpening(id);
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button>
          <DoorOpen data-icon="inline-start" aria-hidden />
          Tambah pintu/jendela
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="center" sideOffset={12} className="min-w-44">
        {KINDS.map((k) => (
          <DropdownMenuItem key={k} onSelect={() => void add(k)}>
            {OPENING_PRESETS[k].label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
