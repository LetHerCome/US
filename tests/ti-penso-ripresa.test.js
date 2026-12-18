// Bug hunting 18/12/2026: a Ti penso whose answer was lost kept its operation id
// for ever, so the next one (even hours later) was taken by the server as the
// same send: «Già inviato», and nothing reached the partner. The id now serves a
// prompt retry only.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const app = fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8');
const send = app.slice(app.indexOf('async function usSendThinkNow('), app.indexOf('window.sendThinkSignal=sendThinkSignal;'));

function harness() {
  const ids = [];
  let fail = true, clock = 1_000_000, n = 0;
  const context = vm.createContext({
    window: { usProfile: { id: 'me' } },
    document: { getElementById: () => null },
    globalThis: { crypto: { randomUUID: () => `op-${++n}` } },
    Date: { now: () => clock },
    setTimeout,
    console: { warn() {} },
    toast() {},
    getCoupleProfiles: async () => [],
    partnerFromProfiles: () => ({ display_name: 'P' }),
    usIdentity: () => ({ partnerName: 'P' }),
    sendWebPushEvent: async () => {},
    hydrateThink: async () => {},
    sb: { rpc: async (_name, args) => { ids.push(args.operation_id); return fail ? { data: null, error: { message: 'Failed to fetch', code: '' } } : { data: { message_id: 'm', duplicate: false }, error: null }; } },
  });
  vm.runInContext(`let usThinkOperationId=null,usThinkOperationAt=0;const US_THINK_RETRY_MS=2*60*1000;\n${send}`, context);
  return { context, ids, setFail: (v) => { fail = v; }, advance: (ms) => { clock += ms; } };
}

test('a prompt retry after a lost answer reuses the id: the server never doubles it', async () => {
  const h = harness();
  assert.equal(await h.context.usSendThinkNow(1), false);
  h.advance(20_000);
  h.setFail(false);
  assert.equal(await h.context.usSendThinkNow(1), true);
  assert.deepEqual(h.ids, ['op-1', 'op-1']);
});

test('a Ti penso long after a lost answer is a new one', async () => {
  const h = harness();
  await h.context.usSendThinkNow(1);
  h.advance(10 * 60_000);
  h.setFail(false);
  await h.context.usSendThinkNow(1);
  assert.deepEqual(h.ids, ['op-1', 'op-2']);
});
