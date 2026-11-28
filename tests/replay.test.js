import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ReplayEngine, normalizeEvent, parseEventsJsonl, validateEvents } from '../src/replay.js';

const event = (id, extra = {}) => ({
  event_id: `evt-${id}`, schema_version: '1.0', run_id: 'test-run', repo: 'demo/test',
  desk_id: 1, agent_id: 'profiler', stage: 'STATIC_AUDIT', status: 'WORKING',
  bubble_text: `Event ${id}`, payload: {}, duration_ms: 600, ...extra,
});

test('JSONL parser accepts BOM, CRLF, blank lines, and legacy defaults', () => {
  const legacy = { desk_id: 2, status: 'SUCCESS', bubble_text: 'Selesai' };
  const result = parseEventsJsonl(`\uFEFF${JSON.stringify(legacy)}\r\n\r\n`);
  assert.equal(result.length, 1);
  assert.equal(result[0].stage, 'MARKET_MATCH');
  assert.equal(result[0].agent_id, 'market_hunter');
  assert.equal(result[0].duration_ms, 1800);
  assert.equal(result[0].run_id, 'legacy-run');
});

test('invalid events identify malformed input before playback', () => {
  assert.throws(() => parseEventsJsonl('{}\n{broken'), /baris 2/);
  assert.throws(() => parseEventsJsonl('  \n'), /tidak berisi event/);
  assert.throws(() => normalizeEvent(event(1, { status: 'UNKNOWN' })), /status/);
  assert.throws(() => normalizeEvent(event(1, { desk_id: 4 })), /desk_id/);
  assert.throws(() => normalizeEvent(event(1, { payload: [] })), /payload/);
  assert.throws(() => normalizeEvent(event(1, { duration_ms: '1000' })), /duration_ms/);
  assert.throws(() => normalizeEvent(event(1, { schema_version: '99' })), /schema_version/);
  assert.throws(() => validateEvents([event(1), event(1)]), /duplikat/);
  assert.equal(normalizeEvent(event(1, { duration_ms: 1 })).duration_ms, 600);
  assert.equal(normalizeEvent(event(1, { duration_ms: 900000 })).duration_ms, 8000);
});

test('desk identity and one-run metadata are checked before a replay is loaded', () => {
  assert.throws(() => normalizeEvent(event(1, { agent_id: 'gap_analyst' })), /agent_id/);
  assert.throws(() => normalizeEvent(event(1, { stage: 'MARKET_MATCH' })), /stage/);
  assert.throws(() => normalizeEvent(event(1, { repo: {} })), /repo/);
  assert.throws(() => validateEvents([event(1), event(2, { run_id: 'other-run' })]), /run_id berbeda/);
  assert.throws(() => validateEvents([event(1), event(2, { repo: 'demo/other' })]), /repo berbeda/);
  const legacy = { desk_id: 1, status: 'SUCCESS', bubble_text: 'Legacy', payload: { repo_name: 'demo/legacy' } };
  const result = validateEvents([
    { ...legacy, event_id: 'legacy-1' },
    { desk_id: 2, status: 'SUCCESS', bubble_text: 'Legacy market', event_id: 'legacy-2', payload: {} },
  ]);
  assert.ok(result.every(value => value.repo === 'demo/legacy' && value.run_id === 'legacy-run'));
});

test('typed report and market payloads cannot crash the view callbacks', () => {
  for (const payload of [
    { generation_mode: 2 }, { benchmark_skills: 'Redis' }, { strengths: [{ text: 'CI' }] },
    { observed_gaps: [null] }, { skill_demand: [null] }, { skill_demand: ['Redis'] },
    { skill_demand: [{ skill: 'Redis', percentage: '45' }] }, { skill_demand: { Redis: null } },
    { actionable_mission: {} }, { has_ci: 'false' }, { avg_ccn: -1 },
  ]) assert.throws(() => normalizeEvent(event(1, { status: 'SUCCESS', payload })), /payload\./);
  assert.doesNotThrow(() => normalizeEvent(event(1, { status: 'SUCCESS', payload: {} })));
  assert.doesNotThrow(() => normalizeEvent(event(1, { payload: { skill_demand: { Redis: 45, Docker: { percentage: 80 } } } })));
});

test('an invalid imported replay leaves the loaded replay intact and emits no events', () => {
  let applied = 0;
  const replay = new ReplayEngine({ onEvent: () => applied++ });
  replay.load([event(1)]);
  assert.throws(() => replay.load([event(2, { payload: { generation_mode: 42 } })]), /generation_mode/);
  assert.equal(replay.events[0].event_id, 'evt-1');
  assert.equal(replay.state.status, 'ready');
  assert.equal(applied, 0);
  replay.dispose();
});

