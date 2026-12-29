/* Morfi · gestión: caja, ventas, reportes */
'use strict';

/* ───────── caja ───────── */
function cashSummary(c) {
  const os = DB.list('orders').filter(o => o.cajaId === c.id && o.estado !== 'anulada');
  const por = {}; let total = 0, propinas = 0;
  os.forEach(o => { (o.pagos || []).forEach(p => { por[p.medio] = (por[p.medio] || 0) + p.monto; total += p.monto; }); propinas += o.propina || 0; });
  const mv = DB.list('moves').filter(m => m.cajaId === c.id).sort((a, b) => a.t - b.t);
  const ing = sum(mv.filter(m => m.tipo === 'ingreso'), m => m.monto);
  const egr = sum(mv.filter(m => m.tipo === 'egreso'), m => m.monto);
  const efectivo = (c.inicial || 0) + (por['Efectivo'] || 0) + ing - egr;
  return { os, por, total, mv, ing, egr, efectivo, propinas, cerradas: os.filter(o => o.estado === 'cerrada').length };
}
function abrirCaja(then, title) {
  const prev = DB.list('cash').filter(x => x.cerrada).sort((a, b) => b.cerrada - a.cerrada)[0];
  ask(title || 'Abrir caja', [{ name: 'inicial', label: 'Efectivo inicial (cambio)', type: 'number', inputmode: 'numeric', value: prev?.dejado ?? '' }], v => {
    DB.put('cash', { abierta: Date.now(), inicial: +v.inicial || 0, por: ME.name });
    if (then) setTimeout(then, 60);
  }, 'Abrir');
}
VIEWFN.caja = el => {
  const c = openCash();
  const s = settings();
  const prev = DB.list('cash').filter(x => x.cerrada).sort((a, b) => b.cerrada - a.cerrada).slice(0, 15);
  if (!c) {
    el.innerHTML = `<div class="page narrow"><div class="hero-card"><h2>Caja cerrada</h2><p class="muted">Abrí la caja para empezar a cobrar.</p><button class="btn pri big" id="abrir">Abrir caja</button></div>
      ${prev.length ? `<h3>Cierres anteriores</h3><div class="tbl-wrap"><table class="tbl"><tr><th>Apertura</th><th>Abrió / cerró</th><th class="r">Ventas</th><th class="r">Diferencia</th></tr>${prev.map(p => `<tr data-c="${p.id}"><td>${fecha(p.abierta)} ${hhmm(p.abierta)}–${hhmm(p.cerrada)}</td><td>${esc(p.por)} / ${esc(p.cerro)}</td><td class="r">${money(p.resumen?.total)}</td><td class="r ${p.dif < 0 ? 'bad' : p.dif > 0 ? 'ok' : ''}">${money(p.dif)}</td></tr>`).join('')}</table></div>` : ''}</div>`;
    $('#abrir').onclick = () => abrirCaja();
    $$('[data-c]', el).forEach(r => r.onclick = () => verCierre(DB.get('cash', r.dataset.c)));
    return;
  }
  const r = cashSummary(c);
  const abiertas = DB.list('orders').filter(o => o.estado === 'abierta' && o.items.length);
  el.innerHTML = `<div class="page"><div class="bar"><div><h2>Caja</h2><p class="muted">Abierta ${hhmm(c.abierta)} por ${esc(c.por)}</p></div>
    <div class="quick"><button class="btn" id="ing">+ Ingreso</button><button class="btn" id="egr">− Retiro / gasto</button><button class="btn danger" id="cerrar">Cerrar caja</button></div></div>
    <div class="kpis"><div class="kpi"><small>Cobrado</small><b>${money(r.total)}</b></div><div class="kpi"><small>Ventas cerradas</small><b>${r.cerradas}</b></div>
    <div class="kpi"><small>Efectivo en caja</small><b>${s.arqueoCiego && !can('anular') ? '•••' : money(r.efectivo)}</b></div><a class="kpi" href="#salon" title="Ver las cuentas abiertas"><small>Cuentas abiertas</small><b>${abiertas.length}</b><span class="muted">${money(sum(abiertas, o => orderCalc(o).resta))}</span></a></div>
    <div class="two"><div class="card"><h3>Por medio de pago</h3>${bars(Object.entries(r.por).sort((a, b) => b[1] - a[1]), r.total)}${r.propinas ? `<p class="muted">Propinas cobradas: ${money(r.propinas)}</p>` : ''}</div>
    <div class="card"><h3>Movimientos de efectivo</h3><table class="tbl plain"><tr><td>Inicial</td><td></td><td class="r">${money(c.inicial)}</td></tr>${r.mv.map(m => `<tr><td>${hhmm(m.t)} ${esc(m.concepto)}</td><td class="muted">${esc(m.por)}</td><td class="r ${m.tipo === 'egreso' ? 'bad' : 'ok'}">${m.tipo === 'egreso' ? '−' : '+'}${money(m.monto)}</td></tr>`).join('')}</table></div></div></div>`;
  $('#ing').onclick = () => movCaja('ingreso');
  $('#egr').onclick = () => movCaja('egreso');
  $('#cerrar').onclick = () => cerrarCajaDlg();
};

