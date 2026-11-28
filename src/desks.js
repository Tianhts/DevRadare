import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/*
 * Lima spesialis IT di ruangan yang sama. Boneka duduk di belakang meja menghadap kamera,
 * layar dibuat dua sisi (terbaca dari depan dan dari belakang) supaya wajah dan isi layar
 * sama-sama terlihat saat ruangan diputar bebas.
 */
export const DESK_CONFIG = [
  { id: 1, agent_id: 'profiler', name: 'Profiler', role: 'Code profiling', x: -6, z: -3, color: '#4493f8', pale: '#b6d6ff', skin: '#f0c4a0', hair: '#2c1f1a', style: 'bun', pants: '#30363d', accessory: 'headset', hoodie: true },
  { id: 2, agent_id: 'security_sentry', name: 'Secret Sentry', role: 'Security & hygiene', x: 0, z: -3, color: '#3fb950', pale: '#b4e8bc', skin: '#8a583c', hair: '#221a17', style: 'short', pants: '#253b30', accessory: 'headset_glasses' },
  { id: 3, agent_id: 'market_hunter', name: 'Market Radar', role: 'Snapshot matching', x: 6, z: -3, color: '#d29922', pale: '#f0d28a', skin: '#c48a60', hair: '#5b3a22', style: 'short', pants: '#2d333b', accessory: 'glasses' },
  { id: 4, agent_id: 'gap_analyst', name: 'Gap Analyst', role: 'Evidence synthesis', x: -1.8, z: 2, color: '#a371f7', pale: '#d4bcff', skin: '#f4d3b8', hair: '#4b3270', style: 'long', pants: '#353b45', accessory: 'clip' },
  { id: 5, agent_id: 'mission_architect', name: 'Mission Architect', role: 'Actionable blueprint', x: 4.2, z: 2, color: '#39c5cf', pale: '#b8eced', skin: '#d8a880', hair: '#2a2521', style: 'short', pants: '#293742', accessory: 'headset', hoodie: true },
];

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.62, ...extra });
const tint = (color, k) => new THREE.Color(color).multiplyScalar(k);

function shade(mesh) {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function box(parent, size, position, material, radius = 0.03) {
  const geometry = radius ? new RoundedBoxGeometry(...size, 2, radius) : new THREE.BoxGeometry(...size);
  const mesh = shade(new THREE.Mesh(geometry, material));
  mesh.position.set(...position);
  parent.add(mesh);
  return mesh;
}

function cylinder(parent, top, bottom, height, position, material, segments = 18) {
  const mesh = shade(new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, height, segments), material));
  mesh.position.set(...position);
  parent.add(mesh);
  return mesh;
}

function ball(parent, radius, position, material, scale = [1, 1, 1]) {
  const mesh = shade(new THREE.Mesh(new THREE.SphereGeometry(radius, 20, 14), material));
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  parent.add(mesh);
  return mesh;
}

function capsule(parent, radius, length, position, material) {
  const mesh = shade(new THREE.Mesh(new THREE.CapsuleGeometry(radius, length, 6, 14), material));
  mesh.position.set(...position);
  parent.add(mesh);
  return mesh;
}

function lineBetween(parent, start, end, radius, material) {
  const from = new THREE.Vector3(...start);
  const to = new THREE.Vector3(...end);
  const direction = to.clone().sub(from);
  const mesh = shade(new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, direction.length(), 10), material));
  mesh.position.copy(from.add(to).multiplyScalar(0.5));
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  parent.add(mesh);
  return mesh;
}

