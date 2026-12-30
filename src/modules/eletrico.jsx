// eletrico.jsx — projeto elétrico do Projetar (fase Complementares). Etapa 1: a carga de
// cada ponto e a divisão dos circuitos. Etapa 2: cabo, disjuntor, DR, DPS, queda de
// tensão, fases e entrada (NBR 5410:2004; resumo em Claude outputs/Normas NBRs).
// Etapa 3: eletrodutos na planta, fios de cada trecho e curto-circuito.
// JS puro: usa as funções tp* de teste-projeto.jsx.
// Testes: node eletrico.test.mjs
//
// pavs = [{ id, nome, paredes, areas }]; cfg = projeto.eletrico (só o que mudou do padrão).

const EL_PADRAO = { chuveiro: "eletrico", chuveiroW: 7500, carro: false, carroW: 7400, solar: false, avulsas: [], circ: {}, pot: {}, agrup: 3, distMed: 15, entrada: "auto", icc: 10 };
const elConfig = (c) => ({ ...EL_PADRAO, ...(c || {}), avulsas: (c && c.avulsas) || [], circ: (c && c.circ) || {}, pot: (c && c.pot) || {} });
// limites da divisão: luz e tomadas em 127 V; 2.000 VA dá 15,7 A (cabo de 2,5 mm²)
const EL_LIM = { luz: { va: 1200, pts: Infinity }, tug: { va: 2000, pts: 10 }, tug2: { va: 3000, pts: 10 } };
// Carga de cada aparelho (VA). É valor usual de catálogo, não da norma: a etiqueta do
// aparelho manda, e o usuário ajusta no ponto. Sem valor aqui, vale o mínimo da norma.
const EL_APARELHO_VA = { geladeira: 500, freezer: 500, maquina: 1000, lava_loucas: 1500, microondas: 1500, secadora: 2000, adega: 200, coifa: 300, forno: 3000 };
const EL_BANHEIROS = ["wc", "wcSuite", "wcSuiteMaster", "lavabo", "lavaboLazer"], EL_MOLHADOS = ["cozinha", "lavanderia", "areaLazer"];
const elNomeV = (V) => (V === 220 ? "220 V" : "127 V");

// Split: consumo pela capacidade (média dos catálogos usados nos projetos do escritório)
function elVaAr(btu) {
  const T = [[7000, 750], [9000, 950], [12000, 1390], [18000, 2350], [24000, 2900], [30000, 3510], [36000, 4200]], b = +btu || 9000;
  if (b <= T[0][0]) return T[0][1]; for (let k = 1; k < T.length; k++) if (b <= T[k][0]) { const [a, x] = T[k - 1], [c, y] = T[k]; return Math.round((x + (y - x) * (b - a) / (c - a)) / 10) * 10; }
  return Math.round(b * 4200 / 36000 / 10) * 10;
}
// o que o aparelho puxa: { nome, va, proprio } ou null (vale o mínimo da norma)
function elAparelho(p, req) {
  const mo = tpModeloDe(p) || {}, nome = tpPecaDef(p.peca).nome, para = req.para || "";
  if (/coifa/.test(para) || p.peca === "coifa") return { nome: "Coifa", va: EL_APARELHO_VA.coifa };
  if (/micro/.test(para) || p.peca === "microondas") return { nome: "Micro-ondas", va: EL_APARELHO_VA.microondas };
  if (/secadora/.test(para) || p.peca === "secadora") return { nome: "Secadora", va: EL_APARELHO_VA.secadora };
  if (p.peca === "cooktop") return mo.ind ? { nome: "Cooktop elétrico", va: mo.w || 7000, proprio: true } : { nome: "Cooktop a gás", va: 100 };
  if (p.peca === "forno" || p.peca === "torre_forno") return mo.gas ? { nome: "Forno a gás", va: 100 } : { nome: para && para !== "forno" ? para[0].toUpperCase() + para.slice(1) : "Forno elétrico", va: EL_APARELHO_VA.forno, proprio: true };
  if (p.peca === "fogao") return { nome: "Fogão", va: 100 };
  if (p.peca === "maquina") return mo.id === "lavaseca" ? { nome: "Lava e seca", va: 2200, proprio: true } : { nome: "Máquina de lavar", va: EL_APARELHO_VA.maquina };
  if (EL_APARELHO_VA[p.peca]) return { nome, va: EL_APARELHO_VA[p.peca] };
  return null;
}

// Todas as cargas da casa. → [{ k, tipo: "luz"|"tug"|"tue", V, va, nome, onde, zona, pav, i: [índices em areas], pts, molhado, dr, amb }]
// k é estável (pavimento + id do elemento): os ajustes do usuário ficam presos nele.
function elCargas(pavs, conf) {
  const cfg = elConfig(conf), out = [], casa = (pavs || []).length > 1;
  for (const pv of pavs || []) {
    const areas = pv.areas || [], paredes = pv.paredes || [], sufixo = casa ? ` (${pv.nome || "pavimento"})` : "";
    const ambs = areas.map((a, i) => ({ a, i, id: tpComodoDoNome(a.nome || "") })).filter(({ a }) => a.tipo === "ambiente" && a.pts && a.pts.length >= 3 && !a.aberto);
    const chAmb = (o) => `${pv.id}|${o.a.id || "amb" + o.i}`, noAmb = (a) => { const n = a.ang != null ? { x: Math.cos(+a.ang) * 0.06, y: Math.sin(+a.ang) * 0.06 } : { x: 0, y: 0 }; return ambs.find((o) => a.amb && o.a.id === a.amb) || ambs.find((o) => tpDentroPoli({ x: a.x + n.x, y: a.y + n.y }, o.a.pts)) || null; };
    const soma = (c) => { const p = cfg.pot[c.k]; if (p > 0) { c.va = Math.round(p); c.ajustada = true; } c.onde = (c.onde || "") + sufixo; out.push({ pav: pv.id, i: [], pts: 1, ...c }); };
    // luz: uma carga por cômodo, a maior entre a soma das luminárias e o mínimo da norma
    const luzes = areas.map((a, i) => ({ a, i })).filter(({ a }) => a.tipo === "luz"), porAmb = new Map();
    for (const l of luzes) { const o = l.a.externa ? null : noAmb(l.a), k = o ? chAmb(o) : `${pv.id}|fora`; if (!porAmb.has(k)) porAmb.set(k, { o, l: [] }); porAmb.get(k).l.push(l); }
    for (const [k, { o, l }] of porAmb) {
      const s = l.reduce((t, { a }) => t + (+a.va || 0), 0), min = o ? tpVaIluminacao(tpAreaPoli(o.a.pts)) : 0, ext = !o || tpAmbienteExterno(o.a);
      soma({ k: "luz|" + k, tipo: "luz", V: 127, va: Math.max(Math.round(s), min), nome: "Iluminação", onde: o ? o.a.nome || "Ambiente" : "Área externa", zona: ext ? "externa" : "casa", i: l.map((q) => q.i), pts: l.length, amb: o ? chAmb(o) : null,
        dr: !!o && areas.some((p) => p.tipo === "peca" && p.peca === "chuveiro" && tpDentroPoli(tpCentro(tpPecaContorno(p)), o.a.pts)), minimo: min > s });
    }
    // que aparelho cada caixa atende (a caixa mais perto dele, na tensão e na altura certas)
    const caixas = areas.map((a, i) => ({ a, i })).filter(({ a }) => a.tipo === "tomada" || (a.tipo === "interruptor" && a.tom)), serve = new Map();
    for (const p of areas.flatMap((a) => (a.tipo === "peca" ? [a, ...tpSubPecas(a)] : []))) for (const q of tpTomadasDe(p) || []) {
      const ap = p.peca === "chuveiro" ? { nome: "Chuveiro", chuveiro: true } : elAparelho(p, q); if (!ap) continue; const v = q.it.t220 ? 220 : 127, c = tpCentro(tpPecaContorno(p));
      const bons = caixas.filter(({ a }) => a.tipo === "tomada" && a.itens && (v === 220 ? a.itens.t220 : a.itens.t20 || (!q.it.t20 && a.itens.t10)) && q.alts.includes(a.alt || "baixa") && tpAtendePeca(a, p, paredes)).sort((x, y) => Math.hypot(x.a.x - c.x, x.a.y - c.y) - Math.hypot(y.a.x - c.x, y.a.y - c.y));
      const livre = bons.find(({ i }) => !serve.has(i + "|" + v)) || null; if (livre) serve.set(livre.i + "|" + v, ap);
    }
    // tomadas: uma carga por caixa e por tensão (caixa dupla é um ponto só)
    const doComodo = new Map();
    for (const { a, i } of caixas) {
      const it = a.tipo === "interruptor" ? { t10: 1 } : a.itens || {}, o = a.externa ? null : noAmb(a), id = o ? o.id : null, ch = o ? chAmb(o) : `${pv.id}|fora`;
      for (const V of [127, 220]) {
        if (!(V === 220 ? it.t220 : it.t10 || it.t20)) continue;
        const k = `tom|${pv.id}|${a.id || "i" + i}|${V}`, ap = serve.get(i + "|" + V) || (a.chuveiro && V === 220 ? { nome: "Chuveiro", chuveiro: true } : null);
        const base = { k, V, onde: o ? o.a.nome || "Ambiente" : "Área externa", i: [i], amb: o ? ch : null, molhado: EL_MOLHADOS.includes(id), dr: !o || EL_BANHEIROS.includes(id) || EL_MOLHADOS.includes(id) || id === "garagem" || tpAmbienteExterno(o.a) };
        if (ap && ap.chuveiro) { if (cfg.chuveiro === "eletrico") soma({ ...base, tipo: "tue", nome: "Chuveiro", va: cfg.chuveiroW, chuveiro: true, dr: true }); continue; }
        const zona = EL_MOLHADOS.includes(id) ? (V === 220 ? "molhada" : "m:" + ch) : EL_BANHEIROS.includes(id) ? "banheiros" : !o || id === "garagem" || tpAmbienteExterno(o.a) ? "externa" : TP_DORMITORIOS.includes(id) || /^closet/.test(id || "") ? "quartos" : "social";
        const va0 = cfg.pot[k] > 0 ? cfg.pot[k] : ap ? ap.va : 0, propria = !!ap && (ap.proprio || va0 / V > 10 + 1e-9);   // NBR 5410, 9.5.3.1: acima de 10 A, circuito próprio
        if (propria || (!ap && va0 / V > 10 + 1e-9)) { soma({ ...base, tipo: "tue", nome: ap ? ap.nome : "Tomada de uso específico", va: va0 }); continue; }
        // 600 VA nos três primeiros pontos de cozinha, serviço e banheiro; 100 VA nos demais
        const nj = doComodo.get(ch) || 0; doComodo.set(ch, nj + 1); const min = (EL_MOLHADOS.includes(id) || EL_BANHEIROS.includes(id)) && nj < 3 ? 600 : 100;
        soma({ ...base, tipo: "tug", nome: ap ? ap.nome : "Tomada", va: Math.max(min, ap ? ap.va : 0), zona });
      }
    }
    for (const [i, a] of areas.entries()) if (a.tipo === "ar") { const o = noAmb(a); soma({ k: `ar|${pv.id}|${a.id || "i" + i}`, tipo: "tue", V: 220, va: elVaAr(a.btu), nome: `Ar-condicionado${a.btu ? ` ${tpFmt(+a.btu, 0)} BTU/h` : ""}`, onde: o ? o.a.nome || "Ambiente" : "", i: [i] }); }
    // portão automatizado: ponto de força próprio
    paredes.forEach((w) => (w.ab || []).forEach((o) => { if (o.motor && tpEsq(o.tipo).cat === "G" && o.tipo !== "grade_fixa") soma({ k: `portao|${pv.id}|${o.id}`, tipo: "tue", V: 220, va: 600, nome: "Motor do portão", onde: "", dr: true, pos: [elNaParede(w, o, pv)] }); }));
  }
  if (cfg.carro) out.push({ k: "carro", tipo: "tue", V: 220, va: cfg.pot.carro > 0 ? cfg.pot.carro : cfg.carroW, nome: "Carregador de carro elétrico", onde: "", i: [], pts: 1, dr: true });
  if (cfg.solar) out.push({ k: "solar", tipo: "tue", V: 220, va: 0, nome: "Espera para energia solar", onde: "", i: [], pts: 1, gera: true });
  cfg.avulsas.forEach((x) => out.push({ k: "avulsa|" + x.id, tipo: "tue", V: x.V === 127 ? 127 : 220, va: Math.max(0, Math.round(+x.va || 0)), nome: x.nome || "Carga avulsa", onde: "", i: [], pts: 1, avulsa: x.id }));
  return out;
}

