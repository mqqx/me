import { readFileSync } from 'node:fs';
import { PORT, STRANGER_TOKEN_FILE } from './env.ts';
import { expect, test } from './fixtures.ts';

/** Amounts carry a no-break space before the sign */
const text = (value: string) => new RegExp(value.replace(/\./g, '\\.').replace(/ /g, '\\s'));

test('refuses a visitor who did not sign in through Access', async ({ guest }) => {
	expect((await guest.goto('/'))?.status()).toBe(403);
});

test('refuses someone Access let in who is not the owner', async ({ guest }) => {
	await guest.context().addCookies([
		{
			name: 'CF_Authorization',
			value: readFileSync(STRANGER_TOKEN_FILE, 'utf8'),
			url: `http://localhost:${PORT}`
		}
	]);
	expect((await guest.goto('/'))?.status()).toBe(403);
	await expect(guest.getByText('Net worth')).toHaveCount(0);
});

test('shows what needs someone first, each with a link to where it is done', async ({ page }) => {
	await page.goto('/');
	const invoice = page.getByRole('link', { name: 'Invoice 900014 is 12 days overdue' });
	await expect(invoice).toContainText(text('2.400 €'));
	await expect(invoice).toHaveAttribute('href', 'https://office.hmmr.dev/invoices/14');
	await expect(page.getByRole('link', { name: /rent has not arrived/ })).toBeVisible();
	await expect(page.getByRole('link', { name: '2 rent entries to review' })).toBeVisible();
});

test('shows the figures of every source', async ({ page }) => {
	await page.goto('/');
	await expect(page.getByText(text('248.300 €'))).toBeVisible();
	await expect(page.getByText(text('4.050 €'))).toBeVisible();
	await expect(page.getByText(text('5.240 €'))).toBeVisible();
	await expect(page.getByRole('button', { name: /Bangkok/ })).toContainText('38');
	await expect(page.getByRole('row', { name: /EUR\/THB/ })).toContainText(text('37,82 ฿'));
	await expect(page.getByRole('row')).toHaveCount(6);
	// The stand-in's last two closes are nearly the same: a change of nothing takes no colour
	const still = page.getByRole('row', { name: /BTC\/USD/ }).getByText(/^0,0\s%$/);
	await expect(still).not.toHaveClass(/up|down/);
});

test('shows the year of the place picked', async ({ page }) => {
	await page.goto('/');
	await expect(page.getByRole('img', { name: 'Daily PM2.5 in Bangkok' })).toBeVisible();
	await page.getByRole('button', { name: /Hua Hin/ }).click();
	await expect(page.getByRole('img', { name: 'Daily PM2.5 in Hua Hin' })).toBeVisible();
	await page.locator('rect:visible').nth(200).hover();
	await expect(page.getByText(/ · \d+ µg\/m³/)).toBeVisible();
});

test('hides the amounts and remembers it', async ({ page }) => {
	await page.goto('/');
	await page.getByRole('button', { name: 'Hide amounts' }).click();
	await expect(page.getByRole('button', { name: 'Show amounts' })).toBeVisible();
	await page.reload();
	await expect(page.getByText(text('248.300 €'))).toHaveCount(0);
	await expect(page.locator('main')).not.toContainText(/\d\s€ ·|\dk €/);
	await expect(page.getByText(/^\+\d,\d\s%$/).first()).toBeVisible();
});

test('switches the language and remembers it', async ({ page }) => {
	await page.goto('/');
	await page.getByRole('button', { name: 'DE', exact: true }).click();
	await expect(page.getByText('Rechnung 900014 ist 12 Tage überfällig')).toBeVisible();
	await page.reload();
	await expect(page.locator('html')).toHaveAttribute('lang', 'de');
	await expect(page.getByRole('button', { name: /Nürnberg/ })).toBeVisible();
});

test('fits a phone without scrolling sideways', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 780 });
	await page.goto('/');
	expect(
		await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
	).toBeLessThanOrEqual(0);
});