function screenTexture(config) {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 400;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0d1117';
  ctx.fillRect(0, 0, 640, 400);
  ctx.fillStyle = '#161b22';
  ctx.fillRect(0, 0, 640, 44);
  ctx.fillStyle = config.color;
  ctx.fillRect(0, 40, 190, 4);
  ctx.fillStyle = '#e6edf3';
  ctx.font = '600 16px sans-serif';
  ctx.fillText(`${config.agent_id}.${config.agent_id === 'mission_architect' ? 'md' : 'py'}`, 18, 27);
  ctx.fillStyle = '#6e7681';
  ctx.font = '12px monospace';
  ctx.fillText('ROLE PREVIEW', 508, 27);
  if (config.agent_id === 'market_hunter') {
    ctx.fillStyle = '#e6edf3';
    ctx.font = '700 22px sans-serif';
    ctx.fillText('SNAPSHOT / ILLUSTRATIVE', 36, 94);
    const names = ['Docker', 'PostgreSQL', 'Redis', 'Testing'];
    const widths = [400, 320, 250, 360];
    const colors = ['#58a6ff', '#3fb950', '#d29922', '#bc8cff'];
    names.forEach((name, i) => {
      ctx.fillStyle = '#8b949e'; ctx.font = '17px sans-serif'; ctx.fillText(name, 36, 142 + i * 58);
      ctx.fillStyle = '#21262d'; ctx.fillRect(36, 153 + i * 58, 540, 12);
      ctx.fillStyle = colors[i]; ctx.fillRect(36, 153 + i * 58, widths[i], 12);
    });
  } else {
    const linesByRole = {
      profiler: ['def audit_repository(repo):', '    metrics = scan_sources(repo)', '    distribution = measure_ccn()', '    stack = read_manifests()', '', '    return {', '        "nloc": measured,', '        "ccn_p90": percentile,', '        "tests": evidence,', '    }'],
      security_sentry: ['# Current tracked files only', 'def scan_patterns(files):', '    findings = detect_known_keys()', '    findings = redact(findings)', '', '    return {', '        "values": "[REDACTED]",', '        "history_scanned": False,', '        "scope": "current files",', '    }'],
      gap_analyst: ['def choose_priority(state):', '    if state.security.findings:', '        return "security"', '', '    return rank_evidence(', '        metrics=state.metrics,', '        market=state.market,', '        rules=PRIORITY_RULES,', '    )', '# Findings, not a skill verdict'],
      mission_architect: ['# MISSION_CHALLENGE.md', '', '## One evidence-led mission', '- Confirm scope and priority', '- Mark existing / new paths', '- Follow the implementation plan', '- Verify acceptance criteria', '', '# Output directory only', '# Never writes to target repo'],
    };
    const lines = linesByRole[config.agent_id] || [];
    lines.forEach((line, i) => {
      ctx.fillStyle = '#6e7681'; ctx.font = '16px monospace'; ctx.fillText(String(i + 1).padStart(2, ' '), 16, 80 + i * 29);
      ctx.fillStyle = /^(\s*)(def|class|return)/.test(line) ? '#ff7b72' : line.startsWith('#') ? '#8b949e' : line.includes('"') ? '#a5d6ff' : '#c9d1d9';
      ctx.fillText(line, 56, 80 + i * 29);
    });
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/* Boneka: kepala bulat besar, mata hitam mengilap, pipi merah muda, tangan bulat tanpa jari. */
function makeDoll(parent, config) {
  const doll = new THREE.Group();
  doll.position.set(0.62, 0, -0.85);
  doll.rotation.y = -0.12;
  parent.add(doll);

  const skin = mat(config.skin, { roughness: 0.55 });
  const hair = mat(config.hair, { roughness: 0.48 });
  const cloth = mat(config.color, { roughness: 0.72 });
  const pants = mat(config.pants, { roughness: 0.8 });
  const white = mat('#f4f6f8');
  const dark = mat('#1b1f24', { roughness: 0.25 });
  const metal = mat('#6e7681', { metalness: 0.5, roughness: 0.4 });
  const chair = mat(tint(config.color, 0.5));

  // Kursi putar
  cylinder(doll, 0.055, 0.065, 0.5, [0, 0.32, 0], metal);
  for (let i = 0; i < 5; i += 1) {
    const angle = (i / 5) * Math.PI * 2;
    const end = [Math.sin(angle) * 0.4, 0.1, Math.cos(angle) * 0.4];
    lineBetween(doll, [0, 0.15, 0], end, 0.032, metal);
    const wheel = cylinder(doll, 0.055, 0.055, 0.05, [end[0], 0.08, end[2]], dark, 10);
    wheel.rotation.z = Math.PI / 2;
  }
  box(doll, [0.82, 0.14, 0.74], [0, 0.64, 0], chair, 0.07);
  box(doll, [0.74, 0.74, 0.12], [0, 1.02, -0.4], chair, 0.06);

  // Pinggul dan kaki
  box(doll, [0.58, 0.2, 0.42], [0, 0.78, 0.02], pants, 0.08);
  for (const side of [-1, 1]) {
    const thigh = capsule(doll, 0.09, 0.3, [side * 0.15, 0.79, 0.24], pants);
    thigh.rotation.x = Math.PI / 2;
    ball(doll, 0.095, [side * 0.15, 0.79, 0.46], pants);
    capsule(doll, 0.08, 0.4, [side * 0.15, 0.46, 0.47], pants);
    box(doll, [0.17, 0.1, 0.32], [side * 0.15, 0.12, 0.53], white, 0.045);
  }

  // Badan atas berpusat di pinggul supaya bisa bernapas dan melompat kecil
  const body = new THREE.Group();
  body.position.y = 0.75;
  doll.add(body);
  const torso = shade(new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.3, 6, 20), cloth));
  torso.scale.set(1, 1, 0.78);
  torso.position.y = 0.37;
  body.add(torso);
  const collar = shade(new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.045, 8, 22), white));
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.75, 0.02);
  body.add(collar);
  if (config.hoodie) {
    const hood = shade(new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.075, 8, 20), cloth));
    hood.rotation.x = Math.PI * 0.36;
    hood.position.set(0, 0.69, -0.105);
    body.add(hood);
    for (const side of [-1, 1]) {
      lineBetween(body, [side * 0.08, 0.68, 0.17], [side * 0.075, 0.43, 0.205], 0.006, white);
      ball(body, 0.012, [side * 0.075, 0.43, 0.205], white);
    }
    box(body, [0.32, 0.1, 0.025], [0, 0.22, 0.205], mat(tint(config.color, 0.84)), 0.025);
  }
  cylinder(body, 0.07, 0.075, 0.12, [0, 0.8, 0], skin);
  box(body, [0.11, 0.15, 0.014], [0.1, 0.34, 0.205], white, 0.012);
  box(body, [0.11, 0.035, 0.016], [0.1, 0.4, 0.207], mat(config.pale), 0.008);
  lineBetween(body, [0.1, 0.42, 0.2], [0.02, 0.74, 0.18], 0.006, dark);

  // Kepala
  const head = new THREE.Group();
  head.position.y = 1.15;
  head.rotation.y = -0.35;
  body.add(head);
  const skull = shade(new THREE.Mesh(new THREE.SphereGeometry(0.34, 36, 26), skin));
  skull.scale.set(1, 0.96, 0.97);
  head.add(skull);
  for (const side of [-1, 1]) ball(head, 0.07, [side * 0.335, -0.01, 0], skin, [0.5, 1, 0.8]);
  ball(head, 0.024, [0, -0.04, 0.325], mat(tint(config.skin, 0.9)));

  const eyes = [];
  for (const side of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(side * 0.125, 0.0, 0.3);
    head.add(eye);
    ball(eye, 0.05, [0, 0, 0], dark, [1, 1.15, 0.6]);
    ball(eye, 0.016, [0.014, 0.02, 0.03], mat('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.6 }));
    eyes.push(eye);
    const brow = box(head, [0.09, 0.016, 0.02], [side * 0.125, 0.105, 0.3], hair, 0.006);
    brow.rotation.z = -side * 0.12;
    ball(head, 0.065, [side * 0.205, -0.085, 0.245], mat('#ff8fa3', { transparent: true, opacity: 0.55, depthWrite: false }), [1, 0.7, 0.3]);
  }
  const smile = shade(new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.009, 6, 16, Math.PI), dark));
  smile.rotation.z = Math.PI;
  smile.position.set(0, -0.115, 0.305);
  head.add(smile);

  // Rambut
  const cap = shade(new THREE.Mesh(new THREE.SphereGeometry(0.365, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.58), hair));
  cap.rotation.x = -0.32;
  cap.position.set(0, 0.02, -0.01);
  head.add(cap);
  const sway = new THREE.Group();
  sway.position.set(0, 0.1, -0.2);
  head.add(sway);
  if (config.style === 'bun') {
    ball(head, 0.14, [0, 0.4, -0.1], hair);
    ball(head, 0.1, [0, 0.33, -0.12], hair);
  } else if (config.style === 'short') {
    const quiff = box(head, [0.36, 0.13, 0.22], [0.03, 0.35, 0.1], hair, 0.06);
    quiff.rotation.x = 0.35;
  } else {
    const back = capsule(sway, 0.29, 0.5, [0, -0.28, -0.04], hair);
    back.scale.z = 0.55;
    for (const side of [-1, 1]) capsule(head, 0.075, 0.42, [side * 0.325, -0.14, 0.05], hair);
  }
  if (config.style !== 'short') {
    for (const side of [-1, 1]) {
      const bang = ball(head, 0.13, [side * 0.12, 0.27, 0.25], hair, [1.2, 0.55, 0.55]);
      bang.rotation.z = side * 0.5;
    }
  }

  // Aksesori kecil per karakter
  if (config.accessory.includes('headset')) {
    const band = shade(new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.025, 8, 32, Math.PI), dark));
    band.rotation.z = 0;
    band.position.y = 0.02;
    head.add(band);
    for (const side of [-1, 1]) cylinder(head, 0.095, 0.095, 0.07, [side * 0.385, -0.01, 0], dark).rotation.z = Math.PI / 2;
    lineBetween(head, [0.385, -0.03, 0.02], [0.26, -0.15, 0.29], 0.012, dark);
    ball(head, 0.025, [0.26, -0.15, 0.29], dark);
  }
  if (config.accessory.includes('glasses')) {
    for (const side of [-1, 1]) {
      const rim = shade(new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.009, 8, 24), dark));
      rim.position.set(side * 0.125, 0, 0.325);
      head.add(rim);
    }
    box(head, [0.06, 0.01, 0.01], [0, 0.01, 0.33], dark, 0);
  } else if (config.accessory === 'clip') {
    ball(head, 0.04, [0.24, 0.24, 0.24], mat(config.color, { emissive: config.color, emissiveIntensity: 0.4 }));
  }

  // Lengan dua ruas: bahu -> siku -> tangan
  const arms = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.31, 0.63, 0);
    pivot.rotation.order = 'YXZ';
    body.add(pivot);
    capsule(pivot, 0.085, 0.23, [0, -0.2, 0], cloth);
    const fore = new THREE.Group();
    fore.position.y = -0.4;
    pivot.add(fore);
    ball(fore, 0.085, [0, 0, 0], cloth);
    capsule(fore, 0.075, 0.31, [0, -0.23, 0], cloth);
    ball(fore, 0.078, [0, -0.5, 0], skin);
    arms.push({ side, pivot, fore });
  }
  return { doll, body, head, eyes, sway, arms };
}