// movimiento de efectivo en la caja abierta (ingreso, retiro o gasto). Sin tipo, se elige en el formulario (Movimientos de caja).
function movCaja(tipo0) {
  const c = openCash(); if (!c) return toast('Abrí la caja para registrar movimientos', 1);
  const s = settings();
  const gastoF = { name: 'gasto', label: tipo0 ? '¿Registrar como gasto?' : 'Si es un gasto, categoría', type: 'select', options: [['', tipo0 ? 'No (retiro)' : 'No (es un ingreso o un retiro)']].concat(s.catGastos.map(g => [g, 'Sí · ' + g])) };
  ask(!tipo0 ? 'Nuevo movimiento de caja' : tipo0 === 'ingreso' ? 'Ingreso de efectivo' : 'Retiro o gasto en efectivo', [
    ...(tipo0 ? [] : [{ name: 'tipo', label: 'Tipo', type: 'select', options: [['ingreso', 'Ingreso de efectivo'], ['egreso', 'Retiro o gasto en efectivo']], value: 'ingreso' }]),
    { name: 'monto', label: 'Monto', type: 'number', inputmode: 'numeric' },
    { name: 'concepto', label: tipo0 ? 'Concepto' : 'Comentario', ph: tipo0 === 'ingreso' ? 'Ej: cambio' : 'Ej: verdulería, retiro del dueño' },
    ...(tipo0 === 'ingreso' ? [] : [gastoF])
  ], v => {
    const tipo = tipo0 || v.tipo;
    if (!+v.monto) return false;
    const mv = DB.put('moves', { cajaId: c.id, tipo, monto: +v.monto, concepto: v.concepto || '', t: Date.now(), por: ME.name });
    if (tipo === 'egreso' && v.gasto) {
      const gs = DB.put('gastos', { t: Date.now(), creado: Date.now(), cat: v.gasto, monto: +v.monto, medio: 'Efectivo', pagos: [{ medio: 'Efectivo', monto: +v.monto, caja: true }], desc: v.concepto || '', deCaja: true, cajaId: c.id, moveId: mv.id, por: ME.name });
      DB.put('moves', { ...mv, gastoId: gs.id });
    }
  });
}
function cerrarCajaDlg() {
  const c = openCash(); if (!c) return;
  const s = settings(), r = cashSummary(c);
  const abiertas = DB.list('orders').filter(o => o.estado === 'abierta' && o.items.length);
  if (abiertas.length) toast(`Ojo: hay ${abiertas.length} cuentas abiertas`, 1);
  const ciego = s.arqueoCiego && !can('anular');
  ask('Cerrar caja', [
    { name: 'contado', label: s.arqueoCiego ? 'Efectivo contado' : `Efectivo contado (esperado ${money(r.efectivo)})`, type: 'number', inputmode: 'numeric' },
    ...(ciego ? [] : [{ type: 'html', html: '<p class="cdif" id="cdif"></p>' }]),
    { name: 'dejado', label: 'Efectivo que queda como cambio', type: 'number', inputmode: 'numeric', value: c.inicial || 0 },
    { name: 'nota', label: 'Nota', value: '' }
  ], v => {
    const contado = +v.contado || 0;
    const fin = { ...c, cerrada: Date.now(), cerro: ME.name, contado, dejado: +v.dejado || 0, nota: v.nota, dif: contado - r.efectivo, resumen: { total: r.total, por: r.por, ventas: r.cerradas, ing: r.ing, egr: r.egr, esperado: r.efectivo, propinas: r.propinas } };
    DB.put('cash', fin);
    queuePrint(cierreHTML(fin), 'cierre');
    toast(`Caja cerrada · diferencia ${money(fin.dif)}`, fin.dif < 0);
  }, 'Cerrar caja');
  const m = [...document.querySelectorAll('.modal')].pop(), ct = m && $('[name=contado]', m), dd = m && $('#cdif', m);
  if (ct && dd) ct.addEventListener('input', () => {
    if (ct.value === '') { dd.textContent = ''; dd.className = 'cdif'; return; }
    const d = (+ct.value || 0) - r.efectivo;
    dd.className = 'cdif ' + (d === 0 ? 'ok' : d < 0 ? 'bad' : 'warn');
    dd.textContent = d === 0 ? '✓ Coincide con lo esperado' : (d < 0 ? 'Faltan ' : 'Sobran ') + money(Math.abs(d));
  });
}
function cierreHTML(c) {
  const r = c.resumen;
  return `<h1>CIERRE DE CAJA</h1><div class="c">${esc(settings().local)}<br>${fecha(c.abierta)} ${hhmm(c.abierta)} → ${hhmm(c.cerrada)}</div><hr>
    ${Object.entries(r.por).map(([m, x]) => `<div class="row"><span>${esc(m)}</span><span>${money(x)}</span></div>`).join('')}<hr>
    <div class="row big"><span>TOTAL</span><span>${money(r.total)}</span></div><div class="row"><span>Ventas</span><span>${r.ventas}</span></div><hr>
    <div class="row"><span>Inicial</span><span>${money(c.inicial)}</span></div><div class="row"><span>Ingresos</span><span>${money(r.ing)}</span></div><div class="row"><span>Egresos</span><span>-${money(r.egr)}</span></div>
    <div class="row"><span>Esperado</span><span>${money(r.esperado)}</span></div><div class="row"><span>Contado</span><span>${money(c.contado)}</span></div>
    <div class="row big"><span>Diferencia</span><span>${money(c.dif)}</span></div><hr><div>Abrió: ${esc(c.por)} · Cerró: ${esc(c.cerro)}</div>`;
}
function verCierre(c) {
  modal(`<h3>Cierre ${fecha(c.abierta)}</h3><div class="ticket-preview">${cierreHTML(c)}</div><div class="btns"><button class="btn ghost" data-close>Cerrar</button><button class="btn" id="rp">Imprimir</button></div>`, (m) => { $('#rp', m).onclick = () => queuePrint(cierreHTML(c), 'cierre'); });
}

/* ───────── ventas · como Fudo: Historial / Movimientos de caja / Arqueos de caja / Descuentos ───────── */
let ventasD1 = null, ventasD2 = null, vTab = 'hist', vSel = null, vMore = false;
let ventasFil = { q: '', t: '', m: '', z: '', e: '', mesa: '', turno: '' }, vMovFil = { tipo: '', turno: '' }, vArqFil = { e: '' };
const VPER = { hoy: 'Hoy', ayer: 'Ayer', sem: '7 días', mes: 'Este mes', mant: 'Mes anterior' };
function ventasPer(k) {
  const hoy = dayKey(Date.now());
  if (k === 'ayer') { const y = dayKey(Date.now() - 86400000); return [y, y]; }
  if (k === 'sem') return [dayKey(Date.now() - 6 * 86400000), hoy];
  if (k === 'mes') return [hoy.slice(0, 8) + '01', hoy];
  if (k === 'mant') { const d = new Date(); return [dayKey(new Date(d.getFullYear(), d.getMonth() - 1, 1)), dayKey(new Date(d.getFullYear(), d.getMonth(), 0))]; }
  return [hoy, hoy];
}
const ventasEstado = o => o.estado === 'anulada' ? ['Anulada', 'bad'] : o.estado === 'cerrada' ? ['Cerrada', 'ok'] : o.tipo === 'mesa' ? ['En curso', 'warn'] : o.etapa === 'camino' ? ['En camino', 'warn'] : o.etapa === 'listo' ? ['A entregar', 'warn'] : ['En curso', 'warn'];
const VTIPOS = [['salon', 'Mesa'], ['delivery', 'Delivery'], ['mostrador', 'Mostrador'], ['express', 'Mostrador express']];
const vTipoLbl = o => (VTIPOS.find(x => x[0] === orderTab(o)) || [])[1] || '';
const vRep = o => o.repartidor || o.mozo || o.por || '';
// período (chips + rango de fechas) que comparten Ventas y Gastos
const perHtml = (d1, d2) => {
  const pk = Object.keys(VPER).find(k => ventasPer(k)[0] === d1 && ventasPer(k)[1] === d2);
  return `<div class="vper"><div class="seg chips">${Object.entries(VPER).map(([k, l]) => `<button type="button" class="${k === pk ? 'on' : ''}" data-p="${k}">${l}</button>`).join('')}</div>
    <span class="vrng"><input type="date" id="d1" value="${d1}" aria-label="Desde"> <i>→</i> <input type="date" id="d2" value="${d2}" aria-label="Hasta"></span></div>`;
};
const perBind = (root, set) => {
  $$('[data-p]', root).forEach(b => b.onclick = () => { const [a, c] = ventasPer(b.dataset.p); set(a, c); });
  const rango = () => { let a = $('#d1', root).value, b = $('#d2', root).value; if (!a || !b) return; if (a > b) [a, b] = [b, a]; set(a, b); };
  $('#d1', root).onchange = rango; $('#d2', root).onchange = rango;
};
const fsel = (id, ph, vals, cur) => `<select id="${id}" class="${cur ? 'on' : ''}" aria-label="${esc(ph)}"><option value="">${esc(ph)}</option>${vals.map(v => { const val = Array.isArray(v) ? v[0] : v, lab = Array.isArray(v) ? v[1] : v; return `<option value="${esc(val)}" ${val === cur ? 'selected' : ''}>${esc(lab)}</option>`; }).join('')}</select>`;
// turnos = las cajas (arqueos) que se solapan con el período
const turnosEn = (d1, d2) => { const a = dayStart(d1), b = dayStart(d2) + 86400000; return DB.list('cash').filter(c => c.abierta < b && (c.cerrada || Date.now()) >= a).sort((x, y) => y.abierta - x.abierta); };
const turnoLbl = c => `${fecha(c.abierta)} ${hhmm(c.abierta)}${c.cerrada ? '–' + hhmm(c.cerrada) : ' · abierta'} · ${c.por || ''}`;
const dpRow = (k, v) => `<div class="dp-row"><span>${esc(k)}</span><b>${v == null || v === '' ? '—' : v}</b></div>`;
const IC = { print: 'M6 9V3h12v6M6 18H4v-7h16v7h-2M7 14h10v7H7z', open: 'M14 4h6v6M10 14L20 4M20 14v6H4V4h6', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6', edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4' };

