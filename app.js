{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const gbp = x => '£' + Math.round(x).toLocaleString('en-GB');
const kgbp = x => Math.abs(x) >= 1000 ? '£' + (x / 1000).toFixed(Math.abs(x) >= 10000 ? 0 : 1) + 'k' : '£' + Math.round(x);
const sbn = (x, d = 1) => (x >= 0.05 ? '+' : x <= -0.05 ? '−' : '') + '£' + Math.abs(x).toFixed(d) + 'bn';
const spc = (x, d = 2) => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toFixed(d) + '%';
const pct = (x, d = 0) => (x * 100).toFixed(d) + '%';
const cls = x => x > 0.005 ? 'up' : x < -0.005 ? 'dn' : '';

const PRESETS = [
  { n: 'Current system', p: {} },
  { n: 'Fix the cliffs', p: { taper: false, hicbc: 'remove', childcare: 'taper' } },
  { n: 'Merge NI into income tax', p: { rb: 28, rh: 42, ra: 47, niMain: 0, niUpper: 0 } },
  { n: 'Full simplification', p: { rb: 28, rh: 42, ra: 47, niMain: 0, niUpper: 0, taper: false, hicbc: 'remove', childcare: 'taper', divMode: 'align', cgtMode: 'align', pensionRelief: 'flat30', sacrifice: 'none' } },
  { n: '50p top rate', p: { ra: 50 } },
  { n: '£20k allowance', p: { pa: 20000, hrt: 57700 } },
  { n: 'Flat 30% tax', p: { pa: 15000, hrt: 15000, rb: 30, rh: 30, ra: 30, niMain: 0, niUpper: 0, taper: false, hicbc: 'remove', childcare: 'taper', divMode: 'align', cgtMode: 'align', pensionRelief: 'flat30', sacrifice: 'none' } }
];
const SEL = {
  hicbc: [['current', 'Clawed back between £60k and £80k'], ['wide', 'Clawed back between £80k and £120k'], ['remove', 'No clawback']],
  childcare: [['cliff', 'Lost entirely above £100k'], ['taper', 'Tapered away from £100k to £150k'], ['none', 'No income limit']],
  pensionRelief: [['marginal', 'At your marginal rate (20/40/45%)'], ['flat30', 'Flat 30% for everyone'], ['flat25', 'Flat 25% for everyone']],
  sacrifice: [['uncapped', 'NI-free with no limit'], ['cap2k', 'NI-free up to £2,000 a year'], ['none', 'No NI advantage']],
  divMode: [['current', '10.75 / 35.75 / 39.35%'], ['align', 'Same as income tax rates']],
  cgtMode: [['current', '18 / 24%'], ['align', 'Same as income tax rates']],
  beh: [['static', 'None (static costing)'], ['central', 'Central'], ['high', 'High']]
};
const CTL = [
  { g: 'Income tax', open: true, items: [
    { k: 'pa', l: 'Personal allowance', min: 0, max: 30000, step: 10, f: gbp, h: 'Frozen at £12,570 until 2031' },
    { k: 'hrt', l: 'Higher rate starts at', min: 20000, max: 100000, step: 10, f: gbp },
    { k: 'art', l: 'Additional rate starts at', min: 60000, max: 250000, step: 10, f: gbp, h: 'Taxable income' },
    { k: 'rb', l: 'Basic rate', min: 0, max: 50, step: .5, f: x => x + '%' },
    { k: 'rh', l: 'Higher rate', min: 0, max: 60, step: .5, f: x => x + '%' },
    { k: 'ra', l: 'Additional rate', min: 0, max: 70, step: .5, f: x => x + '%' },
    { k: 'taper', t: 'c', l: 'Withdraw the allowance above £100k', h: '£1 lost per £2 earned: a hidden 60% band to £125,140' }] },
  { g: 'National Insurance', open: true, items: [
    { k: 'niMain', l: 'Employee NI, £12,570–£50,270', min: 0, max: 15, step: .5, f: x => x + '%', h: 'Self-employed Class 4 set 2 points lower' },
    { k: 'niUpper', l: 'Employee NI above £50,270', min: 0, max: 15, step: .5, f: x => x + '%' },
    { k: 'erRate', l: 'Employer NI rate', min: 0, max: 25, step: .5, f: x => x + '%' },
    { k: 'erThr', l: 'Employer NI threshold', min: 0, max: 20000, step: 100, f: gbp }] },
  { g: 'Cliffs and tapers', open: true, items: [
    { k: 'hicbc', t: 's', l: 'Child benefit' },
    { k: 'childcare', t: 's', l: 'Funded hours and Tax-Free Childcare', h: 'Either parent over £100k loses all of it' },
    { k: 'ucTaper', l: 'Universal Credit taper', min: 30, max: 80, step: 1, f: x => x + '%', h: 'Benefit withdrawn per £1 of net earnings' }] },
  { g: 'Reliefs and investment income', items: [
    { k: 'pensionRelief', t: 's', l: 'Pension tax relief' },
    { k: 'sacrifice', t: 's', l: 'Salary sacrifice into pensions', h: 'A £2,000 cap is legislated from April 2029' },
    { k: 'divMode', t: 's', l: 'Dividend tax rates' },
    { k: 'cgtMode', t: 's', l: 'Capital gains tax rates' }] },
  { g: 'Business and spending', items: [
    { k: 'ctMain', l: 'Corporation tax main rate', min: 10, max: 35, step: .5, f: x => x + '%', h: 'Small-profits rate stays 19% (or the main rate if lower)' },
    { k: 'vat', l: 'VAT standard rate', min: 10, max: 25, step: .5, f: x => x + '%' }] },
  { g: 'Behaviour assumptions', items: [
    { k: 'beh', t: 's', l: 'Behavioural response' },
    { k: 'etiScale', l: 'Taxable income elasticity, × central', min: 0, max: 2, step: .1, f: x => '×' + x.toFixed(1) },
    { k: 'migEl', l: 'Top-earner migration elasticity', min: 0, max: 1.5, step: .05, f: x => x.toFixed(2) },
    { k: 'cgtEl', l: 'Capital gains realisation elasticity', min: 0, max: 2, step: .1, f: x => x.toFixed(1) }] }
];

let P = { ...BASE, ...PRESETS[1].p }, hist = [], H = { route: 'emp', kids: 2, cc: true, sl: false, uc: false }, distMode = 'inc', R = null;

// ---- controls ----
function buildControls() {
  $('ctl').innerHTML = CTL.map(G => `<details class="g"${G.open ? ' open' : ''}><summary>${G.g}</summary>${G.items.map(c => {
    if (c.t === 'c') return `<div class="c" data-k="${c.k}"><label class="ck"><input type="checkbox" id="c_${c.k}"><span>${c.l}</span></label>${c.h ? `<div class="h">${c.h}</div>` : ''}</div>`;
    if (c.t === 's') return `<div class="c" data-k="${c.k}"><div class="r"><span>${c.l}</span></div><select id="c_${c.k}">${SEL[c.k].map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select>${c.h ? `<div class="h">${c.h}</div>` : ''}</div>`;
    return `<div class="c" data-k="${c.k}"><div class="r"><span>${c.l}</span><b id="v_${c.k}"></b></div><input type="range" id="c_${c.k}" min="${c.min}" max="${c.max}" step="${c.step}">${c.h ? `<div class="h">${c.h}</div>` : ''}</div>`;
  }).join('')}</details>`).join('');
  CTL.flatMap(G => G.items).forEach(c => {
    const el = $('c_' + c.k);
    el.addEventListener('pointerdown', snap, { passive: true });
    el.addEventListener('keydown', snap, { passive: true });
    el.addEventListener(c.t ? 'change' : 'input', () => {
      if (c.t === 's' || c.t === 'c') snap();
      P[c.k] = c.t === 'c' ? el.checked : c.t === 's' ? el.value : +el.value;
      schedule();
    });
  });
}
let snapped = false;
function snap() { if (!snapped) { hist.push({ ...P }); if (hist.length > 50) hist.shift(); snapped = true; setTimeout(() => snapped = false, 400); } }
function syncControls() {
  CTL.flatMap(G => G.items).forEach(c => {
    const el = $('c_' + c.k);
    if (c.t === 'c') el.checked = P[c.k]; else el.value = P[c.k];
    if (!c.t) $('v_' + c.k).textContent = c.f(P[c.k]);
    el.closest('.c').classList.toggle('chg', P[c.k] !== BASE[c.k]);
  });
}
function presetName() {
  const keys = Object.keys(BASE).filter(k => !['beh', 'etiScale', 'migEl', 'cgtEl'].includes(k));
  const hit = PRESETS.find(pr => keys.every(k => P[k] === (k in pr.p ? pr.p[k] : BASE[k])));
  return hit ? hit.n : null;
}
function applyPreset(pr) {
  hist.push({ ...P });
  const keep = { beh: P.beh, etiScale: P.etiScale, migEl: P.migEl, cgtEl: P.cgtEl };
  P = { ...BASE, ...pr.p, ...keep };
  schedule();
}

// ---- household controls ----
function buildHH() {
  const routes = [['emp', 'Employee'], ['se', 'Self-employed'], ['dir', 'Company director']];
  $('hRoute').innerHTML = routes.map(([k, t]) => `<button data-r="${k}">${t}</button>`).join('');
  $('hRoute').onclick = e => { const b = e.target.closest('button'); if (b) { H.route = b.dataset.r; drawCharts(); } };
  $('hKids').onchange = e => { H.kids = +e.target.value; drawCharts(); };
  $('hCC').onchange = e => { H.cc = e.target.checked; drawCharts(); };
  $('hSL').onchange = e => { H.sl = e.target.checked; drawCharts(); };
  $('hUC').onchange = e => { H.uc = e.target.checked; drawCharts(); };
  $('distMode').innerHTML = [['inc', 'By income'], ['type', 'By type of taxpayer']].map(([k, t]) => `<button data-m="${k}">${t}</button>`).join('');
  $('distMode').onclick = e => { const b = e.target.closest('button'); if (b) { distMode = b.dataset.m; renderDist(); } };
}

// ---- charts ----
let SK = null;
function drawCharts() {
  [...$('hRoute').children].forEach(b => b.setAttribute('aria-pressed', b.dataset.r === H.route));
  const cur = skyline(BASE, H), ref = skyline(P, H);
  SK = { cur, ref };
  drawSky(); drawNet();
}
function frame(el, m) {
  const svg = el.querySelector('svg'), W = el.clientWidth, Hh = el.clientHeight;
  return { svg, W, H: Hh, x0: m.l, x1: W - m.r, y0: m.t, y1: Hh - m.b, sx: y => m.l + y / 200000 * (W - m.l - m.r) };
}
function stepPath(pts, sx, sy) {
  let d = '';
  pts.forEach((p, i) => { const a = sx(p.y), b = sx(p.y + 500), v = sy(p.m); d += (i ? 'L' : 'M') + a.toFixed(1) + ',' + v.toFixed(1) + 'L' + b.toFixed(1) + ',' + v.toFixed(1); });
  return d;
}
function xTicks(f) {
  const step = f.W < 520 ? 50000 : 25000; let s = '';
  for (let y = 0; y <= 200000; y += step) s += `<text x="${f.sx(y)}" y="${f.H - 6}" text-anchor="${y === 0 ? 'start' : y === 200000 ? 'end' : 'middle'}">${y ? '£' + y / 1000 + 'k' : '£0'}</text>`;
  return s;
}
function drawSky() {
  if (!SK) return;
  const el = $('sky'), f = frame(el, { l: 40, r: 8, t: 44, b: 26 });
  const sy = m => f.y0 + (1 - Math.max(0, Math.min(1, m))) * (f.y1 - f.y0);
  let g = '';
  for (let v = 0; v <= 1.001; v += .2) g += `<line x1="${f.x0}" x2="${f.x1}" y1="${sy(v)}" y2="${sy(v)}" stroke="var(--line)"/><text x="${f.x0 - 6}" y="${sy(v) + 4}" text-anchor="end">${Math.round(v * 100)}%</text>`;
  const area = stepPath(SK.ref, f.sx, sy) + `L${f.sx(200000)},${sy(0)}L${f.sx(0)},${sy(0)}Z`;
  g += `<path d="${area}" fill="var(--acc)" opacity=".9"/>`;
  g += `<path d="${stepPath(SK.cur, f.sx, sy)}" fill="none" stroke="var(--cur)" stroke-width="1.6"/>`;
  // cliffs: jumps beyond 0–100%
  const flags = [];
  const add = (arr, who) => arr.forEach(p => { if ((p.m > 1.02 || p.m < -0.02) && Math.abs(p.jump) > 250) flags.push({ y: p.y, j: p.jump, who }); });
  add(SK.ref, 'ref');
  SK.cur.forEach(p => { if ((p.m > 1.02 || p.m < -0.02) && Math.abs(p.jump) > 250 && !flags.some(q => Math.abs(q.y - p.y) < 1000 && Math.abs(q.j - p.jump) < 50)) flags.push({ y: p.y, j: p.jump, who: 'cur' }); });
  let lastX = -1e9, row = 0;
  flags.sort((a, b) => a.y - b.y).forEach(q => {
    const x = f.sx(q.y + 250); row = x - lastX < 70 ? 1 - row : 0; lastX = x;
    const ty = 14 + row * 15, col = q.who === 'ref' ? 'var(--acct)' : 'var(--mut)';
    const lab = (q.j < 0 ? '−' : '+') + kgbp(Math.abs(q.j)).slice(0) + (q.who === 'cur' ? ' now' : '');
    g += `<line x1="${x}" x2="${x}" y1="${ty + 4}" y2="${f.y1}" stroke="${col}" stroke-width="1.5" stroke-dasharray="${q.who === 'cur' ? '3 3' : ''}"/><text x="${x}" y="${ty}" text-anchor="middle" style="fill:${col};font-weight:700">${lab}</text>`;
  });
  g += xTicks(f) + `<line x1="${f.x0}" x2="${f.x0}" y1="${f.y0}" y2="${f.y1}" stroke="var(--line)"/><line class="hl" x1="0" x2="0" y1="${f.y0}" y2="${f.y1}" stroke="var(--ink)" visibility="hidden"/>`;
  f.svg.innerHTML = g;
  hover(el, f, i => `<b>${gbp(SK.ref[i].y)}–${gbp(SK.ref[i].y + 500)}</b><br>Marginal rate: ${fm(SK.cur[i].m)} now, ${fm(SK.ref[i].m)} reform<br>Take-home: ${gbp(SK.cur[i].net)} → ${gbp(SK.ref[i].net)}`);
}
const fm = m => m > 1.5 || m < -0.5 ? 'cliff' : Math.round(m * 100) + '%';
function drawNet() {
  if (!SK) return;
  const el = $('net'), f = frame(el, { l: 46, r: 8, t: 10, b: 26 });
  const mx = Math.max(...SK.cur.map(p => p.net), ...SK.ref.map(p => p.net)) * 1.05;
  const st = mx > 150000 ? 50000 : mx > 60000 ? 25000 : 10000, sy = v => f.y1 - v / mx * (f.y1 - f.y0);
  let g = '';
  for (let v = 0; v <= mx; v += st) g += `<line x1="${f.x0}" x2="${f.x1}" y1="${sy(v)}" y2="${sy(v)}" stroke="var(--line)"/><text x="${f.x0 - 6}" y="${sy(v) + 4}" text-anchor="end">${v ? '£' + v / 1000 + 'k' : '£0'}</text>`;
  const line = a => a.map((p, i) => (i ? 'L' : 'M') + f.sx(p.y).toFixed(1) + ',' + sy(p.net).toFixed(1)).join('');
  g += `<path d="${line(SK.cur)}" fill="none" stroke="var(--cur)" stroke-width="1.6"/><path d="${line(SK.ref)}" fill="none" stroke="var(--acc)" stroke-width="3"/>`;
  g += xTicks(f) + `<line class="hl" x1="0" x2="0" y1="${f.y0}" y2="${f.y1}" stroke="var(--ink)" visibility="hidden"/>`;
  f.svg.innerHTML = g;
  hover(el, f, i => `<b>Gross ${gbp(SK.ref[i].y)}</b><br>Take-home now ${gbp(SK.cur[i].net)}<br>Reform ${gbp(SK.ref[i].net)} (${(SK.ref[i].net - SK.cur[i].net >= 0 ? '+' : '−') + gbp(Math.abs(SK.ref[i].net - SK.cur[i].net))})`);
}
function hover(el, f, html) {
  const tip = el.querySelector('.tip'), hl = el.querySelector('.hl');
  el.onpointermove = e => {
    const r = el.getBoundingClientRect(), x = e.clientX - r.left;
    if (x < f.x0 || x > f.x1) { el.onpointerleave(); return; }
    const i = Math.max(0, Math.min(SK.ref.length - 1, Math.floor((x - f.x0) / (f.x1 - f.x0) * 400)));
    hl.setAttribute('x1', x); hl.setAttribute('x2', x); hl.setAttribute('visibility', 'visible');
    tip.innerHTML = html(i); tip.hidden = false;
    const tw = tip.offsetWidth; tip.style.left = Math.max(0, Math.min(f.W - tw, x + 12 > f.W - tw ? x - tw - 12 : x + 12)) + 'px'; tip.style.top = (f.y0 + 6) + 'px';
  };
  el.onpointerleave = () => { tip.hidden = true; hl.setAttribute('visibility', 'hidden'); };
}

// ---- results ----
const REV = [['it', 'Income tax (excluding dividends)'], ['ni', 'Employee and self-employed NI'], ['er', 'Employer NI'], ['div', 'Dividend tax'], ['cgt', 'Capital gains tax'], ['ct', 'Corporation tax'], ['vat', 'VAT'], ['hicbc', 'Child benefit clawback'], ['cc', 'Childcare support withheld above £100k'], ['uc', 'Universal Credit (spending change, negative = costs more)'], ['fb', 'Growth feedback on receipts']];
function render() {
  R = run(P);
  syncControls();
  const name = presetName();
  [...$('presets').children].forEach((b, i) => b.setAttribute('aria-pressed', PRESETS[i].n === name));
  const tB = R.total(R.rows.base), tS = R.total(R.rows.stat) - tB, tD = R.total(R.rows.dyn) - tB;
  const I0 = incentives(BASE), I1 = incentives(P);
  // headline
  const isBase = name === 'Current system';
  let hl;
  if (isBase) hl = `Today's system raises £${tB.toFixed(0)}bn from these taxes, but hides a ${pct(I0.trap)} band above £100k and a ${kgbp(I0.loss)} childcare cliff at £100,000.`;
  else {
    const trapTxt = I1.trap < I0.trap - .05 ? `cuts the £100k trap to ${pct(I1.trap)}` : I1.trap > I0.trap + .05 ? `raises the £100k trap to ${pct(I1.trap)}` : `leaves the ${pct(I1.trap)} trap in place`;
    hl = `${name || 'This reform'} ${tD >= 0 ? 'raises' : 'costs'} £${Math.abs(tD).toFixed(1)}bn a year after behaviour (${sbn(tS)} on paper), ${trapTxt}, and moves long-run GDP ${spc(R.gLR)}.`;
  }
  $('headline').textContent = hl;
  // KPIs
  const gdp1 = GDP * (1 + R.gLR / 100), tot1 = tB + OTHER + tD;
  const pers = r => r.it + r.ni + r.div + r.cgt + r.vat + r.hicbc, bus = r => r.er + r.ct;
  const takeHome = R.groups.reduce((a, g) => a + g.tot, 0) - R.ucCost;
  const fl = R.flight.people;
  const kp = [
    ['Government revenue', sbn(tD), cls(tD), `${sbn(tS)} before behaviour`],
    ['Take-home income', sbn(takeHome), cls(takeHome), 'All taxpayers, before behaviour'],
    ['Consumer spending', sbn(R.dCreal), cls(R.dCreal), `Real terms, ${spc(R.dCreal / CONS * 100)}`],
    ['Long-run GDP', spc(R.gLR), cls(R.gLR), `Year one demand ${spc(R.gSR)}`],
    ['High-earner flight', Math.abs(fl) < 50 ? 'None' : Math.round(Math.abs(fl) / 100) * 100 >= 1000 ? (Math.round(Math.abs(fl) / 100) / 10).toFixed(1) + 'k ' + (fl > 0 ? 'leave' : 'stay') : Math.round(Math.abs(fl)).toLocaleString('en-GB') + (fl > 0 ? ' leave' : ' stay'), cls(-fl), Math.abs(fl) < 50 ? 'No change in the £200k+ group' : `${fl > 0 ? 'Fewer' : 'More'} of the ${Math.round(R.flight.base / 1000)}k earning £200k+, ${sbn(-R.flight.lostY)} of income`],
    ['Tax take, % of GDP', (tot1 / gdp1 * 100).toFixed(1) + '%', '', `Now ${((tB + OTHER) / GDP * 100).toFixed(1)}%. Personal ${(pers(R.rows.dyn) / gdp1 * 100).toFixed(1)}%, business ${(bus(R.rows.dyn) / gdp1 * 100).toFixed(1)}%`]
  ];
  $('kpis').innerHTML = kp.map(([l, v, c, s]) => `<div class="kpi"><div class="l">${l}</div><div class="v ${c}">${v}</div><div class="s">${s}</div></div>`).join('');
  $('mbar').innerHTML = `<div>Revenue<b>${sbn(tD)}</b></div><div>GDP<b>${spc(R.gLR)}</b></div><div>Tax/GDP<b>${(tot1 / gdp1 * 100).toFixed(1)}%</b></div>`;
  // revenue table
  const rows = REV.map(([k, n]) => { const b = R.rows.base[k], s = R.rows.stat[k], d = R.rows.dyn[k], c = d - b;
    return `<tr><td>${n}</td><td>${b.toFixed(1)}</td><td>${s.toFixed(1)}</td><td>${d.toFixed(1)}</td><td class="${cls(c)}">${sbn(c)}</td></tr>`; }).join('');
  $('rev').innerHTML = rows + `<tr class="tot"><td>Modelled taxes</td><td>${tB.toFixed(1)}</td><td>${(tB + tS).toFixed(1)}</td><td>${(tB + tD).toFixed(1)}</td><td class="${cls(tD)}">${sbn(tD)}</td></tr><tr><td>Other receipts (held fixed)</td><td>${OTHER}</td><td>${OTHER}</td><td>${OTHER}</td><td></td></tr><tr class="tot"><td>Total receipts</td><td>${(tB + OTHER).toFixed(0)}</td><td>${(tB + tS + OTHER).toFixed(0)}</td><td>${(tB + tD + OTHER).toFixed(0)}</td><td class="${cls(tD)}">${sbn(tD)}</td></tr>`;
  // growth
  const gr = [['Work and effort', R.gLab], ['Top-earner migration', R.gMig], ['Business investment', R.gCap], ['Employer NI and jobs', R.gEr], ['Long-run total', R.gLR], ['Year-one demand', R.gSR]];
  const gm = Math.max(.1, ...gr.map(x => Math.abs(x[1])));
  $('growth').innerHTML = gr.map(([n, v], i) => `<div class="nm"${i === 4 ? ' style="font-weight:700"' : ''}>${n}</div>${bar(v, gm, i === 4)}<div class="val ${cls(v)}">${spc(v)}</div><div class="pc">${sbn(v / 100 * GDP)}</div>`).join('');
  $('growthNote').textContent = `Roughly ${spc(R.gLR / 10, 3)} a year on the growth rate over a decade. Year-one demand is a temporary effect from changed spending.`;
  // incentives
  const inc = [
    ['Highest marginal rate, £100k–£125k', pct(I0.trap), pct(I1.trap), I1.trap < I0.trap - .005, I1.trap > I0.trap + .005, 'Above £100k the allowance taper adds 20 points. People in this band have the strongest reason to cut hours or sacrifice salary.'],
    ['Pay rise lost crossing £100k (2 under-5s in childcare)', I0.loss > 1 ? gbp(I0.loss) : 'None', I1.loss > 1 ? gbp(I1.loss) : 'None', I1.loss < I0.loss - 1, I1.loss > I0.loss + 1, 'Funded hours and Tax-Free Childcare vanish at £100,000 of adjusted net income.'],
    ['Pay needed to beat £99,999 (same family)', I0.be > 100500 ? gbp(I0.be) : 'Any rise', I1.be > 100500 ? gbp(I1.be) : I1.be ? 'Any rise' : 'Over £400k', (I1.be || 4e5) < (I0.be || 4e5) - 100, (I1.be || 4e5) > (I0.be || 4e5) + 100, 'The gross salary at which the family is finally better off than just under the cliff.'],
    ['Marginal rate at £70k with three children', pct(I0.hicbc), pct(I1.hicbc), I1.hicbc < I0.hicbc - .005, I1.hicbc > I0.hicbc + .005, 'Child benefit clawback stacks on the 42% higher rate. It is judged on one parent, so a two-earner family on £120k keeps it all.'],
    ['Marginal rate for a worker on Universal Credit at £18k', pct(I0.uc), pct(I1.uc), I1.uc < I0.uc - .005, I1.uc > I0.uc + .005, 'The UC taper applies to pay after tax and NI, so the combined rate on low earners exceeds most higher-rate taxpayers.'],
    ['Tax saved by incorporating, £60k of profit', gbp(I0.w60), gbp(I1.w60), Math.abs(I1.w60) < Math.abs(I0.w60) - 50, Math.abs(I1.w60) > Math.abs(I0.w60) + 50, 'Same cost to the business, paid as salary versus a small salary plus dividends. A gap rewards structuring over substance.'],
    ['Tax saved by incorporating, £150k of profit', gbp(I0.w150), gbp(I1.w150), Math.abs(I1.w150) < Math.abs(I0.w150) - 50, Math.abs(I1.w150) > Math.abs(I0.w150) + 50, 'Negative means salary is now the cheaper route.'],
    ['Tax saved being self-employed, £40k', gbp(I0.wSE), gbp(I1.wSE), Math.abs(I1.wSE) < Math.abs(I0.wSE) - 50, Math.abs(I1.wSE) > Math.abs(I0.wSE) + 50, 'No employer NI and lower Class 4 rates drive disguised employment and IR35 disputes.'],
    ['Net cost of £100 into a pension, £40k earner', gbp(I0.sac40), gbp(I1.sac40), false, false, 'Via salary sacrifice. Compare with the £110k line below.'],
    ['Net cost of £100 into a pension, £110k earner', gbp(I0.sac110), gbp(I1.sac110), Math.abs(I1.sac110 - I1.sac40) < Math.abs(I0.sac110 - I0.sac40) - 1, Math.abs(I1.sac110 - I1.sac40) > Math.abs(I0.sac110 - I0.sac40) + 1, 'Inside the 60% band a pension costs far less than for a basic-rate saver, so relief flows to the better off.'],
    ['Top rate: salary vs dividends vs gains', `${pct(I0.topSal)} / ${pct(I0.topDiv)} / ${pct(I0.topCGT)}`, `${pct(I1.topSal)} / ${pct(I1.topDiv)} / ${pct(I1.topCGT)}`, spread(I1) < spread(I0) - .005, spread(I1) > spread(I0) + .005, 'All-in rates including employer NI and corporation tax. The wider the spread, the more income is relabelled as gains.']
  ];
  $('inc').innerHTML = inc.map(([n, a, b, better, worse, why]) => `<tr><td>${n}</td><td>${a}</td><td>${b}${better ? '<span class="tag b">better</span>' : worse ? '<span class="tag w">worse</span>' : ''}</td><td>${why}</td></tr>`).join('');
  renderDist();
  drawCharts();
}
const spread = I => Math.max(I.topSal, I.topDiv, I.topCGT) - Math.min(I.topSal, I.topDiv, I.topCGT);
function bar(v, mx, strong) {
  const w = Math.min(50, Math.abs(v) / mx * 50), left = v >= 0 ? 50 : 50 - w;
  return `<div class="bar"><i style="left:${left}%;width:${w}%;background:${v >= 0 ? 'var(--pos)' : 'var(--acc)'};${strong ? '' : 'opacity:.85'}"></i></div>`;
}
function renderDist() {
  if (!R) return;
  [...$('distMode').children].forEach(b => b.setAttribute('aria-pressed', b.dataset.m === distMode));
  const items = distMode === 'inc' ? R.groups.map(g => [g.name, g.avg, g.pct, g.n]) :
    [['Employees', 'emp'], ['Self-employed', 'se'], ['Company directors', 'dir'], ['Pensioners', 'pen']].map(([n, k]) => [n, R.routes[k].avg, null, R.routes[k].n]);
  const mx = Math.max(50, ...items.map(x => Math.abs(x[1])));
  $('dist').innerHTML = items.map(([n, a, p, cnt]) => `<div class="nm">${n}</div>${bar(a, mx)}<div class="val ${cls(a)}">${(a >= 0.5 ? '+' : a <= -0.5 ? '−' : '') + gbp(Math.abs(a))}</div><div class="pc">${p == null ? cnt.toFixed(1) + 'm' : spc(p * 100, 1)}</div>`).join('');
  $('distNote').textContent = (distMode === 'inc' ? 'Right-hand column: change as a share of take-home income. ' : 'Right-hand column: number of taxpayers. ') + (R.ucCost ? `Plus ${sbn(R.ucCost)} a year to working Universal Credit households.` : '');
}

let raf = 0;
function schedule() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; render(); }); }

$('presets').innerHTML = PRESETS.map((pr, i) => `<button data-i="${i}">${esc(pr.n)}</button>`).join('');
$('presets').onclick = e => { const b = e.target.closest('button'); if (b) applyPreset(PRESETS[+b.dataset.i]); };
$('reset').onclick = () => { hist.push({ ...P }); P = { ...BASE }; schedule(); };
$('undo').onclick = () => { if (hist.length) { P = hist.pop(); schedule(); } };
buildControls(); buildHH(); render();
const ro = new ResizeObserver(() => { drawSky(); drawNet(); });
ro.observe($('sky')); ro.observe($('net'));
}
