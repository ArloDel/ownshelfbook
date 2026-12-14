import { Sofa } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { FURNITURE_PRESETS } from '../../domain/furniture';
import type { FurnitureKind } from '../../domain/types';
import { useDataStore } from '../../store/dataStore';
import { useUiStore } from '../../store/uiStore';

const KINDS = Object.keys(FURNITURE_PRESETS) as FurnitureKind[];

export function AddFurnitureMenu() {
  const addFurniture = useDataStore((s) => s.addFurniture);
  const selectFurniture = useUiStore((s) => s.selectFurniture);
  const setMode = useUiStore((s) => s.setMode);

  async function add(kind: FurnitureKind) {
    const id = await addFurniture(kind);
    setMode('tata');
    selectFurniture(id);
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button>
          <Sofa data-icon="inline-start" aria-hidden />
          Tambah furnitur
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="center" sideOffset={12} className="min-w-44">
        {KINDS.map((k) => (
          <DropdownMenuItem key={k} onSelect={() => void add(k)}>
            {FURNITURE_PRESETS[k].label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
