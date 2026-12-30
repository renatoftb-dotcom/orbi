// estrutural-prancha.jsx — detalhamento da armação e pranchas do Estrutural em PDF.
// Usa o cálculo de estrutural.jsx (esCalcularEstrutura). epDetalhar: JS puro, só dados
// (testado em estrutural-prancha.test.mjs). epPdf: desenha as folhas com o jsPDF.
// Regras: NBR 6118:2026, 9.4 e 9.5 (ancoragem e emenda), 18.2 e 18.3 (vigas), 18.4 (pilares),
// 22.6 e 22.7 (sapatas e blocos). Ver docs/SPEC-ESTRUTURAL.md, "Pranchas".
const epF = (n, c = 2) => (+n || 0).toLocaleString("pt-BR", { minimumFractionDigits: c, maximumFractionDigits: c });
const epCm = (m) => Math.round(m * 100), epBit = (d) => String(d).replace(".", ","), epTeto = (m) => Math.ceil(m * 100 - 1e-6) / 100;
// comprimento de ancoragem básico (m), CA-50 nervurada; ma = má aderência (barra de cima, 9.3.1)
function epLb(d, fck, ma) { const C = esConcreto(fck); return Math.max(25, C.fyd / (4 * 2.25 * (ma ? 0.7 : 1) * C.fctd)) * d / 1000; }
// barra de cima: má aderência se passar de 30 cm do fundo (h < 60 cm) ou ficar nos 30 cm de cima (h ≥ 60 cm)
const epMa = (h, c) => (h >= 0.60 ? true : h - c > 0.30);
// posições (N1, N2…): barras iguais em bitola, forma e comprimento levam o mesmo número
function epPosicoes() {
  const l = [];
  return { l, add(p) { const comp = epTeto(p.comp), k = `${p.d}|${epCm(comp)}|${p.forma}`; let x = l.find((q) => q.k === k); if (!x) { x = { k, N: l.length + 1, d: p.d, comp, forma: p.forma, n: 0 }; l.push(x); } x.n += p.n * (p.vezes || 1); return { ...p, comp, N: x.N }; } };
}
const epGrupos = (itens, chave) => { const m = new Map(); for (const x of itens) { const k = chave(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return [...m.values()]; };
const epPorCamada = (b, c, d) => { const f = d / 1000, ah = Math.max(0.02, f, 1.2 * ES_DIM.agregado); return Math.max(2, Math.floor((b - 2 * c - 0.01 + ah) / (f + ah))); };
// o mesmo pilar no pavimento de cima ou de baixo: pela posição (o número pode mudar de um para o outro)
const epMesmoPilar = (p, lista) => (lista || []).find((q) => !q.broca && esDist(p.no || p, q.no || q) < 0.35) || null;
// as fontes do PDF não têm letra grega nem alguns sinais
const epPdfTxt = (t) => String(t).replace(/γz/g, "gama-z").replace(/γ/g, "gama").replace(/[φϕ]/g, "Ø").replace(/α/g, "alfa").replace(/λ/g, "lambda").replace(/ρ/g, "taxa").replace(/σ/g, "tensão ").replace(/τ/g, "tensão ").replace(/ψ/g, "psi").replace(/≤/g, "até").replace(/≥/g, "no mínimo").replace(/∞/g, "infinito").replace(/→/g, "para").replace(/−/g, "-").replace(/ℓ/g, "L").replace(/[₀-₉]/g, (c) => String(c.charCodeAt(0) - 0x2080));
const EP_GANCHO_EST = 0.15;   // os dois ganchos de 135° do estribo (9.4.6.1): ponta de 5 cm mais a dobra

// ---------- vigas ----------
// uma linha = os tramos alinhados que se encontram no mesmo apoio
function epVigasDoPav(pv, dimPav, lanc, P, baldrame) {
  const cob = (baldrame ? ES_NBR.cobrimento.contatoSolo : ES_NBR.cobrimento.vigaPilar)[P.caa] / 1000, C = esConcreto(P.fck);
  const ts = pv.tramos.filter((t) => !!t.baldrame === baldrame && t.L > 0.05 && t.a && dimPav.vigas[t.ids[0]] && dimPav.vigas[t.ids[0]].barras);
  const linhas = [];
  for (const lin of esLinhasDeTramos(ts)) {
    let ord = lin; const ini = (x) => (x.inv ? ts[x.i].b : ts[x.i].a), fim = (x) => (x.inv ? ts[x.i].a : ts[x.i].b);
    const p0 = ini(lin[0]), p1 = fim(lin[lin.length - 1]), hor = Math.abs(p1.x - p0.x) >= Math.abs(p1.y - p0.y);
    if (hor ? p1.x < p0.x : p1.y < p0.y) ord = lin.slice().reverse().map((x) => ({ ...x, inv: !x.inv }));
    const o0 = ini(ord[0]), oN = fim(ord[ord.length - 1]), LT = esDist(o0, oN) || 1, u = { x: (oN.x - o0.x) / LT, y: (oN.y - o0.y) / LT };
    // apoio no ponto q (posição s na linha): faces ao longo da viga
    const apoio = (t, lado, s, q) => {
      if (t.livre === lado) return { tipo: "livre", nome: "", s, e: s, d: s };
      const pl = lanc.pilares.find((p) => p.id === t["apoio" + lado]);
      if (pl) { const ps = esCantosPilar(pl).map((c) => (c.x - o0.x) * u.x + (c.y - o0.y) * u.y); return { tipo: "pilar", nome: pl.id, s, e: Math.min(...ps), d: Math.max(...ps) }; }
      const no = t["no" + lado], vg = lanc.vigas.find((v) => (no ? v.id === no : !!v.baldrame === baldrame && !t.ids.includes(v.id) && esPontoNoSeg(q, v.a, v.b).d < 0.12)), w = vg ? vg.b_ : P.viga.b;
      return { tipo: "viga", nome: vg ? vg.id : "", s, e: s - w / 2, d: s + w / 2 };
    };
    const vaos = [], apoios = []; let s = 0;
    ord.forEach((x, m) => {
      const t = ts[x.i], r = dimPav.vigas[t.ids[0]], A = x.inv ? "B" : "A", B = x.inv ? "A" : "B";
      if (!m) apoios.push(apoio(t, A, 0, ini(x)));
      const V = (l) => ES_DIM.gamaF * ((t["R" + l] || {}).g + (t["R" + l] || {}).q || 0) + (r.Mw ? ES_DIM.gamaF * (r.Mw.A + r.Mw.B) / t.L : 0);
      vaos.push({ t, r, s0: s, s1: s + t.L, L: t.L, b: r.b, h: r.h, ids: t.ids, VA: V(A), VB: V(B), negA: r["Mneg" + A] || 0, negB: r["Mneg" + B] || 0, x0A: r["x0" + A] || 0, x0B: r["x0" + B] || 0,
        cargas: (t.pontosTodos || []).filter((p) => !p.de && p.g + p.q > 1).map((p) => ({ s: s + (x.inv ? t.L - p.t : p.t), P: p.g + p.q })),
        furos: (r.furos || []).map((q) => ({ ...q, s: s + (x.inv ? t.L - q.s : q.s) })) });
      s += t.L; apoios.push(apoio(t, B, s, fim(x)));
    });
    linhas.push({ nome: vaos.map((v) => v.ids.join("+")).join(" · "), baldrame, cob, C, vaos, apoios, L: s, hor });
  }
  return linhas;
}
// barras de uma linha de vigas (medidas ao longo da linha, em metros)
function epArmarViga(lv, P) {
  const { cob: c, C, vaos, apoios } = lv, fyd = C.fyd * 1000, fctd = C.fctd * 1000, av = [], pos = [], neg = [], porta = [], est = [], pele = [], gramp = [];
  const N = vaos.length, al = (v, V) => { const d = v.r.d, Vc = 0.6 * fctd * v.b * d; return V > Vc ? Math.min(d, Math.max(0.5 * d, d * V / (2 * (V - Vc)))) : d; };
  vaos.forEach((v, i) => {
    const br = v.r.barras, f = br.d / 1000, lb = epLb(br.d, P.fck, false), E = apoios[i], D = apoios[i + 1], corp = c + 0.005;
    // positiva: no apoio de ponta, até a face de fora com gancho; no interno, passa e emenda sobre o apoio
    const ponta = (ap, lado, V) => {
      const sg = lado === "A" ? -1 : 1, extremo = lado === "A" ? i === 0 : i === N - 1;
      if (ap.tipo === "livre") return { s: ap.s - sg * corp, g: 0 };
      if (!extremo) { const face = lado === "A" ? ap.d : ap.e, pas = Math.max(sg * (face - ap.s) + 10 * f + (lado === "A" ? ap.d - ap.e : ap.d - ap.e), Math.max(0.6 * lb, 15 * f, 0.20) / 2); return { s: ap.s + sg * pas, g: 0 }; }
      const fora = lado === "A" ? ap.e : ap.d, face = lado === "A" ? ap.d : ap.e, disp = Math.abs(face - fora) - corp;
      const AsV = al(v, V) / v.r.d * V / fyd, alfa = c >= 3 * f - 1e-9 ? 0.7 : 1, nec = Math.max(alfa * lb * Math.min(1, AsV / br.area), 0.3 * lb, 10 * f, 0.10), geo = Math.max(2.5 * f + 5.5 * f, 0.06);
      if (disp < geo - 1e-9) av.push(`${v.ids.join("+")}: apoio ${ap.nome} estreito para o gancho Ø${epBit(br.d)} (${epF(disp * 100, 1)} cm; a norma pede ${epF(geo * 100, 1)} cm). Use bitola menor ou apoio mais largo`);
      const falta = AsV - br.area * Math.min(1, disp / (alfa * lb));
      if (disp < nec - 1e-9 && falta > 1e-7) { const n = Math.ceil(falta / (2 * esAreaBarra(8)) - 1e-9); gramp.push({ n, d: 8, s: ap.s, lado, comp: 2 * (disp + 2 * epLb(8, P.fck, false)) + v.b - 2 * corp, forma: "grampo", vao: i }); }
      return { s: fora - sg * corp, g: Math.min(v.h - 2 * corp, 12 * f) };
    };
    const a = ponta(E, "A", v.VA), b = ponta(D, "B", v.VB);
    pos.push({ n: br.n, d: br.d, s0: a.s, s1: b.s, g0: a.g, g1: b.g, comp: b.s - a.s + a.g + b.g, forma: a.g && b.g ? "U" : a.g || b.g ? "L" : "reta", vao: i, camadas: br.camadas });
    porta.push({ n: 2, d: 6.3, s0: E.s - 0.10, s1: D.s + 0.10, comp: v.L + 0.20, forma: "reta", vao: i });
    // estribos: de face a face; mais a suspensão onde outra viga apoia (18.3.6, toda na viga de apoio)
    const Lc = Math.max(0.1, D.e - E.d), se = v.r.estribo, nE = Math.ceil(Lc / se.s - 1e-9) + 1, A2 = 2 * esAreaBarra(se.d); let nS = 0;
    for (const q of v.cargas) if (q.s > E.d + 0.05 && q.s < D.e - 0.05) nS += Math.ceil(ES_DIM.gamaF * q.P / (ES_DIM.fywd * 1000) / A2 - 1e-9);
    const nF = 2 * v.furos.length; est.push({ n: nE + nS + nF, nE, nS, nF, d: se.d, passo: se.s, s0: E.d, s1: D.e, bi: v.b - 2 * c, hi: v.h - 2 * c, comp: 2 * (v.b - 2 * c) + 2 * (v.h - 2 * c) + EP_GANCHO_EST, forma: "estribo", vao: i });
    // pele (17.3.5.2.3): acima de 60 cm, 0,10 % da alma em cada face, passo até 20 cm e d/3
    if (v.h > 0.60 + 1e-9) { const pas = Math.min(0.20, v.r.d / 3), nf = Math.max(1, Math.ceil((v.h - 0.10) / pas) - 1), d = [6.3, 8, 10].find((x) => nf * esAreaBarra(x) >= 0.001 * v.b * v.h) || 10; pele.push({ n: 2 * nf, d, s0: E.s - 0.10, s1: D.s + 0.10, comp: v.L + 0.20, forma: "reta", vao: i }); }
  });
  // negativas: uma por apoio, com a maior armadura dos dois lados
  apoios.forEach((ap, i) => {
    const e = vaos[i - 1], d = vaos[i], cand = [[e, "B"], [d, "A"]].filter(([v, l]) => v && v["neg" + l] > 0.5 && v.r.barrasNeg);
    if (!cand.length || ap.tipo === "livre") return;
    const br = cand.map(([v]) => v.r.barrasNeg).sort((x, y) => y.area - x.area)[0], f = br.d / 1000, corp = c + 0.005;
    const lado = (v, l) => {
      if (!v) return null; const V = l === "A" ? v.VA : v.VB, lb = epLb(br.d, P.fck, epMa(v.h, corp)), a = al(v, V);
      const temM = v["neg" + l] > 0.5; let q = temM ? Math.max(v["x0" + l] + a + 10 * f, a + lb) : lb;
      const outro = apoios[l === "A" ? i + 1 : i - 1]; if (outro && outro.tipo === "livre") return { q: v.L - corp, g: Math.min(v.h - 2 * corp, 12 * f) };   // balanço: vai até a ponta
      return { q: Math.min(q, v.L + 0.05), g: 0 };
    };
    const E = lado(e, "B"), D = lado(d, "A"), fora = (sg) => { const v = e || d, face = sg < 0 ? ap.e : ap.d, dentro = sg < 0 ? ap.d : ap.e, disp = Math.abs(face - dentro) - corp, lb = epLb(br.d, P.fck, epMa(v.h, corp)); return { s: face - sg * corp, g: epTeto(Math.max(Math.min(v.h - 2 * corp, 12 * f), Math.min(lb * 0.7, lb) - disp)) }; };
    const a = E ? { s: ap.s - E.q, g: E.g } : fora(-1), b = D ? { s: ap.s + D.q, g: D.g } : fora(1);
    neg.push({ n: br.n, d: br.d, s0: a.s, s1: b.s, g0: a.g, g1: b.g, comp: b.s - a.s + a.g + b.g, forma: a.g && b.g ? "U" : a.g || b.g ? "L" : "reta", apoio: i, camadas: br.camadas });
  });
  return { pos, neg, porta, est, pele, gramp, avisos: av };
}

// ---------- pilares ----------
// posição das barras na seção (b × h, com h o lado maior): cantos e pares nas faces compridas
function epBarrasPilar(n, b, h, c, dt, d) {
  const m = c + dt / 1000 + d / 2000, X = h / 2 - m, Y = b / 2 - m, q = [[-X, -Y], [X, -Y], [X, Y], [-X, Y]]; let r = n - 4;
  const quad = Math.abs(h - b) < 0.02; let nx = quad ? Math.ceil(r / 4) : Math.floor(r / 2), ny = quad ? Math.floor(r / 2) - nx : 0; if (nx < 0) nx = 0; if (ny < 0) ny = 0;
  for (let i = 1; i <= nx; i++) { const x = -X + 2 * X * i / (nx + 1); q.push([x, -Y], [x, Y]); }
  for (let i = 1; i <= ny; i++) { const y = -Y + 2 * Y * i / (ny + 1); q.push([-X, y], [X, y]); }
  // grampos (18.2.4): barra fora dos 20φt do canto, ou mais de duas nesse trecho
  const lim = 20 * dt / 1000, passo = (L, k) => 2 * L / (k + 1); let g = [];
  if (nx) for (let i = 1; i <= nx; i++) { const x = passo(X, nx) * i; if (Math.min(x, 2 * X - x) > lim + 1e-9) g.push({ x: -X + x, dir: "b" }); }
  if (ny) for (let i = 1; i <= ny; i++) { const y = passo(Y, ny) * i; if (Math.min(y, 2 * Y - y) > lim + 1e-9) g.push({ y: -Y + y, dir: "h" }); }
  return { q: q.slice(0, n), g, X, Y, esp: nx ? passo(X, nx) : 2 * X };
}
function epPilaresDoPav(k, calc, P, reg) {
  const lanc = calc.lanc, L = lanc[k], dim = calc.dim.pavimentos[k], c = ES_NBR.cobrimento.vigaPilar[P.caa] / 1000, itens = [];
  for (const p of L.pilares) {
    const r = dim.pilares[p.id]; if (p.broca || !r || !r.barras) continue;
    const lance = (p.topo != null ? p.topo : 2.8) - (p.base || 0), segue = !!epMesmoPilar(p, (lanc[k + 1] || {}).pilares);
    const em = segue ? esAncoragemArranque({ barras: r.barras, As: r.As }, P.fck).emenda : 0;
    itens.push({ id: p.id, b: r.b, h: r.h, lance, segue, em, br: r.barras, est: r.estribo });
  }
  return epGrupos(itens, (x) => [epCm(x.b), epCm(x.h), epCm(x.lance), x.segue, epCm(x.em), x.br.n, x.br.d, x.est.d, epCm(x.est.s)].join("|")).map((g) => {
    const x = g[0], v = g.length, dis = epBarrasPilar(x.br.n, x.b, x.h, c, x.est.d, x.br.d), nE = Math.ceil(x.lance / x.est.s - 1e-9) + 1;
    const long = reg.add({ n: x.br.n, d: x.br.d, vezes: v, comp: x.lance + x.em - (x.segue ? 0 : c), forma: "reta" });
    const est = reg.add({ n: nE, d: x.est.d, vezes: v, comp: 2 * (x.b - 2 * c) + 2 * (x.h - 2 * c) + EP_GANCHO_EST, forma: "estribo" });
    const gr = dis.g.length ? reg.add({ n: nE * dis.g.length, d: x.est.d, vezes: v, comp: (dis.g[0].dir === "b" ? x.b : x.h) - 2 * c + EP_GANCHO_EST, forma: "gancho" }) : null;
    return { ...x, ids: g.map((q) => q.id), c, dis, long, est: { ...est, passo: x.est.s, bi: x.b - 2 * c, hi: x.h - 2 * c }, gr, concreto: v * x.b * x.h * x.lance };
  });
}

// ---------- fundação ----------
function epFundacoes(calc, P, reg) {
  const fs = (calc.dim.fundacao || []).filter((f) => !f.semBloco), c = ES_FUND.cobrimento, L0 = calc.lanc[0];
  const chave = (f) => [f.tipo, f.soBroca ? "b" : "", f.n, f.D, epCm(f.L || 0), ...Object.values(f.bloco || f.sapata || {}).map(epCm), f.tirante ? `${f.tirante.n}x${f.tirante.d}` : "", f.distribuicao ? `${f.distribuicao.d}/${epCm(f.distribuicao.s)}` : "", f.superior ? `${f.superior.n}x${f.superior.d}` : "", (f.malha || []).map((m) => `${m.d}/${epCm(m.s)}`).join(), f.arranque ? `${f.arranque.n}x${f.arranque.d}/${epCm(f.arranque.emenda)}` : "", f.conjunto ? f.id : ""].join("|");
  return epGrupos(fs, chave).map((g) => {
    const f = g[0], v = g.length, bl = f.bloco || f.sapata, h = bl.h, it = [], add = (rot, p) => it.push({ rot, ...reg.add({ ...p, vezes: v }) });
    const pl = L0.pilares.find((p) => p.id === f.id);
    if (f.sapata) { const [m1, m2] = f.malha; add("malha, lado maior", { n: Math.ceil((bl.B - 2 * c) / m1.s - 1e-9) + 1, d: m1.d, passo: m1.s, comp: bl.L - 2 * c + 0.30, forma: "U" }); add("malha, lado menor", { n: Math.ceil((bl.L - 2 * c) / m2.s - 1e-9) + 1, d: m2.d, passo: m2.s, comp: bl.B - 2 * c + 0.30, forma: "U" }); }
    else if (!f.soBroca) {
      const e = ES_FUND.espacamento * f.D, D = f.D, fo = ES_FUND.folga;
      if (f.n === 1) add("estribos cruzados", { n: f.tirante.n, d: f.tirante.d, comp: 2 * (bl.L + h) - 8 * c + 0.20, forma: "estribo" }), add("estribos cruzados", { n: f.tirante.n, d: f.tirante.d, comp: 2 * (bl.B + h) - 8 * c + 0.20, forma: "estribo" });
      else { const lados = f.n === 2 ? 1 : f.n === 3 ? 3 : 4; add(f.n === 2 ? "tirante" : `tirante, ${lados} lados`, { n: f.tirante.n * lados, d: f.tirante.d, comp: (f.n === 2 ? bl.L - 2 * c : e + 2 * (D / 2 + fo) - 2 * c) + 2 * Math.max(0.25, 10 * f.tirante.d / 1000), forma: "U" }); }
      if (f.distribuicao) { const m = f.distribuicao; add("distribuição, lado maior", { n: Math.ceil((bl.B - 2 * c) / m.s - 1e-9) + 1, d: m.d, passo: m.s, comp: bl.L - 2 * c + 0.20, forma: "U" }); add("distribuição, lado menor", { n: Math.ceil((bl.L - 2 * c) / m.s - 1e-9) + 1, d: m.d, passo: m.s, comp: bl.B - 2 * c + 0.20, forma: "U" }); }
      if (f.superior) add("superior", { n: f.superior.n, d: f.superior.d, comp: bl.L - 2 * c + 0.20, forma: "U" });
      add("lateral", { n: Math.ceil(h / 0.15), d: 6.3, passo: 0.15, comp: 2 * (bl.L + bl.B) - 8 * c + 0.40, forma: "estribo" });
    }
    if (f.arranque) add("arranque do pilar", { n: f.arranque.n, d: f.arranque.d, comp: h - c - 0.02 + f.arranque.emenda + 0.20, forma: "L" });
    if (f.conjunto) { const o = (calc.dim.fundacao || []).find((x) => x.semBloco && (x.conjunto || []).includes(f.id)); if (o && o.arranque) add(`arranque do ${o.id}`, { n: o.arranque.n, d: o.arranque.d, comp: h - c - 0.02 + o.arranque.emenda + 0.20, forma: "L" }); }
    if (f.estacaArm) { const A = f.estacaArm; add("estaca, ligação", { n: f.n * A.n, d: A.d, comp: A.comp + 0.30, forma: "reta" }); add("estaca, estribo", { n: f.n * (Math.ceil(A.comp / A.s) + 1), d: A.estribo, passo: A.s, comp: Math.PI * (f.D - 0.10) + 0.10, forma: "círculo" }); }
    return { ids: g.flatMap((x) => x.conjunto || [x.id]), f, itens: it, pilar: pl, bloco: bl, concreto: v * (f.concreto.blocos + f.concreto.sapatas), estacas: v * f.concreto.estacas, qtd: v };
  });
}

// ---------- escada ----------
// lances da escada em corte: { sobe: nº de pisos do lance, patA: patamar antes, patB: patamar depois }
// Barra de baixo que chega num patamar em cima não pode acompanhar a dobra (o canto abre): as duas se cruzam e
// ancoram na face de cima. Saindo do patamar para subir, a barra pode dobrar.
function epEscada(e, src, P, reg, nome) {
  const g = src.esc || {}, esp = g.esp || 0.175, piso = g.piso || 0.28, cos = piso / Math.hypot(piso, esp), h = e.h, c = ES_NBR.cobrimento.laje[P.caa] / 1000, larg = g.largura || (src.A || e.l) / Math.max(0.5, e.l), lb = epTeto(epLb(e.arm.d, P.fck, false)), itens = [], add = (rot, p) => { const o = { rot, ...reg.add(p) }; itens.push(o); return o; };
  const lances = g.lances && g.lances.length ? g.lances : null, neg = esArmaduraLaje(0.67 * (ES_DIM.rhoMin[P.fck] || 0.15) / 100 * h, h) || { d: 5, s: 0.15 }, nBar = (s) => Math.ceil((larg - 2 * c) / s - 1e-9) + 1, qtdD = (L) => Math.ceil(L / 0.20 - 1e-9) + 1;
  const cortes = (lances || []).map((q, k) => {
    const inc = q.sobe * piso / cos, pA = q.patA || 0, pB = q.patB || 0, b = [], rot = lances.length > 1 ? `lance ${k + 1}, ` : "";
    if (pB) { b.push({ id: "sobe", ...add(rot + "embaixo, do lance", { n: nBar(e.arm.s), d: e.arm.d, passo: e.arm.s, comp: 0.10 + inc + h / Math.max(0.3, Math.sqrt(1 - cos * cos)) * 0.7 + lb, forma: "dobrada" }) }); b.push({ id: "patB", ...add(rot + "embaixo, do patamar", { n: nBar(e.arm.s), d: e.arm.d, passo: e.arm.s, comp: pB + 0.10 + lb, forma: "dobrada" }) }); }
    else b.push({ id: "corre", ...add(rot + "embaixo", { n: nBar(e.arm.s), d: e.arm.d, passo: e.arm.s, comp: pA + inc + 0.20, forma: pA ? "dobrada" : "reta" }) });
    const ext = 0.15 * e.l; b.push({ id: "neg", ...add(rot + "em cima, nas pontas", { n: 2 * nBar(neg.s), d: neg.d, passo: neg.s, comp: ext + 0.20, forma: "L" }) }); b.push({ id: "dist", ...add(rot + "distribuição", { n: qtdD(pA + inc + pB) + 2 * qtdD(ext), d: 5, passo: 0.20, comp: larg - 2 * c, forma: "reta" }) });
    return { ...q, patA: pA, patB: pB, barras: b };
  });
  if (!lances) { const inc = e.l / cos; add("embaixo", { n: Math.ceil(larg / e.arm.s) + 1, d: e.arm.d, passo: e.arm.s, comp: inc + 0.40, forma: "dobrada" }); add("distribuição", { n: qtdD(inc), d: 5, passo: 0.20, comp: larg, forma: "reta" }); }
  return { nome, h, l: e.l, itens, cortes, esp, piso, larg, viga: src.viga, forma: g.forma, c, ext: 0.15 * e.l };
}
function epBlocoEscada(cn, q, k) { // um lance em corte, 1:25
  const E = 40, ct = q.cortes[k], ult = k === q.cortes.length - 1, Lh = ct.patA + ct.sobe * q.piso + ct.patB, H = (ct.sobe + 1) * q.esp, tg = q.esp / q.piso, cs = q.piso / Math.hypot(q.piso, q.esp), hv = q.h / cs, tit = `${q.nome}${q.cortes.length > 1 ? `, lance ${k + 1}` : ""}`;
  return { w: Math.max(Lh * E + 74, 110), h: (H + q.h) * E + 32, des(x, y) {
    cn.txt(tit, x, y + 4, { s: 10, b: 1 }); cn.txt(`Corte 1:25 · largura ${epCm(q.larg)} cm · laje de ${epCm(q.h)} cm · espelho ${epF(q.esp * 100, 1)} cm · piso ${epF(q.piso * 100, 1)} cm`, x, y + 8, { s: 6.8, c: "#4b5563" });
    const x0 = x + 14, yb = y + 14 + H * E, X = (s) => x0 + s * E, Y = (z) => yb - z * E, s1 = ct.patA, s2 = s1 + ct.sobe * q.piso, z0 = ct.patA ? 0 : 0;   // z = 0 no piso de onde o lance sai
    // contorno: degraus por cima, laje por baixo
    const cima = [[0, z0]]; if (ct.patA) cima.push([s1, 0]); for (let i = 0; i < ct.sobe; i++) { cima.push([s1 + i * q.piso, (i + 1) * q.esp], [s1 + (i + 1) * q.piso, (i + 1) * q.esp]); } const zT = (ct.sobe + (ct.patB ? 1 : 1)) * q.esp;
    if (ct.patB) cima.push([s2, zT], [s2 + ct.patB, zT]); else cima.push([s2, zT]);
    // garganta: a espessura h é medida na perpendicular, a partir da quina de dentro do degrau
    const sof = (s) => (s - s1) * tg - hv, pA = ct.patA ? [[0, -q.h], [s1 + (hv - q.h) / tg, -q.h]] : [[0, Math.min(0, sof(0))]], zB = zT - q.h, pB = ct.patB ? [[Math.min(s2 + ct.patB, s1 + (zB + hv) / tg), zB], [s2 + ct.patB, zB]] : [[s2, sof(s2)]];
    const baixo = [...pA, ...pB]; cn.poli([...cima, ...baixo.slice().reverse()].map(([a, b]) => [X(a), Y(b)]), 0.3);
    // apoios
    const ap = (s, z, nome, sg) => { cn.poli([[X(s), Y(z)], [X(s) + sg * 6, Y(z)], [X(s) + sg * 6, Y(z) + 12], [X(s), Y(z) + 12]], 0.18, "#6b7280", [1, 0.7]); cn.txt(nome, X(s) + (sg < 0 ? 0 : 1.5), Y(z) + 15.5, { s: 6.2, a: sg < 0 ? "d" : "e" }); };
    ap(0, 0, ct.patA ? "apoio do patamar" : k ? "" : "apoio embaixo", -1); ap(s2 + ct.patB, zT, ct.patB ? "apoio do patamar" : q.viga || "viga em cima", 1);
    // barras de baixo, afastadas do cobrimento
    const cv = (q.c + 0.006) / cs, ch = q.c + 0.006, bb = (id) => ct.barras.find((b) => b.id === id), az = "#0474f4", N = (b, px, py, a) => cn.txt(epRotulo(b), px, py, { s: 6.5, a, f: 1 });
    const incl = (s) => sof(s) + cv, fim = Lh, xq = (z) => s1 + (z + hv - cv) / tg;   // s em que a barra inclinada chega na cota z
    if (ct.patB) { const zc = zT - ch, sc = xq(zc), zi = zB + ch, si = xq(zi), at = Math.min(fim - 0.03, sc + 0.45); cn.poli([[-0.10, Math.max(incl(0), -q.h)], [0, incl(0)], [sc, zc], [at, zc]].map(([a, b]) => [X(a), Y(b)]), 0.5, az, null, null, true);
      const sb = Math.max(s1, si - 0.10), lt = Math.max(s1 + 0.05, si - 0.55), zt = (s) => (s - s1) * tg - 0; cn.poli([[fim + 0.10, zi], [si - 0.02, zi], [lt, Math.min(zi, zt(lt) - ch)]].map(([a, b]) => [X(a), Y(b)]), 0.5, az, null, null, true);
      const m = s1 + ct.sobe * q.piso * 0.45; N(bb("sobe"), X(m) + 3, Y(sof(m)) + 5, "e"); N(bb("patB"), X(fim) + 8, Y(zi) + 6, "e"); }
    else { const pts = ct.patA ? [[-0.10, -q.h + ch], [s1 + (hv - cv - q.h + ch) / tg, -q.h + ch], [s2, incl(s2)], [s2 + 0.10, incl(s2)]] : [[-0.10, incl(0)], [0, incl(0)], [s2, incl(s2)], [s2 + 0.10, incl(s2)]]; cn.poli(pts.map(([a, b]) => [X(a), Y(b)]), 0.5, az, null, null, true); const m = s1 + ct.sobe * q.piso * 0.5; N(bb("corre"), X(m) + 3, Y(sof(m)) + 5, "e"); }
    // de cima, nas pontas
    { const b = bb("neg"), ex = q.ext, z1 = (s) => (s - s1) * tg - ch, e0 = ct.patA ? [[0, -ch], [Math.min(s1, ex), -ch]] : [[0, z1(0)], [ex, z1(ex)]], e1 = ct.patB ? [[fim - Math.min(ct.patB, ex), zT - ch], [fim, zT - ch]] : [[s2 - ex, z1(s2 - ex)], [s2, z1(s2)]]; for (const [l, sg] of [[e0, -1], [e1, 1]]) { const p = l.map(([a, z]) => [X(a), Y(z)]); if (sg < 0) p.unshift([p[0][0] - 4, p[0][1]], [p[0][0] - 4, p[0][1] + 4]), p.splice(0, 2, [X(0) - 4, p[2][1] + 4], [X(0) - 4, p[2][1]]); else p.push([X(fim) + 4, p[1][1]], [X(fim) + 4, p[1][1] + 4]); cn.poli(p, 0.35, "#111827", null, null, true); }
      N(b, X(fim) + 8, Y(zT) + 1, "e"); }
    { const b = bb("dist"), Lb = Lh; for (let s = 0.1; s < Lb - 0.05; s += 0.2) { const z = ct.patA && s < s1 ? -q.h + ch : ct.patB && s > xq(zB + ch) ? zB + ch : incl(s); cn.ponto(X(s), Y(z) - 0.7, 0.35); } N(b, X(fim) + 8, Y(zT) + 6, "e"); }
    cn.cota(X(0), X(fim), yb + (q.h * E) + 12, epCm(fim)); cn.cota(Y(zT), Y(0), x + 5, epCm(zT), true);
  } };
}
// ---------- lajes e escadas ----------
function epLajesDoPav(k, calc, P, reg) {
  const pv = calc.desc.pavimentos[k], dm = calc.dim.pavimentos[k], l = []; let n = 0;
  (pv.paineis || []).forEach((pn, i) => {
    const r = dm.lajes[i]; if (!r || pn.area < 1) return; const nome = `L${++n}`, x = { nome, i, pn, r, h: r.h || pn.esp, itens: [] }, add = (rot, p) => x.itens.push({ rot, ...reg.add(p) });
    if (r.balanco && r.arm) { const bd = pn.area / Math.max(0.2, r.l); add("negativa do balanço", { n: Math.ceil(bd / r.arm.s) + 1, d: r.arm.d, passo: r.arm.s, comp: r.l + r.ancoragem + 0.10, forma: "L" }); add("distribuição", { n: Math.ceil(r.l / 0.20) + 1, d: 5, passo: 0.20, comp: bd, forma: "reta" }); }
    else if (r.tipo === "trelicada" && r.adicional) add("adicional por nervura", { n: Math.ceil(pn.area / (r.i * r.l) - 1e-9) * r.adicional.n, d: r.adicional.d, comp: r.l + 0.20, forma: "reta" });
    else if (r.tipo === "macica") (r.dir || []).forEach((dd, j) => { if (!dd.arm) return; const La = (j ? pn.lV : pn.lU) || pn.vao, Lb = pn.area / La; add(`positiva na ${Math.abs(((pn.malha || {})[j ? "V" : "U"] || { x: j ? 0 : 1 }).x) > 0.7 ? "horizontal" : "vertical"} da planta`, { n: Math.ceil(Lb / dd.arm.s - 1e-9), d: dd.arm.d, passo: dd.arm.s, comp: La + 0.10, forma: "reta", ang: j }); });
    l.push(x);
  });
  const neg = (dm.negativas || []).filter((q) => q.arm).map((q) => ({ ...q, ...reg.add({ n: Math.ceil(q.L / q.arm.s) + 1, d: q.arm.d, passo: q.arm.s, comp: 2 * q.extensao + 0.20, forma: "U" }) }));
  const borda = (dm.bordas || []).map((q) => ({ ...q, ...reg.add({ n: q.n, d: q.arm.d, passo: q.arm.s, comp: q.comp, forma: "L" }) }));
  const esc = (dm.escadas || []).map((e, i) => ({ e, i })).filter(({ e }) => e.arm).map(({ e, i }) => epEscada(e, (pv.escadas || [])[i] || {}, P, reg, dm.escadas.length > 1 ? `Escada ${i + 1}` : "Escada"));
  return { lajes: l, neg, borda, esc };
}

// tudo: grupos de folha, cada um com a sua lista de posições
function epDetalhar(calc, params) {
  const P = { ...ES_PADRAO, ...(params || {}) }, pavs = calc.lista || [], nomeP = (k) => (pavs[k] && pavs[k].nome) || (k ? `Pavimento ${k + 1}` : "Térreo"), avisos = [...(calc.avisosLanc || [])], grupos = [];
  const vigas = (k, baldrame, titulo) => {
    const reg = epPosicoes(), ls = epVigasDoPav(calc.desc.pavimentos[k], calc.dim.pavimentos[k], calc.lanc[k], P, baldrame).map((lv) => ({ ...lv, ...epArmarViga(lv, P) }));
    for (const l of ls) avisos.push(...l.avisos);
    const ch = (l) => JSON.stringify([l.vaos.map((v) => [epCm(v.L), epCm(v.b), epCm(v.h)]), l.apoios.map((a) => [a.tipo, epCm(a.e - a.s), epCm(a.d - a.s)]), ["pos", "neg", "porta", "est", "pele", "gramp"].map((q) => l[q].map((b) => [b.n, b.d, epCm(epTeto(b.comp)), epCm(b.s0 || b.s || 0), b.passo ? epCm(b.passo) : 0, b.nS || 0])), l.vaos.map((v) => v.furos.map((q) => [epCm(q.s), epCm(q.D), epCm(q.alt)]))]);
    const itens = epGrupos(ls, ch).map((g) => { const x = g[0], q = {}; for (const t of ["pos", "neg", "porta", "est", "pele", "gramp"]) q[t] = x[t].map((b) => reg.add({ ...b, vezes: g.length })); return { ...x, ...q, nomes: g.map((y) => y.nome), concreto: g.length * x.vaos.reduce((s, v) => s + v.L * v.b * v.h, 0) }; });
    if (itens.length) grupos.push({ tipo: "vigas", titulo, k, baldrame, itens, pos: reg.l, concreto: itens.reduce((s, x) => s + x.concreto, 0) });
  };
  { const reg = epPosicoes(), itens = epFundacoes(calc, P, reg); if (itens.length) grupos.push({ tipo: "fundacao", titulo: "Fundação", k: 0, itens, pos: reg.l, concreto: itens.reduce((s, x) => s + x.concreto + x.estacas, 0) }); }
  vigas(0, true, "Baldrames");
  calc.lanc.forEach((_, k) => { const reg = epPosicoes(), itens = epPilaresDoPav(k, calc, P, reg); if (itens.length) grupos.push({ tipo: "pilares", titulo: `Pilares, ${nomeP(k)}`, k, itens, pos: reg.l, concreto: itens.reduce((s, x) => s + x.concreto, 0) }); });
  calc.lanc.forEach((_, k) => vigas(k, false, `Vigas, teto do ${nomeP(k)}`));
  calc.lanc.forEach((e, k) => { const reg = epPosicoes(), q = epLajesDoPav(k, calc, P, reg); if (q.lajes.length || q.esc.length) grupos.push({ tipo: "lajes", titulo: `Lajes, teto do ${nomeP(k)}`, k, ...q, itens: q.lajes, pos: reg.l, concreto: (e.lajes || []).reduce((s, l) => s + esAreaPoli(l.pts) * (l.concretoM2 != null ? l.concretoM2 : l.esp), 0) }); });
  const aco = {}; for (const g of grupos) { g.aco = {}; for (const p of g.pos) { const kg = p.n * p.comp * esKgBarra(p.d); g.aco[p.d] = (g.aco[p.d] || 0) + kg; aco[p.d] = (aco[p.d] || 0) + kg; } }
  (calc.dim.pavimentos || []).forEach((p, k) => { const v = new Set(); for (const r of Object.values(p.vigas)) if (!r.ok && !v.has(r.tramo)) { v.add(r.tramo); avisos.push(`${r.tramo} (${nomeP(k)}) não atende: ${r.motivos.join("; ")}`); } for (const [id, r] of Object.entries(p.pilares)) if (!r.ok) avisos.push(`${id} (${nomeP(k)}) não atende: ${r.motivos.join("; ")}`); });
  for (const f of calc.dim.fundacao || []) if (!f.ok) avisos.push(`Fundação ${f.id} não atende: ${f.motivos.join("; ")}`);
  return { P, grupos, aco, kg: Object.values(aco).reduce((a, b) => a + b, 0), concreto: grupos.reduce((s, g) => s + g.concreto, 0), avisos: [...new Set(avisos)], nomeP };
}

// ═══════════════════════════════════════════════════════════════
// FOLHAS EM PDF. Cada desenho é um bloco { w, h, des(x, y) } em mm; os blocos de um
// grupo entram na folha da esquerda para a direita e, quando não cabem, abre outra.
// ═══════════════════════════════════════════════════════════════
const EP_FOLHAS = { a1: { rot: "A1", w: 841, h: 594 }, a2: { rot: "A2", w: 594, h: 420 }, a3: { rot: "A3", w: 420, h: 297 } };
function epCaneta(doc) {
  const larg = (t, s) => { doc.setFontSize(s); return doc.getTextWidth(epPdfTxt(t)); };
  const est = (c, l, tr) => { doc.setDrawColor(c); doc.setLineWidth(l); doc.setLineDashPattern(tr || [], 0); };
  return {
    larg, est,
    lin(x0, y0, x1, y1, l = 0.18, c = "#111827", tr) { est(c, l, tr); doc.line(x0, y0, x1, y1); },
    // o: { s pt, b negrito, a: "e"|"c"|"d", g ângulo, c cor, f fundo branco }
    txt(t, x, y, o = {}) {
      t = epPdfTxt(t); const s = o.s || 7; doc.setFont("helvetica", o.b ? "bold" : "normal"); const w = larg(t, s), a = (o.g || 0) * Math.PI / 180, dx = Math.cos(a), dy = -Math.sin(a), k = o.a === "c" ? w / 2 : o.a === "d" ? w : 0;
      const px = x - dx * k, py = y - dy * k; if (o.f) { doc.setFillColor("#ffffff"); const h = s * 0.30; if (!o.g) doc.rect(px - 0.4, py - h, w + 0.8, h * 1.25, "F"); else if (Math.abs(o.g - 90) < 1) doc.rect(px - h, py - w - 0.4, h * 1.25, w + 0.8, "F"); }
      doc.setTextColor(o.c || "#111827"); doc.text(t, px, py, { angle: o.g || 0 }); doc.setFont("helvetica", "normal"); return w;
    },
    ret(x, y, w, h, l = 0.18, c = "#111827", tr, f) { est(c, l, tr); if (f) doc.setFillColor(f); doc.rect(x, y, w, h, f ? "FD" : "S"); },
    poli(p, l = 0.18, c = "#111827", tr, f, aberto) { if (p.length < 2) return; est(c, l, tr); if (f) doc.setFillColor(f); doc.lines(p.slice(1).map((q, i) => [q[0] - p[i][0], q[1] - p[i][1]]), p[0][0], p[0][1], [1, 1], f ? "FD" : "S", !aberto); },
    circ(x, y, r, l = 0.18, c = "#111827", tr, f) { est(c, l, tr); if (f) doc.setFillColor(f); doc.circle(x, y, r, f ? "FD" : "S"); },
    ponto(x, y, r) { doc.setFillColor("#111827"); doc.circle(x, y, r, "F"); },
    // cota horizontal (v = false) ou vertical, com traço oblíquo nas pontas
    cota(p0, p1, q, t, v, s = 6) {
      const L = Math.abs(p1 - p0); est("#374151", 0.13);
      if (!v) { doc.line(p0 - 0.8, q, p1 + 0.8, q); for (const p of [p0, p1]) { doc.setLineWidth(0.3); doc.line(p - 0.7, q + 0.7, p + 0.7, q - 0.7); } } else { doc.line(q, p0 - 0.8, q, p1 + 0.8); for (const p of [p0, p1]) { doc.setLineWidth(0.3); doc.line(q - 0.7, p + 0.7, q + 0.7, p - 0.7); } }
      if (larg(t, s) > L + 1.5) { if (larg(t, s * 0.8) > L + 1.5) return false; s *= 0.8; }
      if (!v) this.txt(t, (p0 + p1) / 2, q - 0.7, { s, a: "c", c: "#374151" }); else this.txt(t, q - 0.7, (p0 + p1) / 2, { s, a: "c", g: 90, c: "#374151" }); return true;
    },
  };
}
// quebra o texto em linhas de até w mm
const epQuebra = (cn, t, w, s) => { const l = []; let a = ""; for (const p of String(t).split(" ")) { const n = a ? a + " " + p : p; if (cn.larg(n, s) > w && a) { l.push(a); a = p; } else a = n; } if (a) l.push(a); return l; };
// tabela: cab [texto], linhas [[…]], larg [mm]; devolve bloco
function epTabela(cn, titulo, cab, linhas, larg, o = {}) {
  const hl = o.hl || 4.6, s = o.s || 6.5, w = larg.reduce((a, b) => a + b, 0), t0 = titulo ? 6 : 0;
  return { w, h: t0 + hl * (linhas.length + 1) + 1, des(x, y) {
    if (titulo) cn.txt(titulo, x, y + 4, { s: 8.5, b: 1 }); const y0 = y + t0; cn.ret(x, y0, w, hl, 0.18, "#111827", null, "#eef5ff");
    const cel = (l, yy, b) => { let xx = x; l.forEach((c, i) => { const dir = !(o.esq || [0]).includes(i); cn.txt(c, dir ? xx + larg[i] - 1.2 : xx + 1.2, yy + hl * 0.7, { s, b, a: dir ? "d" : "e" }); xx += larg[i]; }); };
    cel(cab, y0, 1); linhas.forEach((l, i) => { const yy = y0 + hl * (i + 1); cn.lin(x, yy + hl, x + w, yy + hl, 0.1, "#9ca3af"); cel(l, yy, l.negrito); }); cn.ret(x, y0, w, hl * (linhas.length + 1), 0.25);
  } };
}
const epRotulo = (b, sem) => `${b.n} N${b.N} Ø${epBit(b.d)}${b.passo ? ` c/${epCm(b.passo)}` : ""}${sem ? "" : ` C=${epCm(b.comp)}`}`;

// ---------- plantas (locação e fundação, forma) ----------
function epPlanta(cn, o) { // { titulo, lanc, paredes, tipo: "fundacao"|"forma", vigas, det, lajes, acima, esc, nota }
  const E = 1000 / o.esc, pls = o.lanc.pilares, pts = [...pls.flatMap((p) => esCantosPilar(p)), ...o.vigas.flatMap((v) => [v.a, v.b])];
  if (o.tipo === "fundacao") for (const g of o.det.itens) for (const id of g.ids) { const p = pls.find((q) => q.id === id), m = Math.max(g.bloco.L, g.bloco.B) / 2; if (p) pts.push({ x: p.x - m, y: p.y - m }, { x: p.x + m, y: p.y + m }); }
  const X0 = Math.min(...pts.map((p) => p.x)), X1 = Math.max(...pts.map((p) => p.x)), Y0 = Math.min(...pts.map((p) => p.y)), Y1 = Math.max(...pts.map((p) => p.y)), mE = 24, mT = 30;
  const eixos = (k) => { const l = [...new Set(pls.map((p) => Math.round((k === "x" ? p.no.x : p.no.y) * 1000) / 1000))].sort((a, b) => a - b), r = []; for (const v of l) if (!r.length || v - r[r.length - 1] > 0.12) r.push(v); return r; };
  return { w: (X1 - X0) * E + mE + 14, h: (Y1 - Y0) * E + mT + 12, des(x, y) {
    const T = (p) => [x + mE + (p.x - X0) * E, y + mT + (p.y - Y0) * E]; cn.txt(o.titulo, x, y + 5, { s: 12, b: 1 }); cn.txt(`Escala 1:${o.esc}${o.nota ? " · " + o.nota : ""}`, x, y + 9.5, { s: 7.5, c: "#4b5563" });
    // cotas de eixo a eixo, em cima e à esquerda, e a total
    const ex = eixos("x"), ey = eixos("y"), cx = (v) => T({ x: v, y: Y0 })[0], cy = (v) => T({ x: X0, y: v })[1], q1 = y + mT - 8, q0 = y + mT - 13, r1 = x + mE - 8, r0 = x + mE - 14;
    ex.forEach((v, i) => { cn.lin(cx(v), q0 - 1, cx(v), y + mT - 2, 0.1, "#9ca3af"); if (i) cn.cota(cx(ex[i - 1]), cx(v), q1, epF(v - ex[i - 1])); }); if (ex.length > 2) cn.cota(cx(ex[0]), cx(ex[ex.length - 1]), q0, epF(ex[ex.length - 1] - ex[0]));
    ey.forEach((v, i) => { cn.lin(r0 - 1, cy(v), x + mE - 2, cy(v), 0.1, "#9ca3af"); if (i) cn.cota(cy(ey[i - 1]), cy(v), r1, epF(v - ey[i - 1]), true); }); if (ey.length > 2) cn.cota(cy(ey[0]), cy(ey[ey.length - 1]), r0, epF(ey[ey.length - 1] - ey[0]), true);
    // rótulo no primeiro lugar livre: cand = [{ t, x, y, s, g, a, b }]; devolve o escolhido
    const ocup = [], caixa = (q) => { const w = cn.larg(q.t, q.s) * (q.b ? 1.08 : 1), h = q.s * 0.3, a = (q.g || 0) * Math.PI / 180, k = q.a === "c" ? -w / 2 : 0, ps = [[k, 0.3], [k + w, 0.3], [k + w, -h], [k, -h]].map(([u, v]) => [q.x + u * Math.cos(a) + v * Math.sin(a), q.y - u * Math.sin(a) + v * Math.cos(a)]); return [Math.min(...ps.map((z) => z[0])), Math.min(...ps.map((z) => z[1])), Math.max(...ps.map((z) => z[0])), Math.max(...ps.map((z) => z[1]))]; };
    const por = (cand, obriga) => { let q = null, cx0 = null; for (const z of cand) { const b = caixa(z); if (!ocup.some((o2) => b[0] < o2[2] + 0.4 && b[2] > o2[0] - 0.4 && b[1] < o2[3] + 0.3 && b[3] > o2[1] - 0.3)) { q = z; cx0 = b; break; } } if (!q) { if (!obriga) return null; q = cand[cand.length - 1]; cx0 = caixa(q); } ocup.push(cx0); if (!q.vazio) cn.txt(q.t, q.x, q.y, { s: q.s, g: q.g, a: q.a, b: q.b, c: q.c, f: q.f }); return q; };
    const cent = { x: (X0 + X1) / 2, y: (Y0 + Y1) / 2 }, rotVigas = [], caixas = {};
    // vigas: as duas faces; nome e seção ao longo, para dentro
    for (const v of o.vigas) { const L = esDist(v.a, v.b); if (!L) continue; const ux = (v.b.x - v.a.x) / L, uy = (v.b.y - v.a.y) / L, nx = -uy * v.b_ / 2, ny = ux * v.b_ / 2, cor = o.tipo === "fundacao" ? "#9ca3af" : "#111827";
      for (const s of [1, -1]) { const [a, b] = [T({ x: v.a.x + nx * s, y: v.a.y + ny * s }), T({ x: v.b.x + nx * s, y: v.b.y + ny * s })]; cn.lin(a[0], a[1], b[0], b[1], o.tipo === "fundacao" ? 0.12 : 0.25, cor); }
      if (o.tipo === "fundacao") continue; let g = Math.atan2(-uy, ux) * 180 / Math.PI; if (g > 90.1) g -= 180; if (g <= -89.9) g += 180;
      const t = o.arm ? v.id : `${v.id} ${epCm(v.b_)}×${epCm(v.h)}${v.invertida ? " inv." : ""}`, mx = (v.a.x + v.b.x) / 2, my = (v.a.y + v.b.y) / 2, l0 = nx * (cent.x - mx) + ny * (cent.y - my) < 0 ? -1 : 1, a = g * Math.PI / 180, up = [-Math.sin(a), -Math.cos(a)], cand = [];
      for (const [tx, s] of [[t, 7], [t, 5.5], [v.id, 5.5]]) { if (cn.larg(tx, s) > L * E) continue; for (const lado of [l0, -l0]) for (const f of [0.5, 0.36, 0.64, 0.25, 0.75]) { const c = T({ x: v.a.x + (v.b.x - v.a.x) * f, y: v.a.y + (v.b.y - v.a.y) * f }), n = [nx * lado / (v.b_ / 2), ny * lado / (v.b_ / 2)], d = v.b_ / 2 * E + (n[0] * up[0] + n[1] * up[1] > 0 ? 0.8 : 0.8 + s * 0.27); cand.push({ t: tx, x: c[0] + n[0] * d, y: c[1] + n[1] * d, s, g, a: "c" }); } }
      if (cand.length) rotVigas.push(cand); }
    if (o.tipo === "fundacao") for (const g of o.det.itens) for (const id of g.ids) { if (g.f.conjunto && id !== g.f.id) continue; const f = (o.fund || []).find((q) => q.id === id) || g.f, p = pls.find((q) => q.id === id), bl = f.bloco || f.sapata; if (!p || !bl) continue; const fa = f.ang != null ? f.ang : p.ang || 0, fc = f.centro || p, c = Math.cos(fa), sn = Math.sin(fa), loc = (u, w) => T({ x: fc.x + u * c - w * sn, y: fc.y + u * sn + w * c });
      const ct = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => loc(i * bl.L / 2, j * bl.B / 2)); if (!f.soBroca) cn.poli(ct, 0.25); caixas[p.id] = [Math.min(...ct.map((q) => q[0])), Math.min(...ct.map((q) => q[1])), Math.max(...ct.map((q) => q[0])), Math.max(...ct.map((q) => q[1]))]; ocup.push(caixas[p.id]);
      for (const e of f.estacas || []) { const q = loc(e.x, e.y); cn.circ(q[0], q[1], f.D / 2 * E, 0.18, "#111827", [1, 0.7]); cn.lin(q[0] - 1.2, q[1], q[0] + 1.2, q[1], 0.1); cn.lin(q[0], q[1] - 1.2, q[0], q[1] + 1.2, 0.1); } }
    const cx4 = (l) => [Math.min(...l.map((q) => q[0])), Math.min(...l.map((q) => q[1])), Math.max(...l.map((q) => q[0])), Math.max(...l.map((q) => q[1]))];
    for (const p of pls) if (!p.broca) ocup.push(cx4(esCantosPilar(p).map(T)));
    for (const p of pls) { if (p.broca) continue; const morre = o.acima && !epMesmoPilar(p, o.acima.pilares), cs = esCantosPilar(p).map(T); cn.poli(cs, 0.3, "#111827", null, morre ? "#ffffff" : "#6b7280"); if (morre) cn.lin(cs[0][0], cs[0][1], cs[2][0], cs[2][1], 0.18);
      const ex0 = Math.max(...cs.map((q) => q[0])), ey0 = Math.min(...cs.map((q) => q[1])); let px = ex0 + 0.6, py = ey0 - 0.7;
      if (o.tipo === "fundacao") { const f = (o.fund || []).find((q) => q.id === p.id), bl = f && (f.bloco || f.sapata); if (bl && !f.conjunto) { const fa = f.ang != null ? f.ang : p.ang || 0, hx = Math.abs(Math.cos(fa)) * bl.L / 2 + Math.abs(Math.sin(fa)) * bl.B / 2, hy = Math.abs(Math.sin(fa)) * bl.L / 2 + Math.abs(Math.cos(fa)) * bl.B / 2, q = T({ x: (f.centro || p).x + hx, y: (f.centro || p).y - hy }); px = q[0] + 0.6; py = q[1] + 2; } }
      const sec = `${epCm(p.b)}×${epCm(p.h)}`, ex1 = Math.min(...cs.map((q) => q[0])), ey1 = Math.max(...cs.map((q) => q[1])), wN = cn.larg(p.id, 7.5) * 1.08, wS = cn.larg(sec, 5.5), junto = p.id + "  " + sec;
      const lug = o.tipo === "fundacao" && caixas[p.id] ? ((k) => [[k[2] + 0.6, k[1] + 2], [k[0] - 0.6 - wN - wS - 1.2, k[1] + 2], [k[0], k[1] - 0.8], [k[0], k[3] + 2.9], [k[2] + 0.6, k[3]]])(caixas[p.id]) : [[px, py], [ex1 - 0.6 - wN - wS - 1.2, py], [px, ey1 + 2.9], [ex1 - 0.6 - wN - wS - 1.2, ey1 + 2.9]], q = por([...lug.map(([x2, y2]) => ({ t: junto, x: x2, y: y2, s: 7.2, b: 0, vazio: 1 })), { t: p.id, x: px, y: py, s: 7.5, b: 1 }, { t: p.id, x: ex1 - 0.6 - wN, y: py, s: 7.5, b: 1 }, { t: p.id, x: px, y: ey1 + 2.9, s: 7.5, b: 1 }], true);
      if (q.vazio && o.arm) cn.txt(p.id, q.x, q.y, { s: 7.5, b: 1 }); else if (q.vazio) { const wP = cn.txt(p.id, q.x, q.y, { s: 7.5, b: 1, f: o.tipo === "fundacao" }); cn.txt(sec, q.x + wP + 1, q.y, { s: 5.5, c: "#4b5563", f: o.tipo === "fundacao" }); } }
    for (const cand of rotVigas) por(cand, true);
    if (o.arm) { epArmarPlantaLaje(cn, o, T, E, por); return; }
    // furos das vigas: tracinhos atravessando a viga e o diâmetro
    for (const v of o.vigas) for (const q of o.tipo === "forma" ? v.furos || [] : []) { const L = esDist(v.a, v.b), u = { x: (v.b.x - v.a.x) / L, y: (v.b.y - v.a.y) / L }, m = v.b_ / 2 + 0.05; for (const sg of [-1, 1]) { const k = sg * q.D / 2, a = T({ x: q.x + u.x * k - u.y * m, y: q.y + u.y * k + u.x * m }), b = T({ x: q.x + u.x * k + u.y * m, y: q.y + u.y * k - u.x * m }); cn.lin(a[0], a[1], b[0], b[1], 0.3, "#0474f4"); } const c = T(q), t = `furo Ø${epCm(q.D)}`, d = v.b_ / 2 * E; por((Math.abs(u.x) > 0.7 ? [[2, -d - 0.8], [2, d + 2.8], [-12, -d - 0.8], [-12, d + 2.8]] : [[d + 0.8, -1.5], [d + 0.8, 3], [-d - 11, -1.5]]).map(([dx, dy]) => ({ t, x: c[0] + dx, y: c[1] + dy, s: 5.5, c: "#0474f4", f: 1 })), true); }
    for (const l of o.lajes || []) { const pn = l.pn, c = T(pn.centro), d = pn.dir || { x: 1, y: 0 }, Lm = Math.min(16, Math.max(5, (pn.vao || 1.2) * E * 0.4)), off = Math.abs(d.y) > 0.7 && (pn.vao || 1.2) * E < 20 ? 0 : 3.4, sv = (u) => { const a = [c[0] - u.x * Lm / 2, c[1] - u.y * Lm / 2 + off], b = [c[0] + u.x * Lm / 2, c[1] + u.y * Lm / 2 + off]; cn.lin(a[0], a[1], b[0], b[1], 0.2, "#0474f4"); for (const [q, k] of [[a, 1], [b, -1]]) for (const w of [0.5, -0.5]) cn.lin(q[0], q[1], q[0] + k * (u.x * 1.6 - u.y * w * 1.6), q[1] + k * (u.y * 1.6 + u.x * w * 1.6), 0.2, "#0474f4"); };
      const vert = (Math.abs(d.y) > 0.7 || pn.duas) && !pn.balanco, y1 = c[1] + (vert ? -Lm / 2 : 0); { const nome = `${l.nome}  h=${epCm(l.h)}`, vx = Math.abs(d.x) > 0.7, vE = (pn.vao || 1.2) * E, oE = (pn.outro || pn.vao || 1.2) * E, mw = (vx ? vE : oE) / 2, mh = (vx ? oE : vE) / 2, cand = [];
        // sempre dentro do próprio painel: ao lado da seta, depois mais para as pontas
        for (const [tx, s] of [[nome, 7.5], [nome, 6], [nome, 5], [l.nome, 6]]) { const w = cn.larg(tx, s) * 0.54; for (const [dx, dy] of [[0, y1 - c[1]], [0, y1 - c[1] - 3], ...[-0.3, 0.3, -0.55, 0.55, -0.75, 0.75].map((k) => (vx ? [0, k * mh] : [k * mw, 1]))]) if (Math.abs(dx) + w < mw && Math.abs(dy) + 1 < mh) cand.push({ t: tx, x: c[0] + dx, y: c[1] + dy, s, b: 1, a: "c", f: 1 }); }
        por(cand.length ? cand : [{ t: l.nome, x: c[0], y: y1, s: 6, b: 1, a: "c", f: 1 }], true); } if (!pn.balanco) { sv(d); if (pn.duas) sv({ x: -d.y, y: d.x }); } else cn.txt("balanço", c[0], c[1] + 3.4, { s: 6, a: "c" }); }
  } };
}

// armação da laje maciça em planta: uma barra desenhada por posição, com a quantidade
function epArmarPlantaLaje(cn, o, T, E, por) {
  const az = "#0474f4", barra = (a, b, g0, g1, it, u) => { const p = [T(a), T(b)], hor = Math.abs(u.x) > 0.7, dg = 1.6, k = hor ? [0, dg] : [dg, 0]; cn.poli([...(g0 ? [[p[0][0] + k[0], p[0][1] + k[1]]] : []), ...p, ...(g1 ? [[p[1][0] + k[0], p[1][1] + k[1]]] : [])], 0.4, az, null, null, true);
    // rótulo ao longo da barra quando cabe; na barra curta, só quantidade e posição (o resto está na tabela)
    const len = Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]), at = (f) => [p[0][0] + (p[1][0] - p[0][0]) * f, p[0][1] + (p[1][1] - p[0][1]) * f], cand = [], ct = `${it.n} N${it.N}`;
    for (const [t, s] of [[epRotulo(it), 6.5], [epRotulo(it), 5.5], [ct, 6.5], [ct, 5.5]]) { if (cn.larg(t, s) > len - 1) continue; for (const f of [0.5, 0.35, 0.65, 0.2, 0.8]) for (const sg of [-1, 1]) { const w = cn.larg(t, s) / 2 / len; if (f - w < 0 || f + w > 1) continue; const q = at(f); cand.push(hor ? { t, x: q[0], y: q[1] + (sg < 0 ? -0.8 : s * 0.3 + 0.9), s, a: "c" } : { t, x: q[0] + (sg < 0 ? -0.8 : s * 0.3 + 0.9), y: q[1], s, a: "c", g: 90 }); } }
    for (const s of [6, 5]) for (const [dx, dy, a] of hor ? [[0, -0.8, "c"], [0, 3, "c"], [len / 2 + 1, 1, "e"], [-len / 2 - 1, 1, "d"], [0, -3.4, "c"], [0, 5.6, "c"]] : [[2.4, 1, "e"], [-0.8, 1, "d"], [2.4, 3.4, "e"], [2.4, -2, "e"], [-0.8, 3.4, "d"], [-0.8, -2, "d"], [0, -len / 2 - 0.8, "c"], [0, len / 2 + 2.6, "c"]]) { const q = at(0.5); cand.push({ t: ct, x: q[0] + dx + (a === "d" ? -cn.larg(ct, s) : 0), y: q[1] + dy, s, a: a === "c" ? "c" : undefined }); }
    por(cand, true); };
  // linha do painel que passa por uma célula, na direção j (0 = U, 1 = V): começo e fim
  const linha = (pn, j, fr) => { const m = pn.malha, k = j ? 0 : 1, vals = [...new Set(m.cel.map((c) => c[k]))].sort((a, b) => a - b), alvo = vals[Math.floor((vals.length - 1) * fr)], cs = m.cel.filter((c) => c[k] === alvo).map((c) => c[1 - k]).sort((a, b) => a - b), at = (a) => { const s = m.s0 + (j ? alvo + 0.5 : a) * m.passo, r = m.r0 + (j ? a : alvo + 0.5) * m.passo; return { x: m.U.x * s + m.V.x * r, y: m.U.y * s + m.V.y * r }; }; return [at(cs[0]), at(cs[cs.length - 1] + 1)]; };
  for (const l of o.lajes) { const pn = l.pn, c = T(pn.centro);
    if (l.r.tipo !== "macica" && !l.r.balanco) { por([{ t: `${l.nome}: pré-fabricada`, x: c[0], y: c[1], s: 6, a: "c", c: "#4b5563" }], true); continue; }
    if (o.arm === "pos") { por([[0, -4], [0, 5], [-8, -4], [8, -4], [0, 9]].map(([dx, dy]) => ({ t: l.nome, x: c[0] + dx, y: c[1] + dy, s: 8, b: 1, a: "c" })), true); if (l.r.balanco) continue; for (const it of l.itens) if (it.ang != null) { const [a, b] = linha(pn, it.ang, it.ang ? 0.3 : l.i % 2 ? 0.62 : 0.76), u = it.ang ? pn.malha.V : pn.malha.U; barra({ x: a.x - u.x * 0.05, y: a.y - u.y * 0.05 }, { x: b.x + u.x * 0.05, y: b.y + u.y * 0.05 }, 0, 0, it, u); } }
    else { por([[0, 0], [0, 4], [0, -4]].map(([dx, dy]) => ({ t: l.nome, x: c[0] + dx, y: c[1] + dy, s: 8, b: 1, a: "c" })), true); if (l.r.balanco && l.itens[0]) por([{ t: epRotulo(l.itens[0]), x: c[0], y: c[1] + 4, s: 5.5, a: "c" }], true); } }
  if (o.arm !== "neg") return; const viga = (id) => o.vigas.find((v) => v.id === id);
  for (const q of o.neg || []) { const v = viga(q.viga); if (!v) continue; const L = esDist(v.a, v.b), n = { x: -(v.b.y - v.a.y) / L, y: (v.b.x - v.a.x) / L }, sg = n.x + n.y < 0 ? -1 : 1, m = { x: v.a.x + (v.b.x - v.a.x) / L * q.t, y: v.a.y + (v.b.y - v.a.y) / L * q.t }, k = q.extensao * sg; barra({ x: m.x - n.x * k, y: m.y - n.y * k }, { x: m.x + n.x * k, y: m.y + n.y * k }, 1, 1, q, n); }
  for (const q of o.borda || []) { const v = viga(q.viga), l = o.lajes.find((x) => x.i === q.painel); if (!v || !l) continue; const L = esDist(v.a, v.b), n = { x: -(v.b.y - v.a.y) / L, y: (v.b.x - v.a.x) / L }, cc = l.pn.centro, ux = (v.b.x - v.a.x) / L, uy = (v.b.y - v.a.y) / L, t = q.t, m = { x: v.a.x + ux * t, y: v.a.y + uy * t }, sg = (cc.x - m.x) * n.x + (cc.y - m.y) * n.y < 0 ? -1 : 1, a = { x: m.x - n.x * sg * (v.b_ / 2 - 0.03), y: m.y - n.y * sg * (v.b_ / 2 - 0.03) }, b = { x: m.x + n.x * sg * (v.b_ / 2 + q.extensao), y: m.y + n.y * sg * (v.b_ / 2 + q.extensao) }, inv = n.x * sg + n.y * sg < 0; if (inv) barra(b, a, 1, 1, q, n); else barra(a, b, 1, 1, q, n); }
}
// ---------- viga: elevação com as barras e as seções ----------
function epBlocoViga(cn, g) {
  const E = 20, R = 6.2, vs = g.vaos, hM = Math.max(...vs.map((v) => v.h)), x0 = g.apoios[0].e, x1 = g.apoios[g.apoios.length - 1].d, Lx = (x1 - x0) * E;
  // negativas em fileiras sem encostar; porta-estribo e pele numa fileira cada
  const fil = (bs) => { const f = []; for (const b of bs) { let k = f.findIndex((l) => l.every((q) => b.s0 > q.s1 + 0.3 || b.s1 < q.s0 - 0.3)); if (k < 0) { f.push([]); k = f.length - 1; } f[k].push(b); } return f; };
  const fN = fil(g.neg), fP = fil(g.pos), fT = fil(g.porta), fL = fil(g.pele), topo = 10.5 + (fN.length + fT.length - 1) * R + 5, alt = hM * E;
  // seções: uma por vão diferente (meio do vão) e uma do apoio mais armado
  const ES = 50, secs = []; vs.forEach((v, i) => { const p = g.pos.find((b) => b.vao === i), e = g.est.find((b) => b.vao === i), k = `${v.b}|${v.h}|${p.n}|${p.d}|${e.d}`; if (!secs.some((s) => s.k === k)) secs.push({ k, rot: vs.length > 1 ? `vão ${v.ids.join("+")}` : "meio do vão", v, baixo: p, cima: g.porta.find((b) => b.vao === i), e, pele: g.pele.find((b) => b.vao === i) }); });
  if (g.neg.length) { const nm = g.neg.slice().sort((a, b) => b.n * b.d * b.d - a.n * a.d * a.d)[0], i = Math.min(nm.apoio, vs.length - 1), v = vs[i]; secs.push({ k: "ap", rot: `apoio ${g.apoios[nm.apoio].nome}`, v, baixo: g.pos.find((b) => b.vao === i), cima: nm, e: g.est.find((b) => b.vao === i), pele: g.pele.find((b) => b.vao === i) }); }
  const secW = secs.map((s) => Math.max(26, s.v.b * ES + 18)), hS = Math.max(...secs.map((s) => s.v.h * ES)) + 20, nomes = `${g.nomes.join(" = ")}${g.nomes.length > 1 ? `  (${g.nomes.length}×)` : ""}`;
  const hE = topo + alt + 9 + (fP.length + fL.length) * R + (g.gramp.length ? 5 : 0) + (g.vaos.some((v) => v.furos.length) ? 9 : 0) + 6;
  return { w: Math.max(Lx + 14 + secW.reduce((a, b) => a + b, 0), cn.larg(nomes, 10) * 1.1 + 4), h: Math.max(hE, hS + 8), des(x, y) {
    const X = (s) => x + 5 + (s - x0) * E, yT = y + topo; cn.txt(nomes, x, y + 4, { s: 10, b: 1 });
    const barra = (b, yy, dob) => { const a = X(b.s0), c = X(b.s1), dg = 1.9 * dob; cn.poli([...(b.g0 ? [[a, yy + dg]] : []), [a, yy], [c, yy], ...(b.g1 ? [[c, yy + dg]] : [])], 0.45, "#0474f4", null, null, true); cn.txt(epRotulo(b), (a + c) / 2, yy - 0.8, { s: 6.5, a: "c" }); if (b.g0) cn.txt(epCm(b.g0), a - 0.6, yy + dg * 0.5 + 0.8, { s: 5, a: "d", c: "#4b5563" }); if (b.g1) cn.txt(epCm(b.g1), c + 0.6, yy + dg * 0.5 + 0.8, { s: 5, c: "#4b5563" }); };
    let yy = y + 10.5; for (const f of fN) { for (const b of f) barra(b, yy, 1); yy += R; } for (const f of fT) { for (const b of f) barra(b, yy, 1); yy += R; }
    // contorno: vãos e apoios
    g.apoios.forEach((ap) => { if (ap.tipo === "livre") return; const a = X(ap.e), c = X(ap.d); cn.ret(a, yT, c - a, alt + 2.5, 0.18, "#6b7280", ap.tipo === "viga" ? [1, 0.7] : null); cn.txt(ap.nome, (a + c) / 2, yT + alt + 5.2, { s: 6.5, b: 1, a: "c" }); });
    vs.forEach((v, i) => { const a = X(i ? g.apoios[i].d : g.apoios[0].tipo === "livre" ? 0 : g.apoios[0].e), c = X(i < vs.length - 1 ? g.apoios[i + 1].e : g.apoios[i + 1].d), e = g.est.find((b) => b.vao === i), f0 = X(e.s0), f1 = X(e.s1); cn.poli([[a, yT], [c, yT], [c, yT + v.h * E], [a, yT + v.h * E]], 0.3);
      const m = Math.min(e.nE, 60); for (let k = 0; k < m; k++) { const xx = f0 + 0.5 + (f1 - f0 - 1) * k / Math.max(1, m - 1); cn.lin(xx, yT + 0.6, xx, yT + v.h * E - 0.6, 0.08, "#6b7280"); }
      const re = `${e.nE} N${e.N} Ø${epBit(e.d)} c/${epCm(e.passo)}${e.nS ? ` + ${e.nS} no apoio da viga` : ""}${e.nF ? ` + ${e.nF} nos furos` : ""}`; cn.txt(re, (f0 + f1) / 2, yT + (v.furos.length ? 2.6 : v.h * E / 2 + 0.9), { s: cn.larg(re, 6.5) < f1 - f0 - 2 ? 6.5 : 5, a: "c", f: 1 });
      cn.cota(X(v.s0), X(v.s1), yT + alt + 8.6, epCm(v.L)); });
    for (const v of vs) for (const q of v.cargas) { const xx = X(q.s); cn.poli([[xx, yT + v.h * E], [xx - 1, yT + v.h * E + 1.7], [xx + 1, yT + v.h * E + 1.7]], 0.15, "#111827", null, "#111827"); }
    yy = yT + alt + 9 + R; for (const f of fP) { for (const b of f) barra(b, yy, -1); yy += R; } for (const f of fL) { for (const b of f) barra(b, yy, -1); yy += R; }
    if (g.gramp.length) cn.txt("Grampos em U deitados no apoio: " + g.gramp.map((b) => `${g.apoios[b.lado === "A" ? b.vao : b.vao + 1].nome}: ${epRotulo(b)}`).join("; "), x + 5, yy - 1.5, { s: 6.5 });
    const furos = vs.flatMap((v, m) => v.furos.map((q) => ({ ...q, v, ap: g.apoios[m] }))); furos.forEach((q, i) => { const xx = X(q.s), yf = yT + q.v.h * E - q.alt * E; cn.circ(xx, yf, q.D / 2 * E, 0.3); cn.txt(`F${i + 1}`, xx + q.D / 2 * E + 0.6, yf + 0.8, { s: 5.5, b: 1, f: 1 }); });
    if (furos.length) { const yf = yy + (g.gramp.length ? 3 : -1.5); cn.txt("Furos: " + furos.map((q, i) => `F${i + 1} Ø${epCm(q.D)}, a ${epF(q.s - q.v.s0)} m do eixo ${q.ap.nome ? `de ${q.ap.nome}` : "da ponta"}, centro a ${epCm(q.alt)} cm do fundo`).join("; "), x + 5, yf, { s: 6.5 }); cn.txt("Tubo passante antes de concretar; um estribo a mais de cada lado; não cortar barra.", x + 5, yf + 3.4, { s: 6 }); }
    // seções
    let xs = x + Lx + 14; secs.forEach((s, i) => { const b = s.v.b * ES, h = s.v.h * ES, cx = xs + 6, cy = y + 12, c = g.cob * ES; cn.txt(s.rot, cx - 2, cy - 3, { s: 6, b: 1 }); cn.ret(cx, cy, b, h, 0.3); cn.ret(cx + c, cy + c, b - 2 * c, h - 2 * c, 0.3, "#0474f4");
      const por = (q) => { const m = q.camadas > 1 ? epPorCamada(s.v.b, g.cob, q.d) : q.n, l = []; for (let r = q.n; r > 0; r -= m) l.push(Math.min(m, r)); return l; }, pts = (q, sinal) => por(q).forEach((m, j) => { const ry = q.d / 2000 * ES, mg = c + 0.3 + ry, yy2 = sinal > 0 ? cy + mg + j * (q.d / 1000 + 0.02) * ES : cy + h - mg - j * (q.d / 1000 + 0.02) * ES; for (let n = 0; n < m; n++) cn.ponto(cx + mg + (m > 1 ? (b - 2 * mg) * n / (m - 1) : (b - 2 * mg) / 2), yy2, Math.max(0.35, ry)); });
      pts(s.cima, 1); pts(s.baixo, -1); if (s.pele) { const m = s.pele.n / 2; for (let n = 1; n <= m; n++) for (const xx of [cx + c + 0.6, cx + b - c - 0.6]) cn.ponto(xx, cy + h * n / (m + 1), 0.35); }
      cn.txt(`${s.cima.n} Ø${epBit(s.cima.d)}`, cx + b + 1, cy + 2.6, { s: 5.5 }); cn.txt(`${s.baixo.n} Ø${epBit(s.baixo.d)}`, cx + b + 1, cy + h - 1, { s: 5.5 }); cn.cota(cx, cx + b, cy + h + 4, epCm(s.v.b)); cn.cota(cy, cy + h, cx - 1.8, epCm(s.v.h), true);
      cn.txt(`N${s.e.N} ${epCm(s.e.bi)}×${epCm(s.e.hi)}`, cx, cy + h + 7.2, { s: 5.5 }); xs += secW[i]; });
  } };
}
// ---------- pilar: seção e barras ----------
function epBlocoPilar(cn, g) {
  const ES = 50, b = g.b * ES, h = g.h * ES, nomes = epQuebra(cn, `${g.ids.join(" = ")}${g.ids.length > 1 ? ` (${g.ids.length}×)` : ""}`, 62, 9), H = 5 + nomes.length * 4.2, info = [`Lance ${epCm(g.lance)} cm`, `${epRotulo(g.long)}`, `${epRotulo(g.est)}  (${epCm(g.est.bi)}×${epCm(g.est.hi)})`, ...(g.gr ? [`${epRotulo(g.gr)}  gancho`] : []), g.segue ? `Emenda em cima: ${epCm(g.em)} cm` : "Termina neste nível"];
  return { w: 74, h: H + Math.max(b + 12, info.length * 4.2 + 4) + 4, des(x, y) {
    nomes.forEach((t, i) => cn.txt(t, x, y + 4 + i * 4.2, { s: 9, b: 1 })); const cx = x + 5, cy = y + H + 2, c = g.c * ES; cn.ret(cx, cy, h, b, 0.35); cn.ret(cx + c, cy + c, h - 2 * c, b - 2 * c, 0.3, "#0474f4");
    for (const [u, v] of g.dis.q) cn.ponto(cx + h / 2 + u * ES, cy + b / 2 + v * ES, Math.max(0.4, g.br.d / 2000 * ES)); for (const q of g.dis.g) q.dir === "b" ? cn.lin(cx + h / 2 + q.x * ES, cy + c, cx + h / 2 + q.x * ES, cy + b - c, 0.3, "#0474f4") : cn.lin(cx + c, cy + b / 2 + q.y * ES, cx + h - c, cy + b / 2 + q.y * ES, 0.3, "#0474f4");
    cn.cota(cx, cx + h, cy + b + 4, epCm(g.h)); cn.cota(cy, cy + b, cx - 1.8, epCm(g.b), true); const tx = x + Math.max(26, h + 10); info.forEach((t, i) => cn.txt(t, tx, cy + 2 + i * 4.2, { s: 6.8, b: i === 1 }));
  } };
}
// ---------- bloco ou sapata: planta, corte e barras ----------
function epBlocoFundacao(cn, g) {
  const ES = 40, f = g.f, bl = g.bloco, L = bl.L * ES, B = bl.B * ES, h = bl.h * ES, nomes = epQuebra(cn, `${g.ids.join(" = ")}${g.qtd > 1 ? ` (${g.qtd}×)` : ""}`, Math.max(70, L + 10), 9), H = 5 + nomes.length * 4.2;
  const tit = f.soBroca ? `Broca Ø${epCm(f.D)} × ${epF(f.L, 1)} m sob o baldrame` : f.sapata ? `Sapata ${epCm(bl.L)}×${epCm(bl.B)}×${epCm(bl.h)}` : `Bloco ${epCm(bl.L)}×${epCm(bl.B)}×${epCm(bl.h)} · ${f.n} estaca${f.n > 1 ? "s" : ""} Ø${epCm(f.D)} × ${epF(f.L, 1)} m`;
  const lt = g.itens.map((i) => `${i.rot}: ${epRotulo(i)}`), wT = Math.max(...lt.map((t) => cn.larg(t, 6.5)), cn.larg(tit, 7.5)), wD = f.soBroca ? 0 : Math.max(L, 20) + 12, pk = f.soBroca ? 0 : B + 12 + h + 14;
  return { w: Math.max(wD + wT + 6, 74), h: H + 6 + Math.max(pk, lt.length * 4 + 4), des(x, y) {
    nomes.forEach((t, i) => cn.txt(t, x, y + 4 + i * 4.2, { s: 9, b: 1 })); cn.txt(tit, x, y + H + 1, { s: 7.5, c: "#374151" }); const y0 = y + H + 6; lt.forEach((t, i) => cn.txt(t, x + wD + 4, y0 + 3 + i * 4, { s: 6.5 })); if (f.soBroca) return;
    const cx = x + 6 + L / 2, cy = y0 + B / 2, p = g.pilar, pb = p ? Math.min(p.b, p.h) * ES : 0, ph = p ? Math.max(p.b, p.h) * ES : 0, gir = f.girado ? 1 : 0; cn.ret(x + 6, y0, L, B, 0.3); for (const e of f.estacas || []) cn.circ(cx + e.x * ES, cy + e.y * ES, f.D / 2 * ES, 0.2, "#111827", [1, 0.7]);
    if (p && !f.conjunto) cn.ret(cx - (gir ? pb : ph) / 2, cy - (gir ? ph : pb) / 2, gir ? pb : ph, gir ? ph : pb, 0.3, "#111827", null, "#9ca3af"); cn.cota(x + 6, x + 6 + L, y0 + B + 4, epCm(bl.L)); cn.cota(y0, y0 + B, x + 4, epCm(bl.B), true);
    const yc = y0 + B + 12, c = ES_FUND.cobrimento * ES; cn.ret(x + 6, yc, L, h, 0.3); cn.poli([[x + 6 + c, yc + h - c - 4], [x + 6 + c, yc + h - c], [x + 6 + L - c, yc + h - c], [x + 6 + L - c, yc + h - c - 4]], 0.45, "#0474f4", null, null, true);
    if (f.superior) cn.poli([[x + 6 + c, yc + c + 3], [x + 6 + c, yc + c], [x + 6 + L - c, yc + c], [x + 6 + L - c, yc + c + 3]], 0.35, "#0474f4", null, null, true);
    if (p && !f.conjunto) { const w = gir ? pb : ph; for (const s of [-1, 1]) { cn.lin(cx + s * w / 2, yc, cx + s * w / 2, yc - 3.5, 0.25); const xx = cx + s * (w / 2 - 1.2); cn.poli([[xx, yc - 3.5], [xx, yc + h - c - 0.8], [xx + s * 3, yc + h - c - 0.8]], 0.35, "#0474f4", null, null, true); } }
    for (const e of f.estacas || []) for (const s of [-1, 1]) cn.lin(cx + e.x * ES + s * f.D / 2 * ES, yc + h, cx + e.x * ES + s * f.D / 2 * ES, yc + h + 5, 0.2, "#111827", [1, 0.7]); if (f.sapata) cn.ret(x + 5, yc + h, L + 2, ES_FUND.lastro * ES, 0.13, "#6b7280"); cn.cota(yc, yc + h, x + 4, epCm(bl.h), true);
  } };
}
// quadros de aço: posições do grupo (em colunas) e o resumo por bitola
function epQuadroAco(cn, pos, altMax) {
  const ls = pos.map((p) => [`N${p.N}`, epBit(p.d), p.forma, p.n, epCm(p.comp), epF(p.n * p.comp, 1)]), porCol = Math.max(8, Math.floor((altMax - 14) / 4.6)), bl = [];
  for (let i = 0; i < ls.length; i += porCol) bl.push(epTabela(cn, i ? "Lista de aço (continuação)" : "Lista de aço", ["Pos.", "Ø (mm)", "Forma", "Qtd.", "C (cm)", "Total (m)"], ls.slice(i, i + porCol), [12, 14, 20, 15, 16, 20], { esq: [0, 2] }));
  bl.push(epResumoAco(cn, "Resumo do aço", pos)); return bl;
}
function epResumoAco(cn, titulo, pos) { const m = {}; for (const p of pos) m[p.d] = (m[p.d] || 0) + p.n * p.comp; const ds = Object.keys(m).map(Number).sort((a, b) => a - b), tot = ds.reduce((s, d) => s + m[d] * esKgBarra(d), 0), ls = ds.map((d) => [d <= 5 ? "CA-60" : "CA-50", epBit(d), epF(m[d], 1), epF(m[d] * esKgBarra(d), 1), epF(m[d] * esKgBarra(d) * ES_BARRA.perda, 1)]), t = ["Total", "", "", epF(tot, 1), epF(tot * ES_BARRA.perda, 1)]; t.negrito = 1; ls.push(t); return epTabela(cn, titulo, ["Aço", "Ø (mm)", "Total (m)", "Peso (kg)", "+10% (kg)"], ls, [16, 14, 20, 20, 20], { esq: [0] }); }

