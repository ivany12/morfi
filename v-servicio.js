/* Morfi · servicio: salón, pedidos, pedido/mesa, cobro, cocina */
'use strict';

/* ───────── salón: el local en realidad aumentada (vista isométrica) + lista ───────── */
let zonaSel = 0, planEdit = false, moving = null, salonVista = null, arRot = null;
const shade = (hex, f) => '#' + [1, 3, 5].map(i => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * f))).toString(16).padStart(2, '0')).join('');
// Dibuja el piso de la zona en isométrico, con mesas y sillas en su lugar real y una etiqueta flotante anclada a cada mesa.
function arScene(z, tables, info, rot, accent) {
  const U = 64, TH = .5, SL = .07, C = .93, S = .45, M = .55, T = .2, RX = Math.SQRT2 * C, RY = Math.SQRT2 * S;
  const cols = Math.max(1, z.cols || 0, ...tables.map(t => t.c + 1)), rows = Math.max(1, z.rows || 0, ...tables.map(t => t.r + 1));
  const [W, H] = rot % 2 ? [rows, cols] : [cols, rows];
  const rp = (x, y) => rot === 1 ? [rows - y, x] : rot === 2 ? [cols - x, rows - y] : rot === 3 ? [y, cols - x] : [x, y];
  const P = (x, y, zz = 0) => [(x - y) * C * U, (x + y) * S * U - zz * U];
  const pt = (x, y, zz) => P(x, y, zz).map(v => v.toFixed(1)).join(',');
  const PAL = { free: ['#ecece7', '#bdbdb5', '#96968f'], busy: [accent, shade(accent, .8), shade(accent, .62)], bill: ['#ff8a1f', '#cf6f19', '#a05413'], res: ['#a9bad2', '#8497b2', '#667892'] };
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
    if (it.I.st === 'bill' || (it.I.st === 'busy' && it.I.m > 45)) { const [px, py] = P(it.cx, it.cy, 0); floor += `<ellipse class="ar-pulse" cx="${px}" cy="${py}" rx="${(it.half + .55) * RX * U}" ry="${(it.half + .55) * RY * U}" fill="none" stroke="${it.I.st === 'bill' ? '#ff8a1f' : '#ff4d3d'}" stroke-width="2.5"/>`; }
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
    const lc = { free: '#8a8a82', busy: accent, bill: '#ff8a1f', res: '#a9bad2' }[I.st];
    leaders += `<line x1="${tx.toFixed(1)}" y1="${ty.toFixed(1)}" x2="${ax.toFixed(1)}" y2="${ay.toFixed(1)}" stroke="${lc}" stroke-width="1.4"/><circle cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="3" fill="${lc}"/>`;
    const late = I.st === 'busy' && I.m > 45;
    const inner = I.st === 'busy' || I.st === 'bill' ? `<span class="i"><b>${money(I.c.total)}</b><em>${I.st === 'bill' ? 'CUENTA · ' : ''}${I.m} min${I.o.pax ? ' · ' + I.o.pax + 'p' : ''}</em></span>` : I.st === 'res' ? `<span class="i"><b>${esc(I.r.hora)}</b><em>${esc(I.r.nombre)}</em></span>` : '';
    labels += `<button class="ar-lbl ${I.st}${late ? ' late' : ''}" data-m="${esc(it.t.n)}" style="left:${((ax - vx) / vw * 100).toFixed(3)}%;top:${((ay - vy) / vh * 100).toFixed(3)}%;z-index:${10 + idx}" aria-label="Mesa ${esc(it.t.n)}"><span class="n">${esc(it.t.n)}</span>${inner}</button>`;
  });
  return { vw, vh, svg: `<svg viewBox="${vx.toFixed(1)} ${vy.toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Plano del local">${floor}${body}${leaders}</svg>`, labels };
}

