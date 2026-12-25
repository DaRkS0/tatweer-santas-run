<script lang="ts">
	import { untrack } from 'svelte';
	import { DEFAULTS, LIMITS, normSettings, type Settings } from './engine.ts';

	let { settings, plays, onsave, onresetplays, onclose }: { settings: Settings; plays: number; onsave: (s: Settings) => void; onresetplays: () => void; onclose: () => void } = $props();

	let authed = $state(false);
	let pw = $state('');
	let msg = $state('');
	let draft = $state(untrack(() => ({ ...settings })));

	function login(e: Event) {
		e.preventDefault();
		authed = pw === __ADMIN_PASSWORD__;
		msg = authed ? '' : 'Wrong password';
		pw = '';
	}
	function save() {
		draft = normSettings(draft);
		onsave({ ...draft });
		msg = 'Saved. Applies from the next game.';
	}
	const fields: [Exclude<keyof Settings, 'hit' | 'best'>, string, number][] = [
		['timer', 'Game time (s)', 1],
		['startSpeed', 'Start speed (px/s)', 10],
		['ramp', 'Speed ramp (px/s every second)', 1],
		['gap', 'Obstacle spacing (avg s, lower = more)', 0.1],
		['dtWindow', 'Double-tap window (ms)', 10],
		['idle', 'Idle → attract (s)', 1],
		['how', 'How-to screen (s, 0 = skip)', 1],
		['volume', 'Volume (0–1)', 0.05]
	];
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="absolute inset-0 z-50 grid place-items-center bg-black/80 text-white" onpointerdown={(e) => e.stopPropagation()}>
	<div class="w-[860px] rounded-[40px] bg-[#3c0a10] p-14 text-3xl shadow-2xl">
		<div class="mb-10 flex items-center justify-between">
			<h2 class="text-5xl font-extrabold">Admin</h2>
			<button class="btn bg-white/15" onclick={onclose}>Close</button>
		</div>
		{#if !authed}
			<form onsubmit={login} class="space-y-8">
				<input class="w-full rounded-2xl bg-white/10 p-6 text-center text-5xl tracking-[.3em]" type="password" bind:value={pw} placeholder="Password" autocomplete="off" />
				<div class="grid grid-cols-3 gap-4">
					{#each ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'OK'] as k (k)}
						<button type={k === 'OK' ? 'submit' : 'button'} class="btn bg-white/10 py-8 text-5xl" onclick={() => (k === '⌫' ? (pw = pw.slice(0, -1)) : k !== 'OK' && (pw += k))}>{k}</button>
					{/each}
				</div>
			</form>
		{:else}
			<div class="space-y-6">
				{#each fields as [k, label, stepv] (k)}
					<label class="flex items-center justify-between gap-6">
						<span>{label}</span>
						<input class="w-56 rounded-xl bg-white/10 p-4 text-right" type="number" min={LIMITS[k][0]} max={LIMITS[k][1]} step={stepv} bind:value={draft[k]} />
					</label>
				{/each}
				<label class="flex items-center justify-between gap-6">
					<span>On hitting an obstacle</span>
					<select class="rounded-xl bg-white/10 p-4" bind:value={draft.hit}>
						<option value="stumble">Stumble + continue (−50)</option>
						<option value="gameover">Game over</option>
					</select>
				</label>
				<label class="flex items-center justify-between gap-6">
					<span>Show "score to beat" on the start screen<br /><small class="opacity-70">Kept until the app restarts, never stored</small></span>
					<input type="checkbox" class="h-12 w-12" bind:checked={draft.best} />
				</label>
				<div class="flex items-center justify-between border-t border-white/20 pt-6">
					<span>Games played: <b data-testid="plays">{plays}</b></span>
					<button class="btn bg-white/10" onclick={onresetplays}>Reset count</button>
				</div>
				<div class="flex flex-wrap gap-4 pt-4">
					<button class="btn bg-[#FAE2B5] text-[#691311]" onclick={save}>Save</button>
					<button class="btn bg-white/10" onclick={() => (draft = { ...DEFAULTS })}>Defaults</button>
					<button class="btn bg-white/10" onclick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())}>Fullscreen</button>
				</div>
			</div>
		{/if}
		{#if msg}<p class="mt-8 text-center text-[#FAE2B5]">{msg}</p>{/if}
	</div>
</div>

<style>
	.btn {
		border-radius: 1rem;
		padding: 1rem 2rem;
		font-weight: 700;
	}
	.btn:active {
		transform: scale(0.96);
	}
</style>
