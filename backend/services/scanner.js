const { chromium } = require('playwright');

async function scanWebsite(targetUrl) {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--disable-extensions'] });
  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  });
  const page = await context.newPage();
  await page.route('**/*', (r) => ['image', 'stylesheet', 'font', 'media'].includes(r.request().resourceType()) ? r.abort() : r.continue());
  const capturedApis = [];
  const techSet = new Set();

  page.on('response', async (response) => {
    try {
      const req = response.request();
      const headers = response.headers();
      const url = req.url();

      if (req.resourceType() === 'document') {
        const poweredBy = (headers['x-powered-by'] || '').toLowerCase();
        const server = (headers['server'] || '').toLowerCase();
        if (poweredBy.includes('express')) techSet.add('Node.js (Express)');
        if (poweredBy.includes('next.js')) techSet.add('Next.js');
        if (poweredBy.includes('php')) techSet.add('PHP');
        if (poweredBy.includes('asp.net')) techSet.add('ASP.NET (C#)');
        if (server.includes('cloudflare')) techSet.add('Cloudflare');
        if (server.includes('nginx')) techSet.add('Nginx');
        if (server.includes('vercel')) techSet.add('Vercel');
        if (server.includes('gunicorn') || server.includes('uvicorn')) techSet.add('Python');
      }

      const type = req.resourceType();
      if (type === 'xhr' || type === 'fetch') {
        const contentType = headers['content-type'] || '';
        if (contentType.includes('application/json')) {
          const json = await response.json();
          const sample = JSON.stringify(json).slice(0, 1000);
          if (!capturedApis.some(a => a.url === url && a.method === req.method())) {
            capturedApis.push({
              url,
              method: req.method(),
              status: response.status(),
              sampleResponse: sample
            });
          }
        }
      }
    } catch (e) {}
  });

  try {
    // networkidle ki jagah domcontentloaded use kiya hai taaki heavy sites timeout na hon
    await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 8000 }).catch(() => {});
    // APIs load hone ke liye 5 second ka smart wait
    await page.waitForTimeout(1500);

    const pageTech = await page.evaluate(() => {
      const found = [];
      const html = document.documentElement.innerHTML;
      if (window.__NEXT_DATA__ || html.includes('_next/static')) found.push('Next.js / React');
      else if (document.querySelector('[data-reactroot]') || html.includes('react')) found.push('React');
      if (window.__NUXT__ || html.includes('nuxt')) found.push('Nuxt / Vue.js');
      else if (window.__VUE__) found.push('Vue.js');
      if (document.querySelector('[ng-version]')) found.push('Angular');
      if (html.includes('wp-content')) found.push('WordPress (PHP)');
      if (html.includes('firebase') || location.hostname.includes('web.app')) found.push('Firebase');
      if (html.includes('shopify')) found.push('Shopify');
      if (html.includes('supabase')) found.push('Supabase');
      if (window.jQuery) found.push('jQuery');
      return found;
    }).catch(() => []);
    pageTech.forEach(t => techSet.add(t));
  } finally {
    await browser.close();
  }

  const techStack = Array.from(techSet);
  if (techStack.length === 0) techStack.push('HTML / JavaScript');

  return {
    techStack,
    apis: capturedApis.slice(0, 12)
  };
}

module.exports = { scanWebsite };