VIEWFN.salon = el => {
  const s = settings();
  const zonas = s.zonas.length ? s.zonas : [{ name: 'Salón', tables: [] }];
  if (zonaSel >= zonas.length) zonaSel = 0;
  const abiertas = DB.list('orders').filter(o => o.estado === 'abierta' && o.tipo === 'mesa');
  const hoy = dayKey(Date.now());
  const resHoy = DB.list('reservas').filter(r => r.fecha === hoy && ['pendiente', 'confirmada'].includes(r.estado));
  const tot = sum(abiertas, o => orderCalc(o).total);
  const z = zonas[zonaSel];
  const tables = zonaTables(z, zonaSel, zonas);
  let vista = salonVista || local.get('salonVista') || (innerWidth < 600 ? 'lista' : 'plano');
  if (vista !== 'lista') vista = 'plano';
  if (arRot == null) arRot = +local.get('arRot') || 0;
  const info = t => {
    const o = abiertas.find(x => x.mesa === t.n);
    if (o) return { st: o.cuenta ? 'bill' : 'busy', o, c: orderCalc(o), m: mins(o.creado) };
    const r = resHoy.find(x => x.mesa === t.n);
    return r ? { st: 'res', r } : { st: 'free' };
  };
  const busyIn = zz => zonaTables(zz, zonas.indexOf(zz), zonas).filter(t => abiertas.some(o => o.mesa === t.n)).length;
  let main = '';
  if (planEdit) {
    const cols = Math.max(1, z.cols || 0, ...tables.map(t => t.c + 1)) + 1, rows = Math.max(1, z.rows || 0, ...tables.map(t => t.r + 1)) + 1;
    const cell = t => `<button class="mesa ${t.shape === 'rd' ? 'rd' : ''} ${t.size === 's' ? 'sm' : ''} ${moving === t.n ? 'moving' : ''}" data-m="${esc(t.n)}" style="grid-row:${t.r + 1};grid-column:${t.c + 1}"><b>${esc(t.n)}</b></button>`;
    const empties = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (!tables.some(t => t.r === r && t.c === c)) empties.push(`<button class="slot" data-r="${r}" data-c="${c}" style="grid-row:${r + 1};grid-column:${c + 1}">${moving ? 'mover acá' : '+'}</button>`);
    main = `<div class="plano edit" style="--c:${cols};--r:${rows}">${tables.map(cell).join('')}${empties.join('')}</div>`;
  } else if (vista === 'plano') {
    if (!tables.length) main = empty('Esta zona no tiene mesas', can('stock') ? 'Tocá “Editar plano” para armarla.' : '');
    else {
      const sc = arScene(z, tables, info, arRot, s.color || '#f1bb00');
      main = `<div class="ar"><div class="ar-hud"><b>${esc(z.name)}</b><span>${tables.length} mesas · ${busyIn(z)} ocupadas</span></div><div class="ar-tools"><button id="rot">Girar vista</button></div>
        <div class="ar-wrap" style="aspect-ratio:${sc.vw.toFixed(1)}/${sc.vh.toFixed(1)};width:min(100%,calc((100vh - 232px) * ${(sc.vw / sc.vh).toFixed(4)}))">${sc.svg}${sc.labels}</div></div>
        <div class="legend"><span><i class="lg free"></i>Libre</span><span><i class="lg busy"></i>Ocupada</span><span><i class="lg bill"></i>Pidió la cuenta</span><span><i class="lg res"></i>Reservada</span><span>Aro rojo: más de 45 min</span></div>`;
    }
  } else {
    const lst = zonas.flatMap((zz, zi) => zonaTables(zz, zi, zonas).map(t => ({ t, zn: zz.name, I: info(t) })))
      .sort((a, b) => (a.I.st === 'free') - (b.I.st === 'free') || String(a.t.n).localeCompare(String(b.t.n), 'es', { numeric: true }));
    const EST = { free: 'Libre', busy: 'Ocupada', bill: 'Pidió la cuenta', res: 'Reservada' };
    main = `<div class="tbl-wrap"><table class="tbl click vlist"><tr><th>Mesa</th><th>Zona</th><th>Estado</th><th class="hide-m">Mozo</th><th class="r hide-m">Pers.</th><th class="r">Tiempo</th><th class="r">Total</th></tr>
      ${lst.map(({ t, zn, I }) => `<tr data-m="${esc(t.n)}" class="${I.st === 'free' ? 'anul' : ''}"><td class="n">${esc(t.n)}</td><td>${esc(zn)}</td><td>${I.st === 'bill' ? '<span class="pill warn">Cuenta</span>' : I.st === 'busy' ? '<span class="pill ok">Ocupada</span>' : I.st === 'res' ? '<span class="pill">Reservada ' + esc(I.r.hora) + '</span>' : 'Libre'}</td><td class="hide-m">${esc(I.o?.mozo || '')}</td><td class="r hide-m">${I.o?.pax || ''}</td><td class="r">${I.o ? I.m + ' min' : ''}</td><td class="r">${I.o ? '<b>' + money(I.c.total) + '</b>' : ''}</td></tr>`).join('')}</table></div>`;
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
  $$('[data-m]', el).forEach(b => b.onclick = () => {
    const m = b.dataset.m;
    const o = abiertas.find(x => x.mesa === m);
    if (o) return go('orden', o.id);
    const r = resHoy.find(x => x.mesa === m);
    ask('Abrir mesa ' + m, [{ name: 'pax', label: 'Personas', type: 'number', inputmode: 'numeric', value: r?.pax || 2 }, { name: 'nombre', label: 'Nombre (opcional)', value: r?.nombre || '' }], v => {
      const n = newOrder({ tipo: 'mesa', canal: 'Salón', mesa: m, pax: +v.pax || 0, mozo: ME.name, cliente: v.nombre ? { nombre: v.nombre, tel: r?.tel || '' } : null });
      if (r) DB.put('reservas', { ...r, estado: 'sentada' });
      go('orden', n.id);
    }, 'Abrir');
  });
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
VIEWFN.pedidos = el => {
  const s = settings();
  const hoy = dayKey(Date.now());
  const os = DB.list('orders').filter(o => o.tipo !== 'mesa' && o.estado !== 'anulada' && (o.estado === 'abierta' || (o.etapa !== 'entregado' && dayKey(o.creado) === hoy))).sort((a, b) => a.creado - b.creado);
  const inbox = DB.list('inbox').filter(i => i.estado === 'nuevo').sort((a, b) => a.t - b.t);
  el.innerHTML = `<div class="page"><div class="bar"><div><h2>Pedidos</h2><p class="muted">${os.length} activos</p></div><div class="quick">${s.canales.map(c => `<button class="btn" data-c="${esc(c)}">+ ${esc(c)}</button>`).join('')}</div></div>
    ${inbox.length ? `<section class="inbox"><h3>Pedidos online por aceptar</h3>${inbox.map(i => `<div class="card in">
      <div class="row"><b>${esc(i.cliente?.nombre || '')} · ${i.tipo === 'delivery' ? 'Delivery' : i.tipo === 'mesa' ? 'Mesa ' + esc(i.mesa) : 'Retira'}</b><span class="muted">${hhmm(i.t)} · ${mins(i.t)} min</span></div>
      <div class="muted">${esc(i.cliente?.tel || '')} ${esc(i.cliente?.dir || '')}</div>
      <div>${i.items.map(it => `${it.q}× ${esc(it.n)}${(it.mods || []).length ? ' (' + modLines(it.mods).map(l => esc(modQ(l))).join(', ') + ')' : ''}${it.nota ? ' «' + esc(it.nota) + '»' : ''}`).join('<br>')}</div>
      ${i.nota ? `<div class="nota">» ${esc(i.nota)}</div>` : ''}
      <div class="row"><b>${money(i.total)}</b><span class="muted">${esc(i.pago || '')}</span><div class="quick"><button class="btn ghost sm" data-rej="${i.id}">Rechazar</button><button class="btn pri sm" data-acc="${i.id}">Aceptar</button></div></div></div>`).join('')}</section>` : ''}
    <div class="cols">${Object.keys(FLOWN).map(st => {
    const l = os.filter(o => (o.etapa || 'nuevo') === st);
    return `<section class="col"><h3>${FLOWN[st]} <span>${l.length}</span></h3>${l.map(o => {
      const c = orderCalc(o);
      const next = st === 'nuevo' ? 'A preparar →' : st === 'cocina' ? 'Listo →' : st === 'listo' ? (o.cliente?.dir ? 'Despachar →' : 'Entregado') : 'Entregado';
      return `<div class="card ord" data-o="${o.id}"><div class="row"><b>#${o.num} ${esc(o.canal)}</b><span class="t ${mins(o.creado) > 40 ? 'late' : ''}">${mins(o.creado)} min</span></div>
        <div>${esc(o.cliente?.nombre || '')}${o.ref ? ' · app #' + esc(o.ref) : ''}</div>${o.cliente?.dir ? `<div class="muted">${esc(o.cliente.dir)}</div>` : ''}
        ${o.repartidor ? `<div class="muted">Repartidor: ${esc(o.repartidor)}${o.entregaT ? ' · entregó' : ''}</div>` : ''}${o.linkEnviado ? '<div class="muted">link de seguimiento enviado</div>' : ''}
        <div class="row"><span class="muted">${sum(o.items, i => i.q)} ítems · ${money(c.total)}</span>${o.items.length ? (c.resta <= 0 ? '<span class="pill ok">pagado</span>' : '<span class="pill warn">a cobrar</span>') : ''}</div>
        <div class="act">${o.cliente?.dir && o.cliente?.tel ? `<button class="btn sm" data-trk="${o.id}">${o.track ? 'Reenviar link' : 'Enviar link'}</button>` : ''}<button class="btn sm ${st === 'camino' || next.includes('✓') ? 'pri' : ''}" data-next="${o.id}">${next}</button></div></div>`;
    }).join('') || '<p class="muted pad">—</p>'}</section>`;
  }).join('')}</div></div>`;
  $$('[data-c]', el).forEach(b => b.onclick = () => {
    const canal = b.dataset.c;
    const app = /pedidosya|rappi|uber|didi/i.test(canal);
    const mostr = canal === 'Mostrador';
    const fs = app ? [{ name: 'ref', label: 'N° de pedido en la app', inputmode: 'numeric' }, { name: 'nombre', label: 'Nombre del cliente' }]
      : mostr ? [{ name: 'nombre', label: 'Nombre (para llamarlo)' }] : clienteFields();
    if (!app && !mostr && s.envios.length) fs.push({ name: 'envio', label: 'Envío', type: 'select', options: [['', 'Sin envío / retira']].concat(s.envios.map((e, i) => [i, `${e.zona} · ${money(e.precio)}`])) });
    ask('Nuevo pedido · ' + canal, fs, v => {
      const cli = app || mostr ? (v.nombre ? { nombre: v.nombre } : null) : upsertCliente(v);
      const env = v.envio !== undefined && v.envio !== '' ? s.envios[+v.envio] : null;
      const n = newOrder({ tipo: app || v.dir ? 'delivery' : 'mostrador', canal, etapa: 'nuevo', cliente: cli, ref: v.ref || '', envio: env ? env.precio : 0, zona: env ? env.zona : '' });
      go('orden', n.id);
    }, 'Crear');
    const m = $('.modal'); m && bindClienteLookup(m);
  });
  $$('.ord', el).forEach(c => c.onclick = e => { if (!e.target.closest('[data-next],[data-trk]')) go('orden', c.dataset.o); });
  $$('[data-next]', el).forEach(b => b.onclick = () => advance(DB.get('orders', b.dataset.next)));
  $$('[data-trk]', el).forEach(b => b.onclick = () => sendTrack(b.dataset.trk));
  $$('[data-acc]', el).forEach(b => b.onclick = () => acceptOnline(DB.get('inbox', b.dataset.acc)));
  $$('[data-rej]', el).forEach(b => b.onclick = () => ask('Rechazar pedido online', [{ name: 'motivo', label: 'Motivo (lo ve el cliente)', value: 'No podemos tomarlo ahora' }], v => DB.put('inbox', { ...DB.get('inbox', b.dataset.rej), estado: 'rechazado', motivo: v.motivo }), 'Rechazar'));
};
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
let catSel = null, mobTab = 'carta', lastOrder = null, ordQ = '', ordFlash = null;
const refocusQ = () => { if (matchMedia('(pointer:fine)').matches) setTimeout(() => { const q = document.getElementById('q'); q && !document.querySelector('.modal-bg') && q.focus(); }, 30); };
VIEWFN.orden = el => {
  const o = DB.get('orders', route.id);
  if (!o) { el.innerHTML = empty('Este pedido ya no existe'); return; }
  const s = settings();
  const cats = DB.list('cats').sort((a, b) => a.pos - b.pos);
  const prods = DB.list('prods').filter(p => p.active !== false && p.sellAlone !== false).sort((a, b) => a.pos - b.pos);
  if (lastOrder !== o.id) { lastOrder = o.id; catSel = null; mobTab = 'carta'; ordQ = ''; }
  const fav = prods.filter(p => p.fav);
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
  el.innerHTML = `<div class="order ${mobTab === 'ticket' ? 'show-ticket' : ''}">
    <section class="carta">
      <div class="bar tight"><button class="btn ghost sm" id="back">← Volver</button><h2>${esc(orderLabel(o))}</h2></div>
      ${closed ? empty('Pedido ' + o.estado, o.estado === 'cerrada' ? 'Cobrado ' + fecha(o.cerrado) + ' ' + hhmm(o.cerrado) + (o.cobro ? ' por ' + o.cobro : '') : o.motivo || '') : `
      <div class="psb">${icon('M21 21l-4.35-4.35M11 19a8 8 0 100-16 8 8 0 000 16z', 20)}<input class="search" id="q" data-live placeholder="Buscar producto…" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" aria-label="Buscar producto"><button class="sclr" id="qx" type="button" aria-label="Borrar búsqueda" hidden>×</button></div>
      <div class="ctabs" id="ctabs">${fav.length ? `<button class="ctab ${catSel === 'fav' ? 'on' : ''}" data-cat="fav">★ Favoritos</button>` : ''}${cats.filter(ct => prods.some(p => p.cat === ct.id)).map(ct => `<button class="ctab ${ct.id === catSel ? 'on' : ''}" data-cat="${ct.id}">${esc(ct.name)}</button>`).join('')}</div>
      <div class="plist" id="prods" role="listbox"></div>`}
    </section>
    <section class="ticket">
      <div class="tk-head"><b>${esc(orderLabel(o))}</b><span class="muted">${o.pax ? o.pax + ' pers · ' : ''}abierto ${hhmm(o.creado)} · ${esc(o.mozo || o.por)}</span>
        ${o.cliente && (o.cliente.tel || o.cliente.dir) ? `<span class="muted">${esc(o.cliente.tel || '')} ${o.cliente.dir ? '· ' + esc(o.cliente.dir) : ''}</span>` : ''}
        ${o.cliente?.id && saldoCliente(o.cliente.id) > 0 ? `<span class="pill warn">Debe ${money(saldoCliente(o.cliente.id))}</span>` : ''}
        ${o.pagoPref ? `<span class="pill">Paga con: ${esc(o.pagoPref)}</span>` : ''}${o.nota ? `<span class="nota">» ${esc(o.nota)}</span>` : ''}</div>
      <div class="items">${o.items.map((it, i) => `<div class="it ${it.sent ? 'sent' : ''} ${it.id === ordFlash ? 'flash' : ''}">
        <div class="qty">${closed ? `<b>${it.q}</b>` : `<button data-q="${i}" data-d="-1" aria-label="menos">−</button><b>${it.q}</b><button data-q="${i}" data-d="1" aria-label="más">+</button>`}</div>
        <div class="it-n" data-edit="${i}">${esc(it.n)}${modLines(it.mods).map(l => `<small class="mm">${esc(modQ(l))}${l.p ? ` <i>${money(l.p * l.q)}</i>` : ''}</small>`).join('')}${it.nota ? `<small class="nota">» ${esc(it.nota)}</small>` : ''}${closed || it.sent ? '' : '<span class="xbtn">＋ extra</span>'}</div>
        <div class="it-p">${money(itemTotal(it))}${it.sent ? '<small>enviado</small>' : ''}</div></div>`).join('') || empty('Sin productos', 'Buscá un producto arriba o tocalo en la lista')}</div>
      <div class="tot">
        ${c.desc || o.envio || o.propina ? `<div class="row"><span>Subtotal</span><span>${money(c.sub)}</span></div>` : ''}
        ${c.desc ? `<div class="row"><span>Descuento ${o.desc.tipo === '%' ? o.desc.v + '%' : ''}</span><span>−${money(c.desc)}</span></div>` : ''}
        ${o.envio ? `<div class="row"><span>Envío ${esc(o.zona || '')}</span><span>${money(o.envio)}</span></div>` : ''}
        ${o.propina ? `<div class="row"><span>Propina</span><span>${money(o.propina)}</span></div>` : ''}
        ${c.pagado ? `<div class="row ok"><span>Pagado (${(o.pagos || []).map(p => esc(p.medio)).join(', ')})</span><span>${money(c.pagado)}</span></div>` : ''}
        <div class="row big"><span>${c.pagado && c.resta > 0 ? 'Falta' : 'Total'}</span><span>${money(c.pagado && c.resta > 0 ? c.resta : c.total)}</span></div></div>
      ${closed ? `<div class="acts"><button class="btn" id="print">Reimprimir ticket</button>${can('anular') && o.estado === 'cerrada' ? '<button class="btn ghost" id="reopen">Reabrir</button>' : ''}</div>` : `
      <div class="acts">
        <button class="btn pri wide" id="send" ${pend ? '' : 'disabled'}>Enviar a cocina${pend ? ` (${pend})` : ''}</button>
        <button class="btn" id="cuenta">Precuenta</button>
        <button class="btn" id="desc" ${can('desc') ? '' : 'disabled'}>Descuento</button>
        ${can('cobrar') ? `<button class="btn ok wide" id="cobrar" ${o.items.length ? '' : 'disabled'}>Cobrar ${money(c.resta)}</button>` : ''}
        ${o.tipo === 'mesa' ? '<button class="btn ghost" id="mover">Mover / juntar</button>' : '<button class="btn ghost" id="cli">Cliente</button>'}
        <button class="btn ghost" id="nota">Nota</button>
        <button class="btn ghost danger-t wide" id="anular">${o.items.length ? 'Anular pedido' : 'Borrar'}</button>
      </div>`}
    </section>
    <button class="mob-toggle" id="mobt">${mobTab === 'carta' ? `Ver pedido · ${sum(o.items, i => i.q)} · ${money(c.total)}` : '← Volver a la carta'}</button>
  </div>`;

  $('#back').onclick = () => go(o.tipo === 'mesa' ? 'salon' : 'pedidos');
  $('#mobt').onclick = () => { mobTab = mobTab === 'carta' ? 'ticket' : 'carta'; render(); };
  const save = patch => DB.put('orders', { ...DB.get('orders', o.id), ...patch });

  if (closed) {
    $('#print').onclick = () => queuePrint(ticketHTML(o), 'ticket');
    $('#reopen') && ($('#reopen').onclick = () => confirmBox('¿Reabrir? Se borran los pagos registrados (el stock ya descontado no se devuelve).', () => save({ estado: 'abierta', pagos: [], cerrado: null, cajaId: null })));
    return;
  }
  const grid = $('#prods'), q = $('#q'), qx = $('#qx');
  let list = [], hi = -1;
  const rowHtml = (p, i, srch) => { const pr = promoFor(p), out = sinStock(p); return `<button type="button" class="prod ${out ? 'out' : ''} ${i === hi ? 'hi' : ''}" data-p="${p.id}" role="option">${p.img ? `<img src="${esc(p.img)}" alt="" loading="lazy">` : ''}<span class="pn"><b>${esc(p.name)}</b>${srch && cname.get(p.cat) ? `<small>${esc(cname.get(p.cat))}</small>` : ''}</span><span class="pp">${out ? '<em>sin stock</em>' : ''}${pr ? `<i class="promo">−${pr.pct}%</i>` : ''}${money(p.price)}</span></button>`; };
  const drawProds = () => {
    const t = q.value.trim(), srch = !!sk(t);
    list = srch ? search(t) : catSel === 'fav' ? fav : prods.filter(p => p.cat === catSel);
    if (hi >= list.length) hi = list.length - 1;
    grid.className = 'plist' + (srch ? ' q' : '');
    $('#ctabs', el).classList.toggle('dim', srch);
    qx.hidden = !t;
    grid.innerHTML = list.map((p, i) => rowHtml(p, i, srch)).join('') || `<p class="muted pnone">${srch ? `No hay «${esc(t)}» en la carta` : 'Sin productos en esta categoría'}</p>`;
    $$('.prod', grid).forEach(b => b.onclick = () => pick(DB.get('prods', b.dataset.p)));
  };
  const paintHi = () => $$('.prod', grid).forEach((b, i) => { b.classList.toggle('hi', i === hi); i === hi && b.scrollIntoView({ block: 'nearest' }); });
  const pick = p => { if (!p) return; ordQ = ''; q.value = ''; hi = -1; addProduct(p); };
  q.value = ordQ; if (ordQ) hi = 0;
  q.oninput = () => { ordQ = q.value; hi = sk(q.value) ? 0 : -1; drawProds(); };
  q.onkeydown = e => {
    const n = list.length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!n) return; const d = e.key === 'ArrowDown' ? 1 : -1; hi = hi < 0 ? (d > 0 ? 0 : n - 1) : (hi + d + n) % n; paintHi(); }
    else if (e.key === 'Enter') { e.preventDefault(); const p = list[hi >= 0 ? hi : sk(q.value) ? 0 : -1]; p ? pick(p) : (q.value.trim() && toast('No hay «' + q.value.trim() + '» en la carta', 1)); }
    else if (e.key === 'Escape' && q.value) { e.preventDefault(); q.value = ''; ordQ = ''; hi = -1; drawProds(); }
  };
  qx.onclick = () => { q.value = ''; ordQ = ''; hi = -1; drawProds(); q.focus(); };
  $$('[data-cat]', el).forEach(b => b.onclick = () => { catSel = b.dataset.cat; q.value = ''; ordQ = ''; hi = -1; $$('[data-cat]', el).forEach(x => x.classList.toggle('on', x === b)); drawProds(); });
  drawProds();
  if (!document.querySelector('.modal-bg') && (hadFocus || matchMedia('(pointer:fine)').matches)) { q.focus(); try { q.setSelectionRange(q.value.length, q.value.length); } catch { } }

  const addProduct = p => {
    const groups = (p.mods || []).map(id => DB.get('mods', id)).filter(Boolean);
    const push = (mods, nota, qty = 1, price) => {
      const cur = DB.get('orders', o.id);
      const pr = price ?? p.price;
      const promo = price == null ? promoFor(p) : null;
      if (promo) mods = mods.concat({ g: 'promo', n: promo.nombre + ' −' + promo.pct + '%', p: -Math.round((pr + sum(mods, m => m.p)) * promo.pct / 100) });
      let it = cur.items.find(i => !i.sent && i.pid === p.id && i.p === pr && JSON.stringify(i.mods) === JSON.stringify(mods) && (i.nota || '') === (nota || ''));
      if (it) it.q += qty; else cur.items.push(it = { id: uid(), pid: p.id, n: p.name, p: pr, q: qty, mods, nota: nota || '', station: p.station || settings().estaciones[0], by: ME.name });
      ordFlash = it.id;
      DB.put('orders', cur);
      toast('+ ' + p.name + (promo ? ' · ' + promo.nombre : ''));
    };
    if (p.libre) return ask(p.name, [{ name: 'n', label: 'Descripción', value: '' }, { name: 'p', label: 'Precio', type: 'number', inputmode: 'numeric' }], v => { if (!+v.p) return false; push([], v.n, 1, +v.p); }, 'Agregar');
    // como en Fudo: se suma al toque. Solo se pregunta lo obligatorio (ej: "elegí 2 cervezas"); los extras se agregan después, tocando el renglón.
    const oblig = groups.filter(g => g.min > 0);
    if (!oblig.length) return push([], '');
    itemOptions(p, oblig, [], '', push, null, true);
  };

  $$('[data-q]', el).forEach(b => b.onclick = () => {
    const cur = DB.get('orders', o.id), it = cur.items[+b.dataset.q], d = +b.dataset.d;
    if (it.sent && d < 0 && !can('anular')) return toast('Ya se envió: pedile al encargado', 1);
    const apply = motivo => { it.q += d; if (motivo) (cur.bajas = cur.bajas || []).push({ n: it.n, q: 1, motivo, por: ME.name, t: Date.now() }); if (it.q <= 0) cur.items.splice(+b.dataset.q, 1); DB.put('orders', cur); };
    if (it.sent && d < 0) ask(`Sacar 1 ${it.n}`, [{ name: 'm', label: 'Motivo', value: 'Error de carga' }], v => apply(v.m || 'Sin motivo'), 'Sacar'); else apply();
  });
  $$('[data-edit]', el).forEach(d => d.onclick = () => {
    const cur = DB.get('orders', o.id), it = cur.items[+d.dataset.edit];
    if (it.sent) return toast('Ya se envió a cocina');
    const p = DB.get('prods', it.pid) || { name: it.n, price: it.p, mods: [] };
    const groups = (p.mods || []).map(id => DB.get('mods', id)).filter(Boolean);
    const idx = +d.dataset.edit;
    itemOptions(p, groups, it.mods || [], it.nota, (mods, nota) => { it.mods = mods; it.nota = nota; DB.put('orders', cur); }, () => { cur.items.splice(idx, 1); DB.put('orders', cur); });
  });
  $('#send').onclick = () => sendKitchen(DB.get('orders', o.id));
  $('#cuenta').onclick = () => { const cur = DB.get('orders', o.id); save({ cuenta: true }); queuePrint(ticketHTML(cur, 'PRECUENTA'), 'ticket'); };
  $('#desc').onclick = () => {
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
  $('#nota').onclick = () => ask('Nota del pedido', [{ name: 'nota', label: 'Nota para cocina', value: o.nota || '' }], v => save({ nota: v.nota }));
  $('#cli') && ($('#cli').onclick = () => {
    const s2 = settings();
    ask('Datos del cliente', clienteFields(o.cliente || {}).concat(s2.envios.length ? [{ name: 'envio', label: 'Envío', type: 'select', value: s2.envios.findIndex(e => e.zona === o.zona), options: [['-1', 'Sin envío / retira']].concat(s2.envios.map((e, i) => [i, `${e.zona} · ${money(e.precio)}`])) }] : []), v => {
      const env = v.envio != null && +v.envio >= 0 ? s2.envios[+v.envio] : null;
      save({ cliente: upsertCliente(v), envio: env ? env.precio : 0, zona: env?.zona || '', tipo: v.dir || o.tipo === 'delivery' && o.ref ? 'delivery' : o.tipo });
    });
    bindClienteLookup($('.modal'));
  });
  $('#mover') && ($('#mover').onclick = () => ask('Mover a otra mesa', [{ name: 'mesa', label: 'Mesa destino' }], v => {
    const m = v.mesa.trim().toUpperCase(); if (!m) return false;
    const busy = DB.list('orders').find(x => x.estado === 'abierta' && x.tipo === 'mesa' && x.mesa === m && x.id !== o.id);
    if (busy) confirmBox(`La mesa ${m} está ocupada. ¿Juntar las dos cuentas?`, () => {
      const cur = DB.get('orders', o.id); DB.put('orders', { ...busy, items: busy.items.concat(cur.items), pagos: (busy.pagos || []).concat(cur.pagos || []), pax: (busy.pax || 0) + (cur.pax || 0) });
      DB.put('orders', { ...cur, estado: 'anulada', motivo: 'Unida a mesa ' + m, items: [], pagos: [] }); go('orden', busy.id);
    }, 'Juntar');
    else save({ mesa: m });
  }, 'Mover'));
  $('#anular').onclick = () => {
    const cur = DB.get('orders', o.id);
    if (!cur.items.length) { DB.del('orders', o.id); return go(o.tipo === 'mesa' ? 'salon' : 'pedidos'); }
    if (!can('anular')) return toast('Solo el encargado puede anular', 1);
    ask('Anular ' + orderLabel(cur), [{ name: 'motivo', label: 'Motivo', ph: 'Ej: se fueron, error de carga' }], v => {
      DB.put('orders', { ...cur, estado: 'anulada', motivo: v.motivo || 'Sin motivo', anuladaPor: ME.name, cerrado: Date.now() });
      DB.list('kds').filter(k => k.orderId === cur.id && k.estado === 'pendiente').forEach(k => DB.put('kds', { ...k, estado: 'anulado' }));
      syncInbox(cur, 'rechazado');
      go(o.tipo === 'mesa' ? 'salon' : 'pedidos');
    }, 'Anular');
  };
  $('#cobrar') && ($('#cobrar').onclick = () => cobrar(o.id));
  if (ordFlash) { const f = $('.it.flash', el); f && f.scrollIntoView({ block: 'nearest' }); ordFlash = null; }
};

// Selector de opciones de un producto. Cada opción se puede elegir varias veces (ej: Happy hour = 2 cervezas, pueden ser iguales).
// quick: al agregar, si lo único que falta es una elección simple (ej: carne o pollo) se agrega con un solo toque.
function itemOptions(p, groups, sel, nota, done, onDel, quick) {
  const K = (g, n) => g.id + '\u0001' + n;
  const cnt = new Map();
  const known = m => groups.some(g => g.id === m.g && g.opts.some(o => o.n === m.n));
  sel.filter(known).forEach(m => { const g = groups.find(x => x.id === m.g); cnt.set(K(g, m.n), (cnt.get(K(g, m.n)) || 0) + 1); });
  const keep = sel.filter(m => !known(m)); // descuentos de promo u opciones de grupos que ya no existen: no se pierden al editar
  const gmax = g => g.max > 0 ? g.max : 99, radio = g => gmax(g) === 1;
  const gtot = g => sum(g.opts, o => cnt.get(K(g, o.n)) || 0);
  const omax = (g, o) => o.max > 0 ? Math.min(o.max, gmax(g)) : gmax(g);
  const falta = () => groups.find(g => gtot(g) < (g.min || 0));
  const single = !!quick && groups.length === 1 && radio(groups[0]) && groups[0].min > 0;
  const chip = g => {
    const t = gtot(g), mn = g.min || 0, mx = gmax(g), cap = g.max > 0 ? mx : 0;
    if (mn && t < mn) return ['bad', 'Obligatorio · ' + (radio(g) ? 'elegí una' : mn === mx ? 'elegí ' + mn : cap ? `elegí de ${mn} a ${mx}` : `elegí al menos ${mn}`) + (radio(g) ? '' : cap ? ` (${t}/${mx})` : ` (${t})`)];
    if (mn) return ['ok', radio(g) ? '✓' : cap ? `✓ ${t} de ${mx}` : `✓ ${t}`];
    return ['', radio(g) ? 'Opcional' : t ? (cap ? `${t} de ${mx}` : `${t} elegidas`) : cap ? `Opcional · hasta ${mx}` : 'Opcional'];
  };
  let qty = 1;
  modal(`<h3>${esc(p.name)} <span class="muted">${money(p.price)}</span></h3>${p.desc ? `<p class="muted">${esc(p.desc)}</p>` : ''}
    ${groups.map(g => `<div class="grp" data-g="${g.id}"><h4><span>${esc(g.name)}</span><em class="st"></em></h4><div class="orows">
      ${g.opts.map(o => `<div class="opt" role="button" tabindex="0" data-n="${esc(o.n)}"><span class="on-n">${esc(o.n)}${o.p ? `<small>+${money(o.p)}</small>` : ''}</span>${radio(g) ? '<i class="ck"></i>' : '<span class="ostep"><button type="button" class="os-m" tabindex="-1" aria-label="Sacar uno">−</button><b></b><button type="button" class="os-p" tabindex="-1" aria-label="Sumar uno">+</button></span>'}</div>`).join('')}</div></div>`).join('')}
    <label class="form">Aclaración<input id="it-nota" value="${esc(nota)}" placeholder="Ej: sin cebolla, bien cocida"></label>
    ${onDel || sel.length || nota ? '' : '<div class="row qtyrow"><span>Cantidad</span><div class="qty"><button type="button" id="qm">−</button><b id="qv">1</b><button type="button" id="qp">+</button></div></div>'}
    <div class="btns">${onDel ? '<button class="btn ghost danger-t" id="quitar" style="margin-right:auto">Quitar</button>' : ''}<button class="btn ghost" data-close>Cancelar</button><button class="btn pri" id="ok">${onDel ? 'Listo' : 'Agregar'}</button></div>`, (m, close) => {
    const unit = () => p.price + sum(groups, g => sum(g.opts, o => (cnt.get(K(g, o.n)) || 0) * (o.p || 0))) + sum(keep, x => x.p);
    const paint = () => {
      $$('.grp', m).forEach(gEl => {
        const g = groups.find(x => x.id === gEl.dataset.g), full = !radio(g) && gtot(g) >= gmax(g), [cls, txt] = chip(g), st = $('.st', gEl);
        st.className = 'st ' + cls; st.textContent = txt; gEl.classList.toggle('need', cls === 'bad');
        $$('.opt', gEl).forEach(r => {
          const o = g.opts.find(x => x.n === r.dataset.n), c = cnt.get(K(g, o.n)) || 0;
          r.classList.toggle('on', c > 0);
          const b = $('b', r), mn = $('.os-m', r), pl = $('.os-p', r), ck = $('.ck', r);
          if (b) b.textContent = c || ''; if (mn) mn.hidden = !c; if (pl) pl.disabled = full || c >= omax(g, o); if (ck) ck.textContent = c ? '✓' : '';
        });
      });
      const ok = $('#ok', m), f = falta();
      ok.disabled = !!f;
      ok.textContent = f ? 'Falta elegir' : onDel ? 'Listo' : 'Agregar · ' + money(unit() * qty);
    };
    const confirm = () => {
      if (falta()) return;
      const mods = keep.slice();
      groups.forEach(g => g.opts.forEach(o => { for (let i = cnt.get(K(g, o.n)) || 0; i > 0; i--) mods.push({ g: g.id, n: o.n, p: o.p || 0 }); }));
      close(); done(mods, $('#it-nota', m).value.trim(), qty);
    };
    $('#quitar', m) && ($('#quitar', m).onclick = () => { close(); onDel(); });
    $$('[data-close]', m).forEach(b => b.addEventListener('click', refocusQ));
    m.addEventListener('click', e => {
      const r = e.target.closest('.opt'); if (!r) return;
      const g = groups.find(x => x.id === r.closest('.grp').dataset.g), o = g.opts.find(x => x.n === r.dataset.n), k = K(g, o.n), c = cnt.get(k) || 0;
      if (e.target.closest('.os-m')) c > 1 ? cnt.set(k, c - 1) : cnt.delete(k);
      else if (radio(g)) { if (c) { if (g.min) return; cnt.delete(k); } else { g.opts.forEach(x => cnt.delete(K(g, x.n))); cnt.set(k, 1); } }
      else if (o.max > 0 && c >= o.max) return toast(`Máximo ${o.max} de ${o.n}`, 1);
      else if (gtot(g) >= gmax(g)) return toast(`Ya elegiste ${gmax(g)} en ${g.name}`, 1);
      else cnt.set(k, c + 1);
      paint();
      if (single && !e.target.closest('.os-m')) confirm();
    });
    m.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.preventDefault(); close(); refocusQ(); }
      else if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('opt')) { e.preventDefault(); e.target.click(); }
      else if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); confirm(); }
    });
    $('#qm', m) && ($('#qm', m).onclick = () => { qty = Math.max(1, qty - 1); $('#qv', m).textContent = qty; paint(); });
    $('#qp', m) && ($('#qp', m).onclick = () => { qty++; $('#qv', m).textContent = qty; paint(); });
    $('#ok', m).onclick = confirm;
    paint();
    if (matchMedia('(pointer:fine)').matches) { const f = $('.opt', m); f && f.focus(); }
  });
}

