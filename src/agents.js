/** Stable pipeline identities. Desk IDs describe the current office layout only. */
export const AGENTS = Object.freeze([
  Object.freeze({ id: 'profiler', deskId: 1, name: 'The Profiler', shortName: 'Profiler', stage: 'STATIC_AUDIT', icon: 'code', tone: 'cyan', description: 'Audit kode & bukti stack' }),
  Object.freeze({ id: 'security_sentry', deskId: 2, name: 'Secret Sentry', shortName: 'Secret Sentry', stage: 'SECURITY_SCAN', icon: 'shield', tone: 'rose', description: 'Pola secret & hygiene repo' }),
  Object.freeze({ id: 'market_hunter', deskId: 3, name: 'Market Radar', shortName: 'Market Radar', stage: 'MARKET_MATCH', icon: 'search', tone: 'amber', description: 'Pencocokan snapshot lokal' }),
  Object.freeze({ id: 'gap_analyst', deskId: 4, name: 'Gap Analyst', shortName: 'Gap Analyst', stage: 'SYNTHESIS', icon: 'sparkles', tone: 'violet', description: 'Prioritas berdasarkan bukti' }),
  Object.freeze({ id: 'mission_architect', deskId: 5, name: 'Mission Architect', shortName: 'Architect', stage: 'MISSION_BLUEPRINT', icon: 'layers', tone: 'teal', description: 'Cetak biru yang bisa diunduh' }),
]);

export const AGENT_BY_ID = Object.freeze(Object.assign(Object.create(null), Object.fromEntries(AGENTS.map(agent => [agent.id, agent]))));
export const LEGACY_DESKS = Object.freeze({ 1: 'profiler', 2: 'market_hunter', 3: 'gap_analyst' });
export const getAgent = (id) => AGENT_BY_ID[id];
