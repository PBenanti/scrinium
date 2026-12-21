/* Prove dei messaggi sul token GitHub (store.js, con un fetch simulato). */
global.window = {};
require('../store.js');
var V = window.ScriniumStore.GitHubVault, assert = require('assert');
function resp(status, body) { return { ok: status < 300, status: status, json: async function () { return body; } }; }
async function run(scenario) {
  global.fetch = async function (url, opt) {
    var m = (opt && opt.method) || 'GET';
    if (/\/user$/.test(url)) return scenario.user;
    if (m === 'GET') return scenario.repo;
    if (m === 'POST' && /git\/blobs/.test(url)) return scenario.blob;
  };
  try { await new V({ owner: 'PBenanti', repo: 'scrinium-vault', token: 't' }).check(); return 'ok'; } catch (e) { return e.message; }
}
(async function () {
  var ok = resp(200, { login: 'PBenanti' });
  assert.ok(/non accetta il token/.test(await run({ user: resp(401, {}) })));
  var m404 = await run({ user: ok, repo: resp(404, { message: 'Not Found' }) });
  assert.ok(/utente PBenanti/.test(m404) && /Only select repositories/.test(m404), m404);
  assert.ok(/pubblico/.test(await run({ user: ok, repo: resp(200, { private: false }) })));
  var m403 = await run({ user: ok, repo: resp(200, { private: true }), blob: resp(403, { message: 'Resource not accessible by personal access token' }) });
  assert.ok(/Contents» su «Read and write/.test(m403), m403);
  // lettura senza permesso sui contenuti
  global.fetch = async function () { return resp(403, { message: 'Resource not accessible by personal access token' }); };
  await assert.rejects(new V({ owner: 'PBenanti', repo: 'scrinium-vault', token: 't' }).loadTree(), /permesso sui contenuti/);
  assert.strictEqual(await run({ user: ok, repo: resp(200, { private: true }), blob: resp(201, { sha: 'x' }) }), 'ok');
  console.log('controllo del token: prove superate');
  await cronologia();
})();

/* cronologia dei file sul repository GitHub (dopo le prove sul token, che usano lo stesso fetch simulato) */
async function cronologia() {
  global.window = global.window || {};
  var V2 = window.ScriniumStore.GitHubVault, assert2 = require('assert');
  var seen = [];
  global.fetch = async function (url) {
    seen.push(url.replace('https://api.github.com/repos/PBenanti/scrinium-vault', ''));
    function ok(b) { return { ok: true, status: 200, json: async function () { return b; } }; }
    if (/\/commits\?path=/.test(url)) return ok([{ sha: 'c2', commit: { author: { date: '2026-12-21T10:00:00Z' }, message: 'Scrinium: nuova versione\n\ndettagli' } }]);
    if (/\/git\/commits\/c2$/.test(url)) return ok({ tree: { sha: 't2' } });
    if (/\/git\/trees\/t2/.test(url)) return ok({ tree: [{ type: 'blob', path: 'skills/h/SKILL.md', sha: 'b1' }, { type: 'blob', path: 'skills/altra/SKILL.md', sha: 'b2' }, { type: 'tree', path: 'skills/h', sha: 'x' }] });
    if (/\/git\/blobs\/b1$/.test(url)) return ok({ content: Buffer.from('versione 2 è').toString('base64') });
  };
  var v = new V2({ owner: 'PBenanti', repo: 'scrinium-vault', branch: 'main', token: 't' });
  var h = await v.history('skills/h', 5);
  assert2.deepStrictEqual(h, [{ sha: 'c2', data: '2026-12-21T10:00:00Z', messaggio: 'Scrinium: nuova versione' }]);
  assert2.ok(/path=skills%2Fh&sha=main&per_page=5/.test(seen[0]));
  var fl = await v.filesAt('c2', 'skills/h/');
  assert2.deepStrictEqual(fl, [{ path: 'skills/h/SKILL.md', sha: 'b1' }]);
  assert2.strictEqual(new TextDecoder().decode(await v.readBlob('b1')), 'versione 2 è');
  console.log('cronologia GitHub: prove superate');
}
