const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('http://127.0.0.1:5173', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForFunction(() => document.body.innerText.includes('Telemetry Matrix'), null, { timeout: 30000 });
  await page.waitForTimeout(3500);

  const automationButton = page.locator('button[aria-controls="filter-automation_type-menu"]');
  const departmentButton = page.locator('button[aria-controls="filter-department-menu"]');

  await automationButton.click();
  const automationOpen = await automationButton.getAttribute('aria-expanded');
  const automationClassOpen = await automationButton.getAttribute('class');

  await departmentButton.click();
  const automationAfter = await automationButton.getAttribute('aria-expanded');
  const departmentOpen = await departmentButton.getAttribute('aria-expanded');
  const departmentClassOpen = await departmentButton.getAttribute('class');

  const result = await page.evaluate(() => ({
    overlay: Boolean(document.querySelector('.vite-error-overlay, #webpack-dev-server-client-overlay, [data-nextjs-dialog]')),
    rowNodes: document.querySelectorAll('.telemetry-row').length,
    contentLength: document.body.innerText.length,
    streamText: document.body.innerText.includes('Stream Inspector'),
    kpiText: document.body.innerText.includes('Total Streamed Rows'),
    gridText: document.body.innerText.includes('Telemetry Matrix'),
    liveRowsText: document.body.innerText.includes('rows / window'),
  }));

  await browser.close();
  console.log(JSON.stringify({
    ...result,
    automationOpen,
    automationAfter,
    departmentOpen,
    automationHasOpenColor: automationClassOpen.includes('border-blue-700'),
    departmentHasOpenColor: departmentClassOpen.includes('border-blue-700'),
    consoleErrors: errors.slice(0, 8),
  }, null, 2));
})().catch((error) => {
  console.error(error);
  process.exit(1);
});