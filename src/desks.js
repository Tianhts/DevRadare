import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const DESK_CONFIG = [
  { id: 1, name: 'Profiler', x: -3.4, z: -0.35, color: '#289783', pale: '#c0e0d7' },
  { id: 2, name: 'Market Hunter', x: 0, z: 0.45, color: '#cc9b4f', pale: '#e8d5b2' },
  { id: 3, name: 'Gap Analyst', x: 3.4, z: -0.35, color: '#9284bd', pale: '#d8d1e7' },
];

const standard = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.65, ...extra });

function box(parent, size, position, material, radius = 0.03) {
  const mesh = new THREE.Mesh(radius ? new RoundedBoxGeometry(...size, 2, radius) : new THREE.BoxGeometry(...size), material);
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function cylinder(parent, top, bottom, height, position, material, segments = 16) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, height, segments), material);
  mesh.position.set(...position);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

function lineBetween(parent, start, end, radius, material) {
  const from = new THREE.Vector3(...start);
  const to = new THREE.Vector3(...end);
  const direction = to.clone().sub(from);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, direction.length(), 10), material);
  mesh.position.copy(from.add(to).multiplyScalar(0.5));
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

function screenTexture(config) {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 400;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#173831';
  ctx.fillRect(0, 0, 640, 400);
  ctx.fillStyle = '#214b40';
  ctx.fillRect(0, 0, 640, 42);
  ['#edb28e', '#dec785', '#94c4a1'].forEach((color, i) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(20 + i * 21, 21, 5, 0, Math.PI * 2); ctx.fill(); });
  ctx.fillStyle = '#c6e2d6';
  ctx.font = '15px monospace';
  ctx.fillText(`${config.name.toLowerCase().replace(' ', '_')}.py`, 108, 26);
  if (config.id === 2) {
    ctx.fillStyle = '#dddbbc';
    ctx.font = 'bold 22px monospace';
    ctx.fillText('MARKET SIGNALS', 42, 94);
    const names = ['Docker', 'PostgreSQL', 'Redis', 'Testing'];
    const widths = [380, 300, 240, 340];
    names.forEach((name, i) => {
      ctx.fillStyle = '#c1d3b9'; ctx.font = '18px monospace'; ctx.fillText(name, 42, 142 + i * 59);
      ctx.fillStyle = '#31584b'; ctx.fillRect(42, 153 + i * 59, 520, 12);
      ctx.fillStyle = i % 2 ? '#a5c7a4' : '#d0b17b'; ctx.fillRect(42, 153 + i * 59, widths[i], 12);
    });
  } else {
    const lines = config.id === 1
      ? ['def audit_repository(repo):', '    metrics = scan_sources(repo)', '    for function in metrics:', '        measure_complexity()', '', '    return {', '        "tests": detected,', '        "ci": configured,', '        "analysis": complete', '    }']
      : ['class NextMission:', '    strengths = find_evidence()', '    signals = compare_snapshot()', '', '    def recommend(self):', '        return one_clear_step(', '            evidence=strengths,', '            context=signals', '        )', '# Ready when you are.'];
    lines.forEach((line, i) => {
      ctx.fillStyle = '#527a68'; ctx.font = '16px monospace'; ctx.fillText(String(i + 1).padStart(2, ' '), 16, 79 + i * 29);
      ctx.fillStyle = line.includes('def ') || line.includes('class ') ? '#d1bc86' : line.startsWith('#') ? '#759a80' : '#badac4';
      ctx.fillText(line, 56, 79 + i * 29);
    });
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeRobot(parent, config) {
  const robot = new THREE.Group();
  robot.position.set(0.15, 0, 1.1);
  parent.add(robot);
  const shell = standard('#edf2e9');
  const accent = standard(config.color);
  const joints = standard('#4b635d');
  const dark = standard('#1c3c35');
  const glow = standard('#bdedc4', { emissive: '#84dca7', emissiveIntensity: 0.7 });

  // Contoured task chair, stem, five feet and wheels.
  cylinder(robot, 0.055, 0.065, 0.48, [0, 0.32, 0], joints);
  for (let i = 0; i < 5; i += 1) {
    const angle = (i / 5) * Math.PI * 2;
    const end = [Math.sin(angle) * 0.4, 0.1, Math.cos(angle) * 0.4];
    lineBetween(robot, [0, 0.15, 0], end, 0.035, joints);
    const wheel = cylinder(robot, 0.055, 0.055, 0.05, [end[0], 0.08, end[2]], dark, 10);
    wheel.rotation.z = Math.PI / 2;
  }
  box(robot, [0.76, 0.14, 0.67], [0, 0.63, 0.05], accent, 0.09);
  box(robot, [0.72, 0.7, 0.12], [0, 1.01, 0.42], accent, 0.08);
  box(robot, [0.58, 0.6, 0.16], [0, 1.01, 0.48], standard(config.pale), 0.05);

  // Rounded robot body, articulated arms and expressive display face.
  box(robot, [0.6, 0.58, 0.43], [0, 1.08, 0], shell, 0.12);
  box(robot, [0.28, 0.14, 0.025], [0, 1.12, 0.225], accent, 0.035);
  cylinder(robot, 0.09, 0.09, 0.15, [0, 1.43, 0], joints);
  const head = new THREE.Group();
  head.position.y = 1.72;
  head.rotation.y = -0.2;
  robot.add(head);
  box(head, [0.76, 0.6, 0.6], [0, 0, 0], shell, 0.15);
  box(head, [0.59, 0.35, 0.04], [0, 0, 0.305], dark, 0.075);
  const leftEye = box(head, [0.105, 0.115, 0.025], [-0.15, 0.015, 0.33], glow, 0.035);
  const rightEye = box(head, [0.105, 0.115, 0.025], [0.15, 0.015, 0.33], glow, 0.035);
  cylinder(head, 0.023, 0.023, 0.16, [0.17, 0.37, 0], joints);
  const antenna = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), accent);
  antenna.position.set(0.17, 0.48, 0);
  head.add(antenna);
  for (const side of [-1, 1]) {
    const ear = cylinder(head, 0.13, 0.13, 0.09, [side * 0.4, 0, 0], accent);
    ear.rotation.z = Math.PI / 2;
    lineBetween(robot, [side * 0.34, 1.24, 0], [side * 0.47, 1.04, -0.15], 0.105, shell);
    lineBetween(robot, [side * 0.47, 1.04, -0.15], [side * 0.36, 1.02, -0.59], 0.085, shell);
    box(robot, [0.18, 0.09, 0.18], [side * 0.36, 1.02, -0.62], joints, 0.04);
    lineBetween(robot, [side * 0.17, 0.88, -0.02], [side * 0.2, 0.55, -0.22], 0.1, shell);
    lineBetween(robot, [side * 0.2, 0.55, -0.22], [side * 0.2, 0.18, -0.22], 0.085, joints);
    box(robot, [0.2, 0.13, 0.34], [side * 0.2, 0.14, -0.32], shell, 0.04);
  }
  return { head, leftEye, rightEye };
}