export function buildDesks(scene) {
  const registry = {};
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  DESK_CONFIG.forEach((config) => {
    const group = new THREE.Group();
    group.position.set(config.x, 0.07, config.z);
    scene.add(group);
    const wood = mat('#d9b98f', { roughness: 0.5 });
    const top = mat('#e8d3b0', { roughness: 0.45 });
    const white = mat('#f4f6f8');
    const dark = mat('#2b3138');
    const accent = mat(config.color);

    // Meja
    box(group, [2.5, 0.12, 1.22], [0, 0.99, 0], wood, 0.05);
    box(group, [2.36, 0.035, 1.1], [0, 1.064, 0], top, 0.03);
    for (const x of [-1.03, 1.03]) {
      for (const z of [-0.43, 0.43]) box(group, [0.09, 0.92, 0.09], [x, 0.48, z], white, 0.018);
      box(group, [0.12, 0.06, 1.03], [x, 0.09, 0], dark, 0.02);
    }

    // Keyboard dan mouse di sisi boneka
    box(group, [0.62, 0.035, 0.21], [0.62, 1.13, -0.3], white, 0.016);
    const keys = mat('#b6c0ca');
    for (let i = 0; i < 3; i += 1) box(group, [0.52, 0.008, 0.008], [0.62, 1.15, -0.36 + i * 0.055], keys, 0);
    box(group, [0.09, 0.05, 0.13], [1.0, 1.13, -0.28], white, 0.025);

    // Dual display di monitor; teks ini adalah ilustrasi peran, bukan hasil audit.
    const screenGroup = new THREE.Group();
    screenGroup.position.set(-0.45, 1.72, 0.05);
    screenGroup.rotation.y = -0.18;
    group.add(screenGroup);
    box(screenGroup, [1.27, 0.81, 0.07], [0, 0, 0], dark, 0.04);
    const texture = screenTexture(config);
    const face = new THREE.MeshBasicMaterial({ map: texture });
    const front = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.71), face);
    front.position.z = 0.037;
    const rear = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.71), face);
    rear.position.z = -0.037;
    rear.rotation.y = Math.PI;
    screenGroup.add(front, rear);
    const scan = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.035), new THREE.MeshBasicMaterial({ color: config.color, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
    scan.position.z = 0.04;
    screenGroup.add(scan);
    box(group, [0.44, 0.035, 0.26], [-0.45, 1.11, 0.05], dark, 0.02);
    box(group, [0.065, 0.26, 0.065], [-0.45, 1.23, 0.05], dark, 0.01);
    const light = box(screenGroup, [0.05, 0.016, 0.012], [0.5, -0.36, 0.04], mat('#3fb950', { emissive: '#3fb950', emissiveIntensity: 0.6 }), 0.004);

    // Pernak-pernik
    const notebook = box(group, [0.34, 0.045, 0.43], [-1.0, 1.12, 0.4], accent, 0.02);
    notebook.rotation.y = -0.17;
    cylinder(group, 0.085, 0.07, 0.17, [1.02, 1.17, 0.18], white);
    cylinder(group, 0.066, 0.066, 0.012, [1.02, 1.262, 0.18], mat('#6f4e37'));
    const pot = cylinder(group, 0.1, 0.075, 0.14, [-1.05, 1.15, -0.32], white);
    ball(pot, 0.12, [0, 0.14, 0], mat('#3a7d54'), [1, 0.85, 1]);

    const doll = makeDoll(group, config);

    // Cincin status di lantai
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.78, 0.86, 56), new THREE.MeshBasicMaterial({ color: config.color, transparent: true, opacity: 0.15, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0.62, 0.004, -0.9);
    group.add(ring);

    // Label CSS2D (struktur sama seperti sebelumnya supaya main.js tetap cocok)
    const badge = document.createElement('div');
    badge.className = 'desk-label';
    badge.dataset.desk = String(config.id);
    badge.dataset.agentId = config.agent_id;
    badge.title = `${config.name} · ${config.role}`;
    badge.style.setProperty('--desk-color', config.color);
    const dot = document.createElement('span');
    dot.className = 'desk-label-dot';
    const name = document.createElement('span');
    name.className = 'desk-label-name';
    name.textContent = config.agent_id === 'mission_architect' ? 'Architect' : config.name;
    const state = document.createElement('span');
    state.className = 'desk-label-state';
    state.textContent = 'Siap';
    badge.append(dot, name, state);
    const label = new CSS2DObject(badge);
    label.position.set(0.62, 3.1, -0.85);
    group.add(label);
    const bubbleDiv = document.createElement('span');
    bubbleDiv.className = 'bubble scene-description';
    bubbleDiv.hidden = true;
    badge.appendChild(bubbleDiv);

    let status = 'IDLE';
    let seen = 'IDLE';
    let since = 0;
    const ringColor = new THREE.Color(config.color);
    const approach = (object, key, target, k = 0.16) => { object[key] += (target - object[key]) * k; };

    registry[config.id] = {
      group, bubbleDiv, agent_id: config.agent_id, targetX: config.x, targetZ: config.z, position: group.position,
      setStatus(value) {
        status = value;
        badge.dataset.status = value;
        state.textContent = { WORKING: 'Bekerja', SUCCESS: 'Selesai', ERROR: 'Gagal', IDLE: 'Siap' }[value] || 'Siap';
        dot.style.backgroundColor = value === 'ERROR' ? '#f85149' : value === 'SUCCESS' ? '#3fb950' : config.color;
        light.material.color.set(value === 'ERROR' ? '#f85149' : '#3fb950');
        light.material.emissive.set(value === 'ERROR' ? '#f85149' : '#3fb950');
      },
      update(elapsed) {
        if (seen !== status) { seen = status; since = elapsed; }
        const age = elapsed - since;
        const calm = reducedMotion.matches;
        const working = status === 'WORKING';
        const done = status === 'SUCCESS';
        const failed = status === 'ERROR';
        const t = calm ? 0 : elapsed;

        // Napas dan lompat kecil saat selesai
        doll.body.scale.y = 1 + Math.sin(t * 1.7 + config.id) * 0.012;
        const hop = done && !calm && age < 1.2 ? Math.abs(Math.sin(age * Math.PI * 2.5)) * 0.07 * (1 - age / 1.2) : 0;
        doll.body.position.y = 0.75 + hop;

        // Kepala: menoleh ke layar saat bekerja, ke kamera saat selesai, menggeleng saat gagal
        let yaw = -0.3 + Math.sin(t * 0.55 + config.id * 2) * 0.25;
        let nod = 0;
        if (working) { yaw = -0.42 + Math.sin(t * 2) * 0.03; nod = Math.sin(t * 3.1) * 0.04; }
        if (done) yaw = 0.05;
        if (failed) { yaw = -0.1 + (calm ? 0 : Math.sin(age * 22) * 0.3 * Math.max(0, 1 - age / 1.4)); nod = 0.08; }
        approach(doll.head.rotation, 'y', yaw, 0.12);
        approach(doll.head.rotation, 'x', nod, 0.12);
        doll.sway.rotation.x = Math.sin(t * 1.3 + config.id) * 0.04;

        // Kedip
        const blink = !calm && Math.sin(elapsed * 0.8 + config.id * 2) > 0.994;
        doll.eyes.forEach((eye) => { eye.scale.y = blink ? 0.12 : 1; });

        // Lengan: mengetik, diam di keyboard, atau melambai saat selesai
        const waving = done && !calm && age < 2.6;
        doll.arms.forEach(({ side, pivot, fore }) => {
          const wave = waving && side === 1;
          const typing = working && !calm;
          approach(pivot.rotation, 'x', wave ? -2.75 : -0.45 + (typing ? Math.sin(t * 11 + side) * 0.03 : 0), 0.18);
          approach(pivot.rotation, 'y', wave ? 0 : -0.3 * side, 0.18);
          approach(fore.rotation, 'x', wave ? -0.35 : -1.55 + (typing ? Math.sin(t * 16 + side * 1.6) * 0.07 : 0), 0.18);
          approach(fore.rotation, 'z', wave ? Math.sin(age * 9) * 0.55 : 0, 0.3);
        });

        // Cincin lantai dan garis pindai layar
        const ringTarget = failed ? '#f85149' : done ? '#3fb950' : config.color;
        ringColor.set(ringTarget);
        ring.material.color.lerp(ringColor, 0.1);
        ring.material.opacity = working ? 0.4 + Math.sin(t * 4) * 0.25 : done ? 0.5 : failed ? 0.55 : 0.14;
        ring.scale.setScalar(working ? 1 + Math.sin(t * 4) * 0.03 : 1);
        scan.material.opacity = working && !calm ? 0.45 : 0;
        scan.position.y = ((elapsed * 0.5) % 1) * 0.71 - 0.355;
      },
    };
  });
  return registry;
}
