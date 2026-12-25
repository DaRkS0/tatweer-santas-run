// Pure game rules (no DOM): world units are the 1080x1920 logical screen, y = height above the ground.

export type Settings = {
	timer: number; // s
	startSpeed: number; // px/s
	ramp: number; // px/s gained per second
	gap: number; // avg seconds between obstacles
	dtWindow: number; // ms: second tap within this after the jump = high jump
	hit: 'stumble' | 'gameover';
	volume: number; // 0..1
	idle: number; // s without input → attract
	how: number; // s on the how-to screen, 0 skips it
	best: boolean; // show "score to beat" on the start screen (memory only, never stored)
};
export const DEFAULTS: Settings = { timer: 60, startSpeed: 650, ramp: 12, gap: 1.6, dtWindow: 250, hit: 'stumble', volume: 0.8, idle: 20, how: 8, best: false };
export const LIMITS: Record<Exclude<keyof Settings, 'hit' | 'best'>, [number, number]> = {
	timer: [10, 300],
	startSpeed: [300, 1200],
	ramp: [0, 40],
	gap: [0.8, 4],
	dtWindow: [100, 500],
	volume: [0, 1],
	idle: [5, 120],
	how: [0, 60]
};
export function normSettings(raw: unknown): Settings {
	const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
	const s = { ...DEFAULTS };
	for (const [k, [lo, hi]] of Object.entries(LIMITS)) {
		const v = Number(r[k]);
		if (r[k] !== undefined && r[k] !== '' && Number.isFinite(v)) (s as Record<string, unknown>)[k] = Math.min(hi, Math.max(lo, v));
	}
	if (r.hit === 'gameover') s.hit = 'gameover';
	s.best = r.best === true;
	return s;
}

export const W = 1080;
export const GROUND = 1600; // screen y of the ground line
export const PX = 280; // player hitbox left x (sprite is drawn wider around it, see render.ts)
export const PW = 150;
export const PH = 260;
export const G = 3600; // gravity px/s²
export const H_LOW = 350; // normal jump apex
export const H_HIGH = 700; // high jump apex
export const V_LOW = Math.sqrt(2 * G * H_LOW);
export const MAX_SPEED = 1500;
export const STUN = 1; // s of flashing/invincibility after a hit
export const PENALTY = 50;
const INSET = 30; // forgiving hitboxes
const PER_PX = 50; // 1 point per 50 px run

export type Kind = 'gift' | 'gifts' | 'snowman' | 'tree' | 'chimney';
export const KINDS: Record<Kind, { w: number; h: number; big: boolean }> = {
	gift: { w: 165, h: 199, big: false },
	gifts: { w: 230, h: 216, big: false },
	snowman: { w: 150, h: 242, big: false },
	tree: { w: 230, h: 410, big: true },
	chimney: { w: 195, h: 402, big: true }
};
export type Obs = { kind: Kind; x: number; w: number; h: number; big: boolean; done: boolean; hit: boolean; near?: number; teach?: boolean };
export type Item = { kind: 'cane' | 'bell'; x: number; y: number; got: boolean }; // x, y = centre, y above the ground
export type Only = 'small' | 'large' | null; // debug/QA: force obstacle size

export const RIDE = 6; // s on the sleigh: faster, nothing can stop it
export const SPRINT = 10; // last seconds of the game: everything counts double
const RIDE_AT = [0.25, 0.6]; // when a sleigh bell appears, as a share of the game
const CANE = 10, SMASH = 100, CLOSE = 25;

export type State = {
	t: number;
	left: number;
	speed: number;
	dist: number;
	bonus: number;
	penalty: number;
	cleared: number;
	hits: number;
	y: number;
	vy: number;
	jumpAt: number;
	boosted: boolean;
	stun: number;
	obs: Obs[];
	items: Item[];
	canes: number;
	streak: number; // obstacles cleared in a row
	bestStreak: number;
	ride: number; // s left on the sleigh
	safe: number; // s of protection after the sleigh lets Santa off
	bells: number; // sleigh bells offered so far
	sprint: boolean;
	next: Kind;
	taught: { small: number; large: number };
	nextGap: number;
	over: boolean;
	only: Only;
	events: string[]; // drained by the UI for sounds and effects
};

