// ===== Tax Skyline model engine (UK 2026/27, stylised) =====
const PT = 12570, UEL = 50270, SL2 = 29385, CB1 = 1407, CBn = 931, CC_MIN = 10575;
const GDP = 3100, CONS = 1600, OTHER = 438;
const TARGET = { it: 335, ni: 60, er: 140, div: 18, ctDir: 20 };
const BASE = {
  pa: 12570, hrt: 50270, art: 125140, rb: 20, rh: 40, ra: 45, taper: true,
  niMain: 8, niUpper: 2, erRate: 15, erThr: 5000,
  hicbc: 'current', childcare: 'cliff', pensionRelief: 'marginal', sacrifice: 'uncapped',
  divMode: 'current', cgtMode: 'current', ctMain: 25, vat: 20, ucTaper: 55,
  beh: 'central', etiScale: 1, migEl: 0.3, cgtEl: 1.0
};
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const pos = x => x > 0 ? x : 0;

// ---- population grid: taxpayer income bands (millions), stylised on HMRC SPI ----
const BANDS = [[12570,15000,2.6],[15000,20000,4.6],[20000,30000,8.6],[30000,40000,6.4],[40000,50000,4.6],[50000,60000,2.9],[60000,70000,1.7],[70000,80000,1.05],[80000,100000,1.25],[100000,125000,0.85],[125000,150000,0.42],[150000,200000,0.45],[200000,300000,0.28],[300000,500000,0.14],[500000,1000000,0.06]];
const GRID = [];
for (const [lo, hi, n] of BANDS) {
  const step = hi <= 150000 ? 500 : (hi - lo) / 25, k = Math.round((hi - lo) / step);
  for (let i = 0; i < k; i++) GRID.push({ y: lo + (i + .5) * (hi - lo) / k, w: n * 1e6 / k });
}
{ const a = 1.4, n = 0.026e6, k = 30; // Pareto top tail, mean ~£2.8m
  for (let i = 0; i < k; i++) { const q = (i + .5) / k; GRID.push({ y: 1e6 * Math.pow(1 - q, -1 / a) / 1.0, w: n / k }); } }

// archetype shares by income
const sh = y => {
  const pen = y < 30000 ? .26 : y < 50000 ? .15 : y < 100000 ? .08 : .05;
  const se = y < 50000 ? .10 : y < 150000 ? .08 : .06;
  const dir = y < 30000 ? .025 : y < 50000 ? .05 : y < 150000 ? .08 : .10;
  return { emp: 1 - pen - se - dir, se, dir, pen };
};
const kidSh = y => y < 25000 ? .22 : y < 150000 ? .36 : .32;
const CC_SH = .35, KIDS = 1.8, CC_VAL = 6500;
const portSh = y => y < 50000 ? .005 : y < 100000 ? .012 : y < 200000 ? .03 : y < 500000 ? .06 : y < 1e6 ? .10 : .16;
const penRate = y => y < 20000 ? .03 : y < 50000 ? .05 : y < 100000 ? .07 : y < 150000 ? .09 : .05;
const SAC_USERS = .3;
const ETI = y => y < 50000 ? .1 : y < 100000 ? .2 : y < 150000 ? .3 : y < 300000 ? .4 : .5;

