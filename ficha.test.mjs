// Testes da ficha do condomínio: sugestões, contas da NBR 12721, conferência
// (src/modules/ficha-condominio.jsx) e a gravação no servidor
// (../vicke-backend/documentacao.js).
//   node ficha.test.mjs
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
  + "\nreturn { DC_CAMPOS, fcLer, fcFormatar, fcValorDigitado, fcCamposDoModelo, fcAlvos, fcSugestoes, fcCoeficientes, fcMontar, fcConferir };")();
const caminho = join(raiz, "..", "vicke-backend", "documentacao.js");
const S = existsSync(caminho) ? createRequire(import.meta.url)(caminho) : null;

const testes = []; let falhas = 0;
const teste = (nome, fn) => testes.push([nome, fn]);

// um galpão (item) com o projeto lido: 4 unidades
const projeto = { conjunto: { titulo: "Construção de 04 galpões comerciais", proprietario: "Empresa Exemplo Ltda", documentoProprietario: "11.222.333/0001-44",
  endereco: "Rua Exemplo", lote: "42", quadra: "M", loteamento: "Loteamento Exemplo", cidade: "Cidade Exemplo", uf: "SP", areaTerreno: 238.39, areaConstruidaTotal: 212.5046,
  autor: "Arquiteto Exemplo", registroAutor: "CAU A00000-0" },
  unidades: [{ nome: "Galpão 01", areaConstruida: 61.374, fracaoIdeal: 68.85003, fracaoPercentual: 28.88126 }, { nome: "Galpão 02", areaConstruida: 60.216, fracaoIdeal: 67.55097, fracaoPercentual: 28.33633 },
    { nome: "Galpão 03", areaConstruida: 45.8646, fracaoIdeal: 51.45141, fracaoPercentual: 21.58287 }, { nome: "Galpão 04", areaConstruida: 45.05, fracaoIdeal: 50.53759, fracaoPercentual: 21.19954 }] };
const doc = { itens: [{ id: "geral", nome: "Documentos gerais", entradas: [] }, { id: "g1", nome: "Galpão 1", entradas: [], projeto }, { id: "g2", nome: "Galpão 2", entradas: [] }], modelo: { id: "instituicao" } };
const cliente = { nome: "Empresa Exemplo Ltda", cpfCnpj: "11.222.333/0001-44", logradouro: "Rua do Cliente", numero: "20", bairro: "Centro", cidade: "Cidade Exemplo", estado: "SP", cep: "00000-000" };
const escritorio = { cidade: "Cidade Escritório", estado: "SP" };

teste("números em pt-BR: ler e mostrar", () => {
  assert.strictEqual(F.fcLer("61,374"), 61.374); assert.strictEqual(F.fcLer("1.234,56"), 1234.56); assert.strictEqual(F.fcLer("R$ 2.123,23"), 2123.23);
  assert.strictEqual(F.fcLer("28,88%"), 28.88); assert.strictEqual(F.fcLer("12.345"), 12345); assert.strictEqual(F.fcLer("abc"), null);
  assert.strictEqual(F.fcFormatar(0.288812, "fracao"), "0,28881"); assert.strictEqual(F.fcFormatar(238.39, "area_m2"), "238,39"); assert.strictEqual(F.fcFormatar(1234.5, "moeda"), "1.234,50");
  assert.strictEqual(F.fcValorDigitado("68,85003", "fracao_m2"), 68.85003); assert.strictEqual(F.fcValorDigitado("  ", "texto"), "");
});

teste("condomínios do serviço: o item com o projeto", () => {
  assert.deepStrictEqual(F.fcAlvos(doc), [{ id: "g1", nome: "Galpão 1" }]);
  assert.deepStrictEqual(F.fcAlvos({ itens: [{ id: "geral" }, { id: "a", nome: "A" }] }).map((a) => a.id), ["servico"]);
});

