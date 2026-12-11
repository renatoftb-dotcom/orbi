// Testes do card Projeto da obra (quantidades do IFC e a matriz da reforma).
//   node projeto-obra.test.mjs
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import assert from "assert";

const raiz = dirname(fileURLToPath(import.meta.url));
const arquivo = readFileSync(join(raiz, "src", "modules", "projeto-obra.jsx"), "utf8");
const corte = arquivo.indexOf("// UI — daqui para baixo");
if (corte < 0) throw new Error("Marcador de início da UI não encontrado em projeto-obra.jsx");
const M = new Function(arquivo.slice(0, corte) + "\nreturn { poAreaPoligono, poQuantidadesDoIfc, poMatrizDasFases, poAplicarNoProjeto, poEhReforma, PO_FASES, poPartesDoTamanho, poProgramaDoIfc, poFasesIguais, poTrocarNoPortal, poIdsDoArquivo, poLeituraDoProjeto, poFaseDoNome, poOrigemDasFases, poJuntarFasesNoDesenho };")();

const testes = [];
const teste = (nome, fn) => testes.push([nome, fn]);
const P = (x, y) => ({ x, y });

teste("Quantidades de um IFC lido: paredes sem os vãos, portas, janelas, laje e ambientes", () => {
  const res = { pavimentos: [{
    paredes: [
      { a: P(0, 0), b: P(6, 0), t: 0.15, h: 2.8, ab: [{ tipo: "porta_giro", larg: 0.8, alt: 2.1 }] },
      { a: P(6, 0), b: P(6, 4), t: 0.15, h: 2.8, ab: [{ tipo: "janela_correr", larg: 1.2, alt: 1.0 }, { tipo: "vao", larg: 1, alt: 2.1 }] },
      { a: P(0, 2), b: P(3, 2), separador: true },
    ],
    areas: [{ tipo: "laje", pts: [P(0, 0), P(6, 0), P(6, 4), P(0, 4)] }, { tipo: "separador", pts: [P(0, 0), P(1, 0)] }],
    espacos: [{ nome: "Sala", pts: [P(0, 0), P(3, 0), P(3, 4), P(0, 4)] }, { nome: "Sem contorno" }],
  }] };
  const q = M.poQuantidadesDoIfc(res);
  assert.strictEqual(q.paredes, 2);
  assert.strictEqual(q.paredesM, 10);
  // 6 × 2,8 − 0,8 × 2,1 = 15,12 ; 4 × 2,8 − 1,2 − 2,1 = 7,9
  assert.strictEqual(q.paredesM2, 23.02);
  assert.strictEqual(q.portas, 1);
  assert.strictEqual(q.janelas, 1);
  assert.strictEqual(q.lajesM2, 24);
  assert.strictEqual(q.ambientes, 2);
  assert.strictEqual(q.ambientesM2, 12);
  assert.deepStrictEqual(M.poQuantidadesDoIfc(null).paredes, 0);
});

teste("Matriz da reforma: demolir vai para remover, construir para executar; o resto do projeto fica", () => {
  const fases = { demolir: { quantidades: { paredesM2: 18.5, portas: 1, janelas: 2 } }, construir: { quantidades: { paredesM2: 30, portas: 0, janelas: 0 } }, existente: { quantidades: { paredesM2: 300 } } };
  const linhas = M.poMatrizDasFases(fases);
  assert.deepStrictEqual(linhas.map((l) => [l.id, l.lado, l.valor]), [["alvenaria", "remover", 18.5], ["esquadria", "remover", 3], ["alvenaria", "executar", 30]]);
  const proj = M.poAplicarNoProjeto({ tipoObra: "nova", padrao: "Médio", existente: { piso: { remover: 40 }, alvenaria: { remover: 5, executar: 2 } } }, linhas);
  assert.strictEqual(proj.tipoObra, "reforma");
  assert.strictEqual(proj.padrao, "Médio");
  assert.deepStrictEqual(proj.existente.piso, { remover: 40 }, "linha que o IFC não mede fica como estava");
  assert.deepStrictEqual(proj.existente.alvenaria, { remover: 18.5, executar: 30 });
  assert.deepStrictEqual(proj.existente.esquadria, { remover: 3 });
  assert.deepStrictEqual(M.poMatrizDasFases({ existente: { quantidades: { paredesM2: 10 } } }), []);
  assert.ok(M.poEhReforma({ projeto: { tipoObra: "reforma" } }) && !M.poEhReforma({ projeto: {} }) && !M.poEhReforma(null));
  assert.deepStrictEqual(M.PO_FASES.map((f) => f.id), ["existente", "demolir", "construir"]);
});

