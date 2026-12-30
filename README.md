# Coupon check

A web page gym staff open on their phone to redeem a member's coupon. Scan the QR code or type the short code, see the member, the offer and whether it is valid, then press **Mark as used**. Each coupon works once.

The 5 sample coupons use made up names. There is no real member data.

## Run it

```bash
npm install
npm run db:reset   # creates the local database and makes the 5 sample coupons unused
npm run dev        # http://localhost:8787
npm run samples    # makes samples/coupons.html, a sheet of QR codes to scan
```

Phones only allow the camera on a secure `https` link, so test scanning on a phone with the page online. Typing a code works anywhere.

To run the tests, start `npm run dev -- --port 8788`, then run `npm test`. This resets the local sample coupons.

## Put it online

It runs on Cloudflare: a Worker for the page and server, and a D1 database for the coupons. To use your own account, sign in with `npx wrangler login`, run `npx wrangler d1 create coupon-scan`, and put the new database ID in `wrangler.jsonc`. Then:

```bash
npm run db:reset:online   # creates the online table and makes the 5 sample coupons unused
npm run deploy            # publishes the page and prints its link
```

Then put your page's link in `scripts/make-samples.mjs` and run `npm run samples`, so the QR codes open your page.

## How it is organised

| File | Job |
|---|---|
| `public/index.html`, `style.css`, `app.js` | The page: camera, typed code, result, today's list |
| `public/vendor/` | The QR reader, [qr-scanner](https://github.com/nimiq/qr-scanner) 1.4.2, copied unchanged |
| `src/index.ts` | The server: look up a coupon, mark it as used, list today's |
| `db/schema.sql` | The coupons table |
| `db/sample-data.sql` | The 5 sample coupons |
| `test/api.test.mjs` | Server tests, including 20 phones pressing the button at once |

## Good to know

- **Works once:** checking and marking happen in one database step, so only one phone can succeed.
- **QR codes** hold a link to the page plus the short code, never the member's name. Scan them from the page or with the phone's own camera app. Opening the link only checks the coupon; it does not mark it as used.
- **"Today"** is the UAE day. Times are shown in UAE time on every phone.
- **No sign-in yet:** anyone with the link can check a coupon and mark it as used. Add a staff PIN before using real member data.
