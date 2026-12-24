const { test, expect } = require('../support/fixtures.cjs');
const { login } = require('../support/login.cjs');

test('US-01: registracija, trajna prijava in zaščita po odjavi', async ({ page, testData }) => {
  const user = testData.registrationUser();
  await page.goto('/registracija');
  await page.getByLabel('E-pošta', { exact: true }).fill(user.email);
  await page.getByLabel('Prikazno ime', { exact: true }).fill(user.displayName);
  await page.getByLabel('Geslo (vsaj 8 znakov)', { exact: true }).fill(user.password);
  await page.getByRole('button', { name: 'Registriraj se', exact: true }).click();
  await expect(page).toHaveURL(/\/prijava$/);
  await expect(page.getByText('Registracija je uspela. Zdaj se lahko prijavite.', { exact: true })).toBeVisible();
  await login(page, user);
  await expect(page.getByRole('heading', { name: `Pozdravljeni, ${user.displayName}!`, exact: true })).toBeVisible();
  await expect(page.getByText('igralec', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: `Pozdravljeni, ${user.displayName}!`, exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Odjava', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Odjava', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Prijava', exact: true })).toBeVisible();
  await page.goto('/ekipe');
  await expect(page).toHaveURL(/\/prijava$/);
  await expect(page.getByRole('heading', { name: 'Prijava', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Moje ekipe', exact: true })).toHaveCount(0);
});
