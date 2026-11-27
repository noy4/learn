import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

export default function PlaneScene() {
  const mountRef = useRef<HTMLDivElement>(null);
  const [wireframe, setWireframe] = useState(false);
  const [rotation, setRotation] = useState(0.5);
  const [color, setColor] = useState('#4f8cff');
  const meshRef = useRef<THREE.Mesh | null>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
    camera.position.set(3, 3, 3);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    mount.appendChild(renderer.domElement);

    const geometry = new THREE.PlaneGeometry(2, 2, 20, 20);
    const material = new THREE.MeshStandardMaterial({
      color,
      side: THREE.DoubleSide,
      wireframe,
    });
    const mesh = new THREE.Mesh(geometry, material);
    meshRef.current = mesh;
    scene.add(mesh);

    const grid = new THREE.GridHelper(4, 20, 0x888888, 0x444444);
    scene.add(grid);

    const ambient = new THREE.AmbientLight(0xffffff, 1.2);
    const dir = new THREE.DirectionalLight(0xffffff, 2);
    dir.position.set(5, 10, 7);
    scene.add(ambient, dir);

    const resize = () => {
      const { clientWidth: w, clientHeight: h } = mount;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(mount);

    let raf = 0;
    const tick = () => {
      mesh.rotation.x = rotation;
      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    tick();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.dispose();
      geometry.dispose();
      material.dispose();
      mount.removeChild(renderer.domElement);
      meshRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    mesh.rotation.x = rotation;
  }, [rotation]);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const mat = mesh.material as THREE.MeshStandardMaterial;
    mat.wireframe = wireframe;
    mat.color.set(color);
    mat.needsUpdate = true;
  }, [wireframe, color]);

  return (
    <div className="relative h-dvh w-full">
      <div ref={mountRef} className="absolute inset-0" />
      <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-5 rounded-xl border border-black/10 bg-white/80 px-5 py-3 text-sm shadow-lg backdrop-blur dark:border-white/10 dark:bg-black/60 dark:text-white">
        <label className="flex items-center gap-2">
          X回転
          <input
            type="range"
            min={-Math.PI}
            max={Math.PI}
            step={0.01}
            value={rotation}
            onChange={(e) => setRotation(Number(e.target.value))}
          />
        </label>
        <label className="flex items-center gap-2">
          color
          <input
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
          />
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={wireframe}
            onChange={(e) => setWireframe(e.target.checked)}
          />
          wireframe
        </label>
      </div>
    </div>
  );
}
