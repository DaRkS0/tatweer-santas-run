// Canvas drawing, approved design v3. Sprites are swappable: replace the file at the ASSETS path (static/assets/).
import { GROUND, PH, PW, PX, RIDE, W, type Item, type Kind, type State } from './engine.ts';

export const H = 1920;
const SW = 408; // Santa sprite draw size, centred on the engine hitbox, feet on the ground line
const SH = 437;
const FEET = 440 / 460; // where the feet are inside the sprite

// One asset map: [file, draw width, draw height]. SVGs are rasterised once at draw size (cheap per-frame blits).
export const ASSETS = {
	far: ['/assets/far.svg', 2160, 700],
	mid: ['/assets/mid.svg', 2160, 330],
	ground: ['/assets/ground.svg', 1080, 330],
	flake: ['/assets/flakeDusty.webp', 200, 208],
	run1: ['/assets/santa-run1.svg', SW, SH],
	run2: ['/assets/santa-run2.svg', SW, SH],
	jump: ['/assets/santa-jump.svg', SW, SH],
	stand: ['/assets/santa-stand.svg', SW, SH],
	hero: ['/assets/santa-stand.svg', 550, 589],
	heroRun: ['/assets/santa-run1.svg', 538, 575],
	sled: ['/assets/sled.svg', 390, 170],
	gift: ['/assets/gift.svg', 165, 199],
	gifts: ['/assets/gifts.svg', 230, 216],
	snowman: ['/assets/snowman.svg', 150, 242],
	tree: ['/assets/tree.svg', 230, 410],
	chimney: ['/assets/chimney.svg', 195, 402],
	cane: ['/assets/cane.svg', 66, 88],
	bell: ['/assets/bell.svg', 128, 136]
} satisfies Record<string, [string, number, number]>;
type Name = keyof typeof ASSETS;
const img: Partial<Record<Name, HTMLCanvasElement>> = {};
export function loadAssets() {
	for (const [k, [src, w, h]] of Object.entries(ASSETS)) {
		const i = new Image();
		i.onload = () => {
			const cv = document.createElement('canvas');
			cv.width = w;
			cv.height = h;
			cv.getContext('2d')!.drawImage(i, 0, 0, w, h);
			img[k as Name] = cv;
		};
		i.onerror = () => console.error('missing sprite', src);
		i.src = src;
	}
}

const C = { ox: '#570F16', disc: '#6A141C', ring: '#CC8469', cream: '#FAE2B5', rose: '#F5AEA6', ink: '#691311', gold: '#F2C062', white: '#FFF6E2' };
const TAU = Math.PI * 2;
type Ctx = CanvasRenderingContext2D;
const blit = (c: Ctx, k: Name, x: number, y: number) => img[k] && c.drawImage(img[k]!, x, y);

/* ---- effects ---- */
type Part = { x: number; y: number; vx: number; vy: number; r: number; age: number; life: number; col: string; star: boolean };
type Pop = { x: number; y: number; text: string; age: number; big: boolean; plain: boolean };
let parts: Part[] = [];
let pops: Pop[] = [];
let shake = 0;
let squash = 0;
export function clearFx() {
	parts = [];
	pops = [];
	shake = squash = 0;
}
export function burst(x: number, y: number, n: number, cols: string[], power = 1, star = true) {
	if (parts.length > 400) return;
	for (let i = 0; i < n; i++) {
		const a = Math.random() * TAU;
		const v = (140 + Math.random() * 420) * power;
		parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 200 * power, r: 8 + Math.random() * 15, age: 0, life: 0.5 + Math.random() * 0.5, col: cols[i % cols.length], star });
	}
}
const puff = (x: number, n: number) => {
	for (let i = 0; i < n; i++) parts.push({ x: x + (Math.random() - 0.5) * 120, y: GROUND - 4, vx: (Math.random() - 0.6) * 260, vy: -60 - Math.random() * 160, r: 8 + Math.random() * 12, age: 0, life: 0.45, col: C.white, star: false });
};
const pop = (x: number, y: number, text: string, big = false, plain = false) => pops.push({ x, y, text, age: 0, big, plain });

