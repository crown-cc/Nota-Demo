import { chromium, expect } from '@playwright/test';
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
});
try {
  for (const width of [1280]) {
    const p = await browser.newPage({ permissions: ['microphone'], viewport: { width, height: 844 } });
    p.setDefaultTimeout(15000);
    await p.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = async () => {
        const ctx = new AudioContext();
        const tone = ctx.createOscillator();
        const dest = ctx.createMediaStreamDestination();
        tone.connect(dest);
        tone.start();
        await ctx.resume();
        return dest.stream;
      };
    });
    p.on('response', (r) => {
      if (r.url().includes('/api/')) console.log(r.status(), r.url());
    });
    p.on('pageerror', (e) => console.error(e.message));
    await p.goto('http://localhost:3000', { waitUntil: 'domcontentloaded' });
    await p.getByText('注册新账户').click();
    await p.locator('[type=email]').fill(crypto.randomUUID() + '@example.org');
    await p.locator('[type=password]').fill(crypto.randomUUID());
    await p.locator('[type=submit]').click();
    const button = (name) => p.getByRole('button', { name, exact: true }).first().click();
    await button('录音');
    await p.waitForTimeout(1200);
    await button('暂停');
    await button('继续');
    await p.waitForTimeout(800);
    await button('停止并试听');
    await button('试听录音');
    await p.waitForTimeout(400);
    // Exercise real file persistence without submitting synthetic audio to paid services.
    let audioId;
    let attempts = 0;
    await p.route('**/api/create', (route) => {
      attempts++;
      audioId = route.request().postDataJSON()[0].audio.id;
      return route.fulfill({ status: 503, body: 'test interruption' });
    });
    await button('提交并 AI 整理');
    await expect(p.getByText(/提交失败/)).toBeVisible();
    await p.reload({ waitUntil: 'domcontentloaded' });
    await expect.poll(() => attempts).toBeGreaterThan(1);
    await expect(p.getByText(/提交失败/)).toBeVisible();
    const file = await p.request.get('http://localhost:3000/api/audio/' + audioId);
    expect(file.ok()).toBe(true);
    expect((await file.body()).length).toBeGreaterThan(1000);
    console.log('audio bytes', (await file.body()).length);
  }
} finally {
  await browser.close();
}
