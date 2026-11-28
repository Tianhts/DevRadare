import gsap from 'gsap';

export class ReplayEngine {
  constructor(camera, controls, deskRegistry) {
    this.camera = camera;
    this.controls = controls;
    this.deskRegistry = deskRegistry;
    this.events = [];
    this.currentStep = 0;
  }

  async loadEvents(url = '/events.jsonl') {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error("Belum ada data");
      const text = await res.text();
      this.events = text.trim().split('\n').filter(Boolean).map(line => JSON.parse(line));
      this.playNext();
    } catch (err) {
      document.getElementById('board-content').innerHTML = 
        "<span style='color:#f87171'>Menunggu file events.jsonl... Jalankan backend pipeline!</span>";
    }
  }

  playNext() {
    if (this.currentStep >= this.events.length) {
      document.getElementById('hud-status').textContent = "Selesai ✓";
      return;
    }

    const evt = this.events[this.currentStep];
    const desk = this.deskRegistry[evt.desk_id];

    // Update HUD
    document.getElementById('hud-desk').textContent = `Meja ${evt.desk_id} (${evt.agent_id})`;
    document.getElementById('hud-status').textContent = evt.status;

    // Gerakan Halus Kamera GSAP
    gsap.to(this.camera.position, {
      x: desk.targetX + 3,
      y: 5,
      z: 5,
      duration: 1.2,
      onUpdate: () => this.controls.target.set(desk.targetX, 0.5, 0)
    });

    // Update Balon Dialog
    desk.bubbleDiv.textContent = evt.bubble_text;
    desk.bubbleDiv.className = `bubble ${evt.status}`;

    // Update Monitor Rekap
    if (evt.stage === "SYNTHESIS" && evt.status === "SUCCESS") {
      const p = evt.payload;
      document.getElementById('board-content').innerHTML = `
        <p style="color:#10b981; margin:4px 0;"><strong>Kekuatan:</strong> ${p.rule_based_strengths?.[0] || p.strengths?.[0] || '-'}</p>
        <p style="color:#f59e0b; margin:4px 0;"><strong>Gap:</strong> ${p.rule_based_gaps?.[0] || p.observed_gaps?.[0] || '-'}</p>
        <p style="color:#38bdf8; margin:4px 0;"><strong>Misi:</strong> ${p.actionable_mission || '-'}</p>
      `;
    }

    this.currentStep++;
    setTimeout(() => this.playNext(), 2500);
  }
}