// Turn engine events into effects. `gain` is what the score just went up by.
export function fx(e: string, s: State, gain: number) {
	const x = PX + PW / 2;
	const y = GROUND - s.y;
	if (e === 'jump') puff(x, 7);
	else if (e === 'high') burst(x, y - 20, 12, [C.cream, '#fff'], 0.6);
	else if (e === 'land') puff(x, 9), (squash = 1);
	else if (e === 'cane') burst(x + 70, y - PH * 0.6, 6, [C.rose, '#fff', C.cream], 0.6);
	else if (e === 'close') pop(x + 60, y - PH - 170, 'CLOSE CALL!', true);
	else if (e === 'clear') pop(x + 40, y - PH - 100, `+${gain}`, false, true);
	else if (e === 'smash') burst(x + 190, GROUND - 150, 34, ['#B3202A', C.cream, C.gold, '#fff'], 1.7), pop(x + 250, GROUND - 480, 'SMASH!', true), (shake = 0.6);
	else if (e === 'hit') burst(x + 80, y - 120, 16, ['#fff', C.rose], 1), pop(x + 60, y - PH - 150, 'OOPS!  −50', true), (shake = 1);
	else if (e === 'bell') burst(x, y - 160, 46, [C.gold, '#fff', C.cream], 1.6);
}
export function confetti() {
	for (let i = 0; i < 110; i++) parts.push({ x: Math.random() * W, y: -Math.random() * 500, vx: (Math.random() - 0.5) * 160, vy: 60 + Math.random() * 200, r: 9 + Math.random() * 14, age: 0, life: 4, col: [C.cream, C.rose, '#fff', C.gold][i % 4], star: true });
}

const flakes = Array.from({ length: 80 }, (_, i) => ({ x: (i * 397) % W, y: (i * 911) % H, r: 2 + (i % 4), v: 40 + (i % 5) * 25 }));
type Scene = 'start' | 'ready' | 'play' | 'plain' | 'end';
// big snowflakes [x, y, scale]: they drift during play, and stay clear of the titles on the other screens
const BIG: Record<Scene, number[][]> = {
	play: [[90, 400, 0.6], [830, 330, 0.8], [600, 500, 0.42], [990, 600, 0.36], [60, 740, 0.36], [380, 640, 0.5]],
	start: [[105, 1005, 0.45], [985, 985, 0.55]],
	ready: [[125, 620, 0.6], [985, 545, 0.65]],
	end: [[300, 1190, 0.45], [790, 1180, 0.38]],
	plain: []
};

function tile(c: Ctx, k: Name, scroll: number, y: number) {
	const im = img[k];
	if (im) for (let x = -(scroll % im.width); x < W; x += im.width) c.drawImage(im, Math.round(x), y);
}
function background(c: Ctx, scroll: number, t: number, scene: Scene, fast: number) {
	const moon = scene === 'play';
	c.fillStyle = C.ox;
	c.fillRect(0, 0, W, H);
	const f = img.flake;
	if (f)
		BIG[scene].forEach(([x, y, k], i) => {
			const px = moon ? ((x - scroll * 0.03 * (0.6 + k) + 400 * W) % (W + 260)) - 130 : x;
			c.save();
			c.globalAlpha = 0.8;
			c.translate(px, y);
			c.rotate(t * (i % 2 ? 0.12 : -0.1));
			c.scale(k, k);
			c.drawImage(f, -100, -104);
			c.restore();
		});
	if (moon) {
		c.save();
		c.translate(720, 860);
		c.fillStyle = C.disc;
		c.beginPath();
		c.arc(0, 0, 227, 0, TAU);
		c.fill();
		c.strokeStyle = C.ring;
		for (const [r, w] of [[227, 4], [212, 2.5], [172, 2.5], [163, 2.5]]) {
			c.lineWidth = w;
			c.beginPath();
			c.arc(0, 0, r, 0, TAU);
			c.stroke();
		}
		c.rotate(t * 0.1);
		for (let i = 0; i < 48; i++) {
			c.fillStyle = i % 6 ? C.ring : C.cream;
			c.beginPath();
			c.arc(192 * Math.cos((i * TAU) / 48), 192 * Math.sin((i * TAU) / 48), i % 6 ? 2.6 : 6, 0, TAU);
			c.fill();
		}
		if (f) c.drawImage(f, -100, -104);
		c.restore();
	}
	tile(c, 'far', scroll * 0.15, GROUND - 590);
	tile(c, 'mid', scroll * 0.4, GROUND - 130);
	tile(c, 'ground', scroll, GROUND);
	c.fillStyle = 'rgba(255,246,226,.75)';
	for (const p of flakes) {
		const y = (p.y + t * p.v) % H;
		if (y > GROUND) continue;
		const x = (p.x - scroll * 0.05 * p.r + W * 1000) % W;
		c.beginPath();
		c.ellipse(x, y, p.r * (1 + fast * 9), p.r, 0, 0, TAU);
		c.fill();
	}
}
function shadow(c: Ctx, x: number, y: number, rx: number, a = 0.24) {
	c.fillStyle = `rgba(87,15,22,${a})`;
	c.beginPath();
	c.ellipse(x, y + 6, rx, 11, 0, 0, TAU);
	c.fill();
}

