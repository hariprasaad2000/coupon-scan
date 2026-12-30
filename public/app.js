import QrScanner from '/vendor/qr-scanner.min.js';

const GYM_TIME_ZONE = 'Asia/Dubai';
const $ = (id) => document.getElementById(id);

let currentCode = null; // the coupon on screen, or null while looking for one
let busy = false; // true while waiting for the server, so one scan is handled once

// ---------- Talking to the server ----------

async function callServer(path, method = 'GET') {
  const response = await fetch(path, { method, signal: AbortSignal.timeout(10_000) });
  if (response.status >= 500) throw new Error(`Server answered ${response.status}`);
  return response.json();
}

const couponPath = (code) => `/api/coupons/${encodeURIComponent(code)}`;

// ---------- Camera ----------

const scanner = new QrScanner($('video'), (result) => checkCoupon(codeFromQr(result.data)), {
  preferredCamera: 'environment', // the back camera
  highlightScanRegion: true,
  maxScansPerSecond: 10,
  returnDetailedScanResult: true,
});

/** A QR code holds a link ending in "#K7QM4XPT". One with only the code works too. */
function codeFromQr(text) {
  return text.split('#').at(-1);
}

async function startCamera() {
  showCameraMessage('Starting the camera…');
  try {
    await scanner.start();
    // A typed code may have been checked while the camera was starting.
    if (currentCode) scanner.stop();
    $('camera-message').hidden = true;
  } catch {
    showCameraMessage(
      window.isSecureContext
        ? 'The camera is off. Allow camera access for this page in your browser, or type the code below.'
        : 'The camera only works on a secure https link. You can still type the code below.',
      window.isSecureContext,
    );
  }
}

function showCameraMessage(text, canRetry = false) {
  $('camera-text').textContent = text;
  $('camera-retry').hidden = !canRetry;
  $('camera-message').hidden = false;
}

// ---------- Checking and marking ----------

async function checkCoupon(code) {
  if (busy || currentCode) return;
  busy = true;
  currentCode = code;
  scanner.stop();
  showResult({ state: 'checking', title: 'Checking…' });
  try {
    const { coupon } = await callServer(couponPath(code));
    if (coupon) showCoupon(coupon);
    else showResult({ state: 'unknown', title: 'Not found', detail: 'This is not one of our coupons. Check the code and try again.' });
  } catch {
    showResult({ state: 'unknown', title: 'Not checked', detail: 'Could not reach the server. Check your connection and try again.', canRetry: true });
  }
  busy = false;
}

async function markAsUsed() {
  if (busy) return;
  busy = true;
  $('mark').disabled = true;
  $('mark').textContent = 'Marking…';
  try {
    const { markedNow, coupon } = await callServer(`${couponPath(currentCode)}/use`, 'POST');
    if (!coupon) throw new Error('Coupon no longer exists');
    if (markedNow) showResult({ state: 'valid', title: 'Done', detail: `Marked as used at ${time(coupon.usedAt)}.`, coupon });
    else showCoupon(coupon);
    $('next').focus();
    loadToday();
  } catch {
    // The server may have saved it before the connection dropped, so never show "Valid" here.
    showResult({ state: 'unknown', title: 'Not confirmed', detail: 'No answer from the server. Check this coupon again before giving the offer.', canRetry: true });
  }
  busy = false;
}

// ---------- Showing things ----------

function showCoupon(coupon) {
  if (coupon.usedAt) {
    showResult({ state: 'used', title: 'Already used', detail: `Used on ${dateAndTime(coupon.usedAt)}.`, coupon });
  } else {
    showResult({ state: 'valid', title: 'Valid', detail: 'Not used yet.', coupon, canMark: true });
  }
}

function showResult({ state, title, detail = '', coupon = null, canMark = false, canRetry = false }) {
  $('find').hidden = true;
  $('result').hidden = false;
  $('ticket').className = `ticket ${state}`;
  $('status').textContent = title;
  $('status-detail').textContent = detail;
  $('details').hidden = !coupon;
  if (coupon) {
    $('member').textContent = coupon.member;
    $('offer').textContent = coupon.offer;
    $('result-code').textContent = coupon.code;
  }
  $('mark').hidden = !canMark;
  $('mark').disabled = false;
  $('mark').textContent = 'Mark as used';
  $('again').hidden = !canRetry;
  $('next').hidden = state === 'checking';
}

function checkAgain() {
  const code = currentCode;
  currentCode = null;
  checkCoupon(code);
}

function lookForNext() {
  currentCode = null;
  $('code').value = '';
  $('result').hidden = true;
  $('find').hidden = false;
  startCamera();
}

async function loadToday() {
  let coupons;
  try {
    ({ coupons } = await callServer('/api/used-today'));
  } catch {
    $('today-empty').textContent = 'Could not load the list. It will try again shortly.';
    $('today-empty').hidden = $('today').children.length > 0;
    return;
  }
  $('today-empty').textContent = 'No coupons used yet today.';
  $('today-empty').hidden = coupons.length > 0;
  $('today').replaceChildren(
    ...coupons.map((coupon) => {
      const item = document.createElement('li');
      const when = document.createElement('time');
      when.dateTime = coupon.usedAt;
      when.textContent = time(coupon.usedAt);
      item.append(textElement('name', coupon.member), when, textElement('offer', coupon.offer));
      return item;
    }),
  );
}

function textElement(className, text) {
  const element = document.createElement('span');
  element.className = className;
  element.textContent = text;
  return element;
}

const timeFormat = new Intl.DateTimeFormat('en-GB', { timeZone: GYM_TIME_ZONE, hour: 'numeric', minute: '2-digit', hour12: true });
const dateFormat = new Intl.DateTimeFormat('en-GB', { timeZone: GYM_TIME_ZONE, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const time = (iso) => timeFormat.format(new Date(iso));
const dateAndTime = (iso) => `${dateFormat.format(new Date(iso))} at ${time(iso)}`;

// ---------- Start ----------

$('code-form').addEventListener('submit', (event) => {
  event.preventDefault();
  $('code').blur(); // puts the phone keyboard away
  checkCoupon($('code').value);
});
$('camera-retry').addEventListener('click', startCamera);
$('mark').addEventListener('click', markAsUsed);
$('again').addEventListener('click', checkAgain);
$('next').addEventListener('click', lookForNext);

// Other phones use coupons too, so keep the list fresh.
setInterval(() => { if (!document.hidden) loadToday(); }, 15_000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) loadToday(); });

loadToday();

// The phone's own camera app opens the link in the QR code, so check that coupon straight away.
const linkedCode = codeFromQr(location.hash);
if (linkedCode) {
  history.replaceState(null, '', location.pathname); // so a refresh starts a new scan
  checkCoupon(linkedCode);
} else {
  startCamera();
}
// If another QR link opens in this same tab, start again with the new coupon.
window.addEventListener('hashchange', () => location.reload());
