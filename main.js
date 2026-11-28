import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import gsap from 'gsap';

const scene = new THREE.Scene();
scene.background = new THREE.Color('#0f172a');

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(12, 10, 14);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
document.getElementById('app').appendChild(renderer.domElement);

const labelRenderer = new CSS2DRenderer();
labelRenderer.setSize(window.innerWidth, window.innerHeight);
labelRenderer.domElement.style.position = 'absolute';
labelRenderer.domElement.style.top = '0px';
labelRenderer.domElement.style.pointerEvents = 'none';
document.body.appendChild(labelRenderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;

scene.add(new THREE.AmbientLight(0xffffff, 0.6));
const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
dirLight.position.set(10, 20, 10);
scene.add(dirLight);

const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(16, 12),
  new THREE.MeshStandardMaterial({ color: 0x1e293b })
);
floor.rotation.x = -Math.PI / 2;
scene.add(floor);

const desksData = [
  { id: 1, name: "Profiler", x: -4, color: 0x38bdf8 },
  { id: 2, name: "Market Hunter", x: 0, color: 0xf59e0b },
  { id: 3, name: "Gap Analyst", x: 4, color: 0x10b981 }
];

const deskObjects = {};

desksData.forEach(d => {
  const group = new THREE.Group();

  const table = new THREE.Mesh(
    new THREE.BoxGeometry(2, 0.8, 1.2),
    new THREE.MeshStandardMaterial({ color: 0x334155 })
  );
  table.position.y = 0.4;
  group.add(table);

  const laptop = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.05, 0.4),
    new THREE.MeshStandardMaterial({ color: d.color })
  );
  laptop.position.set(0, 0.82, 0);
  group.add(laptop);

  const char = new THREE.Mesh(
    new THREE.CylinderGeometry(0.25, 0.25, 1.2, 16),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8 })
  );
  char.position.set(0, 0.6, -0.9);
  group.add(char);

  const bubbleDiv = document.createElement('div');
  bubbleDiv.className = 'bubble';
  bubbleDiv.textContent = `${d.name} Siap`;
  const label = new CSS2DObject(bubbleDiv);
  label.position.set(0, 1.8, -0.9);
  group.add(label);

  group.position.set(d.x, 0, 0);
  scene.add(group);

  deskObjects[d.id] = { group, bubbleDiv, targetX: d.x };
});

let currentStep = 0;
let events = [];

async function startReplay() {
  try {
    const res = await fetch('/events.jsonl');
    if (!res.ok) throw new Error("File belum ada");
    const text = await res.text();
    events = text.trim().split('\n').filter(Boolean).map(line => JSON.parse(line));
    playNext();
  } catch (err) {
    document.getElementById('board-content').innerHTML = 
      "<span style='color:#f87171'>Menunggu file events.jsonl... Jalankan backend pipeline!</span>";
  }
}

function playNext() {
  if (currentStep >= events.length) {
    document.getElementById('hud-status').textContent = "Selesai ✓";
    return;
  }

  const evt = events[currentStep];
  const desk = deskObjects[evt.desk_id];

  document.getElementById('hud-desk').textContent = `Meja ${evt.desk_id} (${evt.agent_id})`;
  document.getElementById('hud-status').textContent = evt.status;

  gsap.to(camera.position, {
    x: desk.targetX + 3,
    y: 5,
    z: 5,
    duration: 1.2,
    onUpdate: () => controls.target.set(desk.targetX, 0.5, 0)
  });

  desk.bubbleDiv.textContent = evt.bubble_text;
  desk.bubbleDiv.className = `bubble ${evt.status}`;

  if (evt.stage === "SYNTHESIS" && evt.status === "SUCCESS") {
    const p = evt.payload;
    document.getElementById('board-content').innerHTML = `
      <p style="color:#10b981; margin:4px 0;"><strong>Kekuatan:</strong> ${p.strengths?.[0] || p.rule_based_strengths?.[0] || '-'}</p>
      <p style="color:#f59e0b; margin:4px 0;"><strong>Gap:</strong> ${p.observed_gaps?.[0] || p.rule_based_gaps?.[0] || '-'}</p>
      <p style="color:#38bdf8; margin:4px 0;"><strong>Misi:</strong> ${p.actionable_mission || '-'}</p>
    `;
  }

  currentStep++;
  setTimeout(playNext, 2500);
}

function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
  labelRenderer.render(scene, camera);
}
animate();

startReplay();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  labelRenderer.setSize(window.innerWidth, window.innerHeight);
});