export function newGame(cfg: Settings, only: Only = null): State {
	return {
		t: 0, left: cfg.timer, speed: cfg.startSpeed, dist: 0, bonus: 0, penalty: 0, cleared: 0, hits: 0,
		y: 0, vy: 0, jumpAt: -1, boosted: false, stun: 0, obs: [], items: [], canes: 0, streak: 0, bestStreak: 0, ride: 0, safe: 0, bells: 0,
		sprint: false, next: only === 'large' ? 'tree' : 'gift', taught: { small: 0, large: 0 }, nextGap: cfg.startSpeed * 0.6, over: false, only, events: []
	};
}

// Streak multiplier: x1, then x2 / x3 / x4 at 4 / 9 / 16 obstacles in a row.
export const mult = (s: State) => (s.streak >= 16 ? 4 : s.streak >= 9 ? 3 : s.streak >= 4 ? 2 : 1);
const earn = (s: State, pts: number) => (s.bonus += pts * mult(s) * (s.sprint ? 2 : 1));
export function rating(s: Pick<State, 'cleared' | 'hits' | 'canes'>) {
	const all = s.cleared + s.hits, clean = all ? s.cleared / all : 0;
	if (clean >= 0.85 && s.canes >= 30) return { stars: 3, title: 'North Pole legend' };
	if (clean >= 0.6) return { stars: 2, title: 'Sleigh pilot' };
	return { stars: 1, title: 'Little helper' };
}

export const score = (s: State) => Math.max(0, Math.floor(s.dist / PER_PX) + s.bonus - s.penalty);
export const grounded = (s: State) => s.y === 0 && s.vy === 0;

// Applied the instant the tap arrives, so the normal jump never waits for a possible second tap.
export function tap(s: State, cfg: Settings) {
	if (s.over) return;
	if (grounded(s)) {
		s.vy = V_LOW;
		s.jumpAt = s.t;
		s.boosted = false;
		s.events.push('jump');
	} else if (!s.boosted && s.t - s.jumpAt <= cfg.dtWindow / 1000) {
		// boost to the same high apex no matter when in the window the 2nd tap lands
		s.vy = Math.sqrt(2 * G * Math.max(0, H_HIGH - s.y));
		s.boosted = true;
		s.events.push('high');
	}
}

function pick(s: State, rnd: () => number): Kind {
	const easy = s.t < 7; // the first few are always single jumps
	const big = s.only ? s.only === 'large' : !easy && rnd() < 0.38;
	const kinds = (Object.keys(KINDS) as Kind[]).filter((k) => KINDS[k].big === big);
	return kinds[Math.floor(rnd() * kinds.length)];
}

function gapPx(s: State, cfg: Settings, rnd: () => number, bothSmall: boolean) {
	const minGap = bothSmall ? s.speed * 1.18 + 220 : s.speed * 1.35 + 320; // room to land and take off again
	return Math.max(minGap, s.speed * cfg.gap * (0.75 + rnd() * 0.6));
}

// Obstacle plus its candy canes. Arcs follow the jump that clears it, so chasing canes teaches the timing.
function spawn(s: State, cfg: Settings, rnd: () => number) {
	const kind = s.next, k = KINDS[kind], x = W + 20;
	const n = k.big ? ++s.taught.large : ++s.taught.small;
	s.obs.push({ kind, x, ...k, done: false, hit: false, teach: n <= 2 });
	s.next = pick(s, rnd);
	const mid = x + k.w / 2, apex = k.big ? H_HIGH : H_LOW;
	const wantBell = s.bells < RIDE_AT.length && s.t > cfg.timer * RIDE_AT[s.bells] && s.ride === 0;
	// a sleigh bell gets extra clear road, low enough to catch just by running into it
	const gap = gapPx(s, cfg, rnd, !k.big && !KINDS[s.next].big) + (wantBell ? s.speed : 0);
	if (wantBell) {
		s.bells++;
		s.items.push({ kind: 'bell', x: mid + gap / 2, y: 240, got: false });
	}
	if (rnd() < 0.7) for (let i = -2; i <= 2; i++) s.items.push({ kind: 'cane', x: mid + s.speed * i * 0.13, y: apex - 0.5 * G * (i * 0.13) ** 2 + 130, got: false });
	else if (!wantBell) for (let i = 0; i < 4; i++) s.items.push({ kind: 'cane', x: mid + gap / 2 + (i - 1.5) * 105, y: 130, got: false });
	return gap;
}

