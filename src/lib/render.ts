// Canvas drawing. Sprites are swappable: drop a PNG/SVG at the ASSETS path (static/assets/) and it replaces the vector placeholder.
import { GROUND, PH, PW, PX, W, type Kind, type State } from './engine.ts';

const SW = 325; // Santa sprite draw size (DESIGN.md), centred on the engine hitbox, feet 15 px into the snow
const SH = 362;

export const H = 1920;
// One asset map: [file, draw width, draw height]. SVGs are rasterised once at draw size (cheap per-frame blits).
export const ASSETS = {
	sky: ['/assets/bg-sky.svg', 1080, 1920],
	far: ['/assets/bg-skyline-far.svg', 1080, 600],
	mid: ['/assets/bg-pines-mid.svg', 1080, 600],
	near: ['/assets/bg-pines-near.svg', 1080, 600],
	ground: ['/assets/ground-tile.svg', 540, 300],
	run1: ['/assets/santa-run1.svg', SW, SH],
	run2: ['/assets/santa-run2.svg', SW, SH],
	jump: ['/assets/santa-jump.svg', SW, SH],
	high: ['/assets/santa-highjump.svg', SW, SH],
	gift: ['/assets/obstacle-small-gift.svg', 160, 160],
	snowman: ['/assets/obstacle-small-snowman.svg', 150, 230],
	tree: ['/assets/obstacle-large-tree.svg', 200, 440],
	chimney: ['/assets/obstacle-large-chimney.svg', 200, 400]
} satisfies Record<string, [string, number, number]>;
const img: Partial<Record<keyof typeof ASSETS, HTMLCanvasElement>> = {};
export function loadAssets() {
	for (const [k, [src, w, h]] of Object.entries(ASSETS)) {
		const i = new Image();
		i.onload = () => {
			const cv = document.createElement('canvas');
			cv.width = w;
			cv.height = h;
			cv.getContext('2d')!.drawImage(i, 0, 0, w, h);
			img[k as keyof typeof ASSETS] = cv;
		}; // missing file → keep the vector placeholder
		i.src = src;
	}
}

const C = { sky0: '#0b1d3a', sky1: '#24477a', snow: '#f4f8ff', red: '#d62828', dark: '#1b1b1b', green: '#1f7a4d', brick: '#9b3b2a', gold: '#f2b632', orange: '#FA4616' };
const flakes = Array.from({ length: 90 }, (_, i) => ({ x: (i * 397) % W, y: (i * 911) % H, r: 2 + (i % 4), v: 40 + (i % 5) * 25 }));

function rr(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string) {
	c.fillStyle = fill;
	c.beginPath();
	c.roundRect(x, y, w, h, r);
	c.fill();
}

function tile(c: CanvasRenderingContext2D, im: HTMLCanvasElement, scroll: number, y: number) {
	for (let x = -(scroll % im.width); x < W; x += im.width) for (let yy = y; yy < H; yy += im.height) c.drawImage(im, x, yy);
}

function background(c: CanvasRenderingContext2D, scroll: number, t: number) {
	if (img.sky && img.far && img.mid && img.near && img.ground) {
		c.drawImage(img.sky, 0, 0);
		for (const [im, k, y] of [[img.far, 0.1, 960], [img.mid, 0.3, 980], [img.near, 0.6, 1010]] as const)
			for (let x = -((scroll * k) % W); x < W; x += W) c.drawImage(im, x, y);
		tile(c, img.ground, scroll, GROUND);
	} else {
		const g = c.createLinearGradient(0, 0, 0, GROUND);
		g.addColorStop(0, C.sky0);
		g.addColorStop(1, C.sky1);
		c.fillStyle = g;
		c.fillRect(0, 0, W, H);
		c.fillStyle = '#fff8d6';
		c.beginPath();
		c.arc(830, 560, 90, 0, 7);
		c.fill();
		// two parallax hill layers
		for (const [k, col, base, amp] of [[0.15, '#2f5a8f', GROUND - 260, 90], [0.35, '#dfe9f7', GROUND - 120, 60]] as const) {
			c.fillStyle = col;
			c.beginPath();
			c.moveTo(0, GROUND);
			for (let x = 0; x <= W; x += 20) c.lineTo(x, base - amp * Math.sin((x + scroll * k) / 170) * Math.sin((x + scroll * k) / 470));
			c.lineTo(W, GROUND);
			c.fill();
		}
		// ground
		c.fillStyle = C.snow;
		c.fillRect(0, GROUND, W, H - GROUND);
	}
	// falling snow
	c.fillStyle = 'rgba(255,255,255,.8)';
	for (const f of flakes) {
		const y = (f.y + t * f.v) % H;
		const x = (f.x - scroll * 0.05 * f.r + W * 10) % W;
		c.beginPath();
		c.arc(x, y, f.r, 0, 7);
		c.fill();
	}
}