// ---- rate helpers ----
function divRates(p) { return p.divMode === 'align' ? [p.rb, p.rh, p.ra] : [10.75, 35.75, 39.35]; }
function itCalc(NS, D, c, p) {
  const ANI = pos(NS + D - c);
  let PA = p.pa;
  if (p.taper && ANI > 100000) PA = pos(PA - (ANI - 100000) / 2);
  const marg = p.pensionRelief === 'marginal';
  const ns = pos(marg ? NS - c : NS);
  const nsT = pos(ns - PA), dT = pos(D - pos(PA - ns));
  const BB = pos(p.hrt - p.pa), AT = Math.max(BB, p.art);
  const edges = [0, BB, AT, Infinity], r = [p.rb, p.rh, p.ra], dr = divRates(p);
  const slice = (a, b, rates) => { let t = 0; for (let i = 0; i < 3; i++) t += pos(Math.min(b, edges[i + 1]) - Math.max(a, edges[i])) * rates[i] / 100; return t; };
  const nsTax = slice(0, nsT, r);
  const allow = Math.min(500, dT);
  const divTax = slice(nsT + allow, nsT + dT, dr);
  const credit = marg ? 0 : c * (p.pensionRelief === 'flat30' ? .30 : .25);
  return { it: nsTax - credit, div: divTax, ani: ANI };
}
const eeNI = (e, p) => p.niMain / 100 * pos(Math.min(e, UEL) - PT) + p.niUpper / 100 * pos(e - UEL);
const c4NI = (e, p) => pos(p.niMain - 2) / 100 * pos(Math.min(e, UEL) - PT) + p.niUpper / 100 * pos(e - UEL);
const erNI = (e, p) => p.erRate / 100 * pos(e - p.erThr);
function ctCalc(P, main) {
  const small = Math.min(19, main) / 100, m = main / 100;
  if (P <= 50000) return small * P;
  if (P >= 250000) return m * P;
  return m * P - (m - small) * 0.25 * (250000 - P);
}
const hicbcFrac = (a, p) => p.hicbc === 'current' ? clamp((a - 60000) / 20000, 0, 1) : p.hicbc === 'wide' ? clamp((a - 80000) / 40000, 0, 1) : 0;
const ccLossFrac = (a, p) => p.childcare === 'cliff' ? (a > 100000 ? 1 : 0) : p.childcare === 'taper' ? clamp((a - 100000) / 50000, 0, 1) : 0;
function sacFree(sac, p) { return p.sacrifice === 'uncapped' ? sac : p.sacrifice === 'cap2k' ? Math.min(sac, 2000) : 0; }

// ---- per-route tax on a representative person at income y ----
function route(r, y, p) {
  const o = { it: 0, div: 0, ni: 0, er: 0, ct: 0, fam: 0, relief: 0 };
  let ani = y;
  if (r === 'dir') {
    const sal = Math.min(y, p.pa), er = erNI(sal, p), P = pos(y - sal - er), ct = ctCalc(P, p.ctMain);
    const t = itCalc(sal, P - ct, 0, p);
    Object.assign(o, { it: t.it, div: t.div, er, ct }); ani = t.ani;
  } else {
    const D = portSh(y) * y, NS = y - D;
    const c = r === 'pen' ? 0 : penRate(y) * y;
    const t = itCalc(NS, D, c, p);
    o.it = t.it; o.div = t.div; ani = t.ani;
    if (r === 'emp') {
      const sac = 2 * penRate(y) * y, free = sacFree(sac, p);
      o.ni = SAC_USERS * eeNI(NS - free, p) + (1 - SAC_USERS) * eeNI(NS, p);
      o.er = SAC_USERS * erNI(NS - free, p) + (1 - SAC_USERS) * erNI(NS, p);
    } else if (r === 'se') o.ni = c4NI(NS, p);
  }
  if (r !== 'pen') {
    const ks = kidSh(y);
    o.hicbc = ks * .6 * (CB1 + (KIDS - 1) * CBn) * hicbcFrac(ani, p);
    o.ccLoss = ks * CC_SH * .7 * KIDS * CC_VAL * ccLossFrac(ani, p);
    o.fam = o.hicbc + o.ccLoss;
  } else { o.hicbc = 0; o.ccLoss = 0; }
  o.personal = o.it + o.div + o.ni + o.ct + o.fam;
  return o;
}
const ROUTES = ['emp', 'se', 'dir', 'pen'];

function behav(p) {
  if (p.beh === 'static') return { eti: 0, mig: 0, cgt: 0 };
  if (p.beh === 'high') return { eti: p.etiScale * 1.6, mig: p.migEl * 2.5, cgt: p.cgtEl * 1.4 };
  return { eti: p.etiScale, mig: p.migEl, cgt: p.cgtEl };
}

