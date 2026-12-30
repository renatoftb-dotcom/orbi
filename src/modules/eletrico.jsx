// eletrico.jsx — projeto elétrico do Projetar (fase Complementares). Etapa 1: a carga de
// cada ponto e a divisão dos circuitos. Etapa 2: cabo, disjuntor, DR, DPS, queda de
// tensão, fases e entrada (NBR 5410:2004; resumo em Claude outputs/Normas NBRs).
// JS puro: usa as funções tp* de teste-projeto.jsx. Eletrodutos são a etapa seguinte.
// Testes: node eletrico.test.mjs
//
// pavs = [{ id, nome, paredes, areas }]; cfg = projeto.eletrico (só o que mudou do padrão).

const EL_PADRAO = { chuveiro: "eletrico", chuveiroW: 7500, carro: false, carroW: 7400, solar: false, avulsas: [], circ: {}, pot: {}, agrup: 3, distMed: 15, entrada: "auto" };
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
  const R = { cfg, cargas, circuitos: vivos, de, total: vivos.reduce((t, c) => t + c.va, 0), reserva };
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
// Dimensiona cada circuito (grava nele Ib, L, disj, s, iz, fca, queda, quedaT, fase, polos, so) e devolve o quadro e a entrada
function elDimensionar(R, pavs) {
  const cfg = R.cfg, av = [], P = new Map((pavs || []).map((p) => [p.id, p])), niv = (p) => +((p || {}).nivel) || 0; let qd = null;
  for (const p of pavs || []) for (const a of p.areas || []) if (!qd && a.tipo === "quadro") qd = { x: a.x, y: a.y, h: a.altura || 1.5, nivel: niv(p) };
  // caminho pelo teto: sobe do quadro, anda em esquadro e desce até o ponto; 10 % de folga
  const dist = (o) => { const teto = Math.max(o.nivel, qd.nivel) + 2.8; return 1.1 * (Math.abs(o.x - qd.x) + Math.abs(o.y - qd.y) + (teto - qd.nivel - qd.h) + (teto - o.nivel - o.h)); };
  const comp = (q) => { if (!qd) return null; const p = P.get(q.pav), os = q.pos || q.i.map((i) => { const a = p.areas[i]; return { x: a.x2 != null ? (a.x + a.x2) / 2 : a.x, y: a.y2 != null ? (a.y + a.y2) / 2 : a.y, nivel: niv(p), h: a.tipo === "tomada" ? (TP_TOM_ALT[a.alt || "baixa"] || TP_TOM_ALT.baixa).h : a.tipo === "interruptor" ? 1.1 : 2.6 }; }); return os.length ? Math.max(...os.map(dist)) : null; };
  const fca = EL_FCA[Math.max(1, Math.min(EL_FCA.length, Math.round(cfg.agrup) || 3)) - 1], total = R.circuitos.reduce((t, c) => t + c.va, 0), tem220 = R.circuitos.some((c) => c.V === 220 && c.va > 0);
  for (const c of R.circuitos) {
    c.Ib = c.A; c.polos = c.V === 220 ? 2 : 1; if (!c.va) { c.gera = c.cargas.some((q) => q.gera); continue; }
    const Ls = c.cargas.map((q) => ({ q, L: comp(q) })); c.semPos = Ls.some((x) => x.L == null); Ls.forEach((x) => { if (x.L == null) x.L = EL_DIST; });
    c.L = Math.max(...Ls.map((x) => x.L)); const mom = Ls.reduce((t, x) => t + x.q.va / c.V * x.L, 0);   // A·m: cada carga pelo caminho dela
    c.so = c.Ib > 25 + 1e-9; c.fca = c.so ? 1 : fca; const luz = c.tipo === "luz", min = luz ? 1.5 : 2.5;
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
  return { tipo, auto, F, demanda, ged, cat, Id, geral, s: EL_CABO[ka].s, pe: elPe(EL_CABO[ka].s), queda: qAl(ka), dist: Lm, dr: drG, drPolos: pg === 1 ? 2 : 4, dps: pg + 1, drCarro: carro ? Math.max(40, carro.disj) : null, modulos, tam, fases: S, desbal: vs.length > 1 && Math.max(...vs) > 0 ? (Math.max(...vs) - Math.min(...vs)) / Math.max(...vs) : 0, semQuadro: !qd, avisos: R.circuitos.length ? av : [] };
}
const elPolos = (p) => (p === 1 ? "monopolar" : p === 2 ? "bipolar" : "tripolar"), EL_ENTRADA = { mono: "Monofásica (F+N)", bi: "Bifásica (2F+N)", tri: "Trifásica (3F+N)" };
function elResumoCircuito(c) {
  if (!c.s) return "Só a espera: eletroduto vazio até o quadro.";
  return `Cabo de ${elMm(c.s)}, disjuntor ${elPolos(c.polos)} de ${c.disj} A, fase ${c.fase}. Queda de ${tpFmt(c.queda, 1)}% em ${tpFmt(c.L, 0)} m${c.semPos ? " (distância estimada)" : ""}.${c.so ? " Eletroduto só dele." : ""}${c.porQueda ? " Cabo aumentado pela distância." : ""}`;
}

// circuitos que passam por um elemento da planta: { luz, t127, t220 } → números
function elNumerosDe(R, pav, a, i) {
  const n = R.circuitos.filter((c) => c.cargas.some((q) => q.pav === pav && q.i.includes(i))); return n.map((c) => c.n);
}

// ---------- Janela dos circuitos ----------
const EL_CAMPO = 33;   // mesma altura do TpCampo: os campos da linha ficam alinhados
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
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0, 1fr) minmax(0, 1fr)" : "repeat(3, minmax(0, 1fr))", gap: 8, margin: "8px 0", alignItems: "end" }}>
            <div style={isMobile ? { gridColumn: "1 / -1" } : undefined}><label htmlFor="el-entr" style={rot}>Entrada</label><select id="el-entr" value={cfg.entrada} onChange={(e) => mudar({ entrada: e.target.value === "auto" ? null : e.target.value })} style={campo}><option value="auto">Automática: {EL_ENTRADA[Q.auto]}</option>{Object.entries(EL_ENTRADA).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></div>
            <TpCampo id="el-dmed" rotulo="Medidor ao quadro (m)" casas={0} valor={cfg.distMed} onConfirmar={(v) => mudar({ distMed: v })} />
            <div><label htmlFor="el-agr" style={rot}>Circuitos por eletroduto</label><select id="el-agr" value={cfg.agrup} onChange={(e) => mudar({ agrup: +e.target.value })} style={campo}>{EL_FCA.map((f, k) => <option key={k} value={k + 1}>{k + 1}</option>)}</select></div>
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
          {linhaQ("Quadro", Q.tam ? `${Q.tam} módulos (${Q.modulos} usados, com ${R.reserva} de reserva)` : `${Q.modulos} módulos`)}
          {linhaQ("Carga por fase", `${Object.entries(Q.fases).map(([f, v]) => `${f} ${tpFmt(v, 0)}`).join(" · ")} VA`)}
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
        <div style={{ fontSize: 12.5, color: "#4b5563", marginTop: 10, lineHeight: 1.45 }}>A queda é a total, desde o medidor. Cabos de cobre com PVC 70 °C, em eletroduto embutido. Potências de aparelhos são valores usuais: confira na etiqueta e ajuste no ponto. <b style={{ fontWeight: 600, color: "#111827" }}>Pré-dimensionamento, com cabos e proteções pela NBR 5410 (ambiente a 30 °C) e entrada pela GED 13 da CPFL. Falta verificar o curto-circuito.</b> Eletrodutos entram na próxima etapa.</div>
      </div>
    </div>
  );
}
