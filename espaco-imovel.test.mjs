// Testes do espaço dos imóveis (src/modules/espaco-imovel.jsx): o arquivo
// vai para o documento certo pelo nome, o pedido vira diagnóstico, checklist
// ou peças, e o servidor (../vicke-backend/documentacao.js) cria a pasta com
// o id da tela e guarda o arquivo no documento do mesmo tipo.
//   node espaco-imovel.test.mjs
import { readFileSync, existsSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { createRequire } from "module";
import assert from "assert";

const raiz = dirname(fileURLToPath(import.meta.url));
const pedaco = (arq, ini, fim) => { const s = readFileSync(join(raiz, "src", "modules", arq), "utf8"); return s.slice(s.indexOf(ini), s.indexOf(fim)); };
const F = new Function(
  pedaco("documentacao-modelos.jsx", "// ── Modelos da documentação: parte pura", "// ── Modelos da documentação: fim da parte pura")
  + pedaco("espaco-imovel.jsx", "// ── Espaço: parte pura", "// ── Espaço: fim da parte pura")
  + "\nreturn { epClassificar, epIntencao, epArquivosParaLeitura, epResumo, epFaltam, epDuvidas, epNomeProvisorio, epNomeNovaPasta, epPedidoParaPecas, epTextoDoPedido, epTextoDoQueFalta, epOutrosParaLeitura, epPrecisaLer, epSepararFaltas, epDocsParaLeitura, epPrecisaReduzir, epPassosDeReducao, epTamanho, epEhNota, epAchadosDosDocumentos, epListaParaExportar, epTextoDaLista, dcDocsDoModelo, DC_CAMPOS };")();
const caminho = join(raiz, "..", "vicke-backend", "documentacao.js");
const S = existsSync(caminho) ? createRequire(import.meta.url)(caminho) : null;

const testes = []; let falhas = 0;
const teste = (n, fn) => testes.push([n, fn]);

teste("o nome do arquivo diz o documento (casos reais do Salaro)", () => {
  const id = (n) => F.epClassificar(n).modeloId;
  assert.strictEqual(id("PROJETO-autenticado.pdf"), "projeto_aprovado");
  assert.strictEqual(id("ALVARA 47184-autenticado.pdf"), "alvara_construcao");
  assert.strictEqual(id("9. MATRICULA RICARDO.PDF"), "matricula_atualizada");
  assert.strictEqual(id("4. RRT PROJETO.pdf"), "art_rrt");
  assert.strictEqual(id("RRT Quadro de areas.pdf"), "art_rrt");
  assert.strictEqual(id("DECLARACAO NUMERACAO 58779 - autenticado.pdf"), "certidao_numeracao_predial");
  assert.strictEqual(id("CNH-e.pdf (1).pdf"), "docs_titular_pf");
  assert.strictEqual(id("CNPJ AE.pdf"), "docs_titular_pj");
  assert.strictEqual(id("ctto social Aliara Energys.pdf"), "docs_titular_pj");
  assert.strictEqual(id("habite-se.pdf"), "habite_se");
  const p = F.epClassificar("projeto.pdf");
  assert.strictEqual(p.nome, "Projeto aprovado pela Prefeitura, com carimbo de aprovação");
  assert.strictEqual(p.curto, "Projeto");
  const m = F.epClassificar("matricula.pdf");
  assert.deepStrictEqual([m.fonte, m.validadeDias], ["cartorio", 30]);
  const o = F.epClassificar("foto 123.jpg");
  assert.deepStrictEqual([o.modeloId, o.nome], ["", "Outros documentos"]);
});

teste("o pedido: diagnóstico, checklist, peças ou conversa", () => {
  assert.strictEqual(F.epIntencao("Faça o diagnóstico"), "diagnostico");
  assert.strictEqual(F.epIntencao("analise os documentos"), "diagnostico");
  assert.strictEqual(F.epIntencao("leia o projeto e me diga"), "diagnostico");
  assert.strictEqual(F.epIntencao("Monte o checklist"), "checklist");
  assert.strictEqual(F.epIntencao("quais documentos preciso pedir?"), "checklist");
  assert.strictEqual(F.epIntencao("Gere as peças"), "pecas");
  assert.strictEqual(F.epIntencao("Monte o quadro de áreas da NBR"), "quadros");
  assert.strictEqual(F.epIntencao("preciso dos quadros da NBR 12721"), "quadros");
  assert.strictEqual(F.epIntencao("O que falta para protocolar?"), "");
  assert.strictEqual(F.epIntencao("a unidade 7 não tem suíte"), "");
  assert.strictEqual(F.epIntencao(""), "");
});

teste("arquivos para a leitura: o último de cada tipo, pelo documento ou pelo nome", () => {
  const item = { entradas: [
    { id: "e1", modeloId: "projeto_aprovado", arquivos: [{ url: "u1", nome: "velho.pdf", enviadoEm: "2026-12-01" }, { url: "u2", nome: "novo.pdf", enviadoEm: "2026-12-03" }] },
    { id: "e2", nome: "Outros documentos", arquivos: [{ url: "u3", nome: "MATRICULA 123.pdf", enviadoEm: "2026-12-02" }] },
    { id: "e3", modeloId: "art_rrt", arquivos: [{ url: "u4", nome: "RRT PROJETO.pdf" }] },
  ] };
  const r = F.epArquivosParaLeitura(item);
  assert.strictEqual(r.projeto.url, "u2");
  assert.strictEqual(r.matricula.url, "u3");
  assert.strictEqual(r.alvara, undefined);
});

teste("resumo e o que falta, por quem providencia", () => {
  const item = { modelo: { id: "instituicao" }, entradas: [
    { id: "a", nome: "Projeto", quem: "cliente", feito: true, arquivos: [{}], modeloId: "projeto_aprovado" },
    { id: "b", nome: "Matrícula", quem: "escritorio", fonte: "cartorio", arquivos: [] },
    { id: "c", nome: "Habite-se", quem: "cliente", arquivos: [] },
    { id: "d", nome: "AVCB", quem: "cliente", obrigatorio: false, arquivos: [] },
    { id: "e", nome: "Convenção", quem: "escritorio", arquivos: [] },
  ] };
  const r = F.epResumo(item, { diagnostico: "x", em: "2026-12-05T10:00:00Z" });
  assert.deepStrictEqual([r.arquivos, r.total, r.recebidos, r.checklist, r.diagnosticoEm], [1, 5, 1, true, "2026-12-05"]);
  assert.deepStrictEqual(F.epFaltam(item), { cliente: ["Habite-se", "AVCB (se houver)"], cartorio: ["Matrícula"], escritorio: ["Convenção"] });
});

teste("dúvidas da leitura (lista da IA e mapa gravado)", () => {
  const rot = { area_terreno: "Área do terreno", unidade_composicao: "Composição" };
  const daIA = { campos: [{ id: "area_terreno", valor: "238,39", confianca: "baixa", observacao: "carimbo borrado" }, { id: "x", valor: "1", confianca: "alta" }],
    unidades: [{ designacao: "Unidade 7", campos: [{ id: "unidade_composicao", valor: "2 dormitórios", confianca: "baixa" }] }] };
  assert.deepStrictEqual(F.epDuvidas(daIA, rot), ["Área do terreno: 238,39 (carimbo borrado)", "Unidade 7 — Composição: 2 dormitórios"]);
  const gravada = { campos: { area_terreno: { valor: "238,39", confianca: "baixa" } }, unidades: [] };
  assert.deepStrictEqual(F.epDuvidas(gravada, rot), ["Área do terreno: 238,39"]);
});

teste("nome da pasta: provisório até a leitura dar o nome", () => {
  assert.strictEqual(F.epNomeNovaPasta([]), "Imóvel 1");
  assert.strictEqual(F.epNomeNovaPasta(["Imóvel 1", "Residencial Salaro", "Imóvel 3"]), "Imóvel 4");
  assert.ok(F.epNomeProvisorio("Imóvel 2"));
  assert.ok(F.epNomeProvisorio("Nova pasta"));
  assert.ok(!F.epNomeProvisorio("Residencial Salaro"));
});

teste("gerar peças: pede só os documentos que faltam (incorporação e instituição)", () => {
  const arqs = (n) => [{ url: "u-" + n, nome: n, bytes: 1000 }];
  const item = { entradas: [
    { modeloId: "projeto_aprovado", arquivos: arqs("PROJETO.pdf") }, { modeloId: "alvara_construcao", arquivos: arqs("ALVARA.pdf") },
    { nome: "Outros documentos", modeloId: "", arquivos: arqs("9. MATRICULA RICARDO.PDF") }, { modeloId: "art_rrt", arquivos: [] } ] };
  const inc = F.epPedidoParaPecas(item, "incorporacao", {});
  assert.deepStrictEqual(inc.docs.filter((d) => d.ok).map((d) => d.chave), ["matricula", "projeto", "alvara"]);
  assert.deepStrictEqual(inc.faltamDocs.map((d) => d.chave), ["rrt", "titular", "escritura", "vintenaria"]);   // procuração: se houver; vintenária: peça 09
  const ins = F.epPedidoParaPecas(item, "instituicao", {});
  // instituição: o que a lei federal, SP e PR pedem; escritura opcional (a matrícula basta); PR como opcional
  assert.deepStrictEqual(ins.faltamDocs.map((d) => d.chave), ["habite", "cno", "rrt", "titular", "valor_venal"]);
  assert.ok(["escritura", "denominacao", "bci", "ambiental"].every((k) => ins.docs.some((d) => d.chave === k && d.opcional)));
  assert.strictEqual(ins.docs.find((d) => d.chave === "rrt").rotulo, "RRT ou ART do responsável técnico (projeto e execução)");
  assert.strictEqual(F.epClassificar("CARTA DE HABITACAO.pdf").modeloId, "habite_se");
  // AVCB/CLCB não entra no pedido (o cartório não exige; se vier, a leitura aproveita)
  assert.ok(!ins.docs.some((d) => d.chave === "avcb"));
  const galp = F.epPedidoParaPecas(item, "instituicao", { tipo_edificacao: { valor: "galpoes" } });
  assert.ok(!galp.docs.some((d) => d.chave === "avcb"));
  assert.strictEqual(galp.docs.find((d) => d.chave === "habite").rotulo, "Certificado de Conclusão de Obra (Ocupe-se)");
  assert.strictEqual(ins.docs.find((d) => d.chave === "habite").rotulo, "Habite-se");
  assert.strictEqual(F.epClassificar("OCUPE-SE GALPAO.pdf").modeloId, "habite_se");
  const t = F.epTextoDoPedido("Incorporação imobiliária", inc);
  assert.ok(t.startsWith("Para elaborar as peças da incorporação imobiliária, ainda preciso destes documentos"));
  assert.ok(/1\. RRT ou ART/.test(t) && /contrato social/.test(t) && !/1\. Matrícula/.test(t) && /Já recebi: matrícula atualizada/.test(t));
  assert.ok(/Ainda faltam para as peças/.test(F.epTextoDoQueFalta(inc)));
  const cheio = { entradas: [...item.entradas, { modeloId: "art_rrt", arquivos: arqs("RRT.pdf") }, { modeloId: "docs_titular_pj", arquivos: arqs("CNPJ.pdf") },
    { modeloId: "titulo_aquisitivo", arquivos: arqs("escritura.pdf") }, { modeloId: "certidao_filiacao_vintenaria", arquivos: arqs("VINTENARIA.pdf") }] };
  const ok = F.epPedidoParaPecas(cheio, "incorporacao", { regime_construcao: { valor: "administracao" } });
  assert.strictEqual(ok.faltamDocs.length, 0);
  assert.ok(/Já tenho todos os documentos/.test(F.epTextoDoQueFalta(ok)));
  assert.strictEqual(ok.perguntas.find((p) => p.campo === "regime_construcao").ok, true);
  // sem a escritura, mas com o registro de aquisição lido da matrícula: libera as peças e só avisa
  const semEscritura = { entradas: cheio.entradas.filter((e) => e.modeloId !== "titulo_aquisitivo") };
  const bloq = F.epPedidoParaPecas(semEscritura, "incorporacao", {});
  assert.deepStrictEqual(bloq.faltamDocs.map((d) => d.chave), ["escritura"]);
  const lib = F.epPedidoParaPecas(semEscritura, "incorporacao", { registro_aquisicao: { valor: "R.5, de 10/01/2020" } });
  assert.strictEqual(lib.faltamDocs.length, 0);
  assert.deepStrictEqual(lib.avisos.map((d) => d.chave), ["escritura"]);
  const tl = F.epTextoDoQueFalta(lib);
  assert.ok(/Já tenho tudo o que preciso/.test(tl) && /escritura de aquisição do terreno \(art\. 32, alínea a\)/.test(tl) && /Antes de protocolar, junte/.test(tl), tl);
  // o pedido não numera o que já está suprido
  const ped2 = F.epPedidoParaPecas({ entradas: semEscritura.entradas.filter((e) => e.modeloId !== "art_rrt") }, "incorporacao", { registro_aquisicao: { valor: "R.5" } });
  const tp = F.epTextoDoPedido("Incorporação imobiliária", ped2);
  assert.ok(/1\. RRT ou ART/.test(tp) && !/\d\. Escritura/.test(tp) && /cartório exige o documento no pacote/.test(tp), tp);
});

teste("leitura: os documentos das peças vão junto, com nome, até 8 e ~12 MB", () => {
  const MB = 1024 * 1024;
  const item = { entradas: [
    { modeloId: "projeto_aprovado", arquivos: [{ url: "p", nome: "PROJETO.pdf", bytes: 8 * MB }] },
    { modeloId: "titulo_aquisitivo", arquivos: [{ url: "e", nome: "escritura.pdf", bytes: 9 * MB }] },
    { modeloId: "docs_titular_pj", arquivos: [{ url: "c1", nome: "ctto social.pdf", bytes: 2 * MB }, { url: "c2", nome: "CNPJ.pdf", bytes: 1 * MB }] },
    { nome: "Outros documentos", modeloId: "", arquivos: [{ url: "r", nome: "4. RRT PROJETO.pdf", bytes: 0.2 * MB }, { url: "x", nome: "foto.jpg", bytes: MB }] } ] };
  const o = F.epOutrosParaLeitura(item);
  assert.deepStrictEqual(o.map((x) => x.rotulo), ["RRT", "TITULAR", "TITULAR2"]);   // a escritura passaria de 12 MB
  assert.ok(/ART ou RRT/.test(o[0].legenda) && /RRT PROJETO\.pdf/.test(o[0].legenda));
});

teste("peças e quadros: lê os documentos antes (sem leitura ou com arquivo novo); faltas separadas", () => {
  const item = { entradas: [{ arquivos: [{ enviadoEm: "2026-12-06T10:00:00Z" }] }] };
  assert.strictEqual(F.epPrecisaLer(item, null), true);
  assert.strictEqual(F.epPrecisaLer(item, { em: "2026-12-06T11:00:00Z" }), false);
  assert.strictEqual(F.epPrecisaLer(item, { em: "2026-12-06T09:00:00Z" }), true);
  const s = F.epSepararFaltas([{ id: "cub_valor", rotulo: "Valor do CUB por m²" }, { id: "area_terreno", rotulo: "Área do terreno" },
    { id: "unidade_composicao", rotulo: "Composição", unidade: "Casa 1" }, { id: "unidade_composicao", rotulo: "Composição", unidade: "Casa 2" }], F.DC_CAMPOS);
  assert.deepStrictEqual(s, { resp: ["Valor do CUB por m²"], doc: ["Área do terreno", "Composição (Casa 1, Casa 2)"] });
});

teste("documentos para a leitura: por tipo, o mais recente, titular com vários arquivos", () => {
  const MB = 1024 * 1024;
  const item = { entradas: [
    { modeloId: "projeto_aprovado", nome: "Projeto", arquivos: [{ url: "p1", nome: "velho.pdf", bytes: MB, enviadoEm: "2026-12-01" }, { url: "p2", nome: "PROJETO.pdf", bytes: 8 * MB, enviadoEm: "2026-12-02" }] },
    { modeloId: "docs_titular_pj", nome: "Titular", arquivos: [{ url: "c1", nome: "ctto social.pdf", bytes: 2 * MB, enviadoEm: "2026-12-02" }, { url: "c2", nome: "CNPJ.pdf", bytes: MB, enviadoEm: "2026-12-02" }] },
    { nome: "Outros documentos", modeloId: "", arquivos: [{ url: "r", nome: "4. RRT PROJETO.pdf", bytes: 200, enviadoEm: "2026-12-02" }, { url: "x", nome: "foto.jpg", bytes: 10 }] } ] };
  const d = F.epDocsParaLeitura(item);
  assert.deepStrictEqual(d.map((x) => [x.tipo, x.url]), [["projeto", "p2"], ["titular", "c1"], ["titular", "c2"], ["rrt", "r"]]);
});

const ctxE = { perfil: "escritorio", usuarioId: "u1", nome: "Escritório", arquivoDaEmpresa: (u) => u.includes("/vicke/emp1/"), agora: "2026-12-05T10:00:00Z" };
const ctxC = { ...ctxE, perfil: "cliente", usuarioId: "c9", nome: "Cliente" };
const arq = (nome) => ({ url: `https://res.cloudinary.com/x/raw/authenticated/v1/vicke/emp1/comprovantes/${nome}`, public_id: `vicke/emp1/comprovantes/${nome}`, nome });

teste("servidor: a pasta nasce com o id da tela; id repetido ou ruim ganha outro", () => {
  if (!S) return;
  let r = S.aplicarNaDocumentacao(null, { acao: "addItens", nomes: ["Imóvel 1"], id: "pabc123xyz" }, ctxE);
  assert.ok(r.doc.itens.some((i) => i.id === "pabc123xyz" && i.nome === "Imóvel 1"));
  r = S.aplicarNaDocumentacao(r.doc, { acao: "addItens", nomes: ["Imóvel 2"], id: "pabc123xyz" }, ctxE);
  assert.strictEqual(r.doc.itens.filter((i) => i.id === "pabc123xyz").length, 1);
  r = S.aplicarNaDocumentacao(r.doc, { acao: "addItens", nomes: ["Imóvel 3"], id: "../x" }, ctxE);
  assert.ok(!r.doc.itens.some((i) => i.id === "../x"));
});

teste("servidor: arquivo na pasta vai para o documento do mesmo tipo (cria se não tem)", () => {
  if (!S) return;
  let r = S.aplicarNaDocumentacao(null, { acao: "addItens", nomes: ["Imóvel 1"], id: "pasta0001" }, ctxE);
  const proj = { modeloId: "projeto_aprovado", nome: "Projeto aprovado pela Prefeitura, com carimbo de aprovação", quem: "cliente" };
  r = S.aplicarNaDocumentacao(r.doc, { acao: "anexarNaPasta", itemId: "pasta0001", documento: proj, arquivo: arq("projeto.pdf") }, ctxE);
  r = S.aplicarNaDocumentacao(r.doc, { acao: "anexarNaPasta", itemId: "pasta0001", documento: proj, arquivo: arq("projeto-v2.pdf") }, ctxE);
  const it = r.doc.itens.find((i) => i.id === "pasta0001");
  assert.strictEqual(it.entradas.length, 1);
  assert.strictEqual(it.entradas[0].modeloId, "projeto_aprovado");
  assert.deepStrictEqual(it.entradas[0].arquivos.map((a) => a.nome), ["projeto.pdf", "projeto-v2.pdf"]);
  assert.strictEqual(it.entradas[0].feito, true);
  // o checklist depois não repete o projeto
  r = S.aplicarNaDocumentacao(r.doc, { acao: "aplicarModelo", itemId: "pasta0001", modelo: "instituicao", nomeModelo: "Instituição de condomínio",
    documentos: [{ ...proj, nivel: "geral" }, { modeloId: "alvara_construcao", nome: "Alvará de construção", quem: "cliente", nivel: "geral" }] }, ctxE);
  assert.deepStrictEqual(r.doc.itens.find((i) => i.id === "pasta0001").entradas.map((e) => e.modeloId), ["projeto_aprovado", "alvara_construcao"]);
  // aplicar de novo com o nome novo do modelo: o documento fica (com os arquivos) e muda de nome
  r = S.aplicarNaDocumentacao(r.doc, { acao: "aplicarModelo", itemId: "pasta0001", modelo: "instituicao", nomeModelo: "Instituição de condomínio",
    documentos: [{ ...proj, nome: "Projeto aprovado (nome novo)", nivel: "geral" }] }, ctxE);
  const e0 = r.doc.itens.find((i) => i.id === "pasta0001").entradas[0];
  assert.strictEqual(e0.nome, "Projeto aprovado (nome novo)");
  assert.strictEqual(e0.arquivos.length, 2);
  // o modelo deixou de pedir o alvará: sai da pasta (vazio); o projeto, com arquivo, fica
  r = S.aplicarNaDocumentacao(r.doc, { acao: "aplicarModelo", itemId: "pasta0001", modelo: "instituicao", nomeModelo: "Instituição de condomínio",
    documentos: [{ modeloId: "matricula_atualizada", nome: "Matrícula", quem: "escritorio", nivel: "geral" }] }, ctxE);
  assert.deepStrictEqual(r.doc.itens.find((i) => i.id === "pasta0001").entradas.map((e) => e.modeloId), ["projeto_aprovado", "matricula_atualizada"]);
  // arquivo de fora da empresa, pasta errada, cliente: não
  assert.strictEqual(S.aplicarNaDocumentacao(r.doc, { acao: "anexarNaPasta", itemId: "pasta0001", documento: proj, arquivo: { url: "https://x.com/a.pdf" } }, ctxE).status, 400);
  assert.strictEqual(S.aplicarNaDocumentacao(r.doc, { acao: "anexarNaPasta", itemId: "geral", documento: proj, arquivo: arq("a.pdf") }, ctxE).status, 400);
  assert.strictEqual(S.aplicarNaDocumentacao(r.doc, { acao: "anexarNaPasta", itemId: "pasta0001", documento: proj, arquivo: arq("a.pdf") }, ctxC).status, 403);
});

teste("arquivo acima de 10 MB é reduzido antes de ir (PDF e imagem; projeto colorido e mais nítido)", () => {
  const MB = 1024 * 1024;
  assert.strictEqual(F.epPrecisaReduzir({ name: "CERTIDAO VINTENARIA.pdf", type: "application/pdf", size: 21 * MB }), true);
  assert.strictEqual(F.epPrecisaReduzir({ name: "foto.jpg", type: "image/jpeg", size: 12 * MB }), true);
  assert.strictEqual(F.epPrecisaReduzir({ name: "matricula.pdf", type: "application/pdf", size: 9 * MB }), false);
  assert.strictEqual(F.epPrecisaReduzir({ name: "planilha.xlsx", type: "application/vnd.ms-excel", size: 30 * MB }), false);
  assert.ok(F.epPassosDeReducao(true).every((p) => p[2] === true) && F.epPassosDeReducao(true)[0][0] > F.epPassosDeReducao(false)[0][0]);
  assert.ok(F.epPassosDeReducao(false).every((p, i, a) => i === 0 || p[0] < a[i - 1][0]));
  assert.strictEqual(F.epTamanho(21262960), "20,3 MB");
});

teste("nota de devolução: reconhece pela mensagem, pelo arquivo ou pelo texto colado; documentos viram achados", () => {
  assert.ok(F.epEhNota("chegou a nota de devolução do cartório", []));
  assert.ok(F.epEhNota("o cartório exigiu umas coisas", []));
  assert.ok(F.epEhNota("", [{ name: "Nota de devolucao 166563.pdf" }]));
  const colada = "Protocolo 166.340 — prenotação de 28/09/2026. Exigências:\n1. Identificar a vaga dentro da área comum.\n2. A confrontação da frente deve ser descrita pela área comum.\n3. Corrigir a data do Quadro V.\n" + "x".repeat(200);
  assert.ok(F.epEhNota(colada, []));
  assert.ok(!F.epEhNota("gerar as peças", [{ name: "projeto.pdf" }]));
  const ped = { faltamDocs: [{ rotulo: "RRT ou ART", para: "nome e CAU" }], avisos: [{ rotulo: "Escritura de aquisição do terreno", noProtocolo: "art. 32, alínea a" }, { rotulo: "Procuração" }] };
  assert.deepStrictEqual(F.epAchadosDosDocumentos(ped).map((a) => a.gravidade), ["bloqueia", "bloqueia", "alerta"]);
});

teste("lista para exportar (instituição): o que o proprietário e o cartório providenciam, sem as peças do escritório", () => {
  const item = { id: "g", nome: "Galpão Cerqueira César", servico: { id: "instituicao" }, entradas: [
    { id: "e1", nome: "Matrícula", modeloId: "matricula_atualizada", arquivos: [{ id: "a1", nome: "matricula.pdf" }] }] };
  const ped = F.epPedidoParaPecas(item, "instituicao", {});
  const L = F.epListaParaExportar(item, ped, "instituicao", "Instituição de condomínio");
  assert.strictEqual(L.titulo, "Documentos e informações para instituição de condomínio — Galpão Cerqueira César");
  const infos = L.grupos.find((g) => g.titulo.startsWith("Informações")).itens.map((x) => x.nome);
  assert.ok(infos[0].startsWith("Nome do condomínio e especificação de uso") && !infos.some((n) => /escritura pública ou instrumento particular/.test(n)));
  // nome e uso só ficam ✓ com os dois dados
  const so = F.epPedidoParaPecas(item, "instituicao", { nome_empreendimento: { valor: "Condomínio X", fonte: "voce" } }).perguntas[0];
  assert.deepStrictEqual([so.campo, so.ok], ["nome_empreendimento", false]);
  // sugerido pelo VICKE (título da pasta, leitura do projeto) não marca; confirmado marca
  const sug = { nome_empreendimento: { valor: "Galpão", fonte: "lido" }, destinacao_usos: { valor: "comercial", fonte: "projeto" } };
  assert.strictEqual(F.epPedidoParaPecas(item, "instituicao", sug).perguntas[0].ok, false);
  assert.strictEqual(F.epPedidoParaPecas(item, "instituicao", { nome_empreendimento: { valor: "Condomínio X", fonte: "voce" }, destinacao_usos: { valor: "comercial", fonte: "voce" } }).perguntas[0].ok, true);
  const nomes = (g) => L.grupos.find((x) => x.titulo.startsWith(g)).itens.map((x) => x.nome);
  const prop = nomes("Documentos com o proprietário"), cart = nomes("Documentos no cartório");
  assert.ok(prop.some((n) => n.startsWith("Projeto aprovado")));
  assert.ok(prop.some((n) => n.startsWith("Memorial descritivo aprovado")));
  assert.ok(prop.some((n) => n.startsWith("Anuência do credor")));          // vem do catálogo
  assert.ok(cart.some((n) => n.startsWith("Matrícula atualizada")));
  assert.ok(!cart.some((n) => /Averbação da construção/.test(n)));   // a matrícula mostra
  const mae = L.grupos.flatMap((g) => g.itens).find((x) => x.nome.startsWith("Matrícula-mãe do loteamento"));
  assert.ok(mae && mae.nota === "se o imóvel for lote de loteamento" && /restrições de uso/.test(mae.para));
  assert.strictEqual(F.epClassificar("Matricula mae loteamento Jardim X.pdf").modeloId, "matricula_mae_loteamento");
  assert.strictEqual(F.epClassificar("MATRICULA 12345.pdf").modeloId, "matricula_atualizada");
  const todos = [...prop, ...cart].join(" | ");
  assert.ok(!/Convenção|Quadros|Memorial descritivo das especificações|Requerimento|Histórico vintenário/.test(todos), todos);
  const mat = L.grupos.flatMap((g) => g.itens).find((x) => x.nome.startsWith("Matrícula atualizada"));
  assert.strictEqual(mat.ok, true);
  const txt = F.epTextoDaLista(L, "10/12/2026");
  assert.ok(txt.startsWith("Documentos e informações para instituição de condomínio — Galpão Cerqueira César (10/12/2026)"));
  assert.ok(txt.includes("Informações que o proprietário define:\n☐ Nome do condomínio e especificação de uso"));
  assert.ok(txt.includes("✓ Matrícula atualizada") && txt.includes("☐ Projeto aprovado") && !txt.includes("Averbação da construção na matrícula"));
});

teste("nomes por serviço: na instituição vai a convenção definitiva e os quadros assinados pelos proprietários", () => {
  const inst = [...F.dcDocsDoModelo("instituicao").gerais].map((d) => d.nome).join(" | ");
  const inc = [...F.dcDocsDoModelo("incorporacao").gerais].map((d) => d.nome).join(" | ");
  assert.ok(inst.includes("Convenção de condomínio (definitiva)") && !inst.includes("Minuta da convenção"));
  assert.ok(inc.includes("Minuta da convenção de condomínio"));
  assert.ok(inst.includes("assinados pelos proprietários") && !inst.includes("pelo incorporador"));
  // vintenário só na incorporação (art. 32 'c'); atestado de idoneidade (alínea 'o') revogado
  assert.ok(!inst.includes("vintenári") && inc.includes("Histórico vintenário dos títulos de domínio") && inc.includes("Certidão de filiação vintenária"));
  assert.ok(!inc.includes("idoneidade"));
  assert.ok(inst.includes("Requerimento de registro da instituição"));
  assert.ok(!inc.includes("Requerimento de registro da instituição"));
});

for (const [nome, fn] of testes) {
  try { await fn(); console.log("  ok   " + nome); }
  catch (e) { falhas++; console.log("  FALHOU " + nome + "\n         " + e.message); }
}
console.log(`\n${testes.length - falhas}/${testes.length} passaram${S ? "" : " (sem o documentacao.js ao lado)"}`);
process.exit(falhas ? 1 : 0);