function aggregate(p, b0, dyn) {
  const bh = behav(p), H = 2500;
  const tot = { it: 0, div: 0, ni: 0, er: 0, ct: 0, hicbc: 0, ccLoss: 0, ti: 0, tiTop: 0, tiTop0: 0, wTop: 0, wTop0: 0, lostY: 0 };
  const groups = GROUPS.map(() => ({ d: 0, w: 0, net: 0 })), byRoute = { emp: { d: 0, w: 0 }, se: { d: 0, w: 0 }, dir: { d: 0, w: 0 }, pen: { d: 0, w: 0 } };
  for (const g of GRID) {
    const s = sh(g.y);
    for (const r of ROUTES) {
      const w = g.w * s[r]; if (!w) continue;
      let y1 = g.y, w1 = w;
      const tr = route(r, g.y, p);
      if (dyn && b0) {
        const tb = route(r, g.y, BASE);
        const mb = (route(r, g.y + H, BASE).personal - route(r, g.y - H, BASE).personal) / (2 * H);
        const mr = (route(r, g.y + H, p).personal - route(r, g.y - H, p).personal) / (2 * H);
        const e = ETI(g.y) * bh.eti * (r === 'dir' ? 1.5 : r === 'pen' ? .3 : 1);
        const ratio = clamp(Math.pow(Math.max(.05, 1 - mr) / Math.max(.05, 1 - mb), e), .75, 1.25);
        y1 = g.y * ratio;
        if (g.y >= 200000 && r !== 'pen') {
          const ab = tb.personal / g.y, ar = tr.personal / g.y;
          w1 = w * Math.exp(bh.mig * (Math.log(Math.max(.05, 1 - ar)) - Math.log(Math.max(.05, 1 - ab))));
        }
      }
      const t = (y1 === g.y) ? tr : route(r, y1, p);
      tot.it += w1 * t.it; tot.div += w1 * t.div; tot.ni += w1 * t.ni; tot.er += w1 * t.er; tot.ct += w1 * t.ct;
      tot.hicbc += w1 * t.hicbc; tot.ccLoss += w1 * t.ccLoss; tot.ti += w1 * y1;
      if (g.y >= 200000 && r !== 'pen') { tot.wTop += w1; tot.wTop0 += w; tot.tiTop += w1 * y1; tot.tiTop0 += w * g.y; tot.lostY += (w - w1) * y1; }
      if (!dyn && b0) { // static distribution
        const tb = route(r, g.y, BASE), d = tb.personal - tr.personal;
        const gi = GROUPS.findIndex(G => g.y < G[1]);
        groups[gi].d += w * d; groups[gi].w += w; groups[gi].net += w * (g.y - tb.personal);
        byRoute[r].d += w * d; byRoute[r].w += w;
      }
    }
  }
  for (const k in tot) if (!/^w|^ti|lostY/.test(k)) tot[k] /= 1e9;
  tot.groups = groups; tot.byRoute = byRoute;
  return tot;
}
const GROUPS = [['Under £20k', 20000], ['£20–30k', 30000], ['£30–50k', 50000], ['£50–80k', 80000], ['£80–100k', 100000], ['£100–150k', 150000], ['£150–300k', 300000], ['£300k+', Infinity]];
const MPC = [.9, .8, .7, .6, .5, .45, .35, .25];

let CAL = null;
function calibrate() {
  const raw = aggregate(BASE, null, false);
  CAL = { it: TARGET.it / raw.it, ni: TARGET.ni / raw.ni, er: TARGET.er / raw.er, div: TARGET.div / raw.div, ct: TARGET.ctDir / raw.ct, raw };
}

