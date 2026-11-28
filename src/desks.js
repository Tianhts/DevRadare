import * as THREE from 'three';
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';

export const DESK_CONFIG = [
  { id: 1, name: "Profiler", x: -4, color: 0x38bdf8 },
  { id: 2, name: "Market Hunter", x: 0, color: 0xf59e0b },
  { id: 3, name: "Gap Analyst", x: 4, color: 0x10b981 }
];

export function buildDesks(scene) {
  const deskRegistry = {};

  DESK_CONFIG.forEach(d => {
    const group = new THREE.Group();

    // Meja
    const table = new THREE.Mesh(
      new THREE.BoxGeometry(2, 0.8, 1.2),
      new THREE.MeshStandardMaterial({ color: 0x334155 })
    );
    table.position.y = 0.4;
    group.add(table);

    // Laptop
    const laptop = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.05, 0.4),
      new THREE.MeshStandardMaterial({ color: d.color })
    );
    laptop.position.set(0, 0.82, 0);
    group.add(laptop);

    // Avatar Karyawan
    const char = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.25, 1.2, 16),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8 })
    );
    char.position.set(0, 0.6, -0.9);
    group.add(char);

    // Balon Dialog CSS2D
    const bubbleDiv = document.createElement('div');
    bubbleDiv.className = 'bubble';
    bubbleDiv.textContent = `${d.name} Siap`;
    const label = new CSS2DObject(bubbleDiv);
    label.position.set(0, 1.8, -0.9);
    group.add(label);

    group.position.set(d.x, 0, 0);
    scene.add(group);

    deskRegistry[d.id] = { group, bubbleDiv, targetX: d.x };
  });

  return deskRegistry;
}