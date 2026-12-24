const { randomUUID } = require('node:crypto');
const { test, expect } = require('../support/fixtures.cjs');
const { login } = require('../support/login.cjs');

test('US-03: igralec ustvari ekipo in trajno doda člana', async ({ page, testData }) => {
  const captain = await testData.createUser({ displayName: 'E2E kapetan' });
  const member = await testData.createUser({ displayName: 'E2E soigralec' });
  const name = `E2E ${randomUUID()}`;
  await login(page, captain);
  await page.getByRole('link', { name: 'Moje ekipe', exact: true }).click();
  await page.getByLabel('Ime ekipe', { exact: true }).fill(name);
  await page.getByLabel('Šport', { exact: true }).fill('Košarka');
  await page.getByRole('button', { name: 'Ustvari ekipo', exact: true }).click();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  await page.getByLabel('E-pošta ali uporabniško ime', { exact: true }).fill(member.email);
  await page.getByRole('button', { name: 'Dodaj', exact: true }).click();
  const memberRow = page.getByRole('listitem').filter({ has: page.getByText(member.displayName, { exact: true }) });
  await expect(memberRow).toContainText(member.email);
  await page.reload();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  await expect(page.getByText('Košarka · 2 članov', { exact: true })).toBeVisible();
  await expect(memberRow).toContainText(member.email);
  const captainRow = page.getByRole('listitem').filter({ has: page.getByText(captain.displayName, { exact: true }) });
  await expect(captainRow).toContainText('Kapetan');
  await expect(captainRow.getByRole('button', { name: 'Odstrani', exact: true })).toHaveCount(0);
  await expect(memberRow.getByRole('button', { name: 'Odstrani', exact: true })).toBeVisible();
});
