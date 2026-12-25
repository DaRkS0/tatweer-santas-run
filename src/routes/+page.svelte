<script lang="ts">
	import { onMount } from 'svelte';
	import { draw, H, loadAssets } from '../lib/render.ts';
	import { DEFAULTS, newGame, normSettings, score, step, tap, W, type Only, type State } from '../lib/engine.ts';
	import Admin from '../lib/Admin.svelte';

	const KEY = 'santas-run.settings';
	const PLAYS = 'santas-run.plays';
	const read = (k: string) => {
		try {
			return JSON.parse(localStorage.getItem(k) ?? 'null');
		} catch {
			return null;
		}
	};
	const only = (new URLSearchParams(location.search).get('only') as Only) || null; // QA: ?only=large|small

	let settings = $state(normSettings(read(KEY)));
	let plays = $state(Number(read(PLAYS)) || 0);
	let phase = $state<'attract' | 'countdown' | 'play' | 'thanks'>('attract');
	let count = $state(3);
	let shown = $state({ score: 0, left: 60, cleared: 0, hits: 0 });
	let final = $state({ score: 0, cleared: 0 });
	let admin = $state(false);
	let scale = $state(1);
	let canvas: HTMLCanvasElement;
	let g: State = newGame(DEFAULTS);
	let phaseAt = 0;
	let lastInput = 0;
	let pressT: ReturnType<typeof setTimeout> | undefined;

	const sfx: Record<string, HTMLAudioElement> = {};
	function play(name: string) {
		// shortcut: files in static/sfx/ are optional until Designer sources real sounds; missing ones stay silent
		const a = (sfx[name] ??= new Audio(`/sfx/${name}.mp3`));
		a.volume = settings.volume;
		a.currentTime = 0;
		a.play().catch(() => {});
	}

	function go(p: typeof phase) {
		phase = p;
		phaseAt = lastInput = performance.now(); // each screen gets its full time before idle kicks in
		if (p === 'countdown') count = 3;
		if (p === 'play') (g = newGame(settings, only)), play('start');
		if (p === 'attract') g = newGame(settings);
		if (p === 'thanks') {
			final = { score: score(g), cleared: g.cleared };
			localStorage.setItem(PLAYS, String(++plays));
			play('end');
		}
	}

	function press() {
		lastInput = performance.now();
		if (admin) return;
		if (phase === 'attract') go('countdown');
		else if (phase === 'play') tap(g, settings);
		else if (phase === 'thanks' && performance.now() - phaseAt > 2000) go('attract');
	}

	function pointerdown(e: PointerEvent) {
		e.preventDefault();
		const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
		if ((e.clientX - r.left) / scale < 160 && (e.clientY - r.top) / scale < 160) {
			pressT = setTimeout(() => (admin = true), 3000);
			if (phase === 'attract') return (lastInput = performance.now()); // corner hold must not start a game under the admin panel
		}
		press();
	}
	const release = () => clearTimeout(pressT);

	function keydown(e: KeyboardEvent) {
		if (e.code === 'PageDown' || (e.ctrlKey && e.shiftKey && e.code === 'KeyA')) {
			e.preventDefault();
			admin = true;
		} else if (!admin && (e.code === 'Space' || e.code === 'ArrowUp')) {
			e.preventDefault();
			if (!e.repeat) press();
		}
	}

	onMount(() => {
		loadAssets();
		const fit = () => (scale = Math.min(innerWidth / W, innerHeight / H));
		fit();
		addEventListener('resize', fit);
		const block = (e: Event) => e.preventDefault();
		for (const ev of ['contextmenu', 'gesturestart', 'dblclick']) document.addEventListener(ev, block);
		(window as any).__sr = () => ({ phase, admin, score: score(g), left: g.left, y: g.y, hits: g.hits, cleared: g.cleared, speed: g.speed, obs: g.obs.map((o) => ({ x: o.x, w: o.w, big: o.big, done: o.done, hit: o.hit })) });

		const c = canvas.getContext('2d')!;
		let prev = performance.now();
		let raf = requestAnimationFrame(function loop(now) {
			const dt = (now - prev) / 1000;
			prev = now;
			if (!admin) {
				if (phase !== 'attract' && now - lastInput > settings.idle * 1000) go('attract');
				else if (phase === 'play') {
					// slow frames run several ≤50 ms substeps so the 60 s timer stays real-time; >250 ms stalls are dropped
					for (let rem = Math.min(dt, 0.25); rem > 0; rem -= 0.05) step(g, Math.min(rem, 0.05), settings);
					for (const e of g.events.splice(0)) play(e);
					shown = { score: score(g), left: Math.ceil(g.left), cleared: g.cleared, hits: g.hits };
					if (g.over) go('thanks');
				} else {
					g.dist += 300 * Math.min(dt, 0.05); // attract/countdown: scenery keeps scrolling
					if (phase === 'countdown') {
						count = 3 - Math.floor((now - phaseAt) / 800);
						if (count <= 0) go('play');
					}
					if (phase === 'thanks' && now - phaseAt > 10000) go('attract');
				}
			}
			draw(c, g, now / 1000);
			raf = requestAnimationFrame(loop);
		});
		return () => {
			cancelAnimationFrame(raf);
			removeEventListener('resize', fit);
			for (const ev of ['contextmenu', 'gesturestart', 'dblclick']) document.removeEventListener(ev, block);
		};
	});

	function saved(s: typeof settings) {
		settings = s;
		localStorage.setItem(KEY, JSON.stringify(s));
	}
	function resetPlays() {
		plays = 0;
		localStorage.setItem(PLAYS, '0');
	}
	function closeAdmin() {
		admin = false;
		lastInput = performance.now();
	}
