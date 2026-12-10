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
const F = new Function(src.slice(a, b) + "\nreturn { dcNormalizar, dcNomesEmSerie, dcProgresso, dcConferirProjeto, dcNum, dcLerNumero, dcNomeDoProjeto };")();
const srcM = readFileSync(join(raiz, "src", "modules", "documentacao-modelos.jsx"), "utf8");
const M = new Function(srcM.slice(srcM.indexOf("// ── Modelos da documentação: parte pura"), srcM.indexOf("// ── Modelos da documentação: fim da parte pura"))
  + "\nreturn { DC_MODELOS, DC_CATALOGO, dcModeloSugerido, dcDocsDoModelo, dcValidade };")();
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

// o projeto de exemplo: 4 galpões em Cerqueira César
const projetoEx = { conjunto: { titulo: "Construção de 04 galpões comerciais", areaTerreno: 238.39, areaConstruidaTotal: 212.5046, cidade: "Cerqueira César", uf: "SP" },
  unidades: [
    { nome: "Galpão 01", areaConstruida: 61.374, areaPrivativaUtil: 55.21, fracaoIdeal: 68.85003, fracaoPercentual: 28.88126 },
    { nome: "Galpão 02", areaConstruida: 60.216, areaPrivativaUtil: 55.21, fracaoIdeal: 67.55097, fracaoPercentual: 28.33633 },
    { nome: "Galpão 03", areaConstruida: 45.8646, areaPrivativaUtil: 41.27, fracaoIdeal: 51.45141, fracaoPercentual: 21.58287 },
    { nome: "Galpão 04", areaConstruida: 45.05, areaPrivativaUtil: 40.31, fracaoIdeal: 50.53759, fracaoPercentual: 21.19954 } ] };

teste("projeto: frações conferem com a proporção das áreas e as somas fecham", () => {
  const c = F.dcConferirProjeto(projetoEx);
  assert.deepStrictEqual(c.avisos, []);
  assert.strictEqual(c.somaAreas, 212.5046);
  assert.ok(Math.abs(c.somaFracoes - 238.39) < 0.0001);
  assert.ok(Math.abs(c.unidades[0].fracaoProporcional - 68.85003) < 0.00001, String(c.unidades[0].fracaoProporcional));
  assert.strictEqual(F.dcNum(68.85003, 5), "68,85003");
  assert.strictEqual(F.dcNum(61.374), "61,374");
});

teste("projeto sem quadro de frações: o VICKE calcula; fração fora da proporção gera aviso", () => {
  const sem = { ...projetoEx, unidades: projetoEx.unidades.map((u) => ({ ...u, fracaoIdeal: 0, fracaoPercentual: 0 })) };
  const c = F.dcConferirProjeto(sem);
  assert.ok(c.unidades.every((u) => u.fracaoCalculada));
  assert.ok(Math.abs(c.unidades[2].fracaoIdeal - 51.45141) < 0.00001);
  assert.ok(Math.abs(c.unidades[2].fracaoPercentual - 21.58287) < 0.00001);
  assert.deepStrictEqual(c.avisos, []);
  // critério de fração diferente da área (fração e % coerentes entre si, fora da proporção): avisa
  const torta = { ...projetoEx, unidades: projetoEx.unidades.map((u, i) => (i === 0 ? { ...u, fracaoIdeal: 70, fracaoPercentual: 70 / 238.39 * 100 } : u)) };
  const t = F.dcConferirProjeto(torta);
  assert.ok(t.avisos.some((x) => /Galpão 01: a fração do projeto/.test(x)), t.avisos.join(" | "));
  assert.ok(t.avisos.some((x) => /não fecha com o terreno/.test(x)));
  assert.ok(F.dcConferirProjeto({ conjunto: {}, unidades: [{ nome: "A", areaConstruida: 10 }] }).avisos.some((x) => /área do terreno/.test(x)));
});

