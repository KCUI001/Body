// Opt into the disposable example through the same welcome screen as a new user.
async function openDemo(page) {
  await page.goto('/');
  await page.getByRole('button', { name: '先看示例', exact: true }).click();
}

module.exports = { openDemo };
