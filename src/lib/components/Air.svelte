<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { today } from '#lib/days.ts';
	import { messages, type Formats, type Locale } from '#lib/i18n.ts';
	import { colourOf, LEVELS, levelOf, SCALE, scalePosition } from '#lib/levels.ts';
	import type { CityAir } from '#lib/server/dashboard.ts';
	import AirCalendar from './AirCalendar.svelte';
	import Spark from './Spark.svelte';

	type Props = { cities: CityAir[]; all: boolean; locale: Locale; f: Formats };
	let { cities, all, locale, f }: Props = $props();

	const t = $derived(messages[locale]);
	let picked = $state<number | null>(null);
	const city = $derived(cities.find((c) => c.id === picked) ?? cities[0]);

	const waiting = $derived(cities.some((c) => !c.days.length));
	$effect(() => {
		if (!waiting) return;
		const timer = setInterval(invalidateAll, 3000);
		return () => clearInterval(timer);
	});
</script>

{#snippet level(value: number | undefined)}
	{#if value !== undefined}
		<small class="level">
			<i style:background={colourOf(value)}></i>{t.levels[LEVELS[levelOf(value)].key]}
		</small>
	{/if}
{/snippet}

{#snippet figures(c: CityAir)}
	<span class="figures">
		<strong>{c.now ? f.number(c.now.value) : '–'}</strong>
		{#if c.year !== null}<small title={t.airYear}>Ø {f.number(c.year)}</small>{/if}
	</span>
{/snippet}

{#snippet calendar(c: CityAir)}
	{#if c.days.length}
		<AirCalendar
			days={c.days}
			today={c.days.at(-1)?.day ?? today()}
			label={t.airChart(c.name[locale])}
			noData={t.noData}
			{f}
		/>
	{:else}
		<p class="fetching">{t.airFetching}</p>
	{/if}
{/snippet}

{#snippet scale()}
	<div class="scale" aria-hidden="true">
		<div style:background={SCALE}></div>
		{#each LEVELS as { from } (from)}
			<span style:left="{scalePosition(from)}%">{from}</span>
		{/each}
	</div>
	<p class="source">
		<span>Ø {t.airYear}</span>
		<a href="https://open-meteo.com/en/docs/air-quality-api">{t.airSource}</a>
	</p>
{/snippet}

{#if !city}
	<p class="empty">{t.noCities}</p>
{:else if all}
	<ul>
		{#each cities as c (c.id)}
			<li>
				<div class="who">
					<span><b>{c.name[locale]}</b>{@render level(c.now?.value)}</span>
					{@render figures(c)}
				</div>
				<div>{@render calendar(c)}</div>
			</li>
		{/each}
	</ul>
	{@render scale()}
{:else}
	<div class="air">
		<div>
			{#each cities as c (c.id)}
				<button class="place" aria-pressed={c === city} onclick={() => (picked = c.id)}>
					<span><b>{c.name[locale]}</b>{@render level(c.now?.value)}</span>
					<Spark values={c.lastDay} width={80} height={30} />
					{@render figures(c)}
				</button>
			{/each}
		</div>
		<div>
			<p class="caption"><b>{city.name[locale]}</b> {t.airDaily}</p>
			{@render calendar(city)}
			{@render scale()}
		</div>
	</div>
{/if}

<style>
	p,
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	b,
	small {
		display: block;
	}
	small {
		color: var(--muted);
		font-size: 0.85rem;
	}
	.empty {
		padding: 1rem 0;
		color: var(--muted);
	}
	.air {
		display: grid;
		grid-template-columns: minmax(0, 21rem) minmax(0, 1fr);
		gap: 1.5rem;
	}
	.place {
		display: grid;
		grid-template-columns: 1fr 80px 3.4rem;
		align-items: center;
		gap: 0.8rem;
		width: 100%;
		padding: 0.5rem 0.7rem;
		border-radius: 8px;
		text-align: left;
	}
	.place:hover,
	.place[aria-pressed='true'] {
		background: var(--accent-soft);
	}
	.figures {
		font-variant-numeric: tabular-nums;
		text-align: right;
		white-space: nowrap;
	}
	.figures strong {
		display: block;
		font-size: 1.4rem;
		font-weight: 600;
		line-height: 1.2;
	}
	.level {
		display: flex;
		align-items: center;
		gap: 0.4rem;
	}
	.level i {
		flex: none;
		width: 10px;
		height: 10px;
		border-radius: 3px;
	}
	li {
		display: grid;
		grid-template-columns: 9.5rem minmax(0, 1fr);
		align-items: center;
		gap: 1.25rem;
		padding: 0.8rem 0;
	}
	li:first-child {
		padding-top: 0;
	}
	li + li {
		border-top: 1px solid var(--line);
	}
	li .figures {
		display: flex;
		align-items: baseline;
		gap: 0.6rem;
	}
	.caption {
		margin-bottom: 0.5rem;
		color: var(--muted);
		font-size: 0.85rem;
	}
	.caption b {
		display: inline;
		color: var(--text);
	}
	/* As tall as the calendar that takes its place */
	.fetching {
		display: grid;
		place-items: center;
		aspect-ratio: 689 / 107;
		border-radius: 8px;
		background: var(--none);
		color: var(--muted);
		font-size: 0.85rem;
	}
	.scale {
		position: relative;
		max-width: 26rem;
		height: 1.9rem;
		margin-top: 0.8rem;
		color: var(--muted);
		font-size: 0.75rem;
	}
	.scale div {
		height: 10px;
		border-radius: 5px;
	}
	.scale span {
		position: absolute;
		top: 13px;
		transform: translateX(-50%);
	}
	.scale span:first-of-type {
		transform: none;
	}
	.source {
		display: flex;
		flex-wrap: wrap;
		gap: 0.1rem 1.2rem;
		margin-top: 0.2rem;
		color: var(--muted);
		font-size: 0.75rem;
	}
	.source a {
		color: inherit;
	}
	.source a:hover {
		text-decoration: underline;
	}
	@media (max-width: 760px) {
		.air {
			grid-template-columns: minmax(0, 1fr);
			gap: 1rem;
		}
		li {
			grid-template-columns: minmax(0, 1fr);
			gap: 0.5rem;
		}
		.who {
			display: flex;
			align-items: center;
			justify-content: space-between;
		}
		li .figures {
			display: block;
		}
		.fetching {
			aspect-ratio: 338 / 224;
		}
	}
</style>