function santa(c: CanvasRenderingContext2D, x: number, y: number, air: boolean, high: boolean, t: number) {
	const sprite = air ? (high ? img.high : img.jump) : Math.floor(t / 0.18) % 2 ? img.run2 : img.run1;
	if (sprite) return c.drawImage(sprite, x + PW / 2 - SW / 2, y + PH + 15 - SH);
	const leg = air ? 0 : Math.sin(t * 22) * 14;
	rr(c, x + 30 + leg, y + 140, 28, 40, 8, C.dark); // boots
	rr(c, x + 72 - leg, y + 140, 28, 40, 8, C.dark);
	rr(c, x + 15, y + 60, 100, 95, 30, C.red); // body
	c.fillStyle = C.dark;
	c.fillRect(x + 15, y + 112, 100, 14); // belt
	rr(c, x + 55, y + 109, 20, 20, 4, C.gold);
	c.fillStyle = '#f6d2b8';
	c.beginPath();
	c.arc(x + 75, y + 50, 30, 0, 7); // face
	c.fill();
	c.fillStyle = C.snow;
	c.beginPath();
	c.ellipse(x + 75, y + 72, 32, 24, 0, 0, 7); // beard
	c.fill();
	c.fillStyle = C.red; // hat
	c.beginPath();
	c.moveTo(x + 45, y + 32);
	c.lineTo(x + 105, y + 32);
	c.lineTo(x + 40, y - 8);
	c.fill();
	rr(c, x + 42, y + 26, 66, 14, 7, C.snow);
	c.beginPath();
	c.arc(x + 40, y - 8, 9, 0, 7);
	c.fill();
	c.fillStyle = C.dark;
	c.beginPath();
	c.arc(x + 86, y + 48, 4, 0, 7); // eye (facing right)
	c.fill();
}

function obstacle(c: CanvasRenderingContext2D, kind: Kind, x: number, w: number, h: number) {
	const y = GROUND - h;
	const sprite = img[kind];
	if (sprite) return c.drawImage(sprite, x, y);
	if (kind === 'gift') {
		rr(c, x, y + 15, w, h - 15, 8, C.red);
		c.fillStyle = C.gold;
		c.fillRect(x + w / 2 - 9, y + 15, 18, h - 15);
		rr(c, x - 6, y + 10, w + 12, 24, 6, '#b81f1f');
		c.fillRect(x + w / 2 - 9, y + 10, 18, 24);
	} else if (kind === 'snowman') {
		c.fillStyle = C.snow;
		c.strokeStyle = '#b9c9e0';
		c.lineWidth = 4;
		for (const [cy, r] of [[h - 45, 48], [h - 112, 34]]) {
			c.beginPath();
			c.arc(x + w / 2, y + cy, r, 0, 7);
			c.fill();
			c.stroke();
		}
		c.fillStyle = C.orange;
		c.beginPath();
		c.moveTo(x + w / 2, y + h - 116);
		c.lineTo(x + w / 2 + 28, y + h - 110);
		c.lineTo(x + w / 2, y + h - 104);
		c.fill();
	} else if (kind === 'tree') {
		rr(c, x + w / 2 - 18, y + h - 50, 36, 50, 4, '#6b3e1f');
		c.fillStyle = C.green;
		for (let i = 0; i < 3; i++) {
			const ty = y + i * ((h - 50) / 3);
			const half = (w / 2) * (0.6 + i * 0.2);
			c.beginPath();
			c.moveTo(x + w / 2, ty);
			c.lineTo(x + w / 2 + half, ty + (h - 50) / 2.2);
			c.lineTo(x + w / 2 - half, ty + (h - 50) / 2.2);
			c.fill();
		}
		c.fillStyle = C.gold;
		c.beginPath();
		c.arc(x + w / 2, y + 4, 12, 0, 7);
		c.fill();
	} else {
		rr(c, x, y + 20, w, h - 20, 6, C.brick);
		c.strokeStyle = '#6e2619';
		c.lineWidth = 3;
		for (let r = y + 55; r < GROUND; r += 35) {
			c.beginPath();
			c.moveTo(x, r);
			c.lineTo(x + w, r);
			c.stroke();
		}
		rr(c, x - 12, y, w + 24, 34, 6, C.snow);
	}
}

export function draw(c: CanvasRenderingContext2D, s: State, now: number) {
	background(c, s.dist, now);
	for (const o of s.obs) obstacle(c, o.kind, o.x, o.w, o.h);
	if (s.stun > 0 && Math.floor(s.stun * 12) % 2) c.globalAlpha = 0.35; // hit flash
	santa(c, PX, GROUND - PH - s.y, s.y > 0, s.boosted, now);
	c.globalAlpha = 1;
}
