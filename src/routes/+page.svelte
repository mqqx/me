<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import Air from '#lib/components/Air.svelte';
	import CityEditor from '#lib/components/CityEditor.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import Spark from '#lib/components/Spark.svelte';
	import WorthChart from '#lib/components/WorthChart.svelte';
	import { formats, messages } from '#lib/i18n.ts';
	import type { Todo } from '#lib/server/dashboard.ts';
	import type { Snippet } from 'svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const APPS = ['Wealth', 'Office', 'Rent', 'Future', 'Travel'];
	const link = (app: string, path = '/') => `https://${app.toLowerCase()}.hmmr.dev${path}`;

	const t = $derived(messages[data.locale]);
	const f = $derived(formats(data.locale));
	const euro = (value: number) => (data.hidden ? '••••• €' : f.euro(value));
	/** Judged on what is shown, one decimal of a percent, so 0,0 % takes no colour */
	const direction = (ratio: number) => ['down', '', 'up'][Math.sign(Math.round(ratio * 1000)) + 1];

	const worth = $derived(data.worth.at(-1)?.netWorth);
	const changes = $derived(
		[
			{ label: t.days30, then: data.worth.at(-31)?.netWorth },
			{ label: t.year1, then: data.worth.at(-366)?.netWorth }
		].flatMap(({ label, then }) =>
			worth !== undefined && then
				? [{ label, by: worth - then, ratio: (worth - then) / Math.abs(then) }]
				: []
		)
	);

	let editingCities = $state(false);

	function todo(item: Todo) {
		switch (item.kind) {
			case 'invoice':
				return {
					text: t.overdue(item.number, item.days),
					amount: item.amount,
					href: link('office', `/invoices/${item.id}`)
				};
			case 'rent-missing':
				return {
					text: t.rentMissing(f.month(item.month)),
					amount: item.amount,
					href: link('rent')
				};
			case 'rent-short':
				return { text: t.rentShort(f.month(item.month)), amount: item.amount, href: link('rent') };
			case 'review':
				return { text: t.review(item.count), amount: null, href: link('rent') };
		}
	}

	const remember = (name: string, value: string) =>
		(document.cookie = `${name}=${value}; path=/; max-age=31536000; samesite=lax`);
	function toggleAmounts() {
		remember('hidden', data.hidden ? '0' : '1');
		invalidateAll();
	}
	function toggleAllCities() {
		remember('all-cities', data.allCities ? '0' : '1');
		invalidateAll();
	}
	function switchLanguage() {
		remember('locale', data.locale === 'de' ? 'en' : 'de');
		// Loaded anew, not only its data: the language also stands on <html>
		location.reload();
	}
	/** Coming back to a tab left open shows today's figures */
	function refresh() {
		if (document.visibilityState === 'visible') invalidateAll();
	}
</script>

<svelte:document onvisibilitychange={refresh} />