// Divide as cargas em circuitos e numera. cfg.circ[k] = chave do circuito ou "proprio" (escolha do usuário).
// → { cargas, circuitos: [{ n, ch, tipo, V, va, A, pts, cargas, nome, dr }], de: { chave da carga: circuito }, total, reserva, avisos }
function elCircuitos(pavs, conf) {
  const cfg = elConfig(conf), cargas = elCargas(pavs, cfg), circ = [], ordPav = new Map((pavs || []).map((p, i) => [p.id, i]));
  const novo = (ch, tipo, V) => { const c = { ch, tipo, V, cargas: [] }; circ.push(c); return c; }, vaDe = (c) => c.cargas.reduce((t, q) => t + q.va, 0), ptsDe = (c) => c.cargas.reduce((t, q) => t + q.pts, 0);
  const grupos = new Map(), chG = (q) => (q.tipo === "luz" ? `luz|${q.pav}|${q.zona}` : `tug|${q.pav}|${q.zona}|${q.V}`);
  for (const q of cargas) { if (q.tipo === "tue") { novo("p|" + q.k, "tue", q.V).cargas.push(q); continue; } const g = chG(q); if (!grupos.has(g)) grupos.set(g, []); grupos.get(g).push(q); }
  for (const [g, l] of grupos) {
    const tipo = l[0].tipo, lim = EL_LIM[tipo === "luz" ? "luz" : l[0].V === 220 ? "tug2" : "tug"], blocos = new Map(); let n = 0;
    for (const q of l) { const b = q.amb || q.k; if (!blocos.has(b)) blocos.set(b, []); blocos.get(b).push(q); }
    const meus = [], abre = () => { const c = novo(`${g}|${n++}`, tipo, l[0].V); meus.push(c); return c; }, cabe = (c, qs) => vaDe(c) + qs.reduce((t, q) => t + q.va, 0) <= lim.va + 1e-9 && (tipo === "luz" || ptsDe(c) + qs.length <= lim.pts);
    // o cômodo fica inteiro num circuito; só se divide quando sozinho já passa do limite
    for (const qs of blocos.values()) { let c = meus.find((m) => cabe(m, qs)); if (c || cabe({ cargas: [] }, qs)) { (c || abre()).cargas.push(...qs); continue; } for (const q of qs) { c = [...meus].reverse().find((m) => cabe(m, [q])) || abre(); c.cargas.push(q); } }
  }
  // escolhas do usuário: outro circuito do mesmo tipo e tensão, ou um só para ele
  for (const q of cargas) {
    const alvo = cfg.circ[q.k]; if (!alvo || q.tipo === "tue") continue; const de = circ.find((c) => c.cargas.includes(q)), para = alvo === "proprio" ? (de.cargas.length > 1 ? novo("p|" + q.k, q.tipo, q.V) : null) : circ.find((c) => c.ch === alvo && c.tipo === q.tipo && c.V === q.V);
    if (para && para !== de) { de.cargas = de.cargas.filter((x) => x !== q); para.cargas.push(q); q.movida = true; }
  }
  const ordem = (c) => [c.tipo === "luz" ? 0 : c.tipo === "tug" ? (c.V === 127 ? 1 : 2) : 3, ordPav.has(c.cargas[0].pav) ? ordPav.get(c.cargas[0].pav) : 99], vivos = circ.filter((c) => c.cargas.length).map((c, i) => ({ c, i, o: ordem(c) })).sort((a, b) => a.o[0] - b.o[0] || a.o[1] - b.o[1] || a.i - b.i).map(({ c }) => c), de = {};
  vivos.forEach((c, i) => { c.n = i + 1; c.va = vaDe(c); c.A = c.va / c.V; c.pts = ptsDe(c); c.dr = c.cargas.some((q) => q.dr); c.nome = elNomeCircuito(c); c.cargas.forEach((q) => { de[q.k] = c; }); });
  const N = vivos.length, reserva = !N ? 0 : N <= 6 ? 2 : N <= 12 ? 3 : N <= 30 ? 4 : Math.ceil(0.15 * N);   // NBR 5410, Tabela 59
  const R = { cfg, cargas, pavs, circuitos: vivos, de, total: vivos.reduce((t, c) => t + c.va, 0), reserva };
  R.quadro = elDimensionar(R, pavs); R.avisos = [...elAvisos(vivos, pavs, cfg), ...R.quadro.avisos]; return R;
}
function elNomeCircuito(c) {
  const lug = [...new Set(c.cargas.map((q) => q.onde).filter(Boolean))], l = lug.length > 3 ? `${lug.slice(0, 2).join(", ")} e mais ${lug.length - 2}` : lug.length > 1 ? `${lug.slice(0, -1).join(", ")} e ${lug[lug.length - 1]}` : lug[0] || "";
  if (c.tipo === "luz") return `Iluminação: ${l}`; if (c.tipo === "tue") return `${c.cargas[0].nome}${l ? `: ${l}` : ""}`;
  return c.cargas.length === 1 && c.cargas[0].nome !== "Tomada" ? `${c.cargas[0].nome}: ${l}` : `Tomadas${c.V === 220 ? " 220 V" : ""}: ${l}`;
}
function elAvisos(circ, pavs, cfg) {
  const av = [];
  for (const c of circ) {
    const tomada = c.cargas[0];
    if (c.V === 127 && c.A > 16 + 1e-9) av.push(c.tipo === "tue" ? `${tomada.nome}${tomada.onde ? ` (${tomada.onde})` : ""}: ${tpFmt(c.A, 1)} A em 127 V. Prefira um aparelho de 220 V e troque a tomada` : `Circuito ${c.n}: ${tpFmt(c.A, 1)} A. Passe um dos pontos para outro circuito`);
    if (c.V === 220 && c.tipo === "tug" && c.A > 16 + 1e-9) av.push(`Circuito ${c.n}: ${tpFmt(c.A, 1)} A. Passe um dos pontos para outro circuito`);
    if (c.tipo === "luz" && c.A > 10 + 1e-9) av.push(`Circuito ${c.n}: ${tpFmt(c.A, 1)} A de iluminação. Divida em dois`);
  }
  if (cfg.chuveiro === "eletrico" && circ.some((c) => c.cargas.some((q) => q.chuveiro && q.va / q.V > 32.8))) av.push("Chuveiro acima de 32 A: eletroduto só dele, com cabo de 6 mm²; se dividir o eletroduto com outro circuito, o cabo passa a 10 mm²");
  const tem = (t) => (pavs || []).some((p) => (p.areas || []).some((a) => a.tipo === t));
  if (!tem("luz")) av.push("Nenhuma luz lançada: abra a planta do forro no Luminotécnico"); if (!tem("tomada")) av.push("Nenhuma tomada lançada: use Lançar"); if (!tem("quadro")) av.push("Falta o quadro de energia: use Lançar");
  return av;
}
// ---------- Etapa 2: cabo, disjuntor, DR, DPS, queda de tensão, fases e entrada ----------
// Conferido no texto oficial da NBR 5410:2004 (versão corrigida 2008) em 30/12/2026: Tabelas 36, 37, 42 e 58,
// 5.3.4.1 e 6.2.7. A queda (dv) é do guia da Prysmian (Rev. 9); a norma não traz. s em mm²; b1 = PVC 70 °C, eletroduto
// embutido, 2 condutores carregados; d3 = EPR 90 °C, eletroduto enterrado, 3 condutores
// carregados; dv = V/(A·km), 2 condutores, FP 0,95.
const EL_CABO = [[1.5, 17.5, null, 23.93], [2.5, 24, null, 14.68], [4, 32, null, 9.17], [6, 41, 46, 6.16], [10, 57, 61, 3.69], [16, 76, 79, 2.36], [25, 101, 101, 1.52], [35, 125, 122, 1.12], [50, 151, 144, 0.85], [70, 192, 178, 0.61]].map(([s, b1, d3, dv]) => ({ s, b1, d3, dv }));
const EL_FCA = [1, 0.8, 0.7, 0.65, 0.6, 0.57];   // 1 a 6 circuitos no mesmo eletroduto
const EL_DISJ = [10, 16, 20, 25, 32, 40, 50, 63], EL_DR = [40, 63, 80, 100, 125], EL_QUADROS = [12, 18, 24, 36, 48, 54, 72];
const EL_QUEDA = { terminal: 4, total: 5, alimentador: 1.5 }, EL_DIST = 15;   // %, e distância da carga sem posição no desenho (m)
const elPe = (s) => (s <= 16 ? s : s <= 35 ? 16 : s / 2), elMm = (s) => `${tpFmt(s, s % 1 ? 1 : 0)}\u00a0mm²`;
function elNaParede(w, o, pv) { const L = tpLen(w) || 1; return { x: w.a.x + (w.b.x - w.a.x) * o.x / L, y: w.a.y + (w.b.y - w.a.y) * o.x / L, h: 0.5, nivel: +pv.nivel || 0 }; }
// ---------- CPFL, GED 13 v. 46.0 (19/03/2026): carga instalada, demanda e padrão de entrada ----------
// Tabela 1, 127/220 V. ate = kW de carga (A e B) ou kVA de demanda (C); cu, al e terra em mm²; duto em mm.
const EL_CPFL = [["A1", "mono", 6, 6, 10, 32, 32, 6, 90], ["A2", "mono", 12, 16, 16, 32, 63, 10, 90], ["B1", "bi", 18, 16, 16, 32, 63, 10, 90], ["B2", "bi", 25, 25, 25, 40, 80, 10, 90], ["C1", "tri", 23, 16, 25, 40, 63, 10, 90], ["C2", "tri", 30, 25, 25, 40, 80, 10, 90], ["C3", "tri", 38, 35, 35, 40, 100, 10, 90], ["C4", "tri", 47, 50, 50, 50, 125, 16, 200], ["C5", "tri", 57, 70, 70, 60, 150, 25, 300], ["C6", "tri", 76, 95, 95, 60, 200, 35, 300]].map(([id, tipo, ate, cu, al, duto, disj, terra, poste]) => ({ id, tipo, ate, cu, al, duto, disj, terra, poste, indireta: disj > 100 }));
// Tabela 2: carga mínima de tomadas (W) pela área; acima de 250 m², 3 tomadas de 600 W e as demais do projeto a 100 W
function elTomadasCpfl(m2, n) { const T = [[8, 700], [15, 900], [20, 1600], [30, 1700], [50, 2400], [70, 2500], [90, 2600], [110, 2700], [140, 2800], [170, 2900], [200, 3000], [220, 3100], [250, 3200]], x = T.find((q) => m2 <= q[0]); return x ? x[1] : Math.max(3200, 1800 + 100 * Math.max(0, n - 3)); }
// Fator de demanda: geral = luz e tomadas (Tabela 3, por kW); os outros pelo número de aparelhos
const EL_FD = { aquec: [1, 1, 0.84, 0.76, 0.7, 0.65, 0.6, 0.57, 0.54, 0.52, 0.49, 0.48, 0.46, 0.45, 0.44, 0.43, 0.42, 0.41, 0.4, 0.4, 0.39, 0.39, 0.39, 0.38], linha: [1, 0.7, 0.7, 0.7, 0.6, 0.6, 0.5], fogao: [1, 0.6, 0.48, 0.4, 0.37, 0.35, 0.33, 0.32, 0.31, 0.3, 0.3, 0.28] };   // Tabelas 4, 6 e 7
function elFatorDemanda(tipo, va, n) {
  if (tipo === "geral") { const f = [0.86, 0.75, 0.66, 0.59, 0.52, 0.45, 0.4, 0.35, 0.31, 0.27]; return va <= 0 ? 1 : f[Math.ceil(va / 1000 - 1e-9) - 1] || 0.24; }
  const f = EL_FD[tipo]; return !f || n < 1 ? 1 : f[Math.min(n, f.length) - 1];   // ar em residência e carro: 1
}
const elDemandaMotores = (l) => [...l].sort((a, b) => b - a).reduce((t, v, i) => t + v * (i === 0 ? 1 : i === 1 ? 0.9 : i < 5 ? 0.8 : 0.7), 0);   // Tabela 10
// → { kW, demanda (VA), area, itens: [[nome, W, VA de demanda]] }
function elCargaCpfl(cargas, pavs) {
  const g = { aquec: [], linha: [], fogao: [], ar: [], carro: [], motor: [], outros: [] }; let comum = 0, tomadas = 0, area = 0, comodos = 0;
  for (const p of pavs || []) for (const a of p.areas || []) if (a.tipo === "ambiente" && a.pts && a.pts.length >= 3 && !a.aberto && (!tpAmbienteExterno(a) || tpComodoDoNome(a.nome || "") === "garagem")) { area += tpAreaPoli(a.pts); comodos++; }
  for (const q of cargas) {
    if (!q.va) continue; const n = q.nome || "";
    if (q.avulsa || /portão/.test(n)) g.motor.push(q.va); else if (q.k === "carro") g.carro.push(q.va); else if (/^Ar-cond/.test(n)) g.ar.push(q.va);
    else if (q.chuveiro) g.aquec.push(Math.max(6500, q.va));   // 6.18: chuveiro com no mínimo 6.500 W
    else if (/^Cooktop el/.test(n)) g.fogao.push(q.va); else if (/secadora|lava e seca/i.test(n)) g.linha.push(Math.max(2500, q.va)); else if (/^forno el|micro-ondas|lava-?\s?lou/i.test(n)) g.linha.push(Math.max(1400, q.va));
    else if (q.tipo === "tue") g.outros.push(q.va); else { comum += q.va; if (q.tipo === "tug") tomadas++; }
  }
  if (!cargas.some((q) => q.va)) return { kW: 0, demanda: 0, area, itens: [] };
  g.aquec.push(1000);   // ferro elétrico, como nos exemplos da GED
  const s = (l) => l.reduce((a, b) => a + b, 0), min = elTomadasCpfl(area, tomadas) + 100 * Math.max(1, comodos), W = { ...Object.fromEntries(Object.entries(g).map(([k, l]) => [k, s(l)])), ar: s(g.ar) * 0.9 };   // Tabela 8: W ≈ 0,9 VA
  // luz e tomadas: a demanda é a maior entre a carga mínima da CPFL e a do projeto (NBR 5410)
  const D = { geral: Math.max(min * elFatorDemanda("geral", min), comum * elFatorDemanda("geral", comum)), motor: elDemandaMotores(g.motor) }; for (const k of ["aquec", "linha", "fogao", "ar", "carro", "outros"]) D[k] = s(g[k]) * elFatorDemanda(k, 0, g[k].length);
  const nomes = { geral: "Luz e tomadas", aquec: "Chuveiros e ferro elétrico", linha: "Forno, micro-ondas, lava-louças e secadora", fogao: "Cooktop elétrico", ar: "Ar-condicionado", motor: "Motores e outras cargas", carro: "Carro elétrico", outros: "Tomadas de uso específico" };
  const itens = Object.keys(nomes).map((k) => [nomes[k], Math.round(k === "geral" ? min : W[k]), Math.round(D[k])]).filter((x) => x[1] > 0);
  return { kW: itens.reduce((t, x) => t + x[1], 0) / 1000, demanda: Math.round(s(Object.values(D))), area, itens };
}
// Categoria: A e B pela carga, C pela demanda; o disjuntor também cobre a corrente do projeto e o maior circuito
function elCategoriaCpfl(tipo, kW, demanda, maior) {
  const Id = tipo === "tri" ? demanda / (Math.sqrt(3) * 220) : demanda / (tipo === "bi" ? 220 : 127), l = EL_CPFL.filter((c) => c.tipo === tipo), C = Math.ceil(kW - 1e-9), cabe = l.find((c) => (tipo === "tri" ? demanda / 1000 : C) <= c.ate + 1e-9 && c.disj >= Math.max(Id, maior) - 1e-9);
  return { cat: cabe || l[l.length - 1], cabe: !!cabe, Id };
}
// ---------- Etapa 3: caminho dos eletrodutos ----------
// Pelo teto: o quadro liga na caixa de teto de cada cômodo (o ponto de luz mais central), a caixa liga nas outras
// luzes do cômodo e desce para cada caixa de parede. Portão e circuito acima de 25 A: eletroduto próprio, direto do
// quadro (o do portão enterrado). Ponto de fora sem luz por perto: enterrado.
// → { nos, tr: [{ pav, de, para, tipo: "teto"|"desce"|"piso"|"proprio", L, curvas, pai, circ: Set }], ate: Map(chave da carga → m) } ou null sem quadro
const EL_PE = 2.8, EL_FOLGA = 1.1;   // teto a 2,80 m do piso; 10 % de sobra no comprimento do cabo
function elRotas(R, pavs) {
  let qd = null; for (const p of pavs || []) for (const a of p.areas || []) if (!qd && a.tipo === "quadro") qd = { x: a.x, y: a.y, h: a.altura || 1.5, nivel: +p.nivel || 0, pav: p.id }; if (!qd) return null;
  const nos = [], tr = [], ate = new Map(), no = (o) => { nos.push({ ...o, id: nos.length }); return nos[nos.length - 1]; }, dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), porPonto = new Map(), proprios = [];
  const liga = (de, para, tipo, L, curvas, circ) => { const e = { i: tr.length, pav: para.pav, de: de.id, para: para.id, tipo, L, curvas, pai: de.via != null ? de.via : null, circ: new Set(circ || []), ret: new Map() }; tr.push(e); para.via = e.i; para.d = (de.d || 0) + L; return e; };
  for (const p of pavs || []) {
    const areas = p.areas || [], nivel = +p.nivel || 0, teto = nivel + EL_PE, sobe = teto - (qd.nivel + qd.h);
    const doPav = R.circuitos.flatMap((c) => c.cargas.filter((q) => q.pav === p.id).flatMap((q) => [...q.i.map((i) => ({ c, q, i })), ...(q.pos || []).map((pos) => ({ c, q, pos }))])); if (!doPav.length) continue;
    const ambs = areas.filter((a) => a.tipo === "ambiente" && a.pts && a.pts.length >= 3 && !a.aberto), cen = (a) => tpCentro(a.pts), noAmb = (a) => { const n = a.ang != null ? { x: Math.cos(+a.ang) * 0.06, y: Math.sin(+a.ang) * 0.06 } : { x: 0, y: 0 }; return a.externa ? null : ambs.find((o) => a.amb && o.id === a.amb) || ambs.find((o) => tpDentroPoli({ x: a.x + n.x, y: a.y + n.y }, o.pts)) || null; };
    const ponto = (i) => { const a = areas[i], m = a.x2 != null ? { x: (a.x + a.x2) / 2, y: (a.y + a.y2) / 2 } : { x: a.x, y: a.y }; return { ...m, a, amb: noAmb(a), i, parede: a.tipo !== "luz" || tpLuzNaParede(a.tipoLuz) || !!a.nicho || !!a.armario || a.tipoLuz === "solo", h: a.tipo === "tomada" ? (TP_TOM_ALT[a.alt || "baixa"] || TP_TOM_ALT.baixa).h : a.tipo === "interruptor" ? 1.1 : a.tipo === "ar" ? 2.2 : a.tipoLuz === "solo" ? 0 : a.armario ? 1.4 : a.nicho ? 1.2 : 2 }; };
    const raiz = p.id === qd.pav ? no({ tipo: "quadro", pav: p.id, x: qd.x, y: qd.y, h: qd.h, d: 0 }) : no({ tipo: "prumada", pav: p.id, x: qd.x, y: qd.y, h: EL_PE, d: 0 });
    const usados = new Set(doPav.filter((x) => x.i != null).map((x) => x.i)); areas.forEach((a, i) => { if (a.tipo === "interruptor") usados.add(i); });
    const pts = [...usados].map(ponto), tetoP = pts.filter((q) => !q.parede), paredeP = pts.filter((q) => q.parede), so = new Set(doPav.filter((x) => x.c.so && x.i != null).map((x) => x.i));
    // caixas de teto: uma principal por cômodo que tem ponto; as outras luzes ligam nela pela mais perto
    const grupos = new Map(); for (const q of pts) if (!so.has(q.i) || !q.parede) { const k = q.amb ? q.amb.id || ambs.indexOf(q.amb) : null; if (k == null) continue; if (!grupos.has(k)) grupos.set(k, { amb: q.amb, luz: [], par: [] }); grupos.get(k)[q.parede ? "par" : "luz"].push(q); }
    const princ = [], porAmb = new Map(); for (const [k, g] of grupos) { const c = cen(g.amb), m = [...g.luz].sort((a, b) => dist(a, c) - dist(b, c))[0], n = no({ tipo: m ? "luz" : "caixa", pav: p.id, x: m ? m.x : c.x, y: m ? m.y : c.y, h: EL_PE, amb: k }); if (m) porPonto.set(p.id + "|" + m.i, n); g.no = n; g.resto = g.luz.filter((q) => q !== m); princ.push(n); porAmb.set(k, [n]); }
    // tronco: cada caixa entra pelo caminho curto, sem alongar demais a volta até o quadro
    const dentro = [raiz], falta = new Set(princ); while (falta.size) { let b = null; for (const n of falta) for (const d of dentro) { const L = dist(n, d), v = L + 0.35 * ((d.d || 0) + L); if (!b || v < b.v) b = { v, n, d, L }; } const daRaiz = b.d === raiz; liga(b.d, b.n, "teto", b.L + (daRaiz ? Math.max(0.3, sobe) : 0), daRaiz ? 1 : 0); dentro.push(b.n); falta.delete(b.n); }
    for (const [k, g] of grupos) { const ja = porAmb.get(k); let f = g.resto.slice(); while (f.length) { let b = null; for (const q of f) for (const d of ja) { const L = dist(q, d); if (!b || L < b.L) b = { q, d, L }; } const n = no({ tipo: "luz", pav: p.id, x: b.q.x, y: b.q.y, h: EL_PE, amb: k }); porPonto.set(p.id + "|" + b.q.i, n); liga(b.d, n, "teto", b.L, 0); ja.push(n); f = f.filter((q) => q !== b.q); } }
    // paredes: caixas no mesmo ponto formam uma descida só
    const forro = [...princ.map((n) => n), ...[...porAmb.values()].flat()].filter((n, i, l) => l.indexOf(n) === i), desc = new Map();
    for (const q of paredeP) { if (so.has(q.i)) continue; const k = [Math.round(q.x * 20), Math.round(q.y * 20), q.amb ? q.amb.id : ""].join("|"); if (!desc.has(k)) desc.set(k, []); desc.get(k).push(q); }
    for (const l of desc.values()) { const q = l[0], cand = q.amb && porAmb.get(q.amb.id || ambs.indexOf(q.amb)) || forro, h = Math.min(...l.map((x) => x.h)); let m = null; for (const d of cand) { const L = dist(q, d); if (!m || L < m.L) m = { d, L }; } const fora = !q.amb && (!m || m.L > 4), de = m ? m.d : raiz, n = no({ tipo: "parede", pav: p.id, x: q.x, y: q.y, h, i: l.map((x) => x.i) }); for (const x of l) porPonto.set(p.id + "|" + x.i, n); liga(de, n, fora ? "piso" : "desce", (m ? m.L : dist(q, raiz)) + (fora ? (de === raiz ? qd.h : EL_PE) + 0.3 + h : EL_PE - h) + (!m && !fora ? Math.max(0.3, sobe) : 0), fora ? 3 : 1); }
    // próprios: do quadro direto ao ponto
    const direto = (q, c, k, piso) => { const n = no({ tipo: "parede", pav: p.id, x: q.x, y: q.y, h: q.h != null ? q.h : 0.5, i: q.i != null ? [q.i] : [] }), L = dist(q, raiz) + (piso ? qd.h + 0.6 + n.h : Math.max(0.3, sobe) + EL_PE - n.h); liga(raiz, n, piso ? "piso" : "proprio", L, 2, [c]); proprios.push(k); ate.set(k, Math.max(ate.get(k) || 0, L)); return n; };
    for (const x of doPav) if (x.pos) direto(x.pos, x.c, x.q.k, p.id === qd.pav); else if (so.has(x.i) && x.c.so) direto(ponto(x.i), x.c, x.q.k, false);
    // circuitos de cada trecho e o comprimento até cada ponto
    for (const x of doPav) { if (x.pos || (so.has(x.i) && x.c.so)) continue; const n = porPonto.get(p.id + "|" + x.i); if (!n) continue; ate.set(x.q.k, Math.max(ate.get(x.q.k) || 0, n.d)); for (let e = n.via; e != null; e = tr[e].pai) tr[e].circ.add(x.c); }
    // comandos: fase no interruptor e o retorno dele até as luzes (paralelo: mais dois fios entre as teclas)
    const luzC = new Map(); for (const x of doPav) if (x.c.tipo === "luz") luzC.set(x.i, x.c);
    const ab = (n) => { const l = new Set(); for (let e = n.via; e != null; e = tr[e].pai) l.add(e); return l; }, cmds = new Map();
    for (const q of pts) if (q.a.tipo === "interruptor") for (const c of String(q.a.cmd || "").split(",").filter(Boolean)) { const k = (q.amb ? q.amb.id || ambs.indexOf(q.amb) : "") + "|" + c; if (!cmds.has(k)) cmds.set(k, { s: [], l: [] }); cmds.get(k).s.push(porPonto.get(p.id + "|" + q.i)); }
    for (const [i, c] of luzC) { const q = ponto(i), n = porPonto.get(p.id + "|" + i); if (!n) continue; for (const cm of [q.a.cmd, q.a.cmdV].filter(Boolean)) { const proprio = (q.amb ? q.amb.id || ambs.indexOf(q.amb) : "") + "|" + cm, k = cmds.has(proprio) ? proprio : [...cmds.keys()].find((x) => x.endsWith("|" + cm) && (!q.amb || x.startsWith("|"))); if (k != null) { cmds.get(k).l.push(n); cmds.get(k).c = cmds.get(k).c || c; } } }
    const corta = (ns) => { const cont = new Map(); for (const n of ns) for (const e of ab(n)) cont.set(e, (cont.get(e) || 0) + 1); return [...cont].filter(([, v]) => v < ns.length).map(([e]) => e); };
    for (const { s: S0, l: Lz, c } of cmds.values()) { const S1 = [...new Set(S0.filter(Boolean))]; if (!S1.length || !Lz.length || !c) continue; const ult = S1[S1.length - 1], soma = (e, n) => tr[e].ret.set(c, (tr[e].ret.get(c) || 0) + n);
      for (const e of corta([ult, ...new Set(Lz)])) soma(e, 1); if (S1.length > 1) for (const e of corta(S1)) soma(e, 2); for (let e = S1[0].via; e != null; e = tr[e].pai) { if (!tr[e].circ.has(c)) (tr[e].fase = tr[e].fase || new Set()).add(c); } }
  }
  return { nos, tr: tr.filter((e) => e.circ.size || e.ret.size || (e.fase && e.fase.size)), ate, quadro: qd };
}
// Eletroduto de cada trecho (depois dos cabos): fios, tamanho e quantos tubos. Ocupação de 53 / 31 / 40 % com 1 / 2 /
// 3 ou mais fios; até 15 m entre caixas, menos 3 m por curva, e um tamanho a mais a cada 6 m que passar (6.2.11.1).
const EL_TUBO = [[20, 15], [25, 19], [32, 25]], EL_FIO = { 1.5: 3, 2.5: 3.6, 4: 4.2, 6: 4.7, 10: 6.1, 16: 7.2, 25: 8.8, 35: 10.2, 50: 12.1, 70: 13.9 };   // Ø interno mínimo do corrugado e Ø externo do cabo 750 V, de catálogo (mm)
function elEletrodutos(rt, R) {
  if (!rt) return null; const n = Math.max(1, Math.min(EL_FCA.length, Math.round(R.cfg.agrup) || 3)), cabos = {}, tubos = {}, area = (s) => Math.PI * EL_FIO[s] ** 2 / 4, av = [];
  const fiosDe = (e, cs) => { const f = []; let pe = 0; for (const c of cs) { const s = c.s || 2.5; if (e.circ.has(c)) { f.push({ c: c.n, s, t: "F", n: c.V === 220 ? 2 : 1 }); if (c.V !== 220) f.push({ c: c.n, s, t: "N", n: 1 }); pe = Math.max(pe, s); } else if (e.fase && e.fase.has(c)) f.push({ c: c.n, s, t: "F", n: 1 }); if (e.ret.get(c)) f.push({ c: c.n, s, t: "R", n: e.ret.get(c) }); } if (pe) f.push({ s: elPe(pe), t: "T", n: 1 }); return f; };
  const mede = (f) => { const q = f.reduce((t, x) => t + x.n, 0), A = f.reduce((t, x) => t + x.n * area(x.s), 0), k = q === 1 ? 0.53 : q === 2 ? 0.31 : 0.4; return EL_TUBO.findIndex(([, d]) => A <= k * Math.PI * d * d / 4 + 1e-9); };
  for (const e of rt.tr) {
    const cs = [...new Set([...e.circ, ...e.ret.keys(), ...(e.fase || [])])].sort((a, b) => a.n - b.n); let por = n, l = null;
    for (;;) { l = []; for (let i = 0; i < cs.length; i += por) { const f = fiosDe(e, cs.slice(i, i + por)); l.push({ circ: cs.slice(i, i + por).map((c) => c.n), fios: f, k: mede(f) }); } if (l.every((x) => x.k >= 0) || por === 1) break; por--; }
    const lim = 15 - 3 * e.curvas, extra = Math.max(0, Math.ceil((e.L - lim) / 6 - 1e-9)); e.caixa = false;
    e.tubos = l.map((x) => { let k = x.k < 0 ? EL_TUBO.length : x.k + extra; if (k >= EL_TUBO.length) { if (x.k >= 0) e.caixa = true; k = x.k < 0 ? null : EL_TUBO.length - 1; } const d = k == null ? 40 : EL_TUBO[k][0]; tubos[d] = (tubos[d] || 0) + e.L; for (const f of x.fios) { const o = cabos[f.s] = cabos[f.s] || { F: 0, N: 0, T: 0, R: 0 }; o[f.t] += f.n * e.L; } return { ...x, d }; });
    e.d = Math.max(...e.tubos.map((x) => x.d));
  }
  const longos = rt.tr.filter((e) => e.caixa).length; if (longos) av.push(`${longos} trecho${longos > 1 ? "s" : ""} de eletroduto longo${longos > 1 ? "s" : ""} demais: ponha uma caixa de passagem no caminho (15 m, menos 3 m por curva)`);
  return { ...rt, cabos, tubos, caixasTeto: rt.nos.filter((x) => x.tipo === "luz" || x.tipo === "caixa").length, caixasParede: rt.nos.filter((x) => x.tipo === "parede").length, avisos: av };
}
// ---------- Curto-circuito (NBR 5410, 5.3.5) ----------
// Máximo no quadro: escolhe a capacidade de interrupção. Mínimo na ponta de cada circuito: tem de disparar o
// disjuntor na hora (curva C até 10·In, curva B até 5·In). R em Ω/km a 20 °C, cabo flexível classe 5.
const EL_RKM = { 1.5: 13.3, 2.5: 7.98, 4: 4.95, 6: 3.3, 10: 1.91, 16: 1.21, 25: 0.78, 35: 0.554, 50: 0.386, 70: 0.272 }, EL_ICN = [3, 4.5, 6, 10], EL_K = 115;
function elCurto(R, Q) {
  const ik0 = R.cfg.icc > 0 ? +R.cfg.icc : 10, z0 = 0.127 / ik0, r0 = 0.5 * z0, x0 = 0.866 * z0, rA = EL_RKM[Q.s] * Q.dist / 1000, xA = 0.08 * Q.dist / 1000, I = (V, r, x) => V / 1000 / Math.hypot(r, x), av = [];
  const ikQ = Q.tipo === "tri" ? I(127, r0 + rA, x0 + xA) : Math.max(I(127, r0 + 2 * rA, x0 + 2 * xA), Q.tipo === "bi" ? I(220, 2 * (r0 + rA), 2 * (x0 + xA)) : 0), icn = EL_ICN.find((k) => k >= ikQ - 1e-9) || null, b = [];
  for (const c of R.circuitos) { if (!c.s) continue; const L = c.L, laco = 2 * (EL_RKM[c.s] * L + EL_RKM[Q.s] * Q.dist) / 1000 * 1.25; c.ikmin = 0.8 * c.V / laco; c.curva = c.ikmin >= 10 * c.disj ? "C" : c.ikmin >= 5 * c.disj ? "B" : null; c.i2t = (EL_K * c.s) ** 2; c.limita = (ikQ * 1000) ** 2 * 0.01 > c.i2t; if (c.curva === "B") b.push(c.n); if (!c.curva) av.push(`Circuito ${c.n}: curto na ponta não dispara o disjuntor na hora. Aumente o cabo ou aproxime o quadro`); }
  if (b.length) av.push(`Disjuntor de curva B no${b.length > 1 ? "s circuitos" : " circuito"} ${b.join(", ")}: o cabo é longo para a curva C`); if (!icn) av.push(`Curto de ${tpFmt(ikQ, 1)} kA no quadro: disjuntores acima de 10 kA`);
  const lim = R.circuitos.filter((c) => c.limita), menor = lim.length ? Math.min(...lim.map((c) => c.s)) : null;
  return { ik0, ikQ, icn, curvaB: b, limita: [...new Set(lim.map((c) => c.s))].sort((x, y) => x - y).map((s) => ({ s, i2t: (EL_K * s) ** 2 })), menor, avisos: av };
}
// Dimensiona cada circuito (grava nele Ib, L, disj, s, iz, fca, queda, quedaT, fase, polos, so) e devolve o quadro e a entrada
function elDimensionar(R, pavs) {
  const cfg = R.cfg, av = [], niv = (p) => +((p || {}).nivel) || 0; let qd = null;
  for (const p of pavs || []) for (const a of p.areas || []) if (!qd && a.tipo === "quadro") qd = { x: a.x, y: a.y, h: a.altura || 1.5, nivel: niv(p) };
  // comprimento de cada carga: pelo caminho dos eletrodutos, com a folga
  for (const c of R.circuitos) c.so = c.A > 25 + 1e-9;
  const rota = elRotas(R, pavs), comp = (q) => (rota && rota.ate.has(q.k) ? EL_FOLGA * rota.ate.get(q.k) : null);
  const fca = EL_FCA[Math.max(1, Math.min(EL_FCA.length, Math.round(cfg.agrup) || 3)) - 1], total = R.circuitos.reduce((t, c) => t + c.va, 0), tem220 = R.circuitos.some((c) => c.V === 220 && c.va > 0);
  for (const c of R.circuitos) {
    c.Ib = c.A; c.polos = c.V === 220 ? 2 : 1; if (!c.va) { c.gera = c.cargas.some((q) => q.gera); continue; }
    const Ls = c.cargas.map((q) => ({ q, L: comp(q) })); c.semPos = Ls.some((x) => x.L == null); Ls.forEach((x) => { if (x.L == null) x.L = EL_DIST; });
    c.L = Math.max(...Ls.map((x) => x.L)); const mom = Ls.reduce((t, x) => t + x.q.va / c.V * x.L, 0);   // A·m: cada carga pelo caminho dela
    c.fca = c.so ? 1 : fca; const luz = c.tipo === "luz", min = luz ? 1.5 : 2.5;
    c.disj = EL_DISJ.find((d) => d >= Math.max(c.Ib - 1e-9, luz ? 10 : 16)) || null; if (!c.disj) { av.push(`Circuito ${c.n}: ${tpFmt(c.Ib, 1)} A passa do maior disjuntor de circuito. Divida a carga`); c.disj = EL_DISJ[EL_DISJ.length - 1]; }
    c.k = EL_CABO.findIndex((x) => x.s >= min && x.b1 * c.fca >= c.disj - 1e-9); if (c.k < 0) c.k = EL_CABO.length - 1;
    c.qd = (k) => EL_CABO[k].dv * mom / 1000 / c.V * 100; c.porQueda = false; while (c.qd(c.k) > EL_QUEDA.terminal && c.k < EL_CABO.length - 1) { c.k++; c.porQueda = true; }
  }
  // demanda e entrada
  const ged = elCargaCpfl(R.cargas, pavs), demanda = ged.demanda, maior = Math.max(0, ...R.circuitos.map((c) => c.disj || 0)), escolhe = (t) => elCategoriaCpfl(t, ged.kW, demanda, maior);
  const auto = !tem220 && escolhe("mono").cabe ? "mono" : escolhe("bi").cabe ? "bi" : "tri", tipo = ["mono", "bi", "tri"].includes(cfg.entrada) ? cfg.entrada : auto, F = { mono: ["R"], bi: ["R", "S"], tri: ["R", "S", "T"] }[tipo];
  if (tipo === "mono" && tem220) av.push("Entrada monofásica não tem 220 V: escolha bifásica ou trifásica");
  const { cat, cabe, Id } = escolhe(tipo), pede = Math.ceil(ged.kW - 1e-9) <= 12 ? "mono" : Math.ceil(ged.kW - 1e-9) <= 25 ? "bi" : "tri", ordemT = ["mono", "bi", "tri"];
  let geral = cat.disj;
  if (!cabe && tipo !== "tri") av.push(`Entrada ${tipo === "mono" ? "monofásica" : "bifásica"} não atende esta casa (${tpFmt(ged.kW, 1)} kW, ${tpFmt(Id, 0)} A). Escolha ${escolhe("bi").cabe && tipo === "mono" ? "bifásica" : "trifásica"}`);
  if (!cabe && tipo === "tri") av.push(`Demanda de ${tpFmt(demanda / 1000, 0)} kVA: acima do que a CPFL liga em baixa tensão por esta tabela. Consulte um engenheiro e a concessionária`);
  if (cabe && ordemT.indexOf(tipo) > ordemT.indexOf(pede)) av.push(`Com ${tpFmt(ged.kW, 1)} kW a CPFL liga ${pede === "mono" ? "em uma fase" : "em duas fases"}. A entrada ${tipo === "bi" ? "bifásica" : "trifásica"} pode ter taxa adicional (GED 13, 6.4)`);
  const Lm = +cfg.distMed > 0 ? +cfg.distMed : EL_DIST, qAl = (k) => EL_CABO[k].dv * (tipo === "tri" ? Math.sqrt(3) / 2 : 1) * Id * Lm / 1000 / (tipo === "mono" ? 127 : 220) * 100;
  let ka = EL_CABO.findIndex((x) => x.s >= 10 && x.d3 >= geral); if (ka < 0) { ka = EL_CABO.length - 1; av.push(`Alimentador para ${geral} A passa de 70 mm²: dimensionar à parte`); } while (qAl(ka) > EL_QUEDA.alimentador && ka < EL_CABO.length - 1) ka++;
  for (const c of R.circuitos) if (c.k != null) {
    while (c.qd(c.k) + qAl(ka) > EL_QUEDA.total && c.k < EL_CABO.length - 1) { c.k++; c.porQueda = true; }
    c.s = EL_CABO[c.k].s; c.iz = EL_CABO[c.k].b1 * c.fca; c.queda = c.qd(c.k); c.quedaT = c.queda + qAl(ka); if (c.quedaT > EL_QUEDA.total) av.push(`Circuito ${c.n}: queda de ${tpFmt(c.quedaT, 1)}%. Aproxime o quadro ou divida o circuito`); delete c.qd; delete c.k;
  }
  // fases: do maior para o menor, sempre na fase (ou no par) menos carregada
  const S = Object.fromEntries(F.map((f) => [f, 0])), pares = F.length === 3 ? [["R", "S"], ["S", "T"], ["T", "R"]] : F.length === 2 ? [["R", "S"]] : [["R"]];
  for (const c of [...R.circuitos].sort((a, b) => b.V - a.V || b.va - a.va || a.n - b.n)) { const op = c.V === 220 ? pares : F.map((f) => [f]), carga = (o) => Math.max(...o.map((f) => S[f])) * 1e6 + o.reduce((t, f) => t + S[f], 0), m = op.reduce((x, y) => (carga(y) < carga(x) - 1e-6 ? y : x)); c.fase = m.join("+"); m.forEach((f) => { S[f] += c.va / m.length; }); }
  const vs = Object.values(S), carro = R.circuitos.find((c) => c.cargas.some((q) => q.k === "carro")), pg = F.length, drG = EL_DR.find((d) => d >= geral) || null;
  if (!drG) av.push(`DR geral acima de 125 A: divida a casa em dois quadros ou use DR por grupo de circuitos`);
  const modulos = R.circuitos.length ? pg + (pg === 1 ? 2 : 4) + pg + 1 + R.circuitos.reduce((t, c) => t + c.polos, 0) + (carro ? 2 : 0) + R.reserva : 0, tam = EL_QUADROS.find((q) => q >= modulos) || null;
  if (modulos && !tam) av.push(`${modulos} módulos: divida em dois quadros`);
  if (ged.kW > 75) av.push(`${tpFmt(ged.kW, 0)} kW instalados: acima de 75 kW a CPFL atende em média tensão`);
  if (demanda > 38000) av.push("Demanda acima de 38 kVA: a CPFL pede ART ou RRT da entrada e medição indireta");
  if (cfg.solar && !cat.indireta) av.push("Energia solar em ligação nova: a CPFL pede padrão com medição indireta (GED 13, 6.5.1)");
  const Q = { tipo, auto, F, demanda, ged, cat, Id, geral, s: EL_CABO[ka].s, pe: elPe(EL_CABO[ka].s), queda: qAl(ka), dist: Lm, dr: drG, drPolos: pg === 1 ? 2 : 4, dps: pg + 1, drCarro: carro ? Math.max(40, carro.disj) : null, modulos, tam, fases: S, desbal: vs.length > 1 && Math.max(...vs) > 0 ? (Math.max(...vs) - Math.min(...vs)) / Math.max(...vs) : 0, semQuadro: !qd, avisos: av };
  if (R.circuitos.length) { Q.curto = elCurto(R, Q); Q.dutos = elEletrodutos(rota, R); av.push(...Q.curto.avisos, ...(Q.dutos ? Q.dutos.avisos : [])); } else Q.avisos = []; return Q;
}
const elPolos = (p) => (p === 1 ? "monopolar" : p === 2 ? "bipolar" : "tripolar"), EL_ENTRADA = { mono: "Monofásica (F+N)", bi: "Bifásica (2F+N)", tri: "Trifásica (3F+N)" };
function elResumoCircuito(c) {
  if (!c.s) return "Só a espera: eletroduto vazio até o quadro.";
  return `Cabo de ${elMm(c.s)}, disjuntor ${elPolos(c.polos)} de ${c.disj} A, fase ${c.fase}. Queda de ${tpFmt(c.queda, 1)}% em ${tpFmt(c.L, 0)} m${c.semPos ? " (distância estimada)" : ""}.${c.so ? " Eletroduto só dele." : ""}${c.porQueda ? " Cabo aumentado pela distância." : ""}`;
}