teste("sugestões: projeto, cadastro do cliente (mesmo CNPJ) e escritório", () => {
  const s = F.fcSugestoes({ doc, alvo: "g1", modeloId: "instituicao", cliente, escritorio });
  assert.deepStrictEqual(s.conj.endereco_imovel, { valor: "Rua Exemplo, Lote 42, Quadra M, Loteamento Exemplo", fonte: "projeto" });
  assert.strictEqual(s.conj.area_terreno.valor, 238.39);
  assert.strictEqual(s.conj.pessoa_tipo.valor, "pessoa_juridica");
  assert.strictEqual(s.conj.pessoa_endereco.fonte, "cadastro");
  // assina-se na cidade do imóvel (a do escritório só quando o imóvel não tem cidade)
  assert.strictEqual(s.conj.cidade_assinatura.valor, s.conj.cidade_uf.valor);
  assert.notStrictEqual(s.conj.cidade_uf.valor, "Cidade Escritório/SP");
  assert.strictEqual(s.conj.cidade_assinatura.valor, "Cidade Exemplo/SP");
  const pSem = { ...projeto, conjunto: { ...projeto.conjunto, cidade: "", uf: "" } };
  const semCidade = F.fcSugestoes({ doc: { ...doc, itens: doc.itens.map((i) => (i.id === "g1" ? { ...i, projeto: pSem } : i)) }, alvo: "g1", modeloId: "instituicao", cliente, escritorio });
  assert.strictEqual(semCidade.conj.cidade_assinatura.valor, "Cidade Escritório/SP");
  assert.strictEqual(s.conj.destinacao_empreendimento.valor, "comercial");
  assert.strictEqual(s.unidades.length, 4);
  // outro dono: o endereço do cliente não entra
  const s2 = F.fcSugestoes({ doc, alvo: "g1", modeloId: "instituicao", cliente: { ...cliente, cpfCnpj: "999" }, escritorio });
  assert.strictEqual(s2.conj.pessoa_endereco, undefined);
});

teste("coeficientes em 5 casas somam exatamente 1", () => {
  const c = F.fcCoeficientes([68.85003, 67.55097, 51.45141, 50.53759]);
  assert.deepStrictEqual(c, [0.28881, 0.28336, 0.21583, 0.212]);
  assert.strictEqual(Math.round(c.reduce((s, x) => s + x, 0) * 1e5), 1e5);
  const t = F.fcCoeficientes([1, 1, 1]);
  assert.strictEqual(Math.round(t.reduce((s, x) => s + x, 0) * 1e5), 1e5);
});

teste("montar: contas da NBR e o gravado vale mais que a sugestão", () => {
  const sug = F.fcSugestoes({ doc, alvo: "g1", modeloId: "instituicao", cliente, escritorio });
  let m = F.fcMontar({ ficha: {}, sugestoes: sug, modeloId: "instituicao" });
  const u1 = m.unidades[0].campos;
  assert.strictEqual(u1.unidade_indice.valor, 1);
  assert.strictEqual(u1.unidade_area_privativa_total.valor, 61.374);
  assert.strictEqual(u1.unidade_coeficiente.valor, 0.28881);
  assert.strictEqual(u1.unidade_fracao_percentual.valor, 28.88126); // o do projeto fica
  assert.strictEqual(u1.unidade_area_total, undefined); // sem área comum ainda
  assert.strictEqual(m.conj.numero_unidades.valor, 4);
  m = F.fcMontar({ ficha: { campos: { area_comum_real: 25.8854, area_terreno: 238.39 }, unidades: { "galpao 1": { unidade_area_descoberta: 2 } } }, sugestoes: sug, modeloId: "instituicao" });
  const v1 = m.unidades[0].campos;
  assert.strictEqual(v1.unidade_area_privativa_total.valor, 63.374);
  assert.strictEqual(v1.unidade_area_comum_rateada.valor, 7.476);
  assert.strictEqual(v1.unidade_area_total.valor, 70.85);
  assert.strictEqual(m.conj.area_comum_real.fonte, "voce");
  assert.ok(m.conj.area_real_global.valor > 0);
});

teste("conferência: faltas, frações, área x alvará, averbação", () => {
  const sug = F.fcSugestoes({ doc, alvo: "g1", modeloId: "instituicao", cliente, escritorio });
  let c = F.fcConferir(F.fcMontar({ ficha: {}, sugestoes: sug, modeloId: "instituicao" }), "instituicao");
  const r = (id) => c.regras.find((x) => x.id === id);
  assert.strictEqual(r("fracoes_somam_um").ok, true);
  assert.strictEqual(r("area_coberta_igual_alvara").ok, true);
  assert.ok(c.faltam.some((f) => f.id === "matricula_numero"));
  assert.ok(c.faltam.some((f) => f.id === "unidade_composicao" && f.unidade === "Galpão 01"));
  assert.ok(!c.faltam.some((f) => f.id === "cub_valor")); // é da incorporação
  const ficha = { campos: { area_aprovada: 200, construcao_averbada: "nao", alvara_numero: "12.345", alvara_data: "2026-01-01" }, unidades: { "galpao 2": { unidade_coeficiente: 0.3 } } };
  c = F.fcConferir(F.fcMontar({ ficha, sugestoes: sug, modeloId: "instituicao" }), "instituicao");
  assert.strictEqual(r("area_coberta_igual_alvara").ok, false);
  assert.strictEqual(r("habite_se_e_cnd_obra").ok, false);
  assert.strictEqual(r("alvara_sem_separador_milhar").ok, false);
  assert.strictEqual(r("formato_data_brasileiro").ok, false);
  assert.strictEqual(r("fracoes_somam_um").ok, null); // um coeficiente digitado: as outras unidades ficam sem
});

