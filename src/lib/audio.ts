// All sound is synthesised with Web Audio: nothing to load or license. No audio device = the game just plays silently.
let ctx: AudioContext | undefined;
let master: GainNode;
let wet: GainNode;
let noise: AudioBuffer;
let playing = false;
let nextAt = 0;
let step = 0;
let note = 0;

// Jingle Bells chorus (J. L. Pierpont, 1857, public domain) as semitones from G4. Every candy cane plays the next note.
const TUNE = [4, 4, 4, 4, 4, 4, 4, 7, 0, 2, 4, 5, 5, 5, 5, 5, 4, 4, 4, 4, 2, 2, 4, 2, 7, 4, 4, 4, 4, 4, 4, 4, 7, 0, 2, 4, 5, 5, 5, 5, 5, 4, 4, 4, 7, 7, 5, 2, 0];
const hz = (semi: number) => 392 * 2 ** (semi / 12);

export async function init(volume: number) {
	try {
		if (!ctx) {
			ctx = new AudioContext({ latencyHint: 'interactive' });
			master = ctx.createGain();
			const comp = ctx.createDynamicsCompressor();
			comp.threshold.value = -14;
			comp.ratio.value = 5;
			master.connect(comp).connect(ctx.destination);
			const len = Math.floor(ctx.sampleRate * 1.5);
			const hall = ctx.createBuffer(2, len, ctx.sampleRate);
			for (let ch = 0; ch < 2; ch++) for (let i = 0, d = hall.getChannelData(ch); i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
			const rev = ctx.createConvolver();
			rev.buffer = hall;
			wet = ctx.createGain();
			wet.gain.value = 0.3;
			wet.connect(rev).connect(master);
			noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
			const d = noise.getChannelData(0);
			for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
		}
		master.gain.value = volume;
		if (ctx.state !== 'running') await ctx.resume();
	} catch (e) {
		console.warn('no audio, playing silently:', e);
	}
}
const on = () => ctx?.state === 'running';

function tone(f: number, dur: number, peak: number, type: OscillatorType = 'triangle', delay = 0, to = 0, send = 0) {
	if (!ctx) return;
	const at = ctx.currentTime + delay;
	const o = ctx.createOscillator();
	const g = ctx.createGain();
	o.type = type;
	o.frequency.setValueAtTime(f, at);
	if (to) o.frequency.exponentialRampToValueAtTime(to, at + dur * 0.8);
	g.gain.setValueAtTime(0, at);
	g.gain.linearRampToValueAtTime(peak, at + 0.006);
	g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
	o.connect(g).connect(master);
	if (send) {
		const w = ctx.createGain();
		w.gain.value = send;
		g.connect(w).connect(wet);
	}
	o.start(at);
	o.stop(at + dur + 0.05);
}
function hiss(dur: number, peak: number, type: BiquadFilterType, f: number, delay = 0) {
	if (!ctx) return;
	const at = ctx.currentTime + delay;
	const s = ctx.createBufferSource();
	const b = ctx.createBiquadFilter();
	const g = ctx.createGain();
	s.buffer = noise;
	b.type = type;
	b.frequency.value = f;
	g.gain.setValueAtTime(peak, at);
	g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
	s.connect(b).connect(g).connect(master);
	s.start(at);
	s.stop(at + dur + 0.02);
}
const run = (semis: number[], gap: number, peak = 0.13) => semis.forEach((n, i) => tone(hz(n), 0.9, peak, 'triangle', i * gap, 0, 0.8));

export function sfx(name: string) {
	if (!on()) return;
	if (name === 'cane') {
		const f = hz(TUNE[note++ % TUNE.length]) * 2;
		tone(f, 0.8, 0.2, 'triangle', 0, 0, 0.7);
		tone(f * 2, 0.4, 0.06, 'sine', 0, 0, 0.5);
	} else if (name === 'jump') tone(300, 0.2, 0.16, 'sine', 0, 620);
	else if (name === 'high') tone(480, 0.28, 0.16, 'sine', 0, 1150);
	else if (name === 'land') hiss(0.1, 0.12, 'lowpass', 700);
	else if (name === 'hit') tone(170, 0.32, 0.4, 'triangle', 0, 55), hiss(0.2, 0.25, 'lowpass', 900);
	else if (name === 'close') run([12, 16], 0.07, 0.1);
	else if (name === 'mult') run([7, 12, 16], 0.07);
	else if (name === 'smash') hiss(0.25, 0.35, 'bandpass', 1100), tone(200, 0.2, 0.3, 'triangle', 0, 70), run([12, 19], 0.05, 0.08);
	else if (name === 'bell') run([0, 4, 7, 12, 16, 19, 24], 0.055);
	else if (name === 'sprint') run([7, 7, 12], 0.11);
	else if (name === 'tick') tone(hz(7), 0.3, 0.22, 'triangle', 0, 0, 0.5);
	else if (name === 'go') run([12, 19], 0.06, 0.2);
	else if (name === 'end') run([-5, 0, 4, 7, 12, 16], 0.13, 0.17);
}

export function music(play: boolean) {
	playing = play;
	step = note = 0;
	nextAt = 0;
}
// Sleigh-bell groove with a walking bass, called every frame. Speeds up with Santa; fuller during a ride or the sprint.
export function groove(speed: number, full: boolean) {
	if (!playing || !on() || !ctx) return;
	const half = 30 / Math.min(172, 112 + speed / 25);
	if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.05;
	while (nextAt < ctx.currentTime + 0.12) {
		const d = nextAt - ctx.currentTime;
		const i = step++ % 16;
		hiss(0.09, i % 2 ? 0.025 : 0.055, 'highpass', 7500, d);
		if (i % 4 === 0) tone(hz([0, 0, 5, 7][Math.floor(step / 16) % 4] - 24 + (i % 8 ? 7 : 0)), half * 3, 0.2, 'triangle', d);
		if (i % 4 === 0) tone(125, 0.18, 0.3, 'sine', d, 46);
		if (i % 4 === 2) hiss(0.11, 0.09, 'bandpass', 1900, d);
		if (full) tone(hz([12, 16, 19, 16][i % 4]), 0.25, 0.04, 'sine', d, 0, 0.5);
		nextAt += half;
	}
}
