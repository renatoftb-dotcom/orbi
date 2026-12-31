// ═══════════════════════════════════════════════════════════════
// CONFERÊNCIA DO IFC — o que o arquivo tem × o que entrou no desenho
// ═══════════════════════════════════════════════════════════════
// Depois de importar, o arquivo é lido de novo por outra biblioteca (web-ifc,
// em public/web-ifc, fora da tela) e as duas leituras são comparadas ponto a
// ponto: cada parede e cada laje do arquivo tem de existir no desenho, no mesmo
// lugar e na mesma altura — e o contrário também. Nada aqui depende do leitor
// (ifc-import.jsx): é a segunda opinião dele.
// Diferença grande ("grave") segura o envio para o orçamento da obra até o
// usuário conferir; ele pode seguir mesmo assim, e fica registrado quem e quando.
const IC_GRAVE_M2 = 5, IC_LEVE_M2 = 1;
const icDentro = (x, y, P) => { let d = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) d = !d; } return d; };
const icAreaP = (P) => { let A = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; A += p.x * q.y - q.x * p.y; } return Math.abs(A) / 2; };
const icCaixa = (P) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const p of P) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); } return { x0, y0, x1, y1 }; };
const icNum = (v, c = 2) => (Number(v) || 0).toLocaleString("pt-BR", { minimumFractionDigits: c, maximumFractionDigits: c });
const icPl = (n, um, v) => `${n} ${n === 1 ? um : v}`;
// O desenho como peças: cada parede cortada nos vãos, lajes, pisos, telhados.
// { ch, tipo: "parede" | "piso" | "telhado", nome, pts, z0, z1, topo(x, y), e?: eixo }
function icPecasDoDesenho(pavimentos) {
  const out = [];
  (pavimentos || []).forEach((p, ip) => {
    const nv = +p.nivel || 0;
    (p.paredes || []).forEach((w, i) => {
      const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y); if (L < 0.02) return; const ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L, h = (w.t || 0.1) / 2, H = w.h || 0;
      const vaos = (w.ab || []).map((o) => [Math.max(0, o.x - o.larg / 2), Math.min(L, o.x + o.larg / 2), o.peit || 0, Math.min(H, (o.peit || 0) + o.alt)]).filter((v) => v[1] > v[0]);
      const xs = [...new Set([0, L, ...vaos.flatMap((v) => [v[0], v[1]])])].sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k++) {
        const x0 = xs[k], x1 = xs[k + 1]; if (x1 - x0 < 0.01) continue; let cheio = [[-(+w.desce || 0), H]];
        for (const v of vaos) if (v[0] <= x0 + 1e-6 && v[1] >= x1 - 1e-6) cheio = cheio.flatMap(([a, b]) => (v[3] <= a || v[2] >= b ? [[a, b]] : [[a, v[2]], [v[3], b]].filter(([c, d]) => d - c > 0.01)));
        const q = (s, n) => ({ x: w.a.x + ux * s - uy * n, y: w.a.y + uy * s + ux * n });
        for (const [a, b] of cheio) out.push({ ch: `${ip}p${i}`, tipo: "parede", nome: "Parede", pts: [q(x0, -h), q(x1, -h), q(x1, h), q(x0, h)], z0: nv + a, z1: nv + b, ...(w.soPortao && !w.painel ? { linha: true } : {}), e: { a: w.a, ux, uy, x0, x1, h, L } });
      }
    });
    (p.areas || []).forEach((a, i) => {
      if (!a.pts || a.pts.length < 3) return; const ch = `${ip}a${i}`, z0 = nv + (a.cota || 0), z1 = z0 + (a.esp || 0.05);
      if (a.tipo === "telhado") {
        let g = null; try { g = tpTelhadoGeo(a); } catch (e) { g = null; }
        if (g) out.push({ ch, tipo: "telhado", nome: "Telhado", pts: g.contorno, z0: nv + g.cota, z1: nv + g.cumeeira, topo: (x, y) => nv + g.z({ x, y }), facetas: g.facetas.map((f) => f.pts.map((q) => [q.x, q.y, nv + (f.z || g.z)(q)])) });
      } else if (a.tipo === "laje" || a.tipo === "contrapiso" || a.tipo === "solido") {
        const emPe = a.tipo === "solido" && /^(parede|contencao|revestimento|pilar)$/.test(a.uso || "") || (a.tipo === "solido" && a.uso === "piscina" && (a.esp || 0) > 0.6), m = a.malha && a.malha.f && a.malha.f.length ? a.malha : null;
        const pc = { ch, tipo: emPe ? "parede" : "piso", nome: a.tipo === "laje" ? "Laje" : a.tipo === "contrapiso" ? "Contrapiso" : "Peça", uso: a.uso || a.tipo, pts: a.pts, z0, z1 };
        if (m) {
          const F = m.f.map((f) => f.map((k) => m.v[k])).map((q) => { const P = q.map((v) => ({ x: v[0], y: v[1] })); return { P, q, c: icCaixa(P) }; });
          pc.faces = F.map((f) => f.q.map((v) => [v[0], v[1], nv + v[2]]));
          pc.topo = (x, y) => { for (const f of F) { if (x < f.c.x0 || x > f.c.x1 || y < f.c.y0 || y > f.c.y1 || !icDentro(x, y, f.P)) continue; const z = icPlanoZ(f.q, x, y); if (z != null) return nv + z; } return null; };
        }
        out.push(pc);
      }
    });
  });
  for (const p of out) p.c = icCaixa(p.pts);
  return out;
}
// altura do plano de um polígono no ponto (x, y)
function icPlanoZ(q, x, y) {
  let a = 0, b = 0, c = 0, mx = 0, my = 0, mz = 0; const n = q.length;
  for (let i = 0; i < n; i++) { const p = q[i], r = q[(i + 1) % n]; a += (p[1] - r[1]) * (p[2] + r[2]); b += (p[2] - r[2]) * (p[0] + r[0]); c += (p[0] - r[0]) * (p[1] + r[1]); mx += p[0] / n; my += p[1] / n; mz += p[2] / n; }
  return Math.abs(c) < 1e-12 ? null : mz - (a * (x - mx) + b * (y - my)) / c;
}
// pontos da superfície de uma peça do arquivo: triângulos quebrados até `max` m²
function icAmostras(pc, max, quer) {
  const out = [], V = pc.v, I = pc.i;
  const quebra = (a, b, c, n, A) => {
    if (A > max) {
      // corta pelo lado maior: triângulo comprido não vira milhares de lascas
      const l = [[a, b, c], [b, c, a], [c, a, b]].sort((p, q) => icD2(q[0], q[1]) - icD2(p[0], p[1]))[0], m = [0, 1, 2].map((k) => (l[0][k] + l[1][k]) / 2);
      quebra(l[0], m, l[2], n, A / 2); quebra(m, l[1], l[2], n, A / 2); return;
    }
    out.push({ x: (a[0] + b[0] + c[0]) / 3, y: (a[1] + b[1] + c[1]) / 3, z: (a[2] + b[2] + c[2]) / 3, n, A });
  };
  for (let k = 0; k < I.length; k += 3) {
    const p = (j) => [V[I[j] * 3], V[I[j] * 3 + 1], V[I[j] * 3 + 2]], a = p(k), b = p(k + 1), c = p(k + 2);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n);
    if (l < 1e-7) continue; const nn = n.map((x) => x / l); if (quer(nn)) quebra(a, b, c, nn, l / 2);
  }
  return out;
}
const icD2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
// o ponto está dentro do sólido? (conta quantas vezes um raio atravessa a malha)
function icDentroDaMalha(pc, x, y, z) {
  const V = pc.v, I = pc.i, d = [0.5257, 0.7236, 0.4472]; let n = 0;
  for (let k = 0; k < I.length; k += 3) {
    const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3, e1 = [V[b] - V[a], V[b + 1] - V[a + 1], V[b + 2] - V[a + 2]], e2 = [V[c] - V[a], V[c + 1] - V[a + 1], V[c + 2] - V[a + 2]];
    const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2]; if (Math.abs(det) < 1e-12) continue;
    const s = [x - V[a], y - V[a + 1], z - V[a + 2]], u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det; if (u < 0 || u > 1) continue;
    const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det; if (v < 0 || u + v > 1) continue;
    if ((e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det > 1e-9) n++;
  }
  return n % 2 === 1;
}
// alturas em que uma vertical em (x, y) corta a peça do arquivo; devolve a de cima
function icTopoDaMalha(pc, x, y) {
  const V = pc.v, I = pc.i; let z = null;
  for (let k = 0; k < I.length; k += 3) {
    const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3, D = (V[b + 1] - V[c + 1]) * (V[a] - V[c]) + (V[c] - V[b]) * (V[a + 1] - V[c + 1]); if (Math.abs(D) < 1e-9) continue;
    const u = ((V[b + 1] - V[c + 1]) * (x - V[c]) + (V[c] - V[b]) * (y - V[c + 1])) / D, v = ((V[c + 1] - V[a + 1]) * (x - V[c]) + (V[a] - V[c]) * (y - V[c + 1])) / D, w = 1 - u - v; if (u < 0 || v < 0 || w < 0) continue;
    const q = u * V[a + 2] + v * V[b + 2] + w * V[c + 2]; if (z == null || q > z) z = q;
  }
  return z;
}
const IC_PAREDE = /^IFC(WALL|WALLSTANDARDCASE|WALLELEMENTEDCASE|CURTAINWALL)$/, IC_LAJE = /^IFC(SLAB|ROOF)$/, IC_ESQ = /^IFC(DOOR|WINDOW)$/;
const icNome = (n, pad) => String(n || "").replace(/(:\d+)+$/, "").replace(/^(Parede b[aá]sica|Piso|Telhado b[aá]sico|Basic Wall|Floor|Basic Roof)\s*:/i, "").trim() || pad;
// Compara: pecas (a segunda leitura) × pavimentos (o que entrou no desenho).
// Devolve { itens: [{ n, tipo, grave, titulo, texto, m2, onde: {x, y, z}, lado }], resumo }
// regras: as correções aplicadas — o que a pessoa mandou deixar fora do desenho não é falta
function icConferir(pecas, pavimentos, regras) {
  const deFora = (p) => { const g = regras && regras[ifcChave(IC_PAREDE.test(p.t) ? "parede" : "piso", p.n)]; return !!g && (g.destino === "fora" || g.destino === "fundacao"); };
  const vazias = (pecas || []).filter((p) => p.t === "CORTINA_VAZIA").length; pecas = (pecas || []).filter((p) => p.t !== "CORTINA_VAZIA");
  const D = icPecasDoDesenho(pavimentos), itens = [], cx = (P) => { let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity; const V = P.v; for (let k = 0; k < V.length; k += 3) { x0 = Math.min(x0, V[k]); x1 = Math.max(x1, V[k]); y0 = Math.min(y0, V[k + 1]); y1 = Math.max(y1, V[k + 1]); z0 = Math.min(z0, V[k + 2]); z1 = Math.max(z1, V[k + 2]); } return { x0, y0, z0, x1, y1, z1 }; };
  const O = (pecas || []).filter((p) => !(regras && (IC_PAREDE.test(p.t) || IC_LAJE.test(p.t)) && deFora(p))).map((p) => ({ ...p, c: cx(p) }));
  const par = O.filter((p) => IC_PAREDE.test(p.t)), laj = O.filter((p) => IC_LAJE.test(p.t)), esq = O.filter((p) => IC_ESQ.test(p.t)), cheias = O.filter((p) => IC_PAREDE.test(p.t) || p.t === "IFCCOLUMN" || p.t === "IFCBEAM");
  const pertoC = (c, x, y, f) => x > c.x0 - f && x < c.x1 + f && y > c.y0 - f && y < c.y1 + f;
  // o desenho tem parede (ou peça) neste ponto?
  const noDesenho = (x, y, z) => D.some((p) => p.tipo !== "telhado" && z > p.z0 - 0.04 && z < p.z1 + 0.04 && pertoC(p.c, x, y, 0.2) && (p.e
    ? (() => { const s = (x - p.e.a.x) * p.e.ux + (y - p.e.a.y) * p.e.uy, n = -(x - p.e.a.x) * p.e.uy + (y - p.e.a.y) * p.e.ux, f0 = p.e.x0 < 0.01 ? p.e.h + 0.06 : 0.03, f1 = p.e.x1 > p.e.L - 0.01 ? p.e.h + 0.06 : 0.03; return Math.abs(n) < p.e.h + 0.03 && s > p.e.x0 - f0 && s < p.e.x1 + f1; })()
    : !p.faces && [[0, 0], [0.03, 0], [-0.03, 0], [0, 0.03], [0, -0.03]].some(([a, b]) => icDentro(x + a, y + b, p.pts))));
  // (o telhado só responde por peça de telhado: laje que falta embaixo dele não pode se esconder nele)
  const topoNoDesenho = (x, y, z, f, tel) => D.some((p) => p.tipo !== "parede" && (tel || p.tipo !== "telhado") && pertoC(p.c, x, y, 0.01) && icDentro(x, y, p.pts) && (() => { const t = p.topo ? p.topo(x, y) : p.z1; return t != null && Math.abs(t - z) <= (p.tipo === "telhado" ? 0.6 : f); })());
  const tot = { parede: [0, 0], laje: [0, 0] }, falta = [], sobra = [];
  // 1) o que o arquivo tem e o desenho não
  for (const p of par) {
    // parede que desce abaixo do piso (até o baldrame): a parte enterrada não conta
    const enterrada = p.c.z1 <= 0.1, am = icAmostras(p, 0.25, (n) => Math.abs(n[2]) < 0.3).filter((s) => enterrada || s.z > 0.06 || (/\bmur(o|eta)/i.test(p.n) && s.z > p.c.z0 + 0.02)); let A = 0, ok = 0; const fora = [];
    for (const s of am) { const x = s.x - s.n[0] * 0.03, y = s.y - s.n[1] * 0.03; A += s.A / 2; if (noDesenho(x, y, s.z)) ok += s.A / 2; else fora.push({ x, y, z: s.z, A: s.A / 2 }); }
    if (!enterrada) { tot.parede[0] += A; tot.parede[1] += ok; }
    if (A - ok >= IC_LEVE_M2 && (ok < 0.7 * A || A - ok >= IC_GRAVE_M2)) falta.push({ k: "parede", p, A, m2: A - ok, fora, enterrada });
  }
  for (const p of laj) {
    const am = icAmostras(p, 0.5, (n) => n[2] > 0.3); let A = 0, ok = 0; const fora = [];
    for (const s of am) { const a = s.A * s.n[2]; A += a; if (topoNoDesenho(s.x, s.y, s.z, 0.35, s.n[2] < 0.9995 || p.t === "IFCROOF" || /telhado|roof|cobertura/i.test(p.n))) ok += a; else fora.push({ x: s.x, y: s.y, z: s.z, A: a }); }
    tot.laje[0] += A; tot.laje[1] += ok;
    if (A - ok >= IC_LEVE_M2 && (ok < 0.7 * A || A - ok >= IC_GRAVE_M2)) falta.push({ k: "laje", p, A, m2: A - ok, fora });
  }
  // 2) o que o desenho tem e o arquivo não
  const grupos = new Map(); for (const p of D) { if (!grupos.has(p.ch)) grupos.set(p.ch, []); grupos.get(p.ch).push(p); }
  for (const [ch, ps] of grupos) {
    const p0 = ps[0]; if (p0.linha) continue; // linha só do portão (portão entre pilares): não existe no arquivo mesmo
    let A = 0, m2 = 0; const fora = [];
    for (const p of ps) {
      if (p.tipo === "parede") {
        const l = p.e ? { L: p.e.x1 - p.e.x0, o: { x: p.e.a.x + p.e.ux * p.e.x0, y: p.e.a.y + p.e.uy * p.e.x0 }, ux: p.e.ux, uy: p.e.uy } : (() => { let m = 0, r = null; p.pts.forEach((a, k) => { const b = p.pts[(k + 1) % p.pts.length], d = Math.hypot(b.x - a.x, b.y - a.y); if (d > m) { m = d; r = { L: d, ux: (b.x - a.x) / d, uy: (b.y - a.y) / d }; } }); const c = p.pts.reduce((t, q) => ({ x: t.x + q.x / p.pts.length, y: t.y + q.y / p.pts.length }), { x: 0, y: 0 }); return { ...r, o: { x: c.x - r.ux * r.L / 2, y: c.y - r.uy * r.L / 2 } }; })();
        const H = p.z1 - p.z0, ns = Math.max(1, Math.min(60, Math.round(l.L / 0.4))), nz = Math.max(1, Math.round(H / 0.4)), a = l.L * H / (ns * nz);
        for (let i = 0; i < ns; i++) for (let j = 0; j < nz; j++) { const s = l.L * (i + 0.5) / ns, x = l.o.x + l.ux * s, y = l.o.y + l.uy * s, z = p.z0 + H * (j + 0.5) / nz; A += a;
          if (!cheias.some((q) => z > q.c.z0 - 0.02 && z < q.c.z1 + 0.02 && pertoC(q.c, x, y, 0.02) && icDentroDaMalha(q, x + 0.0013, y + 0.0007, z + 0.0011))) { m2 += a; fora.push({ x, y, z, A: a }); } }
      } else {
        const Ap = icAreaP(p.pts), passo = Math.max(0.25, Math.sqrt(Ap) / 24), nx = Math.max(1, Math.round((p.c.x1 - p.c.x0) / passo)), ny = Math.max(1, Math.round((p.c.y1 - p.c.y0) / passo)), a = (p.c.x1 - p.c.x0) * (p.c.y1 - p.c.y0) / (nx * ny);
        for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const x = p.c.x0 + (p.c.x1 - p.c.x0) * (i + 0.5) / nx, y = p.c.y0 + (p.c.y1 - p.c.y0) * (j + 0.5) / ny; if (!icDentro(x, y, p.pts)) continue; const z = p.topo ? p.topo(x, y) : p.z1; if (z == null) continue; A += a;
          const f = p.tipo === "telhado" ? 0.6 : 0.35; if (!laj.some((q) => z > q.c.z0 - 0.7 && z < q.c.z1 + 0.7 && pertoC(q.c, x, y, 0) && (() => { const t = icTopoDaMalha(q, x, y); return t != null && Math.abs(t - z) <= f; })())) { m2 += a; fora.push({ x, y, z, A: a }); } }
      }
    }
    if (m2 >= IC_LEVE_M2 && (m2 > 0.3 * A || m2 >= IC_GRAVE_M2)) sobra.push({ k: p0.tipo === "parede" ? "parede" : "laje", ch, ps, A, m2, fora });
  }
  const centro = (f) => { const t = f.reduce((s, q) => s + q.A, 0) || 1, c = f.reduce((s, q) => ({ x: s.x + q.x * q.A / t, y: s.y + q.y * q.A / t, z: s.z + q.z * q.A / t }), { x: 0, y: 0, z: 0 }); return f.reduce((b, q) => (!b || (q.x - c.x) ** 2 + (q.y - c.y) ** 2 + (q.z - c.z) ** 2 < (b.x - c.x) ** 2 + (b.y - c.y) ** 2 + (b.z - c.z) ** 2 ? q : b), null) || c; };
  const alt = (z) => `${icNum(z)} m`, minZ = (f) => f.reduce((m, q) => Math.min(m, q.z), Infinity);
  // 3) a mesma peça nas duas listas, no mesmo lugar da planta: está na altura errada
  for (const f of falta) {
    let mel = null, best = 0.6;
    for (const s of sobra) { if (s.par || s.k !== f.k) continue; const n = f.fora.reduce((t, q) => t + (s.ps.some((p) => pertoC(p.c, q.x, q.y, 0.05) && [[0, 0], [0.04, 0], [-0.04, 0], [0, 0.04], [0, -0.04]].some(([a, b]) => icDentro(q.x + a, q.y + b, p.pts))) ? q.A : 0), 0) / (f.m2 || 1), r = s.m2 / (f.m2 || 1); if (n > best && r > 0.4 && r < 2.6) { best = n; mel = s; } }
    if (mel) { mel.par = f; f.par = mel; }
  }
  const poe = (x) => itens.push(x);
  for (const f of falta) {
    const nm = icNome(f.p.n, f.k === "parede" ? "Parede" : "Laje"), z = f.k === "parede" ? f.p.c.z0 : f.p.c.z1, onde = centro(f.fora);
    if (f.par) { const zd = f.k === "parede" ? Math.min(...f.par.ps.map((p) => p.z0)) : Math.max(...f.par.ps.map((p) => p.z1)); poe({ tipo: "altura", cat: f.k, titulo: `${f.k === "parede" ? "Parede" : "Laje ou piso"} na altura errada`, texto: `${nm}: no arquivo ${f.k === "parede" ? "começa" : "fica"} a ${alt(z)} do piso; no desenho, a ${alt(zd)}.`, m2: Math.max(f.m2, f.par.m2), onde, onde2: centro(f.par.fora), grave: Math.max(f.m2, f.par.m2) >= IC_GRAVE_M2 }); continue; }
    const parte = f.m2 < 0.7 * f.A;
    poe({ tipo: "falta", cat: f.k, titulo: f.enterrada ? "Parede enterrada fora do desenho" : `${f.k === "parede" ? "Parede" : "Laje ou piso"} ${parte ? "entrou só em parte" : "não entrou"}`, texto: `${nm}: ${parte ? `faltam ${icNum(f.m2)} de ${icNum(f.A)} m²` : `${icNum(f.m2)} m²`}, a ${alt(f.k === "parede" ? Math.max(0, minZ(f.fora)) : z)} do piso.`, m2: f.m2, onde, grave: !f.enterrada && f.m2 >= IC_GRAVE_M2 });
  }
  for (const s of sobra) {
    if (s.par) continue; const p0 = s.ps[0], parte = s.m2 < 0.7 * s.A;
    poe({ tipo: "sobra", cat: s.k, titulo: `${p0.nome} que o arquivo não tem${parte ? " (em parte)" : ""}`, texto: `${icNum(s.m2)} m²${parte ? ` de ${icNum(s.A)} m²` : ""} no desenho, a ${alt(s.k === "parede" ? minZ(s.fora) : s.fora.reduce((m, q) => Math.max(m, q.z), -Infinity))} do piso; no arquivo não há nada nesse lugar e nessa altura.`, m2: s.m2, onde: centro(s.fora), lado: "desenho", grave: s.m2 >= IC_GRAVE_M2 });
  }
  // 4) portas e janelas: uma a uma, pelo lugar
  const vaos = []; (pavimentos || []).forEach((p) => (p.paredes || []).forEach((w) => { const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1, ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L; for (const o of w.ab || []) vaos.push({ o, w, ux, uy, x: w.a.x + ux * o.x, y: w.a.y + uy * o.x, z0: (+p.nivel || 0) + (o.peit || 0), z1: (+p.nivel || 0) + (o.peit || 0) + o.alt }); }));
  const usados = new Set(); let esqOk = 0;
  const cand = []; esq.forEach((e, i) => { const x = (e.c.x0 + e.c.x1) / 2, y = (e.c.y0 + e.c.y1) / 2; vaos.forEach((v, j) => { if (v.o.tipo === "vao" || v.o.pele) return; const d = Math.hypot(v.x - x, v.y - y), sob = Math.min(v.z1, e.c.z1) - Math.max(v.z0, e.c.z0); if (d < Math.max(0.6, v.o.larg / 2) && sob > 0.3 * Math.min(v.z1 - v.z0, e.c.z1 - e.c.z0)) cand.push([d, i, j]); }); });
  const casado = new Map(); for (const [, i, j] of cand.sort((a, b) => a[0] - b[0])) if (!casado.has(i) && !usados.has(j)) { casado.set(i, j); usados.add(j); }
  esq.forEach((e, i) => {
    const nome = icNome(e.n, e.t === "IFCDOOR" ? "Porta" : "Janela"), x = (e.c.x0 + e.c.x1) / 2, y = (e.c.y0 + e.c.y1) / 2, onde = { x, y, z: (e.c.z0 + e.c.z1) / 2 }, H = e.c.z1 - e.c.z0; if (H < 0.2) return;
    if (!casado.has(i)) { poe({ tipo: "falta", cat: "esquadria", titulo: `${e.t === "IFCDOOR" ? "Porta" : "Janela"} não entrou`, texto: `${nome}.`, m2: 0, onde, grave: true }); return; }
    const v = vaos[casado.get(i)]; let s0 = Infinity, s1 = -Infinity; for (let k = 0; k < e.v.length; k += 3) { const s = (e.v[k] - v.x) * v.ux + (e.v[k + 1] - v.y) * v.uy; s0 = Math.min(s0, s); s1 = Math.max(s1, s); }
    if (v.o.alt < 0.65 * H || v.o.larg < 0.45 * (s1 - s0)) poe({ tipo: "medida", cat: "esquadria", titulo: "Esquadria com medida menor", texto: `${nome}: no arquivo ${icNum(s1 - s0)} × ${icNum(H)} m; no desenho ${icNum(v.o.larg)} × ${icNum(v.o.alt)} m.`, m2: 0, onde, grave: true }); else esqOk++;
  });
  // 4b) esquadria desmontada (folhas soltas, de parede cortina): cada folha tem de cair num vão do desenho
  const folhas = O.filter((p) => (p.t === "IFCBUILDINGELEMENTPROXY" || p.t === "IFCPLATE") && !/topogr|toposol|terreno|\blote\b|ripad|marcenar|arm[aá]rio|quadro de (distrib|medi)|espelho|\brufo|moldura/i.test(p.n)).map((p) => {
    const V = p.v, n = V.length / 3; let mx = 0, my = 0; for (let k = 0; k < V.length; k += 3) { mx += V[k] / n; my += V[k + 1] / n; } let a = 0, b = 0, c = 0; for (let k = 0; k < V.length; k += 3) { a += (V[k] - mx) ** 2; b += (V[k + 1] - my) ** 2; c += (V[k] - mx) * (V[k + 1] - my); }
    const g = 0.5 * Math.atan2(2 * c, a - b), ux = Math.cos(g), uy = Math.sin(g); let s0 = Infinity, s1 = -Infinity, v0 = Infinity, v1 = -Infinity; for (let k = 0; k < V.length; k += 3) { const s = (V[k] - mx) * ux + (V[k + 1] - my) * uy, v = -(V[k] - mx) * uy + (V[k + 1] - my) * ux; s0 = Math.min(s0, s); s1 = Math.max(s1, s); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    return { p, x: mx, y: my, z: (p.c.z0 + p.c.z1) / 2, L: s1 - s0, H: p.c.z1 - p.c.z0, t: v1 - v0 };
  }).filter((f) => f.t <= 0.14 && f.L >= 0.3 && f.H >= 0.4);
  const semVao = folhas.filter((f) => !vaos.some((v) => v.o.tipo !== "vao" && f.z > v.z0 - 0.1 && f.z < v.z1 + 0.1 && Math.abs((f.x - v.x) * v.ux + (f.y - v.y) * v.uy) < v.o.larg / 2 + 0.1 && Math.abs(-(f.x - v.x) * v.uy + (f.y - v.y) * v.ux) < 0.4));
  { const resta = semVao.slice(); // folhas vizinhas são a mesma esquadria: um aviso só
    while (resta.length) { const g = [resta.shift()]; for (let k = 0; k < g.length; k++) for (let j = resta.length - 1; j >= 0; j--) if (Math.hypot(resta[j].x - g[k].x, resta[j].y - g[k].y) < (resta[j].L + g[k].L) / 2 + 0.3) g.push(...resta.splice(j, 1));
      const m2 = g.reduce((t, f) => t + f.L * f.H, 0), med = g[Math.floor(g.length / 2)]; poe({ tipo: "falta", cat: "esquadria", titulo: "Esquadria solta não entrou", texto: `${icNome(g[0].p.n, "Painel").split(":")[0]}: ${icPl(g.length, "peça", "peças")}, perto de ${icNum(m2)} m² somando quadro e vidro. O arquivo traz as folhas soltas, fora de porta ou janela.`, m2, onde: { x: med.x, y: med.y, z: med.z }, grave: m2 >= 1 }); } }
  if (vazias && !folhas.length) poe({ tipo: "falta", cat: "esquadria", titulo: `${icPl(vazias, "parede cortina veio vazia", "paredes cortina vieram vazias")}`, texto: "O arquivo diz que existe, mas sem medida nem desenho: é esquadria ou pano de vidro que não foi exportado. Confira no projeto e exporte o IFC de novo.", m2: 0, onde: null, grave: true });
  // 5) vão aberto onde o arquivo tem só um rebaixo na parede
  for (const v of vaos) {
    if (v.o.tipo !== "vao" || v.o.larg * v.o.alt < 0.05) continue; const h = (v.w.t || 0.1) / 2, z = (v.z0 + v.z1) / 2, cheio = (n) => { const x = v.x - v.uy * n, y = v.y + v.ux * n; return par.some((q) => z > q.c.z0 && z < q.c.z1 && pertoC(q.c, x, y, 0.02) && icDentroDaMalha(q, x + 0.0013, y + 0.0007, z + 0.0011)); };
    if (noDesenho(v.x, v.y, z)) continue; // vão fechado por outra parede, nos dois
    if (cheio(h * 0.7) || cheio(-h * 0.7)) poe({ tipo: "nicho", cat: "esquadria", titulo: "Nicho virou vão aberto", texto: `${icNum(v.o.larg)} × ${icNum(v.o.alt)} m: no arquivo não atravessa a parede.`, m2: 0, onde: { x: v.x, y: v.y, z }, lado: "desenho", grave: false });
  }
  itens.sort((a, b) => (b.grave - a.grave) || (b.m2 - a.m2)); itens.forEach((x, i) => { x.n = i + 1; x.m2 = Math.round(x.m2 * 100) / 100; for (const k of ["onde", "onde2"]) if (x[k]) x[k] = { x: Math.round(x[k].x * 100) / 100, y: Math.round(x[k].y * 100) / 100, z: Math.round(x[k].z * 100) / 100 }; });
  const r2 = (v) => Math.round(v * 100) / 100;
  return { itens, graves: itens.filter((x) => x.grave).length, resumo: { paredeM2: r2(tot.parede[0]), paredeOkM2: r2(tot.parede[1]), lajeM2: r2(tot.laje[0]), lajeOkM2: r2(tot.laje[1]), esquadrias: esq.length, esquadriasOk: esqOk, ...(folhas.length ? { folhasSoltas: folhas.length, folhasSoltasOk: folhas.length - semVao.length } : {}) } };
}

