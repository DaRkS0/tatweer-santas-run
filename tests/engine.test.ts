import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, H_HIGH, H_LOW, KINDS, PX, PW, newGame, normSettings, score, step, tap, type Kind, type Settings } from '../src/lib/engine.ts';

const DT = 1 / 120;
const cfg: Settings = { ...DEFAULTS, ramp: 0 };

test('single tap jumps immediately to the low apex', () => {
	const s = newGame(cfg);
	tap(s, cfg);
	assert.ok(s.vy > 0);
	let apex = 0;
	for (let i = 0; i < 240; i++) step(s, DT, cfg, () => 0.99), (apex = Math.max(apex, s.y));
	assert.ok(Math.abs(apex - H_LOW) < 15, `apex ${apex}`);
	assert.equal(s.y, 0);
});

test('second tap inside the window boosts to the high apex; after the window it does nothing', () => {
	for (const [wait, high] of [[0.05, true], [0.2, true], [0.3, false]] as const) {
		const s = newGame(cfg);
		tap(s, cfg);
		for (let t = 0; t < wait; t += DT) step(s, DT, cfg, () => 0.99);
		tap(s, cfg);
		let apex = 0;
		for (let i = 0; i < 240; i++) step(s, DT, cfg, () => 0.99), (apex = Math.max(apex, s.y));
		assert.equal(Math.abs(apex - H_HIGH) < 15, high, `wait ${wait} apex ${apex}`);
	}
});

// Place one obstacle `lead` px ahead of Santa, jump now (single or double), report whether it was cleared.
function attempt(kind: Kind, lead: number, double: boolean, speed: number) {
	const c = { ...cfg, startSpeed: speed };
	const s = newGame(c);
	s.nextGap = 1e9;
	s.obs.push({ kind, x: PX + PW + lead, ...KINDS[kind], done: false, hit: false });
	tap(s, c);
	if (double) step(s, 0.1, c), tap(s, c);
	while (s.obs.length && !s.obs[0].done) step(s, DT, c);
	return s.hits === 0;
}

test('a single jump can never clear a large obstacle; a double tap can, at every speed', () => {
	for (const speed of [650, 1000, 1500])
		for (const kind of ['tree', 'chimney'] as Kind[]) {
			const leads = Array.from({ length: 80 }, (_, i) => i * 10);
			assert.equal(leads.filter((l) => attempt(kind, l, false, speed)).length, 0, `${kind}@${speed} single`);
			assert.ok(leads.filter((l) => attempt(kind, l, true, speed)).length >= 5, `${kind}@${speed} double`);
		}
});

test('a single jump clears small obstacles', () => {
	for (const speed of [650, 1500]) for (const kind of ['gift', 'snowman'] as Kind[]) {
			const ok = Array.from({ length: 80 }, (_, i) => i * 10).filter((l) => attempt(kind, l, false, speed));
			assert.ok(ok.length >= 10, `${kind}@${speed}: ${ok.length} timings`);
		}
});

test('timer ends the game; spawned obstacles keep a landable gap', () => {
	const s = newGame(cfg);
	let minGap = Infinity;
	while (!s.over) {
		const prev = s.obs.at(-1);
		step(s, DT, cfg);
		const o = s.obs.at(-1);
		if (prev && o && o !== prev) minGap = Math.min(minGap, o.x - prev.x);
	}
	assert.ok(Math.abs(s.t - 60) < 0.02);
	assert.ok(s.hits > 0 && score(s) >= 0);
	assert.ok(minGap > 650 * 1.35, `minGap ${minGap}`);
});

test('hit: stumble keeps running with a penalty, gameover stops', () => {
	for (const hit of ['stumble', 'gameover'] as const) {
		const c = { ...cfg, hit };
		const s = newGame(c);
		s.obs.push({ kind: 'tree', x: PX + PW, ...KINDS.tree, done: false, hit: false });
		for (let i = 0; i < 60; i++) step(s, DT, c);
		assert.equal(s.hits, 1);
		assert.equal(s.over, hit === 'gameover');
		assert.equal(s.penalty, 50);
	}
});

test('normSettings clamps and falls back to defaults', () => {
	assert.deepEqual(normSettings(null), DEFAULTS);
	const s = normSettings({ timer: 9999, dtWindow: 'x', hit: 'gameover', volume: -1 });
	assert.equal(s.timer, 300);
	assert.equal(s.dtWindow, DEFAULTS.dtWindow);
	assert.equal(s.hit, 'gameover');
	assert.equal(s.volume, 0);
});
