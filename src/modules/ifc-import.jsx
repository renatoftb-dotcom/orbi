// ═══════════════════════════════════════════════════════════════
// IMPORTAR IFC — lê um arquivo IFC (2x3 ou 4, texto STEP, como sai do Revit,
// ArchiCAD, Vectorworks, etc.) e devolve o projeto no formato do Projetar:
// pavimentos com paredes (eixo, espessura, altura), portas e janelas nas
// paredes (posição pelo centro, largura, altura, peitoril), lajes (contorno,
// espessura, cota da face de baixo) e os nomes dos ambientes (IfcSpace).
// Sem biblioteca externa: lê o texto, monta as posições (IfcLocalPlacement)
// e a geometria de extrusão (IfcExtrudedAreaSolid), que é como paredes,
// aberturas e lajes saem de quase todo programa. O que não for extrusão
// (BRep, malha) usa a caixa dos pontos. Pilares, vigas e escadas do IFC não
// entram: a estrutura é lançada pelo próprio Projetar (estrutural.jsx).
// Puro (sem React): testável em node (ifc-import.test.mjs).
// ═══════════════════════════════════════════════════════════════

// ---------- leitura do texto STEP (ISO 10303-21) ----------
function ifcDecodificar(s) {
  return s.replace(/\\X2\\([0-9A-F]+)\\X0\\/gi, (_, h) => { let o = ""; for (let i = 0; i + 4 <= h.length; i += 4) o += String.fromCharCode(parseInt(h.slice(i, i + 4), 16)); return o; })
    .replace(/\\X\\([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\S\\(.)/g, (_, c) => String.fromCharCode(c.charCodeAt(0) + 128));
}
// devolve Map id → { t: TIPO, a: [argumentos] }; referência = { r: id },
// enumeração = { e: "NOME" }, valor tipado = { t: "IFCLABEL", v }
function ifcLerEntidades(txt) {
  const ents = new Map(), ini = txt.search(/\bDATA\s*;/i);
  let i = ini < 0 ? 0 : ini + 5;
  const n = txt.length;
  const espaco = () => { while (i < n) { const c = txt.charCodeAt(i); if (c === 32 || c === 10 || c === 13 || c === 9) i++; else if (c === 47 && txt.charCodeAt(i + 1) === 42) { const f = txt.indexOf("*/", i + 2); i = f < 0 ? n : f + 2; } else break; } };
  const valor = () => {
    espaco(); const c = txt[i];
    if (c === "(") { i++; const l = []; espaco(); if (txt[i] === ")") { i++; return l; } for (;;) { l.push(valor()); espaco(); if (txt[i] === ",") { i++; continue; } if (txt[i] === ")") { i++; return l; } return l; } }
    if (c === "'") { let s = ""; i++; for (;;) { const f = txt.indexOf("'", i); if (f < 0) { i = n; break; } s += txt.slice(i, f); if (txt[f + 1] === "'") { s += "'"; i = f + 2; continue; } i = f + 1; break; } return ifcDecodificar(s); }
    if (c === "#") { i++; let j = i; while (j < n && txt.charCodeAt(j) >= 48 && txt.charCodeAt(j) <= 57) j++; const r = +txt.slice(i, j); i = j; return { r }; }
    if (c === "$") { i++; return null; }
    if (c === "*") { i++; return null; }
    if (c === ".") { const f = txt.indexOf(".", i + 1); const e = txt.slice(i + 1, f); i = f + 1; return { e }; }
    if (c === '"') { const f = txt.indexOf('"', i + 1); const s = txt.slice(i + 1, f); i = f + 1; return s; }
    if ((c >= "A" && c <= "Z") || (c >= "a" && c <= "z")) { let j = i; while (j < n && /[A-Za-z0-9_]/.test(txt[j])) j++; const t = txt.slice(i, j).toUpperCase(); i = j; espaco(); if (txt[i] === "(") { i++; const v = valor(); espaco(); while (i < n && txt[i] !== ")") i++; i++; return { t, v }; } return { e: t }; }
    let j = i; while (j < n && /[0-9eE+\-.]/.test(txt[j])) j++; const v = parseFloat(txt.slice(i, j)); i = j; return isNaN(v) ? null : v;
  };
  while (i < n) {
    espaco();
    if (txt[i] !== "#") { if (/^ENDSEC/i.test(txt.slice(i, i + 6))) break; const f = txt.indexOf(";", i); if (f < 0) break; i = f + 1; continue; }
    i++; let j = i; while (j < n && txt.charCodeAt(j) >= 48 && txt.charCodeAt(j) <= 57) j++; const id = +txt.slice(i, j); i = j;
    espaco(); if (txt[i] !== "=") { const f = txt.indexOf(";", i); i = f < 0 ? n : f + 1; continue; } i++; espaco();
    let k = i; while (k < n && /[A-Za-z0-9_]/.test(txt[k])) k++; const t = txt.slice(i, k).toUpperCase(); i = k; espaco();
    let a = [];
    if (txt[i] === "(") a = valor();
    // fim da entidade
    espaco(); if (txt[i] === ";") i++; else { const f = txt.indexOf(";", i); i = f < 0 ? n : f + 1; }
    ents.set(id, { t, a: Array.isArray(a) ? a : [a] });
  }
  return ents;
}

// ---------- matrizes 4×4 (colunas: x, y, z, origem) ----------
const IFC_I = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
// [r00 r01 r02 r10 r11 r12 r20 r21 r22 tx ty tz] — linhas da rotação + translação
function ifcMul(A, B) {
  const r = new Array(12);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j];
  for (let i = 0; i < 3; i++) r[9 + i] = A[i * 3] * B[9] + A[i * 3 + 1] * B[10] + A[i * 3 + 2] * B[11] + A[9 + i];
  return r;
}
const ifcAplicar = (M, p) => [M[0] * p[0] + M[1] * p[1] + M[2] * p[2] + M[9], M[3] * p[0] + M[4] * p[1] + M[5] * p[2] + M[10], M[6] * p[0] + M[7] * p[1] + M[8] * p[2] + M[11]];
const ifcAplicarDir = (M, p) => [M[0] * p[0] + M[1] * p[1] + M[2] * p[2], M[3] * p[0] + M[4] * p[1] + M[5] * p[2], M[6] * p[0] + M[7] * p[1] + M[8] * p[2]];
function ifcBase(o, z, x) {
  const nz = Math.hypot(...z) || 1; z = z.map((v) => v / nz);
  let d = x[0] * z[0] + x[1] * z[1] + x[2] * z[2]; x = [x[0] - d * z[0], x[1] - d * z[1], x[2] - d * z[2]];
  let nx = Math.hypot(...x); if (nx < 1e-9) { x = Math.abs(z[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]; d = x[0] * z[0] + x[1] * z[1] + x[2] * z[2]; x = [x[0] - d * z[0], x[1] - d * z[1], x[2] - d * z[2]]; nx = Math.hypot(...x); }
  x = x.map((v) => v / nx); const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2], o[0], o[1], o[2]];
}

// ---------- o modelo ----------
function ifcModelo(txt) {
  const E = ifcLerEntidades(txt), get = (v) => (v && v.r != null ? E.get(v.r) : null);
  const porTipo = (...ts) => { const s = new Set(ts), r = []; for (const [id, e] of E) if (s.has(e.t)) r.push({ id, ...e }); return r; };
  // unidades: as do IfcProject (UnitsInContext); o arquivo pode ter outras soltas
  let esc = 1, grau = false;
  const proj = [...E.values()].find((e) => e.t === "IFCPROJECT"), ua = proj && proj.a[8] && proj.a[8].r != null ? E.get(proj.a[8].r) : null;
  const unidades = ua ? (ua.a[0] || []).map((v) => (v && v.r != null ? E.get(v.r) : null)).filter(Boolean) : [...E.values()].filter((e) => e.t === "IFCSIUNIT" || e.t === "IFCCONVERSIONBASEDUNIT");
  for (const e of unidades) {
    const tipo = e.a[1] && e.a[1].e;
    if (e.t === "IFCSIUNIT" && tipo === "LENGTHUNIT") { const pre = e.a[2] && e.a[2].e; esc = { MILLI: 0.001, CENTI: 0.01, DECI: 0.1, KILO: 1000 }[pre] || 1; }
    if (e.t === "IFCCONVERSIONBASEDUNIT") { const nome = String(e.a[2] || "").toUpperCase(); if (tipo === "LENGTHUNIT") esc = /INCH/.test(nome) ? 0.0254 : /FOOT|FEET/.test(nome) ? 0.3048 : esc; if (tipo === "PLANEANGLEUNIT" && /DEG/.test(nome)) grau = true; }
  }
  const pt = (v) => { const e = get(v); if (!e) return [0, 0, 0]; const c = e.a[0] || []; return [(c[0] || 0) * esc, (c[1] || 0) * esc, (c[2] || 0) * esc]; };
  const dir = (v) => { const e = get(v); if (!e) return null; const c = e.a[0] || []; return [c[0] || 0, c[1] || 0, c[2] || 0]; };
  const ax3 = (v) => { const e = get(v); if (!e) return IFC_I; if (e.t === "IFCAXIS2PLACEMENT2D") { const x = dir(e.a[1]) || [1, 0, 0]; return ifcBase(pt(e.a[0]), [0, 0, 1], x); } return ifcBase(pt(e.a[0]), dir(e.a[1]) || [0, 0, 1], dir(e.a[2]) || [1, 0, 0]); };
  const cacheLP = new Map();
  const placement = (v) => {
    if (!v || v.r == null) return IFC_I; if (cacheLP.has(v.r)) return cacheLP.get(v.r);
    const e = E.get(v.r); let M = IFC_I;
    if (e && e.t === "IFCLOCALPLACEMENT") M = ifcMul(e.a[0] ? placement(e.a[0]) : IFC_I, ax3(e.a[1]));
    cacheLP.set(v.r, M); return M;
  };
  return { E, get, porTipo, esc, grau, pt, dir, ax3, placement };
}

// curva 2D → pontos [[x,y],...] no plano do perfil
function ifcCurva(m, v, fatias = 12) {
  const e = m.get(v); if (!e) return [];
  if (e.t === "IFCPOLYLINE") return (e.a[0] || []).map((p) => { const q = m.pt(p); return [q[0], q[1]]; });
  if (e.t === "IFCINDEXEDPOLYCURVE") { const ps = m.get(e.a[0]); if (!ps) return []; return (ps.a[0] || []).map((c) => [(c[0] || 0) * m.esc, (c[1] || 0) * m.esc]); }
  if (e.t === "IFCCOMPOSITECURVE") { const r = []; for (const s of e.a[0] || []) { const sg = m.get(s); if (!sg) continue; let q = ifcCurva(m, sg.a[2], fatias); if (sg.a[1] && sg.a[1].e === "F") q = q.slice().reverse(); for (const p of q) if (!r.length || Math.hypot(r[r.length - 1][0] - p[0], r[r.length - 1][1] - p[1]) > 1e-6) r.push(p); } return r; }
  if (e.t === "IFCTRIMMEDCURVE") {
    const base = m.get(e.a[0]); if (!base) return [];
    const trim = (l) => { for (const x of l || []) { if (x && x.r != null) { const q = m.pt(x); return { p: [q[0], q[1]] }; } if (x && x.t === "IFCPARAMETERVALUE") return { u: x.v }; } return null; };
    const t1 = trim(e.a[1]), t2 = trim(e.a[2]), sentido = !(e.a[3] && e.a[3].e === "F");
    if (base.t === "IFCLINE") { const o = m.pt(base.a[0]), vv = m.get(base.a[1]), d = vv ? m.dir(vv.a[0]) : [1, 0, 0], mag = vv ? (vv.a[1] || 1) * m.esc : 1; const P = (t) => t.p || [o[0] + d[0] * mag * t.u, o[1] + d[1] * mag * t.u]; if (!t1 || !t2) return []; return sentido ? [P(t1), P(t2)] : [P(t2), P(t1)]; }
    if (base.t === "IFCCIRCLE" || base.t === "IFCELLIPSE") {
      const M = m.ax3(base.a[0]), R = (base.a[1] || 0) * m.esc, R2 = base.t === "IFCELLIPSE" ? (base.a[2] || 0) * m.esc : R;
      const ang = (t) => { if (t.p) { const inv = [t.p[0] - M[9], t.p[1] - M[10]]; return Math.atan2(inv[0] * M[1] + inv[1] * M[4], inv[0] * M[0] + inv[1] * M[3]); } return m.grau ? t.u * Math.PI / 180 : t.u; };
      if (!t1 || !t2) return [];
      let a1 = ang(t1), a2 = ang(t2); if (sentido) { while (a2 <= a1) a2 += 2 * Math.PI; } else { while (a2 >= a1) a2 -= 2 * Math.PI; }
      // arco de raio grande (muro que acompanha a rua): pedaços curtos o bastante para a corda não passar 1 cm do arco
      const passo = 2 * Math.acos(Math.max(0, 1 - 0.01 / Math.max(R, 0.02))), nn = Math.min(240, Math.max(2, Math.ceil(Math.abs(a2 - a1) / (2 * Math.PI) * fatias * 4), Math.ceil(Math.abs(a2 - a1) / passo))), r = [];
      for (let k = 0; k <= nn; k++) { const a = a1 + (a2 - a1) * k / nn, q = ifcAplicar(M, [R * Math.cos(a), R2 * Math.sin(a), 0]); r.push([q[0], q[1]]); }
      return r;
    }
    return [];
  }
  if (e.t === "IFCCIRCLE") { const M = m.ax3(e.a[0]), R = (e.a[1] || 0) * m.esc, r = []; for (let k = 0; k < 24; k++) { const a = 2 * Math.PI * k / 24, q = ifcAplicar(M, [R * Math.cos(a), R * Math.sin(a), 0]); r.push([q[0], q[1]]); } return r; }
  return [];
}
// perfil → contorno 2D no plano do perfil
function ifcPerfil(m, v) {
  const e = m.get(v); if (!e) return null;
  if (e.t === "IFCRECTANGLEPROFILEDEF" || e.t === "IFCROUNDEDRECTANGLEPROFILEDEF" || e.t === "IFCRECTANGLEHOLLOWPROFILEDEF") {
    const M = m.ax3(e.a[2]), X = (e.a[3] || 0) * m.esc / 2, Y = (e.a[4] || 0) * m.esc / 2;
    return [[-X, -Y], [X, -Y], [X, Y], [-X, Y]].map((p) => { const q = ifcAplicar(M, [p[0], p[1], 0]); return [q[0], q[1]]; });
  }
  if (e.t === "IFCARBITRARYCLOSEDPROFILEDEF" || e.t === "IFCARBITRARYPROFILEDEFWITHVOIDS") { const c = ifcCurva(m, e.a[2]); if (c.length > 2 && Math.hypot(c[0][0] - c[c.length - 1][0], c[0][1] - c[c.length - 1][1]) < 1e-6) c.pop(); return c; }
  if (e.t === "IFCCIRCLEPROFILEDEF") { const M = m.ax3(e.a[2]), R = (e.a[3] || 0) * m.esc, r = []; for (let k = 0; k < 16; k++) { const a = 2 * Math.PI * k / 16, q = ifcAplicar(M, [R * Math.cos(a), R * Math.sin(a), 0]); r.push([q[0], q[1]]); } return r; }
  if (e.t === "IFCDERIVEDPROFILEDEF") { const base = ifcPerfil(m, e.a[2]); return base; }
  return null;
}
// sólido → { base: [[x,y,z]] (contorno de baixo, no sistema de quem chamou), topo, pts (todos), extr: { prof, vertical } }
function ifcSolido(m, v, M) {
  const e = m.get(v); if (!e) return null;
  if (e.t === "IFCEXTRUDEDAREASOLID" || e.t === "IFCEXTRUDEDAREASOLIDTAPERED") {
    const P = ifcMul(M, m.ax3(e.a[1])), d = m.dir(e.a[2]) || [0, 0, 1], prof = (e.a[3] || 0) * m.esc, perf = ifcPerfil(m, e.a[0]); if (!perf || perf.length < 2) return null;
    const nd = Math.hypot(...d) || 1, D = d.map((x) => x / nd * prof);
    const base = perf.map((p) => ifcAplicar(P, [p[0], p[1], 0])), topo = perf.map((p) => ifcAplicar(P, [p[0] + D[0], p[1] + D[1], D[2]]));
    const dw = ifcAplicarDir(P, D);
    return { base, topo, pts: [...base, ...topo], extr: { prof, vertical: Math.abs(dw[2]) > 0.98 * prof, dw } };
  }
  if (e.t === "IFCBOOLEANCLIPPINGRESULT" || e.t === "IFCBOOLEANRESULT") {
    const b = ifcSolido(m, e.a[1], M), h = m.get(e.a[2]), pl = h && /HALFSPACE/.test(h.t) ? m.get(h.a[0]) : null;
    // corte por um plano inclinado (calçada em rampa): guarda o plano, para saber a altura de verdade
    if (b && pl && pl.t === "IFCPLANE") { const Q = ifcMul(M, m.ax3(pl.a[0])); if (Math.abs(Q[8]) > 0.2) return { ...b, cortes: [...(b.cortes || []), ifcCorteDoPlano(m, h, Q, M)] }; }
    return b;
  }
  if (e.t === "IFCMAPPEDITEM") {
    const src = m.get(e.a[0]), tgt = m.get(e.a[1]); if (!src) return null;
    let T = m.ax3(src.a[0]);
    if (tgt) { const o = m.pt(tgt.a[2]), x = m.dir(tgt.a[0]) || [1, 0, 0], y = m.dir(tgt.a[1]) || [0, 1, 0], s = tgt.a[3] != null ? tgt.a[3] : 1; T = ifcMul([x[0] * s, y[0] * s, 0, x[1] * s, y[1] * s, 0, x[2] * s, y[2] * s, s, o[0], o[1], o[2]], T); }
    const rep = m.get(src.a[1]); if (!rep) return null; return ifcJuntar((rep.a[3] || []).map((it) => ifcSolido(m, it, ifcMul(M, T))));
  }
  // BRep, malha, superfícies: só a caixa dos pontos (o suficiente para aberturas)
  const pts = []; const visto = new Set();
  const coletar = (x, prof) => {
    if (prof > 8 || !x) return; if (Array.isArray(x)) { for (const y of x) coletar(y, prof); return; }
    if (x.r == null) return; if (visto.has(x.r)) return; visto.add(x.r); const ee = m.E.get(x.r); if (!ee) return;
    if (ee.t === "IFCCARTESIANPOINT") { const q = m.pt(x); pts.push(ifcAplicar(M, q)); return; }
    if (ee.t === "IFCCARTESIANPOINTLIST3D") { for (const c of ee.a[0] || []) pts.push(ifcAplicar(M, [(c[0] || 0) * m.esc, (c[1] || 0) * m.esc, (c[2] || 0) * m.esc])); return; }
    for (const a of ee.a) coletar(a, prof + 1);
  };
  coletar(v, 0);
  return pts.length ? { base: null, topo: null, pts, extr: null } : null;
}
function ifcJuntar(ls) { const v = ls.filter(Boolean); if (!v.length) return null; if (v.length === 1) return v[0]; return { base: v[0].base, topo: v[0].topo, pts: v.flatMap((s) => s.pts), extr: v[0].extr, varios: v }; }
// O corte de um meio-espaço: plano (o, n), o trecho da planta em que vale (poly, se
// for limitado) e se tira o que está por cima (tampa) ou por baixo dele
function ifcCorteDoPlano(m, h, Q, M) {
  const n = [Q[2], Q[5], Q[8]], concorda = !(h.a[1] && h.a[1].e === "F"); let poly = null;
  if (h.t === "IFCPOLYGONALBOUNDEDHALFSPACE") { const R = ifcMul(M, m.ax3(h.a[2])); poly = ifcCurva(m, h.a[3]).map((p) => { const q = ifcAplicar(R, [p[0], p[1], 0]); return [q[0], q[1]]; }); if (poly.length > 3 && Math.hypot(poly[0][0] - poly[poly.length - 1][0], poly[0][1] - poly[poly.length - 1][1]) < 1e-6) poly.pop(); }
  return { o: [Q[9], Q[10], Q[11]], n, poly, tampa: concorda ? n[2] < 0 : n[2] > 0 };
}
const ifcZNoPlano = (c, p) => c.o[2] - ((p[0] - c.o[0]) * c.n[0] + (p[1] - c.o[1]) * c.n[1]) / c.n[2];
// parte de um contorno que cai dentro de outro, convexo
function ifcRecorte(P0, Q0) {
  const Q = ifcAreaSinal(Q0) < 0 ? Q0.slice().reverse() : Q0; let P = P0;
  for (let i = 0; i < Q.length && P.length; i++) { const a = Q[i], b = Q[(i + 1) % Q.length], d = (p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]), out = [];
    P.forEach((p, k) => { const q = P[(k + 1) % P.length], dp = d(p), dq = d(q); if (dp >= 0) out.push(p); if ((dp >= 0) !== (dq >= 0)) { const s = dp / (dp - dq); out.push([p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s]); } }); P = out; }
  return P;
}
// Parede com o perfil editado no Revit (passagem, recorte): vem como malha. Os
// retângulos que faltam nas duas faces dela (faltar numa só é nicho, não atravessa), em relação à parede cheia, fora as portas e
// janelas (vaos), que têm a abertura delas: [s0, s1, z0, z1]
function ifcRecortesDaParede(faces, A, u, L, z0, z1, vaos) {
  const nrm = [-u[1], u[0]], lados = [1, -1].map((sg) => faces.filter((f) => { const n = ifcNormal(f.pts); return (n[0] * nrm[0] + n[1] * nrm[1]) * sg > 0.98; })), S = lados.sort((a, b) => b.length - a.length)[0]; if (!S.length) return [];
  const noPlano = (f) => [f.pts, ...f.furos].map((P) => P.map((p) => [(p[0] - A[0]) * u[0] + (p[1] - A[1]) * u[1], p[2]])), F = S.map(noPlano), G = lados.filter((l) => l !== S).flat().map(noPlano);
  const uniq = (l) => l.sort((a, b) => a - b).filter((v, i, a) => !i || v - a[i - 1] > 0.01), xs = uniq([0, L, ...F.flatMap((f) => f.flatMap((P) => P.map((p) => p[0]))).filter((v) => v > 0 && v < L)]), zs = uniq([z0, z1, ...F.flatMap((f) => f.flatMap((P) => P.map((p) => p[1]))).filter((v) => v > z0 && v < z1)]);
  if (xs.length > 60 || zs.length > 40) return [];
  const cheio = (x, z) => vaos.some((v) => x > v[0] - 0.03 && x < v[1] + 0.03 && z > v[2] - 0.03 && z < v[3] + 0.03) || [...F, ...G].some((f) => ifcDentro([x, z], f[0]) && !f.slice(1).some((h) => ifcDentro([x, z], h)));
  // célula vazia de verdade: os quatro quartos dela vazios (topo inclinado não conta)
  const vazia = xs.slice(1).map((x, i) => zs.slice(1).map((z, j) => { const w = x - xs[i], h = z - zs[j]; return [0.12, 0.88].every((a) => [0.12, 0.88].every((b) => !cheio(xs[i] + w * a, zs[j] + h * b))); }));
  const out = [];
  for (let i = 0; i < vazia.length; i++) for (let j = 0; j < vazia[i].length; j++) {
    if (!vazia[i][j]) continue; let j1 = j; while (j1 + 1 < vazia[i].length && vazia[i][j1 + 1]) j1++;
    let i1 = i; while (i1 + 1 < vazia.length && Array.from({ length: j1 - j + 1 }, (_, k) => vazia[i1 + 1][j + k]).every(Boolean)) i1++;
    for (let a = i; a <= i1; a++) for (let b = j; b <= j1; b++) vazia[a][b] = false;
    if (xs[i1 + 1] - xs[i] >= 0.2 && zs[j1 + 1] - zs[j] >= 0.2) out.push([xs[i], xs[i1 + 1], zs[j], zs[j1 + 1]]);
  }
  return out;
}
// representação do produto: { body: sólido no mundo, axis: [[x,y,z]...] no mundo }
function ifcForma(m, prod, idxRep = 6, idxPlac = 5) {
  const M = m.placement(prod.a[idxPlac]), pds = m.get(prod.a[idxRep]); const r = { M, body: null, axis: null };
  if (!pds) return r;
  for (const rv of pds.a[2] || []) {
    const rep = m.get(rv); if (!rep) continue; const ident = String(rep.a[1] || "").toLowerCase();
    if (ident === "axis") { for (const it of rep.a[3] || []) { const c = ifcCurva(m, it, 8); if (c.length >= 2) { r.axis = c.map((p) => ifcAplicar(M, [p[0], p[1], 0])); break; } } }
    else if (ident === "body" || (!r.body && ident !== "box" && ident !== "footprint" && ident !== "annotation")) { const s = ifcJuntar((rep.a[3] || []).map((it) => ifcSolido(m, it, M))); if (s && (ident === "body" || !r.body)) r.body = s; }
  }
  return r;
}

