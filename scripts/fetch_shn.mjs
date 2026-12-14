// Abre la página del pronóstico del SHN en un navegador real y guarda el último pronóstico.
import { chromium } from 'playwright';
import fs from 'node:fs';

const PAGE = 'https://www.hidro.gov.ar/oceanografia/pronostico.asp';
const API = 'https://api.shn.gob.ar/pronostico-mareologico/ultimo';
const status = { at: new Date().toISOString(), page: null, api: null, ok: false, changed: false, error: null };

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const seen = [];
  page.on('response', (x) => { if (x.url().includes('api.shn.gob.ar')) seen.push(x.status()); });
  page.on('requestfailed', (x) => { if (x.url().includes('api.shn.gob.ar')) seen.push('falló: ' + (x.failure()?.errorText || '')); });
  status.apiDesdeLaPagina = seen;
  const resp = await page.goto(PAGE, { waitUntil: 'domcontentloaded', timeout: 60000 });
  status.page = resp ? resp.status() : null;
  await page.waitForTimeout(8000);
  status.textoPagina = (await page.locator('#pm-resultado').innerText().catch(() => '')).slice(0, 200);
  const r = await page.evaluate(async (u) => {
    const x = await fetch(u, { cache: 'no-store' });
    return { s: x.status, t: await x.text() };
  }, API);
  status.api = r.s;
  if (r.s !== 200) throw new Error('API respondió ' + r.s + ': ' + r.t.slice(0, 120));
  const j = JSON.parse(r.t);
  if (!j.desde || !j.hasta || !Array.isArray(j.zonas)) throw new Error('Respuesta sin los campos esperados');
  status.ok = true;
  status.desde = j.desde; status.hasta = j.hasta;
  let prev = null;
  try { prev = JSON.parse(fs.readFileSync('forecast.json', 'utf8')).json; } catch {}
  if (prev !== r.t) {
    fs.writeFileSync('forecast.json', JSON.stringify({ json: r.t, fetchedAt: status.at, source: API }));
    status.changed = true;
  }
} catch (e) {
  status.error = String(e.message || e);
} finally {
  await browser.close();
  fs.writeFileSync('shn-status.json', JSON.stringify(status, null, 2) + '\n');
  console.log(JSON.stringify(status));
}