test('play is idempotent and the final event duration completes exactly once', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1000 });
  const applied = [];
  const replay = new ReplayEngine({ onEvent: value => applied.push(value.event_id) });
  context.after(() => replay.dispose());
  replay.load([event(1), event(2, { status: 'SUCCESS' })]);
  assert.equal(replay.state.status, 'ready');
  replay.play(); replay.play(); replay.play();
  assert.deepEqual(applied, ['evt-1']);
  context.mock.timers.tick(600);
  assert.deepEqual(applied, ['evt-1', 'evt-2']);
  assert.equal(replay.state.status, 'playing');
  context.mock.timers.tick(600);
  assert.equal(replay.state.status, 'complete');
  assert.equal(replay.state.progress, 1);
  context.mock.timers.tick(6000);
  assert.equal(applied.length, 2);
});

test('pause and resume retain remaining time rather than restart an event', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1000 });
  const applied = [];
  const replay = new ReplayEngine({ onEvent: value => applied.push(value.event_id) });
  context.after(() => replay.dispose());
  replay.load([event(1), event(2)], { autoPlay: true });
  context.mock.timers.tick(200);
  replay.pause();
  assert.equal(replay.state.elapsedMs, 200);
  context.mock.timers.tick(2000);
  assert.equal(applied.length, 1);
  assert.equal(replay.state.elapsedMs, 200);
  replay.play();
  context.mock.timers.tick(399);
  assert.equal(applied.length, 1);
  context.mock.timers.tick(1);
  assert.equal(applied.length, 2);
});

test('changing speed preserves elapsed event time and scales remaining delay', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1000 });
  const replay = new ReplayEngine();
  context.after(() => replay.dispose());
  replay.load([event(1), event(2)], { autoPlay: true });
  context.mock.timers.tick(200);
  replay.setSpeed(2);
  assert.equal(replay.state.elapsedMs, 200);
  context.mock.timers.tick(199);
  assert.equal(replay.currentStep, 1);
  context.mock.timers.tick(1);
  assert.equal(replay.currentStep, 2);
  assert.equal(replay.state.elapsedMs, 600);
  assert.throws(() => replay.setSpeed(0), /Kecepatan/);
});

test('seek resets and rebuilds all earlier desk state, restart clears the timeline', () => {
  const applied = [];
  const resets = [];
  const replay = new ReplayEngine({
    onStateChange: state => { if (state.reset) resets.push(state.currentStep); },
    onEvent: (value, index, info) => applied.push([value.event_id, index, info.reconstruct]),
  });
  replay.load([event(1), event(2), event(3)]);
  replay.seek(2);
  assert.deepEqual(applied, [['evt-1', 0, true], ['evt-2', 1, true]]);
  assert.equal(replay.state.status, 'paused');
  assert.equal(replay.currentStep, 2);
  replay.seek(99);
  assert.equal(replay.currentStep, 3);
  assert.equal(replay.state.status, 'complete');
  replay.restart({ autoPlay: false });
  assert.equal(replay.currentStep, 0);
  assert.equal(replay.state.progress, 0);
  assert.equal(replay.state.status, 'ready');
  assert.equal(resets.length, 4);
  replay.dispose();
});

test('a newer replay request wins even when the old fetch ignores its abort signal', async context => {
  const pending = [];
  context.mock.method(globalThis, 'fetch', () => new Promise(resolve => pending.push(resolve)));
  const errors = [];
  const replay = new ReplayEngine({ onError: error => errors.push(error) });
  context.after(() => replay.dispose());
  const first = replay.loadEvents('/old.jsonl');
  const second = replay.loadEvents('/new.jsonl');
  pending[1](new Response(JSON.stringify(event('new'))));
  await second;
  pending[0](new Response(JSON.stringify(event('old'))));
  assert.equal(await first, null);
  assert.equal(replay.events[0].event_id, 'evt-new');
  assert.equal(errors.length, 0);
});

test('HTTP and parsing failures report an error state without retaining a stale replay', async context => {
  context.mock.method(globalThis, 'fetch', async () => new Response('missing', { status: 404 }));
  const errors = [];
  const replay = new ReplayEngine({ onError: error => errors.push(error.message) });
  context.after(() => replay.dispose());
  replay.load([event(1)]);
  assert.equal(await replay.loadEvents('/missing.jsonl'), null);
  assert.equal(replay.state.status, 'error');
  assert.equal(replay.events.length, 0);
  assert.match(errors[0], /404/);
});

test('all bundled demos are valid six-event illustrative runs with complete payloads', async () => {
  for (const slug of ['python-api', 'typescript-service', 'go-service']) {
    const text = await readFile(new URL(`../public/demo/${slug}.jsonl`, import.meta.url), 'utf8');
    const events = parseEventsJsonl(text);
    assert.equal(events.length, 6);
    assert.ok(events.every(value => value.repo === `demo/${slug}` && value.demo));
    assert.deepEqual(events.map(value => value.desk_id), [1, 1, 2, 2, 3, 3]);
    assert.ok(events[1].payload.total_nloc > 0);
    assert.ok(events[1].payload.total_functions > 0);
    assert.equal(events[3].payload.snapshot_kind, 'illustrative');
    assert.ok(events[3].payload.skill_demand.every(item => item.percentage === item.count / events[3].payload.sample_size * 100));
    assert.ok(events[5].payload.actionable_mission);
  }
});
