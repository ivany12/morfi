/* Morfi · servicio: salón, pedidos, pedido/mesa, cobro, cocina */
'use strict';

/* ───────── salón: el local en realidad aumentada (vista isométrica) + lista ───────── */
let zonaSel = 0, planEdit = false, moving = null, salonVista = null, arRot = null, lastSelT = null, l3Yaw = null, l3View = null, l3Top = null;
// elegir una mesa = cambiar el pedido que se ve a la derecha (sin salir del plano); el primer toque agrega una entrada al historial, los siguientes la reemplazan
const selMesa = m => { const h = '#salon/' + encodeURIComponent(m); if (route.v === 'salon' && route.id) location.replace(h); else location.hash = h; };
// Mesas extra (la 6 y la 8): no existen hasta que se separa una de las dobles (1, 2, 3 o 19). Se guarda en settings.extras = [{ n, from }]
const l3On = () => window.Local3D && Local3D.usable(settings().zonas) ? Local3D : null;
/* Mesas con lugar propio: se ponen tocando el plano donde van (la 6, la 8 u otra). Se guardan en la mesa de la zona: px/py = centro en metros del local,
   pf = 'sq' cuadrada / 'rd' redonda / 'lg' larga (dos juntas), po = 'v' | 'h' (solo la larga), lib = 1 si se creó así. */
let placing = null, planLoose = new Set();
const isFreeT = t => !!t && typeof t.px === 'number' && typeof t.py === 'number';
const freeTable = n => { const s = settings(); for (let i = 0; i < s.zonas.length; i++) { const t = zonaTables(s.zonas[i], i, s.zonas).find(x => x.n === n && isFreeT(x)); if (t) return t; } return null; };
const freeRect = t => { const lg = t.pf === 'lg', hz = lg && t.po === 'h', w = hz ? 1.4 : .7, d = lg && !hz ? 1.4 : .7; return { x0: t.px - w / 2, x1: t.px + w / 2, y0: t.py - d / 2, y1: t.py + d / 2 }; };
const openMesas = () => DB.list('orders').filter(o => o.estado === 'abierta' && o.tipo === 'mesa');
const ghostN = n => { const L = l3On(); if (!L || !L.EXTRAS.includes(n) || freeTable(n)) return false; return !L.armedMap(settings(), openMesas())[n]; };
const pickMesa = m => ghostN(m) ? armExtra(m) : selMesa(m);
// vista 3D desde la caja: arrastrar o tocar las flechas gira la cámara sin rearmar el salón entero
let l3Draw = () => { }, l3Raf = 0;
const l3Clamp = y => Math.max(-125, Math.min(125, y));
const l3Go = (y, save) => { l3Yaw = l3Clamp(y); if (!l3Raf) l3Raf = requestAnimationFrame(() => { l3Raf = 0; l3Draw(); }); if (save) local.set('l3Yaw', Math.round(l3Yaw)); };
function camBind(el) {
  const w = $('#arw', el); if (!w) return;
  $$('[data-l3v]', el).forEach(b => b.onclick = () => { l3View = b.dataset.l3v; local.set('l3View', l3View); render(); });
  if ($('#l3t', el)) $('#l3t', el).onclick = () => { l3Top = innerWidth <= 760 ? (l3Top === 0 ? 180 : 0) : ({ 90: 180, 180: -90, '-90': 0, 0: 90 })[l3Top] ?? 90; local.set('l3Top', l3Top); render(); };
  if (l3View === 'top') { w.onclick = e => { const b = e.target.closest('[data-m]'); if (b) pickMesa(b.dataset.m); }; return; }
  let drag = null, moved = false;
  w.style.touchAction = 'pan-y';
  w.onpointerdown = e => { if (e.button) return; drag = { x: e.clientX, yaw: l3Yaw, id: e.pointerId }; moved = false; };
  w.onpointermove = e => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (!moved && Math.abs(dx) > 6) { moved = true; try { w.setPointerCapture(drag.id); } catch { } }
    if (moved) l3Go(drag.yaw - dx * (Local3D.HOME.hfov / Math.max(200, w.clientWidth)), false);
  };
  const end = () => { if (drag && moved) local.set('l3Yaw', Math.round(l3Yaw)); drag = null; setTimeout(() => { moved = false; }, 0); };
  w.onpointerup = end; w.onpointercancel = end;
  w.onclick = e => { if (moved) return; const b = e.target.closest('[data-m]'); if (b) pickMesa(b.dataset.m); };
  const step = d => $('#l3' + d, el) && ($('#l3' + d, el).onclick = () => l3Go(l3Yaw + (d === 'l' ? -35 : 35), true));
  step('l'); step('r');
  if ($('#l3c', el)) $('#l3c', el).onclick = () => l3Go(Local3D.HOME.yaw, true);
}
function armExtra(want) {
  const L = l3On(); if (!L) return;
  const ab = DB.list('orders').filter(o => o.estado === 'abierta' && o.tipo === 'mesa'), armed = L.armedMap(settings(), ab);
  const libre = e => !armed[e] && !freeTable(e);
  const n = want && L.EXTRAS.includes(want) && libre(want) ? want : L.EXTRAS.find(libre);
  if (!n) return toast('Ya están armadas la ' + L.EXTRAS.join(' y la '), 1);
  const srcs = L.SOURCES.filter(x => !Object.values(armed).includes(x)).sort((a, b) => ab.some(o => o.mesa === a) - ab.some(o => o.mesa === b));
  if (!srcs.length) return toast('No queda ninguna mesa doble para separar', 1);
  modal(`<h3>Armar la mesa ${esc(n)}</h3><p class="muted">Separás una de las mesas dobles: cada mitad queda como mesa aparte.</p>
    <div class="xm-list" role="group" aria-label="Mesa doble a separar">${srcs.map(x => { const o = ab.find(a => a.mesa === x); return `<button type="button" class="xm-b${o ? ' busy' : ''}" data-src="${esc(x)}"><b>${esc(x)}</b><span>${o ? 'ocupada' : 'libre'}</span></button>`; }).join('')}</div>
    <div class="btns"><button type="button" class="btn ghost" data-close>Cancelar</button></div>`, (m, close) => {
    $$('[data-src]', m).forEach(b => b.onclick = () => {
      const from = b.dataset.src; close();
      DB.put('settings', { ...settings(), id: 'main', extras: (settings().extras || []).filter(e => e.n !== n).concat([{ n, from }]) });
      toast(`Mesa ${n} armada (separada de la ${from})`); selMesa(n);
    });
  });
}
function joinExtra(n) {
  const e = (settings().extras || []).find(x => x.n === n); if (!e) return;
  DB.put('settings', { ...settings(), id: 'main', extras: settings().extras.filter(x => x.n !== n) });
  toast(`Mesa ${n} juntada de nuevo con la ${e.from}`); go('salon');
}
// sugerencia de número para una mesa nueva: la 6 o la 8 si están libres; si no, el que sigue
function suggestN() {
  const L = l3On(), s = settings(), armed = L ? L.armedMap(s, openMesas()) : {};
  const ex = L && L.EXTRAS.find(e => !armed[e] && !freeTable(e)); if (ex) return ex;
  const nums = allTables(s).map(n => parseInt(n, 10)).filter(n => !isNaN(n));
  return String((nums.length ? Math.max(...nums) : 0) + 1);
}
const startPlacing = o => { placing = { n: suggestN(), pf: 'sq', po: 'v', pos: null, z: zonaSel, moving: false, ...o }; render(); };
const zonasEditables = () => { const s = settings(); return s.zonas.map((zz, i) => ({ name: zz.name, cols: zz.cols, rows: zz.rows, tables: zonaTables(zz, i, s.zonas).map(t => ({ ...t })) })); };
const saveZonasNow = nz => DB.put('settings', { ...settings(), id: 'main', zonas: nz });
// deja la mesa n en el lugar elegido (la crea si no existe); devuelve false si algo no cierra
function putFree(n, zi, pos, pf, po, moving) {
  const L = l3On(), armed = L ? L.armedMap(settings(), openMesas()) : {}, nz = zonasEditables(), z = nz[zi];
  if (!n) { toast('Poné el número de la mesa', 1); return false; }
  const rec = nz.flatMap(x => x.tables).find(t => t.n === n), enZona = !!rec && z.tables.includes(rec);
  if (!moving && rec && !(enZona && L && L.EXTRAS.includes(n) && !armed[n] && !isFreeT(rec))) { toast(armed[n] ? `La mesa ${n} ya está armada (separada de una doble)` : `Ya existe la mesa ${n}`, 1); return false; }
  const f = { px: +pos.x.toFixed(3), py: +pos.y.toFixed(3), pf, po };
  if (rec) Object.assign(rec, f);
  else { const r = z.tables.length ? Math.max(...z.tables.map(t => t.r)) + 1 : 0; z.tables.push({ n, r, c: 0, shape: pf === 'rd' ? 'rd' : 'sq', size: 'l', lib: 1, ...f }); }
  saveZonasNow(nz); return true;
}
function quitFree(n) {
  const t = freeTable(n); if (!t) return;
  if (openMesas().some(o => o.mesa === n)) return toast(`La mesa ${n} tiene una venta abierta`, 1);
  confirmBox(`¿Sacar la mesa ${n} del plano?`, () => {
    const nz = zonasEditables();
    nz.forEach(z => { z.tables = z.tables.filter(x => !(x.n === n && x.lib)); z.tables.forEach(x => { if (x.n === n) { delete x.px; delete x.py; delete x.pf; delete x.po; } }); });
    saveZonasNow(nz); toast(`Mesa ${n} sacada del plano`); go('salon');
  }, 'Sacar');
}
const canMoveT = n => !!freeTable(n) || planLoose.has(n);
/* Plano de adentro: se reparte en toda la pantalla. Los elementos traen su lugar en metros (data-x/y/w/h, desde la esquina de arriba a la izquierda) y el grupo al que pertenecen
   (una mesa con sus bancos y sillas). Las mesas se achican un poco (PHI) y el CENTRO DE LA MESA de cada grupo se corre de forma lineal (c' = a + k·c), así las columnas y filas de mesas
   que están alineadas en el local quedan alineadas en pantalla, el plano queda centrado y entre una mesa y otra queda lugar libre. */
let fplRO = null;
const FPL_PHI = .88, FPL_KU = 2.4, FPL_KV = 1.7, FPL_M = .1, FPL_INF = .05;   // FPL_INF: cuánto más grande se dibuja cada mesa que su medida real
// mejor estiramiento k y desplazamiento a de un eje: cada grupo (ancla c, con a de largo hacia un lado y b hacia el otro) tiene que seguir adentro del borde (margen FPL_M) una vez movido a a + k·c
function fitAxis(items, Lm, kmax) {
  const lo = it => FPL_M + it.a, hi = it => Lm - FPL_M - it.b;
  let k = Infinity;
  items.forEach(i => items.forEach(j => { if (j.c > i.c + 1e-6) k = Math.min(k, (hi(j) - lo(i)) / (j.c - i.c)); }));
  k = isFinite(k) ? Math.min(kmax, Math.max(1, k)) : 1;
  let amin = -Infinity, amax = Infinity;
  items.forEach(i => { amin = Math.max(amin, lo(i) - k * i.c); amax = Math.min(amax, hi(i) - k * i.c); });
  return { k, a: isFinite(amin) && isFinite(amax) ? (amin + amax) / 2 : 0 };
}
function layoutFpl(stage) {
  const Rw = stage.clientWidth, Rh = stage.clientHeight, uw = +stage.dataset.uw, vh = +stage.dataset.vh;
  if (!Rw || !Rh || !uw || !vh) return;
  const els = [...stage.querySelectorAll('[data-g]')], G = {};
  els.forEach(e => {
    const x = +e.dataset.x, y = +e.dataset.y, w = +e.dataset.w, h = +e.dataset.h, g = G[e.dataset.g] || (G[e.dataset.g] = { l: 1e9, t: 1e9, r: -1e9, b: -1e9, tl: 1e9, tt: 1e9, tr: -1e9, tb: -1e9 });
    g.l = Math.min(g.l, x); g.t = Math.min(g.t, y); g.r = Math.max(g.r, x + w); g.b = Math.max(g.b, y + h);
    if (e.classList.contains('fm')) { g.tl = Math.min(g.tl, x); g.tt = Math.min(g.tt, y); g.tr = Math.max(g.tr, x + w); g.tb = Math.max(g.tb, y + h); }
  });
  const s = Math.min(Rw / uw, Rh / vh) * FPL_PHI, Wm = Rw / s, Hm = Rh / s;
  const gs = Object.values(G);
  gs.forEach(g => { const T = g.tl < g.tr; g.cx = T ? (g.tl + g.tr) / 2 : (g.l + g.r) / 2; g.cy = T ? (g.tt + g.tb) / 2 : (g.t + g.b) / 2; });
  const X = fitAxis(gs.map(g => ({ c: g.cx, a: g.cx - g.l, b: g.r - g.cx })), Wm, FPL_KU), Y = fitAxis(gs.map(g => ({ c: g.cy, a: g.cy - g.t, b: g.b - g.cy })), Hm, FPL_KV);
  gs.forEach(g => { g.dx = X.a + (X.k - 1) * g.cx; g.dy = Y.a + (Y.k - 1) * g.cy; });
  const rects = [];
  els.forEach(e => {
    const g = G[e.dataset.g], x = +e.dataset.x + g.dx, y = +e.dataset.y + g.dy, w = +e.dataset.w, h = +e.dataset.h;
    e.style.left = (x * s).toFixed(1) + 'px'; e.style.top = (y * s).toFixed(1) + 'px'; e.style.width = (w * s).toFixed(1) + 'px'; e.style.height = (h * s).toFixed(1) + 'px';
    if (e.classList.contains('fm') || e.classList.contains('bn') || e.classList.contains('ch')) rects.push({ x0: x, x1: x + w, y0: y, y1: y + h });
  });
  stage.style.setProperty('--s', s.toFixed(3) + 'px');
  stage._lay = { s, ku: X.k, kv: Y.k, au: X.a, av: Y.a, Wm, Hm, rects };
  if (stage._after) stage._after();
}
// poner o mover una mesa en el plano: se toca o se arrastra; la mesa fantasma se pone roja si pisa otra mesa o un banco.
// Se guarda el centro en metros del local (como si el plano no estuviera estirado), así la mesa queda entre las mismas vecinas aunque cambie el tamaño de pantalla.
function bindPlace(el, C) {
  const stage = $('.fpl', el), gh = stage && $('.gh', stage), ok = $('#plok', el), pn = $('#pln', el), hint = $('.pb-t span', el);
  if (!stage || !gh || !ok || !stage._lay) return;
  const dims = () => { const lg = placing.pf === 'lg', hz = lg && placing.po === 'h', g = 2 * FPL_INF; return { w: (hz ? 1.4 : .7) + g, h: (lg && !hz ? 1.4 : .7) + g }; };   // tal como se dibuja la mesa
  const hit = (r, q) => r.x0 < q.x1 + .03 && r.x1 > q.x0 - .03 && r.y0 < q.y1 + .03 && r.y1 > q.y0 - .03;
  const q5 = v => Math.round(v * 20) / 20;
  // centro en metros del plano ya estirado (0,0 = esquina de arriba a la izquierda) <-> centro guardado (mundo: x hacia la pared de los bancos, y desde la puerta)
  const toStage = p => { const L = stage._lay; return { cx: L.au + L.ku * (-p.x - C.u0), cy: L.av + L.kv * (p.y - C.v0) }; };
  const toBase = c => { const L = stage._lay; return { x: +(-(C.u0 + (c.cx - L.au) / L.ku)).toFixed(3), y: +(C.v0 + (c.cy - L.av) / L.kv).toFixed(3) }; };
  const fit = c => { const { w, h } = dims(), L = stage._lay; return { cx: Math.min(Math.max(q5(c.cx), w / 2 + .05), L.Wm - w / 2 - .05), cy: Math.min(Math.max(q5(c.cy), h / 2 + .05), L.Hm - h / 2 - .05) }; };
  const bad = c => { const { w, h } = dims(), r = { x0: c.cx - w / 2, x1: c.cx + w / 2, y0: c.cy - h / 2, y1: c.cy + h / 2 }; return stage._lay.rects.some(q => hit(r, q)); };
  const draw = c => {
    if (!c) { gh.hidden = true; ok.disabled = true; return; }
    const { w, h } = dims(), s = stage._lay.s, inv = bad(c);
    gh.hidden = false; gh.classList.toggle('bad', inv);
    gh.style.left = ((c.cx - w / 2) * s).toFixed(1) + 'px'; gh.style.top = ((c.cy - h / 2) * s).toFixed(1) + 'px'; gh.style.width = (w * s).toFixed(1) + 'px'; gh.style.height = (h * s).toFixed(1) + 'px';
    ok.disabled = inv || !placing.pos;
  };
  const at = e => { const R = stage.getBoundingClientRect(), s = stage._lay.s; return fit({ cx: (e.clientX - R.left) / s, cy: (e.clientY - R.top) / s }); };
  const num = () => pn ? pn.value.trim().toUpperCase() : placing.n;
  if (placing.pos) placing.pos = toBase(fit(toStage(placing.pos)));
  const redraw = () => draw(placing.pos ? toStage(placing.pos) : null);
  stage._after = redraw; redraw();
  let drag = false;
  stage.onpointerdown = e => { if (e.button) return; drag = true; try { stage.setPointerCapture(e.pointerId); } catch { } const c = at(e); placing.pos = toBase(c); hint.textContent = 'Arrastrá para ajustar el lugar'; draw(c); };
  stage.onpointermove = e => { if (drag) { const c = at(e); placing.pos = toBase(c); draw(c); } else if (!placing.pos && e.pointerType === 'mouse') draw(at(e)); };
  stage.onpointerup = stage.onpointercancel = () => { drag = false; };
  stage.onpointerleave = () => { if (!drag && !placing.pos) draw(null); };
  if (pn) {
    pn.oninput = () => { placing.n = num(); $('b', gh).textContent = placing.n; };
    pn.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); if (!ok.disabled) ok.click(); } };
  }
  $$('[data-pf]', el).forEach(b => b.onclick = () => { placing.n = num(); placing.pf = b.dataset.pf; render(); });
  if ($('#plrot', el)) $('#plrot', el).onclick = () => { placing.n = num(); placing.po = placing.po === 'h' ? 'v' : 'h'; render(); };
  if ($('#plsplit', el)) $('#plsplit', el).onclick = () => { placing = null; render(); armExtra(); };
  $('#plx', el).onclick = () => { placing = null; render(); };
  ok.onclick = () => {
    if (ok.disabled || !placing.pos) return;
    const n = placing.moving ? placing.n : num(), mv = placing.moving;
    if (!putFree(n, placing.z, placing.pos, placing.pf, placing.po, mv)) return;
    placing = null; toast(mv ? `Mesa ${n} movida` : `Mesa ${n} puesta en el plano`);
    if (mv) render(); else selMesa(n);
  };
}
const virtualMesa = (m, r) => ({ id: '', estado: 'abierta', tipo: 'mesa', canal: 'Salón', mesa: m, pax: r ? +r.pax || 0 : 0, mozo: ME.name, por: ME.name, items: [], pagos: [], creado: Date.now(), num: '', cliente: r && r.nombre ? { nombre: r.nombre, tel: r.tel || '' } : null, ...(r ? { resId: r.id } : {}) });
const shade = (hex, f) => '#' + [1, 3, 5].map(i => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * f))).toString(16).padStart(2, '0')).join('');
// Dibuja el piso de la zona en isométrico, con mesas y sillas en su lugar real y una etiqueta flotante anclada a cada mesa.
function arScene(z, tables, info, rot, accent, selT) {
  const U = 64, TH = .5, SL = .07, C = .93, S = .45, M = .55, T = .2, RX = Math.SQRT2 * C, RY = Math.SQRT2 * S;
  const cols = Math.max(1, z.cols || 0, ...tables.map(t => t.c + 1)), rows = Math.max(1, z.rows || 0, ...tables.map(t => t.r + 1));
  const [W, H] = rot % 2 ? [rows, cols] : [cols, rows];
  const rp = (x, y) => rot === 1 ? [rows - y, x] : rot === 2 ? [cols - x, rows - y] : rot === 3 ? [y, cols - x] : [x, y];
  const P = (x, y, zz = 0) => [(x - y) * C * U, (x + y) * S * U - zz * U];
  const pt = (x, y, zz) => P(x, y, zz).map(v => v.toFixed(1)).join(',');
  const PAL = { free: ['#ecece7', '#bdbdb5', '#96968f'], busy: [accent, shade(accent, .8), shade(accent, .62)], bill: ['#428df1', '#2f6fc4', '#22539a'], res: ['#a9bad2', '#8497b2', '#667892'] };
  const CH = ['#4a4a46', '#32312f', '#232220'];
  const box = (x0, y0, x1, y1, z0, z1, col, cls) =>
    `<polygon points="${pt(x0, y1, z0)} ${pt(x1, y1, z0)} ${pt(x1, y1, z1)} ${pt(x0, y1, z1)}" fill="${col[1]}"/>` +
    `<polygon points="${pt(x1, y0, z0)} ${pt(x1, y1, z0)} ${pt(x1, y1, z1)} ${pt(x1, y0, z1)}" fill="${col[2]}"/>` +
    `<polygon points="${pt(x0, y0, z1)} ${pt(x1, y0, z1)} ${pt(x1, y1, z1)} ${pt(x0, y1, z1)}" fill="${col[0]}"${cls ? ` class="${cls}"` : ''}/>`;
  const items = tables.map(t => {
    const [cx, cy] = rp(t.c + .5, t.r + .5), small = t.size === 's', half = small ? .3 : .42;
    const dirs = small ? (rot % 2 ? [[0, -1], [0, 1]] : [[-1, 0], [1, 0]]) : [[-1, 0], [1, 0], [0, -1], [0, 1]];
    return { t, cx, cy, half, round: t.shape === 'rd', I: info(t), chairs: dirs.map(([dx, dy]) => ({ x: cx + dx * (half + .2), y: cy + dy * (half + .2), dx, dy })) };
  });
  const chairSvg = (ch, lit) => {
    const s = .11, seat = box(ch.x - s, ch.y - s, ch.x + s, ch.y + s, 0, .26, CH);
    const o = .085, w = .025;
    const back = ch.dx ? box(ch.x + ch.dx * o - w, ch.y - s, ch.x + ch.dx * o + w, ch.y + s, 0, .5, CH) : box(ch.x - s, ch.y + ch.dy * o - w, ch.x + s, ch.y + ch.dy * o + w, 0, .5, CH);
    // persona sentada: cuerpo y cabeza en el color del estado de la mesa
    let who = '';
    if (lit) { const [bx, by] = P(ch.x, ch.y, .4), [hx, hy] = P(ch.x, ch.y, .66); who = `<g stroke="rgba(0,0,0,.45)" stroke-width=".8"><ellipse cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" rx="6.5" ry="9" fill="${lit[1]}"/><circle cx="${hx.toFixed(1)}" cy="${hy.toFixed(1)}" r="5" fill="${lit[0]}"/></g>`; }
    return ch.dx + ch.dy < 0 ? back + seat + who : seat + who + back;
  };
  const tableSvg = it => {
    const col = PAL[it.I.st], r = it.half;
    let g = `<g class="ar-t" data-m="${esc(it.t.n)}">` + box(it.cx - .06, it.cy - .06, it.cx + .06, it.cy + .06, 0, TH - SL, CH);
    if (it.round) {
      const [px, py] = P(it.cx, it.cy, TH), rx = r * RX * U, ry = r * RY * U, t = SL * U;
      g += `<path d="M${px - rx},${py} L${px - rx},${py + t} A${rx},${ry} 0 0 0 ${px + rx},${py + t} L${px + rx},${py} Z" fill="${col[1]}"/><ellipse class="tp" cx="${px}" cy="${py}" rx="${rx}" ry="${ry}" fill="${col[0]}"/>`;
    } else g += box(it.cx - r, it.cy - r, it.cx + r, it.cy + r, TH - SL, TH, col, 'tp');
    return g + '</g>';
  };
  const order = [];
  items.forEach(it => {
    // las sillas ocupadas (según personas de la mesa) se iluminan con el color del estado
    const sentados = it.I.o ? (it.I.o.pax || 1) : 0, orden = it.chairs.map((c, i) => i).sort((p, q) => (it.chairs[q].x + it.chairs[q].y) - (it.chairs[p].x + it.chairs[p].y));
    it.chairs.forEach((ch, i) => order.push({ k: ch.x + ch.y, svg: chairSvg(ch, orden.indexOf(i) < sentados ? PAL[it.I.st] : null) }));
    order.push({ k: it.cx + it.cy + .001, it });
  });
  order.sort((a, b) => a.k - b.k);
  // piso
  const fl = [[-M, -M], [W + M, -M], [W + M, H + M], [-M, H + M]];
  let floor = `<polygon points="${pt(W + M, -M, 0)} ${pt(W + M, H + M, 0)} ${pt(W + M, H + M, -T)} ${pt(W + M, -M, -T)}" fill="#0f0f0e"/><polygon points="${pt(-M, H + M, 0)} ${pt(W + M, H + M, 0)} ${pt(W + M, H + M, -T)} ${pt(-M, H + M, -T)}" fill="#171715"/>` +
    `<polygon points="${fl.map(p => pt(p[0], p[1], 0)).join(' ')}" fill="#1d1d1b" stroke="#3a3a37" stroke-width="1"/>`;
  let grid = '';
  for (let i = 0; i <= W; i++) grid += `<line x1="${P(i, 0)[0]}" y1="${P(i, 0)[1]}" x2="${P(i, H)[0]}" y2="${P(i, H)[1]}"/>`;
  for (let j = 0; j <= H; j++) grid += `<line x1="${P(0, j)[0]}" y1="${P(0, j)[1]}" x2="${P(W, j)[0]}" y2="${P(W, j)[1]}"/>`;
  floor += `<g stroke="rgba(255,255,255,.07)" stroke-width="1">${grid}</g>`;
  const br = .55; // esquinas tipo visor
  floor += `<g fill="none" stroke="${accent}" stroke-width="2.2" stroke-linecap="square">${fl.map(([x, y], i) => { const sx = x < 0 ? 1 : -1, sy = y < 0 ? 1 : -1; return `<polyline points="${pt(x + sx * br, y, 0)} ${pt(x, y, 0)} ${pt(x, y + sy * br, 0)}"/>`; }).join('')}</g>`;
  // sombras y alertas sobre el piso
  items.forEach(it => {
    const r = it.half + .06, o = .07;
    if (it.round) { const [px, py] = P(it.cx + o, it.cy + o, 0); floor += `<ellipse cx="${px}" cy="${py}" rx="${r * RX * U}" ry="${r * RY * U}" fill="rgba(0,0,0,.45)"/>`; }
    else floor += `<polygon points="${pt(it.cx - r + o, it.cy - r + o, 0)} ${pt(it.cx + r + o, it.cy - r + o, 0)} ${pt(it.cx + r + o, it.cy + r + o, 0)} ${pt(it.cx - r + o, it.cy + r + o, 0)}" fill="rgba(0,0,0,.45)"/>`;
    if (it.I.st === 'bill' || (it.I.st === 'busy' && it.I.m > 45)) { const [px, py] = P(it.cx, it.cy, 0); floor += `<ellipse class="ar-pulse" cx="${px}" cy="${py}" rx="${(it.half + .55) * RX * U}" ry="${(it.half + .55) * RY * U}" fill="none" stroke="${it.I.st === 'bill' ? '#428df1' : '#ff4d3d'}" stroke-width="2.5"/>`; }
  });
  // cuerpo, líneas guía y etiquetas
  let body = '', leaders = '', labels = '';
  const xs = [], ys = [];
  fl.forEach(([x, y]) => [0, -T].forEach(zz => { const [a, b] = P(x, y, zz); xs.push(a); ys.push(b); }));
  order.forEach(o => { if (o.it) { const [a, b] = P(o.it.cx, o.it.cy, TH + .95); xs.push(a - 46, a + 46); ys.push(b - 34); } });
  const vx = Math.min(...xs) - 14, vy = Math.min(...ys) - 44, vw = Math.max(...xs) + 14 - vx, vh = Math.max(...ys) + 16 - vy;
  order.forEach((o, idx) => {
    if (!o.it) { body += o.svg; return; }
    const it = o.it, I = it.I;
    body += `<g stroke="rgba(0,0,0,.35)" stroke-width=".7" stroke-linejoin="round">${tableSvg(it)}</g>`;
    const free = I.st === 'free', [tx, ty] = P(it.cx, it.cy, TH), [ax, ay] = P(it.cx, it.cy, TH + (free ? .42 : .85));
    const lc = { free: '#8a8a82', busy: accent, bill: '#428df1', res: '#a9bad2' }[I.st];
    leaders += `<line x1="${tx.toFixed(1)}" y1="${ty.toFixed(1)}" x2="${ax.toFixed(1)}" y2="${ay.toFixed(1)}" stroke="${lc}" stroke-width="1.4"/><circle cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="3" fill="${lc}"/>`;
    const late = I.st === 'busy' && I.m > 45;
    const inner = I.st === 'busy' || I.st === 'bill' ? `<span class="i"><b>${money(I.c.total)}</b><em>${I.st === 'bill' ? 'CUENTA · ' : ''}${I.m} min${I.o.pax ? ' · ' + I.o.pax + 'p' : ''}</em></span>` : I.st === 'res' ? `<span class="i"><b>${esc(I.r.hora)}</b><em>${esc(I.r.nombre)}</em></span>` : '';
    labels += `<button class="ar-lbl ${I.st}${late ? ' late' : ''}${selT != null && selT === it.t.n ? ' sel' : ''}" data-m="${esc(it.t.n)}" style="left:${((ax - vx) / vw * 100).toFixed(3)}%;top:${((ay - vy) / vh * 100).toFixed(3)}%;z-index:${10 + idx}" aria-label="Mesa ${esc(it.t.n)}"><span class="n">${esc(it.t.n)}</span>${inner}</button>`;
  });
  return { vw, vh, svg: `<svg viewBox="${vx.toFixed(1)} ${vy.toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Plano del local">${floor}${body}${leaders}</svg>`, labels };
}