// A lista de aço das pranchas nos campos do orçamento: mesmos grupos de esParaOrcamento (eo), com os metros reais de
// cada posição, mais o que só o detalhamento tem: lajes por tipo (área e concreto), aço das lajes e das escadas
function epParaOrcamento(eo, calc, params) {
  const D = epDetalhar(calc, params), fora = new Set(), r2 = (x) => Math.round(x * 100) / 100, soma = (g, l) => { for (const p of l) { const k = ES_BITOLA_ORC[p.d]; if (!k) { fora.add(p.d); continue; } g[k] = (g[k] || 0) + p.n * (p.vezes || 1) * p.comp; } return g; }, arr = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, r2(v)]));
  const doTipo = (tipo, f) => D.grupos.filter((g) => g.tipo === tipo && f(g)), aco = (tipo, f) => { const o = {}; for (const g of doTipo(tipo, f)) soma(o, g.pos); return arr(o); }, cima = (g) => g.k > 0, chao = (g) => g.k === 0;
  const fu = { estacas: {}, sapatas: {}, arranques: {} }; for (const g of doTipo("fundacao", () => true)) for (const x of g.itens) for (const p of x.itens) soma(fu[/^estaca,/.test(p.rot) ? "estacas" : /^arranque/.test(p.rot) ? "arranques" : "sapatas"], [p]);
  const esc = {}, laje = (f) => { const o = { areaPre: 0, concretoPre: 0, areaMacica: 0, concretoMacica: 0 }, tp = {}, a = {}; let tem = false;
    calc.lanc.forEach((e, k) => { if (!f({ k })) return; for (const l of e.lajes || []) { const A = esAreaPoli(l.pts), pre = l.tipo === "trelicada" || l.tipo === "protendida"; tem = true; o[pre ? "areaPre" : "areaMacica"] += A; o[pre ? "concretoPre" : "concretoMacica"] += A * (l.concretoM2 != null ? l.concretoM2 : l.esp); if (pre) tp[l.tipo] = (tp[l.tipo] || 0) + A; } });
    for (const g of doTipo("lajes", f)) { for (const x of g.itens) soma(a, x.itens); soma(a, [...g.neg, ...g.borda]); for (const q of g.esc) soma(esc, q.itens); }
    return tem ? { ...Object.fromEntries(Object.entries(o).map(([k, v]) => [k, r2(v)])), tipo: (tp.protendida || 0) > (tp.trelicada || 0) ? "Protendida" : tp.trelicada ? "Treliça" : "", ferro: arr(a) } : null; };
  const lT = laje(chao), lC = calc.lanc.length > 1 ? laje(cima) : null;
  return { ...eo, detalhado: true, colunasTerreo: { ...eo.colunasTerreo, ferro: aco("pilares", chao) }, colunasPav1: eo.colunasPav1 ? { ...eo.colunasPav1, ferro: aco("pilares", cima) } : null,
    vigaRespaldoTerreo: { ...eo.vigaRespaldoTerreo, ferro: aco("vigas", (g) => !g.baldrame && g.k === 0) }, vigaRespaldoPav1: eo.vigaRespaldoPav1 ? { ...eo.vigaRespaldoPav1, ferro: aco("vigas", (g) => !g.baldrame && g.k > 0) } : null,
    baldrames: { ...eo.baldrames, ferro: aco("vigas", (g) => g.baldrame) }, fundacao: { ...eo.fundacao, ferro: Object.fromEntries(Object.entries(fu).map(([k, v]) => [k, arr(v)])) },
    lajeTerreo: lT, lajePav1: lC, escadaFerro: Object.keys(esc).length ? arr(esc) : null, foraCatalogo: [...new Set([...(eo.foraCatalogo || []), ...fora])], kg: D.kg };
}
// folhas, encaixe dos blocos e carimbo: comum ao estrutural e ao elétrico. o: { disciplina, letra }
function epFolhas(jsPDF, info, o) {
  const F = EP_FOLHAS[info.folha] || EP_FOLHAS.a2, doc = new jsPDF({ orientation: "landscape", unit: "mm", format: [F.w, F.h], compress: true }), cn = epCaneta(doc);
  const mE = 20, m = 8, carH = 30, A = { x: mE + 6, y: m + 6, w: F.w - mE - m - 12, h: F.h - 2 * m - carH - 12 }, folhas = [];
  const nova = (tit) => { if (folhas.length) doc.addPage([F.w, F.h], "landscape"); folhas.push(tit); };
  // blocos em prateleiras, na ordem
  // (grupo que cabe inteiro no que sobrou da folha anterior entra nela, com o título dele)
  // prateleiras; bloco menor desce para baixo do anterior quando cabe na altura da prateleira
  const prat = (bl, y0, folga) => { let x = A.x, y = y0, hL = 0, col = null; const r = [];
    for (const b of bl) {
      if (col && b.w <= Math.max(col.w, A.x + A.w - col.x) && col.y + b.h <= y + hL + 0.01) { r.push([b, col.x, col.y]); col.y += b.h + 6; col.w = Math.max(col.w, b.w); x = Math.max(x, col.x + col.w + 8); continue; }
      if (x > A.x && x + b.w > A.x + A.w) { x = A.x; y += hL + 6; hL = 0; }
      if (y > y0 && y + b.h > A.y + A.h && folga) { r.push(null); x = A.x; y = y0 = A.y; hL = 0; }
      r.push([b, x, y]); col = { x, y: y + b.h + 6, w: b.w }; x += b.w + 8; hL = Math.max(hL, b.h);
    } return { r, fim: y + hL }; };
  let cy = null;
  const grupo = (tit, blocos, semTit) => {
    const bl = blocos.filter(Boolean), cab = semTit ? [] : [{ w: A.w, h: 7, des(x, y) { cn.txt(tit, x, y + 5, { s: 12, b: 1 }); } }], pinta = (r) => { for (const q of r) if (!q) nova(tit); else q[0].des(q[1], q[2]); };
    if (cy != null) { const q = prat([...cab, ...bl], cy + 9); if (q.fim <= A.y + A.h) { cn.lin(A.x, cy + 5, A.x + A.w, cy + 5, 0.13, "#9ca3af"); pinta(q.r); folhas[folhas.length - 1] += ` + ${tit}`; cy = q.fim; return; } }
    nova(tit); const q = prat([...cab, ...bl], A.y, true); pinta(q.r); cy = q.fim;
  };
  const fechar = (rodape) => {
  // moldura e carimbo de cada folha
  const tot = folhas.length; folhas.forEach((t, i) => { doc.setPage(i + 1); cn.ret(mE, m, F.w - mE - m, F.h - 2 * m, 0.6); const y = F.h - m - carH, x = F.w - m - Math.min(330, F.w - mE - m), w = F.w - m - x, c1 = x + w * 0.48, c2 = x + w * 0.86; cn.ret(x, y, w, carH, 0.4, "#111827", null, "#ffffff"); cn.lin(c1, y, c1, y + carH, 0.25); cn.lin(c2, y, c2, y + carH, 0.25);
    const cab = (s, max, wd) => { let q = max; while (q > 6 && cn.larg(s, q) * 1.08 > wd) q -= 0.5; return q; }; cn.txt(o.disciplina, x + 3, y + 5, { s: 7, c: "#4b5563" }); cn.txt(t, x + 3, y + 12, { s: cab(t, 13, c1 - x - 6), b: 1 }); cn.txt(info.obra || "", x + 3, y + 18, { s: 8 }); cn.txt(info.escritorio || "", x + 3, y + 23, { s: 8 }); cn.txt(`Data: ${info.data || ""}`, x + 3, y + 28, { s: 7, c: "#4b5563" });
    cn.txt("Responsável técnico", c1 + 3, y + 5, { s: 7, c: "#4b5563" }); cn.lin(c1 + 3, y + 18, c2 - 3, y + 18, 0.18); cn.txt("Nome, registro e assinatura", c1 + 3, y + 21, { s: 6, c: "#4b5563" }); cn.txt("ART ou RRT nº", c1 + 3, y + 27, { s: 7, c: "#4b5563" });
    cn.txt("Folha", c2 + 3, y + 5, { s: 7, c: "#4b5563" }); cn.txt(`${o.letra}${String(i + 1).padStart(2, "0")}`, c2 + 3, y + 15, { s: 18, b: 1 }); cn.txt(`de ${String(tot).padStart(2, "0")}`, c2 + 3, y + 20, { s: 8 }); cn.txt(rodape, c2 + 3, y + 27, { s: 6.5, c: "#4b5563" }); });
  };
  return { F, doc, cn, A, folhas, grupo, fechar };
}
// monta e devolve { blob, folhas: [título] }
function epPdf(jsPDF, calc, params, info = {}) {
  const D = epDetalhar(calc, params), P = D.P, { doc, cn, A, folhas, grupo, fechar } = epFolhas(jsPDF, info, { disciplina: "PROJETO ESTRUTURAL", letra: "E" });
  const escDe = (w, h) => [50, 75, 100, 125, 150, 200, 250].find((e) => w * 1000 / e + 40 <= A.w && h * 1000 / e + 44 <= A.h) || 250;
  const caixa = calc.lanc.flatMap((e) => e.pilares), ext = (k) => (caixa.length ? Math.max(...caixa.map((p) => p[k])) - Math.min(...caixa.map((p) => p[k])) + 1.6 : 1), esc = escDe(ext("x"), ext("y"));
  const fund = D.grupos.find((g) => g.tipo === "fundacao"), c = ES_NBR.cobrimento, L0 = calc.lanc[0];
  // notas gerais
  const notas = [`Concreto C${P.fck}, relação a/c até ${epF(ES_NBR.fatorAC ? ES_NBR.fatorAC[P.caa] : { 1: 0.65, 2: 0.6, 3: 0.55, 4: 0.45 }[P.caa])}; agressividade ${["", "I", "II", "III", "IV"][P.caa]} (NBR 6118:2026, Tabelas 7.1 e 7.2).`, `Cobrimento: laje ${c.laje[P.caa]} mm; viga e pilar ${c.vigaPilar[P.caa]} mm; em contato com o solo ${c.contatoSolo[P.caa]} mm; blocos e sapatas ${ES_FUND.cobrimento * 1000} mm.`, "Aço CA-50; Ø5 em CA-60. Comprimentos (C) em cm, medidos por fora; o corte desconta as dobras.", "Dobras: pino de 5Ø até Ø16 e 8Ø a partir de Ø20; estribo com pino de 3Ø e gancho de 135° com ponta de 5 cm (9.4.2.3 e 9.4.6.1).", "Estribos do pilar também no cruzamento com vigas e lajes (18.4.3).", "Medidas das plantas em metros, de eixo a eixo dos pilares. Seções em cm (largura × altura).",
    ...(fund && fund.itens.some((g) => g.f.estimado) ? ["FUNDAÇÃO ESTIMADA, SEM SONDAGEM: não executar antes da sondagem SPT (NBR 6122 e NBR 8036) e da revisão das cargas."] : fund ? ["Fundação: conferir com a sondagem SPT do terreno antes de executar (NBR 6122 e NBR 8036)."] : []), "Lajes pré-fabricadas: seguir também o projeto do fabricante (escoramento, malha da capa e contraflecha).", "Conferir as medidas com a arquitetura e na obra antes de executar.", ...(D.avisos.length ? [`NÃO EXECUTAR, itens a resolver: ${D.avisos.slice(0, 12).join("; ")}${D.avisos.length > 12 ? `; e mais ${D.avisos.length - 12}` : ""}.`] : [])];
  const blocoNotas = (w) => { const ls = notas.flatMap((t, i) => epQuebra(cn, `${i + 1}. ${t}`, w, 7)); return { w, h: 8 + ls.length * 3.6, des(x, y) { cn.txt("Notas", x, y + 4, { s: 9.5, b: 1 }); ls.forEach((t, i) => cn.txt(t, x, y + 9 + i * 3.6, { s: 7 })); } }; };
  const blocoEscNota = { w: 120, h: 24, des(x, y) { ["Quando o lance chega num patamar em cima, as barras de baixo se cruzam e", "ancoram na face de cima: não dobrar acompanhando o canto.", "O patamar precisa de viga ou parede estrutural na borda de fora.", "Escada em laje maciça; degraus concretados junto. Lance que sai do térreo: apoiar em baldrame."].forEach((t, i) => cn.txt(t, x, y + 4 + i * 4, { s: 7 })); } };
  const legenda = { w: 78, h: 22, des(x, y) { cn.txt("Legenda", x, y + 4, { s: 9.5, b: 1 }); cn.ret(x, y + 7, 7, 3.5, 0.3, "#111827", null, "#6b7280"); cn.txt("pilar que continua para cima", x + 10, y + 10, { s: 7 }); cn.ret(x, y + 12.5, 7, 3.5, 0.3); cn.lin(x, y + 12.5, x + 7, y + 16, 0.18); cn.txt("pilar que termina neste nível", x + 10, y + 15.5, { s: 7 }); cn.lin(x, y + 20, x + 7, y + 20, 0.25, "#0474f4"); cn.txt("sentido das vigotas ou da armadura da laje", x + 10, y + 21, { s: 7 }); } };
  if (fund) {
    const pls = L0.pilares.filter((p) => !p.broca), ox = Math.min(...pls.map((p) => p.no.x)), oy = Math.max(...pls.map((p) => p.no.y)), fs = calc.dim.fundacao || [], num = (s) => +String(s).replace(/\D/g, "");
    const ls = pls.slice().sort((a, b) => num(a.id) - num(b.id)).map((p) => { const f = fs.find((q) => q.id === p.id) || {}, bl = f.bloco || f.sapata; return [p.id, `${epCm(p.b)}×${epCm(p.h)}`, epF(p.x - ox), epF(oy - p.y), epF(f.Nk || 0, 1), f.semBloco ? "conjunto" : f.sapata ? "sapata" : f.n ? `${f.n} Ø${epCm(f.D)} × ${epF(f.L, 1)}` : "", bl ? `${epCm(bl.L)}×${epCm(bl.B)}×${epCm(bl.h)}` : ""]; }), porC = Math.max(10, Math.floor((A.h - 16) / 4.6)), tabs = []; for (let i = 0; i < ls.length; i += porC) tabs.push(epTabela(cn, i ? "Pilares e cargas (continuação)" : "Pilares e cargas (Nk no topo da fundação)", ["Pilar", "Seção", "X (m)", "Y (m)", "Nk (kN)", "Estacas (m)", "Bloco (cm)"], ls.slice(i, i + porC), [14, 16, 15, 15, 17, 28, 28], { esq: [0, 1, 5, 6] }));
    grupo("Locação dos pilares e fundação", [epPlanta(cn, { titulo: "Locação e fundação", lanc: L0, tipo: "fundacao", vigas: L0.vigas.filter((v) => v.baldrame), det: fund, fund: fs, esc, nota: "X e Y do centro do pilar, a partir do eixo mais à esquerda e mais embaixo" }), ...tabs, blocoNotas(Math.min(150, A.w))], 1);
    grupo("Fundação: armação", [...fund.itens.map((g) => epBlocoFundacao(cn, g)), ...epQuadroAco(cn, fund.pos, A.h)]);
  }
  const formas = []; if (L0.vigas.some((v) => v.baldrame)) formas.push(epPlanta(cn, { titulo: "Forma dos baldrames", lanc: L0, tipo: "forma", vigas: L0.vigas.filter((v) => v.baldrame), esc }));
  calc.lanc.forEach((e, k) => { const g = D.grupos.find((q) => q.tipo === "lajes" && q.k === k); formas.push(epPlanta(cn, { titulo: `Forma do teto, ${D.nomeP(k)}`, lanc: e, tipo: "forma", vigas: e.vigas.filter((v) => !v.baldrame), lajes: g ? g.lajes : [], acima: calc.lanc[k + 1] || { pilares: [] }, esc })); });
  grupo("Plantas de forma", [...formas, legenda], 1);
  if (calc.lanc.some((e) => e.vigas.some((v) => (v.furos || []).length))) notas.push("Furos em vigas: só os indicados (NBR 6118, 13.2.5.1). Não furar viga pronta sem consultar o responsável.");
  for (const g of D.grupos.filter((q) => q.tipo === "vigas")) grupo(`${g.titulo}: armação`, [...g.itens.map((i) => epBlocoViga(cn, i)), ...epQuadroAco(cn, g.pos, A.h)]);
  { const ps = D.grupos.filter((q) => q.tipo === "pilares"); if (ps.length) { const bl = []; for (const g of ps) { bl.push({ w: A.w, h: 7, des(x, y) { cn.txt(g.titulo, x, y + 5, { s: 12, b: 1 }); } }, ...g.itens.map((i) => epBlocoPilar(cn, i)), ...epQuadroAco(cn, g.pos, A.h)); if (g.k) { const ls = calc.lanc[g.k].pilares.filter((p) => !p.broca).map((p) => { const q = epMesmoPilar(p, calc.lanc[g.k - 1].pilares); return [p.id, q ? q.id : "nasce na viga"]; }).filter((l) => l[0] !== l[1]); if (ls.length) bl.push(epTabela(cn, "Pilares com outro número embaixo", [D.nomeP(g.k), D.nomeP(g.k - 1)], ls, [30, 34], { esq: [0, 1] })); } } grupo("Pilares: armação", bl, 1); } }
  { const ls = D.grupos.filter((q) => q.tipo === "lajes"); if (ls.length) { const bl = []; const tp = { trelicada: "treliçada", protendida: "protendida", macica: "maciça" };
    for (const g of ls) { const n = (i) => i.rot + ": " + epRotulo(i);
      // barras de cima: uma linha por posição, com a quantidade em cada viga
      const juntas = (tipo, l) => { const m = new Map(); for (const q of l) { if (!m.has(q.N)) m.set(q.N, []); m.get(q.N).push(q); } return [...m.values()].map((v) => ["", tipo, "", "", "", `N${v[0].N} Ø${epBit(v[0].d)} c/${epCm(v[0].passo)} C=${epCm(v[0].comp)}: ${v.map((q) => `${q.n} na ${q.viga}`).join(", ")}`, ""]); };
      const lin = [...g.lajes.map((l) => [l.nome, l.r.balanco ? "balanço" : tp[l.r.tipo] || l.r.tipo, epCm(l.h), epF(l.r.l || l.pn.vao || 0), epF(l.pn.area, 1), l.r.consultar ? `fabricante: ${epF(l.r.cargaAlem)} kN/m² além do peso próprio` : l.itens.map(n).join("; ") || "só a treliça", l.r.flecha && l.r.flecha.contraflecha ? epF(l.r.flecha.contraflecha * 100, 1) : ""]), ...juntas("negativa", g.neg), ...juntas("borda", g.borda || []), ...g.esc.map((e) => [e.nome, "escada", epCm(e.h), epF(e.l), "", e.cortes.length ? "ver a folha da escada" : e.itens.map(n).join("; "), ""])].flatMap((l) => epQuebra(cn, l[5], 170, 6.5).map((t, k) => (k ? ["", "", "", "", "", t, ""] : [...l.slice(0, 5), t, l[6]])));
      const wA = Math.max(70, ...lin.map((l) => cn.larg(l[5], 6.5) + 3)), pL = Math.max(8, Math.floor((A.h - 14) / 4.6)); for (let i = 0; i < lin.length; i += pL) bl.push(epTabela(cn, g.titulo + (i ? " (continuação)" : ""), ["Laje", "Tipo", "h (cm)", "Vão (m)", "Área (m²)", "Armação", "Contraflecha (cm)"], lin.slice(i, i + pL), [20, 20, 13, 16, 18, wA, 26], { esq: [0, 1, 5] })); if (g.pos.length) bl.push(...epQuadroAco(cn, g.pos, A.h)); }
    const res = D.grupos.map((g) => [g.titulo, epF(g.concreto), epF(Object.values(g.aco).reduce((a, b) => a + b, 0), 0)]), t = ["Total", epF(D.concreto), epF(D.kg, 0)]; t.negrito = 1; res.push(t); bl.push(epTabela(cn, "Resumo da estrutura", ["Parte", "Concreto (m³)", "Aço (kg, sem perda)"], res, [62, 24, 30], { esq: [0] }), epResumoAco(cn, "Aço de toda a estrutura", D.grupos.flatMap((g) => g.pos)));
    // plantas de armação das lajes maciças e escadas em corte, antes das tabelas
    const des = []; for (const g of ls) { const e = calc.lanc[g.k]; if (g.lajes.some((l) => l.r.tipo === "macica")) for (const [arm, t] of [["pos", "Armação de baixo das lajes"], ["neg", "Armação de cima das lajes"]]) des.push(epPlanta(cn, { titulo: `${t}, teto do ${D.nomeP(g.k)}`, lanc: e, tipo: "forma", arm, vigas: e.vigas.filter((v) => !v.baldrame), lajes: g.lajes, neg: g.neg, borda: g.borda, esc, nota: arm === "pos" ? "cada barra desenhada vale para o painel todo; bitola e comprimento na tabela das lajes" : "barras na face de cima, com gancho; bitola e comprimento na tabela das lajes" })); }
    if (des.length) grupo("Lajes: armação", des, 1); const es = ls.flatMap((g) => g.esc.flatMap((q) => q.cortes.map((_, k) => epBlocoEscada(cn, q, k)))); if (es.length) grupo("Escada: armação", [...es, blocoEscNota]);
    grupo("Lajes e resumo", bl, 1); } }
  fechar(D.avisos.length ? "NÃO EXECUTAR" : "Só vale assinada");
  return { blob: doc.output("blob"), folhas, det: D, doc };
}

