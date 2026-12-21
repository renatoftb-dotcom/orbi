// Investidores do empreendimento (investidores.jsx) — node puro, sem framework.
//   node investidores.test.mjs
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import assert from "assert";

const raiz = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(raiz, "src", "modules", "investidores.jsx"), "utf8");
const a = src.indexOf("// ── Investidores: parte pura"), b = src.indexOf("// ── Investidores: fim da parte pura");
if (a < 0 || b < 0) throw new Error("marcadores da parte pura não encontrados");
const M = new Function(src.slice(a, b) + `
  return { valorPorExtenso, dataPorExtenso, mtSomarMeses, mtDias, mutuoVencimento, mutuoQuitacaoEm, mutuoResumo, mutuoTotais,
    documentoDoContrato, documentoDaNota, mutuoPendencias, mtDocSemMarcas, mtFaltasDoDocumento, novoInvestidor, clienteComInvestidor, clienteSemInvestidor, mtValor, curvaDoMutuo, resumoDaPrestacaoDoInvestidor, mutuoInicio };`)();

// o painel do portal: a escolha do módulo e o link de baixar
const fatia = (de, ate) => { const i = src.indexOf(de), j = src.indexOf(ate, i); if (i < 0 || j < 0) throw new Error("trecho não encontrado: " + de); return src.slice(i, j); };
const P = new Function(fatia("function mtModulosFuturos", "// Os números e gráficos da última prestação") + fatia("function mtLinkParaBaixar", "// ── O portal do investidor")
  + fatia("function mtFFRealizado", "// A relação de custo por nota de uma conta")
  + fatia("// CPF com os dígitos conferidos", "// O link curto do papel")
  + "\nreturn { mtVistaDoPainel, mtEscolhaInicial, mtLinkParaBaixar, mtFFRealizado, mtFFPorEtapa, mtModulosFuturos, mtSomarVistas, mtDadosQueFaltam, mtComDadosDoPortal, mtComAcoesDoPortal, mtDadosNovos, mtCpfValido, mtMascaraCpf, mtMascaraTelefone, mtMascaraCep, mtMascaraRg, mtPartesDoRg, mtRgDasPartes, mtEnderecoDasPartes };")();

const testes = [];
const teste = (nome, fn) => testes.push([nome, fn]);

// o eixo do gráfico do mútuo (usa as datas da parte pura)
const G = new Function(src.slice(a, b) + fatia("const MT_MESES_CURTOS", "function GraficoDoMutuo") + "\nreturn { mtMesesDoEixo, mtDataNoEixo, curvaDoMutuo, mutuoQuitacaoEm };")();
teste("gráfico do mútuo: meses no eixo e o saldo da data tocada", () => {
  assert.deepStrictEqual(G.mtMesesDoEixo("2026-11-30", "2027-05-30", 10).map((m) => m.rotulo), ["dez/26", "jan/27", "fev/27", "mar/27", "abr/27", "mai/27"]);
  assert.deepStrictEqual(G.mtMesesDoEixo("2026-11-30", "2027-05-30", 3).map((m) => m.rotulo), ["dez/26", "fev/27", "abr/27"]);
  assert.deepStrictEqual(G.mtMesesDoEixo("2026-12-01", "2026-12-20", 6), []);
  const inv = { valor: 50000, dataCredito: "2026-11-30" };
  const c = G.curvaDoMutuo(inv, "2026-12-03");
  assert.strictEqual(G.mtDataNoEixo(c, 0), "2026-11-30");
  assert.strictEqual(G.mtDataNoEixo(c, 1), c.fim);
  assert.strictEqual(G.mtDataNoEixo(c, -3), "2026-11-30", "fora do eixo fica na ponta");
  const meio = G.mtDataNoEixo(c, 0.5);
  const q = G.mutuoQuitacaoEm(inv, meio);
  assert.strictEqual(q.dias, Math.round(c.dias / 2));
  assert.strictEqual(q.total, 50000 + Math.round(50000 * 0.15 * q.dias / 180 * 100) / 100);
});
const texto = (doc) => doc.blocos.map((x) => x.x || (x.runs || []).map((r) => r.x).join("") || (x.linhas || []).join(" ")).join("\n");

teste("valor por extenso", () => {
  assert.strictEqual(M.valorPorExtenso(57500), "cinquenta e sete mil e quinhentos reais");
  assert.strictEqual(M.valorPorExtenso(100000), "cem mil reais");
  assert.strictEqual(M.valorPorExtenso(115000), "cento e quinze mil reais");
  assert.strictEqual(M.valorPorExtenso(1234.56), "mil duzentos e trinta e quatro reais e cinquenta e seis centavos");
  assert.strictEqual(M.valorPorExtenso(1), "um real");
  assert.strictEqual(M.valorPorExtenso(0.5), "cinquenta centavos");
  assert.strictEqual(M.valorPorExtenso(2000000), "dois milhões de reais");
  assert.strictEqual(M.valorPorExtenso(1250300), "um milhão duzentos e cinquenta mil e trezentos reais");
  assert.strictEqual(M.valorPorExtenso(80021), "oitenta mil e vinte e um reais");
});