VIEWFN.salon = el => {
  const s = settings();
  const zonas = s.zonas.length ? s.zonas : [{ name: 'Salón', tables: [] }];
  if (zonaSel >= zonas.length) zonaSel = 0;
  // la mesa elegida viaja en la dirección (#salon/<mesa>): se puede refrescar, volver atrás o mandar el enlace
  let selN = null; try { selN = route.id ? decodeURIComponent(route.id) : null; } catch { }
  const zOf = n => zonas.findIndex((zz, i) => zonaTables(zz, i, zonas).some(t => t.n === n));
  const selT = selN != null && zOf(selN) >= 0 ? selN : null;
  if (selT !== lastSelT) { lastSelT = selT; if (selT != null) zonaSel = zOf(selT); }
  const abiertas = DB.list('orders').filter(o => o.estado === 'abierta' && o.tipo === 'mesa');
  const hoy = dayKey(Date.now());
  const resHoy = DB.list('reservas').filter(r => r.fecha === hoy && ['pendiente', 'confirmada'].includes(r.estado));
  const tot = sum(abiertas, o => orderCalc(o).total);
  const z = zonas[zonaSel];
  const tables = zonaTables(z, zonaSel, zonas);
  let vista = salonVista || local.get('salonVista') || (innerWidth < 600 ? 'lista' : 'flat');
  if (vista !== 'lista') vista = 'flat';   // el 3D ya no se usa: lo que tenía guardado como "3D" pasa al plano
  if (arRot == null) arRot = +local.get('arRot') || 0;
  const info = t => {
    const o = abiertas.find(x => x.mesa === t.n);
    if (o) return { st: o.cuenta ? 'bill' : 'busy', o, c: orderCalc(o), m: mins(o.creado) };
    const r = resHoy.find(x => x.mesa === t.n);
    return r ? { st: 'res', r } : { st: 'free' };
  };
  const busyIn = zz => zonaTables(zz, zonas.indexOf(zz), zonas).filter(t => abiertas.some(o => o.mesa === t.n)).length;
  // local real de Shivo's en 3D (si el plano tiene sus mesas); las mesas extra (6 y 8) solo existen si se separó una doble
  const L3 = window.Local3D && Local3D.usable(zonas) ? Local3D : null;
  const armed = L3 ? L3.armedMap(s, abiertas) : {};
  const real3d = !!L3 && tables.some(t => L3.placed(t.n));
  // plano real de adentro: cada mesa en su lugar (las extra 6 y 8 solo aparecen si se separó una doble); si falta alguna, se usa la grilla
  // las mesas con lugar propio (px/py) se ven donde las puso; las que no tienen lugar en el plano se acomodan en el espacio libre
  const PL = L3 ? L3.plan(armed) : null, RP = PL ? PL.T : {};
  if (placing && (placing.z !== zonaSel || vista !== 'flat')) placing = null;
  const vis = tables.filter(t => (isFreeT(t) || !(L3 && L3.EXTRAS.includes(t.n) && !armed[t.n])) && !(placing && placing.moving && placing.n === t.n));
  const realIn = !!L3 && vis.some(t => RP[t.n] && !isFreeT(t));
  if (!realIn) placing = null;
  let placeCtx = null, placeBar = '';
  let main = '';
  if (planEdit) {
    const cols = Math.max(1, z.cols || 0, ...tables.map(t => t.c + 1)) + 1, rows = Math.max(1, z.rows || 0, ...tables.map(t => t.r + 1)) + 1;
    const cell = t => `<button class="mesa ${t.shape === 'rd' ? 'rd' : ''} ${t.size === 's' ? 'sm' : ''} ${moving === t.n ? 'moving' : ''}" data-m="${esc(t.n)}" style="grid-row:${t.r + 1};grid-column:${t.c + 1}"><b>${esc(t.n)}</b></button>`;
    const empties = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (!tables.some(t => t.r === r && t.c === c)) empties.push(`<button class="slot" data-r="${r}" data-c="${c}" style="grid-row:${r + 1};grid-column:${c + 1}">${moving ? 'mover acá' : '+'}</button>`);
    main = `<div class="plano edit" style="--c:${cols};--r:${rows}">${tables.map(cell).join('')}${empties.join('')}</div>`;
  } else if (vista === 'flat') {
    if (!tables.length) main = empty('Esta zona no tiene mesas', can('stock') ? 'Tocá “Editar plano” para armarla.' : '');
    else if (realIn) {
      // ADENTRO: las mesas con sus bancos de madera y sillas, en su lugar de verdad, ocupando toda la pantalla; sin heladera, mostrador ni 3D.
      // Orientación pedida por Ivan: la puerta arriba y la pared de las mesas 1, 2 y 3 a la izquierda, con las tres en vertical pegadas a ese borde.
      // El plano se estira para usar toda la pantalla: cada mesa con sus bancos y sillas se corre junta y queda lugar entre una y otra (layoutFpl).
      const pad = .1, inf = FPL_INF, CH = PL.CH, f3 = v => +v.toFixed(3);
      const SC = r => ({ u0: -r.x1, u1: -r.x0, v0: r.y0, v1: r.y1 });   // metros del local -> ejes de la pantalla (u: derecha, v: abajo)
      const chR = c => { const h = (c.s ? .34 : CH) / 2; return { x0: c.x - h, x1: c.x + h, y0: c.y - h, y1: c.y + h }; };   // las banquetas de las barras son más chicas que una silla
      const place = {}, sueltas = [];
      vis.forEach(t => { const r = isFreeT(t) ? freeRect(t) : RP[t.n]; if (r) place[t.n] = r; else sueltas.push(t); });
      const fijo = Object.keys(place).filter(n => !isFreeT(tables.find(t => t.n === n))).map(n => SC(place[n])).concat(PL.B.map(SC), PL.C.map(c => SC(chR(c))));
      const bu1 = Math.max(...fijo.map(r => r.u1)), bv0 = Math.min(...fijo.map(r => r.v0));
      // mesas que todavía no tienen lugar: quedan a la derecha, de a dos por fila, hasta que las muevas
      sueltas.forEach((t, k) => { const a = bu1 + .45 + (k % 2) * .95, b = bv0 + .3 + Math.floor(k / 2) * .95; place[t.n] = { x0: -(a + .7), x1: -a, y0: b, y1: b + .7 }; });
      planLoose = new Set(sueltas.map(t => t.n));
      const all = Object.values(place).map(SC).concat(PL.B.map(SC), PL.C.map(c => SC(chR(c))));
      const u0 = Math.min(...all.map(r => r.u0)) - pad, u1 = Math.max(...all.map(r => r.u1)) + pad, v0 = Math.min(...all.map(r => r.v0)) - pad, v1 = Math.max(...all.map(r => r.v1)) + pad;
      // cada mesa fija se mueve junto con sus bancos y sillas (la 6 u 8 separada, con la doble de la que salió); las mesas con lugar propio van solas
      const gT = t => isFreeT(t) || !RP[t.n] ? 'f' + t.n : 'g' + (armed[t.n] || t.n);
      const at = (r, g, gap = 0) => { const q = SC(r); return `data-g="${esc(g)}" data-x="${f3(q.u0 - gap - u0)}" data-y="${f3(q.v0 - gap - v0)}" data-w="${f3(q.u1 - q.u0 + 2 * gap)}" data-h="${f3(q.v1 - q.v0 + 2 * gap)}"`; };
      const bancos = PL.B.map(r => `<i class="bn ${SC(r).u1 - SC(r).u0 > SC(r).v1 - SC(r).v0 ? 'h' : 'v'}" ${at(r, 'g' + r.g)}></i>`).join('');
      // el respaldo queda del lado contrario a la mesa
      const sillas = PL.C.map(c => { const fx = -c.f[0], fy = c.f[1], b = Math.abs(fx) > Math.abs(fy) ? (fx > 0 ? 'l' : 'r') : (fy > 0 ? 't' : 'b'); return `<i class="ch ${c.c}${c.s ? ' st' : ''}"${c.s ? '' : ` data-b="${b}"`} ${at(chR(c), 'g' + c.g)}></i>`; }).join('');
      const mesasH = vis.map(t => {
        const q = place[t.n], I = info(t);
        const sub = I.st === 'busy' || I.st === 'bill' ? `<span class="fw">${esc(I.o.mozo || I.o.por || '')}</span>${I.o.pax ? `<i class="fp" title="Personas">${I.o.pax}</i>` : ''}` : I.st === 'res' ? `<span class="fw">${esc(I.r.hora)}</span>` : '';
        return `<button class="fm ${I.st}${t.pf === 'rd' ? ' rd' : ''}${Math.min(q.x1 - q.x0, q.y1 - q.y0) < .65 ? ' sm' : ''}${q.x1 - q.x0 > 1.6 * (q.y1 - q.y0) ? ' wd' : ''}${selT === t.n ? ' sel' : ''}" data-m="${esc(t.n)}" ${at(q, gT(t), inf)} aria-label="Mesa ${esc(t.n)}"><b>${esc(t.n)}</b>${sub}</button>`;
      }).join('');
      placeCtx = { u0, v0 };
      const PF = [['sq', 'Cuadrada'], ['rd', 'Redonda'], ['lg', 'Larga']];
      // mientras se pone una mesa, los controles reemplazan a las solapas de arriba: el plano no cambia de tamaño
      placeBar = placing ? `<div class="fx-pl" role="group" aria-label="Poner una mesa">
        <div class="pb-t"><b>${placing.moving ? 'Mover la mesa ' + esc(placing.n) : 'Mesa nueva'}</b><span>${placing.pos ? 'Arrastrá para ajustar el lugar' : 'Tocá en el plano dónde va'}</span></div>
        ${placing.moving ? '' : `<label class="pb-n">N° <input id="pln" value="${esc(placing.n)}" maxlength="6" autocomplete="off" autocapitalize="characters" aria-label="Número de la mesa"></label>`}
        <div class="pb-f" role="group" aria-label="Forma">${PF.map(([k, l]) => `<button type="button" class="${placing.pf === k ? 'on' : ''}" data-pf="${k}">${l}</button>`).join('')}${placing.pf === 'lg' ? '<button type="button" id="plrot" title="Girar la mesa" aria-label="Girar la mesa">↻</button>' : ''}</div>
        <div class="pb-a">${placing.moving || !(L3 && L3.SOURCES.length) ? '' : '<button type="button" class="pb-l" id="plsplit">Separar una doble</button>'}<button type="button" class="btn ghost" id="plx">Cancelar</button><button type="button" class="btn pri" id="plok" disabled>Poner acá</button></div></div>` : '';
      main = `<div class="fpl${placing ? ' placing' : ''}" role="group" aria-label="Mesas de adentro" data-uw="${f3(u1 - u0)}" data-vh="${f3(v1 - v0)}">${bancos}${sillas}${mesasH}${placing ? `<i class="gh${placing.pf === 'rd' ? ' rd' : ''}" hidden><b>${esc(placing.n)}</b></i>` : ''}</div>`;
    } else {
      // plano plano, como en Fudo: cada mesa en su lugar, roja si está ocupada y verde si está libre; la elegida lleva un aro amarillo
      const rs = [...new Set(tables.map(t => t.r))].sort((a, b) => a - b), cs = [...new Set(tables.map(t => t.c))].sort((a, b) => a - b);
      main = `<div class="flat" style="--c:${cs.length};--r:${rs.length}">${tables.map(t => {
        const I = info(t);
        const sub = I.st === 'busy' || I.st === 'bill' ? `<span class="fw">${esc(I.o.mozo || I.o.por || '')}</span>${I.o.pax ? `<i class="fp" title="Personas">${I.o.pax}</i>` : ''}` : I.st === 'res' ? `<span class="fw">${esc(I.r.hora)}</span>` : '';
        const gh = !!L3 && L3.EXTRAS.includes(t.n) && !armed[t.n] && !isFreeT(t);
        return `<button class="fm ${I.st}${gh ? ' ghost' : ''}${t.shape === 'rd' ? ' rd' : ''}${t.size === 's' ? ' sm' : ''}${selT === t.n ? ' sel' : ''}" data-m="${esc(t.n)}" style="grid-row:${rs.indexOf(t.r) + 1};grid-column:${cs.indexOf(t.c) + 1}" aria-label="Mesa ${esc(t.n)}${gh ? ' (sin armar)' : ''}"><b>${esc(t.n)}</b>${gh ? '<span class="fw">＋ armar</span>' : sub}</button>`;
      }).join('')}</div>`;
    }
  } else if (vista === 'local') {
    if (!tables.length) main = empty('Esta zona no tiene mesas', can('stock') ? 'Tocá “Editar plano” para armarla.' : '');
    else if (real3d) {
      // el local real en 3D: vista general desde arriba (por defecto) o desde la caja, como si la compu tuviera una cámara trasera
      if (l3View == null) l3View = local.get('l3View') === 'caja' ? 'caja' : 'top';
      if (l3Top == null) l3Top = [0, 90, 180, -90].includes(+local.get('l3Top')) && local.get('l3Top') != null ? +local.get('l3Top') : 90;
      if (l3Yaw == null) l3Yaw = +local.get('l3Yaw') || Local3D.HOME.yaw;
      const top = l3View === 'top', narrow = innerWidth <= 760, hh = new Date().getHours(), night = hh >= 20 || hh < 7;
      const sceneNow = () => Local3D.scene({ info, accent: s.color || '#f1bb00', selT, armed, cam: top ? (narrow ? { mode: 'top', yaw: l3Top === 180 ? 180 : 0, night, vw: 640, vh: 880, distP: 11.4 } : { mode: 'top', yaw: l3Top, night }) : { yaw: l3Yaw, night } });
      const sc = sceneNow();
      l3Draw = () => { const w = $('#arw'); if (!w || top) return; const q = sceneNow(); w.innerHTML = q.svg + q.labels + q.off; const f = $('#arf'); if (f) f.textContent = q.facing; };
      const vtog = `<div class="ar-vt" role="group" aria-label="Tipo de vista"><button type="button" data-l3v="top" class="${top ? 'on' : ''}">Vista general</button><button type="button" data-l3v="caja" class="${top ? '' : 'on'}">Desde la caja</button></div>`;
      const leg = '<div class="ar-leg"><span><i class="lg free"></i>Libre</span><span><i class="lg busy"></i>Ocupada</span><span><i class="lg bill"></i>Pidió la cuenta</span><span><i class="lg res"></i>Reservada</span></div>';
      main = top
        ? `<div class="ar real cam ovw"><div class="ar-hud"><b>El local</b><span>${sc.n} mesas · ${sc.busy} ocupadas</span></div>
        <div class="ar-tools">${vtog}<button type="button" id="l3t" title="Girar el plano un cuarto de vuelta">↻ Girar</button></div>
        <div class="ar-wrap" id="arw" style="aspect-ratio:${sc.vw}/${sc.vh};width:min(100%,calc((100vh - 192px) * ${(sc.vw / sc.vh).toFixed(4)}))">${sc.svg}${sc.labels}${sc.off}</div>${leg}</div>`
        : `<div class="ar real cam"><div class="ar-hud"><b>Desde la caja</b><span>${sc.n} mesas · ${sc.busy} ocupadas · mirás hacia <em id="arf">${sc.facing}</em></span></div>
        <div class="ar-tools">${vtog}<button id="l3l" aria-label="Mirar a la izquierda" title="Mirar a la izquierda">◀</button><button id="l3c" title="Volver a mirar a la puerta">Centrar</button><button id="l3r" aria-label="Mirar a la derecha" title="Mirar a la derecha">▶</button></div>
        <div class="ar-wrap" id="arw" style="aspect-ratio:${sc.vw}/${sc.vh};width:min(100%,calc((100vh - 232px) * ${(sc.vw / sc.vh).toFixed(4)}))">${sc.svg}${sc.labels}${sc.off}</div></div>
        <div class="legend"><span><i class="lg free"></i>Libre</span><span><i class="lg busy"></i>Ocupada</span><span><i class="lg bill"></i>Pidió la cuenta</span><span><i class="lg res"></i>Reservada</span><span>Arrastrá la imagen para mirar alrededor</span></div>`;
    } else {
      const sc = arScene(z, tables, info, arRot, s.color || '#f1bb00', selT);
      main = `<div class="ar"><div class="ar-hud"><b>${esc(z.name)}</b><span>${tables.length} mesas · ${busyIn(z)} ocupadas</span></div><div class="ar-tools"><button id="rot">Girar vista</button></div>
        <div class="ar-wrap" style="aspect-ratio:${sc.vw.toFixed(1)}/${sc.vh.toFixed(1)};width:min(100%,calc((100vh - 232px) * ${(sc.vw / sc.vh).toFixed(4)}))">${sc.svg}${sc.labels}</div></div>
        <div class="legend"><span><i class="lg free"></i>Libre</span><span><i class="lg busy"></i>Ocupada</span><span><i class="lg bill"></i>Pidió la cuenta</span><span><i class="lg res"></i>Reservada</span><span>Aro rojo: más de 45 min</span></div>`;
    }
  } else {
    const lst = zonas.flatMap((zz, zi) => zonaTables(zz, zi, zonas).filter(t => isFreeT(t) || !(L3 && L3.EXTRAS.includes(t.n) && !armed[t.n])).map(t => ({ t, zn: zz.name, I: info(t) })))
      .sort((a, b) => (a.I.st === 'free') - (b.I.st === 'free') || String(a.t.n).localeCompare(String(b.t.n), 'es', { numeric: true }));
    const EST = { free: 'Libre', busy: 'Ocupada', bill: 'Pidió la cuenta', res: 'Reservada' };
    main = `<div class="tbl-wrap"><table class="tbl click vlist"><tr><th>Mesa</th><th>Zona</th><th>Estado</th><th class="hide-m">Mozo</th><th class="r hide-m">Pers.</th><th class="r">Tiempo</th><th class="r">Total</th></tr>
      ${lst.map(({ t, zn, I }) => `<tr data-m="${esc(t.n)}" class="${I.st === 'free' ? 'anul' : ''}"><td class="n">${esc(t.n)}</td><td>${esc(zn)}</td><td>${I.st === 'bill' ? '<span class="pill warn">Cuenta</span>' : I.st === 'busy' ? '<span class="pill ok">Ocupada</span>' : I.st === 'res' ? '<span class="pill">Reservada ' + esc(I.r.hora) + '</span>' : 'Libre'}</td><td class="hide-m">${esc(I.o?.mozo || '')}</td><td class="r hide-m">${I.o?.pax || ''}</td><td class="r">${I.o ? I.m + ' min' : ''}</td><td class="r">${I.o ? '<b>' + money(I.c.total) + '</b>' : ''}</td></tr>`).join('')}</table></div>`;
  }
  if (!planEdit) {
    // ── salón con panel (como Fudo): el plano a la izquierda y, al elegir una mesa, su pedido a la derecha sin cambiar de pantalla ──
    const badges = zz => { const ts = zonaTables(zz, zonas.indexOf(zz), zonas), n = f => ts.filter(t => abiertas.some(o => o.mesa === t.n && f(o))).length, nb = n(o => o.cuenta), nu = n(o => !o.cuenta); return (nu ? `<i class="fb busy">${nu}</i>` : '') + (nb ? `<i class="fb bill">${nb}</i>` : ''); };
    const zoneTabs = `<div class="fx-zones">${zonas.map((zz, i) => `<button class="fx-z ${i === zonaSel ? 'on' : ''}" data-z="${i}">${esc(zz.name)}${badges(zz)}</button>`).join('')}</div>`;
    const vistas = `<div class="fx-vs">${[['flat', 'Plano'], ['lista', 'Lista']].map(([k, l]) => `<button class="${k === vista ? 'on' : ''}" data-vista="${k}">${l}</button>`).join('')}</div>`;
    const gotoHtml = `<div class="fx-goto">${icon('M21 21l-4.35-4.35M11 19a8 8 0 100-16 8 8 0 000 16z', 16)}<input id="goto" placeholder="Ir a mesa" autocomplete="off" autocapitalize="characters" aria-label="Ir a mesa"></div>`;
    const mapInner = `<div class="fx-zt">${placeBar || (vista === 'lista' ? '<span class="fx-zones"></span>' : zoneTabs)}${placeBar ? '' : `<div class="fx-zt-r">${L3 ? `<button type="button" class="fx-xm" title="${placeCtx ? 'Poner una mesa más donde quieras' : 'Armar una mesa más: separás una de las dobles'}" aria-label="Agregar una mesa">＋ Mesa</button>` : ''}${vistas}${can('stock') ? '<button type="button" class="fx-cfg" id="pedit" title="Configurar salas y mesas" aria-label="Configurar salas y mesas">≡</button>' : ''}</div>`}</div><div class="fx-plan${vista === 'flat' && realIn && !planEdit ? ' real' : ''}" data-keep="map">${main}</div>`;
    const bindAll = () => {
      $$('[data-z]', el).forEach(b => b.onclick = () => { zonaSel = +b.dataset.z; render(); });
      $$('[data-vista]', el).forEach(b => b.onclick = () => { salonVista = b.dataset.vista; local.set('salonVista', salonVista); render(); });
      $('#rot') && ($('#rot').onclick = () => { arRot = (arRot + 1) % 4; local.set('arRot', arRot); render(); });
      $('#pedit') && ($('#pedit').onclick = () => { planEdit = true; moving = null; render(); });
      const g = $('#goto');
      if (g) g.onkeydown = e => {
        if (e.key !== 'Enter') return; e.preventDefault();
        const v = norm(g.value.trim()); if (!v) return;
        const t = allTables(s).find(n => norm(String(n)) === v);
        if (t == null) return toast('No existe la mesa ' + g.value.trim(), 1);
        g.value = ''; pickMesa(t);
      };
      $$('[data-m]', el).filter(b => !b.closest('#arw')).forEach(b => b.onclick = () => { if (!placing) pickMesa(b.dataset.m); });
      // en el plano de adentro, "＋ Mesa" deja tocar dónde va la mesa nueva; en las otras zonas sigue separando una doble
      $$('.fx-xm', el).forEach(b => b.onclick = () => { if (placeCtx && !placing) startPlacing(); else if (!placing) armExtra(); });
      const fp = $('.fpl', el);
      if (fp) {
        layoutFpl(fp);
        if (window.ResizeObserver) { if (fplRO) fplRO.disconnect(); fplRO = new ResizeObserver(() => layoutFpl(fp)); fplRO.observe(fp); }
        if (placing && placeCtx) bindPlace(el, placeCtx);
      }
      camBind(el);
    };
    if (selT == null) {
      el.innerHTML = `<div class="fx"><section class="fx-map">${mapInner}</section><aside class="fx-side">${gotoHtml}<div class="fx-none"><span>‹</span> Seleccioná una mesa</div></aside></div>`;
      return bindAll();
    }
    const vo = abiertas.find(x => x.mesa === selT) || virtualMesa(selT, resHoy.find(x => x.mesa === selT));
    return orderUI(el, vo, { mesa: selT, mapInner, gotoHtml, bindMap: bindAll, resv: resHoy.find(x => x.mesa === selT) || null });
  }
  el.innerHTML = `<div class="page"><div class="bar"><div><h2>Salón</h2><p class="muted">${abiertas.length} mesas abiertas · ${money(tot)} en curso${resHoy.length ? ` · ${resHoy.length} reservas hoy` : ''}</p></div>
    <div class="quick">${planEdit ? '<button class="btn" id="zadd">+ Zona</button><button class="btn" id="zren">Renombrar zona</button><button class="btn ghost danger-t" id="zdel">Borrar zona</button><button class="btn pri" id="pdone">Listo</button>'
      : `<div class="seg in">${[['plano', 'Local'], ['lista', 'Lista']].map(([k, l]) => `<button class="${k === vista ? 'on' : ''}" data-vista="${k}">${l}</button>`).join('')}</div>${can('stock') ? '<button class="btn" id="pedit">Editar plano</button>' : ''}`}</div></div>
    ${vista === 'lista' && !planEdit ? '' : `<div class="zonetabs">${zonas.map((zz, i) => `<button class="${i === zonaSel ? 'on' : ''}" data-z="${i}">${esc(zz.name)}${busyIn(zz) ? ` <b>${busyIn(zz)}</b>` : ''}</button>`).join('')}</div>`}
    ${planEdit ? `<p class="hint">${moving ? `Tocá el lugar vacío adonde va la mesa ${esc(moving)}.` : 'Tocá un “+” para agregar una mesa, o una mesa para cambiarle número, forma o lugar.'}</p>` : ''}
    ${main}</div>`;
  $$('[data-z]', el).forEach(b => b.onclick = () => { zonaSel = +b.dataset.z; moving = null; render(); });
  $$('[data-vista]', el).forEach(b => b.onclick = () => { salonVista = b.dataset.vista; local.set('salonVista', salonVista); render(); });
  $('#rot') && ($('#rot').onclick = () => { arRot = (arRot + 1) % 4; local.set('arRot', arRot); render(); });
  const saveZonas = nz => DB.put('settings', { ...settings(), id: 'main', zonas: nz });
  const curZonas = () => settings().zonas.map((zz, i) => ({ name: zz.name, cols: zz.cols, rows: zz.rows, tables: zonaTables(zz, i, settings().zonas).map(t => ({ ...t })) }));
  const nameTaken = (n, except) => allTables().some(x => x === n && x !== except);
  $('#pedit') && ($('#pedit').onclick = () => { planEdit = true; moving = null; render(); });
  if (planEdit) {
    $('#pdone').onclick = () => { planEdit = false; moving = null; render(); };
    $('#zadd').onclick = () => ask('Nueva zona', [{ name: 'n', label: 'Nombre', ph: 'Ej: Terraza, Barra, Take away' }], v => { if (!v.n.trim()) return false; const nz = curZonas(); nz.push({ name: v.n.trim(), tables: [] }); saveZonas(nz); zonaSel = nz.length - 1; });
    $('#zren').onclick = () => ask('Renombrar zona', [{ name: 'n', label: 'Nombre', value: z.name }], v => { const nz = curZonas(); nz[zonaSel].name = v.n.trim() || z.name; saveZonas(nz); });
    $('#zdel').onclick = () => { if (tables.length) return toast('Primero borrá o mové sus mesas', 1); if (zonas.length < 2) return toast('Tiene que quedar al menos una zona', 1); confirmBox('¿Borrar la zona ' + z.name + '?', () => { const nz = curZonas(); nz.splice(zonaSel, 1); zonaSel = 0; saveZonas(nz); }, 'Borrar'); };
    $$('.slot', el).forEach(b => b.onclick = () => {
      const r = +b.dataset.r, c = +b.dataset.c, nz = curZonas();
      if (moving) { const t = nz.flatMap(x => x.tables).find(t => t.n === moving); nz.forEach(x => x.tables = x.tables.filter(t => t.n !== moving)); nz[zonaSel].tables.push({ ...t, r, c }); moving = null; return saveZonas(nz); }
      const nums = allTables().map(n => parseInt(n, 10)).filter(n => !isNaN(n));
      ask('Nueva mesa', [{ name: 'n', label: 'Número o nombre', value: String((nums.length ? Math.max(...nums) : 0) + 1) }, { name: 'shape', label: 'Forma', type: 'select', options: [['sq', 'Cuadrada'], ['rd', 'Redonda']] }, { name: 'size', label: 'Tamaño', type: 'select', options: [['l', 'Grande'], ['s', 'Chica']] }], v => {
        const n = v.n.trim().toUpperCase(); if (!n) return false; if (nameTaken(n)) { toast('Ya existe la mesa ' + n, 1); return false; }
        nz[zonaSel].tables.push({ n, r, c, shape: v.shape, size: v.size }); saveZonas(nz);
      }, 'Agregar');
    });
    $$('.mesa', el).forEach(b => b.onclick = () => {
      const t = tables.find(x => x.n === b.dataset.m);
      if (moving === t.n) { moving = null; return render(); }
      modal(`<h3>Mesa ${esc(t.n)}</h3><form class="form"><label>Número o nombre<input name="n" value="${esc(t.n)}"></label>
        <div class="grid2"><label>Forma<select name="shape"><option value="sq" ${t.shape !== 'rd' ? 'selected' : ''}>Cuadrada</option><option value="rd" ${t.shape === 'rd' ? 'selected' : ''}>Redonda</option></select></label>
        <label>Tamaño<select name="size"><option value="l" ${t.size !== 's' ? 'selected' : ''}>Grande</option><option value="s" ${t.size === 's' ? 'selected' : ''}>Chica</option></select></label></div>
        <label>Zona<select name="z">${zonas.map((zz, i) => `<option value="${i}" ${i === zonaSel ? 'selected' : ''}>${esc(zz.name)}</option>`).join('')}</select></label>
        <div class="btns"><button type="button" class="btn ghost danger-t" id="del">Borrar</button><button type="button" class="btn" id="mv">Mover de lugar</button><button class="btn pri">Guardar</button></div></form>`, (m, close) => {
        $('#mv', m).onclick = () => { close(); moving = t.n; render(); };
        $('#del', m).onclick = () => { if (abiertas.some(o => o.mesa === t.n)) return toast('La mesa está ocupada', 1); close(); const nz = curZonas(); nz[zonaSel].tables = nz[zonaSel].tables.filter(x => x.n !== t.n); saveZonas(nz); };
        $('form', m).onsubmit = e => {
          e.preventDefault(); const f = new FormData(e.target); const n = f.get('n').trim().toUpperCase();
          if (!n) return; if (n !== t.n && nameTaken(n)) return toast('Ya existe la mesa ' + n, 1);
          if (n !== t.n && abiertas.some(o => o.mesa === t.n)) return toast('Cerrá la mesa antes de renombrarla', 1);
          const nz = curZonas(); nz[zonaSel].tables = nz[zonaSel].tables.filter(x => x.n !== t.n);
          const zi = +f.get('z'); let { r, c } = t;
          if (zi !== zonaSel) { const occ = nz[zi].tables; r = 0; c = 0; while (occ.some(x => x.r === r && x.c === c)) { c++; if (c > 7) { c = 0; r++; } } }
          nz[zi].tables.push({ n, r, c, shape: f.get('shape'), size: f.get('size') }); saveZonas(nz); close();
        };
      });
    });
    return;
  }
};

