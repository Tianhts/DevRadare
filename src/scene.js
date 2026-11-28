import * as THREE from 'three';
import gsap from 'gsap';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const VIEW = new THREE.Vector3(11.8, 10.7, 14.1);
const TARGET = new THREE.Vector3(0, 0.65, 0);
const DESK_POSITIONS = { 1: [-3.4, -0.35], 2: [0, 0.45], 3: [3.4, -0.35] };
const material = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.72, ...extra });

function block(parent, dimensions, position, mat, radius = 0.04) {
  const geometry = radius ? new RoundedBoxGeometry(...dimensions, 2, radius) : new THREE.BoxGeometry(...dimensions);
  const object = new THREE.Mesh(geometry, mat);
  object.position.set(...position);
  object.castShadow = true;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

function cylinder(parent, radius, height, position, mat, top = radius) {
  const object = new THREE.Mesh(new THREE.CylinderGeometry(top, radius, height, 16), mat);
  object.position.set(...position);
  object.castShadow = true;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

function canvasTexture(width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function addPlant(parent, x, z, scale = 1) {
  const plant = new THREE.Group();
  plant.position.set(x, 0.04, z);
  plant.scale.setScalar(scale);
  parent.add(plant);
  cylinder(plant, 0.25, 0.46, [0, 0.23, 0], material('#f1f1e8'), 0.33);
  cylinder(plant, 0.3, 0.035, [0, 0.47, 0], material('#5b4939'));
  cylinder(plant, 0.025, 0.9, [0, 0.9, 0], material('#45765b'));
  const leafMaterials = [material('#558871'), material('#30664c')];
  for (let i = 0; i < 9; i += 1) {
    const angle = i * 2.4;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 7), leafMaterials[i % 2]);
    leaf.scale.set(0.47, 1.8, 0.8);
    leaf.position.set(Math.cos(angle) * 0.2, 0.83 + (i % 3) * 0.22, Math.sin(angle) * 0.2);
    leaf.rotation.set(Math.sin(angle) * 0.65, angle, Math.cos(angle) * -0.65);
    leaf.castShadow = true;
    plant.add(leaf);
  }
}

function buildOffice(scene) {
  const office = new THREE.Group();
  scene.add(office);
  const cream = material('#f7f7ef');
  const white = material('#f8faf8');
  const wood = material('#d7b993');
  const deepTeal = material('#355c57');
  const dark = material('#344b4b');

  // A bevelled architectural model, with contact shadows and an open front.
  block(office, [12.9, 0.38, 9.25], [0, -0.22, 0], white, 0.13);
  block(office, [12.55, 0.055, 8.9], [0, -0.003, 0], material('#e0ded3'), 0.035);
  const seam = material('#d0d0c6');
  for (let i = 0; i < 19; i += 1) block(office, [12.4, 0.012, 0.012], [0, 0.032, -4.15 + i * 0.46], seam, 0);
  block(office, [12.7, 0.07, 0.11], [0, 0.055, 4.45], wood, 0.015);
  block(office, [0.13, 0.07, 8.9], [6.28, 0.055, 0], wood, 0.015);
  block(office, [12.65, 3.45, 0.16], [0, 1.72, -4.38], cream, 0.035);
  block(office, [0.15, 2.8, 2.9], [-6.27, 1.4, -2.86], cream, 0.03);
  block(office, [12.5, 0.18, 0.21], [0, 0.12, -4.23], white, 0.015);

  // Oversized glazed window, pastel city silhouette and narrow mullions.
  const sky = canvasTexture(768, 384, (ctx, w, h) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, '#dcefeb');
    gradient.addColorStop(1, '#f4f5e9');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ccded8';
    for (let i = 0; i < 16; i += 1) {
      const height = 28 + ((i * 47) % 90);
      ctx.fillRect(i * 53, h - height, 36, height);
    }
    ctx.fillStyle = '#b9d3ca';
    for (let i = 0; i < 9; i += 1) {
      const height = 32 + ((i * 31) % 62);
      ctx.fillRect(i * 98 - 20, h - height, 57, height);
    }
  });
  block(office, [5.2, 2.25, 0.1], [-2.92, 2.03, -4.245], deepTeal, 0.025);
  const windowPane = new THREE.Mesh(new THREE.PlaneGeometry(4.94, 2), new THREE.MeshBasicMaterial({ map: sky }));
  windowPane.position.set(-2.92, 2.03, -4.183);
  office.add(windowPane);
  for (const x of [-5.45, -3.76, -2.08, -0.39]) block(office, [0.075, 2.2, 0.13], [x, 2.03, -4.13], white, 0.008);
  block(office, [5.45, 0.13, 0.42], [-2.92, 0.88, -4.05], white, 0.025);
  block(office, [5.15, 0.045, 0.08], [-2.92, 2.18, -4.08], white, 0);

  // The analyst board is drawn locally instead of downloading a texture.
  const boardTexture = canvasTexture(768, 384, (ctx, w, h) => {
    ctx.fillStyle = '#183e39';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#95c8b6';
    ctx.font = '500 24px sans-serif';
    ctx.fillText('DEVRADAR / MISSION CONTROL', 44, 54);
    ctx.fillStyle = '#f1f7f1';
    ctx.font = '600 43px sans-serif';
    ctx.fillText('Good code. Clear direction.', 44, 117);
    [0.4, 0.58, 0.48, 0.72, 0.62, 0.84, 0.76, 0.96].forEach((value, i) => {
      ctx.fillStyle = i === 7 ? '#b9e2bf' : '#457e6c';
      ctx.fillRect(48 + i * 40, 303 - value * 122, 23, value * 122);
    });
    ctx.fillStyle = '#adc8bc';
    ctx.font = '22px sans-serif';
    ctx.fillText('STATIC AUDIT', 438, 211);
    ctx.fillText('MARKET SIGNALS', 438, 252);
    ctx.fillText('ONE NEXT STEP', 438, 293);
    ctx.fillStyle = '#c8e6be';
    [204, 245, 286].forEach((y) => { ctx.beginPath(); ctx.arc(411, y, 5, 0, Math.PI * 2); ctx.fill(); });
  });
  block(office, [4.05, 2.07, 0.11], [2.56, 2.02, -4.22], dark, 0.04);
  const board = new THREE.Mesh(new THREE.PlaneGeometry(3.84, 1.91), new THREE.MeshBasicMaterial({ map: boardTexture }));
  board.position.set(2.56, 2.02, -4.155);
  office.add(board);

  // Low storage, books, a lamp and server hardware give the room scale.
  block(office, [3.5, 0.7, 0.64], [2.65, 0.4, -3.83], white, 0.035);
  block(office, [3.6, 0.09, 0.76], [2.65, 0.8, -3.83], wood, 0.025);
  for (const x of [1.55, 2.65, 3.75]) {
    block(office, [0.018, 0.51, 0.02], [x, 0.43, -3.497], material('#dce3dd'), 0);
    block(office, [0.23, 0.025, 0.025], [x - 0.32, 0.59, -3.48], deepTeal, 0.005);
  }
  for (let i = 0; i < 5; i += 1) {
    const book = block(office, [0.11, 0.35 + (i % 2) * 0.06, 0.28], [1.32 + i * 0.13, 1.03, -3.82], material(['#729f91', '#d5b680', '#c0cfc3', '#3b655e', '#dfc6a5'][i]), 0.009);
    book.rotation.z = i === 4 ? -0.13 : 0;
  }
  cylinder(office, 0.21, 0.035, [3.55, 0.87, -3.79], dark);
  cylinder(office, 0.025, 0.47, [3.55, 1.1, -3.79], dark);
  cylinder(office, 0.27, 0.2, [3.55, 1.4, -3.79], material('#e9d7b2'), 0.15);

  const rack = new THREE.Group();
  rack.position.set(5.38, 0.08, -3.31);
  office.add(rack);
  block(rack, [0.82, 1.8, 0.82], [0, 0.9, 0], dark, 0.06);
  const panel = material('#243e3c');
  const vent = material('#57736b');
  const indicator = material('#8ee1b6', { emissive: '#4fba8e', emissiveIntensity: 0.7 });
  for (let i = 0; i < 5; i += 1) {
    block(rack, [0.65, 0.22, 0.06], [0, 0.28 + i * 0.28, 0.43], panel, 0.012);
    for (let j = 0; j < 4; j += 1) block(rack, [0.055, 0.025, 0.01], [-0.22 + j * 0.09, 0.28 + i * 0.28, 0.467], vent, 0);
    block(rack, [0.03, 0.03, 0.02], [0.25, 0.28 + i * 0.28, 0.47], indicator, 0.005);
  }

  // Warm slatted side partition, slim bench, and greenery.
  for (let i = 0; i < 11; i += 1) block(office, [0.065, 2.38, 0.075], [-6.15, 1.2, -1.85 + i * 0.19], wood, 0.008);
  block(office, [0.58, 0.18, 2.15], [-5.58, 0.53, 1.97], wood, 0.045);
  block(office, [0.1, 0.45, 0.14], [-5.58, 0.24, 1.15], dark, 0.01);
  block(office, [0.1, 0.45, 0.14], [-5.58, 0.24, 2.8], dark, 0.01);
  block(office, [0.56, 0.13, 0.65], [-5.58, 0.67, 2.35], material('#94aa91'), 0.035);
  addPlant(office, -5.42, -3.42, 1.08);
  addPlant(office, 5.38, 3.3, 1.15);
  addPlant(office, -5.45, 3.53, 0.85);

  [[-3.4, -0.35, '#d2e4df'], [0, 0.45, '#e7dfc9'], [3.4, -0.35, '#dfdbea']].forEach(([x, z, color]) => {
    block(office, [2.92, 0.018, 3.04], [x, 0.044, z + 0.37], material(color), 0.09);
  });
}