VIEWFN.ventas = el => {
  if (!ventasD1) [ventasD1, ventasD2] = ventasPer('hoy');
  el.classList.add('mdcol');
  el.innerHTML = `${tabs([['hist', 'Historial'], ['mov', 'Movimientos de caja'], ['arq', 'Arqueos de caja'], ['desc', 'Descuentos']], vTab).replace('class="seg"', 'class="seg subbar"')}<div class="vd" id="vd"></div>`;
  $$('[data-tab]', el).forEach(b => b.onclick = () => { vTab = b.dataset.tab; vSel = null; render(); });
  ({ hist: vHist, mov: vMov, arq: vArq, desc: vDesc }[vTab] || vHist)($('#vd', el));
};
// lado derecho: el detalle de lo que se eligió (en el celu reemplaza a la lista)
function mdSide(M, html, bind, onBack) {
  const side = $('.vd-r', M); if (!side) return;
  M.classList.toggle('has-sel', !!html);
  side.innerHTML = html || '<div class="vd-none"><span>‹</span> Elegí un registro para ver su detalle</div>';
  const b = $('#mdback', side); if (b) b.onclick = () => { onBack ? onBack() : (vSel = null); $$('.sel', M).forEach(x => x.classList.remove('sel')); mdSide(M, ''); };
  if (html && bind) bind(side);
}
const mdHead = (t, id, btns = '') => `<div class="dp-h"><button type="button" class="dp-back" id="mdback" aria-label="Volver a la lista">‹</button><b>${esc(t)}</b>${id ? `<span class="dp-id">${esc(id)}</span>` : ''}<span class="dp-btns">${btns}</span></div>`;
const dpIb = (id, t, path) => `<button type="button" class="dp-ib" id="${id}" title="${esc(t)}" aria-label="${esc(t)}">${icon(path, 17)}</button>`;

/* ── Historial ── */
function vHist(M) {
  const all = between('orders', 'creado', ventasD1, ventasD2, () => route.v === 'ventas' && render());
  if (!all) { M.innerHTML = '<div class="vd-l"><p class="muted">Cargando…</p></div>'; return; }
  const base = all.filter(o => o.estado !== 'abierta' || o.items.length).sort((a, b) => b.creado - a.creado);
  const F = ventasFil, multi = ventasD1 !== ventasD2, caja = openCash();
  const uniq = f => [...new Set(base.map(f).flat().filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), 'es', { numeric: true }));
  const filtrar = () => {
    const q = norm(F.q).trim();
    return base.filter(o => (!F.e || o.estado === F.e) && (!F.t || orderTab(o) === F.t) && (!F.z || vRep(o) === F.z) && (!F.m || (o.pagos || []).some(p => p.medio === F.m)) && (!F.mesa || (o.tipo === 'mesa' && o.mesa === F.mesa)) && (!F.turno || o.cajaId === F.turno)
      && (!q || norm([o.num, vTipoLbl(o), o.mesa ? 'mesa ' + o.mesa : '', o.cliente?.nombre, o.cliente?.tel, o.ref, o.items.map(i => i.n).join(' ')].join(' ')).includes(q)));
  };
  M.innerHTML = `<section class="vd-l"><div class="vd-top"><h2>Historial</h2><div class="quick">${caja ? '<button class="btn" id="vcerrar">Cerrar caja</button>' : '<button class="btn" id="vabrir">Abrir caja</button>'}<button class="btn" id="csv">Exportar</button></div></div>
    ${perHtml(ventasD1, ventasD2)}
    <div class="vfil">${fsel('ft', 'Turno', turnosEn(ventasD1, ventasD2).map(c => [c.id, turnoLbl(c)]), F.turno)}${fsel('fe', 'Estado de venta', [['cerrada', 'Cerradas'], ['abierta', 'En curso'], ['anulada', 'Anuladas']], F.e)}${fsel('fo', 'Tipo de venta', VTIPOS, F.t)}${fsel('fz', 'Cam / Rep', uniq(vRep), F.z)}${fsel('fm', 'Medio de pago', uniq(o => (o.pagos || []).map(p => p.medio)), F.m)}${fsel('fx', 'Mesa', uniq(o => o.tipo === 'mesa' ? o.mesa : ''), F.mesa)}
      <div class="vq">${icon('M21 21l-4.35-4.35M11 19a8 8 0 100-16 8 8 0 000 16z', 18)}<input id="vq" type="search" placeholder="Buscar cliente, producto o N°" autocomplete="off" value="${esc(F.q)}" aria-label="Buscar"></div>
      <button class="btn ghost sm" id="vclr" type="button" hidden>Limpiar filtros</button></div>
    <div id="vres"></div></section><aside class="vd-r"></aside>`;
  let fl = [];
  const draw = () => {
    fl = filtrar();
    const ok = fl.filter(o => o.estado === 'cerrada'), tot = sum(ok, o => orderCalc(o).total);
    const conPax = ok.filter(o => o.pax > 0), px = sum(conPax, o => o.pax);
    const hay = Object.values(F).some(Boolean);
    $('#vclr', M).hidden = !hay;
    $$('.vfil select', M).forEach(x => x.classList.toggle('on', !!x.value));
    const por = {}; ok.forEach(o => (o.pagos || []).forEach(p => por[p.medio] = (por[p.medio] || 0) + p.monto));
    const tip = {}; ok.forEach(o => { const k = vTipoLbl(o); tip[k] = (tip[k] || 0) + orderCalc(o).total; });
    const mas = vMore ? `<div class="vmore"><div><h4>Por medio de pago</h4>${bars(Object.entries(por).sort((a, b) => b[1] - a[1]), sum(Object.values(por), x => x))}</div><div><h4>Por tipo de venta</h4>${bars(Object.entries(tip).sort((a, b) => b[1] - a[1]), tot)}</div>
      <div><h4>Otros</h4><div class="dp-row"><span>Descuentos</span><b>${money(sum(ok, o => orderCalc(o).desc))}</b></div><div class="dp-row"><span>Propinas</span><b>${money(sum(ok, o => o.propina || 0))}</b></div><div class="dp-row"><span>Envíos</span><b>${money(sum(ok, o => o.envio || 0))}</b></div><div class="dp-row"><span>Anuladas</span><b>${fl.filter(o => o.estado === 'anulada').length}</b></div></div></div>` : '';
    $('#vres', M).innerHTML = `<div class="vsum"><div><small>Ventas</small><b>${ok.length}</b></div><div><small>Promedio por venta</small><b>${money(ok.length ? tot / ok.length : 0)}</b></div><div><small>Personas</small><b>${px}</b></div><div><small>Promedio por persona</small><b>${money(px ? sum(conPax, o => orderCalc(o).total) / px : 0)}</b></div><div class="tot"><small>Total</small><b>${money(tot)}</b></div><button type="button" class="vmb" id="vmore" aria-expanded="${vMore}">MÁS INFO ${vMore ? '▴' : '▾'}</button></div>${mas}
      <div class="tbl-wrap"><table class="tbl click"><tr><th>ID</th><th>Hora inicio</th><th class="hm">Hora cierre</th><th>Estado</th><th>Mesa</th><th class="hm">Cam / Rep</th><th>Cliente</th><th class="r">Total</th></tr>
      ${fl.map(o => { const [et, cl] = ventasEstado(o), tp = x => (multi ? fecha(x).slice(0, 5) + ' ' : '') + hhmm(x); return `<tr data-o="${o.id}" class="${o.estado === 'anulada' ? 'anul' : ''}${vSel === o.id ? ' sel' : ''}"><td>${o.num}</td><td>${tp(o.creado)}</td><td class="hm">${o.cerrado && o.estado !== 'abierta' ? tp(o.cerrado) : '—'}</td><td><span class="pill ${cl}">${et}</span></td><td>${esc(o.tipo === 'mesa' ? 'Mesa ' + o.mesa : vTipoLbl(o))}</td><td class="hm">${esc(vRep(o))}</td><td>${esc(o.cliente?.nombre || '')}</td><td class="r">${money(orderCalc(o).total)}</td></tr>`; }).join('') || `<tr><td colspan="8">${empty(hay ? 'Ninguna venta coincide con los filtros' : 'Sin ventas en este período')}</td></tr>`}</table></div>`;
    $('#vmore', M).onclick = () => { vMore = !vMore; draw(); };
    $$('[data-o]', M).forEach(r => r.onclick = () => { vSel = r.dataset.o; $$('[data-o]', M).forEach(x => x.classList.toggle('sel', x === r)); side(); });
  };
  const side = () => {
    const o = vSel && DB.get('orders', vSel);
    if (!o) { vSel = null; return mdSide(M, ''); }
    const c = orderCalc(o), [et, cl] = ventasEstado(o), tp = x => x ? fecha(x) + ' ' + hhmm(x) : '';
    const it = i => `<div class="dp-it"><span class="q">${i.q}</span><span class="n">${esc(i.n)}${(i.mods || []).length ? `<small>${esc(i.mods.map(m => m.n).join(', '))}</small>` : ''}${i.nota ? `<small>“${esc(i.nota)}”</small>` : ''}</span><b>${money(itemTotal(i))}</b></div>`;
    mdSide(M, `${mdHead('VENTA', '#' + o.num, dpIb('vprint', 'Imprimir ticket', IC.print) + dpIb('vopen', 'Abrir la venta', IC.open))}
      <div class="dp-body">${dpRow('Hora inicio', tp(o.creado))}${dpRow('Hora de cierre', o.estado !== 'abierta' ? tp(o.cerrado) : '')}${dpRow('Creada por', esc(o.por || ''))}${dpRow('Cerrada por', o.estado === 'cerrada' ? esc(o.cerroPor || '') : '')}${dpRow('Tipo', esc(vTipoLbl(o) + (o.canal && o.tipo !== 'mesa' && o.canal !== 'Mostrador' ? ' · ' + o.canal : '')))}${dpRow('Estado', `<span class="pill ${cl}">${et}</span>`)}${dpRow('Mesa', o.tipo === 'mesa' ? esc(o.mesa) : '')}${dpRow('Personas', o.pax || '')}${dpRow(o.tipo === 'delivery' ? 'Repartidor' : 'Camarero', esc(vRep(o)))}${o.cliente?.nombre ? dpRow('Cliente', esc(o.cliente.nombre) + (o.cliente.tel ? ' · ' + esc(o.cliente.tel) : '')) : ''}${o.tipo === 'delivery' && o.cliente?.dir ? dpRow('Dirección', esc(o.cliente.dir)) : ''}${o.estado === 'anulada' ? dpRow('Anulada', esc((o.anuladaPor || '') + (o.motivo ? ' · ' + o.motivo : ''))) : ''}
      <div class="dp-sec">Adiciones</div>${o.items.map(it).join('') || '<p class="muted pad">Sin productos</p>'}
      ${c.desc || o.envio || o.propina ? `<div class="dp-row"><span>Subtotal</span><b>${money(c.sub)}</b></div>` : ''}${c.desc ? `<div class="dp-row"><span>Descuento ${o.desc.tipo === '%' ? o.desc.v + '%' : ''}${o.desc.motivo ? ' · ' + esc(o.desc.motivo) : ''}</span><b>−${money(c.desc)}</b></div>` : ''}${o.envio ? `<div class="dp-row"><span>Envío</span><b>${money(o.envio)}</b></div>` : ''}
      <div class="dp-tot"><span>Total</span><b>${money(c.total)}</b></div>
      <div class="dp-sec">Pagos</div>${(o.pagos || []).map(p => `<div class="dp-row"><span>${esc(p.medio)}${p.t ? ' · ' + hhmm(p.t) : ''}</span><b>${money(p.monto)}</b></div>`).join('') || '<p class="muted pad">Sin pagos registrados</p>'}
      ${c.resta > 0 && o.estado !== 'anulada' ? `<div class="dp-row"><span>Falta cobrar</span><b class="bad">${money(c.resta)}</b></div>` : ''}
      <div class="dp-sec">Propinas</div>${o.propina ? `<div class="dp-row"><span>Propina</span><b>${money(o.propina)}</b></div>` : '<p class="muted pad">Sin propina</p>'}</div>`, s => {
      $('#vprint', s).onclick = () => { queuePrint(ticketHTML(o), 'ticket'); toast('Ticket enviado a imprimir'); };
      $('#vopen', s).onclick = () => go('orden', o.id);
    });
  };
  draw(); side();
  const bindSel = (id, k) => { $('#' + id, M).onchange = e => { F[k] = e.target.value; draw(); }; };
  bindSel('ft', 'turno'); bindSel('fe', 'e'); bindSel('fo', 't'); bindSel('fz', 'z'); bindSel('fm', 'm'); bindSel('fx', 'mesa');
  $('#vq', M).oninput = e => { F.q = e.target.value; draw(); };
  $('#vclr', M).onclick = () => { ventasFil = { q: '', t: '', m: '', z: '', e: '', mesa: '', turno: '' }; render(); };
  perBind(M, (a, b) => { ventasD1 = a; ventasD2 = b; vSel = null; render(); });
  $('#vcerrar') && ($('#vcerrar').onclick = () => cerrarCajaDlg());
  $('#vabrir') && ($('#vabrir').onclick = () => abrirCaja(() => render()));
  $('#csv', M).onclick = () => csv([['N°', 'Fecha', 'Inicio', 'Cierre', 'Tipo', 'Mesa / canal', 'Estado', 'Cam / Rep', 'Cliente', 'Productos', 'Medios', 'Descuento', 'Total']].concat(fl.map(o => { const c = orderCalc(o); return [o.num, fecha(o.creado), hhmm(o.creado), o.cerrado && o.estado !== 'abierta' ? hhmm(o.cerrado) : '', vTipoLbl(o), o.tipo === 'mesa' ? 'Mesa ' + o.mesa : o.canal, ventasEstado(o)[0], vRep(o), o.cliente?.nombre || '', o.items.map(i => i.q + ' ' + i.n).join(' | '), (o.pagos || []).map(p => p.medio + ' ' + p.monto).join(' | '), c.desc, c.total]; })), 'ventas-' + ventasD1 + (multi ? '_' + ventasD2 : ''));
}

