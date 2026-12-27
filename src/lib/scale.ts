/** Two or three round steps that cover the range, for the lines behind a chart */
export function ticks(min: number, max: number): number[] {
	const rough = (max - min) / 2.5 || 1;
	const power = 10 ** Math.floor(Math.log10(rough));
	const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= rough)!;
	const first = Math.floor(min / step);
	const last = Math.max(first + 1, Math.ceil(max / step));
	return Array.from({ length: last - first + 1 }, (_, i) => (first + i) * step);
}