teste("conferência: confrontação pela área comum e vagas no 3.8.3 (alertas)", () => {
  const sug = F.fcSugestoes({ doc, alvo: "g1", modeloId: "incorporacao", cliente, escritorio });
  const m0 = F.fcMontar({ ficha: {}, sugestoes: sug, modeloId: "incorporacao" });
  const chaves = m0.unidades.map((u) => u.chave);
  const ficha = { campos: { vagas_total: 4 }, unidades: { [chaves[0]]: { unidade_confrontacoes: "Frente para a Rua das Flores; fundos com o lote 3" }, [chaves[1]]: { unidade_confrontacoes: "Frente para a área de uso comum; fundos com o lote 3" } } };
  let c = F.fcConferir(F.fcMontar({ ficha, sugestoes: sug, modeloId: "incorporacao" }), "incorporacao");
  const r = (id) => c.regras.find((x) => x.id === id);
  assert.deepStrictEqual([r("confrontacao_pela_area_comum").ok, r("confrontacao_pela_area_comum").gravidade], [false, "alerta"]);
  assert.ok(r("confrontacao_pela_area_comum").texto.includes("confronta com a via"), r("confrontacao_pela_area_comum").texto);
  assert.deepStrictEqual([r("vagas_no_campo_correto").ok, r("vagas_no_campo_correto").gravidade], [false, "alerta"]);
  c = F.fcConferir(F.fcMontar({ ficha: { ...ficha, campos: { vagas_total: 4, vagas_area_comum: 4 }, unidades: { [chaves[0]]: { unidade_confrontacoes: "Frente para a área comum" } } }, sugestoes: sug, modeloId: "incorporacao" }), "incorporacao");
  assert.strictEqual(r("confrontacao_pela_area_comum").ok, true);
  assert.strictEqual(r("vagas_no_campo_correto").ok, true);
  c = F.fcConferir(F.fcMontar({ ficha: { campos: { vagas_total: 2, vagas_area_comum: 3 } }, sugestoes: sug, modeloId: "incorporacao" }), "incorporacao");
  assert.strictEqual(r("vagas_no_campo_correto").gravidade, "bloqueia");
  // prazo da prenotação: vencido bloqueia, perto de vencer alerta
  const comPrazo = (pz, hoje) => F.fcConferir(F.fcMontar({ ficha: { campos: { prenotacao_prazo: pz } }, sugestoes: sug, modeloId: "incorporacao" }), "incorporacao", { hoje }).regras.find((x) => x.id === "prenotacao_prazo_vivo");
  assert.deepStrictEqual([comPrazo("20/10/2026", "2026-10-25").gravidade, comPrazo("20/10/2026", "2026-10-25").ok], ["bloqueia", false]);
  assert.deepStrictEqual([comPrazo("20/10/2026", "2026-10-17").gravidade, comPrazo("20/10/2026", "2026-10-17").ok], ["alerta", false]);
  assert.strictEqual(comPrazo("20/10/2026", "2026-10-01").ok, true);
  // instituição não tem o campo 3.8.3 na ficha: não cobra
  c = F.fcConferir(F.fcMontar({ ficha: { campos: { vagas_total: 4 } }, sugestoes: F.fcSugestoes({ doc, alvo: "g1", modeloId: "instituicao", cliente, escritorio }), modeloId: "instituicao" }), "instituicao");
  assert.strictEqual(r("vagas_no_campo_correto"), undefined);
});