teste("datas: 6 meses do crédito, prorrogação de até 2 meses, fim de mês", () => {
  assert.strictEqual(M.mtSomarMeses("2026-08-31", 6), "2027-02-28");
  assert.strictEqual(M.dataPorExtenso("2026-12-01"), "1 de dezembro de 2026");
  assert.deepStrictEqual(M.mutuoVencimento({ dataCredito: "2026-12-10" }), { original: "2027-06-10", final: "2027-06-10" });
  assert.deepStrictEqual(M.mutuoVencimento({ dataCredito: "2026-12-10", prorrogacaoMeses: 2 }), { original: "2027-06-10", final: "2027-08-10" });
  assert.deepStrictEqual(M.mutuoVencimento({ dataCredito: "2026-12-10", prorrogacaoMeses: 5 }).final, "2027-08-10", "no máximo 8 meses");
  assert.deepStrictEqual(M.mutuoVencimento({}), { original: "", final: "" });
});

teste("remuneração: 15% fixo; quitação antecipada proporcional a 180 dias, nunca acima de 15%", () => {
  const inv = { valor: 100000, dataCredito: "2026-12-01" };
  const q90 = M.mutuoQuitacaoEm(inv, M.mtSomarMeses("2026-12-01", 0).replace("2026-12-01", "2027-03-01"));
  assert.strictEqual(q90.dias, 90);
  assert.strictEqual(q90.pct, 7.5);
  assert.deepStrictEqual([q90.remuneracao, q90.total], [7500, 107500]);
  const tarde = M.mutuoQuitacaoEm(inv, "2027-07-20");
  assert.deepStrictEqual([tarde.pct, tarde.total], [15, 115000]);
  const r = M.mutuoResumo(inv, "2027-01-15");
  assert.deepStrictEqual([r.valor, r.remuneracao, r.total, r.vencimento, r.situacao, r.diasRestantes], [100000, 15000, 115000, "2027-06-01", "ativo", 137]);
  assert.strictEqual(M.mutuoResumo(inv, "2027-06-02").situacao, "vencido");
  assert.strictEqual(M.mutuoResumo({ valor: 1000 }, "2027-01-01").situacao, "aguardando");
  assert.strictEqual(M.mutuoResumo({ ...inv, quitadoEm: "2027-05-01", valorQuitado: "113.750,00" }, "2027-06-10").valorQuitado, 113750);
});

teste("totais do empreendimento", () => {
  const t = M.mutuoTotais([{ valor: 100000, dataCredito: "2026-12-01" }, { valor: 50000 }, { valor: 20000, dataCredito: "2026-10-01", quitadoEm: "2027-03-01" }], "2027-01-10");
  assert.deepStrictEqual([t.captado, t.aPagar, t.proximoVencimento, t.investidores], [120000, 115000, "2027-06-01", 3]);
});

teste("contrato preenchido: partes, valor, conta, data; sem fiador não sai a cláusula do fiador", () => {
  const cfg = { sedeEndereco: "Rua Exemplo, 100, Cidade/UF", administradorCpf: "000.000.000-00", administradorRg: "00.000.000-0", matricula: "1234", registroIncorporacao: "5", averbacaoAfetacao: "6",
    cnpjAfetacao: "00.000.000/0001-00", contaDeposito: { banco: "Banco Exemplo", agencia: "0001", conta: "12345-6", pixTipo: "CNPJ", pixChave: "11.111.111/0001-11" }, contatoMutuaria: "contato@exemplo.com" };
  const inv = { nome: "Fulano de Tal", nacionalidade: "brasileiro", estadoCivil: "casado", profissao: "engenheiro", rg: "11.111.111-1", cpf: "111.111.111-11",
    endereco: "Rua Teste, 1", email: "fulano@exemplo.com", valor: 100000, dataContrato: "2026-12-01", contaDevolucao: { banco: "Banco B", agencia: "2", conta: "3" } };
  const t = texto(M.documentoDoContrato(inv, cfg));
  assert.ok(t.includes("MUTUANTE: FULANO DE TAL, brasileiro, casado, engenheiro, portador(a) do RG nº 11.111.111-1"), t.slice(0, 600));
  assert.ok(t.includes("R$ 100.000,00 (cem mil reais)"));
  assert.ok(t.includes("banco Banco Exemplo, agência 0001, conta 12345-6"));
  // a conta para o depósito é a do escritório, com o PIX
  assert.ok(t.includes("para a conta corrente de titularidade da MUTUÁRIA: banco Banco Exemplo, agência 0001, conta 12345-6, ou por PIX na chave CNPJ 11.111.111/0001-11"), t.slice(t.indexOf("Cláusula 1"), t.indexOf("Cláusula 1") + 400));
  assert.ok(t.includes("nota promissória no valor de R$ 115.000,00"));
  assert.ok(t.includes("Jacarezinho/PR, 1 de dezembro de 2026."));
  assert.ok(t.includes("MUTUANTE fulano@exemplo.com; MUTUÁRIA contato@exemplo.com"));
  assert.ok(!t.includes("INTERVENIENTE GARANTIDOR"));
  assert.ok(!t.includes("cede fiduciariamente"));
  assert.ok(!t.includes("[ ]"));
  assert.deepStrictEqual(M.mutuoPendencias(inv, cfg), []);
  // com fiador e unidade em garantia, as cláusulas aparecem numeradas
  const doc2 = M.documentoDoContrato({ ...inv, garantidor: { nome: "Beltrano", qualificacao: "brasileiro, solteiro", cpf: "222" }, unidadeGarantia: "Casa 03" }, cfg);
  const lis = doc2.blocos.filter((x) => x.t === "li").map((x) => x.n);
  assert.deepStrictEqual(lis, [1, 2, 3]);
  assert.ok(texto(doc2).includes("INTERVENIENTE GARANTIDOR: BELTRANO"));
  // em branco: na tela, marcado com o nome do campo (amarelo); no PDF/Word, linha para preencher à mão
  const docVazio = M.documentoDoContrato({ nome: "X", valor: 0 }, {});
  assert.ok(texto(docVazio).includes("R$ \u0001valor do investimento\u0002, em dinheiro"));
  assert.ok(texto(M.mtDocSemMarcas(docVazio)).includes("R$ ____________, em dinheiro") && !/\u0001/.test(texto(M.mtDocSemMarcas(docVazio))));
  const faltas = M.mtFaltasDoDocumento(docVazio);
  assert.ok(["valor do investimento", "RG", "CPF", "endereço", "banco do investidor", "conta do investidor", "endereço da sede"].every((x) => faltas.includes(x)), faltas.join(" | "));
  assert.deepStrictEqual(M.mtFaltasDoDocumento(M.documentoDoContrato(inv, cfg)), []);
  // a nota sem valor: marcado; com valor, o total com 15% por extenso
  assert.ok(M.mtFaltasDoDocumento(M.documentoDaNota({ nome: "X" }, {})).includes("valor do investimento"));
  assert.ok(M.mutuoPendencias({ nome: "X" }, {}).includes("CPF do investidor"));
});

