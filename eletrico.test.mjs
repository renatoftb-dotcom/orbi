// Projeto elétrico do Projetar: cargas, circuitos e dimensionamento.   node eletrico.test.mjs
import { readFileSync } from "fs";
import assert from "assert";
const ler = (f) => readFileSync(new URL("./src/modules/" + f, import.meta.url), "utf-8"), src = ler("teste-projeto.jsx");
const corte = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error("Marcador não encontrado: " + (i < 0 ? a : b)); return src.slice(i, j); };
const E = new Function("useState", "useRef", "useEffect", corte("const TP_AZUL", "let _tpThreePromise") + "\n" + corte("// Geometria de polígonos", "// Editor em tela cheia.").replace(/^/, "") + "\n" + ler("eletrico.jsx").split("// ---------- Janela dos circuitos")[0] + "\n" + ler("eletrico-prancha.jsx").split("// ---------- blocos")[0] + "\nreturn { elResumoMaterial, EL_GRUPOS, elListaMaterial, elParaOrcamento, elFaltaLancar, EL_LUZ_INS, elpTrechos, elpFios, elpQuadroCargas, elTextoTubos, elCargas, elCircuitos, elVaAr, elConfig, elNumerosDe, EL_LIM, EL_CABO, EL_FCA, elFatorDemanda, EL_CPFL, elTomadasCpfl, elDemandaMotores, elCategoriaCpfl };")();
let ok = 0, falhou = 0; const t = (n, f) => { try { f(); ok++; } catch (e) { falhou++; console.log("FALHOU:", n, "\n ", e.message); } };
const ret = (x0, y0, x1, y1) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }], W = (ax, ay, bx, by, ab) => ({ a: { x: ax, y: ay }, b: { x: bx, y: by }, t: 0.14, h: 2.8, ab: ab || [] });
const amb = (id, nome, x0, y0, x1, y1) => ({ tipo: "ambiente", id, nome, pts: ret(x0, y0, x1, y1) }), luz = (id, a, x, y, va = 10) => ({ tipo: "luz", tipoLuz: "spot", id, amb: a, x, y, va, cmd: "1" }), tom = (id, a, x, y, ang, itens, alt = "baixa", ex = {}) => ({ tipo: "tomada", id, amb: a, x, y, ang, itens, alt, ...ex });
const S = Math.PI / 2;   // paredes de cima (y = 0) viradas para baixo
const paredes = [W(0, 0, 14, 0), W(14, 0, 14, 4), W(14, 4, 0, 4), W(0, 4, 0, 0), W(4, 0, 4, 4), W(9, 0, 9, 4), W(12, 0, 12, 4)];
const base = [amb("q", "Quarto 1", 0.07, 0.07, 3.93, 3.93), amb("c", "Cozinha", 4.07, 0.07, 8.93, 3.93), amb("l", "Lavanderia", 9.07, 0.07, 11.93, 3.93), amb("w", "Banheiro", 12.07, 0.07, 13.93, 3.93),
  luz("l1", "q", 2, 2), luz("l2", "c", 6, 2), luz("l3", "l", 10, 2), luz("l4", "w", 13, 2),
  { tipo: "peca", id: "g", peca: "geladeira", x: 5, y: 0.07, ang: S }, { tipo: "peca", id: "f", peca: "forno", modelo: "eletrico", x: 6.5, y: 0.07, ang: S }, { tipo: "peca", id: "m", peca: "lava_loucas", modelo: "s14", x: 8, y: 0.07, ang: S },
  { tipo: "peca", id: "b", peca: "chuveiro", x: 13, y: 0.07, ang: S },
  tom("t1", "q", 1, 0.07, S, { t10: 2 }), tom("t2", "q", 2, 0.07, S, { t10: 1 }), tom("t3", "c", 5, 0.07, S, { t20: 1 }, "media"), tom("t4", "c", 6.5, 0.07, S, { t220: 1 }), tom("t5", "c", 8, 0.07, S, { t20: 1 }), tom("t6", "c", 4.07, 2, 0, { t10: 1, t20: 1 }, "media"),
  tom("t7", "l", 10, 0.07, S, { t20: 1 }), tom("t8", "w", 13, 0.07, S, { t220: 1 }, "alta", { chuveiro: true }), tom("t9", "w", 12.07, 2, 0, { t20: 1 }, "media"),
  { tipo: "ar", id: "a1", amb: "q", x: 3, y: 0.07, ang: S, btu: 12000 }, { tipo: "quadro", id: "qd", x: 9, y: 2, ang: 0 }];
