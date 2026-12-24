const { expect } = require('@playwright/test');
const { FRONTEND_URL } = require('./environment.cjs');

async function login(page, user) {
  await page.goto(`${FRONTEND_URL}/prijava`);
  await page.getByLabel('E-pošta', { exact: true }).fill(user.email);
  await page.getByLabel('Geslo', { exact: true }).fill(user.password);
  await page.getByRole('button', { name: 'Prijava', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Odjava', exact: true })).toBeVisible();
  await expect(page.locator('header')).toContainText(user.displayName);
}

module.exports = { login };
