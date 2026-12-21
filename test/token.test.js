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
  console.log(m404); console.log('controllo del token: prove superate');
})();
