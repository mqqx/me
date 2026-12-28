<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { messages, type Locale } from '#lib/i18n.ts';
	import type { CityHit } from '#lib/server/cities.ts';
	import type { CityAir } from '#lib/server/dashboard.ts';
	import { flip } from 'svelte/animate';
	import Icon from './Icon.svelte';

	let { cities, locale }: { cities: CityAir[]; locale: Locale } = $props();
	const t = $derived(messages[locale]);

	/** The order while dragging; the server's again after each save */
	let order = $derived(cities.map((city) => city.id));
	const rows = $derived(
		order.flatMap((id) => {
			const city = cities.find((c) => c.id === id);
			return city ? [{ id, name: city.name[locale] }] : [];
		})
	);

	let failed = $state(false);
	async function save(method: 'POST' | 'PUT' | 'DELETE', body: object) {
		const response = await fetch('/cities', {
			method,
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(body)
		}).catch(() => null);
		failed = !response?.ok;
		await invalidateAll();
		order = cities.map((city) => city.id);
	}

	function move(id: number, to: number) {
		const rest = order.filter((other) => other !== id);
		order = [...rest.slice(0, to), id, ...rest.slice(to)];
	}

	let list = $state<HTMLElement>();
	let dragging = $state<number | null>(null);
	function drag(event: PointerEvent) {
		if (dragging === null || !list) return;
		const { top, height } = list.getBoundingClientRect();
		const row = Math.floor(((event.clientY - top) / height) * order.length);
		const to = Math.min(order.length - 1, Math.max(0, row));
		if (order[to] !== dragging) move(dragging, to);
	}
	function drop() {
		if (dragging === null) return;
		dragging = null;
		if (order.some((id, i) => id !== cities[i]?.id)) save('PUT', { ids: order });
	}
	async function step(event: KeyboardEvent, id: number) {
		const by = { ArrowUp: -1, ArrowDown: 1 }[event.key];
		if (!by) return;
		event.preventDefault();
		const to = order.indexOf(id) + by;
		if (to < 0 || to >= order.length) return;
		const grip = event.currentTarget as HTMLElement;
		move(id, to);
		await save('PUT', { ids: order });
		grip.focus();
	}

	let name = $state('');
	let hits = $state<CityHit[]>([]);
	let problem = $state('');
	let timer: ReturnType<typeof setTimeout> | undefined;
	function type() {
		clearTimeout(timer);
		problem = '';
		if (name.trim().length < 2) return (hits = []);
		timer = setTimeout(search, 300);
	}
	async function search() {
		const asked = name;
		const response = await fetch(`/cities?name=${encodeURIComponent(asked.trim())}`).catch(
			() => null
		);
		const found: CityHit[] | null = response?.ok ? await response.json() : null;
		// Typed on meanwhile: a later search answers for what stands there now
		if (asked !== name) return;
		hits = found ?? [];
		problem = !found ? t.searchDown : found.length ? '' : t.noCityFound;
	}
	async function add(id: number) {
		await save('POST', { id });
		if (failed) return;
		name = '';
		hits = [];
	}
</script>

<svelte:window onpointermove={drag} onpointerup={drop} onpointercancel={drop} />

<div class="editor">
	<ul bind:this={list}>
		{#each rows as { id, name } (id)}
			<li class={{ dragged: id === dragging }} animate:flip={{ duration: 120 }}>
				<button
					class="tool grip"
					title={t.moveCity(name)}
					aria-label={t.moveCity(name)}
					onpointerdown={(event) => event.button === 0 && (dragging = id)}
					onkeydown={(event) => step(event, id)}
				>
					<Icon name="grip" />
				</button>
				<b>{name}</b>
				<button
					class="tool"
					title={t.removeCity(name)}
					aria-label={t.removeCity(name)}
					onclick={() => save('DELETE', { id })}
				>
					<Icon name="close" />
				</button>
			</li>
		{/each}
	</ul>
	<p class="problem" role="alert">{failed ? t.notSaved : ''}</p>
	<label for="city">{t.addCity}</label>
	<input
		id="city"
		autocomplete="off"
		placeholder={t.cityName}
		bind:value={name}
		oninput={type}
		aria-invalid={problem !== ''}
		aria-describedby="city-problem"
	/>
	<p class="problem" id="city-problem" role="status">{problem}</p>
	{#if hits.length}
		<ul class="hits">
			{#each hits as hit (hit.id)}
				{@const listed = order.includes(hit.id)}
				<li>
					<button disabled={listed} onclick={() => add(hit.id)}>
						{hit.name} <small>{listed ? t.cityListed : hit.region}</small>
					</button>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.editor {
		max-width: 30rem;
	}
	ul,
	p {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	ul:first-child li {
		display: grid;
		grid-template-columns: 36px 1fr 36px;
		align-items: center;
		gap: 0.4rem;
		height: 44px;
		background: var(--surface);
	}
	li + li {
		border-top: 1px solid var(--line);
	}
	.dragged {
		position: relative;
		z-index: 1;
		border-radius: 8px;
		background: var(--accent-soft) !important;
	}
	.tool {
		display: grid;
		place-items: center;
		width: 36px;
		height: 36px;
		border-radius: 8px;
		color: var(--muted);
	}
	.tool:hover {
		background: var(--accent-soft);
		color: var(--text);
	}
	.grip {
		cursor: grab;
		touch-action: none;
	}
	label {
		display: block;
		margin-bottom: 0.3rem;
		color: var(--muted);
		font-size: 0.85rem;
	}
	input {
		width: 100%;
		padding: 0.55rem 0.7rem;
		border: 1px solid var(--line);
		border-radius: 8px;
		background: var(--bg);
		color: inherit;
		/* 16px, or an iPhone zooms in on focus */
		font: inherit;
		font-size: 16px;
	}
	input[aria-invalid='true'] {
		border-color: var(--down);
	}
	.problem {
		min-height: 1.5rem;
		color: var(--down);
		font-size: 0.85rem;
	}
	.hits {
		overflow: hidden;
		border: 1px solid var(--line);
		border-radius: 8px;
	}
	.hits button {
		width: 100%;
		padding: 0.55rem 0.7rem;
		text-align: left;
	}
	.hits button:hover:enabled {
		background: var(--accent-soft);
	}
	.hits button:disabled {
		color: var(--muted);
		cursor: default;
	}
	small {
		margin-left: 0.3rem;
		color: var(--muted);
		font-size: 0.85rem;
	}
</style>