// ---------- Lista de material (vai para a prancha e para o orçamento da obra) ----------
// → [{ g, item (nome técnico), nome (o do catálogo de Insumos), un: "m"|"un", q }]. Metros já com a sobra.
const EL_DUTO_INS = { 20: "PVC – Elétrica - Corrugado amarelo 1/2”", 25: "PVC – Elétrica - Corrugado amarelo ¾”", 32: "PVC – Elétrica - Corrugado amarelo 1”", 40: "PVC – Elétrica - Corrugado Kanaflex 1.1/2''" };
const EL_TECLAS_INS = { "1|0": "Interruptor simples 1 tecla", "2|0": "Interruptor simples 2 teclas", "3|0": "Interruptor simples 3 teclas", "0|1": "Interruptor paralela - 1 tecla", "0|2": "Interruptor paralelo 2 teclas", "0|3": "Interruptor paralelo - 3 teclas", "1|1": "Interruptor simples e paralelo 2 teclas", "2|1": "Interruptor 2 simples e paralela 3 teclas", "1|2": "Interruptor 2 paralelos e simples 3 teclas" };
const EL_LUZ_INS = { spot: ["Spot de embutir no forro", "Elétrica - Spot Embutir Forro"], duplo: ["Spot duplo de embutir", "Elétrica - Spot Embutir Forro", 2], plafon: ["Plafon de teto", "Elétrica - Luminárias - Plafom Retangular"], painel: ["Plafon quadrado de embutir", "Elétrica - Luminárias - Led embutir - Ledvance Insert 18W"], solo: ["Spot de solo", "Elétrica - Spot Embutir Solo"], arandela: ["Arandela", "Elétrica - Luminárias ARANDELA"], ventilador: ["Ventilador de teto com luz", "Elétrica - Ventilador de teto com luz"] };
const EL_QUADROS_INS = [18, 32, 34, 46], EL_FITA = { wm: 7.2, fonte: 96, folga: 0.8 };   // fita de 7,2 W/m; a fonte trabalha a 80 %
function elListaMaterial(R) {
  const Q = R.quadro, l = [], S = "Elétrica - ", P = S + "Interruptores e placas - ", cab = (s) => `${S}Cabo Flex Cobre ${String(s)}mm`, add = (g, item, nome, un, q) => { if (!(q > 1e-9)) return; const x = l.find((y) => y.item === item && y.nome === nome); if (x) x.q += q; else l.push({ g, item, nome, un, q }); };
  if (Q.dutos) {
    for (const [d] of [...EL_TUBO, [40]]) for (const piso of [false, true]) { const m = Q.dutos.tr.filter((e) => (e.tipo === "piso") === piso).reduce((t, e) => t + e.L * e.tubos.filter((x) => x.d === d).length, 0); if (m) add("Eletrodutos", piso ? `Eletroduto enterrado Ø${d} mm` : `Eletroduto ${d === 40 ? "rígido" : "corrugado"} Ø${d} mm`, piso ? `PVC – Elétrica - Corrugado Kanaflex ${d <= 25 ? "1''" : d === 32 ? "1.1/4''" : "1.1/2''"}` : EL_DUTO_INS[d], "m", m * EL_FOLGA); }
    const nomes = { F: "fase", N: "neutro", T: "terra", R: "retorno" }; for (const [s, o] of Object.entries(Q.dutos.cabos).sort((a, b) => a[0] - b[0])) for (const t of ["F", "N", "T", "R"]) add("Cabos", `Cabo 750 V ${elMm(+s)}, ${nomes[t]}`, cab(s), "m", o[t] * EL_FOLGA);
    add("Caixas", "Caixa octogonal no teto", "PVC – Elétrica - Caixa Octogonal 4x4” pvc embutir", "un", Q.dutos.caixasTeto);
  }
  if (R.circuitos.length) { const mE = Q.dist * EL_FOLGA; add("Entrada", `Cabo EPR 0,6/1 kV ${elMm(Q.s)}, medidor ao quadro`, cab(Q.s), "m", (Q.F.length + 1) * mE); add("Entrada", `Cabo EPR 0,6/1 kV ${elMm(Q.pe)}, terra do medidor ao quadro`, cab(Q.pe), "m", mE); add("Entrada", `Eletroduto enterrado Ø${Q.cat.duto} mm, medidor ao quadro`, `PVC – Elétrica - Corrugado Kanaflex ${Q.cat.duto <= 32 ? "1.1/4''" : Q.cat.duto <= 40 ? "1.1/2''" : Q.cat.duto <= 63 ? "2''" : "3''"}`, "m", mE); }
  // caixas, tomadas e interruptores, pavimento por pavimento (o comando é do pavimento)
  let fibra = 0, metros = 0; for (const pv of R.pavs || []) { const areas = pv.areas || [], tipo = tpTiposTecla(areas), caixa = (n, teclas) => { while (n > 0) { const m = Math.min(6, n), pq = m <= 3; add("Caixas", `Caixa de parede ${pq ? "4 × 2" : "4 × 4"}`, `PVC – Elétrica - Caixa ${pq ? "4x2" : "4x4"}” pvc embutir`, "un", 1); add("Tomadas e interruptores", `Placa ${pq ? "4 × 2" : "4 × 4"}`, P + (pq ? "Placa p/ 1 função" : 'Placa 4x4"'), "un", 1); n -= m; } }, t10 = () => add("Tomadas e interruptores", "Tomada 2P+T 10 A", P + "Tomada hexagonal (NBR 14136) 2P+T 10A", "un", 1);
    for (const a of areas) {
      if (a.tipo === "interruptor") { const ts = String(a.cmd || "").split(",").filter(Boolean), n = { simples: 0, paralelo: 0, intermediario: 0 }; ts.forEach((c) => { n[tipo(a, c)]++; }); caixa(ts.length + (a.tom === "media" ? 1 : 0)); if (a.tom === "baixa") caixa(1); if (a.tom) t10();
        add("Tomadas e interruptores", "Interruptor intermediário, 1 tecla", P + "Interruptor intermediária 1 tecla", "un", n.intermediario); let s = n.simples, p = n.paralelo; while (s + p > 0) { const x = Math.min(3, s), y = Math.min(3 - x, p); add("Tomadas e interruptores", `Interruptor ${[x ? `${x} simples` : "", y ? `${y} paralelo${y > 1 ? "s" : ""}` : ""].filter(Boolean).join(" + ")}`, P + EL_TECLAS_INS[`${x}|${y}`], "un", 1); s -= x; p -= y; } }
      else if (a.tipo === "tomada") { const it = tpItensDe(a); caixa(it.length); for (const k of it) { if (k === "t10") t10(); else if (a.chuveiro && k === "t220") continue; else if (k === "t20" || k === "t220") add("Tomadas e interruptores", `Tomada 2P+T 20 A${k === "t220" ? ", 220 V" : ""}`, P + "Tomada hexagonal (NBR 14136) 2P+T 20A", "un", 1); else if (k === "hdmi") add("Tomadas e interruptores", "Módulo HDMI", P + "Módulo HDMI", "un", 1); else { if (k === "fibra") fibra++; add("Dados", `Espera de ${k === "fibra" ? "fibra ótica" : "interfone"}, tubulação seca (8 m por ponto)`, EL_DUTO_INS[25], "m", 8); } } }
      else if (a.tipo === "ar") add("Ar-condicionado", "Ponto de ar-condicionado (infra e instalação)", S + "Ponto de ar condicionado (infra + instalação)", "un", 1);
      else if (a.tipo === "luz") { const q = EL_LUZ_INS[a.tipoLuz], L = a.x2 != null ? Math.hypot(a.x2 - a.x, a.y2 - a.y) : a.tipoLuz === "espelho" ? +a.comp || 0.8 : 0; if (q) add("Luminárias", q[0], q[1], "un", q[2] || 1); else if (L > 0) { metros += L; add("Luminárias", a.tipoLuz === "perfil" ? "Fita de LED do perfil" : a.tipoLuz === "espelho" ? "Fita de LED do espelho" : "Fita de LED", S + "Lâmpada - Fita Led - 7,2W/m", "m", L); if (a.tipoLuz === "perfil") add("Luminárias", "Perfil de alumínio de embutir, com difusor", S + "Perfil de alumínio embutir p/ fita LED", "m", L); } }
    } }
  if (metros) add("Luminárias", `Fonte de ${EL_FITA.fonte} W para fita de LED`, S + "Luminárias - Fonte Automática 96W", "un", Math.ceil(metros * EL_FITA.wm / (EL_FITA.fonte * EL_FITA.folga) - 1e-9));
  if (fibra) add("Dados", "Quadro de dados de embutir", "Quadro de Dados 20x20 Embutir", "un", 1);
  if (!R.circuitos.length) return l;
  const pn = (p) => (p === 1 ? "Unipolar" : p === 2 ? "Bipolar" : "Tripolar"), dj = (p, A) => (p === 3 && [40, 50, 80, 125].includes(A) ? `${S}Disjuntor ${A}A Tripolar` : `${S}Disjuntor ${pn(p)} ${A}A - 10kA`), dr = (p, A, t = "") => `${S}Interruptor DR ${p === 2 ? "Bipolar" : "Tetrapolar"} ${A}A 30mA${t}`;
  for (const c of [...R.circuitos].sort((a, b) => a.polos - b.polos || a.disj - b.disj)) if (c.disj) add("Quadro", `Disjuntor ${c.polos}P ${c.disj} A, curva ${c.curva || "a definir"}`, dj(c.polos, c.disj), "un", 1);
  add("Quadro", `Disjuntor geral ${Q.F.length}P ${Q.geral} A`, dj(Q.F.length, Q.geral), "un", 1); if (Q.dr) add("Quadro", `DR ${Q.drPolos}P ${Q.dr} A, 30 mA`, dr(Q.drPolos, Q.dr), "un", 1); if (Q.drCarro) add("Quadro", `DR 2P ${Q.drCarro} A, 30 mA, tipo A`, dr(2, Q.drCarro, " tipo A"), "un", 1); add("Quadro", "DPS classe II, 275 V, 20 kA", S + "DPS Classe II 275V 20kA", "un", Q.dps);
  const mod = EL_QUADROS_INS.find((n) => n >= Q.modulos); add("Quadro", Q.tam ? `Quadro de ${Q.tam} módulos (${Q.modulos} usados)` : `Quadros para ${Q.modulos} módulos`, mod ? `Quadro 100A Embutir ${mod} Disjuntores sem Barramento` : "Quadro 100A Embutir 46 Disjuntores sem Barramento", "un", mod ? 1 : Math.ceil(Q.modulos / 46));
  return l;
}
// Lista de compra: um item por linha, sem separar fase, neutro, terra e retorno. → [{ g, item, un, q }], na ordem dos grupos
const EL_GRUPOS = ["Cabos", "Eletrodutos", "Quadro e disjuntores", "Caixas", "Tomadas", "Interruptores", "Placas", "Luminárias", "Outros"];
function elResumoMaterial(R) {
  const m = new Map(), T = [
    [/^Cabo 750 V (.+?), .*/, "Cabos", "Cabo flexível $1"], [/^Cabo EPR 0,6\/1 kV (.+?), .*/, "Cabos", "Cabo EPR $1, do medidor ao quadro"],
    [/^Espera de .*/, "Eletrodutos", "Eletroduto corrugado Ø25 mm"], [/^(Eletroduto [^,]+).*/, "Eletrodutos", "$1"],
    [/^Quadro de (\d+) módulos.*/, "Quadro e disjuntores", "Quadro para $1 disjuntores"], [/^Quadro de dados.*/, "Outros", "Quadro de dados"], [/^((?:Disjuntor|DR|DPS|Quadros) .*)/, "Quadro e disjuntores", "$1"],
    [/^(Caixa .*)/, "Caixas", "$1"], [/^(Placa .*)/, "Placas", "$1"], [/^(Tomada 2P\+T \d+ A).*/, "Tomadas", "$1"], [/^Interruptor (\d.*)/, "Interruptores", "Interruptor com $1"], [/^(Interruptor .*)/, "Interruptores", "$1"], [/^Fita de LED.*/, "Luminárias", "Fita de LED"]];
  for (const x of elListaMaterial(R)) { const t = T.find(([re]) => re.test(x.item)), g = t ? t[1] : x.g === "Luminárias" ? "Luminárias" : "Outros", item = (t ? x.item.replace(t[0], t[2]) : x.item).replace(/^(Disjuntor(?: geral)?|DR) ([1-4])P /, (_, n, p) => `${n} ${["", "unipolar", "bipolar", "tripolar", "tetrapolar"][p]} `), k = g + "|" + item; if (!m.has(k)) m.set(k, { g, item, un: x.un, q: 0 }); m.get(k).q += x.q; }
  const mm = (x) => (/Ø?(\d+(?:,\d+)?)/.exec(x.item) || [0, "0"])[1].replace(",", "."), metro = (x) => x.g === "Cabos" || x.g === "Eletrodutos", nome = (x) => (/EPR|enterrado/.test(x.item) ? 1 : 0);
  return [...m.values()].map((x) => ({ ...x, q: Math.ceil(x.q - 1e-6) })).sort((a, b) => EL_GRUPOS.indexOf(a.g) - EL_GRUPOS.indexOf(b.g) || (metro(a) && metro(b) ? nome(a) - nome(b) || mm(a) - mm(b) : a.g === "Interruptores" ? a.item.localeCompare(b.item, "pt-BR") : 0));
}
// O que falta lançar para a lista valer no orçamento: [] = completa
function elFaltaLancar(R) {
  const f = []; if (R.quadro.semQuadro) f.push("quadro"); for (const p of R.pavs || []) { const ar = p.areas || []; if (!ar.some((a) => a.tipo === "ambiente" && !a.aberto && !tpAmbienteExterno(a))) continue; const n = (R.pavs.length > 1 ? ` no ${p.nome || "pavimento"}` : ""); if (!ar.some((a) => a.tipo === "tomada")) f.push("tomadas" + n); if (!ar.some((a) => a.tipo === "luz")) f.push("luz" + n); }
  return f;
}
// Para o orçamento: soma por nome do catálogo. → { itens: [{ nome, unidade, qtd, de }], circuitos } ou null se ainda não há nada
function elParaOrcamento(R) {
  if (!R || !R.circuitos.length || elFaltaLancar(R).length) return null; const m = new Map();
  for (const x of elListaMaterial(R)) { const k = x.nome + "|" + x.un; if (!m.has(k)) m.set(k, { nome: x.nome, unidade: x.un === "m" ? "Mts" : "Unidades", qtd: 0, de: [] }); const o = m.get(k); o.qtd += x.q; o.de.push([x.item, Math.round(x.q * 10) / 10]); }
  return { circuitos: R.circuitos.length, itens: [...m.values()].map((o) => ({ ...o, qtd: o.unidade === "Mts" ? Math.ceil(o.qtd - 1e-6) : Math.round(o.qtd) })) };
}

