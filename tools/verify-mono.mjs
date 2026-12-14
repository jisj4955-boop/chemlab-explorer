import { writeFileSync } from 'node:fs';

const list = await (await fetch('http://127.0.0.1:9222/json/list')).json();
const page = list.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
let msgId = 0;
const pending = new Map();
ws.addEventListener('message', (event) => {
  const data = JSON.parse(event.data);
  if (data.id && pending.has(data.id)) {
    const { resolve, reject } = pending.get(data.id);
    pending.delete(data.id);
    data.error ? reject(new Error(JSON.stringify(data.error))) : resolve(data.result);
  }
});
await new Promise((resolve) => ws.addEventListener('open', resolve));
const send = (method, params = {}) => new Promise((resolve, reject) => {
  msgId += 1;
  pending.set(msgId, { resolve, reject });
  ws.send(JSON.stringify({ id: msgId, method, params }));
});
const evaluate = async (expression) => {
  const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text + ' ' + JSON.stringify(result.exceptionDetails.exception?.description ?? ''));
  return result.result.value;
};
const shot = async (name) => {
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`tools/shots/${name}.png`, Buffer.from(data, 'base64'));
  console.log('saved', name);
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: 'about:blank' });
await wait(500);
await send('Page.navigate', { url: 'http://localhost:5173/#/module/stoichiometry/lab' });
await wait(2500);
await evaluate(`(() => {
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.releasePointerCapture = () => {};
  // 清掉旧存档的台面
  let guard = 0;
  while (document.querySelector('[data-titration-object]') && guard < 20) {
    document.querySelector('[data-titration-object]').click();
    document.querySelector('[data-titration-command="ml-remove"]')?.click();
    guard += 1;
  }
  return 'cleared ' + guard;
})()`);
await wait(300);
await evaluate(`(() => {
  document.querySelector('[data-titration-tool="tray"]')?.click();
  document.querySelector('[data-titration-tool="beaker"]')?.click();
  document.querySelector('[data-titration-reagent="water"]')?.click();
  return document.querySelectorAll('[data-titration-object]').length;
})()`);
await wait(300);

// 点水瓶（拿起）→ 点烧杯（配对）→ 按住倒 1.2 秒，中途截图看倾斜与液流
await evaluate(`(() => { document.querySelector('[data-titration-object^="bottle"]')?.click(); return 'picked'; })()`);
await wait(300);
await evaluate(`(() => { document.querySelector('[data-titration-object^="beaker"]')?.click(); return document.querySelector('[data-titration-pour]') ? 'paired' : 'no-pair'; })()`);
await wait(300);
await evaluate(`(() => {
  document.querySelector('[data-titration-pour]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 2 }));
  return 'holding';
})()`);
await wait(1000);
await shot('pour-tilt');
await evaluate(`(() => {
  document.querySelector('[data-titration-pour]').dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0, pointerId: 2 }));
  return 'released';
})()`);
await wait(500);

// 烧杯 → 水槽：配对后按住倒 3 秒，把水转过去
await evaluate(`(() => { document.querySelector('[data-titration-object^="beaker"]')?.click(); return 'picked'; })()`);
await wait(300);
await evaluate(`(() => { document.querySelector('[data-titration-object^="tray"]')?.click(); return 'paired'; })()`);
await wait(300);
await evaluate(`(() => {
  document.querySelector('[data-titration-pour]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 3 }));
  return 'holding';
})()`);
await wait(3500);
await evaluate(`(() => {
  document.querySelector('[data-titration-pour]').dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0, pointerId: 3 }));
  return 'released';
})()`);
await wait(500);
await shot('tray-water');
console.log(await evaluate(`JSON.stringify({
  tray: document.querySelector('[data-titration-object^="tray"] svg')?.getAttribute('aria-label'),
  beaker: document.querySelector('[data-titration-object^="beaker"] svg')?.getAttribute('aria-label'),
  bottle: document.querySelector('[data-titration-object^="bottle"] svg')?.getAttribute('aria-label'),
  status: document.querySelector('[data-titration-statusbar]')?.textContent?.slice(0, 80),
})`));
ws.close();