teste("IFC grande vai em partes de até 9 MB; terreno exportado como ambiente não conta", () => {
  assert.deepStrictEqual(M.poPartesDoTamanho(20, 9), [[0, 9], [9, 18], [18, 20]]);
  assert.deepStrictEqual(M.poPartesDoTamanho(5, 9), [[0, 5]]);
  assert.strictEqual(M.poPartesDoTamanho(12 * 1024 * 1024).length, 2);
  const q = M.poQuantidadesDoIfc({ pavimentos: [{ paredes: [], areas: [], espacos: [{ pts: [P(0, 0), P(100, 0), P(100, 50), P(0, 50)] }, { pts: [P(0, 0), P(4, 0), P(4, 3), P(0, 3)] }] }] });
  assert.strictEqual(q.ambientes, 1);
  assert.strictEqual(q.ambientesM2, 12);
});

teste("Programa do IFC pelo cabeçalho; fases iguais são apontadas", () => {
  const cab = "ISO-10303-21;\nHEADER;\nFILE_NAME('casa.ifc','2026-12-09T14:52:40',(''),(''),'ODA SDAI 25.12','Autodesk - Revit 27.2.0.39 (PTB) - 27.2.0.39','');\nENDSEC;";
  assert.strictEqual(M.poProgramaDoIfc(cab), "Autodesk - Revit 27.2.0.39 (PTB)");
  assert.strictEqual(M.poProgramaDoIfc("nada"), "");
  const q = { paredes: 3, paredesM: 10 };
  assert.deepStrictEqual(M.poFasesIguais({ existente: { quantidades: q }, demolir: { quantidades: { ...q } }, construir: { quantidades: { paredes: 1 } } }), [["existente", "demolir"]]);
  assert.deepStrictEqual(M.poFasesIguais({ construir: { quantidades: q }, existente: { quantidades: q }, demolir: { quantidades: q } }), [["existente", "demolir", "construir"]]);
  assert.deepStrictEqual(M.poFasesIguais({ existente: { quantidades: q } }), []);
});

teste("Trocar ou tirar o IFC de uma fase acompanha no portal de cotação", () => {
  const velho = { public_id: "v1", url: "u1", bytes: 1 }, novo = { public_id: "n1", url: "u2", bytes: 2, partes: [{ url: "a" }, { url: "b" }], nomeZip: "x.zip" };
  const pub = { arquivos: [{ id: "pdf", public_id: "p", tipo: "pdf" }, { id: "v1", public_id: "v1", tipo: "ifc", nome: "Projeto IFC — Existente" }] };
  const t1 = M.poTrocarNoPortal(pub, velho, novo, "Existente");
  assert.deepStrictEqual(t1.arquivos.map((a) => a.public_id), ["p", "n1"]);
  assert.strictEqual(t1.arquivos[1].partes.length, 2);
  assert.strictEqual(t1.arquivos[1].nome, "Projeto IFC — Existente");
  assert.deepStrictEqual(M.poTrocarNoPortal(pub, velho, null).arquivos.map((a) => a.public_id), ["p"]);
  assert.strictEqual(M.poTrocarNoPortal(pub, { public_id: "outro" }, novo, "X"), pub);
  assert.strictEqual(M.poTrocarNoPortal(null, velho, novo, "X"), null);
});

teste("Substituir: as partes do arquivo antigo são as que saem do armazenamento", () => {
  assert.deepStrictEqual(M.poIdsDoArquivo({ public_id: "a", partes: [{ public_id: "a" }, { public_id: "b" }] }), ["a", "b"]);
  assert.deepStrictEqual(M.poIdsDoArquivo({ public_id: "x" }), ["x"]);
  assert.deepStrictEqual(M.poIdsDoArquivo(null), []);
});