teste("servidor: aplicar o projeto cria/atualiza os itens, guarda os dados e anexa o arquivo em Projeto", () => {
  if (!S) return;
  let r = S.aplicarNaDocumentacao(null, { acao: "addItens", nomes: ["Galpão 1"] }, ctxE);
  const g1 = r.doc.itens[1].id;
  r = S.aplicarNaDocumentacao(r.doc, { acao: "addEntrada", itemId: g1, nome: "Habite-se", quem: "escritorio" }, ctxE);
  const c = F.dcConferirProjeto(projetoEx);
  r = S.aplicarNaDocumentacao(r.doc, { acao: "aplicarProjeto", conjunto: c.conjunto, unidades: c.unidades, arquivo: { ...arq, nome: "projeto.pdf" } }, ctxE);
  const outros = r.doc.itens.filter((i) => i.id !== "geral");
  assert.deepStrictEqual(outros.map((i) => i.nome), ["Galpão 1", "Galpão 02", "Galpão 03", "Galpão 04"], "Galpão 01 casa com Galpão 1");
  assert.strictEqual(outros[0].id, g1);
  assert.strictEqual(outros[0].dados.fracaoIdeal, 68.85003);
  assert.deepStrictEqual(outros[3].entradas.map((e) => e.nome), ["Habite-se"], "o novo leva os documentos dos outros");
  assert.strictEqual(r.doc.dados.areaTerreno, 238.39);
  const geral = r.doc.itens[0];
  assert.deepStrictEqual([geral.entradas[0].nome, geral.entradas[0].arquivos[0].nome], ["Projeto", "projeto.pdf"]);
  // de novo: não duplica itens, só atualiza
  const r2 = S.aplicarNaDocumentacao(r.doc, { acao: "aplicarProjeto", conjunto: c.conjunto, unidades: c.unidades }, ctxE);
  assert.strictEqual(r2.doc.itens.length, 5);
  assert.strictEqual(S.aplicarNaDocumentacao(r.doc, { acao: "aplicarProjeto", conjunto: {}, unidades: [] }, ctxC).status, 403);
});

teste("leitura com a fração errada (igual à área): o % do projeto corrige", () => {
  const errada = { ...projetoEx, unidades: projetoEx.unidades.map((u) => ({ ...u, fracaoIdeal: u.areaConstruida })) };
  const c = F.dcConferirProjeto(errada);
  assert.ok(c.unidades.every((u) => u.fracaoCorrigida), JSON.stringify(c.unidades.map((u) => u.fracaoIdeal)));
  assert.ok(Math.abs(c.unidades[0].fracaoIdeal - 68.85003) < 0.0001);
  assert.ok(Math.abs(c.somaFracoes - 238.39) < 0.001);
  assert.ok(!c.avisos.some((x) => /não fecha com o terreno/.test(x)));
  assert.ok(c.avisos.some((x) => /usou o percentual/.test(x)));
  assert.strictEqual(F.dcLerNumero("61,374"), 61.374);
  assert.strictEqual(F.dcLerNumero("1.238,39 m²"), 1238.39);
  assert.strictEqual(F.dcLerNumero("28,88126%"), 28.88126);
  assert.strictEqual(F.dcNomeDoProjeto({ lote: "42", quadra: "M" }), "Lote 42 Quadra M");
});

teste("servidor: projeto de um item (com as unidades dentro) e limpar", () => {
  if (!S) return;
  let r = S.aplicarNaDocumentacao(null, { acao: "addItens", nomes: ["Galpão A", "Galpão B"] }, ctxE);
  const ga = r.doc.itens[1].id;
  const c = F.dcConferirProjeto(projetoEx);
  r = S.aplicarNaDocumentacao(r.doc, { acao: "aplicarProjeto", conjunto: c.conjunto, unidades: c.unidades, arquivo: { ...arq, nome: "projeto-a.pdf" }, destino: { modo: "item", itemId: ga } }, ctxE);
  const it = r.doc.itens.find((i) => i.id === ga);
  assert.strictEqual(r.doc.itens.length, 3, "não cria um item por unidade");
  assert.deepStrictEqual(it.projeto.unidades.map((u) => u.nome), ["Galpão 01", "Galpão 02", "Galpão 03", "Galpão 04"]);
  assert.strictEqual(it.projeto.conjunto.areaTerreno, 238.39);
  assert.deepStrictEqual([it.entradas[0].nome, it.entradas[0].arquivos[0].nome], ["Projeto", "projeto-a.pdf"]);
  assert.strictEqual(r.doc.dados, undefined);
  // item novo pelo nome
  const r2 = S.aplicarNaDocumentacao(r.doc, { acao: "aplicarProjeto", conjunto: c.conjunto, unidades: c.unidades, destino: { modo: "item", novoNome: "Lote 42 Quadra M" } }, ctxE);
  assert.strictEqual(r2.doc.itens[3].nome, "Lote 42 Quadra M");
  assert.strictEqual(S.aplicarNaDocumentacao(r.doc, { acao: "aplicarProjeto", conjunto: {}, unidades: [], destino: { modo: "item" } }, ctxE).status, 400);
  // limpar o item: os dados saem, o arquivo fica
  const r3 = S.aplicarNaDocumentacao(r.doc, { acao: "limparProjeto", itemId: ga }, ctxE);
  const it3 = r3.doc.itens.find((i) => i.id === ga);
  assert.strictEqual(it3.projeto, undefined);
  assert.strictEqual(it3.entradas[0].arquivos.length, 1);
  // limpar o do serviço (modo "cada unidade vira item")
  let r4 = S.aplicarNaDocumentacao(null, { acao: "aplicarProjeto", conjunto: c.conjunto, unidades: c.unidades }, ctxE);
  r4 = S.aplicarNaDocumentacao(r4.doc, { acao: "limparProjeto" }, ctxE);
  assert.strictEqual(r4.doc.dados, undefined);
  assert.ok(r4.doc.itens.every((i) => !i.dados));
  assert.strictEqual(S.aplicarNaDocumentacao(r4.doc, { acao: "limparProjeto" }, ctxC).status, 403);
});

