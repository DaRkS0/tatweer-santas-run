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
};
export const DEFAULTS: Settings = { timer: 60, startSpeed: 650, ramp: 12, gap: 1.6, dtWindow: 250, hit: 'stumble', volume: 0.8, idle: 20 };
export const LIMITS: Record<Exclude<keyof Settings, 'hit'>, [number, number]> = {
	timer: [10, 300],
	startSpeed: [300, 1200],
	ramp: [0, 40],
	gap: [0.8, 4],
	dtWindow: [100, 500],
	volume: [0, 1],
	idle: [5, 120]
};
export function normSettings(raw: unknown): Settings {
	const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
	const s = { ...DEFAULTS };
	for (const [k, [lo, hi]] of Object.entries(LIMITS)) {
		const v = Number(r[k]);
		if (r[k] !== undefined && r[k] !== '' && Number.isFinite(v)) (s as Record<string, unknown>)[k] = Math.min(hi, Math.max(lo, v));
	}
	if (r.hit === 'gameover') s.hit = 'gameover';
	return s;
}

export const W = 1080;
export const GROUND = 1560; // screen y of the ground line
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

export type Kind = 'gift' | 'snowman' | 'tree' | 'chimney';
export const KINDS: Record<Kind, { w: number; h: number; big: boolean }> = {
	gift: { w: 160, h: 160, big: false },
	snowman: { w: 150, h: 230, big: false },
	tree: { w: 200, h: 440, big: true },
	chimney: { w: 200, h: 400, big: true }
};
export type Obs = { kind: Kind; x: number; w: number; h: number; big: boolean; done: boolean; hit: boolean };
export type Only = 'small' | 'large' | null; // debug/QA: force obstacle size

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
	nextGap: number;
	over: boolean;
	only: Only;
	events: string[]; // drained by the UI for sounds
};

export function newGame(cfg: Settings, only: Only = null): State {
	return {
		t: 0, left: cfg.timer, speed: cfg.startSpeed, dist: 0, bonus: 0, penalty: 0, cleared: 0, hits: 0,
		y: 0, vy: 0, jumpAt: -1, boosted: false, stun: 0, obs: [], nextGap: cfg.startSpeed * 0.6, over: false, only, events: []
	};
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

function gapPx(s: State, cfg: Settings, rnd: () => number) {
	const minGap = s.speed * 1.35 + 320; // room to land from a high jump and take off again
	return Math.max(minGap, s.speed * cfg.gap * (0.75 + rnd() * 0.6));
}

function spawn(s: State, rnd: () => number) {
	const big = s.only ? s.only === 'large' : rnd() < 0.38;
	const kinds = (Object.keys(KINDS) as Kind[]).filter((k) => KINDS[k].big === big);
	const kind = kinds[Math.floor(rnd() * kinds.length)];
	s.obs.push({ kind, x: W + 20, ...KINDS[kind], done: false, hit: false });
}

export function step(s: State, dt: number, cfg: Settings, rnd: () => number = Math.random) {
	if (s.over) return;
	dt = Math.min(dt, 0.05); // tab stalls must not teleport Santa through obstacles
	s.t += dt;
	s.left = Math.max(0, s.left - dt);
	s.speed = Math.min(MAX_SPEED, cfg.startSpeed + cfg.ramp * s.t);
	const dx = s.speed * dt;
	s.dist += dx;

	if (s.y > 0 || s.vy > 0) {
		s.vy -= G * dt;
		s.y += s.vy * dt;
		if (s.y <= 0) (s.y = 0), (s.vy = 0);
	}
	s.stun = Math.max(0, s.stun - dt);

	for (const o of s.obs) {
		o.x -= dx;
		if (o.done) continue;
		const overlap = o.x + INSET < PX + PW - INSET && o.x + o.w - INSET > PX + INSET && s.y < o.h - INSET;
		if (overlap && !o.hit) {
			o.hit = true;
			if (s.stun === 0) {
				s.hits++;
				s.penalty += PENALTY;
				s.stun = STUN;
				s.events.push('hit');
				if (cfg.hit === 'gameover') s.over = true;
			}
		}
		if (o.x + o.w - INSET < PX + INSET) {
			o.done = true;
			if (!o.hit) {
				s.cleared++;
				s.bonus += o.big ? 100 : 50;
				s.events.push('clear');
			}
		}
	}
	s.obs = s.obs.filter((o) => o.x + o.w > -200);

	s.nextGap -= dx;
	if (s.nextGap <= 0) {
		spawn(s, rnd);
		s.nextGap = gapPx(s, cfg, rnd);
	}
	if (s.left === 0) s.over = true;
}