// Eletrodutos do pavimento na planta. T: m → px; k: px por ponto de tela; esc: px por metro
// "Ø20 + 3×Ø25"; se não couber no trecho, "4 tubos"
const elTextoTubos = (e) => { const m = new Map(); for (const x of e.tubos) m.set(x.d, (m.get(x.d) || 0) + 1); const t = [...m].sort((a, b) => a[0] - b[0]).map(([d, n]) => `${n > 1 ? n + "×" : ""}Ø${d}`).join(" + "); return e.tubos.length > 1 ? [t, `${e.tubos.length} tubos`] : [t]; };
// num (só na prancha): Map(índice do trecho → número). Na tela, trecho sem texto é um tubo Ø20
function elDesenharDutos(ctx, dt, pav, T, k, esc, num) {
  const no = (i) => dt.nos[i], ehTronco = (e) => e.tipo === "teto" && e.circ.size > 1; ctx.save(); ctx.lineJoin = "round"; ctx.lineCap = "round"; const f = Math.max(9, Math.min(12, esc * 0.09)) * k, rot = [];
  for (const e of dt.tr) { if (e.pav !== pav) continue; const A = no(e.de), B = no(e.para), [x0, y0] = T(A), [x1, y1] = T(B), L = Math.hypot(x1 - x0, y1 - y0); if (L < 1) continue;
    // arco leve, sempre para o mesmo lado: separa os tubos que correm juntos
    const b = Math.min(0.12 * L, 16 * k), cx = (x0 + x1) / 2 - (y1 - y0) / L * b, cy = (y0 + y1) / 2 + (x1 - x0) / L * b;
    ctx.strokeStyle = e.tipo === "proprio" ? "#0f766e" : e.tipo === "piso" ? "#64748b" : "#475569"; ctx.globalAlpha = 0.85; ctx.lineWidth = (ehTronco(e) ? 1.8 : 1) * k; ctx.setLineDash(e.tipo === "piso" ? [7 * k, 4 * k] : []); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(cx, cy, x1, y1); ctx.stroke();
    if (e.tubos) rot.push({ x: (x0 + 2 * cx + x1) / 4, y: (y0 + 2 * cy + y1) / 4, L, g: Math.atan2(y1 - y0, x1 - x0), t: elTextoTubos(e), n: num && num.get(e.i), forte: e.d > 20 || e.tubos.length > 1 }); }
  ctx.setLineDash([]); ctx.globalAlpha = 1; ctx.textAlign = "center"; ctx.textBaseline = "middle"; const postos = [];
  if (esc >= 45) for (const q of rot.sort((a, b) => b.forte - a.forte || b.L - a.L)) { ctx.font = `600 ${f}px system-ui, sans-serif`; if (q.n) { postos.push([q.x, q.y, 7 * k, 7 * k]); ctx.beginPath(); ctx.arc(q.x, q.y, 6.5 * k, 0, 2 * Math.PI); ctx.fillStyle = "#fff"; ctx.fill(); ctx.lineWidth = k; ctx.strokeStyle = ctx.fillStyle = "#334155"; ctx.stroke(); ctx.font = `600 ${8 * k}px system-ui, sans-serif`; ctx.fillText(q.n, q.x, q.y); continue; } if (!q.forte) continue; const t = q.t.find((x) => ctx.measureText(x).width + 8 * k <= q.L * 0.8); if (!t) continue; const w = ctx.measureText(t).width + 6 * k, h = f * 1.3; let g = q.g; if (g > Math.PI / 2 - 1e-3 || g <= -Math.PI / 2 - 1e-3) g += g > 0 ? -Math.PI : Math.PI;
    const hw = (Math.abs(Math.cos(g)) * w + Math.abs(Math.sin(g)) * h) / 2, hh = (Math.abs(Math.sin(g)) * w + Math.abs(Math.cos(g)) * h) / 2; if (postos.some((p) => Math.abs(p[0] - q.x) < p[2] + hw && Math.abs(p[1] - q.y) < p[3] + hh)) continue; postos.push([q.x, q.y, hw, hh]);
    ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(g); ctx.fillStyle = "rgba(255,255,255,0.88)"; ctx.fillRect(-w / 2, -h / 2, w, h); ctx.fillStyle = "#334155"; ctx.fillText(t, 0, 0); ctx.restore(); }
  for (const n of dt.nos) if (n.pav === pav && (n.tipo === "caixa" || n.tipo === "prumada")) { const [x, y] = T(n), q = 4 * k; ctx.fillStyle = "#fff"; ctx.strokeStyle = "#475569"; ctx.lineWidth = 1.2 * k; ctx.beginPath(); ctx.rect(x - q, y - q, 2 * q, 2 * q); ctx.fill(); ctx.stroke(); if (n.tipo === "prumada") { ctx.beginPath(); ctx.moveTo(x - q, y + q); ctx.lineTo(x + q, y - q); ctx.stroke(); } }
  ctx.restore();
}
// circuitos que passam por um elemento da planta: { luz, t127, t220 } → números
function elNumerosDe(R, pav, a, i) {
  const n = R.circuitos.filter((c) => c.cargas.some((q) => q.pav === pav && q.i.includes(i))); return n.map((c) => c.n);
}

