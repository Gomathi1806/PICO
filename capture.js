const puppeteer = require('puppeteer');
const fs = require('fs');

(async () => {
  const browser = await puppeteer.launch({ headless: "new" });
  const page = await browser.newPage();
  
  // App Screenshots must be exactly 1284 x 2778px
  await page.setViewport({ width: 1284, height: 2778, deviceScaleFactor: 1 });
  
  console.log("Navigating to app...");
  await page.goto('https://pico-silk.vercel.app/', { waitUntil: 'networkidle0' });
  await new Promise(resolve => setTimeout(resolve, 2000)); // wait for animations
  
  await page.screenshot({ path: 'screenshot_1.png' });
  console.log("Saved screenshot_1.png (1284x2778)");

  // Let's try to click a button or tab to show a different state
  // E.g., if there are buttons, we can click the 2nd one
  try {
    const buttons = await page.$$('button');
    if (buttons.length > 1) {
      await buttons[1].click();
      await new Promise(resolve => setTimeout(resolve, 1500));
    }
  } catch(e) {}
  await page.screenshot({ path: 'screenshot_2.png' });
  console.log("Saved screenshot_2.png (1284x2778)");

  try {
    const buttons = await page.$$('button');
    if (buttons.length > 2) {
      await buttons[2].click();
      await new Promise(resolve => setTimeout(resolve, 1500));
    }
  } catch(e) {}
  await page.screenshot({ path: 'screenshot_3.png' });
  console.log("Saved screenshot_3.png (1284x2778)");

  // Thumbnail (typically 512x512)
  await page.setViewport({ width: 512, height: 512, deviceScaleFactor: 1 });
  await page.goto('https://pico-silk.vercel.app/', { waitUntil: 'networkidle0' });
  await new Promise(resolve => setTimeout(resolve, 1000));
  await page.screenshot({ path: 'thumbnail.png' });
  console.log("Saved thumbnail.png (512x512)");

  await browser.close();
})();
