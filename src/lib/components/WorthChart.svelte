<script lang="ts">
	import type { Formats } from '#lib/i18n.ts';
	import { ticks } from '#lib/scale.ts';
	import Tip, { type TipContent } from './Tip.svelte';

	type Props = {
		days: { day: string; netWorth: number }[];
		hidden: boolean;
		label: string;
		f: Formats;
	};
	let { days, hidden, label, f }: Props = $props();

	const values = $derived(days.map((d) => d.netWorth));
	const steps = $derived(ticks(Math.min(...values), Math.max(...values)));
	const x = (i: number) => (i / (days.length - 1)) * 100;
	const y = (value: number) =>
		((steps[steps.length - 1] - value) / (steps[steps.length - 1] - steps[0])) * 100;
	const line = $derived(values.map((v, i) => `${x(i).toFixed(2)} ${y(v).toFixed(2)}`).join('L'));
	const step = (value: number) =>
		steps.at(-1)! >= 10_000 ? `${f.number(value / 1000, value % 1000 ? 1 : 0)}k €` : f.euro(value);
	/** The first of each quarter, or of each month while the history is short */
	const months = $derived(
		days
			.map((d, i) => ({ day: d.day, at: x(i) }))
			.filter(({ day, at }) => {
				if (!day.endsWith('-01') || at < 3 || at > 97) return false;
				return days.length < 150 || Number(day.slice(5, 7)) % 3 === 1;
			})
	);

	let picked = $state<number | null>(null);
	let tip = $state<TipContent | null>(null);
	const shown = $derived(picked ?? days.length - 1);

	function pick(event: PointerEvent & { currentTarget: HTMLElement }) {
		const box = event.currentTarget.getBoundingClientRect();
		const part = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
		picked = Math.round(part * (days.length - 1));
		const { day, netWorth } = days[picked];
		tip = {
			x: event.clientX,
			y: event.clientY,
			label: f.date(day),
			value: hidden ? '••••• €' : f.euro(netWorth)
		};
	}
	function leave() {
		picked = null;
		tip = null;
	}
</script>

<div class="chart">
	{#if !hidden}
		<div class="steps">
			{#each steps as value (value)}<span style:top="{y(value)}%">{step(value)}</span>{/each}
		</div>
	{/if}
	<div class="plot" role="img" aria-label={label} onpointermove={pick} onpointerleave={leave}>
		{#each steps as value (value)}<i class="grid" style:top="{y(value)}%"></i>{/each}
		<svg viewBox="0 0 100 100" preserveAspectRatio="none">
			<path class="area" d="M{line}L100 100L0 100Z" />
			<path class="line" d="M{line}" />
		</svg>
		{#if picked !== null}<i class="cross" style:left="{x(picked)}%"></i>{/if}
		<i class="dot" style:left="{x(shown)}%" style:top="{y(values[shown])}%"></i>
		{#each months as month (month.day)}
			<span class="month" style:left="{month.at}%">{f.monthShort(month.day)}</span>
		{/each}
	</div>
</div>
<Tip {tip} />

<style>
	.chart {
		flex: 1;
		display: flex;
		min-height: 160px;
		padding: 0.4rem 5px 1.4rem 0;
		color: var(--muted);
		font-size: 11px;
	}
	.steps {
		position: relative;
		width: 3.4rem;
	}
	.steps span {
		position: absolute;
		transform: translateY(-50%);
		white-space: nowrap;
	}
	.plot {
		position: relative;
		flex: 1;
		touch-action: pan-y;
	}
	svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		overflow: visible;
	}
	.area {
		fill: var(--series);
		opacity: 0.1;
	}
	.line {
		fill: none;
		stroke: var(--series);
		stroke-width: 2;
		stroke-linejoin: round;
		vector-effect: non-scaling-stroke;
	}
	i {
		position: absolute;
	}
	.grid {
		left: 0;
		right: 0;
		border-top: 1px solid var(--line);
	}
	.cross {
		top: 0;
		bottom: 0;
		border-left: 1px solid var(--muted);
	}
	.dot {
		width: 11px;
		height: 11px;
		margin: -5.5px;
		border: 2px solid var(--surface);
		border-radius: 50%;
		background: var(--series);
	}
	.month {
		position: absolute;
		top: calc(100% + 5px);
		transform: translateX(-50%);
	}
</style>
