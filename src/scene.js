import * as THREE from 'three';
import gsap from 'gsap';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { DESK_CONFIG } from './desks.js';

/* Ruangan 24 x 16 satuan (dulu 12.9 x 9.25). Ubah VIEW/TARGET untuk sudut kamera awal. */
const VIEW = new THREE.Vector3(18.7, 15.6, 21.3);
const TARGET = new THREE.Vector3(0, 0.9, -0.5);
const PAN_LIMIT = { x: 10, z: 6.5 };
const SRGB = THREE.SRGBColorSpace;

const THEMES = {
  dark: {
    bg: '#0d1117', ground: '#090c10', slab: '#1b222c', floor: '#4a5563', wall: '#1a212b', trim: '#262e39',
    sofa: '#2f3947', led: '#4493f8', glass: '#58a6ff', mote: '#58a6ff', night: true,
    skyTop: '#0a1424', skyBot: '#1c3050', hemi: ['#8aa4c8', '#0d1117', 0.6], sun: ['#b6ccff', 1.5],
    fill: ['#58a6ff', 0.5], exposure: 1.05, env: 0.5, rugMix: 'dark',
  },
  light: {
    bg: '#e9eef3', ground: '#e9eef3', slab: '#d6dde4', floor: '#ced5dc', wall: '#dfe5e9', trim: '#c4cfd8',
    sofa: '#71899f', led: '#0969da', glass: '#9fc3e8', mote: '#ffffff', night: false,
    skyTop: '#cfe6f7', skyBot: '#f3f6ef', hemi: ['#ffffff', '#b9c8d6', 1.05], sun: ['#fff1d6', 1.7],
    fill: ['#dbeaff', 0.55], exposure: 0.95, env: 0.48, rugMix: 'light',
  },
};

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...extra });