</script>

<svelte:window onkeydown={keydown} />

<div class="fixed inset-0 grid place-items-center overflow-hidden bg-black">
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		class="relative shrink-0 overflow-hidden"
		style="width:{W}px;height:{H}px;transform:scale({scale})"
		onpointerdown={pointerdown}
		onpointerup={release}
		onpointercancel={release}
		onpointerleave={release}
	>
		<canvas bind:this={canvas} width={W} height={H} class="absolute inset-0"></canvas>

		<img src="/assets/logo.svg" alt="Tatweer Misr" class="absolute top-[70px] left-1/2 z-10 h-[50px] -translate-x-1/2" />
		{#if phase === 'play'}
			<div class="absolute inset-x-[60px] top-[150px] flex justify-between text-white">
				<div class="pill"><div class="lbl">Score</div><div class="val tabular-nums" data-testid="score">{shown.score.toLocaleString('en')}</div></div>
				<div class="pill text-right"><div class="lbl">Time</div><div class="val text-brand tabular-nums" data-testid="time">0:{String(shown.left).padStart(2, '0')}</div></div>
			</div>
			<div class="absolute inset-x-[60px] top-[370px] h-4 overflow-hidden rounded-full bg-white/15"><i class="block h-full rounded-full bg-brand" style="width:{(100 * shown.left) / settings.timer}%"></i></div>
		{:else if phase === 'attract'}
			<div class="absolute inset-0 text-center text-white">
				<div class="eyebrow absolute inset-x-0 top-[270px]">Christmas 2026</div>
				<h1 class="display absolute inset-x-0 top-[340px]">Santa's<br /><span class="text-brand">Run</span></h1>
				<div class="pulse absolute inset-x-0 top-[1010px] text-[76px] font-extrabold tracking-[.06em] uppercase">Tap to start</div>
				<div class="absolute inset-x-0 top-[1110px] text-[44px] font-medium text-[#e6e6ea] [text-shadow:0_4px_16px_rgb(0_0_0/.9)]"><b class="text-brand">Tap</b> = jump · <b class="text-brand">Double tap</b> = high jump</div>
				<div class="absolute inset-x-0 top-[1840px] text-[28px] font-bold tracking-[.3em] uppercase"><span class="text-brand">Merry Christmas</span> <span class="text-[#6b7a92]">· Tatweer Misr</span></div>
			</div>
		{:else if phase === 'countdown'}
			<div class="dim absolute inset-0 text-center text-white">
				{#key count}<div class="pop display absolute inset-x-0 top-[560px] !text-[400px]" data-testid="count">{count}</div>{/key}
				<div class="absolute inset-x-0 top-[1110px] text-[56px] font-medium text-[#cfcfd4]">Tap = jump · Double tap = high jump</div>
			</div>
		{:else}
			<div class="dim absolute inset-0 text-center text-white">
				<div class="eyebrow absolute inset-x-0 top-[300px]">Merry Christmas</div>
				<div class="absolute inset-x-0 top-[380px] text-[140px] leading-[1.1] font-extrabold uppercase">Thank you<br />for playing!</div>
				<div class="absolute inset-x-[70px] top-[700px] h-[440px] rounded-[56px] border-2 border-[#3a3f4a] bg-[#0a0c14]/80">
					<div class="lbl mt-[60px] !text-[40px] !tracking-[.34em]">Your score</div>
					<div class="text-[300px] leading-none font-extrabold text-brand tabular-nums" data-testid="final">{final.score.toLocaleString('en')}</div>
				</div>
				<div class="absolute inset-x-0 top-[1180px] text-[50px] font-medium text-[#d8dce3]">{final.cleared} obstacles cleared</div>
				<div class="absolute inset-x-[240px] top-[1740px] h-3 overflow-hidden rounded-full bg-white/20"><i class="drain block h-full bg-[#b5b9c0]"></i></div>
				<div class="absolute inset-x-0 top-[1775px] text-[32px] tracking-[.2em] text-[#a8aeb8] uppercase">Returning to start…</div>
			</div>
		{/if}

		{#if admin}
			<Admin {settings} {plays} onsave={saved} onresetplays={resetPlays} onclose={closeAdmin} />
		{/if}
	</div>
</div>

<style>
	:global(html, body) {
		margin: 0;
		height: 100%;
		overflow: hidden;
		touch-action: none;
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
		overscroll-behavior: none;
		font-family: Outfit, system-ui, sans-serif;
	}
	.lbl {
		font-size: 30px;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.3em;
		color: #8c8c8c;
	}
	.pill {
		min-width: 400px;
		padding: 22px 40px;
		border-radius: 36px;
		border: 2px solid #3a3f4a;
		background: rgb(10 12 20 / 0.72);
	}
	.val {
		font-size: 104px;
		line-height: 1;
		font-weight: 800;
	}
	.eyebrow {
		font-size: 40px;
		font-weight: 700;
		letter-spacing: 0.32em;
		text-transform: uppercase;
		color: #fa4614;
	}
	.display {
		font-size: 230px;
		line-height: 0.95;
		font-weight: 800;
		text-transform: uppercase;
	}
	.dim {
		background: rgb(5 5 10 / 0.62);
	}
	.drain {
		animation: drain 10s linear forwards;
	}
	@keyframes drain {
		from {
			width: 100%;
		}
		to {
			width: 0;
		}
	}
	.pulse {
		animation: pulse 1.4s ease-in-out infinite;
	}
	.pop {
		animation: pop 0.8s ease-out;
	}
	@keyframes pulse {
		50% {
			transform: scale(1.06);
		}
	}
	@keyframes pop {
		from {
			transform: scale(1.6);
			opacity: 0;
		}
	}
</style>