teste("modelo sugerido pelo serviço fechado; documentos do modelo", () => {
  assert.strictEqual(M.dcModeloSugerido(["Galpão", "Existente", "Instituição de condomínio Galpões"]), "instituicao");
  assert.strictEqual(M.dcModeloSugerido(["Residencial", "Incorporação e instituição de condomínio"]), "incorporacao");
  assert.strictEqual(M.dcModeloSugerido(["Projeto arquitetônico", "Residência"]), "");
  const ids = M.DC_CATALOGO.map((d) => d.id);
  assert.strictEqual(new Set(ids).size, ids.length);
  assert.ok(M.DC_CATALOGO.every((d) => !/Salaro|166\.563/.test(d.obs)));
  const inst = M.dcDocsDoModelo("instituicao");
  assert.strictEqual(inst.gerais.length + inst.porUnidade.length, 28);   // + PR, memorial aprovado e requerimentos; sem vintenário (art. 32 'c' é só da incorporação)
  assert.ok(!inst.gerais.some((d) => /vintenári/.test(d.modeloId)));
  assert.strictEqual(inst.gerais.find((d) => d.modeloId === "titulo_aquisitivo").obrigatorio, false);
  assert.deepStrictEqual(inst.porUnidade.map((d) => d.modeloId), ["memorial_descritivo_unidade"]);
  // o que o cliente envia vem primeiro; cartório vira "escritório pede"
  assert.strictEqual(inst.gerais[0].quem, "cliente");
  const mat = inst.gerais.find((d) => d.modeloId === "matricula_atualizada");
  assert.deepStrictEqual([mat.quem, mat.fonte, mat.validadeDias], ["escritorio", "cartorio", 30]);
  assert.ok(!inst.gerais.some((d) => d.modeloId === "memorial_incorporacao"));
  const inc = M.dcDocsDoModelo("incorporacao");
  assert.strictEqual(inc.gerais.length + inc.porUnidade.length, 37);   // sem o atestado de idoneidade (art. 32 'o', revogado)
});

teste("validade da certidão: vence em, vencendo, vencida", () => {
  assert.strictEqual(M.dcValidade({ validadeDias: 30 }), null);
  assert.deepStrictEqual(M.dcValidade({ validadeDias: 30, emitidoEm: "2026-12-01" }, "2026-12-04"), { vence: "2026-12-31", faltam: 27, situacao: "ok" });
  assert.strictEqual(M.dcValidade({ validadeDias: 30, emitidoEm: "2026-11-20" }, "2026-12-10").situacao, "vencendo");
  assert.strictEqual(M.dcValidade({ validadeDias: 30, emitidoEm: "2026-10-01" }, "2026-12-04").situacao, "vencida");
});