function block(parent, dimensions, position, material, radius = 0.04) {
  const geometry = radius ? new RoundedBoxGeometry(...dimensions, 2, radius) : new THREE.BoxGeometry(...dimensions);
  const object = new THREE.Mesh(geometry, material);
  object.position.set(...position);
  object.castShadow = true;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

function cylinder(parent, radius, height, position, material, top = radius) {
  const object = new THREE.Mesh(new THREE.CylinderGeometry(top, radius, height, 20), material);
  object.position.set(...position);
  object.castShadow = true;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function tileTexture() {
  const canvas = makeCanvas(1024, 1024);
  const g = canvas.getContext('2d');
  g.fillStyle = '#e7eaee';
  g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 5200; i += 1) {
    g.fillStyle = `rgba(${i % 2 ? '255,255,255' : '80,90,100'},${Math.random() * 0.07})`;
    g.fillRect(Math.random() * 1024, Math.random() * 1024, 2, 2);
  }
  g.strokeStyle = '#b4bbc4';
  g.lineWidth = 5;
  g.strokeRect(0, 0, 1024, 1024);
  g.beginPath();
  g.moveTo(512, 0); g.lineTo(512, 1024); g.moveTo(0, 512); g.lineTo(1024, 512);
  g.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = SRGB;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(7.9, 5.2);
  texture.anisotropy = 8;
  return texture;
}

function paintSky(canvas, t) {
  const g = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const gradient = g.createLinearGradient(0, 0, 0, h);
  gradient.addColorStop(0, t.skyTop);
  gradient.addColorStop(1, t.skyBot);
  g.fillStyle = gradient;
  g.fillRect(0, 0, w, h);
  if (t.night) {
    g.fillStyle = 'rgba(255,255,255,.8)';
    for (let i = 0; i < 70; i += 1) g.fillRect((i * 131) % w, (i * 53) % (h * 0.55), i % 5 ? 1 : 2, i % 5 ? 1 : 2);
    g.fillStyle = '#e6edf3';
    g.beginPath(); g.arc(w * 0.86, h * 0.24, 16, 0, Math.PI * 2); g.fill();
  }
  const layers = t.night ? [['#101c30', 0.55], ['#0b1424', 0.38]] : [['#c9dbe3', 0.5], ['#b2cbd3', 0.34]];
  layers.forEach(([color, max], layer) => {
    g.fillStyle = color;
    for (let x = -10, i = 0; x < w; i += 1) {
      const bw = 44 + ((i * 37 + layer * 19) % 46);
      const bh = h * max * (0.45 + ((i * 53 + layer * 29) % 55) / 100);
      g.fillRect(x, h - bh, bw, bh);
      if (t.night) {
        g.fillStyle = layer ? '#f2cc60' : '#58a6ff';
        for (let wy = h - bh + 8; wy < h - 6; wy += 14) {
          for (let wx = x + 6; wx < x + bw - 8; wx += 12) if ((Math.floor(wx * 7 + wy * 13) + i) % 5 === 0) g.fillRect(wx, wy, 4, 5);
        }
        g.fillStyle = color;
      }
      x += bw + 4;
    }
  });
}

function paintBoard(canvas) {
  const g = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  g.fillStyle = '#0d1117';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#30363d';
  g.lineWidth = 3;
  g.strokeRect(14, 14, w - 28, h - 28);
  g.fillStyle = '#e6edf3';
  g.font = '700 60px "Segoe UI", sans-serif';
  g.fillText('DevRadar', 56, 108);
  g.fillStyle = '#8b949e';
  g.font = '400 26px "Segoe UI", sans-serif';
  g.fillText('Bukti statis. Prioritas jelas. Misi siap dikerjakan.', 56, 152);
  // A workflow legend, not synthetic commit metrics presented as audit results.
  const stages = [
    ['01', 'PROFILE', '#4493f8'], ['02', 'SECURITY', '#3fb950'],
    ['03', 'MARKET', '#d29922'], ['04', 'SYNTHESIS', '#a371f7'],
    ['05', 'BLUEPRINT', '#39c5cf'],
  ];
  stages.forEach(([number, label, color], index) => {
    const x = 56 + index * 236;
    g.fillStyle = '#161b22';
    g.beginPath(); g.roundRect(x, 230, 210, 148, 15); g.fill();
    g.fillStyle = color;
    g.font = '600 52px "Segoe UI", sans-serif';
    g.fillText(number, x + 22, 294);
    g.font = '600 23px "Segoe UI", sans-serif';
    g.fillText(label, x + 22, 341);
    if (index < stages.length - 1) {
      g.strokeStyle = '#59636f'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(x + 216, 306); g.lineTo(x + 231, 306); g.stroke();
    }
  });
  g.fillStyle = '#8b949e';
  g.font = '24px "Segoe UI", sans-serif';
  g.fillText('READ-ONLY AUDIT', 56, 450);
  g.fillText('CURRENT FILES · HISTORY NOT SCANNED', 56, 494);
  g.fillStyle = '#39c5cf';
  g.font = '600 30px monospace';
  g.fillText('→ MISSION_CHALLENGE.md', 725, 476);
}

function addPlant(parent, plants, x, z, scale = 1) {
  const plant = new THREE.Group();
  plant.position.set(x, 0.04, z);
  plant.scale.setScalar(scale);
  parent.add(plant);
  cylinder(plant, 0.25, 0.46, [0, 0.23, 0], mat('#eef0f2'), 0.33);
  cylinder(plant, 0.3, 0.035, [0, 0.47, 0], mat('#4a3d31'));
  cylinder(plant, 0.025, 0.9, [0, 0.9, 0], mat('#3a7d54'));
  const leafMaterials = [mat('#4d9a6a'), mat('#2f7a4f')];
  for (let i = 0; i < 9; i += 1) {
    const angle = i * 2.4;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 7), leafMaterials[i % 2]);
    leaf.scale.set(0.47, 1.8, 0.8);
    leaf.position.set(Math.cos(angle) * 0.2, 0.83 + (i % 3) * 0.22, Math.sin(angle) * 0.2);
    leaf.rotation.set(Math.sin(angle) * 0.65, angle, Math.cos(angle) * -0.65);
    leaf.castShadow = true;
    plant.add(leaf);
  }
  plants.push({ group: plant, phase: x * 0.7 + z });
}

