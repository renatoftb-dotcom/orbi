// Testes puros (node) do detalhamento das pranchas. Roda com: node estrutural-prancha.test.mjs
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import assert from "assert";

const dir = dirname(fileURLToPath(import.meta.url)), ler = (f) => readFileSync(join(dir, "src", "modules", f), "utf-8");
const M = new Function(`${ler("estrutural.jsx")}\n${ler("estrutural-prancha.jsx").split("// ---------- janela")[0]}\nreturn { epParaOrcamento, esKgBarra, esCalcularEstrutura, esResumoMateriais, esParaOrcamento, epDetalhar, epLb, epMa, epMesmoPilar, esLinhasDeTramos, epEscada };`)();
let ok = 0, falhou = 0;
const t = (nome, fn) => { try { fn(); ok++; } catch (e) { falhou++; console.log("FALHOU:", nome, "\n ", e.message); } };
const P = (x, y) => ({ x, y }), W = (a, b, c, d) => ({ a: P(a, b), b: P(c, d), t: 0.14, h: 2.8, ab: [] });
const casa = [W(0, 0, 9, 0), W(9, 0, 9, 8), W(9, 8, 0, 8), W(0, 8, 0, 0), W(0, 4, 9, 4), W(4.5, 0, 4.5, 8)], lj = [{ tipo: "laje", pts: [P(0, 0), P(9, 0), P(9, 8), P(0, 8)], cota: 2.8 }];
const pavs = [{ paredes: casa, areas: lj, nivel: 0, nome: "Térreo" }, { paredes: casa, areas: lj, nivel: 2.8, nome: "Superior" }];
const faz = (n, tipo) => { const params = { fundacao: { tipo, diam: 0.25, prof: 6, profMin: 3 } }, lista = pavs.slice(0, n), c = { lista, ...M.esCalcularEstrutura(lista, params) }; return { c, d: M.epDetalhar(c, params) }; };