function cgtRate(p) { return p.cgtMode === 'align' ? (.1 * p.rb + .15 * p.rh + .75 * p.ra) / 100 : .234; }
const CT_M = 255, CT_S = 59.2; // other-company profit bases (£bn) giving ~£75bn
function run(p) {
  if (!CAL) calibrate();
  const b = aggregate(BASE, true, false), s = aggregate(p, true, false), d = aggregate(p, true, true);
  const bh = behav(p);
  const topRatio = d.tiTop0 ? d.tiTop / d.tiTop0 : 1;
  const r0 = .234, r1 = cgtRate(p);
  const cgtS = 17 * r1 / r0, cgtD = cgtS * Math.pow((1 - r1) / (1 - r0), bh.cgt) * topRatio;
  const tm = p.ctMain / 100, ts = Math.min(19, p.ctMain) / 100;
  const ctS = CT_M * tm + CT_S * ts, ctD = CT_M * tm * Math.pow((1 - tm) / .75, bh.eti ? .4 * bh.eti : 0) + CT_S * ts;
  const ucCost = .25 * (BASE.ucTaper - p.ucTaper);
  const groups = s.groups.map((g, i) => ({ name: GROUPS[i][0], avg: g.w ? g.d / g.w : 0, pct: g.net ? g.d / g.net : 0, tot: g.d * CAL.it / 1e9, n: g.w / 1e6 }));
  const routes = Object.fromEntries(Object.entries(s.byRoute).map(([k, v]) => [k, { avg: v.w ? v.d / v.w : 0, n: v.w / 1e6 }]));
  const dCnom = groups.reduce((a, g, i) => a + g.tot * MPC[i], 0) + ucCost;
  const S0 = 180 * 1.2 / .2, S1 = S0 * (1 + dCnom / CONS), vr = p.vat / 100;
  const vatS = vr / (1 + vr) * S0, vatD = vr / (1 + vr) * S1;
  const dCreal = dCnom - CONS * .675 * ((1 + vr) / 1.2 - 1);
  const gLab = .5 * ((d.ti - s.ti) + d.lostY) / 1e9 / GDP * 100;
  const gMig = -.7 * d.lostY / 1e9 / GDP * 100;
  const gCap = (.3 / .7) * .4 * (Math.log(1 - .5 * tm) - Math.log(1 - .5 * .25)) * 100;
  const L = a => ({ it: a.it * CAL.it, ni: a.ni * CAL.ni, er: a.er * CAL.er, div: a.div * CAL.div, ctd: a.ct * CAL.ct, hicbc: a.hicbc * CAL.it, cc: a.ccLoss * CAL.it });
  const B = L(b), S = L(s), D = L(d);
  const gEr = -.2 * (S.er - B.er) / GDP * 100;
  const gLR = gLab + gMig + gCap + gEr, gSR = .5 * dCreal / GDP * 100;
  const row = (X, cgt, ct, vat, uc) => ({ it: X.it, ni: X.ni, er: X.er, div: X.div, cgt, ct: ct + X.ctd, vat, hicbc: X.hicbc, cc: X.cc, uc });
  const rows = { base: row(B, 17, CT_M * .25 + CT_S * .19, 180, 0), stat: row(S, cgtS, ctS, vatS, -ucCost), dyn: row(D, cgtD, ctD, vatD, -ucCost) };
  rows.dyn.fb = .35 * (gCap + gEr) / 100 * GDP; rows.stat.fb = 0; rows.base.fb = 0;
  const total = r => Object.values(r).reduce((a, x) => a + x, 0);
  return { rows, total, groups, routes, dCnom, dCreal, gLab, gMig, gCap, gEr, gLR, gSR, ucCost,
    flight: { people: d.wTop0 - d.wTop, base: d.wTop0, lostY: d.lostY / 1e9 }, cgt: { r0, r1 } };
}

