const puppeteer = require('puppeteer');

(async () => {
  const browser = await puppeteer.launch({ headless: "new" });
  const page = await browser.newPage();
  
  // App Thumbnail must be 1.91:1 aspect ratio. Let's use 1200x628.
  await page.setViewport({ width: 1200, height: 628, deviceScaleFactor: 1 });
  
  console.log("Navigating to app for thumbnail...");
  await page.goto('https://pico-silk.vercel.app/', { waitUntil: 'networkidle0' });
  await new Promise(resolve => setTimeout(resolve, 1000));
  
  await page.screenshot({ path: 'thumbnail_191.png' });
  console.log("Saved thumbnail_191.png (1200x628)");

  await browser.close();
})();