teste("procurador da mutuária: representa e assina o contrato e a nota", () => {
  const cfg = { sedeEndereco: "Rua Exemplo, 100", administradorCpf: "000.000.000-00", procuradorNome: "Procurador Exemplo", procuradorCpf: "111.111.111-11" };
  const inv = { nome: "Fulano", valor: 1000, dataCredito: "2026-12-01" };
  const t = texto(M.documentoDoContrato(inv, cfg));
  assert.ok(t.includes("neste ato representada por seu procurador, PROCURADOR EXEMPLO e inscrito no CPF sob o nº 111.111.111-11, nos termos da procuração outorgada por seu sócio administrador, LEONARDO DIBA GONÇALVES PADOVAN"), t.slice(0, 900));
  assert.ok(t.includes("PROCURADOR EXEMPLO — Procurador — CPF 111.111.111-11"));
  assert.ok(texto(M.documentoDaNota(inv, cfg)).includes("PROCURADOR EXEMPLO — Procurador — CPF 111.111.111-11"));
  assert.ok(!M.mutuoPendencias(inv, { ...cfg, administradorCpf: "" }).includes("CPF do sócio administrador"));
  assert.ok(M.mutuoPendencias(inv, { ...cfg, procuradorCpf: "" }).includes("CPF do procurador"));
  // foro e testemunhas (o escritório define)
  assert.ok(t.includes("foro da Comarca de Jacarezinho/PR") && t.includes("1. Nome: ______") && t.includes("na presença de 2 (duas) testemunhas"));
  const tF = texto(M.documentoDoContrato(inv, { ...cfg, foro: "Ourinhos/SP", testemunha1: { nome: "Testemunha Um", cpf: "333" } }));
  assert.ok(tF.includes("foro da Comarca de Ourinhos/SP") && tF.includes("1. Nome: TESTEMUNHA UM") && tF.includes("CPF 333") && tF.includes("2. Nome: ______"));
  const tS = texto(M.documentoDoContrato(inv, { ...cfg, testemunhas: "sem" }));
  assert.ok(!tS.includes("Testemunhas") && !tS.includes("1. Nome") && tS.includes("art. 784, III e § 4º") && tS.includes("assinam este contrato eletronicamente."));
  const tL = texto(M.documentoDoContrato({ ...inv, dataContrato: "2026-12-07" }, { ...cfg, localAssinatura: "Ourinhos/SP" }));
  assert.ok(tL.includes("Ourinhos/SP, 7 de dezembro de 2026.") && tL.includes("Registro de Imóveis de Jacarezinho/PR"));
  const nL = texto(M.documentoDaNota({ ...inv, dataContrato: "2026-12-07" }, { localAssinatura: "Ourinhos/SP" }));
  assert.ok(nL.includes("Lugar de pagamento: Ourinhos/SP.") && nL.includes("Local e data de emissão: Ourinhos/SP, 7 de dezembro de 2026."));
  // a escolha de quem assina: representante legal mesmo com procurador cadastrado
  const tAdm = texto(M.documentoDoContrato(inv, { ...cfg, assinaPor: "administrador", administradorRg: "00.000.000-0" }));
  assert.ok(tAdm.includes("representada por seu sócio administrador, LEONARDO DIBA GONÇALVES PADOVAN") && !tAdm.includes("PROCURADOR EXEMPLO"));
  assert.ok(texto(M.documentoDaNota(inv, { ...cfg, assinaPor: "administrador" })).includes("LEONARDO DIBA GONÇALVES PADOVAN — Sócio Administrador — CPF 000.000.000-00"));
  assert.ok(M.mutuoPendencias(inv, { sedeEndereco: "x", assinaPor: "procurador" }).includes("nome do procurador"));
  // sem procurador, continua o sócio administrador
  assert.ok(texto(M.documentoDoContrato(inv, { administradorCpf: "000.000.000-00" })).includes("representada por seu sócio administrador"));
});

