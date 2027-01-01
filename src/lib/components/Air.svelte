<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { today } from '#lib/days.ts';
	import { messages, type Formats, type Locale } from '#lib/i18n.ts';
	import {
		colourOf,
		LEVELS,
		levelOf,
		LIMITS,
		SCALE,
		SCALE_STEPS,
		scalePosition
	} from '#lib/levels.ts';
	import type { CityAir } from '#lib/server/dashboard.ts';
	import AirCalendar from './AirCalendar.svelte';
	import Spark from './Spark.svelte';

	type Props = { cities: CityAir[]; all: boolean; locale: Locale; f: Formats };
	let { cities, all, locale, f }: Props = $props();

	/** Stations pause now and then; below this the average covers too little of the seasons */
	const NEARLY_A_YEAR = 300;
	const t = $derived(messages[locale]);
	let picked = $state<number | null>(null);
	const city = $derived(cities.find((c) => c.id === picked) ?? cities[0]);

	/** An estimate is never shown without saying so */
	const figure = (value: number, estimated: boolean) => `${estimated ? '~' : ''}${f.number(value)}`;

	const someEstimated = $derived(
		cities.some((c) => c.days.some(({ source }) => source === 'model'))
	);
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

{#snippet current(c: CityAir)}
	<strong>{c.now ? figure(c.now.value, c.now.source !== 'station') : '–'}</strong>
{/snippet}

{#snippet shares(c: CityAir)}
	{#if c.year !== null}
		<dl>
			<div title={t.airYear}>
				<dt>Ø</dt>
				<dd>{figure(c.year, !c.measuredDays)}</dd>
			</div>
			{#if c.over}
				{#each Object.entries(c.over) as [limit, share] (limit)}
					<div title={t.airOver(Number(limit))}>
						<dt>&gt; {limit}</dt>
						<dd>{f.share(share)}</dd>
					</div>
				{/each}
			{/if}
		</dl>
		{#if !c.measuredDays}
			<small class="note">
				{c.satelliteDays ? t.airSatelliteOnly : t.airModelOnly}, {c.noStationFound
					? t.airNoStation
					: t.airUnavailable}
			</small>
		{:else if c.measuredDays < NEARLY_A_YEAR}
			<small class="note">
				{t.airMeasuredDays(c.measuredDays)}{#if c.satelliteDays}, {t.airSatelliteDays(
						c.satelliteDays
					)}{/if}
			</small>
		{/if}
	{/if}
{/snippet}

{#snippet calendar(c: CityAir)}
	{#if c.days.length}
		<AirCalendar
			days={c.days}
			today={c.days.at(-1)?.day ?? today()}
			label={t.airChart(c.name[locale])}
			noData={t.noData}
			satellite={t.airSatellite}
			{f}
		/>
	{:else}
		<p class="fetching">{t.airFetching}</p>
	{/if}
{/snippet}

{#snippet scale()}
	<div class="scale" aria-hidden="true">
		<div style:background={SCALE}></div>
		{#each SCALE_STEPS as step (step)}
			<span style:left="{scalePosition(step)}%">{step}</span>
		{/each}
	</div>
	<p class="source">
		<span>&gt; {LIMITS.join(', > ')}: {t.airShares}</span>
		{#if someEstimated}
			<a href="https://open-meteo.com/en/docs/air-quality-api"><i></i>{t.airEstimated}</a>
		{/if}
	</p>
	<p class="source">{t.airMeasuredBy}</p>
{/snippet}

{#if !city}
	<p class="empty">{t.noCities}</p>
{:else if all}
	<ul>
		{#each cities as c (c.id)}
			<li>
				<div>
					<div class="who">
						<span><b>{c.name[locale]}</b>{@render level(c.now?.value)}</span>
						{@render current(c)}
					</div>
					{@render shares(c)}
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
					<span class="figures">
						{@render current(c)}
						{#if c.year !== null}
							<small title={t.airYear}>Ø {figure(c.year, !c.measuredDays)}</small>
						{/if}
					</span>
				</button>
			{/each}
		</div>
		<div>
			<p class="caption"><b>{city.name[locale]}</b> {t.airDaily}</p>
			{@render calendar(city)}
			<div class="one">{@render shares(city)}</div>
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
	.figures,
	strong {
		font-variant-numeric: tabular-nums;
		text-align: right;
		white-space: nowrap;
	}
	strong {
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
		grid-template-columns: 11.5rem minmax(0, 1fr);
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
	.who {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	dl {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		margin: 0.45rem 0 0;
		font-variant-numeric: tabular-nums;
	}
	dt,
	.note {
		color: var(--muted);
		font-size: 0.75rem;
	}
	dd {
		margin: 0;
		font-size: 0.95rem;
	}
	.note {
		margin-top: 0.25rem;
	}
	.one dl {
		grid-template-columns: repeat(3, 5.5rem);
		margin-top: 0.9rem;
	}
	.one dd {
		font-size: 1.15rem;
		font-weight: 600;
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
	.source i {
		display: inline-block;
		width: 20px;
		height: 10px;
		margin-right: 0.35rem;
		border-radius: 3px;
		background: rgb(147 195 83 / 0.3);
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
		dl {
			grid-template-columns: repeat(3, 5rem);
		}
		.fetching {
			aspect-ratio: 338 / 224;
		}
	}
</style>
