import { chromium, expect } from '@playwright/test';
const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const width of [1280, 390]) {
    const p = await browser.newPage({ viewport: { width, height: 844 } });
    p.setDefaultTimeout(15000);
    p.on('pageerror', (e) => console.error(e.message));
    await p.goto('http://localhost:3000', { waitUntil: 'domcontentloaded' });
    await p.getByText('注册新账户').click();
    await p.locator('[type=email]').fill(crypto.randomUUID() + '@example.org');
    await p.locator('[type=password]').fill(crypto.randomUUID());
    await p.locator('[type=submit]').click();
    await p.locator('textarea').first().fill('把核对供应商报价加入待办。明天下午三点提醒我联系供应商。');
    await p.getByLabel('发送并 AI 整理').click();
    await p.waitForURL(/note=/);
    await p.reload({ waitUntil: 'domcontentloaded' });
    await expect
      .poll(
        async () => (await (await p.request.get('http://localhost:3000/api/notes')).json())[0]?.status,
        { timeout: 35000 },
      )
      .toBe('succeeded');
    for (const k of ['todos', 'reminders'])
      expect((await (await p.request.get('http://localhost:3000/api/' + k)).json()).length).toBe(1);
    await expect(p.locator('body')).toContainText('供应商');
    const trace = p.locator('details.trace-log');
    await expect(p.locator('.detail-tools')).toContainText('已完成', { timeout: 15000 });
    if (!(await trace.evaluate((el) => el.open))) await trace.locator(':scope > summary').click();
    await expect(p.getByText('save_note_summary', { exact: true }).first()).toBeVisible({
      timeout: 10000,
    });
    await p.getByText('本次 AI 消耗', { exact: true }).click();
    await expect(p.getByText(/次模型请求/)).toBeVisible();
    await p.goto('http://localhost:3000/?page=settings');
    await p.getByText('30 天', { exact: true }).click();
    await expect(p.getByText('累计', { exact: true }).locator('..')).toContainText('1 次');
    console.log(width, 'Agent and usage passed');
    await p.close();
  }
} finally {
  await browser.close();
}
