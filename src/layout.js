import { icon } from './icons.js';
import { dialogs } from './dialogs.js';

export const layout = `
<aside class="sidebar" aria-label="Navigasi utama">
  <a class="brand-mark" href="./" aria-label="DevRadar Office">${icon('radar', 29)}</a>
  <div class="sidebar-nav">
    <button class="nav-button active" id="nav-office" aria-label="Workspace" title="Workspace">${icon('grid', 21)}<span>Office</span></button>
    <button class="nav-button" id="nav-activity" aria-label="Lihat aktivitas" title="Aktivitas">${icon('activity', 21)}<span>Activity</span></button>
    <button class="nav-button" data-dialog="flow-dialog" aria-label="Lihat alur sistem" title="Alur sistem">${icon('layers', 21)}<span>Alur</span></button>
    <button class="nav-button" data-dialog="tools-dialog" aria-label="Lihat tools kerja" title="Tools kerja">${icon('code', 21)}<span>Tools</span></button>
  </div>
  <div class="sidebar-bottom">
    <button class="nav-button" data-dialog="settings-dialog" aria-label="Pengaturan tampilan" title="Pengaturan">${icon('settings', 21)}</button>
    <button class="nav-button" data-dialog="flow-dialog" aria-label="Bantuan" title="Tentang workspace">${icon('help', 21)}</button>
    <span class="user-avatar" aria-label="Workspace lokal">D<span></span></span>
  </div>
</aside>
<div class="workspace">
  <header class="topbar">
    <div class="breadcrumb"><span class="brand-text">DevRadar<span class="brand-dot">.</span></span><span class="breadcrumb-slash">/</span><span>Workspace</span>${icon('chevron', 13)}<strong>Overview</strong></div>
    <div class="topbar-actions"><span class="local-badge"><i></i>Local workspace</span><button class="icon-button help-button" data-dialog="flow-dialog" aria-label="Bantuan">${icon('help', 19)}</button><span class="topbar-avatar">D</span></div>
  </header>
  <main>
    <section class="page-heading">
      <div><div class="eyebrow">A LITTLE OFFICE. A CLEARER DIRECTION.</div><h1>DevRadar Office<span class="heading-dot">.</span></h1><p>Kenali kode Anda. Baca peluangnya. Tentukan langkah berikutnya.</p></div>
      <div class="heading-actions"><button class="button secondary" id="export-report" disabled>${icon('download', 16)}<span>Unduh laporan</span></button><button class="button primary" id="start-demo">${icon('play', 17)}<span>Jalankan demo</span></button></div>
    </section>
    <section class="repo-bar" aria-label="Pilih sumber replay">
      <div class="repo-source">${icon('github', 21)}<div><label for="repo-select">REPOSITORY</label><select id="repo-select" aria-label="Repository demo"><option value="demo/python-api.jsonl">demo / python-api</option><option value="demo/typescript-service.jsonl">demo / typescript-service</option><option value="demo/go-service.jsonl">demo / go-service</option><option value="events.jsonl">Hasil pipeline lokal</option></select></div><span class="branch-pill">${icon('branch', 12)}<span id="repo-language">Python</span></span></div>
      <div class="repo-meta"><span class="demo-badge" id="source-label">DATA ILUSTRATIF</span><button class="text-button" id="import-trigger">${icon('upload', 14)}<span>Impor replay</span></button><input type="file" id="import-file" accept=".jsonl,.json,application/json" hidden /></div>
    </section>
    <div class="dashboard-grid">
      <div class="main-column">
        <section class="office-card" aria-labelledby="office-heading">
          <div class="card-heading"><div class="card-title"><span class="title-icon">${icon('cube', 18)}</span><h2 id="office-heading">The office</h2><span class="tiny-tag">3D WORKSPACE</span></div><span class="replay-indicator"><i></i><span id="scene-status">Menyiapkan replay</span></span></div>
          <div class="scene-shell" id="scene-shell">
            <div class="scene-watermark"><span class="compass">N<span>↑</span></span><span>ISOMETRIC VIEW</span></div>
            <div id="scene-container" role="img" aria-label="Kantor 3D dengan tiga meja analisis. Geser untuk memutar dan scroll untuk zoom."></div>
            <div class="scene-fallback" id="scene-fallback" hidden><span>${icon('cube', 40)}</span><h3>Mode ringan aktif</h3><p>WebGL tidak tersedia di browser ini. Semua hasil dan kontrol replay tetap dapat digunakan.</p></div>
            <div class="scene-toolbar"><button class="scene-button" id="reset-camera" title="Kembalikan sudut pandang" aria-label="Reset kamera">${icon('reset', 17)}</button><div class="toolbar-divider"></div><button class="scene-button quality-toggle" id="quality-toggle" title="Ubah kualitas render" aria-label="Kualitas render: Otomatis">HD</button><button class="scene-button" id="fullscreen" title="Layar penuh" aria-label="Layar penuh">${icon('expand', 16)}</button></div>
            <div class="scene-hint">${icon('cube', 13)}<span>Drag to orbit <b>·</b> Scroll to zoom</span></div>
          </div>
          <div class="replay-controls">
            <button class="play-button" id="play-pause" aria-label="Putar replay">${icon('play', 16)}</button><button class="icon-button" id="restart" aria-label="Ulangi replay" title="Ulangi">${icon('restart', 17)}</button>
            <div class="playback-track"><label class="sr-only" for="event-progress">Posisi event replay</label><input id="event-progress" type="range" min="0" max="6" value="0" step="1" /><div class="playback-labels"><span id="playback-stage">Menunggu event</span><span id="event-count">00 / 06</span></div></div>
            <button class="speed-button" id="speed" aria-label="Kecepatan replay">1×</button><span class="replay-mode">${icon('clock', 13)}REPLAY</span>
          </div>
        </section>
        <section class="agents-section" aria-label="Meja pipeline"><div class="section-line"><h2>Your pipeline crew</h2><span>Deterministic by design</span></div><div class="agent-cards">
          ${[
            [1, 'code', 'The Profiler', 'Audit statis repositori', 'cyan'],
            [2, 'search', 'Market Hunter', 'Pencocokan snapshot', 'amber'],
            [3, 'sparkles', 'Gap Analyst', 'Bukti → satu misi', 'violet'],
          ].map(([id, glyph, name, desc, color]) => `<button class="agent-card ${color}" id="agent-${id}" data-desk="${id}" aria-label="Fokus ke meja ${name}"><div class="agent-card-top"><span class="agent-icon">${icon(glyph, 20)}</span><span class="agent-number">0${id}</span><span class="agent-status"><i></i><span>Siap</span></span></div><h3>${name}</h3><p>${desc}</p><div class="agent-card-footer"><span id="agent-detail-${id}">Menunggu giliran</span>${icon('arrow', 14)}</div></button>`).join('')}
        </div></section>
        <section class="activity-panel" id="activity-panel" aria-labelledby="activity-heading"><div class="section-line"><h2 id="activity-heading">Activity log <span class="count-badge" id="log-count">0</span></h2><span class="muted-label">EVENT STREAM</span></div><div class="event-log" id="event-log"><div class="log-empty">${icon('terminal', 17)}<span>Event pipeline akan muncul di sini.</span></div></div></section>
      </div>
      <aside class="insights-column" aria-label="Hasil analisis">
        <section class="insights-card"><div class="card-heading"><div class="card-title"><span class="title-icon">${icon('activity', 18)}</span><h2>Repository insights</h2></div><span class="insight-dot"></span></div><div class="insight-body"><div class="insight-intro"><span class="eyebrow">STATIC CODE PROFILE</span><span class="data-state" id="profile-state">Menunggu audit</span></div><div class="metric-grid"><div class="metric"><span>Rata-rata CCN</span><strong id="metric-ccn">—</strong><small id="metric-functions">kompleksitas fungsi</small></div><div class="metric"><span>Baris kode</span><strong id="metric-nloc">—</strong><small id="metric-files">NLOC dianalisis</small></div></div><div class="distribution"><span>P90 <b id="metric-p90">—</b></span><span>Maks. <b id="metric-max">—</b></span><span>CCN &gt;15 <b id="metric-high">—</b></span></div><div class="evidence-row"><span>${icon('shield', 15)}<span>Bukti test</span></span><b id="evidence-tests">Menunggu</b></div><div class="evidence-row"><span>${icon('layers', 15)}<span>Konfigurasi CI</span></span><b id="evidence-ci">Menunggu</b></div></div><div class="market-section"><div class="section-line"><h3>Market signals</h3><span class="snapshot-tag" id="market-sample">SNAPSHOT</span></div><p class="snapshot-description" id="snapshot-description">Permintaan teknologi dari snapshot lokal.</p><div id="market-bars" class="market-bars"><div class="market-empty">${icon('search', 18)}<span>Menunggu pencocokan snapshot</span></div></div><p class="market-footnote" id="market-footnote">Persentase adalah kecocokan kata kunci, bukan ukuran seluruh pasar kerja.</p></div></section>
        <section class="mission-card"><div class="mission-heading"><span class="mission-icon">${icon('sparkles', 20)}</span><span>YOUR NEXT MOVE</span><span id="mission-mode">RULES FIRST</span></div><h2>Satu langkah lebih dekat.</h2><p id="mission-text">Tiga meja akan merangkum bukti dari repositori menjadi satu misi yang bisa Anda kerjakan.</p><div id="mission-findings" class="mission-findings"></div><div class="mission-footer"><span class="mission-status" id="mission-status">${icon('clock', 13)}Menunggu analisis</span>${icon('arrow', 17)}</div></section>
        <div class="trust-note">${icon('shield', 17)}<p>Audit membaca kode secara statis.<br>Tanpa menjalankan kode repositori.</p></div>
      </aside>
    </div>
    <footer class="page-footer"><span>DevRadar Office <span class="footer-separator">/</span> Built for your next move.</span><span><i></i>Replay lokal · tanpa API key di browser</span></footer>
  </main>
</div>
<div class="toast" id="toast" role="status" hidden></div>
${dialogs}`;
