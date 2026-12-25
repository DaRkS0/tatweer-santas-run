<script lang="ts">
	import { onMount } from 'svelte';
	import { burst, clearFx, confetti, draw, fx, H, loadAssets } from '../lib/render.ts';
	import { DEFAULTS, mult, newGame, normSettings, rating, score, step, tap, W, type Only, type State } from '../lib/engine.ts';
	import { groove, init, music, sfx } from '../lib/audio.ts';
	import { preload, startOffline } from '../lib/preload.ts';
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
	const fmt = (n: number) => Math.round(n).toLocaleString('en');

	let settings = $state(normSettings(read(KEY)));
	let plays = $state(Number(read(PLAYS)) || 0);
	let phase = $state<'attract' | 'how' | 'countdown' | 'play' | 'thanks'>('attract');
	let count = $state(3);
	let shown = $state({ score: 0, left: 60, canes: 0, mult: 1, ride: 0, sprint: false });
	let final = $state({ score: 0, cleared: 0, canes: 0, streak: 0, stars: 1, title: '', best: false });
	let rolled = $state(0);
	let best = $state(0);
	let banner = $state({ text: '', sub: '', id: 0 });
	let admin = $state(false);
	let scale = $state(1);
	let canvas: HTMLCanvasElement;
	let g: State = newGame(DEFAULTS);
	let ready = false; // no input until everything is loaded
	let phaseAt = 0;
	let lastInput = 0;
	let pressT: ReturnType<typeof setTimeout> | undefined;

	const say = (text: string, sub = '') => (banner = { text, sub, id: banner.id + 1 });

	function go(p: typeof phase) {
		phase = p;
		phaseAt = lastInput = performance.now(); // each screen gets its full time before idle kicks in
		music(p === 'play');
		if (p !== 'play') clearFx();
		if (p === 'countdown') (count = 3), sfx('tick');
		if (p === 'play') (g = newGame(settings, only)), (banner = { text: '', sub: '', id: 0 }), sfx('go');
		if (p === 'attract') g = newGame(settings);
		if (p === 'thanks') {
			const pts = score(g);
			final = { score: pts, cleared: g.cleared, canes: g.canes, streak: g.bestStreak, ...rating(g), best: settings.best && pts > best };
			best = Math.max(best, pts);
			rolled = 0;
			localStorage.setItem(PLAYS, String(++plays));
			sfx('end');
			if (final.stars > 1) confetti();
		}
	}

	async function press() {
		lastInput = performance.now();
		if (admin || !ready) return;
		const since = performance.now() - phaseAt;
		if (phase === 'attract') {
			go(settings.how > 0 ? 'how' : 'countdown');
			await init(settings.volume);
			sfx('tick');
		} else if (phase === 'how' && since > 700) go('countdown');
		else if (phase === 'play') tap(g, settings);
		else if (phase === 'thanks' && since > 2500) go('attract');
	}

	function pointerdown(e: PointerEvent) {
		e.preventDefault();
		const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
		const x = (e.clientX - r.left) / scale;
		const y = (e.clientY - r.top) / scale;
		if (x < 160 && y < 160) {
			clearTimeout(pressT);
			pressT = setTimeout(() => (admin = true), 3000);
			if (phase === 'attract') return (lastInput = performance.now()); // corner hold must not start a game under the admin panel
		}
		if (!admin && phase !== 'play') burst(x, y, 10, ['#FAE2B5', '#fff', '#F5AEA6'], 0.7);
		press();
	}
	function release() {
		clearTimeout(pressT);
		if (!admin && phase !== 'play') init(settings.volume); // iPhones only unlock sound when the finger lifts
	}

	function keydown(e: KeyboardEvent) {
		if (e.code === 'PageDown' || (e.ctrlKey && e.shiftKey && e.code === 'KeyA')) {
			e.preventDefault();
			admin = true;
		} else if (!admin && (e.code === 'Space' || e.code === 'ArrowUp')) {
			e.preventDefault();
			if (!e.repeat) press();
		}
	}

	function drain(before: number) {
		const gain = score(g) - before;
		for (const e of g.events.splice(0)) {
			sfx(e);
			fx(e, g, gain);
			if (e === 'bell') say('Sleigh ride', 'Smash through everything');
			else if (e === 'sprint') say('Final sprint', 'Double points');
			else if (e === 'mult') say(`Points ×${mult(g)}`, `${g.streak} in a row`);
		}
	}

	onMount(() => {
		loadAssets();
		preload().then(() => {
			ready = true;
			startOffline(() => phase === 'attract' && !admin);
		});
		const fit = () => (scale = Math.min(innerWidth / W, innerHeight / H));
		fit();
		addEventListener('resize', fit);
		const block = (e: Event) => e.preventDefault();
		for (const ev of ['contextmenu', 'gesturestart', 'dblclick']) document.addEventListener(ev, block);
		(window as any).__sr = () => ({
			phase, admin, score: score(g), left: g.left, y: g.y, vy: g.vy, hits: g.hits, cleared: g.cleared, canes: g.canes, streak: g.streak, ride: g.ride, sprint: g.sprint, speed: g.speed,
			obs: g.obs.map((o) => ({ x: o.x, w: o.w, big: o.big, done: o.done, hit: o.hit })), items: g.items.length
		});

		const c = canvas.getContext('2d', { alpha: false })!;
		let prev = performance.now();
		let raf = requestAnimationFrame(function loop(now) {
			const dt = Math.max(0, (now - prev) / 1000);
			prev = now;
			if (!admin) {
				if (phase !== 'attract' && now - lastInput > settings.idle * 1000) go('attract');
				else if (phase === 'play') {
					// slow frames run several ≤50 ms substeps so the 60 s timer stays real-time; >250 ms stalls are dropped
					for (let rem = Math.min(dt, 0.25); rem > 0; rem -= 0.05) {
						const before = score(g);
						step(g, Math.min(rem, 0.05), settings);
						drain(before);
					}
					groove(g.speed, g.ride > 0 || g.sprint);
					shown = { score: score(g), left: Math.ceil(g.left), canes: g.canes, mult: mult(g), ride: g.ride, sprint: g.sprint };
					if (g.over) go('thanks');
				} else if (phase === 'how' && now - phaseAt > settings.how * 1000) go('countdown');
				else if (phase === 'countdown') {
					const n = 3 - Math.floor((now - phaseAt) / 800);
					if (n <= 0) go('play');
					else if (n !== count) (count = n), sfx('tick');
				} else if (phase === 'thanks') {
					rolled = final.score * (1 - (1 - Math.min(1, (now - phaseAt) / 1400)) ** 3);
					if (now - phaseAt > 12000) go('attract');
				}
			}
			draw(c, g, now / 1000, Math.min(dt, 0.05), phase === 'attract' ? 'start' : phase === 'thanks' ? 'end' : phase === 'countdown' ? 'ready' : phase === 'play' ? 'play' : 'plain');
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
		init(s.volume);
	}
	function resetPlays() {
		plays = 0;
		localStorage.setItem(PLAYS, '0');
	}
	function closeAdmin() {
		admin = false;
		go('attract');
	}
	const dots = Array.from({ length: 48 }, (_, i) => ({ x: 200 + 168 * Math.cos((i * Math.PI) / 24), y: 200 + 168 * Math.sin((i * Math.PI) / 24), big: i % 6 === 0 }));
</script>

<svelte:window onkeydown={keydown} />

{#snippet holly(w: number)}<img src="/assets/hollyTL.webp" alt="" class="abs" style="left:0;top:0;width:{w}px" /><img src="/assets/hollyTL.webp" alt="" class="abs flip" style="right:0;top:0;width:{w}px" />{/snippet}
{#snippet logo(y: number, w: number)}<img src="/assets/logo.svg" alt="Tatweer Misr" class="abs" style="left:{540 - w / 2}px;top:{y}px;width:{w}px" />{/snippet}
{#snippet stripe(y: number)}<i class="sh" style="top:{y}px"></i>{/snippet}
{#snippet panel(top: number, lines: string[], sub: string, taps: number)}
	<div class="abs ink panel" style="top:{top}px">
		<svg viewBox="0 0 1080 640" class="abs" style="left:0;top:0" aria-hidden="true">
			<path d="M0 548Q300 522 600 548T1080 540V640H0Z" fill="#E9BE94" />
			<path d="M560 548Q620 60 770 60T985 548" fill="none" stroke="#691311" stroke-width="7" stroke-linecap="round" stroke-dasharray="1 19" />
			{#each Array(taps) as _, i}<g class="tapdot" style="animation-delay:{i * 0.22}s"><circle cx={118 + i * 62} cy="466" r="44" fill="none" stroke="#691311" stroke-width="8" /><circle cx={118 + i * 62} cy="466" r="17" fill="#691311" /></g>{/each}
		</svg>
		{#if taps === 1}<img src="/assets/gifts.svg" alt="" class="abs" style="left:682px;top:388px;width:190px" />{:else}<img src="/assets/tree.svg" alt="" class="abs" style="left:700px;top:306px;width:140px" />{/if}
		<img src="/assets/santa-jump.svg" alt="" class="abs hop" style="left:{taps === 1 ? 615 : 625}px;top:{taps === 1 ? 78 : 14}px;width:{taps === 1 ? 310 : 290}px" />
		<div class="fat abs" style="left:72px;top:{taps === 1 ? 66 : 56}px;font-size:{taps === 1 ? 130 : 104}px">{#each lines as l}<div>{l}</div>{/each}</div>
		<div class="abs" style="left:76px;top:{taps === 1 ? 202 : 278}px;font-size:54px;font-weight:600;line-height:1">{sub}</div>
	</div>
{/snippet}

<div class="fixed inset-0 overflow-hidden bg-black">
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		class="stage overflow-hidden text-white"
		style="width:{W}px;height:{H}px;transform:translate(-50%,-50%) scale({scale})"
		onpointerdown={pointerdown}
		onpointerup={release}
		onpointercancel={release}
		onpointerleave={release}
	>
		<canvas bind:this={canvas} width={W} height={H} class="absolute inset-0"></canvas>

		{#if phase === 'play'}
			<div class="hud">
				<div style="left:48px"><small>Score</small><b data-testid="score">{fmt(shown.score)}</b></div>
				<div style="right:48px;text-align:right"><small>Time</small><b data-testid="time" class={{ hurry: shown.left <= 10 }}>{Math.floor(shown.left / 60)}:{String(shown.left % 60).padStart(2, '0')}</b></div>
				<div class="mid"><img src="/assets/cane.svg" alt="Candy canes" /><b data-testid="canes">{shown.canes}</b>{#if shown.mult > 1}{#key shown.mult}<em>×{shown.mult}</em>{/key}{/if}</div>
				{@render stripe(214)}
			</div>
			{@render logo(46, 300)}
			{#if shown.ride > 0}<div class="ride"><i style="transform:scaleX({shown.ride / 6})"></i></div>{/if}
			{#key banner.id}{#if banner.text}<div class="abs center banner"><div class="fat cream">{banner.text}</div><div class="thin">{banner.sub}</div></div>{/if}{/key}
			<div class="abs center ink" style="top:1750px;font-size:44px;font-weight:700">Tap to jump. Double tap to jump high.</div>
		{:else if phase === 'attract'}
			{@render holly(340)}{@render logo(150, 380)}
			<h1 class="abs center thin" style="top:380px;font-size:180px;letter-spacing:.03em">Santa’s</h1>
			<h1 class="abs center fat cream" style="top:550px;font-size:380px">Run</h1>
			<div class="abs center fat ink beat plain" style="top:1740px;font-size:58px">Tap to start</div>
			{#if settings.best && best}<div class="abs center ink" style="top:1826px;font-size:34px;font-weight:700">Score to beat: {fmt(best)}</div>{/if}
		{:else if phase === 'how'}
			<div class="abs" style="inset:0;background:var(--ox)"></div>
			{@render holly(250)}{@render logo(76, 320)}
			<h1 class="abs center thin" style="top:204px;font-size:80px;letter-spacing:.05em">How to</h1>
			<h1 class="abs center fat" style="top:286px;font-size:100px">Play</h1>
			{@render panel(420, ['Tap'], 'to jump', 1)}{@render panel(1150, ['Double', 'tap'], 'to jump high', 2)}
			{@render stripe(408)}{@render stripe(1048)}{@render stripe(1138)}{@render stripe(1778)}
			<div class="abs center beat" style="top:1834px;font-size:40px;font-weight:700;line-height:1">Tap anywhere to continue</div>
		{:else if phase === 'countdown'}
			{@render holly(340)}{@render logo(150, 380)}
			<svg class="abs" viewBox="0 0 400 400" style="left:190px;top:340px;width:700px" aria-hidden="true">
				<g fill="none" stroke="#CC8469" stroke-width="2"><circle cx="200" cy="200" r="197" fill="#5C040D" stroke-width="3" /><circle cx="200" cy="200" r="184" /><circle cx="200" cy="200" r="150" /><circle cx="200" cy="200" r="142" /></g>
				<g class="dots">{#each dots as d}<circle cx={d.x} cy={d.y} r={d.big ? 5 : 2.2} fill={d.big ? '#FAE2B5' : '#CC8469'} />{/each}</g>
			</svg>
			<h1 class="abs center thin" style="top:555px;font-size:50px;letter-spacing:.06em">Get ready</h1>
			{#key count}<div class="abs center fat cream pop" style="top:595px;font-size:310px" data-testid="count">{count}</div>{/key}
			<div class="abs center fat ink plain" style="top:1740px;font-size:56px">Jump over everything!</div>
		{:else}
			{@render holly(320)}{@render logo(150, 360)}
			<h1 class="abs center thin" style="top:300px;font-size:128px;letter-spacing:.03em">Thank you</h1>
			<h1 class="abs center fat" style="top:424px;font-size:126px">For playing</h1>
			<div class="abs ink band">
				<div class="rate" data-testid="rating">{#each [1, 2, 3] as i}<svg viewBox="-50 -50 100 100" class={{ off: i > final.stars }} style="animation-delay:{0.5 + i * 0.25}s"><path d="M0-50Q5-5 50 0 5 5 0 50-5 5-50 0-5-5 0-50Z" /></svg>{/each}</div>
				<div class="center" style="font-size:48px;font-weight:900;line-height:1.2">{final.title}</div>
				<div class="center fat" style="font-size:220px;letter-spacing:-.02em;margin-top:6px" data-testid="final">{fmt(rolled)}</div>
				<div class="stats">{#each [[final.canes, 'candy canes'], [final.cleared, 'cleared'], [final.streak, 'best streak']] as [v, l]}<div><b>{v}</b>{l}</div>{/each}</div>
				{#if final.best}<em class="new">New best!</em>{/if}
			</div>
			{@render stripe(586)}{@render stripe(1098)}
			<div class="abs center fat ink plain" style="top:1760px;font-size:54px">See you in 2027</div>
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
		font-family: Fieldwork, Montserrat, system-ui, sans-serif;
	}
	.stage { position: absolute; left: 50%; top: 50%; background: var(--ox); font-weight: 600; }
	.abs { position: absolute; max-width: none; white-space: nowrap; }
	.center { left: 0; right: 0; text-align: center; }
	.thin { font-weight: 200; line-height: 1; text-transform: uppercase; }
	.fat { font-weight: 900; line-height: 1; text-transform: uppercase; }
	.plain { text-transform: none; }
	.cream { color: var(--cream); }
	.ink { color: var(--ink); }
	.flip { transform: scaleX(-1); }
	.sh { position: absolute; left: 0; width: 100%; height: 24px; background: url(/assets/stripeH.webp) 0 0 / 136.58px 24px repeat-x; }
	.panel { left: 0; width: 1080px; height: 640px; background: var(--cream); overflow: hidden; }
	.hop { animation: hop 0.9s ease-in-out infinite alternate; }
	@keyframes hop { to { transform: translateY(18px) rotate(2deg); } }
	.tapdot { transform-box: fill-box; transform-origin: center; animation: tapdot 1.2s ease-out infinite; }
	@keyframes tapdot { 0%, 30%, 100% { transform: none; } 12% { transform: scale(0.8); } }
	.beat { animation: beat 1.4s ease-in-out infinite; }
	@keyframes beat { 50% { transform: scale(1.06); } }
	.pop { animation: pop 0.45s cubic-bezier(0.2, 1.6, 0.4, 1); }
	@keyframes pop { from { transform: scale(1.7); opacity: 0; } }
	.dots { transform-origin: 200px 200px; animation: turn 20s linear infinite; }
	@keyframes turn { to { transform: rotate(1turn); } }

	.hud { position: absolute; left: 0; top: 0; width: 100%; height: 226px; background: var(--deep); }
	.hud div { position: absolute; top: 88px; }
	.hud small { display: block; font-size: 28px; letter-spacing: 0.08em; text-transform: uppercase; line-height: 1.1; }
	.hud b { display: block; font-size: 70px; font-weight: 900; line-height: 1.15; color: var(--cream); font-variant-numeric: tabular-nums; }
	.hud .mid { left: 340px; width: 400px; top: 118px; display: flex; justify-content: center; align-items: center; gap: 14px; }
	.hud .mid img { height: 62px; }
	.hud .mid b { font-size: 56px; }
	.hud .mid em { font-style: normal; font-weight: 900; font-size: 42px; line-height: 60px; padding: 0 22px; border-radius: 30px; margin-left: 10px; background: var(--cream); color: var(--ink); animation: pop 0.4s cubic-bezier(0.2, 1.6, 0.4, 1); }
	.hurry { animation: beat 0.5s ease-in-out infinite; }
	.ride { position: absolute; left: 240px; top: 268px; width: 600px; height: 30px; border-radius: 15px; border: 4px solid var(--cream); overflow: hidden; }
	.ride i { display: block; height: 100%; background: var(--cream); transform-origin: 0 50%; }
	.banner { top: 340px; animation: say 1.4s ease-out forwards; pointer-events: none; }
	.banner .fat { font-size: 124px; }
	.banner .thin { font-size: 52px; letter-spacing: 0.05em; margin-top: 10px; }
	@keyframes say { 0% { transform: scale(0.6); opacity: 0; } 14% { transform: scale(1.06); opacity: 1; } 24% { transform: none; } 75% { opacity: 1; } 100% { opacity: 0; transform: translateY(-40px); } }

	.band { left: 0; top: 598px; width: 1080px; height: 512px; background: var(--cream); padding-top: 34px; }
	.rate { display: flex; justify-content: center; gap: 16px; height: 74px; }
	.rate svg { width: 74px; fill: var(--accent); animation: pop 0.5s cubic-bezier(0.2, 1.6, 0.4, 1) backwards; }
	.rate svg.off { fill: #e3be92; }
	.stats { display: flex; justify-content: center; gap: 60px; font-size: 32px; font-weight: 700; line-height: 1; margin-top: 16px; }
	.stats b { font-size: 44px; font-weight: 900; margin-right: 12px; }
	.new { position: absolute; right: 50px; top: 40px; font-style: normal; font-size: 34px; font-weight: 700; padding: 10px 28px; border-radius: 30px; background: var(--accent); color: var(--cream); }
</style>