function sendKitchen(o) {
  const nuevos = o.items.filter(i => !i.sent);
  if (!nuevos.length) return;
  const est = settings().estaciones;
  const byStation = {};
  nuevos.forEach(i => { const p = DB.get('prods', i.pid); const st = i.station || p?.station || est[0]; if (st === 'Ninguna' || p?.kitchen === false) return; (byStation[st] = byStation[st] || []).push(i); });
  Object.entries(byStation).forEach(([station, items]) => {
    const k = DB.put('kds', { orderId: o.id, label: orderLabel(o), canal: o.canal, tipo: o.tipo, station, por: ME?.name || 'Online', nota: o.nota || '', t: Date.now(), estado: 'pendiente', items: items.map(i => ({ n: i.n, q: i.q, mods: i.mods, nota: i.nota })) });
    if (local.get('printComandas') !== false) queuePrint(comandaHTML(k), 'comanda');
  });
  nuevos.forEach(i => i.sent = true);
  const cur = DB.get('orders', o.id) || o;
  DB.put('orders', { ...cur, items: o.items, etapa: o.tipo !== 'mesa' && (o.etapa || 'nuevo') === 'nuevo' ? 'cocina' : o.etapa });
  if (!Object.keys(byStation).length) toast('Marcado como enviado');
}