teste("campos novos: marcadores, vaga por unidade, cônjuge, frações em m² e titulares", () => {
  const sug = F.fcSugestoes({ doc, alvo: "g1", modeloId: "instituicao", cliente, escritorio });
  let m = F.fcMontar({ ficha: {}, sugestoes: sug, modeloId: "instituicao" });
  assert.deepStrictEqual([m.conj.eh_instituicao.valor, m.conj.eh_incorporacao.valor, m.conj.pessoa_pj.valor, m.conj.tem_vagas.valor], ["sim", "nao", "sim", "nao"]);
  assert.strictEqual(m.conj.proprietarios_quantidade.valor, 1);
  assert.strictEqual(m.conj.pessoa_fracao_titularidade.valor, 1);
  assert.ok(!F.fcCamposDoModelo("instituicao").some((c) => c.id === "pessoa_pj"));
  assert.ok(F.fcCamposDoModelo("instituicao").some((c) => c.id === "md_fundacoes"));
  assert.ok(!F.fcCamposDoModelo("incorporacao").some((c) => c.id === "prazo_carencia_existe"));
  assert.strictEqual(F.fcMontar({ ficha: { campos: { prazo_carencia: "01/06/2027" } }, sugestoes: sug, modeloId: "incorporacao" }).conj.prazo_carencia_existe.valor, "sim");
  assert.strictEqual(m.conj.prazo_carencia_existe.valor, "nao");
  // a lista de valores vem do JSON do agente
  assert.deepStrictEqual(F.DC_CAMPOS.find((c) => c.id === "forma_instrumento").valores, ["escritura_publica", "instrumento_particular"]);
  let c = F.fcConferir(m, "instituicao");
  const r = (id) => c.regras.find((x) => x.id === id);
  assert.strictEqual(r("fracoes_m2_somam_terreno").ok, true);
  // sem dizer se tem vaga: falta; com "não", os campos da vaga não são cobrados
  assert.ok(c.faltam.some((f) => f.id === "unidade_tem_vaga" && f.unidade === "Galpão 01"));
  const semVaga = {}; ["galpao 1", "galpao 2", "galpao 3", "galpao 4"].forEach((k) => { semVaga[k] = { unidade_tem_vaga: "nao" }; });
  c = F.fcConferir(F.fcMontar({ ficha: { unidades: semVaga }, sugestoes: sug, modeloId: "instituicao" }), "instituicao");
  assert.ok(!c.faltam.some((f) => /vaga/.test(f.id)));
  // pessoa física casada: cônjuge assina, salvo separação total
  const pf = { pessoa_tipo: "pessoa_fisica", pessoa_cpf_cnpj: "111.222.333-44", pessoa_estado_civil: "casado", pessoa_regime_bens: "comunhao_parcial" };
  c = F.fcConferir(F.fcMontar({ ficha: { campos: pf }, sugestoes: sug, modeloId: "instituicao" }), "instituicao");
  assert.strictEqual(r("conjuge_assina_quando_pf_casada").ok, false);
  c = F.fcConferir(F.fcMontar({ ficha: { campos: { ...pf, conjuge_nome: "Cônjuge", conjuge_cpf: "555.666.777-88" } }, sugestoes: sug, modeloId: "instituicao" }), "instituicao");
  assert.strictEqual(r("conjuge_assina_quando_pf_casada").ok, true);
  c = F.fcConferir(F.fcMontar({ ficha: { campos: { ...pf, pessoa_regime_bens: "separacao_convencional" } }, sugestoes: sug, modeloId: "instituicao" }), "instituicao");
  assert.strictEqual(r("conjuge_assina_quando_pf_casada").ok, true);
  // mais de um titular: alerta
  c = F.fcConferir(F.fcMontar({ ficha: { campos: { proprietarios_quantidade: 2 } }, sugestoes: sug, modeloId: "instituicao" }), "instituicao");
  assert.strictEqual(r("titulares_assinam_todos").ok, false);
  assert.ok(c.faltam.some((f) => f.id === "pessoa_fracao_titularidade") === false); // não é obrigatório
});

if (S) teste("servidor: gravar a ficha, apagar campo, só o escritório", () => {
  const ctxE = { perfil: "escritorio", usuarioId: "u1", nome: "Escritório", agora: "2026-12-04T10:00:00Z" };
  let r = S.aplicarNaDocumentacao(doc, { acao: "gravarFicha", alvo: "g1", campos: { matricula_numero: "12.345", area_comum_real: 25.8854, "x-y": 1 }, unidades: { "galpao 1": { unidade_composicao: "salão e sanitário" } } }, ctxE);
  assert.deepStrictEqual(r.doc.fichas.g1.campos, { matricula_numero: "12.345", area_comum_real: 25.8854 });
  assert.strictEqual(r.doc.fichas.g1.unidades["galpao 1"].unidade_composicao, "salão e sanitário");
  r = S.aplicarNaDocumentacao(r.doc, { acao: "gravarFicha", alvo: "g1", campos: { matricula_numero: "" }, unidades: { "galpao 1": { unidade_composicao: "" } } }, ctxE);
  assert.deepStrictEqual(r.doc.fichas.g1.campos, { area_comum_real: 25.8854 });
  assert.strictEqual(r.doc.fichas.g1.unidades["galpao 1"], undefined);
  assert.strictEqual(S.aplicarNaDocumentacao(doc, { acao: "gravarFicha", alvo: "zz", campos: {} }, ctxE).status, 400);
  assert.strictEqual(S.aplicarNaDocumentacao(doc, { acao: "gravarFicha", alvo: "servico", campos: { a: "1" } }, ctxE).doc.fichas.servico.campos.a, "1");
  assert.strictEqual(S.aplicarNaDocumentacao(doc, { acao: "gravarFicha", alvo: "g1", campos: {} }, { ...ctxE, perfil: "cliente" }).status, 403);
});

for (const [nome, fn] of testes) {
  try { await fn(); console.log("  ok   " + nome); }
  catch (e) { falhas++; console.log("  FALHOU " + nome + "\n         " + e.message); }
}
console.log(`\n${testes.length - falhas}/${testes.length} passaram${S ? "" : " (sem o documentacao.js ao lado)"}`);
process.exit(falhas ? 1 : 0);