teste("Fases do Revit: muro, portão, piso com contrapiso, forro, revestimento, banheiro, tipologia e cômodos", () => {
  const dem = { paredesM2: 39, murosM2: 39, drywallM2: 0, portas: 1, janelas: 0, portoes: 2, pisosM2: 12, forroM2: 0, revestimentoM2: 20, banheiros: 1 };
  const con = { paredesM2: 21.5, murosM2: 18, portas: 4, janelas: 0, portoes: 3, pisosM2: 57, forroM2: 8, revestimentoM2: 38, banheiros: 2, pavimentos: 1, tipologia: "Térrea", comodos: { wc: 2, areaLazer: 1 } };
  const L = M.poMatrizDasFases({ demolir: { quantidades: dem }, construir: { quantidades: con } });
  const v = (id, lado) => (L.find((l) => l.id === id && l.lado === lado) || {}).valor;
  assert.deepStrictEqual([v("alvenaria", "remover"), v("esquadria", "remover"), v("contrapiso", "remover"), v("piso", "remover"), v("revestimento", "remover"), v("banheiro", "remover")], [39, 3, 12, 12, 20, 1]);
  assert.deepStrictEqual([v("alvenaria", "executar"), v("esquadria", "executar"), v("contrapiso", "executar"), v("piso", "executar"), v("forro", "executar"), v("revestimento", "executar"), v("banheiro", "executar")], [21.5, 7, 57, 57, 8, 38, 2]);
  assert.ok(!L.some((l) => l.id === "drywall" || (l.id === "forro" && l.lado === "remover")), "zero não vira linha");
  const leitura = M.poLeituraDoProjeto({ existente: { quantidades: { pavimentos: 1, tipologia: "Térrea" } }, construir: { quantidades: con } });
  assert.deepStrictEqual(leitura, { tipologia: "Térrea", comodos: { wc: 2, areaLazer: 1 } });
  const p = M.poAplicarNoProjeto({ tipologia: "Sobrado", ambientes: { cozinha: 1 } }, L, leitura);
  assert.deepStrictEqual([p.tipoObra, p.tipologia, p.ambientes, p.existente.piso], ["reforma", "Térrea", { wc: 2, areaLazer: 1 }, { remover: 12, executar: 57 }]);
  assert.deepStrictEqual(M.poLeituraDoProjeto({}), { tipologia: "", comodos: null });
  // existente lido antes (sem tipologia, com os níveis do Revit contados como pavimentos) não manda
  assert.strictEqual(M.poLeituraDoProjeto({ existente: { quantidades: { pavimentos: 2 } }, construir: { quantidades: con } }).tipologia, "Térrea");
  assert.deepStrictEqual(["TIAGO - FASE EXISTENTE.ifc", "casa DEMOLIR.ifc", "Ampliação (Pós).ifc", "TIAGO - FASE REFORMA.ifc"].map(M.poFaseDoNome), ["existente", "demolir", "construir", ""]);
});

teste("Fases do Revit: Demolir tirado do Existente (Fase demolida); Construir conta só o criado depois", () => {
  const z = { paredes: 0, paredesM: 0, paredesM2: 0, drywallM2: 0, murosM2: 0, portas: 0, janelas: 0, portoes: 0, pisosM2: 0, forroM2: 0, revestimentoM2: 0 };
  const existente = { quantidades: { paredes: 66, paredesM2: 702.91, fasesRevit: { criadas: { EXISTENTE: 162, "ESTUDO PRELIMINAR": 2 }, demolidas: { "ESTUDO PRELIMINAR": 14 },
    demolidos: { ...z, paredes: 14, paredesM2: 55.43 }, porFaseCriada: {} } } };
  const construir = { quantidades: { paredes: 70, paredesM2: 760, banheiros: 1, fasesRevit: { criadas: { EXISTENTE: 150, "ESTUDO PRELIMINAR": 9 }, demolidas: {},
    demolidos: z, porFaseCriada: { EXISTENTE: { ...z, paredes: 60, paredesM2: 650 }, "ESTUDO PRELIMINAR": { ...z, paredes: 6, paredesM2: 21.5, portoes: 3 } } } } };
  const o = M.poOrigemDasFases({ existente, construir });
  assert.strictEqual(o.dem.paredesM2, 55.43); assert.ok(/Fase demolida: ESTUDO PRELIMINAR/.test(o.demDe));
  assert.strictEqual(o.con.paredesM2, 21.5); assert.strictEqual(o.con.portoes, 3); assert.ok(/ESTUDO PRELIMINAR/.test(o.conDe));
  const L = M.poMatrizDasFases({ existente, construir });
  const v = (id, lado) => (L.find((l) => l.id === id && l.lado === lado) || {}).valor;
  assert.deepStrictEqual([v("alvenaria", "remover"), v("alvenaria", "executar"), v("esquadria", "executar"), v("banheiro", "executar")], [55.43, 21.5, 3, 1]);
  // arquivo de Demolir com conteúdo vence; vazio não
  assert.strictEqual(M.poOrigemDasFases({ existente, demolir: { quantidades: { ...z, paredes: 2, paredesM2: 10 } } }).dem.paredesM2, 10);
  assert.strictEqual(M.poOrigemDasFases({ existente, demolir: { quantidades: z } }).dem.paredesM2, 55.43);
});