/* ───────── pedidos (mostrador / delivery / apps / online) ───────── */
const FLOW = ['nuevo', 'cocina', 'listo', 'camino', 'entregado'];
const FLOWN = { nuevo: 'Nuevos', cocina: 'En preparación', listo: 'Listos', camino: 'En camino' };
function clienteFields(c = {}) {
  const cl = DB.list('clientes');
  return [{ type: 'html', html: `<datalist id="dl-cli">${cl.slice(0, 2500).map(x => `<option value="${esc(x.tel || '')}">${esc(x.nombre)} · ${esc(x.dir || '')}</option>`).join('')}</datalist>` },
    { name: 'tel', label: 'Teléfono (busca clientes)', type: 'tel', list: 'dl-cli', value: c.tel || '' },
    { name: 'nombre', label: 'Nombre', value: c.nombre || '' },
    { name: 'dir', label: 'Dirección (vacío = retira en el local)', value: c.dir || '' }];
}
function bindClienteLookup(m) {
  const tel = $('[name=tel]', m); if (!tel) return;
  tel.addEventListener('input', () => {
    const k = telKey(tel.value); if (k.length < 8) return;
    const c = DB.list('clientes').find(x => x.tel && telKey(x.tel) === k);
    if (c) { $('[name=nombre]', m).value = c.nombre || ''; const d = $('[name=dir]', m); if (d) d.value = c.dir || ''; toast('Cliente encontrado: ' + c.nombre); }
  });
}
function upsertCliente(v) {
  if (!v.nombre && !v.tel) return null;
  let c = telKey(v.tel).length >= 8 ? DB.list('clientes').find(x => x.tel && telKey(x.tel) === telKey(v.tel)) : null;
  c = DB.put('clientes', { ...(c || { alta: Date.now() }), nombre: v.nombre || c?.nombre || '', tel: c && telKey(c.tel) === telKey(v.tel) ? c.tel : (v.tel || '').trim(), dir: v.dir || c?.dir || '' });
  return { id: c.id, nombre: c.nombre, tel: c.tel, dir: c.dir };
}
/* un solo "Nuevo pedido": se elige el canal adentro y los datos cambian según el canal */
function nuevoPedido(hint) {
  const s = settings();
  const canales = hint === 'delivery' ? (s.canales.filter(c => c !== 'Mostrador').length ? s.canales.filter(c => c !== 'Mostrador') : ['Teléfono/WhatsApp']) : (s.canales.length ? s.canales : ['Mostrador']);
  let canal = local.get('lastCanal');
  if (!canales.includes(canal)) canal = canales[0];
  const kind = c => /pedidosya|rappi|uber|didi/i.test(c) ? 'app' : c === 'Mostrador' ? 'mostr' : 'tel';
  const body = c => {
    const k = kind(c);
    const fs = k === 'app' ? [{ name: 'ref', label: 'N° de pedido en la app', inputmode: 'numeric' }, { name: 'nombre', label: 'Nombre del cliente' }]
      : k === 'mostr' ? [{ name: 'nombre', label: 'Nombre (para llamarlo)' }] : clienteFields();
    if (k === 'tel' && s.envios.length) fs.push({ name: 'envio', label: 'Envío', type: 'select', options: [['', 'Sin envío / retira']].concat(s.envios.map((e, i) => [i, `${e.zona} · ${money(e.precio)}`])) });
    return fs.map(f => f.type === 'html' ? f.html : `<label>${esc(f.label)}${field(f)}</label>`).join('');
  };
  modal(`<h3>Nuevo pedido</h3><form class="form"><div class="seg canal" id="cn">${canales.map(c => `<button type="button" class="${c === canal ? 'on' : ''}" data-cn="${esc(c)}">${esc(c)}</button>`).join('')}</div>
    <div id="cf" class="form">${body(canal)}</div>
    <div class="btns"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn pri">Cargar productos</button></div></form>`, (m, close) => {
    const f = $('form', m), focus1 = () => { const i = $('#cf input:not([type=hidden]),#cf select', m); i && setTimeout(() => i.focus(), 30); };
    bindClienteLookup(m); focus1();
    $$('[data-cn]', m).forEach(b => b.onclick = () => {
      canal = b.dataset.cn; local.set('lastCanal', canal);
      $$('[data-cn]', m).forEach(x => x.classList.toggle('on', x === b));
      $('#cf', m).innerHTML = body(canal); bindClienteLookup(m); focus1();
    });
    f.onsubmit = e => {
      e.preventDefault();
      const v = Object.fromEntries(new FormData(f)), k = kind(canal);
      const cli = k === 'tel' ? upsertCliente(v) : (v.nombre ? { nombre: v.nombre } : null);
      const env = v.envio !== undefined && v.envio !== '' ? s.envios[+v.envio] : null;
      const n = newOrder({ tipo: hint === 'delivery' || k === 'app' || v.dir ? 'delivery' : 'mostrador', canal, etapa: 'nuevo', cliente: cli, ref: v.ref || '', envio: env ? env.precio : 0, zona: env ? env.zona : '' });
      close(); go('orden', n.id);
    };
  });
}
// Delivery y Mostrador: listas apiladas por etapa, como en Fudo. Se usan en cada pestaña y a la izquierda del panel de cada pedido (como el plano en el salón).
const ibOpen = new Set();   // pedidos online con el detalle desplegado
let pedQ = '';              // buscador del Mostrador
const ETAPA_N = { nuevo: 'Nuevo', cocina: 'En preparación', listo: 'Listo', camino: 'En camino', entregado: 'Entregado' };
const ptime = t => fecha(t) + ' ' + hhmm(t);
const hace = t => { const m = mins(t); return 'Hace ' + (m >= 60 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min.' : m + ' min.'); };
// todos los pedidos de mostrador / delivery que siguen en juego (para "Ir a pedido")
function boardData() {
  const hoy = dayKey(Date.now());
  const os = DB.list('orders').filter(o => o.tipo !== 'mesa' && o.estado !== 'anulada' && (o.estado === 'abierta' || (o.etapa !== 'entregado' && dayKey(o.creado) === hoy))).sort((a, b) => a.creado - b.creado);
  return { os, inbox: DB.list('inbox').filter(i => i.estado === 'nuevo').sort((a, b) => a.t - b.t) };
}
function pedData(kind) {
  const hoy = dayKey(Date.now()), D = kind === 'delivery';
  const q = norm(pedQ).trim();
  const hit = o => !q || norm([o.num, o.cliente?.nombre, o.cliente?.tel, o.cliente?.dir, o.ref, o.canal].filter(Boolean).join(' ')).includes(q);
  const mine = o => o.tipo !== 'mesa' && o.estado !== 'anulada' && (D ? o.tipo === 'delivery' : o.tipo === 'mostrador');
  const todos = DB.list('orders').filter(mine);
  // una venta express recién abierta y vacía no es un pedido todavía
  const vivo = o => o.estado === 'abierta' ? !(o.express && !o.items.length) : (o.etapa !== 'entregado' && dayKey(o.creado) === hoy);
  const act = todos.filter(vivo).filter(hit).sort((a, b) => a.creado - b.creado), st = o => o.etapa || 'nuevo';
  return {
    inbox: DB.list('inbox').filter(i => i.estado === 'nuevo' && (D ? i.tipo === 'delivery' : i.tipo !== 'delivery')).sort((a, b) => a.t - b.t),
    prep: act.filter(o => st(o) === 'nuevo' || st(o) === 'cocina'), listo: act.filter(o => st(o) === 'listo'), camino: act.filter(o => st(o) === 'camino'),
    cerr: D ? [] : todos.filter(o => o.estado === 'cerrada' && !vivo(o)).filter(hit).sort((a, b) => (b.cerrado || b.creado) - (a.cerrado || a.creado)).slice(0, 5)
  };
}
const nextLbl = o => { const st = o.etapa || 'nuevo'; return !o.items.length ? 'Cargar productos' : st === 'nuevo' ? 'A preparar' : st === 'cocina' ? 'Listo' : st === 'listo' ? (o.cliente?.dir ? 'Despachar' : 'Entregado') : 'Entregado'; };
const nextBtn = o => `<button type="button" class="pl-go ${(o.etapa || 'nuevo') === 'camino' ? 'ok' : ''}" data-next="${o.id}" title="${nextLbl(o)}" aria-label="${nextLbl(o)}">${(o.etapa || 'nuevo') === 'camino' ? '✓' : '→'}</button>`;
function pedSec(cls, title, n, heads, rows, none) {
  return `<section class="pl-sec ${cls}"><h3>${title}${n != null ? ` <span>(${n})</span>` : ''}</h3><div class="pl-w"><table class="pl-t"><thead><tr>${heads.map(h => `<th class="${h[1] || ''}">${h[0]}</th>`).join('')}</tr></thead>
    <tbody>${rows.join('') || `<tr class="none"><td colspan="${heads.length}">${none}</td></tr>`}</tbody></table></div></section>`;
}
function pedSecs(kind, sel) {
  const d = pedData(kind), D = kind === 'delivery';
  const prow = (o, cells, cls = '') => `<tr class="pr ${cls} ${o.id === sel ? 'sel' : ''}" data-o="${o.id}">${cells}</tr>`;
  const trk = o => o.cliente?.dir && o.cliente?.tel ? `<button type="button" class="pl-lnk" data-trk="${o.id}" title="${o.track ? 'Reenviar el link de seguimiento' : 'Enviar el link de seguimiento por WhatsApp'}">${o.track ? 'Reenviar link' : 'Enviar link'}</button>` : '';
  const cli = o => esc(o.cliente?.nombre || (o.ref ? 'App #' + o.ref : ''));
  const ibRows = d.inbox.map(i => {
    const open = ibOpen.has(i.id), n = D ? 8 : 7;
    return `<tr class="pr inb" data-ib="${i.id}"><td class="id">web</td><td>${hhmm(i.t)}</td><td>Tienda online</td><td>Por aceptar</td>${D ? `<td>Delivery</td>` : ''}<td>${esc(i.cliente?.nombre || '')}</td><td class="r">${money(i.total)}</td>
      <td class="ac"><button type="button" class="pl-no" data-rej="${i.id}">Rechazar</button><button type="button" class="pl-yes" data-acc="${i.id}">Aceptar</button></td></tr>
      <tr class="det ${open ? 'open' : ''}" data-d="${i.id}"><td colspan="${n}"><div>${i.items.map(it => `${it.q}× ${esc(it.n)}${(it.mods || []).length ? ' (' + modLines(it.mods).map(l => esc(modQ(l))).join(', ') + ')' : ''}${it.nota ? ' «' + esc(it.nota) + '»' : ''}`).join('<br>')}</div>
      <div class="muted">${i.tipo === 'delivery' ? '' : i.tipo === 'mesa' ? 'Mesa ' + esc(i.mesa) + ' · ' : 'Retira · '}${esc(i.cliente?.tel || '')} ${esc(i.cliente?.dir || '')}${i.pago ? ' · paga ' + esc(i.pago) : ''}</div>${i.nota ? `<div class="nota">» ${esc(i.nota)}</div>` : ''}</td></tr>`;
  });
  const pendH = [['ID'], ['Recibido'], ['Origen'], ['Estado']].concat(D ? [['Tipo']] : [], [['Cliente'], ['Total', 'r'], ['', 'ac']]);
  const pend = pedSec('pend', 'PENDIENTES', d.inbox.length, pendH, ibRows, 'No hay pedidos');
  if (D) {
    const dir = o => esc(o.cliente?.dir || (o.ref ? 'App #' + o.ref : ''));
    const row = (o, t, sec) => prow(o, `<td class="id">${o.num}</td><td>${ptime(o.creado)}</td><td class="dir">${dir(o)}</td><td class="hm">${esc(o.cliente?.tel || '')}</td><td>${cli(o)}</td><td>${esc(o.repartidor || '')}</td>${t ? `<td class="tm ${mins(t) > 40 ? 'late' : ''}">${hace(t)}</td>` : ''}<td class="r">${money(orderCalc(o).total)}</td><td class="ac">${sec === 'prep' ? '' : trk(o)}${nextBtn(o)}</td>`);
    const H = (t, last) => [['ID'], ['Hora inicio'], ['Dirección'], ['Teléfono', 'hm'], ['Cliente'], ['Repartidor']].concat(t ? [['Tiempo']] : [], [['Total', 'r'], ['', 'ac']]);
    return pend
      + pedSec('prep', '<i>···</i> EN PREPARACIÓN', d.prep.length, H(1), d.prep.map(o => row(o, o.creado, 'prep')), 'No hay pedidos')
      + pedSec('listo', '<i>→</i> LISTO PARA ENTREGAR', d.listo.length, H(0), d.listo.map(o => row(o, 0, 'listo')), 'No hay pedidos')
      + (d.camino.length ? pedSec('camino', '<i>🛵</i> EN CAMINO', d.camino.length, H(1), d.camino.map(o => row(o, o.salio || o.creado, 'camino')), 'No hay pedidos') : '');
  }
  const H = [['ID / Etiqueta'], ['Hora inicio'], ['Estado'], ['Cliente'], ['Total', 'r'], ['', 'ac']];
  const row = (o, go) => prow(o, `<td class="id">${o.num}${o.express ? '<em class="xtag">express</em>' : ''}</td><td>${ptime(o.creado)}</td><td class="st ${o.estado === 'cerrada' && (o.etapa === 'entregado' || !o.etapa) ? 'ok' : ''}">${o.estado === 'cerrada' && (o.etapa === 'entregado' || !o.etapa) ? 'Cerrada' : ETAPA_N[o.etapa || 'nuevo']}${o.items.length && orderCalc(o).resta <= 0 ? ' · pagado' : ''}</td><td>${cli(o)}</td><td class="r">${money(orderCalc(o).total)}</td><td class="ac">${go ? nextBtn(o) : ''}</td>`, go ? '' : 'cer');
  return pedSec('pend', 'PENDIENTE', null, pendH, ibRows, 'Sin ventas pendientes.')
    + pedSec('prep', 'EN CURSO', null, H, d.prep.map(o => row(o, 1)), 'Sin ventas en curso.')
    + pedSec('listo', 'A ENTREGAR', null, H, d.listo.map(o => row(o, 1)), 'Sin ventas por entregar.')
    + pedSec('cerr', 'CERRADAS (ÚLTIMAS 5)', null, H.slice(0, -1), d.cerr.map(o => row(o, 0)), 'Todavía no hay ventas cerradas.');
}
function pedListHtml(kind, sel) {
  const D = kind === 'delivery', d = pedData(kind), n = d.prep.length + d.listo.length + d.camino.length;
  return `<div class="fx-zt"><div class="fx-zones"><button type="button" class="fx-z on" tabindex="-1">${D ? 'Delivery' : 'Mostrador'}${n ? `<i class="fb busy">${n}</i>` : ''}</button></div>
    <div class="fx-zt-r"><button type="button" class="fx-xm solid ${kind}" id="np">＋ Nuevo pedido</button></div></div>
    <div class="fx-plan fx-lists" data-keep="map">${D ? '' : `<div class="pl-q">${icon('M21 21l-4.35-4.35M11 19a8 8 0 100-16 8 8 0 000 16z', 16)}<input id="ps" placeholder="Buscar por etiqueta" value="${esc(pedQ)}" autocomplete="off" aria-label="Buscar por etiqueta"></div>`}<div id="pl-secs">${pedSecs(kind, sel)}</div></div>`;
}
// Un pedido vacío (sin productos, cliente, número de app, nota ni pagos) no deja nada: se descarta al irse de él.
function dropIfEmpty(id) {
  const o = id && DB.get('orders', id);
  if (o && o.estado === 'abierta' && o.tipo !== 'mesa' && !o.items.length && !(o.pagos || []).length && !o.nota && !o.ref && !o.cliente && !o.inbox) DB.del('orders', id);
}
function pedListBind(el, kind, sel) {
  const s = settings(), D = kind === 'delivery';
  $('#np', el).onclick = () => {
    dropIfEmpty(sel);
    if (D) return nuevoPedido('delivery');
    // Mostrador: abre el ticket vacío al toque, sin preguntar nada (después se carga el cliente desde ✎)
    const n = newOrder({ tipo: 'mostrador', canal: s.canales.includes('Mostrador') ? 'Mostrador' : (s.canales[0] || 'Mostrador'), etapa: 'nuevo', cliente: null });
    go('orden', n.id);
  };
  const bind = () => {
    $$('.pr[data-o]', el).forEach(c => c.onclick = e => { if (!e.target.closest('[data-next],[data-trk]') && c.dataset.o !== sel) { dropIfEmpty(sel); go('orden', c.dataset.o); } });
    $$('.pr.inb', el).forEach(c => c.onclick = e => { if (e.target.closest('button')) return; const id = c.dataset.ib, det = $(`.det[data-d="${id}"]`, el); ibOpen.has(id) ? ibOpen.delete(id) : ibOpen.add(id); det && det.classList.toggle('open', ibOpen.has(id)); });
    $$('[data-next]', el).forEach(b => b.onclick = () => { const o = DB.get('orders', b.dataset.next); if (!o.items.length) { if (b.dataset.next !== sel) dropIfEmpty(sel); return go('orden', o.id); } advance(o); });
    $$('[data-trk]', el).forEach(b => b.onclick = () => sendTrack(b.dataset.trk));
    $$('[data-acc]', el).forEach(b => b.onclick = () => acceptOnline(DB.get('inbox', b.dataset.acc)));
    $$('[data-rej]', el).forEach(b => b.onclick = () => ask('Rechazar pedido online', [{ name: 'motivo', label: 'Motivo (lo ve el cliente)', value: 'No podemos tomarlo ahora' }], v => DB.put('inbox', { ...DB.get('inbox', b.dataset.rej), estado: 'rechazado', motivo: v.motivo }), 'Rechazar'));
  };
  bind();
  const ps = $('#ps', el);
  if (ps) ps.oninput = () => { pedQ = ps.value; $('#pl-secs', el).innerHTML = pedSecs(kind, sel); bind(); };
}
// "Ir a pedido": barra gris arriba del panel (como "Ir a mesa" en el salón). Enter abre el pedido por número, nombre, teléfono o dirección.
const gotoPedidoHtml = () => `<div class="fx-goto">${icon('M21 21l-4.35-4.35M11 19a8 8 0 100-16 8 8 0 000 16z', 16)}<input id="gop" placeholder="Ir a pedido (N° o nombre)" autocomplete="off" aria-label="Ir a pedido"></div>`;
function gotoPedidoBind(el, sel) {
  const g = $('#gop', el); if (!g) return;
  g.onkeydown = e => {
    if (e.key !== 'Enter') return; e.preventDefault();
    const v = norm(g.value.trim().replace(/^#/, '')); if (!v) return;
    const os = boardData().os;
    const o = os.find(x => String(x.num) === v) || os.find(x => norm([x.cliente?.nombre, x.cliente?.tel, x.cliente?.dir, x.ref, x.canal].filter(Boolean).join(' ')).includes(v));
    if (!o) return toast('No hay un pedido «' + g.value.trim() + '»', 1);
    g.value = ''; if (o.id !== sel) { dropIfEmpty(sel); go('orden', o.id); }
  };
}
// Mostrador express: venta al paso. Cada cajero tiene su venta abierta (se crea sola al entrar, y se descarta si se va sin cargar nada).
VIEWFN.express = el => {
  const mine = DB.list('orders').filter(o => o.express && o.estado === 'abierta' && o.por === ME.name).sort((a, b) => b.creado - a.creado)[0]
    || newOrder({ tipo: 'mostrador', canal: s0().canales.includes('Mostrador') ? 'Mostrador' : (s0().canales[0] || 'Mostrador'), etapa: 'nuevo', cliente: null, express: true });
  orderUI(el, mine, null);
};
const s0 = () => settings();
const pedView = kind => el => {
  el.innerHTML = `<div class="fx"><section class="fx-map">${pedListHtml(kind, null)}</section><aside class="fx-side">${gotoPedidoHtml()}<div class="fx-none"><span>‹</span> Elegí un pedido o creá uno nuevo</div></aside></div>`;
  pedListBind(el, kind, null); gotoPedidoBind(el, null);
};
VIEWFN.delivery = pedView('delivery');
VIEWFN.mostrador = pedView('mostrador');
function advance(o) {
  const st = o.etapa || 'nuevo';
  let nx = FLOW[FLOW.indexOf(st) + 1];
  if (st === 'listo' && !o.cliente?.dir) nx = 'entregado';
  if (st === 'nuevo') sendKitchen(o);
  const cur = DB.get('orders', o.id);
  if (nx === 'camino' && settings().repartidores.length) {
    return ask('¿Quién lo lleva?', [{ name: 'r', label: 'Repartidor', type: 'select', options: settings().repartidores }], v => { const t = Date.now(); DB.put('orders', { ...cur, etapa: 'camino', repartidor: v.r, salio: t }); syncInbox(cur, 'camino'); syncTrack(cur, { estado: 'camino', repartidor: v.r, salio: t }); }, 'Despachar');
  }
  if (nx === 'entregado') {
    if (orderCalc(cur).resta > 0) { if (!can('cobrar')) return toast('Falta cobrarlo', 1); return cobrar(cur.id, true); }
    DB.put('orders', { ...cur, etapa: 'entregado' }); finalizeOrder({ ...cur, etapa: 'entregado' }); return;
  }
  DB.put('orders', { ...cur, etapa: nx }); syncInbox(cur, nx); syncTrack(cur, { estado: nx === 'camino' ? 'camino' : nx === 'listo' ? 'listo' : 'preparando' });
}
function syncInbox(o, estado) { if (o.inbox) { const ib = DB.get('inbox', o.inbox); ib && DB.put('inbox', { ...ib, estado }); } }
/* ───────── seguimiento en vivo del delivery (link por WhatsApp) ───────── */
function syncTrack(o, patch) { if (o && o.track && window.TRACK_API) window.TRACK_API.update(o.track, patch).catch(() => { }); }
function sendTrack(id) {
  const o = DB.get('orders', id), c = (o && o.cliente) || {};
  if (!o) return;
  if (!window.TRACK_API) return toast('El seguimiento funciona solo con el local en la nube', 1);
  if (!c.tel || !c.dir) return toast('Faltan el teléfono o la dirección del cliente', 1);
  const s = settings(), st = o.etapa || 'nuevo';
  const tok = o.track || GEO.token();
  window.TRACK_API.set(tok, {
    tok, orderId: o.id, num: o.num, nombre: GEO.firstName(c.nombre), dir: c.dir, local: s.local, tel: s.tel || '', color: s.color || '',
    estado: st === 'camino' ? 'camino' : st === 'listo' ? 'listo' : 'preparando', repartidor: o.repartidor || '', salio: o.salio || null,
    ...(o.geo ? { dest: { lat: o.geo.lat, lng: o.geo.lng } } : {})
  }).catch(e => toast('No se pudo crear el seguimiento: ' + e.code, 1));
  DB.put('orders', { ...DB.get('orders', id), track: tok, linkEnviado: Date.now() });
  if (!o.geo) GEO.geocode(c.dir).then(g => {
    if (!g) return toast('No pude ubicar la dirección en el mapa: el cliente va a ver el estado sin mapa', 1);
    DB.put('orders', { ...DB.get('orders', id), geo: g });
    window.TRACK_API.update(tok, { dest: { lat: g.lat, lng: g.lng } }).catch(() => { });
  });
  const msg = 'Hola ' + (GEO.firstName(c.nombre) || '') + '! Seguí tu pedido de ' + s.local + ' en vivo: ' + window.TRACK_API.url(tok);
  window.open('https://wa.me/' + GEO.waPhone(c.tel) + '?text=' + encodeURIComponent(msg), '_blank');
  toast('Link listo: tocá enviar en WhatsApp');
}
function acceptOnline(i) {
  const tipo = i.tipo === 'mesa' ? 'mesa' : i.tipo === 'delivery' ? 'delivery' : 'mostrador';
  const items = i.items.map(it => { const p = DB.get('prods', it.pid); return { id: uid(), pid: it.pid, n: p?.name || it.n, p: p?.price ?? it.p, q: it.q, mods: it.mods || [], nota: it.nota || '', station: p?.station || settings().estaciones[0], by: 'Online' }; });
  if (tipo === 'mesa') {
    const open = DB.list('orders').find(o => o.estado === 'abierta' && o.tipo === 'mesa' && o.mesa === i.mesa);
    if (open) { DB.put('orders', { ...open, items: open.items.concat(items) }); DB.put('inbox', { ...i, estado: 'cocina' }); sendKitchen(DB.get('orders', open.id)); toast('Agregado a mesa ' + i.mesa); return; }
  }
  const cli = tipo === 'mesa' ? { nombre: i.cliente?.nombre || '' } : upsertCliente(i.cliente || {});
  const s = settings();
  const env = i.tipo === 'delivery' && i.zona != null ? s.envios.find(e => e.zona === i.zona) : null;
  const o = newOrder({ tipo, canal: tipo === 'mesa' ? 'Salón' : 'Tienda online', mesa: i.mesa || undefined, etapa: tipo === 'mesa' ? undefined : 'nuevo', cliente: cli, items, nota: i.nota || '', inbox: i.id, envio: env ? env.precio : 0, zona: env?.zona || '', pagoPref: i.pago || '' });
  DB.put('inbox', { ...i, estado: 'cocina', orderId: o.id });
  sendKitchen(DB.get('orders', o.id));
  if (tipo !== 'mesa') DB.put('orders', { ...DB.get('orders', o.id), etapa: 'cocina' });
  toast('Pedido aceptado y enviado a cocina');
}

/* ───────── pantalla de pedido / mesa ───────── */
let xpQ = '', fxDraft = null, cartaOpen = false, paxOpen = false, catSel = null, mobTab = 'carta', lastOrder = null, ordQ = '', ordFlash = null, ordOpen = null, ordWant = null, mobAuto = false;
const CCOL = ['#f2b800', '#d6422f', '#2f8f5b', '#2b6cb0', '#e8791d', '#7a4fb5', '#1f9aa8', '#c2487b']; // un color por categoría: se ubican de un vistazo
// Opciones de un renglón del ticket (grupos modificadores). Se eligen ahí mismo, debajo del producto, sin abrir otra pantalla.
// Cada opción se puede elegir varias veces (Happy hour = 2 cervezas, pueden ser iguales); tope del grupo = max, tope por opción = opts[].max.
const gMax = g => g.max > 0 ? g.max : 99, gRadio = g => gMax(g) === 1, oMax = (g, o) => o.max > 0 ? Math.min(o.max, gMax(g)) : gMax(g);
const gNeed = g => g.opts && g.opts.length ? Math.min(g.min || 0, gMax(g)) : 0;
const itGroups = it => { const pr = DB.get('prods', it.pid); return pr ? (pr.mods || []).map(id => DB.get('mods', id)).filter(Boolean) : []; };
const gCount = (it, g) => (it.mods || []).reduce((a, m) => a + (m.g === g.id ? 1 : 0), 0);
const itFalta = it => itGroups(it).filter(g => gCount(it, g) < gNeed(g));
const ordFalta = o => o.items.find(i => !i.sent && itFalta(i).length);
const grpChip = (g, t) => {
  const mn = gNeed(g), mx = gMax(g), cap = g.max > 0;
  if (mn && t < mn) return ['bad', gRadio(g) ? 'Elegí una' : mn === mx ? `Elegí ${mn} (${t}/${mx})` : cap ? `Elegí de ${mn} a ${mx} (${t}/${mx})` : `Elegí al menos ${mn} (${t})`];
  if (mn) return ['ok', gRadio(g) ? '✓' : cap ? `✓ ${t} de ${mx}` : `✓ ${t}`];
  return ['', gRadio(g) ? 'Opcional' : t ? (cap ? `${t} de ${mx}` : `${t} elegidas`) : cap ? `Opcional · hasta ${mx}` : 'Opcional'];
};
// aclaraciones rápidas: botones que escriben ("Sin cebolla, Sin sal") en la nota del renglón; tocar de nuevo la saca
const notaParts = n => String(n || '').split(',').map(x => x.trim()).filter(Boolean);
const notaHas = (n, a) => notaParts(n).some(x => norm(x) === norm(a));
const notaToggle = (n, a) => (notaHas(n, a) ? notaParts(n).filter(x => norm(x) !== norm(a)) : notaParts(n).concat(a)).join(', ').slice(0, 140);
// como en Fudo: los extras y acompañamientos opcionales se eligen en un desplegable que ya está debajo del producto (un grupo = un desplegable)
const selsHtml = (it, i, gs) => `<div class="xsels">${gs.map(g => {
  const cur = (it.mods || []).filter(m => m.g === g.id), radio = gRadio(g), full = !radio && gCount(it, g) >= gMax(g);
  return `<select class="xsel ${radio && cur.length ? 'has' : ''}" data-xs="${i}" data-g="${esc(g.id)}" aria-label="${esc(g.name)}"><option value="">--- ${esc(g.name.toUpperCase())} ---</option>${g.opts.map(op => {
    const c = cur.filter(m => m.n === op.n).length, capd = !radio && (full || c >= oMax(g, op));
    return `<option value="${esc(op.n)}" ${radio && c ? 'selected' : ''} ${capd ? 'disabled' : ''}>${esc(op.n)}${op.p ? ' +' + money(op.p) : ''}${!radio && c ? ' (' + c + ')' : ''}</option>`;
  }).join('')}</select>`;
}).join('')}</div>`;
const optsPanel = (it, i) => `<div class="it-opts">${itGroups(it).map(g => {
  const t = gCount(it, g), [cls, txt] = grpChip(g, t), full = !gRadio(g) && t >= gMax(g);
  return `<div class="og ${cls === 'bad' ? 'need' : ''}"><div class="og-h"><span>${esc(g.name)}</span><em class="st ${cls}">${txt}</em></div><div class="ochips">${g.opts.map(op => {
    const c = (it.mods || []).filter(m => m.g === g.id && m.n === op.n).length, capd = !gRadio(g) && (full || c >= oMax(g, op));
    return `<button type="button" class="oc ${c ? 'on' : ''} ${capd ? 'cap' : ''}" data-oc="${i}" data-g="${esc(g.id)}" data-n="${esc(op.n)}">${esc(op.n)}${op.p ? `<small>+${money(op.p)}</small>` : ''}${c && !gRadio(g) ? `<b>${c}</b>` : ''}</button>`;
  }).join('')}</div></div>`;
}).join('')}${(settings().aclaraciones || []).length ? `<div class="qchips">${settings().aclaraciones.map(a => `<button type="button" class="qc ${notaHas(it.nota, a) ? 'on' : ''}" data-qc="${i}" data-t="${esc(a)}">${esc(a)}</button>`).join('')}</div>` : ''}<input class="onote" data-note="${i}" value="${esc(it.nota || '')}" placeholder="Aclaración (ej: sin cebolla, bien cocida)" maxlength="140" autocomplete="off">
  <div class="oacts"><button type="button" class="btn ghost danger-t sm" data-quit="${i}">Quitar</button><button type="button" class="btn pri sm" data-done="${i}">Listo</button></div></div>`;
VIEWFN.orden = el => {
  const o = DB.get('orders', route.id);
  if (!o) { el.innerHTML = empty('Este pedido ya no existe'); return; }
  orderUI(el, o, null);
};
// Pantalla del pedido. P = null: pantalla completa (mostrador, delivery, pedidos ya cerrados).
// P = {mesa, mapInner, bindMap, resv}: panel de una mesa dentro del salón (el plano queda a la izquierda, como en Fudo).
function orderUI(el, o, P) {
  const PANEL = !!P; // panel de una mesa dentro del salón
  const BOARD = !PANEL && o.estado === 'abierta' && o.tipo !== 'mesa'; // mostrador / delivery / apps: el mismo panel, con el tablero de pedidos a la izquierda
  const EXPR = BOARD && !!o.express; // mostrador express: grilla de productos a la izquierda y la venta a la derecha
  const FX = PANEL || BOARD;
  if (BOARD) ordWatch = o.id;
  // el pedido de una mesa libre recién se crea cuando se carga algo (primer producto, personas, nota...): mirar mesas no deja pedidos vacíos
  const peek = () => o.id ? DB.get('orders', o.id) : o;
  const ensure = () => {
    if (o.id) return o.id;
    const ya = DB.list('orders').find(x => x.estado === 'abierta' && x.tipo === 'mesa' && x.mesa === P.mesa); // otro dispositivo se adelantó
    if (ya) { o = ya; return ya.id; }
    const r = P.resv;
    o = newOrder({ tipo: 'mesa', canal: 'Salón', mesa: P.mesa, pax: o.pax || 0, mozo: o.mozo || ME.name, cliente: o.cliente || null, ...(o.nota ? { nota: o.nota } : {}), ...(r ? { resId: r.id } : {}) });
    if (r) DB.put('reservas', { ...r, estado: 'sentada' });
    return o.id;
  };
  const curO = () => DB.get('orders', ensure());
  const s = settings();
  const cats = DB.list('cats').sort((a, b) => a.pos - b.pos);
  const prods = DB.list('prods').filter(p => p.active !== false && p.sellAlone !== false).sort((a, b) => a.pos - b.pos);
  const okey = PANEL ? 'm:' + P.mesa : o.id; // en el panel la clave es la mesa: crear el pedido a mitad de carga no reinicia nada
  if (lastOrder !== okey) { lastOrder = okey; catSel = null; mobTab = 'carta'; ordQ = ''; ordOpen = FX ? null : ordWant; if (FX && ordWant) ordFlash = ordWant; ordWant = null; mobAuto = false; cartaOpen = false; paxOpen = false; fxDraft = null; }
  else if (ordWant) { if (FX) ordFlash = ordWant; else ordOpen = ordWant; ordWant = null; }
  // "Frecuentes": los favoritos que marcaste + lo más vendido (ventas cerradas, para que no se reordene mientras cargás)
  const fav = prods.filter(p => p.fav).slice(0, 16);
  { const m = {}; DB.list('orders').forEach(x => { if (x.estado === 'cerrada') (x.items || []).forEach(i => { m[i.pid] = (m[i.pid] || 0) + i.q; }); });
    prods.filter(p => m[p.id]).sort((a, b) => m[b.id] - m[a.id] || a.pos - b.pos).forEach(p => { if (fav.length < 12 && !fav.includes(p)) fav.push(p); }); }
  const ccol = new Map(cats.map((ct, i) => [ct.id, CCOL[i % CCOL.length]]));
  const pendQ = new Map(); o.items.forEach(i => { if (!i.sent) pendQ.set(i.pid, (pendQ.get(i.pid) || 0) + i.q); });
  if (!catSel || (catSel !== 'fav' && !cats.find(c => c.id === catSel))) catSel = fav.length ? 'fav' : cats[0]?.id;
  const c = orderCalc(o), closed = o.estado !== 'abierta';
  const pend = o.items.filter(i => !i.sent).length;
  const stockMap = Object.fromEntries(DB.list('insumos').map(i => [i.id, i]));
  const sinStock = p => (p.receta || []).some(r => stockMap[r.ins] && stockMap[r.ins].controlar && (stockMap[r.ins].stock || 0) < recQty(r));
  const hadFocus = !!(document.activeElement && document.activeElement.id === 'q' && el.contains(document.activeElement));
  // búsqueda en TODA la carta (no solo la categoría abierta): cada palabra tiene que aparecer; gana el que empieza igual
  const sk = t => norm(t).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const cname = new Map(cats.map(ct => [ct.id, ct.name]));
  const hay = new Map(prods.map(p => [p.id, [sk(p.name), sk(cname.get(p.cat) || ''), sk(p.code || '')]]));
  const search = t => {
    const all = sk(t), toks = all.split(' ').filter(Boolean), out = [];
    if (!toks.length) return out;
    prods.forEach(p => {
      const [nm, cn, cd] = hay.get(p.id); let sc = 0;
      if (cd && cd === all) sc = 100;
      else {
        for (const tk of toks) { if (nm.startsWith(tk)) sc += 6; else if (nm.includes(' ' + tk)) sc += 4; else if (nm.includes(tk)) sc += 2; else if (cn.includes(tk)) sc += .5; else return; }
        if (nm.startsWith(all)) sc += 4;
      }
      out.push([sc + (p.fav ? .3 : 0), p]);
    });
    return out.sort((a, b) => b[0] - a[0] || a[1].pos - b[1].pos).map(x => x[1]);
  };
  const lineHtml = (it, i) => {
    const ed = !closed && !it.sent, gs = ed ? itGroups(it) : [], fal = ed ? itFalta(it) : [], isOpen = ed && ordOpen === it.id;
    const optG = ed && !isOpen ? gs.filter(g => !gNeed(g)) : [];
    const extra = gs.some(g => gNeed(g)) ? 'Cambiar' : it.nota ? '' : '＋ aclaración';
    return `<div class="it ${it.sent ? 'sent' : ''} ${isOpen ? 'open' : ''} ${fal.length ? 'bad' : ''} ${it.id === ordFlash ? 'flash' : ''}">
        <div class="qty">${closed ? `<b>${it.q}</b>` : `<button data-q="${i}" data-d="-1" aria-label="menos">−</button><b>${it.q}</b><button data-q="${i}" data-d="1" aria-label="más">+</button>`}</div>
        <div class="it-n" data-edit="${i}">${esc(it.n)}${modLines(it.mods).map(l => `<small class="mm"><span>${esc(modQ(l))}${l.p ? ` <i>${money(l.p * l.q)}</i>` : ''}</span>${ed && l.g !== 'promo' ? `<button type="button" class="mx" data-mx="${i}" data-g="${esc(l.g)}" data-n="${esc(l.n)}" aria-label="Sacar uno">−</button>` : ''}</small>`).join('')}${it.nota ? `<small class="nota">» ${esc(it.nota)}</small>` : ''}${fal.length ? `<span class="falta">Falta elegir: ${esc(fal.map(g => g.name).join(', '))}</span>` : ''}${ed && !isOpen && !fal.length && extra ? `<span class="xbtn">${extra}</span>` : ''}</div>
        <div class="it-p">${money(itemTotal(it))}${it.sent ? '<small>enviado</small>' : ''}</div>${isOpen ? optsPanel(it, i) : optG.length ? selsHtml(it, i, optG) : ''}</div>`;
  };
  // ───────── panel de la mesa: copia de Fudo (cabecera de color, venta, adicionar, desplegables amarillos, total y cerrar mesa) ─────────
  const stCls = o.cuenta ? 'bill' : o.id ? 'busy' : P && P.resv ? 'res' : 'free';
  const users = DB.list('users').filter(u => u.active !== false).map(u => u.name).sort((a, b) => a.localeCompare(b, 'es'));
  const mozoOpts = n => users.concat(n && !users.includes(n) ? [n] : []);
  const fxFavOn = local.get('fxFav') !== false, fxHoraOn = local.get('fxHora') === true;
  const chosenMods = it => modLines(it.mods).filter(l => l.g !== 'promo');
  const qchipsHtml = (it, i) => (settings().aclaraciones || []).length ? `<div class="qchips">${settings().aclaraciones.map(a => `<button type="button" class="qc ${notaHas(it.nota, a) ? 'on' : ''}" data-qc="${i}" data-t="${esc(a)}">${esc(a)}</button>`).join('')}</div>` : '';
  // bloque amarillo: el producto recién agregado con sus desplegables (uno por grupo), sin abrir otra pantalla
  const fxPendHtml = (it, i) => {
    const gs = itGroups(it), fal = itFalta(it), op = ordOpen === it.id, ch = chosenMods(it);
    return `<div class="fx-pi ${fal.length ? 'bad' : ''} ${it.id === ordFlash ? 'flash' : ''}"><div class="fx-pn"><b>${esc(it.n)}</b><span>#${i + 1}</span></div>
      ${gs.length ? selsHtml(it, i, gs) : ''}
      ${ch.length ? `<div class="fx-ch">${ch.map(l => `<span class="chs">${esc(modQ(l))}${l.p ? ` <i>${money(l.p * l.q)}</i>` : ''}<button type="button" class="mx" data-mx="${i}" data-g="${esc(l.g)}" data-n="${esc(l.n)}" aria-label="Sacar uno">×</button></span>`).join('')}</div>` : ''}
      ${fal.length ? `<div class="falta">Falta elegir: ${esc(fal.map(g => g.name).join(', '))}</div>` : ''}
      ${op ? `<div class="fx-note">${qchipsHtml(it, i)}<div class="fx-nr"><input class="onote" data-note="${i}" value="${esc(it.nota || '')}" placeholder="Aclaración (ej: sin cebolla, bien cocida)" maxlength="140" autocomplete="off"><button type="button" class="btn sm" data-done="${i}">Listo</button></div></div>` : `<button type="button" class="fx-addnote" data-edit="${i}">${it.nota ? '» ' + esc(it.nota) : '＋ aclaración'}</button>`}</div>`;
  };
  // renglón de la venta: "1 · NOMBRE · $ · ✕". Cada unidad es su renglón; lo pendiente lleva franja naranja
  const fxLineHtml = (it, i) => {
    const subs = chosenMods(it).concat(modLines(it.mods).filter(l => l.g === 'promo'));
    return `<div class="fx-it ${it.sent ? '' : 'new'} ${itFalta(it).length && !it.sent ? 'bad' : ''} ${it.id === ordFlash ? 'flash' : ''}"><span class="q">${it.q}</span><span class="n" ${it.sent ? '' : `data-edit="${i}"`}>${esc(it.n)}${it.nota ? `<em>» ${esc(it.nota)}</em>` : ''}${fxHoraOn && it.t ? `<small>${hhmm(it.t)}</small>` : ''}</span><span class="p">${money(itemTotal(it))}</span><button type="button" class="x" data-q="${i}" data-d="-1" aria-label="Sacar ${esc(it.n)}" title="Sacar">✕</button>${subs.map(l => `<div class="sub"><span>${esc(modQ(l))}</span>${l.p ? `<i>${money(l.p * l.q)}</i>` : ''}</div>`).join('')}</div>`;
  };
  // mesa libre: formulario de apertura, igual que en Fudo ("Abrir mesa" se habilita al cargar las personas)
  if (PANEL && !o.id && (!fxDraft || fxDraft.k !== P.mesa)) fxDraft = { k: P.mesa, pax: o.pax || '', cli: (o.cliente && o.cliente.nombre) || '', mozo: o.mozo || ME.name, nota: '' };
  const fxFormHtml = () => `${P.resv ? `<div class="fx-resv">Reserva ${esc(P.resv.hora)} · ${esc(P.resv.nombre)}${P.resv.pax ? ' · ' + esc(P.resv.pax) + ' personas' : ''}</div>` : ''}
    <form class="fx-form" id="fxf" autocomplete="off" novalidate>
      <label><span>Personas <em>*</em></span><div class="fx-step"><button type="button" data-st="-1" aria-label="Menos">−</button><input id="fpax" inputmode="numeric" maxlength="3" value="${esc(fxDraft.pax)}" aria-label="Personas"><button type="button" data-st="1" aria-label="Más">+</button></div></label>
      <label><span>Cliente</span><input id="fcli" value="${esc(fxDraft.cli)}" maxlength="60" autocomplete="off"></label>
      <label><span>Camarero</span><select id="fmozo">${mozoOpts(fxDraft.mozo).map(n => `<option ${n === fxDraft.mozo ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
      <label><span>Comentario</span><textarea id="fnota" rows="2" maxlength="200">${esc(fxDraft.nota)}</textarea></label>
      <button type="button" class="fx-open" id="fopen" ${+fxDraft.pax > 0 ? '' : 'disabled'}>Abrir mesa</button>${(settings().extras || []).find(x => x.n === P.mesa) ? `<button type="button" class="fx-join" id="fjoin">Juntar de nuevo con la mesa ${esc((settings().extras || []).find(x => x.n === P.mesa).from)}</button>` : ''}${canMoveT(P.mesa) ? `<button type="button" class="fx-join" id="fmove">Mover la mesa de lugar</button>${freeTable(P.mesa) ? '<button type="button" class="fx-join" id="fquit">Sacar la mesa del plano</button>' : ''}` : ''}</form>`;
  const ETAPA = { nuevo: 'Nuevo', cocina: 'En preparación', listo: 'Listo', camino: 'En camino', entregado: 'Entregado' };
  const fxHead = BOARD
    ? `<div class="fx-head ordh ${o.etapa === 'listo' ? 'free' : o.etapa === 'camino' ? 'bill' : 'busy'}"><button type="button" class="fx-back only-narrow" id="back" aria-label="${EXPR ? 'Volver a los productos' : 'Volver a los pedidos'}">${EXPR ? '‹ Productos' : '‹ Pedidos'}</button><b>${EXPR ? 'MOSTRADOR EXPRESS' : esc((o.canal || 'Pedido').toUpperCase())} #${esc(o.num)}</b><span class="fx-et">${esc(ETAPA[o.etapa || 'nuevo'] || '')}</span></div>`
    : `<div class="fx-head ${stCls}"><button type="button" class="fx-back only-narrow" id="back" aria-label="Volver a las mesas">‹ Mesas</button><b>MESA ${esc(P ? P.mesa : '')}</b></div>`;
  const cli = o.cliente || {};
  const fxSaleHtml = () => `<div class="fx-sale"><b>VENTA ${esc(o.num)}</b><span class="fx-sp"></span>
      ${BOARD ? '' : `<button type="button" class="fx-ib ${o.cuenta ? 'on' : ''}" id="cuenta" title="Precuenta: pedir la cuenta" aria-label="Precuenta">✓</button>`}
      <button type="button" class="fx-ib" id="mas" title="Editar venta" aria-haspopup="menu" aria-expanded="false" aria-label="Editar venta">✎</button>
      <div class="fx-pop" id="masp" role="menu" hidden>${BOARD
        ? `<button type="button" id="cli" role="menuitem">Cliente y envío</button><button type="button" id="nota" role="menuitem">Nota del pedido${o.nota ? ' ✓' : ''}</button><button type="button" id="anular" class="danger-t" role="menuitem">${o.items.length ? 'Anular venta' : 'Borrar venta'}</button>`
        : `<button type="button" id="editv" role="menuitem">Editar venta</button><button type="button" id="mover" role="menuitem">Mover venta</button><button type="button" id="anular" class="danger-t" role="menuitem">${o.items.length ? 'Anular venta' : 'Borrar venta'}</button>`}</div></div>
    <div class="fx-info">${BOARD
      ? `<button type="button" class="lnk" data-cli title="Cliente y envío"><b>${esc(cli.nombre || (o.ref ? 'App #' + o.ref : '') || 'Cargar cliente')}</b></button>, ${esc(o.canal || '')}, ${esc(o.mozo || o.por || '')}, ${fecha(o.creado)} ${hhmm(o.creado)}${o.ref && cli.nombre ? ` · app #${esc(o.ref)}` : ''}${cli.tel ? ` · ${esc(cli.tel)}` : ''}${cli.dir ? `<span class="dir">${esc(cli.dir)}${o.zona ? ' · ' + esc(o.zona) : ''}${o.envio ? ' · envío ' + money(o.envio) : ''}</span>` : ''}${o.pagoPref ? ` <span class="pill">Paga con: ${esc(o.pagoPref)}</span>` : ''}${o.nota ? `<span class="nota">» ${esc(o.nota)}</span>` : ''}${cli.id && saldoCliente(cli.id) > 0 ? ` <span class="pill warn">Debe ${money(saldoCliente(cli.id))}</span>` : ''}`
      : `<button type="button" class="lnk" id="paxe" title="Cambiar la cantidad de personas"><b>${o.pax ? o.pax + ' persona' + (o.pax > 1 ? 's' : '') : 'Cargar personas'}</b></button>, ${esc(o.mozo || o.por || '')}, ${fecha(o.creado)} ${hhmm(o.creado)}${o.cliente && o.cliente.nombre ? ` · <b>${esc(o.cliente.nombre)}</b>` : ''}${o.nota ? `<span class="nota">» ${esc(o.nota)}</span>` : ''}${o.cliente && o.cliente.id && saldoCliente(o.cliente.id) > 0 ? ` <span class="pill warn">Debe ${money(saldoCliente(o.cliente.id))}</span>` : ''}`}</div>
    <div class="fx-bar"><span>ADICIONAR</span><button type="button" class="fx-ib" id="fxcfg" title="Opciones" aria-haspopup="menu" aria-expanded="false" aria-label="Opciones de adicionar">⚙</button>
      <div class="fx-pop" id="fxcfgp" role="menu" hidden><button type="button" id="fxfav" role="menuitemcheckbox" aria-checked="${fxFavOn}">${fxFavOn ? '✓ ' : ''}Mostrar favoritos</button><button type="button" id="fxhora" role="menuitemcheckbox" aria-checked="${fxHoraOn}">${fxHoraOn ? '✓ ' : ''}Mostrar hora de adición</button></div></div>
    <div class="fx-add"><button type="button" class="fx-plus" id="plus" aria-label="Adicionar: carta completa" title="Adicionar (carta completa)">+</button><div class="sd-q"><input class="search" id="q" data-live placeholder="Buscar producto…" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" aria-label="Buscar producto"><button class="sclr" id="qx" type="button" aria-label="Borrar búsqueda" hidden>×</button><div class="qres" id="qres" role="listbox" hidden></div></div></div>
    ${fxFavOn && fav.length ? `<div class="favs" role="group" aria-label="Favoritos">${fav.slice(0, 10).map(p => `<button type="button" class="fc" data-fp="${p.id}">${esc(p.name)}${pendQ.get(p.id) ? `<i>${pendQ.get(p.id)}</i>` : ''}</button>`).join('')}</div>` : ''}
    <div class="fx-scroll" data-keep="items">${o.items.some(i => !i.sent) ? `<div class="fx-yel">${o.items.map((it, i) => !it.sent && (itGroups(it).length || ordOpen === it.id) ? fxPendHtml(it, i) : '').join('')}</div>` : ''}
      <div class="fx-items">${o.items.map((it, i) => fxLineHtml(it, i)).join('') || `<p class="fx-vacio">Sin productos: buscá arriba o tocá +</p>`}</div></div>
    <div class="fx-tot">${c.desc || o.envio || o.propina || c.pagado ? `<div class="fx-sub">${c.desc ? `<div><span>Descuento ${o.desc.tipo === '%' ? o.desc.v + '%' : ''}</span><span>−${money(c.desc)}</span></div>` : ''}${o.envio ? `<div><span>Envío ${esc(o.zona || '')}</span><span>${money(o.envio)}</span></div>` : ''}${o.propina ? `<div><span>Propina</span><span>${money(o.propina)}</span></div>` : ''}${c.pagado ? `<div><span>Pagado</span><span>${money(c.pagado)}</span></div>` : ''}</div>` : ''}<div class="fx-big"><span>${c.pagado && c.resta > 0 ? 'Falta:' : 'Total:'}</span><b>${money(c.pagado && c.resta > 0 ? c.resta : c.total)}</b></div></div>
    <div class="fx-foot">${pend ? `<button type="button" class="fx-send" id="send">Confirmar pedido (${pend})</button>` : ''}<button type="button" class="fx-disc" id="desc" ${can('desc') ? '' : 'disabled'}>% Aplicar descuento${o.desc ? ' ✓' : ''}</button>${can('cobrar') ? `<button type="button" class="fx-close" id="cobrar" ${o.items.length ? '' : 'disabled'}>${BOARD ? 'Cobrar ' + money(c.resta) : 'Cerrar mesa ' + esc(P ? P.mesa : '')}</button>` : ''}</div>`;
  // mostrador express: categorías como botones de colores, buscador y productos (tocar uno lo suma a la venta de la derecha)
  const xpTitle = () => catSel === 'fav' ? 'Favoritos' : (cname.get(catSel) || '');
  const expressHtml = () => `<div class="fx-zt"><div class="fx-zones"><button type="button" class="fx-z on" tabindex="-1">Mostrador express</button></div>
    <div class="fx-zt-r"><button type="button" class="fx-xm solid express" id="np" ${o.items.length ? '' : 'disabled'} title="Deja esta venta abierta en Mostrador y empieza otra">＋ Nuevo pedido</button></div></div>
    <div class="fx-plan xp" data-keep="map"><div class="xp-q">${icon('M21 21l-4.35-4.35M11 19a8 8 0 100-16 8 8 0 000 16z', 16)}<input id="xq" placeholder="Buscar producto o código" value="${esc(xpQ)}" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Buscar producto o código"></div>
      <div class="xp-cats" role="group" aria-label="Categorías">${(fav.length ? [{ id: 'fav', name: 'Favoritos', c: '#f15d64' }] : []).concat(cats.filter(ct => prods.some(p => p.cat === ct.id)).map(ct => ({ id: ct.id, name: ct.name, c: ccol.get(ct.id) }))).map(ct => `<button type="button" class="xp-cat ${catSel === ct.id ? 'on' : ''}" data-xc="${esc(ct.id)}" style="--c:${ct.c}">${esc(ct.name)}</button>`).join('')}</div>
      <h4 class="xp-h" id="xph"></h4><div class="xp-grid" id="xpg" data-keep="xpg"></div></div>`;
  const fxHtml = !FX ? '' : `<div class="fx ${EXPR && mobTab !== 'ticket' ? '' : 'has-sel'}"><section class="fx-map">${PANEL ? P.mapInner : EXPR ? expressHtml() : pedListHtml(listOf(o), o.id)}</section><aside class="fx-side">${PANEL ? P.gotoHtml : EXPR ? '' : gotoPedidoHtml()}${fxHead}${o.id ? fxSaleHtml() : fxFormHtml()}</aside>${EXPR ? `<button type="button" class="mob-toggle" id="mobx">${mobTab === 'ticket' ? '← Volver a los productos' : `Ver pedido · ${sum(o.items, i => i.q)} · ${money(c.total)}`}</button>` : ''}</div>`;
  el.innerHTML = FX ? fxHtml : `<div class="order ${mobTab === 'ticket' ? 'show-ticket' : ''}">
    <section class="carta" data-keep="carta">${`
      <div class="bar tight"><button class="btn ghost sm" id="back">← Volver</button><h2>${esc(orderLabel(o))}</h2></div>
      ${closed ? empty('Pedido ' + o.estado, o.estado === 'cerrada' ? 'Cobrado ' + fecha(o.cerrado) + ' ' + hhmm(o.cerrado) + (o.cobro ? ' por ' + o.cobro : '') : o.motivo || '') : `
      <div class="psb">${icon('M21 21l-4.35-4.35M11 19a8 8 0 100-16 8 8 0 000 16z', 20)}<input class="search" id="q" data-live placeholder="Buscar producto…" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" aria-label="Buscar producto"><button class="sclr" id="qx" type="button" aria-label="Borrar búsqueda" hidden>×</button></div>
      <div class="cwrap"><div class="ctabs" id="ctabs" data-keep="rail">${fav.length ? `<button class="ctab fv ${catSel === 'fav' ? 'on' : ''}" data-cat="fav">★ Frecuentes</button>` : ''}${cats.filter(ct => prods.some(p => p.cat === ct.id)).map(ct => `<button class="ctab ${ct.id === catSel ? 'on' : ''}" data-cat="${ct.id}" style="--cc:${ccol.get(ct.id)}">${esc(ct.name)}</button>`).join('')}</div>
      <div class="plist" id="prods" data-keep="prods" role="listbox"></div></div>`}
    `}
    </section>
    <section class="ticket">
      ${`<div class="tk-head"><b>${esc(orderLabel(o))}</b><span class="muted">${closed && o.pax ? o.pax + ' pers · ' : ''}abierto ${hhmm(o.creado)} · ${esc(o.mozo || o.por)}</span>
        ${o.tipo === 'mesa' && !closed ? `<div class="pax" role="group" aria-label="Personas"><span class="pl ${o.pax ? '' : 'ask'}">${o.pax ? 'Personas' : '¿Cuántos son?'}</span>${[1, 2, 3, 4, 5, 6, 7, 8].map(n => `<button type="button" class="px ${o.pax === n ? 'on' : ''}" data-px="${n}">${n}</button>`).join('')}<button type="button" class="px ${o.pax > 8 ? 'on' : ''}" data-px="more">${o.pax > 8 ? o.pax : '9+'}</button></div>` : ''}
        ${o.cliente && (o.cliente.tel || o.cliente.dir) ? `<span class="muted">${esc(o.cliente.tel || '')} ${o.cliente.dir ? '· ' + esc(o.cliente.dir) : ''}</span>` : ''}
        ${o.cliente?.id && saldoCliente(o.cliente.id) > 0 ? `<span class="pill warn">Debe ${money(saldoCliente(o.cliente.id))}</span>` : ''}
        ${o.pagoPref ? `<span class="pill">Paga con: ${esc(o.pagoPref)}</span>` : ''}${o.nota ? `<span class="nota">» ${esc(o.nota)}</span>` : ''}</div>`}
      <div class="items" data-keep="items">${o.items.map((it, i) => lineHtml(it, i)).join('') || empty('Sin productos', 'Tocá un producto para sumarlo')}</div>
      <div class="tot">
        ${c.desc || o.envio || o.propina ? `<div class="row"><span>Subtotal</span><span>${money(c.sub)}</span></div>` : ''}
        ${c.desc ? `<div class="row"><span>Descuento ${o.desc.tipo === '%' ? o.desc.v + '%' : ''}</span><span>−${money(c.desc)}</span></div>` : ''}
        ${o.envio ? `<div class="row"><span>Envío ${esc(o.zona || '')}</span><span>${money(o.envio)}</span></div>` : ''}
        ${o.propina ? `<div class="row"><span>Propina</span><span>${money(o.propina)}</span></div>` : ''}
        ${c.pagado ? `<div class="row ok"><span>Pagado (${(o.pagos || []).map(p => esc(p.medio)).join(', ')})</span><span>${money(c.pagado)}</span></div>` : ''}
        <div class="row big"><span>${c.pagado && c.resta > 0 ? 'Falta' : 'Total'}</span><span>${money(c.pagado && c.resta > 0 ? c.resta : c.total)}</span></div></div>
      ${closed ? `<div class="acts"><button class="btn" id="print">Reimprimir ticket</button>${can('anular') && o.estado === 'cerrada' ? '<button class="btn ghost" id="reopen">Reabrir</button>' : ''}</div>` : `
      <div class="acts">
        <button class="btn pri wide" id="send" ${pend ? '' : 'disabled'}>Confirmar pedido${pend ? ` (${pend})` : ''}</button>
        ${can('cobrar') ? `<button class="btn ok wide" id="cobrar" ${o.items.length ? '' : 'disabled'}>Cobrar ${money(c.resta)}</button>` : ''}
        <div class="acts2">
          <button class="btn" id="cuenta" ${o.id ? '' : 'disabled'}>Precuenta</button>
          <button class="btn" id="desc" ${can('desc') && o.id ? '' : 'disabled'}>Descuento</button>
          <button class="btn" id="mas" aria-haspopup="menu" aria-expanded="false">Más ▾</button>
          <div class="mas-pop" id="masp" role="menu" hidden>
            ${o.tipo === 'mesa' ? `${o.id ? '<button class="btn ghost" id="mover" role="menuitem">Mover / juntar mesa</button>' : ''}<button class="btn ghost" id="nom" role="menuitem">Nombre de la mesa${o.cliente?.nombre ? ' ✓' : ''}</button>` : '<button class="btn ghost" id="cli" role="menuitem">Cliente y envío</button>'}
            <button class="btn ghost" id="nota" role="menuitem">Nota del pedido${o.nota ? ' ✓' : ''}</button>
            ${o.id ? `<button class="btn ghost danger-t" id="anular" role="menuitem">${o.items.length ? 'Anular pedido' : 'Borrar pedido'}</button>` : ''}
          </div>
        </div>
      </div>      </div>`}
    </section>
    <button class="mob-toggle" id="mobt">${mobTab === 'carta' ? `Ver pedido · ${sum(o.items, i => i.q)} · ${money(c.total)}` : '← Volver a la carta'}</button>
  </div>`;

  const backPage = () => {
    const cur = curO();
    // mesa abierta de un toque y sin nada cargado: se descarta sola (si venía de una reserva, la reserva vuelve a estar confirmada)
    if (cur && cur.estado === 'abierta' && cur.tipo === 'mesa' && !cur.items.length && !(cur.pagos || []).length && !cur.nota && !(cur.cliente && !cur.resId)) {
      DB.del('orders', cur.id);
      const r = cur.resId && DB.get('reservas', cur.resId);
      if (r && r.estado === 'sentada') DB.put('reservas', { ...r, estado: 'confirmada' });
    }
    if (o.tipo !== 'mesa') dropIfEmpty(o.id);
    go(listOf(o));
  };
  if ($('#back')) $('#back').onclick = PANEL ? () => go('salon') : EXPR ? () => { mobTab = 'carta'; render(); } : backPage;
  if ($('#mobx')) $('#mobx').onclick = () => { mobTab = mobTab === 'ticket' ? 'carta' : 'ticket'; render(); };
  if ($('#mobt')) $('#mobt').onclick = PANEL ? () => { cartaOpen = false; render(); } : () => { mobTab = mobTab === 'carta' ? 'ticket' : 'carta'; mobAuto = false; render(); };
  const save = patch => DB.put('orders', { ...curO(), ...patch });

  if (PANEL && !o.id) { // mesa libre: solo el formulario de apertura (no queda ningún pedido hasta tocar «Abrir mesa»)
    P.bindMap();
    $('#fjoin') && ($('#fjoin').onclick = () => joinExtra(P.mesa));
    $('#fmove') && ($('#fmove').onclick = () => { const t = freeTable(P.mesa); startPlacing({ n: P.mesa, moving: true, pf: t && t.pf || 'sq', po: t && t.po || 'v', pos: t ? { x: t.px, y: t.py } : null }); });
    $('#fquit') && ($('#fquit').onclick = () => quitFree(P.mesa));
    const fp = $('#fpax'), fo = $('#fopen');
    const setPax = v => { v = Math.max(0, Math.min(99, Math.round(+v || 0))); fxDraft.pax = v || ''; fp.value = v || ''; fo.disabled = !(v > 0); };
    fp.oninput = () => { fp.value = fp.value.replace(/\D/g, '').slice(0, 3); fxDraft.pax = fp.value; fo.disabled = !(+fp.value > 0); };
    $$('[data-st]', el).forEach(b => b.onclick = () => setPax((+fp.value || 0) + +b.dataset.st));
    $('#fcli').oninput = e => { fxDraft.cli = e.target.value; };
    $('#fmozo').onchange = e => { fxDraft.mozo = e.target.value; };
    $('#fnota').oninput = e => { fxDraft.nota = e.target.value; };
    const abrir = () => {
      const pax = +fp.value;
      if (!(pax > 0)) { toast('Cargá cuántas personas son', 1); return fp.focus(); }
      const nm = fxDraft.cli.trim();
      o.pax = pax; o.mozo = fxDraft.mozo || ME.name; o.nota = fxDraft.nota.trim();
      o.cliente = nm ? { ...(o.cliente || {}), nombre: nm } : (o.cliente && o.cliente.tel ? { ...o.cliente, nombre: '' } : null);
      ensure(); fxDraft = null;
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      render();
    };
    fo.onclick = abrir;
    [fp, $('#fcli')].forEach(inp => inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); abrir(); } });
    if (!document.querySelector('.modal-bg') && matchMedia('(pointer:fine)').matches) { fp.focus(); try { fp.setSelectionRange(fp.value.length, fp.value.length); } catch { } }
    return;
  }

  if (closed) {
    $('#print').onclick = () => queuePrint(ticketHTML(o), 'ticket');
    $('#reopen') && ($('#reopen').onclick = () => confirmBox('¿Reabrir? Se borran los pagos registrados (el stock ya descontado no se devuelve).', () => save({ estado: 'abierta', pagos: [], cerrado: null, cajaId: null })));
    return;
  }
  const grid = $('#prods'), q = $('#q'), qx = $('#qx'), res = $('#qres');
  let list = [], hi = -1;
  const rowHtml = (p, i, srch) => { const pr = promoFor(p), out = sinStock(p), n = pendQ.get(p.id) || 0; return `<button type="button" class="prod ${out ? 'out' : ''} ${i === hi ? 'hi' : ''} ${n ? 'in' : ''}" data-p="${p.id}" role="option" style="--cc:${ccol.get(p.cat) || 'var(--acc)'}">${n ? `<i class="qn">${n}</i>` : ''}<span class="pi"><span class="pn"><b>${esc(p.name)}</b>${srch && cname.get(p.cat) ? `<small>${esc(cname.get(p.cat))}</small>` : ''}</span><span class="pp">${out ? '<em>sin stock</em>' : ''}${pr ? `<i class="promo">−${pr.pct}%</i>` : ''}${money(p.price)}</span></span>${p.img ? `<img src="${esc(p.img)}" alt="" loading="lazy">` : ''}</button>`; };
  const drawProds = () => {
    if (FX) { // panel: la grilla de la carta solo se arma por categoría; lo que se escribe aparece en una lista debajo del buscador (Enter suma el primero)
      if (grid) {
        grid.className = 'plist';
        grid.innerHTML = (catSel === 'fav' ? fav : prods.filter(p => p.cat === catSel)).map(p => rowHtml(p, null, false)).join('') || '<p class="muted pnone">Sin productos en esta categoría</p>';
        $$('.prod', grid).forEach(b => b.onclick = () => pick(DB.get('prods', b.dataset.p)));
      }
      const t = q.value.trim(); list = sk(t) ? search(t).slice(0, 40) : [];
      if (hi >= list.length) hi = list.length - 1;
      qx.hidden = !t; res.hidden = !t;
      res.innerHTML = !t ? '' : list.map((p, i) => { const pr = promoFor(p), out = sinStock(p); return `<button type="button" class="qr ${i === hi ? 'hi' : ''} ${out ? 'out' : ''}" data-p="${p.id}" role="option"><span><b>${esc(p.name)}</b><small>${esc(cname.get(p.cat) || '')}${out ? ' · sin stock' : ''}</small></span><em>${pr ? `<i class="promo">−${pr.pct}%</i> ` : ''}${money(p.price)}</em></button>`; }).join('') || `<p class="muted pnone">No hay «${esc(t)}» en la carta</p>`;
      $$('.qr', res).forEach(b => b.onclick = () => pick(DB.get('prods', b.dataset.p)));
      return;
    }
    const t = q.value.trim(), srch = !!sk(t);
    list = srch ? search(t) : catSel === 'fav' ? fav : prods.filter(p => p.cat === catSel);
    if (hi >= list.length) hi = list.length - 1;
    grid.className = 'plist' + (srch ? ' q' : '');
    $('#ctabs', el).classList.toggle('dim', srch);
    qx.hidden = !t;
    grid.innerHTML = list.map((p, i) => rowHtml(p, i, srch)).join('') || `<p class="muted pnone">${srch ? `No hay «${esc(t)}» en la carta` : 'Sin productos en esta categoría'}</p>`;
    $$('.prod', grid).forEach(b => b.onclick = () => pick(DB.get('prods', b.dataset.p)));
  };
  const paintHi = () => $$(FX ? '.qr' : '.prod', FX ? res : grid).forEach((b, i) => { b.classList.toggle('hi', i === hi); i === hi && b.scrollIntoView({ block: 'nearest' }); });
  const pick = p => { if (!p) return; ordQ = ''; q.value = ''; hi = -1; if (FX) drawProds(); addProduct(p); };
  // mostrador express: la grilla de la izquierda
  const expressBind = () => {
    const xq = $('#xq', el), xg = $('#xpg', el), xh = $('#xph', el);
    const drawXp = () => {
      const t = xq.value.trim(), srch = !!sk(t);
      const l = srch ? search(t).slice(0, 60) : (catSel === 'fav' ? fav : prods.filter(p => p.cat === catSel));
      xh.textContent = (srch ? 'Resultados' : xpTitle()) + ' (' + l.length + ')';
      xg.innerHTML = l.map(p => `<button type="button" class="xp-p ${sinStock(p) ? 'out' : ''} ${pendQ.get(p.id) ? 'in' : ''}" data-xp="${p.id}" style="--c:${ccol.get(p.cat) || '#9a9a9a'}"><b>${esc(p.name)}</b><span>${money(p.price)}</span>${pendQ.get(p.id) ? `<i>${pendQ.get(p.id)}</i>` : ''}</button>`).join('') || `<p class="muted pnone">${srch ? 'No hay «' + esc(t) + '» en la carta' : 'Sin productos en esta categoría'}</p>`;
      $$('.xp-p', xg).forEach(b => b.onclick = () => { xpQ = ''; xq.value = ''; pick(DB.get('prods', b.dataset.xp)); });
    };
    xq.oninput = () => { xpQ = xq.value; drawXp(); };
    xq.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); const b = $('.xp-p', xg); if (b) b.click(); } else if (e.key === 'Escape' && xq.value) { xq.value = ''; xpQ = ''; drawXp(); } };
    $$('[data-xc]', el).forEach(b => b.onclick = () => { catSel = b.dataset.xc; xq.value = ''; xpQ = ''; $$('[data-xc]', el).forEach(x => x.classList.toggle('on', x === b)); drawXp(); xg.scrollTop = 0; });
    $('#np', el).onclick = () => { if (!o.items.length) return; xpQ = ''; newOrder({ tipo: 'mostrador', canal: 'Mostrador', etapa: 'nuevo', cliente: null, express: true }); };
    drawXp();
    if (!document.querySelector('.modal-bg') && matchMedia('(pointer:fine)').matches) { xq.focus(); try { xq.setSelectionRange(xq.value.length, xq.value.length); } catch { } }
  };
  q.value = ordQ; if (ordQ) hi = 0;
  q.oninput = () => { ordQ = q.value; hi = sk(q.value) ? 0 : -1; drawProds(); };
  q.onkeydown = e => {
    const n = list.length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!n) return; const d = e.key === 'ArrowDown' ? 1 : -1; hi = hi < 0 ? (d > 0 ? 0 : n - 1) : (hi + d + n) % n; paintHi(); }
    else if (e.key === 'Enter') { e.preventDefault(); const p = list[hi >= 0 ? hi : sk(q.value) ? 0 : -1]; p ? pick(p) : (q.value.trim() && toast('No hay «' + q.value.trim() + '» en la carta', 1)); }
    else if (e.key === 'Escape' && q.value) { e.preventDefault(); q.value = ''; ordQ = ''; hi = -1; drawProds(); }
  };
  qx.onclick = () => { q.value = ''; ordQ = ''; hi = -1; drawProds(); q.focus(); };
  $$('[data-cat]', el).forEach(b => b.onclick = () => { catSel = b.dataset.cat; q.value = ''; ordQ = ''; hi = -1; $$('[data-cat]', el).forEach(x => x.classList.toggle('on', x === b)); drawProds(); grid.scrollTop = 0; });
  drawProds();
  if (!document.querySelector('.modal-bg') && (hadFocus || matchMedia('(pointer:fine)').matches)) { q.focus(); try { q.setSelectionRange(q.value.length, q.value.length); } catch { } }

  const closePanel = () => { ordOpen = null; if (mobAuto) { if (FX) cartaOpen = true; else mobTab = 'carta'; mobAuto = false; } };
  const addProduct = p => {
    const groups = (p.mods || []).map(id => DB.get('mods', id)).filter(Boolean);
    const stationOf = () => p.station || settings().estaciones[0];
    // un panel abierto que ya está completo se cierra solo cuando se suma otro producto
    const prev = ordOpen && peek().items.find(i => i.id === ordOpen);
    if (prev && !itFalta(prev).length) closePanel();
    const push = (mods, nota, qty = 1, price) => {
      const cur = curO();
      const pr = price ?? p.price;
      const promo = price == null ? promoFor(p) : null;
      if (promo) mods = mods.concat({ g: 'promo', n: promo.nombre + ' −' + promo.pct + '%', p: -Math.round((pr + sum(mods, m => m.p)) * promo.pct / 100), pct: promo.pct });
      let it = FX ? null : cur.items.find(i => !i.sent && i.pid === p.id && i.p === pr && JSON.stringify(i.mods) === JSON.stringify(mods) && (i.nota || '') === (nota || ''));
      if (it) it.q += qty; else for (let k = 0; k < (FX ? qty : 1); k++) cur.items.push(it = { id: uid(), pid: p.id, n: p.name, p: pr, q: FX ? 1 : qty, mods: FX ? mods.map(m => ({ ...m })) : mods, nota: nota || '', station: stationOf(), by: ME.name, t: Date.now() });
      ordFlash = it.id;
      DB.put('orders', cur);
      toast('+ ' + p.name + (promo ? ' · ' + promo.nombre : ''));
    };
    if (p.libre) return ask(p.name, [{ name: 'n', label: 'Descripción', value: '' }, { name: 'p', label: 'Precio', type: 'number', inputmode: 'numeric' }], v => { if (!+v.p) return false; push([], v.n, 1, +v.p); }, 'Agregar');
    // como en Fudo: se suma al toque. Si tiene algo obligatorio (ej: "elegí 2 cervezas") las opciones se abren ahí abajo, en el mismo ticket;
    // los extras opcionales se agregan después, tocando el renglón.
    if (FX || !groups.some(g => gNeed(g) > 0)) return push([], '');
    const cur = curO(), promo = promoFor(p);
    const it = { id: uid(), pid: p.id, n: p.name, p: p.price, q: 1, mods: promo ? [{ g: 'promo', n: promo.nombre + ' −' + promo.pct + '%', p: -Math.round(p.price * promo.pct / 100), pct: promo.pct }] : [], nota: '', station: stationOf(), by: ME.name };
    cur.items.push(it);
    ordOpen = it.id; ordFlash = it.id;
    if (matchMedia('(max-width:760px)').matches) { if (PANEL) { if (cartaOpen) { cartaOpen = false; mobAuto = true; } } else if (mobTab !== 'ticket') { mobTab = 'ticket'; mobAuto = true; } }
    DB.put('orders', cur);
    toast('+ ' + p.name + (promo ? ' · ' + promo.nombre : ''));
  };
  // "+": ventana ADICIONAR de Fudo — categorías a la izquierda, productos a la derecha; cada toque suma uno, «Continuar» los agrega todos
  const openAdd = () => {
    const cl = cats.filter(ct => prods.some(p => p.cat === ct.id));
    const sel = new Map();
    let cat = (catSel && catSel !== 'fav' && cl.find(ct => ct.id === catSel) ? catSel : cl[0] && cl[0].id), qq = '';
    modal(`<div class="fxm"><div class="fxm-h"><b>ADICIONAR</b><input id="fxq" placeholder="Buscar…" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Buscar en la carta"><button type="button" class="fxm-x" data-close aria-label="Cerrar">✕</button></div>
      <div class="fxm-b"><nav id="fxc" aria-label="Categorías"></nav><div id="fxl" role="listbox" aria-label="Productos"></div></div>
      <div class="fxm-f"><button type="button" class="btn ghost" data-close>Cancelar</button><button type="button" class="btn pri" id="fxok" disabled>Continuar</button></div></div>`, (m, close) => {
      const L = $('#fxl', m), C = $('#fxc', m), Q = $('#fxq', m), OK = $('#fxok', m);
      let shown = [];
      const total = () => [...sel.values()].reduce((a, b) => a + b, 0);
      const draw = () => {
        const t = qq.trim(), srch = !!sk(t);
        shown = srch ? search(t) : prods.filter(p => p.cat === cat);
        C.innerHTML = cl.map(ct => `<button type="button" class="${!srch && ct.id === cat ? 'on' : ''}" data-c="${esc(ct.id)}">${esc(ct.name)}</button>`).join('');
        L.innerHTML = shown.map(p => { const n = sel.get(p.id) || 0, out = sinStock(p), pr = promoFor(p); return `<div class="fxp ${n ? 'on' : ''} ${out ? 'out' : ''}" data-p="${esc(p.id)}" role="option" aria-selected="${!!n}" tabindex="0"><i class="rd">${n || ''}</i><span class="fxn">${esc(p.name)}${srch && cname.get(p.cat) ? `<small>${esc(cname.get(p.cat))}</small>` : ''}${out ? '<em>sin stock</em>' : ''}</span><b>${pr ? `<i class="promo">−${pr.pct}%</i> ` : ''}${money(p.price)}</b>${n ? `<span class="fxm-minus" data-minus="${esc(p.id)}" role="button" aria-label="Sacar uno de ${esc(p.name)}">−</span>` : ''}</div>`; }).join('') || `<p class="muted pnone">${srch ? `No hay «${esc(t)}» en la carta` : 'Sin productos en esta categoría'}</p>`;
        const n = total(); OK.disabled = !n; OK.textContent = n ? `Continuar (${n})` : 'Continuar';
      };
      const bump = (id, d) => { const n = Math.max(0, (sel.get(id) || 0) + d); n ? sel.set(id, n) : sel.delete(id); const keep = L.scrollTop; draw(); L.scrollTop = keep; };
      L.onclick = e => { const mi = e.target.closest('[data-minus]'); if (mi) return bump(mi.dataset.minus, -1); const r = e.target.closest('[data-p]'); if (r) bump(r.dataset.p, 1); };
      L.onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset && e.target.dataset.p) { e.preventDefault(); bump(e.target.dataset.p, 1); } };
      C.onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; cat = b.dataset.c; qq = ''; Q.value = ''; draw(); L.scrollTop = 0; };
      Q.oninput = () => { qq = Q.value; draw(); L.scrollTop = 0; };
      Q.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); if (sk(Q.value) && shown[0]) { bump(shown[0].id, 1); Q.select(); } else if (total()) OK.click(); } };
      OK.onclick = () => { const add = [...sel]; close(); add.forEach(([id, n]) => { const p = DB.get('prods', id); if (!p) return; for (let k = 0; k < (p.libre ? 1 : n); k++) addProduct(p); }); };
      draw();
      if (matchMedia('(pointer:fine)').matches) Q.focus();
    }, 'fx');
  };
  // cambios en las opciones de un renglón (se guardan al toque)
  const changeItem = (idx, fn) => {
    const cur = curO(), it = cur.items[idx]; if (!it || it.sent) return;
    it.mods = it.mods || [];
    if (fn(it) === false) return;
    const pm = it.mods.find(m => m.g === 'promo' && m.pct); // el descuento de la promo sigue al precio con las opciones
    if (pm) pm.p = -Math.round((it.p + sum(it.mods.filter(m => m.g !== 'promo'), m => m.p)) * pm.pct / 100);
    const gs = itGroups(it);
    if (FX) { /* el bloque amarillo ya muestra los desplegables */ }
    else if (itFalta(it).length) ordOpen = it.id;
    else if (ordOpen === it.id && gs.length && gs.every(g => gNeed(g) > 0 && (gRadio(g) || gCount(it, g) >= gMax(g)))) closePanel(); // todo elegido y completo: se cierra solo
    DB.put('orders', cur);
  };
  const pickOpt = (idx, gid, on) => changeItem(idx, it => {
    const g = DB.get('mods', gid), op = g && g.opts.find(x => x.n === on); if (!op) return false;
    const c = it.mods.filter(m => m.g === g.id && m.n === op.n).length;
    if (gRadio(g)) {
      if (c) { if (gNeed(g)) return false; it.mods = it.mods.filter(m => m.g !== g.id); }
      else { it.mods = it.mods.filter(m => m.g !== g.id); it.mods.push({ g: g.id, n: op.n, p: op.p || 0 }); }
    } else if (c >= oMax(g, op)) { toast(op.max > 0 && c >= op.max ? `Máximo ${op.max} de ${op.n}` : `Ya elegiste ${gMax(g)} en ${g.name}`, 1); return false; }
    else if (gCount(it, g) >= gMax(g)) { toast(`Ya elegiste ${gMax(g)} en ${g.name}`, 1); return false; }
    else it.mods.push({ g: g.id, n: op.n, p: op.p || 0 });
  });
  $$('[data-oc]', el).forEach(b => b.onclick = () => pickOpt(+b.dataset.oc, b.dataset.g, b.dataset.n));
  $$('[data-xs]', el).forEach(sel => sel.onchange = () => {
    const idx = +sel.dataset.xs, gid = sel.dataset.g, v = sel.value, g = DB.get('mods', gid);
    sel.blur(); // si no, el desplegable seguiría con el foco y la pantalla no se actualizaría
    if (!g) return;
    if (!v) return changeItem(idx, it => { if (!gRadio(g)) return false; it.mods = (it.mods || []).filter(m => m.g !== gid); });
    pickOpt(idx, gid, v);
  });
  $$('[data-mx]', el).forEach(b => b.onclick = e => { e.stopPropagation(); changeItem(+b.dataset.mx, it => { const k = it.mods.map((m, j) => m.g === b.dataset.g && m.n === b.dataset.n ? j : -1).filter(j => j >= 0).pop(); if (k == null) return false; it.mods.splice(k, 1); }); });
  $$('[data-done]', el).forEach(b => b.onclick = () => { closePanel(); render(); });
  $$('[data-quit]', el).forEach(b => b.onclick = () => { const cur = curO(); cur.items.splice(+b.dataset.quit, 1); closePanel(); DB.put('orders', cur); });
  $$('[data-note]', el).forEach(inp => {
    let t = null;
    const saveNote = () => { clearTimeout(t); const cur = curO(), it = cur.items[+inp.dataset.note], v = inp.value.trim(); if (it && !it.sent && (it.nota || '') !== v) { it.nota = v; DB.put('orders', cur); } };
    inp.oninput = () => { clearTimeout(t); t = setTimeout(saveNote, 350); };
    inp.onblur = saveNote;
    inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); saveNote(); const it = curO().items[+inp.dataset.note]; if (it && !itFalta(it).length) closePanel(); render(); } else if (e.key === 'Escape') { e.preventDefault(); inp.blur(); } };
  });

  $$('[data-qc]', el).forEach(b => b.onclick = () => { const cur = curO(), it = cur.items[+b.dataset.qc]; if (!it || it.sent) return; it.nota = notaToggle(it.nota, b.dataset.t); DB.put('orders', cur); });
  $$('[data-q]', el).forEach(b => b.onclick = () => {
    const cur = curO(), it = cur.items[+b.dataset.q], d = +b.dataset.d;
    if (it.sent && d < 0 && !can('anular')) return toast('Ya se envió: pedile al encargado', 1);
    const apply = motivo => { it.q += d; if (motivo) (cur.bajas = cur.bajas || []).push({ n: it.n, q: 1, motivo, por: ME.name, t: Date.now() }); if (it.q <= 0) cur.items.splice(+b.dataset.q, 1); DB.put('orders', cur); };
    if (it.sent && d < 0) ask(`Sacar 1 ${it.n}`, [{ name: 'm', label: 'Motivo', value: 'Error de carga' }], v => apply(v.m || 'Sin motivo'), 'Sacar'); else apply();
  });
  $$('[data-edit]', el).forEach(d => d.onclick = () => {
    const it = curO().items[+d.dataset.edit];
    if (!it) return;
    if (it.sent) return toast('Ya se envió a cocina');
    if (ordOpen === it.id) closePanel(); else ordOpen = it.id;
    render();
  });
  const popMenu = (btn, pop) => { // menús chicos (Más / ✎ / ⚙): se cierran al tocar afuera, con Escape o al elegir algo
    if (!btn || !pop) return;
    const hideP = () => { pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); document.removeEventListener('click', outside, true); document.removeEventListener('keydown', esc2, true); };
    const outside = e => { if (!pop.contains(e.target) && !btn.contains(e.target)) hideP(); };
    const esc2 = e => { if (e.key === 'Escape') { e.stopPropagation(); hideP(); } };
    btn.onclick = () => { if (!pop.hidden) return hideP(); pop.hidden = false; btn.setAttribute('aria-expanded', 'true'); setTimeout(() => { document.addEventListener('click', outside, true); document.addEventListener('keydown', esc2, true); }, 0); };
    pop.addEventListener('click', e => { if (e.target.closest('button')) hideP(); });
  };
  popMenu($('#mas'), $('#masp')); popMenu($('#fxcfg'), $('#fxcfgp'));
  if ($('#send')) $('#send').onclick = () => {
    const cur = curO(), bad = ordFalta(cur);
    if (bad) { if (FX) ordFlash = bad.id; else ordOpen = bad.id; render(); return toast(`Falta elegir las opciones de ${bad.n}`, 1); }
    sendKitchen(cur);
    // "Confirmar pedido" (como en Fudo): sale la comanda. Mesa: se vuelve sola al salón; mostrador y delivery se quedan para cobrar
    if (cur.tipo === 'mesa') { if (PANEL) { cartaOpen = false; ordOpen = null; } else go('salon'); }
    toast('Pedido confirmado · ' + orderLabel(cur));
  };
  if ($('#cuenta')) $('#cuenta').onclick = () => { const cur = curO(); save({ cuenta: true }); queuePrint(ticketHTML(cur, 'PRECUENTA'), 'ticket'); PANEL && toast('Precuenta enviada a imprimir'); };
  if ($('#desc')) $('#desc').onclick = () => {
    const L = settings().descuentos || [];
    if (!L.length) return descCustom();
    modal(`<h3>Descuento</h3><div class="presets">${L.map((d, i) => `<button class="btn" data-pre="${i}">${esc(d.nombre)} <b>${d.tipo === '%' ? d.v + '%' : money(d.v)}</b></button>`).join('')}</div>
      <div class="btns"><button class="btn ghost" data-close>Cancelar</button>${o.desc ? '<button class="btn ghost" id="sindesc">Quitar descuento</button>' : ''}<button class="btn" id="otro">Otro monto o propina…</button></div>`, (m, close) => {
      $$('[data-pre]', m).forEach(b => b.onclick = () => { const d = L[+b.dataset.pre]; close(); save({ desc: { tipo: d.tipo, v: d.v, motivo: d.nombre, por: ME.name } }); toast('Descuento ' + d.nombre); });
      $('#sindesc', m) && ($('#sindesc', m).onclick = () => { close(); save({ desc: null }); });
      $('#otro', m).onclick = () => { close(); descCustom(); };
    });
  };
  const descCustom = () => ask('Descuento y propina', [
    { name: 'tipo', label: 'Tipo de descuento', type: 'select', options: [['%', 'Porcentaje'], ['$', 'Monto fijo']], value: o.desc?.tipo || '%' },
    { name: 'v', label: 'Valor (0 = sin descuento)', type: 'number', inputmode: 'decimal', value: o.desc?.v || '' },
    { name: 'motivo', label: 'Motivo', value: o.desc?.motivo || '' },
    { name: 'propina', label: 'Propina $', type: 'number', inputmode: 'numeric', value: o.propina || '' }],
    v => save({ desc: +v.v ? { tipo: v.tipo, v: +v.v, motivo: v.motivo, por: ME.name } : null, propina: +v.propina || 0 }));
  if ($('#nota')) $('#nota').onclick = () => ask('Nota del pedido', [{ name: 'nota', label: 'Nota para cocina', value: o.nota || '' }], v => save({ nota: v.nota }));
  $$('#cli,[data-cli]', el).forEach(b => b.onclick = () => {
    const s2 = settings();
    ask('Datos del cliente', clienteFields(o.cliente || {}).concat(s2.envios.length ? [{ name: 'envio', label: 'Envío', type: 'select', value: s2.envios.findIndex(e => e.zona === o.zona), options: [['-1', 'Sin envío / retira']].concat(s2.envios.map((e, i) => [i, `${e.zona} · ${money(e.precio)}`])) }] : []), v => {
      const env = v.envio != null && +v.envio >= 0 ? s2.envios[+v.envio] : null;
      save({ cliente: upsertCliente(v), envio: env ? env.precio : 0, zona: env?.zona || '', tipo: v.dir || o.tipo === 'delivery' && o.ref ? 'delivery' : o.tipo });
    });
    bindClienteLookup($('.modal'));
  });
  const askPax = () => ask('Personas en la mesa', [{ name: 'pax', label: 'Cantidad', type: 'number', inputmode: 'numeric', value: peek().pax || '' }], v => save({ pax: Math.max(0, +v.pax || 0) }), 'Listo');
  $$('[data-px]', el).forEach(b => b.onclick = () => {
    paxOpen = false;
    if (b.dataset.px === 'more') return ask('Personas en la mesa', [{ name: 'pax', label: 'Cantidad', type: 'number', inputmode: 'numeric', value: o.pax > 8 ? o.pax : 9 }], v => save({ pax: Math.max(0, +v.pax || 0) }), 'Listo');
    save({ pax: +b.dataset.px });
  });
  $('#nom') && ($('#nom').onclick = () => ask('Nombre de la mesa', [{ name: 'nombre', label: 'Nombre (opcional)', value: o.cliente?.nombre || '' }], v => save({ cliente: v.nombre ? { ...(o.cliente || {}), nombre: v.nombre } : null }), 'Guardar'));
  $('#mover') && ($('#mover').onclick = () => ask('Mover a otra mesa', [{ name: 'mesa', label: 'Mesa destino' }], v => {
    const m = v.mesa.trim().toUpperCase(); if (!m) return false;
    if (!allTables().includes(m)) { toast('No existe la mesa ' + m, 1); return false; }
    const busy = DB.list('orders').find(x => x.estado === 'abierta' && x.tipo === 'mesa' && x.mesa === m && x.id !== o.id);
    if (busy) confirmBox(`La mesa ${m} está ocupada. ¿Juntar las dos cuentas?`, () => {
      const cur = curO(); DB.put('orders', { ...busy, items: busy.items.concat(cur.items), pagos: (busy.pagos || []).concat(cur.pagos || []), pax: (busy.pax || 0) + (cur.pax || 0) });
      DB.put('orders', { ...cur, estado: 'anulada', motivo: 'Unida a mesa ' + m, items: [], pagos: [] }); selMesa(busy.mesa);
    }, 'Juntar');
    else { save({ mesa: m }); selMesa(m); }
  }, 'Mover'));
  $('#anular') && ($('#anular').onclick = () => {
    const cur = curO();
    if (!cur.items.length) { DB.del('orders', o.id); return go(listOf(o)); }
    if (!can('anular')) return toast('Solo el encargado puede anular', 1);
    ask('Anular ' + orderLabel(cur), [{ name: 'motivo', label: 'Motivo', ph: 'Ej: se fueron, error de carga' }], v => {
      DB.put('orders', { ...cur, estado: 'anulada', motivo: v.motivo || 'Sin motivo', anuladaPor: ME.name, cerrado: Date.now() });
      DB.list('kds').filter(k => k.orderId === cur.id && k.estado === 'pendiente').forEach(k => DB.put('kds', { ...k, estado: 'anulado' }));
      syncInbox(cur, 'rechazado');
      go(listOf(o));
    }, 'Anular');
  });
  $('#cobrar') && ($('#cobrar').onclick = () => cobrar(o.id));
  if (FX) {
    if (PANEL) P.bindMap(); else if (EXPR) expressBind(); else { pedListBind(el, listOf(o), o.id); gotoPedidoBind(el, o.id); }
    $('#plus').onclick = () => openAdd();
    $$('[data-fp]', el).forEach(b => b.onclick = () => pick(DB.get('prods', b.dataset.fp)));
    $('#paxe') && ($('#paxe').onclick = askPax);
    $('#editv') && ($('#editv').onclick = () => { const cur = curO(); ask('Editar venta', [
      { name: 'pax', label: 'Personas', type: 'number', inputmode: 'numeric', value: cur.pax || '' },
      { name: 'cliente', label: 'Cliente', value: (cur.cliente && cur.cliente.nombre) || '' },
      { name: 'mozo', label: 'Camarero', type: 'select', options: mozoOpts(cur.mozo || ME.name), value: cur.mozo || ME.name },
      { name: 'nota', label: 'Comentario (sale en la comanda)', type: 'textarea', rows: 2, value: cur.nota || '' }],
      v => { const nm = v.cliente.trim(); save({ pax: Math.max(0, +v.pax || 0), mozo: v.mozo, nota: v.nota.trim(), cliente: nm ? { ...(cur.cliente || {}), nombre: nm } : (cur.cliente && cur.cliente.tel ? { ...cur.cliente, nombre: '' } : null) }); }); });
    $('#fxfav').onclick = () => { local.set('fxFav', !fxFavOn); render(); };
    $('#fxhora').onclick = () => { local.set('fxHora', !fxHoraOn); render(); };
  }
  { const f = $('.it.flash, .fx-pi.flash, .fx-it.flash', el) || $('.it.open', el); if (f && (ordFlash || ordOpen)) f.scrollIntoView({ block: 'nearest' }); ordFlash = null; }
}