// ---- single household (for the skyline chart and incentive metrics) ----
function household(y, p, h) {
  let IT = 0, NI = 0, gross = y, ani = y, earn = y, ct = 0, er = 0;
  if (h.route === 'dir') {
    const sal = Math.min(y, p.pa); er = erNI(sal, p);
    const P = pos(y - sal - er); ct = ctCalc(P, p.ctMain);
    const t = itCalc(sal, P - ct, 0, p);
    IT = t.it + t.div; ani = t.ani; gross = sal + P - ct; earn = sal + P;
  } else {
    IT = itCalc(y, 0, 0, p).it; NI = h.route === 'se' ? c4NI(y, p) : eeNI(y, p);
  }
  const SL = h.sl ? .09 * pos(ani - SL2) : 0;
  const k = h.kids || 0;
  const CB = k ? CB1 + (k - 1) * CBn : 0, HI = CB * hicbcFrac(ani, p);
  const nCC = h.cc ? Math.min(k, 2) : 0;
  const CC = earn >= CC_MIN ? nCC * (h.uc ? 7000 : 9000) * (1 - ccLossFrac(ani, p)) : 0;
  let UC = 0;
  if (h.uc) { const M = 4800 + 6000 + k * 3514, WA = k ? 4932 : 0; UC = pos(M - p.ucTaper / 100 * pos(gross - IT - NI - WA)); }
  return { net: gross - IT - NI - SL - HI + CB + CC + UC, IT, NI, SL, HI, CB, CC, UC, ct, er };
}
function skyline(p, h, max = 200000, step = 500) {
  const out = [];
  let prev = household(0, p, h).net;
  for (let y = 0; y < max; y += step) {
    const n1 = household(y + step, p, h).net;
    out.push({ y, net: prev, m: 1 - (n1 - prev) / step, jump: n1 - prev });
    prev = n1;
  }
  return out;
}
const grossFromCost = (E, p) => { const r = p.erRate / 100; return E <= p.erThr ? E : (E + r * p.erThr) / (1 + r); };
function routeTax(E, p, r) {
  if (r === 'emp') { const g = grossFromCost(E, p); return itCalc(g, 0, 0, p).it + eeNI(g, p) + erNI(g, p); }
  if (r === 'se') return itCalc(E, 0, 0, p).it + c4NI(E, p);
  const h = household(E, p, { route: 'dir' }); return E - h.net;
}
function incentives(p) {
  const emp = { route: 'emp' }, fam = { route: 'emp', kids: 2, cc: true };
  const em = (y, h) => 1 - (household(y + 1000, p, h).net - household(y, p, h).net) / 1000;
  let trap = 0; for (let y = 100000; y < 125000; y += 1000) trap = Math.max(trap, em(y, emp));
  const n0 = household(99999, p, fam).net, loss = n0 - household(100001, p, fam).net;
  let be = null; for (let y = 100001; y <= 400000; y += 250) if (household(y, p, fam).net >= n0) { be = y; break; }
  const top = (p.ra + p.niUpper) / 100, er = p.erRate / 100, ctm = p.ctMain / 100;
  const sacCost = (y) => { const free = p.sacrifice === 'uncapped'; const dIT = p.pensionRelief === 'marginal' ? itCalc(y, 0, 0, p).it - itCalc(y, 0, 100, p).it : 100 * (p.pensionRelief === 'flat30' ? .3 : .25); const dNI = free ? eeNI(y, p) - eeNI(y - 100, p) : 0; return 100 - dIT - dNI; };
  return {
    trap, loss, be,
    hicbc: em(70000, { route: 'emp', kids: 3 }),
    uc: em(18000, { route: 'emp', kids: 2, uc: true }),
    w60: routeTax(60000, p, 'emp') - routeTax(60000, p, 'dir'),
    w150: routeTax(150000, p, 'emp') - routeTax(150000, p, 'dir'),
    wSE: routeTax(40000, p, 'emp') - routeTax(40000, p, 'se'),
    sac40: sacCost(40000), sac110: sacCost(110000),
    topSal: (top + er) / (1 + er), topDiv: ctm + (1 - ctm) * divRates(p)[2] / 100, topCGT: p.cgtMode === 'align' ? p.ra / 100 : .24
  };
}
if (typeof module !== 'undefined') module.exports = { run, BASE, household, skyline, incentives, calibrate, get CAL() { return CAL; } };
