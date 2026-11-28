import { createScene } from './scene.js';
import { buildDesks } from './desks.js';
import { ReplayEngine } from './replay.js';

// Inisialisasi Seluruh Modul
const container = document.getElementById('app');
const { scene, camera, renderer, labelRenderer, controls } = createScene(container);
const deskRegistry = buildDesks(scene);

// Jalankan Engine Replay
const replay = new ReplayEngine(camera, controls, deskRegistry);
replay.loadEvents('/events.jsonl');

// Render Loop
function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
  labelRenderer.render(scene, camera);
}
animate();