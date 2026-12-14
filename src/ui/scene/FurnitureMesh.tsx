import { useMemo } from 'react';
import type { ThreeEvent } from '@react-three/fiber';
import { furnitureParts } from '../../domain/furniture';
import type { Furniture } from '../../domain/types';

interface Props {
  item: Furniture;
  tint?: string | null;
  onPointerDown?(e: ThreeEvent<PointerEvent>): void;
  onClick?(e: ThreeEvent<MouseEvent>): void;
}

export function FurnitureMesh({ item, tint, onPointerDown, onClick }: Props) {
  const parts = useMemo(() => furnitureParts(item), [item]);
  return (
    <group
      position={[item.position.x, item.elevationCm, item.position.z]}
      rotation-y={(item.rotationY * Math.PI) / 180}
      onPointerDown={onPointerDown}
      onClick={onClick}
    >
      {parts.map((p) => (
        <mesh key={p.key} position={p.position} castShadow receiveShadow>
          <boxGeometry args={p.size} />
          <meshStandardMaterial color={p.color} emissive={tint ?? '#000000'} emissiveIntensity={tint ? 0.35 : 0} roughness={0.8} />
        </mesh>
      ))}
    </group>
  );
}