/* ── Movimientos de caja ── */
function vMov(M) {
  const all = between('moves', 't', ventasD1, ventasD2, () => route.v === 'ventas' && render());
  if (!all) { M.innerHTML = '<div class="vd-l"><p class="muted">Cargando…</p></div>'; return; }
  const F = vMovFil, cajas = Object.fromEntries(DB.list('cash').map(c => [c.id, c]));
  const rows = all.filter(m => (!F.tipo || m.tipo === F.tipo) && (!F.turno || m.cajaId === F.turno)).sort((a, b) => b.t - a.t);
  const signed = m => m.tipo === 'egreso' ? -m.monto : m.monto;
  const multi = ventasD1 !== ventasD2;
  M.innerHTML = `<section class="vd-l"><div class="vd-top"><h2>Movimientos de caja</h2><div class="quick"><button class="btn" id="csv">Exportar</button><button class="btn pri" id="nmov">+ Nuevo movimiento</button></div></div>
    ${perHtml(ventasD1, ventasD2)}
    <div class="vfil">${fsel('ft', 'Turno', turnosEn(ventasD1, ventasD2).map(c => [c.id, turnoLbl(c)]), F.turno)}${fsel('fo', 'Tipo', [['ingreso', 'Ingresos'], ['egreso', 'Retiros y gastos']], F.tipo)}<button class="btn ghost sm" id="vclr" type="button" ${F.tipo || F.turno ? '' : 'hidden'}>Limpiar filtros</button></div>
    <div class="vsum"><div><small>Registros</small><b>${rows.length}</b></div><div><small>Ingresos</small><b class="ok">${money(sum(rows.filter(m => m.tipo === 'ingreso'), m => m.monto))}</b></div><div><small>Retiros y gastos</small><b class="bad">${money(sum(rows.filter(m => m.tipo === 'egreso'), m => m.monto))}</b></div><div class="tot"><small>Total</small><b>${money(sum(rows, signed))}</b></div></div>
    <div class="tbl-wrap"><table class="tbl click"><tr><th>Fecha</th><th class="hm">Caja</th><th class="r">Monto</th><th>Tipo</th><th>Comentario</th></tr>
    ${rows.map(m => `<tr data-mv="${m.id}" class="${vSel === m.id ? 'sel' : ''}"><td>${multi ? fecha(m.t).slice(0, 5) + ' ' : ''}${hhmm(m.t)}</td><td class="hm">${cajas[m.cajaId] ? fecha(cajas[m.cajaId].abierta).slice(0, 5) + ' ' + hhmm(cajas[m.cajaId].abierta) : '—'}</td><td class="r ${m.tipo === 'egreso' ? 'bad' : 'ok'}">${m.tipo === 'egreso' ? '−' : '+'}${money(m.monto)}</td><td>${m.tipo === 'egreso' ? 'Retiro / gasto' : 'Ingreso'}</td><td>${esc(m.concepto || '')}</td></tr>`).join('') || `<tr><td colspan="5">${empty('Sin movimientos en este período', 'Los ingresos, retiros y gastos en efectivo que cargues quedan acá.')}</td></tr>`}</table></div></section><aside class="vd-r"></aside>`;
  const side = () => {
    const m = vSel && DB.get('moves', vSel); if (!m) { vSel = null; return mdSide(M, ''); }
    const cj = cajas[m.cajaId], editable = !!cj && !cj.cerrada && can('anular');
    mdSide(M, `${mdHead('MOVIMIENTO', '', editable ? dpIb('mvdel', 'Eliminar movimiento', IC.trash) : '')}<div class="dp-body">${dpRow('Fecha', fecha(m.t) + ' ' + hhmm(m.t))}${dpRow('Tipo', m.tipo === 'egreso' ? 'Retiro / gasto en efectivo' : 'Ingreso de efectivo')}${dpRow('Monto', `<span class="${m.tipo === 'egreso' ? 'bad' : 'ok'}">${m.tipo === 'egreso' ? '−' : '+'}${money(m.monto)}</span>`)}${dpRow('Comentario', esc(m.concepto || ''))}${dpRow('Caja', cj ? esc(turnoLbl(cj)) : '')}${dpRow('Registrado por', esc(m.por || ''))}</div>`, s => {
      $('#mvdel', s) && ($('#mvdel', s).onclick = () => confirmBox('¿Eliminar este movimiento? Cambia el efectivo esperado de la caja.' + (m.gastoId ? ' También se borra el gasto cargado con él.' : ''), () => { DB.del('moves', m.id); if (m.gastoId) DB.del('gastos', m.gastoId); vSel = null; toast('Movimiento eliminado'); }, 'Eliminar'));
    });
  };
  side();
  $$('[data-mv]', M).forEach(r => r.onclick = () => { vSel = r.dataset.mv; $$('[data-mv]', M).forEach(x => x.classList.toggle('sel', x === r)); side(); });
  $('#ft', M).onchange = e => { F.turno = e.target.value; render(); };
  $('#fo', M).onchange = e => { F.tipo = e.target.value; render(); };
  $('#vclr', M).onclick = () => { vMovFil = { tipo: '', turno: '' }; render(); };
  perBind(M, (a, b) => { ventasD1 = a; ventasD2 = b; vSel = null; render(); });
  $('#nmov', M).onclick = () => movCaja();
  $('#csv', M).onclick = () => csv([['Fecha', 'Hora', 'Tipo', 'Monto', 'Comentario', 'Registró']].concat(rows.map(m => [fecha(m.t), hhmm(m.t), m.tipo, signed(m), m.concepto || '', m.por || ''])), 'movimientos-caja-' + ventasD1 + (multi ? '_' + ventasD2 : ''));
}