teste("nota promissória: valor com 15%, vencimento 6 meses após o crédito, aval só se houver", () => {
  const inv = { nome: "Fulano", cpf: "111", valor: 100000, dataContrato: "2026-12-01", dataCredito: "2026-12-03" };
  const t = texto(M.documentoDaNota(inv, {}));
  assert.ok(t.includes("Vencimento: 3 de junho de 2027"));
  assert.ok(t.includes("R$ 115.000,00 (cento e quinze mil reais)"));
  assert.ok(!t.includes("Avalista"));
  assert.ok(texto(M.documentoDaNota({ ...inv, avalista: { nome: "Ciclano", cpf: "9" } }, {})).includes("Avalista: CICLANO"));
});

teste("cadastro: inclui, troca e tira investidor no empreendimento", () => {
  const c0 = { id: "e1", nome: "Empreendimento Exemplo" };
  const inv = { ...M.novoInvestidor("o1", () => "i1"), nome: "Fulano", valor: "57.500,00", prorrogacaoMeses: 9 };
  const c1 = M.clienteComInvestidor(c0, inv);
  assert.deepStrictEqual([c1.investidores.length, c1.investidores[0].valor, c1.investidores[0].prorrogacaoMeses], [1, 57500, 2]);
  const c2 = M.clienteComInvestidor(c1, { ...c1.investidores[0], nome: "Fulano de Tal" });
  assert.deepStrictEqual([c2.investidores.length, c2.investidores[0].nome], [1, "Fulano de Tal"]);
  assert.strictEqual(M.clienteSemInvestidor(c2, "i1").investidores.length, 0);
});

teste("saldo no tempo: do valor investido ao resgate, parado depois dos 180 dias; última prestação do módulo", () => {
  const inv = { valor: 100000, dataCredito: "2026-12-01", prorrogacaoMeses: 2 };
  const c = M.curvaDoMutuo(inv, "2027-03-01");
  assert.deepStrictEqual(c.pontos.map((p) => [p.data, p.saldo]), [["2026-12-01", 100000], ["2027-05-30", 115000], ["2027-08-01", 115000]]);
  assert.deepStrictEqual([c.hoje.data, c.hoje.saldo], ["2027-03-01", 107500]);
  assert.strictEqual(M.curvaDoMutuo({ valor: 1 }, "2027-01-01"), null);
  const cli = { resumosPrestacao: { o1: { geradaEm: "2026-12-01T10:00:00Z", nome: "M1" }, todos: { geradaEm: "2026-12-05T10:00:00Z", nome: "Todos" }, o2: { geradaEm: "2026-12-09T10:00:00Z", nome: "M2" } } };
  assert.strictEqual(M.resumoDaPrestacaoDoInvestidor(cli, "o1").nome, "Todos");
  assert.strictEqual(M.resumoDaPrestacaoDoInvestidor(cli, "").nome, "M2");
  assert.strictEqual(M.resumoDaPrestacaoDoInvestidor({}, "o1"), null);
  // a prestação gerada vale mais que os números automáticos, mesmo mais novos
  const cli2 = { resumosPrestacao: { o1: { geradaEm: "2026-12-01T10:00:00Z", nome: "Prestação", origem: "prestacao" }, "auto:o1": { geradaEm: "2026-12-20T10:00:00Z", nome: "Auto", origem: "auto" } } };
  // os números automáticos mais novos que a prestação passam na frente (o escritório lançou depois)
  assert.strictEqual(M.resumoDaPrestacaoDoInvestidor(cli2, "o1").nome, "Auto");
  assert.strictEqual(M.resumoDaPrestacaoDoInvestidor({ resumosPrestacao: { ...cli2.resumosPrestacao, "auto:o1": { ...cli2.resumosPrestacao["auto:o1"], geradaEm: "2026-11-20T10:00:00Z" } } }, "o1").nome, "Prestação", "prestação mais nova vale");
  // sem prestação, o automático
  assert.strictEqual(M.resumoDaPrestacaoDoInvestidor({ resumosPrestacao: { "auto:o1": cli2.resumosPrestacao["auto:o1"] } }, "o1").nome, "Auto");
  // automático antigo, gravado na chave da obra, conta como automático
  assert.strictEqual(M.resumoDaPrestacaoDoInvestidor({ resumosPrestacao: { o1: { geradaEm: "2026-12-20T10:00:00Z", nome: "Velho", origem: "auto" }, todos: { geradaEm: "2026-11-01T10:00:00Z", nome: "Todos" } } }, "o1").nome, "Velho");
});

