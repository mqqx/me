<script lang="ts">
	import { weeksUntil } from '#lib/calendar.ts';
	import type { Formats } from '#lib/i18n.ts';
	import { levelOf } from '#lib/levels.ts';
	import Tip, { type TipContent } from './Tip.svelte';

	type Props = {
		days: { day: string; value: number }[];
		today: string;
		label: string;
		f: Formats;
		noData: string;
	};
	let { days, today, label, f, noData }: Props = $props();

	const CELL = 13;
	const TOP = 16;
	const byDay = $derived(new Map(days.map((d) => [d.day, d.value])));
	const weeks = $derived(weeksUntil(today, 53));
	/** A phone is too narrow for the year in one row, so it gets two halves */
	const layouts = $derived([
		{ name: 'wide', parts: [weeks] },
		{ name: 'narrow', parts: [weeks.slice(1, 27), weeks.slice(27)] }
	]);

	function months(part: string[][]) {
		return part.flatMap((week, i) => {
			const month = week[0].slice(0, 7);
			const isNew = i === 0 ? Number(week[0].slice(8)) < 15 : part[i - 1][0].slice(0, 7) !== month;
			return isNew && i < part.length - 2 ? [{ month, x: i * CELL }] : [];
		});
	}

	let tip = $state<TipContent | null>(null);
	function pick(event: PointerEvent) {
		const day = (event.target as SVGElement).dataset?.day;
		if (!day) return (tip = null);
		const value = byDay.get(day);
		tip = {
			x: event.clientX,
			y: event.clientY,
			label: f.date(day),
			value: value === undefined ? noData : `${f.number(value)} µg/m³`
		};
	}
</script>

{#each layouts as layout (layout.name)}
	<div
		class={layout.name}
		onpointermove={pick}
		onpointerleave={() => (tip = null)}
		role="presentation"
	>
		{#each layout.parts as part, i (i)}
			<svg
				viewBox="0 0 {part.length * CELL - 2} {TOP + 7 * CELL - 2}"
				role="img"
				aria-label={label}
			>
				{#each months(part) as { month, x } (month)}
					<text {x} y="10">{f.monthShort(month)}</text>
				{/each}
				{#each part as week, column (week[0])}
					{#each week as day, row (day)}
						{@const value = byDay.get(day)}
						<rect
							x={column * CELL}
							y={TOP + row * CELL}
							width="11"
							height="11"
							rx="2.5"
							fill={value === undefined ? 'var(--none)' : `var(--pm${levelOf(value)})`}
							data-day={day}
						/>
					{/each}
				{/each}
			</svg>
		{/each}
	</div>
{/each}
<Tip {tip} />

<style>
	svg {
		display: block;
		width: 100%;
		height: auto;
	}
	svg + svg {
		margin-top: 0.6rem;
	}
	text {
		fill: var(--muted);
		font-size: 11px;
	}
	rect:hover {
		stroke: var(--text);
		stroke-width: 1.5;
	}
	.narrow {
		display: none;
	}
	@media (max-width: 760px) {
		.wide {
			display: none;
		}
		.narrow {
			display: block;
		}
	}
</style>
