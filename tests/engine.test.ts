import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, H_HIGH, H_LOW, KINDS, PX, PW, RIDE, mult, newGame, normSettings, rating, score, step, tap, type Kind, type Settings } from '../src/lib/engine.ts';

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
	for (const speed of [650, 1500]) for (const kind of ['gift', 'gifts', 'snowman'] as Kind[]) {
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
	assert.ok(minGap > 650 * 1.18, `minGap ${minGap}`);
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

const lone = (kind: Kind, x: number) => ({ kind, x, ...KINDS[kind], done: false, hit: false });

test('streak multiplier grows with clears and resets on a hit', () => {
	const s = newGame(cfg);
	s.streak = 3;
	assert.equal(mult(s), 1);
	s.nextGap = 1e9;
	s.y = 600; s.vy = 1;
	s.obs.push(lone('gift', PX - KINDS.gift.w + 61));
	step(s, DT, cfg);
	assert.equal(s.streak, 4);
	assert.equal(mult(s), 2);
	assert.ok(s.events.includes('mult'));
	s.y = 0; s.vy = 0;
	s.obs.push(lone('gift', PX + 40));
	step(s, DT, cfg);
	assert.equal(s.streak, 0);
	assert.equal(mult(s), 1);
});

test('canes on a jump arc are all reachable with one well-timed jump', () => {
	for (const only of ['small', 'large'] as const) {
		const c = { ...cfg, timer: 300 };
		const s = newGame(c, only);
		s.t = 10;
		s.nextGap = 0;
		step(s, DT, c, () => 0.5);
		const o = s.obs[0];
		s.nextGap = 1e9;
		const air = only === 'large' ? 0.62 : 0.44; // time to apex
		while (o.x + o.w / 2 - (PX + PW / 2) > s.speed * air) step(s, DT, c);
		tap(s, c);
		if (only === 'large') step(s, 0.05, c), tap(s, c);
		while (s.items.length) step(s, DT, c);
		assert.equal(s.canes, 5, only);
		assert.equal(s.hits, 0, only);
	}
});

test('sleigh ride: bell starts it, obstacles are smashed for points, then Santa gets a safe landing', () => {
	const s = newGame(cfg);
	s.nextGap = 1e9;
	s.items.push({ kind: 'bell', x: PX + 50, y: 100, got: false });
	step(s, DT, cfg);
	assert.ok(s.ride > RIDE - 0.1);
	s.obs.push(lone('tree', PX + 60));
	step(s, DT, cfg);
	assert.equal(s.hits, 0);
	assert.equal(s.cleared, 1);
	while (s.ride > 0) step(s, DT, cfg);
	assert.ok(s.safe > 1);
	s.obs = [lone('gift', PX + 40)];
	step(s, DT, cfg);
	assert.equal(s.hits, 0);
});

test('final sprint doubles points and a full game offers two bells', () => {
	const s = newGame(cfg);
	while (!s.over) step(s, DT, cfg);
	assert.ok(s.sprint);
	assert.equal(s.bells, 2);
	assert.equal(rating({ cleared: 20, hits: 1, canes: 40 }).stars, 3);
	assert.equal(rating({ cleared: 2, hits: 9, canes: 0 }).stars, 1);
});

test('a sleigh bell is caught just by running into it', () => {
	const s = newGame(cfg);
	let rides = 0;
	while (!s.over) {
		step(s, DT, cfg); // never jumps
		rides += s.events.splice(0).filter((e) => e === 'bell').length;
	}
	assert.equal(rides, 2);
});
