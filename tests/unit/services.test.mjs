import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { conciergeReply, aiOn } from '../../lib/ai.js';
import { sendEmail } from '../../lib/email.js';

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.RESEND_API_KEY;
  delete process.env.RESEND_FROM;
});

const venue = { name: 'Chi-Cha', pricing_mode: 'guest_pays', price_one: 800, price_three: 1800, price_all: 3500, free_story: true };
const ask = (history, extra = {}) =>
  conciergeReply({ venue, photographer: { display_name: 'Xavier' }, photoCount: 4, ent: { paidAny: false }, history, ...extra });
const capture = (reply, ok = true) => {
  const calls = [];
  globalThis.fetch = async (url, opts) => {
    calls.push({ url, opts, body: JSON.parse(opts.body) });
    return { ok, json: async () => reply };
  };
  return calls;
};

test('the concierge stays silent when no key is set', async () => {
  let called = false;
  globalThis.fetch = async () => {
    called = true;
  };
  assert.equal(aiOn(), false);
  assert.equal(await ask([{ sender: 'guest', body: 'how much?' }]), null);
  assert.equal(called, false);
});

test('the concierge answers with the venue facts and says it is an AI, not the photographer', async () => {
  process.env.ANTHROPIC_API_KEY = 'test-key';
  const calls = capture({ content: [{ type: 'text', text: 'Any three is $18.' }] });
  const out = await ask([{ sender: 'guest', body: 'how much for three?' }]);
  assert.equal(out, 'Any three is $18.');
  assert.equal(calls.length, 1);
  const { url, opts, body } = calls[0];
  assert.equal(url, 'https://api.anthropic.com/v1/messages');
  assert.equal(opts.headers['x-api-key'], 'test-key');
  assert.match(body.system, /AI assistant/);
  assert.match(body.system, /never claim to be a person/);
  assert.match(body.system, /\$8/);
  assert.match(body.system, /\$18/);
  assert.match(body.system, /\$35/);
  assert.match(body.system, /Xavier/);
  assert.match(body.system, /never invent discounts/);
  assert.equal(body.messages.at(-1).role, 'user');
});

test('the concierge says photos are free at a comped venue', async () => {
  process.env.ANTHROPIC_API_KEY = 'test-key';
  const calls = capture({ content: [{ type: 'text', text: 'They are on the house.' }] });
  await conciergeReply({ venue: { ...venue, pricing_mode: 'venue_comps' }, photographer: { display_name: 'Xavier' }, photoCount: 0, ent: { paidAny: false }, history: [{ sender: 'guest', body: 'price?' }] });
  assert.match(calls[0].body.system, /complimentary/);
  assert.doesNotMatch(calls[0].body.system, /\$18/);
});

test('the concierge does not reply to "thanks"', async () => {
  process.env.ANTHROPIC_API_KEY = 'test-key';
  capture({ content: [{ type: 'text', text: 'SKIP' }] });
  assert.equal(await ask([{ sender: 'guest', body: 'thanks!' }]), null);
});

test('the concierge only speaks when the guest spoke last', async () => {
  process.env.ANTHROPIC_API_KEY = 'test-key';
  const calls = capture({ content: [{ type: 'text', text: 'hi' }] });
  const out = await ask([
    { sender: 'guest', body: 'one more by the bar?' },
    { sender: 'photographer', body: 'On my way.' },
  ]);
  assert.equal(out, null);
  assert.equal(calls.length, 0);
});

test('conversation turns alternate properly even with back-to-back messages', async () => {
  process.env.ANTHROPIC_API_KEY = 'test-key';
  const calls = capture({ content: [{ type: 'text', text: 'ok' }] });
  await ask([
    { sender: 'assistant', body: 'refund notice' },
    { sender: 'guest', body: 'hey' },
    { sender: 'guest', body: 'how long are these up' },
    { sender: 'photographer', body: '7 days' },
    { sender: 'assistant', body: 'Yes, 7 days.' },
    { sender: 'guest', body: 'cool and price?' },
  ]);
  const roles = calls[0].body.messages.map((m) => m.role);
  assert.equal(roles[0], 'user');
  for (let i = 1; i < roles.length; i++) assert.notEqual(roles[i], roles[i - 1]);
  assert.match(calls[0].body.messages[1].content, /\[Xavier\] 7 days/);
});

test('if the AI service is down the guest message still goes through', async () => {
  process.env.ANTHROPIC_API_KEY = 'test-key';
  capture({}, false);
  assert.equal(await ask([{ sender: 'guest', body: 'hello?' }]), null);
  globalThis.fetch = async () => {
    throw new Error('network down');
  };
  assert.equal(await ask([{ sender: 'guest', body: 'hello?' }]), null);
});

test('email does nothing without a key or without an address', async () => {
  let called = false;
  globalThis.fetch = async () => {
    called = true;
    return { ok: true };
  };
  assert.equal(await sendEmail({ to: 'a@b.co', subject: 's', heading: 'h' }), false);
  process.env.RESEND_API_KEY = 're_test';
  assert.equal(await sendEmail({ to: null, subject: 's', heading: 'h' }), false);
  assert.equal(called, false);
});

test('email goes to the right person with the gallery button', async () => {
  process.env.RESEND_API_KEY = 're_test';
  process.env.RESEND_FROM = 'MUSE <photos@atcheofficial.com>';
  const calls = [];
  globalThis.fetch = async (url, opts) => {
    calls.push({ url, opts, body: JSON.parse(opts.body) });
    return { ok: true };
  };
  const ok = await sendEmail({ to: 'guest@example.com', subject: 'Your photos from Chi-Cha', heading: 'Caught tonight.', lines: ['First photo is in.'], button: 'Open my gallery', url: 'https://muse.test/g/abc' });
  assert.equal(ok, true);
  const { url, opts, body } = calls[0];
  assert.equal(url, 'https://api.resend.com/emails');
  assert.equal(opts.headers.authorization, 'Bearer re_test');
  assert.deepEqual(body.to, ['guest@example.com']);
  assert.equal(body.from, 'MUSE <photos@atcheofficial.com>');
  assert.match(body.html, /https:\/\/muse\.test\/g\/abc/);
  assert.match(body.html, /Open my gallery/);
  assert.match(body.html, /powered by ATCH/);
});

test('names typed by guests cannot inject markup into an email', async () => {
  process.env.RESEND_API_KEY = 're_test';
  let html = '';
  globalThis.fetch = async (_u, opts) => {
    html = JSON.parse(opts.body).html;
    return { ok: true };
  };
  await sendEmail({ to: 'a@b.co', subject: 's', heading: '<script>alert(1)</script>', lines: ['<img src=x onerror=1>'] });
  assert.doesNotMatch(html, /<script>/);
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /&lt;script&gt;/);
});

test('a failed email reports failure instead of crashing', async () => {
  process.env.RESEND_API_KEY = 're_test';
  globalThis.fetch = async () => ({ ok: false });
  assert.equal(await sendEmail({ to: 'a@b.co', subject: 's', heading: 'h' }), false);
  globalThis.fetch = async () => {
    throw new Error('down');
  };
  assert.equal(await sendEmail({ to: 'a@b.co', subject: 's', heading: 'h' }), false);
});
