/* Morfi — sistema de gestión gastronómica · núcleo */
'use strict';

/* ───────── utilidades ───────── */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const money = n => (n < 0 ? '−' : '') + '$ ' + Math.abs(Math.round(n || 0)).toLocaleString('es-AR');
const num = n => (Math.round((n || 0) * 100) / 100).toLocaleString('es-AR');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hhmm = t => new Date(t).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false });
const fecha = t => new Date(t).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit' });
const dayKey = t => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const dayStart = k => new Date(k + 'T00:00:00').getTime();
const mins = t => Math.max(0, Math.floor((Date.now() - t) / 60000));
const sum = (l, f) => l.reduce((a, x) => a + (f(x) || 0), 0);
const local = { get: k => { try { return JSON.parse(localStorage.getItem('morfi_' + k)); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('morfi_' + k, JSON.stringify(v)); } catch { } } };
const csv = (rows, name) => {
  const s = rows.map(r => r.map(c => { c = String(c ?? ''); return /[",;\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(';')).join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + s], { type: 'text/csv' })); a.download = name + '.csv'; a.click();
};
/* tablas pegadas desde Excel / Google Sheets o un CSV (separador tab, ; o ,; admite comillas) */
const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
function parseTable(text) {
  text = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  if (!text) return [];
  const first = text.split('\n')[0];
  const d = first.includes('\t') ? '\t' : (first.split(';').length > first.split(',').length ? ';' : ',');
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"' && cur === '') q = true;
    else if (ch === d) { row.push(cur); cur = ''; }
    else if (ch === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += ch;
  }
  row.push(cur); rows.push(row);
  return rows.map(r => r.map(x => x.trim())).filter(r => r.some(Boolean));
}
/* "$ 22.000" -> 22000 · "22.000,50" -> 22001 · "22,5" -> 23 · vacío -> NaN */
function parseMoney(s) {
  s = String(s ?? '').replace(/[^\d.,-]/g, '');
  if (!/\d/.test(s)) return NaN;
  const lp = s.lastIndexOf('.'), lc = s.lastIndexOf(',');
  if (lp >= 0 && lc >= 0) { const dec = Math.max(lp, lc); s = s.slice(0, dec).replace(/[.,]/g, '') + '.' + s.slice(dec + 1); }
  else if (lc >= 0) s = (s.length - lc - 1 === 3 ? s.replace(/,/g, '') : s.replace(',', '.'));
  else if (lp >= 0) s = (s.length - lp - 1 === 3 || s.split('.').length > 2 ? s.replace(/\./g, '') : s);
  return Math.round(parseFloat(s));
}
/* qué columna es cuál, mirando la primera fila; devuelve {col, start} */
function mapCols(rows, spec, byDefault) {
  if (rows.length) {
    const h = rows[0].map(norm), col = {};
    Object.keys(spec).forEach(k => col[k] = h.findIndex(x => spec[k].includes(x)));
    if (spec.__need.every(k => col[k] >= 0)) return { col, start: 1 };
  }
  return { col: byDefault(rows), start: 0 };
}
function beep(kind) {
  try {
    const ac = beep.ac || (beep.ac = new (window.AudioContext || window.webkitAudioContext)());
    [0, .18].slice(0, kind === 'online' ? 2 : 1).forEach(d => {
      const o = ac.createOscillator(), g = ac.createGain(); o.connect(g); g.connect(ac.destination);
      o.frequency.value = kind === 'online' ? 1046 : 880; g.gain.setValueAtTime(.25, ac.currentTime + d); g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + d + .3);
      o.start(ac.currentTime + d); o.stop(ac.currentTime + d + .32);
    });
  } catch { }
}

/* ───────── base de datos ─────────
   Motor local (demo / una pantalla) y motor nube (cloud.js, todas las pantallas sincronizadas). Misma interfaz. */
const COLS = ['settings', 'cats', 'prods', 'mods', 'users', 'orders', 'kds', 'cash', 'moves', 'prints', 'insumos', 'stockmov', 'proveedores', 'compras', 'gastos', 'clientes', 'ctamov', 'reservas', 'fichajes', 'inbox', 'public'];
const BUS = (() => { const subs = {}; return {
  on: (c, f) => (subs[c] = subs[c] || []).push(f),
  fire: c => { (subs[c] || []).forEach(f => { try { f(); } catch (e) { console.error(e); } }); (subs['*'] || []).forEach(f => f(c)); } }; })();
window.BUS_FIRE = c => BUS.fire(c);
const LocalDB = (() => {
  const K = 'morfidb_';
  let ch = null; try { ch = new BroadcastChannel('morfi'); } catch { }
  const read = c => { try { return JSON.parse(localStorage.getItem(K + c) || '{}'); } catch { return {}; } };
  const write = (c, m) => { try { localStorage.setItem(K + c, JSON.stringify(m)); } catch (e) { toast('Sin espacio en este dispositivo', 1); } ch && ch.postMessage(c); BUS.fire(c); };
  if (ch) ch.onmessage = e => BUS.fire(e.data);
  addEventListener('storage', e => { if (e.key && e.key.startsWith(K)) BUS.fire(e.key.slice(K.length)); });
  return {
    kind: 'local', since: 0,
    list: c => Object.values(read(c)),
    get: (c, id) => read(c)[id],
    put: (c, o) => { const m = read(c); o.id = o.id || uid(); o.upd = Date.now(); m[o.id] = o; write(c, m); return o; },
    del: (c, id) => { const m = read(c); delete m[id]; write(c, m); },
    range: async (c, field, from, to) => Object.values(read(c)).filter(o => o[field] >= from && o[field] < to),
    empty: () => !localStorage.getItem(K + 'settings'),
    dump: async () => { const o = {}; COLS.forEach(c => o[c] = read(c)); return o; },
    load: o => Object.entries(o).forEach(([c, m]) => write(c, m)),
    wipe: () => COLS.forEach(c => localStorage.removeItem(K + c))
  };
})();
const DB = {
  impl: LocalDB,
  list: c => DB.impl.list(c), get: (c, id) => DB.impl.get(c, id), put: (c, o) => DB.impl.put(c, o), del: (c, id) => DB.impl.del(c, id),
  range: (c, f, a, b) => DB.impl.range(c, f, a, b), empty: () => DB.impl.empty(), dump: () => DB.impl.dump(), load: o => DB.impl.load(o),
  on: BUS.on
};
window.DB_USE = impl => { DB.impl = impl; };
// Registros entre dos días. Usa lo que está en memoria si alcanza; si no, consulta y vuelve a dibujar.
const rangeCache = {};
function between(c, field, d1, d2, cb) {
  const from = dayStart(d1), to = dayStart(d2) + 86400000;
  if (from >= (DB.impl.since || 0)) return DB.list(c).filter(o => o[field] >= from && o[field] < to);
  const k = c + d1 + d2;
  if (rangeCache[k] && Date.now() - rangeCache[k].t < 60000) return rangeCache[k].l;
  if (!rangeCache[k] || !rangeCache[k].p) { rangeCache[k] = { p: 1 }; DB.range(c, field, from, to).then(l => { rangeCache[k] = { t: Date.now(), l }; cb(); }); }
  return null;
}

/* ───────── roles y permisos ───────── */
const VIEWS = {
  inicio: ['Inicio', 'M3 11l9-7 9 7v9H3zM9 20v-6h6v6'],
  salon: ['Salón', 'M3 4h18v4H3zM5 8v12M19 8v12M8 12h8'],
  pedidos: ['Pedidos', 'M4 5h16v14H4zM8 9h8M8 13h5'],
  cocina: ['Cocina', 'M6 13a6 6 0 0 1 12 0v6H6zM12 4v3'],
  reservas: ['Reservas', 'M4 6h16v14H4zM4 10h16M9 3v5M15 3v5'],
  caja: ['Caja', 'M3 8h18v11H3zM7 8V5h10v3M12 12v3'],
  ventas: ['Ventas', 'M5 19V9M10 19V5M15 19v-7M20 19V8'],
  clientes: ['Clientes', 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20a8 8 0 0 1 16 0'],
  stock: ['Stock', 'M4 7l8-4 8 4v10l-8 4-8-4zM4 7l8 4 8-4M12 11v10'],
  compras: ['Gastos y compras', 'M3 4h3l2 11h11l2-8H7M10 20h.01M17 20h.01'],
  reportes: ['Reportes', 'M4 20V4M4 20h16M8 16l4-5 3 3 5-6'],
  productos: ['Menú', 'M5 4h14v16H5zM9 8h6M9 12h6M9 16h4'],
  personal: ['Personal', 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 19a6 6 0 0 1 12 0M17 11a3 3 0 1 0 0-6M21 19a6 6 0 0 0-4-5.6'],
  ajustes: ['Ajustes', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1-1-3-2 .3-1.5-1.5L17 5l-3-1-1 2h-2L10 4 7 5l.5 1.8L6 8.3 4 8 3 11l2 1-2 1 1 3 2-.3 1.5 1.5L7 19l3 1 1-2h2l1 2 3-1-.5-1.8 1.5-1.5 2 .3 1-3z']
};
const ROLES = {
  dueno: { name: 'Dueño', views: Object.keys(VIEWS), cobrar: 1, anular: 1, desc: 1, stock: 1 },
  encargado: { name: 'Encargado', views: ['inicio', 'salon', 'pedidos', 'cocina', 'reservas', 'caja', 'ventas', 'clientes', 'stock', 'compras', 'reportes', 'productos', 'personal'], cobrar: 1, anular: 1, desc: 1, stock: 1 },
  cajero: { name: 'Cajero', views: ['salon', 'pedidos', 'cocina', 'reservas', 'caja', 'ventas', 'clientes'], cobrar: 1, anular: 0, desc: 1 },
  mozo: { name: 'Mozo', views: ['salon', 'pedidos', 'reservas'], cobrar: 0, anular: 0, desc: 0 },
  cocina: { name: 'Cocina', views: ['cocina', 'stock'], cobrar: 0, anular: 0, desc: 0 }
};
let ME = null;
/* Salón agrupa lo que se atiende en el momento (como Fudo): Mesas / Delivery / Mostrador / Mostrador express / Reservas, en un solo ítem del menú con pestañas.
   Cada pestaña es una ruta; el permiso es el de su sección ('pedidos' cubre Delivery, Mostrador y Mostrador express). */
const GROUP_TABS = [['salon', 'Mesas', 'salon'], ['delivery', 'Delivery', 'pedidos'], ['mostrador', 'Mostrador', 'pedidos'], ['express', 'Mostrador express', 'pedidos'], ['reservas', 'Reservas', 'reservas']];
const OCULTAS = ['express', 'reservas'];   // pestañas del Salón que Ivan no usa: no se muestran
const ROUTE_PERM = { delivery: 'pedidos', mostrador: 'pedidos', express: 'pedidos' };
const permOf = v => ROUTE_PERM[v] || v;
const orderTab = o => !o || o.tipo === 'mesa' ? 'salon' : o.express ? 'express' : o.tipo === 'delivery' ? 'delivery' : 'mostrador';
// a qué lista vuelve un pedido que no es de mesa
const listOf = o => orderTab(o);
/* permisos: los roles base se pueden ajustar desde Ajustes → Permisos (el Dueño siempre tiene todo) */
const roleDef = r => { const b = ROLES[r]; if (!b) return null; const o = r !== 'dueno' && (settings().roles || {})[r]; return o ? { ...b, ...o, name: b.name } : b; };
const can = k => !!(ME && roleDef(ME.role) && roleDef(ME.role)[k]);
const settings = () => ({ ...DEFAULT_SETTINGS, ...(DB.get('settings', 'main') || {}) });
// Monitor de cocina (KDS): apagado salvo que se active en Ajustes → Venta. Apagado, las comandas solo se imprimen.
const kdsOn = () => settings().kds === true;
const viewsOf = r => ((roleDef(r) || {}).views || []).filter(v => v !== 'cocina' || kdsOn());
const DEFAULT_SETTINGS = {
  local: 'Mi restaurante', dir: '', tel: '', pie: '¡Gracias por tu visita!', color: '#e4572e',
  zonas: [{ name: 'Salón', mesas: 10 }], estaciones: ['Cocina', 'Barra'],
  medios: ['Efectivo', 'Transferencia', 'Débito', 'Crédito', 'QR Mercado Pago', 'Cuenta corriente'],
  canales: ['Mostrador', 'Teléfono/WhatsApp', 'PedidosYa', 'Rappi'], repartidores: [],
  envios: [{ zona: 'Cerca (hasta 10 cuadras)', precio: 1500 }, { zona: 'Lejos', precio: 2500 }],
  catGastos: ['Servicios', 'Alquiler', 'Sueldos', 'Limpieza', 'Mantenimiento', 'Impuestos', 'Publicidad', 'Otros'],
  propinas: [10, 15], arqueoCiego: false, kds: false, aclaraciones: ['Sin cebolla', 'Sin panceta', 'Sin salsa', 'Sin cheddar', 'Sin vegetales', 'Sin sal', 'Para llevar'], promos: [], fiscal: {},
  tienda: { activa: true, retiro: true, delivery: true, mesa: true, minimo: 0, mensaje: '' }, extras: []
};

/* ───────── pedidos: cálculos ───────── */
const itemTotal = it => (it.p + sum(it.mods || [], m => m.p)) * it.q;
// opciones elegidas, juntando las repetidas: la misma cerveza dos veces → "2× American ipa"
const modLines = mods => { const m = new Map(); (mods || []).forEach(x => { const k = x.g + '\u0001' + x.n + '\u0001' + x.p; const e = m.get(k) || { g: x.g, n: x.n, p: x.p, q: 0 }; e.q++; m.set(k, e); }); return [...m.values()]; };
const modQ = l => (l.q > 1 ? l.q + '× ' : '') + l.n;
function orderCalc(o) {
  const sub = sum(o.items || [], itemTotal);
  const desc = o.desc ? (o.desc.tipo === '%' ? Math.round(sub * o.desc.v / 100) : Math.min(sub, o.desc.v)) : 0;
  const total = Math.max(0, sub - desc) + (o.propina || 0) + (o.envio || 0);
  const pagado = sum(o.pagos || [], p => p.monto);
  return { sub, desc, total, pagado, resta: total - pagado };
}
function nextNum() {
  const hoy = dayKey(Date.now());
  return DB.list('orders').filter(o => dayKey(o.creado) === hoy).reduce((a, o) => Math.max(a, o.num || 0), 0) + 1;
}
const newOrder = data => DB.put('orders', { num: nextNum(), estado: 'abierta', items: [], pagos: [], creado: Date.now(), por: ME ? ME.name : 'Online', ...data });
const orderLabel = o => o.tipo === 'mesa' ? 'Mesa ' + o.mesa : (o.canal || 'Pedido') + ' #' + o.num + (o.cliente && o.cliente.nombre ? ' · ' + o.cliente.nombre : '');
const openCash = () => DB.list('cash').find(c => !c.cerrada);
// cantidad bruta de un ingrediente en una receta: la neta más la merma (ej: 100 g con 10 % de merma → 111,1 g)
const recQty = r => (+r.merma > 0 && +r.merma < 100) ? r.qty / (1 - r.merma / 100) : r.qty;
const prodCost = p => sum(p.receta || [], r => { const i = DB.get('insumos', r.ins); return i ? i.costo * recQty(r) : 0; });

// cierre definitivo: descuenta stock por receta y registra cuenta corriente
function finalizeOrder(o) {
  if (o.estado === 'cerrada') return;
  const caja = openCash();
  const fin = { ...o, estado: 'cerrada', cerrado: Date.now(), cerroPor: ME ? ME.name : 'Online', cajaId: o.cajaId || caja?.id || null };
  DB.put('orders', fin);
  const uso = {};
  fin.items.forEach(it => {
    const p = DB.get('prods', it.pid); (p?.receta || []).forEach(r => uso[r.ins] = (uso[r.ins] || 0) + recQty(r) * it.q);
    // los extras/opciones con ingrediente (ins) o receta propia (rec: varios ingredientes) también descuentan (ej: Extra cheddar → 1 feta)
    (it.mods || []).forEach(m => { const o = DB.get('mods', m.g)?.opts?.find(x => x.n === m.n); if (o && o.rec) o.rec.forEach(r => uso[r.ins] = (uso[r.ins] || 0) + r.q * it.q); else if (o && o.ins) uso[o.ins] = (uso[o.ins] || 0) + (o.q || 1) * it.q; });
  });
  Object.entries(uso).forEach(([ins, q]) => moveStock(ins, -q, 'venta', orderLabel(fin)));
  (fin.pagos || []).filter(p => p.medio === 'Cuenta corriente' && fin.cliente?.id).forEach(p => DB.put('ctamov', { cli: fin.cliente.id, t: Date.now(), monto: p.monto, ref: orderLabel(fin), por: ME?.name }));
  if (fin.inbox) { const ib = DB.get('inbox', fin.inbox); ib && DB.put('inbox', { ...ib, estado: 'entregado' }); }
  if (fin.track && window.TRACK_API) window.TRACK_API.update(fin.track, { estado: 'entregado' }).catch(() => { });
}
let _stT = 0;   // marca de tiempo siempre creciente: dos movimientos en el mismo milisegundo no se desordenan en el historial
function moveStock(ins, qty, tipo, ref, costo) {
  const i = DB.get('insumos', ins); if (!i) return;
  const patch = { ...i, stock: Math.round(((i.stock || 0) + qty) * 1000) / 1000 };
  if (costo != null && qty > 0) patch.costo = costo;
  DB.put('insumos', patch);
  DB.put('stockmov', { ins, qty, tipo, ref: ref || '', t: (_stT = Math.max(Date.now(), _stT + 1)), por: ME?.name || '' });
}
// promociones automáticas por día y horario (happy hour, almuerzo, etc.)
const DIAS = ['dom', 'lun', 'mar', 'mie', 'jue', 'vie', 'sab'];
function promoFor(p, t = Date.now()) {
  const d = new Date(t), hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  return (settings().promos || []).find(pr => pr.pct && (!pr.dias?.length || pr.dias.includes(DIAS[d.getDay()])) && (!pr.desde || (pr.desde <= pr.hasta ? hm >= pr.desde && hm < pr.hasta : hm >= pr.desde || hm < pr.hasta)) && (!pr.cat || pr.cat === 'todas' || pr.cat === p.cat || pr.cat.toLowerCase() === (DB.get('cats', p.cat)?.name || '').toLowerCase()));
}
// plano del salón: cada zona es una grilla (filas × columnas) con mesas cuadradas o redondas
function zonaTables(z, zi, all) {
  if (Array.isArray(z.tables)) return z.tables;
  const pre = all && all.length > 1 && zi ? z.name[0].toUpperCase() : '';
  return Array.from({ length: z.mesas || 0 }, (_, i) => ({ n: pre + (i + 1), r: Math.floor(i / 6), c: i % 6, shape: 'sq', size: 'l' }));
}
const allTables = (s = settings()) => s.zonas.flatMap((z, zi) => zonaTables(z, zi, s.zonas).map(t => t.n));
/* clave de teléfono: últimos 8 dígitos (ignora +54, 9, 0 y 15) */
const telKey = t => String(t || '').replace(/\D/g, '').slice(-8);
const saldoCliente = id => sum(DB.list('ctamov').filter(m => m.cli === id), m => m.monto);

/* ───────── impresión (80 mm) ───────── */
/* CSS de impresión. Solo negro y blanco (la térmica no imprime grises) y print-color-adjust:exact para que los bloques negros salgan siempre. */
const PRINT_CSS = `
    @page{size:80mm auto;margin:0}*{-webkit-print-color-adjust:exact;print-color-adjust:exact;box-sizing:border-box}
    body{width:72mm;margin:0 auto;padding:4mm 0;font:13px/1.35 'Courier New',monospace;color:#000}
    h1{font-size:20px;margin:0 0 4px;text-align:center}h2{font-size:17px;margin:6px 0}.c{text-align:center}
    .row{display:flex;justify-content:space-between;gap:6px}.big{font-size:18px;font-weight:bold}.m{padding-left:12px;font-size:12px}
    hr{border:0;border-top:1px dashed #000;margin:6px 0}.n{font-weight:bold;font-size:16px}
    /* comanda */
    .k{font-family:Helvetica,Arial,sans-serif;color:#000;line-height:1.1}
    .k-top{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #000;padding-bottom:5px}
    .k-st{font-size:16px;font-weight:900;letter-spacing:.3em}.k-hr{font-size:32px;font-weight:900;letter-spacing:-.02em;line-height:.9}
    .k-id{background:#000;color:#fff;margin-top:8px;padding:7px 10px 8px}
    .k-id small{display:block;font-size:13px;font-weight:800;letter-spacing:.12em;text-transform:uppercase}
    .k-id b{display:block;font-size:42px;line-height:1;font-weight:900;text-transform:uppercase;letter-spacing:-.01em;margin:3px 0 4px;word-break:break-word}
    .k-id b.s{font-size:30px}.k-id small.sb{font-size:14px;letter-spacing:.02em;text-transform:none;font-weight:700}
    .k-adic{display:flex;align-items:center;gap:8px;margin-top:8px}
    .k-adic b{border:3px solid #000;padding:2px 8px 1px;font-size:19px;font-weight:900;letter-spacing:.12em}.k-adic span{font-size:15px;font-weight:800}
    .k-its{margin-top:6px}
    .k-it{display:flex;gap:10px;align-items:flex-start;padding:9px 0 9px;border-bottom:2px dotted #000;page-break-inside:avoid}
    .k-q{flex:none;min-width:36px;text-align:center;font-size:32px;line-height:1;font-weight:900;padding:3px 2px 2px}
    .k-q.m{background:#000;color:#fff;padding:3px 7px 2px}
    .k-b{flex:1;min-width:0}.k-n{font-size:21px;line-height:1.08;font-weight:900;text-transform:uppercase}
    .k-m{font-size:16px;line-height:1.2;font-weight:800;margin-top:4px}
    .k-note{margin-top:6px;border:3px solid #000;padding:3px 6px 2px;font-size:16px;line-height:1.15;font-weight:900;text-transform:uppercase}
    .k-gnota{margin-top:9px;border:3px solid #000;padding:5px 8px 4px;font-size:17px;line-height:1.15;font-weight:900}
    .k-gnota small{display:block;font-size:11px;letter-spacing:.14em;font-weight:900;margin-bottom:2px}
    .k-ft{display:flex;justify-content:space-between;margin-top:9px;border-top:3px solid #000;padding-top:5px;font-size:13px;font-weight:900;letter-spacing:.08em;text-transform:uppercase}
    .k-cut{height:12mm}`;
const printDoc = body => `<!doctype html><html><head><meta charset="utf-8"><style>${PRINT_CSS}</style></head><body>${body}</body></html>`;
function printHTML(body) {
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(f);
  const d = f.contentDocument;
  d.open();
  d.write(printDoc(body));
  d.close();
  setTimeout(() => { f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => f.remove(), 2000); }, 250);
}
function ticketHTML(o, titulo) {
  const s = settings(), c = orderCalc(o);
  return `<h1>${esc(s.local)}</h1><div class="c">${esc(s.dir)}${s.tel ? '<br>' + esc(s.tel) : ''}</div><hr>
    ${titulo ? `<div class="c n">${esc(titulo)}</div><hr>` : ''}
    <div class="row"><span>${esc(orderLabel(o))}</span><span>${fecha(o.creado)} ${hhmm(o.creado)}</span></div>
    ${o.cliente?.dir ? `<div>${esc(o.cliente.dir)} ${esc(o.cliente.tel || '')}</div>` : ''}<hr>
    ${o.items.map(it => `<div class="row"><span>${it.q} ${esc(it.n)}</span><span>${money(itemTotal(it))}</span></div>${modLines(it.mods).map(l => `<div class="m">+ ${esc(modQ(l))}</div>`).join('')}`).join('')}
    <hr>${c.desc ? `<div class="row"><span>Subtotal</span><span>${money(c.sub)}</span></div><div class="row"><span>Descuento</span><span>-${money(c.desc)}</span></div>` : ''}
    ${o.envio ? `<div class="row"><span>Envío</span><span>${money(o.envio)}</span></div>` : ''}
    ${o.propina ? `<div class="row"><span>Propina</span><span>${money(o.propina)}</span></div>` : ''}
    <div class="row big"><span>TOTAL</span><span>${money(c.total)}</span></div>
    ${(o.pagos || []).map(p => `<div class="row"><span>${esc(p.medio)}</span><span>${money(p.monto)}</span></div>`).join('')}
    ${!o.pagos?.length && s.propinas?.length ? `<hr>${s.propinas.map(p => `<div class="row"><span>Propina sugerida ${p}%</span><span>${money(c.total * p / 100)}</span></div>`).join('')}` : ''}
    <hr><div class="c">${esc(s.pie)}</div><div class="c">No válido como factura</div>`;
}
function comandaHTML(k) {
  const mesa = k.tipo === 'mesa';
  const big = mesa ? 'Mesa ' + (k.mesa || String(k.label || '').replace(/^Mesa\s*/i, '')) : (k.num != null ? '#' + k.num : k.label || 'Pedido');
  const top = k.canal || (mesa ? 'Salón' : 'Pedido');
  const cli = String(k.cli || '').trim().slice(0, 22);
  const quien = mesa ? (k.pax ? k.pax + (k.pax === 1 ? ' persona' : ' personas') : '') : (k.tipo === 'delivery' ? 'Delivery' : 'Mostrador');
  const sub = [quien, cli, k.por].filter(Boolean).join(' · ');
  const n = sum(k.items, i => i.q), ronda = k.ronda || 1, adic = k.adic || ronda > 1;
  return `<div class="k"><div class="k-top"><span class="k-st">${esc((k.station || 'Cocina').toUpperCase())}</span><span class="k-hr">${hhmm(k.t)}</span></div>
    <div class="k-id"><small>${esc(top)}</small><b class="${big.length > 9 ? 's' : ''}">${esc(big)}</b>${sub ? `<small class="sb">${esc(sub)}</small>` : ''}</div>
    ${adic ? `<div class="k-adic"><b>ADICIONAL</b><span>Comanda ${ronda}</span></div>` : ''}
    <div class="k-its">${k.items.map(it => `<div class="k-it"><div class="k-q ${it.q > 1 ? 'm' : ''}">${it.q}</div><div class="k-b"><div class="k-n">${esc(it.n)}</div>${modLines(it.mods).filter(l => l.g !== 'promo').map(l => `<div class="k-m">+ ${esc(modQ(l))}</div>`).join('')}${it.nota ? `<div class="k-note">${esc(it.nota)}</div>` : ''}</div></div>`).join('')}</div>
    ${k.nota ? `<div class="k-gnota"><small>NOTA DEL PEDIDO</small>${esc(k.nota)}</div>` : ''}
    <div class="k-ft"><span>${n} ${n === 1 ? 'ítem' : 'ítems'}</span><span>Comanda ${ronda}</span></div><div class="k-cut"></div></div>`;
}
// Cola de impresión: cualquier pantalla manda; la marcada como "impresora" imprime.
function queuePrint(html, tipo) {
  if (local.get('printer')) return printHTML(html);
  DB.put('prints', { html, tipo, t: Date.now(), done: false });
  toast(tipo === 'comanda' ? 'Comanda enviada a la impresora' : 'Enviado a la impresora');
}
function printerLoop() {
  if (!local.get('printer')) return;
  const j = DB.list('prints').filter(j => !j.done && Date.now() - j.t < 3600000).sort((a, b) => a.t - b.t)[0];
  if (!j) return;
  DB.put('prints', { ...j, done: true });
  printHTML(j.html);
  setTimeout(printerLoop, 1500);
}
BUS.on('prints', () => setTimeout(printerLoop, 300));

/* ───────── UI base ───────── */
function toast(msg, bad) {
  $$('.toast').forEach(x => x.remove());
  const t = document.createElement('div');
  t.className = 'toast' + (bad ? ' bad' : '');
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.classList.add('out'), 2200);
  setTimeout(() => t.remove(), 2600);
}
function modal(html, onMount, wide) {
  const w = document.createElement('div');
  w.className = 'modal-bg' + (wide === 'panel' ? ' panel' : '');
  w.innerHTML = `<div class="modal ${wide === true ? 'wide' : typeof wide === 'string' && wide !== 'panel' ? wide : ''}" role="dialog">${html}</div>`;
  if (wide === 'panel') $$('.modal-bg.panel').forEach(x => x.remove()); // un solo panel lateral a la vez
  w.addEventListener('click', e => { if (e.target === w || e.target.closest('[data-close]')) w.remove(); });
  document.body.appendChild(w);
  onMount && onMount(w.firstElementChild, () => w.remove());
  const f = w.querySelector('[autofocus]'); f && f.focus();
  return w;
}
// Escape cierra la ventana de arriba (en todas las pantallas), igual que tocar afuera
addEventListener('keydown', e => { if (e.key !== 'Escape' || e.defaultPrevented) return; const bgs = document.querySelectorAll('.modal-bg'); if (bgs.length) { e.preventDefault(); bgs[bgs.length - 1].remove(); } });
function field(f) {
  const v = f.value ?? '';
  if (f.type === 'select') return `<select name="${f.name}">${f.options.map(o => { const [val, lab] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(val)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(lab)}</option>`; }).join('')}</select>`;
  if (f.type === 'textarea') return `<textarea name="${f.name}" rows="${f.rows || 3}" placeholder="${esc(f.ph || '')}">${esc(v)}</textarea>`;
  return `<input name="${f.name}" type="${f.type || 'text'}" value="${esc(v)}" ${f.inputmode ? `inputmode="${f.inputmode}"` : ''} ${f.ph ? `placeholder="${esc(f.ph)}"` : ''} ${f.list ? `list="${f.list}"` : ''} ${f.step ? `step="${f.step}"` : ''} ${f.secret ? 'class="secret" data-lpignore="true" data-1p-ignore' : ''} autocomplete="off">`;
}
function ask(title, fields, onOk, okText = 'Guardar', extra = '') {
  modal(`<h3>${esc(title)}</h3><form class="form">${fields.map(f => f.type === 'html' ? f.html : `<label class="${f.half ? 'half' : ''}">${esc(f.label)}${field(f)}</label>`).join('')}${extra}
      <div class="btns"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn pri">${esc(okText)}</button></div></form>`,
    (m, close) => {
      const f = $('form', m); const first = $('input:not([type=hidden]),select,textarea', f); first && setTimeout(() => first.focus(), 30);
      f.onsubmit = e => { e.preventDefault(); const v = Object.fromEntries(new FormData(f)); if (onOk(v, m) !== false) close(); };
    }, fields.length >= 3 ? 'panel' : false);
}
function confirmBox(msg, onYes, yes = 'Sí') {
  modal(`<h3>${esc(msg)}</h3><div class="btns"><button class="btn ghost" data-close>No</button><button class="btn danger" id="cf-y">${esc(yes)}</button></div>`,
    (m, close) => { $('#cf-y', m).onclick = () => { close(); onYes(); }; });
}
const icon = (d, s = 20) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const empty = (t, sub = '') => `<div class="empty"><b>${esc(t)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</div>`;
const tabs = (list, cur, attr = 'tab') => `<div class="seg">${list.map(([k, l]) => `<button class="${k === cur ? 'on' : ''}" data-${attr}="${k}">${esc(l)}</button>`).join('')}</div>`;
function bars(rows, total) {
  const mx = Math.max(1, ...rows.map(r => r[1]));
  return rows.map(([k, v]) => `<div class="hb"><span title="${esc(k)}">${esc(k)}</span><i><b style="width:${v / mx * 100}%"></b></i><strong>${money(v)}</strong><em>${total ? Math.round(v / total * 100) : 0}%</em></div>`).join('') || '<p class="muted">Sin datos</p>';
}