function santa(c: Ctx, s: State, t: number) {
	const x = PX + PW / 2;
	const y = GROUND - s.y;
	const riding = s.ride > 0;
	const air = s.y > 0;
	shadow(c, x, GROUND, (riding ? 200 : 120) * (1 - Math.min(0.6, s.y / 1100)));
	c.save();
	if (s.stun > 0 && Math.floor(s.stun * 12) % 2) c.globalAlpha = 0.35; // hit flash
	c.translate(x, y);
	if (riding) {
		c.rotate(Math.max(-0.22, Math.min(0.2, -s.vy / 9000)) + Math.sin(t * 9) * 0.015);
		c.save();
		c.scale(-1, 1); // the sled's curl points the way Santa is going
		blit(c, 'sled', -195, -164);
		c.restore();
		c.translate(-10, -122);
	} else {
		c.rotate(Math.max(-0.12, Math.min(0.12, -s.vy / 14000)));
		const bob = air ? 0 : Math.abs(Math.sin(t * 16)) * 7;
		c.translate(0, -bob);
		const k = air ? Math.min(0.06, Math.abs(s.vy) / 30000) : -squash * 0.1;
		c.scale(1 - k, 1 + k);
	}
	const pose: Name = riding ? 'stand' : air ? 'jump' : Math.floor(t / 0.13) % 2 ? 'run2' : 'run1';
	blit(c, pose, -SW / 2, -SH * FEET);
	c.restore();
	if (riding && s.ride < 1.5 && Math.floor(t * 8) % 2) label(c, x, y - 640, 'HOLD ON!', 44); // ride is about to end
}

function label(c: Ctx, x: number, y: number, text: string, size: number, fill = C.cream, col = C.ink) {
	c.font = `900 ${size}px Fieldwork, Montserrat, sans-serif`;
	c.textAlign = 'center';
	c.textBaseline = 'middle';
	const w = c.measureText(text).width + size * 1.3;
	c.fillStyle = fill;
	c.beginPath();
	c.roundRect(x - w / 2, y - size * 0.8, w, size * 1.6, size * 0.8);
	c.fill();
	c.fillStyle = col;
	c.fillText(text, x, y + size * 0.06);
}
function item(c: Ctx, i: Item, t: number) {
	const y = GROUND - i.y + Math.sin(t * 4 + i.x * 0.01) * 6;
	if (i.kind === 'cane') {
		c.save();
		c.translate(i.x, y);
		c.rotate(0.25 + Math.sin(t * 3 + i.x * 0.01) * 0.12);
		blit(c, 'cane', -33, -44);
		c.restore();
		return;
	}
	c.strokeStyle = C.gold;
	c.lineWidth = 6;
	c.lineCap = 'round';
	c.setLineDash([1, 17]);
	c.lineDashOffset = -t * 40;
	c.beginPath();
	c.arc(i.x, y, 104 + Math.sin(t * 5) * 8, 0, TAU);
	c.stroke();
	c.setLineDash([]);
	c.save();
	c.translate(i.x, y - 60);
	c.rotate(Math.sin(t * 10) * 0.22);
	blit(c, 'bell', -64, -10);
	c.restore();
}
const nameOf: Record<Kind, Name> = { gift: 'gift', gifts: 'gifts', snowman: 'snowman', tree: 'tree', chimney: 'chimney' };

