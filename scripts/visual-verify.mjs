import puppeteer from '../backend/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import fs from 'node:fs';
import path from 'node:path';

const base = new URL(process.env.APP_BASE_URL || 'http://localhost:5173');
const password = process.env.SEED_DEFAULT_PASSWORD;
if (!['localhost', '127.0.0.1'].includes(base.hostname) || !password) {
  throw new Error('Gunakan server lokal dan SEED_DEFAULT_PASSWORD untuk akun uji.');
}
const dir = process.env.SCREENSHOT_DIR || '.local/ux-shots';
fs.mkdirSync(dir, { recursive: true });
const common = ['dashboard', 'orders', 'clients', 'objects', 'schedule', 'lhpp', 'lhpp-monitoring',
  'history', 'issues', 'settings', 'notifications', 'suket', 'certificate-monitoring'];
const office = ['bap', 'reminders', 'distributions'];
const extras = {
  marketing: ['reminders'],
  'admin.kantor': office,
  'ahlik3.paa': ['bap'],
  'ahlik3.listrik': ['bap'],
  pimpinan: [...office, 'audit-logs'],
  'admin.sistem': [...office, 'audit-logs', 'users']
};
const subpages = {
 'admin.sistem': ['users?tab=rbac_matrix','users?tab=competencies','schedule?tab=skp', ...['company_profile','equipment_master','lhpp_templates','numbering','gateways','reminders','backups','system_info'].map(v=>'settings?tab=role_specific&subtab='+v)],
 'pimpinan': ['overview','orders','workload','documents','activities'].map(v=>'dashboard?tab='+v).concat(['audit-logs?category=ORDER','settings?tab=role_specific']),
 'admin.kantor':['suket?status=EXPIRING_SOON','suket?view=register','lhpp?status=MENUNGGU_REVIEW_ADMIN','issues?tab=HIGH_PRIORITY','distributions?status=DITERIMA','reminders?tab=log','reminders?tab=missing','reminders?tab=skp'],
 'marketing':['orders?status=ORDER_BARU','orders?status=TERJADWAL','schedule?status=ASSIGNED','settings?tab=security','settings?tab=role_specific','reminders?tab=all'],
 'ahlik3.paa':['settings?tab=id_card','settings?tab=signature','issues?tab=ACTION_NEEDED','lhpp?status=REVISI_INSPECTOR','bap?status=DRAF'],
 'ahlik3.listrik':['lhpp?status=MENUNGGU_PENGESAHAN_AK3','issues?tab=RESOLVED','settings?tab=role_specific']
};
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true
});
const results = [];
const sizes = [[375,812],[390,844],[430,932],[768,1024],[1280,800],[1440,900]];
async function audit(username) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  let errors = [];
  page.on('pageerror', err => errors.push(err.message));
  page.on('response', res => {
    if (res.status() >= 400) errors.push(res.status() + ' ' + new URL(res.url()).pathname);
  });
  page.on('console', msg => {
    if (msg.type() === 'error' && !msg.text().startsWith('Failed to load resource')) errors.push(msg.text().slice(0,320));
  });
  try {
    await page.goto(new URL('/login', base).href);
    await page.waitForSelector('#login-username', {timeout: 25000});
    await page.type('#login-username', username);
    await page.type('#login-password', password);
    errors = errors.filter(e => !e.startsWith('401 /api/v1/auth/refresh'));
    const login = page.waitForResponse(r => r.url().endsWith('/auth/login') && r.request().method() === 'POST');
    await page.click('button[type=submit]');
    if (!(await login).ok()) throw new Error('Login gagal');
    await page.waitForSelector('#main-content', {timeout: 25000});
    for (const route of [...common, ...extras[username], 'lhpp?view=monitoring', ...subpages[username]]) {
      const pathname = '/app/' + route;
      await page.setViewport({width:375,height:812});
      await page.goto(new URL(pathname, base).href, {waitUntil: 'domcontentloaded'});
      await page.waitForSelector('#main-content', {timeout: 25000});
      await page.waitForFunction(() => {
        const main = document.querySelector('main');
        return main && main.innerText.trim() && !/^Memuat/.test(main.innerText.trim()) && !main.querySelector('[aria-busy=true]');
      },{timeout:25000});
      await page.waitForNetworkIdle({idleTime:300,concurrency:1,timeout:4000}).catch(() => {});
      const title = await page.$eval('main', m => m.innerText.trim().slice(0,60));
      if (new URL(page.url()).pathname !== pathname.split('?')[0] || !title ||
          await page.$eval('main', m => /Terjadi Kendala|Akses Ditolak|Terjadi kesalahan pada server/i.test(m.innerText))) {
        errors.push('Periksa halaman ' + route);
      }
      const layouts = [];
      for (const [width,height] of sizes) {
        await page.setViewport({width,height});
        if (width === 1280 || width === 375) await new Promise(resolve => setTimeout(resolve, 350));
        const layout = await page.evaluate(async () => {
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          const main = document.querySelector('main');
          const overflow = Math.max(0, document.documentElement.scrollWidth-innerWidth,document.body.scrollWidth-innerWidth, main.scrollWidth-main.clientWidth);
          const labels = [...document.querySelectorAll('nav span')].filter(s => s.clientWidth && s.scrollWidth > s.clientWidth + 1).map(s => s.innerText);
          return {width:innerWidth, overflow, labels};
        });
        layouts.push(layout);
        if ([375,1280].includes(width)) await page.screenshot({path:path.join(dir, username+'-'+route.replace(/[^a-z0-9]/gi,'-')+'-'+width+'.png')});
      }
      const result = {username,route,title,layouts,errors};
      results.push(result);
      console.log(username,route,title.split('\n')[0],JSON.stringify(errors),JSON.stringify(layouts.filter(l => l.overflow || l.labels.length)));
      errors = [];
    }
  } catch (err) {
    results.push({username,errors:[...errors,err.message]});
    console.error(username, errors, err.message);
  } finally {
    await context.close();
  }
}
try {
  const queue = Object.keys(extras);
  const worker = async () => { while (queue.length) await audit(queue.shift()); };
  await Promise.all([worker(),worker(),worker()]);
  fs.writeFileSync(path.join(dir,'audit.json'), JSON.stringify({browser:await browser.version(),sizes,results},null,2));
  if (!results.length || results.some(r => r.errors.length || r.layouts.some(l => l.overflow || l.labels.length))) process.exitCode = 1;
} finally {
  await browser.close();
}
