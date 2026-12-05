// Testes do "Revisar fechamento" (src/modules/revisar-fechamento.jsx) e do
// contrato com o serviço incluído e as parcelas por etapa.
//   node revisar-fechamento.test.mjs
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import assert from "assert";

const raiz = dirname(fileURLToPath(import.meta.url));
const ler = (a) => readFileSync(join(raiz, "src", "modules", a), "utf8");
const pedaco = (s, ini, fim) => s.slice(s.indexOf(ini), s.indexOf(fim));
const rf = pedaco(ler("revisar-fechamento.jsx"), "// ── Revisar fechamento: parte pura", "// ── Revisar fechamento: fim da parte pura");
// cpServicos simplificado para o teste (o de verdade está no contrato-projeto.jsx)
const cpServicos = (orc) => {
  const f = (orc && orc.fechamento) || {};
  const l = [];
  if ((Number(f.valorMarcFechado) || 0) > 0) l.push({ descricao: "Instituição de Condomínio", valor: Number(f.valorMarcFechado), tipo: "marc" });
  (f.servicosAdicionais || []).forEach((x) => l.push({ descricao: x.descricao, valor: Number(x.valor), tipo: "extra", id: x.id }));
  return l;
};
const F = new Function("cpServicos", rf + "\nreturn { rfEstadoInicial, rfRecalcular, rfPreset, rfConferir, rfAplicar, rfRecebida };")(cpServicos);

const testes = []; let falhas = 0;
const teste = (n, fn) => testes.push([n, fn]);
const orc = { id: "ORC-0096", status: "ganho", fechamento: { inclArq: false, inclEng: false, valorArqFechado: 0, valorEngFechado: 0, valorMarcFechado: 5000, valorTotalFechado: 5000, descontoRs: 2500,
  condicao: { tipo: "antecipado", label: "Antecipado", parcelas: [{ numero: 1, nome: "1ª Parcela", valor: 5000, data: "2026-12-07" }] } },
  contrato: { numero: "CTR-0096", geradoEm: "2026-12-04T14:19:18Z" } };

teste("estado inicial: o que está fechado", () => {
  const e = F.rfEstadoInicial(orc, []);
  assert.deepStrictEqual(e.linhas.map((l) => [l.origem, l.descricao, l.valor]), [["marc", "Instituição de Condomínio", 5000]]);
  assert.deepStrictEqual(e.parcelas.map((p) => [p.nome, p.pct, p.valor, p.travada]), [["1ª Parcela", 100, 5000, false]]);
  assert.strictEqual(e.tipo, "avista");
});

teste("caso real: + serviço, total 7.500, 20% / 40% / 40% por etapas", () => {
  let e = F.rfEstadoInicial(orc, []);
  e = { ...e, linhas: [...e.linhas, { chave: "x", origem: "extra", descricao: "Serviço novo", valor: 2500 }] };
  const t = F.rfConferir(e).total;
  assert.strictEqual(t, 7500);
  e = { ...e, tipo: "etapas", parcelas: F.rfPreset("etapas", t, e.parcelas, "2026-12-05") };
  assert.deepStrictEqual(e.parcelas.map((p) => [p.nome, p.pct, p.valor, p.naConclusao, p.data]),
    [["Entrada", 20, 1500, false, "2026-12-08"], ["Conclusão da documentação", 40, 3000, true, ""], ["Conclusão do serviço", 40, 3000, true, ""]]);
  assert.deepStrictEqual(F.rfConferir(e).erros, []);
  const novo = F.rfAplicar(orc, e, { agora: "2026-12-05T20:00:00Z", motivo: "pedido do cliente" });
  const f = novo.fechamento;
  assert.deepStrictEqual([f.valorTotalFechado, f.valorMarcFechado, f.descontoRs, f.revisao, f.motivoRevisao], [7500, 5000, 0, 1, "pedido do cliente"]);
  assert.deepStrictEqual(f.servicosAdicionais.map((x) => [x.descricao, x.valor]), [["Serviço novo", 2500]]);
  assert.deepStrictEqual(f.condicao.parcelas.map((p) => [p.numero, p.nome, p.valor, p.data, p.quando || ""]),
    [[1, "Entrada", 1500, "2026-12-08", ""], [2, "Conclusão da documentação", 3000, "", "na conclusão da documentação"], [3, "Conclusão do serviço", 3000, "", "na conclusão do serviço"]]);
  assert.deepStrictEqual([f.condicao.tipo, f.condicao.label], ["etapas", "Por etapas"]);
  assert.strictEqual(novo.status, "ganho");
  assert.strictEqual(novo.fechamentosAnteriores.length, 1);
  assert.strictEqual(novo.fechamentosAnteriores[0].valorTotalFechado, 5000);
  assert.strictEqual(novo.contrato.desatualizado, true);
});

teste("percentuais: centavos fecham na última; soma errada avisa", () => {
  const ps = F.rfRecalcular([{ chave: "a", pct: 33.33 }, { chave: "b", pct: 33.33 }, { chave: "c", pct: 33.34 }], 1000);
  assert.deepStrictEqual(ps.map((p) => p.valor), [333.3, 333.3, 333.4]);
  const e = { linhas: [{ descricao: "S", valor: 1000 }], tipo: "etapas", parcelas: F.rfRecalcular([{ chave: "a", nome: "A", pct: 50, data: "2026-12-10" }, { chave: "b", nome: "B", pct: 30, naConclusao: true }], 1000) };
  assert.ok(F.rfConferir(e).erros.some((x) => /100%/.test(x)));
  const sem = { ...e, parcelas: F.rfRecalcular([{ chave: "a", nome: "A", pct: 100, data: "" }], 1000) };
  assert.ok(F.rfConferir(sem).erros.some((x) => /data/.test(x)));
});

teste("parcela já recebida fica e mantém o número", () => {
  const o = { ...orc, fechamento: { ...orc.fechamento, condicao: { tipo: "parcelado", parcelas: [{ numero: 1, nome: "Entrada", valor: 2000, data: "2026-12-01" }, { numero: 2, nome: "Final", valor: 3000, data: "2027-01-01" }] } } };
  const lanc = [{ origem: { tipo: "projeto", parte: "recebido", orcId: "ORC-0096", parcela: 1 } }];
  let e = F.rfEstadoInicial(o, lanc);
  assert.deepStrictEqual(e.parcelas.map((p) => p.travada), [true, false]);
  e = { ...e, linhas: [...e.linhas, { chave: "x", origem: "extra", descricao: "Serviço novo", valor: 2500 }] };
  const t = F.rfConferir(e).total;
  e = { ...e, tipo: "etapas", parcelas: F.rfPreset("etapas", t, e.parcelas, "2026-12-05") };
  assert.strictEqual(e.parcelas[0].travada, true);
  assert.strictEqual(e.parcelas[0].valor, 2000);
  assert.strictEqual(Math.round(e.parcelas.reduce((s, p) => s + p.valor, 0) * 100) / 100, 7500);
  assert.deepStrictEqual(F.rfConferir(e).erros, []);
  const novo = F.rfAplicar(o, e, { agora: "2026-12-05T20:00:00Z" });
  assert.deepStrictEqual(novo.fechamento.condicao.parcelas.map((p) => [p.numero, !!p.recebida]), [[1, true], [2, false], [3, false], [4, false]]);
});

for (const [n, fn] of testes) { try { await fn(); console.log("  ok   " + n); } catch (e) { falhas++; console.log("  FALHOU " + n + "\n         " + e.message); } }
console.log(`\n${testes.length - falhas}/${testes.length} passaram`);
process.exit(falhas ? 1 : 0);
