import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

/* ---------- shared geometry & materials (created once, reused by every mesh) ---------- */
const G = {
  sphere: new THREE.SphereGeometry(1, 40, 28),
  cone: new THREE.ConeGeometry(1, 2, 24),
  torus: new THREE.TorusGeometry(0.8, 0.09, 14, 48),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 40),
  whisker: new THREE.CylinderGeometry(0.008, 0.008, 0.95, 6),
  rim: new THREE.TorusGeometry(3.5, 0.055, 12, 120),
};
const std = (color, roughness = 0.85, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
const M = {
  dog: std('#D8A55F'), dogDark: std('#B67F3F'), cream: std('#F6EFDC'), cat: std('#F1EBDD'), catDark: std('#A9B8AE'),
  ink: std('#202824', 0.4), forest: std('#123C32', 0.6), sage: std('#B7CDB7', 0.9),
  gold: std('#D6B56D', 0.32, { metalness: 0.45 }), pink: std('#E9A9A0', 0.7), amber: std('#D6B56D', 0.25),
  shine: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
};

/* ---------- pointer tracking: heads follow the cursor, and sway gently when nobody is moving it ---------- */
function usePointer() {
  const p = useRef({ x: 0, y: 0, last: -99 });
  useEffect(() => {
    const move = (e) => { p.current.x = (e.clientX / window.innerWidth) * 2 - 1; p.current.y = -((e.clientY / window.innerHeight) * 2 - 1); p.current.last = performance.now() / 1000; };
    window.addEventListener('pointermove', move, { passive: true });
    return () => window.removeEventListener('pointermove', move);
  }, []);
  return p;
}
const aim = (p) => {
  const t = performance.now() / 1000;
  return t - p.current.last > 3 ? { x: Math.sin(t * 0.6) * 0.35, y: Math.sin(t * 0.45) * 0.1 } : p.current;
};
const damp = THREE.MathUtils.damp;

/* ---------- the dog ---------- */
function Dog({ pointer, ...props }) {
  const head = useRef(); const body = useRef(); const earL = useRef(); const earR = useRef(); const eyes = useRef(); const tongue = useRef();
  useFrame((s, dt) => {
    const t = s.clock.elapsedTime; const a = aim(pointer);
    head.current.rotation.y = damp(head.current.rotation.y, a.x * 0.55, 4, dt);
    head.current.rotation.x = damp(head.current.rotation.x, -a.y * 0.3, 4, dt);
    body.current.scale.y = 0.95 + Math.sin(t * 1.6) * 0.012;
    earL.current.rotation.z = 0.38 + Math.sin(t * 2.1) * 0.05;
    earR.current.rotation.z = -0.38 - Math.sin(t * 2.1 + 1) * 0.05;
    eyes.current.scale.y = damp(eyes.current.scale.y, t % 4.3 < 0.12 ? 0.08 : 1, 30, dt);
    tongue.current.scale.y = 0.06 * (1 + Math.sin(t * 5) * 0.1); // pulse around the tongue's own thickness
  });
  return (
    <group {...props}>
      <group ref={body} position={[0, -1.3, -0.2]} scale={[1.15, 0.95, 0.95]}><mesh geometry={G.sphere} material={M.dog} /></group>
      <mesh geometry={G.sphere} material={M.cream} position={[0, -1.15, 0.55]} scale={[0.55, 0.62, 0.42]} />
      <mesh geometry={G.sphere} material={M.cream} position={[-0.45, -2.02, 0.6]} scale={[0.3, 0.22, 0.38]} />
      <mesh geometry={G.sphere} material={M.cream} position={[0.45, -2.02, 0.6]} scale={[0.3, 0.22, 0.38]} />
      <mesh geometry={G.torus} material={M.forest} position={[0, -0.64, 0.12]} rotation={[Math.PI / 2 - 0.22, 0, 0]} scale={[1, 0.85, 1]} />
      <mesh geometry={G.cyl} material={M.gold} position={[0, -0.86, 0.8]} rotation={[Math.PI / 2 - 0.2, 0, 0]} scale={[0.13, 0.04, 0.13]} />
      <group ref={head}>
        <mesh geometry={G.sphere} material={M.dog} scale={[1, 0.92, 0.95]} />
        <mesh geometry={G.sphere} material={M.cream} position={[0, -0.28, 0.78]} scale={[0.55, 0.42, 0.6]} />
        <mesh geometry={G.sphere} material={M.ink} position={[0, -0.1, 1.33]} scale={[0.15, 0.11, 0.12]} />
        <mesh ref={tongue} geometry={G.sphere} material={M.pink} position={[0, -0.6, 1.1]} scale={[0.13, 0.06, 0.2]} />
        <group ref={eyes}>
          {[-1, 1].map((s) => (
            <group key={s} position={[s * 0.37, 0.2, 0.86]}>
              <mesh geometry={G.sphere} material={M.ink} scale={0.12} />
              <mesh geometry={G.sphere} material={M.shine} position={[0.03, 0.04, 0.09]} scale={0.035} />
            </group>
          ))}
        </group>
        <mesh ref={earL} geometry={G.sphere} material={M.dogDark} position={[-0.88, 0.2, -0.05]} rotation={[0, 0, 0.38]} scale={[0.28, 0.58, 0.22]} />
        <mesh ref={earR} geometry={G.sphere} material={M.dogDark} position={[0.88, 0.2, -0.05]} rotation={[0, 0, -0.38]} scale={[0.28, 0.58, 0.22]} />
      </group>
    </group>
  );
}

/* ---------- the cat ---------- */
const tailCurve = new THREE.CatmullRomCurve3([[0, 0, 0], [0.5, 0.08, 0.1], [0.75, 0.6, 0.1], [0.6, 1.2, 0]].map((v) => new THREE.Vector3(...v)));
const tailGeo = new THREE.TubeGeometry(tailCurve, 28, 0.16, 12, false);

function Cat({ pointer, ...props }) {
  const head = useRef(); const tail = useRef(); const eyes = useRef(); const body = useRef();
  useFrame((s, dt) => {
    const t = s.clock.elapsedTime; const a = aim(pointer);
    head.current.rotation.y = damp(head.current.rotation.y, a.x * 0.5, 4, dt);
    head.current.rotation.x = damp(head.current.rotation.x, -a.y * 0.28, 4, dt);
    head.current.rotation.z = Math.sin(t * 0.9) * 0.03;
    tail.current.rotation.z = Math.sin(t * 1.4) * 0.16;
    body.current.scale.y = 0.95 + Math.sin(t * 1.5 + 1) * 0.012;
    eyes.current.scale.y = damp(eyes.current.scale.y, (t + 2) % 5.1 < 0.12 ? 0.08 : 1, 30, dt);
  });
  const whiskers = useMemo(() => [-1, 1].flatMap((side) => [-1, 0, 1].map((i) => ({ side, i }))), []);
  return (
    <group {...props}>
      <group ref={body} position={[0, -1.35, -0.15]} scale={[0.95, 0.95, 0.85]}><mesh geometry={G.sphere} material={M.cat} /></group>
      <mesh geometry={G.sphere} material={M.cream} position={[0, -1.2, 0.5]} scale={[0.5, 0.6, 0.38]} />
      <mesh geometry={G.sphere} material={M.cream} position={[-0.4, -2.02, 0.55]} scale={[0.26, 0.2, 0.34]} />
      <mesh geometry={G.sphere} material={M.cream} position={[0.4, -2.02, 0.55]} scale={[0.26, 0.2, 0.34]} />
      <group ref={tail} position={[0.7, -2.0, -0.45]}>
        <mesh geometry={tailGeo} material={M.catDark} />
        <mesh geometry={G.sphere} material={M.catDark} position={[0.6, 1.2, 0]} scale={0.16} />
      </group>
      <mesh geometry={G.torus} material={M.gold} position={[0, -0.66, 0.1]} rotation={[Math.PI / 2 - 0.2, 0, 0]} scale={[0.82, 0.7, 0.82]} />
      <mesh geometry={G.sphere} material={M.forest} position={[0, -0.9, 0.62]} scale={0.1} />
      <group ref={head}>
        <mesh geometry={G.sphere} material={M.cat} scale={[1.08, 0.92, 0.96]} />
        {[-1, 1].map((s) => (
          <group key={s} position={[s * 0.62, 0.95, 0]} rotation={[0, 0, -s * 0.3]}>
            <mesh geometry={G.cone} material={M.catDark} scale={[0.4, 0.38, 0.2]} />
            <mesh geometry={G.cone} material={M.pink} position={[0, -0.04, 0.06]} scale={[0.25, 0.26, 0.1]} />
          </group>
        ))}
        <group ref={eyes}>
          {[-1, 1].map((s) => (
            <group key={s} position={[s * 0.38, 0.12, 0.88]}>
              <mesh geometry={G.sphere} material={M.amber} scale={[0.15, 0.2, 0.09]} />
              <mesh geometry={G.sphere} material={M.ink} position={[0, 0, 0.06]} scale={[0.045, 0.15, 0.05]} />
              <mesh geometry={G.sphere} material={M.shine} position={[0.04, 0.07, 0.09]} scale={0.03} />
            </group>
          ))}
        </group>
        <mesh geometry={G.sphere} material={M.cream} position={[-0.14, -0.28, 0.88]} scale={[0.2, 0.14, 0.14]} />
        <mesh geometry={G.sphere} material={M.cream} position={[0.14, -0.28, 0.88]} scale={[0.2, 0.14, 0.14]} />
        <mesh geometry={G.sphere} material={M.pink} position={[0, -0.12, 0.95]} scale={[0.09, 0.06, 0.06]} />
        {whiskers.map(({ side, i }) => (
          <mesh key={`${side}${i}`} geometry={G.whisker} material={M.catDark} position={[side * 0.62, -0.22 + i * 0.06, 0.78]} rotation={[0, side * 0.35, Math.PI / 2 + side * i * 0.14]} />
        ))}
      </group>
    </group>
  );
}

/* ---------- floating accents ---------- */
const heartGeo = (() => {
  const s = new THREE.Shape();
  s.moveTo(0, 0.6); s.bezierCurveTo(0, 0.9, -0.5, 1.1, -0.9, 0.8); s.bezierCurveTo(-1.3, 0.4, -0.9, -0.1, 0, -0.8);
  s.bezierCurveTo(0.9, -0.1, 1.3, 0.4, 0.9, 0.8); s.bezierCurveTo(0.5, 1.1, 0, 0.9, 0, 0.6);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.28, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 3 });
  g.center(); return g;
})();

