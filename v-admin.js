/* Morfi · administración: carta, stock, compras y gastos */
'use strict';

/* ───────── carta (productos, categorías, grupos modificadores) · armada como Productos de Fudo ───────── */
let cartaTab = 'prods', pSel = null, pDraft = null, pf = { cat: '', q: '', inact: true }, mSel = null, mDraft = null, mQ = '';
const clone = o => JSON.parse(JSON.stringify(o));
const byName = (a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' });
const draftGroup = g => ({ id: g.id, name: g.name, min: g.min || 0, max: g.max || 9, opts: g.opts.map(o => ({ n: o.n, p: o.p || 0, ...(o.ins ? { ins: o.ins, q: o.q || 1 } : {}), ...(o.rec ? { rec: o.rec } : {}), ...(o.max > 0 ? { max: o.max } : {}) })) });
function startDraft(sel) {
  if (sel === 'new') {
    const cats = DB.list('cats').sort((a, b) => a.pos - b.pos);
    pDraft = { _for: 'new', name: '', price: '', cat: (pf.cat && pf.cat !== '__none' ? pf.cat : '') || cats[0]?.id || '', desc: '', station: settings().estaciones[0], img: '', code: '', active: true, online: true, fav: false, libre: false, sellAlone: true, receta: [], groups: [] };
  } else {
    const p = DB.get('prods', sel);
    if (!p) { pSel = null; pDraft = null; return; }
    pDraft = { ...clone(p), _for: sel, price: p.price ?? '', code: p.code || '', sellAlone: p.sellAlone !== false, receta: clone(p.receta || []), groups: (p.mods || []).map(id => DB.get('mods', id)).filter(Boolean).map(g => { const d = draftGroup(g); if (/^Extras · /.test(g.name || '') && DB.list('prods').filter(x => (x.mods || []).includes(g.id)).length <= 1) d.auto = true; return d; }) };
  }
}

/* editor de opciones de un grupo (nombre, cuánto suma, ingrediente que descuenta): lo usan la ficha del producto y la pantalla de grupos */
function optsHtml(g, ins) {
  return g.opts.map((o, oi) => `<div class="xrow"><input data-xn="${oi}" value="${esc(o.n)}" placeholder="Ej: Extra cheddar" autocomplete="off"><input data-xp="${oi}" type="number" inputmode="numeric" value="${o.p || ''}" placeholder="$ 0"><button type="button" class="btn ghost sm" data-xd="${oi}" aria-label="Quitar">×</button><div class="xlink">${o.rec ? `<span class="muted" style="flex:1;font-size:12px" title="Esta opción descuenta varios ingredientes (receta propia)">Descuenta ${o.rec.length} ingredientes (receta)</span>` : ins.length ? `<select data-xi="${oi}" aria-label="Ingrediente que descuenta"><option value="">No descuenta stock</option>${ins.map(x => `<option value="${x.id}" ${x.id === o.ins ? 'selected' : ''}>Descuenta: ${esc(x.name)}</option>`).join('')}</select>${o.ins ? `<input data-xq="${oi}" type="number" step="any" inputmode="decimal" value="${o.q || 1}" title="Cantidad que descuenta" aria-label="Cantidad">` : ''}` : '<span class="muted" style="flex:1"></span>'}<input data-xm="${oi}" type="number" min="1" inputmode="numeric" value="${o.max || ''}" placeholder="máx." title="Máximo de esta opción por producto (vacío = sin tope). Ej: cheddar extra máx. 4" aria-label="Máximo de esta opción"></div></div>`).join('') + '<button type="button" class="link" data-xa>+ Agregar otra opción</button>';
}
function bindOpts(box, g, again) {
  $$('[data-xn]', box).forEach(x => x.oninput = () => g.opts[+x.dataset.xn].n = x.value);
  $$('[data-xp]', box).forEach(x => x.oninput = () => g.opts[+x.dataset.xp].p = +x.value || 0);
  $$('[data-xi]', box).forEach(x => x.onchange = () => { const o = g.opts[+x.dataset.xi]; if (x.value) { o.ins = x.value; o.q = o.q || 1; } else { delete o.ins; delete o.q; } again(); });
  $$('[data-xq]', box).forEach(x => x.oninput = () => g.opts[+x.dataset.xq].q = +x.value || 1);
  $$('[data-xm]', box).forEach(x => x.oninput = () => { const o = g.opts[+x.dataset.xm]; +x.value > 0 ? o.max = Math.floor(+x.value) : delete o.max; });
  $$('[data-xd]', box).forEach(x => x.onclick = () => { g.opts.splice(+x.dataset.xd, 1); again(); });
  const a = $('[data-xa]', box); a && (a.onclick = () => { g.opts.push({ n: '', p: 0 }); again('last'); });
}
const cleanOpts = g => g.opts.filter(o => (o.n || '').trim()).map(o => ({ n: o.n.trim(), p: +o.p || 0, ...(o.ins ? { ins: o.ins, q: +o.q || 1 } : {}), ...(o.rec ? { rec: o.rec } : {}), ...(o.max > 0 ? { max: +o.max } : {}) }));

VIEWFN.productos = el => {
  const cats = DB.list('cats').sort((a, b) => a.pos - b.pos);
  const prods = DB.list('prods').sort((a, b) => a.pos - b.pos);
  const mods = DB.list('mods').sort(byName);
  const edit = can('stock');
  const subtabs = tabs([['prods', 'Productos'], ['cats', 'Cat. de productos'], ['mods', 'Grupos modificadores']], cartaTab);
  const used = id => prods.filter(p => (p.mods || []).includes(id)).length;

  if (cartaTab === 'prods') {
    if (pSel && (!pDraft || pDraft._for !== pSel)) startDraft(pSel);
    const catOf = id => cats.find(c => c.id === id);
    const nCat = id => prods.filter(p => p.cat === id).length;
    const sinCat = prods.filter(p => !catOf(p.cat));
    const inPage = !!(pSel && pDraft && edit);
    const rail = `<nav class="rail" id="rail"><button type="button" data-cat="" class="${!pf.cat ? 'on' : ''}"><span>Todas</span><i>${prods.length}</i></button>${cats.map(c => `<button type="button" data-cat="${c.id}" class="${pf.cat === c.id ? 'on' : ''}"><span>${esc(c.name)}</span><i>${nCat(c.id)}</i></button>`).join('')}${sinCat.length ? `<button type="button" data-cat="__none" class="${pf.cat === '__none' ? 'on' : ''}"><span>Sin categoría</span><i>${sinCat.length}</i></button>` : ''}</nav>`;
    let main;
    if (inPage) main = `<section class="pmain"><div class="ppage" id="ppage"></div></section>`;
    else {
      const row = p => { const cost = prodCost(p), m = (p.price || 0) - cost; return `<tr data-p="${p.id}" data-c="${p.cat || ''}" data-off="${p.active === false ? 1 : ''}" class="${p.active === false ? 'anul' : ''}"><td class="cod muted hide-m">${esc(p.code || '')}</td><td><b>${esc(p.name)}</b>${p.active === false ? ' <span class="pill">pausado</span>' : ''}${p.online === false ? ' <span class="pill">no online</span>' : ''}${p.sellAlone === false ? ' <span class="pill">no se vende solo</span>' : ''}</td><td class="r hide-m">${money(cost)}</td><td class="r hide-m">${money(m)}</td><td class="r hide-m">${p.price ? Math.round(m / p.price * 100) + ' %' : '–'}</td><td class="r hide-m">${cost > 0 ? Math.round(m / cost * 100) + ' %' : '–'}</td><td class="r"><b>${money(p.price)}</b></td><td class="c star">${edit ? `<button type="button" class="stb ${p.fav ? 'on' : ''}" data-fav="${p.id}" aria-label="Favorito" title="Favorito">${p.fav ? '★' : '☆'}</button>` : ''}</td></tr>`; };
      const sec = (title, l) => l.length ? `<tr class="catrow" data-cr><td colspan="8">${esc(title)} · ${l.length}</td></tr>` + l.map(row).join('') : '';
      const body = cats.map(c => sec(c.name, prods.filter(p => p.cat === c.id))).join('') + sec('Sin categoría', sinCat);
      const title = !pf.cat ? 'Todos los productos' : pf.cat === '__none' ? 'Sin categoría' : catOf(pf.cat)?.name || 'Productos';
      main = `<section class="pmain"><div class="pbar"><h2 id="ptitle">${esc(title)}</h2><div class="quick">${edit ? '<button class="btn" id="ord">Ordenar productos</button><button class="btn" id="aum">Modificar precios</button><button class="btn" id="imp">Cargar menú</button>' : ''}<button class="btn ghost" id="qr">Carta QR / tienda</button>${edit ? '<button class="btn pri" id="nuevo">+ Nuevo producto</button>' : ''}</div></div>
        <div class="filters"><div class="sbox"><input id="q" placeholder="Buscar en todas las categorías…" value="${esc(pf.q || '')}" autocomplete="off"></div><label class="chk"><input type="checkbox" id="finact" ${pf.inact !== false ? 'checked' : ''}> Mostrar pausados</label></div>
        <div class="tbl-wrap"><table class="tbl click ptbl"><thead><tr><th class="hide-m" style="width:70px">Cód.</th><th>Producto</th><th class="r hide-m">Costo</th><th class="r hide-m">Margen $</th><th class="r hide-m">Margen %</th><th class="r hide-m">Markup %</th><th class="r">Precio</th><th class="c" style="width:44px"></th></tr></thead><tbody id="pbody">${body}</tbody></table><div id="pnone" class="hide">${empty('No hay productos', 'Probá con otra categoría o creá uno nuevo')}</div></div></section>`;
    }
    el.innerHTML = `<div class="page full">${subtabs}<div class="pg">${rail}${main}</div></div>`;
    $$('[data-cat]', el).forEach(b => b.onclick = () => { pf.cat = b.dataset.cat; pSel = null; pDraft = null; render(); });
    if (inPage) drawProductPage($('#ppage', el), { cats, mods, prods, used });
    else {
      const filterRows = () => {
        const t = $('#q').value.trim().toLowerCase(); pf.q = $('#q').value;
        const flat = !!pf.cat && !t; let n = 0;
        $$('tr[data-p]', el).forEach(r => {
          const okCat = !!t || !pf.cat || (pf.cat === '__none' ? !catOf(r.dataset.c) : r.dataset.c === pf.cat);
          const ok = okCat && (!t || r.textContent.toLowerCase().includes(t)) && (pf.inact !== false || !r.dataset.off);
          r.style.display = ok ? '' : 'none'; if (ok) n++;
        });
        $$('tr.catrow', el).forEach(r => { let x = r.nextElementSibling, any = false; while (x && !x.classList.contains('catrow')) { if (x.style.display !== 'none') any = true; x = x.nextElementSibling; } r.style.display = !flat && any ? '' : 'none'; });
        $('#pnone').classList.toggle('hide', n > 0);
      };
      $('#q').oninput = filterRows; filterRows();
      $('#finact').onchange = e => { pf.inact = e.target.checked; filterRows(); };
      $$('tr[data-p]', el).forEach(r => r.onclick = () => { if (!edit) return; pSel = r.dataset.p; pDraft = null; render(); });
      $$('[data-fav]', el).forEach(b => b.onclick = e => { e.stopPropagation(); const x = DB.get('prods', b.dataset.fav); DB.put('prods', { ...x, fav: !x.fav }); });
      $('#ord') && ($('#ord').onclick = () => ordenarProductos());
    }
  } else if (cartaTab === 'cats') {
    el.innerHTML = `<div class="page">${subtabs}<div class="bar tight"><div><h2>Categorías de productos</h2></div></div><div id="ct"></div></div>`;
    const C = $('#ct', el);
    C.innerHTML = `<div class="tbl-wrap narrow"><table class="tbl">${cats.map((c, i) => `<tr><td><b>${esc(c.name)}</b> <span class="cnt">${prods.filter(p => p.cat === c.id).length}</span></td><td class="r">${edit ? `<button class="btn sm ghost" data-up="${i}" ${i ? '' : 'disabled'}>↑</button><button class="btn sm ghost" data-down="${i}" ${i < cats.length - 1 ? '' : 'disabled'}>↓</button><button class="btn sm ghost" data-ren="${c.id}">Renombrar</button><button class="btn sm ghost danger-t" data-del="${c.id}">Borrar</button>` : ''}</td></tr>`).join('')}</table></div>${edit ? '<button class="btn pri" id="ncat">+ Nueva categoría</button>' : ''}`;
    const swap = (i, j) => { const a = cats[i], b = cats[j]; DB.put('cats', { ...a, pos: j }); DB.put('cats', { ...b, pos: i }); cats.forEach((c, k) => c.pos !== k && k !== i && k !== j && DB.put('cats', { ...c, pos: k })); };
    $$('[data-up]', C).forEach(b => b.onclick = () => swap(+b.dataset.up, +b.dataset.up - 1));
    $$('[data-down]', C).forEach(b => b.onclick = () => swap(+b.dataset.down, +b.dataset.down + 1));
    $$('[data-ren]', C).forEach(b => b.onclick = () => { const c = DB.get('cats', b.dataset.ren); ask('Renombrar', [{ name: 'n', label: 'Nombre', value: c.name }], v => { DB.put('cats', { ...c, name: v.n.trim() || c.name }); }); });
    $$('[data-del]', C).forEach(b => b.onclick = () => { if (prods.some(p => p.cat === b.dataset.del)) return toast('Primero mové o borrá sus productos', 1); confirmBox('¿Borrar categoría?', () => DB.del('cats', b.dataset.del), 'Borrar'); });
    $('#ncat') && ($('#ncat').onclick = () => ask('Nueva categoría', [{ name: 'name', label: 'Nombre' }], v => { if (!v.name.trim()) return false; DB.put('cats', { id: 'c' + uid(), name: v.name.trim(), pos: cats.length }); }));
  } else {
    if (mSel && mSel !== 'new' && (!mDraft || mDraft._for !== mSel)) startModDraft(mSel);
    const t = mQ.trim().toLowerCase(), l = mods.filter(m => !t || m.name.toLowerCase().includes(t));
    el.innerHTML = `<div class="page full">${subtabs}<div class="md ${mSel ? 'has-sel' : ''}"><div class="md-l"><div class="bar tight"><div><h2>Grupos modificadores</h2></div><div class="quick">${edit ? '<button class="btn pri" id="nmod">+ Nuevo grupo modificador</button>' : ''}</div></div>
      <div class="filters"><div class="sbox"><input id="q" placeholder="Buscar grupo…" value="${esc(mQ)}" autocomplete="off"></div></div>
      <div class="tbl-wrap"><table class="tbl click"><thead><tr><th>Nombre</th><th class="r">Productos</th><th class="r">Cant. mínima</th><th class="r">Cant. máxima</th></tr></thead><tbody>${l.map(m => `<tr data-m="${m.id}" class="${mSel === m.id ? 'sel' : ''}"><td><b>${esc(m.name)}</b><span class="sub">${esc(m.opts.slice(0, 6).map(o => o.n).join(' · '))}${m.opts.length > 6 ? ' …' : ''}</span></td><td class="r">${used(m.id)}</td><td class="r">${m.min || 0}</td><td class="r">${m.max || 9}</td></tr>`).join('') || `<tr><td colspan="4">${empty('No hay grupos', 'Creá uno con el botón de arriba')}</td></tr>`}</tbody></table></div></div>
      <aside class="side" id="side"></aside></div></div>`;
    $('#q').oninput = e => { mQ = e.target.value; const v = mQ.trim().toLowerCase(); $$('tr[data-m]', el).forEach(r => r.style.display = !v || r.textContent.toLowerCase().includes(v) ? '' : 'none'); };
    $$('tr[data-m]', el).forEach(r => r.onclick = () => { if (!edit) return; mSel = r.dataset.m; mDraft = null; render(); });
    $('#nmod') && ($('#nmod').onclick = () => { mSel = 'new'; mDraft = { _for: 'new', id: null, name: '', min: 0, max: 9, opts: [{ n: '', p: 0 }] }; render(); });
    drawModSide($('#side', el), { prods, edit, used });
  }
  $$('[data-tab]', el).forEach(b => b.onclick = () => { cartaTab = b.dataset.tab; render(); });
  $('#nuevo') && ($('#nuevo').onclick = () => { pSel = 'new'; startDraft('new'); render(); });
  $('#qr') && ($('#qr').onclick = () => showQR());
  $('#imp') && ($('#imp').onclick = () => importCarta());
  $('#aum') && ($('#aum').onclick = () => ask('Modificar precios', [
    { name: 'cat', label: 'Categoría', type: 'select', options: [['', 'Todas']].concat(cats.map(c => [c.id, c.name])), value: pf.cat && pf.cat !== '__none' ? pf.cat : '' },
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

/* ficha del producto (página completa, como "Producto: …" de Fudo): detalles, venta, receta y grupos modificadores */
function drawProductPage(host, ctx) {
  const { cats, mods, used } = ctx;
  const d = pDraft, isNew = d._for === 'new';
  const ins = DB.list('insumos').sort(byName);
  const est = settings().estaciones.concat(['Ninguna']);
  const attached = new Set(d.groups.map(g => g.id).filter(Boolean));
  const free = mods.filter(m => !attached.has(m.id));
  const scroller = () => host.closest('.pmain');
  const again = focus => {
    const sc = scroller(), y = sc ? sc.scrollTop : 0;
    drawProductPage(host, ctx);
    const sc2 = scroller(); if (sc2) sc2.scrollTop = y;
    if (focus === 'last') { const e = $$('[data-xn]', host).pop(); e && e.focus(); }
    else if (focus) { const e = $(focus, host); e && e.focus(); }
  };
  const insName = id => DB.get('insumos', id)?.name;
  const grp = (g, gi) => {
    const here = !isNew && (DB.get('prods', d._for)?.mods || []).includes(g.id) ? 1 : 0;
    const others = g.id ? used(g.id) - here : 0;
    const resumen = g.opts.filter(o => o.n).slice(0, 5).map(o => esc(o.n) + (o.p ? ' +' + money(o.p) : '')).join(' · ');
    return `<tbody class="gb" data-gi="${gi}"><tr class="grow"><td>${g.auto ? `<input data-gname value="${esc(g.name || '')}" placeholder="Extras de este producto (nombre opcional)" class="gnm">` : `<b>${esc(g.name || 'Extras')}</b>`}<button type="button" class="link gopen" data-gopen>${g.open ? 'Ocultar opciones' : 'Ver y editar opciones (' + g.opts.length + ')'}</button>${others > 0 ? `<small class="muted"> · se usa también en ${others} ${others === 1 ? 'producto' : 'productos'}</small>` : ''}${!g.open && resumen ? `<span class="sub">${resumen}</span>` : ''}</td><td class="r"><input data-gmin type="number" min="0" value="${g.min || 0}" aria-label="Cantidad mínima"></td><td class="r"><input data-gmax type="number" min="1" value="${g.max || 9}" aria-label="Cantidad máxima"></td><td class="c"><button type="button" class="btn ghost sm danger-t" data-xrm title="Quitar del producto">Quitar</button></td></tr>
      ${g.open ? `<tr class="gopts"><td colspan="4"><div class="xg-b">${optsHtml(g, ins)}</div></td></tr>` : ''}</tbody>`;
  };
  const recRow = (r, i) => { const x = DB.get('insumos', r.ins); return `<tr data-r="${i}"><td><select data-ri="${i}" aria-label="Ingrediente">${x ? '' : `<option value="${esc(r.ins)}" selected>? (ingrediente borrado)</option>`}${ins.map(k => `<option value="${k.id}" ${k.id === r.ins ? 'selected' : ''}>${esc(k.name)}</option>`).join('')}</select></td><td class="r"><input data-rq="${i}" type="number" step="any" inputmode="decimal" value="${r.qty ?? ''}" aria-label="Cantidad neta"> <span class="muted" data-ru>${esc(uAbbr(x?.unit))}</span></td><td class="r"><input data-rm="${i}" type="number" step="any" min="0" max="99" inputmode="decimal" value="${r.merma || ''}" placeholder="–" aria-label="Merma %"></td><td class="r" data-rg></td><td class="r" data-rc></td><td class="c"><button type="button" class="btn ghost sm" data-rx="${i}" aria-label="Quitar">×</button></td></tr>`; };
  const tit = isNew ? 'Nuevo producto' : d.name || 'Producto';
  host.innerHTML = `<div class="ph"><button type="button" class="btn ghost" id="back">← Productos</button><h2>${isNew ? 'Nuevo producto' : 'Producto: <span id="ptit">' + esc(tit) + '</span>'}</h2></div>
    <section class="psec"><h3>Detalles</h3><div class="pgrid">
      <label><span class="lt">Nombre <i class="req">*</i></span><input id="f-name" value="${esc(d.name)}" placeholder="Ej: Chipi Chipi doble" autocomplete="off"></label>
      <label><span class="lt">Categoría <i class="req">*</i></span><select id="f-cat">${cats.map(c => `<option value="${c.id}" ${c.id === d.cat ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}<option value="__new">＋ Nueva categoría…</option></select></label>
      <label><span class="lt">Precio <i class="req">*</i></span><input id="f-price" type="number" inputmode="numeric" value="${d.price}" placeholder="$"></label>
      <label><span class="lt">Costo <small class="muted" id="f-mg"></small></span><input id="f-cost" readonly tabindex="-1" title="Se calcula con la receta"></label>
      <label><span class="lt">Área de impresión</span><select id="f-st">${est.map(e => `<option ${e === (d.station || est[0]) ? 'selected' : ''}>${esc(e)}</option>`).join('')}</select></label>
      <label><span class="lt">Código</span><input id="f-code" value="${esc(d.code || '')}" placeholder="Opcional" autocomplete="off"></label>
      <label class="tgl"><span class="tg ${d.active !== false ? 'on' : ''}" id="f-active" role="switch" aria-checked="${d.active !== false}" tabindex="0"></span> <b>Activo</b> <small class="muted">${d.active !== false ? 'se vende' : 'pausado: no aparece para vender'}</small></label>
    </div></section>
    <section class="psec"><h3>Venta</h3><div class="checks">
      <label class="ck"><input type="checkbox" id="f-alone" ${d.sellAlone !== false ? 'checked' : ''}> Permitir vender solo</label>
      <label class="ck"><input type="checkbox" id="f-online" ${d.online !== false ? 'checked' : ''}> Visible en la tienda online y la Carta QR</label>
      <label class="ck"><input type="checkbox" id="f-fav" ${d.fav ? 'checked' : ''}> Favorito (aparece primero al tomar el pedido)</label>
      <label class="ck"><input type="checkbox" id="f-libre" ${d.libre ? 'checked' : ''}> Precio libre (se pide el precio al venderlo)</label></div>
      <div class="pgrid one"><label><span class="lt">Qué verán tus clientes · descripción</span><textarea id="f-desc" rows="2" placeholder="Se ve en la carta online">${esc(d.desc || '')}</textarea></label>
      <label><span class="lt">Foto (link)</span><input id="f-img" value="${esc(d.img || '')}" placeholder="https://…" autocomplete="off"></label></div></section>
    <section class="psec"><h3>Receta <small>descuenta stock y calcula el costo</small></h3>
      ${ins.length ? `<div class="tbl-wrap"><table class="tbl ptbl rtbl"><thead><tr><th>Ingrediente</th><th class="r">Cant. neta</th><th class="r">Merma %</th><th class="r">Cant. bruta</th><th class="r">Costo</th><th style="width:44px"></th></tr></thead><tbody>${d.receta.map(recRow).join('') || '<tr><td colspan="6" class="muted">Sin receta. Agregá los ingredientes para que el stock se descuente solo.</td></tr>'}</tbody><tfoot><tr><td colspan="4"><button type="button" class="btn sm" id="radd">+ Ingrediente</button></td><td class="r"><b>Total receta</b> <b id="rtot"></b></td><td></td></tr></tfoot></table></div>` : '<p class="muted">Cargá ingredientes en Stock para armar recetas.</p>'}</section>
    <section class="psec"><h3>Grupos modificadores <small>extras y opciones que el cliente puede sumar o elegir</small></h3>
      ${d.groups.length ? `<div class="tbl-wrap"><table class="tbl ptbl gtbl"><thead><tr><th>Nombre</th><th class="r" style="width:110px">Cant. mín.</th><th class="r" style="width:110px">Cant. máx.</th><th style="width:90px"></th></tr></thead>${d.groups.map(grp).join('')}</table></div>` : '<p class="muted" style="margin:4px 0 8px">Sin extras ni opciones. Sumá un grupo que ya existe o creá extras propios para este producto.</p>'}
      <div class="addx"><button type="button" class="btn sm pri" id="xnew">+ Extras propios</button>${free.length ? `<select id="xuse"><option value="">+ Grupos modificadores…</option>${free.map(m => `<option value="${m.id}">${esc(m.name)} (${m.opts.length})</option>`).join('')}</select>` : ''}</div></section>
    <div class="pfoot">${isNew ? '' : '<span class="grow"><button type="button" class="btn ghost danger-t" id="del">Borrar</button><button type="button" class="btn ghost" id="dup">Duplicar</button></span>'}<button type="button" class="btn ghost" id="cancel">Cancelar</button><button type="button" class="btn pri" id="save">${isNew ? 'Crear producto' : 'Guardar'}</button></div>`;

  // costo y margen en vivo
  const calc = () => {
    let tot = 0;
    $$('tr[data-r]', host).forEach(tr => {
      const r = d.receta[+tr.dataset.r], x = DB.get('insumos', r.ins), bruta = recQty(r), c = (x?.costo || 0) * bruta; tot += c;
      $('[data-rg]', tr).textContent = (r.merma > 0 ? num(r3(bruta)) : num(r.qty || 0)) + ' ' + uAbbr(x?.unit);
      $('[data-rc]', tr).textContent = money(c);
    });
    const rt = $('#rtot', host); rt && (rt.textContent = money(tot));
    $('#f-cost', host).value = money(tot);
    const p = +d.price || 0; $('#f-mg', host).textContent = p ? '· margen ' + money(p - tot) + ' (' + Math.round((p - tot) / p * 100) + ' %)' : '';
  };
  calc();
  const bindIn = (sel, key) => { const e = $(sel, host); e && (e.oninput = () => { d[key] = e.value; if (key === 'name' && $('#ptit', host)) $('#ptit', host).textContent = e.value || 'Producto'; if (key === 'price') calc(); }); };
  bindIn('#f-name', 'name'); bindIn('#f-price', 'price'); bindIn('#f-desc', 'desc'); bindIn('#f-img', 'img'); bindIn('#f-code', 'code');
  $('#f-st', host).onchange = e => d.station = e.target.value;
  const tg = $('#f-active', host), flip = () => { d.active = d.active === false; again(); };
  tg.onclick = flip; tg.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip(); } };
  [['alone', 'sellAlone'], ['online', 'online'], ['fav', 'fav'], ['libre', 'libre']].forEach(([id, k]) => { const e = $('#f-' + id, host); e && (e.onchange = () => d[k] = e.checked); });
  $('#f-cat', host).onchange = e => {
    if (e.target.value !== '__new') return d.cat = e.target.value;
    e.target.value = d.cat;
    ask('Nueva categoría', [{ name: 'name', label: 'Nombre' }], v => { if (!v.name.trim()) return false; const c = DB.put('cats', { id: 'c' + uid(), name: v.name.trim(), pos: cats.length }); d.cat = c.id; setTimeout(render, 0); });
  };
  $('#back', host).onclick = () => { pSel = null; pDraft = null; render(); };
  // receta
  $$('[data-ri]', host).forEach(s => s.onchange = () => { const r = d.receta[+s.dataset.ri]; r.ins = s.value; const x = DB.get('insumos', r.ins), u = $('[data-ru]', s.closest('tr')); u && (u.textContent = uAbbr(x?.unit)); calc(); });
  $$('[data-rq]', host).forEach(i => i.oninput = () => { d.receta[+i.dataset.rq].qty = +i.value || 0; calc(); });
  $$('[data-rm]', host).forEach(i => i.oninput = () => { const m = Math.min(99, Math.max(0, +i.value || 0)); if (m) d.receta[+i.dataset.rm].merma = m; else delete d.receta[+i.dataset.rm].merma; calc(); });
  $$('[data-rx]', host).forEach(b => b.onclick = () => { d.receta.splice(+b.dataset.rx, 1); again(); });
  $('#radd', host) && ($('#radd', host).onclick = () => {
    const usado = new Set(d.receta.map(r => r.ins)), x = ins.find(k => !usado.has(k.id)) || ins[0];
    d.receta.push({ ins: x.id, qty: 1 }); again(); const s = $$('[data-ri]', host).pop(); s && s.focus();
  });
  // grupos modificadores
  $$('tbody.gb', host).forEach(box => {
    const g = d.groups[+box.dataset.gi];
    $('[data-gopen]', box).onclick = () => { g.open = !g.open; again(); };
    $('[data-xrm]', box).onclick = () => { d.groups.splice(+box.dataset.gi, 1); again(); };
    $('[data-gmin]', box).oninput = e => g.min = Math.max(0, +e.target.value || 0);
    $('[data-gmax]', box).oninput = e => g.max = Math.max(1, +e.target.value || 9);
    const gn = $('[data-gname]', box); gn && (gn.oninput = () => { g.name = gn.value.trim(); });
    const ob = $('.xg-b', box); ob && bindOpts(ob, g, f => again(f));
  });
  $('#xnew', host).onclick = () => {
    let g = d.groups.find(x => x.auto || (x.id && used(x.id) <= 1 && /^Extras/i.test(x.name || '')));
    if (!g) { g = { id: null, auto: true, name: '', min: 0, max: 9, opts: [] }; d.groups.push(g); }
    g.open = true; g.opts.push({ n: '', p: 0 });
    again('last');
  };
  $('#xuse', host) && ($('#xuse', host).onchange = e => { const m = DB.get('mods', e.target.value); if (!m) return; d.groups.push({ ...draftGroup(m), open: false }); again(); });
  $('#cancel', host).onclick = () => { pSel = null; pDraft = null; render(); };
  $('#save', host).onclick = () => {
    const name = (d.name || '').trim(), price = +d.price;
    if (!name) { toast('Poné el nombre del producto', 1); return $('#f-name', host).focus(); }
    if (!d.libre && (d.price === '' || !(price >= 0))) { toast('Poné el precio', 1); return $('#f-price', host).focus(); }
    if (!d.cat) return toast('Elegí la categoría', 1);
    const ids = [];
    d.groups.forEach(g => {
      const opts = cleanOpts(g);
      if (!opts.length) return;
      const id = g.id || 'g' + uid();
      const rec = { id, name: g.auto ? (g.name || 'Extras · ' + name) : (g.name || 'Extras'), min: g.min || 0, max: g.max || 9, opts };
      const old = DB.get('mods', id);
      if (!old || JSON.stringify([old.name, old.min || 0, old.max || 9, old.opts]) !== JSON.stringify([rec.name, rec.min, rec.max, rec.opts])) DB.put('mods', { ...(old || {}), ...rec });
      ids.push(id);
    });
    const receta = d.receta.filter(r => r.ins && +r.qty > 0).map(r => ({ ins: r.ins, qty: +r.qty, ...(+r.merma > 0 ? { merma: +r.merma } : {}) }));
    const base = isNew ? {} : DB.get('prods', d._for) || {};
    DB.put('prods', { ...base, name, price: price || 0, cat: d.cat, desc: (d.desc || '').trim(), station: d.station || est[0], img: (d.img || '').trim(), code: (d.code || '').trim(), active: d.active !== false, online: d.online !== false, fav: !!d.fav, libre: !!d.libre, sellAlone: d.sellAlone !== false, mods: ids, receta, pos: base.pos ?? DB.list('prods').length });
    pSel = null; pDraft = null; toast(isNew ? 'Producto creado' : 'Guardado'); render();
  };
  $('#del', host) && ($('#del', host).onclick = () => confirmBox('¿Borrar ' + d.name + '? (si solo no se vende más, pausalo)', () => {
    // los extras propios ("Extras · <producto>") que solo usaba este producto se van con él
    d.groups.forEach(g => { if (g.id && /^Extras · /.test(g.name || '') && used(g.id) <= 1) DB.del('mods', g.id); });
    DB.del('prods', d._for); pSel = null; pDraft = null; render();
  }, 'Borrar'));
  $('#dup', host) && ($('#dup', host).onclick = () => {
    const c = clone(d);
    c.groups = c.groups.map(g => g.id && used(g.id) <= 1 && /^Extras · /.test(g.name || '') ? { ...g, id: null, auto: true, name: '' } : g);
    pSel = 'new'; pDraft = { ...c, _for: 'new', name: d.name + ' (copia)', code: '' }; render();
  });
}

/* orden de los productos dentro de una categoría (arriba/abajo o A–Z) */
function ordenarProductos() {
  const cats = DB.list('cats').sort((a, b) => a.pos - b.pos);
  let cid = pf.cat && pf.cat !== '__none' ? pf.cat : cats[0]?.id, order = [];
  const load = () => { order = DB.list('prods').filter(p => p.cat === cid).sort((a, b) => a.pos - b.pos).map(p => p.id); };
  load();
  modal(`<h3>Ordenar productos</h3><p class="muted">Así aparecen al tomar el pedido y en la carta online.</p>
    <label class="fsel" style="max-width:320px"><small>Categoría</small><select id="oc">${cats.map(c => `<option value="${c.id}" ${c.id === cid ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
    <div class="tbl-wrap" style="max-height:48vh;margin-top:10px"><table class="tbl plain" id="ol"></table></div>
    <div class="btns"><button class="btn ghost" data-close>Cancelar</button><button class="btn" id="oaz">Ordenar A–Z</button><button class="btn pri" id="ook">Guardar orden</button></div>`, (m, close) => {
    const draw = () => {
      $('#ol', m).innerHTML = order.map((id, i) => `<tr><td><b>${esc(DB.get('prods', id)?.name || '?')}</b></td><td class="r" style="white-space:nowrap"><button type="button" class="btn sm ghost" data-ou="${i}" ${i ? '' : 'disabled'} aria-label="Subir">↑</button><button type="button" class="btn sm ghost" data-od="${i}" ${i < order.length - 1 ? '' : 'disabled'} aria-label="Bajar">↓</button></td></tr>`).join('') || '<tr><td class="muted">Esta categoría no tiene productos</td></tr>';
      const mv = (i, j) => { [order[i], order[j]] = [order[j], order[i]]; draw(); };
      $$('[data-ou]', m).forEach(b => b.onclick = () => mv(+b.dataset.ou, +b.dataset.ou - 1));
      $$('[data-od]', m).forEach(b => b.onclick = () => mv(+b.dataset.od, +b.dataset.od + 1));
    };
    draw();
    $('#oc', m).onchange = e => { cid = e.target.value; load(); draw(); };
    $('#oaz', m).onclick = () => { order.sort((a, b) => DB.get('prods', a).name.localeCompare(DB.get('prods', b).name, 'es', { sensitivity: 'base' })); draw(); };
    $('#ook', m).onclick = () => {
      const all = DB.list('prods').sort((a, b) => (a.pos ?? 1e9) - (b.pos ?? 1e9) || a.name.localeCompare(b.name));
      const slots = all.map((p, i) => p.cat === cid ? i : -1).filter(i => i >= 0);
      order.forEach((id, k) => { all[slots[k]] = DB.get('prods', id); });
      all.forEach((p, i) => { if (p.pos !== i) DB.put('prods', { ...p, pos: i }); });
      close(); toast('Orden guardado');
    };
  });
}

/* pantalla de grupos modificadores (tabla + detalle a la derecha, como en Fudo) */
function startModDraft(id) {
  const g = DB.get('mods', id);
  if (!g) { mSel = null; mDraft = null; return; }
  mDraft = { ...draftGroup(g), _for: id };
}
function drawModSide(side, ctx) {
  const { prods, edit, used } = ctx, d = mDraft;
  if (!edit) { side.innerHTML = `<div class="side-empty"><b>Solo el encargado puede editar los grupos</b></div>`; return; }
  if (!mSel || !d) { side.innerHTML = `<div class="side-empty"><b>Elegí un grupo para ver sus opciones</b><span>o creá uno nuevo</span><button class="btn pri" id="nmod2">+ Nuevo grupo modificador</button></div>`; $('#nmod2', side).onclick = () => { mSel = 'new'; mDraft = { _for: 'new', id: null, name: '', min: 0, max: 9, opts: [{ n: '', p: 0 }] }; render(); }; return; }
  const isNew = d._for === 'new', ins = DB.list('insumos').sort(byName);
  const users = d.id ? prods.filter(p => (p.mods || []).includes(d.id)) : [];
  const again = focus => { const b = $('.side-b', side), y = b ? b.scrollTop : 0; drawModSide(side, ctx); const nb = $('.side-b', side); if (nb) nb.scrollTop = y; if (focus === 'last') { const e = $$('[data-xn]', side).pop(); e && e.focus(); } };
  side.innerHTML = `<div class="side-h"><span id="mtit">${isNew ? 'Nuevo grupo modificador' : esc(d.name || 'Grupo')}</span><button class="side-x" id="sx" aria-label="Cerrar">×</button></div>
    <div class="side-b"><div class="frow"><label>Nombre <span class="req">*</span></label><input id="m-name" value="${esc(d.name)}" placeholder="Ej: Punto de la carne" autocomplete="off"></div>
      <div class="frow"><label>Cant. mínima</label><input id="m-min" type="number" min="0" value="${d.min || 0}"></div>
      <div class="frow"><label>Cant. máxima</label><input id="m-max" type="number" min="1" value="${d.max || 9}"></div>
      <div class="fsec"><span>Opciones</span><small>nombre · cuánto suma · qué descuenta</small></div>
      <div class="xg-b" id="mopts">${optsHtml(d, ins)}</div>
      ${users.length ? `<div class="fsec"><span>Se usa en ${users.length} ${users.length === 1 ? 'producto' : 'productos'}</span></div><p class="muted" style="font-size:13px;margin:0">${users.slice(0, 40).map(p => esc(p.name)).join(' · ')}${users.length > 40 ? ' …' : ''}</p>` : ''}
    </div>
    <div class="side-f">${isNew ? '' : '<span class="grow"><button type="button" class="btn ghost danger-t" id="mdel">Borrar</button></span>'}<button type="button" class="btn ghost" id="mcancel">Cancelar</button><button type="button" class="btn pri" id="msave">${isNew ? 'Crear grupo' : 'Guardar'}</button></div>`;
  $('#m-name', side).oninput = e => { d.name = e.target.value; $('#mtit', side).textContent = e.target.value || (isNew ? 'Nuevo grupo modificador' : 'Grupo'); };
  $('#m-min', side).oninput = e => d.min = Math.max(0, +e.target.value || 0);
  $('#m-max', side).oninput = e => d.max = Math.max(1, +e.target.value || 9);
  bindOpts($('#mopts', side), d, again);
  const cerrar = () => { mSel = null; mDraft = null; render(); };
  $('#sx', side).onclick = cerrar; $('#mcancel', side).onclick = cerrar;
  $('#msave', side).onclick = () => {
    const name = (d.name || '').trim(); if (!name) { toast('Poné el nombre del grupo', 1); return $('#m-name', side).focus(); }
    const opts = cleanOpts(d); if (!opts.length) return toast('Cargá al menos una opción', 1);
    const id = d.id || 'g' + uid(), old = DB.get('mods', id) || {};
    DB.put('mods', { ...old, id, name, min: d.min || 0, max: Math.max(d.max || 9, d.min || 0, 1), opts });
    mSel = null; mDraft = null; toast(isNew ? 'Grupo creado' : 'Guardado'); render();
  };
  $('#mdel', side) && ($('#mdel', side).onclick = () => confirmBox('¿Borrar el grupo ' + d.name + '?' + (users.length ? ' Se saca de ' + users.length + ' productos.' : ''), () => { DB.del('mods', d.id); prods.filter(p => (p.mods || []).includes(d.id)).forEach(p => DB.put('prods', { ...p, mods: p.mods.filter(x => x !== d.id) })); mSel = null; mDraft = null; render(); }, 'Borrar'));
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
let stockTab = 'insumos', stockPer = '7', stockQ = '', skSel = null, skF = { ok: true, low: true, out: true, none: true, prov: '', icat: '', pcat: '' }, lgF = { ev: '', tipo: '', q: '', sel: null };
const STOCK_TABS = [['insumos', 'Control de stock'], ['log', 'Movimientos de stock'], ['movs', 'Resumen del período'], ['consumo', 'Consumo'], ['desp', 'Desperdicios'], ['recetas', 'Recetas'], ['compra', 'Lista de compras']];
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
  if (stockTab === 'insumos' || stockTab === 'log') return stockMD(el);
  const ins = DB.list('insumos').sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));
  const ctl = ins.filter(i => i.controlar);
  const hasPer = ['movs', 'consumo', 'desp'].includes(stockTab);
  el.innerHTML = `<div class="page">${stockHead(ins, ctl)}
    ${tabs(STOCK_TABS, stockTab)}
    ${hasPer ? `<div class="filters"><label class="fsel"><small>Período</small><select id="per">${PERIODOS.map(([k, l]) => `<option value="${k}" ${k === stockPer ? 'selected' : ''}>${l}</option>`).join('')}</select></label>${stockTab !== 'desp' ? `<input class="search" id="q" placeholder="Buscar ingrediente…" value="${esc(stockQ)}" style="margin:0;max-width:280px">` : ''}</div>` : ''}
    <div id="sc"></div></div>`;
  const C = $('#sc', el);
  const [t0, t1] = stockRange(stockPer), dias = Math.max(0.25, (Math.min(t1, Date.now()) - t0) / 86400000);
  const filtra = () => { const t = ($('#q') ? $('#q').value : '').toLowerCase(); stockQ = t; $$('tr[data-f]', C).forEach(r => r.style.display = r.dataset.f.includes(t) ? '' : 'none'); };
  const norm = s => (s || '').toLowerCase();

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
  $('#per') && ($('#per').onchange = e => { stockPer = e.target.value; render(); });
  bindStockButtons(el, ins, ctl);
};
/* ───────── Control de stock y Movimientos de stock (armados como en Fudo) ───────── */
const esProd = i => /bebida|cerveza|trago|vino|gaseosa|agua|cafe/i.test(i.cat || '');   // los que se venden tal cual (Fudo los muestra como "Productos")
const skState = i => !i.controlar ? 'none' : (i.stock || 0) <= 0 ? 'out' : (i.min != null && (i.stock || 0) <= i.min) ? 'low' : 'ok';
const SK_LBL = { ok: 'Disponible', low: 'Poco stock', out: 'Agotado', none: 'Sin stock definido' };
const EVENTOS = { venta: 'Venta', compra: 'Compra', merma: 'Desperdicio', conteo: 'Conteo de inventario', ajuste: 'Ajuste manual' };
const fechaHora = t => { const d = new Date(t); return fecha(t) + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };

function stockHead(ins, ctl, compact) {
  const sin = ctl.filter(i => (i.stock || 0) <= 0), bajos = ctl.filter(i => (i.stock || 0) > 0 && i.min != null && (i.stock || 0) <= i.min);
  const valor = sum(ins, i => Math.max(0, i.stock || 0) * (i.costo || 0));
  return `<div class="bar tight"><div><h2>${compact ? (stockTab === 'log' ? 'Movimientos de stock' : 'Control de stock') : 'Stock'}</h2>${compact ? '' : '<p class="muted">Se descuenta solo cada vez que se cierra una venta, según la receta de cada producto.</p>'}</div>
    <div class="quick"><button class="btn" id="conteo">Conteo de inventario</button><button class="btn" id="merma">Registrar desperdicio</button><button class="btn" id="imp">Importar stock</button><button class="btn pri" id="nuevo">+ Ingrediente</button></div></div>
    ${compact ? '' : `<div class="kstrip"><div><small>Ingredientes</small><b>${ins.length}</b></div><div><small>Agotados</small><b class="${sin.length ? 'bad' : ''}">${sin.length}</b></div><div><small>Poco stock</small><b class="${bajos.length ? 'warnc' : ''}">${bajos.length}</b></div><div><small>Valorizado</small><b>${valor ? money(valor) : '—'}</b></div></div>`}`;
}
function bindStockButtons(el, ins, ctl) {
  $('#nuevo', el).onclick = () => editInsumo({ unit: 'unidad', controlar: true });
  $('#imp', el).onclick = importInsumos;
  $('#merma', el).onclick = () => ask('Registrar desperdicio', [{ name: 'ins', label: 'Ingrediente', type: 'select', options: ins.map(i => [i.id, i.name + ' (' + uAbbr(i.unit) + ')']) }, { name: 'q', label: 'Cantidad que se perdió', type: 'number', step: 'any', inputmode: 'decimal' }, { name: 'm', label: 'Motivo', type: 'select', options: MOTIVOS }], v => { if (!+v.q) return false; moveStock(v.ins, -Math.abs(+v.q), 'merma', v.m); toast('Desperdicio registrado'); });
  $('#conteo', el).onclick = () => modal(`<h3>Conteo de inventario</h3><p class="muted">Poné lo que contaste. Lo que dejes vacío no se toca; lo que cargues queda como stock actual.</p><div class="tbl-wrap" style="max-height:55vh"><table class="tbl plain">${ctl.map(i => `<tr><td>${esc(i.name)}</td><td class="muted r">sistema ${qty(i.stock, i.unit)}</td><td><input data-c="${i.id}" type="number" step="any" inputmode="decimal" style="width:90px" placeholder="contado"></td></tr>`).join('') || '<tr><td class="muted">Todavía no hay ingredientes.</td></tr>'}</table></div><div class="btns"><button class="btn ghost" data-close>Cancelar</button><button class="btn pri" id="ok">Guardar conteo</button></div>`, (m, close) => {
    $('#ok', m).onclick = () => { let n = 0; $$('[data-c]', m).forEach(x => { if (x.value === '') return; const i = DB.get('insumos', x.dataset.c); const d = +x.value - (i.stock || 0); if (d) { moveStock(i.id, d, 'conteo', 'Conteo de inventario'); n++; } }); close(); toast(n + ' ingredientes ajustados'); };
  });
}

// movimientos con el stock de antes y de después: se reconstruye hacia atrás desde el stock actual de cada ingrediente
function stockLog() {
  const by = {};
  DB.list('stockmov').forEach(m => (by[m.ins] = by[m.ins] || []).push(m));
  const out = [];
  Object.entries(by).forEach(([id, l]) => {
    const i = DB.get('insumos', id); if (!i) return;
    let after = i.stock || 0;
    l.sort((a, b) => b.t - a.t).forEach(m => { const before = r3(after - m.qty); out.push({ ...m, i, before, after: r3(after) }); after = before; });
  });
  return out.sort((a, b) => b.t - a.t);
}

function stockMD(el) {
  const ins = DB.list('insumos').sort(byName), ctl = ins.filter(i => i.controlar);
  const edit = can('stock');
  const log = stockTab === 'log';
  const sel = log ? lgF.sel : skSel;
  el.innerHTML = `<div class="page full">${tabs(STOCK_TABS, stockTab)}<div class="md ${sel ? 'has-sel' : ''}"><div class="md-l">${stockHead(ins, ctl, true)}<div id="sc"></div></div><aside class="side" id="side"></aside></div></div>`;
  const C = $('#sc', el), side = $('#side', el);
  $$('[data-tab]', el).forEach(b => b.onclick = () => { stockTab = b.dataset.tab; stockQ = ''; render(); });
  bindStockButtons(el, ins, ctl);
  if (log) stockLogView(C, side, edit); else stockControlView(C, side, ins, edit);
}

function stockControlView(C, side, ins, edit) {
  const prods = DB.list('prods'), provs = DB.list('proveedores').sort(byName), F = skF;
  const usedIn = {}; prods.forEach(p => (p.receta || []).forEach(r => (usedIn[r.ins] = usedIn[r.ins] || []).push({ p, q: recQty(r) })));
  const cats = DB.list('cats').sort((a, b) => a.pos - b.pos);
  const icats = [...new Set(ins.filter(i => !esProd(i)).map(i => i.cat || '').filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
  const pcats = cats.filter(c => ins.some(i => esProd(i) && (usedIn[i.id] || []).some(u => u.p.cat === c.id)));
  if (!ins.length) {
    C.innerHTML = `<div class="card"><h3>Todavía no hay ingredientes</h3><p class="muted">Cargá lo que usás para cocinar y vender (medallones, pan, queso, bebidas…). Después le asignás a cada producto su receta y el stock se descuenta solo al vender.</p>
      <div class="btns" style="justify-content:flex-start"><button class="btn pri" id="nuevo2">+ Ingrediente</button><button class="btn" id="imp2">Importar lista</button>${typeof SHIVOS_INSUMOS !== 'undefined' && /shivo/i.test(settings().local || '') ? `<button class="btn" id="fudo">Cargar los ingredientes de Shivo's (desde Fudo)</button>` : ''}</div></div>`;
    $('#nuevo2').onclick = () => editInsumo({ unit: 'unidad', controlar: true }); $('#imp2').onclick = importInsumos; $('#fudo') && ($('#fudo').onclick = cargarShivosInsumos);
    side.innerHTML = ''; return;
  }
  const cnt = k => ins.filter(i => skState(i) === k).length;
  const chk = (k, l) => `<label class="chk sk-${k}"><input type="checkbox" data-st="${k}" ${F[k] ? 'checked' : ''}> ${l} <small>${cnt(k)}</small></label>`;
  const sel1 = (id, label, opts, cur) => `<label class="fsel"><small>${label}</small><select id="${id}"><option value="">Todos</option>${opts.map(([v, l]) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  C.innerHTML = `<div class="filters skf">${sel1('f-prov', 'Proveedor', provs.map(p => [p.id, p.name]), F.prov)}${sel1('f-pcat', 'Cat. de productos', pcats.map(c => [c.id, c.name]), F.pcat)}${sel1('f-icat', 'Cat. de ingredientes', icats.map(c => [c, c]), F.icat)}<div class="sbox"><input id="q" placeholder="Buscar producto o ingrediente…" value="${esc(stockQ)}" autocomplete="off"></div></div>
    <div class="filters skc">${chk('ok', 'Disponibles')}${chk('low', 'Poco stock')}${chk('out', 'Agotados')}${chk('none', 'Sin stock definido')}</div>
    <div class="sk"><section><h3 class="skh">Productos <i id="n-p"></i></h3><div id="col-p" class="skcol"></div></section><section><h3 class="skh">Ingredientes <i id="n-i"></i></h3><div id="col-i" class="skcol"></div></section></div>`;
  const card = i => { const k = skState(i), disp = Math.max(0, i.stock || 0); return `<button type="button" class="sk-i ${k} ${skSel === i.id ? 'sel' : ''}" data-i="${i.id}"><span class="nm"><b>${esc(i.name)}</b><small>${esc(i.cat || '')}</small></span><span class="nums"><span class="st">${i.controlar ? num(i.stock) : '—'}<small> ${esc(uAbbr(i.unit))}</small></span><span class="bd ${k}">${k === 'none' ? 'Sin stock definido' : num(disp) + ' disponibles'}</span></span></button>`; };
  const draw = () => {
    const t = ($('#q', C).value || '').trim().toLowerCase(); stockQ = $('#q', C).value;
    const base = i => F[skState(i)] && (!F.prov || i.prov === F.prov) && (!t || (i.name + ' ' + (i.cat || '')).toLowerCase().includes(t));
    const lp = ins.filter(i => esProd(i) && base(i) && (!F.pcat || (usedIn[i.id] || []).some(u => u.p.cat === F.pcat)));
    const li = ins.filter(i => !esProd(i) && base(i) && (!F.icat || (i.cat || '') === F.icat));
    $('#col-p', C).innerHTML = lp.map(card).join('') || '<p class="muted sk-none-msg">No hay productos con estos filtros.</p>';
    $('#col-i', C).innerHTML = li.map(card).join('') || '<p class="muted sk-none-msg">No hay ingredientes con estos filtros.</p>';
    $('#n-p', C).textContent = lp.length; $('#n-i', C).textContent = li.length;
    $$('[data-i]', C).forEach(b => b.onclick = () => { skSel = b.dataset.i; render(); });
  };
  $$('[data-st]', C).forEach(c => c.onchange = () => { F[c.dataset.st] = c.checked; draw(); });
  $('#f-prov', C).onchange = e => { F.prov = e.target.value; draw(); };
  $('#f-pcat', C).onchange = e => { F.pcat = e.target.value; draw(); };
  $('#f-icat', C).onchange = e => { F.icat = e.target.value; draw(); };
  $('#q', C).oninput = draw; draw();
  drawStockSide(side, DB.get('insumos', skSel), { usedIn, provs, edit });
}

function drawStockSide(side, i, ctx) {
  if (!i) { side.innerHTML = `<div class="side-empty"><b>Elegí un producto o ingrediente</b><span>para ver su stock, dónde se usa y sus últimos movimientos</span></div>`; return; }
  const { usedIn, provs, edit } = ctx, k = skState(i), u = uAbbr(i.unit);
  const mv = stockLog().filter(m => m.ins === i.id).slice(0, 8);
  const extras = []; DB.list('mods').forEach(m => m.opts.forEach(o => { if (o.ins === i.id || (o.rec || []).some(r => r.ins === i.id)) extras.push(o.n); }));
  const kv = (l, v, c = '') => `<div class="kv"><span>${l}</span><b class="${c}">${v}</b></div>`;
  side.innerHTML = `<div class="side-h"><span>${esc(i.name)}</span><span class="sh-a">${edit ? '<button type="button" class="btn sm" id="sedit">✎ Editar</button>' : ''}<button type="button" class="side-x" id="sx" aria-label="Cerrar">×</button></span></div>
    <div class="side-b">
      ${kv('Disponibles (en stock)', k === 'none' ? 'Sin stock definido' : num(Math.max(0, i.stock || 0)) + ' ' + u, k === 'out' ? 'bad' : k === 'low' ? 'warn' : k === 'ok' ? 'ok' : '')}
      ${kv('Stock', i.controlar ? num(i.stock) + ' ' + u : '—')}
      ${kv('Stock mínimo', i.min != null ? num(i.min) + ' ' + u : '—')}
      ${kv('Stock ideal', i.max != null ? num(i.max) + ' ' + u : '—')}
      ${kv('Costo por ' + esc(u), i.costo ? money(i.costo) : '—')}
      ${kv('Categoría', esc(i.cat || '—'))}
      ${kv('Proveedor', esc(provs.find(p => p.id === i.prov)?.name || '—'))}
      ${edit ? `<div class="btns" style="justify-content:flex-start;margin:12px 0 0"><button type="button" class="btn sm" id="sajuste">Contar / ajustar stock</button><button type="button" class="btn sm" id="smerma">Registrar desperdicio</button></div>` : ''}
      <div class="fsec"><span>Se usa en</span><small>${(usedIn[i.id] || []).length} ${(usedIn[i.id] || []).length === 1 ? 'producto' : 'productos'}${extras.length ? ' · ' + extras.length + ' extras' : ''}</small></div>
      ${(usedIn[i.id] || []).length || extras.length ? `<p class="muted" style="font-size:13px;margin:0">${(usedIn[i.id] || []).slice(0, 14).map(x => esc(x.p.name) + (x.q !== 1 ? ' <b>×' + num(r3(x.q)) + '</b>' : '')).join(' · ')}${(usedIn[i.id] || []).length > 14 ? ' …' : ''}${extras.length ? `<br>Extras: ${extras.map(esc).join(' · ')}` : ''}</p>` : '<p class="muted" style="font-size:13px;margin:0">Todavía no está en ninguna receta.</p>'}
      <div class="fsec"><span>Últimos movimientos</span><button type="button" class="link mut" id="sverlog">Ver todos</button></div>
      ${mv.length ? `<table class="tbl plain">${mv.map(m => `<tr><td class="muted">${fechaHora(m.t)}</td><td>${EVENTOS[m.tipo] || m.tipo}</td><td class="r ${m.qty < 0 ? 'bad' : 'ok'}"><b>${sgn(m.qty)}</b></td><td class="r muted">${num(m.after)}</td></tr>`).join('')}</table>` : '<p class="muted" style="font-size:13px;margin:0">Sin movimientos todavía.</p>'}
    </div>`;
  $('#sx', side).onclick = () => { skSel = null; render(); };
  $('#sedit', side) && ($('#sedit', side).onclick = () => editInsumo(i));
  $('#sajuste', side) && ($('#sajuste', side).onclick = () => ask('Contar / ajustar · ' + i.name, [{ name: 'q', label: 'Stock contado (' + u + ')', type: 'number', step: 'any', inputmode: 'decimal', value: i.stock ?? 0 }], v => { if (v.q === '' || !isFinite(+v.q)) return false; const d = +v.q - (i.stock || 0); if (d) moveStock(i.id, d, 'conteo', 'Ajuste desde Control de stock'); toast(d ? 'Stock ajustado' : 'Sin cambios'); }, 'Guardar'));
  $('#smerma', side) && ($('#smerma', side).onclick = () => ask('Desperdicio · ' + i.name, [{ name: 'q', label: 'Cantidad que se perdió (' + u + ')', type: 'number', step: 'any', inputmode: 'decimal' }, { name: 'm', label: 'Motivo', type: 'select', options: MOTIVOS }], v => { if (!+v.q) return false; moveStock(i.id, -Math.abs(+v.q), 'merma', v.m); toast('Desperdicio registrado'); }));
  $('#sverlog', side).onclick = () => { stockTab = 'log'; lgF.q = i.name; lgF.sel = null; stockPer = '30'; render(); };
}

function stockLogView(C, side, edit) {
  const [t0, t1] = stockRange(stockPer);
  const all = stockLog().filter(m => m.t >= t0 && m.t < t1);
  const evs = Object.entries(EVENTOS);
  C.innerHTML = `<div class="filters skf"><label class="fsel"><small>Período</small><select id="per">${PERIODOS.map(([k, l]) => `<option value="${k}" ${k === stockPer ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="fsel"><small>Evento</small><select id="f-ev"><option value="">Todos</option>${evs.map(([k, l]) => `<option value="${k}" ${k === lgF.ev ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="fsel"><small>Tipo</small><select id="f-tipo"><option value="">Todos</option><option value="p" ${lgF.tipo === 'p' ? 'selected' : ''}>Producto</option><option value="i" ${lgF.tipo === 'i' ? 'selected' : ''}>Ingrediente</option></select></label>
      <div class="sbox"><input id="q" placeholder="Producto o ingrediente…" value="${esc(lgF.q)}" autocomplete="off"></div><button type="button" class="btn" id="exp">Exportar</button></div>
    <div class="tbl-wrap"><table class="tbl click"><thead><tr><th>Fecha</th><th>Evento</th><th class="hide-m">Tipo</th><th>Nombre</th><th class="r">Stock anterior</th><th class="r">Stock actual</th><th class="r">Diferencia</th></tr></thead><tbody id="lb"></tbody></table><div id="lnone" class="hide"></div></div><p class="muted" id="lmore"></p>`;
  const rows = () => { const t = lgF.q.trim().toLowerCase(); return all.filter(m => (!lgF.ev || m.tipo === lgF.ev) && (!lgF.tipo || (lgF.tipo === 'p') === esProd(m.i)) && (!t || m.i.name.toLowerCase().includes(t))); };
  const draw = () => {
    const l = rows(), shown = l.slice(0, 400);
    $('#lb', C).innerHTML = shown.map((m, n) => `<tr data-n="${n}" class="${lgF.sel && lgF.sel.t === m.t && lgF.sel.ins === m.ins && lgF.sel.qty === m.qty ? 'sel' : ''}"><td>${fechaHora(m.t)}</td><td>${EVENTOS[m.tipo] || esc(m.tipo)}</td><td class="hide-m muted">${esProd(m.i) ? 'Producto' : 'Ingrediente'}</td><td><b>${esc(m.i.name)}</b></td><td class="r">${num(m.before)}</td><td class="r">${num(m.after)}</td><td class="r ${m.qty < 0 ? 'bad' : 'ok'}"><b>${sgn(m.qty)}</b></td></tr>`).join('');
    const none = $('#lnone', C); none.innerHTML = l.length ? '' : empty('No hay movimientos', 'Probá con otro período o evento. Se guardan los últimos 30 días.'); none.classList.toggle('hide', !!l.length);
    $('#lmore', C).textContent = l.length > shown.length ? 'Se muestran los últimos ' + shown.length + ' de ' + l.length + ' movimientos; filtrá o exportá para ver el resto.' : '';
    $$('tr[data-n]', C).forEach(r => r.onclick = () => { lgF.sel = shown[+r.dataset.n]; render(); });
    drawLogSide(side, lgF.sel);
  };
  $('#per', C).onchange = e => { stockPer = e.target.value; lgF.sel = null; render(); };
  $('#f-ev', C).onchange = e => { lgF.ev = e.target.value; draw(); };
  $('#f-tipo', C).onchange = e => { lgF.tipo = e.target.value; draw(); };
  $('#q', C).oninput = e => { lgF.q = e.target.value; draw(); };
  $('#exp', C).onclick = () => csv([['Fecha', 'Evento', 'Tipo', 'Nombre', 'Stock anterior', 'Stock actual', 'Diferencia', 'Referencia', 'Usuario']].concat(rows().map(m => [fechaHora(m.t), EVENTOS[m.tipo] || m.tipo, esProd(m.i) ? 'Producto' : 'Ingrediente', m.i.name, m.before, m.after, m.qty, m.ref || '', m.por || ''])), 'movimientos-de-stock');
  draw();
}
function drawLogSide(side, m) {
  if (!m) { side.innerHTML = `<div class="side-empty"><b>Elegí un movimiento</b><span>para ver el detalle</span></div>`; return; }
  const i = DB.get('insumos', m.ins) || m.i, kv = (l, v, c = '') => `<div class="kv"><span>${l}</span><b class="${c}">${v}</b></div>`;
  side.innerHTML = `<div class="side-h"><span>${EVENTOS[m.tipo] || esc(m.tipo)}</span><button type="button" class="side-x" id="sx" aria-label="Cerrar">×</button></div>
    <div class="side-b">${kv('Fecha', fechaHora(m.t))}${kv('Evento', EVENTOS[m.tipo] || esc(m.tipo))}${kv('Tipo', esProd(i) ? 'Producto' : 'Ingrediente')}${kv('Nombre', esc(i.name))}${m.ref ? kv('Detalle', esc(m.ref)) : ''}${m.por ? kv('Usuario', esc(m.por)) : ''}
      ${kv('Stock anterior', num(m.before) + ' ' + uAbbr(i.unit))}${kv('Stock actual', num(m.after) + ' ' + uAbbr(i.unit))}${kv('Diferencia', sgn(m.qty) + ' ' + uAbbr(i.unit), m.qty < 0 ? 'bad' : 'ok')}
      <div class="btns" style="justify-content:flex-start;margin-top:14px"><button type="button" class="btn sm" id="sctl">Ver en Control de stock</button></div></div>`;
  $('#sx', side).onclick = () => { lgF.sel = null; render(); };
  $('#sctl', side).onclick = () => { stockTab = 'insumos'; skSel = m.ins; stockQ = ''; Object.assign(skF, { ok: true, low: true, out: true, none: true, prov: '', icat: '', pcat: '' }); render(); };
}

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
    const cost = () => { const c = sum(rows, r => (DB.get('insumos', r.ins)?.costo || 0) * (r.qty ? recQty(r) : 0)); $('#rcost', m).textContent = c ? 'Costo de ingredientes: ' + money(c) + (p.price ? ' · margen ' + Math.round((1 - c / p.price) * 100) + '%' : '') : ''; };
    $('#radd', m).onclick = () => { rows.push({ ins: ins[0].id, qty: 1 }); draw(); };
    $('#rcopy', m) && ($('#rcopy', m).onchange = e => { const o = DB.get('prods', e.target.value); if (o) { rows = (o.receta || []).map(r => ({ ...r })); draw(); } });
    $('#ok', m).onclick = () => { DB.put('prods', { ...p, receta: rows.filter(r => r.ins && +r.qty > 0).map(r => ({ ins: r.ins, qty: +r.qty, ...(+r.merma > 0 ? { merma: +r.merma } : {}) })) }); close(); toast('Receta guardada'); };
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
    <div class="full"><h4>Insumos comprados</h4><div id="ci"></div>${ro ? '' : `${ins.length ? `<div class="row ci-add"><input id="ii" list="dl-ins" placeholder="Insumo: escribí para buscar" autocomplete="off" aria-label="Insumo"><datalist id="dl-ins">${ins.map(i => `<option value="${esc(i.name)}">${esc(i.unit)}</option>`).join('')}</datalist><input id="iq" type="number" step="any" inputmode="decimal" placeholder="Cantidad" style="max-width:96px" aria-label="Cantidad"><span class="muted" id="iu"></span><input id="ip" type="number" step="any" inputmode="decimal" placeholder="$ total" style="max-width:110px" aria-label="Precio total"><button type="button" class="btn sm" id="iadd">+ Agregar</button></div>` : '<p class="muted">Sin insumos: cargá el total abajo o creá insumos en Stock.</p>'}`}</div>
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
    if ($('#iadd', m)) {
      const pick = () => { const t = norm($('#ii', m).value); return t ? ins.find(i => norm(i.name) === t) : null; };
      const unit = () => { const x = pick(); $('#iu', m).textContent = x ? x.unit : ''; };
      const add = () => {
        const x = pick(), q = +$('#iq', m).value, p = +$('#ip', m).value;
        if (!x) { toast('Elegí un insumo de la lista', 1); return $('#ii', m).focus(); }
        if (!q || !p) return toast('Poné cantidad y precio total', 1);
        items.push({ ins: x.id, qty: q, costo: p / q }); $('#ii', m).value = $('#iq', m).value = $('#ip', m).value = ''; unit(); draw(); $('#ii', m).focus();
      };
      $('#ii', m).addEventListener('input', unit);
      // Enter avanza al campo siguiente y, en el precio, agrega el renglón (no manda toda la compra)
      [['#ii', '#iq'], ['#iq', '#ip'], ['#ip', null]].forEach(([a, b]) => $(a, m).addEventListener('keydown', e => { if (e.key !== 'Enter') return; e.preventDefault(); b ? $(b, m).focus() : add(); }));
      $('#iadd', m).onclick = add;
    }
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