function sendKitchen(o) {
  const nuevos = o.items.filter(i => !i.sent);
  if (!nuevos.length) return;
  const est = settings().estaciones, kds = kdsOn();
  const prevR = o.rondas ?? (o.items.some(i => i.sent) ? 1 : 0), ronda = prevR + 1; // "Comanda 2" = adicional
  const byStation = {};
  nuevos.forEach(i => { const p = DB.get('prods', i.pid); const st = i.station || p?.station || est[0]; if (st === 'Ninguna' || p?.kitchen === false) return; (byStation[st] = byStation[st] || []).push(i); });
  Object.entries(byStation).forEach(([station, items]) => {
    const d = { orderId: o.id, label: orderLabel(o), canal: o.canal, tipo: o.tipo, mesa: o.mesa || '', num: o.num, cli: o.cliente?.nombre || '', pax: o.pax || 0, ronda, adic: ronda > 1, station, por: ME?.name || 'Online', nota: o.nota || '', t: Date.now(), estado: 'pendiente', items: items.map(i => ({ n: i.n, q: i.q, mods: i.mods, nota: i.nota })) };
    const k = kds ? DB.put('kds', d) : d; // con el monitor apagado no se guarda nada en cocina: solo se imprime
    if (local.get('printComandas') !== false || !kds) queuePrint(comandaHTML(k), 'comanda'); // sin monitor de cocina, imprimir es la única forma de avisarle a la cocina
  });
  nuevos.forEach(i => i.sent = true);
  ordOpen = null;
  const cur = DB.get('orders', o.id) || o;
  DB.put('orders', { ...cur, items: o.items, rondas: Object.keys(byStation).length ? ronda : prevR, etapa: o.tipo !== 'mesa' && (o.etapa || 'nuevo') === 'nuevo' ? 'cocina' : o.etapa });
  if (!Object.keys(byStation).length) toast('Marcado como enviado');
}