const P = (areas = base, ps = paredes) => [{ id: "t", nome: "Térreo", paredes: ps, areas }], um = (R, re) => R.circuitos.filter((c) => re.test(c.nome));

t("luz: o maior entre as luminárias e o mínimo da norma; banheiro com chuveiro põe DR no circuito", () => {
  const R = E.elCircuitos(P()), l = R.cargas.filter((q) => q.tipo === "luz"); assert.strictEqual(l.find((q) => q.onde === "Quarto 1").va, 220); assert.strictEqual(l.find((q) => q.onde === "Banheiro").va, 100 + (1.86 * 3.86 > 10 ? 60 : 0));
  assert.strictEqual(R.circuitos[0].tipo, "luz"); assert.ok(R.circuitos[0].dr); const f = E.elCargas(P(base.map((a) => (a.id === "l1" ? { ...a, va: 500 } : a)))); assert.strictEqual(f.find((q) => q.tipo === "luz" && q.onde === "Quarto 1").va, 500);
});
t("aparelho acima de 10 A, chuveiro e ar ficam em circuito próprio; o resto não", () => {
  const R = E.elCircuitos(P()); for (const re of [/^Forno elétrico: Cozinha/, /^Lava-louças: Cozinha/, /^Chuveiro: Banheiro/, /^Ar-condicionado/]) { const c = um(R, re); assert.strictEqual(c.length, 1, String(re) + " " + R.circuitos.map((x) => x.nome)); assert.strictEqual(c[0].cargas.length, 1); assert.strictEqual(c[0].tipo, "tue"); }
  const ch = um(R, /^Chuveiro/)[0]; assert.strictEqual(ch.va, 7500); assert.ok(Math.abs(ch.A - 34.09) < 0.01 && ch.dr); assert.ok(R.avisos.some((a) => /eletroduto só dele/.test(a)));
  assert.strictEqual(R.cargas.find((q) => q.nome === "Geladeira").tipo, "tug");
});
t("tomadas de cozinha e de serviço em circuitos só delas, com 600 VA nos três primeiros pontos", () => {
  const R = E.elCircuitos(P()), coz = R.circuitos.filter((c) => c.tipo === "tug" && c.V === 127 && c.cargas.some((q) => q.onde === "Cozinha")); assert.strictEqual(coz.length, 1); assert.ok(coz[0].cargas.every((q) => q.onde === "Cozinha")); assert.strictEqual(coz[0].va, 1200); assert.ok(coz[0].dr);
  const lav = R.circuitos.filter((c) => c.tipo === "tug" && c.cargas.some((q) => q.onde === "Lavanderia")); assert.ok(lav.length === 1 && lav[0].cargas.every((q) => q.onde === "Lavanderia"));
  const qto = R.circuitos.find((c) => c.tipo === "tug" && c.cargas.some((q) => q.onde === "Quarto 1")); assert.ok(!qto.dr && qto.va === 200);
});
t("nenhum circuito de tomadas passa do limite, e cada carga fica em exatamente um", () => {
  const mais = [...base, ...Array.from({ length: 23 }, (_, k) => tom("x" + k, "q", 0.07, 0.3 + k * 0.15, 0, { t10: 1 }))], R = E.elCircuitos(P(mais));
  for (const c of R.circuitos.filter((x) => x.tipo === "tug")) assert.ok(c.va <= E.EL_LIM.tug2.va && c.pts <= 10, `${c.nome} ${c.va} ${c.pts}`);
  assert.strictEqual(R.circuitos.reduce((s, c) => s + c.cargas.length, 0), R.cargas.length); assert.strictEqual(new Set(R.circuitos.flatMap((c) => c.cargas.map((q) => q.k))).size, R.cargas.length); assert.strictEqual(R.total, R.cargas.reduce((s, q) => s + q.va, 0));
  assert.deepStrictEqual(R.circuitos.map((c) => c.n), R.circuitos.map((_, i) => i + 1));
});
t("escolhas do usuário: circuito próprio, outro circuito e potência; escolha que não existe mais é ignorada", () => {
  const k = "tom|t|t9|127", k2 = "tom|t|t2|127", R0 = E.elCircuitos(P()), alvo = R0.de[k2].ch, R = E.elCircuitos(P(), { circ: { [k]: alvo } }); assert.strictEqual(R.de[k].ch, alvo);
  const p = E.elCircuitos(P(), { circ: { [k2]: "proprio" } }); assert.strictEqual(p.de[k2].cargas.length, 1); assert.strictEqual(p.circuitos.length, R0.circuitos.length + 1);
  assert.strictEqual(E.elCircuitos(P(), { circ: { [k]: "tug|nada|0" } }).circuitos.length, R0.circuitos.length); const f = E.elCircuitos(P(), { circ: { [k]: R0.circuitos[0].ch } }); assert.strictEqual(f.de[k].tipo, "tug");   // tomada não entra no circuito de luz
  const w = E.elCircuitos(P(), { pot: { [k2]: 1800 } }); assert.strictEqual(w.de[k2].tipo, "tue"); assert.strictEqual(w.de[k2].va, 1800);
});
t("opções da obra: aquecimento central tira o chuveiro; carro, solar, avulsa e portão com motor entram", () => {
  const ps = [...paredes, W(-3, 6, 3, 6, [{ id: "pt", tipo: "portao_correr", x: 3, larg: 3, alt: 2.2, motor: true }])], R = E.elCircuitos(P(base, ps), { chuveiro: "central", carro: true, solar: true, avulsas: [{ id: "z", nome: "Bomba da piscina", va: 1500, V: 220 }] });
  assert.strictEqual(um(R, /^Chuveiro/).length, 0); for (const re of [/^Carregador/, /^Espera para energia solar/, /^Bomba da piscina/, /^Motor do portão/]) assert.strictEqual(um(R, re).length, 1, String(re)); assert.strictEqual(um(R, /^Carregador/)[0].va, 7400);
});
t("dois pavimentos: circuitos separados por andar, números sem repetir e o ponto certo de cada planta", () => {
  const R = E.elCircuitos([{ id: "t", nome: "Térreo", paredes, areas: base }, { id: "s", nome: "Superior", paredes, areas: base }]); for (const c of R.circuitos.filter((x) => x.tipo !== "tue")) assert.strictEqual(new Set(c.cargas.map((q) => q.pav)).size, 1);
  const i = base.findIndex((a) => a.id === "t1"), a = E.elNumerosDe(R, "t", base[i], i), b = E.elNumerosDe(R, "s", base[i], i); assert.ok(a.length === 1 && b.length === 1 && a[0] !== b[0]); assert.ok(R.circuitos.some((c) => /\(Superior\)/.test(c.nome)));
});
t("desenho vazio não quebra e avisa o que falta; reserva do quadro pela Tabela 59", () => { const R = E.elCircuitos([{ id: "t", paredes: [], areas: [] }]); assert.strictEqual(R.circuitos.length, 0); assert.strictEqual(R.avisos.length, 3); assert.strictEqual(E.elCircuitos(null).total, 0); const r = E.elCircuitos(P()); assert.strictEqual(r.reserva, r.circuitos.length <= 6 ? 2 : r.circuitos.length <= 12 ? 3 : 4); });
t("consumo do split cresce com a capacidade", () => { let a = 0; for (const b of [7000, 9000, 12000, 18000, 24000, 30000, 36000, 48000]) { const v = E.elVaAr(b); assert.ok(v > a); a = v; } });
t("cabo e disjuntor: corrente ≤ disjuntor ≤ cabo já corrigido, seção mínima e queda dentro do limite", () => {
  for (const cfg of [{}, { agrup: 1 }, { agrup: 6 }, { carro: true, solar: true }, { chuveiroW: 5500 }]) { const R = E.elCircuitos(P(), cfg);
    for (const c of R.circuitos.filter((x) => x.va)) { assert.ok(c.Ib <= c.disj + 1e-9 && c.disj <= c.iz + 1e-9, `${c.nome}: ${c.Ib} ${c.disj} ${c.iz}`); assert.ok(c.s >= (c.tipo === "luz" ? 1.5 : 2.5)); assert.ok(c.queda <= 4 && c.quedaT <= 5, `${c.nome} ${c.queda}`); assert.strictEqual(c.polos, c.V === 220 ? 2 : 1); } }
  const R = E.elCircuitos(P()), ch = um(R, /^Chuveiro/)[0]; assert.strictEqual(ch.s, 6); assert.strictEqual(ch.disj, 40); assert.ok(ch.so); const l = R.circuitos[0]; assert.strictEqual(l.s, 1.5); assert.strictEqual(l.disj, 10);
});
t("distância: circuito longe do quadro ganha cabo maior; sem quadro ou sem posição, usa 15 m e diz que é estimada", () => {
  const longe = base.map((a) => (a.id === "t8" ? { ...a, x: 113 } : a.id === "b" ? { ...a, x: 113 } : a)), a = um(E.elCircuitos(P()), /^Chuveiro/)[0], b = um(E.elCircuitos(P(longe)), /^Chuveiro/)[0]; assert.ok(b.L > a.L + 90 && b.s > a.s && b.porQueda && b.quedaT <= 5, `${b.s} ${b.quedaT}`);
  const R = E.elCircuitos(P(base.filter((x) => x.tipo !== "quadro")), { avulsas: [{ id: "z", nome: "Bomba", va: 1500, V: 220 }] }); assert.ok(R.circuitos.every((c) => c.semPos && c.L === 15)); assert.ok(R.quadro.semQuadro);
  const s = E.elCircuitos([{ id: "t", nome: "T", nivel: 0, paredes, areas: base }, { id: "s", nome: "S", nivel: 3, paredes, areas: base.filter((x) => x.tipo !== "quadro") }]), ch = s.circuitos.filter((c) => /^Chuveiro/.test(c.nome)); assert.ok(Math.abs(ch[0].L - ch[1].L) > 1);
});
t("fases equilibradas, 220 V em duas fases diferentes e tudo somado", () => {
  const R = E.elCircuitos(P(), { carro: true, entrada: "tri" }), Q = R.quadro; assert.ok(Math.abs(Object.values(Q.fases).reduce((a, b) => a + b, 0) - R.total) < 1e-6); assert.ok(Q.desbal < 0.25, String(Q.desbal));
  for (const c of R.circuitos) assert.strictEqual(new Set(c.fase.split("+")).size, c.V === 220 ? 2 : 1);
});
t("entrada: tipo pela carga, geral cobre a demanda e o maior circuito, alimentador aguenta o geral, DR não é menor que ele", () => {
  for (const cfg of [{}, { carro: true }, { chuveiro: "central" }, { entrada: "bi" }, { distMed: 60 }]) { const Q = E.elCircuitos(P(), cfg).quadro, cb = E.EL_CABO.find((x) => x.s === Q.s); assert.ok(Q.geral >= Q.Id - 1e-9 && cb.d3 >= Q.geral && Q.dr >= Q.geral && Q.queda <= 1.5 + 1e-9, JSON.stringify(Q)); assert.ok(Q.tam >= Q.modulos); }
  const so = [amb("q", "Quarto 1", 0.07, 0.07, 3.93, 3.93), luz("l1", "q", 2, 2), tom("t1", "q", 1, 0.07, S, { t10: 1 })]; assert.strictEqual(E.elCircuitos(P(so)).quadro.tipo, "mono"); assert.ok(E.elCircuitos(P(), { entrada: "mono" }).avisos.some((a) => /não tem 220 V/.test(a)));
  const c = E.elCircuitos(P(), { carro: true }); assert.strictEqual(c.quadro.drCarro, 40); assert.strictEqual(E.elCircuitos(P()).quadro.drCarro, null);
});
t("demanda: fatores da GED 13 (Tabelas 3, 4, 6, 7 e 10)", () => { const f = E.elFatorDemanda; assert.deepStrictEqual([f("geral", 1082), f("geral", 7750), f("geral", 3500), f("geral", 13150), f("aquec", 0, 9), f("aquec", 0, 5), f("aquec", 0, 3), f("aquec", 0, 2), f("aquec", 0, 30), f("linha", 0, 3), f("linha", 0, 12), f("fogao", 0, 2), f("ar", 0, 4)], [0.75, 0.35, 0.59, 0.24, 0.54, 0.7, 0.84, 1, 0.38, 0.7, 0.5, 0.6, 1]); assert.ok(Math.abs(E.elDemandaMotores([1520, 1520]) - 2888) < 1e-6); });
t("GED 13, exemplos 1 a 4: tomadas pela área e categoria", () => {
  assert.deepStrictEqual([40, 115, 180, 249, 300].map((a) => E.elTomadasCpfl(a, 30)), [2400, 2800, 3000, 3200, 4500]);
  const f = E.elFatorDemanda, D = 4200 * f("geral", 4200) + 32500 * f("aquec", 0, 6) + 5500 * f("linha", 0, 3) + 4200 + E.elDemandaMotores([1520, 1520]); assert.ok(Math.abs(D - 34300) < 100, D);
  assert.strictEqual(E.elCategoriaCpfl("mono", 10.3, 7000, 0).cat.id, "A2"); assert.strictEqual(E.elCategoriaCpfl("bi", 23.3, 16000, 0).cat.id, "B2"); assert.strictEqual(E.elCategoriaCpfl("tri", 48.1, D, 0).cat.id, "C3"); assert.strictEqual(E.elCategoriaCpfl("tri", 67, 71720, 0).cat.id, "C6"); assert.strictEqual(E.elCategoriaCpfl("tri", 70, 80000, 0).cabe, false);
});
t("GED 13: disjuntor da categoria é o geral, cobre a corrente, e a categoria sobe quando não cobre", () => {
  for (const cfg of [{}, { carro: true }, { chuveiro: "central" }, { entrada: "tri" }]) { const Q = E.elCircuitos(P(), cfg).quadro; assert.ok(Q.geral === Q.cat.disj && Q.cat.disj >= Q.Id - 1e-9 && Q.cat.tipo === Q.tipo, JSON.stringify([cfg, Q.cat, Q.Id])); assert.ok(Math.abs(Q.ged.itens.reduce((a, x) => a + x[2], 0) - Q.demanda) <= 5); }
  assert.strictEqual(E.elCategoriaCpfl("bi", 17, 15000, 0).cat.id, "B2"); assert.ok(E.elCircuitos(P(), { solar: true, entrada: "tri" }).avisos.some((a) => /medição indireta/.test(a)));
});
t("tabelas em ordem: seção maior sempre conduz mais e cai menos", () => { E.EL_CABO.forEach((c, i) => { const a = E.EL_CABO[i - 1]; if (a) assert.ok(c.s > a.s && c.b1 > a.b1 && c.dv < a.dv && (a.d3 == null || c.d3 > a.d3)); }); assert.deepStrictEqual(E.EL_FCA, [1, 0.8, 0.7, 0.65, 0.6, 0.57]); });
const sw = (id, a, x, y, cmd) => ({ tipo: "interruptor", id, amb: a, x, y, ang: 0, cmd }), DU = (areas = base, cfg) => { const R = E.elCircuitos(P(areas), cfg); return { R, D: R.quadro.dutos }; };
t("eletrodutos: toda carga com posição é alcançada, o caminho volta ao quadro e nunca é menor que a linha reta", () => {
  const { R, D } = DU(); for (const q of R.cargas.filter((x) => x.i.length)) { const L = D.ate.get(q.k), p = base[q.i[0]]; assert.ok(L >= Math.hypot(p.x - 9, p.y - 2) - 1e-6, `${q.k} ${L}`); }
  const por = new Map(D.tr.map((e) => [e.i, e])); for (const e of D.tr) { let a = e, k = 0; while (a.pai != null && k++ < 99) { assert.ok(por.has(a.pai)); for (const c of e.circ) assert.ok(por.get(a.pai).circ.has(c)); a = por.get(a.pai); } assert.strictEqual(D.nos[a.de].tipo, "quadro"); }
});
t("eletrodutos: ocupação da norma, no máximo os circuitos do agrupamento em cada tubo, chuveiro sozinho", () => {
  const fio = { 1.5: 3, 2.5: 3.6, 4: 4.2, 6: 4.7, 10: 6.1, 16: 7.2 }, int = { 20: 15, 25: 19, 32: 25 };
  for (const agrup of [1, 2, 3, 6]) { const { D } = DU(base, { agrup }); for (const e of D.tr) for (const x of e.tubos) { assert.ok(x.circ.length <= agrup); const n = x.fios.reduce((a, f) => a + f.n, 0), A = x.fios.reduce((a, f) => a + f.n * Math.PI * fio[f.s] ** 2 / 4, 0); if (int[x.d]) assert.ok(A <= (n === 1 ? 0.53 : n === 2 ? 0.31 : 0.4) * Math.PI * int[x.d] ** 2 / 4 + 1e-6, `Ø${x.d} ${A}`); } }
  const { R, D } = DU(), ch = um(R, /^Chuveiro/)[0], ts = D.tr.filter((e) => e.circ.has(ch)); assert.ok(ts.length === 1 && ts[0].circ.size === 1 && ts[0].tipo === "proprio");
});
t("retorno: um fio com interruptor simples; paralelo leva mais dois entre as teclas; sem interruptor, nenhum", () => {
  const ret = (l) => DU([...base, ...l]).D.cabos[1.5].R; assert.strictEqual(ret([]), 0); const um1 = ret([sw("s1", "q", 0.07, 3, "1")]), dois = ret([sw("s1", "q", 0.07, 3, "1"), sw("s2", "q", 3.93, 3, "1")]); assert.ok(um1 > 1.7 && dois > um1 + 6, `${um1} ${dois}`);
});
t("sem quadro não há eletroduto; em dois pavimentos o de cima sai da prumada e os trechos têm número sem repetir", () => {
  assert.strictEqual(DU(base.filter((a) => a.tipo !== "quadro")).D, null); const pv = [{ id: "t", nome: "T", nivel: 0, paredes, areas: base }, { id: "s", nome: "S", nivel: 3, paredes, areas: base.filter((x) => x.tipo !== "quadro") }], D = E.elCircuitos(pv).quadro.dutos, l = E.elpTrechos(D, pv);
  assert.ok(D.nos.some((n) => n.tipo === "prumada" && n.pav === "s") && D.tr.some((e) => e.pav === "s")); assert.deepStrictEqual(l.map((x) => x.n), l.map((_, i) => i + 1)); assert.ok(l.every((x) => x.e.tipo !== "desce"));
});
t("curto-circuito: cai do medidor ao quadro, a capacidade cobre, e circuito comprido perde a curva C", () => {
  const Q = (c) => E.elCircuitos(P(), c).quadro.curto, a = Q({ distMed: 5 }), b = Q({ distMed: 40 }); assert.ok(a.ikQ < 10 && b.ikQ < a.ikQ && a.icn >= a.ikQ && b.icn >= b.ikQ); assert.ok(Q({ icc: 5 }).ikQ < Q({}).ikQ);
  const R = E.elCircuitos(P()); for (const c of R.circuitos.filter((x) => x.s)) { assert.ok(c.ikmin < Q({}).ikQ * 1000); assert.strictEqual(c.curva, c.ikmin >= 10 * c.disj ? "C" : c.ikmin >= 5 * c.disj ? "B" : null); }
  const g = E.elCircuitos(P(base.map((x) => (x.id === "l1" ? { ...x, x: 90 } : x)))).circuitos[0]; assert.ok(g.curva !== "C", `${g.ikmin} ${g.L}`);
});
t("prancha: quadro de cargas fecha com o total e os fios do trecho saem por circuito, com o terra no fim", () => {
  const { R, D } = DU(), l = E.elpQuadroCargas(R); assert.strictEqual(l.length, R.circuitos.length + 1); assert.ok(l.every((x) => x.length === 13)); assert.strictEqual(+l[l.length - 1][4].replace(/\./g, ""), Math.round(R.total));
  assert.strictEqual(E.elpFios({ fios: [{ c: 1, s: 1.5, t: "F", n: 1 }, { c: 1, s: 1.5, t: "N", n: 1 }, { c: 1, s: 1.5, t: "R", n: 2 }, { c: 9, s: 2.5, t: "F", n: 2 }, { s: 2.5, t: "T", n: 1 }] }), "C1: F+N+2R 1,5; C9: 2F 2,5; T 2,5"); assert.strictEqual(E.elTextoTubos({ tubos: [{ d: 25 }, { d: 20 }, { d: 25 }] })[0], "Ø20 + 2×Ø25");
});
t("lista de material: todo nome existe no catálogo de Insumos, do disjuntor menor ao maior", () => {
  const seed = ler("insumos-seed.jsx") + ler("insumos-seed-cadastro.jsx"), tem = (n) => seed.includes(`nome:"${n.replace(/"/g, '\\"')}"`), falta = new Set(), luzes = Object.keys(E.EL_LUZ_INS).concat("fita", "perfil", "espelho").map((k, i) => ({ tipo: "luz", tipoLuz: k, id: "z" + i, amb: "q", x: 1 + i * 0.2, y: 1, va: 10, cmd: "1", ...(k === "fita" || k === "perfil" ? { x2: 3, y2: 1 } : {}) }));
  const caixas = [sw("s1", "q", 0.07, 3, "1,2,3"), sw("s2", "q", 3.93, 3, "1,2"), sw("s3", "q", 2, 3.93, "1"), tom("tx", "q", 3, 0.07, S, { t10: 2, t20: 1, t220: 1, hdmi: 1, fibra: 1, interfone: 1 })];
  for (const cfg of [{}, { carro: true, entrada: "tri" }, { chuveiroW: 5500, entrada: "bi" }, { chuveiro: "central" }, { agrup: 6 }, { distMed: 80, entrada: "tri" }]) for (const x of E.elListaMaterial(E.elCircuitos(P([...base, ...luzes, ...caixas]), cfg))) { assert.ok(x.q > 0 && Number.isFinite(x.q), x.item); if (!tem(x.nome)) falta.add(x.nome); }
  assert.deepStrictEqual([...falta], []);
});
t("lista: disjuntores, tomadas e teclas batem com o desenho; o chuveiro não leva tomada", () => {
  const R = E.elCircuitos(P([...base, sw("s1", "q", 0.07, 3, "1,7,8"), sw("s2", "q", 3.93, 3, "1")])), l = E.elListaMaterial(R), q = (re) => l.filter((x) => re.test(x.item)).reduce((s, x) => s + x.q, 0);
  assert.strictEqual(q(/^Disjuntor \d/), R.circuitos.filter((c) => c.disj).length); assert.strictEqual(q(/^Tomada 2P\+T 10 A/), 4); assert.strictEqual(q(/^Interruptor 2 simples \+ 1 paralelo/), 1); assert.strictEqual(q(/^Interruptor 1 paralelo/), 1);
  assert.strictEqual(q(/220 V/), base.filter((a) => a.itens && a.itens.t220 && !a.chuveiro).length);
});
t("orçamento: só vale com quadro, luz e tomada em todos os pavimentos; diz o que falta", () => {
  assert.ok(E.elParaOrcamento(E.elCircuitos(P())).itens.length > 15); assert.strictEqual(E.elParaOrcamento(E.elCircuitos(P(base.filter((a) => a.tipo !== "quadro")))), null);
  const R = E.elCircuitos([{ id: "t", nome: "Térreo", nivel: 0, paredes, areas: base }, { id: "s", nome: "Superior", nivel: 3, paredes, areas: base.filter((a) => a.tipo === "ambiente") }]); assert.strictEqual(E.elParaOrcamento(R), null); assert.deepStrictEqual(E.elFaltaLancar(R), ["tomadas no Superior", "luz no Superior"]);
});
t("lista resumida: um item por linha, sem perder nada da completa, com cabos somados por bitola", () => {
  const R = E.elCircuitos(P(), { carro: true }), a = E.elListaMaterial(R), b = E.elResumoMaterial(R), D = R.quadro.dutos; assert.ok(b.length < a.length); assert.strictEqual(new Set(b.map((x) => x.g + x.item)).size, b.length); assert.ok(b.every((x) => E.EL_GRUPOS.includes(x.g) && Number.isInteger(x.q) && x.q > 0));
  for (const u of ["m", "un"]) { const s = (l) => l.filter((x) => x.un === u).reduce((t, x) => t + x.q, 0); assert.ok(s(b) - s(a) >= -1e-6 && s(b) - s(a) < b.length); }
  assert.deepStrictEqual(b.filter((x) => /^Cabo flexível/.test(x.item)).map((x) => x.item.replace(/\u00a0/g, " ")), Object.keys(D.cabos).sort((p, q) => p - q).map((q) => `Cabo flexível ${q.replace(".", ",")} mm²`)); const c = b.find((x) => /^Cabo flexível 6/.test(x.item)), o = D.cabos[6]; assert.strictEqual(c.q, Math.ceil((o.F + o.N + o.T + o.R) * 1.1 - 1e-6)); assert.ok(b.some((x) => /^Quadro para \d+ disjuntores$/.test(x.item)));
});
console.log(`${ok} passou, ${falhou} falhou`); if (falhou) process.exit(1);
