// Testes dos quadros da NBR 12721 (src/modules/quadros-nbr.jsx), com o
// Residencial Salaro como gabarito (7 unidades, 318,21 m² de área comum).
//   node quadros-nbr.test.mjs
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import assert from "assert";

const raiz = dirname(fileURLToPath(import.meta.url));
const pedaco = (arq, ini, fim) => { const s = readFileSync(join(raiz, "src", "modules", arq), "utf8"); return s.slice(s.indexOf(ini), s.indexOf(fim)); };
const F = new Function(
  pedaco("documentacao-modelos.jsx", "// ── Modelos da documentação: parte pura", "// ── Modelos da documentação: fim da parte pura")
  + pedaco("ficha-condominio.jsx", "// ── Ficha: parte pura", "// ── Ficha: fim da parte pura")
  + pedaco("quadros-nbr.jsx", "// ── Quadros NBR: parte pura", "// ── Quadros NBR: fim da parte pura")
  + "\nreturn { nbrCalcular, nbrRatear, nbrDistribuir, nbrDadosDoMontado, nbrFolhas, nbrCabecalhoGrade, nbrN, nbrMes, fcMontar, fcLer };")();

const testes = []; let falhas = 0;
const teste = (n, fn) => testes.push([n, fn]);
const areas = [71.73, 71.73, 71.73, 76.49, 71.73, 71.73, 73.38];
const salaro = () => ({
  modeloId: "incorporacao", unidades: areas.map((a, i) => ({ nome: `Residência ${i + 1}`, cob: a, desc: 0, qtd: 1 })),
  pavimentos: [{ nome: "Térreo", cob: 256.85 }, { nome: "Superior", cob: 251.67 }], numPavimentos: 2,
  comum: { total: 318.21, cob: 0, desc: 318.21 }, terreno: 579.2, areaAprovada: 508.52,
  cub: { valor: 2123.23, sindicato: "Sinduscon-SP", mes: "ago/26" }, custos: {},
  emp: { nome: "Residencial Salaro", endereco: "Avenida Amador Bueno, nº 1.100", cidadeUf: "Ourinhos/SP", alvara: "47184", alvaraData: "28/01/2026", padrao: "Baixo", projetoPadrao: "R1-B", vagasTotal: 7, vagasComum: 7 },
  incorporador: { nome: "Incorporadora Exemplo Ltda", doc: "00.000.000/0001-00" }, rt: { nome: "Arquiteto Exemplo", registro: "A00000-0", rrt: "123" },
  assinatura: { cidade: "Ourinhos", data: "09/09/2026" },
});

teste("Quadro I: térreo e superior, área comum no térreo, totais", () => {
  const c = F.nbrCalcular(salaro());
  assert.deepStrictEqual(c.q1.map((r) => [r.nome, r.c2, r.c13, r.c14, r.c17, r.c18]), [["Térreo", 256.85, 318.21, 15.91, 575.06, 272.76], ["Superior", 251.67, 0, 0, 251.67, 251.67]]);
  assert.deepStrictEqual([c.T1.c2, c.T1.c17, c.T1.c18], [508.52, 826.73, 524.43]);
});

teste("Quadro II igual ao registrado: coeficientes somam 1,00000 com a sobra na unidade de maior coeficiente", () => {
  const c = F.nbrCalcular(salaro());
  const co = c.q2.map((r) => r.c31);
  assert.deepStrictEqual(co, [0.14106, 0.14106, 0.14106, 0.15040, 0.14106, 0.14106, 0.14430]);   // como no pacote registrado (a planilha dava 1,00002)
  assert.deepStrictEqual([c.q2[3].c35, c.q2[3].c37, c.q2[6].c35, c.q2[6].c37, c.q2[0].c38], [47.86, 124.35, 45.92, 119.30, 73.97]);
  assert.strictEqual(c.T2.c31, 1);
  assert.strictEqual(c.q2[0].c35, 44.89); assert.strictEqual(c.q2[0].c37, 116.62);
  assert.strictEqual(c.T2.c33, 318.21); assert.strictEqual(c.T2.c34, 15.91); assert.strictEqual(c.T2.c37, 826.73); assert.strictEqual(c.T2.c38, 524.43);
  // a diferença de 4,14 m² do Salaro (térreo + comum = 575,06 contra 579,20 do terreno) aparece como aviso
  assert.deepStrictEqual(c.conf.filter((x) => !x.ok).map((x) => x.texto), ["Térreo + área comum dá 575,06 m², e o terreno tem 579,20 m² (confira se todo o terreno foi distribuído)."]);
  assert.deepStrictEqual(c.faltas, []);
});

