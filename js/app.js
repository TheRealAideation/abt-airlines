'use strict';
{
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const W = window.AbtWallet;
const C = window.AbtCoins;

/* ---------- Data ---------- */

// Address of the wallet settings server (see server/README.md), such as 'https://name.workers.dev'.
// The owner sets the addresses there. DEFAULT_RECIPIENT is used for Ethereum only until the
// owner saves one; Bitcoin and Zcash open once they have an address.
const WALLET_SETTINGS_URL = 'https://abt-wallet-settings.aideation-access.workers.dev';
const DEFAULT_RECIPIENT = '0x834F4FE6A07a9C8C67846Bb435D413e6033cd5cf';
const FAUCET = 'https://cloud.google.com/application/web3/faucet/ethereum/sepolia';
const WEI_PER_DOLLAR = 30000000000000n; // preview rate: $1 = 0.00003 ETH
// Project ID from https://dashboard.reown.com (free, and public by design).
// While it is empty, the option to connect through Ledger's desktop app stays hidden.
const WALLETCONNECT_PROJECT_ID = '70e4dd3481e70f2043f96880ed982fd9';
// Access key from https://web3forms.com (public by design). It decides which inbox gets messages.
const WEB3FORMS_ACCESS_KEY = '0ba08863-a094-4931-8885-07d0564ff4b4';
const FLIGHT_MINUTES = 690;
const PRICE = 799;
const HOURS_AHEAD = 8; // Milan is ahead of Missoula by this much for nearly all of the year

const flights = [
  ['MSO', 'AB&T 001', '06:00'], ['MSO', 'AB&T 003', '14:00'], ['MSO', 'AB&T 005', '22:00'],
  ['MXP', 'AB&T 002', '07:00'], ['MXP', 'AB&T 004', '13:30'], ['MXP', 'AB&T 006', '21:00'],
].map(([from, number, departs]) => {
  const [h, m] = departs.split(':').map(Number);
  const end = h * 60 + m + FLIGHT_MINUTES + (from === 'MSO' ? 1 : -1) * HOURS_AHEAD * 60;
  const two = (n) => String(n).padStart(2, '0');
  return { from, to: from === 'MSO' ? 'MXP' : 'MSO', number, departs, arrives: `${two(Math.floor(end / 60) % 24)}:${two(end % 60)}`, nextDay: end >= 1440 };
});

const ROUTE_NM = 4490; // great-circle distance MSO to MXP, rounded
const commons = 'https://commons.wikimedia.org/wiki/File:';
const sa = (v) => ['CC BY-SA ' + v, `https://creativecommons.org/licenses/by-sa/${v}/`];
const cc0 = ['CC0', 'https://creativecommons.org/publicdomain/zero/1.0/'];
const jets = [
  { name: 'Boeing 747-8 BBJ', img: 'bbj', nm: 8000, seats: 100, by: 'BriYYZ', lic: sa('2.0'), src: 'Qatar_Amiri_Flight_Boeing_747-8_VQ-BSK.jpg',
    en: 'The business jet version of the 747: two decks, with room for bedrooms, offices and a dining room.', it: 'La versione business del 747: due ponti, con spazio per camere, uffici e sala da pranzo.' },
  { name: 'Gulfstream G650ER', img: 'g650', nm: 7500, seats: 19, by: 'Windmemories', lic: sa('4.0'), src: '20240127_Gulfstream_G650ER_(B-602M)_landing_at_HGH_01.jpg',
    en: 'A long-range favorite, known for its large oval windows and a top speed of Mach 0.925.', it: 'Un classico a lungo raggio, noto per i grandi finestrini ovali e la velocità massima di Mach 0,925.' },
  { name: 'Bombardier Global 7500', img: 'global', nm: 7700, seats: 19, by: 'KeepPhlyingHigh', lic: cc0, src: 'N182QS-Global7500-120823.png',
    en: 'Four separate living spaces, including a bedroom.', it: 'Quattro ambienti separati, compresa una camera.' },
  { name: 'Dassault Falcon 8X', img: 'falcon', nm: 6450, seats: 16, by: 'New York-air', lic: sa('4.0'), src: 'F-WWQA_Dassault_Falcon_8X_3.jpg',
    en: 'Three engines, and at home on shorter runways.', it: 'Tre motori, adatto anche a piste più corte.' },
  { name: 'Cessna Citation Longitude', img: 'longitude', nm: 3500, seats: 12, by: 'Dltl2010', lic: cc0, src: 'N336ML_(3_Nov_2023).jpg',
    en: 'Coast to coast with a flat floor and a quiet cabin.', it: 'Da costa a costa, con pavimento piatto e cabina silenziosa.' },
  { name: 'Embraer Phenom 300', img: 'phenom', nm: 2000, seats: 10, by: 'Acroterion', lic: sa('4.0'), src: 'Flexjet_Embraer_Phenom_300_N387FX_BWI_MD1.jpg',
    en: 'A light jet for short trips and small airports.', it: 'Un jet leggero per tratte brevi e aeroporti piccoli.' },
];

/* ---------- Language ---------- */

let lang = 'en';
try { if (localStorage.getItem('abt-lang') === 'it') lang = 'it'; } catch {}
let T = ui[lang];
const english = new Map();
document.querySelectorAll('[data-i18n]').forEach((el) => english.set(el, el.textContent));
const englishLabels = new Map();
document.querySelectorAll('[data-i18n-label]').forEach((el) => englishLabels.set(el, el.getAttribute('aria-label')));

function applyLanguage() {
  T = ui[lang];
  document.documentElement.lang = lang;
  english.forEach((text, el) => { el.textContent = lang === 'it' ? it[el.dataset.i18n] : text; });
  englishLabels.forEach((text, el) => el.setAttribute('aria-label', lang === 'it' ? it[el.dataset.i18nLabel] : text));
  $('lang').textContent = lang === 'en' ? 'Italiano' : 'English';
  $('lang').lang = lang === 'en' ? 'it' : 'en';
  $('lang').setAttribute('aria-label', lang === 'en' ? 'Passa all’italiano' : 'Switch to English');
  renderFlights(); renderJets(); renderWalletButton(); renderPaySection();
}
$('lang').onclick = () => {
  lang = lang === 'en' ? 'it' : 'en';
  try { localStorage.setItem('abt-lang', lang); } catch {}
  applyLanguage();
};

const num = (n) => n.toLocaleString(lang === 'it' ? 'it-IT' : 'en-US', { useGrouping: 'always' });
const eth = (wei) => { const s = W.formatEther(wei); return lang === 'it' ? s.replace('.', ',') : s; };
const short = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`;

/* ---------- Search and flights ---------- */

const isoLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = new Date();
$('date').min = isoLocal(today);
$('date').value = isoLocal(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 14));

// Only two airports, so changing one sets the other.
const other = (code) => (code === 'MSO' ? 'MXP' : 'MSO');
$('from').onchange = () => { $('to').value = other($('from').value); renderFlights(); };
$('to').onchange = () => { $('from').value = other($('to').value); renderFlights(); };
$('swap').onclick = () => { $('from').value = $('to').value; $('from').onchange(); };
$('date').onchange = $('pax').onchange = () => renderFlights();

const longDate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(lang === 'it' ? 'it-IT' : 'en-US', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
};
const dateOk = () => $('date').value && $('date').value >= $('date').min;
$('date').addEventListener('input', () => $('date').setCustomValidity(''));
function requireDate() {
  if (dateOk()) return true;
  $('date').setCustomValidity(T.needDate);
  $('date').reportValidity();
  return false;
}

const timesHtml = (f) => `<div class="times">
  <div><time>${f.departs}</time>${f.from}</div>
  <div class="path">11h 30m, ${T.nonstop}<i></i></div>
  <div><time>${f.arrives}${f.nextDay ? `<sup title="${T.nextDay}">+1</sup>` : ''}</time>${f.to}</div></div>`;

function renderFlights() {
  const from = $('from').value;
  $('flights-title').textContent = T.route(T[from], T[other(from)]);
  $('flights-sub').textContent = dateOk() ? T.sub(longDate($('date').value), Number($('pax').value)) : T.needDate;
  $('flight-list').innerHTML = flights.map((f, i) => f.from !== from ? '' : `<li class="flight card">${timesHtml(f)}
    <div class="plane"><b>${esc(f.number)}</b>Airbus A350-900</div>
    <div class="fare"><b>$${PRICE}</b>${T.perPerson}</div>
    <button class="btn line" type="button" data-flight="${i}" aria-label="${T.select} ${esc(f.number)}, ${f.departs}">${T.select}</button></li>`).join('');
}
$('search').onsubmit = (e) => {
  e.preventDefault();
  if (!requireDate()) return;
  renderFlights();
  $('flights').scrollIntoView();
  $('flights-title').focus({ preventScroll: true });
};
$('flight-list').onclick = (e) => {
  const i = e.target.closest('[data-flight]')?.dataset.flight;
  if (i && requireDate()) openCheckout({ flight: flights[i], date: $('date').value, pax: Number($('pax').value) });
};

/* ---------- Private jets ---------- */

function renderJets() {
  $('jets').innerHTML = jets.map((j, i) => `<article class="jet card">
    <img src="img/${j.img}.jpg" width="1200" height="800" loading="lazy" alt="${j.name}">
    <h3>${j.name}</h3><p>${j[lang]} ${num(j.nm)} nm ${T.range}, ${T.seats(j.seats)}.</p>
    <button class="btn tonal" type="button" data-jet="${i}" aria-label="${T.quote}: ${j.name}">${T.quote}</button></article>`).join('');
  const max = 9200;
  $('range').innerHTML = [...jets].sort((a, b) => b.nm - a.nm).map((j) => {
    const w = (j.nm / max) * 100;
    return `<div class="bar${j.nm < ROUTE_NM ? ' short' : ''}"><span>${j.name}</span><div><i style="width:${w}%"></i><b style="left:${w}%">${num(j.nm)}</b></div></div>`;
  }).join('') + `<div class="mark" style="--at:${ROUTE_NM / max}"><span>${T.markLabel}, ${num(ROUTE_NM)}</span></div>`;
}
$('jets').onclick = (e) => {
  const i = e.target.closest('[data-jet]')?.dataset.jet;
  if (i) openContact(jets[i]);
};
$('credits').innerHTML = jets.map((j) => `<li><a href="${commons}${encodeURIComponent(j.src)}">${j.name}</a>, ${j.by}, <a href="${j.lic[1]}">${j.lic[0]}</a> (cropped and resized)</li>`).join('');

/* ---------- Map ---------- */

const MSO = [46.9163, -114.0906], MXP = [45.6306, 8.7281];
const rad = Math.PI / 180;
function greatCircle([lat1, lon1], [lat2, lon2], steps) {
  const v = (la, lo) => [Math.cos(la * rad) * Math.cos(lo * rad), Math.cos(la * rad) * Math.sin(lo * rad), Math.sin(la * rad)];
  const a = v(lat1, lon1), b = v(lat2, lon2), w = Math.acos(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]);
  return Array.from({ length: steps + 1 }, (_, i) => {
    const s = Math.sin((1 - i / steps) * w) / Math.sin(w), t = Math.sin((i / steps) * w) / Math.sin(w);
    const [x, y, z] = [0, 1, 2].map((k) => s * a[k] + t * b[k]);
    return [Math.atan2(z, Math.hypot(x, y)) / rad, Math.atan2(y, x) / rad];
  });
}
if (window.L) {
  // With touch, one finger scrolls the page until the visitor zooms in.
  const touch = matchMedia('(pointer: coarse)').matches;
  let fitted = 0;
  const map = L.map('map', { scrollWheelZoom: false, dragging: !touch, zoomSnap: 0.25, minZoom: 1, maxZoom: 6, center: [60, -50], zoom: 2 });
  map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>').addAttribution('Natural Earth');
  L.geoJSON(window.LAND, { interactive: false, style: { fillColor: '#fff', fillOpacity: 1, color: '#8fb2ca', weight: 1 } }).addTo(map);
  const path = greatCircle(MSO, MXP, 240);
  const line = L.polyline(path, { color: '#c8102e', weight: 3 }).addTo(map);
  const fit = () => { map.fitBounds(line.getBounds(), { padding: [36, 36], animate: false }); fitted = map.getZoom(); };
  fit();
  if (touch) map.on('zoomend', () => map.dragging[map.getZoom() > fitted ? 'enable' : 'disable']());
  const mapSize = new ResizeObserver(() => { map.invalidateSize({ animate: false }); fit(); });
  mapSize.observe($('map'));
  for (const [at, code, direction] of [[MSO, 'MSO', 'bottom'], [MXP, 'MXP', 'bottom']]) {
    L.circleMarker(at, { radius: 7, color: '#0a2547', weight: 3, fillColor: '#fff', fillOpacity: 1 }).addTo(map)
      .bindTooltip(code, { permanent: true, direction, offset: [0, 10], className: 'pin' });
  }
  const icon = L.divIcon({ className: 'plane-icon', iconSize: [34, 34], html: '<svg viewBox="0 0 24 24"><path fill="#0a2547" stroke="#fff" stroke-width=".8" d="M12 1.5c.9 0 1.5 1.2 1.5 3v4.6l8 5v2l-8-2.500v4.900l2.300 1.700v1.500L12 20.700l-3.800 1v-1.500l2.300-1.700v-4.900l-8 2.500v-2l8-5V4.500c0-1.800.6-3 1.500-3z"/></svg>' });
  const plane = L.marker(path[120], { icon, interactive: false, keyboard: false }).addTo(map);
  const place = (t, forward) => {
    const k = Math.min(path.length - 2, Math.floor(t * (path.length - 1))), f = t * (path.length - 1) - k;
    const [p, q] = [path[k], path[k + 1]];
    plane.setLatLng([p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]);
    const A = map.latLngToLayerPoint(p), B = map.latLngToLayerPoint(q);
    const svg = plane.getElement()?.firstElementChild;
    if (svg) svg.style.transform = `rotate(${Math.atan2(B.y - A.y, B.x - A.x) / rad + (forward ? 90 : -90)}deg)`;
  };
  place(0.5, true);
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const LEG = 16000;
    let frame = 0;
    const tick = (now) => {
      const leg = now / LEG, forward = Math.floor(leg) % 2 === 0, t = leg % 1;
      place(forward ? t : 1 - t, forward);
      frame = requestAnimationFrame(tick);
    };
    const mapWatch = new IntersectionObserver(([e]) => { cancelAnimationFrame(frame); if (e.isIntersecting) frame = requestAnimationFrame(tick); });
    mapWatch.observe($('map'));
  }
}

/* ---------- Checkout ---------- */

const dlg = $('checkout');
const ledgerOk = W.hasLedgerSupport(); // false in Firefox, Safari and on phones
let session = null;   // the connected wallet, from AbtWallet
let trip = null;      // null when the dialog was opened only to connect a wallet
let step = 1;
let accounts = null;  // Ledger accounts to choose from
let pairing = null;   // link that Ledger's desktop app opens to connect
let testSetup = false; // that link asks only for a test network account
let busy = false;
let run = 0;          // rises whenever the dialog closes, so late replies are ignored
let paid = null;
let recipientRun = 0;
let recipient = null; // where the payment goes, as shown to the visitor

let currency = 'eth';                // the visitor's choice, shared by the page and the checkout
let open = { eth: true };            // currencies that have an address
let request = null;                  // Bitcoin or Zcash payment being made, from AbtCoins
let watchRun = 0;

async function loadAddresses() {
  try {
    const r = await fetch(new URL('/config', WALLET_SETTINGS_URL), { cache: 'no-store', signal: AbortSignal.timeout(10000) });
    if (!r.ok) throw new Error(`Wallet settings ${r.status}`);
    const { addresses } = await r.json();
    const coin = (id) => (C.isTestAddress(id, addresses[id]?.address) ? addresses[id].address : null);
    return { eth: addresses.eth ? W.getAddress(addresses.eth.address) : DEFAULT_RECIPIENT, btc: coin('btc'), zec: coin('zec') };
  } catch (e) {
    // Never guess an address: the owner may have changed it.
    throw Object.assign(new Error('noRecipient', { cause: e }), { code: 'noRecipient' });
  }
}
const loadRecipient = async () => (await loadAddresses()).eth;

/* ---------- Currency picker, used on the page and in the checkout ---------- */

const coinIcon = (id) => `<svg class="coin-icon" aria-hidden="true"><use href="#c-${id}"/></svg>`;
const amountIn = (id, dollars) => (id === 'eth' ? `${eth(BigInt(dollars) * WEI_PER_DOLLAR)} ETH` : coinAmount(C.price(id, dollars), id));
const coinAmount = (units, id) => { const s = C.format(units); return `${lang === 'it' ? s.replace('.', ',') : s} ${C.coins[id].unit}`; };

// In the checkout, a currency without an address can't be chosen.
function pickerHtml(name, dollars) {
  return `<fieldset class="picker"><legend>${T.payWith}</legend><div>${['eth', 'btc', 'zec'].map((id) => {
    const off = !open[id];
    const detail = dollars == null ? T.tag[id] : off ? T.soon : amountIn(id, dollars);
    return `<label class="coin"><input type="radio" name="${name}" value="${id}"${id === currency ? ' checked' : ''}${off && dollars != null ? ' disabled data-off' : ''}>${coinIcon(id)}<b>${T.coin[id]}</b><small>${detail}</small></label>`;
  }).join('')}</div></fieldset>`;
}

function renderPaySection() {
  $('pay-picker').innerHTML = pickerHtml('page-coin');
  $('pay-eth').hidden = currency !== 'eth';
  $('pay-coin').hidden = currency === 'eth';
  if (currency === 'eth') return;
  const list = (items) => `<ul>${items.map((x) => `<li>${x}</li>`).join('')}</ul>`;
  const [how, about] = [T.how[currency], T.about[currency]];
  $('pay-coin').innerHTML = `<article class="card"><h3>${coinIcon(currency)}${how.title}</h3><p>${how.text}</p>${list(how.steps)}
    ${open[currency] ? `<a class="btn solid" href="#flights">${T.chooseFlight}</a>` : `<p class="msg info">${T.notOpen(T.coin[currency])}</p>`}</article>
    <article class="card"><h3>${currency === 'zec' ? '<svg class="icon" aria-hidden="true"><use href="#i-shield"/></svg>' : ''}${about.title}</h3><p>${about.text}</p>${list(about.points)}<p class="note">${about.note}</p></article>`;
}
function choose(id, picker) {
  currency = id;
  renderPaySection();
  if (dlg.open && step === 1) render();
  document.querySelector(`${picker} input:checked`)?.focus();
}
$('pay-picker').onchange = (e) => choose(e.target.value, '#pay-picker');

async function refreshOpen() {
  const found = await loadAddresses().catch(() => null);
  if (!found) return;
  const now = { eth: true, btc: Boolean(found.btc), zec: Boolean(found.zec) };
  if (now.btc === Boolean(open.btc) && now.zec === Boolean(open.zec)) return;
  open = now;
  const onPage = $('pay-picker').contains(document.activeElement);
  renderPaySection();
  if (onPage) document.querySelector('#pay-picker input:checked').focus();
  // Replace only the picker, so a click on Continue at this moment still counts.
  const picker = dlg.open && !busy && dlg.querySelector('.picker');
  if (picker) {
    const picking = picker.contains(document.activeElement);
    picker.outerHTML = pickerHtml('coin', trip.pax * PRICE);
    if (picking) dlg.querySelector('.picker input:checked')?.focus();
  }
}

const totalWei = () => BigInt(PRICE * trip.pax) * WEI_PER_DOLLAR;
const row = (k, v, cls = '') => `<div class="${cls}"><dt>${k}</dt><dd>${v}</dd></div>`;
const button = (act, text, cls) => `<button class="btn ${cls}" type="button" data-act="${act}">${text}</button>`;

const explorerFor = (id) => (currency === 'eth' || !trip ? `${W.network.explorer}/tx/${id}` : C.coins[currency].explorer(id));
function message(text, kind = 'error', hash, faucet) {
  const el = $('co-msg');
  el.hidden = !text;
  el.className = kind === 'info' ? 'msg info' : 'msg';
  el.textContent = text || '';
  if (hash) {
    const a = document.createElement('a');
    a.href = explorerFor(hash); a.target = '_blank'; a.rel = 'noopener'; a.textContent = short(hash);
    el.append(' ', a);
  }
  if (faucet) {
    const a = document.createElement('a');
    a.href = FAUCET; a.target = '_blank'; a.rel = 'noopener'; a.textContent = T.faucet;
    el.append(' ', a);
  }
}
const showError = (e) => { console.error(e); message(T.err[e?.code] || T.err.unknown, 'error', e?.hash, e?.code === 'insufficientFunds'); };

function render() {
  const byCoin = trip && currency !== 'eth';
  const dollars = trip ? trip.pax * PRICE : 0;
  const titles = { 1: T.review, 2: pairing ? (testSetup ? T.testTitle : T.appTitle) : accounts ? T.pickAccount : session ? T.connected : T.wallet, 3: byCoin ? T.sendTitle(T.coin[currency]) : T.confirm, 4: byCoin ? (paid ? T.received : T.thanks) : T.paid };
  $('co-title').textContent = titles[step];
  $('steps').hidden = !trip || step === 4;
  $('steps').innerHTML = (byCoin ? [[1, T.s1], [3, T.s3]] : [[1, T.s1], [2, T.s2], [3, T.s3]]).map(([n, s]) => `<li class="${n === step ? 'on' : n < step ? 'done' : ''}"${n === step ? ' aria-current="step"' : ''}>${s}</li>`).join('');
  const tripHtml = trip ? `<div class="trip card"><p>${longDate(trip.date)}, ${esc(trip.flight.number)}</p>${timesHtml(trip.flight)}</div>` : '';
  let body = '', foot = '';
  if (step === 1) {
    body = `${tripHtml}${pickerHtml('coin', dollars)}${currency === 'zec' ? `<p class="msg info private"><svg class="icon" aria-hidden="true"><use href="#i-shield"/></svg><span>${T.zecShort}</span></p>` : ''}
      <dl class="sum">${row(T.fare, `${trip.pax} × $${PRICE} = $${num(dollars)}`)}${row(T.feeRow, T.feeText)}${row(T.total, amountIn(currency, dollars), 'total')}</dl><p class="note">${T.rateFor(amountIn(currency, 1))}</p>`;
    foot = button('next', T.next, 'solid') + button('close', T.cancel, 'quiet');
  } else if (step === 2 && accounts) {
    body = accounts.map((a, i) => `<button class="choice" type="button" data-account="${i}"><span><b>${T.account(a.index + 1)}</b><small>${short(a.address)}</small></span><span data-balance="${i}">${a.balance == null ? '' : balanceText(a.balance)}</span></button>`).join('');
    foot = button('change', T.back, 'quiet');
  } else if (step === 2 && pairing) {
    body = `<ol class="how">${(testSetup ? [T.test1, T.test2, T.test3] : [T.app1, T.app2, T.app3]).map((x) => `<li>${x}</li>`).join('')}</ol><p class="note">${T.appNote}</p>`;
    foot = `<a class="btn solid" id="open-app" href="${esc(`ledgerlive://wc?uri=${encodeURIComponent(pairing)}`)}">${T.appOpen}</a>` + button('copy', T.appCopy, 'line') + button('change', T.back, 'quiet');
  } else if (step === 2 && session) {
    body = `<dl class="sum">${row({ ledger: T.ledger, ledgerApp: T.app, browser: T.browser }[session.kind], session.address)}</dl>`;
    foot = button('disconnect', T.disconnect, 'line') + button('close', T.done, 'solid');
  } else if (step === 2) {
    body = [...(WALLETCONNECT_PROJECT_ID ? [['ledgerApp', T.app, T.appSub]] : []), ['ledger', T.ledger, ledgerOk ? T.ledgerSub : T.ledgerNeeds, !ledgerOk], ['browser', T.browser, T.browserSub]].map(([k, a, b, off]) => `<button class="choice" type="button" data-pick="${k}"${off ? ' disabled data-off' : ''}><span><b>${a}</b><small>${b}</small></span><span aria-hidden="true">${off ? '' : '→'}</span></button>`).join('');
    foot = trip ? button('back', T.back, 'quiet') : '';
  } else if (step === 3 && byCoin) {
    body = request ? requestHtml() : `<p>${T.preparing}</p>`;
    foot = (request ? (request.shielded ? button('declare', T.declare, 'solid') : `<a class="btn solid" href="${esc(request.uri)}">${T.openWallet}</a>`) : '') + button('back', T.back, 'quiet');
  } else if (step === 4 && byCoin) {
    body = `<br>${tripHtml}<dl class="sum">${row(T.reference, request.reference)}${row(T.total, coinAmount(request.units, currency), 'total')}</dl>${paid ? `<p><a href="${explorerFor(encodeURIComponent(paid))}" target="_blank" rel="noopener">${T.tx}</a></p>` : `<p class="msg info">${T.declared}</p>`}`;
    foot = button('close', T.done, 'solid');
  } else if (step === 3) {
    body = `${tripHtml}<dl class="sum">${row(T.from, session.address)}${row(T.to, recipient ?? '…')}${row(T.network, T.networkName)}${row(T.total, `${eth(totalWei())} ETH`, 'total')}</dl>`;
    if (session.canPay === false) {
      body = `${tripHtml}<dl class="sum">${row(T.connected, session.address)}${row(T.total, `${eth(totalWei())} ETH`, 'total')}</dl><p class="msg info">${T.appNeedsTest}</p>`;
      foot = button('testSetup', T.testStart, 'solid') + button('close', T.done, 'quiet');
    } else foot = button('pay', T.pay(eth(totalWei())), 'solid') + button('change', T.change, 'quiet');
  } else {
    body = `<br>${tripHtml}<dl class="sum">${row(T.total, `${eth(totalWei())} ETH`, 'total')}</dl><p><a href="${W.network.explorer}/tx/${encodeURIComponent(paid)}" target="_blank" rel="noopener">${T.tx}</a></p>`;
    foot = button('close', T.done, 'solid');
  }
  $('co-body').innerHTML = body;
  $('co-foot').innerHTML = foot;
  message('');
}
const copyRow = (what, label, value) => `<div class="copy-row"><span><small>${label}</small><b>${value}</b></span><button class="icon-btn" type="button" data-copy="${what}" aria-label="${T.copy(label)}"><svg class="icon" aria-hidden="true"><use href="#i-copy"/></svg></button></div>`;
function requestHtml() {
  const { shielded, reference, address, units, uri } = request;
  const privacy = currency === 'zec' ? `<p class="note private"><svg class="icon" aria-hidden="true"><use href="#i-shield"/></svg><span>${shielded ? T.shieldedNote : T.publicNote}</span></p>` : '';
  return `<div class="request"><div class="qr" role="img" aria-label="${T.qrLabel}">${C.qrSvg(uri)}</div><div>
    ${copyRow('amount', T.sendExactly, coinAmount(units, currency))}${copyRow('address', T.to, esc(address))}${shielded ? copyRow('reference', T.memo, reference) : ''}</div></div>
    <p class="watch${shielded ? ' still' : ''}" id="watch" role="status">${shielded ? T.cantSee : T.watching}</p>
    <p class="note">${T.testOnly(C.coins[currency].name)}${C.coins[currency].faucet ? ` <a href="${C.coins[currency].faucet}" target="_blank" rel="noopener">${T.getTest}</a>` : ''}</p>${privacy}`;
}

const pause = (ms) => new Promise((done) => { setTimeout(done, ms); });
async function startRequest(previous) {
  const mine = ++watchRun;
  const coin = currency, dollars = trip.pax * PRICE;
  const here = () => mine === watchRun && dlg.open;
  let address;
  try {
    address = (await loadAddresses())[coin];
    if (!address) throw Object.assign(new Error('noRecipient'), { code: 'noRecipient' });
  } catch (e) {
    if (!here()) return;
    request = previous; // kept for the next try
    showError(e);
    $('co-foot').innerHTML = button('retry', T.retry, 'solid') + button('back', T.back, 'quiet');
    return;
  }
  if (!here()) return;
  // Coming back to the same payment keeps its amount, in case it was already sent.
  const same = previous?.coin === coin && previous.dollars === dollars && previous.address === address && !previous.done;
  request = same ? previous : C.createRequest(coin, address, dollars);
  render();
  if (request.shielded) return;
  const mineRequest = request;
  let misses = 0, seen = null;
  while (here()) {
    try {
      const found = await C.coins[coin].find(mineRequest);
      if (!here()) return;
      misses = 0;
      if (found && !seen) { seen = found; paid = found.id; mineRequest.done = true; go(4); message(T.waiting, 'info'); }
      if (found?.confirmed) { message(T.confirmed, 'info'); return; }
      if (!seen) $('watch').textContent = T.watching;
    } catch (e) {
      if (!here()) return;
      if (++misses === 3 && !seen) $('watch').textContent = T.watchTrouble;
    }
    await pause(8000);
  }
}

function go(n) {
  step = n;
  const previous = request;
  if (n === 3) request = null; // shown again only once its address is confirmed
  render();
  $('co-title').focus();
  if (n === 3 && currency !== 'eth') startRequest(previous);
  else if (n === 3 && session.canPay !== false) showRecipient();
  else if (n !== 4) watchRun++;
}
async function showRecipient() {
  const mine = ++recipientRun;
  const payButton = () => dlg.querySelector('[data-act=pay]');
  const here = () => mine === recipientRun && dlg.open && step === 3 && session && currency === 'eth';
  recipient = null;
  payButton().disabled = true;
  try {
    const address = await loadRecipient();
    if (here()) { recipient = address; render(); }
  } catch (e) {
    if (!here()) return;
    showError(e);
    payButton().outerHTML = button('retry', T.retry, 'solid');
  }
}
const balanceText = (wei) => `${Number(W.formatEther(wei)).toLocaleString(lang === 'it' ? 'it-IT' : 'en-US', { maximumFractionDigits: 4 })} ETH`;

function setBusy(on) {
  busy = on;
  dlg.setAttribute('aria-busy', on);
  dlg.querySelectorAll('button').forEach((b) => { b.disabled = on || 'off' in b.dataset; });
}
function openCheckout(t) {
  trip = t; paid = null; accounts = null;
  step = t ? 1 : 2;
  if (t && !open[currency]) currency = 'eth';
  refreshOpen();
  render();
  if (!dlg.open) dlg.showModal();
  $('co-title').focus();
}
function afterConnect() {
  accounts = null;
  renderWalletButton();
  if (trip && currency === 'eth') go(3); else dlg.close();
}

let appLibrary;
const loadAppLibrary = () => (appLibrary ??= new Promise((done, failed) => {
  const s = document.createElement('script');
  s.src = 'js/walletconnect.bundle.js?v=d3eefd42';
  s.onload = () => done(window.AbtWalletConnect);
  s.onerror = () => { appLibrary = undefined; s.remove(); failed(Object.assign(new Error('appOffline'), { code: 'appOffline' })); };
  document.head.append(s);
}));

async function connectApp(testOnly = false) {
  const mine = ++run;
  testSetup = testOnly;
  message(T.appStarting, 'info');
  setBusy(true);
  try {
    const lib = await loadAppLibrary();
    let mySession;
    const { uri, approved } = await lib.connectLedgerApp({
      projectId: WALLETCONNECT_PROJECT_ID, chainId: W.network.chainId, testOnly,
      onEnd: () => { if (session && session === mySession && !busy) { session = null; renderWalletButton(); if (dlg.open && step < 4) go(trip && step === 1 ? 1 : 2); } },
    });
    // Approved after the visitor went back or closed the dialog: end it again.
    approved.then((s) => { if (mine !== run) s.close(); }, () => {});
    if (mine !== run) return;
    setBusy(false);
    pairing = uri;
    go(2);
    mySession = await approved;
    if (mine !== run) return;
    pairing = null;
    session = mySession;
    afterConnect();
  } catch (e) {
    if (mine !== run) return;
    setBusy(false);
    pairing = null;
    go(2);
    showError(e);
  }
}

async function connect(kind) {
  if (kind === 'ledgerApp') return connectApp();
  const mine = run;
  message(kind === 'ledger' ? T.reading : T.connectingBrowser, 'info');
  setBusy(true);
  try {
    if (kind === 'ledger') {
      const found = await W.listLedgerAccounts();
      if (mine !== run) return;
      setBusy(false);
      accounts = found;
      go(2);
      found.forEach(async (a, i) => {
        a.balance = await W.balanceOf(a.address).catch(() => null);
        const el = dlg.querySelector(`[data-balance="${i}"]`);
        if (accounts === found && el && a.balance != null) el.textContent = balanceText(a.balance);
      });
    } else {
      const s = await W.connectBrowserWallet();
      if (mine !== run) return;
      session = s;
      setBusy(false);
      afterConnect();
    }
  } catch (e) {
    if (mine !== run) return;
    setBusy(false);
    showError(e);
  }
}

async function pay() {
  message({ ledger: T.approveLedger, ledgerApp: T.approveApp, browser: T.approveBrowser }[session.kind], 'info');
  setBusy(true);
  try {
    // The owner may have changed the address since it was shown.
    const latest = await loadRecipient();
    if (latest !== recipient) {
      setBusy(false);
      recipient = latest;
      render();
      message(T.recipientChanged);
      return;
    }
    const balance = await W.balanceOf(session.address).catch(() => null);
    if (balance != null && balance <= totalWei()) throw Object.assign(new Error('insufficientFunds'), { code: 'insufficientFunds' });
    paid = await session.send(recipient, totalWei());
  } catch (e) {
    setBusy(false);
    showError(e);
    return;
  }
  setBusy(false);
  go(4);
  const hash = paid;
  message(T.waiting, 'info');
  let text = T.confirmed, kind = 'info';
  try { await W.waitForReceipt(hash); } catch (e) { if (e.code === 'reverted') { text = T.err.reverted; kind = 'error'; } else text = T.slow; }
  if (step === 4 && paid === hash) message(text, kind);
}

dlg.onclick = (e) => {
  const b = e.target.closest('button');
  if (!b || busy) return;
  if (b.dataset.pick) return connect(b.dataset.pick);
  if (b.dataset.account) { session = W.useLedgerAccount(accounts[b.dataset.account]); return afterConnect(); }
  const act = b.dataset.act;
  if (b.dataset.copy) {
    const value = { amount: C.format(request.units), address: request.address, reference: request.reference }[b.dataset.copy];
    navigator.clipboard.writeText(value).then(() => message(T.copied, 'info'), () => message(value, 'info'));
  }
  if (act === 'next') go(currency !== 'eth' || session ? 3 : 2);
  if (act === 'declare') { request.done = true; go(4); }
  if (act === 'back') go(1);
  if (act === 'pay') pay();
  if (act === 'close') dlg.close();
  if (act === 'retry') go(3);
  if (act === 'testSetup') { session.close(); session = null; renderWalletButton(); go(2); connectApp(true); }
  if (act === 'copy') navigator.clipboard.writeText(pairing).then(() => message(T.appCopied, 'info'), () => message(pairing, 'info'));
  if (act === 'change' || act === 'disconnect') { run++; session?.close?.(); session = null; accounts = null; pairing = null; renderWalletButton(); go(2); }
};
// While a wallet has a payment open, closing would hide its outcome.
dlg.addEventListener('cancel', (e) => { if (busy) e.preventDefault(); });
dlg.addEventListener('change', (e) => { if (e.target.name === 'coin') choose(e.target.value, '#checkout'); });
dlg.addEventListener('close', () => { run++; watchRun++; accounts = null; pairing = null; busy = false; });

function renderWalletButton() {
  $('wallet-text').textContent = session ? short(session.address) : T.connect;
  $('wallet-btn').classList.toggle('on', Boolean(session));
}
$('wallet-btn').onclick = () => openCheckout(null);
document.querySelectorAll('[data-connect]').forEach((b) => { b.onclick = () => { session?.close?.(); session = null; renderWalletButton(); openCheckout(null); connect(b.dataset.connect); }; });

$('ledger-app').hidden = !WALLETCONNECT_PROJECT_ID;
if (!ledgerOk) { document.querySelector('[data-connect=ledger]').disabled = true; $('ledger-off').hidden = false; }

W.onBrowserAccountChange(() => {
  if (session?.kind !== 'browser' || busy) return;
  session = null; // the visitor changed account in the extension, so ask again
  renderWalletButton();
  if (dlg.open && step < 4) go(trip && step === 1 ? 1 : 2);
});

/* ---------- Contact, navigation ---------- */

const contactForm = $('contact-form');
const field = (name) => contactForm.elements.namedItem(name);
let askedJet = null; // the jet being asked about, or null for a general message
let sending = false;

function contactMessage(text) { $('ct-msg').hidden = !text; $('ct-msg').textContent = text; }
function openContact(jet = null) {
  askedJet = jet;
  $('ct-title').textContent = jet ? T.askTitle(jet.name) : T.contact;
  $('ct-message-label').textContent = jet ? T.askMessage : T.message;
  $('ct-subject-row').hidden = field('subject').disabled = Boolean(jet);
  $('ct-trip').hidden = field('date').disabled = field('passengers').disabled = !jet;
  field('date').min = isoLocal(new Date());
  if (jet) field('passengers').max = jet.seats;
  contactForm.hidden = false;
  $('ct-done').hidden = true;
  if (!sending) contactMessage('');
  $('contact').showModal();
  $('ct-title').focus();
}
document.querySelectorAll('[data-contact]').forEach((b) => { b.onclick = () => openContact(); });

contactForm.onsubmit = async (e) => {
  e.preventDefault();
  if (sending) return;
  const v = Object.fromEntries(new FormData(contactForm));
  const mail = {
    access_key: WEB3FORMS_ACCESS_KEY, from_name: 'AB&T Airlines website', name: v.name, email: v.email,
    subject: askedJet ? `Charter request: ${askedJet.name}` : v.subject,
    ...(askedJet && { jet: askedJet.name, travel_date: v.date || 'Not given', passengers: v.passengers }),
    message: v.message, botcheck: field('botcheck').checked,
  };
  sending = true;
  $('ct-send').disabled = true;
  $('ct-send').textContent = T.sending;
  contactMessage('');
  try {
    const r = await fetch('https://api.web3forms.com/submit', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(mail), signal: AbortSignal.timeout(20000),
    });
    const reply = await r.json().catch(() => ({}));
    if (!r.ok || !reply.success) throw Object.assign(new Error(`Web3Forms ${r.status}: ${reply.message ?? reply.body?.message ?? ''}`), { busy: r.status === 429 });
    field('message').value = field('subject').value = '';
    contactForm.hidden = true;
    $('ct-thanks').textContent = T.sent(mail.email);
    $('ct-done').hidden = false;
    $('ct-title').textContent = T.sentTitle;
    if ($('contact').open) $('ct-title').focus();
  } catch (err) {
    console.error(err);
    contactMessage(err.busy ? T.sendBusy : T.sendFailed);
  }
  sending = false;
  $('ct-send').disabled = false;
  $('ct-send').textContent = T.send;
};
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => { if (!busy) b.closest('dialog').close(); }));

// Mark the section in view in the navigation, and lift the app bar once the page scrolls.
const sectionWatch = new IntersectionObserver((entries) => entries.forEach((e) => {
  const a = document.querySelector(`#nav a[href="#${e.target.id}"]`);
  if (e.isIntersecting) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current');
}), { rootMargin: '-40% 0px -60%' });
document.querySelectorAll('#nav a').forEach((a) => sectionWatch.observe(document.querySelector(a.hash)));
new IntersectionObserver(([e]) => document.querySelector('.site-head').classList.toggle('raised', !e.isIntersecting)).observe(document.querySelector('.soon-bar'));

applyLanguage();
refreshOpen();
}
