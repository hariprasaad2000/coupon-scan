// Needs `npm run dev` running. Resets the local sample coupons before each test.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { beforeEach, test } from 'node:test';

const BASE = process.env.BASE ?? 'http://localhost:8788';

function sql(command) {
  execFileSync('npx', ['wrangler', 'd1', 'execute', 'coupon-scan', '--local', ...command], { stdio: 'pipe' });
}
async function call(path, method = 'GET') {
  const response = await fetch(BASE + path, { method });
  return { status: response.status, body: await response.json() };
}

beforeEach(() => sql(['--file=db/sample-data.sql']));

test('an unused coupon shows the member and offer', async () => {
  const { status, body } = await call('/api/coupons/K7QM4XPT');
  assert.equal(status, 200);
  assert.deepEqual(body.coupon, {
    code: 'K7QM-4XPT', member: 'Layla Haddad', offer: 'Free guest day pass', usedAt: null,
  });
});

test('typed codes work in small letters, with a dash or a space', async () => {
  for (const typed of ['k7qm-4xpt', 'K7QM%204XPT', '%20k7qm4xpt%20']) {
    assert.equal((await call(`/api/coupons/${typed}`)).body.coupon?.member, 'Layla Haddad', typed);
  }
});

test('unknown and odd codes are refused', async () => {
  for (const code of ['AAAA1111', '%27%20OR%201=1', '%E0%A4%A', '%20']) {
    assert.equal((await call(`/api/coupons/${code}`)).status, 404, code);
    assert.equal((await call(`/api/coupons/${code}/use`, 'POST')).status, 404, code);
  }
});

test('a coupon works once and then keeps its first date and time', async () => {
  const first = await call('/api/coupons/R3WNH8CD/use', 'POST');
  assert.equal(first.status, 200);
  assert.equal(first.body.markedNow, true);
  const second = await call('/api/coupons/R3WNH8CD/use', 'POST');
  assert.equal(second.status, 409);
  assert.equal(second.body.markedNow, false);
  assert.equal(second.body.coupon.usedAt, first.body.coupon.usedAt);
  assert.equal((await call('/api/coupons/R3WNH8CD')).body.coupon.usedAt, first.body.coupon.usedAt);
});

test('when 20 phones press the button together, only one succeeds', async () => {
  const results = await Promise.all(Array.from({ length: 20 }, () => call('/api/coupons/T9FJ6VKA/use', 'POST')));
  assert.equal(results.filter((r) => r.status === 200).length, 1);
  assert.equal(results.filter((r) => r.status === 409).length, 19);
});

test('opening the "use" link does not use the coupon', async () => {
  assert.equal((await call('/api/coupons/X4HPC7RE/use')).status, 404);
  assert.equal((await call('/api/coupons/X4HPC7RE')).body.coupon.usedAt, null);
});

test("today's list follows the UAE day, newest first", async () => {
  const HOUR = 3_600_000;
  const uaeMidnight = Math.floor((Date.now() + 4 * HOUR) / (24 * HOUR)) * 24 * HOUR - 4 * HOUR;
  const at = (ms) => new Date(ms).toISOString();
  sql([`--command=UPDATE coupons SET used_at='${at(uaeMidnight - 1000)}' WHERE code='K7QM4XPT';
    UPDATE coupons SET used_at='${at(uaeMidnight)}' WHERE code='R3WNH8CD';`]);
  await call('/api/coupons/M8YD3QWG/use', 'POST');
  const { body } = await call('/api/used-today');
  assert.deepEqual(body.coupons.map((c) => c.code), ['M8YD-3QWG', 'R3WN-H8CD']);
});