export function createScene(container) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#edf2ef');
  scene.fog = new THREE.Fog('#edf2ef', 38, 70);
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
  camera.position.copy(VIEW);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.setAttribute('aria-label', 'Kantor 3D DevRadar dengan tiga meja analisis');
  Object.assign(renderer.domElement.style, { display: 'block', width: '100%', height: '100%' });
  container.appendChild(renderer.domElement);

  const labelRenderer = new CSS2DRenderer();
  Object.assign(labelRenderer.domElement.style, { position: 'absolute', inset: '0', pointerEvents: 'none', overflow: 'hidden' });
  labelRenderer.domElement.className = 'scene-label-layer';
  container.appendChild(labelRenderer.domElement);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(TARGET);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.enablePan = false;
  controls.minDistance = 10;
  controls.maxDistance = 32;
  controls.minPolarAngle = Math.PI * 0.14;
  controls.maxPolarAngle = Math.PI * 0.45;
  controls.minAzimuthAngle = -Math.PI * 0.38;
  controls.maxAzimuthAngle = Math.PI * 0.38;
  controls.update();

  scene.add(new THREE.HemisphereLight('#ffffff', '#aec8b5', 2.3));
  const sunlight = new THREE.DirectionalLight('#fff3db', 3);
  sunlight.position.set(-5, 13, 7);
  sunlight.castShadow = true;
  sunlight.shadow.mapSize.set(2048, 2048);
  Object.assign(sunlight.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 0.5, far: 40 });
  sunlight.shadow.bias = -0.00035;
  sunlight.shadow.normalBias = 0.025;
  sunlight.shadow.radius = 3;
  scene.add(sunlight);
  const fill = new THREE.DirectionalLight('#d9f3ef', 1.4);
  fill.position.set(7, 7, -5);
  scene.add(fill);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), material('#edf2ef'));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.45;
  ground.receiveShadow = true;
  scene.add(ground);
  buildOffice(scene);

  let disposed = false;
  let quality = 'auto';
  const applyQuality = () => {
    const cap = quality === 'high' ? 2 : quality === 'low' ? 1 : window.innerWidth < 720 ? 1.35 : 1.75;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
    renderer.shadowMap.enabled = quality !== 'low';
    const shadowSize = quality === 'high' ? 2048 : 1024;
    if (sunlight.shadow.mapSize.x !== shadowSize) {
      sunlight.shadow.map?.dispose();
      sunlight.shadow.map = null;
      sunlight.shadow.mapSize.set(shadowSize, shadowSize);
      renderer.shadowMap.needsUpdate = true;
    }
  };
  const resize = () => {
    if (disposed) return;
    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    camera.aspect = width / height;
    camera.fov = Math.min(62, 36 * Math.max(1, 1.3 / camera.aspect));
    camera.updateProjectionMatrix();
    applyQuality();
    renderer.setSize(width, height, false);
    labelRenderer.setSize(width, height);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();
  const stopTweens = () => {
    gsap.killTweensOf(camera.position);
    gsap.killTweensOf(controls.target);
  };
  controls.addEventListener('start', stopTweens);
  const moveCamera = (position, target) => {
    stopTweens();
    const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1.25;
    gsap.to(camera.position, { x: position.x, y: position.y, z: position.z, duration, ease: 'power2.inOut' });
    gsap.to(controls.target, { x: target.x, y: target.y, z: target.z, duration, ease: 'power2.inOut' });
  };

  return {
    scene, camera, renderer, labelRenderer, controls,
    update() { controls.update(); },
    setQuality(value) {
      quality = ['auto', 'high', 'low'].includes(value) ? value : 'auto';
      applyQuality();
    },
    resetView() { moveCamera(VIEW, TARGET); },
    focusDesk(id) {
      const position = DESK_POSITIONS[id];
      if (position) moveCamera(new THREE.Vector3(position[0] + 7.8, 7.4, position[1] + 10), new THREE.Vector3(position[0], 0.9, position[1]));
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      observer.disconnect();
      stopTweens();
      controls.removeEventListener('start', stopTweens);
      controls.dispose();
      const geometries = new Set();
      const materials = new Set();
      const textures = new Set();
      scene.traverse((object) => {
        if (object.geometry) geometries.add(object.geometry);
        const list = Array.isArray(object.material) ? object.material : object.material ? [object.material] : [];
        list.forEach((mat) => { materials.add(mat); Object.values(mat).forEach((value) => { if (value?.isTexture) textures.add(value); }); });
        if (object.isCSS2DObject) object.element.remove();
      });
      textures.forEach((texture) => texture.dispose());
      materials.forEach((mat) => mat.dispose());
      geometries.forEach((geometry) => geometry.dispose());
      renderer.dispose();
      renderer.domElement.remove();
      labelRenderer.domElement.remove();
    },
  };
}