export function step(s: State, dt: number, cfg: Settings, rnd: () => number = Math.random) {
	if (s.over) return;
	dt = Math.min(dt, 0.05); // tab stalls must not teleport Santa through obstacles
	s.t += dt;
	s.left = Math.max(0, s.left - dt);
	s.speed = Math.min(MAX_SPEED, cfg.startSpeed + cfg.ramp * s.t) * (s.ride > 0 ? 1.4 : 1);
	if (!s.sprint && cfg.timer > SPRINT * 2 && s.left <= SPRINT) (s.sprint = true), s.events.push('sprint');
	const dx = s.speed * dt;
	s.dist += dx;

	if (s.y > 0 || s.vy > 0) {
		s.vy -= G * dt;
		s.y += s.vy * dt;
		if (s.y <= 0) (s.y = 0), (s.vy = 0), s.events.push('land');
	}
	s.stun = Math.max(0, s.stun - dt);
	s.safe = Math.max(0, s.safe - dt);
	if (s.ride > 0 && (s.ride = Math.max(0, s.ride - dt)) === 0) (s.safe = 1.2), s.events.push('rideend');

	for (const i of s.items) {
		i.x -= dx;
		if (i.got) continue;
		const reach = s.ride > 0 ? 170 : 60; // the sleigh pulls canes in
		if (i.x > PX - reach && i.x < PX + PW + reach && i.y > s.y - reach && i.y < s.y + PH + reach) {
			i.got = true;
			if (i.kind === 'bell') (s.ride = RIDE), (s.stun = 0), s.events.push('bell');
			else s.canes++, earn(s, CANE), s.events.push('cane');
		}
	}
	s.items = s.items.filter((i) => !i.got && i.x > -100);

	for (const o of s.obs) {
		o.x -= dx;
		if (o.done) continue;
		const across = o.x + INSET < PX + PW - INSET && o.x + o.w - INSET > PX + INSET;
		if (across) o.near = Math.min(o.near ?? 1e9, s.y - (o.h - INSET));
		const overlap = across && s.y < o.h - INSET;
		if (overlap && s.ride > 0) {
			o.done = o.hit = true; // smashed: gone, and it counts
			s.cleared++;
			s.bestStreak = Math.max(s.bestStreak, ++s.streak);
			earn(s, SMASH);
			s.events.push('smash');
			continue;
		}
		if (overlap && !o.hit && s.safe === 0) {
			o.hit = true;
			if (s.stun === 0) {
				s.hits++;
				s.streak = 0;
				s.penalty += PENALTY;
				s.stun = STUN;
				s.events.push('hit');
				if (cfg.hit === 'gameover') s.over = true;
			}
		}
		if (o.x + o.w - INSET < PX + INSET) {
			o.done = true;
			if (!o.hit) {
				const was = mult(s);
				s.cleared++;
				s.bestStreak = Math.max(s.bestStreak, ++s.streak);
				earn(s, o.big ? 100 : 50);
				s.events.push('clear');
				if ((o.near ?? 1e9) < 45 && s.ride === 0) earn(s, CLOSE), s.events.push('close');
				if (mult(s) > was) s.events.push('mult');
			}
		}
	}
	s.obs = s.obs.filter((o) => o.x + o.w > -200 && !(o.done && o.hit && s.ride > 0));

	s.nextGap -= dx;
	if (s.nextGap <= 0) s.nextGap = spawn(s, cfg, rnd);
	if (s.left === 0) s.over = true;
}
