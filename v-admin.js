/* Morfi · administración: carta, stock, compras y gastos */
'use strict';

/* ───────── carta (productos, categorías, opciones) ───────── */
let cartaTab = 'prods', pSel = null, pDraft = null, pf = { cat: '', est: '' };
const clone = o => JSON.parse(JSON.stringify(o));
const groupRule = g => g.max === 1 ? (g.min >= 1 ? 'Elegir uno (obligatorio)' : 'Elegir uno (opcional)') : g.min >= 1 ? 'Elegir al menos ' + g.min : 'Elegir varios (opcional)';
const ruleKey = g => g.max === 1 ? (g.min >= 1 ? 'oner' : 'one') : (g.min || 0) === 0 && (g.max || 9) >= 9 ? 'multi' : 'custom';
function startDraft(sel) {
  if (sel === 'new') {
    const cats = DB.list('cats').sort((a, b) => a.pos - b.pos);
    pDraft = { _for: 'new', name: '', price: '', cat: pf.cat || cats[0]?.id || '', desc: '', station: settings().estaciones[0], img: '', active: true, online: true, fav: false, libre: false, receta: [], groups: [], more: false };
  } else {
    const p = DB.get('prods', sel);
    if (!p) { pSel = null; pDraft = null; return; }
    pDraft = { ...clone(p), _for: sel, price: p.price ?? '', groups: (p.mods || []).map(id => DB.get('mods', id)).filter(Boolean).map(g => ({ id: g.id, name: g.name, min: g.min || 0, max: g.max || 9, opts: g.opts.map(o => ({ n: o.n, p: o.p || 0, ...(o.ins ? { ins: o.ins, q: o.q || 1 } : {}) })) })), more: false };
  }
}
VIEWFN.productos = el => {
  const cats = DB.list('cats').sort((a, b) => a.pos - b.pos);
  const prods = DB.list('prods').sort((a, b) => a.pos - b.pos);
  const mods = DB.list('mods').sort((a, b) => a.name.localeCompare(b.name));
  const edit = can('stock');
  const subtabs = tabs([['prods', 'Productos'], ['cats', 'Categorías'], ['mods', 'Opciones y extras']], cartaTab);
  const toolbar = `<div class="bar tight"><div><h2>${cartaTab === 'prods' ? 'Productos' : cartaTab === 'cats' ? 'Categorías' : 'Opciones y extras'}</h2></div>
    <div class="quick">${edit && cartaTab === 'prods' ? '<button class="btn" id="aum">Actualizar precios</button><button class="btn" id="imp">Importar carta</button>' : ''}<button class="btn ghost" id="qr">Carta QR / tienda</button>${edit && cartaTab === 'prods' ? '<button class="btn pri" id="nuevo">+ Nuevo producto</button>' : ''}</div></div>`;

  if (cartaTab === 'prods') {
    if (pSel && (!pDraft || pDraft._for !== pSel)) startDraft(pSel);
    const used = id => prods.filter(p => (p.mods || []).includes(id)).length;
    const q = (pf.q || '').toLowerCase();
    let l = prods.filter(p => (!pf.cat || p.cat === pf.cat) && (!pf.est || (pf.est === 'on' ? p.active !== false : p.active === false)));
    const flat = !!(pf.cat || pf.est);
    const row = p => { const cost = prodCost(p), n = (p.mods || []).length; return `<tr data-p="${p.id}" class="${pSel === p.id ? 'sel' : ''} ${p.active === false ? 'anul' : ''}"><td><b>${esc(p.name)}</b>${p.fav ? ' <span class="pill">Fav</span>' : ''}${p.online === false ? ' <span class="pill">no online</span>' : ''}${p.desc ? `<span class="sub">${esc(p.desc.slice(0, 80))}</span>` : ''}</td>${flat ? `<td class="muted hide-m">${esc(cats.find(c => c.id === p.cat)?.name || '')}</td>` : ''}<td class="hide-m">${n ? `<span class="cnt" title="Grupos de extras/opciones">${n} ${n === 1 ? 'grupo' : 'grupos'}</span>` : ''}</td><td class="r muted hide-m">${cost ? 'costo ' + money(cost) + ' · ' + Math.round((p.price - cost) / p.price * 100) + '%' : ''}</td><td class="r"><b>${money(p.price)}</b></td><td class="c" style="width:64px">${edit ? `<span class="tg ${p.active === false ? '' : 'on'}" data-act="${p.id}" title="${p.active === false ? 'Pausado' : 'En venta'}"></span>` : ''}</td></tr>`; };
    const body = flat || !cats.length ? l.map(row).join('') : cats.map(c => { const g = l.filter(p => p.cat === c.id); return g.length ? `<tr class="catrow"><td colspan="5">${esc(c.name)} · ${g.length}</td></tr>` + g.map(row).join('') : ''; }).join('') + (l.some(p => !cats.find(c => c.id === p.cat)) ? '<tr class="catrow"><td colspan="5">Sin categoría</td></tr>' + l.filter(p => !cats.find(c => c.id === p.cat)).map(row).join('') : '');
    el.innerHTML = `<div class="page full">${subtabs}<div class="md ${pSel ? 'has-sel' : ''}"><div class="md-l">${toolbar}
      <div class="filters"><div class="sbox"><input id="q" placeholder="Buscar producto…" value="${esc(pf.q || '')}" autocomplete="off"></div>
        <div class="fsel"><span>Categoría</span><select id="fcat"><option value="">Todas</option>${cats.map(c => `<option value="${c.id}" ${pf.cat === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
        <div class="fsel"><span>Estado</span><select id="fest"><option value="">Todos</option><option value="on" ${pf.est === 'on' ? 'selected' : ''}>En venta</option><option value="off" ${pf.est === 'off' ? 'selected' : ''}>Pausados</option></select></div></div>
      <div class="kstrip"><div><small>En venta</small><b>${prods.filter(p => p.active !== false).length}</b></div><div><small>Pausados</small><b>${prods.filter(p => p.active === false).length}</b></div><div><small>Categorías</small><b>${cats.length}</b></div><div><small>Con extras u opciones</small><b>${prods.filter(p => (p.mods || []).length).length}</b></div></div>
      <div class="tbl-wrap"><table class="tbl click"><thead><tr><th>Producto</th>${flat ? '<th class="hide-m">Categoría</th>' : ''}<th class="hide-m">Extras</th><th class="r hide-m">Costo</th><th class="r">Precio</th><th class="c">Venta</th></tr></thead><tbody>${body || `<tr><td colspan="6">${empty('No hay productos', 'Probá con otro filtro o creá uno nuevo')}</td></tr>`}</tbody></table></div></div>
      <aside class="side" id="side"></aside></div></div>`;
    const filterRows = () => { const t = $('#q').value.trim().toLowerCase(); pf.q = $('#q').value; $$('tr[data-p]', el).forEach(r => r.style.display = !t || r.textContent.toLowerCase().includes(t) ? '' : 'none'); $$('tr.catrow', el).forEach(r => { let n = r.nextElementSibling, any = false; while (n && !n.classList.contains('catrow')) { if (n.style.display !== 'none') any = true; n = n.nextElementSibling; } r.style.display = any ? '' : 'none'; }); };
    $('#q').oninput = filterRows; filterRows();
    $('#fcat').onchange = e => { pf.cat = e.target.value; render(); };
    $('#fest').onchange = e => { pf.est = e.target.value; render(); };
    $$('tr[data-p]', el).forEach(r => r.onclick = () => { if (!edit) return; pSel = r.dataset.p; pDraft = null; render(); });
    $$('[data-act]', el).forEach(t => t.onclick = e => { e.stopPropagation(); const x = DB.get('prods', t.dataset.act); DB.put('prods', { ...x, active: x.active === false }); });
    drawSide($('#side', el), { cats, mods, prods, edit, used });
  } else {
    el.innerHTML = `<div class="page">${subtabs}${toolbar}<div id="ct"></div></div>`;
    const C = $('#ct', el);
    if (cartaTab === 'cats') {
      C.innerHTML = `<div class="tbl-wrap narrow"><table class="tbl">${cats.map((c, i) => `<tr><td><b>${esc(c.name)}</b> <span class="cnt">${prods.filter(p => p.cat === c.id).length}</span></td><td class="r">${edit ? `<button class="btn sm ghost" data-up="${i}" ${i ? '' : 'disabled'}>↑</button><button class="btn sm ghost" data-down="${i}" ${i < cats.length - 1 ? '' : 'disabled'}>↓</button><button class="btn sm ghost" data-ren="${c.id}">Renombrar</button><button class="btn sm ghost danger-t" data-del="${c.id}">Borrar</button>` : ''}</td></tr>`).join('')}</table></div>${edit ? '<button class="btn pri" id="ncat">+ Nueva categoría</button>' : ''}`;
      const swap = (i, j) => { const a = cats[i], b = cats[j]; DB.put('cats', { ...a, pos: j }); DB.put('cats', { ...b, pos: i }); cats.forEach((c, k) => c.pos !== k && k !== i && k !== j && DB.put('cats', { ...c, pos: k })); };
      $$('[data-up]', C).forEach(b => b.onclick = () => swap(+b.dataset.up, +b.dataset.up - 1));
      $$('[data-down]', C).forEach(b => b.onclick = () => swap(+b.dataset.down, +b.dataset.down + 1));
      $$('[data-ren]', C).forEach(b => b.onclick = () => { const c = DB.get('cats', b.dataset.ren); ask('Renombrar', [{ name: 'n', label: 'Nombre', value: c.name }], v => { DB.put('cats', { ...c, name: v.n.trim() || c.name }); }); });
      $$('[data-del]', C).forEach(b => b.onclick = () => { if (prods.some(p => p.cat === b.dataset.del)) return toast('Primero mové o borrá sus productos', 1); confirmBox('¿Borrar categoría?', () => DB.del('cats', b.dataset.del), 'Borrar'); });
      $('#ncat') && ($('#ncat').onclick = () => ask('Nueva categoría', [{ name: 'name', label: 'Nombre' }], v => { if (!v.name.trim()) return false; DB.put('cats', { id: 'c' + uid(), name: v.name.trim(), pos: cats.length }); }));
    }
    if (cartaTab === 'mods') {
      C.innerHTML = `<p class="muted">Grupos de opciones que se asignan a productos: extras, punto de cocción, guarnición, sabores… Lo más rápido es crearlos directo desde el producto (botón “+ Agregar extra”); acá los ves todos juntos y los editás.</p><div class="grid-cards">${mods.map(m => `<div class="card click" data-m="${m.id}"><b>${esc(m.name)}</b><span class="muted">${groupRule(m)}</span><small>${m.opts.map(o => esc(o.n) + (o.p ? ' +' + money(o.p) : '')).join(' · ')}</small><small class="muted">En ${prods.filter(p => (p.mods || []).includes(m.id)).length} productos</small></div>`).join('')}</div>${edit ? '<button class="btn pri" id="nmod">+ Grupo de opciones</button>' : ''}`;
      $$('[data-m]', C).forEach(b => b.onclick = () => edit && editMod(DB.get('mods', b.dataset.m)));
      $('#nmod') && ($('#nmod').onclick = () => editMod({ name: '', min: 0, max: 9, opts: [] }));
    }
  }
  $$('[data-tab]', el).forEach(b => b.onclick = () => { cartaTab = b.dataset.tab; render(); });
  $('#nuevo') && ($('#nuevo').onclick = () => { pSel = 'new'; startDraft('new'); render(); });
  $('#qr').onclick = () => showQR();
  $('#imp') && ($('#imp').onclick = () => importCarta());
  $('#aum') && ($('#aum').onclick = () => ask('Actualizar precios', [
    { name: 'cat', label: 'Categoría', type: 'select', options: [['', 'Todas']].concat(cats.map(c => [c.id, c.name])) },
    { name: 'pct', label: 'Porcentaje (ej: 10 sube, -5 baja)', type: 'number', inputmode: 'decimal', step: 'any' },
    { name: 'red', label: 'Redondear a', type: 'select', options: ['10', '50', '100', '500', '1000'], value: '100' }], v => {
    const pct = +v.pct; if (!pct) return false;
    const red = +v.red;
    const l = prods.filter(p => (!v.cat || p.cat === v.cat) && p.price > 0);
    modal(`<h3>Vista previa · ${pct > 0 ? '+' : ''}${pct}%</h3><div class="tbl-wrap" style="max-height:50vh"><table class="tbl plain">${l.map(p => `<tr><td>${esc(p.name)}</td><td class="r muted">${money(p.price)}</td><td class="r"><b>${money(Math.round(p.price * (1 + pct / 100) / red) * red)}</b></td></tr>`).join('')}</table></div>
      <div class="btns"><button class="btn ghost" data-close>Cancelar</button><button class="btn pri" id="ap">Aplicar a ${l.length}</button></div>`, (m, close) => {
      $('#ap', m).onclick = () => { l.forEach(p => DB.put('prods', { ...p, price: Math.round(p.price * (1 + pct / 100) / red) * red })); close(); toast('Precios actualizados'); };
    });
  }, 'Ver cambios'));
};

/* panel lateral del producto: nombre, precio, categoría y extras en una sola pantalla */
function drawSide(side, ctx) {
  const { cats, mods, prods, edit, used } = ctx;
  const d = pDraft;
  if (!edit) { side.innerHTML = `<div class="side-empty"><b>Solo el encargado puede editar la carta</b></div>`; return; }
  if (!pSel || !d) {
    side.innerHTML = `<div class="side-empty"><b>Elegí un producto para verlo o editarlo</b><span>o creá uno nuevo con nombre, precio y categoría</span><button class="btn pri" id="nuevo2">+ Nuevo producto</button></div>`;
    $('#nuevo2', side).onclick = () => { pSel = 'new'; startDraft('new'); render(); };
    return;
  }
  const isNew = d._for === 'new';
  const ins = DB.list('insumos').sort((a, b) => a.name.localeCompare(b.name));
  const est = settings().estaciones;
  const attached = new Set(d.groups.map(g => g.id).filter(Boolean));
  const free = mods.filter(m => !attached.has(m.id));
  const grp = (g, gi) => { const others = g.id ? used(g.id) - (isNew ? 0 : ((DB.get('prods', d._for)?.mods || []).includes(g.id) ? 1 : 0)) : 0;
    return `<div class="xg" data-gi="${gi}"><div class="xg-h"><div class="t"><b>${g.auto ? 'Extras de este producto' : esc(g.name || 'Extras')}</b><span>${groupRule(g)}${others > 0 ? ` · también en ${others} ${others === 1 ? 'producto' : 'productos'}` : ''}</span></div><div class="ab"><button type="button" class="link mut" data-xcfg>Reglas</button><button type="button" class="link bad" data-xrm>Quitar</button></div></div>
      <div class="xg-b">${g.opts.map((o, oi) => `<div class="xrow"><input data-xn="${oi}" value="${esc(o.n)}" placeholder="Ej: Extra cheddar" autocomplete="off"><input data-xp="${oi}" type="number" inputmode="numeric" value="${o.p || ''}" placeholder="$ 0"><button type="button" class="btn ghost sm" data-xd="${oi}" aria-label="Quitar">×</button>${ins.length ? `<div class="xlink"><select data-xi="${oi}" aria-label="Ingrediente que descuenta"><option value="">No descuenta stock</option>${ins.map(x => `<option value="${x.id}" ${x.id === o.ins ? 'selected' : ''}>Descuenta: ${esc(x.name)}</option>`).join('')}</select>${o.ins ? `<input data-xq="${oi}" type="number" step="any" inputmode="decimal" value="${o.q || 1}" title="Cantidad que descuenta" aria-label="Cantidad">` : ''}</div>` : ''}</div>`).join('')}<button type="button" class="link" data-xa>+ Agregar otra opción</button></div>
      ${g.cfg ? `<div class="xcfg"><input data-gname value="${esc(g.auto ? '' : g.name || '')}" placeholder="Nombre del grupo (ej: Punto de la carne)"><select data-grule><option value="multi" ${ruleKey(g) === 'multi' ? 'selected' : ''}>Elegir varios (opcional)</option><option value="one" ${ruleKey(g) === 'one' ? 'selected' : ''}>Elegir uno (opcional)</option><option value="oner" ${ruleKey(g) === 'oner' ? 'selected' : ''}>Elegir uno (obligatorio)</option>${ruleKey(g) === 'custom' ? `<option value="custom" selected>${groupRule(g)} (actual)</option>` : ''}</select></div>` : ''}</div>`; };
  side.innerHTML = `<div class="side-h"><span>${isNew ? 'Nuevo producto' : esc(d.name || 'Producto')}</span><button class="side-x" id="sx" aria-label="Cerrar">×</button></div>
    <div class="side-b">
      <div class="frow"><label>Nombre <span class="req">*</span></label><input id="f-name" value="${esc(d.name)}" placeholder="Ej: Chipi Chipi doble" autocomplete="off"></div>
      <div class="frow"><label>Precio <span class="req">*</span></label><input id="f-price" type="number" inputmode="numeric" value="${d.price}" placeholder="$"></div>
      <div class="frow"><label>Categoría <span class="req">*</span></label><select id="f-cat">${cats.map(c => `<option value="${c.id}" ${c.id === d.cat ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}<option value="__new">＋ Nueva categoría…</option></select></div>
      <div class="fsec"><span>Extras y opciones</span><small>lo que el cliente puede sumar o elegir</small></div>
      ${d.groups.map(grp).join('') || '<p class="muted" style="margin:6px 0 8px">Sin extras. Agregá uno y listo: nombre y cuánto suma.</p>'}
      <div class="addx"><button type="button" class="btn sm pri" id="xnew">+ Agregar extra</button>${free.length ? `<select id="xuse"><option value="">Usar opciones que ya existen…</option>${free.map(m => `<option value="${m.id}">${esc(m.name)} (${m.opts.length})</option>`).join('')}</select>` : ''}</div>
      <div class="fsec"><span>Más datos</span><button type="button" class="link mut" id="more">${d.more ? 'Ocultar' : 'Mostrar'}</button></div>
      ${d.more ? `<div class="frow"><label>Descripción</label><input id="f-desc" value="${esc(d.desc || '')}" placeholder="Se ve en la carta online" autocomplete="off"></div>
      <div class="frow"><label>Sale por</label><select id="f-st">${est.concat(['Ninguna']).map(e => `<option ${e === (d.station || est[0]) ? 'selected' : ''}>${esc(e)}</option>`).join('')}</select></div>
      <div class="frow"><label>Foto (link)</label><input id="f-img" value="${esc(d.img || '')}" placeholder="https://…" autocomplete="off"></div>
      <div class="checks"><label class="ck"><input type="checkbox" id="f-active" ${d.active !== false ? 'checked' : ''}> En venta</label><label class="ck"><input type="checkbox" id="f-online" ${d.online !== false ? 'checked' : ''}> En carta online</label><label class="ck"><input type="checkbox" id="f-fav" ${d.fav ? 'checked' : ''}> Favorito</label><label class="ck"><input type="checkbox" id="f-libre" ${d.libre ? 'checked' : ''}> Precio libre</label></div>
      <h4>Receta <small class="muted">(descuenta stock y calcula el costo)</small></h4><div id="rec"></div>
      ${ins.length ? `<div class="row"><select id="ri">${ins.map(i => `<option value="${i.id}">${esc(i.name)} (${esc(i.unit)})</option>`).join('')}</select><input id="rq" type="number" step="any" inputmode="decimal" placeholder="Cant." style="max-width:90px"><button type="button" class="btn sm" id="radd">Agregar</button></div>` : '<p class="muted">Cargá insumos en Stock para armar recetas.</p>'}` : ''}
    </div>
    <div class="side-f">${isNew ? '' : '<span class="grow"><button type="button" class="btn ghost danger-t" id="del">Borrar</button><button type="button" class="btn ghost" id="dup">Duplicar</button></span>'}<button type="button" class="btn ghost" id="cancel">Cancelar</button><button type="button" class="btn pri" id="save">${isNew ? 'Crear producto' : 'Guardar'}</button></div>`;
  const again = (focus) => { const sb = $('.side-b', side), y = sb ? sb.scrollTop : 0; drawSide(side, ctx); const nb = $('.side-b', side); if (nb) nb.scrollTop = y; if (focus) { const e = $(focus, side); e && e.focus(); } };
  const bindIn = (sel, key, num) => { const e = $(sel, side); e && (e.oninput = () => { d[key] = e.value; if (key === 'name') $('.side-h span', side).textContent = e.value || (isNew ? 'Nuevo producto' : 'Producto'); }); };
  bindIn('#f-name', 'name'); bindIn('#f-price', 'price'); bindIn('#f-desc', 'desc'); bindIn('#f-img', 'img');
  $('#f-st', side) && ($('#f-st', side).onchange = e => d.station = e.target.value);
  ['active', 'online', 'fav', 'libre'].forEach(k => { const e = $('#f-' + k, side); e && (e.onchange = () => d[k] = e.checked); });
  $('#f-cat', side).onchange = e => {
    if (e.target.value !== '__new') return d.cat = e.target.value;
    e.target.value = d.cat;
    ask('Nueva categoría', [{ name: 'name', label: 'Nombre' }], v => { if (!v.name.trim()) return false; const c = DB.put('cats', { id: 'c' + uid(), name: v.name.trim(), pos: cats.length }); d.cat = c.id; setTimeout(render, 0); });
  };
  $('#more', side).onclick = () => { d.more = !d.more; again(); };
  $('#sx', side).onclick = () => { pSel = null; pDraft = null; render(); };
  // extras
  $$('.xg', side).forEach(box => {
    const g = d.groups[+box.dataset.gi];
    $$('[data-xn]', box).forEach(x => x.oninput = () => g.opts[+x.dataset.xn].n = x.value);
    $$('[data-xp]', box).forEach(x => x.oninput = () => g.opts[+x.dataset.xp].p = +x.value || 0);
    $$('[data-xi]', box).forEach(x => x.onchange = () => { const o = g.opts[+x.dataset.xi]; if (x.value) { o.ins = x.value; o.q = o.q || 1; } else { delete o.ins; delete o.q; } again(); });
    $$('[data-xq]', box).forEach(x => x.oninput = () => g.opts[+x.dataset.xq].q = +x.value || 1);
    $$('[data-xd]', box).forEach(x => x.onclick = () => { g.opts.splice(+x.dataset.xd, 1); if (!g.opts.length && !g.id) d.groups.splice(+box.dataset.gi, 1); again(); });
    $('[data-xa]', box).onclick = () => { g.opts.push({ n: '', p: 0 }); again('.xg[data-gi="' + box.dataset.gi + '"] .xrow:last-of-type [data-xn]'); };
    $('[data-xrm]', box).onclick = () => { d.groups.splice(+box.dataset.gi, 1); again(); };
    $('[data-xcfg]', box).onclick = () => { g.cfg = !g.cfg; again(); };
    const gn = $('[data-gname]', box); gn && (gn.oninput = () => { g.name = gn.value.trim(); g.auto = !g.name; });
    const gr = $('[data-grule]', box); gr && (gr.onchange = () => { if (gr.value === 'multi') { g.min = 0; g.max = 9; } else if (gr.value === 'one') { g.min = 0; g.max = 1; } else if (gr.value === 'oner') { g.min = 1; g.max = 1; } again(); });
  });
  $('#xnew', side).onclick = () => {
    let g = d.groups.find(x => x.auto || (x.id && used(x.id) <= 1 && /^Extras/i.test(x.name || '')));
    if (!g) { g = { id: null, auto: true, name: '', min: 0, max: 9, opts: [] }; d.groups.push(g); }
    g.opts.push({ n: '', p: 0 });
    again('.xg[data-gi="' + d.groups.indexOf(g) + '"] .xrow:last-of-type [data-xn]');
  };
  $('#xuse', side) && ($('#xuse', side).onchange = e => { const m = DB.get('mods', e.target.value); if (!m) return; d.groups.push({ id: m.id, name: m.name, min: m.min || 0, max: m.max || 9, opts: m.opts.map(o => ({ n: o.n, p: o.p || 0, ...(o.ins ? { ins: o.ins, q: o.q || 1 } : {}) })) }); again(); });
  // receta
  if (d.more) {
    const drawRec = () => {
      const cost = sum(d.receta, r => (DB.get('insumos', r.ins)?.costo || 0) * r.qty);
      $('#rec', side).innerHTML = d.receta.map((r, i) => { const x = DB.get('insumos', r.ins); return `<div class="row rec"><span>${esc(x?.name || '?')}</span><span class="muted">${num(r.qty)} ${esc(x?.unit || '')} · ${money((x?.costo || 0) * r.qty)}</span><button type="button" class="btn ghost sm" data-rx="${i}">×</button></div>`; }).join('') + (d.receta.length ? `<div class="row"><b>Costo</b><b>${money(cost)}</b></div>` : '');
      $$('[data-rx]', side).forEach(b => b.onclick = () => { d.receta.splice(+b.dataset.rx, 1); drawRec(); });
    };
    drawRec();
    $('#radd', side) && ($('#radd', side).onclick = () => { const q = +$('#rq', side).value; if (!q) return; d.receta.push({ ins: $('#ri', side).value, qty: q }); $('#rq', side).value = ''; drawRec(); });
  }
  $('#cancel', side).onclick = () => { if (isNew) pSel = null; pDraft = null; render(); };
  $('#save', side).onclick = () => {
    const name = (d.name || '').trim(), price = +d.price;
    if (!name) { toast('Poné el nombre del producto', 1); return $('#f-name', side).focus(); }
    if (!d.libre && (d.price === '' || !(price >= 0))) { toast('Poné el precio', 1); return $('#f-price', side).focus(); }
    if (!d.cat) return toast('Elegí la categoría', 1);
    const ids = [];
    d.groups.forEach(g => {
      const opts = g.opts.filter(o => (o.n || '').trim()).map(o => ({ n: o.n.trim(), p: +o.p || 0, ...(o.ins ? { ins: o.ins, q: +o.q || 1 } : {}) }));
      if (!opts.length) return;
      const id = g.id || 'g' + uid();
      DB.put('mods', { id, name: g.auto ? 'Extras · ' + name : (g.name || 'Extras'), min: g.min || 0, max: g.max || 9, opts });
      ids.push(id);
    });
    const base = isNew ? {} : DB.get('prods', d._for) || {};
    const rec = DB.put('prods', { ...base, name, price: price || 0, cat: d.cat, desc: (d.desc || '').trim(), station: d.station || est[0], img: (d.img || '').trim(), active: d.active !== false, online: d.online !== false, fav: !!d.fav, libre: !!d.libre, mods: ids, receta: d.receta || [], pos: base.pos ?? DB.list('prods').length });
    pSel = (rec && rec.id) || base.id; pDraft = null; toast(isNew ? 'Producto creado' : 'Guardado'); render();
  };
  $('#del', side) && ($('#del', side).onclick = () => confirmBox('¿Borrar ' + d.name + '? (si solo no se vende más, pausalo)', () => { DB.del('prods', d._for); pSel = null; pDraft = null; render(); }, 'Borrar'));
  $('#dup', side) && ($('#dup', side).onclick = () => { const c = clone(d); pSel = 'new'; pDraft = { ...c, _for: 'new', name: d.name + ' (copia)' }; render(); });
}
/* importar carta: pegar tabla -> vista previa con diferencias -> aplicar */
function planCarta(rows, opt = {}) {
  const spec = { cat: ['categoria', 'rubro', 'familia', 'seccion', 'grupo'], name: ['producto', 'nombre', 'articulo', 'item', 'plato'], price: ['precio', 'importe', 'valor', 'precio venta', 'precio de venta'], desc: ['descripcion', 'detalle', 'ingredientes'], __need: ['name', 'price'] };
  const { col, start } = mapCols(rows, spec, rs => rs[0] && rs[0].length === 2 ? { cat: -1, name: 0, price: 1, desc: -1 } : { cat: 0, name: 1, price: 2, desc: 3 });
  const cats = DB.list('cats'), prods = DB.list('prods');
  const items = [], errors = [], seen = new Set();
  rows.slice(start).forEach((r, n) => {
    const name = (r[col.name] || '').trim(); if (!name) return;
    const price = parseMoney(r[col.price]);
    if (!isFinite(price) || price < 0) return errors.push(`Fila ${n + start + 1}: “${name}” no tiene un precio válido (“${r[col.price] ?? ''}”)`);
    const cat = ((col.cat >= 0 ? r[col.cat] : '') || 'Sin categoría').trim(), desc = col.desc >= 0 ? (r[col.desc] || '').trim() : '';
    const key = norm(cat) + '|' + norm(name);
    if (seen.has(key)) return errors.push(`Fila ${n + start + 1}: “${name}” está repetido en ${cat}`);
    seen.add(key);
    const c = cats.find(x => norm(x.name) === norm(cat));
    const ex = prods.find(p => norm(p.name) === norm(name) && c && p.cat === c.id) || prods.find(p => norm(p.name) === norm(name));
    const kind = !ex ? 'nuevo' : ex.price !== price ? 'precio' : (opt.desc && desc && desc !== (ex.desc || '')) ? 'desc' : 'igual';
    items.push({ cat, name, price, desc, ex, kind, newCat: !c });
  });
  const tocados = new Set(items.filter(i => i.ex).map(i => i.ex.id));
  const faltan = prods.filter(p => p.active !== false && !tocados.has(p.id));
  return { items, errors, faltan, cuenta: k => items.filter(i => i.kind === k).length };
}
function applyCarta(plan, opt = {}) {
  const cats = DB.list('cats').slice(), est = settings().estaciones;
  const catId = name => {
    let c = cats.find(x => norm(x.name) === norm(name));
    if (!c) { c = DB.put('cats', { name, pos: cats.length }); cats.push(c); }
    return c.id;
  };
  let pos = DB.list('prods').length, n = { nuevo: 0, precio: 0, desc: 0, off: 0 };
  plan.items.forEach(i => {
    if (i.kind === 'nuevo') {
      const barra = est.includes('Barra') && /bebida|cerveza|trago|vino|gaseosa|agua|cafe/.test(norm(i.cat));
      DB.put('prods', { name: i.name, price: i.price, cat: catId(i.cat), desc: i.desc, station: barra ? 'Barra' : est[0], active: true, online: true, mods: [], receta: [], pos: pos++ }); n.nuevo++;
    } else if (i.kind === 'precio' || i.kind === 'desc') {
      DB.put('prods', { ...i.ex, price: i.price, ...(opt.desc && i.desc ? { desc: i.desc } : {}) }); n[i.kind === 'precio' ? 'precio' : 'desc']++;
    }
  });
  if (opt.off) plan.faltan.forEach(p => { DB.put('prods', { ...p, active: false }); n.off++; });
  return n;
}
function importCarta() {
  modal(`<h3>Importar carta</h3><p class="muted">Pegá una tabla (de Excel, Google Sheets o un CSV) con las columnas <b>Categoría · Producto · Precio · Descripción</b>; la descripción es opcional. Los productos que ya existen se reconocen por el nombre y se les actualiza el precio; antes de aplicar ves todo lo que va a cambiar.</p>
    <textarea id="ptxt" rows="7" placeholder="Categoría&#9;Producto&#9;Precio&#9;Descripción"></textarea>
    <div class="row opts"><label class="btn sm" for="pfile">Elegir archivo CSV…</label><input type="file" id="pfile" accept=".csv,.tsv,.txt,text/csv,text/plain" hidden>
      <label class="ck"><input type="checkbox" id="pdesc"> Actualizar también las descripciones</label><label class="ck"><input type="checkbox" id="poff"> Pausar lo que no está en la lista</label></div>
    <div id="pprev" class="muted"></div>
    <div class="btns"><button class="btn ghost" data-close>Cancelar</button><button class="btn pri" id="pgo" disabled>Importar</button></div>`, (m, close) => {
    let plan = null;
    const calc = () => {
      const rows = parseTable($('#ptxt', m).value); plan = rows.length ? planCarta(rows, { desc: $('#pdesc', m).checked }) : null;
      const box = $('#pprev', m), go = $('#pgo', m);
      if (!plan) { box.innerHTML = ''; go.disabled = true; return; }
      const off = $('#poff', m).checked, ch = plan.items.filter(i => i.kind !== 'igual');
      box.innerHTML = `<p><b>${plan.cuenta('nuevo')}</b> nuevos · <b>${plan.cuenta('precio')}</b> cambian de precio · ${plan.cuenta('igual')} sin cambios${plan.cuenta('desc') ? ` · ${plan.cuenta('desc')} con descripción nueva` : ''}${plan.faltan.length ? ` · <span class="${off ? 'bad' : ''}">${plan.faltan.length} activos que no están en la lista${off ? ' (se pausan)' : ' (no se tocan)'}</span>` : ''}</p>
        ${plan.errors.length ? `<div class="warn">${plan.errors.map(esc).join('<br>')}</div>` : ''}
        ${ch.length ? `<div class="tbl-wrap" style="max-height:34vh"><table class="tbl plain">${ch.slice(0, 300).map(i => `<tr><td>${esc(i.name)}<br><small class="muted">${esc(i.cat)}${i.newCat ? ' · categoría nueva' : ''}</small></td><td class="r">${i.kind === 'nuevo' ? '<span class="pill">Nuevo</span>' : i.kind === 'precio' ? `<span class="muted">${money(i.ex.price)}</span> → ` : '<span class="pill">Descripción</span>'}${i.kind === 'desc' ? '' : `<b>${money(i.price)}</b>`}</td></tr>`).join('')}</table></div>` : ''}`;
      go.disabled = !ch.length && !(off && plan.faltan.length);
    };
    $('#ptxt', m).oninput = calc; $('#pdesc', m).onchange = calc; $('#poff', m).onchange = calc;
    $('#pfile', m).onchange = e => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { $('#ptxt', m).value = String(r.result); calc(); }; r.readAsText(f); };
    $('#pgo', m).onclick = () => { const n = applyCarta(plan, { desc: $('#pdesc', m).checked, off: $('#poff', m).checked }); close(); toast(`Carta importada: ${n.nuevo} nuevos, ${n.precio} precios${n.off ? ', ' + n.off + ' pausados' : ''}`); };
  });
}
function editMod(g) {
  let opts = g.opts.map(o => ({ ...o }));
  modal(`<h3>${g.id ? 'Editar opciones' : 'Nuevo grupo de opciones'}</h3><form class="form">
    <label>Nombre del grupo<input name="name" value="${esc(g.name)}" placeholder="Ej: Punto de la carne" required></label>
    <div class="grid2"><label>Mínimo a elegir<input name="min" type="number" value="${g.min || 0}"></label><label>Máximo<input name="max" type="number" value="${g.max || 9}"></label></div>
    <h4>Opciones</h4><div id="ol"></div><button type="button" class="btn sm" id="oadd">+ Opción</button>
    <div class="btns">${g.id ? '<button type="button" class="btn ghost danger-t" id="del">Borrar</button>' : ''}<button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn pri">Guardar</button></div></form>`, (m, close) => {
    const draw = () => {
      $('#ol', m).innerHTML = opts.map((o, i) => `<div class="row optrow"><input data-on="${i}" value="${esc(o.n)}" placeholder="Opción"><input data-op="${i}" type="number" inputmode="numeric" value="${o.p || 0}" style="max-width:110px"><button type="button" class="btn ghost sm" data-ox="${i}">×</button></div>`).join('');
      $$('[data-on]', m).forEach(x => x.oninput = () => opts[+x.dataset.on].n = x.value);
      $$('[data-op]', m).forEach(x => x.oninput = () => opts[+x.dataset.op].p = +x.value || 0);
      $$('[data-ox]', m).forEach(x => x.onclick = () => { opts.splice(+x.dataset.ox, 1); draw(); });
    };
    draw();
    $('#oadd', m).onclick = () => { opts.push({ n: '', p: 0 }); draw(); $$('[data-on]', m).pop().focus(); };
    $('form', m).onsubmit = e => { e.preventDefault(); const f = new FormData(e.target); DB.put('mods', { ...g, id: g.id || 'g' + uid(), name: f.get('name').trim(), min: +f.get('min') || 0, max: +f.get('max') || 1, opts: opts.filter(o => o.n.trim()) }); close(); toast('Guardado'); };
    $('#del', m) && ($('#del', m).onclick = () => { close(); confirmBox('¿Borrar grupo de opciones?', () => { DB.del('mods', g.id); DB.list('prods').filter(p => (p.mods || []).includes(g.id)).forEach(p => DB.put('prods', { ...p, mods: p.mods.filter(x => x !== g.id) })); }, 'Borrar'); });
  }, 'panel');
}
function showQR() {
  const url = window.PUBLIC_URL ? window.PUBLIC_URL() : location.href.replace(/app\/.*$/, 'app/carta.html');
  const s = settings();
  const mesas = allTables(s);
  const qr = u => `https://api.qrserver.com/v1/create-qr-code/?size=360x360&margin=10&data=${encodeURIComponent(u)}`;
  modal(`<h3>Carta online y QR</h3><p class="muted">Tus clientes ven la carta y hacen pedidos (retiro, delivery o desde la mesa). Los pedidos te llegan en Pedidos para aceptar.</p>
    <div class="qrbox"><img src="${qr(url)}" alt="QR de la carta" width="180" height="180"><div><b>Link de tu tienda</b><input readonly value="${esc(url)}" id="qu"><div class="quick"><button class="btn sm" id="cp">Copiar link</button><a class="btn sm" href="${esc(url)}" target="_blank" rel="noopener">Abrir</a><button class="btn sm" id="pq">Imprimir QR de mesas</button></div></div></div>
    ${DB.impl.kind === 'local' ? '<p class="warn">Modo demo: la tienda solo funciona en este dispositivo.</p>' : ''}
    <div class="btns"><button class="btn ghost" data-close>Cerrar</button></div>`, m => {
    $('#cp', m).onclick = () => { navigator.clipboard?.writeText(url); toast('Link copiado'); };
    $('#pq', m).onclick = () => {
      const w = open('', '_blank'); if (!w) return toast('Permití ventanas emergentes', 1);
      w.document.write(`<!doctype html><meta charset="utf-8"><title>QR mesas</title><style>body{font-family:system-ui;margin:0}.g{display:grid;grid-template-columns:repeat(3,1fr);gap:8mm;padding:10mm}.q{border:1px dashed #999;border-radius:6mm;padding:6mm;text-align:center;break-inside:avoid}.q b{font-size:22px;display:block}.q span{font-size:12px;color:#555}</style><div class="g">${mesas.map(n => `<div class="q"><b>${esc(s.local)}</b><img src="${qr(url + (url.includes('?') ? '&' : '?') + 'mesa=' + n)}" width="160"><b>Mesa ${n}</b><span>Escaneá para ver la carta y pedir</span></div>`).join('')}</div><script>setTimeout(()=>print(),1200)<\/script>`);
    };
  });
}

/* ───────── stock (armado como Indicadores → Stock de Fudo) ───────── */
let stockTab = 'insumos', stockPer = '7', stockQ = '', stockBajo = false;
const PERIODOS = [['0', 'Hoy'], ['1', 'Ayer'], ['7', 'Últimos 7 días'], ['30', 'Últimos 30 días']];
const MOTIVOS = ['Vencido', 'Se cayó / se quemó', 'Error de cocina', 'Cortesía / invitación', 'Otro'];
const r3 = n => Math.round(n * 1000) / 1000;
const uAbbr = u => ({ unidad: 'u.', paquete: 'paq.', caja: 'caja', feta: 'feta', 'porción': 'porc.', litro: 'l' })[u] || u || 'u.';
const qty = (n, u) => num(n) + ' ' + uAbbr(u);
const sgn = n => (n > 0 ? '+' : '') + num(n);
// período: [desde, hasta) — "últimos N días" incluye hoy
function stockRange(per) {
  const d = new Date(); d.setHours(0, 0, 0, 0); const hoy = d.getTime(), D = 86400000;
  if (per === '0') return [hoy, Date.now() + 1];
  if (per === '1') return [hoy - D, hoy];
  return [hoy - (+per - 1) * D, Date.now() + 1];
}
// movimientos por ingrediente en el período: inicial, compras, ventas, desperdicios, conteo, ajustes, final
function stockStats(t0, t1) {
  const by = {};
  DB.list('stockmov').forEach(m => {
    const b = by[m.ins] = by[m.ins] || { compra: 0, venta: 0, merma: 0, conteo: 0, ajuste: 0, despues: 0 };
    if (m.t >= t1) b.despues += m.qty;
    else if (m.t >= t0) b[b[m.tipo] != null && m.tipo !== 'despues' ? m.tipo : 'ajuste'] += m.qty;
  });
  return DB.list('insumos').sort((x, y) => x.name.localeCompare(y.name, 'es', { sensitivity: 'base' })).map(i => {
    const b = by[i.id] || { compra: 0, venta: 0, merma: 0, conteo: 0, ajuste: 0, despues: 0 };
    const final = r3((i.stock || 0) - b.despues), net = b.compra + b.venta + b.merma + b.conteo + b.ajuste;
    return { i, compra: r3(b.compra), venta: r3(b.venta), merma: r3(b.merma), conteo: r3(b.conteo), ajuste: r3(b.ajuste), final, inicial: r3(final - net) };
  });
}
const estadoStock = i => !i.controlar ? ['No se controla', ''] : (i.stock || 0) <= 0 ? ['Sin stock', 'bad'] : (i.min != null && (i.stock || 0) <= i.min) ? ['Bajo', 'warn'] : ['OK', 'ok'];
VIEWFN.stock = el => {
  const ins = DB.list('insumos').sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));
  const ctl = ins.filter(i => i.controlar);
  const sin = ctl.filter(i => (i.stock || 0) <= 0), bajos = ctl.filter(i => (i.stock || 0) > 0 && i.min != null && (i.stock || 0) <= i.min);
  const valor = sum(ins, i => Math.max(0, i.stock || 0) * (i.costo || 0));
  const hasPer = ['movs', 'consumo', 'desp'].includes(stockTab);
  el.innerHTML = `<div class="page"><div class="bar"><div><h2>Stock</h2><p class="muted">Se descuenta solo cada vez que se cierra una venta, según la receta de cada producto.</p></div>
    <div class="quick"><button class="btn pri" id="nuevo">+ Ingrediente</button><button class="btn" id="conteo">Conteo de inventario</button><button class="btn" id="merma">Registrar desperdicio</button><button class="btn" id="imp">Importar</button></div></div>
    <div class="kstrip"><div><small>Ingredientes</small><b>${ins.length}</b></div><div><small>Sin stock</small><b class="${sin.length ? 'bad' : ''}">${sin.length}</b></div><div><small>Bajo mínimo</small><b class="${bajos.length ? 'warnc' : ''}">${bajos.length}</b></div><div><small>Valorizado</small><b>${valor ? money(valor) : '—'}</b></div></div>
    ${tabs([['insumos', 'Existencias'], ['movs', 'Movimientos'], ['consumo', 'Consumo'], ['desp', 'Desperdicios'], ['recetas', 'Recetas'], ['compra', 'Lista de compras']], stockTab)}
    ${hasPer ? `<div class="filters"><label class="fsel"><small>Período</small><select id="per">${PERIODOS.map(([k, l]) => `<option value="${k}" ${k === stockPer ? 'selected' : ''}>${l}</option>`).join('')}</select></label>${stockTab !== 'desp' ? `<input class="search" id="q" placeholder="Buscar ingrediente…" value="${esc(stockQ)}" style="margin:0;max-width:280px">` : ''}</div>` : ''}
    <div id="sc"></div></div>`;
  const C = $('#sc', el);
  const [t0, t1] = stockRange(stockPer), dias = Math.max(0.25, (Math.min(t1, Date.now()) - t0) / 86400000);
  const filtra = () => { const t = ($('#q') ? $('#q').value : '').toLowerCase(); stockQ = t; $$('tr[data-f]', C).forEach(r => r.style.display = r.dataset.f.includes(t) ? '' : 'none'); };
  const norm = s => (s || '').toLowerCase();

  if (stockTab === 'insumos') {
    C.innerHTML = ins.length ? `<div class="filters"><input class="search" id="q" placeholder="Buscar ingrediente…" value="${esc(stockQ)}" style="margin:0;max-width:280px"><label class="chk"><input type="checkbox" id="solobajo" ${stockBajo ? 'checked' : ''}> Solo lo que hay que reponer</label></div>
      <div class="tbl-wrap"><table class="tbl click"><tr><th>Ingrediente</th><th class="hide-m">Categoría</th><th class="r">Stock actual</th><th class="r hide-m">Mínimo</th><th>Estado</th><th class="r hide-m">Costo</th></tr>${ins.map(i => { const [e, k] = estadoStock(i); const rep = k === 'bad' || k === 'warn';
        return `<tr data-i="${i.id}" data-f="${esc(norm(i.name + ' ' + (i.cat || '')))}" data-rep="${rep ? 1 : ''}" class="${k === 'bad' ? 'lowrow' : ''}"><td><b>${esc(i.name)}</b></td><td class="hide-m muted">${esc(i.cat || '—')}</td><td class="r"><b class="stk ${k}">${num(i.stock)}</b> <small class="muted">${esc(uAbbr(i.unit))}</small></td><td class="r hide-m muted">${i.min != null ? num(i.min) : '—'}</td><td><span class="pill ${k}">${e}</span></td><td class="r hide-m muted">${i.costo ? money(i.costo) : '—'}</td></tr>`; }).join('')}</table></div>`
      : `<div class="card"><h3>Todavía no hay ingredientes</h3><p class="muted">Cargá lo que usás para cocinar y vender (medallones, pan, queso, bebidas…). Después le asignás a cada producto su receta y el stock se descuenta solo al vender.</p>
        <div class="btns" style="justify-content:flex-start"><button class="btn pri" id="nuevo2">+ Ingrediente</button><button class="btn" id="imp2">Importar lista</button>${typeof SHIVOS_INSUMOS !== 'undefined' && /shivo/i.test(settings().local || '') ? `<button class="btn" id="fudo">Cargar los ingredientes de Shivo's (desde Fudo)</button>` : ''}</div></div>`;
    const apply = () => { const t = ($('#q') ? $('#q').value : '').toLowerCase(), sb = $('#solobajo') && $('#solobajo').checked; stockQ = t; stockBajo = !!sb; $$('tr[data-i]', C).forEach(r => r.style.display = (r.dataset.f.includes(t) && (!sb || r.dataset.rep)) ? '' : 'none'); };
    $('#q') && ($('#q').oninput = apply); $('#solobajo') && ($('#solobajo').onchange = apply); apply();
    $$('[data-i]', C).forEach(r => r.onclick = () => editInsumo(DB.get('insumos', r.dataset.i)));
    $('#nuevo2') && ($('#nuevo2').onclick = () => editInsumo({ unit: 'unidad', controlar: true })); $('#imp2') && ($('#imp2').onclick = importInsumos);
    $('#fudo') && ($('#fudo').onclick = cargarShivosInsumos);
  }

  if (stockTab === 'movs') {
    const st = stockStats(t0, t1).filter(s => s.i.controlar !== false);
    const cell = (n, u, pos) => n === 0 ? `<span class="muted">0 ${esc(uAbbr(u))}</span>` : `<span class="${n < 0 ? 'bad' : 'ok'}">${pos && n > 0 ? '+' : ''}${num(n)} ${esc(uAbbr(u))}</span>`;
    C.innerHTML = st.length ? `<h3 class="sech">Análisis de movimientos de inventario</h3><div class="tbl-wrap"><table class="tbl"><tr><th>Ingrediente / producto</th><th class="r">Inventario inicial</th><th class="r">Compras</th><th class="r">Ventas</th><th class="r">Desperdicios</th><th class="r hide-m">Conteo de inventario</th><th class="r hide-m">Ajustes manuales</th><th class="r">Inventario final</th></tr>${st.map(s => `<tr data-f="${esc(norm(s.i.name))}"><td><b>${esc(s.i.name)}</b></td><td class="r">${qty(s.inicial, s.i.unit)}</td><td class="r">${cell(s.compra, s.i.unit, 1)}</td><td class="r">${cell(s.venta, s.i.unit)}</td><td class="r">${cell(s.merma, s.i.unit)}</td><td class="r hide-m">${cell(s.conteo, s.i.unit, 1)}</td><td class="r hide-m">${cell(s.ajuste, s.i.unit, 1)}</td><td class="r"><b>${qty(s.final, s.i.unit)}</b></td></tr>`).join('')}</table></div><p class="muted">Los movimientos se guardan los últimos 30 días.</p>` : empty('Sin ingredientes todavía', 'Cargá ingredientes y recetas para ver los movimientos.');
    $('#q') && ($('#q').oninput = filtra); filtra();
  }

  if (stockTab === 'consumo') {
    const cubrir = 14;
    const rows = stockStats(t0, t1).filter(s => s.i.controlar !== false).map(s => { const cons = -s.venta / dias, stock = s.i.stock || 0, dr = cons > 0 ? stock / cons : Infinity; return { ...s, cons, stock, dr, quiebre: cons > 0 ? Date.now() + Math.max(0, dr) * 86400000 : null, sug: cons > 0 ? Math.max(0, Math.ceil(cons * cubrir - stock)) : 0 }; })
      .filter(r => r.cons > 0).sort((a, b) => a.dr - b.dr);
    C.innerHTML = rows.length ? `<h3 class="sech">Análisis de consumo</h3><div class="tbl-wrap"><table class="tbl"><tr><th>Ingrediente / producto</th><th class="r">Stock actual</th><th class="r">Consumo promedio</th><th class="r">Días restantes</th><th class="r hide-m">Fecha de quiebre</th><th class="r">Sugerencia de compra</th></tr>${rows.map(r => `<tr data-f="${esc(norm(r.i.name))}"><td><b>${esc(r.i.name)}</b></td><td class="r">${qty(r.stock, r.i.unit)}</td><td class="r">${num(r.cons)} ${esc(uAbbr(r.i.unit))}/día</td><td class="r"><b class="${r.dr <= 4 ? 'bad' : r.dr <= 10 ? 'warnc' : ''}">${r.dr <= 0 ? '0 días' : num(r.dr) + ' días'}</b></td><td class="r hide-m">${fecha(r.quiebre)}</td><td class="r">${r.sug ? `<b>${num(r.sug)} ${esc(uAbbr(r.i.unit))}</b>` : '<span class="muted">—</span>'}</td></tr>`).join('')}</table></div><p class="muted">Sugerencia: lo que falta para cubrir ${cubrir} días al ritmo de consumo del período.</p>`
      : empty('Todavía no hay consumo para analizar', 'Aparece cuando se cierran ventas de productos que tienen receta.');
    $('#q') && ($('#q').oninput = filtra); filtra();
  }

  if (stockTab === 'desp') {
    const mv = DB.list('stockmov').filter(m => m.tipo === 'merma' && m.t >= t0 && m.t < t1);
    const motivo = {}, ing = {};
    mv.forEach(m => { const i = DB.get('insumos', m.ins); const c = i ? (i.costo || 0) * Math.abs(m.qty) : 0; (motivo[m.ref || 'Sin motivo'] = motivo[m.ref || 'Sin motivo'] || { n: 0, c: 0 }); motivo[m.ref || 'Sin motivo'].n++; motivo[m.ref || 'Sin motivo'].c += c; const k = i?.name || '?'; ing[k] = ing[k] || { q: 0, u: i?.unit, c: 0 }; ing[k].q += Math.abs(m.qty); ing[k].c += c; });
    C.innerHTML = mv.length ? `<div class="two"><div class="card"><h3>Desperdicios por motivo</h3>${Object.entries(motivo).sort((a, b) => b[1].c - a[1].c || b[1].n - a[1].n).map(([k, v]) => `<div class="row"><span>${esc(k)}</span><span class="muted">${v.n} ${v.n === 1 ? 'registro' : 'registros'}</span><b>${v.c ? money(v.c) : ''}</b></div>`).join('')}</div>
      <div class="card"><h3>Desperdicios por ingrediente</h3>${Object.entries(ing).sort((a, b) => b[1].c - a[1].c).map(([k, v]) => `<div class="row"><span>${esc(k)}</span><span class="muted">${qty(v.q, v.u)}</span><b>${v.c ? money(v.c) : ''}</b></div>`).join('')}</div></div>`
      : empty('Sin desperdicios en este período', 'Cuando se tira o se echa a perder algo, registralo con “Registrar desperdicio”.');
  }

  if (stockTab === 'recetas') {
    const prods = DB.list('prods').filter(p => p.active !== false && !p.libre), cats = DB.list('cats').sort((a, b) => (a.pos || 0) - (b.pos || 0));
    const sinR = prods.filter(p => !(p.receta || []).length);
    const txt = p => (p.receta || []).map(r => { const x = DB.get('insumos', r.ins); return num(r.qty) + ' × ' + (x ? x.name : '?'); }).join(' · ');
    C.innerHTML = `<p class="muted">La receta dice qué ingredientes consume cada producto. Cuando se cierra una venta, se descuentan solos. ${sinR.length ? `<b>${sinR.length} de ${prods.length} productos todavía no tienen receta</b> (no descuentan nada).` : 'Todos los productos tienen receta.'}</p>
      <input class="search" id="q" placeholder="Buscar producto…" value="${esc(stockQ)}"><div class="tbl-wrap"><table class="tbl click"><tr><th>Producto</th><th>Receta</th><th class="r hide-m">Costo</th></tr>${cats.map(c => { const l = prods.filter(p => p.cat === c.id); return l.length ? `<tr class="grp-h" data-f="${esc(norm(c.name))}"><td colspan="3"><b>${esc(c.name)}</b></td></tr>` + l.map(p => `<tr data-pr="${p.id}" data-f="${esc(norm(p.name + ' ' + c.name))}"><td><b>${esc(p.name)}</b></td><td>${(p.receta || []).length ? `<span class="muted">${esc(txt(p))}</span>` : '<span class="pill warn">Sin receta</span>'}</td><td class="r hide-m muted">${(p.receta || []).length ? money(prodCost(p)) : '—'}</td></tr>`).join('') : ''; }).join('')}</table></div>`;
    $('#q') && ($('#q').oninput = () => { const t = $('#q').value.toLowerCase(); stockQ = t; let head = null, any = false; const flush = () => { if (head) head.style.display = any ? '' : 'none'; }; $$('tr.grp-h, tr[data-pr]', C).forEach(r => { if (r.classList.contains('grp-h')) { flush(); head = r; any = false; } else { const ok = r.dataset.f.includes(t); r.style.display = ok ? '' : 'none'; if (ok) any = true; } }); flush(); }); $('#q') && $('#q').oninput();
    $$('[data-pr]', C).forEach(r => r.onclick = () => editReceta(DB.get('prods', r.dataset.pr)));
  }

  if (stockTab === 'compra') {
    const l = ctl.filter(i => i.min != null && (i.stock || 0) <= (i.max || i.min * 2 || 0));
    const provs = Object.fromEntries(DB.list('proveedores').map(p => [p.id, p]));
    const by = {}; l.forEach(i => (by[i.prov || ''] = by[i.prov || ''] || []).push(i));
    C.innerHTML = l.length ? Object.entries(by).map(([pid, items]) => `<div class="card"><h3>${esc(provs[pid]?.name || 'Sin proveedor asignado')}</h3>${items.map(i => `<div class="row"><span>${esc(i.name)}</span><span class="muted">tenés ${qty(i.stock, i.unit)}</span><b>pedir ${qty(Math.max(0, (i.max || i.min * 2) - (i.stock || 0)), i.unit)}</b></div>`).join('')}
      ${provs[pid]?.tel ? `<a class="btn sm" target="_blank" rel="noopener" href="https://wa.me/${provs[pid].tel.replace(/\D/g, '')}?text=${encodeURIComponent('Hola! Pedido de ' + settings().local + ':\n' + items.map(i => '- ' + num(Math.max(0, (i.max || i.min * 2) - (i.stock || 0))) + ' ' + i.unit + ' ' + i.name).join('\n'))}">Enviar por WhatsApp</a>` : ''}</div>`).join('') : empty('Nada para reponer', 'Cuando un ingrediente baja del mínimo aparece acá, agrupado por proveedor.');
  }

  $$('[data-tab]', el).forEach(b => b.onclick = () => { stockTab = b.dataset.tab; stockQ = ''; render(); });
  $('#per') && ($('#per').onchange = e => { stockPer = e.target.value; render(); });
  $('#nuevo').onclick = () => editInsumo({ unit: 'unidad', controlar: true });
  $('#imp').onclick = importInsumos;
  $('#merma').onclick = () => ask('Registrar desperdicio', [{ name: 'ins', label: 'Ingrediente', type: 'select', options: ins.map(i => [i.id, i.name + ' (' + uAbbr(i.unit) + ')']) }, { name: 'q', label: 'Cantidad que se perdió', type: 'number', step: 'any', inputmode: 'decimal' }, { name: 'm', label: 'Motivo', type: 'select', options: MOTIVOS }], v => { if (!+v.q) return false; moveStock(v.ins, -Math.abs(+v.q), 'merma', v.m); toast('Desperdicio registrado'); });
  $('#conteo').onclick = () => modal(`<h3>Conteo de inventario</h3><p class="muted">Poné lo que contaste. Lo que dejes vacío no se toca; lo que cargues queda como stock actual.</p><div class="tbl-wrap" style="max-height:55vh"><table class="tbl plain">${ctl.map(i => `<tr><td>${esc(i.name)}</td><td class="muted r">sistema ${qty(i.stock, i.unit)}</td><td><input data-c="${i.id}" type="number" step="any" inputmode="decimal" style="width:90px" placeholder="contado"></td></tr>`).join('') || '<tr><td class="muted">Todavía no hay ingredientes.</td></tr>'}</table></div><div class="btns"><button class="btn ghost" data-close>Cancelar</button><button class="btn pri" id="ok">Guardar conteo</button></div>`, (m, close) => {
    $('#ok', m).onclick = () => { let n = 0; $$('[data-c]', m).forEach(x => { if (x.value === '') return; const i = DB.get('insumos', x.dataset.c); const d = +x.value - (i.stock || 0); if (d) { moveStock(i.id, d, 'conteo', 'Conteo de inventario'); n++; } }); close(); toast(n + ' ingredientes ajustados'); };
  });
};
// receta de un producto: ingredientes y cantidad que consume cada unidad vendida
function editReceta(p) {
  const ins = DB.list('insumos').sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));
  if (!ins.length) return toast('Primero cargá los ingredientes', 1);
  let rows = (p.receta || []).map(r => ({ ...r }));
  const others = DB.list('prods').filter(x => x.id !== p.id && (x.receta || []).length);
  modal(`<h3>Receta · ${esc(p.name)}</h3><p class="muted">Lo que se descuenta del stock por cada ${esc(p.name)} que se vende.</p><div id="rr"></div>
    <div class="row" style="gap:8px;flex-wrap:wrap;margin:8px 0"><button type="button" class="btn sm" id="radd">+ Ingrediente</button>${others.length ? `<select id="rcopy" style="max-width:240px"><option value="">Copiar receta de…</option>${others.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select>` : ''}</div>
    <p class="muted" id="rcost"></p>
    <div class="btns"><button class="btn ghost" data-close>Cancelar</button><button class="btn pri" id="ok">Guardar</button></div>`, (m, close) => {
    const draw = () => {
      $('#rr', m).innerHTML = rows.map((r, i) => `<div class="row rec"><select data-ri="${i}" style="flex:1;min-width:0">${ins.map(x => `<option value="${x.id}" ${x.id === r.ins ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select><input data-rq="${i}" type="number" step="any" inputmode="decimal" value="${r.qty ?? 1}" style="width:80px"><span class="muted" data-ru="${i}">${esc(uAbbr(DB.get('insumos', r.ins)?.unit))}</span><button type="button" class="btn ghost sm" data-rx="${i}">×</button></div>`).join('') || '<p class="muted">Sin ingredientes todavía.</p>';
      $$('[data-ri]', m).forEach(x => x.onchange = () => { rows[+x.dataset.ri].ins = x.value; $('[data-ru="' + x.dataset.ri + '"]', m).textContent = uAbbr(DB.get('insumos', x.value)?.unit); cost(); });
      $$('[data-rq]', m).forEach(x => x.oninput = () => { rows[+x.dataset.rq].qty = +x.value || 0; cost(); });
      $$('[data-rx]', m).forEach(x => x.onclick = () => { rows.splice(+x.dataset.rx, 1); draw(); });
      cost();
    };
    const cost = () => { const c = sum(rows, r => (DB.get('insumos', r.ins)?.costo || 0) * (r.qty || 0)); $('#rcost', m).textContent = c ? 'Costo de ingredientes: ' + money(c) + (p.price ? ' · margen ' + Math.round((1 - c / p.price) * 100) + '%' : '') : ''; };
    $('#radd', m).onclick = () => { rows.push({ ins: ins[0].id, qty: 1 }); draw(); };
    $('#rcopy', m) && ($('#rcopy', m).onchange = e => { const o = DB.get('prods', e.target.value); if (o) { rows = (o.receta || []).map(r => ({ ...r })); draw(); } });
    $('#ok', m).onclick = () => { DB.put('prods', { ...p, receta: rows.filter(r => r.ins && +r.qty > 0).map(r => ({ ins: r.ins, qty: +r.qty })) }); close(); toast('Receta guardada'); };
    draw();
  });
}
// importar ingredientes desde una planilla (CSV): nombre; unidad; stock; mínimo; costo; categoría
function importInsumos() {
  modal(`<h3>Importar ingredientes</h3><p class="muted">Subí un CSV con estas columnas: <b>nombre; unidad; stock; mínimo; costo; categoría</b> (las últimas son opcionales). Los que ya existen con el mismo nombre se actualizan.</p>
    <div class="row opts"><label class="btn sm" for="ifile">Elegir archivo CSV…</label><input type="file" id="ifile" accept=".csv,.tsv,.txt,text/csv,text/plain" hidden><span class="muted" id="iname"></span></div>
    <textarea id="itxt" rows="6" placeholder="Hamburguesa 120g;unidad;300;100;900;Carnes" style="width:100%;margin-top:8px"></textarea>
    <div class="btns"><button class="btn ghost" data-close>Cancelar</button><button class="btn pri" id="ok">Importar</button></div>`, (m, close) => {
    $('#ifile', m).onchange = e => { const f = e.target.files[0]; if (!f) return; $('#iname', m).textContent = f.name; const r = new FileReader(); r.onload = () => $('#itxt', m).value = r.result; r.readAsText(f); };
    $('#ok', m).onclick = () => {
      const lines = $('#itxt', m).value.split(/\r?\n/).map(l => l.trim()).filter(Boolean); let n = 0, u = 0;
      lines.forEach((l, k) => {
        const sep = l.includes(';') ? ';' : l.includes('\t') ? '\t' : ',', c = l.split(sep).map(x => x.trim().replace(/^"|"$/g, ''));
        if (!c[0] || (k === 0 && /^(nombre|ingrediente|insumo)$/i.test(c[0]))) return;
        const f = x => x === undefined || x === '' ? null : +String(x).replace(/\./g, '').replace(',', '.');
        const ex = DB.list('insumos').find(i => i.name.toLowerCase() === c[0].toLowerCase());
        const data = { name: c[0], unit: c[1] || 'unidad', stock: f(c[2]) || 0, min: f(c[3]), costo: f(c[4]) || 0, cat: c[5] || '', controlar: true };
        if (ex) { DB.put('insumos', { ...ex, ...data, stock: ex.stock }); u++; if (data.stock !== (ex.stock || 0)) moveStock(ex.id, data.stock - (ex.stock || 0), 'ajuste', 'Importación'); }
        else { DB.put('insumos', { ...data, max: data.min != null ? data.min * 3 : null }); n++; }
      });
      close(); toast(n + ' nuevos' + (u ? ' · ' + u + ' actualizados' : '')); render();
    };
  });
}
// carga única de la lista real de ingredientes de Shivo's (tomada de Fudo, 26/12/2026) y enlace de bebidas con la carta
function cargarShivosInsumos() {
  confirmBox('¿Cargar los ' + SHIVOS_INSUMOS.length + " ingredientes de Shivo's, con el stock de Fudo del 26/12?", () => {
    let n = 0, v = 0;
    SHIVOS_INSUMOS.forEach(([name, stock, min, cat, ctl]) => {
      if (DB.list('insumos').some(i => i.name.toLowerCase() === name.toLowerCase())) return;
      DB.put('insumos', { name, unit: 'unidad', costo: 0, stock, min, max: min != null ? min * 3 : null, cat, controlar: !!ctl }); n++;
    });
    const norm = s => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    DB.list('prods').forEach(p => {
      if ((p.receta || []).length) return;
      const target = SHIVOS_VINCULOS[p.name]; if (!target) return;
      const ing = DB.list('insumos').find(i => norm(i.name) === norm(target)); if (!ing) return;
      DB.put('prods', { ...p, receta: [{ ins: ing.id, qty: 1 }] }); v++;
    });
    toast(n + ' ingredientes cargados' + (v ? ' · ' + v + ' bebidas enlazadas' : '')); render();
  }, 'Cargar');
}
function editInsumo(i) {
  const provs = DB.list('proveedores');
  ask(i.id ? i.name : 'Nuevo ingrediente', [
    { name: 'name', label: 'Nombre', value: i.name || '' },
    { name: 'cat', label: 'Categoría', value: i.cat || '', ph: 'Carnes, panificados, bebidas…' },
    { name: 'unit', label: 'Unidad', type: 'select', options: ['unidad', 'kg', 'g', 'litro', 'ml', 'paquete', 'caja', 'feta', 'porción'], value: i.unit, half: 1 },
    { name: 'costo', label: 'Costo por unidad', type: 'number', step: 'any', inputmode: 'decimal', value: i.costo ?? '', half: 1 },
    { name: 'stock', label: i.id ? 'Stock actual (usá conteo para ajustar)' : 'Stock inicial', type: 'number', step: 'any', inputmode: 'decimal', value: i.stock ?? 0, half: 1 },
    { name: 'min', label: 'Stock mínimo (alerta)', type: 'number', step: 'any', inputmode: 'decimal', value: i.min ?? '', half: 1 },
    { name: 'max', label: 'Stock ideal (para pedir)', type: 'number', step: 'any', inputmode: 'decimal', value: i.max ?? '', half: 1 },
    { name: 'prov', label: 'Proveedor habitual', type: 'select', options: [['', '—']].concat(provs.map(p => [p.id, p.name])), value: i.prov || '', half: 1 },
    { name: 'controlar', label: 'Controlar stock', type: 'select', options: [['1', 'Sí'], ['', 'No']], value: i.controlar ? '1' : '' }
  ], v => {
    if (!v.name.trim()) return false;
    const st = +v.stock || 0;
    const o = DB.put('insumos', { ...i, name: v.name.trim(), cat: v.cat.trim(), unit: v.unit, costo: +v.costo || 0, min: v.min === '' ? null : +v.min, max: v.max === '' ? null : +v.max, prov: v.prov, controlar: !!v.controlar, stock: i.id ? i.stock : st });
    if (i.id && st !== (i.stock || 0)) moveStock(o.id, st - (i.stock || 0), 'ajuste', 'Edición manual');
  });
}

/* ───────── compras, gastos y proveedores ───────── */
let compTab = 'compras';
VIEWFN.compras = el => {
  const s = settings();
  const provs = DB.list('proveedores').sort((a, b) => a.name.localeCompare(b.name));
  const pmap = Object.fromEntries(provs.map(p => [p.id, p]));
  const d1 = dayKey(Date.now() - 30 * 86400000), hoy = dayKey(Date.now());
  const compras = (between('compras', 't', d1, hoy, () => route.v === 'compras' && render()) || []).sort((a, b) => b.t - a.t);
  const gastos = (between('gastos', 't', d1, hoy, () => route.v === 'compras' && render()) || []).sort((a, b) => b.t - a.t);
  const deudaProv = id => sum(DB.list('compras').filter(c => c.prov === id), c => c.total - (c.pagado || 0));
  el.innerHTML = `<div class="page"><div class="bar"><div><h2>Compras y gastos</h2><p class="muted">Últimos 30 días: compras ${money(sum(compras, c => c.total))} · gastos ${money(sum(gastos, g => g.monto))}</p></div>
    <div class="quick"><button class="btn pri" id="ncomp">+ Compra</button><button class="btn" id="ngasto">+ Gasto</button><button class="btn ghost" id="nprov">+ Proveedor</button></div></div>
    ${tabs([['compras', 'Compras'], ['gastos', 'Gastos'], ['provs', 'Proveedores']], compTab)}<div id="cc"></div></div>`;
  const C = $('#cc', el);
  if (compTab === 'compras') C.innerHTML = `<div class="tbl-wrap"><table class="tbl click"><tr><th>Fecha</th><th>Proveedor</th><th class="hide-m">Detalle</th><th class="r">Total</th><th class="r">Estado</th></tr>${compras.map(c => `<tr data-c="${c.id}"><td>${fecha(c.t)}</td><td>${esc(pmap[c.prov]?.name || c.provName || '—')}</td><td class="muted hide-m">${esc((c.items || []).map(i => num(i.qty) + ' ' + (DB.get('insumos', i.ins)?.name || i.n || '')).join(', ').slice(0, 70))}${c.factura ? ' · Fc ' + esc(c.factura) : ''}</td><td class="r">${money(c.total)}</td><td class="r">${(c.pagado || 0) >= c.total ? '<span class="pill ok">pagada</span>' : `<span class="pill warn">debe ${money(c.total - (c.pagado || 0))}</span>`}</td></tr>`).join('') || `<tr><td colspan="5">${empty('Sin compras cargadas', 'Al cargar una compra con insumos, el stock y los costos se actualizan solos.')}</td></tr>`}</table></div>`;
  if (compTab === 'gastos') {
    const gc = {}; gastos.forEach(g => gc[g.cat] = (gc[g.cat] || 0) + g.monto);
    C.innerHTML = `${gastos.length ? `<div class="card">${bars(Object.entries(gc).sort((a, b) => b[1] - a[1]), sum(gastos, g => g.monto))}</div>` : ''}<div class="tbl-wrap"><table class="tbl click"><tr><th>Fecha</th><th>Categoría</th><th>Detalle</th><th class="hide-m">Medio</th><th class="r">Monto</th></tr>${gastos.map(g => `<tr data-g="${g.id}"><td>${fecha(g.t)}</td><td>${esc(g.cat)}</td><td>${esc(g.desc || '')}${g.prov ? ' · ' + esc(pmap[g.prov]?.name || '') : ''}</td><td class="muted hide-m">${esc(g.medio || '')}${g.deCaja ? ' (caja)' : ''}</td><td class="r">${money(g.monto)}</td></tr>`).join('') || `<tr><td colspan="5">${empty('Sin gastos cargados')}</td></tr>`}</table></div>`;
  }
  if (compTab === 'provs') C.innerHTML = `<div class="grid-cards">${provs.map(p => { const d = deudaProv(p.id); return `<div class="card click" data-p="${p.id}"><b>${esc(p.name)}</b><span class="muted">${esc(p.cat || '')}</span><small>${esc(p.tel || '')} ${esc(p.cuit ? '· CUIT ' + p.cuit : '')}</small>${d > 0 ? `<span class="pill warn">Le debés ${money(d)}</span>` : '<span class="pill ok">Al día</span>'}</div>`; }).join('') || empty('Sin proveedores')}</div>`;
  $$('[data-tab]', el).forEach(b => b.onclick = () => { compTab = b.dataset.tab; render(); });
  $('#nprov').onclick = () => editProv({});
  $$('[data-p]', C).forEach(b => b.onclick = () => verProv(DB.get('proveedores', b.dataset.p)));
  $('#ngasto').onclick = () => editGasto({});
  $$('[data-g]', C).forEach(r => r.onclick = () => editGasto(DB.get('gastos', r.dataset.g)));
  $('#ncomp').onclick = () => editCompra({});
  $$('[data-c]', C).forEach(r => r.onclick = () => editCompra(DB.get('compras', r.dataset.c)));
};
function editProv(p) {
  ask(p.id ? p.name : 'Nuevo proveedor', [{ name: 'name', label: 'Nombre', value: p.name || '' }, { name: 'cat', label: 'Rubro', value: p.cat || '', ph: 'Carnicería, verdulería, bebidas…' }, { name: 'tel', label: 'Teléfono / WhatsApp', type: 'tel', value: p.tel || '' }, { name: 'cuit', label: 'CUIT', value: p.cuit || '' }, { name: 'nota', label: 'Notas (días de entrega, contacto…)', type: 'textarea', value: p.nota || '' }],
    v => { if (!v.name.trim()) return false; DB.put('proveedores', { ...p, ...v, name: v.name.trim() }); });
}
function verProv(p) {
  const cs = DB.list('compras').filter(c => c.prov === p.id).sort((a, b) => b.t - a.t);
  const deuda = sum(cs, c => c.total - (c.pagado || 0));
  modal(`<h3>${esc(p.name)}</h3><p class="muted">${esc(p.cat || '')} ${esc(p.tel || '')} ${esc(p.cuit || '')}</p>${p.nota ? `<p>${esc(p.nota)}</p>` : ''}
    <div class="kpis"><div class="kpi"><small>Comprado (total)</small><b>${money(sum(cs, c => c.total))}</b></div><div class="kpi"><small>Saldo a pagar</small><b class="${deuda > 0 ? 'bad' : ''}">${money(deuda)}</b></div></div>
    <table class="tbl plain">${cs.slice(0, 20).map(c => `<tr><td>${fecha(c.t)}</td><td>${esc(c.factura || '')}</td><td class="r">${money(c.total)}</td><td class="r">${(c.pagado || 0) >= c.total ? 'pagada' : 'debe ' + money(c.total - (c.pagado || 0))}</td></tr>`).join('')}</table>
    <div class="btns"><button class="btn ghost" id="ed">Editar datos</button>${deuda > 0 ? '<button class="btn" id="pg">Registrar pago</button>' : ''}${p.tel ? `<a class="btn" target="_blank" rel="noopener" href="https://wa.me/${p.tel.replace(/\D/g, '')}">WhatsApp</a>` : ''}<button class="btn ghost" data-close>Cerrar</button></div>`, (m, close) => {
    $('#ed', m).onclick = () => { close(); editProv(p); };
    $('#pg', m) && ($('#pg', m).onclick = () => { close(); ask('Pago a ' + p.name, [{ name: 'monto', label: 'Monto', type: 'number', value: deuda }, { name: 'medio', label: 'Medio', type: 'select', options: ['Transferencia', 'Efectivo', 'Cheque', 'Otro'] }], v => {
      let resto = +v.monto || 0;
      cs.slice().reverse().forEach(c => { const d = c.total - (c.pagado || 0); if (d > 0 && resto > 0) { const x = Math.min(d, resto); resto -= x; DB.put('compras', { ...c, pagado: (c.pagado || 0) + x }); } });
      if (v.medio === 'Efectivo' && openCash()) DB.put('moves', { cajaId: openCash().id, tipo: 'egreso', monto: +v.monto, concepto: 'Pago a ' + p.name, t: Date.now(), por: ME.name });
      toast('Pago registrado');
    }); });
  });
}
function editGasto(g) {
  const s = settings(), provs = DB.list('proveedores');
  ask(g.id ? 'Editar gasto' : 'Nuevo gasto', [
    { name: 'cat', label: 'Categoría', type: 'select', options: s.catGastos, value: g.cat },
    { name: 'monto', label: 'Monto', type: 'number', inputmode: 'numeric', value: g.monto ?? '' },
    { name: 'desc', label: 'Detalle', value: g.desc || '' },
    { name: 'fecha', label: 'Fecha', type: 'date', value: dayKey(g.t || Date.now()) },
    { name: 'medio', label: 'Medio de pago', type: 'select', options: ['Transferencia', 'Efectivo (de caja)', 'Efectivo (aparte)', 'Débito automático', 'Tarjeta', 'Otro'], value: g.medio },
    { name: 'prov', label: 'Proveedor (opcional)', type: 'select', options: [['', '—']].concat(provs.map(p => [p.id, p.name])), value: g.prov || '' }
  ], v => {
    if (!+v.monto) return false;
    const t = v.fecha === dayKey(Date.now()) ? (g.t || Date.now()) : dayStart(v.fecha) + 12 * 3600000;
    const deCaja = v.medio === 'Efectivo (de caja)';
    if (deCaja && !g.id) { const c = openCash(); if (c) DB.put('moves', { cajaId: c.id, tipo: 'egreso', monto: +v.monto, concepto: v.cat + ' ' + v.desc, t: Date.now(), por: ME.name }); }
    DB.put('gastos', { ...g, cat: v.cat, monto: +v.monto, desc: v.desc, t, medio: v.medio, prov: v.prov, deCaja, por: g.por || ME.name });
  }, 'Guardar', g.id ? '<button type="button" class="btn ghost danger-t" onclick="this.closest(\'.modal-bg\').remove();confirmBox(\'¿Borrar gasto?\',()=>DB.del(\'gastos\',\'' + g.id + '\'),\'Borrar\')">Borrar gasto</button>' : '');
}
function editCompra(c) {
  const provs = DB.list('proveedores'), ins = DB.list('insumos').sort((a, b) => a.name.localeCompare(b.name));
  let items = (c.items || []).map(i => ({ ...i }));
  const ro = !!c.id;
  modal(`<h3>${ro ? 'Compra ' + fecha(c.t) : 'Nueva compra'}</h3><form class="form grid2">
    <label>Proveedor<select name="prov" ${ro ? 'disabled' : ''}><option value="">—</option>${provs.map(p => `<option value="${p.id}" ${p.id === c.prov ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
    <label>N° factura / remito<input name="factura" value="${esc(c.factura || '')}"></label>
    <div class="full"><h4>Insumos comprados</h4><div id="ci"></div>${ro ? '' : `${ins.length ? `<div class="row"><select id="ii">${ins.map(i => `<option value="${i.id}">${esc(i.name)} (${esc(i.unit)})</option>`).join('')}</select><input id="iq" type="number" step="any" placeholder="Cant." style="max-width:80px"><input id="ip" type="number" step="any" placeholder="$ total" style="max-width:110px"><button type="button" class="btn sm" id="iadd">+</button></div>` : '<p class="muted">Sin insumos: cargá el total abajo o creá insumos en Stock.</p>'}`}</div>
    <label>Total<input name="total" type="number" inputmode="numeric" value="${c.total ?? ''}" ${ro ? 'readonly' : ''}></label>
    <label>Pagado<input name="pagado" type="number" inputmode="numeric" value="${c.pagado ?? ''}" placeholder="vacío = pagado todo"></label>
    <label>Medio<select name="medio"><option>Transferencia</option><option>Efectivo (de caja)</option><option>Efectivo (aparte)</option><option>Cuenta corriente</option></select></label>
    <label>Fecha<input name="fecha" type="date" value="${dayKey(c.t || Date.now())}" ${ro ? 'readonly' : ''}></label>
    <div class="btns full">${ro && can('anular') ? '<button type="button" class="btn ghost danger-t" id="del">Borrar</button>' : ''}<button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn pri">Guardar</button></div></form>`, (m, close) => {
    const draw = () => {
      $('#ci', m).innerHTML = items.map((it, i) => { const x = DB.get('insumos', it.ins); return `<div class="row rec"><span>${esc(x?.name || it.n || '?')}</span><span class="muted">${num(it.qty)} ${esc(x?.unit || '')} · ${money(it.costo * it.qty)} (${money(it.costo)}/${esc(x?.unit || 'u')})</span>${ro ? '' : `<button type="button" class="btn ghost sm" data-x="${i}">×</button>`}</div>`; }).join('');
      $$('[data-x]', m).forEach(b => b.onclick = () => { items.splice(+b.dataset.x, 1); draw(); });
      if (!ro && items.length) $('[name=total]', m).value = Math.round(sum(items, i => i.costo * i.qty));
    };
    draw();
    $('#iadd', m) && ($('#iadd', m).onclick = () => { const q = +$('#iq', m).value, p = +$('#ip', m).value; if (!q || !p) return toast('Poné cantidad y precio total', 1); items.push({ ins: $('#ii', m).value, qty: q, costo: p / q }); $('#iq', m).value = $('#ip', m).value = ''; draw(); });
    $('form', m).onsubmit = e => {
      e.preventDefault(); const f = new FormData(e.target);
      const total = +f.get('total') || 0; if (!total) return toast('Falta el total', 1);
      const pagado = f.get('medio') === 'Cuenta corriente' ? (+f.get('pagado') || 0) : (f.get('pagado') === '' ? total : +f.get('pagado'));
      if (ro) { DB.put('compras', { ...c, factura: f.get('factura'), pagado }); close(); return; }
      const t = f.get('fecha') === dayKey(Date.now()) ? Date.now() : dayStart(f.get('fecha')) + 12 * 3600000;
      const prov = f.get('prov');
      const cp = DB.put('compras', { prov, provName: DB.get('proveedores', prov)?.name || '', factura: f.get('factura'), items, total, pagado, medio: f.get('medio'), t, por: ME.name });
      items.forEach(it => moveStock(it.ins, it.qty, 'compra', (DB.get('proveedores', prov)?.name || 'Compra') + (cp.factura ? ' Fc ' + cp.factura : ''), it.costo));
      if (f.get('medio') === 'Efectivo (de caja)' && openCash()) DB.put('moves', { cajaId: openCash().id, tipo: 'egreso', monto: pagado, concepto: 'Compra ' + (cp.provName || ''), t: Date.now(), por: ME.name });
      close(); toast('Compra guardada' + (items.length ? ' · stock actualizado' : ''));
    };
    $('#del', m) && ($('#del', m).onclick = () => { close(); confirmBox('¿Borrar compra? (el stock no se revierte)', () => DB.del('compras', c.id), 'Borrar'); });
  }, true);
}