function buildOffice(scene) {
  const office = new THREE.Group();
  scene.add(office);
  const mats = {
    slab: mat('#fff', { roughness: 0.5 }),
    floor: new THREE.MeshStandardMaterial({ map: tileTexture(), color: '#fff', roughness: 0.32, metalness: 0.06 }),
    wall: mat('#fff'),
    trim: mat('#fff'),
    sofa: mat('#fff', { roughness: 0.9 }),
    glass: new THREE.MeshStandardMaterial({ color: '#fff', transparent: true, opacity: 0.13, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false }),
    led: new THREE.MeshStandardMaterial({ color: '#000', emissive: '#fff', emissiveIntensity: 1.6 }),
  };
  const frame = mat('#161b22');
  const wood = mat('#cfae85', { roughness: 0.5 });
  const dark = mat('#2b3138');
  const plants = [];
  const blinkers = [];
  const rugs = [];

  // Lantai: pelat tebal, ubin porselen besar, garis LED di tepi
  block(office, [24.4, 0.5, 16.4], [0, -0.27, 0], mats.slab, 0.12);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(23.6, 15.6), mats.floor);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.002;
  floor.receiveShadow = true;
  office.add(floor);
  block(office, [24.5, 0.05, 0.05], [0, -0.05, 8.2], mats.led, 0);
  block(office, [0.05, 0.05, 16.4], [12.2, -0.05, 0], mats.led, 0);

  // Dinding belakang: jendela kota + papan DevRadar. Disembunyikan saat kamera berada di belakangnya.
  const back = new THREE.Group();
  office.add(back);
  block(back, [24.4, 5, 0.3], [0, 2.5, -7.95], mats.wall, 0.02);
  block(back, [24, 0.22, 0.1], [0, 0.11, -7.75], mats.trim, 0.01);
  const skyCanvas = makeCanvas(1280, 370);
  const skyTexture = new THREE.CanvasTexture(skyCanvas);
  skyTexture.colorSpace = SRGB;
  block(back, [9.6, 3.1, 0.14], [-5.8, 2.75, -7.78], frame, 0.03);
  const windowPane = new THREE.Mesh(new THREE.PlaneGeometry(9.2, 2.7), new THREE.MeshBasicMaterial({ map: skyTexture }));
  windowPane.position.set(-5.8, 2.75, -7.7);
  back.add(windowPane);
  for (const x of [-8.9, -5.8, -2.7]) block(back, [0.08, 2.75, 0.16], [x, 2.75, -7.7], frame, 0.01);
  block(back, [9.8, 0.14, 0.5], [-5.8, 1.28, -7.6], mats.trim, 0.03);
  const boardCanvas = makeCanvas(1280, 620);
  paintBoard(boardCanvas);
  const boardTexture = new THREE.CanvasTexture(boardCanvas);
  boardTexture.colorSpace = SRGB;
  boardTexture.anisotropy = 8;
  block(back, [6.8, 3.4, 0.14], [5.8, 2.75, -7.78], frame, 0.04);
  const board = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 3.15), new THREE.MeshBasicMaterial({ map: boardTexture }));
  board.position.set(5.8, 2.75, -7.7);
  back.add(board);
  block(back, [6.6, 0.8, 0.7], [5.8, 0.45, -7.35], mats.trim, 0.04);
  block(back, [6.7, 0.08, 0.8], [5.8, 0.88, -7.35], wood, 0.03);
  for (let i = 0; i < 5; i += 1) block(back, [0.11, 0.38 + (i % 2) * 0.07, 0.28], [3.2 + i * 0.14, 1.12, -7.4], mat(['#4493f8', '#d29922', '#a371f7', '#3fb950', '#8b949e'][i]), 0.01);

  // Dinding kaca di sisi kiri (tembus pandang, jadi tidak menghalangi saat diputar)
  for (const z of [-7.9, -3.95, 0, 3.95, 7.9]) block(office, [0.12, 4.4, 0.12], [-11.95, 2.2, z], frame, 0.01);
  block(office, [0.12, 0.1, 16], [-11.95, 4.4, 0], frame, 0.01);
  block(office, [0.12, 0.1, 16], [-11.95, 0.1, 0], frame, 0.01);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(15.8, 4.3), mats.glass);
  glass.rotation.y = Math.PI / 2;
  glass.position.set(-11.95, 2.25, 0);
  office.add(glass);

  // Rak server dengan lampu berkedip
  [9.5, 10.6].forEach((x, index) => {
    const rack = new THREE.Group();
    rack.position.set(x, 0.05, -6.9);
    office.add(rack);
    block(rack, [0.9, 2.1, 0.9], [0, 1.05, 0], dark, 0.06);
    for (let i = 0; i < 6; i += 1) {
      block(rack, [0.72, 0.22, 0.06], [0, 0.3 + i * 0.3, 0.47], mat('#1c2128'), 0.012);
      const indicator = new THREE.MeshStandardMaterial({ color: '#0d1117', emissive: i % 3 === 0 ? '#d29922' : '#3fb950', emissiveIntensity: 1 });
      block(rack, [0.035, 0.035, 0.02], [0.28, 0.3 + i * 0.3, 0.51], indicator, 0.005);
      blinkers.push({ mat: indicator, speed: 1.6 + ((i + index * 3) % 4) * 0.7, phase: i * 1.3 + index });
    }
  });

  // Karpet di bawah tiap meja (warna mengikuti tema)
  DESK_CONFIG.forEach((c) => {
    const rug = mat('#fff', { roughness: 0.95 });
    block(office, [4.3, 0.025, 4.5], [c.x, 0.032, c.z - 0.5], rug, 0.1);
    rugs.push({ mat: rug, light: new THREE.Color(c.pale), dark: new THREE.Color(c.color).multiplyScalar(0.3) });
    // Lampu gantung
    cylinder(office, 0.012, 1.4, [c.x, 4.3, c.z - 0.3], dark);
    cylinder(office, 0.5, 0.2, [c.x, 3.6, c.z - 0.3], mat('#e6edf3', { roughness: 0.4 }), 0.14);
    cylinder(office, 0.42, 0.02, [c.x, 3.49, c.z - 0.3], new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#ffe2a8', emissiveIntensity: 1.4 }));
  });

  // Area santai: sofa, karpet bundar, meja kopi
  const loungeRug = mat('#fff', { roughness: 0.95 });
  cylinder(office, 2.5, 0.025, [-7.6, 0.035, 4.6], loungeRug);
  rugs.push({ mat: loungeRug, light: new THREE.Color('#cfd8e3'), dark: new THREE.Color('#222b36') });
  block(office, [3.4, 0.45, 1.2], [-7.6, 0.3, 6.1], mats.sofa, 0.12);
  block(office, [3.4, 0.75, 0.3], [-7.6, 0.62, 6.55], mats.sofa, 0.1);
  for (const x of [-9.4, -5.8]) block(office, [0.3, 0.7, 1.2], [x, 0.45, 6.1], mats.sofa, 0.1);
  cylinder(office, 0.65, 0.06, [-7.6, 0.52, 4.3], wood);
  cylinder(office, 0.05, 0.46, [-7.6, 0.27, 4.3], dark);
  cylinder(office, 0.3, 0.04, [-7.6, 0.04, 4.3], dark);
  cylinder(office, 0.07, 0.12, [-7.4, 0.61, 4.3], mat('#f4f6f8'));

  addPlant(office, plants, -11.0, -7.0, 1.2);
  addPlant(office, plants, 11.2, 7.0, 1.25);
  addPlant(office, plants, -11.0, 7.2, 0.95);
  addPlant(office, plants, 2.9, -7.0, 0.9);
  addPlant(office, plants, -4.6, 0.15, 0.8);

  // Debu cahaya yang melayang pelan
  const moteCount = 140;
  const motePositions = new Float32Array(moteCount * 3);
  const moteBase = [];
  for (let i = 0; i < moteCount; i += 1) {
    const base = { x: (Math.random() - 0.5) * 22, y: Math.random() * 5, z: (Math.random() - 0.5) * 14, speed: 0.05 + Math.random() * 0.1 };
    moteBase.push(base);
    motePositions.set([base.x, base.y, base.z], i * 3);
  }
  const moteGeometry = new THREE.BufferGeometry();
  moteGeometry.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const moteMaterial = new THREE.PointsMaterial({ size: 0.06, transparent: true, opacity: 0.45, depthWrite: false });
  office.add(new THREE.Points(moteGeometry, moteMaterial));

  const sky = (t) => { paintSky(skyCanvas, t); skyTexture.needsUpdate = true; };
  return {
    setTheme(t) {
      mats.slab.color.set(t.slab);
      mats.floor.color.set(t.floor);
      mats.wall.color.set(t.wall);
      mats.trim.color.set(t.trim);
      mats.sofa.color.set(t.sofa);
      mats.glass.color.set(t.glass);
      mats.led.emissive.set(t.led);
      moteMaterial.color.set(t.mote);
      rugs.forEach((rug) => rug.mat.color.copy(t.rugMix === 'dark' ? rug.dark : rug.light));
      sky(t);
    },
    animate(elapsed, camera, calm) {
      back.visible = camera.position.z > -7.6;
      blinkers.forEach((b) => { b.mat.emissiveIntensity = calm ? 1 : 0.35 + 0.9 * Math.max(0, Math.sin(elapsed * b.speed + b.phase)); });
      plants.forEach((p) => { p.group.rotation.z = calm ? 0 : Math.sin(elapsed * 0.9 + p.phase) * 0.025; });
      const attribute = moteGeometry.attributes.position;
      moteBase.forEach((m, i) => {
        attribute.setY(i, calm ? m.y : (m.y + elapsed * m.speed) % 5);
        attribute.setX(i, m.x + (calm ? 0 : Math.sin(elapsed * 0.2 + i) * 0.25));
      });
      attribute.needsUpdate = true;
    },
  };
}

