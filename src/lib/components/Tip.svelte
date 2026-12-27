<script lang="ts" module>
	export type TipContent = { x: number; y: number; label: string; value: string };
</script>

<script lang="ts">
	let { tip }: { tip: TipContent | null } = $props();
	let width = $state(0);
	let page = $state(0);
	const half = $derived(width / 2 + 6);
</script>

<svelte:window bind:innerWidth={page} />

{#if tip}
	<div
		bind:offsetWidth={width}
		style:left="{Math.min(page - half, Math.max(half, tip.x))}px"
		style:top="{tip.y}px"
	>
		{tip.label} · <b>{tip.value}</b>
	</div>
{/if}

<style>
	div {
		position: fixed;
		z-index: 9;
		pointer-events: none;
		transform: translate(-50%, -140%);
		padding: 0.25rem 0.55rem;
		border-radius: 6px;
		background: var(--text);
		color: var(--bg);
		font-size: 0.8rem;
		white-space: nowrap;
	}
</style>