teste("sem o crédito informado, o prazo conta do lançamento no sistema; com ele, do crédito", () => {
  const inv = { valor: 50000, criadoEm: "2026-12-01T14:00:00.000Z" };
  assert.strictEqual(M.mutuoInicio(inv), "2026-12-01");
  const r = M.mutuoResumo(inv, "2026-12-01");
  assert.deepStrictEqual([r.vencimento, r.situacao, r.inicioPeloCredito], ["2027-06-01", "ativo", false]);
  assert.strictEqual(M.mutuoResumo({ ...inv, dataCredito: "2026-12-10" }, "2026-12-05").situacao, "aguardando");
  assert.strictEqual(M.mutuoResumo({ ...inv, dataCredito: "2026-12-10" }, "2026-12-11").vencimento, "2027-06-10");
  assert.strictEqual(M.mutuoResumo({ valor: 1 }, "2026-12-01").situacao, "aguardando");
  // com a data do contrato e sem o crédito: o resgate conta do contrato
  assert.strictEqual(M.mutuoResumo({ ...inv, dataContrato: "2026-12-17" }, "2026-12-20").vencimento, "2027-06-17");
  assert.strictEqual(M.mutuoResumo({ ...inv, dataContrato: "2026-12-17", dataCredito: "2026-12-20" }, "2026-12-21").vencimento, "2027-06-20");
  assert.strictEqual(M.novoInvestidor("o1", () => "x").dataContrato.length, 10);
});

let ok = 0, falhou = 0;
teste("portal: o investidor escolhe o módulo e vê todos os números dele", () => {
  const ff = (r) => ({ regime: "caixa", total: { estimado: 100, realizado: r, aPagar: 0, saldo: 100 - r }, blocos: [] });
  const resumo = { nome: "Jacarezinho — todos", ff: ff(45), cm: { meses: [1] }, rm: { meses: [1], total: { recebido: 9 } }, fc: { linhas: [] }, contratos: [{ unidade: "A" }, { unidade: "B" }],
    modulos: [{ id: "m1", nome: "Módulo 1", recebido: 7 }, { id: "m2", nome: "Módulo 2", recebido: 2 }],
    porModulo: { m1: { nome: "Módulo 1", ff: ff(40), cm: { meses: [2] }, rm: null, fc: { linhas: [3] }, contratos: [{ unidade: "A" }] } },
    ffModulos: { m1: { nome: "Módulo 1", ff: ff(40) }, m2: { nome: "Módulo 2", ff: ff(5) } } };
  // abre no módulo dele
  assert.strictEqual(P.mtEscolhaInicial(resumo, "m1"), "m1");
  assert.strictEqual(P.mtEscolhaInicial(resumo, ""), "todos");
  assert.strictEqual(P.mtEscolhaInicial({ ...resumo, modulos: [resumo.modulos[0]] }, "m1"), "todos");
  // empreendimento inteiro
  const t = P.mtVistaDoPainel(resumo, "todos");
  assert.deepStrictEqual([t.ff.total.realizado, t.contratos.length, t.todos], [45, 2, true]);
  // módulo 1: tudo do módulo
  const m1 = P.mtVistaDoPainel(resumo, "m1");
  assert.deepStrictEqual([m1.ff.total.realizado, m1.cm.meses[0], m1.fc.linhas[0], m1.contratos.length, m1.completo, m1.nome], [40, 2, 3, 1, true, "Módulo 1"]);
  // módulo 2 de prestação antiga: só o físico-financeiro e a linha do quadro
  const m2 = P.mtVistaDoPainel(resumo, "m2");
  assert.deepStrictEqual([m2.ff.total.realizado, m2.cm, m2.fc, m2.contratos.length, m2.completo, m2.linha.recebido], [5, null, null, 0, false, 2]);
  // prestação mais antiga: módulo só com a linha do quadro → os totais dela
  const m3 = P.mtVistaDoPainel({ ...resumo, modulos: [...resumo.modulos, { id: "m3", nome: "Módulo 3", estimado: 80, realizado: 20, recebido: 0 }] }, "m3");
  assert.deepStrictEqual([m3.ff.total.estimado, m3.ff.total.realizado, m3.ff.total.saldo, m3.ff.blocos.length, m3.completo], [80, 20, 60, 0, false]);
  // completado com os números automáticos do módulo: traz a data
  const m4 = P.mtVistaDoPainel({ ...resumo, porModulo: { m1: { ...resumo.porModulo.m1, atualizadoEm: "2026-12-02T10:00:00Z" } } }, "m1");
  assert.strictEqual(m4.atualizadoEm, "2026-12-02T10:00:00Z");
});

teste("portal: físico-financeiro com realizado = pago + a pagar, sem o grupo fora do custo", () => {
  const f = P.mtFFRealizado({ regime: "caixa", total: { estimado: 1000, realizado: 300, aPagar: 50, saldo: 650 },
    blocos: [{ titulo: "Materiais", noTotal: true, estimado: 600, realizado: 250, aPagar: 50, linhas: [{ conta: "Material", estimado: 600, realizado: 250, aPagar: 50 }] },
      { titulo: "Receitas", noTotal: false, estimado: 9, realizado: 9 }] });
  assert.deepStrictEqual(f.total, { estimado: 1000, realizado: 350, saldo: 650, falta: 300, acima: 0, projetado: 650 });
  assert.deepStrictEqual(f.blocos.map((b) => [b.titulo, b.realizado, b.saldo]), [["Materiais", 300, 300]]);
  assert.deepStrictEqual(f.blocos[0].linhas[0], { conta: "Material", estimado: 600, realizado: 300, saldo: 300, falta: 300, acima: 0 });
  assert.strictEqual(P.mtFFRealizado(null), null);
});