/* ───────── tema y marca ───────── */
function applyTheme() {
  const s = settings();
  const r = document.documentElement;
  const col = s.color || '#e4572e';
  r.style.setProperty('--acc', col);
  const [R, G, B] = [1, 3, 5].map(i => parseInt(col.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  r.style.setProperty('--on-acc', .2126 * R + .7152 * G + .0722 * B > .45 ? '#1d1c1a' : '#ffffff');
  const dark = local.get('theme') === 'dark' || (local.get('theme') == null && matchMedia('(prefers-color-scheme: dark)').matches);
  r.dataset.theme = dark ? 'dark' : 'light';
  document.title = (s.local || 'Morfi') + ' · Morfi';
}

/* ───────── router ───────── */
const app = $('#app');
let route = { v: '', id: null }, rerenderT = null;
const go = (v, id) => { location.hash = id ? `${v}/${id}` : v; };
const parse = () => { const [v, id] = location.hash.slice(1).split('/'); route = { v: v || '', id: id || null }; };
addEventListener('hashchange', () => render());
BUS.on('*', c => {
  if (c === 'prints' || c === 'public') return;
  if (c === 'settings') applyTheme();
  clearTimeout(rerenderT); rerenderT = setTimeout(() => render(true), route.v === 'orden' || (route.v === 'salon' && route.id) ? 0 : 80);
});
setInterval(() => { if (['salon', 'delivery', 'mostrador', 'express', 'cocina'].includes(route.v)) render(true); }, 30000);
const VIEWFN = {};
let ordWatch = null; // pedido de mostrador/delivery que se está mirando en este equipo: si queda vacío y te vas, se descarta
function render(soft) {
  if (!window.__started) return;
  parse();
  if (ordWatch && !(route.v === 'orden' && route.id === ordWatch) && !(route.v === 'express' && (DB.get('orders', ordWatch) || {}).express)) { const id = ordWatch; ordWatch = null; dropIfEmpty(id); }
  if (!ME) { if (soft && $('.login .keys')) return; return viewLogin(); }
  const allowed = viewsOf(ME.role);
  if (route.v === 'orden' && route.id) {
    // una mesa abierta no tiene pantalla propia: se atiende en el salón, con el plano a un costado (como Fudo)
    const oo = DB.get('orders', route.id);
    if (oo && oo.tipo === 'mesa' && oo.estado === 'abierta' && allowed.includes('salon')) { location.replace('#salon/' + encodeURIComponent(oo.mesa)); return; }
    return shell(VIEWFN.orden, soft);
  }
  // el viejo "Pedidos" ahora son las pestañas Delivery y Mostrador del Salón
  if (route.v === 'pedidos') { const ib = DB.list('inbox').filter(i => i.estado === 'nuevo'); return location.replace('#' + (ib.length && ib.every(i => i.tipo !== 'delivery') ? 'mostrador' : 'delivery')); }
  if (!allowed.includes(permOf(route.v)) || !VIEWFN[route.v]) return go(allowed[0]);
  shell(VIEWFN[route.v], soft);
}
const logoHTML = (s, big) => /shivo/i.test(s.local || '') ? `<a class="logo${big ? ' big' : ''}" href="#">SHIVO'S</a>` : `<a class="logo plain${big ? ' big' : ''}" href="#">${esc(s.local || 'Gestión')}</a>`;
function closeMenu() { $$('.menu-pop').forEach(m => m.remove()); }
const NAV_ORDER = ['salon', 'cocina', 'caja', 'ventas', 'compras', 'productos', 'clientes', 'stock', 'reservas', 'reportes', 'personal', 'ajustes', 'inicio'];
function shell(view, soft) {
  const ae = document.activeElement;
  if (soft && ae && ae.matches('input,textarea,select') && ae.closest('.main') && !ae.hasAttribute('data-live')) return; // no pisar mientras escriben (salvo el buscador del pedido, que se rearma solo)
  if (soft && $('.modal-bg')) return;
  closeMenu();
  const y = soft ? ($('.main') || {}).scrollTop : 0;
  // las listas con data-keep (grilla de productos, ticket) conservan su scroll cuando la pantalla se rearma sola
  const keep = soft ? $$('[data-keep]').map(e => [e.getAttribute('data-keep'), e.scrollTop]) : [];
  const s = settings();
  const kdsN = kdsOn() ? DB.list('kds').filter(k => k.estado === 'pendiente').length : 0;
  const inN = DB.list('inbox').filter(i => i.estado === 'nuevo').length;
  const res = DB.list('reservas').filter(r => r.fecha === dayKey(Date.now()) && ['pendiente', 'confirmada'].includes(r.estado)).length;
  const inD = DB.list('inbox').filter(i => i.estado === 'nuevo' && i.tipo === 'delivery').length;
  const badge = { cocina: kdsN, salon: inN }; // el aviso rojo del Salón: hay pedidos online esperando que los aceptes
  const tabBadge = { delivery: inD, mostrador: inN - inD, reservas: res };
  const allowed = viewsOf(ME.role), curTab = route.v === 'orden' ? orderTab(route.id && DB.get('orders', route.id)) : route.v;
  const gtabs = GROUP_TABS.filter(g => allowed.includes(g[2]));
  const inGroup = GROUP_TABS.some(g => g[0] === curTab) && gtabs.length;
  const cur = inGroup ? 'salon' : curTab;
  const order = NAV_ORDER.filter(v => v === 'salon' ? gtabs.length : allowed.includes(v) && !GROUP_TABS.some(g => g[0] === v || g[2] === v)).concat(allowed.filter(v => !NAV_ORDER.includes(v) && !GROUP_TABS.some(g => g[0] === v || g[2] === v)));
  const tab = v => `<a href="#${v === 'salon' ? gtabs[0][0] : v}" class="${cur === v ? 'on' : ''}" title="${esc(VIEWS[v][0])}">${icon(VIEWS[v][1], 22)}<span>${esc(v === 'compras' ? 'Gastos' : VIEWS[v][0])}</span>${badge[v] ? `<b class="badge ${v === 'salon' ? 'hot' : ''}">${badge[v]}</b>` : ''}</a>`;
  const gshow = gtabs.filter(g => !OCULTAS.includes(g[0]));   // Mostrador express y Reservas siguen existiendo por dentro, pero no se muestran
  const gbar = inGroup && gshow.length > 1 ? `<nav class="subbar grpbar" aria-label="Salón">${gshow.map(([r, l]) => `<a href="#${r}" class="${curTab === r ? 'on' : ''}">${esc(l)}${tabBadge[r] ? `<b class="badge ${r === 'reservas' ? '' : 'hot'}">${tabBadge[r]}</b>` : ''}</a>`).join('')}</nav>` : '';
  const caja = openCash();
  app.innerHTML = `<header class="top">${logoHTML(s)}<nav class="tnav">${order.map(tab).join('')}</nav>
    <div class="tright">${allowed.includes('caja') ? `<a class="cajast ${caja ? 'on' : ''}" href="#caja"><i></i><span>${caja ? 'Caja abierta' : 'Caja cerrada'}</span></a>` : ''}<span class="clock" id="clk">${hhmm(Date.now())}</span>
    <button class="me" id="me"><span class="av">${esc((ME.name || '?')[0])}</span><span><b>${esc(ME.name)}</b><small>${roleDef(ME.role).name}</small></span></button></div></header>${gbar}<main class="main"></main>`;
  $('#me').onclick = () => confirmBox('¿Cerrar sesión de ' + ME.name + '?', () => { ME = null; sessionStorage.removeItem('morfi_me'); render(); }, 'Salir');
  view($('.main'));
  // las pestañas de cada sección van en una barra oscura pegada arriba (como el resto de los sistemas de gestión)
  const sg = $('.main .page > .seg'); const first = sg && sg.querySelector('button');
  if (sg && first && first.hasAttribute('data-tab') && !sg.classList.contains('sm') && !sg.classList.contains('in')) { sg.classList.add('subbar'); $('.main').prepend(sg); }
  $$('.tbl').forEach(t => { const f = t.rows[0]; if (f && f.cells[0] && f.cells[0].tagName === 'TH' && f.parentElement.tagName !== 'THEAD') { const th = document.createElement('thead'); th.appendChild(f); t.insertBefore(th, t.firstChild); } });
  if (y) $('.main').scrollTop = y;
  keep.forEach(([k, v]) => { const e = $(`[data-keep="${k}"]`); if (v && e) e.scrollTop = v; });
}
setInterval(() => { const c = $('#clk'); if (c) c.textContent = hhmm(Date.now()); }, 20000);

/* ───────── ingreso con PIN + fichaje ───────── */
function viewLogin() {
  const s = settings();
  const users = DB.list('users').filter(u => u.active !== false).sort((a, b) => a.name.localeCompare(b.name));
  let sel = null, pin = '', modo = 'entrar';
  app.innerHTML = `<div class="login"><div class="login-box">
    <div class="brandrow">${logoHTML(s, true)}<small>Elegí quién sos</small></div>
    <div class="who">${users.map(u => { const on = DB.list('fichajes').some(f => f.user === u.id && !f.out); return `<button class="user" data-u="${u.id}"><span class="av">${esc(u.name[0])}</span>${esc(u.name)}<small>${ROLES[u.role]?.name || ''}${on ? ' · <i class="ok">en turno</i>' : ''}</small></button>`; }).join('')}</div>
    <div class="pinpad hide"><div class="seg sm" id="modo"><button data-m="entrar" class="on">Entrar</button><button data-m="fichar">Fichar entrada/salida</button></div>
    <div class="dots"></div>
    <div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '←', 0, 'OK'].map(k => `<button data-k="${k}">${k}</button>`).join('')}</div></div>
    ${window.TENANT_SWITCH ? '<button class="btn ghost sm" id="sw" style="margin-top:18px">Cambiar de local</button>' : ''}
    ${DB.impl.kind === 'local' && window.DEMO ? '<p class="muted c" style="margin-top:16px">Modo demo: PIN 1234 (dueño) · 1111 (mozo) · 2222 (cocina)</p>' : ''}
  </div></div>`;
  const pad = $('.pinpad'), dots = $('.dots');
  const draw = () => dots.innerHTML = '<span class="dotp"></span>'.repeat(pin.length) || `<span class="hint">${modo === 'entrar' ? 'Ingresá tu PIN' : 'PIN para fichar'}</span>`;
  $$('.user').forEach(b => b.onclick = () => {
    sel = DB.get('users', b.dataset.u); pin = '';
    $$('.user').forEach(x => x.classList.toggle('on', x === b));
    pad.classList.remove('hide'); draw();
  });
  $$('#modo button').forEach(b => b.onclick = () => { modo = b.dataset.m; $$('#modo button').forEach(x => x.classList.toggle('on', x === b)); pin = ''; draw(); });
  const tryPin = () => {
    if (!(sel && pin === String(sel.pin))) { pin = ''; draw(); dots.classList.add('shake'); setTimeout(() => dots.classList.remove('shake'), 400); return; }
    if (modo === 'fichar') {
      const f = DB.list('fichajes').find(f => f.user === sel.id && !f.out);
      if (f) { DB.put('fichajes', { ...f, out: Date.now() }); toast(`${sel.name}: salida ${hhmm(Date.now())} · ${num((Date.now() - f.in) / 3600000)} h`); }
      else { DB.put('fichajes', { user: sel.id, name: sel.name, in: Date.now() }); toast(`${sel.name}: entrada ${hhmm(Date.now())}`); }
      pin = ''; setTimeout(viewLogin, 600); return;
    }
    ME = sel; sessionStorage.setItem('morfi_me', sel.id); go(viewsOf(sel.role)[0] || 'salon'); render();
  };
  $$('[data-k]').forEach(b => b.onclick = () => {
    const k = b.dataset.k;
    if (k === '←') pin = pin.slice(0, -1); else if (k === 'OK') return tryPin(); else if (pin.length < 6) pin += k;
    draw(); if (pin.length >= 4 && sel && pin === String(sel.pin)) tryPin();
  });
  onkeydown = e => { if (!sel || ME || $('.modal-bg')) return; if (/^\d$/.test(e.key) && pin.length < 6) { pin += e.key; draw(); if (pin === String(sel.pin)) tryPin(); } else if (e.key === 'Backspace') { pin = pin.slice(0, -1); draw(); } else if (e.key === 'Enter') tryPin(); };
  $('#sw') && ($('#sw').onclick = () => window.TENANT_SWITCH());
  if (users.length === 1) $('.user').click();
}

/* ───────── carta pública (QR / tienda online) ───────── */
let pubT = null;
function publishMenu() {
  clearTimeout(pubT);
  pubT = setTimeout(() => {
    const s = settings();
    const cats = DB.list('cats').sort((a, b) => a.pos - b.pos);
    const prods = DB.list('prods').filter(p => p.active !== false && p.online !== false && p.sellAlone !== false && p.price > 0).sort((a, b) => a.pos - b.pos);
    const mods = DB.list('mods');
    const used = new Set(prods.flatMap(p => p.mods || []));
    const menu = {
      id: 'menu', local: s.local, dir: s.dir, tel: s.tel, color: s.color, tienda: s.tienda, envios: s.envios, mesas: allTables(s),
      cats: cats.filter(c => prods.some(p => p.cat === c.id)).map(c => ({ id: c.id, name: c.name })),
      prods: prods.map(p => ({ id: p.id, cat: p.cat, name: p.name, price: p.price, desc: p.desc || '', mods: p.mods || [], img: p.img || '' })),
      mods: mods.filter(m => used.has(m.id)), t: Date.now()
    };
    const sig = JSON.stringify({ ...menu, t: 0 });
    if (sig === publishMenu.last || (!publishMenu.last && DB.get('public', 'menu') && local.get('pubsig') === sig)) { publishMenu.last = sig; return; }
    publishMenu.last = sig; local.set('pubsig', sig);
    DB.put('public', menu);
  }, 1500);
}
['prods', 'cats', 'mods', 'settings'].forEach(c => BUS.on(c, () => window.__started && publishMenu()));

/* ───────── avisos: pedidos online y comandas nuevas ───────── */
let seenInbox = null, seenKds = null;
BUS.on('inbox', () => {
  const ids = DB.list('inbox').filter(i => i.estado === 'nuevo').map(i => i.id);
  if (seenInbox && ids.some(id => !seenInbox.includes(id)) && ME) { beep('online'); toast('Nuevo pedido online'); }
  seenInbox = ids;
});
BUS.on('kds', () => {
  const ids = DB.list('kds').filter(i => i.estado === 'pendiente').map(i => i.id);
  if (seenKds && ids.some(id => !seenKds.includes(id)) && route.v === 'cocina' && kdsOn()) beep();
  seenKds = ids;
});

/* ───────── arranque ───────── */
function seedIfEmpty(tpl) {
  if (!DB.empty()) return;
  const S = (window.TEMPLATES[tpl] || window.TEMPLATES.demo)();
  const P = window.SEED_PATCH;
  if (P) { S.settings = { ...S.settings, local: P.local || S.settings.local }; S.users = [{ ...S.users[0], name: P.owner || S.users[0].name, pin: P.pin || S.users[0].pin }].concat(tpl === 'demo' ? S.users.slice(1) : []); }
  DB.put('settings', { ...DEFAULT_SETTINGS, ...S.settings, id: 'main' });
  ['cats', 'prods', 'mods', 'users', 'insumos', 'proveedores', 'clientes'].forEach(c => (S[c] || []).forEach(x => DB.put(c, x)));
}
window.startApp = (tpl) => {
  window.__started = true;
  seedIfEmpty(tpl);
  // Shivo's: pasar al plano real importado de Fudo (una sola vez)
  if (tpl === 'shivos' && window.SHIVOS_PLANO && !settings().zonas.some(z => Array.isArray(z.tables))) DB.put('settings', { ...settings(), id: 'main', zonas: window.SHIVOS_PLANO });
  applyTheme();
  const saved = sessionStorage.getItem('morfi_me');
  ME = saved ? DB.get('users', saved) || null : null;
  seenInbox = DB.list('inbox').filter(i => i.estado === 'nuevo').map(i => i.id);
  seenKds = DB.list('kds').filter(i => i.estado === 'pendiente').map(i => i.id);
  render();
  printerLoop();
  publishMenu();
};
