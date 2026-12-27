<script lang="ts">
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>Me</title>
</svelte:head>

{@render children()}

<style>
	/* wealth's colours. The PM2.5 steps are one hue, from close to the surface to far from it */
	:global(:root) {
		--bg: #f6f5f1;
		--surface: #ffffff;
		--text: #1d1d1b;
		--muted: #6b6a65;
		--line: #e3e1da;
		--accent: #1f5c4a;
		--accent-soft: #e3efe9;
		--up: #1f7a4d;
		--down: #b3261e;
		--warn-bg: #fdf3d8;
		--warn: #7a5a00;
		--series: #2a78d6;
		--none: #eceae4;
		--pm0: #fbe6d9;
		--pm1: #f7bd9a;
		--pm2: #ee7d42;
		--pm3: #b34a15;
		--pm4: #64260a;
		color-scheme: light;
	}
	@media (prefers-color-scheme: dark) {
		:global(:root) {
			--bg: #151614;
			--surface: #1e1f1c;
			--text: #ecebe6;
			--muted: #9b9a93;
			--line: #33342f;
			--accent: #7cc4a6;
			--accent-soft: #23362e;
			--up: #5fc48f;
			--down: #f08a80;
			--warn-bg: #3a3215;
			--warn: #f0d27a;
			--series: #3987e5;
			--none: #282925;
			--pm0: #41291c;
			--pm1: #75401f;
			--pm2: #b85a24;
			--pm3: #f08c52;
			--pm4: #ffd9c0;
			color-scheme: dark;
		}
	}
	:global(*, *::before, *::after) {
		box-sizing: border-box;
	}
	:global(body) {
		margin: 0;
		background: var(--bg);
		color: var(--text);
		font:
			15px/1.45 system-ui,
			-apple-system,
			'Segoe UI',
			sans-serif;
	}
	:global(a) {
		color: inherit;
		text-decoration: none;
	}
	:global(button) {
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
	:global(:focus-visible) {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}
</style>
