<script lang="ts" module>
	const PATHS = {
		warn: 'M12 4 2.8 20h18.4zM12 10v4M12 17v.01',
		check: 'M4 12.5 9.5 18 20 6.5',
		go: 'M9 5l7 7-7 7',
		clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
		eye: 'M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12zM12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6',
		eyeOff:
			'M3 3l18 18M10 5.7A10 10 0 0 1 12 5.5c6.400 0 10 6.500 10 6.500a17 17 0 0 1-3 3.700M6.300 7.600A17 17 0 0 0 2 12s3.600 6.500 10 6.500a10 10 0 0 0 4.500-1M10 10a2.800 2.800 0 0 0 4 4'
	};
	export type IconName = keyof typeof PATHS;
</script>

<script lang="ts">
	let { name, size = 18 }: { name: IconName; size?: number } = $props();
</script>

<svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
	<path d={PATHS[name]} />
</svg>

<style>
	svg {
		flex: none;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.8;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
</style>