/* ── Arqueos de caja ── */
function vArq(M) {
  const F = vArqFil, rows = turnosEn(ventasD1, ventasD2).filter(c => !F.e || (F.e === 'abierta' ? !c.cerrada : !!c.cerrada));
  const sm = c => c.cerrada && c.resumen ? { total: c.resumen.total, ing: c.resumen.ing, egr: c.resumen.egr, efectivo: c.resumen.esperado, por: c.resumen.por } : cashSummary(c);
  const abiertas = rows.filter(c => !c.cerrada), caja = openCash();
  M.innerHTML = `<section class="vd-l"><div class="vd-top"><h2>Arqueos de caja</h2><div class="quick">${caja ? '<button class="btn" id="acerrar">Cerrar caja</button>' : '<button class="btn pri" id="aabrir">Abrir arqueo</button>'}<button class="btn" id="csv">Exportar</button></div></div>
    ${perHtml(ventasD1, ventasD2)}
    <div class="vfil">${fsel('fe', 'Estado', [['abierta', 'Abiertas'], ['cerrada', 'Cerradas']], F.e)}<button class="btn ghost sm" id="vclr" type="button" ${F.e ? '' : 'hidden'}>Limpiar</button></div>
    <div class="vsum"><div><small>Cajas abiertas</small><b>${abiertas.length}</b></div><div><small>Saldo actual</small><b>${caja && settings().arqueoCiego && !can('anular') ? '•••' : money(caja ? cashSummary(caja).efectivo : 0)}</b></div><div><small>Total de ventas</small><b>${money(sum(rows, c => sm(c).total || 0))}</b></div><div><small>Entradas</small><b class="ok">${money(sum(rows, c => sm(c).ing || 0))}</b></div><div><small>Salidas</small><b class="bad">${money(sum(rows, c => sm(c).egr || 0))}</b></div></div>
    <div class="tbl-wrap"><table class="tbl click"><tr><th>Apertura</th><th>Cierre</th><th class="r">$ Sistema</th><th class="r">$ Usuario</th><th class="r">Diferencia</th><th>Estado</th></tr>
    ${rows.map(c => { const x = sm(c); return `<tr data-cj="${c.id}" class="${vSel === c.id ? 'sel' : ''}"><td>${fecha(c.abierta)} ${hhmm(c.abierta)}</td><td>${c.cerrada ? fecha(c.cerrada) + ' ' + hhmm(c.cerrada) : '—'}</td><td class="r">${money(x.efectivo)}</td><td class="r">${c.cerrada ? money(c.contado) : '—'}</td><td class="r ${c.dif < 0 ? 'bad' : c.dif > 0 ? 'ok' : ''}">${c.cerrada ? money(c.dif) : '—'}</td><td><span class="pill ${c.cerrada ? '' : 'ok'}">${c.cerrada ? 'Cerrado' : 'Abierto'}</span></td></tr>`; }).join('') || `<tr><td colspan="6">${empty('Sin cajas en este período')}</td></tr>`}</table></div></section><aside class="vd-r"></aside>`;
  const side = () => {
    const c = vSel && DB.get('cash', vSel); if (!c) { vSel = null; return mdSide(M, ''); }
    if (c.cerrada) mdSide(M, `${mdHead('ARQUEO', 'Cerrado', dpIb('aprint', 'Imprimir cierre', IC.print))}<div class="dp-body"><div class="ticket-preview">${cierreHTML(c)}</div>${c.nota ? dpRow('Nota', esc(c.nota)) : ''}</div>`, s => { $('#aprint', s).onclick = () => queuePrint(cierreHTML(c), 'cierre'); });
    else {
      const r = cashSummary(c);
      mdSide(M, `${mdHead('ARQUEO', 'Abierto')}<div class="dp-body">${dpRow('Apertura', fecha(c.abierta) + ' ' + hhmm(c.abierta))}${dpRow('Abrió', esc(c.por || ''))}${dpRow('Efectivo inicial', money(c.inicial))}${dpRow('Cobrado', money(r.total))}${dpRow('Ingresos', money(r.ing))}${dpRow('Retiros y gastos', money(r.egr))}${dpRow('Efectivo esperado', settings().arqueoCiego && !can('anular') ? '•••' : money(r.efectivo))}
        <div class="dp-sec">Por medio de pago</div><div class="pad">${bars(Object.entries(r.por).sort((a, b) => b[1] - a[1]), r.total)}</div><div class="pad"><button class="btn danger wide" id="acerrar2">Cerrar caja</button></div></div>`, s => { $('#acerrar2', s).onclick = () => cerrarCajaDlg(); });
    }
  };
  side();
  $$('[data-cj]', M).forEach(r => r.onclick = () => { vSel = r.dataset.cj; $$('[data-cj]', M).forEach(x => x.classList.toggle('sel', x === r)); side(); });
  $('#fe', M).onchange = e => { F.e = e.target.value; render(); };
  $('#vclr', M).onclick = () => { vArqFil = { e: '' }; render(); };
  perBind(M, (a, b) => { ventasD1 = a; ventasD2 = b; vSel = null; render(); });
  $('#acerrar') && ($('#acerrar').onclick = () => cerrarCajaDlg());
  $('#aabrir') && ($('#aabrir').onclick = () => abrirCaja(() => render()));
  $('#csv', M).onclick = () => csv([['Apertura', 'Cierre', 'Abrió', 'Cerró', 'Sistema', 'Usuario', 'Diferencia', 'Estado']].concat(rows.map(c => [fecha(c.abierta) + ' ' + hhmm(c.abierta), c.cerrada ? fecha(c.cerrada) + ' ' + hhmm(c.cerrada) : '', c.por || '', c.cerro || '', sm(c).efectivo, c.cerrada ? c.contado : '', c.cerrada ? c.dif : '', c.cerrada ? 'Cerrado' : 'Abierto'])), 'arqueos-' + ventasD1 + '_' + ventasD2);
}