if (S) teste("servidor: aplicar o modelo, sem repetir, e itens novos já recebem os documentos por unidade", () => {
  const docs = M.dcDocsDoModelo("instituicao");
  const todos = [...docs.gerais, ...docs.porUnidade];
  let r = S.aplicarNaDocumentacao(null, { acao: "addItens", nomes: ["Galpão 1", "Galpão 2"] }, ctxE);
  // já existe "Projeto aprovado…" com outro nome? não; mas um igual pelo nome não se repete
  r = S.aplicarNaDocumentacao(r.doc, { acao: "addEntrada", itemId: "geral", nome: "Alvará de construção", quem: "cliente" }, ctxE);
  r = S.aplicarNaDocumentacao(r.doc, { acao: "aplicarModelo", modelo: "instituicao", nomeModelo: "Instituição de condomínio", documentos: todos }, ctxE);
  const g = r.doc.itens.find((i) => i.id === "geral");
  assert.strictEqual(g.entradas.length, docs.gerais.length);
  assert.strictEqual(g.entradas.filter((e) => /^alvar/i.test(e.nome)).length, 1);
  const mat = g.entradas.find((e) => e.modeloId === "matricula_atualizada");
  assert.deepStrictEqual([mat.quem, mat.fonte, mat.validadeDias, mat.obrigatorio], ["escritorio", "cartorio", 30, true]);
  assert.ok(mat.obs.length > 10);
  assert.strictEqual(g.entradas.find((e) => e.modeloId === "avcb").obrigatorio, false);
  r.doc.itens.filter((i) => i.id !== "geral").forEach((i) => assert.deepStrictEqual(i.entradas.map((e) => e.modeloId), ["memorial_descritivo_unidade"]));
  assert.strictEqual(r.doc.modelo.id, "instituicao");
  // aplicar de novo não repete
  const r2 = S.aplicarNaDocumentacao(r.doc, { acao: "aplicarModelo", modelo: "instituicao", documentos: todos }, ctxE);
  assert.strictEqual(r2.doc.itens.find((i) => i.id === "geral").entradas.length, docs.gerais.length);
  // item criado depois já vem com o documento por unidade
  const r3 = S.aplicarNaDocumentacao(r.doc, { acao: "addItens", nomes: ["Galpão 3"] }, ctxE);
  const g3 = r3.doc.itens.find((i) => i.nome === "Galpão 3");
  assert.deepStrictEqual(g3.entradas.map((e) => [e.modeloId, e.feito, e.arquivos.length]), [["memorial_descritivo_unidade", false, 0]]);
  // cliente não aplica modelo nem data a emissão
  assert.strictEqual(S.aplicarNaDocumentacao(r.doc, { acao: "aplicarModelo", documentos: todos }, ctxC).status, 403);
  // emissão
  const r4 = S.aplicarNaDocumentacao(r.doc, { acao: "emissaoEntrada", itemId: "geral", entradaId: mat.id, emitidoEm: "2026-12-01" }, ctxE);
  assert.strictEqual(r4.doc.itens[0].entradas.find((e) => e.id === mat.id).emitidoEm, "2026-12-01");
  assert.strictEqual(S.aplicarNaDocumentacao(r.doc, { acao: "emissaoEntrada", itemId: "geral", entradaId: mat.id, emitidoEm: "01/12/2026" }, ctxE).status, 400);
  assert.strictEqual(S.aplicarNaDocumentacao(r.doc, { acao: "emissaoEntrada", itemId: "geral", entradaId: mat.id, emitidoEm: "2026-12-01" }, ctxC).status, 403);
  const r5 = S.aplicarNaDocumentacao(r4.doc, { acao: "emissaoEntrada", itemId: "geral", entradaId: mat.id, emitidoEm: "" }, ctxE);
  assert.strictEqual(r5.doc.itens[0].entradas.find((e) => e.id === mat.id).emitidoEm, undefined);
});

if (S) teste("nota de devolução: grava na pasta com as exigências; a mesma nota substitui; só o escritório", () => {
  const ctxE = { perfil: "escritorio", nome: "Escritório", agora: "2026-12-08T10:00:00.000Z" };
  let r = S.aplicarNaDocumentacao(null, { acao: "addItens", nomes: ["Condomínio Cristiane"], id: "pastaCri1" }, ctxE);
  const nota = { protocolo: "166.340", dataNota: "28/09/2026", prazo: "2026-10-20", serventia: "RI de Ourinhos", exigencias: [
    { item: "1", texto: "Vaga não identificada na área comum", resumo: "Identificar a vaga", tipo: "peca" }, { item: "2", texto: "Frente pela área comum", resumo: "Confrontar pela área comum", tipo: "x" }] };
  r = S.aplicarNaDocumentacao(r.doc, { acao: "gravarNota", itemId: "pastaCri1", nota }, ctxE);
  const n = r.doc.itens.find((i) => i.id === "pastaCri1").notas;
  assert.deepStrictEqual([n.length, n[0].protocolo, n[0].prazo, n[0].exigencias.map((e) => e.tipo + "/" + e.status).join(",")], [1, "166.340", "", "peca/aberta,decisao/aberta"]);
  r = S.aplicarNaDocumentacao(r.doc, { acao: "gravarNota", itemId: "pastaCri1", nota: { ...nota, exigencias: [{ ...nota.exigencias[0], status: "atendida" }] } }, ctxE);
  assert.deepStrictEqual(r.doc.itens.find((i) => i.id === "pastaCri1").notas.map((x) => x.exigencias.length), [1]);
  assert.strictEqual(S.aplicarNaDocumentacao(r.doc, { acao: "gravarNota", itemId: "pastaCri1", nota }, { perfil: "cliente" }).status, 403);
  assert.strictEqual(S.aplicarNaDocumentacao(r.doc, { acao: "gravarNota", itemId: "pastaCri1", nota: { exigencias: [] } }, ctxE).status, 400);
});

for (const [nome, fn] of testes) {
  try { await fn(); console.log("  ok   " + nome); }
  catch (e) { falhas++; console.log("  FALHOU " + nome + "\n         " + e.message); }
}
console.log(`\n${testes.length - falhas}/${testes.length} passaram${S ? "" : " (sem o documentacao.js ao lado)"}`);
process.exit(falhas ? 1 : 0);
