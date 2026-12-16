// Use the runner's installed Chrome over a private pipe. No npm dependencies.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { levels } from '../levels.mjs';

const chrome = [process.env.CHROME_BIN,'google-chrome','chromium'].find(bin =>
  bin && spawnSync(bin,['--version']).status === 0);
const mime = { '.js':'text/javascript', '.mjs':'text/javascript', '.css':'text/css',
  '.html':'text/html', '.png':'image/png', '.svg':'image/svg+xml', '.webmanifest':'application/manifest+json' };

test('launch, controls, 30 solves, mode transitions, settings, mobile layout and offline resume',
  {timeout:60000, skip: !chrome && !process.env.GITHUB_ACTIONS && 'Chrome is unavailable'}, async t => {
  assert.ok(chrome,'Install Chrome or set CHROME_BIN');
  let offline = false;
  const server = createServer(async (req,res) => {
    if (offline) return res.writeHead(503).end();
    const file = new URL(req.url,'http://localhost').pathname.slice(1) || 'index.html';
    if (!/^[\w.-]+$/.test(file) || !mime[extname(file)]) return res.writeHead(404).end();
    try {
      const data = await readFile(new URL('../'+file,import.meta.url));
      res.writeHead(200,{'Content-Type':mime[extname(file)]}).end(data);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  const dir = await mkdtemp(join(tmpdir(),'echo-test-'));
  const child = spawn(chrome,['--headless=new','--disable-dev-shm-usage','--no-first-run',
    '--disable-background-networking','--user-data-dir='+dir,'--remote-debugging-pipe','about:blank'],
    {stdio:['ignore','ignore','ignore','pipe','pipe']});
  t.after(async () => {
    child.kill();
    server.close();
    await rm(dir,{recursive:true,force:true,maxRetries:5});
  });
  let seq=0, buf='', sessionId;
  const pending = new Map(), errors = [];
  child.stdio[4].setEncoding('utf8').on('data', chunk => {
    buf += chunk;
    while (buf.includes('\0')) {
      const cut = buf.indexOf('\0'), msg = JSON.parse(buf.slice(0,cut));
      buf = buf.slice(cut+1);
      if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description);
      if (pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    }
  });
  const send = (method,params={}) => new Promise((resolve,reject) => {
    const id = ++seq;
    pending.set(id,msg => msg.error ? reject(Error(msg.error.message)) : resolve(msg.result));
    child.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0');
  });
  const {targetId} = await send('Target.createTarget',{url:'about:blank'});
  sessionId = (await send('Target.attachToTarget',{targetId,flatten:true})).sessionId;
  await send('Runtime.enable');
  await send('Network.enable');
  const js = async expression => {
    const out = await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if (out.exceptionDetails) throw Error(out.exceptionDetails.exception?.description);
    return out.result.value;
  };
  const wait = async condition => {
    for(let i=0;i<100;i++) {
      if (await js(condition)) return;
      await pause(80);
    }
    assert.fail(condition+' timed out. '+errors.join(' '));
  };
  const click = selector => js('document.querySelector('+JSON.stringify(selector)+').click()');
  const resize = (width,height) => send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await send('Page.navigate',{url});
  await wait("document.querySelector('#offline')?.textContent === 'Offline ready'");
  await click('[data-mode=journey]');
  assert.equal(await js('levelPicker.querySelectorAll("button:enabled").length'),1);
  await click('#levelPicker button');
  await click('#hintBtn');
  assert.match(await js('levelPrompt.textContent'),/right/);
  await click('#backBtn');
  await click('#playBtn');
  assert.equal(await js('gameScreen.hidden'),false);
  for(const [w,h] of [[320,568],[375,667],[390,844],[768,1024],[844,390],[1440,900]]) {
    await resize(w,h);
    const fit = await js(`[...document.querySelectorAll('#board,.pad button,.tools button')].every(el=>{
      const r=el.getBoundingClientRect();return r.width>0 && r.left>=0 && r.right<=innerWidth+1 && r.top>=0 && r.bottom<=innerHeight+1
    }) && document.documentElement.scrollWidth <= innerWidth+1`);
    assert.ok(fit,'Board and controls must fit '+w+'x'+h);
  }
  await resize(390,844);
  await js("window.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight'}))");
  assert.equal(await js('turnCount.textContent'),'1');
  await click('#undoBtn');
  assert.equal(await js('turnCount.textContent'),'0');
  await send('Emulation.setTouchEmulationEnabled',{enabled:true});
  const y = await js('Math.round(board.getBoundingClientRect().top+60)');
  for (const [type,x] of [['touchStart',70],['touchMove',170],['touchEnd',0]]) {
    await send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y}]:[]});
  }
  await wait("turnCount.textContent==='1'");
  await click('#restartBtn');
  await click('#settingsBtn');
  await click('#soundToggle');
  await click('#motionToggle');
  await click('#settingsClose');
  for (const level of levels) {
    assert.equal(await js('levelTitle.textContent'),level.name);
    await js(`for(const dir of '${level.solution}') document.querySelector('[data-dir="'+dir+'"]').click()`);
    assert.equal(await js('resultModal.open'),true,level.name);
    await click('#nextBtn');
  }
  assert.equal(await js('statSolved.textContent'),'30');
  await click('[data-mode=journey]');
  assert.equal(await js('levelPicker.querySelectorAll("button:enabled").length'),30);
  await click('#levelPicker button');
  await click('[data-dir=R]');
  await click('#backBtn');
  await click('#playBtn');
  assert.equal(await js('turnCount.textContent'),'1');
  await click('#backBtn');
  await click('[data-mode=daily]');
  const name = await js('levelTitle.textContent');
  for (const dir of levels.find(l=>l.name===name).solution) await click('[data-dir='+dir+']');
  await click('#nextBtn');
  assert.match(await js('dailyMeta.textContent'),/Best/);
  await click('[data-mode=flow]');
  await click('[data-dir=R]');
  await click('#backBtn');
  await wait('!!navigator.serviceWorker.controller');
  offline = true;
  await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  await js('document.body.dataset.beforeReload="yes"');
  await send('Page.reload');
  await wait("document.body && !document.body.dataset.beforeReload && document.querySelector('#statSolved')?.textContent==='30'");
  await click('[data-mode=flow]');
  assert.equal(await js('turnCount.textContent'),'1');
  assert.equal(await js('soundToggle.checked || motionToggle.checked'),false);
  await click('#restartBtn');
  for (const dir of levels[6].solution) await click('[data-dir='+dir+']');
  await click('#nextBtn');
  assert.equal(await js('levelTitle.textContent'),levels[7].name);
  assert.deepEqual(errors,[]);
});