teste("portal: o que falta é o que cada conta ainda tem por gastar — o que estourou numa não abate a outra", () => {
  const f = P.mtFFRealizado({ regime: "caixa", total: { estimado: 1000, realizado: 800, aPagar: 0 },
    blocos: [{ titulo: "Materiais", noTotal: true, estimado: 700, realizado: 450, linhas: [
      { conta: "Material", estimado: 700, realizado: 300 }, { conta: "Frete", estimado: 0, realizado: 150 }] },
      { titulo: "Mão de obra", noTotal: true, estimado: 300, realizado: 350, linhas: [
        { conta: "Empreiteiro", estimado: 200, realizado: 350 }, { conta: "Pintor", estimado: 100, realizado: 0 }] }] });
  // estimado − realizado daria 200; falta de verdade: 400 do material + 100 do pintor
  assert.strictEqual(f.total.saldo, 200);
  assert.strictEqual(f.total.falta, 500);
  assert.strictEqual(f.total.acima, 300);
  assert.strictEqual(f.total.projetado, 1300);
});

teste("portal: o que não é \"Módulo N\" (Lotes Alvará, Infraestrutura) vira \"Módulos Futuros\", somado", () => {
  const ff = (e, r, linhas) => ({ regime: "caixa", total: { estimado: e, realizado: r, aPagar: 0, saldo: e - r }, blocos: [{ titulo: "MATERIAL", noTotal: true, estimado: e, realizado: r, aPagar: 0, saldo: e - r, linhas }] });
  const resumo = {
    modulos: [{ id: "m1", nome: "Módulo 1", inicio: "2026-06-01", estimado: 300, realizado: 150 }, { id: "la", nome: "Lotes Alvará", estimado: 100, realizado: 40, recebido: 0 },
      { id: "inf", nome: "Infraestrutura", estimado: 50, realizado: 10, recebido: 0 }, { id: "m2", nome: "Módulo 2", inicio: "2027-04-01", estimado: 200, realizado: 0 }],
    porModulo: {
      la: { nome: "Lotes Alvará", ff: ff(100, 40, [{ conta: "Taxas", estimado: 100, realizado: 40, aPagar: 0, saldo: 60 }]),
        fc: { mesHoje: "2026-12", total: { resultado: -40 }, linhas: [{ chave: "2026-11", rotulo: "nov/26", resultado: -40 }] }, contratos: [] },
      inf: { nome: "Infraestrutura", ff: ff(50, 10, [{ conta: "Taxas", estimado: 50, realizado: 10, aPagar: 0, saldo: 40 }]),
        fc: { mesHoje: "2026-12", total: { resultado: -10 }, linhas: [{ chave: "pre", rotulo: "Pré-obra", resultado: -5 }, { chave: "2026-11", rotulo: "nov/26", resultado: -5 }] }, contratos: [] },
    } };
  // os Módulos 1 a 4 ficam cada um com o seu botão
  assert.deepStrictEqual(P.mtModulosFuturos(resumo, "m1").map((m) => m.id), ["la", "inf"]);
  // o módulo do investidor nunca entra na soma, mesmo sem "Módulo" no nome
  assert.deepStrictEqual(P.mtModulosFuturos(resumo, "la").map((m) => m.id), ["inf"]);
  const v = P.mtVistaDoPainel(resumo, "futuros", "m1");
  assert.deepStrictEqual([v.ff.total.estimado, v.ff.total.realizado, v.ff.blocos[0].linhas[0].realizado], [150, 50, 50]);
  assert.deepStrictEqual(v.fc.linhas.map((l) => [l.chave, l.resultado, l.acumulado]), [["pre", -5, -5], ["2026-11", -45, -50]]);
  assert.deepStrictEqual([v.linha.estimado, v.linha.realizado, v.nome, v.futuros], [150, 50, "Módulos Futuros", true]);
});

teste("portal: físico-financeiro por etapa — estimado da etapa e realizado = soma das notas, do módulo escolhido", () => {
  const est = [{ obraId: "m1", etapaId: "fundacao", nome: "Fundação", estimado: 1000 }, { obraId: "m2", etapaId: "fundacao", nome: "Fundação", estimado: 500 }];
  const notas = [{ obraId: "m1", etapaId: "fundacao", etapa: "Fundação", valor: 300 }, { obraId: "m1", etapaId: "", etapa: "Sem etapa", valor: 50 }, { obraId: "m2", etapaId: "fundacao", valor: 70 }];
  const m1 = P.mtFFPorEtapa(est, notas, ["m1"]);
  assert.deepStrictEqual(m1.linhas.map((l) => [l.etapaId, l.estimado, l.realizado, l.saldo]), [["fundacao", 1000, 300, 700], ["", 0, 50, -50]]);
  assert.deepStrictEqual(m1.total, { estimado: 1000, realizado: 350, saldo: 650 });
  assert.strictEqual(P.mtFFPorEtapa(est, notas, null).total.realizado, 420);
});