// ---------- superfícies: o que o IFC guarda como malha (rua, calçada, lote) ----------
// Faces de um IfcFacetedBrep, já no mundo: cada uma com o contorno de fora
function ifcFacesDoBrep(m, v, M) {
  const e = m.get(v); if (!e || e.t !== "IFCFACETEDBREP") return null;
  const casca = m.get(e.a[0]); if (!casca) return null; const faces = [];
  for (const fr of casca.a[0] || []) {
    const f = m.get(fr); if (!f) continue; let fora = null; const furos = [];
    for (const br of f.a[0] || []) {
      const b = m.get(br), lp = b && m.get(b.a[0]); if (!lp || lp.t !== "IFCPOLYLOOP") continue;
      let pts = (lp.a[0] || []).map((p) => ifcAplicar(M, m.pt(p))); if (b.a[1] && b.a[1].e === "F") pts = pts.reverse();
      if (pts.length < 3) continue; if (b.t === "IFCFACEOUTERBOUND" || !fora) fora = pts; else furos.push(pts);
    }
    if (fora) faces.push({ pts: fora, furos });
  }
  return faces.length ? faces : null;
}
function ifcNormal(pts) { let x = 0, y = 0, z = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]); } const n = Math.hypot(x, y, z) || 1; return [x / n, y / n, z / n]; }
const ifcAreaSinal = (P) => { let A = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; A += p[0] * q[1] - q[0] * p[1]; } return A / 2; };
// faces de cima (as que olham para o céu) → { faces, contornos: [{ pts, furos }], area }.
// O contorno é a borda: o lado que uma face não divide com outra.
function ifcSuperficieDeCima(faces) {
  const cima = faces.filter((f) => ifcNormal(f.pts)[2] > 0.2); if (!cima.length) return null;
  const k = (p) => Math.round(p[0] * 1000) + "," + Math.round(p[1] * 1000), arestas = new Map(), pt = new Map();
  let area = 0;
  for (const f of cima) { area += Math.abs(ifcAreaSinal(f.pts)); for (const h of f.furos) area -= Math.abs(ifcAreaSinal(h));
    for (const L of [f.pts, ...f.furos]) for (let i = 0; i < L.length; i++) {
      const a = L[i], b = L[(i + 1) % L.length], ka = k(a), kb = k(b); if (ka === kb) continue; pt.set(ka, a); pt.set(kb, b);
      const volta = kb + "|" + ka; if (arestas.get(volta) > 0) arestas.set(volta, arestas.get(volta) - 1); else arestas.set(ka + "|" + kb, (arestas.get(ka + "|" + kb) || 0) + 1);
    } }
  const sai = new Map(); for (const [ar, n] of arestas) if (n > 0) { const [a, b] = ar.split("|"); sai.set(a, [...(sai.get(a) || []), b]); }
  const voltas = [];
  for (const ini of [...sai.keys()]) while ((sai.get(ini) || []).length) {
    const P = [ini]; let at = sai.get(ini).pop(), n = 0;
    while (at !== ini && n++ < 20000) { P.push(at); const l = sai.get(at); if (!l || !l.length) { at = null; break; } at = l.pop(); }
    if (at === ini && P.length >= 3) voltas.push(P.map((q) => pt.get(q)));
  }
  const fora = voltas.filter((P) => ifcAreaSinal(P) > 0.05).map((pts) => ({ pts, furos: [] }));
  for (const h of voltas.filter((P) => ifcAreaSinal(P) < -0.05)) { const dono = fora.find((o) => ifcDentro(ifcPontoInterno(h), o.pts)); if (dono) dono.furos.push(h); }
  const total = fora.reduce((t, o) => t + ifcAreaSinal(o.pts) + o.furos.reduce((u, h) => u + ifcAreaSinal(h), 0), 0);
  return { faces: cima, area, contornos: Math.abs(total - area) <= Math.max(0.3, area * 0.03) ? fora : null };
}
// contorno com furos → um contorno só, ligado por um corte (a área e o "dentro" continuam certos)
function ifcComFuros(pts, furos) {
  let P = pts.slice(); if (ifcAreaSinal(P) < 0) P.reverse();
  for (const h0 of furos || []) {
    const h = h0.slice(); if (ifcAreaSinal(h) > 0) h.reverse(); let mi = 0, mj = 0, dm = Infinity;
    P.forEach((p, i) => h.forEach((q, j) => { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < dm) { dm = d; mi = i; mj = j; } }));
    P = [...P.slice(0, mi + 1), ...h.slice(mj), ...h.slice(0, mj + 1), ...P.slice(mi)];
  }
  return P;
}
// tira de uma face (convexa) o que cai dentro de um contorno convexo Q: devolve os pedaços de fora
function ifcFaceMenos(face, Q0) {
  const Q = ifcAreaSinal(Q0) < 0 ? Q0.slice().reverse() : Q0, fora = []; let resto = face;
  const corta = (P, a, b, dentro) => { const d = (p) => ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) * (dentro ? 1 : -1), out = [];
    P.forEach((p, i) => { const q = P[(i + 1) % P.length], dp = d(p), dq = d(q); if (dp >= 0) out.push(p); if ((dp >= 0) !== (dq >= 0)) { const s = dp / (dp - dq); out.push([0, 1, 2].map((c) => p[c] + (q[c] - p[c]) * s)); } });
    return out.length >= 3 && Math.abs(ifcAreaSinal(out)) > 1e-5 ? out : null; };
  for (let i = 0; i < Q.length && resto; i++) { const a = Q[i], b = Q[(i + 1) % Q.length], f = corta(resto, a, b, false); if (f) fora.push(f); resto = corta(resto, a, b, true); }
  return resto ? fora : [face];
}
// linhas soltas (a divisa do lote do Revit) → o contorno fechado, ou null
function ifcFecharLinhas(ls) {
  const s = ls.filter((l) => l.length >= 2).map((l) => l.slice()); if (!s.length) return null;
  let P = s.shift(); const D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  while (s.length) { const f = P[P.length - 1], i = s.findIndex((l) => D(l[0], f) < 0.05 || D(l[l.length - 1], f) < 0.05); if (i < 0) return null; const l = s.splice(i, 1)[0]; P = P.concat((D(l[0], f) < 0.05 ? l : l.reverse()).slice(1)); }
  if (D(P[0], P[P.length - 1]) > 0.05) return null; P = P.slice(0, -1); return P.length >= 3 ? P : null;
}
// o que é cada peça que não é parede de piso, contrapiso nem laje
const ifcSemAcento = (s) => String(s || "").toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const IFC_RUA = /\brua\b|asfalt|\bpista\b|leito carrocavel|meio.?fio|sarjeta|\bvia\b/, IFC_GRAMA = /\bgrama|gramado|\bjardi[mn]|vegetac|canteiro/, IFC_PISCINA = /piscina|\bpool\b|\bspa\b|hidromassagem/;
const IFC_CONTENCAO = /conten|arrimo/, IFC_REVEST = /revest|painel|marcenaria|moledo|granito|marmore|ripado|brise|lambri|madeira|pastilha/;
const IFC_LOTE = /topogr|toposol|terreno|\blote\b/, IFC_ENTORNO = /entorno|vizinh/, IFC_CALCADA = /calcada|passeio|extern[oa]|exterior|pavimentac|paver|intertrav|deck|rampa|patio/;
// "áreas" do Revit (quadro de áreas da prefeitura) exportadas como IfcSpace: não são cômodos
const IFC_AREA_LEGAL = /permeavel|construida|a construir|projecao|\blote\b|terreno|ocupac|paver|existente \d|area bruta|computavel|recuo/;

// Correções confirmadas pelo usuário (sugeridas pela IA na conferência): o que é
// cada TIPO de peça do arquivo. A chave é a classe e o nome do tipo, sem o número
// da peça; o valor, um destino desta lista. A medida continua vindo do arquivo.
const IFC_DESTINOS = {
  parede: { alvenaria: "Alvenaria", revestimento: "Revestimento ou painel", contencao: "Contenção", piscina: "Piscina", fundacao: "Fundação (fora do desenho)" },
  piso: { piso: "Piso ou contrapiso", laje: "Laje", rua: "Rua", grama: "Grama", entorno: "Calçada do entorno", piscina: "Piscina", fora: "Fora do desenho" },
  nivel: { pavimento: "Pavimento", cobertura: "Cobertura" },
  porta: { porta_giro: "Porta de giro", porta_giro2: "Porta de giro, 2 folhas", porta_correr: "Porta de correr", portao_giro: "Portão de giro", portao_correr: "Portão de correr", portao_basculante: "Portão basculante", grade_fixa: "Grade fixa" },
  janela: { janela_correr: "Janela de correr", maxim_ar: "Janela maxim-ar", fixo: "Vidro fixo" },
  ambiente: { comodo: "Cômodo", area: "Área do quadro (não é cômodo)" },
  telha: { "Telha Barro Portuguesa": "Telha cerâmica", "Telha Americana Concreto": "Telha de concreto", "Telha Fibrocimento 6mm": "Telha de fibrocimento", "Telha Metálica Simples": "Telha metálica", "Telha Metálica Termoacústica": "Telha termoacústica", "Cobertura de Vidro": "Cobertura de vidro" },
};
const IFC_MATERIAIS = { madeira: "madeira", aluminio: "alumínio", aco: "aço" };
const ifcNomeDoTipo = (n) => ifcDecodificar(String(n || "")).replace(/(:\d+)+$/, "").replace(/\s+/g, " ").trim();
const ifcChave = (classe, nome) => classe + "|" + ifcSemAcento(ifcNomeDoTipo(nome));