// Lajes a céu aberto: a parte de cada laje sem telhado, laje ou piso acima dela.
// Faixa estreita (calha, beiral, marquise) não conta.
function icLajesDescobertas(D) {
  const lajes = D.filter((p) => p.tipo === "piso" && p.uso === "laje"), tampas = D.filter((p) => p.tipo === "telhado" || (p.tipo === "piso" && (p.uso === "laje" || p.uso === "contrapiso"))), out = [], P = 0.25;
  for (const l of lajes) {
    const nx = Math.ceil((l.c.x1 - l.c.x0) / P), ny = Math.ceil((l.c.y1 - l.c.y0) / P); if (nx * ny > 160000 || nx < 3 || ny < 3) continue;
    const cima = tampas.filter((t) => t !== l && t.z1 > l.z1 + 0.02 && t.c.x1 > l.c.x0 && t.c.x0 < l.c.x1 && t.c.y1 > l.c.y0 && t.c.y0 < l.c.y1), M = [], X = (i) => l.c.x0 + (i + 0.5) * P, Y = (j) => l.c.y0 + (j + 0.5) * P;
    for (let i = 0; i < nx; i++) { M.push(new Uint8Array(ny)); for (let j = 0; j < ny; j++) { const x = X(i), y = Y(j); if (icDentro(x, y, l.pts) && !cima.some((t) => x >= t.c.x0 && x <= t.c.x1 && y >= t.c.y0 && y <= t.c.y1 && icDentro(x, y, t.pts))) M[i][j] = 1; } }
    // tira a beirada: faixa com menos de 1,20 m de largura não conta
    const e = (A, v) => A.map((r, i) => r.map((q, j) => (v ? (q && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => A[i + a] && A[i + a][j + b]) ? 1 : 0) : (q || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => A[i + a] && A[i + a][j + b]) ? 1 : 0)))), N = e(e(e(e(M, true), true), false), false);
    const visto = N.map((r) => new Uint8Array(r.length));
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      if (!N[i][j] || visto[i][j]) continue; const f = [[i, j]]; visto[i][j] = 1; for (let k = 0; k < f.length; k++) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = f[k][0] + a, v = f[k][1] + b; if (N[u] && N[u][v] && !visto[u][v]) { visto[u][v] = 1; f.push([u, v]); } }
      const m2 = f.length * P * P; if (m2 < 4) continue; const mx = f.reduce((t, q) => t + X(q[0]), 0) / f.length, my = f.reduce((t, q) => t + Y(q[1]), 0) / f.length, c = f.reduce((b, q) => { const d = (X(q[0]) - mx) ** 2 + (Y(q[1]) - my) ** 2; return !b || d < b.d ? { d, x: X(q[0]), y: Y(q[1]) } : b; }, null);
      out.push({ m2: Math.round(m2 * 10) / 10, z: l.z1, ch: l.ch, onde: { x: c.x, y: c.y, z: l.z1 + 0.05 } });
    }
  }
  return out;
}