teste("portal: os dados que o investidor completa (qualificação, RG, endereço, contato, conta)", () => {
  assert.deepStrictEqual(P.mtDadosQueFaltam({}).slice(0, 2), ["nome completo", "CPF"]);
  assert.deepStrictEqual(P.mtDadosQueFaltam({ nome: "A", cpf: "1" }), ["nacionalidade", "estado civil", "profissão", "RG", "endereço", "telefone", "e-mail", "banco", "agência", "conta"]);
  const q = { nome: "A B", cpf: "1", nacionalidade: "brasileiro", estadoCivil: "casado", profissao: "médico", email: "a@b.com" };
  assert.deepStrictEqual(P.mtDadosQueFaltam({ ...q, rg: "1", endereco: "Rua", telefone: "14", contaDevolucao: { banco: "B", agencia: "1", conta: " " } }), ["conta"]);
  assert.deepStrictEqual(P.mtDadosQueFaltam({ ...q, rg: "1", endereco: "Rua", telefone: "14", contaDevolucao: { banco: "B", agencia: "1", conta: "2" } }), []);
});

teste("escritório: o que o investidor gravou no portal entra no cadastro da tela, e o contrato sai com isso", () => {
  const local = { id: "i1", nome: "Fulano", cpf: "1", valor: 1000, rg: "", contaDevolucao: { banco: "" }, dataCredito: "2026-12-01" };
  const srv = { ...local, nacionalidade: "brasileiro", estadoCivil: "solteiro", profissao: "advogado", rg: "22.222.222-2", endereco: "Rua Nova, 5",
    telefone: "(14) 9999-0000", email: "f@exemplo.com", contaDevolucao: { banco: "Banco C", agencia: "9", conta: "8-7" }, dadosDoInvestidorEm: "2026-12-03T10:00:00Z", dataCredito: "2020-01-01" };
  const r = P.mtComDadosDoPortal(local, srv);
  assert.strictEqual(r.rg, "22.222.222-2");
  assert.strictEqual(r.dataCredito, "2026-12-01", "o resto fica o da tela");
  assert.deepStrictEqual(r.contaDevolucao, { banco: "Banco C", agencia: "9", conta: "8-7" });
  const t = texto(M.documentoDoContrato(r, {}));
  assert.ok(t.includes("FULANO, brasileiro, solteiro, advogado, portador(a) do RG nº 22.222.222-2"), t.slice(0, 400));
  assert.ok(t.includes("banco Banco C, agência 9, conta 8-7"));
  assert.ok(t.includes("MUTUANTE f@exemplo.com, (14) 9999-0000"));
  // sem gravação nova no portal: nada muda
  assert.strictEqual(P.mtComDadosDoPortal(r, srv), r);
  assert.strictEqual(P.mtComDadosDoPortal(local, { ...srv, dadosDoInvestidorEm: "" }), local);
  // a pendência do contrato some com os dados dele
  assert.ok(M.mutuoPendencias(local, {}).includes("estado civil do investidor"));
  assert.ok(!M.mutuoPendencias(r, {}).some((x) => /investidor/.test(x) && !/conta/.test(x)), M.mutuoPendencias(r, {}).join("; "));
});

teste("portal: o link curto do papel baixa com &baixar=1", () => {
  assert.strictEqual(P.mtLinkParaBaixar("https://api.x/api/arquivos/abrir?t=abc"), "https://api.x/api/arquivos/abrir?t=abc&baixar=1");
  assert.strictEqual(P.mtLinkParaBaixar("https://res.cloudinary.com/x.pdf"), "https://res.cloudinary.com/x.pdf");
});

teste("escritório: destaque de dados novos até abrir o contrato", () => {
  assert.strictEqual(P.mtDadosNovos({}), false);
  assert.strictEqual(P.mtDadosNovos({ dadosDoInvestidorEm: "2026-12-07T10:00:00Z" }), true);
  assert.strictEqual(P.mtDadosNovos({ dadosDoInvestidorEm: "2026-12-07T10:00:00Z", dadosVistosEm: "2026-12-07T11:00:00Z" }), false);
  assert.strictEqual(P.mtDadosNovos({ dadosDoInvestidorEm: "2026-12-08T10:00:00Z", dadosVistosEm: "2026-12-07T11:00:00Z" }), true);
});

teste("portal: o valor que o investidor informa entra no cadastro do escritório", () => {
  const r = P.mtComDadosDoPortal({ id: "i1", nome: "Fulano", valor: 0, dadosDoInvestidorEm: "" }, { valor: 50000, valorPeloInvestidorEm: "2026-12-07T10:00:00Z", dadosDoInvestidorEm: "2026-12-07T10:00:00Z" });
  assert.deepStrictEqual([r.valor, r.valorPeloInvestidorEm, r.nome], [50000, "2026-12-07T10:00:00Z", "Fulano"]);
});

