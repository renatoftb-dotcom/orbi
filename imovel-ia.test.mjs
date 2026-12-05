// Testes do assistente do imóvel: o que vai para a IA (src/modules/imovel-ia.jsx),
// as ações propostas viram ações da documentação, e o servidor
// (../vicke-backend/ia.js e documentacao.js) filtra o que a IA devolve.
//   node imovel-ia.test.mjs
import { readFileSync, existsSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { createRequire } from "module";
import assert from "assert";

const raiz = dirname(fileURLToPath(import.meta.url));
const pedaco = (arq, ini, fim) => { const s = readFileSync(join(raiz, "src", "modules", arq), "utf8"); return s.slice(s.indexOf(ini), s.indexOf(fim)); };
const F = new Function(
  pedaco("documentacao-modelos.jsx", "// ── Modelos da documentação: parte pura", "// ── Modelos da documentação: fim da parte pura")
  + pedaco("ficha-condominio.jsx", "// ── Ficha: parte pura", "// ── Ficha: fim da parte pura")
  + pedaco("imovel-ia.jsx", "// ── Assistente do imóvel: parte pura", "// ── Assistente do imóvel: fim da parte pura")
  + "\nreturn { DC_CAMPOS, iaContextoDoImovel, iaAcoesParaDocumentacao };")();

const testes = []; let falhas = 0;
const teste = (n, fn) => testes.push([n, fn]);
const item = { id: "i1", nome: "Lote 42 Quadra M", servico: { id: "instituicao", nome: "Instituição de condomínio" },
  projeto: { conjunto: { titulo: "4 galpões", proprietario: "Empresa Exemplo Ltda", areaTerreno: 238.39 }, unidades: [{ nome: "Galpão 01", areaConstruida: 61.374, fracaoIdeal: 68.85 }, { nome: "Galpão 02", areaConstruida: 60.216, fracaoIdeal: 67.55 }] },
  entradas: [{ id: "d1", nome: "Matrícula atualizada", quem: "escritorio", fonte: "cartorio", feito: false, arquivos: [{ id: "a" }], emitidoEm: "2026-11-01", validadeDias: 30, modeloId: "matricula_atualizada" }] };
const doc = { itens: [{ id: "geral", entradas: [] }, item], fichas: { i1: { campos: { matricula_numero: "12.345", representante_cpf: "000.000.000-00" }, unidades: {} } } };

teste("contexto: serviço, projeto, documentos, ficha com valores; CPF não vai", () => {
  const c = F.iaContextoDoImovel({ doc, item, servicoDaProposta: "Instituição de Condomínio" });
  assert.strictEqual(c.servico, "Instituição de condomínio");
  assert.deepStrictEqual(c.documentos[0], { id: "d1", nome: "Matrícula atualizada", quem: "cartorio", feito: false, arquivos: 1, emitidoEm: "2026-11-01", validadeDias: 30, seHouver: false, obs: "" });
  assert.ok(c.servicos.some((s) => s.id === "regularizacao"));
  const mat = c.campos.find((x) => x.id === "matricula_numero");
  assert.strictEqual(mat.valor, "12.345");
  assert.strictEqual(c.campos.find((x) => x.id === "representante_cpf").valor, "(preenchido)");
  assert.ok(!JSON.stringify(c).includes("000.000.000-00"));
  assert.deepStrictEqual(c.unidades.map((u) => u.designacao), ["Galpão 01", "Galpão 02"]);
  assert.ok(c.camposDaUnidade.some((x) => x.id === "unidade_composicao"));
});

teste("serviço sem modelo: sem ficha no contexto", () => {
  const c = F.iaContextoDoImovel({ doc, item: { ...item, servico: { id: "regularizacao", nome: "Regularização de imóvel" } } });
  assert.deepStrictEqual([c.campos.length, c.unidades.length], [0, 0]);
});

teste("ações da IA viram ações da documentação; a ficha vai num gravar só", () => {
  const fmt = {}; F.DC_CAMPOS.forEach((c) => { fmt[c.id] = c.formato; });
  const l = F.iaAcoesParaDocumentacao([
    { tipo: "addDocumento", nome: "Certidão de casamento", quem: "cliente" },
    { tipo: "marcarDocumento", documentoId: "d1" },
    { tipo: "emissaoDocumento", documentoId: "d1", data: "2026-12-01" },
    { tipo: "servico", servico: "incorporacao" },
    { tipo: "fichaCampo", campo: "area_terreno", valor: "238,39" },
    { tipo: "fichaUnidade", campo: "unidade_composicao", unidade: "galpao_01", valor: "salão e sanitário" },
  ], "i1", fmt);
  assert.deepStrictEqual(l.map((a) => a.acao), ["addEntrada", "marcarEntrada", "emissaoEntrada", "servicoDoItem", "gravarFicha"]);
  assert.strictEqual(l[0].quem, "cliente");
  assert.strictEqual(l[3].nome, "Incorporação imobiliária");
  assert.deepStrictEqual(l[4], { acao: "gravarFicha", alvo: "i1", campos: { area_terreno: 238.39 }, unidades: { galpao_01: { unidade_composicao: "salão e sanitário" } } });
});

const back = join(raiz, "..", "vicke-backend");
if (existsSync(join(back, "ia.js"))) {
  const req = createRequire(join(back, "ia.js"));
  teste("servidor: a IA só propõe com ids que existem; conversa guardada no imóvel", async () => {
    const { comandoImovelComIA } = req(join(back, "ia.js"));
    const e = (o) => ({ tipo: "", descricao: "x", documentoId: "", nome: "", quem: "", data: "", servico: "", campo: "", valor: "", unidade: "", ...o });
    let visto = "";
    const sdk = { query: (a) => { (async () => { try { for await (const m of a.prompt) visto += JSON.stringify(m); } catch (_) { /* */ } })();
      return (async function* () { yield { type: "result", subtype: "success", structured_output: { mensagem: "Falta a certidão.", duvida: "",
        acoes: [e({ tipo: "addDocumento", nome: "Certidão de casamento", quem: "cliente" }), e({ tipo: "removerDocumento", documentoId: "nao-existe" }), e({ tipo: "fichaCampo", campo: "matricula_numero", valor: "9" })] } }; })(); } };
    const ctx = F.iaContextoDoImovel({ doc, item });
    const r = await comandoImovelComIA({ pedido: "o que falta?", contexto: ctx, historico: [{ autor: "voce", texto: "oi" }, { autor: "ia", texto: "olá" }] }, { sdk });
    assert.deepStrictEqual(r.imovel.acoes.map((a) => a.tipo), ["addDocumento", "fichaCampo"]);
    await new Promise((z) => setTimeout(z, 20));
    if (visto) { assert.ok(visto.includes("Conversa até aqui")); assert.ok(!visto.includes("000.000.000-00")); }
    const D = req(join(back, "documentacao.js"));
    const g = D.aplicarNaDocumentacao(doc, { acao: "conversaItem", itemId: "i1", mensagens: [{ autor: "voce", texto: "o que falta?" }, { autor: "ia", texto: "Falta a certidão." }] }, { perfil: "escritorio", nome: "Renato" });
    assert.deepStrictEqual(g.doc.itens[1].conversa.map((m) => [m.autor, m.texto]), [["voce", "o que falta?"], ["ia", "Falta a certidão."]]);
    assert.ok(D.aplicarNaDocumentacao(doc, { acao: "conversaItem", itemId: "i1", mensagens: [] }, { perfil: "cliente" }).erro);
  });
}

for (const [n, fn] of testes) { try { await fn(); console.log("  ok   " + n); } catch (e) { falhas++; console.log("  FALHOU " + n + "\n         " + e.message); } }
console.log(`\n${testes.length - falhas}/${testes.length} passaram`);
process.exit(falhas ? 1 : 0);
