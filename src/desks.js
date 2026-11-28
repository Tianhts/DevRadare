import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/*
 * Lima spesialis IT dengan satu monitor fisik per meja. Layar menghadap pekerja;
 * sisi belakang adalah casing tertutup, bukan duplikasi layar.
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

function createMonitorDisplay(config) {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 800;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const colors = { white: '#e6edf3', muted: '#8b9cb0', line: '#263446', panel: '#121e2b', bg: '#09111d' };
  const titles = { profiler: 'Code profile', security_sentry: 'Secret review', market_hunter: 'Market signals', gap_analyst: 'Priority desk', mission_architect: 'Mission builder' };
  const priorityNames = { security: 'SECURITY', tests: 'TESTING', complexity: 'COMPLEXITY', ci: 'CI WORKFLOW', stack: 'STACK REVIEW', maintenance: 'MAINTENANCE' };
  const finite = (value) => Number.isFinite(value) ? new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(value) : '—';
  const text = (value, x, y, size = 24, color = colors.white, weight = 400, width = 1100, mono = false) => {
    ctx.font = `${weight} ${size}px ${mono ? 'monospace' : 'sans-serif'}`;
    ctx.fillStyle = color;
    let content = String(value);
    while (ctx.measureText(content).width > width && content.length) content = content.slice(0, -1);
    if (content !== String(value)) content = `${content.slice(0, -1)}…`;
    ctx.fillText(content, x, y);
  };
  const rect = (x, y, width, height, color, radius = 14) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
    ctx.fill();
  };
  const rule = (x, y, width) => rect(x, y, width, 2, colors.line, 0);
  const metric = (label, value, x, y, width = 230) => {
    rect(x, y, width, 126, colors.panel, 12);
    text(label.toUpperCase(), x + 20, y + 32, 17, colors.muted, 600, width - 40);
    text(value, x + 20, y + 94, 44, config.color, 600, width - 40);
  };
  const wrap = (value, x, y, width, maxLines = 3, size = 24) => {
    const words = String(value).split(/\s+/);
    let line = '';
    let row = 0;
    ctx.font = `400 ${size}px sans-serif`;
    for (let index = 0; index < words.length; index++) {
      const word = words[index];
      const candidate = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(candidate).width > width) {
        text(line, x, y + row * (size + 12), size, colors.muted, 400, width);
        row += 1;
        if (row >= maxLines - 1) { line = words.slice(index).join(' '); break; }
        line = word;
      } else line = candidate;
    }
    if (row < maxLines) text(line, x, y + row * (size + 12), size, colors.muted, 400, width);
  };

  function draw({ status = 'IDLE', payload = {} } = {}) {
    const hasData = status === 'SUCCESS' && Object.keys(payload).length > 0;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    rect(0, 0, 1280, 800, colors.bg, 0);
    rect(0, 0, 1280, 62, '#152132', 0);
    for (let i = 0; i < 3; i++) rect(22 + i * 22, 24, 10, 10, ['#f07d77', '#ddb967', '#76be8e'][i], 5);
    text('DEVRADAR / ' + config.name.toUpperCase(), 115, 38, 20, colors.white, 600, 815);
    const stateColor = status === 'ERROR' ? '#f85149' : status === 'SUCCESS' ? '#3fb950' : status === 'WORKING' ? config.color : colors.muted;
    rect(1040, 17, 212, 29, '#263345', 7);
    text({ IDLE: 'STANDBY', WORKING: 'WORKING', SUCCESS: 'COMPLETE', ERROR: 'ERROR' }[status] || 'STANDBY', 1056, 38, 16, stateColor, 600, 180);
    rect(24, 95, 5, 47, config.color, 2);
    text(titles[config.agent_id], 48, 134, 39, colors.white, 600, 1060);
    text(hasData ? 'REPLAY EVIDENCE' : 'ROLE PREVIEW · WAITING FOR DATA', 48, 175, 17, colors.muted, 500);

    if (config.agent_id === 'profiler') {
      rect(40, 205, 708, 443, colors.panel);
      text('AUDIT PSEUDOCODE', 64, 241, 21, '#a5d6ff', 500);
      rule(64, 260, 660);
      const lines = ['def profile(repository):', '    sources = read_files()', '    metrics = measure_ccn(sources)', '    stack = inspect_manifests()', '', '    return evidence(', '        metrics, stack,', '        tests, ci_config', '    )'];
      lines.forEach((line, i) => {
        text(String(i + 1).padStart(2, '0'), 66, 300 + i * 35, 18, '#52677e', 400, 35, true);
        text(line, 113, 300 + i * 35, 23, line.trim().startsWith('def') || line.trim().startsWith('return') ? '#bd9bff' : '#b9d6ef', 400, 605, true);
      });
      metric('Mean CCN', hasData ? finite(payload.avg_ccn) : '—', 774, 205, 466);
      metric('P90 complexity', hasData ? finite(payload.p90_ccn) : '—', 774, 349, 466);
      metric('Source lines', hasData ? finite(payload.total_nloc ?? payload.nloc) : '—', 774, 493, 466);
      text(hasData ? `${finite(payload.total_files_analyzed)} source files · ${finite(payload.total_functions)} functions` : 'Read-only inspection · no repository code execution', 48, 696, 23, colors.muted);
    } else if (config.agent_id === 'security_sentry') {
      const findings = hasData && Array.isArray(payload.findings) ? payload.findings : [];
      metric('Indications', hasData ? finite(payload.total_findings ?? findings.length) : '—', 40, 205, 375);
      metric('Files reviewed', hasData ? finite(payload.scanned_files) : '—', 435, 205, 375);
      metric('History scan', hasData ? (payload.history_scanned ? 'REPORTED' : 'NOT RUN') : '—', 830, 205, 410);
      rect(40, 355, 1200, 282, colors.panel);
      text('TYPE', 68, 397, 18, colors.muted, 600);
      text('PUBLIC VALUE', 826, 397, 18, colors.muted, 600);
      rule(67, 415, 1143);
      const typeNames = { github_token: 'GitHub token pattern', openai_token: 'OpenAI token pattern', aws_access_key_id: 'AWS key pattern', google_api_key: 'Google API key review', private_key: 'Private-key marker', credential_file: 'Sensitive file review' };
      if (findings.length) findings.slice(0, 3).forEach((finding, i) => {
        text(typeNames[finding.type] || 'Credential pattern review', 68, 459 + i * 61, 25, '#d2dce8', 400, 704);
        rect(814, 432 + i * 61, 361, 37, '#22313e', 7);
        text('[REDACTED]', 834, 459 + i * 61, 23, '#f0c779', 500, 325, true);
      });
      else text(hasData ? 'No known patterns found within the reported scope.' : 'Waiting for the current-file pattern scan.', 68, 478, 26, colors.muted);
      text('Known patterns only · review context · never publish credential values', 48, 696, 22, colors.muted);
    } else if (config.agent_id === 'market_hunter') {
      const demand = hasData && Array.isArray(payload.skill_demand) ? payload.skill_demand.slice(0, 4) : [];
      rect(40, 205, 1200, 449, colors.panel);
      text(hasData ? `${finite(payload.sample_size)} SNAPSHOT ENTRIES` : 'DATED SNAPSHOT', 69, 247, 21, '#d7bc72', 600);
      text(hasData ? payload.snapshot_date || 'Date not provided' : 'No market percentages before a snapshot is loaded', 694, 247, 18, colors.muted, 400, 510);
      for (let i = 0; i < 4; i++) {
        const row = demand[i];
        const value = row ? Math.min(100, Math.max(0, Number(row.percentage) || 0)) : 0;
        const y = 301 + i * 78;
        text(row ? row.skill : ['Technology demand', 'Dependency evidence', 'Keyword matching', 'Snapshot context'][i], 69, y, 25, row ? colors.white : '#52677e');
        text(row ? `${finite(value)}%` : '—', 1112, y, 23, config.color, 600, 90);
        rect(69, y + 14, 1135, 13, '#263344', 6);
        if (value > 0) rect(69, y + 14, 1135 * value / 100, 13, config.color, 6);
      }
      text(hasData && payload.snapshot_kind === 'illustrative' ? 'ILLUSTRATIVE SNAPSHOT · not a survey of the whole job market' : 'A snapshot match is context, not a developer skill verdict.', 48, 696, 22, colors.muted);
    } else if (config.agent_id === 'gap_analyst') {
      const priorities = [['security', 'Credential review'], ['tests', 'Testing evidence'], ['complexity', 'High complexity'], ['ci', 'CI configuration'], ['stack', 'Stack relevance']];
      rect(40, 205, 490, 449, colors.panel);
      text('EVIDENCE-LED ORDER', 67, 247, 19, colors.muted, 600);
      priorities.forEach(([key, label], i) => {
        const selected = hasData && payload.priority === key;
        if (selected) rect(58, 270 + i * 67, 452, 54, '#31284d', 9);
        text(String(i + 1).padStart(2, '0'), 77, 306 + i * 67, 18, selected ? config.color : colors.muted, 500, 35, true);
        text(label, 128, 306 + i * 67, 22, selected ? '#e3d4ff' : '#8296ac', selected ? 600 : 400, 350);
      });
      text('SELECTED PRIORITY', 567, 245, 18, colors.muted, 600);
      text(hasData ? priorityNames[payload.priority] || 'MAINTENANCE' : 'WAITING', 566, 302, 40, config.color, 600, 650);
      rule(566, 330, 635);
      wrap(hasData ? payload.actionable_mission || 'Review the evidence before choosing a change.' : 'Profiler, Sentry and Market Radar provide the evidence before this desk selects a mission.', 568, 382, 622, 5, 25);
      text('Rules choose the priority · optional AI only phrases the mission', 48, 696, 22, colors.muted);
    } else {
      const steps = hasData && Array.isArray(payload.steps) ? payload.steps : [];
      rect(40, 205, 1200, 449, colors.panel);
      text('MISSION_CHALLENGE.md', 68, 249, 25, config.color, 600, 1050, true);
      rule(68, 269, 1137);
      if (steps.length) steps.slice(0, 3).forEach((step, i) => {
        const y = 317 + i * 96;
        rect(68, y - 25, 38, 38, '#19383f', 8);
        text(String(i + 1).padStart(2, '0'), 75, y, 18, config.color, 600, 30, true);
        text(step.title, 126, y, 25, colors.white, 500, 1040);
        text({ existing: 'EXISTING FILE', create: 'PROPOSED FILE', not_applicable: 'MANUAL ACTION' }[step.path_status] || 'REVIEW', 126, y + 34, 17, colors.muted, 500);
      });
      else {
        text('01  Verify priority and scope', 70, 330, 26, '#8296ac');
        text('02  Map existing and proposed paths', 70, 422, 26, '#8296ac');
        text('03  Define acceptance criteria', 70, 514, 26, '#8296ac');
      }
      text(hasData ? `${steps.length} steps · ${(payload.acceptance_criteria || []).length} acceptance criteria · output only` : 'Blueprint output stays separate from the inspected repository.', 48, 696, 23, colors.muted);
    }
    rule(24, 735, 1232);
    text('DEVRADAR OFFICE', 39, 772, 16, '#52677e', 600);
    text(status === 'ERROR' ? 'Stage failed · inspect the activity log' : hasData ? 'Values supplied by the current replay' : 'No audit result is claimed in preview mode', 613, 772, 17, colors.muted, 400, 625);
    texture.needsUpdate = true;
  }
  draw();
  return { texture, canvas, update: draw };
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

    // Keyboard ikut mengarah ke monitor miring di sisi kiri pekerja.
    const keyboard = new THREE.Group();
    keyboard.position.set(0.28, 1.13, -0.29);
    keyboard.rotation.y = -0.72;
    group.add(keyboard);
    box(keyboard, [0.62, 0.035, 0.21], [0, 0, 0], white, 0.016);
    const keys = mat('#b6c0ca');
    for (let i = 0; i < 3; i += 1) box(keyboard, [0.52, 0.008, 0.008], [0, 0.02, -0.06 + i * 0.055], keys, 0);
    const mouse = box(group, [0.09, 0.05, 0.13], [0.75, 1.13, -0.15], white, 0.025);
    mouse.rotation.y = -0.72;

    // Satu layar depan; bagian belakang hanyalah casing dengan ventilasi.
    const screenGroup = new THREE.Group();
    screenGroup.name = `workstation-monitor-${config.agent_id}`;
    screenGroup.position.set(-0.66, 1.74, -0.08);
    screenGroup.rotation.y = 1.90;
    group.add(screenGroup);
    const rear = box(screenGroup, [1.62, 1.03, 0.09], [0, 0, 0], mat('#1d2631', { roughness: 0.46, metalness: 0.25 }), 0.04);
    rear.name = `monitor-rear-${config.agent_id}`;
    const display = createMonitorDisplay(config);
    const face = new THREE.MeshBasicMaterial({ map: display.texture, side: THREE.FrontSide, toneMapped: false });
    const front = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.927), face);
    front.name = `monitor-display-${config.agent_id}`;
    front.position.z = 0.052;
    screenGroup.add(front);
    for (let i = 0; i < 7; i++) box(screenGroup, [0.43, 0.013, 0.006], [0, 0.12 - i * 0.037, -0.048], mat('#0a1018'), 0.003);
    box(screenGroup, [0.17, 0.018, 0.007], [0, -0.265, -0.05], accent, 0.003);
    const stand = mat('#758391', { roughness: 0.38, metalness: 0.62 });
    cylinder(screenGroup, 0.043, 0.058, 0.4, [0, -0.4, -0.1], stand);
    box(screenGroup, [0.5, 0.04, 0.36], [0, -0.6, -0.085], dark, 0.035);
    box(screenGroup, [0.16, 0.2, 0.035], [0, -0.2, -0.062], stand, 0.02);
    const scan = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.018), new THREE.MeshBasicMaterial({ color: config.color, transparent: true, opacity: 0, side: THREE.FrontSide, depthWrite: false }));
    scan.position.z = 0.055;
    screenGroup.add(scan);
    const light = box(screenGroup, [0.035, 0.009, 0.008], [0.63, -0.49, 0.05], mat('#3fb950', { emissive: '#3fb950', emissiveIntensity: 0.6 }), 0.004);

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
      monitor: screenGroup,
      updateDisplay(event) { display.update(event); },
      setStatus(value) {
        status = value;
        badge.dataset.status = value;
        state.textContent = { WORKING: 'Bekerja', SUCCESS: 'Selesai', ERROR: 'Gagal', IDLE: 'Siap' }[value] || 'Siap';
        dot.style.backgroundColor = value === 'ERROR' ? '#f85149' : value === 'SUCCESS' ? '#3fb950' : config.color;
        light.material.color.set(value === 'ERROR' ? '#f85149' : '#3fb950');
        light.material.emissive.set(value === 'ERROR' ? '#f85149' : '#3fb950');
        if (value === 'IDLE') display.update();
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
        if (working) { yaw = -0.72 + Math.sin(t * 2) * 0.03; nod = Math.sin(t * 3.1) * 0.04; }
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
        scan.position.y = ((elapsed * 0.5) % 1) * 0.89 - 0.445;
      },
    };
  });
  return registry;
}