// ---------- Janela dos circuitos ----------
const EL_CAMPO = 33;   // mesma altura do TpCampo: os campos da linha ficam alinhados
// Janela da lista resumida (dentro do Quantitativo). Copiar leva uma linha por item, separada por tabulação
function ElListaResumida({ R }) {
  const [ok, setOk] = useState(false), l = elResumoMaterial(R), un = (x) => `${tpFmt(x.q, 0)}${x.un === "m" ? " m" : ""}`, th = { textAlign: "left", fontSize: 12, fontWeight: 600, color: "#4b5563", padding: "10px 8px 6px", borderBottom: "1px solid #d1d5db" }, td = { fontSize: 13.5, color: "#111827", padding: "6px 8px", borderBottom: "1px solid #f0f2f5" };
  if (!l.length) return <div style={{ fontSize: 13.5, color: "#4b5563", padding: "10px 0" }}>Nenhum ponto lançado ainda.</div>;
  const copiar = () => { const txt = l.map((x) => `${x.item}\t${x.q}\t${x.un}`).join("\n"), fim = () => { setOk(true); setTimeout(() => setOk(false), 2000); }; try { navigator.clipboard.writeText(txt).then(fim, () => { window.prompt("Copie o texto abaixo:", txt); }); } catch (err) { window.prompt("Copie o texto abaixo:", txt); } };
  return (<div data-tp-el-lista="1">
    {!R.quadro.dutos && <div style={{ fontSize: 13, color: "#111827", background: "#eef5ff", border: "1px solid #bfdbfe", borderRadius: 8, padding: "8px 10px", margin: "6px 0" }}>Lance o quadro na planta para somar os cabos e os eletrodutos.</div>}
    <table style={{ width: "100%", borderCollapse: "collapse" }}>{EL_GRUPOS.filter((g) => l.some((x) => x.g === g)).map((g) => <tbody key={g}><tr><th style={th}>{g}</th><th style={{ ...th, textAlign: "right" }}>Quantidade</th></tr>{l.filter((x) => x.g === g).map((x) => <tr key={x.item}><td style={td}>{x.item}</td><td style={{ ...td, textAlign: "right", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", fontWeight: 600 }}>{un(x)}</td></tr>)}</tbody>)}</table>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, margin: "10px 0" }}><span style={{ fontSize: 12.5, color: "#4b5563" }}>Casa inteira. Metros com 10% de sobra.</span><button data-tp-el-copiar="1" onClick={copiar} style={{ padding: "6px 12px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", color: "#111827", fontSize: 13, fontFamily: "inherit", cursor: "pointer", flex: "none", minHeight: 34 }}>{ok ? "Copiado" : "Copiar lista"}</button></div>
  </div>);
}
function ElJanelaCircuitos({ R, isMobile, mudar, fechar, ver }) {
  const cfg = R.cfg, btn = { padding: "8px 12px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", color: "#111827", fontSize: 13.5, fontWeight: 500, cursor: "pointer", minHeight: 36, fontFamily: "inherit" };
  const [nova, setNova] = useState({ nome: "", va: null, V: 220 }), rot = { display: "block", fontSize: 12, color: "#4b5563", marginBottom: 4 }, campo = { width: "100%", boxSizing: "border-box", padding: "0 8px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 14, fontFamily: "inherit", background: "#fff", color: "#111827", height: EL_CAMPO };
  const grupos = [["Iluminação", (c) => c.tipo === "luz"], ["Tomadas em 127 V", (c) => c.tipo === "tug" && c.V === 127], ["Tomadas em 220 V", (c) => c.tipo === "tug" && c.V === 220], ["Circuitos próprios", (c) => c.tipo === "tue"]].map(([n, f]) => [n, R.circuitos.filter(f)]).filter((g) => g[1].length);
  const num = { textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }, th = { textAlign: "left", fontSize: 12, fontWeight: 600, color: "#4b5563", padding: "12px 8px 6px", borderBottom: "1px solid #d1d5db" }, td = { fontSize: 13.5, color: "#111827", padding: "7px 8px", borderBottom: "1px solid #f0f2f5", verticalAlign: "top" };
  const Q = R.quadro, linhaQ = (rot, v) => <div key={rot} style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 13.5, color: "#111827", padding: "5px 0", borderTop: "1px solid #f0f2f5" }}><span style={{ color: "#4b5563", flexShrink: 0 }}>{rot}</span><span style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{v}</span></div>;
  const marcar = (id, texto, on, m) => <label key={id} data-tp-el-op={id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5, color: "#111827", cursor: "pointer", minHeight: 32 }}><input type="checkbox" checked={on} onChange={(e) => mudar(m(e.target.checked))} />{texto}</label>;
  const [falta, setFalta] = useState(false), incluir = () => { if (!nova.nome.trim() || !(nova.va > 0)) { setFalta(true); return; } setFalta(false); mudar({ avulsas: [...cfg.avulsas, { id: Date.now().toString(36), nome: nova.nome.trim(), va: nova.va, V: nova.V }] }); setNova({ nome: "", va: null, V: 220 }); };
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 20, background: "rgba(0,0,0,0.45)", display: "flex", alignItems: "center", justifyContent: "center", padding: isMobile ? 8 : 16 }}>
      <div role="dialog" aria-modal="true" aria-label="Circuitos" data-tp-circuitos="1" style={{ background: "#fff", borderRadius: 12, width: "100%", maxWidth: 860, maxHeight: "88vh", overflowY: "auto", padding: isMobile ? 14 : 20, boxSizing: "border-box", boxShadow: "0 10px 30px rgba(0,0,0,0.25)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 8 }}>
          <div style={{ fontSize: 17, fontWeight: 700, color: "#111827" }}>Circuitos</div>
          <button style={btn} onClick={fechar}>Fechar</button>
        </div>
        <div data-tp-el-resumo="1" style={{ fontSize: 13.5, color: "#374151", lineHeight: 1.5 }}><b style={{ fontWeight: 600, color: "#111827" }}>{R.circuitos.length} circuito{R.circuitos.length === 1 ? "" : "s"}</b>, {tpFmt(R.total, 0)} VA instalados{R.circuitos.length ? <>, demanda de {tpFmt(Q.demanda, 0)} VA. Disjuntor geral de {Q.geral} A</> : null}.</div>
        {R.avisos.length > 0 && <div data-tp-el-avisos="1" style={{ fontSize: 13, color: "#111827", background: "#eef5ff", border: "1px solid #bfdbfe", borderRadius: 8, padding: "8px 10px", margin: "8px 0", lineHeight: 1.5 }}><b style={{ fontWeight: 600 }}>Para conferir</b>{R.avisos.map((a, k) => <div key={k}>{a}.</div>)}</div>}
        <details data-tp-el-opcoes="1" style={{ border: "1px solid #e5e7eb", borderRadius: 8, padding: "8px 10px", margin: "8px 0" }}>
          <summary style={{ cursor: "pointer", fontSize: 13.5, fontWeight: 600, color: "#111827" }}>Opções desta obra</summary>
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: 8, marginTop: 8, alignItems: "end" }}>
            <div><label htmlFor="el-chuv" style={rot}>Água quente do banho</label><select id="el-chuv" value={cfg.chuveiro} onChange={(e) => mudar({ chuveiro: e.target.value === "eletrico" ? null : e.target.value })} style={campo}><option value="eletrico">Chuveiro elétrico</option><option value="central">Aquecimento central</option></select></div>
            {cfg.chuveiro === "eletrico" ? <TpCampo id="el-chuv-w" rotulo="Potência do chuveiro (W)" casas={0} valor={cfg.chuveiroW} onConfirmar={(v) => mudar({ chuveiroW: Math.round(v) })} /> : <div />}
          </div>
          {cfg.chuveiro !== "eletrico" && <div style={{ fontSize: 12.5, color: "#4b5563", margin: "6px 0", lineHeight: 1.4 }}>Os chuveiros saem dos circuitos. Se houver apoio elétrico, bomba ou pressurizador, inclua abaixo.</div>}
          <div style={{ marginTop: 6 }}>{marcar("carro", `Carregador de carro elétrico (${tpFmt(cfg.carroW, 0)} W, circuito próprio)`, cfg.carro, (v) => ({ carro: v || null }))}{marcar("solar", "Espera para energia solar", cfg.solar, (v) => ({ solar: v || null }))}</div>
          <div style={{ fontSize: 13, fontWeight: 600, color: "#111827", margin: "10px 0 6px" }}>Outras cargas</div>
          {cfg.avulsas.map((x) => <div key={x.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5, color: "#111827", padding: "4px 0", borderTop: "1px solid #f0f2f5" }}><span style={{ flex: 1, minWidth: 0 }}>{x.nome}</span><span style={num}>{tpFmt(x.va, 0)} VA, {elNomeV(x.V)}</span><button onClick={() => mudar({ avulsas: cfg.avulsas.filter((y) => y.id !== x.id) })} style={{ ...btn, minHeight: 30, padding: "2px 10px", fontSize: 12.5 }}>Tirar</button></div>)}
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0, 1fr) minmax(0, 1fr)" : "minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1fr) auto", gap: 8, alignItems: "end" }}>
            <div style={isMobile ? { gridColumn: "1 / -1" } : undefined}><label htmlFor="el-av-n" style={rot}>Nome</label><input id="el-av-n" value={nova.nome} placeholder="Digite o nome da carga" onChange={(e) => { const v = e.target.value; setNova((n) => ({ ...n, nome: v })); }} style={campo} /></div>
            <TpCampo id="el-av-va" rotulo="Potência (VA)" casas={0} valor={nova.va} vazio="Digite" onConfirmar={(v) => setNova((n) => ({ ...n, va: Math.round(v) }))} />
            <div><label htmlFor="el-av-v" style={rot}>Tensão</label><select id="el-av-v" value={nova.V} onChange={(e) => { const v = +e.target.value; setNova((n) => ({ ...n, V: v })); }} style={campo}><option value={220}>220 V</option><option value={127}>127 V</option></select></div>
            <button data-tp-el-incluir="1" onClick={incluir} style={{ ...btn, minHeight: EL_CAMPO, padding: "0 12px", ...(isMobile ? { gridColumn: "1 / -1" } : {}) }}>Incluir</button>
          </div>
          {falta && <div role="alert" style={{ fontSize: 12.5, color: "#b91c1c", marginTop: 6 }}>Preencha o nome e a potência.</div>}
        </details>
        {R.circuitos.length > 0 && <details data-tp-el-entrada="1" style={{ border: "1px solid #e5e7eb", borderRadius: 8, padding: "8px 10px", margin: "8px 0" }}>
          <summary style={{ cursor: "pointer", fontSize: 13.5, fontWeight: 600, color: "#111827" }}>Quadro e entrada de energia</summary>
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0, 1fr) minmax(0, 1fr)" : "repeat(4, minmax(0, 1fr))", gap: 8, margin: "8px 0", alignItems: "end" }}>
            <div><label htmlFor="el-entr" style={rot}>Entrada</label><select id="el-entr" value={cfg.entrada} onChange={(e) => mudar({ entrada: e.target.value === "auto" ? null : e.target.value })} style={campo}><option value="auto">Automática: {EL_ENTRADA[Q.auto]}</option>{Object.entries(EL_ENTRADA).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></div>
            <TpCampo id="el-dmed" rotulo="Medidor ao quadro (m)" casas={0} valor={cfg.distMed} onConfirmar={(v) => mudar({ distMed: v })} />
            <div><label htmlFor="el-agr" style={rot}>Circuitos por eletroduto</label><select id="el-agr" value={cfg.agrup} onChange={(e) => mudar({ agrup: +e.target.value })} style={campo}>{EL_FCA.map((f, k) => <option key={k} value={k + 1}>{k + 1}</option>)}</select></div>
            <TpCampo id="el-icc" rotulo="Curto no medidor (kA)" casas={1} valor={cfg.icc} onConfirmar={(v) => mudar({ icc: v > 0 && Math.abs(v - 10) > 1e-6 ? v : null })} />
          </div>
          <div style={{ fontSize: 13, fontWeight: 600, color: "#111827", margin: "10px 0 6px" }}>Padrão de entrada CPFL (GED 13)</div>
          {linhaQ("Categoria", `${Q.cat.id}, ${EL_ENTRADA[Q.tipo][0].toLowerCase()}${EL_ENTRADA[Q.tipo].slice(1)}`)}
          {linhaQ("Carga instalada", `${tpFmt(Q.ged.kW, 1)} kW`)}
          {linhaQ("Demanda", `${tpFmt(Q.demanda / 1000, 1)} kVA`)}
          {linhaQ("Disjuntor do medidor", `${elPolos(Q.F.length)}, ${Q.cat.disj} A, ${Q.cat.disj > 100 ? 12 : 10} kA`)}
          {linhaQ("Ramal de entrada", `cobre ${elMm(Q.cat.cu)} ou alumínio ${elMm(Q.cat.al)}, eletroduto de ${Q.cat.duto}\u00a0mm`)}
          {linhaQ("Aterramento", `cobre ${elMm(Q.cat.terra)}, eletroduto de 20\u00a0mm, haste a até 70 cm do poste`)}
          {linhaQ("Poste e caixa", `${Q.cat.poste} daN, medição ${Q.cat.indireta ? "indireta, caixa tipo H" : `direta, caixa ${Q.tipo === "tri" ? "tipo III, E" : "tipo II, E"} ou de policarbonato`}`)}
          {linhaQ("DPS no padrão", "obrigatório, junto do disjuntor: classe II, 12 kA no mínimo, cabo de 4\u00a0mm² com até 50\u00a0cm")}
          <details data-tp-el-ged="1" style={{ margin: "6px 0 0" }}><summary style={{ cursor: "pointer", fontSize: 13, color: "#0474f4" }}>Ver a conta da carga e da demanda</summary>
            <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 4 }}><thead><tr><th style={th}>Grupo</th><th style={{ ...th, ...num }}>Carga (W)</th><th style={{ ...th, ...num }}>Demanda (VA)</th></tr></thead><tbody>{Q.ged.itens.map(([n, w, d]) => <tr key={n}><td style={td}>{n}</td><td style={{ ...td, ...num }}>{tpFmt(w, 0)}</td><td style={{ ...td, ...num }}>{tpFmt(d, 0)}</td></tr>)}</tbody></table>
            <div style={{ fontSize: 12.5, color: "#4b5563", margin: "6px 0", lineHeight: 1.45 }}>Tomadas pela área dos cômodos ({tpFmt(Q.ged.area, 0)} m²), 100 W de luz por cômodo, chuveiro com no mínimo 6.500 W e um ferro elétrico de 1.000 W. Na demanda de luz e tomadas vale a maior entre esta carga mínima e a do projeto. Outra distribuidora tem norma própria.</div></details>
          <div style={{ fontSize: 13, fontWeight: 600, color: "#111827", margin: "12px 0 6px" }}>Quadro da casa</div>
          {linhaQ("Disjuntor geral", `${elPolos(Q.F.length)}, ${Q.geral} A (demanda de ${tpFmt(Q.Id, 0)} A)`)}
          {linhaQ("Cabos do medidor ao quadro", `${Q.F.length}F + N de ${elMm(Q.s)}, terra de ${elMm(Q.pe)}, EPR 0,6/1 kV; queda de ${tpFmt(Q.queda, 1)}%`)}
          {linhaQ("DR geral", Q.dr ? `${Q.drPolos === 2 ? "bipolar" : "tetrapolar"}, ${Q.dr} A, 30 mA` : "dimensionar à parte")}
          {Q.drCarro && linhaQ("DR do carro elétrico", `bipolar, ${Q.drCarro} A, 30 mA, tipo A no mínimo, ligado antes do DR geral`)}
          {linhaQ("DPS", `${Q.dps} peças, classe II, 275 V, 20 kA`)}
          {linhaQ("Curto-circuito no quadro", `até ${tpFmt(Q.curto.ikQ, 1)} kA; disjuntores de ${Q.curto.icn ? `${tpFmt(Q.curto.icn, Q.curto.icn % 1 ? 1 : 0)} kA` : "mais de 10 kA"}, curva C${Q.curto.curvaB.length ? ` (B no ${Q.curto.curvaB.join(", ")})` : ""}`)}
          {Q.curto.limita.length > 0 && linhaQ("Conferir no catálogo do disjuntor", Q.curto.limita.map((x) => `cabo de ${elMm(x.s)}: I²t até ${tpFmt(x.i2t, 0)} A²s`).join("; "))}
          {linhaQ("Quadro", Q.tam ? `${Q.tam} módulos (${Q.modulos} usados, com ${R.reserva} de reserva)` : `${Q.modulos} módulos`)}
          {linhaQ("Carga por fase", `${Object.entries(Q.fases).map(([f, v]) => `${f} ${tpFmt(v, 0)}`).join(" · ")} VA`)}
        </details>}
        {Q.dutos && <details data-tp-el-mat="1" style={{ border: "1px solid #e5e7eb", borderRadius: 8, padding: "8px 10px", margin: "8px 0" }}>
          <summary style={{ cursor: "pointer", fontSize: 13.5, fontWeight: 600, color: "#111827" }}>Eletrodutos e cabos</summary>
          <table style={{ width: "100%", borderCollapse: "collapse" }}><thead><tr><th style={th}>Eletroduto corrugado</th><th style={{ ...th, ...num }}>Metros</th></tr></thead><tbody>{Object.entries(Q.dutos.tubos).map(([d, m]) => <tr key={d}><td style={td}>Ø{d} mm{+d === 40 ? " (rígido)" : ""}</td><td style={{ ...td, ...num }}>{tpFmt(m * EL_FOLGA, 0)}</td></tr>)}</tbody></table>
          <table style={{ width: "100%", borderCollapse: "collapse" }}><thead><tr><th style={th}>Cabo 750 V</th>{["Fase", "Neutro", "Terra", "Retorno"].map((h) => <th key={h} style={{ ...th, ...num }}>{h}</th>)}</tr></thead><tbody>{Object.entries(Q.dutos.cabos).sort((a, b) => a[0] - b[0]).map(([q, o]) => <tr key={q}><td style={td}>{elMm(+q)}</td>{["F", "N", "T", "R"].map((t) => <td key={t} style={{ ...td, ...num }}>{o[t] ? `${tpFmt(o[t] * EL_FOLGA, 0)} m` : "—"}</td>)}</tr>)}</tbody></table>
          {linhaQ("Caixas", `${Q.dutos.caixasTeto} no teto e ${Q.dutos.caixasParede} pontos de parede`)}
          <div style={{ fontSize: 12.5, color: "#4b5563", marginTop: 6, lineHeight: 1.45 }}>Com 10% de sobra, sem o cabo do medidor ao quadro. Caminho pelo teto: do quadro à luz central de cada cômodo, e dela às outras luzes e às paredes. Na planta, trecho sem medida escrita é um tubo Ø20.</div>
        </details>}
        {!R.circuitos.length ? <div style={{ fontSize: 13.5, color: "#4b5563", padding: "10px 0" }}>Nenhum ponto lançado ainda.</div> : (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            {grupos.map(([nome, l]) => <tbody key={nome}><tr><th colSpan={2} style={th}>{nome}</th><th style={{ ...th, ...num }}>VA</th><th style={{ ...th, ...num }}>A</th>{!isMobile && ["Cabo", "Disjuntor", "Fase", "Queda"].map((h) => <th key={h} style={{ ...th, ...num }}>{h}</th>)}</tr>
              {l.map((c) => <tr key={c.ch} data-tp-circuito={c.n}><td style={{ ...td, width: 26, fontWeight: 700, color: "#0474f4", fontVariantNumeric: "tabular-nums" }}>{c.n}</td>
                <td style={td}><div>{c.nome}</div><div style={{ fontSize: 12, color: "#6b7280", marginTop: 2 }}>{elNomeV(c.V)} · {c.pts} ponto{c.pts === 1 ? "" : "s"}{isMobile && c.s ? <> · {elMm(c.s)} · disjuntor {c.disj} A · fase {c.fase} · queda {tpFmt(c.quedaT, 1)}%</> : ""}{c.so ? " · eletroduto só dele" : ""}{c.cargas.some((q) => q.i.length) ? <> · <button onClick={() => ver(c)} style={{ border: "none", background: "none", padding: 0, color: "#0474f4", fontSize: 12, fontFamily: "inherit", cursor: "pointer" }}>ver na planta</button></> : null}</div></td>
                <td style={{ ...td, ...num }}>{c.va ? tpFmt(c.va, 0) : "—"}</td><td style={{ ...td, ...num }}>{c.va ? tpFmt(c.A, 1) : "—"}</td>
                {!isMobile && (c.s ? [elMm(c.s), `${c.disj} A`, c.fase, `${tpFmt(c.quedaT, 1)}%`] : ["—", "—", "—", "—"]).map((v, k) => <td key={k} style={{ ...td, ...num }}>{v}</td>)}</tr>)}</tbody>)}
          </table>
        )}
        <div style={{ fontSize: 12.5, color: "#4b5563", marginTop: 10, lineHeight: 1.45 }}>A queda é a total, desde o medidor. Cabos de cobre com PVC 70 °C, em eletroduto embutido. Potências de aparelhos são valores usuais: confira na etiqueta e ajuste no ponto. <b style={{ fontWeight: 600, color: "#111827" }}>Pré-dimensionamento, com cabos e proteções pela NBR 5410 (ambiente a 30 °C) e entrada pela GED 13 da CPFL.</b> Curto-circuito calculado com {tpFmt(cfg.icc, 0)} kA no medidor: peça o valor à CPFL se quiser o real.</div>
      </div>
    </div>
  );
}