teste("Quadro III e IV A: custo básico pela área impressa, custo por unidade fecha no centavo, sem sub-rogação as colunas 43 a 49 ficam vazias", () => {
  const d0 = salaro(); d0.custos = { ...(d0.custos || {}), projArquitetonico: 0, projEstrutural: 0, emolumentos: 0 };
  const c = F.nbrCalcular(d0);
  assert.strictEqual(c.q3.basico, 1113486.57);                 // 524,4305 × 2.123,23, como a planilha registrada
  assert.deepStrictEqual([c.q3.p41, c.q3.p42, c.q3.p44, c.q3.p45], [61.51, 38.49, 96.97, 3.03]);
  assert.strictEqual(c.q3.global, 1113486.57); assert.strictEqual(c.q3.unitario, 2123.23);
  // com projetos e emolumentos do Salaro registrado: custo global 1.118.736,57 e a Residência 4 com 168.257,98
  // sem valor na ficha: arquitetônico 1%, estrutural 0,5% e impostos 1% do custo da obra (1º subtotal)
  const cp = F.nbrCalcular(salaro());
  assert.deepStrictEqual([cp.q3.proj.arquitetonico, cp.q3.proj.estrutural, cp.q3.emolumentos], [11134.87, 5567.43, 11134.87]);
  assert.strictEqual(cp.q3.subtotal2, Math.round((1113486.57 + 11134.87 + 5567.43 + 11134.87) * 100) / 100);
  const d2 = salaro(); d2.custos = { projArquitetonico: 1500, projEstrutural: 1500, emolumentos: 2250 };
  const c2 = F.nbrCalcular(d2);
  assert.strictEqual(c2.q3.global, 1118736.57); assert.strictEqual(c2.q4[3].c41, 168257.98); assert.strictEqual(c2.q4[6].c41, 161433.69);
  assert.ok(Math.abs(Math.round(c.q4.reduce((s, r) => s + r.c41, 0) * 100) / 100 - c.q3.global) < 0.1);
  assert.strictEqual(c.temSub, false); assert.strictEqual(c.q4[0].c43, undefined);
  assert.deepStrictEqual([c.T4.c50, c.T4.c51, c.T4.c52], [7, 0, 7]);
});

teste("sub-rogação: unidade dada em pagamento não suporta custo; rerrateio fecha", () => {
  const d = salaro(); d.unidades[6].sub = 1;
  const c = F.nbrCalcular(d);
  assert.strictEqual(c.temSub, true);
  assert.strictEqual(c.q4[6].c44, 0); assert.strictEqual(c.q4[6].c48, c.q2[6].c37);
  assert.strictEqual(c.T4.c44, 1); assert.strictEqual(c.T4.c46, c.q3.global);
  assert.strictEqual(c.T4.c52, 6);
});

teste("descoberta privativa e falta de dados", () => {
  const d = salaro(); d.unidades[0].desc = 10; d.pavimentos = [];
  const c = F.nbrCalcular(d);
  assert.strictEqual(c.q1.length, 1); assert.strictEqual(c.q1[0].nome, "Térreo e superior");
  assert.strictEqual(c.q2[0].c22, 0.5); assert.strictEqual(c.T2.c22, c.T1.c4);
  const v = F.nbrCalcular({ modeloId: "incorporacao", unidades: [{ nome: "A", cob: 0 }], emp: {}, incorporador: {}, rt: {}, assinatura: {} });
  assert.ok(v.faltas.some((x) => /CUB/.test(x)) && v.faltas.some((x) => /coluna 20/.test(x)) && v.faltas.some((x) => /RRT/.test(x)));
  const inst = F.nbrCalcular({ ...salaro(), modeloId: "instituicao", cub: {} });
  assert.ok(inst.faltas.some((x) => /CUB/.test(x)));                               // instituição também leva o custo (emolumentos em SP)
});