function effects(c: Ctx, dt: number, scroll: number) {
	for (const p of parts) {
		p.age += dt;
		p.vy += 700 * dt;
		p.x += (p.vx - scroll) * dt;
		p.y += p.vy * dt;
		c.globalAlpha = Math.max(0, 1 - p.age / p.life);
		c.fillStyle = p.col;
		c.beginPath();
		if (p.star) {
			c.moveTo(p.x, p.y - p.r);
			c.quadraticCurveTo(p.x, p.y, p.x + p.r, p.y);
			c.quadraticCurveTo(p.x, p.y, p.x, p.y + p.r);
			c.quadraticCurveTo(p.x, p.y, p.x - p.r, p.y);
			c.quadraticCurveTo(p.x, p.y, p.x, p.y - p.r);
		} else c.arc(p.x, p.y, p.r, 0, TAU);
		c.fill();
	}
	parts = parts.filter((p) => p.age < p.life);
	for (const p of pops) {
		p.age += dt;
		const k = p.age / 0.8;
		if (k >= 1) continue;
		c.save();
		c.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
		c.translate(p.x, p.y - k * 70);
		const z = k < 0.15 ? 0.6 + k * 3 : 1.05;
		c.scale(z, z);
		if (p.plain) {
			c.font = '900 56px Fieldwork, Montserrat, sans-serif';
			c.textAlign = 'center';
			c.fillStyle = C.cream;
			c.fillText(p.text, 0, 0);
		} else label(c, 0, 0, p.text, 46);
		c.restore();
	}
	pops = pops.filter((p) => p.age < 0.8);
	c.globalAlpha = 1;
}

export function draw(c: Ctx, s: State, t: number, dt: number, scene: Scene) {
	c.setTransform(1, 0, 0, 1, 0, 0);
	const fast = s.ride > 0 ? 1 : s.sprint ? 0.35 : 0;
	shake = Math.max(0, shake - dt * 3);
	squash = Math.max(0, squash - dt * 7);
	if (shake > 0) c.translate(Math.sin(t * 95) * 14 * shake, Math.cos(t * 80) * 9 * shake);
	background(c, s.dist, t, scene, scene === 'play' ? fast : 0);
	if (scene === 'start' || scene === 'ready' || scene === 'end') {
		// same composition as the approved start and "get ready" screens
		const y = GROUND + 12;
		if (scene !== 'ready') {
			shadow(c, 190, y, 150);
			blit(c, 'gifts', 62, y - 214);
			shadow(c, 875, y, 165);
			c.drawImage(img.sled ?? document.createElement('canvas'), 700, y - 146, 351, 153);
			shadow(c, 520, y, 155);
			const b = Math.sin(t * 2.4);
			c.save();
			c.translate(520, y);
			const z = scene === 'end' ? 0.77 : 1;
			c.scale(z * (1 - b * 0.008), z * (1 + b * 0.012));
			blit(c, 'hero', -275, -589 * FEET);
			c.restore();
		} else {
			shadow(c, 830, y, 185);
			blit(c, 'sled', 625, y - 164);
			shadow(c, 330, y, 150);
			blit(c, 'heroRun', 61, y - 575 * FEET - Math.abs(Math.sin(t * 7)) * 12);
		}
	}
	if (scene === 'play') {
		for (const o of s.obs) {
			shadow(c, o.x + o.w / 2, GROUND, o.w * 0.56);
			blit(c, nameOf[o.kind], o.x, GROUND - o.h + 4);
			const far = o.x - PX - PW;
			if (o.teach && !o.done && s.ride === 0 && far > -40) label(c, Math.min(o.x + o.w / 2, W - 210), GROUND - o.h - 90 - Math.abs(Math.sin(t * 6)) * 14, o.big ? 'DOUBLE TAP!' : 'TAP!', 50);
		}
		if (s.ride > 0) for (let i = 0; i < 2; i++) parts.push({ x: PX - 60, y: GROUND - s.y - 20 - Math.random() * 200, vx: 0, vy: -150, r: 8 + Math.random() * 14, age: 0, life: 0.6, col: i ? C.gold : '#fff', star: true });
		for (const i of s.items) item(c, i, t);
		santa(c, s, t);
	}
	effects(c, dt, scene === 'play' ? s.speed * 0.5 : 0);
	c.setTransform(1, 0, 0, 1, 0, 0);
}
// the ride meter in the HUD
export const rideShare = (s: State) => s.ride / RIDE;
