// Testes dos serviços diversos com "um valor só" e divididos em etapas de
// pagamento (shared-textos.jsx e orcamento-teste.jsx).
//   node diversos-etapas.test.mjs
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import assert from "assert";

const raiz = dirname(fileURLToPath(import.meta.url));
const ler = (a) => readFileSync(join(raiz, "src", "modules", a), "utf8");
// tira uma função do arquivo pelas chaves
function funcao(src, nome) {
  const i = src.indexOf(`function ${nome}(`);
  if (i < 0) throw new Error("não achei " + nome);
  let j = src.indexOf("{", src.indexOf(")", i)), n = 0;
  for (let k = j; k < src.length; k++) { if (src[k] === "{") n++; else if (src[k] === "}") { n--; if (!n) return src.slice(i, k + 1); } }
}
const st = ler("shared-textos.jsx"), ot = ler("orcamento-teste.jsx");
const codigo = ["txtDiversosDe", "txtLista", "txtDiversosParaValores", "txtEtapasDoDiverso"].map((n) => funcao(st, n))
  .concat(["orcHojeLocal", "orcSomarMeses", "orcParcelasDasEtapas", "orcQuandoDaEtapa"].map((n) => funcao(ot, n))).join("\n");
const F = new Function(codigo + "\nreturn { txtDiversosParaValores, txtEtapasDoDiverso, orcParcelasDasEtapas, orcQuandoDaEtapa };")();

const testes = []; let falhas = 0;
const teste = (n, fn) => testes.push([n, fn]);
const etapas = [{ nome: "Entrada", pct: 20 }, { nome: "Conclusão da documentação", pct: 40 }, { nome: "Conclusão do serviço", pct: 40 }];

teste("um valor só: uma linha com o total, levando a divisão em etapas", () => {
  const l = F.txtDiversosParaValores([{ id: "instituicao", nome: "Instituição de Condomínio", valor: 7500, valorUnico: true, etapasPgto: etapas },
    { id: "regularizacao", nome: "Regularização de Imóvel", valor: 0, valorUnico: true }]);
  assert.strictEqual(l.length, 1);
  assert.deepStrictEqual([l[0].id, l[0].nome, l[0].valor], ["conjunto", "Instituição de Condomínio e Regularização de Imóvel", 7500]);
  assert.strictEqual(l[0].etapasPgto.length, 3);
  const sem = F.txtDiversosParaValores([{ id: "a", nome: "A", valor: 100 }, { id: "b", nome: "B", valor: 50 }]);
  assert.deepStrictEqual(sem.map((x) => x.valor), [100, 50]);
});

teste("etapas do diverso: valores pelo percentual, centavos na última", () => {
  assert.deepStrictEqual(F.txtEtapasDoDiverso({ valor: 7500, etapasPgto: etapas }).map((p) => p.valor), [1500, 3000, 3000]);
  assert.deepStrictEqual(F.txtEtapasDoDiverso({ valor: 1000, etapasPgto: [{ nome: "A", pct: 33.33 }, { nome: "B", pct: 33.33 }, { nome: "C", pct: 33.34 }] }).map((p) => p.valor), [333.3, 333.3, 333.4]);
  assert.deepStrictEqual(F.txtEtapasDoDiverso({ valor: 100 }), []);
});

teste("ganho: parcelas por etapa somam o total fechado", () => {
  const ps = F.orcParcelasDasEtapas(etapas, 7500, "2026-12-05");
  // etapas sem data de vencimento: vencem na assinatura / na conclusão
  assert.deepStrictEqual(ps.map((p) => [p.nome, p.valor, p.data, p.naConclusao]), [["Entrada", 1500, "", true], ["Conclusão da documentação", 3000, "", true], ["Conclusão do serviço", 3000, "", true]]);
  assert.deepStrictEqual(ps.map((p) => F.orcQuandoDaEtapa(p.nome)), ["na assinatura do contrato", "na conclusão da documentação", "na conclusão do serviço"]);
  const q = F.orcParcelasDasEtapas(etapas, 7333.33, "2026-12-05");
  assert.strictEqual(Math.round(q.reduce((s, p) => s + p.valor, 0) * 100) / 100, 7333.33);
});

for (const [n, fn] of testes) { try { await fn(); console.log("  ok   " + n); } catch (e) { falhas++; console.log("  FALHOU " + n + "\n         " + e.message); } }
console.log(`\n${testes.length - falhas}/${testes.length} passaram`);
process.exit(falhas ? 1 : 0);