function Floater({ children, position, speed = 1, spin = 0.4, amp = 0.18 }) {
  const ref = useRef();
  useFrame((s) => {
    const t = s.clock.elapsedTime * speed;
    ref.current.position.y = position[1] + Math.sin(t) * amp;
    ref.current.rotation.y = t * spin;
    ref.current.rotation.z = Math.sin(t * 0.7) * 0.2;
  });
  return <group ref={ref} position={position}>{children}</group>;
}
function Bone() {
  return (
    <group rotation={[0, 0, 0.5]} scale={0.8}>
      <mesh geometry={G.cyl} material={M.gold} rotation={[0, 0, Math.PI / 2]} scale={[0.1, 0.95, 0.1]} />
      {[[-0.47, 0.11], [-0.47, -0.11], [0.47, 0.11], [0.47, -0.11]].map(([x, y], i) => <mesh key={i} geometry={G.sphere} material={M.gold} position={[x, y, 0]} scale={0.14} />)}
    </group>
  );
}

/* ---------- soft contact shadow ---------- */
const shadowTex = (() => {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, 'rgba(11,42,34,.55)'); g.addColorStop(1, 'rgba(11,42,34,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
})();
function Shadow({ position, scale }) {
  return (
    <mesh position={position} rotation={[-Math.PI / 2, 0, 0]} scale={scale}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial map={shadowTex} transparent depthWrite={false} />
    </mesh>
  );
}