teste("o que o escritório desfez (aprovação, depósito) não volta com o retrato antigo do servidor", () => {
  const srv = { aprovacao: { status: "aprovado", em: "2026-12-08T10:00:00Z" }, deposito: { informadoEm: "2026-12-08T11:00:00Z", valor: 1 }, documentos: [{ tipo: "deposito", url: "u" }] };
  const desfeito = { id: "i1", aprovacaoDesfeitaEm: "2026-12-08T12:00:00Z", depositoDesfeitoEm: "2026-12-08T12:00:00Z", documentos: [] };
  const r = P.mtComAcoesDoPortal(desfeito, srv);
  assert.ok(!r.aprovacao && !r.deposito && !r.documentos.length);
  // o investidor aprovou de novo DEPOIS de o escritório desfazer: entra
  const r2 = P.mtComAcoesDoPortal(desfeito, { ...srv, aprovacao: { status: "aprovado", em: "2026-12-08T13:00:00Z" } });
  assert.strictEqual(r2.aprovacao.em, "2026-12-08T13:00:00Z");
});

teste("CPF do investidor: confere os dígitos e põe a máscara", () => {
  assert.ok(P.mtCpfValido("49843970802") && P.mtCpfValido("498.439.708-02"));
  assert.ok(!P.mtCpfValido("498.439.708-03") && !P.mtCpfValido("111.111.111-11") && !P.mtCpfValido("123"));
  assert.deepStrictEqual(["4984", "4984397", "49843970802", "498.439.708-02x"].map(P.mtMascaraCpf), ["498.4", "498.439.7", "498.439.708-02", "498.439.708-02"]);
});

teste("máscaras do portal: telefone, CEP, RG; o endereço do contrato sai das partes", () => {
  assert.deepStrictEqual(["14", "14999", "1433221100", "14999887766", "(14) 99988-77665"].map(P.mtMascaraTelefone), ["(14", "(14) 999", "(14) 3322-1100", "(14) 99988-7766", "(14) 99988-7766"]);
  assert.deepStrictEqual(["19900", "19900000", "19900-0001"].map(P.mtMascaraCep), ["19900", "19900-000", "19900-000"]);
  assert.deepStrictEqual(["12345678x", "1234", "12.345.678-9"].map(P.mtMascaraRg), ["12.345.678-X", "12.34", "12.345.678-9"]);
  assert.deepStrictEqual(P.mtPartesDoRg("12.345.678-9 SSP/SP"), { numero: "12.345.678-9", orgao: "SSP/SP" });
  assert.strictEqual(P.mtRgDasPartes("12.345.678-9", "SSP/SP"), "12.345.678-9 SSP/SP");
  assert.strictEqual(P.mtEnderecoDasPartes({ cep: "19900-000", rua: "Rua A", numero: "10", complemento: "", bairro: "Centro", cidade: "Ourinhos", uf: "SP" }),
    "Rua A, 10, Centro, Ourinhos/SP, CEP 19900-000");
});

teste("aporte parcelado: cada depósito rende do seu dia; o prazo conta do primeiro; o valor é o depositado", () => {
  const inv = { id: "fr", nome: "Francielle", valor: 30000, dataContrato: "2026-12-08", aportes: [
    { id: "a", data: "2026-12-09", valor: 5000 }, { id: "b", data: "2026-12-15", valor: 25000 }] };
  assert.strictEqual(M.mutuoInicio(inv), "2026-12-09");
  // em 15/01: 37 dias × 5000 e 31 dias × 25000, 15%/180
  const q = M.mutuoQuitacaoEm(inv, "2027-01-15");
  assert.strictEqual(q.remuneracao, Math.round((5000 * 15 * 37 / 180 + 25000 * 15 * 31 / 180) / 100 * 100) / 100);
  assert.strictEqual(q.total, Math.round((30000 + q.remuneracao) * 100) / 100);
  const r = M.mutuoResumo(inv, "2027-01-15");
  assert.strictEqual(r.valor, 30000); assert.strictEqual(r.depositado, 30000); assert.strictEqual(r.faltaDepositar, 0);
  assert.strictEqual(r.vencimento, "2027-06-09", "6 meses do primeiro depósito");
  // até o vencimento, o depósito de 15/12 tem menos de 180 dias: rende menos que 15%
  assert.ok(r.remuneracao < 4500 && r.remuneracao > 4400, String(r.remuneracao));
  // só parte depositada: o valor é o que entrou
  const parcial = M.mutuoResumo({ ...inv, aportes: [inv.aportes[0]] }, "2026-12-20");
  assert.deepStrictEqual([parcial.valor, parcial.faltaDepositar, parcial.situacao], [5000, 25000, "ativo"]);
  // sem depósitos: como antes
  assert.strictEqual(M.mutuoResumo({ ...inv, aportes: [], dataCredito: "2026-12-10" }, "2026-12-20").valor, 30000);
});

for (const [nome, fn] of testes) {
  try { fn(); ok++; console.log("  ok  " + nome); }
  catch (e) { falhou++; console.log("  FALHOU  " + nome + "\n        " + (e && e.message)); }
}
console.log(`\n${ok}/${ok + falhou} passaram`);
if (falhou) process.exit(1);