/* ── Descuentos ── */
function vDesc(M) {
  const all = between('orders', 'creado', ventasD1, ventasD2, () => route.v === 'ventas' && render());
  if (!all) { M.innerHTML = '<div class="vd-l"><p class="muted">Cargando…</p></div>'; return; }
  const rows = all.filter(o => o.desc && o.desc.v && orderCalc(o).desc > 0 && o.estado !== 'abierta').sort((a, b) => b.creado - a.creado);
  const tot = sum(rows, o => orderCalc(o).desc), vend = sum(rows.filter(o => o.estado === 'cerrada'), o => orderCalc(o).total);
  const multi = ventasD1 !== ventasD2;
  M.innerHTML = `<section class="vd-l"><div class="vd-top"><h2>Descuentos</h2><div class="quick"><button class="btn" id="csv">Exportar</button></div></div>
    ${perHtml(ventasD1, ventasD2)}
    <div class="vsum"><div><small>Registros</small><b>${rows.length}</b></div><div class="tot"><small>Total descontado</small><b>${money(tot)}</b></div><div><small>Sobre lo vendido</small><b>${vend + tot ? Math.round(tot / (vend + tot) * 1000) / 10 : 0}%</b></div></div>
    <div class="tbl-wrap"><table class="tbl click"><tr><th>Fecha</th><th>Venta</th><th>Descuento</th><th class="hm">Motivo</th><th class="hm">Aplicó</th><th class="r">Descontado</th><th class="r">Total venta</th></tr>
    ${rows.map(o => `<tr data-o="${o.id}" class="${vSel === o.id ? 'sel' : ''}${o.estado === 'anulada' ? ' anul' : ''}"><td>${multi ? fecha(o.creado).slice(0, 5) + ' ' : ''}${hhmm(o.creado)}</td><td>#${o.num} · ${esc(o.tipo === 'mesa' ? 'Mesa ' + o.mesa : vTipoLbl(o))}</td><td>${o.desc.tipo === '%' ? o.desc.v + '%' : money(o.desc.v)}</td><td class="hm">${esc(o.desc.motivo || '')}</td><td class="hm">${esc(o.desc.por || '')}</td><td class="r">${money(orderCalc(o).desc)}</td><td class="r">${money(orderCalc(o).total)}</td></tr>`).join('') || `<tr><td colspan="7">${empty('Sin descuentos en este período')}</td></tr>`}</table></div></section><aside class="vd-r"></aside>`;
  const side = () => {
    const o = vSel && DB.get('orders', vSel); if (!o) { vSel = null; return mdSide(M, ''); }
    const c = orderCalc(o);
    mdSide(M, `${mdHead('DESCUENTO', '#' + o.num, dpIb('dopen', 'Abrir la venta', IC.open))}<div class="dp-body">${dpRow('Venta', '#' + o.num + ' · ' + esc(o.tipo === 'mesa' ? 'Mesa ' + o.mesa : vTipoLbl(o)))}${dpRow('Fecha', fecha(o.creado) + ' ' + hhmm(o.creado))}${dpRow('Descuento', o.desc.tipo === '%' ? o.desc.v + '%' : money(o.desc.v))}${dpRow('Motivo', esc(o.desc.motivo || ''))}${dpRow('Aplicó', esc(o.desc.por || ''))}${dpRow('Subtotal', money(c.sub))}${dpRow('Descontado', '−' + money(c.desc))}${dpRow('Total de la venta', money(c.total))}${dpRow('Estado', ventasEstado(o)[0])}</div>`, s => { $('#dopen', s).onclick = () => go('orden', o.id); });
  };
  side();
  $$('[data-o]', M).forEach(r => r.onclick = () => { vSel = r.dataset.o; $$('[data-o]', M).forEach(x => x.classList.toggle('sel', x === r)); side(); });
  perBind(M, (a, b) => { ventasD1 = a; ventasD2 = b; vSel = null; render(); });
  $('#csv', M).onclick = () => csv([['Fecha', 'Venta', 'Descuento', 'Motivo', 'Aplicó', 'Descontado', 'Total venta']].concat(rows.map(o => [fecha(o.creado) + ' ' + hhmm(o.creado), '#' + o.num, o.desc.tipo === '%' ? o.desc.v + '%' : o.desc.v, o.desc.motivo || '', o.desc.por || '', orderCalc(o).desc, orderCalc(o).total])), 'descuentos-' + ventasD1 + '_' + ventasD2);
}