teste("Desenho da reforma: o Construir leva as paredes a demolir do Existente, sem repetir as que já estão", () => {
  const W = (ax, ay, bx, by, x = {}) => ({ a: { x: ax, y: ay }, b: { x: bx, y: by }, t: 0.15, h: 2.8, ...x });
  const construir = { pavimentos: [{ id: "t", nivel: 0, paredes: [W(0, 0, 5, 0, { fase: "existente" }), W(5, 0, 5, 4, { fase: "nova" })], areas: [] }] };
  const existente = { pavimentos: [{ id: "t", nivel: 0.02, paredes: [W(5, 0, 0, 0, { fase: "existente", demolir: true }), W(0, 0, 0, 4, { fase: "existente", demolir: true }), W(2, 2, 3, 2, { fase: "existente" })], areas: [] }] };
  const r = M.poJuntarFasesNoDesenho(construir, existente, (w) => !!w.demolir);
  assert.strictEqual(r.juntadas, 1); // a de (5,0)-(0,0) já existe (mesmo eixo, ao contrário)
  assert.strictEqual(r.pavimentos[0].paredes.length, 3);
  assert.strictEqual(construir.pavimentos[0].paredes.length, 2); // não mexe no original
  assert.strictEqual(M.poJuntarFasesNoDesenho(construir, { pavimentos: [] }, () => true), construir);
  // Construir exportado com "Mostrar novo" (só o novo): o existente que fica e o demolido vêm do Existente; os ambientes do Construir entram
  const soNovo = { pavimentos: [{ id: "t", nivel: 0, paredes: [W(5, 0, 5, 4, { fase: "nova" })], areas: [], espacos: [{ nome: "Quarto", ponto: { x: 1, y: 1 } }] }] };
  const ex2 = { pavimentos: [{ id: "t", nivel: 0, paredes: [W(0, 0, 5, 0, { fase: "existente" }), W(0, 0, 0, 4, { fase: "existente", demolir: true })], areas: [], espacos: [] }] };
  const r2 = M.poJuntarFasesNoDesenho(ex2, soNovo, () => true);
  assert.deepStrictEqual(r2.pavimentos[0].paredes.map((w) => (w.fase || "") + (w.demolir ? "+dem" : "")), ["existente", "existente+dem", "nova"]);
  assert.deepStrictEqual(r2.pavimentos[0].espacos.map((e) => e.nome), ["Quarto"]);
  const r3 = M.poJuntarFasesNoDesenho(soNovo, ex2, () => true);
  assert.strictEqual(r3.pavimentos[0].paredes.length, 3);
  // a mesma parede como "nova" no Construir e existente no Existente: fica a existente, com a porta nova
  const c4 = { pavimentos: [{ id: "t", nivel: 0, paredes: [W(0, 0, 4, 0, { fase: "nova", ab: [{ id: "pn", tipo: "porta_giro", x: 1, larg: 0.8, fase: "nova" }] })], areas: [], espacos: [] }] };
  const e4 = { pavimentos: [{ id: "t", nivel: 0, paredes: [W(4, 0, 0, 0, { fase: "existente", ab: [{ id: "je", tipo: "janela_correr", x: 1, larg: 1, fase: "existente" }] })], areas: [], espacos: [] }] };
  for (const [b, o] of [[c4, e4], [e4, c4]]) {
    const r4 = M.poJuntarFasesNoDesenho(b, o, () => true), w4 = r4.pavimentos[0].paredes;
    assert.strictEqual(w4.length, 1); assert.strictEqual(w4[0].fase, "existente"); assert.strictEqual(r4.mesmas, 1);
    // a parede existente vai de (4,0) a (0,0): a porta nova (a 1 m de x=0) fica a 3 m da ponta dela
    assert.deepStrictEqual(w4[0].ab.map((o) => o.id + "@" + o.x).sort(), ["je@1", "pn@3"]);
  }
});

let falhas = 0;
for (const [nome, fn] of testes) {
  try { fn(); console.log("  ✓ " + nome); } catch (e) { falhas++; console.log("  ✗ " + nome + "\n    " + (e.stack || e.message).split("\n").slice(0, 3).join("\n    ")); }
}
console.log(`\n${testes.length - falhas}/${testes.length} passaram`);
if (falhas) process.exit(1);