for (const n of [1, 2]) for (const tipo of ["estaca", "sapata"]) {
  const { c, d } = faz(n, tipo), rot = `${n} pavimento(s), ${tipo}`;
  t(`${rot}: concreto igual ao do cálculo`, () => { const q = M.esResumoMateriais(c.lista, c).concreto; assert(Math.abs(d.concreto - q) < 0.02 * q, `${d.concreto} x ${q}`); });
  t(`${rot}: aço a menos de 6% do cálculo`, () => { const q = Object.values(c.dim.aco).reduce((a, b) => a + b, 0); assert(Math.abs(d.kg - q) < 0.06 * q, `${d.kg} x ${q}`); });
  t(`${rot}: lista de aço fecha com o total`, () => { const q = d.grupos.reduce((s, g) => s + Object.values(g.aco).reduce((a, b) => a + b, 0), 0); assert(Math.abs(q - d.kg) < 0.5, `${q} x ${d.kg}`); });
  t(`${rot}: toda viga do lançamento está numa elevação`, () => { const des = new Set(d.grupos.filter((g) => g.tipo === "vigas").flatMap((g) => g.itens.flatMap((i) => i.nomes.flatMap((x) => x.split(" · ").flatMap((y) => y.split("+")).map((y) => `${g.k}|${y.trim()}`))))), falta = c.lanc.flatMap((l, k) => l.vigas.map((v) => `${k}|${v.id}`)).filter((v) => !des.has(v)); assert(!falta.length, falta.join(", ")); });
}
t("ancoragem básica: Ø10 em C25 perto de 38Ø em boa aderência e 1/0,7 em má", () => { const b = M.epLb(10, 25, false), m = M.epLb(10, 25, true); assert(b > 0.36 && b < 0.39, b); assert(Math.abs(m / b - 1 / 0.7) < 0.01); });
t("barra de cima: má aderência passa de 30 cm do fundo", () => { assert.equal(M.epMa(0.30, 0.03), false); assert.equal(M.epMa(0.40, 0.03), true); });
t("nenhum vão com menos de 2 barras embaixo e nenhuma negativa mais curta que a ancoragem", () => { const { d } = faz(1, "estaca"); for (const g of d.grupos.filter((x) => x.tipo === "vigas")) for (const v of g.itens) { for (const b of v.pos) assert(b.n >= 2); for (const b of v.neg) assert(b.s1 - b.s0 > 0.3); } });
t("pilar que muda de número no pavimento de cima continua o mesmo pela posição", () => { const q = M.epMesmoPilar({ id: "P9", no: P(2, 3) }, [{ id: "P12", no: P(2, 3.02) }, { id: "P9", no: P(5, 3) }]); assert.equal(q.id, "P12"); assert.equal(M.epMesmoPilar({ id: "P9", no: P(2, 3) }, [{ id: "P9", no: P(5, 3) }]), null); });
t("pilares do térreo do sobrado têm emenda; os de cima terminam", () => { const { d } = faz(2, "estaca"), g = d.grupos.filter((x) => x.tipo === "pilares"); assert(g[0].itens.every((i) => i.segue && i.em > 0)); assert(g[1].itens.every((i) => !i.segue)); });
t("pilar que não passa vira aviso", () => { assert(faz(2, "estaca").d.avisos.length > 0); assert.equal(faz(1, "estaca").d.avisos.length, 0); });
t("orçamento: diâmetro da estaca é número", () => { const { c } = faz(1, "estaca"), txt = JSON.stringify(M.esParaOrcamento(c.lista, c)); assert(!/NaN|null,"D"/.test(txt)); assert(/"diametro":0\.25/.test(txt), "sem diametro 0.25"); });
// ---------- furos em vigas (13.2.5.1), bordas de laje e escada ----------
const comFuro = (l) => { const lista = [{ ...pavs[0], edicoes: l.map(([x, y, D, alt]) => ({ tipo: "furo", m: { x, y }, ang: 0, D, alt })) }], params = { fundacao: { tipo: "estaca", diam: 0.25, prof: 6, profMin: 3 } }, c = { lista, ...M.esCalcularEstrutura(lista, params) }; return { c, d: M.epDetalhar(c, params), f: [...new Set(Object.values(c.dim.pavimentos[0].vigas))].flatMap((r) => r.furos || []) }; };
t("furo de 10 cm no meio do vão: dispensado, encostado no fundo sem tocar a armadura", () => { const { f, d } = comFuro([[2.25, 0, 0.10]]); assert.equal(f.length, 1); assert(f[0].ok, f[0].motivos.join()); assert(f[0].alt - 0.05 >= 0.06 - 1e-9 && f[0].alt < f[0].h / 2, f[0].alt); assert.equal(d.avisos.length, 0); });
t("furo perto do apoio, grande demais ou colado em outro: não passa e aparece no aviso", () => { const a = comFuro([[0.5, 0, 0.10]]), b = comFuro([[2.25, 0, 0.15]]), c = comFuro([[2.0, 0, 0.10], [2.5, 0, 0.10]]); assert(/2h/.test(a.f[0].motivos.join())); assert(/limite/.test(b.f[0].motivos.join())); assert(/furo ao lado/.test(c.f[1].motivos.join())); assert(a.d.avisos.some((x) => /furo/.test(x))); });
t("furo alto entra na parte comprimida; furo baixo encosta na armadura", () => { assert(/comprimida/.test(comFuro([[2.25, 0, 0.10, 0.32]]).f[0].motivos.join())); assert(/armadura/.test(comFuro([[2.25, 0, 0.10, 0.07]]).f[0].motivos.join())); });
t("furo não muda a seção da viga e soma dois estribos", () => { const a = comFuro([]), b = comFuro([[2.25, 0, 0.15]]), e = (x) => x.d.grupos.filter((g) => g.tipo === "vigas" && !g.baldrame).flatMap((g) => g.itens).reduce((s, i) => s + i.nomes.length * i.est.reduce((u, q) => u + q.n, 0), 0); assert.deepEqual(a.c.lanc[0].vigas.map((v) => v.h), b.c.lanc[0].vigas.map((v) => v.h)); assert.equal(e(b) - e(a), 2); });
t("viga paralela no mesmo pilar não vira continuação", () => { const T = (a, b) => ({ a, b, apoioA: "P1", apoioB: "P2" }); assert.equal(M.esLinhasDeTramos([T(P(0, 0), P(0, 4)), T(P(0.16, 0), P(0.16, 4))]).length, 2); assert.equal(M.esLinhasDeTramos([T(P(0, 0), P(0, 4)), { a: P(0, 4), b: P(0, 8), apoioA: "P2", apoioB: "P3" }]).length, 1); });
const mac = (n) => { const lm = [{ ...lj[0], esp: 0.12, carga: { tipo: "macica", uso: "residencial" } }], lista = [{ ...pavs[0], areas: lm, escadas: n }], params = { fundacao: { tipo: "estaca", diam: 0.25, prof: 6, profMin: 3 } }, c = { lista, ...M.esCalcularEstrutura(lista, params) }; return { c, d: M.epDetalhar(c, params) }; };
t("laje maciça: negativa de borda em toda viga sem laje do outro lado, e só nelas", () => { const { c, d } = mac([]), dm = c.dim.pavimentos[0], g = d.grupos.find((x) => x.tipo === "lajes"); assert.equal(dm.bordas.length, 8); assert.equal(dm.negativas.length, 4); assert(dm.bordas.every((b) => !dm.negativas.some((n) => n.viga === b.viga) && b.extensao >= 0.15 * 3.9)); assert.equal(g.borda.length, 8); });
t("escada em L: dois lances, com as barras cruzadas onde o lance chega no patamar", () => { const e = { contorno: [P(0.3, 0.6), P(3.2, 0.6), P(3.2, 3), P(2.3, 3), P(2.3, 1.5), P(0.3, 1.5)], chegada: [P(2.3, 3), P(3.2, 3)], esp: 0.17, piso: 0.28, comp: 2.9, largura: 0.9, forma: "L", lances: [{ sobe: 7, patB: 0.9 }, { sobe: 5, patA: 0.9 }] }, { d } = mac([e]), q = d.grupos.find((x) => x.tipo === "lajes").esc[0]; assert.equal(q.cortes.length, 2); assert.deepEqual(q.cortes[0].barras.map((b) => b.id), ["sobe", "patB", "neg", "dist"]); assert.deepEqual(q.cortes[1].barras.map((b) => b.id), ["corre", "neg", "dist"]); assert(q.cortes[0].barras.every((b) => b.n > 1 && b.comp > 0.3)); });
t("nenhuma barra com comprimento negativo", () => { for (const x of [faz(1, "estaca").d, faz(2, "sapata").d, mac([]).d]) for (const g of x.grupos) for (const p of g.pos) assert(p.comp > 0.05, `${g.titulo} N${p.N} ${p.comp}`); });
t("orçamento pela lista das pranchas: o aço por elemento fecha com o total, e a laje maciça e a escada entram", () => {
  const kgB = { CA60_5MM: 5, CA50_6MM: 6.3, CA50_8MM: 8, CA50_10MM: 10, CA50_12MM: 12.5, CA50_16MM: 16, CA50_20MM: 20, CA50_25MM: 25 }, kg = (f) => Object.entries(f || {}).reduce((s, [k, m]) => s + m * M.esKgBarra(kgB[k]), 0);
  const tot = (e) => kg(e.colunasTerreo.ferro) + kg((e.colunasPav1 || {}).ferro) + kg(e.vigaRespaldoTerreo.ferro) + kg((e.vigaRespaldoPav1 || {}).ferro) + kg(e.baldrames.ferro) + Object.values(e.fundacao.ferro).reduce((s, f) => s + kg(f), 0) + kg((e.lajeTerreo || {}).ferro) + kg((e.lajePav1 || {}).ferro) + kg(e.escadaFerro);
  const esc = { contorno: [P(0.3, 0.6), P(3.2, 0.6), P(3.2, 3), P(2.3, 3), P(2.3, 1.5), P(0.3, 1.5)], chegada: [P(2.3, 3), P(3.2, 3)], esp: 0.17, piso: 0.28, comp: 2.9, largura: 0.9, forma: "L", lances: [{ sobe: 7, patB: 0.9 }, { sobe: 5, patA: 0.9 }] };
  for (const { c, d } of [faz(1, "estaca"), faz(2, "estaca"), faz(2, "sapata"), mac([]), mac([esc])]) { const e = M.epParaOrcamento(M.esParaOrcamento(c.lista, c), c, { fundacao: { tipo: c.dim.fundacao[0].tipo, diam: 0.25, prof: 6, profMin: 3 } }); assert(Math.abs(tot(e) - d.kg) < 0.01 * d.kg, `${tot(e)} x ${d.kg}`); }
  const { c } = mac([esc]), e = M.epParaOrcamento(M.esParaOrcamento(c.lista, c), c, { fundacao: { tipo: "estaca", diam: 0.25, prof: 6, profMin: 3 } }); assert(e.lajeTerreo.areaMacica > 60 && e.lajeTerreo.areaPre === 0 && Math.abs(e.lajeTerreo.concretoMacica / e.lajeTerreo.areaMacica - 0.12) < 1e-3); assert(kg(e.lajeTerreo.ferro) > 50 && kg(e.escadaFerro) > 5);
});
console.log(`${ok} ok, ${falhou} falhou`);
process.exit(falhou ? 1 : 0);
