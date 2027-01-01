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
	await expect(page.getByText(/ · ~\d+ µg\/m³ · satellite/)).toBeVisible();
	await page.locator('rect:visible').nth(350).hover();
	await expect(page.getByText(/ · \d+ µg\/m³/)).toBeVisible();
});

test('shows how a city usually is and how often a day is bad, from its stations', async ({
	page
}) => {
	await page.goto('/');
	const bangkok = page.getByRole('button', { name: /Bangkok/ });
	await expect(bangkok.getByTitle(/^Average of the last 365 days/)).toHaveText(/^Ø \d+$/);
	await bangkok.click();
	await expect(page.getByTitle(/^Share of days above 15/)).toHaveText(/> 15\s*\d+\s%/);
	await expect(page.getByTitle(/^Share of days above 25/)).toHaveText(/> 25\s*\d+\s%/);
	await expect(page.getByTitle(/^Share of days above 35/)).toHaveText(/> 35\s*\d+\s%/);
	await expect(page.getByText(/days? measured/)).toHaveCount(0);

	await page.getByRole('button', { name: /Hua Hin/ }).click();
	await expect(page.getByText(/^8\d days measured, 2\d\d by satellite$/)).toBeVisible();
});

test('fills the year of a city without a station from satellites', async ({ page }) => {
	await page.goto('/');
	const pattaya = page.getByRole('button', { name: /Pattaya/ });
	await expect(pattaya).toContainText('~17');
	await pattaya.click();
	await expect(page.getByText('By satellite, no nearby station found')).toBeVisible();
	await expect(page.getByTitle(/^Share of days above/)).toHaveCount(3);
	await expect(page.getByText(/^Estimated by CAMS/)).toHaveCount(0);
});

test('shows the year of all cities at once and remembers it', async ({ page }) => {
	await page.goto('/');
	await page.getByRole('button', { name: 'Show all cities' }).click();
	const years = page.getByRole('img', { name: /Daily PM2.5 in/ });
	await expect(years).toHaveCount(5);
	await page.reload();
	await expect(years).toHaveCount(5);
	await page.getByRole('button', { name: 'Show one city' }).click();
	await expect(years).toHaveCount(1);
});

test('adds a city, moves it and removes it again', async ({ page }) => {
	await page.goto('/');
	const cities = page.getByRole('listitem').filter({ has: page.getByTitle(/^Remove/) });
	await page.getByRole('button', { name: 'Edit cities' }).click();
	const search = page.getByRole('textbox', { name: 'Add city' });

	await search.fill('bangkok');
	await expect(page.getByRole('button', { name: /already in the list/ })).toBeDisabled();
	await search.fill('chiang');
	await page.getByRole('button', { name: 'Chiang Mai, Thailand' }).click();
	await expect(cities).toHaveCount(6);
	await expect(cities.last()).toHaveText(/Chiang Mai/);
	await expect(search).toHaveValue('');

	const grip = page.getByRole('button', { name: 'Move Chiang Mai', exact: true });
	const saved = page.waitForResponse((r) => r.request().method() === 'PUT' && r.ok());
	const from = (await grip.boundingBox())!;
	const to = (await cities.first().boundingBox())!;
	await page.mouse.move(from.x + 10, from.y + 10);
	await page.mouse.down();
	await page.mouse.move(from.x + 10, to.y + 60, { steps: 5 });
	await page.mouse.move(from.x + 10, to.y + 10, { steps: 5 });
	await page.mouse.up();
	await saved;
	await expect(cities.first()).toHaveText(/Chiang Mai/);

	await page.reload();
	const first = page.getByRole('button', { name: /Moderate|Elevated|Good/ }).first();
	await expect(first).toContainText('Chiang Mai');
	await expect(first).toContainText('31');
	await expect(page.getByRole('img', { name: 'Daily PM2.5 in Chiang Mai' })).toBeVisible();

	await page.getByRole('button', { name: 'Edit cities' }).click();
	await grip.press('ArrowDown');
	await expect(cities.nth(1)).toHaveText(/Chiang Mai/);
	await page.getByRole('button', { name: 'Remove Chiang Mai' }).click();
	await expect(cities).toHaveCount(5);
	await page.getByRole('button', { name: 'Done' }).click();
	await expect(page.getByRole('button', { name: /Bangkok/ })).toBeVisible();
	await expect(page.getByRole('button', { name: /Chiang Mai/ })).toHaveCount(0);
});

test('says at the field when no city is found or the search is down', async ({ page }) => {
	await page.goto('/');
	await page.getByRole('button', { name: 'Edit cities' }).click();
	const search = page.getByRole('textbox', { name: 'Add city' });
	await search.fill('xqzzt');
	await expect(search).toHaveAccessibleDescription('No city found');
	await search.fill('out of order');
	await expect(search).toHaveAccessibleDescription(/does not answer/);
	await search.fill('');
	await expect(search).toHaveAccessibleDescription('');
});

test('refuses a change of the cities without a sign-in', async ({ guest }) => {
	const answer = await guest.request.delete(`http://localhost:${PORT}/cities`, {
		data: { id: 1609350 }
	});
	expect(answer.status()).toBe(403);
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
	const overflow = () =>
		page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
	expect(await overflow()).toBeLessThanOrEqual(0);
	await page.getByRole('button', { name: 'Show all cities' }).click();
	await expect(page.getByRole('img', { name: /Daily PM2.5 in/ })).toHaveCount(10);
	expect(await overflow()).toBeLessThanOrEqual(0);
	await page.getByRole('button', { name: 'Edit cities' }).click();
	expect(await overflow()).toBeLessThanOrEqual(0);
});