// ---------- janela "Pranchas" (comum) ----------
// o: { titulo, texto, linhas: [[rótulo, valor]], avisos, tituloAvisos, arquivo, espera, gerar(JsPDF, folha) → { blob, folhas } }
function EpJanelaPdf({ titulo, texto, linhas, avisos, tituloAvisos, arquivo, espera, gerar: fazer, rodape, isMobile, fechar }) {
  const [folha, setFolha] = useState("a2"), [st, setSt] = useState({ e: "" });
  useEffect(() => () => { if (st.url) URL.revokeObjectURL(st.url); }, [st.url]);
  const nome = `${String(arquivo || "projeto").replace(/[^\p{L}\p{N} ._-]/gu, "").trim() || "projeto"}.pdf`;
  const gerar = async () => { setSt({ e: "gerando" }); try { const JsPDF = await carregarJsPDF(); await new Promise((r) => setTimeout(r, 30)); const r = await fazer(JsPDF, folha), url = URL.createObjectURL(r.blob); setSt({ e: "pronto", url, n: r.folhas.length }); const a = document.createElement("a"); a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove(); } catch (err) { setSt({ e: "erro", txt: (err && err.message) || "Não foi possível gerar o PDF." }); } };
  const azul = "#0474f4", bt = { border: "1px solid #d1d5db", background: "#fff", color: "#111827", borderRadius: 8, minHeight: 36, padding: "6px 14px", fontSize: 13.5, fontFamily: "inherit", cursor: "pointer" }, lin = (r, v) => <div key={r} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "6px 0", borderBottom: "1px solid #f0f2f5", fontSize: 13.5 }}><span style={{ color: "#4b5563" }}>{r}</span><span style={{ fontWeight: 600, textAlign: "right" }}>{v}</span></div>;
  return (
    <div role="dialog" aria-modal="true" aria-label={titulo} style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(0,0,0,0.35)", display: "flex", alignItems: isMobile ? "flex-end" : "center", justifyContent: "center" }}>
      <div data-tp-ep-janela="1" style={{ background: "#fff", borderRadius: isMobile ? "14px 14px 0 0" : 14, width: isMobile ? "100%" : 480, maxHeight: isMobile ? "92%" : "88%", overflowY: "auto", boxSizing: "border-box", padding: isMobile ? "16px 16px 24px" : 20, color: "#111827" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 8 }}><div style={{ fontSize: 16, fontWeight: 700 }}>{titulo}</div><button style={{ ...bt, minHeight: 32, padding: "4px 12px" }} onClick={fechar}>Fechar</button></div>
        {espera ? <div style={{ fontSize: 13.5, color: "#4b5563" }}>{espera}</div> : <>
          <div style={{ fontSize: 13, color: "#4b5563", lineHeight: 1.5, marginBottom: 8 }}>{texto}</div>
          {linhas.map(([a, b]) => lin(a, b))}
          {avisos.length > 0 && <div data-tp-ep-avisos="1" style={{ background: "#eef5ff", border: "1px solid #bfdbfe", borderRadius: 8, padding: "8px 10px", margin: "10px 0 0", fontSize: 13, lineHeight: 1.5 }}><b style={{ fontWeight: 600 }}>{tituloAvisos} ({avisos.length})</b>{avisos.slice(0, 12).map((a, k) => <div key={k}>{a}.</div>)}{avisos.length > 12 && <div>e mais {avisos.length - 12}.</div>}</div>}
          <label htmlFor="ep-folha" style={{ display: "block", fontSize: 12.5, color: "#4b5563", margin: "12px 0 4px" }}>Tamanho da folha</label>
          <select id="ep-folha" value={folha} onChange={(e) => { setFolha(e.target.value); setSt({ e: "" }); }} style={{ width: "100%", height: 38, border: "1px solid #d1d5db", borderRadius: 8, padding: "0 8px", fontSize: 14, fontFamily: "inherit", background: "#fff" }}>{Object.entries(EP_FOLHAS).map(([k, f]) => <option key={k} value={k}>{f.rot} ({f.w} × {f.h} mm)</option>)}</select>
          <button data-tp-ep-gerar="1" disabled={st.e === "gerando"} onClick={gerar} style={{ ...bt, width: "100%", marginTop: 12, minHeight: 42, background: azul, borderColor: azul, color: "#fff", fontWeight: 600, opacity: st.e === "gerando" ? 0.7 : 1 }}>{st.e === "gerando" ? "Gerando…" : "Gerar o PDF"}</button>
          {st.e === "pronto" && <div data-tp-ep-pronto="1" style={{ fontSize: 13, color: "#4b5563", marginTop: 8 }}>PDF com {st.n} folhas. <a href={st.url} download={nome} style={{ color: azul }}>Baixar de novo</a></div>}
          {st.e === "erro" && <div style={{ fontSize: 13, color: "#b91c1c", marginTop: 8 }}>{st.txt}</div>}
          <div style={{ fontSize: 12.5, color: "#4b5563", lineHeight: 1.5, marginTop: 12 }}>{rodape ? rodape + " " : ""}O carimbo sai com o responsável em branco. As pranchas só valem conferidas e assinadas por ele, com ART ou RRT.</div>
        </>}
      </div>
    </div>
  );
}
function EpJanela({ calc, params, info, isMobile, fechar }) {
  const det = useMemo(() => { try { return calc ? epDetalhar(calc, params) : null; } catch (err) { return null; } }, [calc, params]);
  return <EpJanelaPdf titulo="Pranchas do estrutural" texto="Locação e fundação, plantas de forma, armação de vigas, pilares, blocos ou sapatas e lajes, com a lista de aço." arquivo={`Estrutural - ${info.obra || "projeto"}`} isMobile={isMobile} fechar={fechar}
    espera={det ? null : "O cálculo ainda não terminou. Aguarde um instante e abra de novo."} linhas={det ? [["Concreto", `${epF(det.concreto)} m³`], ["Aço (sem perda)", `${epF(det.kg, 0)} kg`], ["Aço por m³", `${epF(det.kg / Math.max(0.01, det.concreto), 0)} kg/m³`]] : []}
    avisos={det ? det.avisos : []} tituloAvisos="Resolver antes de usar as pranchas" gerar={(JsPDF, folha) => epPdf(JsPDF, calc, params, { ...info, folha, data: new Date().toLocaleDateString("pt-BR") })} />;
}