// Em que cômodo fica um ponto do desenho, e onde estão as portas e janelas de um tipo do arquivo
const icComodosDe = (p) => [...(p.areas || []).filter((a) => a.tipo === "ambiente"), ...(p.espacos || [])].filter((a) => a.nome && a.pts && a.pts.length > 2);
function icComodoEm(pavimentos, q) {
  if (!q) return ""; const L = [...(pavimentos || [])].sort((a, b) => (+b.nivel || 0) - (+a.nivel || 0)), p = L.find((x) => (+x.nivel || 0) <= (q.z == null ? 0 : q.z) + 0.3) || L[L.length - 1]; if (!p) return "";
  for (const [a, b] of [[0, 0], [0.35, 0], [-0.35, 0], [0, 0.35], [0, -0.35]]) { const c = icComodosDe(p).find((x) => icDentro(q.x + a, q.y + b, x.pts)); if (c) return c.nome; }
  return "";
}
function icOndeFica(pavimentos, nome) {
  const out = new Map();
  for (const p of pavimentos || []) { const C = icComodosDe(p); if (!C.length) continue;
    for (const w of p.paredes || []) { const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1, ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L; for (const o of w.ab || []) {
      if (!o.nomeIfc || ifcNomeDoTipo(o.nomeIfc) !== nome) continue; const k = (w.t || 0.1) / 2 + 0.25, n = [1, -1].map((s) => { const c = C.find((x) => icDentro(w.a.x + ux * o.x - uy * k * s, w.a.y + uy * o.x + ux * k * s, x.pts)); return c ? c.nome : ""; }).filter(Boolean).sort(), t = n.length > 1 ? `entre ${n[0]} e ${n[1]}` : n.length ? `${n[0]}, para fora` : ""; if (t) out.set(t, (out.get(t) || 0) + 1); } } }
  const l = [...out.entries()].map(([t, n]) => (n > 1 ? `${t} (${n})` : t)); return l.length > 5 ? `${l.slice(0, 5).join("; ")} e mais ${l.length - 5}` : l.join("; ");
}