{#snippet head(
	title: string,
	href: string | null,
	staleSince: number | null,
	unit = '',
	tools?: Snippet
)}
	<div class="head">
		<h2>
			{#if href}<a {href}>{title}<Icon name="go" size={16} /></a>{:else}{title}{/if}
			{#if unit}<small>{unit}</small>{/if}
		</h2>
		{#if staleSince}
			<span class="stale" title={t.staleHint}>
				<Icon name="clock" size={14} />{f.ago(data.now - staleSince)}
			</span>
		{/if}
		{@render tools?.()}
	</div>
{/snippet}

{#snippet airTools()}
	{#if !editingCities}
		{@const label = data.allCities ? t.oneCity : t.allCities}
		<button class="tool" title={label} aria-label={label} onclick={toggleAllCities}>
			<Icon name={data.allCities ? 'one' : 'all'} />
		</button>
	{/if}
	{@const label = editingCities ? t.doneEditing : t.editCities}
	<button
		class="tool"
		title={label}
		aria-label={label}
		onclick={() => (editingCities = !editingCities)}
	>
		<Icon name={editingCities ? 'check' : 'pen'} />
	</button>
{/snippet}

{#snippet stat(label: string, value: string, sub: string)}
	<div>
		<small>{label}</small>
		<strong>{value}</strong>
		<small>{sub}</small>
	</div>
{/snippet}

{#snippet rate(value: number | null)}
	<td class="num {value === null ? '' : direction(value)}">
		{value === null ? '–' : f.change(value)}
	</td>
{/snippet}

<header>
	<h1>{t.title}</h1>
	<nav>
		{#each APPS as app (app)}<a href={link(app)}>{app}</a>{/each}
	</nav>
	<button
		class="tool"
		lang={data.locale === 'de' ? 'en' : 'de'}
		title={t.switchLanguage}
		onclick={switchLanguage}
	>
		{t.otherLanguage}
	</button>
	<button
		class="tool"
		title={data.hidden ? t.showAmounts : t.hideAmounts}
		aria-label={data.hidden ? t.showAmounts : t.hideAmounts}
		onclick={toggleAmounts}
	>
		<Icon name={data.hidden ? 'eyeOff' : 'eye'} />
	</button>
</header>

<main>
	{#if data.todos?.length}
		<ul class="todos">
			{#each data.todos.map(todo) as item (item.text)}
				<li>
					<a href={item.href}>
						<Icon name="warn" />
						<b>{item.text}</b>
						<span class="num">{item.amount === null ? '' : euro(item.amount)}</span>
						<Icon name="go" size={16} />
					</a>
				</li>
			{/each}
		</ul>
	{:else if data.todos}
		<p class="nothing"><Icon name="check" />{t.nothingToDo}</p>
	{/if}

	<section class="card worth">
		{@render head(t.netWorth, link('wealth'), data.stale.wealth)}
		{#if worth === undefined}
			<p class="empty">{t.noData}</p>
		{:else}
			<p class="big">{euro(worth)}</p>
			<div class="changes">
				{#each changes as change (change.label)}
					<div>
						<small>{change.label}</small>
						<span class={direction(change.ratio)}>
							{data.hidden ? '' : `${f.euroChange(change.by)} · `}{f.change(change.ratio)}
						</span>
					</div>
				{/each}
			</div>
			{#if data.worth.length > 1}
				<WorthChart days={data.worth} hidden={data.hidden} label={t.netWorthChart} {f} />
			{/if}
		{/if}
	</section>

	<section class="card half">
		{@render head('Office', link('office'), data.stale.office)}
		{#if data.office}
			{@const { unpaid, unbilled, month } = data.office}
			<div class="stats">
				{@render stat(t.unpaid, euro(unpaid.amount), t.invoices(unpaid.invoices))}
				{@render stat(t.unbilled, euro(unbilled.amount), `${f.hours(unbilled.hours)} h`)}
				{@render stat(
					f.month(month.month),
					`${f.hours(month.hours)} h`,
					t.perDay(f.hours(month.perDay))
				)}
			</div>
		{:else}
			<p class="empty">{t.noData}</p>
		{/if}
	</section>

	<section class="card half">
		{@render head('Rent', link('rent'), data.stale.rent)}
		{#if data.rent}
			{@const { rent, month, year, leftOver } = data.rent}
			<div class="stats two">
				{@render stat(
					t.rentOf(f.month(month)),
					rent ? euro(rent.amount) : '–',
					rent ? t.arrived(f.dayMonth(rent.arrivedOn)) : t.expected(f.dayMonth(`${month}-15`))
				)}
				{@render stat(t.leftOver(year), euro(leftOver), t.leftOverHint)}
			</div>
		{:else}
			<p class="empty">{t.noData}</p>
		{/if}
	</section>

	<section class="card full">
		{@render head(t.air, null, data.stale.air, t.airUnit, airTools)}
		{#if editingCities}
			<CityEditor cities={data.air} locale={data.locale} />
		{:else}
			<Air cities={data.air} all={data.allCities} locale={data.locale} {f} />
		{/if}
	</section>

	<section class="card full">
		{@render head(t.prices, null, data.stale.prices)}
		<table>
			<thead>
				<tr>
					<th></th>
					<th class="num">{t.now}</th>
					<th class="num">{t.day1}</th>
					<th class="num">{t.year1}</th>
					<th class="line"></th>
				</tr>
			</thead>
			<tbody>
				{#each data.prices as { symbol, label, name, unit, digits, price } (symbol)}
					<tr>
						<td title={name}>{label}</td>
						<td class="num">{price ? `${f.number(price.now, digits)} ${unit}` : '–'}</td>
						{@render rate(price?.day ?? null)}
						{@render rate(price?.year ?? null)}
						<td class="line"><Spark values={price?.line ?? []} width={130} height={26} /></td>
					</tr>
				{/each}
			</tbody>
		</table>
	</section>
</main>

<footer>{__APP_VERSION__ === 'dev' ? 'dev' : `v${__APP_VERSION__}`}</footer>

<style>
	h1,
	h2,
	p,
	ul {
		margin: 0;
		padding: 0;
	}
	h1 {
		font-size: 1rem;
	}
	h2 {
		font-size: 0.95rem;
		font-weight: 600;
	}
	ul {
		list-style: none;
	}
	small {
		display: block;
		color: var(--muted);
		font-size: 0.85rem;
		font-weight: 400;
	}
	header {
		display: flex;
		align-items: center;
		gap: 1.25rem;
		padding: 0.6rem clamp(1rem, 3vw, 2.5rem);
		border-bottom: 1px solid var(--line);
		background: var(--surface);
	}
	nav {
		display: flex;
		flex: 1;
		gap: 1rem;
		overflow-x: auto;
		scrollbar-width: none;
		color: var(--muted);
	}
	nav a:hover {
		color: var(--text);
	}
	.tool {
		display: grid;
		place-items: center;
		flex: none;
		width: 36px;
		height: 36px;
		border-radius: 8px;
		color: var(--muted);
		font-size: 0.85rem;
	}
	header .tool + .tool {
		margin-left: -1rem;
	}
	.tool:hover {
		background: var(--accent-soft);
		color: var(--text);
	}
	main {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 1rem;
		max-width: 72rem;
		margin: 0 auto;
		padding: 1.25rem clamp(1rem, 3vw, 2.5rem) 1.5rem;
	}
	.card {
		min-width: 0;
		padding: 1rem;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: var(--surface);
	}
	.full,
	.todos,
	.nothing {
		grid-column: 1 / -1;
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		min-height: 22px;
		margin-bottom: 0.6rem;
	}
	.head h2 {
		flex: 1;
	}
	.head .stale {
		margin-right: 0.4rem;
	}
	.head .tool {
		margin: -7px 0;
	}
	.head h2,
	.head a {
		display: flex;
		align-items: center;
		gap: 0.3rem;
	}
	.head a:hover {
		color: var(--accent);
	}
	.stale {
		display: flex;
		align-items: center;
		gap: 0.3rem;
		color: var(--muted);
		font-size: 0.8rem;
	}
	.empty {
		padding: 1rem 0;
		color: var(--muted);
	}
	.todos {
		overflow: hidden;
		border-radius: 10px;
		background: var(--warn-bg);
		color: var(--warn);
	}
	.todos li + li {
		border-top: 1px solid var(--bg);
	}
	.todos a {
		display: grid;
		grid-template-columns: 18px 1fr auto 16px;
		align-items: center;
		gap: 0.7rem;
		padding: 0.65rem 1rem;
	}
	.todos b,
	.todos span {
		color: var(--text);
	}
	.todos a:hover b {
		text-decoration: underline;
	}
	.nothing {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		color: var(--muted);
	}
	.worth {
		display: flex;
		flex-direction: column;
		grid-row: span 2;
	}
	.big {
		font-size: 3rem;
		font-weight: 600;
		line-height: 1.1;
		letter-spacing: -0.02em;
	}
	.changes {
		display: flex;
		gap: 1.75rem;
		margin: 0.5rem 0 1rem;
	}
	.up {
		color: var(--up);
	}
	.down {
		color: var(--down);
	}
	.stats {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 1rem;
	}
	.stats strong {
		display: block;
		font-size: 1.4rem;
		font-weight: 600;
		line-height: 1.3;
		white-space: nowrap;
	}
	table {
		width: 100%;
		border-collapse: collapse;
	}
	th,
	td {
		padding: 0.45rem 0.5rem;
		text-align: left;
	}
	th {
		color: var(--muted);
		font-size: 0.8rem;
		font-weight: 500;
	}
	tr > :first-child {
		padding-left: 0;
	}
	tr > :last-child {
		padding-right: 0;
	}
	tbody tr {
		border-top: 1px solid var(--line);
	}
	.num {
		font-variant-numeric: tabular-nums;
		text-align: right;
		white-space: nowrap;
	}
	.line {
		width: 150px;
	}
	.line :global(svg) {
		margin-left: auto;
	}
	footer {
		max-width: 72rem;
		margin: 0 auto;
		padding: 0 clamp(1rem, 3vw, 2.5rem) 0.75rem;
		color: var(--muted);
		font-size: 11px;
		text-align: right;
	}
	@media (max-width: 760px) {
		header {
			gap: 0.7rem;
		}
		nav {
			gap: 0.7rem;
			font-size: 0.85rem;
		}
		header .tool + .tool {
			margin-left: -0.7rem;
		}
		main {
			grid-template-columns: minmax(0, 1fr);
		}
		.big {
			font-size: 2.5rem;
		}
		.stats {
			gap: 0.6rem;
		}
		.stats.two {
			grid-template-columns: 1fr 1fr;
		}
		.stats strong {
			font-size: 1.15rem;
		}
		.line {
			display: none;
		}
		tr > :nth-child(4) {
			padding-right: 0;
		}
	}
</style>