function savedTheme() {
  let saved = null;
  try { saved = localStorage.getItem('devradar-theme'); } catch { /* penyimpanan dinonaktifkan */ }
  return saved === 'light' ? 'light' : 'dark'; // pertama kali dibuka selalu gelap
}

export function createScene(container) {
  const root = document.documentElement;
  root.dataset.theme = savedTheme();
  const currentTheme = () => (root.dataset.theme === 'light' ? THEMES.light : THEMES.dark);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(currentTheme().bg);
  scene.fog = new THREE.Fog(currentTheme().bg, 55, 110);
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 200);
  camera.position.copy(VIEW);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = SRGB;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.setAttribute('aria-label', 'Kantor IT DevRadar dengan lima pekerja: Profiler, Secret Sentry, Market Radar, Gap Analyst, dan Mission Architect');
  Object.assign(renderer.domElement.style, { display: 'block', width: '100%', height: '100%' });
  container.appendChild(renderer.domElement);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = environment;
  pmrem.dispose();

  const labelRenderer = new CSS2DRenderer();
  Object.assign(labelRenderer.domElement.style, { position: 'absolute', inset: '0', pointerEvents: 'none', overflow: 'hidden' });
  labelRenderer.domElement.className = 'scene-label-layer';
  container.appendChild(labelRenderer.domElement);

  // Kamera bebas diputar 360 derajat dan digeser; tidak bisa turun ke bawah lantai.
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(TARGET);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.enablePan = true;
  controls.screenSpacePanning = false;
  controls.zoomToCursor = true;
  controls.minDistance = 5.5;
  controls.maxDistance = 48;
  controls.minPolarAngle = Math.PI * 0.08;
  controls.maxPolarAngle = Math.PI * 0.495;
  controls.update();

  const hemisphere = new THREE.HemisphereLight('#fff', '#888', 1);
  scene.add(hemisphere);
  const sunlight = new THREE.DirectionalLight('#fff', 2);
  sunlight.position.set(-8, 16, 10);
  sunlight.castShadow = true;
  sunlight.shadow.mapSize.set(2048, 2048);
  Object.assign(sunlight.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 0.5, far: 50 });
  sunlight.shadow.bias = -0.00035;
  sunlight.shadow.normalBias = 0.03;
  sunlight.shadow.radius = 3;
  scene.add(sunlight);
  const fill = new THREE.DirectionalLight('#fff', 1);
  fill.position.set(9, 8, -6);
  scene.add(fill);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), mat('#fff'));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.55;
  ground.receiveShadow = true;
  scene.add(ground);
  const office = buildOffice(scene);

  let updateThemeControl = () => {};
  const applyTheme = () => {
    const t = currentTheme();
    scene.background.set(t.bg);
    scene.fog.color.set(t.bg);
    ground.material.color.set(t.ground);
    hemisphere.color.set(t.hemi[0]); hemisphere.groundColor.set(t.hemi[1]); hemisphere.intensity = t.hemi[2];
    sunlight.color.set(t.sun[0]); sunlight.intensity = t.sun[1];
    fill.color.set(t.fill[0]); fill.intensity = t.fill[1];
    renderer.toneMappingExposure = t.exposure;
    scene.environmentIntensity = t.env;
    office.setTheme(t);
    updateThemeControl();
  };
  applyTheme();
  const themeObserver = new MutationObserver(applyTheme);
  themeObserver.observe(root, { attributes: true, attributeFilter: ['data-theme'] });

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'theme-toggle';
  // An opaque control keeps its icon legible even over a software-rendered canvas.
  toggle.style.background = 'var(--panel)';
  toggle.style.backdropFilter = 'none';
  updateThemeControl = () => {
    const light = root.dataset.theme === 'light';
    const shape = light
      ? '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'
      : '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>';
    toggle.innerHTML = `<svg class="theme-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shape}</svg>`;
    toggle.title = light ? 'Gunakan tema gelap' : 'Gunakan tema terang';
    toggle.setAttribute('aria-label', toggle.title);
    toggle.setAttribute('aria-pressed', String(!light));
  };
  updateThemeControl();
  const onToggle = () => {
    const next = root.dataset.theme === 'light' ? 'dark' : 'light';
    root.dataset.theme = next;
    try { localStorage.setItem('devradar-theme', next); } catch { /* abaikan */ }
  };
  toggle.addEventListener('click', onToggle);
  container.appendChild(toggle);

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
    const duration = reducedMotion.matches ? 0 : 1.4;
    gsap.to(camera.position, { x: position.x, y: position.y, z: position.z, duration, ease: 'power3.inOut' });
    gsap.to(controls.target, { x: target.x, y: target.y, z: target.z, duration, ease: 'power3.inOut' });
  };

  const animationStart = performance.now();
  const shift = new THREE.Vector3();
  return {
    scene, camera, renderer, labelRenderer, controls,
    update(_delta, elapsed) {
      controls.update();
      // Batasi geseran kamera agar tidak keluar dari area kantor
      shift.set(
        THREE.MathUtils.clamp(controls.target.x, -PAN_LIMIT.x, PAN_LIMIT.x) - controls.target.x,
        THREE.MathUtils.clamp(controls.target.y, 0.2, 3) - controls.target.y,
        THREE.MathUtils.clamp(controls.target.z, -PAN_LIMIT.z, PAN_LIMIT.z) - controls.target.z,
      );
      if (shift.lengthSq() > 0) { controls.target.add(shift); camera.position.add(shift); }
      office.animate(Number.isFinite(elapsed) ? elapsed : (performance.now() - animationStart) / 1000, camera, reducedMotion.matches);
    },
    setQuality(value) {
      quality = ['auto', 'high', 'low'].includes(value) ? value : 'auto';
      applyQuality();
    },
    resetView() { moveCamera(VIEW, TARGET); },
    focusDesk(id) {
      const desk = DESK_CONFIG.find((item) => item.id === id);
      if (desk) moveCamera(new THREE.Vector3(desk.x + 5.7, 3.9, desk.z + 3.4), new THREE.Vector3(desk.x + 0.1, 1.5, desk.z - 0.35));
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      observer.disconnect();
      themeObserver.disconnect();
      toggle.removeEventListener('click', onToggle);
      toggle.remove();
      stopTweens();
      controls.removeEventListener('start', stopTweens);
      controls.dispose();
      const geometries = new Set();
      const materials = new Set();
      const textures = new Set([environment]);
      scene.traverse((object) => {
        if (object.geometry) geometries.add(object.geometry);
        const list = Array.isArray(object.material) ? object.material : object.material ? [object.material] : [];
        list.forEach((m) => { materials.add(m); Object.values(m).forEach((value) => { if (value?.isTexture) textures.add(value); }); });
        if (object.isCSS2DObject) object.element.remove();
      });
      textures.forEach((texture) => texture.dispose());
      materials.forEach((m) => m.dispose());
      geometries.forEach((geometry) => geometry.dispose());
      renderer.dispose();
      renderer.domElement.remove();
      labelRenderer.domElement.remove();
    },
  };
}