/* ---------- the whole scene ---------- */
export function Scene({ small = false }) {
  const pointer = usePointer();
  const rig = useRef();
  const { viewport } = useThree();
  useFrame((s, dt) => {
    // Scale to fit narrow screens; ease a slight turn with page scroll for depth.
    const k = Math.min(1, viewport.width / 7.6);
    rig.current.scale.setScalar(damp(rig.current.scale.x, k, 6, dt));
    rig.current.rotation.y = damp(rig.current.rotation.y, Math.sin(window.scrollY * 0.0025) * 0.22, 3, dt);
  });
  return (
    <>
      <ambientLight intensity={0.75} color="#fff6e6" />
      <hemisphereLight args={['#ffffff', '#B7CDB7', 0.7]} />
      <directionalLight position={[4, 6, 5]} intensity={2.1} color="#fff1d6" />
      <directionalLight position={[-5, 2, 3]} intensity={0.6} color="#cfe3d2" />
      <group ref={rig} position={[0, 0.2, 0]}>
        <mesh geometry={G.cyl} material={M.sage} position={[0, -2.55, 0]} scale={[3.5, 0.35, 3.5]} />
        <mesh geometry={G.rim} material={M.gold} position={[0, -2.38, 0]} rotation={[Math.PI / 2, 0, 0]} />
        <Shadow position={[-1.9, -2.36, 0.1]} scale={[3.2, 2.2, 1]} />
        <Shadow position={[1.9, -2.36, 0.2]} scale={[2.8, 2, 1]} />
        <Dog pointer={pointer} position={[-1.85, 0, 0]} rotation={[0, 0.22, 0]} />
        <Cat pointer={pointer} position={[1.75, 0, 0.2]} rotation={[0, -0.22, 0]} scale={0.94} />
        <Floater position={[-3.1, 2.4, -1]} speed={0.9}><Bone /></Floater>
        <Floater position={[3.2, 2.2, -0.8]} speed={1.1}>
          <mesh geometry={G.sphere} material={M.forest} scale={0.3} />
          <mesh geometry={G.torus} material={M.gold} scale={[0.37, 0.37, 0.37]} rotation={[1.2, 0.3, 0]} />
        </Floater>
        {!small && <Floater position={[0.2, 2.75, -1.2]} speed={0.8} spin={0.7}><mesh geometry={heartGeo} material={M.gold} scale={0.32} /></Floater>}
      </group>
    </>
  );
}

/* ---------- canvas wrapper: pauses rendering when off-screen ---------- */
export default function HeroScene({ onReady }) {
  const wrap = useRef();
  const [visible, setVisible] = useState(true);
  const [small, setSmall] = useState(false);
  useEffect(() => {
    setSmall(window.innerWidth < 640);
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.01 });
    if (wrap.current) io.observe(wrap.current);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={wrap} className="h-full w-full" role="img" aria-label="Interactive 3D illustration of a dog and a cat sitting together. Their heads follow your cursor.">
      <Canvas
        dpr={[1, small ? 1.5 : 1.8]}
        frameloop={visible ? 'always' : 'never'}
        camera={{ position: [0, 0.4, 13], fov: 30 }}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        onCreated={() => onReady?.()}
      >
        <Scene small={small} />
      </Canvas>
    </div>
  );
}
