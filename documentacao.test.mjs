// Testes da documentação do serviço: as regras do servidor
// (../vicke-backend/documentacao.js) e a parte pura da tela
// (src/modules/documentacao-servico.jsx).
//   node documentacao.test.mjs
import { readFileSync, existsSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { createRequire } from "module";
import assert from "assert";

const raiz = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(raiz, "src", "modules", "documentacao-servico.jsx"), "utf8");
const a = src.indexOf("// ── Documentação: parte pura"), b = src.indexOf("// ── Documentação: fim da parte pura");
const F = new Function(src.slice(a, b) + "\nreturn { dcNormalizar, dcNomesEmSerie, dcProgresso };")();
const caminho = join(raiz, "..", "vicke-backend", "documentacao.js");
const S = existsSync(caminho) ? createRequire(import.meta.url)(caminho) : null;

const testes = [];
let falhas = 0;
const teste = (nome, fn) => testes.push([nome, fn]);

teste("itens em série: Galpão × 4 e continuação da numeração", () => {
  assert.deepStrictEqual(F.dcNomesEmSerie("Galpão", 4, []), ["Galpão 1", "Galpão 2", "Galpão 3", "Galpão 4"]);
  assert.deepStrictEqual(F.dcNomesEmSerie("Galpão", 2, ["Galpão 1", "Galpão 2"]), ["Galpão 3", "Galpão 4"]);
  assert.deepStrictEqual(F.dcNomesEmSerie("Área comum", 1, []), ["Área comum"]);
  assert.deepStrictEqual(F.dcNomesEmSerie("Galpão", 1, ["Galpão 1"]), ["Galpão 2"]);
  assert.deepStrictEqual(F.dcNomesEmSerie("  ", 3, []), []);
});

teste("documentos gerais sempre existem; progresso conta concluídos e arquivos", () => {
  const d = F.dcNormalizar(null);
  assert.deepStrictEqual(d.itens.map((i) => i.id), ["geral"]);
  const p = F.dcProgresso({ itens: [{ id: "g1", nome: "G1", entradas: [{ id: "e1", feito: true, arquivos: [{ id: "a" }, { id: "b" }] }, { id: "e2", arquivos: [] }] }] });
  assert.deepStrictEqual(p, { total: 2, feitos: 1, arquivos: 2 });
});

const ctxE = { perfil: "escritorio", usuarioId: "u1", nome: "Escritório", arquivoDaEmpresa: (u) => u.includes("/vicke/emp1/"), agora: "2026-12-04T10:00:00Z" };
const ctxC = { ...ctxE, perfil: "cliente", usuarioId: "c9", nome: "Cliente" };
const arq = { url: "https://res.cloudinary.com/x/raw/authenticated/v1/vicke/emp1/comprovantes/abc", public_id: "vicke/emp1/comprovantes/abc", nome: "projeto.pdf" };

teste("servidor: escritório monta o checklist (itens em série, documento em todos, copiar de outro item)", () => {
  if (!S) return;
  let r = S.aplicarNaDocumentacao(null, { acao: "addItens", nomes: ["Galpão 1", "Galpão 2"] }, ctxE);
  const ids = r.doc.itens.filter((i) => i.id !== "geral").map((i) => i.id);
  r = S.aplicarNaDocumentacao(r.doc, { acao: "addEntrada", itemId: ids[0], itemIds: ids, nome: "Projeto aprovado", quem: "escritorio" }, ctxE);
  assert.deepStrictEqual(r.doc.itens.slice(1).map((i) => i.entradas.map((e) => e.nome)), [["Projeto aprovado"], ["Projeto aprovado"]]);
  r = S.aplicarNaDocumentacao(r.doc, { acao: "addItens", nomes: ["Galpão 3"], copiarDe: ids[0] }, ctxE);
  const g3 = r.doc.itens[3];
  assert.deepStrictEqual([g3.nome, g3.entradas.map((e) => [e.nome, e.feito, e.arquivos.length])], ["Galpão 3", [["Projeto aprovado", false, 0]]]);
  r = S.aplicarNaDocumentacao(r.doc, { acao: "marcarEntrada", itemId: ids[0], entradaId: r.doc.itens[1].entradas[0].id, feito: true }, ctxE);
  assert.strictEqual(r.doc.itens[1].entradas[0].feitoEm, "2026-12-04T10:00:00Z");
  assert.strictEqual(S.aplicarNaDocumentacao(r.doc, { acao: "removerItem", itemId: "geral" }, ctxE).status, 400);
});