// ---- TELA
// As peças da última conferência ficam só na memória da página (são grandes
// demais para gravar): a comparação em 3D vale enquanto a página estiver aberta;
// a lista fica gravada com o desenho.
let _icMemoria = null; // { em, pecas, fonte, tipos, juntadasDe }
const icPecasDe = (conf) => (_icMemoria && conf && _icMemoria.em === conf.em ? _icMemoria.pecas : null);
function icLerDeNovo(arquivo, transf, z00) {
  return new Promise((ok, erro) => {
    if (typeof Worker === "undefined") { erro(new Error("Este navegador não faz a conferência.")); return; }
    const mb = arquivo.size / 1048576, celular = typeof navigator !== "undefined" && (/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent || "") || (navigator.deviceMemory && navigator.deviceMemory <= 2));
    if (celular && mb > 60) { erro(new Error(`O arquivo é grande demais para conferir neste aparelho (${icNum(mb, 0)} MB). Importe pelo computador para conferir.`)); return; }
    let w = null; try { w = new Worker("/web-ifc/leitor.js?v=2"); } catch (e) { erro(new Error("Não consegui abrir a conferência.")); return; }
    const fim = (f, v) => { clearTimeout(t); try { w.terminate(); } catch (e) { /* já fechado */ } f(v); };
    const t = setTimeout(() => fim(erro, new Error("A conferência demorou demais.")), 180000);
    w.onmessage = (e) => (e.data && e.data.ok ? fim(ok, e.data.pecas) : fim(erro, new Error("A segunda leitura não conseguiu abrir o arquivo.")));
    w.onerror = (e) => { if (e && e.preventDefault) e.preventDefault(); fim(erro, new Error("Não consegui abrir a conferência.")); };
    w.postMessage({ arquivo, transf, z00 });
  });
}
// ok: as lajes que a pessoa já disse que são impermeabilizadas (pelo lugar e pelo tamanho)
function icFazer(pecas, pavimentos, em, ia, lajesOk, repostas, molduras) {
  const c = icConferir(pecas, pavimentos, ia && ia.regras), ok = lajesOk || [], rep = repostas || [];
  for (const r of rep) c.itens.push({ tipo: "reposta", cat: "esquadria", titulo: `${r.porta ? "Porta" : "Janela"} demolida no Revit voltou ao desenho`, texto: `${icNum(r.larg)} × ${icNum(r.alt)} m${r.idRevit ? `, ID ${r.idRevit} no Revit` : ""}. Obra nova não tem demolição, então ela entrou. O arquivo só traz o vão: confira o tipo e as folhas.`, m2: 0, onde: { x: r.x, y: r.y, z: r.z }, grave: false });
  for (const q of molduras || []) c.itens.push({ tipo: "moldura", cat: "esquadria", titulo: "Moldura da janela entrou como concreto", texto: `Em volta da janela de ${icNum(q.larg)} × ${icNum(q.alt)} m. No arquivo ela se chama "${q.nome}"${q.espArquivo ? ` e tem ${icNum(q.espArquivo * 100, 1)} cm de espessura, pouco para concreto: considerei ${icNum(q.esp * 100, 0)} cm` : ""}. Dá para mudar nas propriedades da janela.`, m2: 0, onde: { x: q.x, y: q.y, z: q.z }, grave: false });
  for (const d of icLajesDescobertas(icPecasDoDesenho(pavimentos))) { const imp = ok.some((o) => Math.hypot(o.x - d.onde.x, o.y - d.onde.y) < 1 && Math.abs(o.m2 - d.m2) < 0.2 * d.m2);
    c.itens.push({ tipo: "descoberta", cat: "laje", titulo: "Laje sem telhado em cima", texto: `${icNum(d.m2, 1)} m² a ${icNum(d.z)} m do piso, e o arquivo não tem telhado aí.`, m2: d.m2, onde: { x: Math.round(d.onde.x * 100) / 100, y: Math.round(d.onde.y * 100) / 100, z: Math.round(d.onde.z * 100) / 100 }, grave: !imp, ...(imp ? { imperm: true } : {}) }); }
  c.itens.sort((a, b) => (b.grave - a.grave) || (b.m2 - a.m2)); c.itens.forEach((x, k) => { x.n = k + 1; }); c.graves = c.itens.filter((x) => x.grave).length;
  return { ...(ok.length ? { lajesOk: ok } : {}), ...(rep.length ? { repostas: rep } : {}), ...((molduras || []).length ? { molduras } : {}), ...(ia ? { ia } : {}), em, itens: c.itens.slice(0, 80), total: c.itens.length, graves: c.graves, resumo: c.resumo };
}
// res: o resultado de tpLerIfc com res.fonte (o arquivo, ou os dois da reforma).
// Nunca falha: sem conferência, devolve { naoConferido: motivo } e a importação segue.
async function icConferirImportacao(res, iaDeAntes) {
  const em = new Date().toISOString();
  try {
    const fontes = [].concat((res && res.fonte) || []).filter(Boolean); if (!fontes.length || !res.transf || res.z00 == null || !(res.pavimentos || []).length) return { em, itens: [], graves: 0, naoConferido: "Sem o arquivo para conferir." };
    let pecas = []; for (const f of fontes) pecas = pecas.concat(await icLerDeNovo(f, res.transf, res.z00));
    // a parede que tapava a janela demolida saiu de propósito: não é falta
    const tapa = new Set((res.repostas || []).flatMap((r) => r.paredes)); if (tapa.size) pecas = pecas.filter((p) => !tapa.has(p.id));
    if (!pecas.length) return { em, itens: [], graves: 0, naoConferido: "A segunda leitura não achou peças no arquivo." };
    _icMemoria = { em, pecas, fonte: res.fonte, tipos: res.tipos || [], deFora: res.deFora || [], juntadasDe: res.juntadasDe, reforma: res.reforma };
    const conf = icFazer(pecas, res.pavimentos, em, iaDeAntes, null, res.repostas, res.molduras);
    // a IA revê a classificação em segundo plano: a importação não espera por ela
    if (!iaDeAntes && (await icTemIA())) { icPedirIA(conf, res.pavimentos); conf.ia = { estado: "revendo", desde: Date.now() }; }
    return conf;
  } catch (e) { return { em, itens: [], graves: 0, naoConferido: (e && e.message) || "Não deu para conferir." }; }
}
// "2 diferenças graves e 1 laje sem telhado"
const icResumoGraves = (conf) => { const l = (conf.itens || []).filter((i) => i.tipo === "descoberta" && i.grave).length, d = conf.graves - l; return [d > 0 ? icPl(d, "diferença grave", "diferenças graves") : "", l > 0 ? icPl(l, "laje sem telhado", "lajes sem telhado") : ""].filter(Boolean).join(" e "); };
// a pessoa disse que a laje é impermeabilizada (ou voltou atrás)
const icMarcarLaje = (conf, n, imp) => { const itens = conf.itens.map((i) => (i.n === n ? { ...i, grave: !imp, imperm: imp || undefined } : i)); return { ...conf, itens, graves: itens.filter((i) => i.grave).length, lajesOk: itens.filter((i) => i.imperm).map((i) => ({ x: i.onde.x, y: i.onde.y, m2: i.m2 })) }; };
// ---- a IA nas dúvidas: o que é cada tipo de peça
// Vai só a lista dos tipos (nome, medida, altura, o que virou) e duas imagens; o
// arquivo não sai do computador. A IA sugere, a pessoa decide, e o leitor aplica
// medindo de novo no arquivo (tpLerIfc com opcoes.regras).
const _icIA = new Map(); // em → promessa do resultado
async function icTemIA() { try { if (typeof api === "undefined" || !api.ia || !api.ia.revisarIfc) return false; const s = await api.ia.status(); return !!(s && s.disponivel); } catch (e) { return false; } }
function icPedirIA(conf, pavimentos) {
  const M = _icMemoria; if (!M || M.em !== conf.em) return;
  const tipos = M.tipos.filter((t) => !t.corrigido), p = (async () => {
    try {
      let imagens = []; try { imagens = await icFotos(M.pecas, pavimentos); } catch (e) { imagens = []; }
      const r = await api.ia.revisarIfc({ imagens, deFora: M.deFora, diferencas: (conf.itens || []).slice(0, 15).map((i) => `${i.titulo}: ${i.texto}`),
        tipos: tipos.map((t) => ({ ...t, opcoes: [...new Set([...Object.keys(IFC_DESTINOS[t.classe] || {}), t.atual])] })) });
      const por = new Map(tipos.map((t) => [t.chave, t]));
      return { estado: "pronta", resumo: r.resumo || "", ...((r.esquecidas || []).length ? { esquecidas: r.esquecidas } : {}), sugestoes: (r.sugestoes || []).filter((s) => por.has(s.chave)).map((s, k) => { const t = por.get(s.chave); return { ...s, id: "s" + (k + 1), classe: t.classe, nome: t.nome, n: t.n, m2: t.m2, atual: t.atual, matAtual: t.material || "" }; }) };
    } catch (e) { return { estado: "erro", erro: (e && e.message) || "A IA não conseguiu rever a importação." }; }
  })();
  _icIA.set(conf.em, p);
}
// acompanha a resposta da IA, em qualquer tela que mostre a conferência
function useIcIA(conf, mudar) {
  const f = useRef(mudar); f.current = mudar; const em = conf && conf.em, revendo = !!(conf && conf.ia && conf.ia.estado === "revendo");
  useEffect(() => { if (!revendo) return; let vivo = true; const p = _icIA.get(em) || Promise.resolve({ estado: "parou" }); p.then((ia) => { if (vivo) f.current((c) => (c && c.em === em ? { ...c, ia } : c)); }); return () => { vivo = false; }; }, [em, revendo]);
}
const icPendentes = (conf) => (conf && conf.ia && conf.ia.estado === "pronta" ? (conf.ia.sugestoes || []).filter((s) => !s.decisao) : []);
const icParaAplicar = (conf) => (conf && conf.ia && conf.ia.sugestoes ? conf.ia.sugestoes.filter((s) => s.decisao === "corrigir" && !s.aplicada) : []);
const icRotulo = (classe, destino, mat) => { const r = (IFC_DESTINOS[classe] || {})[destino] || destino; return (classe === "porta" || classe === "janela") && IFC_MATERIAIS[mat] ? `${r}, ${IFC_MATERIAIS[mat]}` : r; };
const icTextoDoArquivo = (f) => new Promise((ok, erro) => { const r = new FileReader(); r.onload = () => ok(String(r.result || "")); r.onerror = () => erro(new Error("Não consegui abrir o arquivo de novo.")); r.readAsText(f, typeof File !== "undefined" && f instanceof File ? "ISO-8859-1" : "UTF-8"); });
// lê o arquivo de novo com as correções confirmadas e confere outra vez; devolve o resultado do leitor
async function icCorrigir(conf) {
  const M = _icMemoria; if (!M || M.em !== conf.em || !M.fonte) throw new Error("Para aplicar as correções, importe o arquivo de novo.");
  const novas = icParaAplicar(conf), regras = { ...((conf.ia || {}).regras || {}) }; for (const s of novas) regras[s.chave] = { destino: s.destino, ...(s.material ? { material: s.material } : s.matAtual ? { material: s.matAtual } : {}) };
  await new Promise((z) => setTimeout(z, 60)); // deixa a tela mostrar "Aplicando…"
  const [f1, f2] = [].concat(M.fonte), ler = async (f, mais) => { const r = tpLerIfc(await icTextoDoArquivo(f), { aceitarSemPavimento: true, ...(M.reforma ? { reforma: true } : {}), ...(mais || {}), regras }); if (!r || r.erro) throw new Error((r && r.erro) || "Não consegui ler o arquivo de novo."); return r; };
  let r = await ler(f1); if (f2) { const j = poJuntarFasesNoDesenho(r, await ler(f2, { transf: r.transf }), () => true); r = { ...j, ...(M.juntadasDe ? { juntadasDe: M.juntadasDe } : {}) }; }
  r.fonte = M.fonte; r.conferenciaIfc = await icConferirImportacao(r, { ...conf.ia, regras, sugestoes: conf.ia.sugestoes.map((s) => (novas.includes(s) ? { ...s, aplicada: true } : s)) });
  return r;
}
const icBloqueia = (conf) => !!(conf && conf.graves > 0 && !conf.aceito);
// A IA ainda trabalhando: indicador girando, tempo e andamento. A barra é uma
// estimativa (costuma levar 1 minuto) e nunca chega ao fim antes da resposta.
function useIcSegundos(desde) {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setAgora(Date.now()), 1000); return () => clearInterval(t); }, []);
  return Math.max(0, Math.round((agora - (desde || agora)) / 1000));
}
const icTempo = (s) => (s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")} s`);
function IcGira({ t = 14 }) {
  return <span aria-hidden="true" style={{ display: "inline-block", flexShrink: 0, width: t, height: t, boxSizing: "border-box", borderRadius: 999, border: "2px solid #cfe2ff", borderTopColor: "#0474f4", animation: "icGira 0.9s linear infinite" }}><style>{"@keyframes icGira{to{transform:rotate(360deg)}}"}</style></span>;
}
function IcProcessando({ desde, texto }) {
  const s = useIcSegundos(desde), p = Math.min(95, Math.round(100 * (1 - Math.exp(-s / 32))));
  return (
    <div data-ic-processando="1" role="status" style={{ marginTop: 8, background: "#fff", border: "1px solid #0474f4", borderRadius: 8, padding: "8px 10px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 600, color: "#0474f4", lineHeight: 1.35 }}><IcGira /><span style={{ flex: 1 }}>A IA ainda está analisando o arquivo</span><span style={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{icTempo(s)}</span></div>
      <div style={{ height: 4, background: "#e5efff", borderRadius: 999, margin: "7px 0 5px", overflow: "hidden" }}><div style={{ height: "100%", width: `${Math.max(4, p)}%`, background: "#0474f4", borderRadius: 999, transition: "width 1s linear" }} /></div>
      <div style={{ fontSize: 12, color: "#4b5563", lineHeight: 1.45 }}>{s > 150 ? "Está demorando mais que o normal, mas continua em andamento." : "Costuma levar cerca de 1 minuto."} {texto}</div>
    </div>
  );
}
// o mesmo aviso, no topo do desenho aberto
function IcPilulaIA({ desde, isMobile, aoVer }) {
  const s = useIcSegundos(desde);
  return (
    <button type="button" data-tp-ia-processando="1" onClick={aoVer} style={{ position: "fixed", zIndex: 15, top: isMobile ? 62 : 12, left: "50%", transform: "translateX(-50%)", width: "max-content", maxWidth: "calc(100vw - 24px)", background: "#fff", border: "1px solid #0474f4", color: "#0474f4", borderRadius: 999, padding: "8px 16px", fontSize: 13, cursor: "pointer", fontFamily: "inherit", boxShadow: "0 2px 8px rgba(0,0,0,0.12)", lineHeight: 1.35, display: "flex", alignItems: "center", gap: 8, whiteSpace: "nowrap" }}>
      <IcGira /><span>IA analisando o IFC… {icTempo(s)}</span>
    </button>
  );
}
// uma linha com o resultado, para a caixa de importação
function IcSelo({ conf, aoVer }) {
  if (!conf) return null; const n = (conf.itens || []).length, r = conf.resumo, ia = conf.ia, pend = icPendentes(conf).length, aplicar = icParaAplicar(conf).length, feitas = ((ia && ia.sugestoes) || []).filter((s) => s.aplicada).length;
  return (
    <div data-ic-selo={conf.naoConferido ? "sem" : conf.graves ? "grave" : n ? "leve" : "ok"} style={{ marginTop: 8, borderTop: "1px solid #dbe7ff", paddingTop: 6, fontSize: 12.5, lineHeight: 1.45, color: conf.graves ? "#b91c1c" : "#1f2937" }}>
      <span style={{ fontWeight: 600 }}>{conf.naoConferido ? "Não conferido" : conf.graves ? `Conferência: ${icResumoGraves(conf)}` : n && (conf.itens || []).every((i) => i.imperm || i.tipo === "reposta" || i.tipo === "moldura") ? "Conferido: o desenho bate com o arquivo" : n ? `Conferência: ${icPl(n, "diferença pequena", "diferenças pequenas")}` : "Conferido: o desenho bate com o arquivo"}</span>
      <span style={{ display: "block", color: "#6b7280", fontSize: 12 }}>{conf.naoConferido ? conf.naoConferido : r ? `Paredes ${icPct(r.paredeOkM2, r.paredeM2)} · lajes e pisos ${icPct(r.lajeOkM2, r.lajeM2)} · portas e janelas ${r.esquadriasOk} de ${r.esquadrias}` : ""}</span>
      {ia && ia.estado === "revendo" && <IcProcessando desde={ia.desde} texto="Pode criar o projeto: ela continua, e as sugestões aparecem no desenho. Só não recarregue a página." />}
      {ia && ia.estado !== "revendo" && <span data-ic-ia={ia.estado} style={{ display: "block", marginTop: 3, fontSize: 12.5, color: pend || aplicar ? "#0474f4" : "#6b7280", fontWeight: pend || aplicar ? 600 : 400 }}>{ia.estado === "parou" ? "A análise da IA foi interrompida. Para refazer, importe o arquivo de novo." : ia.estado === "erro" ? `A IA não reviu: ${ia.erro}` : pend ? `A IA terminou: ${icPl(pend, "sugestão", "sugestões")}` : aplicar ? `${icPl(aplicar, "correção para aplicar", "correções para aplicar")}` : feitas ? `${icPl(feitas, "correção da IA aplicada", "correções da IA aplicadas")}` : (ia.sugestoes || []).length ? "Sugestões da IA vistas" : "A IA terminou e não achou nada a corrigir"}</span>}
      {aoVer && (n > 0 || pend > 0 || aplicar > 0 || icPecasDe(conf)) && <button type="button" data-ic-ver="1" onClick={aoVer} style={{ marginTop: 4, background: "none", border: "none", padding: 0, color: "#0474f4", fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>{pend || aplicar ? (n > 0 ? "Ver diferenças e sugestões" : "Ver as sugestões") : n > 0 ? "Ver as diferenças" : "Ver lado a lado em 3D"}</button>}
    </div>
  );
}
const icPct = (a, b) => (b > 0 ? `${icNum(Math.min(100, Math.floor(1000 * a / b + 0.5) / 10), a / b > 0.9995 ? 0 : 1)}%` : "—");
const IC_COR = { IFCDOOR: 0xa47148, IFCWINDOW: 0x9cc9f0, IFCSLAB: 0xbfc5cc, IFCROOF: 0xb5562f, IFCCOLUMN: 0xc4c9d0, IFCBEAM: 0xc4c9d0 };
const icCorDaPeca = (p) => (IC_ESQ.test(p.t) || p.t === "IFCBUILDINGELEMENTPROXY" && !/topogr|toposol|lote/i.test(p.n) ? (/^OC_ESQUADRIA.*Vidro$|transl|glass|:vidro/i.test(p.n) ? 0xa9cbdb : /pret[oa]|black|pvc e vidro/i.test(p.n) ? 0x2a2d31 : /branc[oa]|white/i.test(p.n) ? 0xf3f3f1 : /madeira|wood|folha [uú]nica|pivot/i.test(p.n) ? 0x9a6b42 : p.t === "IFCWINDOW" ? 0x9cc9f0 : 0x5b626b) : /telhado|roof/i.test(p.n) ? 0xb5562f : /\brua\b|asfalt/i.test(p.n) ? 0xb4b8be : /piscina/i.test(p.n) ? 0x9cd3ee : /grama|topogr|toposol|lote/i.test(p.n) ? 0xc7d3c0 : /cal[cç]ada|piso|porcelan|paviment/i.test(p.n) && p.t === "IFCSLAB" ? 0xcfc6b4 : IC_COR[p.t] || 0xe5e1d8);
// as duas cenas (arquivo e desenho), centradas na obra
function icCenas(THREE, pecas, pavimentos) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const p of pavimentos || []) for (const w of p.paredes || []) for (const q of [w.a, w.b]) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
  if (!isFinite(x0)) { x0 = y0 = -5; x1 = y1 = 5; } const cx = (x0 + x1) / 2, cz = (y0 + y1) / 2;
  const cena = () => { const s = new THREE.Scene(); s.background = new THREE.Color(0xffffff); s.add(new THREE.HemisphereLight(0xffffff, 0x888877, 0.85)); const l = new THREE.DirectionalLight(0xffffff, 0.6); l.position.set(6, 12, 4); s.add(l); return s; };
  const poe = (s, pos, cor, op, linha, teto) => { if (!pos.length) return; const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); const l = [new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: cor, side: THREE.DoubleSide, transparent: op < 1, opacity: op, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }))]; if (linha) l.push(new THREE.LineSegments(new THREE.EdgesGeometry(g, 30), new THREE.LineBasicMaterial({ color: 0x6b7280 }))); for (const o of l) { if (teto) o.userData.teto = true; s.add(o); } };
  const sA = cena(), sB = cena();
  for (const p of pecas) { const pos = new Array(p.i.length * 3); for (let k = 0; k < p.i.length; k++) { const j = p.i[k] * 3; pos[k * 3] = p.v[j] - cx; pos[k * 3 + 1] = p.v[j + 2]; pos[k * 3 + 2] = p.v[j + 1] - cz; } poe(sA, pos, icCorDaPeca(p), p.t === "IFCWINDOW" ? 0.6 : 1, p.i.length < 9000, IC_LAJE.test(p.t) && pos.every((v, k) => k % 3 !== 1 || v > 1.8)); }
  const V = (q) => [q[0] - cx, q[2], q[1] - cz], leque = (F) => { const o = []; const tri = F.length === 3 ? [[0, 1, 2]] : THREE.ShapeUtils.triangulateShape(F.map((q) => new THREE.Vector2(q[0], q[1])), []); for (const t of tri) for (const k of t) o.push(...V(F[k])); return o; };
  for (const p of icPecasDoDesenho(pavimentos)) {
    if (p.linha) continue; const cor = p.tipo === "telhado" ? 0xb5562f : p.uso === "contrapiso" ? 0xcfc6b4 : p.uso === "laje" ? 0xbfc5cc : p.uso === "rua" ? 0xb4b8be : p.uso === "piscina" ? 0x9cd3ee : p.uso === "grama" ? 0xc7d3c0 : 0xe5e1d8;
    if (p.facetas || p.faces) { poe(sB, (p.facetas || p.faces).flatMap(leque), cor, 1, (p.facetas || p.faces).length < 12, p.tipo === "telhado"); continue; }
    const P = p.pts, pos = [...leque(P.map((q) => [q.x, q.y, p.z0])), ...leque(P.map((q) => [q.x, q.y, p.z1]))]; P.forEach((a, k) => { const b = P[(k + 1) % P.length]; pos.push(...V([a.x, a.y, p.z0]), ...V([b.x, b.y, p.z0]), ...V([b.x, b.y, p.z1]), ...V([a.x, a.y, p.z0]), ...V([b.x, b.y, p.z1]), ...V([a.x, a.y, p.z1])); }); poe(sB, pos, cor, 1, true, p.uso === "laje");
  }
  for (const p of pavimentos || []) { const nv = +p.nivel || 0;
    for (const a of p.areas || []) if (a.tipo === "terreno" && a.malha) poe(sB, a.malha.f.flatMap((f) => leque(f.map((k) => [a.malha.v[k][0], a.malha.v[k][1], nv + a.malha.v[k][2]]))), 0xc7d3c0, 1, false);
    for (const w of p.paredes || []) { const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1, ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L; for (const o of w.ab || []) { if (o.tipo === "vao") continue; const q = (s) => [w.a.x + ux * s, w.a.y + uy * s], a = q(o.x - o.larg / 2), b = q(o.x + o.larg / 2), z0 = nv + (o.peit || 0), z1 = z0 + o.alt, mad = o.mat === "madeira";
      if (typeof e3Montar === "function" && tpEsq(o.tipo).cat !== "G") { for (const m of e3Montar(THREE, o, tpEsq(o.tipo).id, tpFolhas(o), mad ? "madeira" : "aluminio", w.t || 0.15, false, null)) { m.position.set((a[0] + b[0]) / 2 - cx, z0, (a[1] + b[1]) / 2 - cz); m.rotation.y = -Math.atan2(uy, ux); sB.add(m); } continue; }
      poe(sB, [[...a, z0], [...b, z0], [...b, z1], [...a, z0], [...b, z1], [...a, z1]].flatMap(V), mad ? 0xa47148 : 0x9cc9f0, mad ? 1 : 0.6, true); } }
  }
  return { sA, sB, cx, cz, tam: Math.max(x1 - x0, y1 - y0) };
}
const icLimpaCena = (s) => s.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
// duas fotos para a IA: de um lado e do outro da obra, arquivo à esquerda e desenho à direita
async function icFotos(pecas, pavimentos) {
  const THREE = await tpCarregarThree(), W = 1400, H = 560, c = document.createElement("canvas"); c.width = W; c.height = H; const r = new THREE.WebGLRenderer({ canvas: c, antialias: true, preserveDrawingBuffer: true }), out = [];
  try {
    r.setSize(W, H, false); r.setClearColor(0xffffff, 1); const { sA, sB, tam } = icCenas(THREE, pecas, pavimentos), cam = new THREE.PerspectiveCamera(38, W / 2 / H, 0.1, 600), d = Math.max(12, tam * 1.25);
    for (const th of [2.3, -0.85]) {
      cam.position.set(d * Math.sin(0.95) * Math.cos(th), 1.5 + d * Math.cos(0.95), d * Math.sin(0.95) * Math.sin(th)); cam.lookAt(0, 1.5, 0); r.setScissorTest(false); r.setViewport(0, 0, W, H); r.clear(); r.setScissorTest(true);
      [sA, sB].forEach((s, k) => { r.setViewport(k * W / 2, 0, W / 2, H); r.setScissor(k * W / 2, 0, W / 2, H); r.render(s, cam); });
      const b = await new Promise((z) => c.toBlob(z, "image/jpeg", 0.82)); if (b) out.push(b);
    }
    icLimpaCena(sA); icLimpaCena(sB);
  } finally { r.dispose(); if (r.forceContextLoss) r.forceContextLoss(); }
  return out;
}
// Duas vistas 3D com a mesma câmera: à esquerda (em cima, no celular) o arquivo, à direita o desenho
function IcVista({ pecas, pavimentos, itens, foco, aoFocar, isMobile, semTeto }) {
  const caixa = useRef(null), tela = useRef(null), T = useRef(null), marcas = useRef(null), [pronto, setPronto] = useState(false), [erro, setErro] = useState("");
  const dados = useRef({}); dados.current = { itens, foco };
  const desenhar = () => {
    const t = T.current, c = caixa.current; if (!t || !c) return; const W = c.clientWidth, H = c.clientHeight; if (!W || !H) return; const vert = isMobile, w = vert ? W : W / 2, h = vert ? H / 2 : H, R = t.r;
    if (t.W !== W || t.H !== H) { R.setSize(W, H, false); t.W = W; t.H = H; }
    const cam = t.cam; cam.aspect = w / h; cam.updateProjectionMatrix();
    cam.position.set(t.alvo.x + t.dist * Math.sin(t.phi) * Math.cos(t.theta), t.alvo.y + t.dist * Math.cos(t.phi), t.alvo.z + t.dist * Math.sin(t.phi) * Math.sin(t.theta)); cam.lookAt(t.alvo.x, t.alvo.y, t.alvo.z); cam.updateMatrixWorld();
    R.setScissorTest(false); R.setViewport(0, 0, W, H); R.clear(); R.setScissorTest(true);
    [t.sA, t.sB].forEach((s, k) => { const x = vert ? 0 : k * w, y = vert ? (1 - k) * h : 0; R.setViewport(x, y, w, h); R.setScissor(x, y, w, h); R.render(s, cam); });
    const el = marcas.current; if (el) for (const n of el.children) { const o = (dados.current.itens || []).find((i) => String(i.n) === n.dataset.n); if (!o || !o.onde) { n.style.display = "none"; continue; } const lado = +n.dataset.lado, q = lado && o.onde2 ? o.onde2 : o.onde, v = new window.THREE.Vector3(q.x - t.cx, q.z, q.y - t.cz).project(cam), px = (v.x + 1) / 2 * w, py = (1 - v.y) / 2 * h, fora = v.z > 1 || px < 8 || py < 8 || px > w - 8 || py > h - 8; n.style.display = fora ? "none" : "flex"; n.style.left = (vert ? 0 : lado * w) + px + "px"; n.style.top = (vert ? lado * h : 0) + py + "px"; }
  };
  const des = useRef(null); des.current = desenhar;
  useEffect(() => {
    let vivo = true, ro = null;
    tpCarregarThree().then((THREE) => {
      if (!vivo || !tela.current) return; const r = new THREE.WebGLRenderer({ canvas: tela.current, antialias: true }); r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); r.setClearColor(0xffffff, 1);
      const { sA, sB, cx, cz, tam } = icCenas(THREE, pecas, pavimentos);
      T.current = { r, sA, sB, cx, cz, cam: new THREE.PerspectiveCamera(38, 1, 0.1, 600), theta: 2.3, phi: 0.95, dist: Math.max(12, tam * 1.35), alvo: { x: 0, y: 1.5, z: 0 } };
      setPronto(true); des.current(); if (typeof ResizeObserver !== "undefined") { ro = new ResizeObserver(() => des.current()); ro.observe(caixa.current); }
    }).catch(() => { if (vivo) setErro("Não consegui abrir o 3D agora."); });
    return () => { vivo = false; if (ro) ro.disconnect(); const t = T.current; T.current = null; if (t) { icLimpaCena(t.sA); icLimpaCena(t.sB); t.r.dispose(); if (t.r.forceContextLoss) t.r.forceContextLoss(); } };
  }, [pecas, pavimentos]);
  useEffect(() => { des.current(); }, [itens, foco, pronto, isMobile]);
  // sugestão aberta: telhado e laje somem, para a porta ou a parede aparecer
  useEffect(() => { const t = T.current; if (!t) return; for (const s of [t.sA, t.sB]) s.traverse((o) => { if (o.userData && o.userData.teto) o.visible = !semTeto; }); des.current(); }, [semTeto, pronto]);
  // foco num item: a câmera vai até ele
  useEffect(() => { const t = T.current, o = (itens || []).find((i) => i.n === foco); if (!t || !o || !o.onde) return; const de = { ...t.alvo, d: t.dist }, para = { x: o.onde.x - t.cx, y: o.onde.z, z: o.onde.y - t.cz, d: 18 }, t0 = Date.now(); let id = 0;
    const passo = () => { const k = Math.min(1, (Date.now() - t0) / 350), e = k * (2 - k); t.alvo = { x: de.x + (para.x - de.x) * e, y: de.y + (para.y - de.y) * e, z: de.z + (para.z - de.z) * e }; t.dist = de.d + (para.d - de.d) * e; des.current(); if (k < 1) id = requestAnimationFrame(passo); }; id = requestAnimationFrame(passo); return () => cancelAnimationFrame(id); }, [foco, pronto]);
  // girar (arrastar), mover (botão direito ou dois dedos) e aproximar (roda ou pinça)
  useEffect(() => {
    const c = caixa.current; if (!c) return; const dedos = new Map(); let ult = null;
    const meio = () => { const l = [...dedos.values()]; return { x: l.reduce((s, p) => s + p.x, 0) / l.length, y: l.reduce((s, p) => s + p.y, 0) / l.length, d: l.length > 1 ? Math.hypot(l[0].x - l[1].x, l[0].y - l[1].y) : 0, n: l.length }; };
    const desce = (e) => { if (e.target.closest && e.target.closest("button")) return; dedos.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { c.setPointerCapture(e.pointerId); } catch (x) { /* sem captura */ } ult = { ...meio(), dir: e.button === 2 || e.shiftKey }; };
    const move = (e) => { const t = T.current; if (!t || !dedos.has(e.pointerId) || !ult) return; dedos.set(e.pointerId, { x: e.clientX, y: e.clientY }); const m = meio(); if (m.n !== ult.n) { ult = { ...m, dir: ult.dir }; return; } const dx = m.x - ult.x, dy = m.y - ult.y;
      if (m.n > 1 || ult.dir) { const k = t.dist * 0.0015, s = Math.sin(t.theta), q = Math.cos(t.theta); t.alvo = { x: t.alvo.x + (s * dx - q * dy) * k, y: t.alvo.y, z: t.alvo.z + (-q * dx - s * dy) * k }; if (m.d && ult.d) t.dist = Math.min(200, Math.max(3, t.dist * ult.d / m.d)); } else { t.theta += dx * 0.007; t.phi = Math.min(1.55, Math.max(0.05, t.phi - dy * 0.007)); }
      ult = { ...m, dir: ult.dir }; des.current(); };
    const sobe = (e) => { dedos.delete(e.pointerId); ult = dedos.size ? { ...meio(), dir: false } : null; };
    const roda = (e) => { const t = T.current; if (!t) return; e.preventDefault(); t.dist = Math.min(200, Math.max(3, t.dist * (e.deltaY < 0 ? 0.9 : 1.1))); des.current(); }, menu = (e) => e.preventDefault();
    c.addEventListener("pointerdown", desce); c.addEventListener("pointermove", move); c.addEventListener("pointerup", sobe); c.addEventListener("pointercancel", sobe); c.addEventListener("wheel", roda, { passive: false }); c.addEventListener("contextmenu", menu);
    return () => { c.removeEventListener("pointerdown", desce); c.removeEventListener("pointermove", move); c.removeEventListener("pointerup", sobe); c.removeEventListener("pointercancel", sobe); c.removeEventListener("wheel", roda); c.removeEventListener("contextmenu", menu); };
  }, []);
  const rot = { position: "absolute", fontSize: 12, fontWeight: 700, background: "rgba(255,255,255,0.9)", padding: "3px 8px", borderRadius: 6, pointerEvents: "none" };
  return (
    <div ref={caixa} data-ic-vista={pronto ? "pronta" : "abrindo"} style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden", touchAction: "none", cursor: "grab", background: "#fff" }}>
      <canvas ref={tela} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }} />
      <div style={{ position: "absolute", background: "#d1d5db", ...(isMobile ? { left: 0, right: 0, top: "50%", height: 1 } : { top: 0, bottom: 0, left: "50%", width: 1 }) }} />
      <span style={{ ...rot, left: 8, top: 8, color: "#111827" }}>Arquivo IFC</span>
      <span style={{ ...rot, color: "#0474f4", ...(isMobile ? { left: 8, top: "calc(50% + 8px)" } : { left: "calc(50% + 8px)", top: 8 }) }}>No VICKE</span>
      <div ref={marcas}>{(itens || []).slice(0, 40).flatMap((i) => [0, 1].map((l) => (
        <button key={i.n + "-" + l} type="button" data-n={i.n} data-lado={l} onClick={() => aoFocar(i.n)} aria-label={`Diferença ${i.n}`}
          style={{ position: "absolute", display: "none", transform: "translate(-50%,-50%)", width: 24, height: 24, borderRadius: 999, alignItems: "center", justifyContent: "center", border: "2px solid #fff", background: i.azul ? "#0474f4" : i.grave ? "#dc2626" : "#4b5563", color: "#fff", fontSize: 11, fontWeight: 700, padding: 0, cursor: "pointer", fontFamily: "inherit", boxShadow: foco === i.n ? "0 0 0 3px #0474f4" : "0 1px 3px rgba(0,0,0,0.3)" }}>{i.azul ? "" : i.n}</button>)))}</div>
      {!pronto && <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, color: "#6b7280" }}>{erro || "Abrindo a comparação…"}</div>}
    </div>
  );
}
// A janela da conferência: as duas vistas, a lista numerada e a decisão
function IcJanela({ conf, pavimentos, isMobile, aoFechar, aoSeguir, aoRefazer, aoMudar, aoCorrigir }) {
  const [foco, setFoco] = useState(null), pecas = icPecasDe(conf), itens = conf.itens || [], bloq = icBloqueia(conf), r = conf.resumo;
  const pavs = useMemo(() => pavimentos, [conf.em, conf.refeito]);
  const ia = conf.ia || null, sugs = (ia && ia.estado === "pronta" && ia.sugestoes) || [], aplicar = icParaAplicar(conf), [vendo, setVendo] = useState(null), [ocupado, setOcupado] = useState(""), [erro, setErro] = useState("");
  // a sugestão aberta mostra em azul, nas duas vistas, onde estão as peças daquele tipo
  const marcas = useMemo(() => { const s = sugs.find((q) => q.id === vendo); if (!s || !pecas) return null; const da = { parede: IC_PAREDE, piso: IC_LAJE, telha: IC_LAJE, porta: /^IFCDOOR$/, janela: /^IFCWINDOW$/ }[s.classe]; if (!da) return null;
    return pecas.filter((p) => da.test(p.t) && ifcChave(s.classe, p.n) === s.chave).slice(0, 20).map((p, k) => { let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity; for (let i = 0; i < p.v.length; i += 3) { x0 = Math.min(x0, p.v[i]); x1 = Math.max(x1, p.v[i]); y0 = Math.min(y0, p.v[i + 1]); y1 = Math.max(y1, p.v[i + 1]); z0 = Math.min(z0, p.v[i + 2]); z1 = Math.max(z1, p.v[i + 2]); } return { n: vendo + "-" + k, azul: true, onde: { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2 } }; }); }, [vendo, pecas]);
  const decidir = (id, d) => aoMudar && aoMudar((c) => (c && c.ia ? { ...c, ia: { ...c.ia, sugestoes: c.ia.sugestoes.map((s) => (s.id === id && !s.aplicada ? { ...s, decisao: s.decisao === d ? undefined : d } : s)) } } : c));
  const aplicarTudo = async () => { setErro(""); setOcupado("Aplicando as correções…"); try { await aoCorrigir(conf); setVendo(null); } catch (e) { setErro((e && e.message) || "Não consegui aplicar."); } setOcupado(""); };
  const bt = { border: "1px solid #d1d5db", background: "#fff", color: "#111827", borderRadius: 8, padding: "9px 14px", fontSize: 13.5, cursor: "pointer", fontFamily: "inherit", minHeight: 38 };
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 40, background: "rgba(0,0,0,0.45)", display: "flex", alignItems: "center", justifyContent: "center", padding: isMobile ? 0 : 16 }}>
      <div role="dialog" aria-modal="true" aria-label="Conferência do IFC" data-ic-janela="1" style={{ background: "#fff", borderRadius: isMobile ? 0 : 12, width: "100%", maxWidth: 1400, height: isMobile ? "100%" : "92vh", display: "flex", flexDirection: "column", overflow: "hidden", boxShadow: "0 10px 30px rgba(0,0,0,0.25)" }}>
        <div style={{ padding: isMobile ? "12px 14px" : "14px 18px", borderBottom: "1px solid #e5e7eb", display: "flex", gap: 12, alignItems: "flex-start", justifyContent: "space-between" }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 17, fontWeight: 700, color: "#111827" }}>Conferência do IFC</div>
            <div style={{ fontSize: 13, color: conf.graves && !conf.aceito ? "#b91c1c" : "#4b5563", lineHeight: 1.45 }}>{!itens.length ? "O desenho bate com o arquivo." : conf.graves ? `${icResumoGraves(conf)}${conf.total > conf.graves ? `, mais ${icPl(conf.total - conf.graves, "ponto pequeno", "pontos pequenos")}` : ""}.` : itens.every((i) => i.imperm || i.tipo === "reposta" || i.tipo === "moldura") ? "O desenho bate com o arquivo." : `${icPl(conf.total || itens.length, "diferença pequena", "diferenças pequenas")} entre o arquivo e o desenho.`}</div>
            {r && <div style={{ fontSize: 12, color: "#6b7280", marginTop: 2 }}>Bate com o arquivo: paredes {icPct(r.paredeOkM2, r.paredeM2)} · lajes e pisos {icPct(r.lajeOkM2, r.lajeM2)} · portas e janelas {r.esquadriasOk} de {r.esquadrias}</div>}
          </div>
          <button type="button" style={{ ...bt, flexShrink: 0 }} onClick={aoFechar}>Fechar</button>
        </div>
        <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: isMobile ? "column" : "row" }}>
          <div style={{ ...(isMobile ? { height: itens.length || sugs.length ? "40%" : "78%", flexShrink: 0, borderBottom: "1px solid #e5e7eb" } : { flex: 1, minWidth: 0 }) }}>
            {pecas ? <IcVista key={conf.em + (conf.refeito || "")} semTeto={!!(marcas && marcas.length)} pecas={pecas} pavimentos={pavs} itens={marcas && marcas.length ? marcas : itens} foco={marcas && marcas.length ? vendo + "-0" : foco} aoFocar={marcas && marcas.length ? () => {} : setFoco} isMobile={isMobile} />
              : <div style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, textAlign: "center", fontSize: 13, color: "#6b7280", lineHeight: 1.5 }}>As imagens lado a lado aparecem logo depois de importar. Para vê-las de novo, importe o arquivo outra vez em Arquivos IFC.</div>}
          </div>
          <div data-ic-lista="1" style={{ ...(isMobile ? { flex: 1, minHeight: 0 } : { width: 370, borderLeft: "1px solid #e5e7eb" }), overflowY: "auto" }}>
            {ia && ia.estado !== "parou" && <div style={{ padding: "10px 14px", borderBottom: "1px solid #f0f2f5", background: "#f6f9ff" }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: "#111827" }}>{sugs.length ? `Sugestões da IA (${sugs.length})` : "Revisão da IA"}</div>
              <div style={{ fontSize: 12, color: "#4b5563", lineHeight: 1.45 }}>{ia.estado === "revendo" ? <IcProcessando desde={ia.desde} texto="As sugestões aparecem aqui." /> : ia.estado === "erro" ? ia.erro : sugs.length ? "Ela só diz o que a peça é; as medidas vêm do arquivo. Nada muda sem você." : ia.resumo || "Nada a corrigir."}</div>
              {ia.estado === "erro" && pecas && aoMudar && <button type="button" style={{ ...bt, marginTop: 6, minHeight: 32, padding: "5px 10px", fontSize: 12.5 }} onClick={() => { icPedirIA(conf, pavs); aoMudar((c) => ({ ...c, ia: { estado: "revendo", desde: Date.now() } })); }}>Tentar de novo</button>}
            </div>}
            {sugs.map((s) => { const pq = { flex: 1, minHeight: 34, padding: "6px 8px", fontSize: 12.5, borderRadius: 8, cursor: s.aplicada ? "default" : "pointer", fontFamily: "inherit" }, on = (d) => s.decisao === d; return (
              <div key={s.id} data-ic-sug={s.aplicada ? "aplicada" : s.decisao || "aberta"} style={{ padding: "10px 14px", borderBottom: "1px solid #f0f2f5", background: vendo === s.id ? "#eef5ff" : "#fff" }}>
                <button type="button" onClick={() => { setFoco(null); setVendo(vendo === s.id ? null : s.id); }} style={{ display: "block", width: "100%", textAlign: "left", background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: "inherit" }}>
                  <span style={{ display: "block", fontSize: 13.5, fontWeight: 600, color: "#111827", overflowWrap: "anywhere" }}>{icNome(s.nome, s.nome)}</span>
                  <span style={{ display: "block", fontSize: 12, color: "#6b7280" }}>{icPl(s.n, "peça", "peças")}{s.m2 > 0 ? ` · ${icNum(s.m2)} m²` : ""}{s.certeza !== "alta" ? ` · certeza ${s.certeza === "media" ? "média" : "baixa"}` : ""}</span>
                  <span style={{ display: "block", fontSize: 13, color: "#111827", margin: "4px 0 2px", lineHeight: 1.45 }}><span style={{ color: "#6b7280" }}>{icRotulo(s.classe, s.atual, s.matAtual)}</span> → <span style={{ fontWeight: 600, color: "#0474f4" }}>{icRotulo(s.classe, s.destino, s.material || s.matAtual)}</span></span>
                  <span style={{ display: "block", fontSize: 12.5, color: "#4b5563", lineHeight: 1.45 }}>{s.motivo}</span>
                  {(() => { const t = icOndeFica(pavimentos, s.nome); return t ? <span data-ic-onde="1" style={{ display: "block", fontSize: 12.5, color: "#111827", lineHeight: 1.45, marginTop: 2 }}>Fica: {t}.</span> : null; })()}
                </button>
                {s.aplicada ? <div style={{ fontSize: 12.5, color: "#0474f4", fontWeight: 600, marginTop: 6 }}>Aplicada</div> : aoMudar && <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                  <button type="button" data-ic-corrigir="1" aria-pressed={on("corrigir")} onClick={() => decidir(s.id, "corrigir")} style={{ ...pq, border: "1px solid #0474f4", background: on("corrigir") ? "#0474f4" : "#fff", color: on("corrigir") ? "#fff" : "#0474f4", fontWeight: 600 }}>Corrigir</button>
                  <button type="button" data-ic-deixar="1" aria-pressed={on("deixar")} onClick={() => decidir(s.id, "deixar")} style={{ ...pq, border: `1px solid ${on("deixar") ? "#111827" : "#d1d5db"}`, background: on("deixar") ? "#111827" : "#fff", color: on("deixar") ? "#fff" : "#374151" }}>Deixar como está</button>
                </div>}
              </div>); })}
            {((ia && ia.esquecidas) || []).length > 0 && <div data-ic-esquecidas="1" style={{ padding: "10px 14px", borderBottom: "1px solid #f0f2f5" }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: "#111827" }}>A IA acha que ficou de fora</div>
              {ia.esquecidas.map((e, k) => <div key={k} style={{ fontSize: 12.5, color: "#4b5563", lineHeight: 1.45, marginTop: 4 }}><span style={{ fontWeight: 600, color: "#111827" }}>{e.nome}{e.n > 1 ? ` (${e.n})` : ""}</span>: {e.motivo}</div>)}
              <div style={{ fontSize: 12, color: "#6b7280", lineHeight: 1.45, marginTop: 4 }}>Está no arquivo, mas não entra no desenho nem no orçamento.</div>
            </div>}
            {(sugs.length > 0 || ((ia && ia.esquecidas) || []).length > 0) && itens.length > 0 && <div style={{ padding: "10px 14px", fontSize: 13, fontWeight: 700, color: "#111827", background: "#f6f9ff", borderBottom: "1px solid #f0f2f5" }}>Diferenças ({conf.total || itens.length})</div>}
            {itens.map((i) => (<div key={i.n}>
              <button type="button" onClick={() => { setVendo(null); setFoco(foco === i.n ? null : i.n); }} style={{ display: "flex", gap: 10, width: "100%", textAlign: "left", background: foco === i.n ? "#eef5ff" : "#fff", border: "none", borderBottom: "1px solid #f0f2f5", padding: "10px 14px", cursor: "pointer", fontFamily: "inherit" }}>
                <span style={{ flexShrink: 0, width: 24, height: 24, borderRadius: 999, background: i.grave ? "#dc2626" : "#4b5563", color: "#fff", fontSize: 11, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center" }}>{i.n}</span>
                <span style={{ minWidth: 0 }}><span style={{ display: "block", fontSize: 13.5, fontWeight: 600, color: "#111827" }}>{i.titulo}</span><span style={{ display: "block", fontSize: 12.5, color: "#4b5563", lineHeight: 1.45, overflowWrap: "anywhere" }}>{i.texto}{(() => { const t = icComodoEm(pavimentos, i.onde); return t ? ` Fica em: ${t}.` : ""; })()}</span></span>
              </button>
              {i.tipo === "descoberta" && <div style={{ padding: "0 14px 12px 48px", borderBottom: "1px solid #f0f2f5", marginTop: -1, background: foco === i.n ? "#eef5ff" : "#fff" }}>
                <div style={{ fontSize: 12.5, color: "#4b5563", lineHeight: 1.45 }}>{i.imperm ? "Laje impermeabilizada. A impermeabilização dela ainda não entra sozinha no orçamento: lance na obra." : "Se o telhado existe no projeto, ele não veio na exportação: confira no Revit e exporte o IFC de novo."}</div>
                {aoMudar && <button type="button" data-ic-imperm={i.imperm ? "1" : "0"} onClick={() => aoMudar((c) => icMarcarLaje(c, i.n, !i.imperm))} style={{ ...bt, marginTop: 6, minHeight: 34, padding: "6px 12px", fontSize: 12.5 }}>{i.imperm ? "Não é: falta o telhado" : "É laje impermeabilizada"}</button>}
              </div>}
            </div>))}
            {conf.total > itens.length && <div style={{ padding: "10px 14px", fontSize: 12, color: "#6b7280" }}>E mais {icPl(conf.total - itens.length, "diferença", "diferenças")}.</div>}
            {!itens.length && <div style={{ padding: 16, fontSize: 13, color: "#4b5563", lineHeight: 1.5 }}>Nenhuma diferença. As duas vistas giram juntas: arraste para girar, {isMobile ? "use dois dedos para mover e aproximar" : "use a roda para aproximar e o botão direito para mover"}.</div>}
          </div>
        </div>
        <div style={{ padding: isMobile ? "10px 14px" : "12px 18px", borderTop: "1px solid #e5e7eb", display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", justifyContent: "flex-end" }}>
          <span style={{ flex: "1 1 220px", fontSize: 12.5, color: "#4b5563", lineHeight: 1.45 }}>{bloq ? (aoSeguir ? "O orçamento da obra não recebe este desenho até você decidir." : "Depois de criar o projeto, o orçamento fica parado até você decidir.") : conf.aceito ? `Liberado${conf.aceito.quem ? ` por ${conf.aceito.quem}` : ""} em ${new Date(conf.aceito.em).toLocaleDateString("pt-BR")}.` : ""}</span>
          {erro && <span style={{ flexBasis: "100%", fontSize: 12.5, color: "#b91c1c" }}>{erro}</span>}
          {aplicar.length > 0 && aoCorrigir && (pecas ? <button type="button" data-ic-aplicar="1" disabled={!!ocupado} onClick={aplicarTudo} style={{ ...bt, background: "#0474f4", borderColor: "#0474f4", color: "#fff", fontWeight: 600 }}>{ocupado || `Aplicar ${icPl(aplicar.length, "correção", "correções")}`}</button> : <span style={{ fontSize: 12.5, color: "#4b5563" }}>Para aplicar, importe o arquivo de novo.</span>)}
          {aoRefazer && pecas && itens.length > 0 && <button type="button" data-ic-refazer="1" style={bt} onClick={aoRefazer}>Conferir de novo</button>}
          {bloq && aoSeguir && <button type="button" data-ic-seguir="1" style={{ ...bt, background: "#111827", borderColor: "#111827", color: "#fff" }} onClick={aoSeguir}>Seguir mesmo assim</button>}
        </div>
      </div>
    </div>
  );
}
