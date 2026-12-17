import { useMemo } from 'react';
import { Object3D } from 'three';
import { Environment, Lightformer } from '@react-three/drei';
import { windowLights } from '../../domain/openings';
import { useDataStore } from '../../store/dataStore';
import { useUiStore } from '../../store/uiStore';

const WINDOW_LIGHT_INTENSITY = 30;

/**
 * Warm key light from the window side, a cool soft fill, and a small baked
 * environment (built from light panels, so nothing is downloaded).
 * At night (Lampu malam): faint moonlight through the window and a warm lamp under the ceiling.
 * Units are metres: this sits outside the cm group.
 */
export function Lights() {
  const night = useUiStore((s) => s.night);
  const room = useDataStore((s) => s.room);
  const openings = useDataStore((s) => s.openings);
  const ceiling = room.heightCm / 100;
  const sun = useMemo(
    () => windowLights(openings, room).map((l) => {
      const target = new Object3D();
      target.position.set(l.target[0] / 100, l.target[1] / 100, l.target[2] / 100);
      return { position: l.position.map((v) => v / 100) as [number, number, number], target };
    }),
    [openings, room],
  );
  return (
    <>
      {!night && sun.map((l, i) => (
        <group key={i}>
          <primitive object={l.target} />
          <spotLight position={l.position} target={l.target} color="#ffe2b8" intensity={WINDOW_LIGHT_INTENSITY} angle={0.5} penumbra={0.6} distance={0} decay={2} />
        </group>
      ))}
      <hemisphereLight args={night ? ['#8090b8', '#2a2420', 0.12] : ['#fff4e0', '#8a7560', 0.45]} />
      {night && <pointLight position={[0, ceiling - 0.3, 0]} color="#ffcf94" intensity={2.5} decay={2} />}
      <directionalLight
        position={[3.5, 5, 3]}
        color={night ? '#9fb3ff' : '#ffe2b8'}
        intensity={night ? 0.35 : 2.2}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-camera-left={-5}
        shadow-camera-right={5}
        shadow-camera-top={5}
        shadow-camera-bottom={-5}
        shadow-camera-near={0.5}
        shadow-camera-far={20}
      />
      <directionalLight position={[-4, 3, 2]} color="#cfe0ff" intensity={night ? 0.05 : 0.35} />
      <Environment resolution={128} environmentIntensity={night ? 0.15 : 0.6}>
        <Lightformer form="rect" intensity={2} color="#fff1dc" position={[3, 3, 4]} scale={[4, 3, 1]} target={[0, 1, 0]} />
        <Lightformer form="rect" intensity={0.8} color="#dfe8ff" position={[-4, 2, 2]} scale={[3, 2, 1]} target={[0, 1, 0]} />
        <Lightformer form="rect" intensity={0.5} color="#c9a982" position={[0, -1, 0]} rotation-x={Math.PI / 2} scale={[10, 10, 1]} />
      </Environment>
    </>
  );
}
