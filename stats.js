// Statistik-Engine und Seiten-Darstellung (Spezifikation vom 02.12.2026).
// Alles hier ist reine Rechnung bzw. HTML-Text, ohne Zugriff auf Supabase oder das Dokument.
// Grundlage ist immer die Wurfliste eines Matches (calc() in index.html). Es werden nur Zähler gespeichert und addiert,
// nie fertige Prozentwerte.
(function (root) {
  'use strict';

  const REGS = { double: 'Double Out', master: 'Master Out', single: 'Straight Out', hcp: 'Vorsprung' };
  const THR = [40, 57, 60, 80, 95, 100, 120, 133, 140, 160, 171, 180];
  const GR = ['A+', 'A', 'A−', 'B+', 'B', 'B−', 'C+', 'C', 'C−', 'D+', 'D', 'D−'];
  const E = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

  // ---------- Regeln ----------
  // Reste, die mit einem einzigen Dart checkbar sind
  function inSet(r, rule) {
    if ((r >= 2 && r <= 40 && r % 2 === 0) || r === 50) return true;
    if (rule === 'double') return false;
    if (r >= 3 && r <= 60 && r % 3 === 0) return true;
    if (rule === 'master') return false;
    return (r >= 1 && r <= 20) || r === 25;
  }
  // Rest-Typ: immer das einfachste Feld (Single vor Double vor Triple). Bull 50 = Double, Bull 25 = Single
  function restType(r, rule) {
    if (rule === 'single' && (r <= 20 || r === 25)) return ['S', r];
    if (r === 50) return ['D', 25];
    if (r % 2 === 0 && r <= 40) return ['D', r / 2];
    return ['T', r / 3];
  }
  const isHcp = cfg => !!(cfg.sp && cfg.sp.some(x => x && x !== cfg.start));
  const regionOf = (cfg, rule) => isHcp(cfg) ? 'hcp' : rule;

  // ---------- Aufnahmen und Legs aus der Wurfliste ----------
  function prep(v, rule) {
    const rests = []; let rem = v.before;
    for (const [m, x] of v.d) { rests.push(rem); rem -= m * x; }
    let att = 0; for (const r of rests) if (inSet(r, rule)) att++;
    return { before: v.before, end: v.bust ? v.before : rem, sum: v.bust ? 0 : v.sum, bust: !!v.bust, win: !!v.win, d: v.d, rests, att, n: v.n };
  }
  // Ein Eintrag je Spieler und Leg (nur vollständig gespielte Legs)
  function legsOf(cfg, c, meta) {
    const n = c.P.length, pv = c.P.map(p => p.v.map(v => prep(v, p.rule)));
    let maxLeg = -1; c.P.forEach(p => p.v.forEach(v => { if (v.leg > maxLeg) maxLeg = v.leg; }));
    const out = c.P.map(() => []), lis = Array(n).fill(0), sets = Array(n).fill(0);
    let prevW = -1;
    for (let li = 0; li <= maxLeg; li++) {
      const vs = c.P.map((p, i) => pv[i].filter((x, k) => p.v[k].leg === li));
      const w = vs.findIndex(a => a.some(x => x.win));
      if (w < 0) break;
      const dec = (cfg.legs > 1 && lis.every(x => x === cfg.legs - 1)) || (cfg.sets > 1 && sets.every(x => x === cfg.sets - 1));
      const all = []; vs.forEach((a, i) => a.forEach(x => all.push([i, x]))); all.sort((a, b) => a[1].n - b[1].n);
      const seen = Array(n).fill(false); let first = -1;
      for (const [i, x] of all) {
        x.pun = seen.some((a, j) => j !== i && a);   // Gegner hatte in diesem Leg schon Leg-Darts
        if (first < 0 && x.end <= 170) first = i;     // wer zuerst im Finish-Bereich (bis 170) steht
        if (x.att > 0) seen[i] = true;
      }
      for (let i = 0; i < n; i++) {
        const p = c.P[i];
        out[i].push({
          gid: meta.id, gi: meta.gi, t: meta.t, li, i, name: p.name.trim(), key: p.name.trim().toLowerCase(), rule: p.rule, region: regionOf(cfg, p.rule),
          won: w === i, starter: li % n === i, dec, after: li > 0 && prevW !== i, first: first === i, gw: c.winner === i,
          vis: vs[i], pts: vs[i].reduce((a, x) => a + x.sum, 0), dr: vs[i].reduce((a, x) => a + x.d.length, 0)
        });
      }
      lis[w]++; if (lis[w] >= cfg.legs) { sets[w]++; lis.fill(0); }
      prevW = w;
    }
    return out;
  }
  // Legs einer Tabellenzeile (matches), mit Zwischenspeicher
  function recsOf(r, gi) {
    if (!r._L || r._Lgi !== gi) {
      r.c ??= root.calc(r.state.cfg, r.state.ev);
      r._L = legsOf(r.state.cfg, r.c, { id: r.id, gi, t: r.created_at ? new Date(r.created_at).getTime() : 0 }); r._Lgi = gi;
    }
    return r._L;
  }

  // ---------- Zähler ----------
  const bk = () => ({ p: 0, d: 0, a: 0, h: 0 });
  function tally(recs) {
    const T = {
      legs: 0, won: 0, lS: 0, lSw: 0, lA: 0, lAw: 0, pts: 0, dr: 0, f9p: 0, f9d: 0, vis: 0, hi: 0, hf: 0, att: 0, hit: 0, effN: 0, effD: 0, punN: 0, punD: 0,
      byT: { S: {}, D: {}, T: {} }, scP: 0, scD: 0, kp: [0, 0, 0], kc: [0, 0, 0], h1920: 0, v57: 0, trip: 0, boH: 0, boD: 0, convN: 0, convD: 0,
      best: null, worst: null, lavg: [], leaveN: 0, leaveD: 0, bust: 0, bustD: 0, cnt: THR.map(() => 0), seg: {}, bull: 0, miss: 0,
      cl: bk(), ot: bk(), rx: bk(), ro: bk(), rules: new Set(), gm: new Map()
    };
    for (const L of recs) {
      T.legs++; if (L.won) T.won++;
      if (L.starter) { T.lS++; if (L.won) T.lSw++; } else { T.lA++; if (L.won) T.lAw++; }
      T.rules.add(L.rule); T.gm.set(L.gid, L.gw);
      const avg = L.dr ? L.pts / L.dr * 3 : 0;
      if (L.dr) {
        T.lavg.push(avg);
        if (L.won && (!T.best || avg > T.best.avg)) T.best = { avg, darts: L.dr };
        if (!T.worst || avg < T.worst.avg) T.worst = { avg };
      }
      if (L.first) { T.convD++; if (L.won) T.convN++; }
      let legA = 0, legH = 0;
      L.vis.forEach((v, vi) => {
        const nd = v.d.length;
        T.pts += v.sum; T.dr += nd; T.vis++;
        if (vi < 3) { T.f9p += v.sum; T.f9d += nd; }
        T.hi = Math.max(T.hi, v.sum);
        if (v.win) T.hf = Math.max(T.hf, v.before);
        THR.forEach((x, k) => { if (x === 180 ? v.sum === 180 : v.sum >= x) T.cnt[k]++; });
        let bustPossible = false;
        v.d.forEach(([m, x], j) => {
          const r = v.rests[j], pt = v.bust ? 0 : m * x;
          T.kp[j] += pt; T.kc[j]++;
          if (m > 0 && (x === 19 || x === 20)) T.h1920++;
          if (m === 3) T.trip++;
          if (m === 0) T.miss++; else if (x === 25) T.bull++; else T.seg[x] = (T.seg[x] || 0) + 1;
          if (r <= (L.rule === 'single' ? 59 : 61)) bustPossible = true;
          if (inSet(r, L.rule)) {
            const hit = v.win && j === nd - 1, [t, f] = restType(r, L.rule), o = T.byT[t][f] ??= [0, 0];
            o[1]++; T.att++; legA++; if (hit) { o[0]++; T.hit++; legH++; }
          } else { T.boD++; if (m === 0) T.boH++; }
        });
        if (nd === 3 && v.d.every(([m, x]) => m > 0 && (x === 19 || x === 20))) T.v57++;
        if (v.att > 0) { T.effD++; if (v.win) T.effN++; if (v.pun) { T.punD++; if (v.win) T.punN++; } }
        if (v.end > 170) { T.scP += v.sum; T.scD += nd; }
        if (bustPossible) { T.bustD++; if (v.bust) T.bust++; }
        if (v.before <= 170 && !v.win && !v.bust) { T.leaveD++; if (inSet(v.end, L.rule)) T.leaveN++; }
      });
      const a = L.dec ? T.cl : T.ot; a.p += L.pts; a.d += L.dr; a.a += legA; a.h += legH;
      const b = L.after ? T.rx : T.ro; b.p += L.pts; b.d += L.dr;
    }
    T.games = T.gm.size; T.gwins = [...T.gm.values()].filter(Boolean).length;
    return T;
  }

  // ---------- Spiellevel ----------
  // hist(rows): rows in zeitlicher Reihenfolge. Liefert je Spieler und Bereich die Legs (Punkte, Darts, Spielnummer)
  function hist(rows) {
    const by = {}, idx = {};
    rows.forEach((r, gi) => {
      idx[r.id] = gi;
      recsOf(r, gi).forEach(arr => arr.forEach(x => { ((by[x.key] ??= {})[x.region] ??= []).push({ gi, pts: x.pts, dr: x.dr }); }));
    });
    return { by, idx };
  }
  function windowOf(H, key, region, gi) {
    const arr = (H && H.by[key] && H.by[key][region]) || [];
    return arr.filter(x => x.gi <= gi).slice(-100);
  }
  function summary(w) {
    let P = 0, D = 0; const g = {};
    w.forEach(x => { P += x.pts; D += x.dr; const o = g[x.gi] ??= { p: 0, d: 0, n: 0 }; o.p += x.pts; o.d += x.dr; o.n++; });
    let B = -1; Object.values(g).forEach(o => { if (o.n >= 3 && o.d) B = Math.max(B, o.p / o.d * 3); });
    const M = D ? P / D * 3 : 0, S = Math.max(B - M, 4);
    return { n: w.length, M, B, S, top: M + S / 2, step: S / 6, g };
  }
  function level(H, key, region, gi) {
    const w = windowOf(H, key, region, gi), s = summary(w), cur = s.g[gi];
    if (s.n < 10 || !cur || s.B < 0) return { n: s.n, grade: null };
    const avg = cur.d ? cur.p / cur.d * 3 : 0;
    let k = avg >= s.B - 1e-9 ? 2 : Math.floor((avg - s.top) / s.step + 1e-9);
    k = Math.max(-9, Math.min(2, k));
    return { n: s.n, grade: GR[2 - k], rank: -(2 - k), avg, M: s.M, B: s.B };
  }
  // Karte der Modus-Übersicht im Profil
  function form(H, key, region) {
    const all = (H && H.by[key] && H.by[key][region]) || [];
    if (!all.length) return null;
    const w = all.slice(-100), s = summary(w), t = summary(all);
    return { legs: all.length, form: s.M, total: t.M, best: s.B >= 0 ? s.B : null, a: s.B >= 0 ? s.top : null };
  }

  // ---------- Zahlenformat ----------
  const f1 = x => x.toFixed(1).replace('.', ','), f2 = x => x.toFixed(2).replace('.', ',');
  const sgn = (x, d) => (x < 0 ? '−' : '+') + Math.abs(x).toFixed(d).replace('.', ',');
  const V = (t, s, n, b) => ({ t, s: s || null, n, b });
  const pctv = (a, b) => b ? V(f1(a / b * 100) + ' %', a + '/' + b, a / b) : null;
  const avgv = (p, d) => d ? V(f1(p / d * 3), null, p / d * 3) : null;
  const intv = x => V(String(x), null, x);

  // ---------- Zeilen-Darstellung ----------
  function pick(vals, dir) {
    if (!dir || vals.length < 2) return -1;
    const ns = vals.map(v => v && typeof v.n === 'number' ? v.n : null), ok = ns.filter(x => x !== null);
    if (ok.length < 2) return -1;
    const top = dir > 0 ? Math.max(...ok) : Math.min(...ok);
    return ns.filter(x => x === top).length === 1 && new Set(ok).size > 1 ? ns.indexOf(top) : -1;
  }
  const cell = (v, cls) => v
    ? `<div class="v ${cls}">${E(v.t)}${v.s ? `<small>${E(v.s)}</small>` : ''}${v.b != null ? `<i class="cal"><b style="width:${Math.round(v.b * 100)}%"></b></i>` : ''}</div>`
    : `<div class="v ${cls}">–</div>`;
  function row(label, vals, dir, sub) {
    const n = vals.length, b = pick(vals, dir), lab = `${E(label)}${sub ? `<small>${E(sub)}</small>` : ''}`;
    if (n === 1) return `<div class="sr1"><span class="m">${lab}</span>${cell(vals[0], 'r')}</div>`;
    if (n === 2) return `<div class="sr">${cell(vals[0], 'l' + (b === 0 ? ' bst' : ''))}<div class="m">${lab}</div>${cell(vals[1], 'r' + (b === 1 ? ' bst' : ''))}</div>`;
    return `<div class="srn"><div class="m">${lab}</div><div class="vs" style="--n:${n}">${vals.map((v, i) => cell(v, 'c' + (b === i ? ' bst' : ''))).join('')}</div></div>`;
  }
  function names(list) {
    if (list.length === 1) return '';
    if (list.length === 2) return `<div class="sr nm"><div class="v l">${E(list[0])}</div><div class="m"></div><div class="v r">${E(list[1])}</div></div>`;
    return `<div class="srn nm"><div class="vs" style="--n:${list.length}">${list.map(x => `<div class="v c">${E(x)}</div>`).join('')}</div></div>`;
  }

  // ---------- Seiten ----------
  // ctx: { single: Gesamtstatistik?, sets: [..], lv: [Level je Spieler], dist: [Verteilung je Spieler] }
  function clutchV(T) {
    const a = T.cl, b = T.ot, parts = []; let n = null;
    if (a.d && b.d) { const d = a.p / a.d * 3 - b.p / b.d * 3; parts.push(sgn(d, 2) + ' Avg'); n = d; }
    if (a.a && b.a) { const d = (a.h / a.a - b.h / b.a) * 100; parts.push(sgn(d, 2) + ' % Checkout'); if (n === null) n = d; }
    return parts.length ? V(parts[0], parts[1], n) : null;
  }
  function medV(T) {
    if (!T.lavg.length) return null;
    const a = [...T.lavg].sort((x, y) => x - y), m = a.length >> 1, v = a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
    return V(f1(v) + ' Avg', a.length + ' Legs', v);
  }
  function page1(Ts, ctx) {
    const R = [], one = Ts.length === 1;
    const clutch = clutchV;
    if (ctx.single) {
      R.push(row('Spiele', Ts.map(T => intv(T.games)), 0), row('Siege', Ts.map(T => T.games ? V(String(T.gwins), pctv(T.gwins, T.games).t, T.gwins) : null), 0));
      R.push(row('Legs gewonnen', Ts.map(T => V(String(T.won), 'von ' + T.legs, T.won)), 0));
    } else {
      R.push(row('Sets', Ts.map((T, i) => ctx.cfg.sets > 1 ? intv(ctx.sets[i]) : null), 1), row('Legs', Ts.map(T => intv(T.won)), 1));
    }
    R.push(row('Average', Ts.map(T => avgv(T.pts, T.dr)), 1));
    R.push(row('First 9 Average', Ts.map(T => avgv(T.f9p, T.f9d)), 1));
    R.push(row('Checkout Rate gesamt', Ts.map(T => pctv(T.hit, T.att)), 1));
    R.push(row('Effective Checkout', Ts.map(T => pctv(T.effN, T.effD)), 1));
    R.push(row('Punish Quote', Ts.map(T => pctv(T.punN, T.punD)), 1));
    R.push(row('Höchste Aufnahme', Ts.map(T => T.vis ? intv(T.hi) : null), 1));
    R.push(row('Höchster Checkout', Ts.map(T => T.hf ? intv(T.hf) : null), 1));
    R.push(row('Clutch Faktor', Ts.map(clutch), 1));
    if (ctx.single) R.push(row('Spiellevel', ctx.dist.map(d => d ? V(d.t, d.s, null) : null), 0, 'Verteilung der Games'));
    else R.push(row('Spiellevel', ctx.lv.map(l => l && l.grade ? V(l.grade, l.n >= 100 ? 'letzte 100 Legs' : l.n + ' von 100 Legs', l.rank, l.n >= 100 ? null : l.n / 100) : null), 1, 'letzte 100 Legs'));
    return R.join('');
  }
  function page2(Ts, ctx) {
    const R = [], cd = (a, b) => b ? V(f1(a / b * 100) + ' %', a + '/' + b, a / b) : null;
    R.push(row('Scoring Average', Ts.map(T => avgv(T.scP, T.scD)), 1));
    [0, 1, 2].forEach(j => R.push(row(`Ø ${j + 1}. Dart ×3`, Ts.map(T => T.kc[j] ? V(f1(T.kp[j] / T.kc[j] * 3), null, T.kp[j] / T.kc[j]) : null), 1)));
    R.push(row('19/20-Trefferrate', Ts.map(T => pctv(T.h1920, T.dr)), 1));
    R.push(row('57/60-Trefferrate', Ts.map(T => pctv(T.v57, T.vis)), 1));
    R.push(row('Triple Rate', Ts.map(T => pctv(T.trip, T.dr)), 1));
    R.push(row('Bounce Out Rate', Ts.map(T => pctv(T.boH, T.boD)), -1));
    R.push(row('Leg-Siegrate', Ts.map(T => pctv(T.won, T.legs)), 1));
    R.push(row('Legs mit Anwurf', Ts.map(T => pctv(T.lSw, T.lS)), 1));
    R.push(row('Legs gegen Anwurf', Ts.map(T => pctv(T.lAw, T.lA)), 1));
    R.push(row('Leg-Konvertierung', Ts.map(T => pctv(T.convN, T.convD)), 1));
    R.push(row('Bestes Leg', Ts.map(T => T.best ? V(f1(T.best.avg) + ' Avg', T.best.darts + ' Darts', T.best.avg) : null), 1));
    R.push(row('Schlechtestes Leg', Ts.map(T => T.worst ? V(f1(T.worst.avg) + ' Avg', null, T.worst.avg) : null), 1));
    R.push(row('Median Leg', Ts.map(medV), 1, 'mittleres Leg, weniger anfällig für Ausreißer'));
    R.push(row('Leave-Qualität', Ts.map(T => pctv(T.leaveN, T.leaveD)), 1));
    R.push(row('Bust Rate', Ts.map(T => pctv(T.bust, T.bustD)), -1));
    R.push(row('Reaktion nach Leg-Verlust', Ts.map(T => T.rx.d && T.ro.d ? (d => V(sgn(d, 2) + ' Avg', null, d))(T.rx.p / T.rx.d * 3 - T.ro.p / T.ro.d * 3) : null), 1));
    return R.join('');
  }
  // Rest-Typen, die in den vorkommenden Modi vorkommen
  function typesOf(rules) {
    const t = new Set();
    if (rules.has('double')) t.add('D');
    if (rules.has('master')) { t.add('D'); t.add('T'); }
    if (rules.has('single')) { t.add('S'); t.add('D'); t.add('T'); }
    return ['S', 'D', 'T'].filter(x => t.has(x));
  }
  function fieldsOf(type, rules) {
    const rng = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
    if (type === 'S') return [...rng(1, 20), 25];
    if (type === 'D') return [...rng(rules.has('double') || rules.has('master') ? 1 : 11, 20), 25];
    return rules.has('master') ? [1, 3, 5, 7, 9, 11, 13, 14, 15, 16, 17, 18, 19, 20] : [7, 9, 11, 13, 14, 15, 16, 17, 18, 19, 20];
  }
  const fname = (t, f) => t === 'S' ? String(f) : t === 'D' && f === 25 ? 'Bull' : t + f;
  const TN = { S: 'Single', D: 'Double', T: 'Triple' };
  const tot = (T, t) => Object.values(T.byT[t]).reduce((a, [h, n]) => [a[0] + h, a[1] + n], [0, 0]);
  function heat(T, name, rules, showName) {
    return typesOf(rules).map(t => {
      const [h, a] = tot(T, t);
      const cells = fieldsOf(t, rules).map(f => {
        const o = T.byT[t][f] || [0, 0], p = o[1] ? o[0] / o[1] * 100 : null;
        const cl = p === null ? 'h0' : p === 0 ? 'h1' : p < 50 ? 'h2' : 'h3';
        return `<div class="hc ${cl}"><b>${fname(t, f)}</b><span>${p === null ? '–' : Math.round(p) + ' %'}</span><small>${p === null ? '' : o[0] + '/' + o[1]}</small></div>`;
      }).join('');
      return `<div class="hm"><div class="mute sm">${showName ? E(name) + ' · ' : ''}${TN[t]}-Reste · ${h}/${a}${a ? ' · ' + f1(h / a * 100) + ' %' : ''}</div><div class="hg">${cells}</div></div>`;
    }).join('');
  }
  function page3(Ts, ctx) {
    const R = [], rules = new Set(); Ts.forEach(T => T.rules.forEach(r => rules.add(r)));
    const label = rules.size === 1 ? REGS[[...rules][0]] : [...rules].map(r => REGS[r]).join(' / ');
    R.push('<h3 class="sh">Aufnahmen-Zähler</h3>');
    THR.forEach((x, k) => R.push(row(x === 180 ? '180' : x + '+', Ts.map(T => intv(T.cnt[k])), 1)));
    const ts = typesOf(rules);
    if (ts.length) {
      R.push(`<h3 class="sh">Checkout einzeln${label ? ' · ' + E(label) : ''}</h3>`);
      ts.forEach(t => R.push(row('Checkout ' + TN[t], Ts.map(T => { const [h, a] = tot(T, t); return pctv(h, a); }), 1)));
      R.push(`<h3 class="sh">Checkout-Heatmap${label ? ' · ' + E(label) : ''}</h3>`);
      Ts.forEach((T, i) => R.push(heat(T, ctx.names[i], T.rules.size ? T.rules : rules, Ts.length > 1)));
    }
    R.push('<h3 class="sh">Wurfverteilung · Anteil aller Darts</h3>');
    const sp = (T, c) => T.dr ? V(f1(c / T.dr * 100) + ' %', null, c / T.dr) : null;
    for (let f = 20; f >= 1; f--) R.push(row(String(f), Ts.map(T => sp(T, T.seg[f] || 0)), 0));
    R.push(row('Bull', Ts.map(T => sp(T, T.bull)), 0), row('Weg (0 Punkte)', Ts.map(T => sp(T, T.miss)), 0));
    return R.join('');
  }
  // ---------- Training (alleine, Legs): wie die Spielstatistik, ohne alles, was einen Gegner braucht ----------
  function tpage1(T, ctx) {
    const R = [];
    R.push(row('Gespielte Legs', [intv(T.legs)], 0), row('Average', [avgv(T.pts, T.dr)], 1), row('First 9 Average', [avgv(T.f9p, T.f9d)], 1));
    R.push(row('Checkout Rate gesamt', [pctv(T.hit, T.att)], 1), row('Effective Checkout', [pctv(T.effN, T.effD)], 1));
    R.push(row('Höchste Aufnahme', [T.vis ? intv(T.hi) : null], 1), row('Höchster Checkout', [T.hf ? intv(T.hf) : null], 1));
    R.push(row('Spiellevel', [ctx.dist ? V(ctx.dist.t, ctx.dist.s, null) : null], 0, 'Verteilung der Einheiten'));
    return R.join('');
  }
  function tpage2(T) {
    const R = [], one = f => [f(T)];
    R.push(row('Scoring Average', [avgv(T.scP, T.scD)], 1));
    [0, 1, 2].forEach(j => R.push(row(`Ø ${j + 1}. Dart ×3`, [T.kc[j] ? V(f1(T.kp[j] / T.kc[j] * 3), null, T.kp[j] / T.kc[j]) : null], 1)));
    R.push(row('19/20-Trefferrate', [pctv(T.h1920, T.dr)], 1), row('57/60-Trefferrate', [pctv(T.v57, T.vis)], 1), row('Triple Rate', [pctv(T.trip, T.dr)], 1));
    R.push(row('Bounce Out Rate', [pctv(T.boH, T.boD)], -1));
    R.push(row('Bestes Leg', [T.best ? V(f1(T.best.avg) + ' Avg', T.best.darts + ' Darts', T.best.avg) : null], 1));
    R.push(row('Schlechtestes Leg', [T.worst ? V(f1(T.worst.avg) + ' Avg', null, T.worst.avg) : null], 1));
    R.push(row('Median Leg', [medV(T)], 1), row('Bust Rate', [pctv(T.bust, T.bustD)], -1));
    return R.join('');
  }
  // rows: Trainingszeilen der Art "leg" als { id, created_at, state: { cfg, ev } } in zeitlicher Reihenfolge
  function trainData(rows, mode, per) {
    const H = hist(rows), key = rows.length ? rows[0].state.cfg.players[0].trim().toLowerCase() : '';
    const all = playerRecs(rows, key).filter(x => x.region === mode), recs = filterRecs(all, mode, per), T = tally(recs);
    const cnt = { A: 0, B: 0, C: 0, D: 0, na: 0 }, seen = new Set();
    recs.forEach(x => {
      if (seen.has(x.gid)) return; seen.add(x.gid);
      const l = level(H, x.key, x.region, x.gi); if (l.grade) cnt[l.grade[0]]++; else cnt.na++;
    });
    const n = cnt.A + cnt.B + cnt.C + cnt.D;
    const dist = n ? { t: `A ${cnt.A} · B ${cnt.B} · C ${cnt.C} · D ${cnt.D}`, s: cnt.na ? cnt.na + ' Einheiten ohne Level' : null } : null;
    const f = form(H, key, mode), modes = ['double', 'master', 'single'].filter(m => playerRecs(rows, key).some(x => x.region === m));
    return { T, ctx: { dist, names: [recs[0] ? recs[0].name : key] }, cards: f ? [{ g: mode, f }] : [], n: recs.length, empty: !recs.length, modes };
  }
  function trainHtml(d, page) { return page === 0 ? tpage1(d.T, d.ctx) : page === 1 ? tpage2(d.T) : page3([d.T], d.ctx); }

  const PAGES = [page1, page2, page3];
  const TITLES = ['Übersicht', 'Details', 'Zähler & Checkout'];

  // Kopfzeile "501 · Master Out · Best of 3 Sets"
  function header(cfg, c) {
    const rs = [...new Set(c.P.map(p => REGS[p.rule]))].join(' / '), hc = isHcp(cfg);
    const fmt = cfg.sets > 1 ? `Best of ${2 * cfg.sets - 1} Sets, First to ${cfg.legs} ${cfg.legs > 1 ? 'Legs' : 'Leg'}` : `First to ${cfg.legs} ${cfg.legs > 1 ? 'Legs' : 'Leg'}`;
    return `${cfg.start}${hc ? ' mit Vorsprung' : ''} · ${rs} · ${fmt}`;
  }

  // Alle drei Seiten eines Spiels. H = Historie (oder null), gi = Nummer des Spiels in der Historie
  function gameData(cfg, c, id, H, gi) {
    const recs = legsOf(cfg, c, { id, gi, t: 0 });
    const Ts = recs.map(tally);
    const lv = recs.map(r => r.length && H ? level(H, r[0].key, r[0].region, gi) : null);
    return { Ts, ctx: { cfg, sets: c.P.map(p => p.sets), lv, names: c.P.map(p => p.name.trim()) }, head: header(cfg, c) };
  }
  function gameHtml(d, page) {
    return names(d.ctx.names) + PAGES[page](d.Ts, d.ctx);
  }

  // ---------- Gesamtstatistik eines Spielers ----------
  function filterRecs(all, mode, per) {
    let r = all.filter(x => mode === 'all' || x.region === mode);
    if (per === 'y') { const y = new Date().getFullYear(); r = r.filter(x => x.t && new Date(x.t).getFullYear() === y); }
    else if (per !== 'all') r = r.slice(-per);
    return r;
  }
  function playerRecs(rows, key) {
    const out = [];
    rows.forEach((r, gi) => { recsOf(r, gi).forEach(arr => arr.forEach(x => { if (x.key === key) out.push(x); })); });
    return out;
  }
  function totalData(rows, H, key, mode, per) {
    const all = playerRecs(rows, key), recs = filterRecs(all, mode, per), T = tally(recs);
    const cnt = { A: 0, B: 0, C: 0, D: 0, na: 0 }, seen = new Set();
    recs.forEach(x => {
      if (seen.has(x.gid + '|' + x.region)) return; seen.add(x.gid + '|' + x.region);
      const l = level(H, x.key, x.region, x.gi); if (l.grade) cnt[l.grade[0]]++; else cnt.na++;
    });
    const n = cnt.A + cnt.B + cnt.C + cnt.D;
    const dist = n ? { t: `A ${cnt.A} · B ${cnt.B} · C ${cnt.C} · D ${cnt.D}`, s: cnt.na ? cnt.na + ' Games ohne Level' : null } : null;
    const cards = ['double', 'master', 'single', 'hcp'].map(g => ({ g, f: form(H, key, g) })).filter(x => x.f);
    return { T, ctx: { single: true, dist: [dist], names: [recs[0] ? recs[0].name : key] }, cards, n: recs.length, empty: !recs.length };
  }
  function totalHtml(d, page) { return PAGES[page]([d.T], d.ctx); }
  function cardsHtml(cards) {
    if (!cards.length) return '';
    return `<div class="mc">${cards.map(({ g, f }) => `<div class="card"><div class="mute sm">${REGS[g]}</div>
      <div class="kv"><div><span class="mute sm">Form (letzte 100 Legs)</span><b>${f1(f.form)}</b><span class="mute sm">${sgn(f.form - f.total, 1)} zum Gesamtaverage</span></div><div><span class="mute sm">Gesamtaverage</span><b>${f1(f.total)}</b></div>
      <div><span class="mute sm">Bester Game-Average</span><b>${f.best === null ? '–' : f1(f.best)}</b></div><div><span class="mute sm">A-Game ab</span><b>${f.a === null ? '–' : f1(f.a)}</b></div></div>
      <div class="mute sm" style="margin-top:8px">${f.legs} Legs${f.legs < 100 ? ` · Kalibrierung ${f.legs}/100` : ''}</div>${f.legs < 100 ? `<i class="cal"><b style="width:${f.legs}%"></b></i>` : ''}</div>`).join('')}</div>`;
  }

  // ---------- Spielvorstellung vor dem ersten Dart ----------
  function intro(rows, H, cfg, c) {
    const ps = c.P.map(p => ({ name: p.name.trim(), key: p.name.trim().toLowerCase(), rule: p.rule }));
    const D = ps.map(p => {
      const all = playerRecs(rows, p.key), reg = regionOf(cfg, p.rule);
      return { all: tally(all), m: tally(all.filter(x => x.region === reg)), f: form(H, p.key, reg), n: all.length };
    });
    if (!D.some(d => d.n)) return '<p class="mute">Noch keine Spielhistorie, das erste Spiel legt den Grundstein.</p>';
    // Beste Felder je nach Modus: Double Out nur Doppel, Master Out Doppel und Triple, Straight Out Single, Doppel und Triple
    const lab = (t, f) => t === 'S' ? 'S' + f : fname(t, f);
    const best = (T, rule) => {
      const out = [];
      typesOf(new Set([rule])).forEach(t => Object.entries(T.byT[t]).forEach(([f, o]) => { if (o[1] >= 3) out.push([t, +f, o[0] / o[1], o[1]]); }));
      return out.sort((a, b) => b[2] - a[2] || b[3] - a[3] || a[1] - b[1]).slice(0, 2);
    };
    const all = new Set(ps.map(p => p.rule)), ts = typesOf(all).join('');
    const bl = ts === 'D' ? 'Beste Doppel' : ts === 'DT' ? 'Beste Doppel/Triple' : 'Beste Felder';
    const ml = [...new Set(ps.map(p => REGS[regionOf(cfg, p.rule)]))].join(' / ');
    const R = [names(ps.map(p => p.name))];
    R.push(row('Average', D.map(d => d.f ? V(f1(d.f.form), d.f.legs + ' Legs', d.f.form) : null), 1, ml + ', letzte 100 Legs'));
    R.push(row('Siegrate', D.map(d => pctv(d.all.gwins, d.all.games)), 1, 'alle Spiele'));
    R.push(row('Checkout Rate', D.map(d => pctv(d.m.hit, d.m.att)), 1, ml));
    R.push(row(bl, D.map((d, i) => { const b = best(d.m, ps[i].rule).map(x => lab(x[0], x[1]) + ' ' + Math.round(x[2] * 100) + ' %'); return b.length ? V(b[0], b[1] || null, null) : null; }), 0, ml + ', ab 3 Versuchen'));
    R.push(row('Clutch Faktor', D.map(d => clutchV(d.m)), 1, ml));
    R.push(row('180er', D.map(d => d.n ? intv(d.all.cnt[11]) : null), 1));
    if (ps.length === 2) {
      const w = [0, 0];
      rows.forEach(r => {
        const cc = r.c ??= root.calc(r.state.cfg, r.state.ev); if (cc.winner === null || cc.winner < 0) return;
        const ks = cc.P.map(p => p.name.trim().toLowerCase()), a = ks.indexOf(ps[0].key), b = ks.indexOf(ps[1].key);
        if (a < 0 || b < 0 || a === b) return;
        if (cc.winner === a) w[0]++; else if (cc.winner === b) w[1]++;
      });
      if (w[0] + w[1]) R.push(row('Direkter Vergleich', w.map(x => V(String(x), x === 1 ? 'Sieg' : 'Siege', x)), 1));
    }
    return R.join('');
  }

  const api = { intro, inSet, restType, isHcp, prep, legsOf, recsOf, tally, hist, level, form, summary, windowOf, gameData, gameHtml, totalData, totalHtml, trainData, trainHtml, cardsHtml, filterRecs, playerRecs, header, TITLES, REGS, GR, THR };
  root.Stats = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