/* ───────── reportes ───────── */
let repD1 = null, repD2 = null, repTab = 'ventas';
VIEWFN.reportes = el => {
  const hoy = dayKey(Date.now());
  repD2 = repD2 || hoy; repD1 = repD1 || dayKey(Date.now() - 6 * 86400000);
  const all = between('orders', 'creado', repD1, repD2, () => route.v === 'reportes' && render());
  const gs = between('gastos', 't', repD1, repD2, () => route.v === 'reportes' && render());
  const cs = between('compras', 't', repD1, repD2, () => route.v === 'reportes' && render());
  const spanD = Math.round((dayStart(repD2) - dayStart(repD1)) / 86400000) + 1;
  const pD2 = dayKey(dayStart(repD1) - 86400000), pD1 = dayKey(dayStart(repD1) - spanD * 86400000);
  const prevAll = between('orders', 'creado', pD1, pD2, () => route.v === 'reportes' && render());
  if (!all || !gs || !cs || !prevAll) { el.innerHTML = '<div class="page"><p class="muted">Cargando…</p></div>'; return; }
  const pOs = prevAll.filter(o => o.estado === 'cerrada'), pTot = sum(pOs, o => orderCalc(o).total), pDesc = sum(pOs, o => orderCalc(o).desc);
  const delta = (a, b, inv) => { if (!b) return '<span class="dl muted">sin datos del período anterior</span>'; const pc = (a - b) / b * 100, good = inv ? pc <= 0 : pc >= 0; return `<span class="dl ${Math.abs(pc) < 0.05 ? 'muted' : good ? 'ok' : 'bad'}">${pc >= 0 ? '↑' : '↓'} ${Math.abs(pc).toLocaleString('es-AR', { maximumFractionDigits: 1 })}% vs. período anterior</span>`; };
  const os = all.filter(o => o.estado === 'cerrada');
  const anul = all.filter(o => o.estado === 'anulada' && o.items.length);
  const tot = sum(os, o => orderCalc(o).total);
  const group = key => { const m = {}; os.forEach(o => { const k = key(o); m[k] = (m[k] || 0) + orderCalc(o).total; }); return Object.entries(m).sort((a, b) => b[1] - a[1]); };
  const medios = {}; os.forEach(o => (o.pagos || []).forEach(p => medios[p.medio] = (medios[p.medio] || 0) + p.monto));
  const prods = {}, catsT = {};
  const cats = Object.fromEntries(DB.list('cats').map(c => [c.id, c.name]));
  os.forEach(o => o.items.forEach(i => {
    const p = DB.get('prods', i.pid);
    const k = i.n; prods[k] = prods[k] || { q: 0, t: 0, costo: 0 };
    prods[k].q += i.q; prods[k].t += itemTotal(i); prods[k].costo += p ? prodCost(p) * i.q : 0;
    const cn = cats[p?.cat] || 'Otros'; catsT[cn] = (catsT[cn] || 0) + itemTotal(i);
  }));
  const cmv = sum(Object.values(prods), p => p.costo);
  const totGastos = sum(gs, g => g.monto), totCompras = sum(cs, c => c.total);
  const days = []; for (let t = dayStart(repD1); t <= dayStart(repD2); t += 86400000) days.push(dayKey(t));
  const perDay = days.map(d => [d, sum(os.filter(o => dayKey(o.creado) === d), o => orderCalc(o).total)]);
  const mxD = Math.max(1, ...perDay.map(d => d[1]));
  const horas = Array(24).fill(0); os.forEach(o => horas[new Date(o.creado).getHours()] += orderCalc(o).total); const mxH = Math.max(1, ...horas);
  const dows = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'], dow = Array(7).fill(0); os.forEach(o => dow[new Date(o.creado).getDay()] += orderCalc(o).total);
  const desc = sum(os, o => orderCalc(o).desc);
  const pax = sum(os.filter(o => o.tipo === 'mesa'), o => o.pax || 0);
  const rng = [['hoy', 'Hoy', 0, 0], ['7', '7 días', 6, 0], ['30', '30 días', 29, 0], ['mes', 'Este mes']];
  el.innerHTML = `<div class="page"><div class="bar"><div><h2>Reportes</h2></div><div class="quick">${rng.map(r => `<button class="chip" data-rng="${r[0]}">${r[1]}</button>`).join('')}<input type="date" id="d1" value="${repD1}"><input type="date" id="d2" value="${repD2}"></div></div>
    <div class="kpis"><div class="kpi"><small>Vendido</small><b>${money(tot)}</b>${delta(tot, pTot)}</div><div class="kpi"><small>Ventas</small><b>${os.length}</b>${delta(os.length, pOs.length)}</div><div class="kpi"><small>Ticket promedio</small><b>${money(os.length ? tot / os.length : 0)}</b>${delta(os.length ? tot / os.length : 0, pOs.length ? pTot / pOs.length : 0)}</div>
    <div class="kpi"><small>Por persona (salón)</small><b>${money(pax ? sum(os.filter(o => o.tipo === 'mesa'), o => orderCalc(o).total) / pax : 0)}</b></div><div class="kpi"><small>Descuentos</small><b>${money(desc)}</b>${delta(desc, pDesc, true)}</div><div class="kpi"><small>Anulaciones</small><b>${anul.length}</b><span class="muted">${money(sum(anul, o => orderCalc(o).sub))}</span></div></div>
    ${tabs([['ventas', 'Ventas'], ['productos', 'Productos'], ['resultado', 'Resultado'], ['equipo', 'Equipo']], repTab)}
    <div id="rep"></div></div>`;
  const R = $('#rep', el);
  if (repTab === 'ventas') R.innerHTML = `<div class="card"><h3>Ventas por día</h3><div class="vbars">${perDay.map(([d, v]) => `<div title="${d} ${money(v)}"><i style="height:${v / mxD * 100}%"></i><small>${d.slice(8)}/${d.slice(5, 7)}</small></div>`).join('')}</div></div>
    <div class="two"><div class="card"><h3>Origen</h3>${bars(group(o => o.tipo === 'mesa' ? 'Salón' : o.canal), tot)}</div><div class="card"><h3>Medios de pago</h3>${bars(Object.entries(medios).sort((a, b) => b[1] - a[1]), tot)}</div></div>
    <div class="two"><div class="card"><h3>Por hora</h3><div class="vbars sm">${horas.map((v, h) => `<div title="${h}h ${money(v)}"><i style="height:${v / mxH * 100}%"></i><small>${h}</small></div>`).slice(8).join('')}</div></div>
    <div class="card"><h3>Por día de la semana</h3>${bars([1, 2, 3, 4, 5, 6, 0].map(i => [dows[i], dow[i]]), tot)}</div></div>`;
  if (repTab === 'productos') R.innerHTML = `<div class="two"><div class="card"><h3>Por categoría</h3>${bars(Object.entries(catsT).sort((a, b) => b[1] - a[1]), tot)}</div><div class="card"><h3>Margen estimado</h3><p class="big">${money(tot - cmv)} <span class="muted">(${tot ? Math.round((tot - cmv) / tot * 100) : 0}% sobre ventas)</span></p><p class="muted">Costo de mercadería por recetas: ${money(cmv)}. Cargá recetas en Carta → producto para afinarlo.</p></div></div>
    <div class="tbl-wrap"><table class="tbl"><tr><th>Producto</th><th class="r">Cant.</th><th class="r">Vendido</th><th class="r">Costo</th><th class="r">Margen</th></tr>${Object.entries(prods).sort((a, b) => b[1].t - a[1].t).map(([n, v]) => `<tr><td>${esc(n)}</td><td class="r">${v.q}</td><td class="r">${money(v.t)}</td><td class="r muted">${v.costo ? money(v.costo) : '—'}</td><td class="r">${v.costo ? Math.round((v.t - v.costo) / v.t * 100) + '%' : '—'}</td></tr>`).join('')}</table></div>
    <button class="btn" id="csvp">Exportar productos</button>`;
  if (repTab === 'resultado') {
    const gcat = {}; gs.forEach(g => gcat[g.cat] = (gcat[g.cat] || 0) + g.monto);
    const res = tot - totCompras - totGastos;
    R.innerHTML = `<div class="card result"><h3>Estado de resultados (simplificado)</h3>
      <div class="row big"><span>Ventas</span><span>${money(tot)}</span></div>
      <div class="row"><span>− Compras de mercadería</span><span>${money(totCompras)}</span></div>
      ${Object.entries(gcat).map(([k, v]) => `<div class="row"><span>− ${esc(k)}</span><span>${money(v)}</span></div>`).join('')}
      <div class="row big ${res < 0 ? 'bad' : 'ok'}"><span>Resultado</span><span>${money(res)}</span></div>
      <p class="muted">Basado en ventas cobradas, compras y gastos cargados en el período. Margen bruto por recetas: ${money(tot - cmv)}.</p></div>`;
  }
  if (repTab === 'equipo') {
    const mozos = {}; os.forEach(o => { const k = o.mozo || o.por || '—'; mozos[k] = mozos[k] || { v: 0, n: 0, prop: 0 }; mozos[k].v += orderCalc(o).total; mozos[k].n++; mozos[k].prop += o.propina || 0; });
    const rep = {}; os.filter(o => o.repartidor).forEach(o => { rep[o.repartidor] = rep[o.repartidor] || { n: 0, env: 0 }; rep[o.repartidor].n++; rep[o.repartidor].env += o.envio || 0; });
    R.innerHTML = `<div class="two"><div class="card"><h3>Por mozo / usuario</h3><table class="tbl plain"><tr><th>Nombre</th><th class="r">Ventas</th><th class="r">Total</th><th class="r">Propinas</th></tr>${Object.entries(mozos).sort((a, b) => b[1].v - a[1].v).map(([n, v]) => `<tr><td>${esc(n)}</td><td class="r">${v.n}</td><td class="r">${money(v.v)}</td><td class="r">${money(v.prop)}</td></tr>`).join('')}</table></div>
      <div class="card"><h3>Repartidores</h3>${Object.keys(rep).length ? `<table class="tbl plain"><tr><th>Nombre</th><th class="r">Viajes</th><th class="r">Envíos</th></tr>${Object.entries(rep).map(([n, v]) => `<tr><td>${esc(n)}</td><td class="r">${v.n}</td><td class="r">${money(v.env)}</td></tr>`).join('')}</table>` : '<p class="muted">Sin envíos con repartidor asignado.</p>'}</div></div>
      <div class="card"><h3>Anulaciones y bajas</h3>${anul.length || os.some(o => o.bajas) ? `<table class="tbl plain">${anul.map(o => `<tr><td>${fecha(o.creado)} ${hhmm(o.creado)}</td><td>${esc(orderLabel(o))}</td><td>${esc(o.motivo || '')}</td><td>${esc(o.anuladaPor || '')}</td><td class="r">${money(orderCalc(o).sub)}</td></tr>`).join('')}${all.flatMap(o => (o.bajas || []).map(b => `<tr><td>${fecha(b.t)} ${hhmm(b.t)}</td><td>${esc(orderLabel(o))}: ${b.q} ${esc(b.n)}</td><td>${esc(b.motivo)}</td><td>${esc(b.por)}</td><td></td></tr>`)).join('')}</table>` : '<p class="muted">Sin anulaciones.</p>'}</div>`;
  }
  $$('[data-tab]', el).forEach(b => b.onclick = () => { repTab = b.dataset.tab; render(); });
  $$('[data-rng]', el).forEach(b => b.onclick = () => {
    const k = b.dataset.rng; repD2 = hoy;
    if (k === 'hoy') repD1 = hoy; else if (k === 'mes') repD1 = hoy.slice(0, 8) + '01'; else repD1 = dayKey(Date.now() - (+k - 1) * 86400000);
    render();
  });
  $('#d1').onchange = e => { repD1 = e.target.value; render(); };
  $('#d2').onchange = e => { repD2 = e.target.value; render(); };
  $('#csvp') && ($('#csvp').onclick = () => csv([['Producto', 'Cantidad', 'Vendido', 'Costo']].concat(Object.entries(prods).map(([n, v]) => [n, v.q, Math.round(v.t), Math.round(v.costo)])), 'productos-' + repD1 + '_' + repD2));
};