// ---------- montagem do projeto ----------
const IFC_DOOR_CORRER = /SLIDING|CORRER/i, IFC_DOOR_DUPLA = /DOUBLE_DOOR/i; // DOUBLE_SWING é vai e vem, de uma folha só
function tpLerIfc(txt, opcoes = {}) {
  const m = ifcModelo(txt), avisos = [], E = m.E;
  const regras = opcoes.regras || {}, regra = (classe, nome) => { const g = regras[ifcChave(classe, nome)]; return g && (IFC_DESTINOS[classe] || {})[g.destino] ? g : null; };
  // os tipos de peça que o arquivo tem e o que cada um virou (é o que a IA revê)
  const tipos = new Map(), anotar = (classe, nome, atual, m2, mais) => { const c = ifcChave(classe, nome), g = tipos.get(c) || { chave: c, classe, nome: ifcNomeDoTipo(nome), n: 0, m2: 0, atuais: {} }; g.n++; g.m2 += m2 || 0; g.atuais[atual] = (g.atuais[atual] || 0) + 1;
    for (const [k, v] of Object.entries(mais || {})) if (v != null) { if (k === "esp" || k === "alt") g[k] = Math.max(g[k] || 0, v); else if (k === "z0") g.z0 = g.z0 == null ? v : Math.min(g.z0, v); else if (k === "z1") g.z1 = g.z1 == null ? v : Math.max(g.z1, v); else g[k] = v; } tipos.set(c, g); };
  if (!E.size) return { erro: "O arquivo não parece um IFC (não achei a seção de dados)." };
  const schema = (String(txt.slice(0, 3000)).match(/FILE_SCHEMA\s*\(\s*\(\s*'([^']+)'/i) || [])[1] || "IFC";
  const programa = (String(txt.slice(0, 3000)).match(/FILE_NAME\s*\([^;]*?'[^']*'\s*,\s*'[^']*'\s*,\s*\([^)]*\)\s*,\s*\([^)]*\)\s*,\s*'([^']*)'/i) || [])[1] || "";
  // pavimentos (IfcBuildingStorey) e o que está dentro de cada um
  const storeys = m.porTipo("IFCBUILDINGSTOREY").map((s) => { const M = m.placement(s.a[5]); const elev = s.a[9] != null ? s.a[9] * m.esc : M[11]; return { id: s.id, nome: String(s.a[7] || s.a[2] || "Pavimento"), z: Math.abs(M[11]) > 1e-6 || s.a[9] == null ? M[11] : elev, itens: new Set() }; });
  const deStorey = new Map();
  for (const r of m.porTipo("IFCRELCONTAINEDINSPATIALSTRUCTURE")) { const st = storeys.find((s) => s.id === (r.a[5] && r.a[5].r)); if (!st) continue; for (const x of r.a[4] || []) if (x && x.r != null) deStorey.set(x.r, st); }
  for (const r of m.porTipo("IFCRELAGGREGATES")) { const st = storeys.find((s) => s.id === (r.a[4] && r.a[4].r)); if (!st) continue; for (const x of r.a[5] || []) if (x && x.r != null && !deStorey.has(x.r)) deStorey.set(x.r, st); }
  // elementos agregados a outro (parede composta, escada): herdam o pavimento do pai
  for (const r of m.porTipo("IFCRELAGGREGATES")) { const pai = r.a[4] && r.a[4].r; const st = deStorey.get(pai); if (!st) continue; for (const x of r.a[5] || []) if (x && x.r != null && !deStorey.has(x.r)) deStorey.set(x.r, st); }
  const storeyDe = (id, z) => deStorey.get(id) || (storeys.length ? storeys.reduce((b, s) => (s.z <= z + 0.3 && (!b || s.z > b.z) ? s : b), null) || storeys[0] : null);

  // peça em malha (IfcFacetedBrep): as faces, já no mundo
  const facesDaPeca = (prod) => {
    const M = m.placement(prod.a[5]), pds = m.get(prod.a[6]); if (!pds) return null; let faces = [];
    for (const rv of pds.a[2] || []) { const rep = m.get(rv); if (!rep || String(rep.a[1] || "").toLowerCase() !== "body") continue; for (const it of rep.a[3] || []) { const f = ifcFacesDoBrep(m, it, M); if (f) faces = faces.concat(f); } }
    return faces.length ? faces : null;
  };
  // ----- paredes -----
  const paredesIfc = [];
  let curvas = 0, semGeo = 0;
  for (const w of m.porTipo("IFCWALL", "IFCWALLSTANDARDCASE", "IFCWALLELEMENTEDCASE")) {
    const f = ifcForma(m, w); if (!f.body && !f.axis) { semGeo++; continue; }
    const pts = f.body ? f.body.pts : f.axis; const zs = pts.map((p) => p[2]), z0 = Math.min(...zs), z1 = Math.max(...zs);
    // eixo: representação "Axis"; sem ela, o x local da parede
    const Mw = f.M; let eixo = f.axis;
    // direção local x da parede no mundo
    const ux0 = [Mw[0], Mw[3]], nux = Math.hypot(...ux0) || 1;
    if (!eixo || eixo.length < 2) {
      if (!f.body) { semGeo++; continue; }
      const u = [ux0[0] / nux, ux0[1] / nux], s = f.body.pts.map((p) => (p[0] - Mw[9]) * u[0] + (p[1] - Mw[10]) * u[1]), s0 = Math.min(...s), s1 = Math.max(...s);
      eixo = [[Mw[9] + u[0] * s0, Mw[10] + u[1] * s0, z0], [Mw[9] + u[0] * s1, Mw[10] + u[1] * s1, z0]];
    }
    const curva = eixo.length > 2; if (curva) curvas++;
    // espessura e centro (o eixo do IFC pode estar na face): faixa do corpo
    // perpendicular a cada trecho do eixo
    const trechos = [];
    for (let k = 0; k < eixo.length - 1; k++) {
      const A = eixo[k], B = eixo[k + 1], L = Math.hypot(B[0] - A[0], B[1] - A[1]); if (L < 0.02) continue;
      const u = [(B[0] - A[0]) / L, (B[1] - A[1]) / L], nrm = [-u[1], u[0]];
      let t = null, vc = 0;
      if (f.body && f.body.base) {
        const base = f.body.base.filter((p) => { const s = (p[0] - A[0]) * u[0] + (p[1] - A[1]) * u[1]; return curva ? s > -0.5 && s < L + 0.5 : true; });
        const vs = (base.length ? base : f.body.base).map((p) => (p[0] - A[0]) * nrm[0] + (p[1] - A[1]) * nrm[1]);
        let v0 = Math.min(...vs), v1 = Math.max(...vs);
        if (curva) { v0 = Math.max(v0, -0.6); v1 = Math.min(v1, 0.6); }
        t = v1 - v0; vc = (v0 + v1) / 2;
      }
      trechos.push({ a: [A[0] + nrm[0] * vc, A[1] + nrm[1] * vc], b: [B[0] + nrm[0] * vc, B[1] + nrm[1] * vc], t });
    }
    // camadas do material (quando o corpo não deu a espessura)
    if (!trechos.length) continue;
    const st = storeyDe(w.id, z0);
    paredesIfc.push({ id: w.id, nome: String(w.a[2] || ""), st, z0, z1, trechos, curva, ...(!curva && f.body && !f.body.base ? { emMalha: w } : {}) });
  }
  // pele de vidro (IfcCurtainWall): parede fina com um vidro fixo do tamanho dela;
  // a geometria vem dela ou das peças agregadas (painéis e montantes)
  const filhos = new Map(); for (const r of m.porTipo("IFCRELAGGREGATES")) { const pai = r.a[4] && r.a[4].r; if (pai == null) continue; filhos.set(pai, [...(filhos.get(pai) || []), ...(r.a[5] || []).filter((x) => x && x.r != null).map((x) => x.r)]); }
  let peles = 0;
  for (const cw of m.porTipo("IFCCURTAINWALL")) {
    let pts = []; const f0 = ifcForma(m, cw); if (f0.body) pts = f0.body.pts;
    for (const fid of filhos.get(cw.id) || []) { const fe = E.get(fid); if (!fe) continue; const ff = ifcForma(m, { a: fe.a }); if (ff.body) pts = pts.concat(ff.body.pts); }
    if (pts.length < 4) continue;
    // direção principal dos pontos em planta (PCA)
    const n = pts.length, mx = pts.reduce((t, p) => t + p[0], 0) / n, my = pts.reduce((t, p) => t + p[1], 0) / n;
    let sxx = 0, syy = 0, sxy = 0; for (const p of pts) { sxx += (p[0] - mx) ** 2; syy += (p[1] - my) ** 2; sxy += (p[0] - mx) * (p[1] - my); }
    const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy), u = [Math.cos(ang), Math.sin(ang)], nrm = [-u[1], u[0]];
    const ss = pts.map((p) => (p[0] - mx) * u[0] + (p[1] - my) * u[1]), vs = pts.map((p) => (p[0] - mx) * nrm[0] + (p[1] - my) * nrm[1]), zs = pts.map((p) => p[2]);
    const s0 = Math.min(...ss), s1 = Math.max(...ss), v0 = Math.min(...vs), v1 = Math.max(...vs), vc = (v0 + v1) / 2, z0 = Math.min(...zs), z1 = Math.max(...zs);
    if (s1 - s0 < 0.3) continue;
    const pp = (sv) => [mx + u[0] * sv + nrm[0] * vc, my + u[1] * sv + nrm[1] * vc];
    paredesIfc.push({ id: cw.id, nome: String(cw.a[2] || ""), st: storeyDe(cw.id, z0), z0, z1, trechos: [{ a: pp(s0), b: pp(s1), t: Math.min(0.3, Math.max(0.06, v1 - v0)) }], curva: false, pele: true });
    peles++;
  }
  // espessura pelas camadas do material (IfcMaterialLayerSetUsage), quando faltar
  const camadas = new Map();
  for (const r of m.porTipo("IFCRELASSOCIATESMATERIAL")) {
    const mat = m.get(r.a[5]); if (!mat) continue; let soma = null;
    const ls = mat.t === "IFCMATERIALLAYERSETUSAGE" ? m.get(mat.a[0]) : mat.t === "IFCMATERIALLAYERSET" ? mat : null;
    if (ls) soma = (ls.a[0] || []).reduce((t, l) => { const e = m.get(l); return t + (e ? (e.a[1] || 0) * m.esc : 0); }, 0);
    if (soma) for (const x of r.a[4] || []) if (x && x.r != null) camadas.set(x.r, soma);
  }
  for (const w of paredesIfc) for (const tr of w.trechos) if (!(tr.t > 0.02 && tr.t < 1.5)) tr.t = camadas.get(w.id) || 0.14;

  // ----- aberturas: parede → abertura → porta/janela -----
  const voids = new Map(); for (const r of m.porTipo("IFCRELVOIDSELEMENT")) { const w = r.a[4] && r.a[4].r, o = r.a[5] && r.a[5].r; if (w != null && o != null) voids.set(o, w); }
  const fills = new Map(); for (const r of m.porTipo("IFCRELFILLSELEMENT")) { const o = r.a[4] && r.a[4].r, el = r.a[5] && r.a[5].r; if (o != null && el != null) fills.set(o, el); }
  // tipo da porta (estilo/tipo ligado pelo IfcRelDefinesByType)
  const tipoDe = new Map(); for (const r of m.porTipo("IFCRELDEFINESBYTYPE")) { const tp = m.get(r.a[5]); if (!tp) continue; for (const x of r.a[4] || []) if (x && x.r != null) tipoDe.set(x.r, tp); }
  const aberturas = [];
  let semParede = 0;
  for (const op of m.porTipo("IFCOPENINGELEMENT")) {
    const wid = voids.get(op.id), w = paredesIfc.find((p) => p.id === wid); if (!w) { const host = wid != null ? E.get(wid) : null; if (!host || /WALL/.test(host.t)) semParede++; continue; }
    const f = ifcForma(m, op); if (!f.body) continue;
    const el = fills.has(op.id) ? E.get(fills.get(op.id)) : null, elId = fills.get(op.id);
    aberturas.push({ w, f, el, elId, op });
  }
  // portas/janelas sem abertura ligada (alguns exportadores): pela própria geometria.
  // Porta/portão que não cabe em parede nenhuma (portão entre pilares): entra
  // numa "parede só portão" do tamanho dele (não é alvenaria nem muro)
  const usados = new Set(aberturas.map((a) => a.elId));
  let portoesSoltos = 0;
  for (const el of m.porTipo("IFCDOOR", "IFCWINDOW")) {
    if (usados.has(el.id)) continue; const f = ifcForma(m, el); if (!f.body) continue;
    const pts = f.body.pts, c = pts.reduce((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length], [0, 0]);
    // direção da folha em planta (PCA) e o trecho que ela ocupa
    const n = pts.length; let sxx = 0, syy = 0, sxy = 0; for (const p of pts) { sxx += (p[0] - c[0]) ** 2; syy += (p[1] - c[1]) ** 2; sxy += (p[0] - c[0]) * (p[1] - c[1]); }
    const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy), u = [Math.cos(ang), Math.sin(ang)], nrm = [-u[1], u[0]];
    const ss = pts.map((p) => (p[0] - c[0]) * u[0] + (p[1] - c[1]) * u[1]), vs = pts.map((p) => (p[0] - c[0]) * nrm[0] + (p[1] - c[1]) * nrm[1]), zs = pts.map((p) => p[2]);
    const s0 = Math.min(...ss), s1 = Math.max(...ss), v0 = Math.min(...vs), v1 = Math.max(...vs);
    const A = [c[0] + u[0] * s0, c[1] + u[1] * s0], B = [c[0] + u[0] * s1, c[1] + u[1] * s1];
    // parede que recebe: perto (50 cm) e comprida o bastante para o vão inteiro
    let melhor = null, dm = 0.5;
    for (const w of paredesIfc) for (const tr of w.trechos) {
      const d = ifcDistSeg(c, tr.a, tr.b); if (d >= dm) continue;
      const L = Math.hypot(tr.b[0] - tr.a[0], tr.b[1] - tr.a[1]); if (L < 0.1) continue;
      const uw = [(tr.b[0] - tr.a[0]) / L, (tr.b[1] - tr.a[1]) / L], sA = (A[0] - tr.a[0]) * uw[0] + (A[1] - tr.a[1]) * uw[1], sB = (B[0] - tr.a[0]) * uw[0] + (B[1] - tr.a[1]) * uw[1];
      if (Math.min(sA, sB) < -0.1 || Math.max(sA, sB) > L + 0.1) continue;
      dm = d; melhor = w;
    }
    if (melhor) { aberturas.push({ w: melhor, f, el: E.get(el.id), elId: el.id, op: null }); continue; }
    if (el.t !== "IFCDOOR" || s1 - s0 < 0.5) continue;
    const z0 = Math.min(...zs), z1 = Math.max(...zs);
    const pw = { id: el.id, nome: String(el.a[2] || ""), st: storeyDe(el.id, z0), z0, z1, trechos: [{ a: A, b: B, t: Math.min(0.15, Math.max(0.05, v1 - v0)) }], curva: false, soPortao: true };
    paredesIfc.push(pw); aberturas.push({ w: pw, f, el: E.get(el.id), elId: el.id, op: null }); portoesSoltos++;
  }

  // esquadria montada em peças soltas (parede cortina com painel de família: o Revit
  // exporta a parede cortina vazia e as folhas como objeto genérico): junta as folhas
  // de cada lado e põe numa linha só da esquadria, sem alvenaria
  const soltas = ifcEsquadriasSoltas(m, { E, tipoDe, aberturas, comPele: new Set([...filhos.entries()].filter(([pai]) => (E.get(pai) || {}).t === "IFCCURTAINWALL").flatMap(([, l]) => l)) });
  for (const g of soltas.grupos) {
    const pw = { id: g.ids[0], nome: g.nome, st: storeyDe(g.ids[0], g.z0), z0: g.z0, z1: g.z1, trechos: [{ a: g.a, b: g.b, t: Math.min(0.25, Math.max(0.06, g.t)) }], curva: false, soPortao: true, solta: true };
    paredesIfc.push(pw); aberturas.push({ w: pw, f: { body: { pts: g.pts } }, el: { t: g.z0 - (pw.st ? pw.st.z : g.z0) < 0.3 ? "IFCDOOR" : "IFCWINDOW", a: [null, null, g.nome, null, null, null] }, elId: g.ids[0], op: null, solta: g });
  }

  // porta ou janela demolida numa fase do Revit: ele tapa o vão com uma parede do mesmo
  // tamanho e a esquadria some do arquivo. Em obra nova não existe demolição: tira a
  // parede do vão e põe a esquadria de volta, com a medida dele (o tipo é suposto)
  const repostas = opcoes.reforma ? [] : ifcReporDemolidas(aberturas, paredesIfc);
  for (const r of repostas) { const st = r.ab.w.st, porta = r.z0 - (st ? st.z : r.z0) < 0.3; r.porta = porta; r.ab.el = { t: porta ? "IFCDOOR" : "IFCWINDOW", a: [null, null, porta ? "Porta demolida no Revit" : "Janela demolida no Revit", null, null, null] }; r.ab.reposta = r; }

  // moldura em volta da janela, modelada como móvel ou objeto solto (caixaria aberta)
  const molduras = ifcMoldurasDeJanela(m, aberturas);

  // paredes em malha: o perfil editado no Revit (passagem, recorte)
  for (const w of paredesIfc) {
    if (!w.emMalha) continue; const fs = facesDaPeca(w.emMalha), tr = w.trechos[0], L = Math.hypot(tr.b[0] - tr.a[0], tr.b[1] - tr.a[1]), u = [(tr.b[0] - tr.a[0]) / L, (tr.b[1] - tr.a[1]) / L]; delete w.emMalha; if (!fs || !(L > 0.1)) continue;
    const vaos = aberturas.filter((a) => a.w === w).map((a) => { const ss = a.f.body.pts.map((p) => (p[0] - tr.a[0]) * u[0] + (p[1] - tr.a[1]) * u[1]), zz = a.f.body.pts.map((p) => p[2]); return [Math.min(...ss), Math.max(...ss), Math.min(...zz), Math.max(...zz)]; });
    const r = ifcRecortesDaParede(fs, tr.a, u, L, w.z0, w.z1, vaos); if (r.length) w.recortes = r;
  }

  // ----- lajes -----
  // identificação: nome, tipo e materiais do elemento (e do tipo e do conjunto
  // de que ele faz parte), já decodificados — é por aqui que se sabe a telha,
  // o acabamento do piso, o forro
  const matDe = new Map();
  { const nomesM = (e, out, prof) => { if (!e || prof > 4) return;
      if (e.t === "IFCMATERIAL") out.push(String(e.a[0] || ""));
      else if (e.t === "IFCMATERIALLAYERSETUSAGE") nomesM(m.get(e.a[0]), out, prof + 1);
      else if (e.t === "IFCMATERIALLAYERSET") { (e.a[0] || []).forEach((l) => nomesM(m.get(l), out, prof + 1)); if (e.a[1]) out.push(String(e.a[1])); }
      else if (e.t === "IFCMATERIALLAYER") nomesM(m.get(e.a[0]), out, prof + 1);
      else if (e.t === "IFCMATERIALLIST") (e.a[0] || []).forEach((x) => nomesM(m.get(x), out, prof + 1)); };
    for (const r of m.porTipo("IFCRELASSOCIATESMATERIAL")) { const n = []; nomesM(m.get(r.a[5]), n, 0); if (n.length) for (const x of r.a[4] || []) if (x && x.r != null) matDe.set(x.r, n.join(" | ")); } }
  const paiAg = new Map(); for (const r of m.porTipo("IFCRELAGGREGATES")) { const pai = r.a[4] && r.a[4].r; for (const x of r.a[5] || []) if (x && x.r != null && pai != null) paiAg.set(x.r, pai); }
  const textoDe = (id) => {
    const e = E.get(id), tp = tipoDe.get(id), pai = paiAg.get(id);
    return ifcDecodificar([e && e.a[2], tp && tp.a[2], matDe.get(id), tp && matDe.get(tp.id), pai != null && matDe.get(pai)].filter(Boolean).join(" | ")).replace(/(:\d+)+(?=\s|$|\|)/g, "");
  };
  // os materiais que o arquivo dá à peça (dela ou do tipo), sem repetir: é a melhor pista do que ela é
  const materiaisDe = (id) => { const tp = tipoDe.get(id), l = ifcDecodificar([matDe.get(id), tp && matDe.get(tp.id)].filter(Boolean).join(" | ")).split("|").map((x) => x.trim()).filter(Boolean); return [...new Set(l)].slice(0, 5).join(" | ") || undefined; };
  const lajes = [], telhadosIfc = [];
  // peças em malha: as faces de cima, já no mundo
  const superficieDe = (prod) => { const faces = facesDaPeca(prod); return faces ? ifcSuperficieDeCima(faces) : null; };
  const furosDaLaje = new Map();
  for (const op of m.porTipo("IFCOPENINGELEMENT")) { const h = voids.get(op.id), he = h != null ? E.get(h) : null; if (!he || !/SLAB|PROXY|GEOGRAPHIC|SITE/.test(he.t)) continue; const f = ifcForma(m, op); if (f.body && f.body.base && f.body.base.length >= 3 && f.body.extr && f.body.extr.vertical) furosDaLaje.set(h, [...(furosDaLaje.get(h) || []), f.body.base.map((p) => [p[0], p[1]])]); }
  let telhados = 0, telhadosM2 = 0;
  for (const s of m.porTipo("IFCSLAB")) {
    const pre = (s.a[8] && s.a[8].e) || ""; const f = ifcForma(m, s); if (!f.body) continue;
    const tp = tipoDe.get(s.id); const preT = pre === "USERDEFINED" || pre === "NOTDEFINED" || !pre ? ((tp && tp.a[9] && tp.a[9].e) || pre) : pre;
    if (preT === "ROOF" || (f.body.extr && !f.body.extr.vertical)) {
      telhados++; telhadosM2 += ifcAreaPoli(ifcCascaConvexa(f.body.pts));
      // telhado: a projeção de cada peça entra no desenho (é área coberta)
      telhadosIfc.push({ id: s.id, pts: f.body.pts, nome: textoDe(s.id), grupo: ifcDecodificar(String(s.a[2] || "")).replace(/(:\d+)+$/, "") });
      continue;
    }
    const zs = f.body.pts.map((p) => p[2]), z0 = Math.min(...zs), z1 = Math.max(...zs), dados = { id: s.id, z0, z1, base: preT === "BASESLAB", nome: textoDe(s.id) };
    const sup = f.body.base ? null : superficieDe(s);
    if (sup && sup.contornos && sup.contornos.length) {
      // malha (rua, calçada): o contorno verdadeiro, com os furos, e a superfície inclinada
      const zc = sup.faces.flatMap((q) => q.pts.map((p) => p[2])), incl = Math.max(...zc) - Math.min(...zc) > 0.05;
      for (const o of sup.contornos) if (ifcAreaPoli(o.pts) >= 0.3) lajes.push({ ...dados, pts: ifcComFuros(o.pts.map((p) => [p[0], p[1]]), o.furos.map((h) => h.map((p) => [p[0], p[1]]))), z1: Math.max(...o.pts.map((p) => p[2])), ...(incl ? { faces: sup.faces.map((q) => q.pts).filter((q) => sup.contornos.length < 2 || ifcDentro(ifcPontoInterno(q), o.pts)) } : {}) });
      continue;
    }
    // rampa: laje reta inclinada (até uns 20%, acima disso é telhado) — a face de cima, com a altura de cada canto
    const mz = (P) => P.reduce((t, p) => t + p[2] / P.length, 0), rampa = f.body.base && f.body.topo && f.body.base.length >= 3 ? (mz(f.body.topo) > mz(f.body.base) ? f.body.topo : f.body.base) : null, inclinada = rampa && Math.max(...rampa.map((p) => p[2])) - Math.min(...rampa.map((p) => p[2])) > 0.05;
    const cont = inclinada ? rampa : f.body.base && f.body.base.length >= 3 ? f.body.base : ifcCascaConvexa(f.body.pts);
    // furos da laje (shaft, escada, piscina): o vão ligado a ela, de 0,30 m² para cima
    const furos = (furosDaLaje.get(s.id) || []).filter((h) => ifcAreaPoli(h) >= 0.3 && h.every((p) => ifcDentro(p, cont)));
    let faces = inclinada ? [rampa] : null;
    const tampas = (f.body.cortes || []).filter((c) => c.tampa), emTrechos = f.body.base ? tampas.filter((c) => c.poly && c.poly.length >= 3) : [];
    if (emTrechos.length) { const T = emTrechos.map((c) => ifcRecorte(cont.map((p) => [p[0], p[1]]), c.poly).map((p) => [p[0], p[1], ifcZNoPlano(c, p)])).filter((P) => P.length >= 3 && ifcAreaPoli(P) > 0.05), zz = T.flatMap((P) => P.map((p) => p[2])); if (T.reduce((t, P) => t + ifcAreaPoli(P), 0) > 0.95 * ifcAreaPoli(cont) && Math.max(...zz) - Math.min(...zz) > 0.05) faces = T; }
    else if (tampas.length && f.body.base) { const topo = cont.map((p) => [p[0], p[1], Math.min(z1, ...tampas.map((c) => ifcZNoPlano(c, p)))]); if (topo.every((p) => p[2] > z0 - 0.5) && Math.max(...topo.map((p) => p[2])) - Math.min(...topo.map((p) => p[2])) > 0.05) faces = [topo]; }
    lajes.push({ ...dados, pts: ifcComFuros(cont.map((p) => [p[0], p[1]]), furos), ...(faces ? { faces, z1: Math.max(...faces.flatMap((F) => F.map((p) => p[2]))) } : {}) });
  }
  // telhado modelado direto no IfcRoof (sem peças de laje dentro): a geometria do próprio telhado
  { const comPecas = new Set(); for (const [, pai] of paiAg) comPecas.add(pai);
    for (const r of m.porTipo("IFCROOF")) { if (comPecas.has(r.id)) continue; const f = ifcForma(m, r); if (!f.body) continue;
      telhados++; telhadosM2 += ifcAreaPoli(ifcCascaConvexa(f.body.pts)); telhadosIfc.push({ id: r.id, pts: f.body.pts, nome: textoDe(r.id), grupo: ifcDecodificar(String(r.a[2] || "")).replace(/(:\d+)+$/, "") }); } }
  // telha de cada telhado: pelo nome e material; sem isso, pela inclinação do
  // conjunto (cerâmica pede 30% ou mais, fibrocimento uns 15%, metálica 5 a 10%)
  const inclGrupo = new Map();
  { const porGrupo = new Map();
    for (const tl of telhadosIfc) { const g = porGrupo.get(tl.grupo) || { min: Infinity, txt: "" }; g.min = Math.min(g.min, ifcInclinacao(tl.pts)); g.txt += " | " + tl.nome; porGrupo.set(tl.grupo, g); }
    for (const [g, v] of porGrupo) { const rg = regra("telha", g), t = rg ? { telha: rg.destino, por: "nome" } : ifcTipoTelha(v.txt, v.min * 100); inclGrupo.set(g, t); const M = telhadosIfc.filter((x) => x.grupo === g); anotar("telha", g, t.telha, M.reduce((q, x) => q + ifcAreaPoli(ifcCascaConvexa(x.pts)), 0), { incl: Math.round(v.min * 1000) / 10, material: String(v.txt || "").split("|").map((x) => x.trim()).filter((x) => x && x !== g).slice(0, 1)[0] || "" }); } }

  // ----- ambientes (IfcSpace) -----
  const espacos = [];
  for (const sp of m.porTipo("IFCSPACE")) {
    const f = ifcForma(m, sp); if (!f.body) continue; const nome = String(sp.a[7] || sp.a[2] || "").trim(); if (!nome) continue;
    const zs = f.body.pts.map((p) => p[2]), z0 = Math.min(...zs);
    const cont = f.body.base && f.body.base.length >= 3 ? f.body.base.map((p) => [p[0], p[1]]) : null;
    const ponto = cont ? ifcPontoInterno(cont) : (() => { const c = f.body.pts.reduce((s, p) => [s[0] + p[0], s[1] + p[1]], [0, 0]); return [c[0] / f.body.pts.length, c[1] / f.body.pts.length]; })();
    espacos.push({ id: sp.id, nome, ponto, cont, z0, st: storeyDe(sp.id, z0) });
  }

  // quadro de áreas do Revit no lugar dos cômodos: sai, e o aviso diz o que falta
  const todosEspacos = espacos.slice();
  let areasLegais = espacos.filter((e) => IFC_AREA_LEGAL.test(ifcSemAcento(e.nome)));
  if (areasLegais.length >= espacos.length / 2) areasLegais = espacos.slice(); // o arquivo só tem o quadro de áreas: garagem e piscina dele também não são cômodos
  else areasLegais.push(...espacos.filter((e) => /^piscina/.test(ifcSemAcento(e.nome)) && !areasLegais.includes(e)));
  areasLegais = areasLegais.filter((e) => (regra("ambiente", e.nome) || {}).destino !== "comodo");
  for (const e of espacos) if ((regra("ambiente", e.nome) || {}).destino === "area" && !areasLegais.includes(e)) areasLegais.push(e);
  for (const e of todosEspacos) anotar("ambiente", e.nome, areasLegais.includes(e) ? "area" : "comodo", e.cont ? ifcAreaPoli(e.cont) : 0);
  if (areasLegais.length) {
    for (const e of areasLegais) espacos.splice(espacos.indexOf(e), 1);
    avisos.push(`${areasLegais.length} ${areasLegais.length > 1 ? "áreas do quadro de áreas" : "área do quadro de áreas"} (${[...new Set(areasLegais.map((e) => e.nome))].slice(0, 4).join(", ")}) não ${areasLegais.length > 1 ? "são cômodos e ficaram" : "é cômodo e ficou"} de fora. Para os cômodos virem com nome, ponha "Ambientes" no Revit e exporte de novo com eles.`);
  }

  // ----- revestimento e painel modelados como parede (pedra, granito, marcenaria) -----
  // finos: não são alvenaria. Com porta dentro, continua no desenho como painel.
  const comPorta = new Set(aberturas.filter((a) => a.el).map((a) => a.w.id));
  for (const w of paredesIfc) {
    if (w.pele || w.soPortao) continue; const t = Math.max(...w.trechos.map((x) => x.t)), txt = `${w.nome} ${textoDe(w.id)}`, nomeW = ifcSemAcento(w.nome), rg = regra("parede", w.nome);
    if (rg) { if (rg.destino === "revestimento") { if (comPorta.has(w.id)) w.painel = true; else w.revest = true; } else if (rg.destino !== "alvenaria") w.fixo = rg.destino; continue; }
    if (IFC_DRYWALL.test(txt) || !(t <= 0.075 || (t <= 0.12 && IFC_REVEST.test(nomeW)))) continue;
    if (comPorta.has(w.id)) w.painel = true; else w.revest = true;
  }

  // ----- quantidades: tudo o que veio no arquivo, sem o filtro do desenho -----
  // (muro e mureta baixos, pavimento sem parede inteira): é o que mede uma
  // fase da reforma (demolir, construir) e a tipologia e os cômodos da obra
  const quantidades = ifcQuantidadesDoModelo({ m, E, storeys, paredesIfc, aberturas, lajes, espacos, telhadosM2, tipoDe });
  if (opcoes.soQuantidades) return { quantidades, avisos };
  // fases do Revit no desenho: o que foi criado na fase do existente é
  // "existente" (e "demolir", se tiver fase demolida); o resto é "nova"
  const FR = ifcFasesDoRevit(m), contaF = {};
  for (const v of FR.criada.values()) contaF[v] = (contaF[v] || 0) + 1;
  const faseEx = Object.keys(contaF).find((n) => /exist|levant|atual|original/i.test(n)) || (Object.entries(contaF).sort((a, b) => b[1] - a[1])[0] || [])[0] || null;
  // peça agregada (a laje do IfcRoof): a fase é a do conjunto
  const paiDe = new Map(); for (const r of m.porTipo("IFCRELAGGREGATES")) { const pai = r.a[4] && r.a[4].r; for (const x of r.a[5] || []) if (x && x.r != null && pai != null) paiDe.set(x.r, pai); }
  const faseDe = (id0) => {
    if (!faseEx || id0 == null) return null;
    const id = FR.criada.has(id0) || FR.simples.has(id0) || !paiDe.has(id0) ? id0 : paiDe.get(id0);
    const c = FR.criada.get(id) || FR.simples.get(id); if (!c) return null;
    const r = { fase: c === faseEx ? "existente" : "nova" };
    if (r.fase === "existente" && FR.demolida.has(id)) r.demolir = true;
    return r;
  };

  // ----- pavimentos com parede -----
  // pavimento só com paredes baixas (fundação, platibanda do telhado) não vira pavimento
  const comInteiras = storeys.filter((s) => paredesIfc.filter((w) => w.st === s && !w.pele && !w.solta && !w.revest && w.z1 - w.z0 >= 1.8).length >= 3).sort((a, b) => a.z - b.z);
  // nível de cobertura (torre da caixa d'água, platibanda): tem parede alta, mas
  // ninguém entra — sem porta e sem ambiente. As peças dele vão, na altura
  // delas, para o pavimento de baixo.
  const coberturas = comInteiras.filter((s, k) => k > 0 && (regra("nivel", s.nome) ? regra("nivel", s.nome).destino === "cobertura" : IFC_NAO_PAVIMENTO.test(ifcSemAcento(s.nome)) && !aberturas.some((a) => a.w.st === s && a.el && a.el.t === "IFCDOOR") && !espacos.some((e) => e.st === s)));
  comInteiras.forEach((s) => anotar("nivel", s.nome, coberturas.includes(s) ? "cobertura" : "pavimento", 0, { z0: s.z - comInteiras[0].z, portas: aberturas.filter((a) => a.w.st === s && a.el && a.el.t === "IFCDOOR").length, paredes: paredesIfc.filter((w) => w.st === s).length }));
  if (coberturas.length) avisos.push(`${coberturas.map((s) => `"${s.nome}"`).join(" e ")} ${coberturas.length > 1 ? "são níveis" : "é nível"} de cobertura (sem porta nem ambiente): não ${coberturas.length > 1 ? "viraram" : "virou"} pavimento; platibanda e torre entraram na altura do arquivo.`);
  const usadosSt0 = comInteiras.filter((s) => !coberturas.includes(s));
  // níveis a menos de 2 m um do outro (rua, calçada, térreo do Revit) são um
  // pavimento só: as paredes (e o resto) do nível de cima vão para o de baixo
  const usadosSt = [];
  for (const s of usadosSt0) {
    const base = usadosSt[usadosSt.length - 1];
    if (base && s.z - base.z < 2.0) {
      for (const w of paredesIfc) if (w.st === s) { w.stOrig = s; w.st = base; }
      for (const e of espacos) if (e.st === s) e.st = base;
      continue;
    }
    usadosSt.push(s);
  }
  // parede de nível que não virou pavimento (calçada, cobertura): vai para o
  // pavimento logo abaixo da base dela; abaixo de todos, para o primeiro
  if (usadosSt.length) for (const w of paredesIfc) if (!usadosSt.includes(w.st)) w.st = usadosSt.filter((s) => s.z <= w.z0 + 0.5).pop() || usadosSt[0];
  // o que cada parede é no desenho: parede de piso, ou peça na altura do arquivo
  const foraDoDesenho = [];
  for (const w of paredesIfc) {
    if (!usadosSt.length || w.pele || w.soPortao) continue;
    const piso = Math.max(w.st.z, w.stOrig && w.stOrig.z - w.st.z < 2.0 && usadosSt0.includes(w.stOrig) ? w.stOrig.z : w.st.z), nomeW = ifcSemAcento(w.nome);
    const decidida = regra("parede", w.nome);
    if (w.fixo) { if (w.fixo === "fundacao") { w.uso = "fora"; foraDoDesenho.push(w); } else w.uso = w.fixo; }
    else if (!decidida && IFC_PISCINA.test(nomeW)) w.uso = "piscina";
    else if (w.revest) w.uso = "revestimento";
    // mureta é medida pelo nível do desenho: o topo dela pode ficar abaixo do piso da casa sem ser fundação
    else if (w.z1 <= (/\bmur(o|eta)/.test(nomeW) ? w.st.z : piso) + 0.1) { if (IFC_CONTENCAO.test(nomeW)) w.uso = "contencao"; else { w.uso = "fora"; foraDoDesenho.push(w); } }
    else if (w.z0 > piso + 0.3 && !w.painel && !(w.z0 < piso + 1.5 && comPorta.has(w.id))) w.uso = "parede";
  }
  if (foraDoDesenho.length) avisos.push(`${foraDoDesenho.length} ${foraDoDesenho.length > 1 ? "paredes enterradas (fundação) ficaram" : "parede enterrada (fundação) ficou"} de fora: a fundação é lançada pelo Projetar.`);
  if (!usadosSt.length) {
    // fase da reforma só com muros, portas ou pisos: não dá desenho, mas dá medida
    if (opcoes.aceitarSemPavimento && (quantidades.paredes || quantidades.portas + quantidades.janelas + quantidades.portoes || quantidades.pisosM2 || quantidades.forroM2 || quantidades.revestimentoM2))
      return { pavimentos: [], quantidades, resumo: { schema, programa, pavimentos: 0, paredes: 0, portas: 0, janelas: 0, vaos: 0, lajes: 0, ambientes: 0 },
        avisos: [...avisos, "Sem pavimento com paredes inteiras: o arquivo serve para medir, não para desenhar."], escala: m.esc };
    return { erro: "Não achei paredes no arquivo (IfcWall). Confira se a exportação incluiu as paredes." };
  }
  const z00 = usadosSt[0].z;
  // origem: centro das paredes; y invertido (no Projetar o y cresce para baixo na tela)
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const w of paredesIfc) for (const tr of w.trechos) for (const q of [tr.a, tr.b]) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
  // planta girada no arquivo (norte do projeto): alinha a direção dominante
  // das paredes com os eixos (média circular de 4θ, ponderada pelo comprimento)
  let sS = 0, sC = 0; for (const w of paredesIfc) for (const tr of w.trechos) { const dx = tr.b[0] - tr.a[0], dy = tr.b[1] - tr.a[1], L = Math.hypot(dx, dy), th = Math.atan2(dy, dx); sS += L * Math.sin(4 * th); sC += L * Math.cos(4 * th); }
  let giro = Math.atan2(sS, sC) / 4; if (Math.abs(giro) < 0.2 * Math.PI / 180 || opcoes.semGiro) giro = 0;
  // transf: a mesma origem e o mesmo giro de outro arquivo (fases da mesma obra se sobrepõem certinho)
  const tf = opcoes.transf && isFinite(opcoes.transf.cx) && isFinite(opcoes.transf.cy) ? opcoes.transf : null;
  if (tf) giro = +tf.giro || 0;
  const cg = Math.cos(-giro), sg = Math.sin(-giro), cx = tf ? tf.cx : (x0 + x1) / 2, cy = tf ? tf.cy : (y0 + y1) / 2, r3 = (v) => Math.round(v * 1000) / 1000;
  const P = (q) => { const dx = q[0] - cx, dy = q[1] - cy; return { x: r3(dx * cg - dy * sg), y: r3(-(dx * sg + dy * cg)) }; };
  if (giro && !tf) avisos.push(`A planta estava girada ${String(Math.round(giro * 1800 / Math.PI) / 10).replace(".", ",")}° no arquivo: entrou alinhada com os eixos.`);
  const nichos = new Set(), medidas = { lajes: 0, pisos: 0 };
  const novoId = () => "e" + Math.random().toString(36).slice(2, 9);
  // caixa da obra (paredes, sem os muros baixos): a calçada do vizinho fica fora dela
  let ox0 = Infinity, oy0 = Infinity, ox1 = -Infinity, oy1 = -Infinity;
  for (const w of paredesIfc) if (!w.uso) for (const tr of w.trechos) for (const q of [tr.a, tr.b].map(P)) { ox0 = Math.min(ox0, q.x); ox1 = Math.max(ox1, q.x); oy0 = Math.min(oy0, q.y); oy1 = Math.max(oy1, q.y); }
  const longeDaObra = (lj) => { let n = 0, d = 0; const Q = lj.pts.map(P).map((q) => [q.x, q.y]), xs = Q.map((q) => q[0]), ys = Q.map((q) => q[1]), a0 = Math.min(...xs), a1 = Math.max(...xs), b0 = Math.min(...ys), b1 = Math.max(...ys);
    for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) { const q = [a0 + (i + 0.5) * (a1 - a0) / 16, b0 + (j + 0.5) * (b1 - b0) / 16]; if (!ifcDentro(q, Q)) continue; n++; if (q[0] > ox0 - 4 && q[0] < ox1 + 4 && q[1] > oy0 - 4 && q[1] < oy1 + 4) d++; }
    return n > 0 && d / n < 0.35; };
  const fundosPiscina = lajes.filter((l) => IFC_PISCINA.test(ifcSemAcento(l.nome.split("|")[0]))).map((l) => l.pts);
  const lote = ifcLoteDoArquivo(m, { superficieDe, furosDaLaje, paredes: paredesIfc });
  const pilaresSoltos = m.porTipo("IFCCOLUMN").map((c) => { const f = ifcForma(m, c); if (!f.body) return null; const zs = f.body.pts.map((p) => p[2]), pts = f.body.base && f.body.base.length >= 3 ? f.body.base : ifcCascaConvexa(f.body.pts), ce = pts.reduce((t, p) => [t[0] + p[0] / pts.length, t[1] + p[1] / pts.length], [0, 0]);
    if (paredesIfc.some((w) => w.trechos.some((tr) => ifcDistSeg(ce, tr.a, tr.b) < tr.t / 2 + 0.1))) return null; return { id: c.id, pts, z0: Math.min(...zs), z1: Math.max(...zs), nome: ifcDecodificar(String(c.a[2] || "")) }; }).filter(Boolean);
  const detectar = opcoes.detectar || (typeof tpDetectarAmbiente === "function" ? tpDetectarAmbiente : null), nomeados = []; let pistas = null;
  const pavimentos = usadosSt.map((st, k) => {
    const prox = usadosSt[k + 1], wsTodas = paredesIfc.filter((w) => w.st === st), ws = wsTodas.filter((w) => !w.uso), paredes = [];
    const nivel = r3(st.z - z00);
    for (const w of ws) {
      // a parede do Revit costuma descer abaixo do piso (até o baldrame): no
      // Projetar ela começa no piso do pavimento, e o peitoril conta dali
      const base = Math.max(w.z0, st.z), h = r3(Math.max(0.3, w.z1 - base)), idCurva = w.curva ? "c" + w.id : null;
      for (const tr of w.trechos) paredes.push({ a: P(tr.a), b: P(tr.b), t: r3(tr.t), h, ...(idCurva ? { curva: idCurva } : {}), ...(w.soPortao || w.painel ? { soPortao: true } : {}), ...(w.painel ? { painel: true } : {}), _ifc: w.id, _z0: base, _zb: w.z0, _muro: /\bmur(o|eta)/.test(ifcSemAcento(w.nome)) });
    }
    // peças que não são parede de piso: cada trecho na altura do arquivo, sem os vãos
    const altas = wsTodas.filter((w) => w.uso && w.uso !== "fora").flatMap((w) => w.trechos.map((tr) => ({ w, uso: w.uso, a: P(tr.a), b: P(tr.b), t: tr.t, z0: w.z0, z1: w.z1, vaos: [] })));
    for (const h of altas) { h.L = Math.hypot(h.b.x - h.a.x, h.b.y - h.a.y); h.ux = (h.b.x - h.a.x) / (h.L || 1); h.uy = (h.b.y - h.a.y) / (h.L || 1); }
    const naAlta = (h, q) => [(q.x - h.a.x) * h.ux + (q.y - h.a.y) * h.uy, -(q.x - h.a.x) * h.uy + (q.y - h.a.y) * h.ux];
    for (const ab of aberturas) for (const h of altas) if (h.w === ab.w) {
      const ss = ab.f.body.pts.map((p) => naAlta(h, P(p))), s0 = Math.max(0, Math.min(...ss.map((x) => x[0]))), s1 = Math.min(h.L, Math.max(...ss.map((x) => x[0]))), n0 = Math.min(...ss.map((x) => x[1])), n1 = Math.max(...ss.map((x) => x[1]));
      if (s1 - s0 < 0.05 || Math.min(n1, h.t / 2) - Math.max(n0, -h.t / 2) < 0.7 * h.t) continue;
      const zs = ab.f.body.pts.map((p) => p[2]); h.vaos.push([s0, s1, Math.min(...zs), Math.max(...zs)]);
    }
    // cantos que não se encontram (eixo curto ou longo de um lado): leva a
    // ponta até o cruzamento com o eixo da outra, se estiver perto
    const idSolta = new Set(ws.filter((w) => w.solta).map((w) => w.id)); // esquadria montada das folhas: fica com a medida das folhas
    for (const w of paredes) for (const lado of ["a", "b"]) {
      if (idSolta.has(w._ifc)) continue;
      const E0 = w[lado], ou = lado === "a" ? w.b : w.a, dx = E0.x - ou.x, dy = E0.y - ou.y, Lw = Math.hypot(dx, dy); if (Lw < 0.1) continue;
      let melhor = null, dm = Infinity;
      for (const o of paredes) {
        if (o === w) continue; const ex = o.b.x - o.a.x, ey = o.b.y - o.a.y, Lo = Math.hypot(ex, ey); if (Lo < 0.1) continue;
        const den = dx * ey - dy * ex; if (Math.abs(den) / (Lw * Lo) < 0.17) continue; // quase paralelas
        const t = ((o.a.x - ou.x) * ey - (o.a.y - ou.y) * ex) / den, sO = ((o.a.x - ou.x) * dy - (o.a.y - ou.y) * dx) / den;
        const I = { x: ou.x + dx * t, y: ou.y + dy * t }, tol = Math.max(0.12, (w.t + o.t) / 2 + 0.06), d = Math.hypot(I.x - E0.x, I.y - E0.y);
        if (d < 0.005 || d > tol || t < 0.3) continue;
        if (sO < -tol / Lo || sO > 1 + tol / Lo) continue;
        if (d < dm) { dm = d; melhor = { I, o, sO }; }
      }
      if (melhor) {
        w[lado] = { x: r3(melhor.I.x), y: r3(melhor.I.y) };
        // a outra também chega no ponto, se a ponta dela estava perto (canto em L)
        const o = melhor.o; for (const lo of ["a", "b"]) if (!idSolta.has(o._ifc) && Math.hypot(o[lo].x - melhor.I.x, o[lo].y - melhor.I.y) <= Math.max(0.12, (w.t + o.t) / 2 + 0.06)) o[lo] = { x: r3(melhor.I.x), y: r3(melhor.I.y) };
      }
    }
    // perfil editado: cada recorte vira um vão na parede (ou na peça alta)
    for (const w of wsTodas) for (const [s0, s1, a, b] of w.recortes || []) {
      const h = altas.find((x) => x.w === w); if (h) { h.vaos.push([s0, s1, a, b]); continue; }
      const pw = paredes.find((p) => p._ifc === w.id), A0 = P(w.trechos[0].a); if (!pw) continue;
      const L = Math.hypot(pw.b.x - pw.a.x, pw.b.y - pw.a.y) || 1, d = ((A0.x - pw.a.x) * (pw.b.x - pw.a.x) + (A0.y - pw.a.y) * (pw.b.y - pw.a.y)) / L, x0 = Math.max(0, s0 + d), x1 = Math.min(L, s1 + d), za = Math.max(a, pw._z0), zb = Math.min(b, pw._z0 + pw.h);
      if (x1 - x0 < 0.2 || zb - za < 0.2) continue;
      pw.ab = [...(pw.ab || []), { id: novoId(), tipo: "vao", x: r3((x0 + x1) / 2), larg: r3(x1 - x0), alt: r3(zb - za), peit: r3(Math.max(0, za - pw._z0)), lado: 1, mao: 1, recorte: true }];
    }
    // aberturas das paredes deste pavimento
    const w0SoPortao = (ab) => !!(ab.w && ab.w.soPortao);
    for (const ab of aberturas.filter((a) => a.w.st === st)) {
      const pts = ab.f.body.pts, cand = paredes.filter((p) => p._ifc === ab.w.id); if (!cand.length) continue;
      const cen = pts.reduce((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length], [0, 0]), cenV = P(cen);
      let pw = cand[0], dm = Infinity; for (const p of cand) { const d = ifcDistSeg([cenV.x, cenV.y], [p.a.x, p.a.y], [p.b.x, p.b.y]); if (d < dm) { dm = d; pw = p; } }
      let L = Math.hypot(pw.b.x - pw.a.x, pw.b.y - pw.a.y); if (L < 0.1) continue; const ux = (pw.b.x - pw.a.x) / L, uy = (pw.b.y - pw.a.y) / L;
      let ss = pts.map((p) => { const q = P(p); return (q.x - pw.a.x) * ux + (q.y - pw.a.y) * uy; }); const zs = pts.map((p) => p[2]);
      // portão em cima de uma mureta (o vão fica acima da parede baixa): vai numa
      // linha só do portão no mesmo eixo, da altura dele (a mureta continua alvenaria)
      if (ab.el && ab.el.t === "IFCDOOR" && Math.max(...zs) > pw._z0 + pw.h + 0.2 && Math.min(...zs) >= pw._z0 + pw.h - 0.3) {
        const sA = Math.max(0, Math.min(...ss)), sB = Math.min(L, Math.max(...ss));
        if (sB - sA >= 0.5) {
          const nova = { a: { x: r3(pw.a.x + ux * sA), y: r3(pw.a.y + uy * sA) }, b: { x: r3(pw.a.x + ux * sB), y: r3(pw.a.y + uy * sB) }, t: pw.t, h: r3(Math.max(...zs) - pw._z0), soPortao: true, _ifc: pw._ifc, _z0: pw._z0 };
          paredes.push(nova); pw = nova; L = sB - sA; ss = ss.map((s) => s - sA);
        }
      }
      let s0 = Math.max(0, Math.min(...ss)), s1 = Math.min(L, Math.max(...ss));
      // esquadria mais alta que a parede dela: a parede de cima (mesmo eixo) é a
      // continuação — a de baixo sobe até o topo dela e a peça de cima cede o trecho
      if (ab.el && Math.max(...zs) > pw._z0 + pw.h + 0.1) for (const h of altas) {
        if (h.uso !== "parede" || Math.abs(h.z0 - (pw._z0 + pw.h)) > 0.15) continue; const A = naAlta(h, pw.a), B = naAlta(h, pw.b), sa = Math.min(A[0], B[0]), sb = Math.max(A[0], B[0]);
        const v0 = naAlta(h, { x: pw.a.x + ux * s0, y: pw.a.y + uy * s0 })[0], v1 = naAlta(h, { x: pw.a.x + ux * s1, y: pw.a.y + uy * s1 })[0];
        if (Math.abs(A[1]) > 0.12 || Math.abs(B[1]) > 0.12 || Math.min(v0, v1) < -0.15 || Math.max(v0, v1) > h.L + 0.15) continue;
        pw.h = r3(h.z1 - pw._z0); h.vaos.push([Math.max(0, sa), Math.min(h.L, sb), h.z0, h.z1]); break;
      }
      const zz0 = Math.max(pw._z0, Math.min(...zs)), zz1 = Math.min(Math.max(...zs), pw._z0 + pw.h);
      if (s1 - s0 < 0.2 || zz1 - zz0 < 0.2) continue;
      // nicho (sobra parede no fundo, mesmo fina: medidor, caixa de correio): não é vão
      if (!ab.el) { const ns = pts.map((p) => { const q = P(p); return -(q.x - pw.a.x) * uy + (q.y - pw.a.y) * ux; }); if (Math.min(Math.max(...ns), pw.t / 2) - Math.max(Math.min(...ns), -pw.t / 2) < pw.t - Math.min(0.012, 0.1 * pw.t)) { nichos.add(ab.op && ab.op.id); continue; } }
      const el = ab.el, nomeEl = el ? `${el.a[2] || ""} ${el.a[4] || ""}` : "", tipoEl = el ? tipoDe.get(ab.elId) : null;
      // operação: enums da porta/janela (IFC4: OperationType) e do estilo/tipo (IFC2x3: IfcDoorStyle.OperationType)
      const enums = (x) => (x ? x.a.filter((v) => v && v.e).map((v) => v.e).join(" ") : "");
      const opTipo = el ? `${enums(el)} ${enums(tipoEl)} ${tipoEl ? tipoEl.a[2] || "" : ""}` : "";
      const larg = r3(s1 - s0), alt = r3(zz1 - zz0), peit = r3(Math.max(0, zz0 - pw._z0));
      // folhas pelo nome do tipo ("Correr 4 folhas", "Folha única", "2 folhas")
      const txtEl = `${nomeEl} ${tipoEl ? tipoEl.a[2] || "" : ""}`, mf = txtEl.match(/(\d)\s*folhas?/i), folhas = ab.solta ? ab.solta.folhas : ab.reposta ? (larg <= 1.6 && alt <= 0.8 ? 1 : Math.max(2, Math.min(4, Math.round(larg / 0.75)))) : mf ? +mf[1] : /folha\s+[uú]nica|single/i.test(txtEl) ? 1 : null;
      // o nome não diz: conta as folhas na geometria (panos em pé, lado a lado)
      const nFolhas = folhas || !el ? folhas : ifcContarFolhas(m, E.get(ab.elId));
      let tipo;
      if (!el) tipo = "vao";
      else if (ab.reposta) tipo = ab.reposta.porta ? (larg > 1.2 ? "porta_correr" : "porta_giro") : larg <= 1.6 && alt <= 0.8 ? "maxim_ar" : "janela_correr";
      else if (ab.solta) tipo = !ab.solta.correr ? "fixo" : el.t === "IFCDOOR" ? "porta_correr" : "janela_correr";
      // portão (garagem, basculante, de correr de lote, de abrir): pelo nome, a operação e a largura
      else if (el.t === "IFCDOOR" && (/PORT[ÃAÇ]O|\bPRT\b|GATE|GARAG|GRADE|GRADIL/i.test(txtEl) || w0SoPortao(ab))) tipo = ifcTipoPortao(`${txtEl} ${opTipo}`, larg);
      else if (el.t === "IFCDOOR") tipo = IFC_DOOR_CORRER.test(opTipo + " " + txtEl) || /CAMAR|FOLDING|SANFON/i.test(opTipo + " " + txtEl) ? "porta_correr" : folhas === 1 || /PIVOT/i.test(txtEl) ? "porta_giro" : folhas === 2 || IFC_DOOR_DUPLA.test(opTipo) || larg > 1.2 ? "porta_giro2" : "porta_giro";
      else tipo = /MAXIM|M[ÁA]XIMO|BASCUL|AWNING|TOPHUNG/i.test(opTipo + " " + txtEl) ? "maxim_ar" : /FIX/i.test(opTipo + " " + txtEl) ? "fixo" : "janela_correr";
      const rgE = el ? regra(el.t === "IFCDOOR" ? "porta" : "janela", el.a[2]) : null; if (rgE) tipo = rgE.destino;
      const opcFolhas = { porta_correr: [2, 3, 4, 5, 6, 7, 8], janela_correr: [2, 3, 4, 5, 6, 7, 8], maxim_ar: [1, 2, 3, 4, 5, 6], fixo: [1, 2, 3, 4, 5, 6], portao_giro: [1, 2] }[tipo];
      const portao = tipo.startsWith("portao") ? { modelo: ifcModeloPortao(txtEl), ...(tipo === "portao_giro" ? { folhas: folhas === 1 || folhas === 2 ? folhas : larg > 1.3 ? 2 : 1 } : tipo === "portao_correr" && folhas === 2 ? { folhas: 2 } : {}) } : null;
      // para que lado a porta abre: eixo y local da porta em relação à normal da parede
      const Md = el && !ab.solta && !ab.reposta ? m.placement(el.a[5]) : null; let lado = 1, mao = 1;
      if (Md && (tipo.startsWith("porta_giro") || tipo === "portao_giro")) { const yd = [Md[1], -Md[4]]; lado = yd[0] * -uy + yd[1] * ux >= 0 ? 1 : -1; if (/LEFT/i.test(opTipo)) mao = -1; }
      const mat = rgE && IFC_MATERIAIS[rgE.material] ? rgE.material : tipo === "porta_giro" || tipo === "porta_giro2" ? (ifcMaterialDaPorta(materiaisDe(ab.elId)) || "madeira") : tipo === "porta_correr" && !ab.solta && ifcMaterialDaPorta(materiaisDe(ab.elId)) === "madeira" ? "madeira" : tipo === "vao" ? null : portao ? ifcMaterialPortao(`${txtEl} ${ab.elId != null ? textoDe(ab.elId) : ""}`) : "aluminio";
      if (el) anotar(el.t === "IFCDOOR" ? "porta" : "janela", el.a[2], tipo, larg * alt, { material: mat || "", materiais: ab.solta ? [...new Set(ab.solta.ids.flatMap((i) => (materiaisDe(i) || "").split(" | ")).filter(Boolean))].slice(0, 5).join(" | ") || undefined : materiaisDe(ab.elId), larg, alt, vidro: ab.solta || /vidro|glass/i.test(textoDe(ab.elId)) || undefined, ...(folhas ? { folhas } : {}) });
      // cor do perfil (ou da folha), quando o arquivo diz: é a que aparece no 3D
      const corPerfil = el && !portao && typeof e3CorDoTexto === "function" ? e3CorDoTexto(`${el.a[2] || ""} | ${ab.solta ? ab.solta.ids.map((i) => materiaisDe(i) || "").join(" | ") : materiaisDe(ab.elId) || ""}`, mat === "madeira") : null;
      pw.ab = [...(pw.ab || []), { id: novoId(), tipo, x: r3((s0 + s1) / 2), larg, alt, peit, lado, mao, ...(mat ? { mat } : {}), ...(corPerfil ? { corPerfil } : {}), ...(ab.reposta ? { reposta: true } : {}),
        ...(ab.moldura ? (() => { const q = P(ab.moldura.c); return { moldura: { esp: ab.moldura.esp, prof: r3(Math.max(0.03, ab.moldura.sai - pw.t / 2)), lado: -(q.x - pw.a.x) * uy + (q.y - pw.a.y) * ux >= 0 ? 1 : -1, ...(ab.moldura.espArquivo ? { espArquivo: ab.moldura.espArquivo } : {}) } }; })() : {}), ...(opcFolhas && nFolhas && (opcFolhas.includes(nFolhas) || (nFolhas === 1 && tipo === "porta_correr" && mat === "madeira")) ? { folhas: nFolhas } : {}), ...(portao || {}), ...(el && el.a[2] ? { nomeIfc: String(el.a[2]).replace(/:\d+$/, "") } : {}), ...(faseDe(ab.elId) || {}) }];
    }
    // pele de vidro: um vidro fixo do comprimento dela
    for (const w of ws.filter((x) => x.pele)) for (const pw of paredes.filter((p) => p._ifc === w.id)) { const L = Math.hypot(pw.b.x - pw.a.x, pw.b.y - pw.a.y); if (L < 0.3) continue; pw.ab = [...(pw.ab || []), { id: novoId(), tipo: "fixo", x: r3(L / 2), larg: r3(L - 0.02), alt: r3(Math.max(0.3, pw.h - 0.02)), peit: 0, lado: 1, mao: 1, mat: "aluminio", pele: true }]; }
    // lajes: a que tem a face de baixo entre 1,5 m acima deste piso e o piso de cima
    const areas = [];
    const pisosNivel = [];
    const soltos = [];
    for (const lj of lajes) {
      const rel = lj.z0 - st.z, topoPav = prox ? prox.z - st.z : Infinity, nm = ifcSemAcento(lj.nome.split("|")[0]), rg = regra("piso", lj.nome.split("|")[0]), dz = rg && rg.destino;
      if (dz === "fora") { lj.destino = "fora"; continue; }
      // rua, grama e fundo de piscina têm a peça delas; calçada longe da obra é do entorno
      const uso = dz ? (/^(rua|grama|entorno|piscina)$/.test(dz) ? dz : null) : IFC_PISCINA.test(nm) || fundosPiscina.some((P2) => ifcDentro(ifcPontoInterno(lj.pts), P2)) ? "piscina" : IFC_RUA.test(nm) ? "rua" : IFC_GRAMA.test(nm) ? "grama" : rel < 1.5 && longeDaObra(lj) ? "entorno" : null;
      if (uso) { if (usadosSt.filter((s) => s.z <= lj.z0 + 0.5).pop() === st || (k === 0 && lj.z0 + 0.5 < st.z)) { soltos.push({ lj, uso }); lj.destino = uso; } continue; }
      // decidido na conferência: é piso (contrapiso), em qualquer altura que o pavimento alcance
      if (dz === "piso") { if (usadosSt.filter((s) => s.z <= lj.z1 + 0.6).pop() === st || (k === 0 && lj.z1 + 0.6 < st.z)) { pisosNivel.push(lj); lj.destino = "piso"; } continue; }
      if (dz === "laje" && rel < 1.5) { if (k === 0 && !prox) { medidas.lajes += ifcAreaPoli(lj.pts); lj.entrou = true; lj.destino = "laje"; areas.push({ tipo: "laje", pts: lj.pts.map(P), esp: r3(Math.max(0.06, lj.z1 - lj.z0)), cota: r3(rel), ...(faseDe(lj.id) || {}) }); } continue; }
      // calçada e piso de fora abaixo (ou em rampa) do nível da casa: também é piso
      if (k === 0 && rel < 1.5 && lj.z1 - st.z < 1.6 && IFC_CALCADA.test(nm)) { pisosNivel.push(lj); lj.destino = "piso"; continue; }
      // piso no nível do pavimento (contrapiso, laje de piso, acabamento, calçada): vira contrapiso
      if (lj.base || Math.abs(lj.z1 - st.z) <= 0.6) { if (lj.z1 - st.z > -0.6 && lj.z1 < (prox ? prox.z : Infinity) - 1) { pisosNivel.push(lj); if (!lj.destino) lj.destino = "piso"; } continue; }
      // laje mais alta que o piso de cima (pé-direito duplo): fica com o pavimento de baixo se nenhum outro a pega
      if (rel < 1.5 || (rel > topoPav + 0.3 && lj.z0 - prox.z >= 1.5) || (rel > topoPav + 0.6 && Math.abs(lj.z1 - prox.z) <= 0.6)) continue;
      const A = ifcAreaPoli(lj.pts); medidas.lajes += A; lj.entrou = true; lj.destino = "laje";
      areas.push({ tipo: "laje", pts: lj.pts.map(P), esp: r3(Math.max(0.06, lj.z1 - lj.z0)), cota: r3(rel), ...(faseDe(lj.id) || {}) });
    }
    // peças na altura do arquivo (tipo "solido"): cota = face de baixo, esp = altura
    const malhaDe = (faces, pts0) => {
      const v = [], ix = new Map(), f = faces.slice(0, 3000).map((F) => F.map((p) => { const q = P(p), c = `${q.x},${q.y},${r3(p[2] - st.z)}`; if (!ix.has(c)) { ix.set(c, v.length); v.push([q.x, q.y, r3(p[2] - st.z)]); } return ix.get(c); }).filter((x, i, l) => x !== l[(i + 1) % l.length])).filter((F) => F.length >= 3);
      const p0 = P(pts0[0]); return { v, f, ref: [p0.x, p0.y, pts0.length] }; // ref: se o contorno for editado, a malha deixa de valer
    };
    const solido = (uso, pts, z0, z1, nome, id, mais) => areas.push({ tipo: "solido", uso, pts, cota: r3(z0 - st.z), esp: r3(Math.max(0.01, z1 - z0)), ...(nome ? { nomeIfc: String(nome).replace(/(:\d+)+$/, "").slice(0, 80) } : {}), ...(mais || {}), ...(faseDe(id) || {}) });
    for (const { lj, uso } of soltos) solido(uso, lj.pts.map(P), lj.z0, lj.z1, lj.nome.split("|")[0].trim(), lj.id, lj.faces ? { malha: malhaDe(lj.faces, lj.pts) } : null);
    for (const h of altas) {
      // com vão: a peça é cortada em faixas, e cada faixa fica só com o que é cheio
      const xs = [...new Set([0, h.L, ...h.vaos.flatMap((v) => [v[0], v[1]])])].sort((a, b) => a - b), nm = ifcDecodificar(h.w.nome);
      let ult = null; const pecas = [];
      for (let i = 0; i + 1 < xs.length; i++) {
        const x0 = xs[i], x1 = xs[i + 1]; if (x1 - x0 < 0.01) continue; let cheio = [[h.z0, h.z1]];
        for (const v of h.vaos) if (v[0] <= x0 + 1e-6 && v[1] >= x1 - 1e-6) cheio = cheio.flatMap(([a, b]) => (v[3] <= a || v[2] >= b ? [[a, b]] : [[a, v[2]], [v[3], b]].filter(([c, d]) => d - c > 0.02)));
        const ch = JSON.stringify(cheio); if (ult && ult.ch === ch) { ult.x1 = x1; continue; } ult = { x0, x1, cheio, ch }; pecas.push(ult);
      }
      for (const pc of pecas) for (const [a, b] of pc.cheio) {
        const q = (s, n) => ({ x: r3(h.a.x + h.ux * s - h.uy * n), y: r3(h.a.y + h.uy * s + h.ux * n) }), m2 = h.t / 2;
        if (pc.x1 - pc.x0 >= 0.02) solido(h.uso, [q(pc.x0, -m2), q(pc.x1, -m2), q(pc.x1, m2), q(pc.x0, m2)], a, b, nm, h.w.id, h.uso === "revestimento" && materiaisDe(h.w.id) ? { matIfc: materiaisDe(h.w.id).slice(0, 80) } : null);
      }
    }
    // o lote: a divisa do arquivo e a superfície do terreno
    if (k === 0 && lote) areas.push({ tipo: "terreno", pts: lote.pts.map(P), ...(lote.faces.length ? { malha: malhaDe(lote.faces, lote.pts) } : {}) });
    // pilar solto (não some dentro de parede): só para ver; a estrutura é lançada no Projetar
    for (const pl of pilaresSoltos) if ((usadosSt.filter((s) => s.z <= pl.z0 + 0.5).pop() || usadosSt[0]) === st) solido("pilar", pl.pts.map(P), pl.z0, pl.z1, pl.nome, pl.id);
    // pisos sobrepostos (laje de piso e o acabamento por cima): fica um só — a
    // estrutura/contrapiso primeiro; o acabamento vai como nome
    { const estr = (x) => /estrutura|laje|concreto|contrapiso|radier|regulariz/i.test(x.nome || "") ? 0 : 1;
      const dentroP = (q, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a.y > q.y) !== (b.y > q.y) && q.x < (b.x - a.x) * (q.y - a.y) / (b.y - a.y) + a.x) c = !c; } return c; };
      const feitos = [];
      const ord = pisosNivel.map((lj) => ({ lj, pts: lj.pts.map(P) })).sort((x, y) => estr(x.lj) - estr(y.lj) || ifcAreaPoli(y.lj.pts) - ifcAreaPoli(x.lj.pts));
      for (const o of ord) {
        const A = ifcAreaPoli(o.lj.pts); if (A < 0.3) continue;
        // amostra a peça: 80% dentro de um piso já posto = é o acabamento dele
        const xs = o.pts.map((q) => q.x), ys = o.pts.map((q) => q.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
        let tot = 0, dentro = 0, achado = null;
        for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) { const q = { x: x0 + (i + 0.5) * (x1 - x0) / 12, y: y0 + (j + 0.5) * (y1 - y0) / 12 }; if (!dentroP(q, o.pts)) continue; tot++; const f = feitos.find((F) => dentroP(q, F.pts)); if (f) { dentro++; achado = f; } }
        const acab = (o.lj.nome || "").split("|").map((s) => s.trim()).find((s) => /acabamento|porcelanato|cer[aâ]mic|piso|granito|m[aá]rmore|madeira|vin[ií]lico|laminado|cimento queimado|ladrilho/i.test(s)) || "";
        const limpo = acab.replace(/^(piso|floor)\s*:/i, "").replace(/\.?OC_[A-Z]+\s*-\s*/g, "").replace(/\(E\s*=[^)]*\)/gi, "").replace(/\s+/g, " ").trim();
        if (tot && dentro / tot >= 0.8) { if (achado && limpo && !achado.acabamento) achado.acabamento = limpo; continue; }
        // acabamento do Projetar (o do piso externo): porcelanato/cerâmica, deck ou pedra
        const nmP = (o.lj.nome || "").toLowerCase(), acabP = /porcelan|cer[aâ]mic|cotto|eliane|portobello|ladrilho|revestimento cer/.test(nmP) ? "porcelanato" : /deck|madeira/.test(nmP) ? "deck" : /pedra|granito|miracema|ard[oó]sia|basalto|seixo|m[aá]rmore/.test(nmP) ? "pedra" : null;
        // fora do nível da casa (calçada em rampa, varanda mais baixa): na cota do arquivo
        const dz = o.lj.z1 - st.z, alt = o.lj.faces ? { cota: r3(dz), malha: malhaDe(o.lj.faces, o.lj.pts) } : Math.abs(dz) > 0.06 ? { cota: r3(dz + 0.1 - Math.min(0.2, Math.max(0.03, o.lj.z1 - o.lj.z0))) } : {}; // o piso de dentro é desenhado 10 cm acima da cota do arquivo: o de fora mantém o mesmo degrau
        medidas.pisos += A; o.lj.entrou = true;
        const c = { tipo: "contrapiso", pts: o.pts, ...alt, esp: r3(Math.min(0.2, Math.max(0.03, o.lj.z1 - o.lj.z0))), ...(limpo ? { acabamento: limpo } : {}), ...(acabP ? { acab: acabP } : {}), ...(faseDe(o.lj.id) || {}) };
        feitos.push(c); areas.push(c);
      } }
    // a "Área" do esquema de áreas do Revit (o terreno inteiro, milhares de m²) não é cômodo
    const espacosPav = espacos.filter((e) => e.st === st && e.z0 < (prox ? prox.z : Infinity) - 0.5 && !(e.cont && ifcAreaPoli(e.cont) > 1500)).map((e) => ({ nome: e.nome, ponto: P(e.ponto), ...(e.cont ? { pts: e.cont.map(P) } : {}), ...(faseDe(e.id) ? { fase: faseDe(e.id).fase } : {}) }));
    // telhados do arquivo: cada peça vira um telhado do desenho com a projeção
    // dela (convexa) e uma água na direção em que ela desce, com a inclinação
    // do arquivo — é a área coberta, que é a área construída. Fica no
    // pavimento mais alto abaixo dela.
    const paraBeiral = [...paredes, ...altas.filter((h) => h.uso === "parede").map((h) => ({ a: h.a, b: h.b, t: h.t, h: h.z1 - h.z0, _z0: h.z0 }))];
    const cascas = telhadosIfc.map((o) => { const zz = o.pts.map((p) => p[2]); return { id: o.id, pts: ifcCascaConvexa(o.pts).map((p) => { const q = P(p); return [q.x, q.y]; }), zmin: Math.min(...zz), zmax: Math.max(...zz) }; });
    for (const tl of telhadosIfc) {
      const zs = tl.pts.map((p) => p[2]), zmin = Math.min(...zs);
      const sob = usadosSt.filter((s) => s.z <= zmin - 1.0).pop(); if (sob !== st) continue;
      const casca = ifcCascaConvexa(tl.pts); if (casca.length < 3 || ifcAreaPoli(casca) < 0.5) continue;
      const pts = casca.map((p) => P(p));
      // plano z = a·x + b·y + c pelos pontos (já nos eixos do desenho)
      const Q = tl.pts.map((p) => { const q = P(p); return [q.x, q.y, p[2]]; });
      let sx = 0, sy = 0, sz = 0, sxx = 0, syy = 0, sxy = 0, sxz = 0, syz = 0; const n = Q.length;
      for (const [x, y, z] of Q) { sx += x; sy += y; sz += z; sxx += x * x; syy += y * y; sxy += x * y; sxz += x * z; syz += y * z; }
      const mx = sx / n, my = sy / n, mz = sz / n, cxx = sxx / n - mx * mx, cyy = syy / n - my * my, cxy = sxy / n - mx * my, cxz = sxz / n - mx * mz, cyz = syz / n - my * mz;
      const det = cxx * cyy - cxy * cxy, a = det ? (cxz * cyy - cyz * cxy) / det : 0, b = det ? (cyz * cxx - cxz * cxy) / det : 0, incl = Math.hypot(a, b);
      // água: o lado de baixo (normal para fora apontando para onde o telhado desce)
      let kBaixo = -1;
      if (incl >= 0.02) {
        const dx = -a / incl, dy = -b / incl, cen = pts.reduce((s, q) => ({ x: s.x + q.x / pts.length, y: s.y + q.y / pts.length }), { x: 0, y: 0 });
        let melhor = -Infinity;
        pts.forEach((q, k) => { const w = pts[(k + 1) % pts.length], l = Math.hypot(w.x - q.x, w.y - q.y) || 1; let nx = (w.y - q.y) / l, ny = -(w.x - q.x) / l;
          if ((q.x - cen.x) * nx + (q.y - cen.y) * ny < 0) { nx = -nx; ny = -ny; } const d = (nx * dx + ny * dy) * l; if (d > melhor) { melhor = d; kBaixo = k; } });
      }
      // beiral: cada lado recua até a face de fora da parede que corre por baixo
      // dele (até 1,5 m); a área coberta (= área construída) não conta o beiral.
      // Lado que termina na parede (em cima dela) ou antes de uma platibanda
      // (parede além da borda que sobe até o telhado) não tem beiral.
      const zPlano = (x, y) => mz + a * (x - mx) + b * (y - my);
      const recuoDe = pts.map((q, k) => {
        const w2 = pts[(k + 1) % pts.length], L = Math.hypot(w2.x - q.x, w2.y - q.y); if (L < 0.2) return 0;
        const ux = (w2.x - q.x) / L, uy = (w2.y - q.y) / L, cen = pts.reduce((s, z) => ({ x: s.x + z.x / pts.length, y: s.y + z.y / pts.length }), { x: 0, y: 0 });
        let nx = -uy, ny = ux; if ((cen.x - q.x) * nx + (cen.y - q.y) * ny < 0) { nx = -nx; ny = -ny; }
        const zBorda = zPlano((q.x + w2.x) / 2, (q.y + w2.y) / 2);
        let melhor = Infinity, naBorda = false;
        // logo além da borda ainda é laje, ou outra água (cumeeira): sem beiral
        { const qf = { x: (q.x + w2.x) / 2 - nx * 0.15, y: (q.y + w2.y) / 2 - ny * 0.15 }; if (areas.some((l) => l.tipo === "laje" && ifcDentro([qf.x, qf.y], l.pts.map((z) => [z.x, z.y]))) || cascas.some((c) => c.id !== tl.id && c.zmax > zBorda - 0.3 && c.zmin < zBorda + 0.3 && ifcDentro([qf.x, qf.y], c.pts))) return 0; }
        for (const pw of paraBeiral) {
          const Lp = Math.hypot(pw.b.x - pw.a.x, pw.b.y - pw.a.y); if (Lp < 0.3) continue;
          if (Math.abs(((pw.b.x - pw.a.x) * uy - (pw.b.y - pw.a.y) * ux) / Lp) > 0.1) continue; // paralela
          const sa = (pw.a.x - q.x) * ux + (pw.a.y - q.y) * uy, sb = (pw.b.x - q.x) * ux + (pw.b.y - q.y) * uy;
          if (Math.min(L, Math.max(sa, sb)) - Math.max(0, Math.min(sa, sb)) < 0.3) continue; // não corre por baixo deste lado
          const h2 = (pw.t || 0) / 2, dc = ((pw.a.x - q.x) * nx + (pw.a.y - q.y) * ny + (pw.b.x - q.x) * nx + (pw.b.y - q.y) * ny) / 2, d = dc - h2;
          // a borda está em cima da parede, ou a parede (platibanda) fica logo além dela e sobe até o telhado
          if ((dc >= -h2 - 0.05 && dc <= h2 + 0.05) || (dc < -h2 && dc >= -h2 - 0.6 && (pw._z0 || 0) + (pw.h || 0) >= zBorda - 0.05)) { naBorda = true; break; }
          if (d < -0.05 || d > 1.5) continue;
          melhor = Math.min(melhor, Math.max(0, d));
        }
        return naBorda ? 0 : isFinite(melhor) ? melhor : 0;
      });
      let semBeiral = pts;
      pts.forEach((q, k) => {
        const d = recuoDe[k]; if (d < 0.02) return;
        const w2 = pts[(k + 1) % pts.length], L = Math.hypot(w2.x - q.x, w2.y - q.y) || 1, cen = pts.reduce((s, z) => ({ x: s.x + z.x / pts.length, y: s.y + z.y / pts.length }), { x: 0, y: 0 });
        let nx = -(w2.y - q.y) / L, ny = (w2.x - q.x) / L; if ((cen.x - q.x) * nx + (cen.y - q.y) * ny < 0) { nx = -nx; ny = -ny; }
        const ox = q.x + nx * d, oy = q.y + ny * d, lado = (z) => (z.x - ox) * nx + (z.y - oy) * ny, out = [];
        semBeiral.forEach((A, i) => { const B = semBeiral[(i + 1) % semBeiral.length], fa = lado(A), fb = lado(B);
          if (fa >= 0) out.push(A); if ((fa >= 0) !== (fb >= 0)) { const s = fa / (fa - fb); out.push({ x: A.x + (B.x - A.x) * s, y: A.y + (B.y - A.y) * s }); } });
        semBeiral = out;
      });
      if (semBeiral.length < 3 || ifcAreaPoli(semBeiral.map((q) => [q.x, q.y])) < 0.3) semBeiral = pts;
      const ptsT = semBeiral.map((q) => ({ x: r3(q.x), y: r3(q.y) }));
      // a água de novo no contorno sem beiral; a cota sobe o que o beiral descia
      let kB = -1;
      if (incl >= 0.02) {
        const dx = -a / incl, dy = -b / incl, cenT = ptsT.reduce((s, q) => ({ x: s.x + q.x / ptsT.length, y: s.y + q.y / ptsT.length }), { x: 0, y: 0 });
        let mel = -Infinity;
        ptsT.forEach((q, k) => { const w2 = ptsT[(k + 1) % ptsT.length], l = Math.hypot(w2.x - q.x, w2.y - q.y) || 1; let nx = (w2.y - q.y) / l, ny = -(w2.x - q.x) / l;
          if ((q.x - cenT.x) * nx + (q.y - cenT.y) * ny < 0) { nx = -nx; ny = -ny; } const d = (nx * dx + ny * dy) * l; if (d > mel) { mel = d; kB = k; } });
      }
      const dBaixo = kBaixo >= 0 ? recuoDe[kBaixo] : 0, recuos = recuoDe.filter((d) => d >= 0.02);
      const tel = inclGrupo.get(tl.grupo) || { telha: "Telha Barro Portuguesa", por: "padrão" };
      // beiral de cada lado do contorno sem beiral: o recuo do lado de origem (paralelo, na distância do recuo)
      const beiralLado = ptsT.map((q, k) => {
        const w2 = ptsT[(k + 1) % ptsT.length], L = Math.hypot(w2.x - q.x, w2.y - q.y); if (L < 0.05) return 0;
        const ux = (w2.x - q.x) / L, uy = (w2.y - q.y) / L, mxL = (q.x + w2.x) / 2, myL = (q.y + w2.y) / 2;
        let melhor = 0, erro = 0.06;
        pts.forEach((p0, j) => {
          const p1 = pts[(j + 1) % pts.length], Lj = Math.hypot(p1.x - p0.x, p1.y - p0.y); if (Lj < 0.05) return;
          if (Math.abs(((p1.x - p0.x) * uy - (p1.y - p0.y) * ux) / Lj) > 0.05) return;
          const dist = Math.abs(-(mxL - p0.x) * (p1.y - p0.y) / Lj + (myL - p0.y) * (p1.x - p0.x) / Lj), e = Math.abs(dist - recuoDe[j]);
          if (e < erro) { erro = e; melhor = recuoDe[j]; }
        });
        return melhor >= 0.02 ? r3(melhor) : 0;
      });
      const beiralMax = Math.max(0, ...beiralLado);
      areas.push({ tipo: "telhado", pts: ptsT, cota: r3(zmin + incl * dBaixo - st.z), cotaManual: true, beiral: beiralMax,
        telha: tel.telha, telhaPor: tel.por, ...(tl.nome ? { nomeIfc: tl.nome.slice(0, 120) } : {}),
        lados: ptsT.map((_, k) => ({ ...(k === kB ? { inclina: true, pct: Math.round(incl * 1000) / 10 } : { inclina: false }), ...(beiralLado[k] !== beiralMax ? { beiral: beiralLado[k] } : {}) })), ...(faseDe(tl.id) || {}) });
    }
    // ambientes integrados (dois IfcSpace encostados sem parede entre eles): separador
    for (const sep of ifcSeparadores(espacosPav, paredes)) areas.push({ tipo: "separador", pts: sep });
    // a mesma abertura duas vezes na parede (porta + vão do mesmo lugar, ou dois exportados): fica uma
    for (const w of paredes) if (w.ab && w.ab.length > 1) w.ab = w.ab.filter((o, i) => !w.ab.some((p, j) => j < i && Math.abs(p.x - o.x) < 0.05 && Math.abs(p.larg - o.larg) < 0.05 && Math.abs((p.peit || 0) - (o.peit || 0)) < 0.05));
    // sem "Ambientes" no arquivo: o cômodo é reconhecido pelo que tem dentro (louças, camas, fogão)
    if (!espacosPav.length && detectar && !opcoes.reforma) {
      const topo = prox ? prox.z : Infinity; if (!pistas) pistas = ifcPistas(m);
      espacosPav.push(...ifcNomearComodos({ paredes, areas, detectar, pistas: pistas.filter((q) => q.c[2] > st.z - 0.6 && q.c[2] < topo - 0.3).map((q) => ({ t: q.t, ...P(q.c) })),
        abertos: areasLegais.filter((e) => e.st === st && e.cont && /^(garagem|varanda|area gourmet)/.test(ifcSemAcento(e.nome))).map((e) => ({ nome: e.nome.charAt(0).toUpperCase() + e.nome.slice(1), pts: e.cont.map(P) })) }));
      for (const e of espacosPav) { for (const sp of e.seps || []) areas.push({ tipo: "separador", pts: sp }); delete e.seps; } // o lado aberto da garagem
      nomeados.push(...espacosPav);
    }
    const cobertosPav = areas.filter((a) => (a.tipo === "laje" || a.tipo === "telhado") && a.pts && a.pts.length >= 3).map((a) => a.pts);
    // o chão no ponto (a superfície mais alta até 30 cm acima do piso), e a parede que tem chão mais baixo ao lado
    const chaos = areas.filter((a) => a.tipo === "contrapiso" || a.tipo === "terreno" || (a.tipo === "solido" && /^(grama|entorno|rua)$/.test(a.uso || ""))).map((a) => ({ pts: a.pts.map((q) => [q.x, q.y]), z: (a.cota || 0) + (a.esp || 0), plano: a.tipo === "terreno" && !a.malha, F: a.malha ? a.malha.f.map((f) => f.map((i) => a.malha.v[i])) : null }));
    const chaoEm = (q) => { let z = null; for (const c of chaos) { if (c.plano || !ifcDentro(q, c.pts)) continue; for (const t of c.F ? c.F.filter((f) => ifcDentro(q, f)).map((f) => { const n = ifcNormal(f); return Math.abs(n[2]) > 0.05 ? ifcZNoPlano({ o: f[0], n }, q) : NaN; }) : [c.z]) if (isFinite(t) && t < 0.3 && (z == null || t > z)) z = t; } return z; };
    // fora do lote (divisa com o vizinho) não há chão desenhado: conta como à mostra se do outro lado há
    const temLote = areas.some((a) => a.tipo === "terreno" && a.malha), semPiso = (w, d) => { const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1; return temLote && chaoEm([(w.a.x + w.b.x) / 2 + (w.b.y - w.a.y) / L * d, (w.a.y + w.b.y) / 2 - (w.b.x - w.a.x) / L * d]) != null; };
    const peAMostra = (w) => { const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1, ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L, n = w.t / 2 + 0.12; return k === 0 && [-n, n].some((d) => [0.15, 0.5, 0.85].filter((s) => { const z = chaoEm([w.a.x + ux * L * s - uy * d, w.a.y + uy * L * s + ux * d]); return z == null ? semPiso(w, d) : z < -0.15; }).length >= 2); };
    return { id: k === 0 ? "t" : "pav" + k + Math.random().toString(36).slice(2, 6), nome: k === 0 ? "Térreo" : st.nome || `Pav ${k}`, nivel, paredes: paredes.map(({ _ifc, _z0, _zb, _muro, ...w }) => {
      // o muro continua abaixo do piso até o arrimo ou o terreno: cortado no piso, abria uma fresta no 3D e faltava na metragem
      const desce = _zb == null || w.soPortao ? 0 : r3(st.z - _zb);
      if (desce > 0.1 && (_muro || (typeof tpEhMuro === "function" && tpEhMuro(w, cobertosPav)) || peAMostra(w))) w.desce = desce;
      // porta/janela sem fase própria fica com a da parede (sem o "demolir")
      const fw = faseDe(_ifc); if (!fw) return w;
      return { ...w, ...fw, ...(w.ab ? { ab: w.ab.map((o) => (o.fase ? o : { ...o, fase: fw.fase })) } : {}) };
    }), areas, espacos: espacosPav };
  });
  if (nomeados.length) {
    const i = avisos.findIndex((x) => x.includes('ponha "Ambientes" no Revit')); if (i >= 0) avisos[i] = avisos[i].replace(/ Para os cômodos virem com nome.*$/, "");
    const sem = nomeados.filter((e) => e.nome === "Ambiente").length, com = nomeados.length - sem, c = new Map(); for (const e of nomeados) if (e.nome !== "Ambiente") c.set(e.nome, (c.get(e.nome) || 0) + 1);
    avisos.push(`O arquivo não traz os cômodos com nome. ${com ? `${com} ${com > 1 ? "foram reconhecidos" : "foi reconhecido"} pelas louças, móveis e portas: ${[...c.entries()].map(([n, q]) => (q > 1 ? `${n} (${q})` : n)).join(", ")}. Confira os nomes na planta.` : ""}${sem ? ` ${sem} ${sem > 1 ? "ficaram" : "ficou"} como "Ambiente": ${sem > 1 ? "dê o nome deles" : "dê o nome dele"} na planta.` : ""}`);
    if (!quantidades.ambientes) for (const e of nomeados) { const A = ifcAreaPoli(e.pts.map((q) => [q.x, q.y])); quantidades.ambientes++; quantidades.ambientesM2 = Math.round((quantidades.ambientesM2 + A) * 100) / 100; if (/^(wc|banheiro|lavabo)/i.test(e.nome)) quantidades.banheiros++; quantidades.espacos.push({ nome: e.nome, area: Math.round(A * 100) / 100, pavimento: "" }); }
  }
  const nAb = (tp) => pavimentos.reduce((t, p) => t + p.paredes.reduce((s, w) => s + (w.ab || []).filter((o) => tp(o.tipo)).length, 0), 0);
  const resumo = {
    schema, programa, pavimentos: pavimentos.length,
    paredes: pavimentos.reduce((t, p) => t + p.paredes.length, 0),
    portas: nAb((t) => t.startsWith("porta")), janelas: nAb((t) => t === "janela_correr" || t === "maxim_ar" || t === "fixo"), vaos: nAb((t) => t === "vao"),
    lajes: pavimentos.reduce((t, p) => t + p.areas.filter((a) => a.tipo === "laje").length, 0), ambientes: pavimentos.reduce((t, p) => t + p.espacos.length, 0),
  };
  const pl = (n, um, muitos) => (n > 1 ? muitos : um);
  if (curvas) avisos.push(`${curvas} ${pl(curvas, "parede curva entrou", "paredes curvas entraram")} em trechos retos.`);
  if (semGeo) avisos.push(`${semGeo} ${pl(semGeo, "parede sem geometria legível ficou", "paredes sem geometria legível ficaram")} de fora.`);
  if (portoesSoltos) avisos.push(`${portoesSoltos} ${pl(portoesSoltos, "portão sem parede (entre pilares) entrou", "portões sem parede (entre pilares) entraram")} numa linha só do portão (não conta como alvenaria nem muro).`);
  if (semParede) avisos.push(`${semParede} ${pl(semParede, "abertura sem parede ligada ficou", "aberturas sem parede ligada ficaram")} de fora.`);
  if (peles) avisos.push(`${peles} ${pl(peles, "pele de vidro entrou", "peles de vidro entraram")} como parede fina com vidro fixo.`);
  if (soltas.grupos.length) avisos.push(`${soltas.grupos.length} ${pl(soltas.grupos.length, "esquadria veio desmontada em folhas soltas e foi montada", "esquadrias vieram desmontadas em folhas soltas e foram montadas")} numa linha só dela (não conta como alvenaria): ${soltas.grupos.map((g) => `${g.folhas} ${pl(g.folhas, "folha", "folhas")}, ${String(r3(g.larg).toFixed(2)).replace(".", ",")} × ${String(r3(g.z1 - g.z0).toFixed(2)).replace(".", ",")} m`).join("; ")}.`);
  // a cor da esquadria reposta: a mais comum nas outras do projeto
  { const abs = pavimentos.flatMap((p) => p.paredes.flatMap((w) => w.ab || [])), c = {}; for (const o of abs) if (o.corPerfil && o.mat === "aluminio") c[o.corPerfil] = (c[o.corPerfil] || 0) + 1; const cor = (Object.entries(c).sort((a, b) => b[1] - a[1])[0] || [])[0]; for (const o of abs) if (o.reposta) { if (cor && o.mat === "aluminio") o.corPerfil = cor; delete o.reposta; } }
  const br2 = (v) => String(r3(v).toFixed(2)).replace(".", ",");
  if (repostas.length) avisos.push(`${repostas.length} ${pl(repostas.length, "porta ou janela estava demolida numa fase do Revit e voltou ao desenho", "portas ou janelas estavam demolidas numa fase do Revit e voltaram ao desenho")} (obra nova não tem demolição): ${repostas.map((r) => `${br2(r.larg)} × ${br2(r.z1 - r.z0)} m${r.idRevit ? `, ID ${r.idRevit}` : ""}`).join("; ")}. Confira o tipo e as folhas: o arquivo só traz o vão.`);
  if (molduras.length) avisos.push(`${molduras.length} ${pl(molduras.length, "moldura em volta de janela entrou", "molduras em volta de janela entraram")} como concreto: ${molduras.map((q) => `${q.nome}${q.espArquivo ? ` (no arquivo tem ${String(Math.round(q.espArquivo * 1000) / 10).replace(".", ",")} cm de espessura, pouco para concreto: considerei ${Math.round(q.esp * 100)} cm)` : ""}`).join("; ")}. Dá para mudar nas propriedades da janela.`);
  for (const q of molduras) soltas.usados.add(q.id);
  const deFora = ifcPecasDeFora(m, { usados: soltas.usados, tipoDe, materiaisDe, z00 }), obraFora = deFora.filter((g) => g.obra);
  if (obraFora.length) avisos.push(`Está no arquivo e não entra no desenho nem no orçamento: ${obraFora.slice(0, 8).map((g) => `${g.nome} (${g.n})`).join(", ")}${obraFora.length > 8 ? ` e mais ${obraFora.length - 8}` : ""}.`);
  if (nichos.size) avisos.push(`${nichos.size} ${pl(nichos.size, "nicho (não atravessa a parede) não virou vão", "nichos (não atravessam a parede) não viraram vão")}.`);
  // conferência: o que o arquivo tem e o que entrou no desenho
  const sol = pavimentos.flatMap((p) => p.areas.filter((a) => a.tipo === "solido")), nUso = (u) => sol.filter((a) => a.uso === u).length, r2c = (v) => Math.round(v * 100) / 100;
  { const nm = [["parede", "platibanda ou parede alta"], ["piscina", "piscina"], ["contencao", "contenção"], ["revestimento", "revestimento"], ["rua", "rua"], ["grama", "grama"], ["entorno", "calçada do entorno"], ["pilar", "pilar solto"]].filter(([u]) => nUso(u)).map(([, n]) => n);
    if (nm.length) avisos.push(`Na altura do arquivo, fora das paredes e do contrapiso: ${nm.join(", ")}. Platibanda e parede alta contam como alvenaria; o resto só aparece no desenho.`); }
  const lajesFora = lajes.filter((l) => !l.entrou && !sol.length ? true : !l.entrou && l.z0 - z00 >= 1.5), foraM2 = lajesFora.reduce((t, l) => t + ifcAreaPoli(l.pts), 0);
  const conferencia = { paredesArquivo: paredesIfc.length, paredesFora: paredesIfc.filter((w) => w.uso === "fora").length, lajesM2: r2c(medidas.lajes), pisosM2: r2c(medidas.pisos), lajesForaM2: r2c(foraM2) };
  if (foraM2 > 0.5) avisos.push(`Confira: ${lajesFora.length} ${pl(lajesFora.length, "laje do arquivo não entrou", "lajes do arquivo não entraram")} no desenho (${String(r2c(foraM2)).replace(".", ",")} m²).`);
  if (telhados) {
    const rot = { "Cobertura de Vidro": "vidro", "Telha Barro Portuguesa": "cerâmica", "Telha Barro Americana": "cerâmica americana", "Telha Americana Concreto": "concreto", "Telha Plana Concreto": "concreto plana", "Telha Fibrocimento 6mm": "fibrocimento", "Telha Fibrocimento 8mm": "fibrocimento 8 mm", "Telha Metálica Termoacústica": "metálica termoacústica", "Telha Metálica Simples": "metálica" };
    const ids = [...inclGrupo.entries()].map(([g, v]) => `${g.replace(/^Telhado b[aá]sico:/i, "")}: ${rot[v.telha] || v.telha}${v.por === "inclinação" ? " (pela inclinação; o arquivo não diz o material)" : ""}`);
    avisos.push(`Telhado: ${telhados} ${telhados > 1 ? "peças entraram" : "peça entrou"} com a área coberta até a face das paredes e o beiral por lado (sem beiral onde o telhado termina na parede ou na platibanda), uma água cada, com a inclinação do arquivo. Telhas — ${ids.join("; ")}.`);
  }
  { const nCp = pavimentos.reduce((s, p) => s + p.areas.filter((a) => a.tipo === "contrapiso").length, 0); if (nCp) avisos.push(`Pisos: ${nCp} ${nCp > 1 ? "entraram" : "entrou"} como contrapiso (o interno e o externo o Projetar separa pela cobertura), com o acabamento do arquivo.`); }
  const nEst = m.porTipo("IFCCOLUMN", "IFCBEAM", "IFCFOOTING", "IFCMEMBER").length; if (nEst) avisos.push(`Pilares e vigas do arquivo (${nEst}) não entram: a estrutura é lançada pelo Projetar.`);
  if (m.porTipo("IFCSTAIR", "IFCSTAIRFLIGHT").length) avisos.push("Escada não entra: insira a escada no Projetar.");
  const descartados = storeys.length - comInteiras.length; if (descartados > 0) avisos.push(`${descartados} pavimento${descartados > 1 ? "s" : ""} do arquivo sem paredes inteiras ${descartados > 1 ? "não viraram" : "não virou"} pavimento.`);
  for (const w of paredesIfc) if (!w.pele && !w.soPortao) anotar("parede", w.nome, w.uso === "contencao" || w.uso === "piscina" ? w.uso : w.uso === "fora" ? "fundacao" : w.revest || w.painel ? "revestimento" : "alvenaria", w.trechos.reduce((t, tr) => t + Math.hypot(tr.b[0] - tr.a[0], tr.b[1] - tr.a[1]), 0) * (w.z1 - w.z0), { materiais: materiaisDe(w.id), esp: r3(Math.max(...w.trechos.map((x) => x.t))), z0: r3(w.z0 - z00), z1: r3(w.z1 - z00) });
  for (const l of lajes) anotar("piso", l.nome.split("|")[0], l.destino || "fora", ifcAreaPoli(l.pts), { materiais: materiaisDe(l.id), esp: r3(l.z1 - l.z0), z0: r3(l.z0 - z00), z1: r3(l.z1 - z00) });
  const tiposLista = [...tipos.values()].map(({ atuais, ...g }) => ({ ...g, m2: Math.round(g.m2 * 100) / 100, atual: Object.entries(atuais).sort((a, b) => b[1] - a[1])[0][0], ...(Object.keys(atuais).length > 1 ? { misto: true } : {}), ...(regras[g.chave] ? { corrigido: true } : {}) }));
  // o projeto do arquivo (IfcProject): fases da mesma obra exportadas do mesmo modelo têm o mesmo
  const prj = m.porTipo("IFCPROJECT")[0], projetoIfc = prj && prj.a[0] ? String(prj.a[0]) : "";
  // para a imagem da fachada: as plantas do paisagismo e a tinta das paredes de fora
  const plantas = ifcPlantas(m).map((q) => ({ nome: q.nome, ...P(q.c), z: r3(q.c[2] - z00) })), pintura = ifcPinturaDeFora(m, paredesIfc, materiaisDe);
  return { pavimentos, ...(plantas.length ? { plantas } : {}), ...(pintura ? { pintura } : {}), resumo, avisos, escala: m.esc, quantidades, conferencia, tipos: tiposLista, deFora, cortinasVazias: soltas.vazias, ...(opcoes.reforma ? { reforma: true } : {}), ...(molduras.length ? { molduras: molduras.map((q) => { const c = P(q.c); return { nome: q.nome, esp: q.esp, ...(q.espArquivo ? { espArquivo: q.espArquivo } : {}), larg: r3(q.larg), alt: r3(q.alt), x: c.x, y: c.y, z: r3(q.z - z00) }; }) } : {}), ...(repostas.length ? { repostas: repostas.map((r) => { const c = P(r.c); return { paredes: r.paredes, porta: r.porta, larg: r3(r.larg), alt: r3(r.z1 - r.z0), x: c.x, y: c.y, z: r3((r.z0 + r.z1) / 2 - z00), ...(r.idRevit ? { idRevit: r.idRevit } : {}) }; }) } : {}), z00, transf: { giro, cx, cy }, ...(faseEx ? { faseExistente: faseEx } : {}), ...(projetoIfc ? { projetoIfc } : {}) };
}
// Peça em anel (caixaria aberta, moldura, requadro) que contorna uma janela por fora
// da parede → ab.moldura = { esp, sai (do eixo da parede até a ponta), c } e a lista delas.
// Menos de 5 cm não é concreto que se execute: fica com E3_MOLDURA_ESP e guarda a do arquivo.
function ifcMoldurasDeJanela(m, aberturas) {
  const out = [], jan = aberturas.filter((a) => a.el && a.el.t === "IFCWINDOW" && !a.solta && a.f.body); if (!jan.length) return out;
  for (const e of m.porTipo("IFCFURNISHINGELEMENT", "IFCBUILDINGELEMENTPROXY", "IFCMEMBER")) {
    const nome = ifcDecodificar(String(e.a[2] || "")).replace(/(:\d+)+$/, "").trim(); if (!/caixaria|moldura|requadro|portico/.test(ifcSemAcento(nome)) || /rufo|rodape/.test(ifcSemAcento(nome))) continue;
    const f = ifcForma(m, e); if (!f.body || f.body.pts.length < 8 || f.body.pts.length > 400) continue; const pts = f.body.pts;
    for (const ab of jan) {
      if (ab.moldura) continue; const tr = ab.w.trechos[0], L = Math.hypot(tr.b[0] - tr.a[0], tr.b[1] - tr.a[1]); if (L < 0.1) continue; const u = [(tr.b[0] - tr.a[0]) / L, (tr.b[1] - tr.a[1]) / L], S = (p) => (p[0] - tr.a[0]) * u[0] + (p[1] - tr.a[1]) * u[1], N = (p) => -(p[0] - tr.a[0]) * u[1] + (p[1] - tr.a[1]) * u[0], lim = (l) => [Math.min(...l), Math.max(...l)];
      const [o0, o1] = lim(ab.f.body.pts.map(S)), [h0, h1] = lim(ab.f.body.pts.map((p) => p[2])), [s0, s1] = lim(pts.map(S)), [z0, z1] = lim(pts.map((p) => p[2])), [n0, n1] = lim(pts.map(N)), lado = Math.abs(n1) > Math.abs(n0) ? 1 : -1, sai = Math.max(Math.abs(n0), Math.abs(n1));
      // abraça o vão (até 30 cm maior de cada lado), sai de um lado só da parede e é oca
      if (s0 > o0 + 0.03 || s1 < o1 - 0.03 || o0 - s0 > 0.3 || s1 - o1 > 0.3 || z0 > h0 + 0.06 || z1 < h1 - 0.06 || h0 - z0 > 0.3 || z1 - h1 > 0.3) continue;
      if (sai < tr.t / 2 + 0.05 || sai > tr.t / 2 + 0.8 || (lado > 0 ? n0 : -n1) < -tr.t / 2 - 0.03) continue;
      const dentro = pts.filter((p) => { const s = S(p); return s > s0 + 0.004 && s < s1 - 0.004 && p[2] > z0 + 0.004 && p[2] < z1 - 0.004; }); let med = ifcEspessuraDoAnel(m, e);
      if (med == null) { if (dentro.length < 4) continue; const [d0, d1] = lim(dentro.map(S)), [k0, k1] = lim(dentro.map((p) => p[2])); if (d1 - d0 < 0.8 * (o1 - o0) || k1 - k0 < 0.7 * (h1 - h0)) continue; med = ((d0 - s0) + (s1 - d1) + (k0 - z0) + (z1 - k1)) / 4; }
      const fina = med < 0.05, esp = fina ? (typeof E3_MOLDURA_ESP === "number" ? E3_MOLDURA_ESP : 0.1) : Math.round(med * 1000) / 1000, sm = (s0 + s1) / 2, nm = lado * sai;
      ab.moldura = { esp, sai, c: [tr.a[0] + u[0] * sm - u[1] * nm, tr.a[1] + u[1] * sm + u[0] * nm, 0], ...(fina ? { espArquivo: Math.round(med * 1000) / 1000 } : {}) };
      out.push({ id: e.id, nome: nome.split(":").pop(), esp, ...(fina ? { espArquivo: ab.moldura.espArquivo } : {}), larg: o1 - o0, alt: h1 - h0, c: ab.moldura.c, z: (z0 + z1) / 2 }); break;
    }
  }
  return out;
}
// espessura do anel quando a peça é um perfil com furo (retângulo vazado) extrudado; null se não for
function ifcEspessuraDoAnel(m, prod) {
  const pds = m.get(prod.a[6]); let out = null; if (!pds) return null;
  const cx = (P) => { let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; for (const p of P) { a = Math.min(a, p[0]); b = Math.max(b, p[0]); c = Math.min(c, p[1]); d = Math.max(d, p[1]); } return [b - a, d - c]; };
  const ver = (v, prof) => { const g = m.get(v); if (!g || prof > 4 || out != null) return; if (g.t === "IFCMAPPEDITEM") { const mp = m.get(g.a[0]), r = mp && m.get(mp.a[1]); for (const x of (r && r.a[3]) || []) ver(x, prof + 1); return; }
    if (/^IFCBOOLEAN/.test(g.t)) { ver(g.a[1], prof + 1); return; } if (g.t !== "IFCEXTRUDEDAREASOLID") return; const pf = m.get(g.a[0]); if (!pf || pf.t !== "IFCARBITRARYPROFILEDEFWITHVOIDS") return;
    const F = ifcCurva(m, pf.a[2], 8), D = ifcCurva(m, (pf.a[3] || [])[0], 8); if (F.length < 3 || D.length < 3) return; const a = cx(F), b = cx(D), e = (a[0] - b[0] + a[1] - b[1]) / 4; if (e > 0.001 && b[0] > 0.6 * a[0] && b[1] > 0.5 * a[1]) out = e; };
  for (const rv of pds.a[2] || []) { const r = m.get(rv); if (r && String(r.a[1] || "").toLowerCase() === "body") for (const x of r.a[3] || []) ver(x, 0); }
  return out;
}
// Vãos sem porta nem janela tapados por uma parede solta do mesmo tamanho (até 3 cm):
// tira essas paredes da lista e devolve { ab, paredes: [ids], larg, z0, z1, c, idRevit }
function ifcReporDemolidas(aberturas, paredesIfc) {
  const out = [];
  for (const ab of aberturas) {
    if (ab.el || ab.solta || !ab.f.body) continue; const pts = ab.f.body.pts, tr = ab.w.trechos[0]; if (!tr || ab.w.curva) continue; const L = Math.hypot(tr.b[0] - tr.a[0], tr.b[1] - tr.a[1]); if (L < 0.1) continue;
    const u = [(tr.b[0] - tr.a[0]) / L, (tr.b[1] - tr.a[1]) / L], S = (p) => (p[0] - tr.a[0]) * u[0] + (p[1] - tr.a[1]) * u[1], N = (p) => -(p[0] - tr.a[0]) * u[1] + (p[1] - tr.a[1]) * u[0], ss = pts.map(S), zz = pts.map((p) => p[2]), s0 = Math.min(...ss), s1 = Math.max(...ss), z0 = Math.min(...zz), z1 = Math.max(...zz);
    if (s1 - s0 < 0.4 || z1 - z0 < 0.3) continue;
    const tapa = paredesIfc.filter((w) => { if (w === ab.w || w.pele || w.soPortao || w.curva || w.trechos.length !== 1) return false; const t = w.trechos[0], a = S(t.a), b = S(t.b); return Math.abs(Math.min(a, b) - s0) < 0.03 && Math.abs(Math.max(a, b) - s1) < 0.03 && Math.abs(N(t.a)) < tr.t / 2 + 0.05 && Math.abs(N(t.b)) < tr.t / 2 + 0.05 && Math.abs(w.z0 - z0) < 0.03 && Math.abs(w.z1 - z1) < 0.03; });
    if (!tapa.length) continue;
    for (const w of tapa) paredesIfc.splice(paredesIfc.indexOf(w), 1);
    const m = (s0 + s1) / 2, id = String((ab.op && ab.op.a && ab.op.a[7]) || ""); out.push({ ab, paredes: tapa.map((w) => w.id), larg: s1 - s0, z0, z1, c: [tr.a[0] + u[0] * m, tr.a[1] + u[1] * m, 0], idRevit: /^\d+$/.test(id) ? id : "" });
  }
  return out;
}
// material da porta pelo que o arquivo diz: vidro em quadro de metal é alumínio;
// folha lisa de madeira ou esmalte, sem vidro nem metal, é madeira; na dúvida, null
function ifcMaterialDaPorta(materiais) {
  const s = ifcSemAcento(materiais || ""), vidro = /vidro|glass/.test(s), metal = /alumin|metal|\bpvc\b|\baco\b|steel|ferro/.test(s), mad = /madeira|\bwood|\bmdf\b|esmalte|laca|laquead|carvalho|freijo/.test(s);
  return vidro && metal && !mad ? "aluminio" : mad && !vidro && !metal ? "madeira" : null;
}
// quantas folhas a porta ou janela tem: os panos em pé (vidro ou chapa) lado a lado
function ifcContarFolhas(m, el) {
  const f = el ? ifcForma(m, { a: el.a }) : null, S = [], abrir = (b) => { if (!b) return; if (b.varios) b.varios.forEach(abrir); else if (b.pts && b.pts.length >= 4) S.push(b.pts); }; abrir(f && f.body);
  if (!S.length) return null; const T = S.flat(), n = T.length, mx = T.reduce((t, p) => t + p[0], 0) / n, my = T.reduce((t, p) => t + p[1], 0) / n; let sxx = 0, syy = 0, sxy = 0; for (const p of T) { sxx += (p[0] - mx) ** 2; syy += (p[1] - my) ** 2; sxy += (p[0] - mx) * (p[1] - my); }
  const g = 0.5 * Math.atan2(2 * sxy, sxx - syy), u = [Math.cos(g), Math.sin(g)], cx = (P) => { let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity, e = Infinity, f = -Infinity; for (const p of P) { const s = (p[0] - mx) * u[0] + (p[1] - my) * u[1], v = -(p[0] - mx) * u[1] + (p[1] - my) * u[0]; a = Math.min(a, s); b = Math.max(b, s); c = Math.min(c, v); d = Math.max(d, v); e = Math.min(e, p[2]); f = Math.max(f, p[2]); } return { s0: a, s1: b, t: d - c, h: f - e }; };
  const tot = cx(T), panos = S.map(cx).filter((c) => c.t < 0.05 && c.s1 - c.s0 > 0.25 && c.s1 - c.s0 < 0.97 * (tot.s1 - tot.s0) && c.h > 0.55 * tot.h).map((c) => (c.s0 + c.s1) / 2).sort((a, b) => a - b), cen = []; for (const s of panos) if (!cen.length || s - cen[cen.length - 1] > 0.2) cen.push(s);
  return cen.length >= 2 && cen.length <= 8 ? cen.length : null;
}
// Folhas de esquadria soltas no arquivo → grupos (um por lado): { nome, ids, folhas,
// correr, a, b, t, z0, z1, larg, pts }. Folha = peça fina, em pé, com nome de
// esquadria ou vidro (ou painel de parede cortina), que não está numa porta ou janela que já veio.
const IFC_ESQ_SOLTA = /esquadria|caixilho|vidro|glass|glazing|panel|painel|folha|vitro|veneziana/, IFC_ESQ_NAO = /\bbox\b|espelho|mirror|mesa|armario|cristaleira|movel|estante|guarda.?corpo|corrimao|\btv\b|quadro|coifa|forno|cooktop|puxador|ferragem|soleira|pingadeira|guarnicao|ripad|\bmdf\b|forro|lumin|cobogo|piscina|porta.?retrato|tapete|adega|geladeira|refriger/;
function ifcEsquadriasSoltas(m, { E, tipoDe, aberturas, comPele }) {
  const folhas = [], usados = new Set();
  for (const e of m.porTipo("IFCBUILDINGELEMENTPROXY", "IFCPLATE")) {
    if (comPele.has(e.id)) continue; const tp = tipoDe.get(e.id), nome = ifcDecodificar(String(e.a[2] || "")).replace(/(:\d+)+$/, ""), nm = ifcSemAcento(`${nome} ${tp ? ifcDecodificar(String(tp.a[2] || "")) : ""}`);
    if (!IFC_ESQ_SOLTA.test(nm) || IFC_ESQ_NAO.test(nm)) continue;
    const f = ifcForma(m, e); if (!f.body || f.body.pts.length < 4) continue; const pts = f.body.pts, n = pts.length, mx = pts.reduce((t, p) => t + p[0], 0) / n, my = pts.reduce((t, p) => t + p[1], 0) / n;
    let sxx = 0, syy = 0, sxy = 0; for (const p of pts) { sxx += (p[0] - mx) ** 2; syy += (p[1] - my) ** 2; sxy += (p[0] - mx) * (p[1] - my); }
    const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy), u = [Math.cos(ang), Math.sin(ang)], ss = pts.map((p) => (p[0] - mx) * u[0] + (p[1] - my) * u[1]), vs = pts.map((p) => -(p[0] - mx) * u[1] + (p[1] - my) * u[0]), zs = pts.map((p) => p[2]);
    const z0 = Math.min(...zs), z1 = Math.max(...zs), s0 = Math.min(...ss), s1 = Math.max(...ss), v0 = Math.min(...vs), v1 = Math.max(...vs);
    if (v1 - v0 > 0.14 || s1 - s0 < 0.3 || z1 - z0 < 0.4) continue; const sm = (s0 + s1) / 2, vm = (v0 + v1) / 2, c = [mx + u[0] * sm - u[1] * vm, my + u[1] * sm + u[0] * vm];
    // já está numa porta ou janela do arquivo (o vidro e a folha das que têm família aninhada)
    if (aberturas.some((ab) => { if (!ab.el) return false; const P = ab.f.body.pts, tr = ab.w.trechos[0], L = Math.hypot(tr.b[0] - tr.a[0], tr.b[1] - tr.a[1]) || 1, w = [(tr.b[0] - tr.a[0]) / L, (tr.b[1] - tr.a[1]) / L], S = (p) => (p[0] - c[0]) * w[0] + (p[1] - c[1]) * w[1], N = (p) => -(p[0] - c[0]) * w[1] + (p[1] - c[1]) * w[0]; return Math.min(...P.map(S)) < 0.15 && Math.max(...P.map(S)) > -0.15 && Math.min(...P.map(N)) < 0.35 && Math.max(...P.map(N)) > -0.35 && Math.min(...P.map((p) => p[2])) < z1 && Math.max(...P.map((p) => p[2])) > z0; })) { usados.add(e.id); continue; }
    folhas.push({ id: e.id, nome, c, u, larg: s1 - s0, t: v1 - v0, z0, z1, pts });
  }
  // no eixo da folha g: onde a folha f começa, termina e quanto está afastada
  const rel = (g, f) => { const s = (f.c[0] - g.c[0]) * g.u[0] + (f.c[1] - g.c[1]) * g.u[1]; return { s0: s - f.larg / 2, s1: s + f.larg / 2, d: -(f.c[0] - g.c[0]) * g.u[1] + (f.c[1] - g.c[1]) * g.u[0], par: Math.abs(g.u[0] * f.u[1] - g.u[1] * f.u[0]) < 0.05, alt: Math.min(g.z1, f.z1) - Math.max(g.z0, f.z0) }; };
  // o vidro dentro do quadro da folha é a mesma folha
  folhas.sort((a, b) => b.larg * (b.z1 - b.z0) - a.larg * (a.z1 - a.z0)); const inteiras = [];
  for (const f of folhas) { const dono = inteiras.find((g) => { const r = rel(g, f); return r.par && Math.abs(r.d) < 0.06 && r.s0 > -g.larg / 2 - 0.03 && r.s1 < g.larg / 2 + 0.03 && r.alt > 0.9 * (f.z1 - f.z0); }); if (dono) { dono.junto.push(f.id); dono.pts = dono.pts.concat(f.pts); } else inteiras.push({ ...f, junto: [f.id] }); }
  const grupo = inteiras.map((_, i) => i), raiz = (i) => (grupo[i] === i ? i : (grupo[i] = raiz(grupo[i])));
  for (let i = 0; i < inteiras.length; i++) for (let j = i + 1; j < inteiras.length; j++) { const g = inteiras[i], f = inteiras[j], r = rel(g, f); if (r.par && Math.abs(r.d) < 0.2 && r.s0 < g.larg / 2 + 0.12 && r.s1 > -g.larg / 2 - 0.12 && r.alt > 0.7 * Math.min(g.z1 - g.z0, f.z1 - f.z0)) grupo[raiz(j)] = raiz(i); }
  const juntos = new Map(); inteiras.forEach((f, i) => { const r = raiz(i); juntos.set(r, [...(juntos.get(r) || []), f]); });
  const grupos = [];
  for (const l of juntos.values()) {
    const g = l[0], R = l.map((f) => ({ f, ...rel(g, f) })).sort((a, b) => a.s0 - b.s0), s0 = Math.min(...R.map((r) => r.s0)), s1 = Math.max(...R.map((r) => r.s1)), z0 = Math.min(...l.map((f) => f.z0)), z1 = Math.max(...l.map((f) => f.z1)); if (s1 - s0 < 0.5 || (s1 - s0) * (z1 - z0) < 0.5) continue;
    const d0 = Math.min(...R.map((r) => r.d - r.f.t / 2)), d1 = Math.max(...R.map((r) => r.d + r.f.t / 2)), dm = (d0 + d1) / 2, p = (s) => [g.c[0] + g.u[0] * s - g.u[1] * dm, g.c[1] + g.u[1] * s + g.u[0] * dm];
    // de correr: folhas vizinhas em trilhos diferentes, uma passando na frente da outra
    const correr = R.some((r, k) => k > 0 && R[k - 1].s1 - r.s0 > 0.01 && Math.abs(R[k - 1].d - r.d) > 0.015) || /correr|desliz|slid/.test(ifcSemAcento(g.nome));
    const partes = g.nome.split(":"), ids = l.flatMap((f) => f.junto); for (const i of ids) usados.add(i);
    grupos.push({ nome: partes[0] || "Esquadria", ids, folhas: l.length, correr, a: p(s0), b: p(s1), t: d1 - d0, z0, z1, larg: s1 - s0, pts: l.flatMap((f) => f.pts) });
  }
  // parede cortina sem geometria nenhuma (nem dela, nem de painel ligado a ela)
  const temFilho = new Set(); for (const r of m.porTipo("IFCRELAGGREGATES")) if (r.a[4] && r.a[4].r != null) temFilho.add(r.a[4].r);
  const vazias = m.porTipo("IFCCURTAINWALL").filter((c) => !ifcForma(m, c).body && !temFilho.has(c.id)).length;
  return { grupos, usados, vazias };
}
// ---------- cômodos sem nome no arquivo: reconhecidos pelo que têm dentro ----------
// Só peça que não deixa dúvida: torneira, espelho e armário solto não dizem que cômodo é.
const IFC_PISTAS = [
  ["bacia", /bacia sanit|vaso sanit|\bbacia\b|water closet|\btoilet\b|ducha higi/], ["banho", /chuveiro|\bducha\b|shower|\bbox (?!spring)|\bbanheira|bathtub/],
  ["churrasco", /churrasqueira|\bbbq\b|parrilla/], ["cama", /\bcama\b|\bbed\b|cabeceira/],
  ["fogao", /cooktop|\bfogao\b|\bforno\b|\bstove\b/], ["geladeira", /geladeira|refrigerador|refrigerator|lava.?lou[cs]a/],
  ["roupa", /lava e seca|lavadora|maquina.{0,4}lavar|washer|tanque (de )?roupa|tanque de lavar/],
  ["sofa", /\bsofa?\b|\bcouch\b/], ["jantar", /mesa de jantar|dining/], ["guarda", /guarda.?roupa|armario.*\d ?portas?|wardrobe/],
  ["escritorio", /escrivaninha|mesa de escritorio|cadeira executiva|office/], ["tv", /\btv\b/], ["academia", /esteira erg|\bhalter|estacao de musc|treadmill/],
];
function ifcPistas(m) {
  const out = [];
  for (const e of m.porTipo("IFCFLOWTERMINAL", "IFCSANITARYTERMINAL", "IFCFURNISHINGELEMENT", "IFCFURNITURE", "IFCBUILDINGELEMENTPROXY", "IFCELECTRICAPPLIANCE")) {
    const n = ifcSemAcento(ifcDecodificar(String(e.a[2] || ""))).replace(/(:\d+)+$/, "").replace(/_+/g, " "); if (/puxador|tapete|torneira|assento|suporte|quadro|decorativ/.test(n)) continue;
    const t = (IFC_PISTAS.find(([, re]) => re.test(n)) || [])[0]; if (!t) continue;
    // o meio da peça (o ponto de inserção costuma cair na face ou dentro da parede)
    let c = null; try { const f = ifcForma(m, e), Q = f.body && f.body.pts; if (Q && Q.length) c = [0, 1, 2].map((k) => { let a = Infinity, b = -Infinity; for (const q of Q) { if (q[k] < a) a = q[k]; if (q[k] > b) b = q[k]; } return (a + b) / 2; }); } catch (err) { c = null; }
    if (!c) { const M = m.placement(e.a[5]); c = M && ifcAplicar(M, [0, 0, 0]); }
    if (c && c.every(Number.isFinite)) out.push({ t, c }); if (out.length >= 600) break;
  }
  return out;
}
// { paredes, areas, pistas: [{ t, x, y }], abertos: [{ nome, pts }], detectar(paredes, ponto, separadores) }
// → [{ nome, ponto, pts, porPista: true }]. Cômodo fechado sem pista fica "Circulação" (se for passagem) ou "Ambiente".
function ifcNomearComodos({ paredes, areas, pistas, abertos, detectar }) {
  const dentro = (p, Q) => { let d = false; for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) { const a = Q[i], b = Q[j]; if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) d = !d; } return d; };
  const area = (Q) => Math.abs(Q.reduce((t, a, i) => { const b = Q[(i + 1) % Q.length]; return t + a.x * b.y - b.x * a.y; }, 0)) / 2;
  const naParede = (p, f = 0.02) => paredes.some((w) => { const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1, ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L, s = (p.x - w.a.x) * ux + (p.y - w.a.y) * uy; return s > -f && s < L + f && Math.abs(-(p.x - w.a.x) * uy + (p.y - w.a.y) * ux) < (w.t || 0.1) / 2 + f; });
  const C = [], fora = [], cobre = areas.filter((a) => (a.tipo === "laje" || a.tipo === "telhado") && a.pts && a.pts.length > 2);
  const achar = (p) => {
    const ja = C.find((c) => dentro(p, c.pts)); if (ja) return ja; if (naParede(p) || fora.some((Q) => dentro(p, Q))) return null;
    let d = null; try { d = detectar(paredes, p, []); } catch (e) { d = null; } if (!d || d.aberto || !d.pts || d.pts.length < 3) return null;
    const A = area(d.pts); if (A < 0.8) return null;
    // fechado pelos muros, a céu aberto: é o quintal, não cômodo
    let n = 0, k = 0; const xs = d.pts.map((q) => q.x), ys = d.pts.map((q) => q.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) { const q = { x: x0 + (x1 - x0) * (i + 0.5) / 12, y: y0 + (y1 - y0) * (j + 0.5) / 12 }; if (dentro(q, d.pts)) { n++; if (cobre.some((a) => dentro(q, a.pts))) k++; } }
    if (cobre.length && n && k < 0.5 * n) { fora.push(d.pts); return null; }
    const c = { pts: d.pts, A, ponto: { x: p.x, y: p.y }, tem: {}, portas: 0, liga: new Set() }; C.push(c); return c;
  };
  for (const q of pistas) { let c = achar(q);
    // a coifa ou a boca da churrasqueira fica no nicho dela: vale para o cômodo ao lado
    if (!c && q.t === "churrasco") for (const k of [0.5, 0.9, 1.3]) { for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const e = achar({ x: q.x + a * k, y: q.y + b * k }); if (e && (!c || e.A > c.A)) c = e; } if (c) break; }
    if (c) c.tem[q.t] = (c.tem[q.t] || 0) + 1; }
  // o que sobrou debaixo da cobertura, sem peça nenhuma dentro
  let abertas = 0; const passo = 0.7;
  for (const a of cobre) { const xs = a.pts.map((q) => q.x), ys = a.pts.map((q) => q.y); for (let x = Math.min(...xs) + 0.35; x < Math.max(...xs); x += passo) for (let y = Math.min(...ys) + 0.35; y < Math.max(...ys); y += passo) { const q = { x, y }; if (abertas > 40 || !dentro(q, a.pts) || naParede(q, 0.05)) continue; const n = C.length; if (!achar(q) && C.length === n && !fora.some((Q) => dentro(q, Q))) abertas++; } }
  if (!C.length && !(abertos || []).length) return [];
  // que cômodo cada porta (ou vão de passar) liga
  for (const w of paredes) { const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1, ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L; for (const o of w.ab || []) {
    if (!/^porta/.test(o.tipo) && !(o.tipo === "vao" && (o.peit || 0) < 0.1 && o.alt > 1.9)) continue; const k = (w.t || 0.1) / 2 + 0.2, [a, b] = [1, -1].map((s) => { const p = { x: w.a.x + ux * o.x - uy * k * s, y: w.a.y + uy * o.x + ux * k * s }; return C.find((c) => dentro(p, c.pts)); });
    if (a === b) continue; for (const c of [a, b]) if (c) { c.portas++; if (!a || !b) c.sai = true; } if (a && b) { a.liga.add(b); b.liga.add(a); } } }
  const lados = (c) => { let P = 0; c.pts.forEach((a, i) => { const b = c.pts[(i + 1) % c.pts.length]; P += Math.hypot(b.x - a.x, b.y - a.y); }); const s = P / 2, d = Math.sqrt(Math.max(0, s * s - 4 * c.A)); return [(s + d) / 2, (s - d) / 2]; };
  for (const c of C) { const t = c.tem, coz = t.fogao || t.geladeira;
    c.k = t.churrasco ? "gourmet" : t.cama ? "quarto" : t.bacia ? (t.banho ? "banho" : "lavabo") : coz ? "cozinha" : t.roupa ? "servico" : t.sofa ? "sala" : t.jantar ? "jantar" : t.guarda ? "closet" : t.banho ? "banho" : t.academia ? "academia" : t.escritorio ? "escritorio" : t.tv ? "tv" : ""; }
  // vaso sanitário num cômodo que só abre para o quarto: é o banheiro dele, mesmo sem achar o chuveiro
  for (const c of C) if (c.k === "lavabo" && c.liga.size === 1 && !c.sai && [...c.liga].some((x) => x.k === "quarto")) c.k = "banho";
  // banheiro que só abre para o quarto (direto ou pelo closet) faz dele uma suíte
  for (const c of C) if (c.k === "banho" && c.liga.size === 1 && !c.sai) { const v = [...c.liga][0]; if (!v) continue;
    const q = v.k === "quarto" ? v : (v.k === "closet" || (!v.k && v.A < 15)) && v.liga.size === 2 && !v.sai ? [...v.liga].find((x) => x.k === "quarto") : null; if (!q) continue; q.suite = true; c.daSuite = true; if (v !== q) { v.k = "closet"; v.daSuite = true; q.closet = true; } }
  for (const c of C) if (c.k === "closet" && !c.daSuite) { const q = [...c.liga].find((x) => x.k === "quarto"); if (c.liga.size === 1 && !c.sai && q && q.suite) { c.daSuite = true; q.closet = true; } else if (c.A > 20 || !q) c.k = ""; }
  const suites = C.filter((c) => c.suite), master = suites.length > 1 ? suites.filter((c) => c.closet).sort((a, b) => b.A - a.A)[0] : null;
  for (const c of C) { const w = lados(c)[1], t = c.tem;
    c.nome = c.k === "quarto" ? (c === master ? "Suíte Master" : c.suite ? "Suíte" : "Quarto") : c.k === "banho" ? (c.daSuite ? "WC Suíte" : "Banheiro") : c.k === "lavabo" ? "Lavabo" : c.k === "gourmet" ? "Área gourmet"
      : c.k === "cozinha" ? (t.sofa ? "Sala e cozinha" : t.jantar ? "Cozinha e jantar" : "Cozinha") : c.k === "servico" ? "Lavanderia" : c.k === "sala" ? "Sala" : c.k === "jantar" ? "Sala de jantar" : c.k === "tv" ? "Sala de TV"
      : c.k === "closet" ? (c.daSuite ? "Closet Suíte" : "Closet") : c.k === "academia" ? "Academia" : c.k === "escritorio" ? "Escritório" : !c.liga.size && c.portas && w < 1.2 ? "Depósito" : c.portas === 1 && c.A < 6 && [...c.liga].some((x) => x.k === "cozinha" || x.k === "servico") ? "Despensa" : c.portas >= 2 && w < 1.8 ? "Circulação" : "Ambiente"; }
  if (master) for (const c of C) if (c.daSuite && (c.liga.has(master) || [...c.liga].some((x) => x.k === "closet" && x.liga.has(master)))) c.nome += " Master";
  const out = C.map((c) => ({ nome: c.nome, ponto: c.ponto, pts: c.pts, porPista: true }));
  // garagem e varanda do quadro de áreas: abertas, então o contorno do quadro fecha o lado sem parede
  for (const g of abertos || []) { const sep = g.pts.map((a, i) => ({ a, b: g.pts[(i + 1) % g.pts.length] })), xs = g.pts.map((q) => q.x), ys = g.pts.map((q) => q.y); let mel = null, n = 0;
    for (const fx of [0.5, 0.3, 0.7]) for (const fy of [0.5, 0.3, 0.7]) { const p = { x: Math.min(...xs) + (Math.max(...xs) - Math.min(...xs)) * fx, y: Math.min(...ys) + (Math.max(...ys) - Math.min(...ys)) * fy }; if (n > 3 || !dentro(p, g.pts) || naParede(p, 0.05) || out.some((c) => dentro(p, c.pts)) || (mel && dentro(p, mel.pts))) continue; n++;
      let d = null; try { d = detectar(paredes, p, sep); } catch (e) { d = null; } if (d && !d.aberto && d.pts && d.pts.length > 2 && (!mel || area(d.pts) > area(mel.pts))) mel = { pts: d.pts, ponto: p }; }
    if (!mel || area(mel.pts) <= 4) continue;
    const livre = (p) => !naParede(p, 0.02), seps = sep.filter(({ a, b }) => Math.hypot(b.x - a.x, b.y - a.y) > 0.05 && Array.from({ length: 21 }, (_, k) => k / 20).some((k) => livre({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }))).map(({ a, b }) => [a, b]);
    out.push({ nome: g.nome, ...mel, porPista: true, seps }); }
  return out;
}
// Plantas do paisagismo (RPC do Revit, blocos de vegetação): o nome e onde cada uma está.
function ifcPlantas(m) {
  const out = [];
  for (const e of m.porTipo("IFCBUILDINGELEMENTPROXY", "IFCFURNISHINGELEMENT", "IFCGEOGRAPHICELEMENT")) {
    const nome = ifcDecodificar(String(e.a[2] || "")).replace(/(:\d+)+$/, "").trim(), n = ifcSemAcento(nome);
    if (!/\brpc\b|_rpc|palmeira|\bcoco (da|anao)|coqueiro|arvore|arbusto|\bplanta (?!baixa)|vegeta|\bipe\b|buxinho|alpinia|moreia|agave|filodendro|monstera|strelitzia|clusia|helicon/.test(n) || /manequim|pessoa|people|homem|mulher|carro|\bcar\b|veiculo|vaso|cachepot|quadro/.test(n)) continue;
    const M = m.placement(e.a[5]); if (!M) continue; const c = ifcAplicar(M, [0, 0, 0]); if (!c.every(Number.isFinite)) continue;
    out.push({ nome: nome.split(":").slice(0, 2).join(":").slice(0, 80), c }); if (out.length >= 400) break;
  }
  return out;
}
// A tinta das paredes de fora: o acabamento (1ª ou última camada) que mais aparece nas
// paredes, sem as internas, com a cor que o arquivo dá a ele → { nome, cor: "#rrggbb" }.
function ifcPinturaDeFora(m, paredes, materiaisDe) {
  const conta = new Map();
  for (const w of paredes || []) { const n = ifcSemAcento(ifcDecodificar(w.nome || "")); if (/intern[ao]?_intern|int_int|piscina|revest|drywall|gesso/.test(n)) continue; const l = (materiaisDe(w.id) || "").split(" | "); if (l[0] && /tinta|pintura|acrilic/.test(ifcSemAcento(l[0]))) conta.set(l[0], (conta.get(l[0]) || 0) + 1); }
  const nome = [...conta.entries()].sort((a, b) => b[1] - a[1]).map((x) => x[0])[0]; if (!nome) return null;
  const st = m.porTipo("IFCSURFACESTYLE").find((x) => ifcDecodificar(String(x.a[0] || "")).trim() === nome); if (!st) return { nome: nome.slice(0, 90) };
  for (const x of st.a[2] || []) { const q = m.get(x), c = q && /^IFCSURFACESTYLE(RENDERING|SHADING)$/.test(q.t) && m.get(q.a[0]); if (c && c.t === "IFCCOLOURRGB") { const h = (v) => Math.round(Math.min(1, Math.max(0, +v || 0)) * 255).toString(16).padStart(2, "0"); return { nome: nome.slice(0, 90), cor: "#" + h(c.a[1]) + h(c.a[2]) + h(c.a[3]) }; } }
  return { nome: nome.slice(0, 90) };
}
// O que existe no arquivo e o desenho não usa, por tipo: { nome, classe, n, larg, alt, prof, z0, materiais?, obra? }.
// "obra": tem cara de construção (e não de móvel, planta ou aparelho). A lista vai para a IA na conferência.
const IFC_FORA_OBRA = /cobogo|\bviga\b|\bpilar\b|\brufo|calha|guarda.?corpo|corrimao|railing|brise|pergol|marquise|claraboia|skylight|esquadria|caixilho|chamine|platibanda|toldo|escada|rampa|elevador|\bmuro/, IFC_FORA_NAO = /rpc|vegeta|arvore|palmeira|propriedade|topogr|toposol|terreno|\blote\b|espelhos? |modulos? |tomada|interruptor|soleira|pingadeira|guarnicao|ferragem|puxador|borda do muro|entorno|\bguia\b/;
function ifcPecasDeFora(m, { usados, tipoDe, materiaisDe, z00 }) {
  const por = new Map();
  for (const e of m.porTipo("IFCBUILDINGELEMENTPROXY", "IFCPLATE", "IFCRAILING", "IFCSTAIR", "IFCRAMP", "IFCFLOWSEGMENT", "IFCSHADINGDEVICE", "IFCFURNISHINGELEMENT")) {
    if (usados.has(e.id)) continue; const nome = ifcDecodificar(String(e.a[2] || "")).replace(/(:\d+)+$/, "").trim(), nm = ifcSemAcento(nome); if (!nome || IFC_FORA_NAO.test(nm) || (e.t === "IFCFURNISHINGELEMENT" && !IFC_FORA_OBRA.test(nm))) continue;
    if (e.t === "IFCFLOWSEGMENT" && !/calha|gutter/.test(nm)) continue; if (e.t === "IFCSTAIR") continue; // tem aviso próprio
    const g = por.get(nome) || { nome: nome.split(":").filter((x, k, l) => l.indexOf(x) === k).join(" · "), classe: e.t, n: 0, ids: [], obra: IFC_FORA_OBRA.test(nm) || e.t === "IFCRAILING" || e.t === "IFCSHADINGDEVICE" || e.t === "IFCRAMP" }; g.n++; if (g.ids.length < 1) g.ids.push(e); por.set(nome, g);
  }
  const L = [...por.values()].sort((a, b) => b.obra - a.obra || b.n - a.n).slice(0, 120), r2 = (v) => Math.round(v * 100) / 100;
  return L.map(({ ids, ...g }) => { let med = {}; try { const f = ifcForma(m, ids[0]), P = f.body && f.body.pts; if (P && P.length) { const c = [0, 1, 2].map((k) => { let a = Infinity, b = -Infinity; for (const p of P) { a = Math.min(a, p[k]); b = Math.max(b, p[k]); } return [a, b]; }), dx = c[0][1] - c[0][0], dy = c[1][1] - c[1][0]; med = { larg: r2(Math.max(dx, dy)), prof: r2(Math.min(dx, dy)), alt: r2(c[2][1] - c[2][0]), z0: r2(c[2][0] - z00) }; } } catch (e) { med = {}; } const mt = materiaisDe(ids[0].id); return { ...g, ...med, ...(mt ? { materiais: mt } : {}) }; });
}
// O lote: a divisa ("Propriedade" do Revit, em linhas) e a superfície do sólido
// topográfico (ou do IfcSite), sem o entorno e sem o buraco da piscina.
function ifcLoteDoArquivo(m, { superficieDe, furosDaLaje, paredes }) {
  let pts = null; const faces = [], tops = [];
  for (const e of m.porTipo("IFCBUILDINGELEMENTPROXY", "IFCGEOGRAPHICELEMENT", "IFCSITE")) {
    const nm = ifcSemAcento(ifcDecodificar(String(e.a[2] || ""))); if (IFC_ENTORNO.test(nm)) continue;
    if (/^propriedade|^property line|divisa/.test(nm)) {
      const M = m.placement(e.a[5]), pds = m.get(e.a[6]); if (!pds) continue; const ls = [];
      for (const rv of pds.a[2] || []) { const rep = m.get(rv); for (const it of (rep && rep.a[3]) || []) { const g = m.get(it); if (!g) continue; for (const c of /CURVESET|GEOMETRICSET/.test(g.t) ? g.a[0] || [] : [it]) { const l = ifcCurva(m, c, 8); if (l.length >= 2) ls.push(l.map((p) => { const q = ifcAplicar(M, [p[0], p[1], 0]); return [q[0], q[1]]; })); } } }
      const P = ifcFecharLinhas(ls); if (P && (!pts || ifcAreaPoli(P) > ifcAreaPoli(pts))) pts = P;
      continue;
    }
    if (e.t !== "IFCSITE" && !IFC_LOTE.test(nm)) continue;
    const sup = superficieDe(e); if (!sup) continue; tops.push(sup);
    let fs = sup.faces.filter((f) => !f.furos.length).map((f) => f.pts);
    for (const h of furosDaLaje.get(e.id) || []) fs = fs.flatMap((f) => ifcFaceMenos(f, ifcCascaConvexa(h)));
    faces.push(...fs);
  }
  if (!pts) { const c = tops.flatMap((s) => s.contornos || []).sort((a, b) => ifcAreaPoli(b.pts) - ifcAreaPoli(a.pts))[0]; if (c) pts = c.pts.map((p) => [p[0], p[1]]); }
  if (!pts || ifcAreaPoli(pts) < 30) return null;
  // confere: o lote tem de conter a obra (metade ou mais das paredes)
  let n = 0, d = 0; for (const w of paredes || []) for (const tr of w.trechos) { n++; if (ifcDentro([(tr.a[0] + tr.b[0]) / 2, (tr.a[1] + tr.b[1]) / 2], pts)) d++; }
  return n && d / n >= 0.5 ? { pts, faces: faces.length <= 3000 ? faces : [] } : null;
}
// inclinação (m/m) do plano que passa pelos pontos (mínimos quadrados)
function ifcInclinacao(pts) {
  const n = (pts || []).length; if (n < 3) return 0;
  let sx = 0, sy = 0, sz = 0; for (const p of pts) { sx += p[0]; sy += p[1]; sz += p[2]; }
  const mx = sx / n, my = sy / n, mz = sz / n; let cxx = 0, cyy = 0, cxy = 0, cxz = 0, cyz = 0;
  for (const p of pts) { const x = p[0] - mx, y = p[1] - my, z = p[2] - mz; cxx += x * x; cyy += y * y; cxy += x * y; cxz += x * z; cyz += y * z; }
  const det = cxx * cyy - cxy * cxy; if (!det) return 0;
  return Math.hypot((cxz * cyy - cyz * cxy) / det, (cyz * cxx - cxz * cxy) / det);
}
// Telha pelo que o arquivo diz (nome, tipo e material); sem isso, pela
// inclinação: cerâmica e concreto pedem 30% ou mais, fibrocimento uns 15%,
// metálica de 5 a 10%. "por" diz de onde veio, para conferir.
function ifcTipoTelha(txt, pct) {
  const s = String(txt || "").toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const r = (telha) => ({ telha, por: "nome" });
  if (/vidro|glass|claraboia|clarabóia|skylight/.test(s)) return r("Cobertura de Vidro");
  if (/termo|sanduich|sandwich|isotelha|isolante|\bpir\b|\beps\b|poliuretano/.test(s)) return r("Telha Metálica Termoacústica");
  if (/metal|galvaliz|galvaniz|zinco|trapez|zipad|\baco\b/.test(s)) return r("Telha Metálica Simples");
  if (/fibro|eternit|cimento amianto/.test(s)) return r(/8 ?mm/.test(s) ? "Telha Fibrocimento 8mm" : "Telha Fibrocimento 6mm");
  if (/concreto/.test(s) && /telha/.test(s)) return r(/plana/.test(s) ? "Telha Plana Concreto" : "Telha Americana Concreto");
  if (/americana/.test(s)) return r("Telha Barro Americana");
  if (/ceram|barro|portugues|romana|colonial|francesa|italiana/.test(s)) return r("Telha Barro Portuguesa");
  const p = +pct || 0;
  return { telha: p < 12 ? "Telha Metálica Simples" : p < 25 ? "Telha Fibrocimento 6mm" : "Telha Barro Portuguesa", por: "inclinação" };
}
// Portão: tipo pela operação/nome (basculante, de correr, de abrir); sem
// nada que diga, pela largura (até 1,30 m é de abrir — de pedestre; garagem,
// basculante; acima disso, de correr)
function ifcTipoPortao(txt, larg) {
  const s = String(txt || "").toLocaleUpperCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (/GRADE FIXA|GRADIL|GRADE\b/.test(s) && !/PORTAO|GATE/.test(s)) return "grade_fixa";
  if (/BASCUL|OVERHEAD|TILT|UP.?AND.?OVER|SECCIONA|SECTIONAL|ENROL|ROLL|ROLLING/.test(s)) return "portao_basculante";
  if (/CORRER|DESLIZ|SLID|CORREDI/.test(s)) return "portao_correr";
  if (/ABRIR|GIRO|PIVO|SWING|DOUBLE_DOOR|SINGLE_SWING|DOUBLE_SWING|FOLHAS?/.test(s)) return "portao_giro";
  return (+larg || 0) <= 1.3 ? "portao_giro" : /GARAG/.test(s) ? "portao_basculante" : "portao_correr";
}
// modelo do portão: fechado (chapa, lambril) ou de barras (grade, metalon)
function ifcModeloPortao(txt) {
  const s = String(txt || "").toLocaleUpperCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return /CHAPA|LAMBRI|PRANCHA|RIPAD|TABUA|FECHAD|CEGO|MACIC|PAINEL|PANEL|SOLID/.test(s) && !/BARRA|GRADE|VAZAD|TUBO/.test(s) ? "fechado" : "barras";
}
// material do portão pelo nome/material do arquivo: alumínio, madeira ou aço (padrão)
function ifcMaterialPortao(txt) {
  const s = String(txt || "").toLocaleUpperCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return /ALUMIN/.test(s) ? "aluminio" : /MADEIR|\bIPE\b|ANGELIM|CUMARU|JATOBA|\bWOOD|TIMBER/.test(s) ? "madeira" : "aco";
}
function ifcAreaPoli(poli) { let A = 0; for (let i = 0; i < (poli || []).length; i++) { const p = poli[i], q = poli[(i + 1) % poli.length]; A += p[0] * q[1] - q[0] * p[1]; } return Math.abs(A) / 2; }
// Quantidades do arquivo inteiro (m², un), com o que tpLerIfc já montou.
// Paredes: comprimento × altura menos os vãos (porta, janela) delas;
// drywall pelo nome do material ou do tipo; muro = parede abaixo de 1,80 m.
// Pisos: lajes de piso (FLOOR e BASESLAB); cobertura: lajes de telhado (projeção).
// Forro, piso de acabamento e revestimento: IfcCovering (CEILING, FLOORING, CLADDING).
// Tipologia: pavimentos com 3 ou mais paredes inteiras (≥ 1,80 m), sem os de
// cobertura, telhado, platibanda, caixa d'água e ático.
const IFC_DRYWALL = /drywall|gesso acartonado|acartonad|plasterboard|gypsum|steel ?frame|placa de gesso/i;
const IFC_NAO_PAVIMENTO = /cobert|telhad|platib|caixa|reservat|atico|ático|forro|roof/i;
function ifcQuantidadesDoModelo({ m, E, storeys, paredesIfc, aberturas, lajes, espacos, telhadosM2, tipoDe }) {
  const r2 = (x) => Math.round((Number(x) || 0) * 100) / 100;
  const sem = (s) => String(s || "").toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  // nome dos materiais de cada elemento (IfcMaterial, camadas, lista)
  const matNome = new Map();
  const nomesDe = (e, out, prof) => {
    if (!e || prof > 4) return;
    if (e.t === "IFCMATERIAL") out.push(String(e.a[0] || ""));
    else if (e.t === "IFCMATERIALLAYERSETUSAGE") nomesDe(m.get(e.a[0]), out, prof + 1);
    else if (e.t === "IFCMATERIALLAYERSET") { (e.a[0] || []).forEach((l) => nomesDe(m.get(l), out, prof + 1)); if (e.a[1]) out.push(String(e.a[1])); }
    else if (e.t === "IFCMATERIALLAYER") nomesDe(m.get(e.a[0]), out, prof + 1);
    else if (e.t === "IFCMATERIALLIST") (e.a[0] || []).forEach((x) => nomesDe(m.get(x), out, prof + 1));
  };
  for (const r of m.porTipo("IFCRELASSOCIATESMATERIAL")) {
    const nomes = []; nomesDe(m.get(r.a[5]), nomes, 0); if (!nomes.length) continue;
    for (const x of r.a[4] || []) if (x && x.r != null) matNome.set(x.r, ((matNome.get(x.r) || "") + " " + nomes.join(" ")).trim());
  }
  // vãos de cada parede: medida da porta/janela ou da abertura
  const vaosDe = new Map();
  for (const ab of aberturas) {
    let larg = 0, alt = 0;
    if (ab.el && ab.el.a[8] != null && ab.el.a[9] != null) { alt = (ab.el.a[8] || 0) * m.esc; larg = (ab.el.a[9] || 0) * m.esc; }
    if (!(larg > 0 && alt > 0) && ab.f && ab.f.body) {
      const tr = ab.w.trechos[0], L = Math.hypot(tr.b[0] - tr.a[0], tr.b[1] - tr.a[1]) || 1, u = [(tr.b[0] - tr.a[0]) / L, (tr.b[1] - tr.a[1]) / L];
      const ss = ab.f.body.pts.map((p) => p[0] * u[0] + p[1] * u[1]), zs = ab.f.body.pts.map((p) => p[2]);
      larg = Math.max(...ss) - Math.min(...ss); alt = Math.max(...zs) - Math.min(...zs);
    }
    if (larg > 0 && alt > 0) vaosDe.set(ab.w.id, (vaosDe.get(ab.w.id) || 0) + larg * alt);
  }
  for (const w of paredesIfc) for (const [s0, s1, a, b] of w.recortes || []) vaosDe.set(w.id, (vaosDe.get(w.id) || 0) + (s1 - s0) * (b - a));
  // as fases do Revit, elemento a elemento (conjunto "Fases": Fase criada / Fase demolida)
  const fase = ifcFasesDoRevit(m);
  // paredes, esquadrias, pisos e acabamentos dos elementos que "inclui" aceita
  const medir = (inclui) => {
    const q = { paredes: 0, paredesM: 0, paredesBrutoM2: 0, paredesM2: 0, drywallM2: 0, murosM2: 0, muros: 0,
      portas: 0, janelas: 0, portoes: 0, pisosM2: 0, forroM2: 0, pisoAcabamentoM2: 0, revestimentoM2: 0 };
    for (const w of paredesIfc) {
      if (w.pele || !inclui(w.id)) continue;
      const L = w.trechos.reduce((t, tr) => t + Math.hypot(tr.b[0] - tr.a[0], tr.b[1] - tr.a[1]), 0), h = Math.max(0, w.z1 - w.z0);
      if (!(L > 0.05 && h > 0.05)) continue;
      const bruta = L * h, liquida = Math.max(0, bruta - (vaosDe.get(w.id) || 0));
      q.paredes++; q.paredesM += L; q.paredesBrutoM2 += bruta;
      if (w.revest || w.painel) { q.paredes--; q.paredesM -= L; q.paredesBrutoM2 -= bruta; q.revestimentoM2 += liquida; }
      else if (IFC_DRYWALL.test((matNome.get(w.id) || "") + " " + w.nome)) q.drywallM2 += liquida;
      else { q.paredesM2 += liquida; if (h < 1.8) { q.murosM2 += liquida; q.muros++; } }
    }
    for (const el of m.porTipo("IFCDOOR", "IFCWINDOW")) {
      if (!inclui(el.id)) continue;
      const W = (el.a[9] || 0) * m.esc, nome = sem(String(el.a[2] || "") + " " + String(el.a[4] || "") + " " + String((tipoDe.get(el.id) || { a: [] }).a[2] || ""));
      if (el.t === "IFCWINDOW") q.janelas++;
      else if (W >= 2.0 || /portao|garag|basculant|gate/.test(nome)) q.portoes++;
      else q.portas++;
    }
    for (const lj of lajes) if (inclui(lj.id)) q.pisosM2 += ifcAreaPoli(lj.pts);
    for (const cv of m.porTipo("IFCCOVERING")) {
      if (!inclui(cv.id)) continue;
      const f = ifcForma(m, cv); if (!f.body) continue;
      const tp = tipoDe.get(cv.id), pre = String((cv.a[8] && cv.a[8].e) || (tp && tp.a[9] && tp.a[9].e) || "").toUpperCase();
      const pts = f.body.pts, zs = pts.map((p) => p[2]), h = Math.max(...zs) - Math.min(...zs);
      if (pre === "CLADDING") {
        // revestimento de parede: comprimento em planta (direção principal) × altura
        const n = pts.length, mx = pts.reduce((t, p) => t + p[0], 0) / n, my = pts.reduce((t, p) => t + p[1], 0) / n;
        let sxx = 0, syy = 0, sxy = 0; for (const p of pts) { sxx += (p[0] - mx) ** 2; syy += (p[1] - my) ** 2; sxy += (p[0] - mx) * (p[1] - my); }
        const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy), ss = pts.map((p) => (p[0] - mx) * Math.cos(ang) + (p[1] - my) * Math.sin(ang));
        q.revestimentoM2 += (Math.max(...ss) - Math.min(...ss)) * h;
      } else {
        const A = f.body.base && f.body.base.length >= 3 ? ifcAreaPoli(f.body.base) : ifcAreaPoli(ifcCascaConvexa(pts));
        if (pre === "CEILING") q.forroM2 += A; else if (pre === "FLOORING") q.pisoAcabamentoM2 += A;
      }
    }
    for (const k of Object.keys(q)) if (/M2?$/.test(k)) q[k] = r2(q[k]);
    return q;
  };
  const q = { ...medir(() => true), coberturaM2: telhadosM2 || 0, ambientes: 0, ambientesM2: 0, banheiros: 0, espacos: [], pavimentosHab: 0, tipologia: "" };
  // com as fases do Revit no arquivo: o que cada fase criou e o que será demolido.
  // O Revit não exporta o que é demolido na fase da vista — mas o arquivo da
  // fase anterior (Existente) traz esses elementos marcados com "Fase demolida".
  if (fase.criada.size || fase.demolida.size) {
    const conta = (mp) => { const c = {}; for (const v of mp.values()) c[v] = (c[v] || 0) + 1; return c; };
    const criadas = conta(fase.criada);
    q.fasesRevit = { criadas, demolidas: conta(fase.demolida),
      demolidos: medir((id) => fase.demolida.has(id)),
      porFaseCriada: Object.fromEntries(Object.keys(criadas).map((n) => [n, medir((id) => fase.criada.get(id) === n)])) };
  }
  for (const e of espacos) {
    const A = e.cont ? ifcAreaPoli(e.cont) : 0; if (A > 1500) continue; // o terreno exportado como espaço
    q.ambientes++; q.ambientesM2 += A;
    if (/^(wc|banheiro|bwc|lavabo)/.test(sem(e.nome).trim())) q.banheiros++;
    q.espacos.push({ nome: e.nome, area: r2(A), pavimento: e.st ? e.st.nome : "" });
  }
  const habitaveis = storeys.filter((s) => !IFC_NAO_PAVIMENTO.test(sem(s.nome)) && paredesIfc.filter((w) => w.st === s && !w.pele && w.z1 - w.z0 >= 1.8).length >= 3);
  // níveis do Revit a menos de 2 m um do outro (rua, calçada, térreo) são o mesmo pavimento
  let niveis = 0, ultimo = -Infinity;
  for (const s of habitaveis.slice().sort((a, b) => a.z - b.z)) if (s.z - ultimo >= 2.0) { niveis++; ultimo = s.z; }
  q.pavimentosHab = niveis;
  q.tipologia = niveis >= 2 ? "Sobrado" : niveis === 1 ? "Térrea" : "";
  for (const k of ["coberturaM2", "ambientesM2"]) q[k] = r2(q[k]);
  return q;
}
// Fase criada / Fase demolida de cada elemento (propriedades do Revit,
// "Exportar conjuntos de propriedades do Revit"): Map id → nome da fase
function ifcFasesDoRevit(m) {
  const criada = new Map(), demolida = new Map(), simples = new Map(); // simples: "Fase" (ambientes do Revit)
  const sem = (x) => String(x || "").toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  const valor = (v) => ifcDecodificar(String(v && v.v != null ? v.v : typeof v === "string" ? v : "")).trim();
  const psFase = new Map();
  for (const ps of m.porTipo("IFCPROPERTYSET")) {
    let c = "", d = "", s = "";
    for (const r of ps.a[4] || []) {
      const pv = m.get(r); if (!pv || pv.t !== "IFCPROPERTYSINGLEVALUE") continue;
      const n = sem(ifcDecodificar(String(pv.a[0] || "")));
      if (n === "fase criada" || n === "phase created") c = valor(pv.a[2]);
      else if (n === "fase demolida" || n === "phase demolished") d = valor(pv.a[2]);
      else if (n === "fase" || n === "phase") s = valor(pv.a[2]);
    }
    if (c || d || s) psFase.set(ps.id, { c, d, s });
  }
  if (!psFase.size) return { criada, demolida, simples };
  for (const r of m.porTipo("IFCRELDEFINESBYPROPERTIES")) {
    const f = psFase.get(r.a[5] && r.a[5].r); if (!f) continue;
    for (const x of r.a[4] || []) if (x && x.r != null) { if (f.c) criada.set(x.r, f.c); if (f.d && !/^(nenhum|none)$/i.test(f.d)) demolida.set(x.r, f.d); if (f.s) simples.set(x.r, f.s); }
  }
  return { criada, demolida, simples };
}
// trechos em que as bordas de dois ambientes coincidem e não há parede: separador
function ifcSeparadores(espacos, paredes) {
  const r3 = (v) => Math.round(v * 1000) / 1000, segs = [];
  const bordas = espacos.filter((e) => e.pts && e.pts.length >= 3).map((e) => e.pts.map((p, i) => [p, e.pts[(i + 1) % e.pts.length]]));
  for (let i = 0; i < bordas.length; i++) for (let j = i + 1; j < bordas.length; j++) for (const [a, b] of bordas[i]) for (const [c, d] of bordas[j]) {
    const L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 0.3) continue; const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L;
    const dc = Math.abs((c.x - a.x) * -uy + (c.y - a.y) * ux), dd = Math.abs((d.x - a.x) * -uy + (d.y - a.y) * ux); if (dc > 0.06 || dd > 0.06) continue;
    const sc = (c.x - a.x) * ux + (c.y - a.y) * uy, sd = (d.x - a.x) * ux + (d.y - a.y) * uy, s0 = Math.max(0, Math.min(sc, sd)), s1 = Math.min(L, Math.max(sc, sd)); if (s1 - s0 < 0.3) continue;
    // tira o que já tem parede (paralela, com o eixo a até meia espessura + 10 cm)
    let livres = [[s0, s1]];
    for (const w of paredes) {
      const Lw = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y); if (Lw < 0.05) continue; const wx = (w.b.x - w.a.x) / Lw, wy = (w.b.y - w.a.y) / Lw; if (Math.abs(wx * uy - wy * ux) > 0.05) continue;
      if (Math.abs((w.a.x - a.x) * -uy + (w.a.y - a.y) * ux) > (w.t || 0.14) / 2 + 0.1) continue;
      const p0 = (w.a.x - a.x) * ux + (w.a.y - a.y) * uy, p1 = (w.b.x - a.x) * ux + (w.b.y - a.y) * uy, w0 = Math.min(p0, p1), w1 = Math.max(p0, p1);
      livres = livres.flatMap(([x0, x1]) => (w1 <= x0 || w0 >= x1 ? [[x0, x1]] : [[x0, w0], [w1, x1]].filter(([y0, y1]) => y1 - y0 > 0.3)));
    }
    for (const [x0, x1] of livres) segs.push([{ x: r3(a.x + ux * x0), y: r3(a.y + uy * x0) }, { x: r3(a.x + ux * x1), y: r3(a.y + uy * x1) }]);
  }
  return segs;
}
function ifcDistSeg(p, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy; let t = L2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2 : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); }
function ifcDentro(p, poli) { let d = false; for (let i = 0, j = poli.length - 1; i < poli.length; j = i++) { const a = poli[i], b = poli[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) d = !d; } return d; }
// ponto dentro do polígono (o centro, ou o mais fundo de uma grade)
function ifcPontoInterno(poli) {
  let A = 0, cx = 0, cy = 0; for (let i = 0; i < poli.length; i++) { const p = poli[i], q = poli[(i + 1) % poli.length], c = p[0] * q[1] - q[0] * p[1]; A += c; cx += (p[0] + q[0]) * c; cy += (p[1] + q[1]) * c; }
  if (Math.abs(A) > 1e-9) { const c = [cx / (3 * A), cy / (3 * A)]; if (ifcDentro(c, poli)) return c; }
  const xs = poli.map((p) => p[0]), ys = poli.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  let melhor = null, dm = -1;
  for (let i = 1; i < 20; i++) for (let j = 1; j < 20; j++) { const p = [x0 + (x1 - x0) * i / 20, y0 + (y1 - y0) * j / 20]; if (!ifcDentro(p, poli)) continue; let d = Infinity; for (let k = 0; k < poli.length; k++) d = Math.min(d, ifcDistSeg(p, poli[k], poli[(k + 1) % poli.length])); if (d > dm) { dm = d; melhor = p; } }
  return melhor || [(x0 + x1) / 2, (y0 + y1) / 2];
}
function ifcCascaConvexa(pts) {
  const p = pts.map((q) => [q[0], q[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]); if (p.length < 3) return p;
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