/* ───────── cobrar (parcial, dividido, cuenta corriente) ───────── */
function cobrar(id, entregar) {
  const caja = openCash();
  if (!caja) return abrirCaja(() => cobrar(id, entregar), 'Abrí la caja para cobrar');
  const o0 = DB.get('orders', id);
  const bad0 = ordFalta(o0);
  if (bad0) { ordWant = bad0.id; toast(`Falta elegir las opciones de ${bad0.n}`, 1); let rid = null; try { rid = route.id && decodeURIComponent(route.id); } catch { }
    if ((route.v === 'orden' && route.id === id) || (route.v === 'salon' && o0.tipo === 'mesa' && rid === o0.mesa)) { if (route.v === 'salon') ordFlash = bad0.id; else ordOpen = bad0.id; render(); } else go('orden', id); return; }
  if (o0.items.some(i => !i.sent) && (o0.tipo === 'mesa' || o0.express)) sendKitchen(o0);
  const s = settings();
  const prev = (o0.pagos || []).length;
  let pagos = (o0.pagos || []).slice();
  // medios: los de PedidosYa/Rappi solo aparecen en pedidos de esa app; "Cuenta corriente" queda en "Otros"
  const canal = (o0.canal || '').toLowerCase(), esApp = x => /pedidosya|rappi/i.test(x);
  const delCanal = /pedidosya/.test(canal) ? x => /pedidosya/i.test(x) : /rappi/.test(canal) ? x => /rappi/i.test(x) : () => false;
  const medios = s.medios.filter(x => !esApp(x) || delCanal(x)).sort((a, b) => (delCanal(b) ? 1 : 0) - (delCanal(a) ? 1 : 0));
  const mCore = medios.filter(x => !/cuenta corriente/i.test(x)), mMas = medios.filter(x => /cuenta corriente/i.test(x));
  const mBtn = x => `<button class="btn medio" data-m="${esc(x)}">${esc(x)}</button>`;
  modal(`<h3>Cobrar · ${esc(orderLabel(o0))}</h3><div class="pay-total" id="pt"></div>
    <div class="medios">${mCore.map(mBtn).join('')}${mMas.length ? '<button class="btn ghost" id="otros" type="button">Otros ▾</button>' : ''}</div>
    <div class="medios" id="medios2" hidden>${mMas.map(mBtn).join('')}</div>
    <div id="pl"></div>
    <div class="split-row"><button class="btn ghost sm" id="dividir" type="button">Dividir la cuenta ▾</button></div>
    <div id="splitbox" hidden><div class="split"><span class="muted">Dividir:</span>${[2, 3, 4, 5, 6].map(n => `<button class="chip" data-split="${n}">÷${n}</button>`).join('')}<button class="chip" id="porprod">Por producto</button></div>
    <div id="byitem" class="byitem" hidden></div></div>
    <div class="btns"><button class="btn ghost" data-close>Cancelar</button><button class="btn" id="parcial" hidden>Guardar pago parcial</button><button class="btn ok" id="fin" disabled>Cerrar cuenta</button></div>`, (m, close) => {
    const tot = () => orderCalc({ ...DB.get('orders', id), pagos });
    const drawTot = () => {
      const t = tot(); $('#pt', m).innerHTML = `<div class="row big"><span>Total</span><span>${money(t.total)}</span></div><div class="row ${t.resta > 0 ? 'warn' : 'ok'}"><span>${t.resta > 0 ? 'Falta' : 'Vuelto'}</span><span>${money(Math.abs(t.resta))}</span></div>`;
      $('#fin', m).disabled = !(pagos.length && t.resta <= 0);                 // se habilita solo cuando está todo cubierto
      $('#parcial', m).hidden = !(pagos.length > prev && t.resta > 0);         // pago parcial: solo si cargó algo y todavía falta
    };
    // cobro por producto: cada pago puede llevar los ítems que paga (p.items = [{i, q}])
    let sel = {}, abierto = false;
    const ords = () => DB.get('orders', id);
    const pagadoQ = i => sum(pagos, p => sum(p.items || [], x => x.i === i ? x.q : 0));
    const restaQ = i => ords().items[i].q - pagadoQ(i);
    const selSub = () => sum(Object.entries(sel), ([i, q]) => q * (ords().items[+i].p + sum(ords().items[+i].mods || [], mm => mm.p)));
    const selMonto = () => {
      const o = ords(), c = orderCalc({ ...o, pagos }), ss = selSub();
      if (!ss) return 0;
      const todo = o.items.every((it, i) => (sel[i] || 0) >= restaQ(i));
      if (todo) return Math.max(0, c.resta);                       // lo que queda: exacto, sin redondeos
      const k = c.sub ? ss / c.sub : 1;
      return Math.round(ss - (c.desc || 0) * k + ((o.propina || 0) + (o.envio || 0)) * k);
    };
    const drawItems = () => {
      const box = $('#byitem', m), o = ords();
      box.hidden = !abierto; if (!abierto) return;
      box.innerHTML = o.items.map((it, i) => { const r = restaQ(i); return `<div class="row bi ${r ? '' : 'done'}"><span>${it.q} ${esc(it.n)}${r < it.q ? ` <small class="muted">(${it.q - r} ya cobrado${it.q - r > 1 ? 's' : ''})</small>` : ''}</span><span class="qty">${r ? `<button class="btn sm" data-bm="${i}">−</button><b>${sel[i] || 0}</b><button class="btn sm" data-bp="${i}">+</button>` : '<small class="muted">pagado</small>'}</span></div>`; }).join('')
        + `<div class="row bi tot"><span>Seleccionado</span><b>${money(selMonto())}</b></div><p class="muted">Elegí los productos y tocá el medio de pago: cobra solo eso (con su parte del descuento y la propina).</p>`;
      $$('[data-bp]', box).forEach(b => b.onclick = () => { const i = +b.dataset.bp; if ((sel[i] || 0) < restaQ(i)) sel[i] = (sel[i] || 0) + 1; drawItems(); });
      $$('[data-bm]', box).forEach(b => b.onclick = () => { const i = +b.dataset.bm; if (sel[i]) { sel[i]--; if (!sel[i]) delete sel[i]; } drawItems(); });
    };
    $('#porprod', m).onclick = () => { abierto = !abierto; sel = {}; drawItems(); };
    const draw = () => {
      drawTot(); drawItems();
      $('#pl', m).innerHTML = pagos.map((p, i) => `<div class="row payrow"><span>${esc(p.medio)}${p.items ? ` <small class="muted">· ${sum(p.items, x => x.q)} prod.</small>` : ''}${i < prev ? ' <small class="muted">(ya pagado)</small>' : ''}</span>${i < prev ? `<b>${money(p.monto)}</b>` : `<input inputmode="numeric" data-i="${i}" value="${p.monto}"><button class="btn ghost sm" data-x="${i}">×</button>`}</div>`).join('');
      { // efectivo: botones "Paga con" para calcular el vuelto sin tipear
        const i = pagos.length - 1, pg = pagos[i];
        if (pg && i >= prev && /efectivo/i.test(pg.medio) && !pg.items) {
          const due = orderCalc({ ...DB.get('orders', id), pagos: pagos.filter((_, j) => j !== i) }).resta, opts = new Set([due]);
          [1000, 5000, 10000, 50000, 100000].forEach(u => { const v = Math.ceil(due / u) * u; if (v > due) opts.add(v); });
          if (due > 0) $('#pl', m).insertAdjacentHTML('beforeend', `<div class="cashq"><span class="muted">Paga con:</span>${[...opts].sort((a, b) => a - b).slice(0, 4).map(v => `<button type="button" class="chip" data-cash="${i}:${v}">${v === due ? 'Justo' : money(v)}</button>`).join('')}</div>`);
        }
      }
      $$('[data-cash]', m).forEach(b => b.onclick = () => { const [i, v] = b.dataset.cash.split(':').map(Number); pagos[i].monto = v; draw(); $('#fin', m).focus(); });
      $$('[data-i]', m).forEach(inp => inp.oninput = () => { pagos[+inp.dataset.i].monto = +inp.value.replace(/\D/g, '') || 0; drawTot(); });
      $$('[data-x]', m).forEach(b => b.onclick = () => { pagos.splice(+b.dataset.x, 1); draw(); });
    };
    $$('.medio', m).forEach(b => b.onclick = () => {
      if (b.dataset.m === 'Cuenta corriente' && !DB.get('orders', id).cliente?.id) return toast('Para cuenta corriente asigná un cliente (botón Cliente)', 1);
      const conItems = abierto && selSub() > 0;
      const pago = { medio: b.dataset.m, monto: conItems ? selMonto() : Math.max(0, tot().resta), por: ME.name, t: Date.now() };
      if (conItems) { pago.items = Object.entries(sel).map(([i, q]) => ({ i: +i, q })); sel = {}; }
      pagos.push(pago); draw();
      const inp = m.querySelector(`[data-i="${pagos.length - 1}"]`);
      if (/efectivo/i.test(pago.medio)) inp && inp.select(); else if (!$('#fin', m).disabled) $('#fin', m).focus(); // no es efectivo: Enter cierra la cuenta
    });
    $('#otros', m) && ($('#otros', m).onclick = () => { const h = $('#medios2', m); h.hidden = !h.hidden; });
    $('#dividir', m).onclick = () => { const b = $('#splitbox', m); b.hidden = !b.hidden; if (b.hidden && abierto) { abierto = false; sel = {}; drawItems(); } };
    m.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && !$('#fin', m).disabled) { e.preventDefault(); $('#fin', m).click(); } });
    $$('[data-split]', m).forEach(b => b.onclick = () => {
      const n = +b.dataset.split, t = tot();
      const parte = Math.ceil(t.resta / n);
      toast(`${n} partes de ${money(parte)}`);
      $('#pt', m).insertAdjacentHTML('beforeend', `<div class="row muted"><span>Cada uno (÷${n})</span><span>${money(parte)}</span></div>`);
    });
    $('#parcial', m).onclick = () => {
      if (pagos.length === prev) return toast('Agregá un pago', 1);
      if (tot().resta < 0) return toast('El pago supera el total', 1);
      DB.put('orders', { ...DB.get('orders', id), pagos, cajaId: caja.id }); close(); toast('Pago parcial guardado');
    };
    $('#fin', m).onclick = () => {
      const cur = DB.get('orders', id), t = tot();
      if (!pagos.length) return toast('Elegí cómo paga', 1);
      if (t.resta > 0) return toast('Falta cobrar ' + money(t.resta), 1);
      if (t.resta < 0) { const ef = pagos.slice(prev).find(p => /efectivo/i.test(p.medio)); if (ef) { ef.vuelto = -t.resta; ef.monto += t.resta; } else return toast('El monto supera el total', 1); }
      const fin = { ...cur, pagos, cajaId: caja.id, cobro: ME.name };
      close();
      if (cur.tipo === 'mesa' || cur.express || entregar || cur.etapa === 'entregado' || (cur.etapa === 'listo' && !cur.cliente?.dir)) { finalizeOrder({ ...fin, etapa: cur.tipo === 'mesa' ? undefined : 'entregado' }); }
      else DB.put('orders', fin);
      if (local.get('autoTicket') !== false) queuePrint(ticketHTML(DB.get('orders', id)), 'ticket');
      toast('Cobrado' + (pagos.find(p => p.vuelto) ? ' · vuelto ' + money(pagos.find(p => p.vuelto).vuelto) : ''));
      if (cur.tipo === 'mesa') go('salon'); else if (route.v === 'orden' && route.id === id) go(listOf(cur)); // mostrador / delivery: de vuelta a la lista
    };
    draw();
  });
}