teste("servidor: cliente anexa e pede documento, mas não mexe no checklist nem no arquivo dos outros", () => {
  if (!S) return;
  let r = S.aplicarNaDocumentacao(null, { acao: "addItens", nomes: ["Galpão 1"] }, ctxE);
  const it = r.doc.itens[1].id;
  r = S.aplicarNaDocumentacao(r.doc, { acao: "addEntrada", itemId: it, nome: "Matrícula", quem: "cliente" }, ctxE);
  const en = r.doc.itens[1].entradas[0].id;
  // escritório anexa um arquivo
  r = S.aplicarNaDocumentacao(r.doc, { acao: "anexar", itemId: it, entradaId: en, arquivo: arq }, ctxE);
  const arqEsc = r.doc.itens[1].entradas[0].arquivos[0].id;
  // cliente anexa o dele
  r = S.aplicarNaDocumentacao(r.doc, { acao: "anexar", itemId: it, entradaId: en, arquivo: { ...arq, nome: "matricula.pdf" } }, ctxC);
  const doCli = r.doc.itens[1].entradas[0].arquivos[1];
  assert.deepStrictEqual([doCli.perfil, doCli.usuarioId, doCli.por], ["cliente", "c9", "Cliente"]);
  // arquivo de outra empresa não entra
  assert.strictEqual(S.aplicarNaDocumentacao(r.doc, { acao: "anexar", itemId: it, entradaId: en, arquivo: { url: "https://x/vicke/outra/comprovantes/z" } }, ctxC).status, 400);
  // cliente não tira o do escritório, tira o dele
  assert.strictEqual(S.aplicarNaDocumentacao(r.doc, { acao: "removerArquivo", itemId: it, entradaId: en, arquivoId: arqEsc }, ctxC).status, 403);
  const r2 = S.aplicarNaDocumentacao(r.doc, { acao: "removerArquivo", itemId: it, entradaId: en, arquivoId: doCli.id }, ctxC);
  assert.strictEqual(r2.doc.itens[1].entradas[0].arquivos.length, 1);
  // cliente cria documento só no item dele, sempre "cliente envia"
  const r3 = S.aplicarNaDocumentacao(r.doc, { acao: "addEntrada", itemId: it, itemIds: ["geral", it], nome: "Procuração", quem: "escritorio" }, ctxC);
  assert.deepStrictEqual(r3.doc.itens[1].entradas.map((e) => [e.nome, e.quem]), [["Matrícula", "cliente"], ["Procuração", "cliente"]]);
  assert.strictEqual(r3.doc.itens[0].entradas.length, 0);
  // e não monta nem marca o checklist
  for (const acao of ["addItens", "removerItem", "removerEntrada", "marcarEntrada", "renomearItem"]) {
    assert.strictEqual(S.aplicarNaDocumentacao(r.doc, { acao, itemId: it, entradaId: en, nomes: ["x"], nome: "x", feito: true }, ctxC).status, 403, acao);
  }
});

for (const [nome, fn] of testes) {
  try { await fn(); console.log("  ok   " + nome); }
  catch (e) { falhas++; console.log("  FALHOU " + nome + "\n         " + e.message); }
}
console.log(`\n${testes.length - falhas}/${testes.length} passaram${S ? "" : " (sem o documentacao.js ao lado)"}`);
process.exit(falhas ? 1 : 0);
