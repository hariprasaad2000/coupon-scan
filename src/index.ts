type Coupon = { code: string; member: string; offer: string; used_at: string | null };

// The UAE is 4 hours ahead of UTC all year. "Today" on the list means the gym's day.
const GYM_UTC_OFFSET_MS = 4 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const COUPON_ROUTE = /^\/api\/coupons\/([^/]+)(\/use)?$/;

export default {
  async fetch(request, env): Promise<Response> {
    const { pathname } = new URL(request.url);

    if (pathname === '/api/used-today' && request.method === 'GET') {
      return json({ coupons: await usedToday(env.DB, new Date()) });
    }

    const match = COUPON_ROUTE.exec(pathname);
    if (match) {
      const code = cleanCode(match[1]);
      if (match[2] && request.method === 'POST') return markAsUsed(env.DB, code, new Date());
      if (!match[2] && request.method === 'GET') return lookUp(env.DB, code);
    }
    return json({ error: 'not_found' }, 404);
  },
} satisfies ExportedHandler<Env>;

/** "k7qm-4xpt" and "K7QM 4XPT" both become "K7QM4XPT". */
function cleanCode(raw: string): string {
  let text = raw;
  try {
    text = decodeURIComponent(raw);
  } catch {
    // Badly encoded text simply will not match a coupon.
  }
  return text.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function findCoupon(db: D1Database, code: string): Promise<Coupon | null> {
  return db.prepare('SELECT * FROM coupons WHERE code = ?').bind(code).first<Coupon>();
}

async function lookUp(db: D1Database, code: string): Promise<Response> {
  const coupon = await findCoupon(db, code);
  return coupon ? json({ coupon: toClient(coupon) }) : json({ error: 'unknown_coupon' }, 404);
}

async function markAsUsed(db: D1Database, code: string, now: Date): Promise<Response> {
  // Checking and marking happen in one database step. If two phones press the
  // button together, "used_at IS NULL" is only true for the first one.
  const update = await db
    .prepare('UPDATE coupons SET used_at = ? WHERE code = ? AND used_at IS NULL')
    .bind(now.toISOString(), code)
    .run();

  const coupon = await findCoupon(db, code);
  if (!coupon) return json({ error: 'unknown_coupon' }, 404);
  const markedNow = update.meta.changes === 1;
  return json({ markedNow, coupon: toClient(coupon) }, markedNow ? 200 : 409);
}

async function usedToday(db: D1Database, now: Date) {
  const gymTime = now.getTime() + GYM_UTC_OFFSET_MS;
  const dayStart = gymTime - (gymTime % DAY_MS) - GYM_UTC_OFFSET_MS;
  const { results } = await db
    .prepare('SELECT * FROM coupons WHERE used_at >= ? AND used_at < ? ORDER BY used_at DESC')
    .bind(new Date(dayStart).toISOString(), new Date(dayStart + DAY_MS).toISOString())
    .all<Coupon>();
  return results.map(toClient);
}

function toClient(coupon: Coupon) {
  return {
    code: `${coupon.code.slice(0, 4)}-${coupon.code.slice(4)}`,
    member: coupon.member,
    offer: coupon.offer,
    usedAt: coupon.used_at,
  };
}

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
}