/* ───────── cocina (KDS por estación) ───────── */
VIEWFN.cocina = el => {
  const est = settings().estaciones;
  const sel = local.get('kdsStation') || 'Todas';
  const all = DB.list('kds');
  const ks = all.filter(k => k.estado === 'pendiente' && (sel === 'Todas' || (k.station || est[0]) === sel)).sort((a, b) => a.t - b.t);
  const done = all.filter(k => k.estado === 'listo' && Date.now() - k.listo < 3600000 && (sel === 'Todas' || k.station === sel)).sort((a, b) => b.listo - a.listo).slice(0, 10);
  const avg = done.length ? Math.round(sum(done, k => (k.listo - k.t) / 60000) / done.length) : null;
  // resumen de producción: cuántas de cada cosa hay que hacer
  const prod = {}; ks.forEach(k => k.items.forEach((it, i) => { if (!(k.hechos || []).includes(i)) prod[it.n] = (prod[it.n] || 0) + it.q; }));
  el.innerHTML = `<div class="page kitchen"><div class="bar"><div><h2>Cocina</h2><p class="muted">${ks.length} ${ks.length === 1 ? 'comanda' : 'comandas'}${avg != null ? ' · promedio ' + avg + ' min' : ''}</p></div>
    ${tabs([['Todas', 'Todas']].concat(est.map(e => [e, e])), sel, 'st')}</div>
    ${Object.keys(prod).length ? `<div class="prodsum">${Object.entries(prod).sort((a, b) => b[1] - a[1]).map(([n, q]) => `<span><b>${q}</b> ${esc(n)}</span>`).join('')}</div>` : ''}
    <div class="kds">${ks.map(k => `<div class="kc ${mins(k.t) > 20 ? 'late' : mins(k.t) > 12 ? 'warn' : ''}"><div class="kh"><b>${esc(k.label)}</b><span>${mins(k.t)} min</span></div>
      <div class="kmeta">${esc(k.station || '')} · ${esc(k.por || '')} · ${hhmm(k.t)}</div>
      <div class="ki">${k.items.map((it, i) => `<div class="kit ${(k.hechos || []).includes(i) ? 'done' : ''}" data-k="${k.id}" data-i="${i}"><b>${it.q}</b> ${esc(it.n)}${modLines(it.mods).map(l => `<small>+ ${esc(modQ(l))}</small>`).join('')}${it.nota ? `<small class="nota">» ${esc(it.nota)}</small>` : ''}</div>`).join('')}
      ${k.nota ? `<div class="kit nota">${esc(k.nota)}</div>` : ''}</div>
      <button class="btn pri wide" data-ok="${k.id}">Listo</button></div>`).join('') || empty('Nada pendiente', 'Las comandas aparecen acá al instante')}</div>
    ${done.length ? `<h3>Últimos listos</h3><div class="done-list">${done.map(k => `<button class="chip" data-back="${k.id}" title="Volver a pendientes">↩ ${esc(k.label)} · ${hhmm(k.listo)}</button>`).join('')}</div>` : ''}</div>`;
  $$('[data-st]', el).forEach(b => b.onclick = () => { local.set('kdsStation', b.dataset.st); render(); });
  $$('.kit[data-k]', el).forEach(d => d.onclick = () => {
    const k = DB.get('kds', d.dataset.k), i = +d.dataset.i; const h = k.hechos || [];
    DB.put('kds', { ...k, hechos: h.includes(i) ? h.filter(x => x !== i) : h.concat(i) });
  });
  $$('[data-ok]', el).forEach(b => b.onclick = () => {
    const k = DB.get('kds', b.dataset.ok); DB.put('kds', { ...k, estado: 'listo', listo: Date.now() });
    const o = DB.get('orders', k.orderId);
    if (o && o.tipo !== 'mesa' && o.etapa === 'cocina' && !DB.list('kds').some(x => x.orderId === o.id && x.estado === 'pendiente' && x.id !== k.id)) { DB.put('orders', { ...o, etapa: 'listo' }); syncInbox(o, 'listo'); }
  });
  $$('[data-back]', el).forEach(b => b.onclick = () => DB.put('kds', { ...DB.get('kds', b.dataset.back), estado: 'pendiente' }));
};
