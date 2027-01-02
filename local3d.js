/* Morfi · local3d — el local de Shivo's en 3D (perspectiva, mirando desde la calle), con sus paredes, muebles y mesas reales.
   Las medidas son aproximadas: salen de una foto de la cámara del local (27/12/2026) y se retocan en las constantes de abajo.
   Mesas 1, 2, 3 y 19 = dos mesas cuadradas juntas. La 6 y la 8 no existen hasta que se separa una doble (settings.extras). */
'use strict';
(() => {
  const W = 4.4, L = 6.0, H = 2.75, VER = 1.7, TH = .74, F0 = 1000, NEAR = .12;      // ancho, largo, alto, vereda (m), alto de mesa, foco, plano cercano
  let F = F0;
  const DOOR = [1.9, 2.8];
  const EXTRAS = ['6', '8'], SOURCES = ['1', '2', '3', '19'];
  const SQ = .7, GAP = .14;
  const DBL = { '1': ['R', 1.0], '2': ['R', 2.85], '3': ['R', 4.5], '19': ['L', 2.3] };   // [pared, dónde empieza (m desde la puerta)]
  const VER_X = { '9': .75, '10': 3.25, '11': 4.15 };
  const YEL = '#f1bb00', BLK = '#222225';
  let CAM, ORBIT;
  const mkCam = (p, t) => {
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const nrm = v => { const m = Math.hypot(...v); return v.map(x => x / m); };
    const f = nrm(sub(t, p)), r = nrm(cross(f, [0, 0, 1])), u = cross(r, f);
    CAM = { p, f, r, u, dot, sub };
  };
  mkCam([2.9, -3.3, 5.2], [2.1, 3.3, 0]); ORBIT = CAM;
  const setOrbit = (p, t) => { mkCam(p, t); ORBIT = CAM; };
  // cámara en primera persona: yaw 0 = mirando hacia la puerta; positivo = gira a la derecha (hacia la pared del neón); pitch negativo = mira hacia abajo
  const camAt = (pos, yaw, pitch) => { const a = yaw * Math.PI / 180, b = pitch * Math.PI / 180; mkCam(pos, [pos[0] - Math.sin(a) * Math.cos(b), pos[1] - Math.cos(a) * Math.cos(b), pos[2] + Math.sin(b)]); };
  // la compu de la caja con su "cámara trasera": arriba del monitor, mirando al salón y a la puerta
  const HOME = { pos: [1.5, 4.55, 2.15], yaw: -10, pitch: -22, hfov: 88, vw: 1000, vh: 620 };
  // vista general: cámara alta mirando al salón entero (con la vereda), paredes cercanas "cortadas" como una maqueta.
  // yaw 90 = la puerta queda a la izquierda y el fondo (cocina) a la derecha; 0 / 180 / -90 giran el plano de a cuartos.
  const TOP = { mode: 'top', yaw: 90, pitch: -62, target: [2.2, 2.15, .2], dist: 16.6, distP: 21.5, hfov: 34, vw: 1000, vh: 620 };
  const sh = (hex, k) => '#' + [1, 3, 5].map(i => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k))).toString(16).padStart(2, '0')).join('');
  const cols = c => typeof c === 'string' ? { t: c, f: sh(c, .76), l: sh(c, .6), r: sh(c, .66), b: sh(c, .5) } : c;
  const rnd = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

  // qué mesas están armadas: { extra: origen }. Las que tienen una venta abierta se arman solas si falta (solo para dibujar)
  function armedMap(s, abiertas) {
    // una 6 u 8 con lugar propio en el plano (px/py) no sale de separar una doble: no se arma
    const lib = new Set(); (s.zonas || []).forEach(z => (z.tables || []).forEach(t => { if (t && typeof t.px === 'number' && typeof t.py === 'number') lib.add(String(t.n)); }));
    const m = {}; (s.extras || []).forEach(e => { if (e && e.n && !lib.has(String(e.n)) && SOURCES.includes(e.from) && !Object.values(m).includes(e.from)) m[e.n] = e.from; });
    EXTRAS.forEach(n => {
      if (m[n] || lib.has(n) || !(abiertas || []).some(o => o.mesa === n)) return;
      const f = SOURCES.find(x => !Object.values(m).includes(x)); if (f) m[n] = f;
    });
    return m;
  }
  const placed = n => !!DBL[n] || ['4', '5', '7'].includes(n) || !!VER_X[n] || EXTRAS.includes(n);
  const usable = zonas => zonas.some(z => Array.isArray(z.tables) && z.tables.filter(t => placed(t.n)).length >= 5);

  function scene({ info, accent, selT, armed, cam }) {
    const camMode = !!cam, top = camMode && cam.mode === 'top', CV = camMode ? { ...(top ? TOP : HOME), ...cam } : null;
    if (camMode) {
      let pos = CV.pos;
      if (top) {
        const a = CV.yaw * Math.PI / 180, b = CV.pitch * Math.PI / 180, d = CV.dist_ || (Math.abs(Math.sin(a)) > .5 ? CV.dist : CV.distP), f = [-Math.sin(a) * Math.cos(b), -Math.cos(a) * Math.cos(b), Math.sin(b)];
        pos = [CV.target[0] - d * f[0], CV.target[1] - d * f[1], CV.target[2] - d * f[2]];
      }
      camAt(pos, CV.yaw, CV.pitch); F = (CV.vw / 2) / Math.tan(CV.hfov * Math.PI / 360);
    } else { CAM = ORBIT; F = F0; }
    const dep = (x, y, z) => (x - CAM.p[0]) * CAM.f[0] + (y - CAM.p[1]) * CAM.f[1] + (z - CAM.p[2]) * CAM.f[2];   // profundidad delante de la cámara
    // recorta un polígono contra el plano cercano (solo en primera persona: la cámara está adentro del local)
    const clip = pts => {
      if (!camMode) return pts;
      const out = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length], da = dep(...a) - NEAR, db = dep(...b) - NEAR;
        if (da >= 0) out.push(a);
        if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]); }
      }
      return out;
    };
    const P = (x, y, z = 0) => {
      const rel = [x - CAM.p[0], y - CAM.p[1], z - CAM.p[2]], d = CAM.dot(rel, CAM.f);
      return [F * CAM.dot(rel, CAM.r) / d, -F * CAM.dot(rel, CAM.u) / d, d];
    };
    const pt = (x, y, z) => { const q = P(x, y, z); return q[0].toFixed(1) + ',' + q[1].toFixed(1); };
    const dist = (x, y, z) => Math.hypot(x - CAM.p[0], y - CAM.p[1], z - CAM.p[2]);
    const px = (m, x, y, z) => Math.min(600, Math.max(.7, m * F / Math.max(NEAR, P(x, y, z)[2])));      // metros -> píxeles a esa distancia
    const poly = (pts, fill, extra = '') => { const q = clip(pts); return q.length < 3 ? '' : `<polygon points="${q.map(p => pt(...p)).join(' ')}" fill="${fill}"${extra}/>`; };
    const line = (a, b, stroke, w, extra = '') => {
      if (camMode) {
        const da = dep(...a) - NEAR, db = dep(...b) - NEAR;
        if (da < 0 && db < 0) return '';
        if (da < 0 || db < 0) { const t = da / (da - db), c = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; if (da < 0) a = c; else b = c; }
      }
      return `<line x1="${P(...a)[0].toFixed(1)}" y1="${P(...a)[1].toFixed(1)}" x2="${P(...b)[0].toFixed(1)}" y2="${P(...b)[1].toFixed(1)}" stroke="${stroke}" stroke-width="${px(w, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2).toFixed(2)}" stroke-linecap="round"${extra}/>`;
    };
    const seg = (a, b) => {
      if (camMode) {
        const da = dep(...a) - NEAR, db = dep(...b) - NEAR;
        if (da < 0 && db < 0) return '';
        if (da < 0 || db < 0) { const t = da / (da - db), c = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; if (da < 0) a = c; else b = c; }
      }
      return `M${pt(...a)}L${pt(...b)}`;
    };
    const box = (x0, y0, z0, x1, y1, z1, c, topX = '') => {
      const k = cols(c), cp = CAM.p; let s = '';
      if (cp[0] < x0) s += poly([[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]], k.l);
      if (cp[0] > x1) s += poly([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], k.r);
      if (cp[1] < y0) s += poly([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], k.f);
      if (cp[1] > y1) s += poly([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], k.b);
      if (cp[2] > z1) s += poly([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], k.t, topX);
      return s;
    };
    let dcN = 0;
    const decal = (o, eu, ev, w, h, inner) => {
      if (camMode) {
        const id = 'dc' + (dcN++), N = 14, at = (u, v) => [o[0] + eu[0] * u + ev[0] * v, o[1] + eu[1] * u + ev[1] * v, o[2] + eu[2] * u + ev[2] * v];
        let defs = `<g id="${id}">${inner}</g>`, out = '';
        for (let i = 0; i < N; i++) {
          const u0 = i / N, u1 = (i + 1) / N, cs = [at(u0, 0), at(u1, 0), at(u0, 1), at(u1, 1)];
          if (cs.some(c => dep(...c) < NEAR)) continue;
          const a = P(...cs[0]), b = P(...cs[1]), c = P(...cs[2]), sw = w / N;
          const m = [(b[0] - a[0]) / sw, (b[1] - a[1]) / sw, (c[0] - a[0]) / h, (c[1] - a[1]) / h];
          const e = a[0] - m[0] * u0 * w, f = a[1] - m[1] * u0 * w;
          defs += `<clipPath id="${id}c${i}"><rect x="${(u0 * w - .7).toFixed(2)}" y="-1" width="${(sw + 1.4).toFixed(2)}" height="${h + 2}"/></clipPath>`;
          out += `<g transform="matrix(${m.map(v => v.toFixed(5)).join(' ')} ${e.toFixed(2)} ${f.toFixed(2)})"><g clip-path="url(#${id}c${i})"><use href="#${id}"/></g></g>`;
        }
        return `<defs>${defs}</defs>${out}`;
      }
      const a = P(...o), b = P(o[0] + eu[0], o[1] + eu[1], o[2] + eu[2]), c = P(o[0] + ev[0], o[1] + ev[1], o[2] + ev[2]);
      const m = [(b[0] - a[0]) / w, (b[1] - a[1]) / w, (c[0] - a[0]) / h, (c[1] - a[1]) / h, a[0], a[1]];
      return `<g transform="matrix(${m.map(v => v.toFixed(5)).join(' ')})">${inner}</g>`;
    };
    const objs = [], over = [], ver = [], labels = [];
    const add = (list, c, svg) => list.push({ k: dist(...c), svg });
    // en primera persona las mesas se pintan con los colores del plano plano (libre verde, ocupada roja, cuenta azul)
    const PAL = camMode ? { free: '#79df9d', busy: '#f15d64', bill: '#428df1', res: '#cfd9e8' } : { free: '#1c1c1f', busy: accent, bill: '#428df1', res: '#a9bad2' };
    const EDGE = { free: '#38ae93', busy: '#cc3333', bill: '#4747b5', res: '#62748b' };

    /* ───── calle y vereda ───── */
    const gx0 = camMode ? -18 : -.7, gx1 = camMode ? 26 : W + .7;                           // en primera persona la vereda se ve hasta lejos por la vidriera
    let ground = poly([[gx0, -VER - .25, 0], [gx1, -VER - .25, 0], [gx1, 0, 0], [gx0, 0, 0]], camMode ? '#7a7a76' : '#5d5d5a');
    let g = '';
    for (let x = camMode ? Math.ceil(gx0 / .6) * .6 : -.7; x <= gx1 + .01; x += camMode ? .6 : .4) g += seg([x, -VER - .25, 0], [x, 0, 0]);
    for (let y = -VER - .25; y <= .01; y += camMode ? .6 : .4) g += seg([gx0, y, 0], [gx1, y, 0]);
    ground += `<path d="${g}" stroke="${camMode ? 'rgba(0,0,0,.16)' : 'rgba(255,255,255,.07)'}" stroke-width="1" fill="none"/>`;
    ground += poly([[gx0, -VER - .25, 0], [gx1, -VER - .25, 0], [gx1, -VER - .25, -.16], [gx0, -VER - .25, -.16]], '#3b3b39');
    ground += poly([[gx0, -VER - .25, 0], [gx1, -VER - .25, 0], [gx1, -VER - .12, 0], [gx0, -VER - .12, 0]], '#8c8c87');

    /* ───── piso del salón: tablones símil madera gris ───── */
    let floor = '';
    const pl = .2, np = Math.ceil(W / pl);
    for (let i = 0; i < np; i++) {
      const a = i * pl, b = Math.min(W, a + pl), tone = .86 + rnd(i) * .2;
      floor += poly([[a, 0, 0], [b, 0, 0], [b, L, 0], [a, L, 0]], sh('#8d8a86', tone), ` stroke="rgba(0,0,0,.13)" stroke-width=".7"`);
    }
    // juntas transversales
    let jn = '';
    for (let i = 0; i < np; i++) { const y = ((i * 1.37) % 1.9) + .5; for (let yy = y; yy < L; yy += 1.9) jn += seg([i * pl, yy, 0], [Math.min(W, (i + 1) * pl), yy, 0]); }
    floor += `<path d="${jn}" stroke="rgba(0,0,0,.12)" stroke-width=".7" fill="none"/>`;
    // zona de cocina (detrás del mostrador): piso más oscuro
    floor += poly([[0, 4.95, 0], [2.15, 4.95, 0], [2.15, L, 0], [0, L, 0]], 'rgba(20,20,22,.45)');

    /* ───── paredes ───── */
    const WT = .16, cap = '#cfd2d4';
    let wR = '', wL = '', wB = '';
    // derecha (mural): cara interna blanca
    wR += box(W, 0, 0, W + WT, L, H, { t: cap, f: '#d5d8da', l: '#eceff1', r: '#cfd2d4', b: '#cfd2d4' });
    // izquierda: azulejos / pared negra con el neón / pared amarilla
    const LW = [[0, 2.2, '#9db0ab'], [2.2, 3.95, '#141416'], [3.95, L, '#d7a900']];
    LW.forEach(([a, b, c]) => { wL += box(-WT, a, 0, 0, b, H, { t: cap, f: '#2a2a2c', l: sh(c, .5), r: c, b: sh(c, .6) }); });
    // fondo: cocina (azulejo negro), heladera, azulejo blanco
    const BW = [[0, 2.15, '#18181b'], [2.15, 2.9, '#e8eaeb'], [2.9, W, '#e8eaeb']];
    BW.forEach(([a, b, c]) => { wB += box(a, L, 0, b, L + WT, H, { t: cap, f: c, l: sh(c, .8), r: sh(c, .8), b: sh(c, .6) }); });
    // azulejos grandes (60×60) de la pared izquierda, cerca de la puerta
    const TC = ['#9db6ad', '#8ea5bb', '#b8c4c2', '#a9bfb3', '#8aa1b4'];
    for (let j = 0; j < 4; j++) for (let k = 0; k < 5; k++) {
      const y0 = j * .6, y1 = Math.min(2.2, y0 + .6), z0 = k * .6, z1 = Math.min(H, z0 + .6);
      wL += poly([[0, y0, z0], [0, y1, z0], [0, y1, z1], [0, y0, z1]], TC[Math.floor(rnd(j * 7 + k * 3) * TC.length)], ` stroke="#0d0d0f" stroke-width="${px(.012, 0, (y0 + y1) / 2, (z0 + z1) / 2).toFixed(2)}"`);
    }
    // azulejo tipo subte: negro en la cocina, blanco a la derecha
    let sub = '';
    for (let z = .95; z < 2.05; z += .1) { sub += line([0, L, z], [2.15, L, z], 'rgba(255,255,255,.14)', .006); sub += line([2.9, L, z], [W, L, z], 'rgba(0,0,0,.13)', .006); }
    wB += sub;
    // estante con vasos y repisa negra
    wB += box(.2, L - .22, 1.55, 2.0, L, 1.6, '#2c2c2f');
    for (let i = 0; i < 9; i++) wB += box(.3 + i * .19, L - .17, 1.6, .38 + i * .19, L - .09, 1.74, '#8fa0aa');
    wB += box(3.15, L - .3, 1.05, W, L, 1.1, '#1c1c1f');
    // cartel de neón SHIVO'S en la pared negra
    const neon = `<g fill="none" stroke-linecap="round" stroke-linejoin="round">
        <g stroke="#fff" stroke-width="9" opacity=".22"><path d="M16,66 C16,26 58,8 100,8 C142,8 184,26 184,66"/><path d="M16,98 C16,124 58,134 100,134 C142,134 184,124 184,98"/></g>
        <path d="M16,66 C16,26 58,8 100,8 C142,8 184,26 184,66" stroke="#fff" stroke-width="3.2"/>
        <path d="M18,66 q8,9 16,0 q8,9 16,0 q8,9 16,0" stroke="#7dffa0" stroke-width="2.6"/>
        <path d="M16,98 C16,124 58,134 100,134 C142,134 184,124 184,98" stroke="#fff" stroke-width="3.2"/>
        <path d="M52,92 q12,-14 24,0 t24,0 t24,0 t24,0" stroke="#ff3d5e" stroke-width="3.2"/>
        <text x="100" y="78" text-anchor="middle" transform="rotate(-9 100 70)" font-family="HV,Impact,sans-serif" font-size="30" fill="#fff" stroke="#fff" stroke-width=".5" style="letter-spacing:1px">SHIVO'S</text></g>`;
    wL += decal([0, 2.35, 2.45], [0, 1.55, 0], [0, 0, -1.15], 200, 142, neon);
    // mural en carbonilla (pared derecha)
    let mu = '<ellipse cx="150" cy="150" rx="60" ry="78" fill="#9aa0a6" opacity=".22"/>';
    for (let i = 0; i < 34; i++) { const a = rnd(i + 3) * Math.PI * 2, r1 = 28 + rnd(i) * 34, r2 = 70 + rnd(i + 9) * 70; mu += `<path d="M${150 + Math.cos(a) * r1},${140 + Math.sin(a) * r1 * 1.2} q${Math.cos(a + .6) * r2 * .5},${Math.sin(a + .6) * r2 * .5} ${Math.cos(a) * r2},${Math.sin(a) * r2 * 1.1}" stroke="#4d5157" stroke-width="${1.2 + rnd(i + 20) * 3}" fill="none" opacity="${.18 + rnd(i + 40) * .32}" stroke-linecap="round"/>`; }
    mu += '<path d="M130,150 q10,-8 20,0 M160,150 q10,-8 20,0 M152,160 q-2,14 4,16 M135,190 q16,10 32,0" stroke="#3d4147" stroke-width="3" fill="none" opacity=".5" stroke-linecap="round"/>';
    wR += decal([W, 5.0, 2.55], [0, -2.6, 0], [0, 0, -1.7], 300, 195, mu);
    // zócalos
    wR += box(W - .02, 0, 0, W, L, .1, '#c9cdd0');
    let walls = wR + wL + wB;
    // vista general: las paredes que quedan entre la cámara y el salón se bajan (zócalo), como en una maqueta
    if (top) {
      const cp = CAM.p, rim = (x0, y0, x1, y1) => box(x0, y0, 0, x1, y1, .3, { t: cap, f: '#d5d8da', l: '#eceff1', r: '#cfd2d4', b: '#cfd2d4' });
      walls = (cp[0] > W + WT ? rim(W, 0, W + WT, L) : wR) + (cp[0] < -WT ? rim(-WT, 0, 0, L) : wL) + (cp[1] > L + WT ? rim(0, L, W, L + WT) : wB);
    }

    /* ───── muebles fijos ───── */
    // mostrador de la caja con exhibidora (frente negro con luces)
    {
      const x0 = .3, x1 = 1.9, y0 = 4.2, y1 = 4.95, z1 = 1.05;
      let s = box(x0, y0, 0, x1, y1, z1, { t: '#1f1f22', f: '#0f0f11', l: '#0a0a0b', r: '#0a0a0b', b: '#0a0a0b' });
      for (let z = .14; z < z1 - .05; z += .13) s += line([x0 + .04, y0, z], [x1 - .04, y0, z], 'rgba(255,255,255,.09)', .018);
      if (!camMode || dep(x0, y0, z1) > 1.1) { const L3 = [[x0, y0, 0], [x0, y0, z1], [x1, y0, z1], [x1, y0, 0]]; for (let q = 0; q < 3; q++) s += line(L3[q], L3[q + 1], '#d6ffe0', .028, ' opacity=".9"'); }
      s += box(.45, 4.45, z1, 1.0, 4.5, z1 + .3, '#101012') + box(.5, 4.35, z1, .9, 4.65, z1 + .02, '#2a2a2c');   // monitor
      s += box(1.15, 4.4, z1, 1.4, 4.7, z1 + .11, '#d9dcdf') + box(1.5, 4.45, z1, 1.64, 4.6, z1 + .28, '#0d0d0e') + box(.3, 4.6, z1, .42, 4.78, z1 + .3, '#0d0d0e');
      add(objs, [1.1, 4.6, .5], `<g class="ar-fix">${s}</g>`);
      add(objs, [1.1, 4.2, 0], poly([[x0 - .05, y0 - .05, 0], [x1 + .05, y0 - .05, 0], [x1 + .05, y1 + .05, 0], [x0 - .05, y1 + .05, 0]], 'rgba(0,0,0,.3)'));
      // lámpara colgante (en primera persona queda pegada a la cámara: no se dibuja)
      const lx = .75, ly = 4.1;
      if (!camMode) add(objs, [lx, ly, 2.0], line([lx, ly, H], [lx, ly, 2.05], '#111', .012) + box(lx - .09, ly - .09, 1.84, lx + .09, ly + .09, 2.05, '#1a1a1c') + (dep(lx, ly, 1.9) < NEAR ? '' : `<circle cx="${P(lx, ly, 1.9)[0].toFixed(1)}" cy="${P(lx, ly, 1.9)[1].toFixed(1)}" r="${px(.05, lx, ly, 1.9).toFixed(1)}" fill="#ffe9a0"/>`));
    }
    // cocina (simplificada): mesada de acero contra el fondo con plancha
    add(objs, [1.1, 5.8, .5], box(.2, 5.55, 0, 2.05, L, .92, { t: '#c3c8cc', f: '#9ba1a6', l: '#80868b', r: '#80868b', b: '#80868b' }) + box(.55, 5.65, .92, 1.45, 5.95, 1.0, '#2b2d30') + box(1.6, 5.7, .92, 1.9, 5.9, 1.2, '#a9aeb2'));
    // heladera de Coca-Cola
    {
      const x0 = 2.2, x1 = 2.85, y0 = L - .62, z1 = 1.95;
      let s = box(x0, y0, 0, x1, L, z1, { t: '#d11a22', f: '#c4161d', l: '#8e1016', r: '#8e1016', b: '#8e1016' });
      s += poly([[x0 + .05, y0, .18], [x1 - .05, y0, .18], [x1 - .05, y0, z1 - .16], [x0 + .05, y0, z1 - .16]], '#cfe3ee');
      for (let z = .5; z < 1.7; z += .36) { s += line([x0 + .05, y0, z], [x1 - .05, y0, z], 'rgba(0,0,0,.35)', .012); for (let x = x0 + .1; x < x1 - .06; x += .075) s += line([x, y0, z + .02], [x, y0, z + .2], rnd(x * 40 + z * 9) > .5 ? '#7a1113' : '#1d1d1d', .045); }
      add(objs, [(x0 + x1) / 2, L - .3, 1], s);
    }
    // parlante (contra la pared derecha, junto a la puerta)
    {
      const x0 = 3.72, x1 = W - .08, y0 = .02, y1 = .66, z1 = 1.0;
      let s = box(x0, y0, 0, x1, y1, z1, { t: '#17171a', f: '#0e0e10', l: '#0a0a0b', r: '#0a0a0b', b: '#0a0a0b' });
      const hx = (a, b) => [[x0 + (x1 - x0) * a, y0 + (y1 - y0) * .22, z1], [x0 + (x1 - x0) * b, y0 + (y1 - y0) * .22, z1], [x0 + (x1 - x0) * b, y0 + (y1 - y0) * .46, z1], [x0 + (x1 - x0) * a, y0 + (y1 - y0) * .46, z1]];
      s += poly(hx(.2, .8), '#050506', ' stroke="#4a4a50" stroke-width="1.2"');
      s += poly(hx(.2, .8).map(p => [p[0], p[1] + (y1 - y0) * .32, p[2]]), '#050506', ' stroke="#4a4a50" stroke-width="1.2"');
      add(objs, [(x0 + x1) / 2, .35, .5], s);
    }
    // mostrador amarillo de la entrada
    add(objs, [.5, .35, .5], box(0, .1, 0, .95, .62, .95, { t: '#e6b500', f: '#c69a00', l: '#a98300', r: '#a98300', b: '#a98300' }) + box(.15, .2, .95, .55, .5, 1.04, '#d9dcdf'));

    /* ───── mesas ───── */
    const bench = (x0, x1, y0, y1) => {
      let s = box(x0, y0, .38, x1, y1, .45, '#1b1b1e');
      for (let i = 1; i < 4; i++) s += line([x0 + (x1 - x0) * i / 4, y0, .451], [x0 + (x1 - x0) * i / 4, y1, .451], 'rgba(255,255,255,.1)', .008);
      for (const [x, y] of [[x0 + .04, y0 + .04], [x1 - .04, y0 + .04], [x0 + .04, y1 - .04], [x1 - .04, y1 - .04]]) s += line([x, y, 0], [x, y, .38], '#0b0b0c', .035);
      return s;
    };
    const person = (x, y, col, z = .45) => {
      const [sx, sy, d] = P(x, y, z + .27), [hx, hy] = P(x, y, z + .66), k = F / d;
      if (d < NEAR * 2 || camMode) return '';
      return `<g stroke="rgba(0,0,0,.5)" stroke-width=".9"><ellipse cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" rx="${(.17 * k).toFixed(1)}" ry="${(.26 * k).toFixed(1)}" fill="${sh(col, .85)}"/><circle cx="${hx.toFixed(1)}" cy="${hy.toFixed(1)}" r="${(.095 * k).toFixed(1)}" fill="${col}"/></g>`;
    };
    const chair = (x, y, d, col, lit) => {
      const s = .2, k = cols(col);
      let legs = '';
      for (const [ox, oy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) legs += line([x + ox * .165, y + oy * .165, 0], [x + ox * .165, y + oy * .165, .42], sh(col, .5), .028);
      const seat = box(x - s, y - s, .42, x + s, y + s, .465, { t: sh(col, 1.15), f: sh(col, .85), l: sh(col, .65), r: sh(col, .7), b: sh(col, .55) });
      const bx = d[0] ? x - d[0] * (s - .015) : x, by = d[1] ? y - d[1] * (s - .015) : y;
      const back = d[0] ? box(bx - .015, y - s, .465, bx + .015, y + s, .88, k) : box(x - s, by - .015, .465, x + s, by + .015, .88, k);
      const who = lit ? person(x, y, lit) : '';
      const backFirst = dist(bx, by, .7) > dist(x, y, .45);
      return `<g stroke="rgba(0,0,0,.35)" stroke-width=".6" stroke-linejoin="round">${legs}${backFirst ? back + seat + who : seat + who + back}</g>`;
    };
    const tableTop = (m, I, hot, lens = 1) => {
      const c = PAL[I.st], free = I.st === 'free';
      let s = camMode
        ? box(m.x0, m.y0, TH - .045, m.x1, m.y1, TH, { t: c, f: '#0b0b0c', l: '#0b0b0c', r: '#0b0b0c', b: '#0b0b0c' }, ` class="tp" stroke="${EDGE[I.st]}" stroke-width="1.6" stroke-linejoin="round"`)
        : box(m.x0, m.y0, TH - .045, m.x1, m.y1, TH, { t: c, f: free ? '#0b0b0c' : sh(c, .7), l: free ? '#0b0b0c' : sh(c, .55), r: free ? '#0b0b0c' : sh(c, .6), b: '#0b0b0c' }, ` class="tp"${free ? ' stroke="#55555b" stroke-width=".9"' : ''}`);
      if (lens > 1) for (let i = 1; i < lens; i++) { const yy = m.y0 + (m.y1 - m.y0) * i / lens; s += line([m.x0, yy, TH + .001], [m.x1, yy, TH + .001], free ? 'rgba(255,255,255,.2)' : 'rgba(0,0,0,.35)', .008); }
      if (hot) s += poly([[m.x0, m.y0, TH + .002], [m.x1, m.y0, TH + .002], [m.x1, m.y1, TH + .002], [m.x0, m.y1, TH + .002]], 'none', ` stroke="#ffd400" stroke-width="3" stroke-linejoin="round"`);
      return s;
    };
    const legsOf = (m, long) => {
      let s = '';
      const xs = [m.x0 + .05, m.x1 - .05], ys = [m.y0 + .05, m.y1 - .05];
      xs.forEach(x => ys.forEach(y => s += line([x, y, 0], [x, y, TH - .045], '#0b0b0c', .035)));
      return s;
    };
    const tables = [];   // para las etiquetas y la lista de dibujados
    const putTable = (n, m, seats, extra = {}) => {
      const I = info({ n }), sentados = I.o ? (I.o.pax || 1) : 0, hot = selT != null && selT === n;
      const late = I.st === 'bill' || (I.st === 'busy' && I.m > 45), cx = (m.x0 + m.x1) / 2, cy = (m.y0 + m.y1) / 2;
      const lit = I.st === 'free' || I.st === 'res' ? null : PAL[I.st];
      // sombra y aro en el piso
      let fl = poly([[m.x0 - .03, m.y0 + .02, 0], [m.x1 + .06, m.y0 + .02, 0], [m.x1 + .06, m.y1 + .06, 0], [m.x0 - .03, m.y1 + .06, 0]], 'rgba(0,0,0,.3)');
      if (late) fl += poly([[m.x0 - .3, m.y0 - .3, 0], [m.x1 + .3, m.y0 - .3, 0], [m.x1 + .3, m.y1 + .3, 0], [m.x0 - .3, m.y1 + .3, 0]], 'none', ` class="ar-pulse" stroke="${I.st === 'bill' ? '#428df1' : '#ff4d3d'}" stroke-width="2.5" stroke-linejoin="round"`);
      add(objs, [cx, cy, 0], fl);
      // sillas (la ocupación prende las primeras)
      seats.forEach((st, i) => {
        if (st.bench) { if (i < sentados) add(objs, [st.x, st.y, .6], person(st.x, st.y, lit || '#ccc', .45)); return; }
        add(objs, [st.x, st.y, .5], chair(st.x, st.y, st.d, st.c, i < sentados && lit ? lit : null));
      });
      add(objs, [cx, cy, TH], `<g class="ar-t" data-m="${n}" stroke="rgba(0,0,0,.4)" stroke-width=".6" stroke-linejoin="round">${legsOf(m)}${tableTop(m, I, hot, extra.lens || 1)}</g>`);
      tables.push({ n, I, ax: cx, ay: cy, late });
    };

    // dobles (1, 2, 3 contra la pared derecha con banco; 19 contra la izquierda)
    Object.entries(DBL).forEach(([n, [side, y0]]) => {
      const ex = Object.keys(armed).find(e => armed[e] === n) || null, R = side === 'R';
      const x0 = R ? W - 1.0 : .12, x1 = x0 + SQ, split = !!ex;
      const A = { x0, x1, y0, y1: y0 + SQ }, B = split ? { x0, x1, y0: y0 + SQ + GAP, y1: y0 + 2 * SQ + GAP } : null, J = split ? null : { x0, x1, y0, y1: y0 + 2 * SQ };
      const ac = R ? x0 - .3 : x1 + .3, d = R ? [1, 0] : [-1, 0];
      const yA = y0 + SQ / 2, yB = (split ? B.y0 : y0 + SQ) + SQ / 2, endA = y0 - .27, endB = (split ? B.y1 : J.y1) + .27;
      const sA = [{ x: ac, y: yA, d, c: R ? YEL : BLK }];
      const sB = [{ x: ac, y: yB, d, c: R ? BLK : YEL }];
      if (!R) { sA.push({ x: (x0 + x1) / 2, y: endA, d: [0, 1], c: BLK }); sB.push({ x: (x0 + x1) / 2, y: endB, d: [0, -1], c: YEL }); }
      const bn = R ? [{ x: W - .24, y: yA, bench: 1 }, { x: W - .24, y: yB, bench: 1 }] : [];
      if (R) { if (split) { add(objs, [W - .2, y0 + SQ / 2, .3], bench(W - .4, W - .04, y0 - .05, A.y1 + .05)); add(objs, [W - .2, B.y0 + SQ / 2, .3], bench(W - .4, W - .04, B.y0 - .05, B.y1 + .05)); } else add(objs, [W - .2, y0 + SQ, .3], bench(W - .4, W - .04, y0 - .05, J.y1 + .05)); }
      const seatsA = sA.concat(bn.slice(0, 1)), seatsB = sB.concat(bn.slice(1));
      if (split) { putTable(n, A, seatsA); putTable(ex, B, seatsB); }
      else {
        // doble junta: la ocupación recorre las sillas y después el banco
        const all = sA.slice(0, 1).concat(sB.slice(0, 1), sA.slice(1), sB.slice(1), bn, R ? [{ x: W - .24, y: y0 + SQ, bench: 1 }] : []);
        putTable(n, J, all, { lens: 2 });
      }
    });
    // mesa 4 (rectangular, con banco del lado de la mesa 7)
    add(objs, [1.0, 1.55, .3], bench(.78, 1.12, .85, 2.25));
    putTable('4', { x0: 1.15, x1: 1.85, y0: .95, y1: 2.2 }, [{ x: 2.1, y: 1.3, d: [-1, 0], c: BLK }, { x: 2.1, y: 1.85, d: [-1, 0], c: BLK }, { x: .95, y: 1.3, bench: 1 }, { x: .95, y: 1.85, bench: 1 }]);
    // mesa 7 (chica, contra los azulejos)
    putTable('7', { x0: .12, x1: .72, y0: 1.15, y1: 1.95 }, [{ x: .42, y: .85, d: [0, 1], c: BLK }, { x: .42, y: 2.25, d: [0, -1], c: BLK }]);
    // mesa 5 (cuadrada, frente a la exhibidora)
    putTable('5', { x0: 1.45, x1: 2.15, y0: 3.05, y1: 3.75 }, [{ x: 1.8, y: 4.0, d: [0, -1], c: YEL }, { x: 1.8, y: 2.8, d: [0, 1], c: BLK }]);

    /* ───── frente: zócalo, vidriera y puerta ───── */
    {
      let s = box(-WT, -WT, 0, DOOR[0], 0, .35, '#2a2a2d') + box(DOOR[1], -WT, 0, W + WT, 0, .35, '#2a2a2d');
      const glass = (a, b) => poly([[a, 0, .35], [b, 0, .35], [b, 0, H - .22], [a, 0, H - .22]], 'rgba(176,218,255,.08)', ' stroke="rgba(190,225,255,.35)" stroke-width=".8"');
      s += glass(0, DOOR[0]) + glass(DOOR[1], W);
      const mull = x => line([x, 0, .35], [x, 0, H - .22], 'rgba(24,24,28,.55)', .03);
      [0, .95, DOOR[0], DOOR[1], 3.6, W].forEach(x => s += mull(x));
      s += line([0, 0, H - .22], [W, 0, H - .22], 'rgba(24,24,28,.4)', .03);
      s += poly([[DOOR[0] + .04, 0, .02], [DOOR[1] - .04, 0, .02], [DOOR[1] - .04, 0, H - .26], [DOOR[0] + .04, 0, H - .26]], 'rgba(176,218,255,.12)', ' stroke="#2c2c30" stroke-width="2"');
      s += line([DOOR[1] - .14, 0, .9], [DOOR[1] - .14, 0, 1.45], '#d6d9dc', .03);
      if (camMode) s += box(-WT, -WT, H - .22, W + WT, 0, H, '#1b1b1d');
      if (top && CAM.p[1] < -WT) s = box(-WT, -WT, 0, W + WT, 0, .3, '#2a2a2d');
      over.push({ k: 0, svg: s });
    }
    // vereda: 3 mesas chicas iguales a la 7, con 2 sillas cada una
    Object.entries(VER_X).forEach(([n, cx]) => {
      const m = { x0: cx - .4, x1: cx + .4, y0: -1.3, y1: -.7 };
      const I = info({ n }), sentados = I.o ? (I.o.pax || 1) : 0, hot = selT != null && selT === n, late = I.st === 'bill' || (I.st === 'busy' && I.m > 45);
      const lit = I.st === 'free' || I.st === 'res' ? null : PAL[I.st], cy = -1.0;
      let fl = poly([[m.x0 - .03, m.y0 + .02, 0], [m.x1 + .06, m.y0 + .02, 0], [m.x1 + .06, m.y1 + .06, 0], [m.x0 - .03, m.y1 + .06, 0]], 'rgba(0,0,0,.3)');
      if (late) fl += poly([[m.x0 - .3, m.y0 - .45, 0], [m.x1 + .3, m.y0 - .45, 0], [m.x1 + .3, m.y1 + .45, 0], [m.x0 - .3, m.y1 + .45, 0]], 'none', ` class="ar-pulse" stroke="${I.st === 'bill' ? '#428df1' : '#ff4d3d'}" stroke-width="2.5" stroke-linejoin="round"`);
      add(ver, [cx, cy, 0], fl);
      [{ x: cx, y: -.42, d: [0, -1] }, { x: cx, y: -1.58, d: [0, 1] }].forEach((st, i) => add(ver, [st.x, st.y, .5], chair(st.x, st.y, st.d, BLK, i < sentados && lit ? lit : null)));
      add(ver, [cx, cy, TH], `<g class="ar-t" data-m="${n}" stroke="rgba(0,0,0,.4)" stroke-width=".6" stroke-linejoin="round">${legsOf(m)}${tableTop(m, I, hot)}</g>`);
      tables.push({ n, I, ax: cx, ay: cy, late });
    });


    /* ───── primera persona: la vista desde la caja, mirando al salón y a la calle ───── */
    if (camMode) {
      const night = !!CV.night, nt = night ? .36 : 1, dim = c => night ? sh(c, nt) : c;
      const SY = -VER - .25;                                  // cordón de la vereda
      let out = top ? `<rect x="${-CV.vw / 2}" y="${-CV.vh / 2}" width="${CV.vw}" height="${CV.vh}" fill="${night ? '#1a1a1d' : '#e4e1d9'}"/>` : `<defs><linearGradient id="skyg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${night ? '#0b1329' : '#79b6e6'}"/><stop offset=".62" stop-color="${night ? '#1f2a4a' : '#d3e7f5'}"/></linearGradient></defs><rect x="${-CV.vw / 2}" y="${-CV.vh / 2}" width="${CV.vw}" height="${CV.vh}" fill="url(#skyg)"/>`;
      if (!top) {
      // edificios de enfrente
      const BC = ['#c9b79c', '#a9b7aa', '#bda99f', '#9fabbb', '#c8c0b0', '#93a09a', '#b5a58f'];
      let bx = -14, bi = 0;
      while (bx < 30) {
        const bw = 4.5 + rnd(bi + 5) * 4, bh = 7 + Math.floor(rnd(bi + 11) * 4) * 1.6, col = dim(BC[bi % BC.length]);
        out += box(bx, -19, 0, bx + bw, -11.5, bh, { t: col, f: col, l: sh(col, .8), r: sh(col, .8), b: col });
        // local de planta baja y ventanas
        out += poly([[bx + .3, -11.5, 0], [bx + bw - .3, -11.5, 0], [bx + bw - .3, -11.5, 2.7], [bx + .3, -11.5, 2.7]], dim(rnd(bi) > .5 ? '#34383c' : '#7a5b3c'));
        for (let f = 0; f < Math.floor((bh - 3.2) / 2.4); f++) for (let wx = bx + .8; wx < bx + bw - 1.1; wx += 1.7) {
          const z0 = 3.5 + f * 2.4, lit = night && rnd(wx * 9 + f * 3 + bi) > .55;
          out += poly([[wx, -11.5, z0], [wx + 1.0, -11.5, z0], [wx + 1.0, -11.5, z0 + 1.35], [wx, -11.5, z0 + 1.35]], lit ? '#ffd98a' : dim('#58788f'));
        }
        bx += bw + .15; bi++;
      }
      // calle, vereda de enfrente y rayas
      out += poly([[-60, SY, 0], [80, SY, 0], [80, -9.4, 0], [-60, -9.4, 0]], dim('#4b4b4e'));
      out += poly([[-60, -9.4, 0], [80, -9.4, 0], [80, -11.5, 0], [-60, -11.5, 0]], dim('#8d8d88'));
      for (let x = -40; x < 60; x += 3.4) out += poly([[x, -5.75, 0], [x + 1.6, -5.75, 0], [x + 1.6, -5.55, 0], [x, -5.55, 0]], night ? '#8d8c70' : '#e6e3b0');
      }
      if (top) out += poly([[-18, SY - 3.0, 0], [26, SY - 3.0, 0], [26, SY, 0], [-18, SY, 0]], dim('#5b5b5e'));
      // vereda propia + autos estacionados
      out += ground;
      const car = (x0, y0, col) => {
        const c = dim(col), gl = dim('#2c3c48');
        let k = box(x0 + .55, y0 - .02, 0, x0 + 1.2, y0 + .2, .34, '#0c0c0d') + box(x0 + 3.1, y0 - .02, 0, x0 + 3.75, y0 + .2, .34, '#0c0c0d');
        k += box(x0, y0, .28, x0 + 4.3, y0 + 1.75, .92, { t: c, f: c, l: sh(c, .7), r: sh(c, .7), b: c });
        k += box(x0 + .85, y0 + .12, .92, x0 + 3.2, y0 + 1.63, 1.42, { t: sh(c, 1.05), f: gl, l: gl, r: gl, b: gl });
        return k;
      };
      const cars = [[2.2, -3.0, '#c9ccd0'], [8.4, -3.0, '#a63232'], [-6, -3.1, '#355c9a']].map(([x, y, c]) => ({ k: dist(x + 2, y + .9, .6), svg: car(x, y, c) })).sort((a, b) => b.k - a.k);
      ver.sort((a, b) => b.k - a.k);
      out += (top ? '' : cars.map(c => c.svg).join('')) + ver.map(o => o.svg).join('') + over.map(o => o.svg).join('');
      // piso, paredes y techo del local; después los muebles
      let ceil = poly([[0, 0, H], [W, 0, H], [W, L, H], [0, L, H]], '#2a2a2d');
      for (const x of [.9, 2.2, 3.5]) {
        ceil += line([x, 0, H - .03], [x, L, H - .03], '#0e0e10', .06);
        for (let y = .7; y < L - .2; y += 1.2) {
          ceil += box(x - .06, y - .06, H - .2, x + .06, y + .06, H - .03, '#17171a') + poly([[x - .05, y - .05, H - .2], [x + .05, y - .05, H - .2], [x + .05, y + .05, H - .2], [x - .05, y + .05, H - .2]], '#fff2c0');
        }
      }
      if (top) ceil = '';
      objs.sort((a, b) => b.k - a.k);
      out += floor + walls + ceil + objs.map(o => o.svg).join('');
      // etiquetas (dentro de la imagen) y avisos de mesas que quedan fuera de cuadro
      const hw = CV.vw / 2, hh = CV.vh / 2;
      let lb = '';
      const offs = [];
      const an = tables.map(t => {
        const lz = top ? TH : TH + .2, rel = [t.ax - CAM.p[0], t.ay - CAM.p[1], lz - CAM.p[2]], d = CAM.dot(rel, CAM.f), lat = CAM.dot(rel, CAM.r);
        const a = d > NEAR ? P(t.ax, t.ay, lz) : null;
        const inView = !!a && Math.abs(a[0]) < hw - 26 && a[1] > -hh + 28 && a[1] < hh - 22;
        return { t, a, d, lat, inView };
      });
      an.filter(x => x.inView).sort((p, q) => q.d - p.d).forEach(({ t, a, d }, idx) => {
        const I = t.I, k = top ? 1 : Math.max(.8, Math.min(1.25, 3.0 / d));
        const inner = I.st === 'busy' || I.st === 'bill' ? `<span class="i"><b>${money(I.c.total)}</b><em>${I.st === 'bill' ? 'CUENTA · ' : ''}${I.m} min${I.o.pax ? ' · ' + I.o.pax + 'p' : ''}</em></span>` : I.st === 'res' ? `<span class="i"><b>${esc(I.r.hora)}</b><em>${esc(I.r.nombre)}</em></span>` : '';
        lb += `<button class="ar-lbl ${I.st}${t.late && I.st === 'busy' ? ' late' : ''}${selT != null && selT === t.n ? ' sel' : ''}" data-m="${esc(t.n)}" style="left:${((a[0] + hw) / CV.vw * 100).toFixed(3)}%;top:${((a[1] + hh) / CV.vh * 100).toFixed(3)}%;--k:${k.toFixed(3)};z-index:${10 + idx}" aria-label="Mesa ${esc(t.n)}"><span class="n">${esc(t.n)}</span>${inner}</button>`;
      });
      an.filter(x => !x.inView).sort((p, q) => p.d - q.d).forEach(({ t, lat, d }) => offs.push({ n: t.n, st: t.I.st, side: (d > NEAR ? lat : -lat) < 0 ? 'L' : 'R', late: t.late }));
      const pill = o => `<button class="ar-off ${o.st}${o.late ? ' late' : ''}" data-m="${esc(o.n)}" aria-label="Mesa ${esc(o.n)} (fuera de cuadro)">${o.side === 'L' ? '<i>◀</i>' : ''}<b>${esc(o.n)}</b>${o.side === 'R' ? '<i>▶</i>' : ''}</button>`;
      const offHtml = ['L', 'R'].map(sd => `<div class="ar-offs ${sd}">${offs.filter(o => o.side === sd).map(pill).join('')}</div>`).join('');
      const yawN = ((CV.yaw % 360) + 540) % 360 - 180;
      const facing = Math.abs(yawN) < 38 ? 'la puerta' : yawN < 0 ? 'la pared del mural' : 'la pared del neón';
      const svg = `<svg viewBox="${-hw} ${-hh} ${CV.vw} ${CV.vh}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${top ? 'El local visto desde arriba' : 'El local visto desde la caja'}" preserveAspectRatio="xMidYMid slice">${out}</svg>`;
      return { vw: CV.vw, vh: CV.vh, svg, labels: lb, off: offHtml, facing: top ? '' : facing, top, n: tables.length, busy: tables.filter(t => t.I.st === 'busy' || t.I.st === 'bill').length };
    }

    /* ───── armado final ───── */
    objs.sort((a, b) => b.k - a.k); ver.sort((a, b) => b.k - a.k);
    const corners = [[-.7, -VER - .25, 0], [W + .7, -VER - .25, -.16], [-WT, L + WT, H], [W + WT, L + WT, H], [-WT, 0, H], [W + WT, 0, H], [-.7, 0, 0], [W + .7, 0, 0]];
    const xs = [], ys = [];
    corners.forEach(c => { const q = P(...c); xs.push(q[0]); ys.push(q[1]); });
    // etiquetas y líneas guía
    let leaders = '', lbls = '';
    const anchors = tables.map(t => ({ t, a: P(t.ax, t.ay, TH + .5 + (t.I.st === 'free' ? 0 : .35)), b: P(t.ax, t.ay, TH) }));
    anchors.forEach(({ a }) => { xs.push(a[0] - 46, a[0] + 46); ys.push(a[1] - 34); });
    const vx = Math.min(...xs) - 14, vy = Math.min(...ys) - 40, vw = Math.max(...xs) + 14 - vx, vh = Math.max(...ys) + 16 - vy;
    const ordered = anchors.slice().sort((p, q) => q.a[2] - p.a[2]);
    ordered.forEach(({ t, a, b }, idx) => {
      const I = t.I, lc = { free: '#9a9a92', busy: accent, bill: '#428df1', res: '#a9bad2' }[I.st];
      leaders += `<line x1="${b[0].toFixed(1)}" y1="${b[1].toFixed(1)}" x2="${a[0].toFixed(1)}" y2="${a[1].toFixed(1)}" stroke="${lc}" stroke-width="1.4"/><circle cx="${b[0].toFixed(1)}" cy="${b[1].toFixed(1)}" r="3" fill="${lc}"/>`;
      const inner = I.st === 'busy' || I.st === 'bill' ? `<span class="i"><b>${money(I.c.total)}</b><em>${I.st === 'bill' ? 'CUENTA · ' : ''}${I.m} min${I.o.pax ? ' · ' + I.o.pax + 'p' : ''}</em></span>` : I.st === 'res' ? `<span class="i"><b>${esc(I.r.hora)}</b><em>${esc(I.r.nombre)}</em></span>` : '';
      lbls += `<button class="ar-lbl ${I.st}${t.late && I.st === 'busy' ? ' late' : ''}${selT != null && selT === t.n ? ' sel' : ''}" data-m="${esc(t.n)}" style="left:${((a[0] - vx) / vw * 100).toFixed(3)}%;top:${((a[1] - vy) / vh * 100).toFixed(3)}%;z-index:${10 + idx}" aria-label="Mesa ${esc(t.n)}"><span class="n">${esc(t.n)}</span>${inner}</button>`;
    });
    const svg = `<svg viewBox="${vx.toFixed(1)} ${vy.toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Plano del local en 3D">${ground}${floor}${walls}${objs.map(o => o.svg).join('')}${over.map(o => o.svg).join('')}${ver.map(o => o.svg).join('')}${leaders}</svg>`;
    return { vw, vh, svg, labels: lbls, n: tables.length, busy: tables.filter(t => t.I.st === 'busy' || t.I.st === 'bill').length };
  }

  // Plano plano (sin 3D): mesas, bancos de madera y sillas de adentro, en metros (x = a lo ancho, y = desde la puerta).
  // Medidas de la escena de arriba, salvo la 3 (horizontal, contra la pared del fondo: foto de la cámara, 28/12/2026) y la disposición de la 4, 5, 7 y 19, que es la que pidió Ivan el 02/01/2027.
  // Las dobles (1, 2, 3, 19) son dos mesas cuadradas juntas; si se separan (settings.extras) quedan dos cuadradas.
  // Devuelve { T: { mesa: {x0,x1,y0,y1} }, B: [bancos], C: [{ x, y, f, c }] } (f = hacia dónde mira la silla, c = 'y' amarilla / 'k' negra).
  function plan(armed) {
    const T = {}, B = [], C = [], CH = .42, has = (r, a, b) => Math.max(0, Math.min(r.x1, a + CH / 2) - Math.max(r.x0, a - CH / 2)) * Math.max(0, Math.min(r.y1, b + CH / 2) - Math.max(r.y0, b - CH / 2));
    let cur = null;   // mesa a la que pertenecen los bancos y sillas que se van sumando (el plano los mueve juntos)
    const bench = (x0, x1, y0, y1) => B.push({ x0, x1, y0, y1, g: cur }), chair = (x, y, f, c, s) => C.push({ x, y, f, c, g: cur, s: s ? 1 : 0 });   // s = banqueta redonda (las barras)
    const exOf = n => Object.keys(armed || {}).find(e => armed[e] === n) || null;
    // 1 y 2: contra la pared derecha (a la izquierda en pantalla), en vertical, con banco de madera contra la pared y una silla por cuadrada del lado del pasillo
    Object.entries(DBL).forEach(([n, [side, y0]]) => {
      if (n === '3' || n === '19') return;
      cur = n;
      const ex = exOf(n), x0 = W - 1.0, x1 = x0 + SQ, split = !!ex;
      const A = { x0, x1, y0, y1: y0 + SQ }, Bb = split ? { x0, x1, y0: y0 + SQ + GAP, y1: y0 + 2 * SQ + GAP } : null, J = { x0, x1, y0, y1: y0 + 2 * SQ };
      if (split) { T[n] = A; T[ex] = Bb; } else T[n] = J;
      const yA = y0 + SQ / 2, yB = split ? Bb.y0 + SQ / 2 : y0 + 1.5 * SQ;
      if (split) { bench(W - .38, W - .02, A.y0 - .05, A.y1 + .05); bench(W - .38, W - .02, Bb.y0 - .05, Bb.y1 + .05); } else bench(W - .38, W - .02, y0 - .05, J.y1 + .05);
      chair(x0 - .3, yA, [1, 0], 'y'); chair(x0 - .3, yB, [1, 0], 'k');
    });
    // 3: horizontal, contra la pared del fondo: banco de madera contra esa pared y dos sillas del lado del salón
    {
      cur = '3';
      const ex = exOf('3'), xr = W - .3, y0 = L - 1.0, y1 = y0 + SQ, split = !!ex;
      const J = { x0: xr - 2 * SQ, x1: xr, y0, y1 }, Bb = { x0: xr - SQ, x1: xr, y0, y1 }, A = { x0: xr - 2 * SQ - GAP, x1: xr - SQ - GAP, y0, y1 };
      if (split) { T['3'] = A; T[ex] = Bb; bench(A.x0 - .05, A.x1 + .05, L - .38, L - .02); bench(Bb.x0 - .05, Bb.x1 + .05, L - .38, L - .02); chair((A.x0 + A.x1) / 2, y0 - .3, [0, 1], 'y'); chair((Bb.x0 + Bb.x1) / 2, y0 - .3, [0, 1], 'k'); }
      else { T['3'] = J; bench(J.x0 - .05, J.x1 + .05, L - .38, L - .02); chair(J.x0 + SQ / 2, y0 - .3, [0, 1], 'y'); chair(J.x0 + 1.5 * SQ, y0 - .3, [0, 1], 'k'); }
    }
    // Tres columnas y tres filas, como pidió Ivan (02/01/2027): 1 | 4 | 7 arriba, 2 | 5 en el medio, 3 | 19 abajo.
    // Columna del medio (4 y 5) centrada en el plano; 7 y 19 a la derecha, pegadas a los azulejos.
    const CX = 2.015, XR = -.42, R1 = 1.7, R2 = 3.55, R3 = 5.35, BD = .5, BL = 1.4;   // centro de la columna del medio, borde derecho (pantalla) de la otra, centro de cada fila, fondo y largo de una barra
    // 4 y 7: dos barras iguales con 6 banquetas (3 de cada lado). La 4 va parada (en vertical) y la 7 acostada
    const barra = (n, cx, cy, vert) => {
      cur = n;
      if (vert) {
        T[n] = { x0: cx - BD / 2, x1: cx + BD / 2, y0: cy - BL / 2, y1: cy + BL / 2 };
        [0, 1, 2].forEach(i => { const y = cy - BL / 2 + .23 + i * .47; chair(cx - BD / 2 - .27, y, [1, 0], 'k', 1); chair(cx + BD / 2 + .27, y, [-1, 0], 'k', 1); });
      } else {
        T[n] = { x0: cx - BL / 2, x1: cx + BL / 2, y0: cy - BD / 2, y1: cy + BD / 2 };
        [0, 1, 2].forEach(i => { const x = cx - BL / 2 + .23 + i * .47; chair(x, cy - BD / 2 - .27, [0, 1], 'k', 1); chair(x, cy + BD / 2 + .27, [0, -1], 'k', 1); });
      }
    };
    barra('4', CX, R1, true);
    barra('7', XR + BL / 2, R1, false);
    // 19: igual que la 3 (doble, acostada, en la fila de abajo) pero con 2 sillas por lado en vez de banco; si se separa, cada cuadrada queda con una silla por lado
    {
      cur = '19';
      const ex = exOf('19'), y0 = R3 - SQ / 2, y1 = R3 + SQ / 2, split = !!ex;
      const J = { x0: XR, x1: XR + 2 * SQ, y0, y1 }, Bb = { x0: XR + SQ, x1: XR + 2 * SQ, y0, y1 }, A = { x0: XR - GAP, x1: XR + SQ - GAP, y0, y1 };
      const par = (r, ca, cb) => { const x = (r.x0 + r.x1) / 2; chair(x, y0 - .3, [0, 1], ca); chair(x, y1 + .3, [0, -1], cb); };
      if (split) { T['19'] = A; T[ex] = Bb; par(A, 'y', 'k'); par(Bb, 'k', 'y'); }
      else { T['19'] = J; par({ x0: J.x0, x1: J.x0 + SQ }, 'y', 'k'); par({ x0: J.x0 + SQ, x1: J.x1 }, 'k', 'y'); }
    }
    // 5: la mitad de la 19, cuadrada con dos sillas
    cur = '5'; T['5'] = { x0: CX - SQ / 2, x1: CX + SQ / 2, y0: R2 - SQ / 2, y1: R2 + SQ / 2 }; chair(CX, R2 + SQ / 2 + .3, [0, -1], 'y'); chair(CX, R2 - SQ / 2 - .3, [0, 1], 'k');
    // una silla que cae encima de una mesa, o encima de otra silla ya puesta, no se dibuja
    const ok = [];
    C.forEach(c => { if (Object.values(T).some(r => has(r, c.x, c.y) > .25 * CH * CH) || ok.some(o => Math.abs(o.x - c.x) < CH * .7 && Math.abs(o.y - c.y) < CH * .7)) return; ok.push(c); });
    return { T, B, C: ok, CH };
  }

  window.Local3D = { setCam: setOrbit, scene, armedMap, placed, usable, plan, EXTRAS, SOURCES, DBL, HOME, TOP };
})();