/* ───────── inicio: el día de un vistazo (para el dueño, desde cualquier lugar) ───────── */
VIEWFN.inicio = el => {
  const hoy = dayKey(Date.now()), ayer = dayKey(Date.now() - 86400000), semAnt = dayKey(Date.now() - 7 * 86400000);
  const os = DB.list('orders');
  const cerr = d => os.filter(o => o.estado === 'cerrada' && dayKey(o.creado) === d);
  const tHoy = sum(cerr(hoy), o => orderCalc(o).total), tAyer = sum(cerr(ayer), o => orderCalc(o).total);
  const abiertas = os.filter(o => o.estado === 'abierta' && o.items.length);
  const mesas = abiertas.filter(o => o.tipo === 'mesa'), deliv = abiertas.filter(o => o.tipo !== 'mesa');
  const enCurso = sum(abiertas, o => orderCalc(o).total);
  const kds = DB.list('kds').filter(k => k.estado === 'pendiente');
  const demora = kds.length ? Math.max(...kds.map(k => mins(k.t))) : 0;
  const bajos = DB.list('insumos').filter(i => i.controlar && i.min != null && (i.stock || 0) <= i.min);
  const res = DB.list('reservas').filter(r => r.fecha === hoy && ['pendiente', 'confirmada'].includes(r.estado)).sort((a, b) => a.hora.localeCompare(b.hora));
  const turno = DB.list('fichajes').filter(f => !f.out);
  const caja = openCash();
  const inbox = DB.list('inbox').filter(i => i.estado === 'nuevo');
  const top = {}; cerr(hoy).forEach(o => o.items.forEach(i => top[i.n] = (top[i.n] || 0) + i.q));
  const anul = os.filter(o => o.estado === 'anulada' && o.items.length && dayKey(o.creado) === hoy);
  const horas = Array(24).fill(0); cerr(hoy).forEach(o => horas[new Date(o.creado).getHours()] += orderCalc(o).total); const mxH = Math.max(1, ...horas);
  const diff = tAyer ? Math.round((tHoy - tAyer) / tAyer * 100) : null;
  const saludo = new Date().getHours() < 12 ? 'Buen día' : new Date().getHours() < 20 ? 'Buenas tardes' : 'Buenas noches';
  el.innerHTML = `<div class="page"><div class="bar"><div><h2>${saludo}, ${esc(ME.name)}</h2><p class="muted">${new Date().toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' })} · ${caja ? 'caja abierta desde ' + hhmm(caja.abierta) : 'caja cerrada'}</p></div></div>
    ${inbox.length ? `<a class="card alert" href="#delivery"><b>${inbox.length} pedido${inbox.length > 1 ? 's' : ''} online</b> esperando que los aceptes →</a>` : ''}
    <div class="kpis"><div class="kpi"><small>Vendido hoy</small><b>${money(tHoy)}</b>${diff != null ? `<span class="${diff >= 0 ? 'ok' : 'bad'}">${diff >= 0 ? '+' : '−'}${Math.abs(diff)}% vs ayer</span>` : ''}</div>
      <div class="kpi"><small>Ventas cerradas</small><b>${cerr(hoy).length}</b><span class="muted">ticket ${money(cerr(hoy).length ? tHoy / cerr(hoy).length : 0)}</span></div>
      <div class="kpi"><small>En curso ahora</small><b>${money(enCurso)}</b><span class="muted">${mesas.length} mesa${mesas.length === 1 ? "" : "s"} · ${deliv.length} pedido${deliv.length === 1 ? "" : "s"}</span></div>
      ${kdsOn() ? `<div class="kpi"><small>En cocina</small><b>${kds.length}</b><span class="${demora > 20 ? 'bad' : 'muted'}">${kds.length ? 'la más vieja: ' + demora + ' min' : 'sin comandas pendientes'}</span></div>` : `<div class="kpi"><small>Mesas abiertas</small><b>${mesas.length}</b><span class="muted">de ${allTables().length}</span></div>`}</div>
    <div class="two"><div class="card"><h3>Ventas por hora (hoy)</h3><div class="vbars sm">${horas.map((v, h) => `<div title="${h}h ${money(v)}"><i style="height:${v / mxH * 100}%"></i><small>${h}</small></div>`).slice(10).join('')}</div>
        <h3>Lo más vendido hoy</h3>${Object.entries(top).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([n, q]) => `<div class="row"><span>${esc(n)}</span><b>${q}</b></div>`).join('') || '<p class="muted">Todavía nada.</p>'}</div>
      <div><div class="card"><h3>Reservas de hoy</h3>${res.map(r => `<div class="row"><span><b>${esc(r.hora)}</b> ${esc(r.nombre)}</span><span class="muted">${r.pax} p${r.mesa ? ' · mesa ' + esc(r.mesa) : ''}</span></div>`).join('') || '<p class="muted">Sin reservas.</p>'}</div>
        <div class="card"><h3>En turno</h3>${turno.map(f => `<div class="row"><span>${esc(DB.get('users', f.user)?.name || f.name)}</span><span class="muted">desde ${hhmm(f.in)}</span></div>`).join('') || '<p class="muted">Nadie fichó entrada.</p>'}</div>
        <div class="card"><h3>Alertas</h3>${bajos.map(i => `<div class="row"><span>${esc(i.name)}</span><span class="bad">${num(i.stock)} ${esc(i.unit)}</span></div>`).join('')}${anul.map(o => `<div class="row"><span>× Anulado ${esc(orderLabel(o))}</span><span class="muted">${esc(o.motivo || '')}</span></div>`).join('')}${!bajos.length && !anul.length ? '<p class="muted">Todo en orden.</p>' : ''}</div></div></div></div>`;
};
