<script lang="ts">
	let { values, width, height }: { values: number[]; width: number; height: number } = $props();
	const PAD = 3;
	const points = $derived.by(() => {
		const min = Math.min(...values);
		const span = Math.max(...values) - min || 1;
		return values.map((value, i) => [
			PAD + (i / Math.max(1, values.length - 1)) * (width - 2 * PAD),
			height - PAD - ((value - min) / span) * (height - 2 * PAD)
		]);
	});
	const last = $derived(points.at(-1));
</script>

<svg {width} {height} aria-hidden="true">
	{#if last && points.length > 1}
		<polyline points={points.map((p) => p.map((n) => n.toFixed(1)).join()).join(' ')} />
		<circle cx={last[0]} cy={last[1]} r="2.5" />
	{/if}
</svg>

<style>
	svg {
		display: block;
	}
	polyline {
		fill: none;
		stroke: var(--muted);
		stroke-width: 1.5;
		stroke-linejoin: round;
	}
	circle {
		fill: var(--series);
	}
</style>