export function buildDesks(scene) {
  const registry = {};
  DESK_CONFIG.forEach((config) => {
    const group = new THREE.Group();
    group.position.set(config.x, 0.07, config.z);
    scene.add(group);
    const wood = standard('#e3c9a3');
    const white = standard('#f7f8f1');
    const dark = standard('#354f47');
    const accent = standard(config.color);

    box(group, [2.5, 0.12, 1.22], [0, 0.99, 0], wood, 0.06);
    box(group, [2.35, 0.035, 1.12], [0, 1.064, 0], standard('#eddbbc'), 0.035);
    for (const x of [-1.03, 1.03]) {
      for (const z of [-0.43, 0.43]) box(group, [0.09, 0.92, 0.09], [x, 0.48, z], white, 0.018);
      box(group, [0.12, 0.06, 1.03], [x, 0.09, 0], dark, 0.02);
    }
    box(group, [0.88, 0.02, 0.47], [0.08, 1.1, 0.18], standard('#637c70'), 0.025);
    box(group, [0.62, 0.035, 0.21], [0.01, 1.13, 0.22], white, 0.015);
    const keyMaterial = standard('#b6c5ba');
    for (let i = 0; i < 3; i += 1) box(group, [0.52, 0.008, 0.008], [0.01, 1.15, 0.15 + i * 0.055], keyMaterial, 0);
    box(group, [0.09, 0.05, 0.13], [0.47, 1.14, 0.22], white, 0.025);

    // A widescreen display on an articulated stand.
    box(group, [0.44, 0.035, 0.26], [-0.13, 1.11, -0.3], dark, 0.025);
    box(group, [0.065, 0.26, 0.065], [-0.13, 1.23, -0.35], dark, 0.01);
    box(group, [1.27, 0.81, 0.09], [-0.13, 1.7, -0.35], dark, 0.045);
    const display = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.71), new THREE.MeshBasicMaterial({ map: screenTexture(config) }));
    display.position.set(-0.13, 1.7, -0.298);
    group.add(display);
    const light = box(group, [0.035, 0.015, 0.012], [0.39, 1.322, -0.295], standard('#a6dec0', { emissive: '#72bc94', emissiveIntensity: 0.6 }), 0.004);

    const notebook = box(group, [0.34, 0.045, 0.43], [-0.93, 1.12, 0.16], accent, 0.02);
    notebook.rotation.y = -0.17;
    box(group, [0.31, 0.008, 0.4], [-0.93, 1.146, 0.16], standard(config.pale), 0.014).rotation.y = -0.17;
    cylinder(group, 0.095, 0.08, 0.18, [0.91, 1.19, 0.24], white);
    cylinder(group, 0.075, 0.075, 0.012, [0.91, 1.285, 0.24], standard('#78604a'));
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.018, 6, 12), white);
    handle.position.set(1, 1.19, 0.24);
    group.add(handle);
    cylinder(group, 0.12, 0.12, 0.025, [0.94, 1.115, -0.35], dark);
    lineBetween(group, [0.94, 1.13, -0.35], [0.94, 1.65, -0.35], 0.02, dark);
    lineBetween(group, [0.94, 1.65, -0.35], [0.71, 1.79, -0.35], 0.02, dark);
    cylinder(group, 0.12, 0.07, 0.1, [0.67, 1.78, -0.35], accent);

    const robot = makeRobot(group, config);
    const badge = document.createElement('div');
    badge.className = 'desk-label';
    badge.dataset.desk = String(config.id);
    badge.style.setProperty('--desk-color', config.color);
    const dot = document.createElement('span');
    dot.className = 'desk-label-dot';
    const name = document.createElement('span');
    name.className = 'desk-label-name';
    name.textContent = config.name;
    const state = document.createElement('span');
    state.className = 'desk-label-state';
    state.textContent = 'Siap';
    badge.append(dot, name, state);
    const label = new CSS2DObject(badge);
    label.position.set(0, 2.85, 0.05);
    group.add(label);
    const bubbleDiv = document.createElement('span');
    bubbleDiv.className = 'bubble scene-description';
    bubbleDiv.hidden = true;
    badge.appendChild(bubbleDiv);

    let status = 'IDLE';
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    registry[config.id] = {
      group, bubbleDiv, targetX: config.x, targetZ: config.z, position: group.position,
      setStatus(value) {
        status = value;
        badge.dataset.status = value;
        state.textContent = { WORKING: 'Bekerja', SUCCESS: 'Selesai', ERROR: 'Gagal', IDLE: 'Siap' }[value] || 'Siap';
        dot.style.backgroundColor = value === 'ERROR' ? '#d36b62' : config.color;
        light.material.color.set(value === 'ERROR' ? '#d36b62' : '#a6dec0');
      },
      update(elapsed) {
        const animate = status === 'WORKING' && !reducedMotion.matches;
        robot.head.rotation.y = -0.2 + (animate ? Math.sin(elapsed * 1.7 + config.id) * 0.13 : 0);
        robot.head.position.y = 1.72 + (animate ? Math.sin(elapsed * 2.7) * 0.025 : 0);
        const blink = !reducedMotion.matches && Math.sin(elapsed * 0.8 + config.id * 2) > 0.994;
        robot.leftEye.scale.y = blink ? 0.15 : 1;
        robot.rightEye.scale.y = blink ? 0.15 : 1;
      },
    };
  });
  return registry;
}