/* ───────── cobrar (parcial, dividido, cuenta corriente) ───────── */
function cobrar(id, entregar) {
  const caja = openCash();
  if (!caja) { toast('Primero abrí la caja', 1); return go('caja'); }
  const o0 = DB.get('orders', id);
  if (o0.items.some(i => !i.sent) && o0.tipo === 'mesa') sendKitchen(o0);
  const s = settings();
  const prev = (o0.pagos || []).length;
  let pagos = (o0.pagos || []).slice();
  modal(`<h3>Cobrar · ${esc(orderLabel(o0))}</h3><div class="pay-total" id="pt"></div>
    <div class="split"><span class="muted">Dividir:</span>${[2, 3, 4, 5, 6].map(n => `<button class="chip" data-split="${n}">÷${n}</button>`).join('')}<button class="chip" id="porprod">Por producto</button></div>
    <div id="byitem" class="byitem" hidden></div>
    <div class="medios">${s.medios.map(m => `<button class="btn medio" data-m="${esc(m)}">${esc(m)}</button>`).join('')}</div>
    <div id="pl"></div>
    <div class="btns"><button class="btn ghost" data-close>Cancelar</button><button class="btn" id="parcial">Guardar pago parcial</button><button class="btn ok" id="fin">Cerrar cuenta</button></div>`, (m, close) => {
    const tot = () => orderCalc({ ...DB.get('orders', id), pagos });
    const drawTot = () => { const t = tot(); $('#pt', m).innerHTML = `<div class="row big"><span>Total</span><span>${money(t.total)}</span></div><div class="row ${t.resta > 0 ? 'warn' : 'ok'}"><span>${t.resta > 0 ? 'Falta' : 'Vuelto'}</span><span>${money(Math.abs(t.resta))}</span></div>`; };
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
      $$('[data-i]', m).forEach(inp => inp.oninput = () => { pagos[+inp.dataset.i].monto = +inp.value.replace(/\D/g, '') || 0; drawTot(); });
      $$('[data-x]', m).forEach(b => b.onclick = () => { pagos.splice(+b.dataset.x, 1); draw(); });
    };
    $$('.medio', m).forEach(b => b.onclick = () => {
      if (b.dataset.m === 'Cuenta corriente' && !DB.get('orders', id).cliente?.id) return toast('Para cuenta corriente asigná un cliente (botón Cliente)', 1);
      const conItems = abierto && selSub() > 0;
      const pago = { medio: b.dataset.m, monto: conItems ? selMonto() : Math.max(0, tot().resta), por: ME.name, t: Date.now() };
      if (conItems) { pago.items = Object.entries(sel).map(([i, q]) => ({ i: +i, q })); sel = {}; }
      pagos.push(pago); draw();
      const inp = m.querySelector(`[data-i="${pagos.length - 1}"]`); inp && inp.select();
    });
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
      if (cur.tipo === 'mesa' || entregar || cur.etapa === 'entregado' || (cur.etapa === 'listo' && !cur.cliente?.dir)) { finalizeOrder({ ...fin, etapa: cur.tipo === 'mesa' ? undefined : 'entregado' }); }
      else DB.put('orders', fin);
      if (local.get('autoTicket') !== false) queuePrint(ticketHTML(DB.get('orders', id)), 'ticket');
      toast('Cobrado' + (pagos.find(p => p.vuelto) ? ' · vuelto ' + money(pagos.find(p => p.vuelto).vuelto) : ''));
      if (cur.tipo === 'mesa') go('salon');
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
  el.innerHTML = `<div class="page kitchen"><div class="bar"><div><h2>Cocina</h2><p class="muted">${ks.length} comandas · ${avg != null ? 'promedio ' + avg + ' min' : ''}</p></div>
    ${tabs([['Todas', 'Todas']].concat(est.map(e => [e, e])), sel, 'st')}</div>
    ${Object.keys(prod).length ? `<div class="prodsum">${Object.entries(prod).sort((a, b) => b[1] - a[1]).map(([n, q]) => `<span><b>${q}</b> ${esc(n)}</span>`).join('')}</div>` : ''}
    <div class="kds">${ks.map(k => `<div class="kc ${mins(k.t) > 20 ? 'late' : mins(k.t) > 12 ? 'warn' : ''}"><div class="kh"><b>${esc(k.label)}</b><span>${mins(k.t)} min</span></div>
      <div class="kmeta">${esc(k.station || '')} · ${esc(k.por || '')} · ${hhmm(k.t)}</div>
      <div class="ki">${k.items.map((it, i) => `<div class="kit ${(k.hechos || []).includes(i) ? 'done' : ''}" data-k="${k.id}" data-i="${i}"><b>${it.q}</b> ${esc(it.n)}${modLines(it.mods).map(l => `<small>+ ${esc(modQ(l))}</small>`).join('')}${it.nota ? `<small class="nota">» ${esc(it.nota)}</small>` : ''}</div>`).join('')}
      ${k.nota ? `<div class="kit nota">${esc(k.nota)}</div>` : ''}</div>
      <button class="btn pri wide" data-ok="${k.id}">Listo</button></div>`).join('') || empty('Nada pendiente', 'Las comandas aparecen acá al instante')}</div>
    ${done.length ? `<h3>Últimos listos</h3><div class="done-list">${done.map(k => `<button class="chip" data-back="${k.id}">${esc(k.label)} · ${hhmm(k.listo)} volver</button>`).join('')}</div>` : ''}</div>`;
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