teste("folhas: tabelas continuam na folha seguinte; instituição com áreas e custo global", () => {
  const c = F.nbrCalcular(salaro());
  assert.deepStrictEqual(F.nbrFolhas(c, undefined, "incorporacao").map((f) => f.q), ["ip", "q1", "q2", "q3", "q4a", "q4b", "q5", "q6", "q7", "q8"]);
  assert.deepStrictEqual(F.nbrFolhas(c, undefined, "instituicao").map((f) => f.q), ["ip", "q1", "q2", "q3", "q4a", "q4b", "q5"]);
  const d = salaro(); d.unidades = Array.from({ length: 40 }, (_, i) => ({ nome: `Casa ${i + 1}`, cob: 50 + (i % 3), qtd: 1 })); d.pavimentos = [];
  const fs = F.nbrFolhas(F.nbrCalcular(d), undefined, "incorporacao");
  assert.strictEqual(fs.length, 16);
  assert.deepStrictEqual(fs.filter((f) => f.q === "q2").map((f) => [f.folha, f.parte, f.de, f.linhas]), [[3, 1, 3, [0, 18]], [4, 2, 3, [18, 36]], [5, 3, 3, [36, 40]]]);
  assert.ok(fs.every((f, i) => f.folha === i + 1 && f.total === 16));
});

teste("rateio exato, números e mês em pt-BR, cabeçalho agrupado", () => {
  assert.deepStrictEqual(F.nbrRatear(100, [1, 1, 1], [1, 1, 1], 2), [33.34, 33.33, 33.33]);
  assert.strictEqual(F.nbrRatear(100, [1, 1, 1], [1, 1, 1], 2).reduce((s, x) => s + x, 0).toFixed(2), "100.00");
  assert.strictEqual(F.nbrN(1113485.51), "1.113.485,51"); assert.strictEqual(F.nbrN(0.14106, 5), "0,14106");
  assert.strictEqual(F.nbrMes("2026-08-01"), "ago/26"); assert.strictEqual(F.nbrMes("08/2026"), "ago/26");
  const g = F.nbrCabecalhoGrade([{ rotulo: "Un", niveis: [null] }, { rotulo: "Cob", niveis: ["PRIV", null] }, { rotulo: "Real", niveis: ["PRIV", "Desc"] }, { rotulo: "Eq", niveis: ["PRIV", "Desc"] }], 2);
  assert.deepStrictEqual(g.map((l) => l.map((c) => [c.i, c.j, c.label || "rot", c.rowSpan])), [[[0, 0, "rot", 3], [1, 3, "PRIV", 1]], [[1, 1, "rot", 2], [2, 3, "Desc", 1]], [[2, 2, "rot", 1], [3, 3, "rot", 1]]]);
});

teste("a ficha usa as mesmas contas (coeficiente, área total, custo)", () => {
  const conj = { area_terreno: { valor: 579.2 }, area_comum_real: { valor: 318.21 }, cub_valor: { valor: 2123.23 }, area_coberta_terreo: { valor: 256.85 }, area_coberta_superior: { valor: 251.67 } };
  const sug = { conj, unidades: areas.map((a, i) => ({ chave: `residencia ${i + 1}`, campos: { unidade_designacao: { valor: `Residência ${i + 1}` }, unidade_area_coberta_padrao: { valor: a } } })) };
  const m = F.fcMontar({ ficha: {}, sugestoes: sug, modeloId: "incorporacao" });
  assert.strictEqual(m.unidades[3].campos.unidade_coeficiente.valor, 0.15040);
  assert.strictEqual(m.unidades[0].campos.unidade_area_total.valor, 116.62);
  assert.strictEqual(m.conj.area_equivalente_global.valor, 524.43);
  // sem projetos e impostos na ficha: 1% + 0,5% + 1% do custo da obra
  assert.strictEqual(m.conj.custo_global.valor, 1141323.74);
  assert.strictEqual(m.conj.total_folhas_nbr.valor, 10);
  assert.ok(Math.abs(m.unidades.reduce((s, u) => s + u.campos.unidade_custo.valor, 0) - 1141323.74) < 0.1);
});

for (const [nome, fn] of testes) {
  try { await fn(); console.log("  ok   " + nome); }
  catch (e) { falhas++; console.log("  FALHOU " + nome + "\n         " + e.message); }
}
console.log(`\n${testes.length - falhas}/${testes.length} passaram`);
process.exit(falhas ? 1 : 0);
