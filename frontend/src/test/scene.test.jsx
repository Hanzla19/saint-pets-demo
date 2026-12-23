// @vitest-environment node
import { describe, expect, it } from 'vitest';
import ReactThreeTestRenderer from '@react-three/test-renderer';

// Runs the real 3D scene graph without a GPU: verifies it builds and that every frame callback runs.
globalThis.window = { addEventListener() {}, removeEventListener() {}, innerWidth: 1200, scrollY: 0, innerHeight: 800 };

describe('3D hero scene', () => {
  it('builds the dog, cat, platform and floaters, and animates without errors', async () => {
    const { Scene } = await import('../components/three/HeroScene.jsx');
    const r = await ReactThreeTestRenderer.create(<Scene />, { width: 1000, height: 800 });
    const meshes = r.scene.findAll((n) => n.type === 'Mesh');
    expect(meshes.length).toBeGreaterThan(50); // dog + cat + platform + shadows + floaters
    await r.advanceFrames(30, 1 / 60);
    const lights = r.scene.findAll((n) => n.type.endsWith('Light'));
    expect(lights.length).toBe(4);
    await r.unmount();
  });
  it('skips the decorative heart on small screens', async () => {
    const { Scene } = await import('../components/three/HeroScene.jsx');
    const full = await ReactThreeTestRenderer.create(<Scene />);
    const small = await ReactThreeTestRenderer.create(<Scene small />);
    expect(small.scene.findAll((n) => n.type === 'Mesh').length).toBeLessThan(full.scene.findAll((n) => n.type === 'Mesh').length);
  });
});
