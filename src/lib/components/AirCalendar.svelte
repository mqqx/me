<script lang="ts">
	import { weeksUntil } from '#lib/calendar.ts';
	import type { Formats } from '#lib/i18n.ts';
	import { colourOf } from '#lib/levels.ts';
	import type { AirSource } from '#lib/server/air.ts';
	import Tip, { type TipContent } from './Tip.svelte';

	type Props = {
		days: { day: string; value: number; source: AirSource }[];
		today: string;
		label: string;
		f: Formats;
		noData: string;
		satellite: string;
	};
	let { days, today, label, f, noData, satellite }: Props = $props();

	const CELL = 13;
	const TOP = 16;
	const BOTTOM = TOP + 7 * CELL;
	const byDay = $derived(new Map(days.map((d) => [d.day, d])));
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

	/** The line between two months, with a step where one ends in the middle of a week */
	function borders(part: string[][]) {
		return part
			.flatMap((week, column) => {
				const row = week.findIndex((day) => day.endsWith('-01'));
				if (row < 0 || (row === 0 && column === 0)) return [];
				const x = column * CELL;
				const y = TOP + row * CELL;
				return row === 0 ? `M${x} ${TOP}V${BOTTOM}` : `M${x + CELL} ${TOP}V${y}H${x}V${BOTTOM}`;
			})
			.join('');
	}

	let tip = $state<TipContent | null>(null);
	function pick(event: PointerEvent) {
		const day = (event.target as SVGElement).dataset?.day;
		if (!day) return (tip = null);
		const known = byDay.get(day);
		const value = known && `${known.source === 'station' ? '' : '~'}${f.number(known.value)} µg/m³`;
		tip = {
			x: event.clientX,
			y: event.clientY,
			label: f.date(day),
			value: !value ? noData : known?.source === 'satellite' ? `${value} · ${satellite}` : value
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
			<svg viewBox="0 0 {part.length * CELL} {BOTTOM}" role="img" aria-label={label}>
				{#each months(part) as { month, x } (month)}
					<text {x} y="10">{f.monthShort(month)}</text>
				{/each}
				{#each part as week, column (week[0])}
					{#each week as day, row (day)}
						{@const known = byDay.get(day)}
						<rect
							x={column * CELL}
							y={TOP + row * CELL}
							width={CELL}
							height={CELL}
							fill={known ? colourOf(known.value) : 'var(--none)'}
							class:estimated={known?.source === 'model'}
							data-day={day}
						/>
					{/each}
				{/each}
				<path d={borders(part)} />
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
	.estimated {
		opacity: 0.3;
	}
	rect:hover {
		stroke: var(--text);
		stroke-width: 1.5;
	}
	path {
		fill: none;
		stroke: var(--text);
		stroke-opacity: 0.55;
		pointer-events: none;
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
