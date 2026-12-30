// Makes a printable sheet of the sample coupons. Each QR code opens the page with that coupon.
import { readFileSync, writeFileSync } from 'node:fs';
import QRCode from 'qrcode';

// Where the page is online. Change this if you publish it somewhere else.
const PAGE_LINK = 'https://coupon-scan.hariprasaad2018.workers.dev/';

const sql = readFileSync('db/sample-data.sql', 'utf8');
const coupons = [...sql.matchAll(/\('([A-Z0-9]{8})',\s*'([^']+)',\s*'([^']+)'/g)];

const cards = await Promise.all(
  coupons.map(async ([, code, member, offer]) => {
    const qr = await QRCode.toString(`${PAGE_LINK}#${code}`, { type: 'svg', margin: 4, errorCorrectionLevel: 'M' });
    return `<article>${qr}<p class="code">${code.slice(0, 4)}-${code.slice(4)}</p><p>${offer}</p><p>${member}</p></article>`;
  }),
);

writeFileSync('samples/coupons.html', `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sample coupons</title><style>
body { font: 16px/1.4 system-ui, sans-serif; color: #1b2140; margin: 24px; }
main { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 20px; }
article { border: 2px dashed #8a90ab; border-radius: 16px; padding: 16px; text-align: center; break-inside: avoid; }
svg { width: 100%; max-width: 220px; } p { margin: 4px 0; }
.code { font-size: 24px; font-weight: 700; letter-spacing: .06em; }
</style></head><body><h1>Sample coupons (made up names)</h1><main>${cards.join('\n')}</main></body></html>
`);
console.log(`Made samples/coupons.html with ${coupons.length} coupons`);
