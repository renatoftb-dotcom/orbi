// Testes das contas a pagar da obra (node, sem framework).
// Roda com: node contas-pagar.test.mjs

import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import assert from "assert";

const __dirname = dirname(fileURLToPath(import.meta.url));
const mod = (nome) => readFileSync(join(__dirname, "src", "modules", nome), "utf-8");
const contratosSrc = mod("contratos-obra.jsx");
const corte = contratosSrc.indexOf("// UI — documento e gerador");
const plano = mod("obra-financeiro.jsx");

// o calendário de feriados mora no cronograma; as datas de sexta-feira
// dependem dele
const cronoSrc = mod("cronograma-obra.jsx");
const cronoCorte = cronoSrc.indexOf("// UI — bloco");

const modulo = new Function(`
  var uid = () => "id1";
  ${plano}
  ${cronoSrc.slice(0, cronoCorte)}
  ${contratosSrc.slice(0, corte)}
  ${(() => { const cp = mod("contas-pagar.jsx"); const i = cp.indexOf("// UI — gráfico do fluxo mensal");
             if (i < 0) throw new Error("Marcador de início da UI não encontrado em contas-pagar.jsx");
             return cp.slice(0, cp.lastIndexOf("// ═", i)); })()}
  return { recalibrarPedido, previaDoPedido, contasDoPedido, docDaConta, diasEntreIso,
           pedidoVazio, itemDoPedidoVazio, brutoDoItem, brutoDoPedido, totalDoPedido,
           itensRateados, contasDoPedidoDaLoja, descontoDasContas, validarPedido, chaveDoDocumento, pedidosPendentes, baixarPedidos,
           podeMexerNoPedido, removerContasDoPedido, linhasDePedido, linhasDeLoja,
           contasDoPedidoDeConta, unitarioDaConta, apagarPedidoInteiro, resumoDoQueSai, comVencimentoNovo, cotacoesComVencimento,
           pixDoPagamento, pixResumido, TIPOS_PIX, nomeDoTipoPix, cpCasarBoletos,
           MODOS_LANCAMENTO, modoLancamento,
           contasDaCotacao, contasDeCotacao,
           PLANO_CONTAS, contratoVazio, valorContrato,
           parcelasAPagar, contasDoContrato, sincronizarContasDoContrato, removerContasDoContrato,
           situacaoConta, rotuloSituacaoConta, diasParaVencer,
           totaisContas, realizadoPorConta, realizadoPorPrestador, contasDoPlanejamento, aReceberDaVendaNoPlanejamento,
           contaDoTipo, contaAvulsaVazia, somarDias, somarMeses, vencimentoFinal, medicoesPrevistas,
           tituloConta, detalheConta, agruparContas, filtrarContas, rotuloMes,
           VISOES_CONTAS, FILTROS_CONTAS, FILTRO_CONTAS_PADRAO, seriesDoFiltro,
           sincronizarContasDaObra, contasDesatualizadas, somarDias, contasDoContrato,
           extratoMensal, mesesDoExtrato, acumuladoAte, entradaObraVazia, mesDe,
           extratoMatriz, estimativaPorConta,
           GRUPOS_PL, linhasEstimativaPL, definirEstimativaDaConta, totaisEstimativaPL,
           subcontasDaConta, plPorEtapa, contaPorId,
           itemDeQuadro, itensDetalhados, EST_ORIGEM_QUADRO,
           CARGA_ESTIMATIVA_UNICA, estimativaCargaUnica,
           linhaFinalExtrato, fechoEstimativaPL, plDaObra, progressoCusto, faltaPorEtapa,
           prestadoresDoPL, CONTAS_PRESTADOR_EXTRA,
           aneisDosGrupos, visaoUsaAnel, VISOES_CONTAS_EM_ANEL,
           removerOrfasDeContrato, assinaturaContas, folhaDeComprovantes, arquivosDaFolha, cpPapeisDaConta, PAPEIS_DA_FOLHA, entregaConferida,
           recalibrarContrato, previaRecalibragem, primeiroVencimentoContrato,
           contratoPorItem, recalibrarItens, datasDosItens, previaEntreContratos,
           tituloCurtoConta, apoioCurtoConta, tituloConta, detalheConta,
           proximoNumeroContrato, servicoDoContrato, fluxoMensal,
           registrarAto, registrosDaConta, textoDoAto, ultimoAto, contaPaga, contaEmAberto, contaComPagamentoInformado, contaSemPagamentoInformado, CP_ATOS, contasDaEntrada, pedidoDaEntrada, comPadraoDaConta, trocarContaComPadrao, padraoDaContaObra, CONTA_POR_TIPO, papelJaLancado, gruposDeContasPorRef, casarPapelComContas, distribuirPapeisDoLote, ligacaoDoCsv, numeroDoArquivo, buscarContas, temPapel, FILTROS_PAPEL, pedidoEhNotaPaga, rotuloDoPedido, pedidoEhServico, palavraDoPedido, prestacaoDeContas, fisicoFinanceiroDaPrestacao, conferenciaDaPrestacao, fluxoDeRecebimento, custosMensais, recebimentosMensais, fluxoDeCaixaDaObra, obraDoEmpreendimento, resumoPorModulo, CP_COLUNAS_POR_MODULO, CP_FAIXAS_RECEB, prestacaoMensalDosModulos, cpDatasDosModulos, cpPercentualRealizado, contratosFirmes, cpPeriodoDireto, cpMarcosDoRecebimento, cpLinhasDosMarcos, cpMarcosManuais, cpMudarMarco, cpMoverMarco, contaNoRealizado, cpMarcosColidem, linhasDaBase, filtrarBase, tabelaDaBase, planilhaDaBase, proximoNumeroDePapel, numerarPapeisDasPagas, completarBase, linhasDaPlanilhaDaObra, cpDiaDoIdImportado, cpCarimboDeEntrada, resumoDaPrestacaoParaInvestidor, cpNotasParaInvestidor, textoDaCelula, alinhamentoDaCelula, filtrarPorColunas, valoresDaColuna, linhasDoEscritorio, linhasParaExportar, BASE_COLUNAS_ESCRITORIO, BASE_RELATORIO_ESCRITORIO,
           CP_MAX_REGISTROS,
           recalibrarContasDoPedido, previaDatasDoPedido, numerarPedidosAntigos, numerarContas, proximaReferencia, cpMedicaoEmUmaData,
           ajustarValores, ajustesDeValorDoContrato, totalDaRecalibragem, conciliarValorDaConta,
           plPorEtapa, estimativaPorEtapaDoOrcamento,
           plPorInsumo, conferenciaDaLigacao, dimensoesDaConta,
           grupoCanonico, grupoDoItem, subcontasDaConta, GRUPOS_MATERIAL,
           detalheDaEdicaoDaConta,
           pagamentosEmAberto, ajustarVencimentos, limparAjustes, ajustesDoContrato,
           previaAjusteContrato, proximoNumeroDoc,
           orcadoXRealizadoPorItem, etapaDaLinhaDoOrcamento, opcoesDeEtapaDoLancamento, faltaPavimento,
           padraoAoEscolherInsumo, lancamentoComInsumo, comPadraoDoInsumo, etapasDoCatalogo, nomeDaEtapaObra,
           macroDaEtapaObra, etapaFixaDoInsumo, ETAPAS_OBRA };
`)();

let passou = 0, falhou = 0;
function teste(nome, fn) {
  try { fn(); passou++; console.log(`  ok  ${nome}`); }
  catch (e) { falhou++; console.log(`FALHOU  ${nome}`); console.log(`        ${e.message}`); }
}
const base = (extra) => ({ ...modulo.contratoVazio(null, "c1", "o1", "empreiteiro", "maoDeObra"), obraId: "o1", prestadorId: "p1", nomeContratado: "Zé Empreiteiro", ...extra });
const soma = (linhas) => Math.round(linhas.reduce((a, l) => a + l.valor, 0) * 100) / 100;


// ── Número de referência da transação ───────────────────────────

// ── Medição vira conta por item ─────────────────────────────────
const MED = [{ id: "i1", insumoCodigo: "CON-001", descricao: "Concreto - FCK25",
  unidade: "m3", quantidade: 7, unitario: 343.64, etapa: "fundacao", grupoMaterial: "Concreto" }];
const DADOS_MED = { cotacaoId: "c1", obraId: "o1", contaId: "material",
  prestadorId: "f1", favorecido: "D-MIX CONCRETO", modo: "parcelas", parcelas: 1,
  primeiroVencimento: "2026-09-30", medicao: MED, valor: 2405.48, descricao: "Concreto" };


// ── Recalibrar valor, não só data ───────────────────────────────
const CONTAS_REC = [
  { id: "x1", cotacaoId: "cot1", descricao: "Parcela 1", vencimento: "2026-10-10", valor: 1000, pago: false, registros: [] },
  { id: "x2", cotacaoId: "cot1", descricao: "Parcela 2", vencimento: "2026-11-10", valor: 1000, pago: false, registros: [] },
  { id: "x3", cotacaoId: "cot1", descricao: "Parcela 3", vencimento: "2026-09-10", valor: 1000, pago: true, valorPago: 1000, registros: [] },
];


// ── Exceção de valor no contrato ────────────────────────────────

// ── Quantidade, preço e valor na conta a pagar ──────────────────
teste("mexer na quantidade refaz o valor", () => {
  const c = { quantidade: 11, unitario: 343.64, valor: 3780.04 };
  const r = modulo.conciliarValorDaConta(c, "quantidade", 7);
  assert.strictEqual(r.quantidade, 7);
  assert.strictEqual(r.unitario, 343.64);
  assert.strictEqual(r.valor, 2405.48);
});

teste("mexer no unitário refaz o valor", () => {
  const r = modulo.conciliarValorDaConta({ quantidade: 7, unitario: 343.64, valor: 2405.48 }, "unitario", 300);
  assert.strictEqual(r.valor, 2100);
});

teste("mexer no valor refaz o unitário — o valor é o que o fornecedor cobrou", () => {
  const r = modulo.conciliarValorDaConta({ quantidade: 7, unitario: 343.64, valor: 2405.48 }, "valor", 2100);
  assert.strictEqual(r.valor, 2100);
  assert.strictEqual(r.unitario, 300);
});

teste("sem quantidade, a conta é um valor seco e continua assim", () => {
  const r = modulo.conciliarValorDaConta({ descricao: "Caçamba", valor: 300 }, "valor", 250);
  assert.strictEqual(r.valor, 250);
  assert.strictEqual(r.unitario, undefined);
});

teste("pôr quantidade numa conta que só tinha valor deduz o unitário", () => {
  const r = modulo.conciliarValorDaConta({ valor: 600 }, "quantidade", 4);
  assert.strictEqual(r.unitario, 150);
  assert.strictEqual(r.valor, 600);
});

teste("quantidade zerada não divide por zero", () => {
  const r = modulo.conciliarValorDaConta({ quantidade: 7, unitario: 100, valor: 700 }, "quantidade", 0);
  assert.strictEqual(r.valor, 700, "sem quantidade o valor fica como estava");
  assert.ok(Number.isFinite(modulo.conciliarValorDaConta({ quantidade: 0, valor: 700 }, "valor", 500).valor));
});

teste("valor corrigido na parcela do contrato sobrevive ao recálculo da tela", () => {
  const ct = base({ valor: 3000, modalidade: "parcelado", parcelas: 3,
    periodicidade: "mensais", dataInicio: "2026-09-01" });
  const antes = modulo.contasDoContrato(ct);
  assert.strictEqual(antes.length, 3);
  const alvo = antes[0];
  const ajustado = modulo.ajustarValores(ct, [{ id: alvo.id, valor: 700 }]);
  const depois = modulo.contasDoContrato(ajustado);
  assert.strictEqual(depois[0].valor, 700);
  assert.strictEqual(depois[0].valorAjustado, true);
  assert.strictEqual(depois[1].valor, antes[1].valor, "as outras não se mexem");
  // e o recálculo de novo, como a tela faz a cada abertura, mantém o 700
  assert.strictEqual(modulo.contasDoContrato(ajustado)[0].valor, 700);
});

teste("saldo de gestão do mês anterior acerta a parcela seguinte e sobrevive ao recálculo", () => {
  const ct = base({ valor: 3000, modalidade: "parcelado", parcelas: 3,
    periodicidade: "mensais", dataInicio: "2026-09-01" });
  const [a, b] = modulo.contasDoContrato(ct);
  const comSaldo = { ...ct, ajustesSaldo: { [b.id]: 250 }, notasSaldo: { [b.id]: "+R$ 250,00 do saldo de set/26" } };
  const depois = modulo.contasDoContrato(comSaldo);
  assert.strictEqual(depois[1].valor, b.valor + 250);
  assert.strictEqual(depois[1].notaSaldo, "+R$ 250,00 do saldo de set/26");
  assert.ok(!depois[0].notaSaldo);
  // o estorno lançado num mês em aberto fica na parcela quando as contas são regeradas
  const lista = modulo.sincronizarContasDoContrato([{ ...depois[1], movimentos: [{ lancamentoId: "E", valor: -100 }] }], comSaldo);
  assert.deepStrictEqual(lista.find((x) => x.id === b.id).movimentos, [{ lancamentoId: "E", valor: -100 }]);
  // corrigir o valor à mão: a exceção guarda só a parte da regra
  const aj = modulo.ajustarValores(comSaldo, [{ id: b.id, valor: 1500 }]);
  assert.strictEqual(modulo.contasDoContrato(aj)[1].valor, 1500);
  assert.strictEqual(a.valor, depois[0].valor);
});

teste("voltar ao valor da regra apaga a exceção", () => {
  const ct = base({ valor: 3000, modalidade: "parcelado", parcelas: 3,
    periodicidade: "mensais", dataInicio: "2026-09-01" });
  const original = modulo.contasDoContrato(ct)[0];
  const ajustado = modulo.ajustarValores(ct, [{ id: original.id, valor: 700 }]);
  assert.ok(Object.keys(modulo.ajustesDeValorDoContrato(ajustado)).length);
  const devolvido = modulo.ajustarValores(ajustado, [{ id: original.id, valor: original.valor }]);
  assert.strictEqual(Object.keys(modulo.ajustesDeValorDoContrato(devolvido)).length, 0);
});

teste("recalibrar muda o valor da parcela em aberto", () => {
  const r = modulo.recalibrarContasDoPedido(CONTAS_REC, [{ id: "x1", valor: 700 }], "Renato", "2026-10-02T10:00:00Z");
  assert.strictEqual(r[0].valor, 700);
  assert.strictEqual(r[0].vencimento, "2026-10-10", "data não mexida continua igual");
  assert.strictEqual(r[1].valor, 1000);
});

teste("data e valor na mesma mexida, num registro só", () => {
  const r = modulo.recalibrarContasDoPedido(CONTAS_REC,
    [{ id: "x1", valor: 700, vencimento: "2026-10-20" }], "Renato", "2026-10-02T10:00:00Z");
  assert.strictEqual(r[0].valor, 700);
  assert.strictEqual(r[0].vencimento, "2026-10-20");
  const ato = (r[0].registros || []).slice(-1)[0];
  assert.ok(/→/.test(ato.detalhe || ""), JSON.stringify(ato));
  assert.ok(/R\$/.test(ato.detalhe || ""), "o registro conta a mudança de valor");
});

teste("parcela paga não se mexe — é fato consumado", () => {
  const r = modulo.recalibrarContasDoPedido(CONTAS_REC, [{ id: "x3", valor: 1 }], "Renato");
  assert.strictEqual(r[2].valor, 1000);
});

teste("valor igual não é mudança", () => {
  const r = modulo.recalibrarContasDoPedido(CONTAS_REC, [{ id: "x1", valor: 1000 }], "Renato");
  assert.strictEqual(r[0], CONTAS_REC[0]);
});

teste("valor zero ou vazio é ignorado, não zera a parcela", () => {
  const r = modulo.recalibrarContasDoPedido(CONTAS_REC, [{ id: "x1", valor: "" }, { id: "x2", valor: 0 }], "Renato");
  assert.strictEqual(r[0].valor, 1000);
  assert.strictEqual(r[1].valor, 1000);
});

teste("o total antes e depois, que é o que se confere", () => {
  const tot = modulo.totalDaRecalibragem([
    { id: "a", valorOriginal: 1000, valor: 700 },
    { id: "b", valorOriginal: 1000, valor: 1000 },
  ]);
  assert.strictEqual(tot.antes, 2000);
  assert.strictEqual(tot.depois, 1700);
  assert.strictEqual(tot.diferenca, -300);
  assert.strictEqual(tot.mudou, true);
});

teste("só mexeu em data: o total diz que não mudou", () => {
  const tot = modulo.totalDaRecalibragem([{ id: "a", valorOriginal: 1000, valor: 1000 }]);
  assert.strictEqual(tot.mudou, false);
});

teste("medição com uma data vira conta por item, com quantidade e etapa", () => {
  assert.strictEqual(modulo.cpMedicaoEmUmaData(DADOS_MED), true);
  let n = 0;
  const contas = modulo.contasDaCotacao(DADOS_MED, () => "k" + (++n));
  assert.strictEqual(contas.length, 1);
  assert.strictEqual(contas[0].insumoCodigo, "CON-001");
  assert.strictEqual(contas[0].quantidade, 7);
  assert.strictEqual(contas[0].unidade, "m3");
  assert.strictEqual(contas[0].etapa, "fundacao");
  assert.strictEqual(contas[0].cotacaoId, "c1");
  assert.strictEqual(Math.round(contas[0].valor * 100) / 100, 2405.48);
});

teste("parcelado volta a ser por parcela — consumo não se divide por mês", () => {
  const d = { ...DADOS_MED, parcelas: 3 };
  assert.strictEqual(modulo.cpMedicaoEmUmaData(d), false);
  const contas = modulo.contasDaCotacao(d, (() => { let n = 0; return () => "p" + (++n); })());
  assert.strictEqual(contas.length, 3);
  assert.strictEqual(contas[0].insumoCodigo, undefined);
});

teste("sem medição, nada muda", () => {
  const d = { ...DADOS_MED, medicao: [] };
  assert.strictEqual(modulo.cpMedicaoEmUmaData(d), false);
});

teste("a sequência é uma só: conta a pagar continua de onde o pedido parou", () => {
  const obras = [{ id: "o1", contratos: [{ numeroContrato: "0003" }], cotacoes: [{ numeroPedido: "0007" }], contasPagar: [] }];
  const contas = [{ id: "a" }, { id: "b" }];
  const r = modulo.numerarContas(contas, obras, []);
  assert.deepStrictEqual(r.map((c) => c.numeroDoc), ["0008", "0009"]);
});

teste("o lançamento do escritório também consome a sequência", () => {
  const obras = [{ id: "o1", contratos: [], cotacoes: [], contasPagar: [{ numeroDoc: "0011" }] }];
  const lancs = [{ numeroDoc: "0042" }];
  assert.strictEqual(modulo.proximaReferencia(obras, lancs), "0043");
  assert.deepStrictEqual(modulo.numerarContas([{ id: "x" }], obras, lancs).map((c) => c.numeroDoc), ["0043"]);
});

teste("quem já tem número não é renumerado", () => {
  const contas = [{ id: "a", numeroDoc: "0002" }, { id: "b" }];
  const r = modulo.numerarContas(contas, [], []);
  assert.strictEqual(r[0].numeroDoc, "0002");
  assert.strictEqual(r[1].numeroDoc, "0001");
});

teste("lista toda numerada volta intacta, sem criar objeto novo", () => {
  const contas = [{ id: "a", numeroDoc: "0002" }];
  assert.strictEqual(modulo.numerarContas(contas, [], []), contas);
});

teste("datas: soma dias e meses sem escorregar no fim do mês", () => {
  assert.strictEqual(modulo.somarDias("2026-09-07", 15), "2026-09-22");
  assert.strictEqual(modulo.somarDias("2026-12-25", 10), "2027-01-04");
  assert.strictEqual(modulo.somarMeses("2026-01-31", 1), "2026-02-28");
  assert.strictEqual(modulo.somarMeses("2026-11-30", 3), "2027-02-28");
  assert.strictEqual(modulo.somarDias("", 5), "");
});

teste("parcelado: uma conta por parcela, na periodicidade escolhida, fechando o total", () => {
  const c = base({ valor: 12000, modalidade: "parcelado", parcelas: 6, periodicidade: "mensais", dataInicio: "2026-09-01" });
  const l = modulo.parcelasAPagar(c);
  assert.strictEqual(l.length, 6);
  assert.strictEqual(soma(l), 12000);
  assert.strictEqual(l[0].valor, 2000);
  assert.strictEqual(l[0].vencimento, "2026-10-01");
  // "mensais" anda de mês em mês, preservando o dia
  assert.strictEqual(l[5].vencimento, "2027-03-01");
  assert.ok(l[0].descricao.includes("1/6") && l[0].descricao.includes("mensal"));
  // quinzenal é sexta sim, sexta não: a partir de 01/09/2026 (terça), a
  // primeira cai na segunda sexta — 11/09 — e as demais a cada 14 dias
  const q = modulo.parcelasAPagar({ ...c, periodicidade: "quinzenais" });
  assert.strictEqual(q[0].vencimento, "2026-09-11");
  assert.strictEqual(q[1].vencimento, "2026-09-25");
  // semanal: toda sexta, começando na primeira posterior ao início
  assert.strictEqual(modulo.parcelasAPagar({ ...c, periodicidade: "semanais" })[0].vencimento, "2026-09-04");
  // resíduo de arredondamento vai para a última
  const r = modulo.parcelasAPagar({ ...c, valor: 10000, parcelas: 3 });
  assert.strictEqual(soma(r), 10000);
  assert.notStrictEqual(r[2].valor, r[0].valor);
});

teste("entrada + parcelas: entrada na assinatura e o saldo dividido", () => {
  const c = base({ valor: 100000, modalidade: "entradaParcelas", entradaPct: 30, parcelas: 5,
    periodicidade: "mensais", dataAssinatura: "2026-09-07", dataInicio: "2026-10-01" });
  const l = modulo.parcelasAPagar(c);
  assert.strictEqual(l.length, 6);
  assert.strictEqual(l[0].descricao, "Entrada");
  assert.strictEqual(l[0].valor, 30000);
  assert.strictEqual(l[0].vencimento, "2026-09-07", "a entrada vence na assinatura");
  assert.strictEqual(l[1].vencimento, "2026-11-01", "as parcelas contam do início da obra, de mês em mês");
  assert.strictEqual(soma(l), 100000);
});

teste("entrada + saldo no final: contrato todo ou item a item", () => {
  const todo = modulo.parcelasAPagar(base({ modelo: "empreitadaGlobal", valor: 50000, modalidade: "entradaFinal",
    entradaEscopo: "contrato", entradaPct: 40, dataAssinatura: "2026-09-07", dataInicio: "2026-09-10",
    prazoQtd: 3, prazoUnidade: "meses" }));
  assert.deepStrictEqual(todo.map(x => x.valor), [20000, 30000]);
  assert.strictEqual(todo[0].vencimento, "2026-09-07");
  assert.strictEqual(todo[1].vencimento, "2026-12-10", "sem previsão informada, o saldo cai no fim do prazo");
  assert.ok(todo[1].estimada, "o saldo depende da conclusão: data estimada");
  assert.ok(!todo[0].estimada, "a entrada vence na assinatura, não é estimativa");

  // a previsão de conclusão informada manda no saldo
  const comPrevisao = modulo.parcelasAPagar(base({ modelo: "empreitadaGlobal", valor: 50000, modalidade: "entradaFinal",
    entradaEscopo: "contrato", entradaPct: 40, dataAssinatura: "2026-09-07", dataInicio: "2026-09-10",
    prazoQtd: 3, prazoUnidade: "meses", previsaoConclusao: "2027-01-20" }));
  assert.strictEqual(comPrevisao[1].vencimento, "2027-01-20");
  assert.ok(comPrevisao[1].estimada);

  // item a item: a entrada vence no início do item, o saldo na previsão dele
  const porItem = modulo.parcelasAPagar(base({ modelo: "empreitadaGlobal", modalidade: "entradaFinal",
    entradaEscopo: "item", entradaPct: 50, dataAssinatura: "2026-09-07", previsaoConclusao: "2026-12-20",
    itens: [{ descricao: "Portão", valor: 60000, inicio: "2026-10-01", previsao: "2026-11-30" },
            { descricao: "Vitrine", valor: 40000 }] }));
  assert.strictEqual(porItem.length, 4);
  assert.strictEqual(soma(porItem), 100000);
  assert.ok(porItem[0].descricao.startsWith("Portão — entrada"));
  assert.strictEqual(porItem[0].valor, 30000);
  assert.strictEqual(porItem[0].vencimento, "2026-10-01", "a entrada vence quando o item começa");
  assert.ok(porItem[0].estimada, "início planejado é estimativa");
  assert.strictEqual(porItem[1].vencimento, "2026-11-30", "a previsão do próprio item");
  assert.ok(porItem[1].estimada);
  // item sem datas próprias: entrada na assinatura (firme), saldo na previsão do contrato
  assert.strictEqual(porItem[2].vencimento, "2026-09-07");
  assert.ok(!porItem[2].estimada);
  assert.strictEqual(porItem[3].vencimento, "2026-12-20", "item sem previsão usa a do contrato");
});

teste("ressincronizar a obra corrige contas geradas por regras antigas", () => {
  const c = base({ id: "ct1", valor: 120000, modalidade: "parcelado", parcelas: 12, periodicidade: "mensais",
    diaVencimento: 5, dataInicio: "2026-09-20" });
  const certas = modulo.contasDoContrato(c);
  assert.strictEqual(certas[0].vencimento, "2026-10-05");
  assert.strictEqual(certas[3].vencimento, "2027-01-05", "todo mês no mesmo dia");
  // como saíam antes: 30 em 30 dias, escorregando o dia
  const antigas = certas.map((x, i) => ({ ...x, vencimento: modulo.somarDias("2026-09-20", 30 * (i + 1)) }));
  antigas[0] = { ...antigas[0], pago: true, valorPago: 10000, pagoEm: "2026-10-21" };
  assert.ok(modulo.contasDesatualizadas(antigas, [c]));
  const arrumadas = modulo.sincronizarContasDaObra(antigas, [c]);
  assert.ok(!modulo.contasDesatualizadas(arrumadas, [c]), "depois de ressincronizar, nada mais muda");
  const paga = arrumadas.find(x => x.id === antigas[0].id);
  assert.ok(paga.pago && paga.valorPago === 10000, "a parcela paga fica como está");
  assert.strictEqual(arrumadas.find(x => x.id === certas[3].id).vencimento, "2027-01-05");
  // contas avulsas não são tocadas
  const comAvulsa = [...antigas, { id: "av1", origem: "avulsa", descricao: "Caçamba", valor: 350, vencimento: "2026-10-02" }];
  assert.ok(modulo.sincronizarContasDaObra(comAvulsa, [c]).some(x => x.id === "av1"));
});

teste("medição: uma conta por medição dentro do prazo, marcada como estimada", () => {
  const c = base({ valor: 90000, modalidade: "medicao", medicaoPeriodicidade: "mensal", medicaoPrazoDias: 10,
    prazoQtd: 3, prazoUnidade: "meses", dataInicio: "2026-09-01" });
  assert.strictEqual(modulo.medicoesPrevistas(c), 3);
  const l = modulo.parcelasAPagar(c);
  assert.strictEqual(l.length, 3);
  assert.strictEqual(soma(l), 90000);
  assert.ok(l.every(x => x.estimada));
  assert.strictEqual(l[0].vencimento, "2026-10-11", "30 dias de medição + 10 de prazo de pagamento");
  // sem prazo definido não dá para prever medição nenhuma
  assert.deepStrictEqual(modulo.parcelasAPagar({ ...c, prazoQtd: "", prazoUnidade: "" }), []);
});

teste("contrato sem valor ou sem parcelas não gera conta", () => {
  assert.deepStrictEqual(modulo.parcelasAPagar(base({ valor: 0, modalidade: "parcelado", parcelas: 5 })), []);
  assert.deepStrictEqual(modulo.parcelasAPagar(base({ valor: 5000, modalidade: "parcelado", parcelas: "" })), []);
});

teste("a conta nasce com o favorecido, o prestador e a conta do plano de contas", () => {
  const c = base({ id: "ctr1", valor: 6000, modalidade: "parcelado", parcelas: 2, dataInicio: "2026-09-01" });
  const contas = modulo.contasDoContrato(c);
  assert.strictEqual(contas.length, 2);
  assert.deepStrictEqual(
    { id: contas[0].id, origem: contas[0].origem, contratoId: contas[0].contratoId, obraId: contas[0].obraId,
      contaId: contas[0].contaId, prestadorId: contas[0].prestadorId, favorecido: contas[0].favorecido, pago: contas[0].pago },
    { id: "ctr1:1", origem: "contrato", contratoId: "ctr1", obraId: "o1",
      contaId: "empreiteiro", prestadorId: "p1", favorecido: "Zé Empreiteiro", pago: false });
  // cada ofício cai na sua conta do plano de contas, e todas existem lá
  for (const t of ["empreiteiro", "serralheiro", "pintor", "encanador", "gestaoObra", "outro", "inexistente"]) {
    const id = modulo.contaDoTipo(t);
    assert.ok(modulo.PLANO_CONTAS.some(x => x.id === id), `conta ${id} não existe no plano de contas`);
  }
  assert.strictEqual(modulo.contaDoTipo("serralheiro"), "serralheiro");
  // gestão de obra é o gerenciamento, em SERVIÇOS & TAXAS
  assert.strictEqual(modulo.contaDoTipo("gestaoObra"), "taxa_admin_obra");
  assert.strictEqual(modulo.PLANO_CONTAS.find(x => x.id === "taxa_admin_obra").nome, "Gerenciamento de obra");
  assert.strictEqual(modulo.contaDoTipo("outro"), "mo_diversos");
});

teste("regravar o contrato atualiza o que está em aberto e preserva o que foi pago", () => {
  const c = base({ id: "ctr1", valor: 6000, modalidade: "parcelado", parcelas: 3, dataInicio: "2026-09-01" });
  const avulsa = { id: "av1", origem: "avulsa", obraId: "o1", descricao: "Caçamba", valor: 300, pago: false };
  const outroContrato = { id: "ctr2:1", origem: "contrato", contratoId: "ctr2", valor: 1000, pago: false };
  let contas = modulo.sincronizarContasDoContrato([avulsa, outroContrato], c);
  assert.strictEqual(contas.length, 5);
  // paga a primeira
  contas = contas.map(x => x.id === "ctr1:1" ? { ...x, pago: true, pagoEm: "2026-10-02", valorPago: 2000 } : x);
  // o contrato muda de valor: as parcelas em aberto acompanham, a paga não
  const depois = modulo.sincronizarContasDoContrato(contas, { ...c, valor: 9000 });
  const doContrato = depois.filter(x => x.contratoId === "ctr1");
  assert.strictEqual(doContrato.length, 3);
  assert.strictEqual(doContrato.find(x => x.id === "ctr1:1").valorPago, 2000, "a parcela paga fica como está");
  assert.strictEqual(doContrato.find(x => x.id === "ctr1:1").valor, 2000);
  assert.strictEqual(doContrato.find(x => x.id === "ctr1:2").valor, 3000, "as em aberto seguem o contrato");
  // avulsa e contrato alheio ficam intactos
  assert.ok(depois.find(x => x.id === "av1") && depois.find(x => x.id === "ctr2:1"));
  // encurtar o contrato tira as parcelas em aberto que sobraram, mas mantém a paga
  const menor = modulo.sincronizarContasDoContrato(depois, { ...c, parcelas: 1 });
  const restantes = menor.filter(x => x.contratoId === "ctr1");
  assert.strictEqual(restantes.length, 1);
  assert.strictEqual(restantes[0].id, "ctr1:1");
  // remover o contrato leva junto o que está em aberto e preserva o pago
  const semContrato = modulo.removerContasDoContrato(depois, "ctr1");
  assert.strictEqual(semContrato.filter(x => x.contratoId === "ctr1").length, 1);
  assert.ok(semContrato.find(x => x.contratoId === "ctr1").pago);
});

teste("situação da conta e totais", () => {
  const hoje = "2026-09-07";
  assert.strictEqual(modulo.situacaoConta({ vencimento: "2026-09-01" }, hoje), "vencido");
  assert.strictEqual(modulo.situacaoConta({ vencimento: "2026-09-10" }, hoje), "vencendo");
  assert.strictEqual(modulo.situacaoConta({ vencimento: "2026-10-30" }, hoje), "aberto");
  assert.strictEqual(modulo.situacaoConta({ vencimento: "" }, hoje), "semData");
  assert.strictEqual(modulo.situacaoConta({ vencimento: "2026-09-01", pago: true }, hoje), "pago");
  const t = modulo.totaisContas([
    { valor: 1000, vencimento: "2026-09-01" },
    { valor: 2000, vencimento: "2026-10-01" },
    { valor: 500, vencimento: "2026-08-01", pago: true, valorPago: 480 },
  ], hoje);
  assert.deepStrictEqual(t, { total: 3500, aberto: 3000, vencido: 1000, pago: 480, qtdAberto: 2, qtdVencido: 1 });
});

teste("o que foi pago vira realizado por conta e por prestador", () => {
  const contas = [
    { contaId: "empreiteiro", prestadorId: "p1", valor: 2000, pago: true },
    { contaId: "empreiteiro", prestadorId: "p1", valor: 2000, pago: true, valorPago: 1800 },
    { contaId: "serralheiro", prestadorId: "p2", valor: 5000, pago: true },
    { contaId: "serralheiro", prestadorId: "p2", valor: 5000, pago: false, contratoId: "ct1" }, // parcela de contrato em aberto: fora
    { contaId: "material", valor: 300, pago: true },
  ];
  assert.deepStrictEqual(modulo.realizadoPorConta(contas), { empreiteiro: 3800, serralheiro: 5000, material: 300 });
  assert.deepStrictEqual(modulo.realizadoPorPrestador(contas), { p1: 3800, p2: 5000, __sem_prestador__: 300 });
});

teste("planejado: a compra no cartão conta inteira (parcelas pagas e a pagar); o contas a pagar segue a fatura", () => {
  const parc = (k, pago) => ({ id: k === 1 ? "lj" : "lj~p" + k, contaId: "material", valor: 1440, pago, ...(pago ? { valorPago: 1440, pagoEm: "2026-10-14" } : {}),
    vencimento: "2026-1" + (k - 1) + "-15", cartaoId: "cora", parcelaCartao: { grupo: "lj", k, de: 3, total: 4320, compraEm: "2026-09-21" } });
  const contas = [parc(1, true), parc(2, false), parc(3, false), { contaId: "material", valor: 100, pago: false }];
  // a conta lançada a pagar (fora do cartão) também é custo executado
  assert.deepStrictEqual(modulo.realizadoPorConta(contas), { material: 4420 });
  const t = modulo.totaisContas(contas, "2026-10-20");
  assert.deepStrictEqual([t.pago, t.aberto], [1440, 2980]);
  // por etapa também: a compra inteira
  const comEtapa = contas.map((c) => ({ ...c, etapa: "laje_1" }));
  const pe = modulo.plPorEtapa([], comEtapa, {});
  assert.strictEqual(pe.linhas.find((l) => l.etapaId === "laje_1").realizado, 4420);
});

teste("conta avulsa nasce válida", () => {
  const a = modulo.contaAvulsaVazia("o1");
  assert.strictEqual(a.origem, "avulsa");
  assert.strictEqual(a.obraId, "o1");
  assert.ok(modulo.PLANO_CONTAS.some(c => c.id === a.contaId));
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(a.vencimento));
  assert.strictEqual(a.pago, false);
});

teste("número do contrato é sequencial e único no escritório", () => {
  assert.strictEqual(modulo.proximoNumeroContrato([]), "0001");
  assert.strictEqual(modulo.proximoNumeroContrato([{ contratos: [] }]), "0001");
  const obras = [
    { id: "o1", contratos: [{ id: "a", numeroContrato: "0001" }, { id: "b", numeroContrato: "0007" }] },
    { id: "o2", contratos: [{ id: "c", numeroContrato: "0003" }] },
    { id: "o3" },
  ];
  assert.strictEqual(modulo.proximoNumeroContrato(obras), "0008", "conta a partir do maior de todas as obras");
  // contrato antigo sem número não atrapalha
  assert.strictEqual(modulo.proximoNumeroContrato([{ contratos: [{ id: "x" }, { id: "y", numeroContrato: "0012" }] }]), "0013");
  assert.strictEqual(modulo.proximoNumeroContrato([{ contratos: [{ numeroContrato: "0099" }] }]), "0100");
});

teste("a conta se identifica por contrato, serviço, empresa e parcela", () => {
  const c = { ...base({ id: "ctr1", numeroContrato: "0007", valor: 60000, modalidade: "parcelado",
    parcelas: 6, dataInicio: "2026-09-01" }), tipoProfissional: "serralheiro", nomeContratado: "MB Viezzer" };
  const contas = modulo.contasDoContrato(c);
  assert.strictEqual(contas.length, 6);
  assert.strictEqual(contas[1].numeroContrato, "0007");
  assert.strictEqual(contas[1].servico, "Serralheria");
  assert.strictEqual(contas[1].parcela, 2);
  assert.strictEqual(contas[1].totalParcelas, 6);
  assert.strictEqual(modulo.tituloConta(contas[1]), "Contrato 0007 · Serralheria · MB Viezzer · Parcela 2/6");
  // entrada + saldo também numera as parcelas
  const ef = modulo.contasDoContrato(base({ id: "c2", numeroContrato: "0008", valor: 10000,
    modalidade: "entradaFinal", entradaEscopo: "contrato", entradaPct: 40, dataAssinatura: "2026-09-07",
    prazoQtd: 2, prazoUnidade: "meses", dataInicio: "2026-09-10" }));
  assert.strictEqual(ef[0].totalParcelas, 2);
  assert.ok(modulo.tituloConta(ef[0]).includes("Parcela 1/2"));
  // conta avulsa cai na descrição
  assert.strictEqual(modulo.tituloConta({ origem: "avulsa", descricao: "Caçamba", favorecido: "" }), "Caçamba");
  // a linha de apoio não repete o que o título já diz
  assert.strictEqual(modulo.detalheConta(contas[1]), "quinzenal", "o contrato deste teste é quinzenal");
  assert.strictEqual(modulo.detalheConta({ origem: "avulsa", descricao: "Caçamba" }), "Caçamba");
  assert.strictEqual(modulo.detalheConta({ origem: "contrato", descricao: "Entrada" }), "Entrada");
});

teste("visão por mês agrupa e ordena o fluxo", () => {
  const contas = [
    { id: "1", vencimento: "2026-10-01", valor: 1000 },
    { id: "2", vencimento: "2026-09-15", valor: 500 },
    { id: "3", vencimento: "2026-10-20", valor: 700, pago: true, valorPago: 700 },
    { id: "4", vencimento: "", valor: 300 },
  ];
  const g = modulo.agruparContas(contas, "mes", { hoje: "2026-09-07" });
  assert.deepStrictEqual(g.map(x => x.titulo), ["Setembro de 2026", "Outubro de 2026", "Sem vencimento"]);
  assert.deepStrictEqual(g[1].itens.map(x => x.id), ["1", "3"], "dentro do mês, por data");
  assert.strictEqual(g[1].totais.total, 1700);
  assert.strictEqual(g[1].totais.aberto, 1000);
  assert.strictEqual(modulo.rotuloMes("2026-03"), "Março de 2026");
  assert.strictEqual(modulo.rotuloMes(""), "Sem vencimento");
  // ano
  assert.deepStrictEqual(modulo.agruparContas(contas, "ano", {}).map(x => x.titulo), ["2026", "Sem vencimento"]);
});

teste("visões por fornecedor e por contrato usam os nomes de fora", () => {
  const contas = [
    { id: "1", prestadorId: "p1", valor: 1000, contratoId: "ctr1" },
    { id: "2", prestadorId: "p2", valor: 5000, contratoId: "ctr2" },
    { id: "3", prestadorId: "p1", valor: 200, contratoId: "ctr1" },
    { id: "4", favorecido: "", valor: 50, origem: "avulsa" },
  ];
  const ctx = { nomePrestador: (id) => ({ p1: "Zé Empreiteiro", p2: "MB Viezzer" }[id] || ""),
                nomeContrato: (id) => ({ ctr1: "Contrato 0001 · Obra Civil", ctr2: "Contrato 0002 · Serralheria" }[id] || "") };
  const f = modulo.agruparContas(contas, "fornecedor", ctx);
  assert.deepStrictEqual(f.map(x => x.titulo), ["MB Viezzer", "Zé Empreiteiro", "Sem fornecedor"], "maior valor primeiro");
  assert.strictEqual(f[1].totais.total, 1200);
  const k = modulo.agruparContas(contas, "contrato", ctx);
  assert.deepStrictEqual(k.map(x => x.titulo), ["Contrato 0002 · Serralheria", "Contrato 0001 · Obra Civil", "Contas avulsas"]);
});

teste("filtros: a pagar, vencidas e pagas", () => {
  const hoje = "2026-09-07";
  const contas = [
    { id: "1", vencimento: "2026-09-01", valor: 100 },
    { id: "2", vencimento: "2026-10-01", valor: 200 },
    { id: "3", vencimento: "2026-08-01", valor: 300, pago: true },
  ];
  assert.deepStrictEqual(modulo.filtrarContas(contas, "todas", hoje).map(c => c.id), ["1", "2", "3"]);
  assert.deepStrictEqual(modulo.filtrarContas(contas, "aPagar", hoje).map(c => c.id), ["1", "2"]);
  assert.deepStrictEqual(modulo.filtrarContas(contas, "vencidas", hoje).map(c => c.id), ["1"]);
  assert.deepStrictEqual(modulo.filtrarContas(contas, "pagas", hoje).map(c => c.id), ["3"]);
  assert.deepStrictEqual(modulo.VISOES_CONTAS.map(v => v.id), ["mes", "ano", "fornecedor", "contrato"]);
  assert.deepStrictEqual(modulo.FILTROS_CONTAS.map(f => f.id), ["todas", "aPagar", "vencidas", "pagas"]);
});

teste("fluxo mensal: uma barra por mês, separando pago, a pagar e vencido", () => {
  const hoje = "2026-09-07";
  const contas = [
    { id: "1", vencimento: "2026-09-01", valor: 1000 },                       // vencida
    { id: "2", vencimento: "2026-09-20", valor: 500 },                        // a pagar
    { id: "3", vencimento: "2026-09-05", valor: 300, pago: true, valorPago: 280 },
    { id: "4", vencimento: "2026-10-10", valor: 2000 },
    { id: "5", vencimento: "", valor: 700 },                                  // fora do gráfico
  ];
  const f = modulo.fluxoMensal(contas, hoje);
  assert.deepStrictEqual(f.meses.map(m => m.chave), ["2026-09", "2026-10"], "em ordem cronológica");
  assert.deepStrictEqual(f.meses.map(m => m.rotulo), ["set/26", "out/26"]);
  const set = f.meses[0];
  assert.strictEqual(set.qtd, 3);
  assert.strictEqual(set.vencido, 1000);
  assert.strictEqual(set.aberto, 500);
  assert.strictEqual(set.pago, 280, "o pago entra pelo valor efetivamente pago");
  assert.strictEqual(set.total, 1780);
  assert.strictEqual(set.vencido + set.aberto + set.pago, set.total, "as três faixas fecham o total do mês");
  assert.strictEqual(f.maior, 2000, "a escala vem do maior mês");
  // o que não tem vencimento fica de fora e é contado à parte
  assert.strictEqual(f.semData, 1);
  assert.strictEqual(f.semDataValor, 700);
  // sem contas, o gráfico não existe
  assert.deepStrictEqual(modulo.fluxoMensal([], hoje), { meses: [], semData: 0, semDataValor: 0, maior: 0 });
});

teste("o gráfico abre só com 'a pagar' e segue os quadros do topo", () => {
  assert.strictEqual(modulo.FILTRO_CONTAS_PADRAO, "aPagar");
  // "a pagar" inclui o vencido, como o quadro do topo: a barra do mês soma os dois
  assert.deepStrictEqual(modulo.seriesDoFiltro(modulo.FILTRO_CONTAS_PADRAO), ["vencido", "aberto"]);
  assert.deepStrictEqual(modulo.seriesDoFiltro("pagas"), ["pago"]);
  assert.deepStrictEqual(modulo.seriesDoFiltro("vencidas"), ["vencido"]);
  assert.deepStrictEqual(modulo.seriesDoFiltro("todas"), ["pago", "vencido", "aberto"]);
  // filtro desconhecido não deixa o gráfico vazio
  assert.deepStrictEqual(modulo.seriesDoFiltro("qualquer"), ["pago", "vencido", "aberto"]);
  // todo filtro dos quadros tem faixa definida
  for (const f of modulo.FILTROS_CONTAS) assert.ok(modulo.seriesDoFiltro(f.id).length > 0, f.id);
});

teste("primeiro vencimento manda nas datas — contrato lançado atrasado", () => {
  // contrato registrado hoje, mas cuja primeira parcela venceu no mês passado
  const c = base({ valor: 12000, modalidade: "parcelado", parcelas: 6, periodicidade: "mensais",
    dataInicio: "2026-09-01", primeiroVencimento: "2026-08-10" });
  const l = modulo.parcelasAPagar(c);
  assert.strictEqual(l[0].vencimento, "2026-08-10", "a primeira parcela vence na data informada");
  assert.strictEqual(l[1].vencimento, "2026-09-10");
  assert.strictEqual(l[5].vencimento, "2027-01-10", "as demais andam de mês em mês, no mesmo dia");
  // sem o campo, volta a contar da âncora
  const semCampo = modulo.parcelasAPagar({ ...c, primeiroVencimento: "" });
  assert.strictEqual(semCampo[0].vencimento, "2026-10-01");
  // quinzenal a partir da data informada: mantém o dia da semana dela
  const q = modulo.parcelasAPagar({ ...c, periodicidade: "quinzenais" });
  assert.strictEqual(q[0].vencimento, "2026-08-10");
  assert.strictEqual(q[1].vencimento, "2026-08-24");
});

teste("dia de vencimento ancora as mensais (o 'todo dia 05' do gerenciamento)", () => {
  const c = base({ valor: 120000, modalidade: "parcelado", parcelas: 12, periodicidade: "mensais",
    dataInicio: "2026-09-20", diaVencimento: 5 });
  const l = modulo.parcelasAPagar(c);
  assert.strictEqual(l[0].vencimento, "2026-10-05", "o dia 05 seguinte ao início");
  assert.strictEqual(l[1].vencimento, "2026-11-05");
  assert.strictEqual(l[11].vencimento, "2027-09-05");
  // início antes do dia 05 do próprio mês: a primeira cai no mês do início
  const cedo = modulo.parcelasAPagar({ ...c, dataInicio: "2026-09-01" });
  assert.strictEqual(cedo[0].vencimento, "2026-09-05");
  // o primeiro vencimento informado tem prioridade sobre o dia
  const forcado = modulo.parcelasAPagar({ ...c, primeiroVencimento: "2026-08-05" });
  assert.strictEqual(forcado[0].vencimento, "2026-08-05");
  // o dia se mantém mês a mês, custe o que custar ao calendário: 31 continua
  // 31 onde existe, e só encolhe em fevereiro
  const trintaEUm = modulo.parcelasAPagar({ ...c, diaVencimento: 31 }).map(x => x.vencimento);
  assert.deepStrictEqual(trintaEUm.slice(0, 7),
    ["2026-09-30", "2026-10-31", "2026-11-30", "2026-12-31", "2027-01-31", "2027-02-28", "2027-03-31"]);
  // dia 30 idem, sem escorregar para março
  const trinta = modulo.parcelasAPagar({ ...c, diaVencimento: 30, dataInicio: "2026-12-01" }).map(x => x.vencimento);
  assert.deepStrictEqual(trinta.slice(0, 4), ["2026-12-30", "2027-01-30", "2027-02-28", "2027-03-30"]);
});

teste("extrato mensal: o mês vem da data de contabilização, não do vencimento", () => {
  const contas = [
    // vence em setembro, contabilizada em outubro: entra em outubro
    { id: "a", origem: "contrato", contaId: "empreiteiro", valor: 10000, vencimento: "2026-09-10",
      pago: true, pagoEm: "2026-10-02", valorPago: 10000, contabilizadoEm: "2026-10-15" },
    { id: "b", origem: "avulsa", contaId: "material", valor: 2500, vencimento: "2026-10-05",
      pago: true, pagoEm: "2026-10-05", valorPago: 2400 },
    { id: "c", origem: "avulsa", contaId: "frete", valor: 300, vencimento: "2026-10-20" }, // não paga
    { id: "d", origem: "avulsa", contaId: "taxa_admin_obra", valor: 1200, vencimento: "2026-09-30",
      pago: true, pagoEm: "2026-09-30", valorPago: 1200 },
  ];
  const entradas = [{ id: "e1", contaId: "deposito_proprio", valor: 20000, data: "2026-10-01" }];
  const out = modulo.extratoMensal(contas, entradas, "2026-10");
  assert.deepStrictEqual(out.grupos.map(g => g.grupo.id), ["receitas", "materiais", "maoDeObra"]);
  assert.strictEqual(out.entradas, 20000);
  // 10.000 de empreiteiro + 2.400 de material (o valor PAGO, não o previsto)
  assert.strictEqual(out.custos, 12400);
  assert.strictEqual(out.saldo, 7600);
  const materiais = out.grupos.find(g => g.grupo.id === "materiais");
  assert.deepStrictEqual(materiais.linhas.map(l => [l.conta.id, l.valor]), [["material", 2400]]);
  // setembro tem só a taxa de administração
  const set = modulo.extratoMensal(contas, entradas, "2026-09");
  assert.strictEqual(set.custos, 1200);
  assert.strictEqual(set.saldo, -1200);
  // meses com movimento, mais o mês corrente
  assert.deepStrictEqual(modulo.mesesDoExtrato(contas, entradas, "2026-11-08"), ["2026-09", "2026-10", "2026-11"]);
  // acumulado até outubro: 20.000 de entradas contra 13.600 de custos
  assert.deepStrictEqual(modulo.acumuladoAte(contas, entradas, "2026-10"), { entradas: 20000, custos: 13600, saldo: 6400 });
  assert.strictEqual(modulo.acumuladoAte(contas, entradas, "2026-09").saldo, -1200);
  // conta nova de entrada nasce como depósito de recurso próprio
  assert.strictEqual(modulo.entradaObraVazia("o1").contaId, "deposito_proprio");
  assert.strictEqual(modulo.mesDe("2026-10-02"), "2026-10");
});

teste("recalibrar joga o contrato inteiro para a nova data do 1º pagamento", () => {
  const c = base({ id: "ct9", valor: 120000, modalidade: "parcelado", parcelas: 12, periodicidade: "mensais",
    diaVencimento: 5, dataInicio: "2026-09-20" });
  assert.strictEqual(modulo.primeiroVencimentoContrato(c), "2026-10-05");
  // a obra atrasou: o primeiro pagamento passa para dezembro
  const novo = modulo.recalibrarContrato(c, "2026-12-05");
  assert.strictEqual(novo.primeiroVencimento, "2026-12-05");
  const datas = modulo.contasDoContrato(novo).map(x => x.vencimento);
  assert.deepStrictEqual(datas.slice(0, 3), ["2026-12-05", "2027-01-05", "2027-02-05"]);
  assert.strictEqual(datas[11], "2027-11-05", "as doze andam junto");

  // prévia: mostra de → para só das parcelas em aberto
  const contas = modulo.contasDoContrato(c).map((x, i) => i === 0 ? { ...x, pago: true, pagoEm: "2026-10-05", valorPago: 10000 } : x);
  const previa = modulo.previaRecalibragem(c, "2026-12-05", contas, 3);
  assert.strictEqual(previa.pagas, 1);
  assert.strictEqual(previa.total, 12);
  assert.strictEqual(previa.linhas.length, 3);
  assert.deepStrictEqual([previa.linhas[0].de, previa.linhas[0].para], ["2026-11-05", "2027-01-05"]);
  assert.ok(!previa.linhas.some(l => l.id === contas[0].id), "a parcela paga não entra na prévia");

  // gravando: a paga fica intocada, as demais recebem as datas novas
  const arrumadas = modulo.sincronizarContasDaObra(contas, [novo]);
  const paga = arrumadas.find(x => x.id === contas[0].id);
  assert.ok(paga.pago && paga.vencimento === "2026-10-05", "a parcela paga não se move");
  assert.strictEqual(arrumadas.find(x => x.id === contas[1].id).vencimento, "2027-01-05");
});

teste("no pagamento item a item, a recalibragem é item a item", () => {
  const c = base({ id: "ct7", modelo: "empreitadaGlobal", modalidade: "entradaFinal", entradaEscopo: "item",
    entradaPct: 50, dataAssinatura: "2026-09-01", previsaoConclusao: "2026-12-20",
    itens: [{ descricao: "Portão", valor: 60000, inicio: "2026-10-01", previsao: "2026-11-30" },
            { descricao: "Vitrine", valor: 40000 }] });
  assert.ok(modulo.contratoPorItem(c), "contrato item a item se recalibra por item");
  assert.ok(!modulo.contratoPorItem(base({ modalidade: "parcelado", parcelas: 6 })), "parcelado não");
  assert.deepStrictEqual(modulo.datasDosItens(c),
    [{ inicio: "2026-10-01", previsao: "2026-11-30" }, { inicio: "", previsao: "" }]);

  // a obra atrasou: cada item ganha o seu novo começo e a sua nova conclusão
  const novo = modulo.recalibrarItens(c, [{ inicio: "2026-11-03", previsao: "2027-01-15" },
                                          { inicio: "2027-01-20", previsao: "2027-03-10" }]);
  const datas = modulo.contasDoContrato(novo).map(x => [x.descricao, x.vencimento, !!x.estimada]);
  assert.deepStrictEqual(datas, [
    ["Portão — entrada", "2026-11-03", true],
    ["Portão — conclusão", "2027-01-15", true],
    ["Vitrine — entrada", "2027-01-20", true],
    ["Vitrine — conclusão", "2027-03-10", true],
  ]);
  // os valores não se mexem: metade na entrada, metade na conclusão
  assert.deepStrictEqual(modulo.contasDoContrato(novo).map(x => x.valor), [30000, 30000, 20000, 20000]);

  // prévia entre as duas versões, ignorando o que já foi pago
  const contas = modulo.contasDoContrato(c).map((x, i) => i === 0 ? { ...x, pago: true, pagoEm: "2026-10-01", valorPago: 30000 } : x);
  const previa = modulo.previaEntreContratos(c, novo, contas, 6);
  assert.strictEqual(previa.pagas, 1);
  assert.strictEqual(previa.linhas.length, 3, "a entrada já paga fica fora");
  assert.deepStrictEqual([previa.linhas[0].de, previa.linhas[0].para], ["2026-11-30", "2027-01-15"]);
  // gravando: a entrada paga do Portão não se move
  const arrumadas = modulo.sincronizarContasDaObra(contas, [novo]);
  assert.strictEqual(arrumadas.find(x => x.id === contas[0].id).vencimento, "2026-10-01");
  assert.strictEqual(arrumadas.find(x => x.id === contas[1].id).vencimento, "2027-01-15");
});

teste("a linha da conta é curta; o parágrafo do item fica no detalhe", () => {
  const c = { origem: "contrato", numeroContrato: "0004", servico: "Serralheria",
    favorecido: "MB VIEZZER MONTAGENS INDUSTRIAIS", parcela: 2, totalParcelas: 10, contaId: "serralheiro",
    descricao: "Continuidade da cobertura do espaço novo — ampliação e fechamento de cobertura metálica, com telha metálica simples, estrutura, calhas e rufos. Não inclui a revisão da estrutura existente. — conclusão" };
  assert.strictEqual(modulo.tituloCurtoConta(c), "Contrato 0004 · Parcela 2/10");
  assert.strictEqual(modulo.apoioCurtoConta(c), "MB VIEZZER MONTAGENS INDUSTRIAIS · Serralheria");
  // as duas linhas visíveis são curtas; o texto longo só aparece aberto
  assert.ok(modulo.tituloCurtoConta(c).length < 40);
  assert.ok(modulo.apoioCurtoConta(c).length < 60);
  assert.ok(modulo.detalheConta(c).length > 100, "o detalhe guarda a descrição inteira");
  // conta avulsa: a descrição é o próprio título
  const av = { origem: "avulsa", descricao: "Caçamba de entulho", contaId: "frete" };
  assert.strictEqual(modulo.tituloCurtoConta(av), "Caçamba de entulho");
  assert.strictEqual(modulo.apoioCurtoConta(av), "");
  // parcela sem contrato numerado ainda se identifica
  assert.strictEqual(modulo.tituloCurtoConta({ parcela: 1, totalParcelas: 6, descricao: "Parcela 1/6 (mensal)" }), "Parcela 1/6");
  // descrição curta diz mais que "Parcela 1/2" e fica no lugar dela
  assert.strictEqual(modulo.tituloCurtoConta({ numeroContrato: "0008", parcela: 2, totalParcelas: 2, descricao: "Saldo na conclusão" }),
    "Contrato 0008 · Saldo na conclusão");
  assert.strictEqual(modulo.tituloCurtoConta({ numeroContrato: "0008", parcela: 1, totalParcelas: 2, descricao: "Entrada" }),
    "Contrato 0008 · Entrada");
  assert.strictEqual(modulo.tituloCurtoConta({ numeroContrato: "0009", parcela: 1, totalParcelas: 4, descricao: "Portão basculante — entrada" }),
    "Contrato 0009 · Portão basculante — entrada");
});

teste("mudou a conta do plano, o que já foi pago é reclassificado junto", () => {
  const c = base({ id: "ctg", tipoProfissional: "gestaoObra", valor: 24000, modalidade: "parcelado",
    parcelas: 12, periodicidade: "mensais", diaVencimento: 5, dataInicio: "2026-08-01" });
  const geradas = modulo.contasDoContrato(c);
  assert.strictEqual(geradas[0].contaId, "taxa_admin_obra");
  // como estavam antes: parcela paga classificada na conta antiga
  const antigas = geradas.map((x, i) => ({ ...x, contaId: "mo_diversos",
    ...(i === 0 ? { pago: true, pagoEm: "2026-08-05", valorPago: 2000, contabilizadoEm: "2026-08-06" } : {}) }));
  assert.ok(modulo.contasDesatualizadas(antigas, [c]), "a conta do plano entra na comparação");
  const arrumadas = modulo.sincronizarContasDaObra(antigas, [c]);
  const paga = arrumadas.find(x => x.id === geradas[0].id);
  assert.strictEqual(paga.contaId, "taxa_admin_obra", "a classificação acompanha o contrato");
  assert.ok(paga.pago && paga.valorPago === 2000 && paga.pagoEm === "2026-08-05", "o pagamento fica intacto");
  assert.strictEqual(paga.contabilizadoEm, "2026-08-06");
  // e o extrato do mês passa a mostrá-la em SERVIÇOS & TAXAS
  const ex = modulo.extratoMensal(arrumadas, [], "2026-08");
  assert.deepStrictEqual(ex.grupos.map(g => g.grupo.id), ["servicos"]);
  assert.strictEqual(ex.grupos[0].linhas[0].conta.nome, "Gerenciamento de obra");
  assert.strictEqual(ex.custos, 2000);
});

teste("extrato em matriz: mês a mês, total da obra e estimativa ao lado", () => {
  const contas = [
    { id: "a", contaId: "empreiteiro", valor: 10000, pago: true, pagoEm: "2026-01-20", valorPago: 7150 },
    { id: "b", contaId: "empreiteiro", valor: 6000, pago: true, pagoEm: "2026-02-10", valorPago: 5795 },
    { id: "c", contaId: "material", valor: 500, pago: true, pagoEm: "2026-01-15", valorPago: 480 },
    { id: "d", contaId: "material", valor: 300, pago: true, pagoEm: "2026-02-02", valorPago: 274.9 },
    { id: "e", contaId: "taxa_admin_obra", valor: 2000, pago: true, pagoEm: "2026-03-05", valorPago: 2000 },
    { id: "f", contaId: "frete", valor: 200, pago: false, vencimento: "2026-03-10" },
  ];
  const entradas = [{ id: "e1", contaId: "deposito_proprio", valor: 8390, data: "2026-01-05" },
                    { id: "e2", contaId: "deposito_proprio", valor: 6800, data: "2026-03-01" }];
  const est = modulo.estimativaPorConta([{ contaId: "empreiteiro", valor: 40000 }, { contaId: "empreiteiro", valor: 5000 },
                                         { contaId: "material", valor: 12000 }]);
  assert.deepStrictEqual(est, { empreiteiro: 45000, material: 12000 });

  const m = modulo.extratoMatriz(contas, entradas, ["2026-01", "2026-02", "2026-03"], est);
  assert.deepStrictEqual(m.grupos.map(g => g.grupo.id), ["receitas", "materiais", "maoDeObra", "servicos"]);
  const linha = (grupo, conta) => m.grupos.find(g => g.grupo.id === grupo).linhas.find(l => l.conta.id === conta);
  assert.deepStrictEqual(linha("maoDeObra", "empreiteiro").valores, [7150, 5795, 0]);
  assert.strictEqual(linha("maoDeObra", "empreiteiro").total, 12945);
  assert.strictEqual(linha("maoDeObra", "empreiteiro").estimado, 45000, "a estimativa entra ao lado do contabilizado");
  assert.deepStrictEqual(linha("materiais", "material").valores, [480, 274.9, 0]);
  // a conta não paga não entra
  assert.strictEqual(m.grupos.find(g => g.grupo.id === "materiais").linhas.some(l => l.conta.id === "frete"), false);
  // totais por coluna e saldo
  assert.deepStrictEqual(m.entradas.valores, [8390, 0, 6800]);
  assert.deepStrictEqual(m.custos.valores, [7630, 6069.9, 2000]);
  assert.deepStrictEqual(m.saldo.valores, [760, -6069.9, 4800]);
  assert.strictEqual(m.custos.total, 15699.9);
  assert.strictEqual(m.saldo.total, -509.9);
  assert.strictEqual(m.custos.estimado, 57000, "estimativa dos três grupos de custo");

  // sem meses pedidos, sobra o total da obra — é como a tela abre
  const soTotal = modulo.extratoMatriz(contas, entradas, [], est);
  assert.deepStrictEqual(soTotal.meses, []);
  assert.strictEqual(soTotal.saldo.total, -509.9);
  assert.strictEqual(soTotal.grupos.find(g => g.grupo.id === "maoDeObra").total, 12945);
  // conta só estimada aparece, com contabilizado zero
  const so = modulo.extratoMatriz([], [], [], { pintor: 3000 });
  assert.strictEqual(so.grupos[0].linhas[0].conta.id, "pintor");
  assert.strictEqual(so.grupos[0].linhas[0].total, 0);
  assert.strictEqual(so.grupos[0].linhas[0].estimado, 3000);
});

teste("empreiteiro: sextas alternadas, e feriado antecipa para a quinta", () => {
  const c = base({ valor: 80000, modalidade: "parcelado", parcelas: 6, periodicidade: "quinzenais",
    tipoProfissional: "empreiteiro", dataInicio: "2026-03-06" });
  const datas = modulo.parcelasAPagar(c).map(x => x.vencimento);
  // 06/03/2026 é sexta: a primeira parcela cai na segunda sexta seguinte
  assert.strictEqual(datas[0], "2026-03-20");
  // 03/04/2026 é sexta-feira santa → paga-se na quinta, 02/04
  assert.strictEqual(datas[1], "2026-04-02");
  // a cadência não se perde: a seguinte volta para a sexta
  assert.strictEqual(datas[2], "2026-04-17");
  // 01/05/2026 (sexta, Dia do Trabalho) → 30/04
  assert.strictEqual(datas[3], "2026-04-30");
  assert.deepStrictEqual(datas.slice(4), ["2026-05-15", "2026-05-29"]);
  // desligando o ajuste, os feriados ficam
  const semAjuste = modulo.parcelasAPagar({ ...c, ajusteFeriado: "nenhum" }).map(x => x.vencimento);
  assert.deepStrictEqual(semAjuste.slice(0, 4), ["2026-03-20", "2026-04-03", "2026-04-17", "2026-05-01"]);
  // semanal também é sexta: 01/05 vira 30/04
  const sem = modulo.parcelasAPagar({ ...c, periodicidade: "semanais", parcelas: 3, dataInicio: "2026-04-20" });
  assert.deepStrictEqual(sem.map(x => x.vencimento), ["2026-04-24", "2026-04-30", "2026-05-08"]);
  // Natal de 2026 cai na sexta; e 01/01/2027 também → 31/12
  const natal = modulo.parcelasAPagar({ ...c, parcelas: 3, dataInicio: "2026-11-25" });
  assert.deepStrictEqual(natal.map(x => x.vencimento), ["2026-12-04", "2026-12-18", "2026-12-31"]);
  // outro dia da semana: quem paga na segunda escolhe segunda
  const naSegunda = modulo.parcelasAPagar({ ...c, diaSemana: 1, parcelas: 4, dataInicio: "2026-03-06" });
  assert.deepStrictEqual(naSegunda.map(x => x.vencimento), ["2026-03-16", "2026-03-30", "2026-04-13", "2026-04-27"]);
  assert.strictEqual(new Date(naSegunda[0].vencimento + "T12:00:00").getDay(), 1, "segunda-feira");
  // e o feriado antecipa igual: 20/11/2026 é sexta (Consciência Negra)
  const naSexta = modulo.parcelasAPagar({ ...c, parcelas: 2, dataInicio: "2026-10-23" });
  assert.deepStrictEqual(naSexta.map(x => x.vencimento), ["2026-11-06", "2026-11-19"]);
  // mensal não é afetado pela regra de dia da semana
  const mensal = modulo.parcelasAPagar({ ...c, periodicidade: "mensais", parcelas: 3, diaVencimento: 25, dataInicio: "2026-11-01" });
  assert.deepStrictEqual(mensal.map(x => x.vencimento), ["2026-11-25", "2026-12-25", "2027-01-25"]);
});

teste("quinzenal de 15 dias corridos: data fixa, sem dia da semana nem feriado", () => {
  const c = base({ valor: 60000, modalidade: "parcelado", parcelas: 6, periodicidade: "quinzeDias",
    dataInicio: "2026-03-06" });
  const datas = modulo.parcelasAPagar(c).map(x => x.vencimento);
  // 15 dias da âncora e daí de 15 em 15, caindo em qualquer dia da semana
  assert.deepStrictEqual(datas, ["2026-03-21", "2026-04-05", "2026-04-20", "2026-05-05", "2026-05-20", "2026-06-04"]);
  assert.strictEqual(new Date(datas[0] + "T12:00:00").getDay(), 6, "sábado — a data manda, não o dia da semana");
  // não antecipa em feriado: 01/05/2026 é sexta e feriado, e fica
  const noFeriado = modulo.parcelasAPagar({ ...c, parcelas: 2, dataInicio: "2026-04-16" }).map(x => x.vencimento);
  assert.deepStrictEqual(noFeriado, ["2026-05-01", "2026-05-16"]);
  // com o primeiro vencimento informado, conta dali
  const informado = modulo.parcelasAPagar({ ...c, parcelas: 3, primeiroVencimento: "2026-07-10" }).map(x => x.vencimento);
  assert.deepStrictEqual(informado, ["2026-07-10", "2026-07-25", "2026-08-09"]);
  // a descrição diz a cadência
  assert.ok(modulo.parcelasAPagar(c)[0].descricao.includes("a cada 15 dias"));
  // a quinzena de sextas continua como antes
  const sextas = modulo.parcelasAPagar({ ...c, periodicidade: "quinzenais" }).map(x => x.vencimento);
  assert.strictEqual(sextas[0], "2026-03-20");
});

// ── Quadro de estimativa por conta do P&L ───────────────────────
const linhas = (itens) => modulo.linhasEstimativaPL(itens, modulo.GRUPOS_PL, modulo.PLANO_CONTAS);
const daConta = (itens, id) => linhas(itens).find(l => l.contaId === id);

teste("o quadro tem uma linha para cada conta do plano, na ordem do plano", () => {
  const ls = linhas([]);
  assert.strictEqual(ls.length, modulo.PLANO_CONTAS.length, "toda conta precisa de um campo");
  assert.deepStrictEqual(ls.map(l => l.contaId).slice(0, 3), modulo.PLANO_CONTAS.slice(0, 3).map(c => c.id));
  // conta sem estimativa vem vazia, não zerada
  assert.strictEqual(daConta([], "material").valorQuadro, null);
  assert.strictEqual(daConta([], "material").total, 0);
  assert.strictEqual(daConta([], "material").editavel, true);
});

teste("digitar um valor cria o item de quadro; digitar de novo troca o mesmo", () => {
  const um = modulo.definirEstimativaDaConta([], "material", 120000, "e1");
  assert.strictEqual(um.length, 1);
  assert.strictEqual(um[0].origem, "quadro");
  assert.strictEqual(um[0].valor, 120000);
  assert.strictEqual(daConta(um, "material").valorQuadro, 120000);
  const dois = modulo.definirEstimativaDaConta(um, "material", 135500.5, "e2");
  assert.strictEqual(dois.length, 1, "não pode duplicar a linha da mesma conta");
  assert.strictEqual(dois[0].id, "e1", "o item é o mesmo, só o valor muda");
  assert.strictEqual(dois[0].valor, 135500.5);
});

teste("apagar o campo tira a conta da estimativa, não a estima em zero", () => {
  const com = modulo.definirEstimativaDaConta([], "frete", 3000, "e1");
  for (const vazio of ["", null, 0, "0"]) {
    const sem = modulo.definirEstimativaDaConta(com, "frete", vazio, "e2");
    assert.deepStrictEqual(sem, [], `"${vazio}" tinha que apagar o item`);
    assert.strictEqual(daConta(sem, "frete").valorQuadro, null);
  }
});

teste("conta com item detalhado não é editável pelo quadro", () => {
  const detalhado = [{ id: "d1", contaId: "empreiteiro", valor: 200000, observacao: "Contrato Zé" }];
  const l = daConta(detalhado, "empreiteiro");
  assert.strictEqual(l.editavel, false, "mexer no quadro esconderia de onde o valor veio");
  assert.strictEqual(l.detalhados, 1);
  assert.strictEqual(l.total, 200000);
  assert.strictEqual(l.valorQuadro, null);
});

teste("quadro e detalhe convivem na mesma conta e somam", () => {
  const misto = modulo.definirEstimativaDaConta(
    [{ id: "d1", contaId: "material", valor: 50000 }], "material", 20000, "e1");
  const l = daConta(misto, "material");
  assert.strictEqual(l.total, 70000);
  assert.strictEqual(l.valorQuadro, 20000);
  assert.strictEqual(l.detalhados, 1);
  // e o total por conta continua batendo com quem já lia a estimativa
  assert.strictEqual(modulo.estimativaPorConta(misto).material, 70000);
});

teste("o resultado estimado é entradas menos custos, sem as excluídas", () => {
  let itens = [];
  itens = modulo.definirEstimativaDaConta(itens, "deposito_proprio", 900000, "e1");
  itens = modulo.definirEstimativaDaConta(itens, "material", 400000, "e2");
  itens = modulo.definirEstimativaDaConta(itens, "empreiteiro", 250000, "e3");
  itens = modulo.definirEstimativaDaConta(itens, "impostos", 50000, "e4");
  itens = modulo.definirEstimativaDaConta(itens, "reembolsos", 30000, "e5");
  const t = modulo.totaisEstimativaPL(itens, modulo.GRUPOS_PL, modulo.PLANO_CONTAS);
  assert.strictEqual(t.porGrupo.receitas, 900000);
  assert.strictEqual(t.porGrupo.materiais, 400000);
  assert.strictEqual(t.porGrupo.maoDeObra, 250000);
  assert.strictEqual(t.porGrupo.servicos, 50000);
  assert.strictEqual(t.porGrupo.excluidas, 30000, "aparece no quadro");
  assert.strictEqual(t.resultado, 200000, "mas fica fora do resultado");
});

// ── Carga única da estimativa (Reforma Loja Cobop) ──────────────
const CARGA = modulo.CARGA_ESTIMATIVA_UNICA;
const ids = () => { let n = 0; return () => "s" + (++n); };
const obraCobop = (extra) => ({ id: "o1", nome: "Reforma Loja Cobop", ...extra });

teste("toda conta da carga existe no plano", () => {
  for (const id of Object.keys(CARGA.valores)) {
    assert.ok(modulo.PLANO_CONTAS.some(c => c.id === id), `conta "${id}" não existe no plano`);
  }
});

teste("a carga soma exatamente o total da planilha", () => {
  const v = CARGA.valores;
  const soma = Object.keys(v).reduce((a, k) => a + v[k], 0);
  assert.strictEqual(Math.round(soma * 100) / 100, CARGA.total);
  assert.strictEqual(CARGA.total, 1030000);
});

teste("preenche a obra nomeada e fecha no total", () => {
  const o = modulo.estimativaCargaUnica(obraCobop(), CARGA, ids());
  assert.ok(o, "a obra alvo tinha que ser preenchida");
  assert.strictEqual(o.estimativaPL.length, Object.keys(CARGA.valores).length);
  assert.ok(o.estimativaPL.every(i => i.origem === "quadro"), "entra como item de quadro, editável no Preencher");
  assert.ok(o.estimativaCarregadaEm, "sem a marca, carregaria de novo a cada render");
  const t = modulo.totaisEstimativaPL(o.estimativaPL, modulo.GRUPOS_PL, modulo.PLANO_CONTAS);
  assert.strictEqual(t.porGrupo.materiais, 367529.57);
  assert.strictEqual(t.porGrupo.maoDeObra, 528470.43);
  assert.strictEqual(t.porGrupo.servicos, 134000);
  const est = modulo.estimativaPorConta(o.estimativaPL);
  const soma = Object.keys(est).reduce((a, k) => a + est[k], 0);
  assert.strictEqual(Math.round(soma * 100) / 100, 1030000);
});

teste("o nome casa sem depender de acento nem de caixa", () => {
  for (const nome of ["Reforma Loja Cobop", "reforma loja cobop", "REFORMA LOJA COBOP", " Reforma Loja Cóbop "]) {
    assert.ok(modulo.estimativaCargaUnica(obraCobop({ nome }), CARGA, ids()), `"${nome}" tinha que casar`);
  }
});

teste("nenhuma outra obra é tocada", () => {
  for (const nome of ["Loja COBOP", "Reforma Loja Cobop 2", "Casa do Renato", "", null]) {
    assert.strictEqual(modulo.estimativaCargaUnica(obraCobop({ nome }), CARGA, ids()), null, `"${nome}" não podia casar`);
  }
});

teste("carrega uma vez só, e nunca por cima do que já foi digitado", () => {
  const marcada = obraCobop({ estimativaCarregadaEm: "2026-09-09T12:00:00.000Z" });
  assert.strictEqual(modulo.estimativaCargaUnica(marcada, CARGA, ids()), null, "a marca segura a segunda carga");
  // e mesmo sem a marca, estimativa existente manda
  const comDado = obraCobop({ estimativaPL: [{ id: "d1", contaId: "material", valor: 1 }] });
  assert.strictEqual(modulo.estimativaCargaUnica(comDado, CARGA, ids()), null, "não pode passar por cima de número digitado");
  // rodar de novo no resultado também não repete
  const uma = modulo.estimativaCargaUnica(obraCobop(), CARGA, ids());
  assert.strictEqual(modulo.estimativaCargaUnica(uma, CARGA, ids()), null);
});

// ── O cliente paga os fornecedores direto ───────────────────────
const plComCustos = () => {
  let itens = [];
  itens = modulo.definirEstimativaDaConta(itens, "material", 400000, "e1");
  itens = modulo.definirEstimativaDaConta(itens, "empreiteiro", 250000, "e2");
  itens = modulo.definirEstimativaDaConta(itens, "impostos", 50000, "e3");
  itens = modulo.definirEstimativaDaConta(itens, "reembolsos", 30000, "e4");
  return itens;
};

teste("sem o tique, o fecho da estimativa continua o resultado", () => {
  const f = modulo.fechoEstimativaPL(plComCustos(), modulo.GRUPOS_PL, modulo.PLANO_CONTAS, false);
  assert.strictEqual(f.rotulo, "Resultado estimado da obra");
  assert.strictEqual(f.valor, -700000, "sem entrada, o resultado é o custo no negativo");
});

teste("com o tique, o fecho vira o custo e nunca é negativo", () => {
  const f = modulo.fechoEstimativaPL(plComCustos(), modulo.GRUPOS_PL, modulo.PLANO_CONTAS, true);
  assert.strictEqual(f.rotulo, "Custo estimado da obra");
  assert.strictEqual(f.valor, 700000, "o mesmo número, positivo");
  assert.ok(f.valor >= 0);
  // "Excluídas" fica de fora dos dois jeitos
  assert.strictEqual(f.porGrupo.excluidas, 30000);
  assert.ok(!String(f.valor).includes("730000"));
});

teste("com entrada estimada, o tique ainda mostra só o custo", () => {
  const comEntrada = modulo.definirEstimativaDaConta(plComCustos(), "deposito_proprio", 900000, "e5");
  const sem = modulo.fechoEstimativaPL(comEntrada, modulo.GRUPOS_PL, modulo.PLANO_CONTAS, false);
  const com = modulo.fechoEstimativaPL(comEntrada, modulo.GRUPOS_PL, modulo.PLANO_CONTAS, true);
  assert.strictEqual(sem.valor, 200000);
  assert.strictEqual(com.valor, 700000, "o custo não muda por existir entrada lançada");
});

teste("a última linha do extrato troca de fecho com o tique", () => {
  const contas = [
    { id: "c1", obraId: "o1", contaId: "material", valor: 1000, pago: true, valorPago: 1000, pagoEm: "2026-03-10" },
    { id: "c2", obraId: "o1", contaId: "empreiteiro", valor: 500, pago: true, valorPago: 500, pagoEm: "2026-03-20" },
  ];
  const est = modulo.estimativaPorConta(plComCustos());
  const ex = modulo.extratoMatriz(contas, [], ["2026-03"], est);

  const saldo = modulo.linhaFinalExtrato(ex, false);
  assert.strictEqual(saldo.rotulo, "SALDO FINAL");
  assert.strictEqual(saldo.total, -1500, "sem entrada, o saldo é o custo no negativo");
  assert.strictEqual(saldo.negativo, true);

  const custo = modulo.linhaFinalExtrato(ex, true);
  assert.strictEqual(custo.rotulo, "CUSTO TOTAL");
  assert.strictEqual(custo.total, 1500, "o mesmo número, positivo");
  assert.strictEqual(custo.negativo, false);
  assert.deepStrictEqual(custo.valores, ex.custos.valores);
});

teste("a coluna Estimado passa a fechar nas duas linhas", () => {
  const contas = [{ id: "c1", obraId: "o1", contaId: "material", valor: 1000, pago: true, valorPago: 1000, pagoEm: "2026-03-10" }];
  const comEntrada = modulo.definirEstimativaDaConta(plComCustos(), "deposito_proprio", 900000, "e5");
  const ex = modulo.extratoMatriz(contas, [], ["2026-03"], modulo.estimativaPorConta(comEntrada));
  // custo estimado = 400.000 + 250.000 + 50.000
  assert.strictEqual(modulo.linhaFinalExtrato(ex, true).estimado, 700000);
  // saldo estimado = 900.000 − 700.000
  assert.strictEqual(modulo.linhaFinalExtrato(ex, false).estimado, 200000);
});

// ── O P&L da obra, conta a conta ────────────────────────────────
const pl = (itens, contas) => modulo.plDaObra(itens, contas, modulo.GRUPOS_PL, modulo.PLANO_CONTAS);
const pagas = [
  { id: "c1", obraId: "o1", contaId: "material",    valor: 300000, pago: true, valorPago: 300000, pagoEm: "2026-03-10" },
  { id: "c2", obraId: "o1", contaId: "empreiteiro", valor: 200000, pago: true, valorPago: 200000, pagoEm: "2026-04-15" },
  { id: "c3", obraId: "o1", contaId: "material",    valor:  50000, pago: false, vencimento: "2026-05-01" },
];

teste("o P&L junta estimado e realizado na estrutura do plano", () => {
  const r = pl(plComCustos(), pagas);
  const linha = (id) => r.blocos.flatMap(b => b.linhas).find(l => l.conta.id === id);
  assert.strictEqual(linha("material").estimado, 400000);
  assert.strictEqual(linha("material").realizado, 350000, "conta lançada a pagar entra no realizado");
  assert.strictEqual(linha("material").saldo, 50000);
  assert.strictEqual(linha("empreiteiro").realizado, 200000);
  assert.strictEqual(linha("impostos").realizado, 0, "estimado sem realizado aparece com zero");
  // os grupos vêm na ordem do plano
  assert.deepStrictEqual(r.blocos.map(b => b.grupo.id), ["materiais", "maoDeObra", "servicos", "excluidas"]);
});

teste("conta sem nenhum dos dois lados não ocupa linha", () => {
  const r = pl([], pagas);
  const ids = r.blocos.flatMap(b => b.linhas).map(l => l.conta.id);
  assert.deepStrictEqual(ids.sort(), ["empreiteiro", "material"], "só o que tem realizado");
  assert.ok(ids.length < modulo.PLANO_CONTAS.length);
  assert.strictEqual(pl([], []).vazio, true);
});

teste("o custo soma só os grupos de custo; excluídas fica de fora", () => {
  const r = pl(plComCustos(), pagas);
  assert.strictEqual(r.custo.estimado, 700000, "400 + 250 + 50, sem os 30 de reembolsos");
  assert.strictEqual(r.custo.realizado, 550000);
  const exc = r.blocos.find(b => b.grupo.id === "excluidas");
  assert.strictEqual(exc.estimado, 30000, "aparece no quadro");
});

teste("entradas e resultado saem dos dois lados", () => {
  const comEntrada = modulo.definirEstimativaDaConta(plComCustos(), "deposito_proprio", 900000, "e5");
  const r = pl(comEntrada, pagas);
  assert.strictEqual(r.entradas.estimado, 900000);
  assert.strictEqual(r.entradas.realizado, 0, "entrada não vem de conta a pagar");
  assert.strictEqual(r.resultado.estimado, 200000);
  assert.strictEqual(r.resultado.realizado, -550000);
});

console.log("\n--- anel de progresso do custo ---");
teste("o anel é o realizado sobre o estimado", () => {
  const p = modulo.progressoCusto({ estimado: 1000000, realizado: 500000 });
  assert.strictEqual(p.medivel, true);
  assert.strictEqual(p.pct, 50);
  assert.strictEqual(p.arco, 50);
  assert.strictEqual(p.acima, false);
  assert.strictEqual(p.resta, 500000);
});

teste("gasto acima do estimado avisa, e o anel não dá mais que a volta", () => {
  const p = modulo.progressoCusto({ estimado: 100000, realizado: 130000 });
  assert.strictEqual(p.pct, 130, "o número diz a verdade");
  assert.strictEqual(p.arco, 100, "o desenho não pode passar de uma volta");
  assert.strictEqual(p.acima, true);
  assert.strictEqual(p.resta, -30000);
});

teste("sem estimativa não há contra o que medir", () => {
  for (const c of [{ estimado: 0, realizado: 5000 }, { estimado: 0, realizado: 0 }, null]) {
    assert.strictEqual(modulo.progressoCusto(c).medivel, false, JSON.stringify(c));
  }
  // e nada de dividir por zero
  assert.strictEqual(modulo.progressoCusto({ estimado: 0, realizado: 9 }).pct, 0);
});

console.log("\n--- prestadores, um anel por ofício ---");
const prest = (itens, contas) => modulo.prestadoresDoPL(itens, contas, modulo.GRUPOS_PL, modulo.PLANO_CONTAS);
const estOficios = () => {
  let i = [];
  const por = { empreiteiro: 174800, eletricista: 34960, pintor: 43700, gesseiro: 85440,
                serralheiro: 117362, lixador_concreto: 3277.5, taxa_admin_obra: 134000 };
  let n = 0;
  for (const k of Object.keys(por)) i = modulo.definirEstimativaDaConta(i, k, por[k], "p" + (++n));
  return i;
};

teste("traz a mão de obra inteira mais o gerenciamento", () => {
  const r = prest(estOficios(), []);
  const ids = r.linhas.map(l => l.conta.id);
  assert.ok(ids.includes("taxa_admin_obra"), "gerenciamento é prestador, mesmo morando em Serviços");
  assert.ok(ids.includes("empreiteiro") && ids.includes("gesseiro") && ids.includes("serralheiro"));
  assert.strictEqual(r.total.estimado, 593539.5);
});

teste("do maior orçamento para o menor", () => {
  const r = prest(estOficios(), []);
  assert.deepStrictEqual(r.linhas.map(l => l.conta.id),
    ["empreiteiro", "taxa_admin_obra", "serralheiro", "gesseiro", "pintor", "eletricista", "lixador_concreto"]);
});

teste("material e imposto não são prestador", () => {
  const comMaterial = modulo.definirEstimativaDaConta(estOficios(), "material", 999999, "x1");
  const r = prest(modulo.definirEstimativaDaConta(comMaterial, "impostos", 50000, "x2"), []);
  const ids = r.linhas.map(l => l.conta.id);
  assert.ok(!ids.includes("material"), "material é insumo, não gente");
  assert.ok(!ids.includes("impostos"), "imposto é custo do escritório");
});

teste("cada ofício traz o seu anel", () => {
  const pagas = [
    { id: "c1", obraId: "o1", contaId: "empreiteiro", valor: 87400, pago: true, valorPago: 87400, pagoEm: "2026-03-10" },
    { id: "c2", obraId: "o1", contaId: "gesseiro", valor: 100000, pago: true, valorPago: 100000, pagoEm: "2026-04-10" },
    { id: "c3", obraId: "o1", contaId: "pintor", valor: 10000, pago: false, vencimento: "2026-05-10", contratoId: "ctp" },
  ];
  const r = prest(estOficios(), pagas);
  const de = (id) => r.linhas.find(l => l.conta.id === id);
  assert.strictEqual(de("empreiteiro").progresso.pct, 50);
  assert.strictEqual(de("empreiteiro").progresso.acima, false);
  assert.strictEqual(de("gesseiro").progresso.pct, 117, "gesseiro estourou");
  assert.strictEqual(de("gesseiro").progresso.acima, true);
  assert.strictEqual(de("gesseiro").progresso.arco, 100, "o anel não dá mais que a volta");
  assert.strictEqual(de("pintor").progresso.pct, 0, "parcela de contrato em aberto não é realizado");
  assert.strictEqual(de("serralheiro").realizado, 0);
  assert.strictEqual(r.total.realizado, 187400);
});

teste("ofício que só tem pagamento aparece; sem nenhum lado, não", () => {
  const soPago = [{ id: "c1", obraId: "o1", contaId: "encanador", valor: 5000, pago: true, valorPago: 5000, pagoEm: "2026-03-01" }];
  const r = prest([], soPago);
  assert.deepStrictEqual(r.linhas.map(l => l.conta.id), ["encanador"]);
  assert.strictEqual(r.linhas[0].progresso.medivel, false, "sem estimativa não há anel");
  assert.strictEqual(prest([], []).vazio, true);
});

console.log("\n--- anéis por fornecedor e por contrato ---");
const contasDeDois = [
  // Zé Empreiteiro: 3 parcelas de 100, uma paga
  { id: "z1", obraId: "o1", contratoId: "ctr1", prestadorId: "f1", favorecido: "Zé Empreiteiro", valor: 100, pago: true, valorPago: 100, pagoEm: "2026-03-10", vencimento: "2026-03-10" },
  { id: "z2", obraId: "o1", contratoId: "ctr1", prestadorId: "f1", favorecido: "Zé Empreiteiro", valor: 100, pago: false, vencimento: "2026-04-10" },
  { id: "z3", obraId: "o1", contratoId: "ctr1", prestadorId: "f1", favorecido: "Zé Empreiteiro", valor: 100, pago: false, vencimento: "2026-01-10" }, // vencida
  // Serralheria: 1 conta paga inteira
  { id: "s1", obraId: "o1", contratoId: "ctr2", prestadorId: "f2", favorecido: "Serralheria", valor: 500, pago: true, valorPago: 500, pagoEm: "2026-02-01", vencimento: "2026-02-01" },
];
const gruposPor = (visao) => modulo.agruparContas(contasDeDois, visao, { hoje: "2026-03-15",
  nomePrestador: (id) => ({ f1: "Zé Empreiteiro", f2: "Serralheria" })[id],
  nomeContrato: (id) => ({ ctr1: "Empreitada da casa", ctr2: "Esquadrias" })[id] });

teste("só fornecedor e contrato viram anel; mês e ano seguem em barra", () => {
  assert.strictEqual(modulo.visaoUsaAnel("fornecedor"), true);
  assert.strictEqual(modulo.visaoUsaAnel("contrato"), true);
  assert.strictEqual(modulo.visaoUsaAnel("mes"), false, "série temporal é barra");
  assert.strictEqual(modulo.visaoUsaAnel("ano"), false);
  assert.strictEqual(modulo.visaoUsaAnel(undefined), false);
});

teste("por fornecedor, o anel é o pago sobre o devido", () => {
  const r = modulo.aneisDosGrupos(gruposPor("fornecedor"));
  const ze = r.linhas.find(l => /Zé/.test(l.titulo));
  assert.strictEqual(ze.total, 300);
  assert.strictEqual(ze.pago, 100);
  assert.strictEqual(ze.progresso.pct, 33);
  assert.strictEqual(ze.vencido, 100, "a parcela de janeiro está em atraso");
  const ser = r.linhas.find(l => /Serralheria/.test(l.titulo));
  assert.strictEqual(ser.progresso.pct, 100, "pago por inteiro fecha o anel");
  assert.strictEqual(ser.vencido, 0);
  assert.strictEqual(r.total.total, 800);
  assert.strictEqual(r.total.pago, 600);
});

teste("por contrato, o anel é o quanto do contrato já foi pago", () => {
  const r = modulo.aneisDosGrupos(gruposPor("contrato"));
  // agruparContas já ordena do maior total para o menor nas visões por nome
  assert.deepStrictEqual(r.linhas.map(l => l.titulo), ["Esquadrias", "Empreitada da casa"]);
  const de = (t) => r.linhas.find(l => l.titulo === t);
  assert.strictEqual(de("Empreitada da casa").progresso.pct, 33);
  assert.strictEqual(de("Esquadrias").progresso.pct, 100);
});

teste("grupo sem valor nenhum não ocupa cartão", () => {
  const r = modulo.aneisDosGrupos([{ chave: "x", titulo: "Vazio", totais: { total: 0, pago: 0, aberto: 0, vencido: 0 } }]);
  assert.strictEqual(r.vazio, true);
  assert.strictEqual(modulo.aneisDosGrupos([]).vazio, true);
  assert.strictEqual(modulo.aneisDosGrupos(null).vazio, true);
});

console.log("\n--- parcelas órfãs de contrato removido ---");
const ctr = { id: "ctr1", obraId: "o1", tipoProfissional: "empreitadaMaoDeObra", nomeContratado: "Zé",
              valor: 120000, parcelas: 2, primeiroVencimento: "2026-03-10", periodicidade: "mensais" };
const parcelas = () => modulo.contasDoContrato(ctr);

teste("remover o contrato leva as parcelas em aberto junto", () => {
  const antes = parcelas();
  assert.strictEqual(antes.length, 2);
  const depois = modulo.removerContasDoContrato(antes, "ctr1");
  assert.deepStrictEqual(depois, [], "nenhuma parcela em aberto pode sobrar");
});

teste("parcela paga fica, mesmo com o contrato removido", () => {
  const comPaga = parcelas().map((p, i) => (i === 0 ? { ...p, pago: true, valorPago: p.valor, pagoEm: "2026-03-10" } : p));
  const depois = modulo.removerContasDoContrato(comPaga, "ctr1");
  assert.strictEqual(depois.length, 1);
  assert.strictEqual(depois[0].pago, true, "o dinheiro saiu — esconder falsificaria o realizado");
});

teste("a faxina tira a órfã que sobrou de uma remoção antiga", () => {
  const orfas = parcelas();                        // contrato "ctr1" não existe mais
  const avulsa = { id: "a1", obraId: "o1", descricao: "Areia", valor: 500, pago: false };
  const r = modulo.removerOrfasDeContrato(orfas.concat([avulsa]), []);
  assert.deepStrictEqual(r.map(c => c.id), ["a1"], "só a avulsa fica");
});

teste("a faxina não encosta em parcela de contrato que existe", () => {
  const r = modulo.removerOrfasDeContrato(parcelas(), [ctr]);
  assert.strictEqual(r.length, 2);
  // e reconhece o contrato pela coleção antiga também
  const r2 = modulo.removerOrfasDeContrato(parcelas(), [{ id: "ctr1", clienteId: "c1" }]);
  assert.strictEqual(r2.length, 2, "lista completa inclui os contratos legados");
});

teste("órfã paga sobrevive à faxina", () => {
  const comPaga = parcelas().map((p, i) => (i === 0 ? { ...p, pago: true, valorPago: p.valor, pagoEm: "2026-03-10" } : p));
  const r = modulo.removerOrfasDeContrato(comPaga, []);
  assert.strictEqual(r.length, 1);
  assert.strictEqual(r[0].pago, true);
});

teste("a faxina muda a assinatura, então a tela grava sozinha", () => {
  const antes = parcelas();
  const depois = modulo.removerOrfasDeContrato(antes, []);
  assert.notStrictEqual(modulo.assinaturaContas(depois), modulo.assinaturaContas(antes),
    "sem mudar a assinatura o efeito não gravaria e a órfã voltaria a aparecer");
});

console.log("\n--- folha de comprovantes ---");
const comp = (n) => ({ url: `http://x/${n}`, public_id: n, nome: `${n}.png`, bytes: 1000, formato: "png", resourceType: "image" });
const compPdf = { url: "http://x/p", public_id: "p", nome: "recibo.pdf", bytes: 2000, formato: "pdf", resourceType: "raw" };
const doFornecedor = [
  { id: "a", obraId: "o1", favorecido: "Padovan", descricao: "Parcela 2", valor: 9583.33, pago: true, valorPago: 9583.33, pagoEm: "2026-04-07", comprovante: comp("c2") },
  { id: "b", obraId: "o1", favorecido: "Padovan", descricao: "Parcela 1", valor: 9583.33, pago: true, valorPago: 9583.33, pagoEm: "2026-03-07", comprovante: comp("c1") },
  { id: "c", obraId: "o1", favorecido: "Padovan", descricao: "Parcela 3", valor: 9583.33, pago: true, valorPago: 9000, pagoEm: "2026-05-07", comprovante: compPdf },
  { id: "d", obraId: "o1", favorecido: "Padovan", descricao: "Parcela 4", valor: 9583.33, pago: true, valorPago: 9583.33, pagoEm: "2026-06-07" },
  { id: "e", obraId: "o1", favorecido: "Padovan", descricao: "Parcela 5", valor: 9583.33, pago: false, vencimento: "2026-07-07", comprovante: comp("x") },
];

teste("a folha junta só o que foi pago, em ordem de pagamento", () => {
  const f = modulo.folhaDeComprovantes(doFornecedor, "Padovan Arquitetos");
  assert.strictEqual(f.titulo, "Padovan Arquitetos");
  assert.deepStrictEqual(f.linhas.map(l => l.id), ["b", "a", "c", "d"], "conta em aberto não entra, e a ordem é a das datas");
  assert.strictEqual(f.periodo.de, "2026-03-07");
  assert.strictEqual(f.periodo.ate, "2026-06-07");
});

teste("o total é o que saiu, não o que estava previsto", () => {
  const f = modulo.folhaDeComprovantes(doFornecedor, "Padovan");
  assert.strictEqual(f.total, 37749.99, "9583,33 × 3 + os 9.000 efetivamente pagos na parcela 3");
});

teste("a folha separa foto, PDF e o que não tem comprovante", () => {
  const f = modulo.folhaDeComprovantes(doFornecedor, "Padovan");
  assert.strictEqual(f.comImagem, 2);
  assert.strictEqual(f.emPdf, 1, "PDF não desenha junto das fotos — vai listado");
  assert.strictEqual(f.semComprovante, 1);
  const pdf = f.linhas.find(l => l.id === "c");
  assert.strictEqual(pdf.ehPdf, true);
  assert.strictEqual(pdf.temImagem, false);
  const sem = f.linhas.find(l => l.id === "d");
  assert.strictEqual(sem.comprovante, null, "aparece como pendência, não some");
});

teste("fornecedor sem pagamento não gera folha", () => {
  const f = modulo.folhaDeComprovantes([{ id: "x", pago: false, valor: 100 }], "Ninguém");
  assert.strictEqual(f.vazio, true);
  assert.strictEqual(modulo.folhaDeComprovantes([], "x").vazio, true);
  assert.strictEqual(modulo.folhaDeComprovantes(null, "x").total, 0);
});


// ── recalibrar um pedido ────────────────────────────────────────
const pedidoContas = () => ([
  { id: "a", cotacaoId: "ct1", numeroPedido: "0004", favorecido: "Ferro Pronto", descricao: "1ª entrega", vencimento: "2026-10-02", pago: false },
  { id: "b", cotacaoId: "ct1", numeroPedido: "0004", favorecido: "Ferro Pronto", descricao: "2ª entrega", vencimento: "2026-11-10", pago: false },
  { id: "c", cotacaoId: "ct1", numeroPedido: "0004", favorecido: "Ferro Pronto", descricao: "3ª entrega", vencimento: "2026-12-05", pago: false },
  { id: "z", cotacaoId: "ct2", vencimento: "2026-10-20", pago: false },
]);

teste("o pedido escorrega inteiro, mantendo o intervalo entre as entregas", () => {
  const r = modulo.recalibrarPedido(pedidoContas(), "ct1", "2026-10-12");
  const doPedido = r.filter(c => c.cotacaoId === "ct1");
  assert.deepStrictEqual(doPedido.map(c => c.vencimento), ["2026-10-12", "2026-11-20", "2026-12-15"]);
  assert.strictEqual(r.find(c => c.id === "z").vencimento, "2026-10-20", "conta de outra cotação não se mexe");
});

teste("conta paga não anda, e a régua passa a ser a primeira em aberto", () => {
  const contas = pedidoContas();
  contas[0].pago = true;
  const r = modulo.recalibrarPedido(contas, "ct1", "2026-11-20");
  const doPedido = r.filter(c => c.cotacaoId === "ct1");
  assert.strictEqual(doPedido[0].vencimento, "2026-10-02", "a paga fica onde estava");
  assert.deepStrictEqual(doPedido.slice(1).map(c => c.vencimento), ["2026-11-20", "2026-12-15"]);
});

teste("sem data nova, ou sem nada em aberto, nada se move", () => {
  const contas = pedidoContas();
  assert.deepStrictEqual(modulo.recalibrarPedido(contas, "ct1", "").map(c => c.vencimento),
                         contas.map(c => c.vencimento));
  const todasPagas = contas.map(c => ({ ...c, pago: true }));
  assert.deepStrictEqual(modulo.recalibrarPedido(todasPagas, "ct1", "2026-12-01").map(c => c.vencimento),
                         todasPagas.map(c => c.vencimento));
});

teste("a prévia do pedido diz de onde para onde cada conta vai", () => {
  const p = modulo.previaDoPedido(pedidoContas(), "ct1", "2026-10-12", 6);
  assert.strictEqual(p.total, 3);
  assert.strictEqual(p.pagas, 0);
  assert.deepStrictEqual(p.linhas.map(l => [l.de, l.para]),
    [["2026-10-02", "2026-10-12"], ["2026-11-10", "2026-11-20"], ["2026-12-05", "2026-12-15"]]);
});

teste("a conta diz de onde nasceu: contrato ou pedido", () => {
  assert.strictEqual(modulo.docDaConta({ numeroContrato: "0003" }), "Contrato 0003");
  assert.strictEqual(modulo.docDaConta({ numeroPedido: "0004" }), "Pedido 0004");
  assert.strictEqual(modulo.docDaConta({}), "");
  assert.strictEqual(modulo.docDaConta({ numeroContrato: "0003", numeroPedido: "0004" }), "Contrato 0003");
  assert.match(modulo.tituloConta({ numeroPedido: "0004", favorecido: "Ferro Pronto", descricao: "1ª entrega" }), /^Pedido 0004 · Ferro Pronto/);
});

// ── Quem fez o quê ──────────────────────────────────────────────

teste("a baixa grava quem deu, quando e com que comprovante", () => {
  const conta = { id: "c1", valor: 1000, pago: false };
  const paga = modulo.contaPaga(conta, { pagoEm: "2026-09-10", valorPago: 1000,
    comprovante: { nome: "pix.png" } }, "Renato", "2026-09-20T12:00:00.000Z");
  assert.strictEqual(paga.pago, true);
  assert.strictEqual(paga.pagoEm, "2026-09-10");
  assert.strictEqual(paga.contabilizadoEm, "2026-09-20");
  const atos = modulo.registrosDaConta(paga).map(r => r.ato);
  assert.deepStrictEqual(atos, ["paga", "comprovante"], "baixa e anexo são dois atos");
  assert.strictEqual(modulo.ultimoAto(paga, "paga").por, "Renato");
  assert.strictEqual(modulo.registrosDaConta(paga)[1].detalhe, "pix.png");
});

teste("baixa sem comprovante não inventa ato de anexo", () => {
  const paga = modulo.contaPaga({ id: "c1", valor: 500 }, { pagoEm: "2026-09-10", valorPago: 500 },
    "Cliente", "2026-09-20T12:00:00.000Z");
  assert.deepStrictEqual(modulo.registrosDaConta(paga).map(r => r.ato), ["paga"]);
  assert.strictEqual(paga.comprovante, null);
});

teste("entrada a pagar em 3 boletos: uma conta por item e por parcela, mesma referência", () => {
  let k = 0;
  const contas = modulo.contasDaEntrada({
    situacao: "apagar", prestadorId: "f1", favorecido: "Construfácil", numeroNota: "163",
    apagar: { vencimento: "2026-10-10", parcelas: 3, intervalo: 30 },
    itens: [
      { descricao: "Veda concreto 18L", insumoCodigo: "VED-1", quantidade: "3", unidade: "BD", unitario: "428", total: "1284", etapa: "fundacao", contaId: "material" },
      { descricao: "Frete", total: "100", etapa: "fundacao", contaId: "frete" },
    ],
  }, { obraId: "ob1", numeroDoc: "0200", quem: "Renato", agora: "2026-10-03T12:00:00.000Z", novoId: () => "id" + (++k) });
  assert.strictEqual(contas.length, 6);
  assert.ok(contas.every((c) => c.numeroDoc === "0200" && c.numeroNota === "163" && !c.pago));
  assert.deepStrictEqual([...new Set(contas.map((c) => c.vencimento))], ["2026-10-10", "2026-11-09", "2026-12-09"]);
  assert.strictEqual(new Set(contas.map((c) => c.pedidoId)).size, 3, "cada boleto paga sozinho");
  const veda = contas.filter((c) => c.insumoCodigo === "VED-1");
  assert.strictEqual(Math.round(veda.reduce((s, c) => s + c.valor, 0) * 100) / 100, 1284);
  assert.strictEqual(Math.round(veda.reduce((s, c) => s + c.quantidade, 0) * 1000) / 1000, 3, "a quantidade soma a da nota");
  assert.ok(/parcela 2\/3/.test(contas[2].descricao), contas[2].descricao);
  const uma = modulo.contasDaEntrada({ situacao: "apagar", apagar: { vencimento: "2026-10-10", parcelas: 3 },
    itens: [{ descricao: "x", quantidade: 1, total: 428, contaId: "material" }] }, {});
  assert.deepStrictEqual(uma.map((c) => c.quantidade), [0.333, 0.333, 0.334], "a última leva o resto");
});

teste("entrada paga à vista: baixada, com o papel e a forma", () => {
  const contas = modulo.contasDaEntrada({
    situacao: "pago", prestadorId: "f1", favorecido: "Construfácil",
    pagamento: { data: "2026-09-02", forma: "avista" },
    itens: [{ descricao: "Veda", insumoCodigo: "VED-1", quantidade: 1, unitario: 428, etapa: "fundacao", contaId: "material" }],
  }, { obraId: "ob1", quem: "Renato", anexo: { url: "u", tipo: "nota", nome: "4183.pdf" } });
  assert.strictEqual(contas.length, 1);
  const c = contas[0];
  assert.strictEqual(c.pago, true);
  assert.strictEqual(c.pagoEm, "2026-09-02");
  assert.strictEqual(c.valorPago, 428);
  assert.strictEqual(c.formaPagamento, "avista");
  assert.strictEqual(c.comprovante.tipo, "nota");
});

teste("entrada paga no cartão: o plano vem de quem conhece o cartão", () => {
  const contas = modulo.contasDaEntrada({
    situacao: "pago", pagamento: { data: "2026-09-04", forma: "cartao", parcelas: 2 },
    itens: [{ descricao: "Concreto", total: 1000, contaId: "material", etapa: "fundacao" }],
  }, { cartao: { id: "k1" }, planoDoCartao: (c, ct, d) => ({ formaPagamento: "cartao", cartaoId: ct.id,
    parcelasCartao: [{ parcela: 1, de: d.parcelas, competencia: "2026-10", valor: 500 }, { parcela: 2, de: 2, competencia: "2026-11", valor: 500 }] }) });
  assert.strictEqual(contas[0].formaPagamento, "cartao");
  assert.strictEqual(contas[0].parcelasCartao.length, 2);
});

teste("item sem valor não vira conta", () => {
  assert.deepStrictEqual(modulo.contasDaEntrada({ situacao: "pago", itens: [{ descricao: "x" }] }, {}), []);
});

teste("desfazer pagamento no cartão tira a conta das faturas", () => {
  const paga = { id: "c9", valor: 300, pago: true, pagoEm: "2026-09-04", valorPago: 300, formaPagamento: "cartao", cartaoId: "k1",
    parcelasCartao: [{ parcela: 1, de: 1, competencia: "2026-10", valor: 300 }] };
  const aberta = modulo.contaEmAberto(paga, "Renato", "2026-10-03T12:00:00.000Z");
  assert.strictEqual(aberta.pago, false);
  assert.strictEqual(aberta.cartaoId, undefined);
  assert.strictEqual(aberta.parcelasCartao, undefined);
  assert.strictEqual(aberta.formaPagamento, undefined);
});

teste("desfazer registra o ato e preserva o comprovante", () => {
  const paga = modulo.contaPaga({ id: "c1", valor: 500 }, { pagoEm: "2026-09-10", valorPago: 500,
    comprovante: { nome: "pix.png" } }, "Renato", "2026-09-20T12:00:00.000Z");
  const aberta = modulo.contaEmAberto(paga, "Cliente", "2026-09-21T12:00:00.000Z");
  assert.strictEqual(aberta.pago, false);
  assert.strictEqual(aberta.valorPago, "");
  assert.ok(aberta.comprovante, "o documento do pagamento que houve não se apaga");
  const atos = modulo.registrosDaConta(aberta);
  assert.strictEqual(atos[atos.length - 1].ato, "desfeita");
  assert.strictEqual(atos[atos.length - 1].por, "Cliente");
});

teste("pagar de novo empilha a história, não a sobrescreve", () => {
  let c = modulo.contaPaga({ id: "c1", valor: 100 }, { pagoEm: "2026-09-10", valorPago: 100 }, "A", "2026-09-10T12:00:00.000Z");
  c = modulo.contaEmAberto(c, "B", "2026-09-11T12:00:00.000Z");
  c = modulo.contaPaga(c, { pagoEm: "2026-09-12", valorPago: 100 }, "C", "2026-09-12T12:00:00.000Z");
  assert.deepStrictEqual(modulo.registrosDaConta(c).map(r => r.por), ["A", "B", "C"]);
  assert.strictEqual(modulo.ultimoAto(c, "paga").por, "C");
});

teste("o histórico tem teto e corta o começo, não o fim", () => {
  let c = { id: "c1" };
  for (let i = 0; i < modulo.CP_MAX_REGISTROS + 5; i++) c = modulo.registrarAto(c, "editada", `u${i}`, "2026-09-20T12:00:00.000Z");
  const r = modulo.registrosDaConta(c);
  assert.strictEqual(r.length, modulo.CP_MAX_REGISTROS);
  assert.strictEqual(r[r.length - 1].por, `u${modulo.CP_MAX_REGISTROS + 4}`);
});

teste("o texto do ato sai legível", () => {
  assert.strictEqual(modulo.textoDoAto({ ato: "paga", por: "Renato", em: "2026-09-20T12:00:00.000Z" }),
    "Pagamento registrado por Renato em 20/09/2026");
  assert.strictEqual(modulo.textoDoAto({ ato: "criada", por: "", em: "" }), "Conta lançada");
});

teste("recalibrar o pedido registra o ato em cada conta que andou", () => {
  const contas = pedidoContas();
  const r = modulo.recalibrarPedido(contas, "ct1", "2026-10-12", "Cliente", "2026-09-20T12:00:00.000Z");
  const doPedido = r.filter(c => c.cotacaoId === "ct1");
  for (const c of doPedido) {
    const ato = modulo.ultimoAto(c, "recalibrada");
    assert.ok(ato, "cada conta movida conta a própria mudança");
    assert.strictEqual(ato.por, "Cliente");
    assert.match(ato.detalhe, /→/);
  }
  // sem nome, nada de registro — é o caminho de quem só simula a prévia
  const semNome = modulo.recalibrarPedido(contas, "ct1", "2026-10-12");
  assert.strictEqual(modulo.registrosDaConta(semNome.find(c => c.cotacaoId === "ct1")).length, 0);
});

teste("a parcela em aberto do contrato não perde o histórico na ressincronia", () => {
  const ct = base({ valor: 12000, parcelas: 2, dataInicio: "2026-01-10" });
  const geradas = modulo.contasDoContrato({ ...ct, obraId: "o1" });
  const comNota = geradas.map((c, i) => i === 0
    ? modulo.registrarAto({ ...c, observacao: "combinado por telefone" }, "editada", "Renato", "2026-09-20T12:00:00.000Z")
    : c);
  const sync = modulo.sincronizarContasDoContrato(comNota, { ...ct, obraId: "o1" });
  const primeira = sync.find(c => c.id === geradas[0].id);
  assert.strictEqual(primeira.observacao, "combinado por telefone");
  assert.strictEqual(modulo.registrosDaConta(primeira).length, 1);
});

// ── Recalibrar um pagamento só ──────────────────────────────────

teste("os pagamentos em aberto do pedido saem em ordem, sem os pagos", () => {
  const contas = pedidoContas();
  contas[0].pago = true;
  const d = modulo.pagamentosEmAberto(contas, "ct1", "pedido");
  assert.strictEqual(d.length, 2);
  assert.deepStrictEqual(d.map(x => x.vencimento), ["2026-11-10", "2026-12-05"]);
});

teste("mexer numa data move só aquela conta", () => {
  const contas = pedidoContas();
  const datas = modulo.pagamentosEmAberto(contas, "ct1", "pedido");
  datas[1].vencimento = "2026-11-30";
  const r = modulo.recalibrarContasDoPedido(contas, datas, "Renato", "2026-09-20T12:00:00.000Z");
  const doPedido = r.filter(c => c.cotacaoId === "ct1");
  assert.deepStrictEqual(doPedido.map(c => c.vencimento), ["2026-10-02", "2026-11-30", "2026-12-05"]);
  assert.strictEqual(modulo.registrosDaConta(doPedido[0]).length, 0, "quem não mudou não vira registro");
  assert.strictEqual(modulo.ultimoAto(doPedido[1], "recalibrada").por, "Renato");
});

teste("conta paga não se move nem quando a data é informada", () => {
  const contas = pedidoContas();
  contas[0].pago = true;
  const r = modulo.recalibrarContasDoPedido(contas, [{ id: contas[0].id, vencimento: "2027-01-01" }], "Renato");
  assert.strictEqual(r.find(c => c.id === contas[0].id).vencimento, "2026-10-02");
});

teste("a prévia data a data mostra o que ficou parado como parado", () => {
  const contas = pedidoContas();
  const datas = modulo.pagamentosEmAberto(contas, "ct1", "pedido");
  datas[0].vencimento = "2026-10-20";
  const p = modulo.previaDatasDoPedido(contas, "ct1", datas, 8);
  assert.deepStrictEqual(p.linhas.map(l => [l.de, l.para]),
    [["2026-10-02", "2026-10-20"], ["2026-11-10", "2026-11-10"], ["2026-12-05", "2026-12-05"]]);
});

// ── Numeração do pedido antigo ──────────────────────────────────

teste("pedido lançado sem número ganha o próximo da fila, e as contas junto", () => {
  const obra = { id: "o1", contratos: [{ id: "x", numeroContrato: "0003" }],
    cotacoes: [{ id: "ct1", titulo: "Aço", contaGeradaId: "a" }],
    contasPagar: [{ id: "a", cotacaoId: "ct1" }, { id: "b", cotacaoId: "ct1" }, { id: "c", contratoId: "x", numeroContrato: "0003" }] };
  const nova = modulo.numerarPedidosAntigos(obra, [obra]);
  assert.strictEqual(nova.cotacoes[0].numeroPedido, "0004");
  assert.deepStrictEqual(nova.contasPagar.map(c => c.numeroPedido || ""), ["0004", "0004", ""]);
  assert.strictEqual(modulo.docDaConta(nova.contasPagar[0]), "Pedido 0004");
});

teste("dois pedidos sem número, do mesmo fornecedor, ganham números diferentes", () => {
  const obra = { id: "o1", contratos: [],
    cotacoes: [{ id: "ct1", contaGeradaId: "a" }, { id: "ct2", contaGeradaId: "b" }],
    contasPagar: [{ id: "a", cotacaoId: "ct1" }, { id: "b", cotacaoId: "ct2" }] };
  const nova = modulo.numerarPedidosAntigos(obra, [obra]);
  assert.deepStrictEqual(nova.cotacoes.map(c => c.numeroPedido), ["0001", "0002"]);
});

teste("cotação sem conta gerada, ou já numerada, não é tocada", () => {
  const obra = { id: "o1", contratos: [], contasPagar: [],
    cotacoes: [{ id: "ct1", contaGeradaId: "", }, { id: "ct2", contaGeradaId: "b", numeroPedido: "0009" }] };
  assert.strictEqual(modulo.numerarPedidosAntigos(obra, [obra]), null, "nada a fazer, nada se grava");
});

// ── Uma parcela do contrato fora da régua ───────────────────────

const ctBase = () => base({ valor: 12000, parcelas: 3, periodicidade: "mensais", primeiroVencimento: "2026-10-05" });

teste("o ajuste vence a regra na parcela ajustada, e só nela", () => {
  const ct = ctBase();
  const antes = modulo.contasDoContrato(ct).map(c => c.vencimento);
  const ajustado = modulo.ajustarVencimentos(ct, [{ id: `${ct.id}:2`, vencimento: "2026-11-25" }]);
  const depois = modulo.contasDoContrato(ajustado);
  assert.strictEqual(depois[0].vencimento, antes[0]);
  assert.strictEqual(depois[1].vencimento, "2026-11-25");
  assert.strictEqual(depois[2].vencimento, antes[2]);
  assert.strictEqual(depois[1].ajustada, true);
});

teste("o ajuste sobrevive à ressincronização — é para isso que ele mora no contrato", () => {
  const ct = ctBase();
  const ajustado = modulo.ajustarVencimentos(ct, [{ id: `${ct.id}:2`, vencimento: "2026-11-25" }]);
  const contas = modulo.contasDoContrato(ajustado);
  const sync = modulo.sincronizarContasDoContrato(contas, ajustado);
  assert.strictEqual(sync.find(c => c.id === `${ct.id}:2`).vencimento, "2026-11-25");
});

teste("data igual à da regra não vira exceção, e exceção desfeita some", () => {
  const ct = ctBase();
  const daRegra = modulo.contasDoContrato(ct).map(c => ({ id: c.id, vencimento: c.vencimento }));
  assert.deepStrictEqual(modulo.ajustesDoContrato(modulo.ajustarVencimentos(ct, daRegra)), {},
    "mandar as datas da própria regra não anota exceção nenhuma");
  const mexido = modulo.ajustarVencimentos(ct, [{ id: `${ct.id}:2`, vencimento: "2026-11-25" }]);
  assert.deepStrictEqual(Object.keys(modulo.ajustesDoContrato(mexido)), [`${ct.id}:2`], "só a que mudou");
  const desfeito = modulo.ajustarVencimentos(mexido, [{ id: `${ct.id}:2`, vencimento: daRegra[1].vencimento }]);
  assert.deepStrictEqual(modulo.ajustesDoContrato(desfeito), {}, "voltou para a regra, deixa de ser exceção");
});

teste("a parcela não ajustada continua seguindo a regra quando o contrato muda", () => {
  const ct = ctBase();
  const ajustado = modulo.ajustarVencimentos(ct, [{ id: `${ct.id}:2`, vencimento: "2026-11-25" }]);
  const outro = { ...ajustado, primeiroVencimento: "2026-10-20" };
  const contas = modulo.contasDoContrato(outro);
  assert.strictEqual(contas[0].vencimento, "2026-10-20", "a 1ª acompanhou o contrato");
  assert.strictEqual(contas[1].vencimento, "2026-11-25", "a exceção continua sendo exceção");
  assert.strictEqual(contas[2].vencimento, "2026-12-20", "a 3ª acompanhou o contrato");
});

teste("recalibrar o contrato inteiro apaga as exceções do calendário antigo", () => {
  const ct = modulo.ajustarVencimentos(ctBase(), [{ id: "x:2", vencimento: "2026-11-25" }]);
  assert.ok(Object.keys(modulo.ajustesDoContrato(ct)).length);
  assert.deepStrictEqual(modulo.ajustesDoContrato(modulo.limparAjustes(ct)), {});
});

teste("a prévia do ajuste do contrato mostra parado como parado", () => {
  const ct = ctBase();
  const contas = modulo.contasDoContrato(ct);
  const p = modulo.previaAjusteContrato(ct, contas, [{ id: `${ct.id}:3`, vencimento: "2026-12-20" }], 8);
  assert.strictEqual(p.linhas.length, 3);
  assert.strictEqual(p.linhas[0].de, p.linhas[0].para);
  assert.strictEqual(p.linhas[2].para, "2026-12-20");
});

teste("parcela paga não entra na lista nem na prévia do ajuste", () => {
  const ct = ctBase();
  const contas = modulo.contasDoContrato(ct).map((c, i) => i === 0 ? { ...c, pago: true } : c);
  assert.deepStrictEqual(modulo.pagamentosEmAberto(contas, ct.id, "contrato").map(p => p.id),
    [`${ct.id}:2`, `${ct.id}:3`]);
  const p = modulo.previaAjusteContrato(ct, contas, [], 8);
  assert.strictEqual(p.pagas, 1);
  assert.strictEqual(p.linhas.length, 2);
});

teste("o dia no registro não escorrega para a véspera em fuso negativo", () => {
  const antes = process.env.TZ;
  process.env.TZ = "America/Sao_Paulo";
  const contas = pedidoContas();
  const r = modulo.recalibrarPedido(contas, "ct1", "2026-10-12", "Renato", "2026-09-20T12:00:00.000Z");
  const ato = modulo.ultimoAto(r.find(c => c.cotacaoId === "ct1"), "recalibrada");
  process.env.TZ = antes;
  assert.strictEqual(ato.detalhe, "02/10/2026 → 12/10/2026");
});

teste("empreendimento tem venda, terreno e tributos no P&L da obra", () => {
  const conta = (id) => modulo.PLANO_CONTAS.find(c => c.id === id);
  assert.strictEqual(conta("venda_imovel").grupo, "receitas");
  assert.strictEqual(conta("terreno_aquisicao").grupo, "terreno");
  for (const id of ["ir_receita", "inss", "iss"]) assert.strictEqual(conta(id).grupo, "servicos", id);
  const terreno = modulo.GRUPOS_PL.find(g => g.id === "terreno");
  assert.strictEqual(terreno.sinal, -1);
  assert.strictEqual(terreno.entra_no_resultado, true);
  // três casas: venda 630k, terreno 210k, obra 298.057,42, IR 4% da receita
  const itens = [
    { id: "1", contaId: "venda_imovel",      valor: 630000 },
    { id: "2", contaId: "terreno_aquisicao", valor: 210000 },
    { id: "3", contaId: "material",          valor: 222883.42 },
    { id: "4", contaId: "empreiteiro",       valor: 75174 },
    { id: "5", contaId: "ir_receita",        valor: 25200 },
  ];
  const pl = modulo.plDaObra(itens, [], modulo.GRUPOS_PL, modulo.PLANO_CONTAS);
  assert.strictEqual(pl.entradas.estimado, 630000);
  assert.strictEqual(pl.custo.estimado, 533257.42, "terreno entra no custo junto com obra e tributos");
  assert.strictEqual(pl.resultado.estimado, 96742.58);
  assert.strictEqual(Math.round((pl.entradas.estimado - 210000) * 100) / 100, 420000, "venda menos terreno é o lucro bruto");
});

teste("a conta abre em subcontas: grupo de material dos dois lados", () => {
  const itens = [
    { id: "e1", contaId: "material", grupoMaterial: "Concreto",   valor: 33125.20 },
    { id: "e2", contaId: "material", grupoMaterial: "Esquadrias", valor: 21712.46 },
    { id: "e3", contaId: "material", grupoMaterial: "Aço",        valor: 9645.62 },
    { id: "e4", contaId: "empreiteiro", grupoMaterial: "Prestadores de serviços", valor: 75174 },
  ];
  const contas = [
    { id: "c1", contaId: "material", grupoMaterial: "Concreto", valor: 14546.48, pago: true },
    { id: "c2", contaId: "material", grupoMaterial: "Aço",      valor: 7882.68,  pago: true },
    { id: "c3", contaId: "material", grupoMaterial: "Cimento",  valor: 1963.41,  pago: true },
    { id: "c4", contaId: "material", grupoMaterial: "Concreto", valor: 999,      pago: false },
  ];
  const linhas = modulo.subcontasDaConta(itens, contas, "material");
  assert.deepStrictEqual(linhas.map(l => l.chave), ["Concreto", "Esquadrias", "Aço", "Cimento"],
    "do maior para o menor, e o que só tem gasto entra no fim");
  const concreto = linhas.find(l => l.chave === "Concreto");
  assert.strictEqual(concreto.estimado, 33125.20);
  assert.strictEqual(concreto.realizado, 15545.48, "conta lançada a pagar entra no realizado");
  assert.strictEqual(concreto.saldo, 17579.72);
  const cimento = linhas.find(l => l.chave === "Cimento");
  assert.strictEqual(cimento.estimado, 0, "gasto em grupo sem estimativa aparece mesmo assim");
  assert.strictEqual(cimento.saldo, -1963.41);
  assert.strictEqual(linhas.find(l => l.chave === "Esquadrias").realizado, 0);
  // a mesma função serve para etapa
  const porEtapa = modulo.subcontasDaConta(
    [{ contaId: "material", etapaId: "fundacao", valor: 100 }],
    [{ contaId: "material", etapa: "fundacao", valor: 40, pago: true }], "material", { chave: "etapa" });
  assert.strictEqual(porEtapa[0].nome, "Fundação");
  assert.strictEqual(porEtapa[0].saldo, 60);
  assert.deepStrictEqual(modulo.subcontasDaConta([], [], "material"), []);
});

teste("o P&L girado por etapa fecha com o P&L por conta", () => {
  const itens = [
    { contaId: "material",    grupoMaterial: "Concreto", etapaId: "fundacao",        valor: 19417.50 },
    { contaId: "material",    grupoMaterial: "Aço",      etapaId: "fundacao",        valor: 2461.35 },
    { contaId: "material",    grupoMaterial: "Tijolos e canaletas", etapaId: "supra_paredes_1", valor: 12112.90 },
    { contaId: "empreiteiro", grupoMaterial: "Prestadores de serviços", etapaId: "prestadores", valor: 54672 },
    { contaId: "venda_imovel",      etapaId: "", valor: 630000 },
    { contaId: "terreno_aquisicao", etapaId: "", valor: 210000 },
  ];
  const contas = [
    { contaId: "material",    etapa: "fundacao",    valor: 3892.72, pago: true },
    { contaId: "material",    etapa: "fundacao",    valor: 5326.88, pago: true },
    { contaId: "empreiteiro", etapa: "prestadores", valor: 4280,    pago: true },
    { contaId: "material",    etapa: "laje_1",      valor: 7200,    pago: true },
    { contaId: "venda_imovel", etapa: "outros",     valor: 12000,   pago: true },
    { contaId: "material",    etapa: "fundacao",    valor: 999,     pago: false },
  ];
  const r = modulo.plPorEtapa(itens, contas);
  assert.deepStrictEqual(r.linhas.map(l => l.etapaId), ["fundacao", "supra_paredes_1", "laje_1", "prestadores"],
    "ordem construtiva, com prestadores no fim");
  const fund = r.linhas.find(l => l.etapaId === "fundacao");
  assert.strictEqual(fund.estimado, 21878.85, "soma os grupos da mesma etapa");
  assert.strictEqual(fund.realizado, 10218.60);
  assert.strictEqual(fund.notas, 3, "conta lançada a pagar entra");
  assert.strictEqual(r.linhas.find(l => l.etapaId === "laje_1").estimado, 0, "etapa só com gasto aparece");

  // venda e terreno ficam fora: etapa é obra, não negócio
  assert.ok(!r.linhas.some(l => l.etapaId === "outros"), "a venda não vira etapa");
  const pl = modulo.plDaObra(itens, contas, modulo.GRUPOS_PL, modulo.PLANO_CONTAS);
  assert.strictEqual(r.estimado, pl.custo.estimado - 210000, "o total bate com o custo do P&L sem o terreno");
  assert.strictEqual(r.realizado, pl.custo.realizado);
});

teste("só custo de obra tira venda, terreno e tributos das duas visões", () => {
  const itens = [
    { contaId: "material",     etapaId: "fundacao",    valor: 19417.50 },
    { contaId: "empreiteiro",  etapaId: "prestadores", valor: 54672 },
    { contaId: "taxa_admin_obra", etapaId: "",         valor: 5000 },
    { contaId: "ir_receita",   etapaId: "",            valor: 25200 },
    { contaId: "inss",         etapaId: "",            valor: 3000 },
    { contaId: "iss",          etapaId: "",            valor: 1200 },
    { contaId: "impostos",     etapaId: "fundacao",    valor: 800 },
    { contaId: "venda_imovel", etapaId: "",            valor: 630000 },
    { contaId: "terreno_aquisicao", etapaId: "",       valor: 210000 },
  ];
  const contas = [
    { contaId: "material",     etapa: "fundacao",    valor: 9219.60, pago: true },
    { contaId: "empreiteiro",  etapa: "prestadores", valor: 4280,    pago: true },
    { contaId: "ir_receita",   etapa: "",            valor: 480,     pago: true },
    { contaId: "venda_imovel", etapa: "",            valor: 12000,   pago: true },
    { contaId: "terreno_aquisicao", etapa: "",       valor: 70000,   pago: true },
  ];

  // leitura completa: tudo na mesa
  const cheio = modulo.plDaObra(itens, contas, modulo.GRUPOS_PL, modulo.PLANO_CONTAS);
  assert.ok(cheio.blocos.some(b => b.grupo.id === "receitas"), "completo mostra a receita");
  assert.ok(cheio.blocos.some(b => b.grupo.id === "terreno"), "completo mostra o terreno");
  assert.strictEqual(cheio.custo.estimado, 19417.50 + 54672 + 5000 + 25200 + 3000 + 1200 + 800 + 210000);

  // só custo: sem receita, sem terreno, sem tributo
  const custo = modulo.plDaObra(itens, contas, modulo.GRUPOS_PL, modulo.PLANO_CONTAS, { soCusto: true });
  assert.ok(!custo.blocos.some(b => b.grupo.id === "receitas"), "a venda sai do quadro");
  assert.ok(!custo.blocos.some(b => b.grupo.id === "terreno"), "o terreno sai do quadro");
  const servicos = custo.blocos.find(b => b.grupo.id === "servicos");
  assert.deepStrictEqual(servicos.linhas.map(l => l.conta.id), ["taxa_admin_obra"],
    "gerenciamento fica, imposto/IR/INSS/ISS saem");
  assert.strictEqual(custo.custo.estimado, 19417.50 + 54672 + 5000, "custo estimado só do canteiro");
  assert.strictEqual(custo.custo.realizado, 9219.60 + 4280, "realizado sem IR, venda e terreno");

  // por etapa, com o mesmo filtro, fecha igual ao por conta
  const etapaCheia = modulo.plPorEtapa(itens, contas);
  assert.strictEqual(etapaCheia.estimado, 19417.50 + 54672 + 5000 + 25200 + 3000 + 1200 + 800,
    "sem soCusto o tributo continua no quadro por etapa");
  const etapaCusto = modulo.plPorEtapa(itens, contas, { soCusto: true });
  assert.strictEqual(etapaCusto.estimado, custo.custo.estimado, "as duas visões fecham no mesmo total");
  assert.strictEqual(etapaCusto.realizado, custo.custo.realizado);
  const fund = etapaCusto.linhas.find(l => l.etapaId === "fundacao");
  assert.strictEqual(fund.estimado, 19417.50, "o imposto marcado com etapa também sai");

  // o dado não muda: mesma base, só outra leitura
  assert.strictEqual(itens.length, 9);
  assert.strictEqual(cheio.entradas.estimado, 630000, "a receita continua lá na leitura completa");
});

// ── Conta na loja ─────────────────────────────────
// Os números são do pedido 136560-109 da Ourifer, de 28/09/2026: onze itens,
// R$ 539,40 de tabela e R$ 54,00 de desconto no rodapé — paga-se R$ 485,40.
const OURIFER_136560 = [
  ["Tábua de pinus 10x2,0x3,00m", 300.00, "fundacao",   "Madeira de caixaria"],
  ["Sarrafo 5x2,3x3,00m",           59.00, "fundacao",   "Madeira de caixaria"],
  ["Prego 17x21 1kg",               14.90, "fundacao",   "Madeira de caixaria"],
  ["Prego 18x24 1kg",               14.90, "fundacao",   "Madeira de caixaria"],
  ["Disco de corte fino inox 4\"",   22.50, "fundacao",   "Ferramentas"],
  ["Lâmina de serra circular 110mm", 43.00, "fundacao", "Ferramentas"],
  ["Linha trancada multifio 100m",  20.00, "fundacao",   "Outros"],
  ["Disco diamantado 110mm",        16.90, "fundacao",   "Ferramentas"],
  ["Cal hidratado CH-III 20kg",     17.90, "chapisco_reboco", "Argamassas"],
  ["Fita crepe 48mmx50m",           15.50, "chapisco_reboco", "Outros"],
  ["Arame recozido trançado nº18 1kg", 14.80, "fundacao", "Aço"],
];
function pedidoOurifer(extra) {
  return Object.assign(modulo.pedidoVazio("P-001"), {
    id: "ped1", numeroLoja: "136560-109", data: "2026-09-28", vencimento: "2026-10-28",
    desconto: 54.00,
    itens: OURIFER_136560.map(([descricao, bruto, etapa, grupoMaterial], i) => ({
      id: "i" + i, descricao, bruto, etapa, grupoMaterial,
      quantidade: 1, unidade: "un", contaId: grupoMaterial === "Ferramentas" ? "compra_ferramentas" : "material",
    })),
  }, extra || {});
}

teste("o desconto do rodapé se reparte pelos itens e fecha no centavo", () => {
  const p = pedidoOurifer();
  assert.strictEqual(modulo.brutoDoPedido(p), 539.40, "a soma de tabela");
  assert.strictEqual(modulo.totalDoPedido(p), 485.40, "o que se paga");

  const itens = modulo.itensRateados(p);
  const soma = Math.round(itens.reduce((s, i) => s + i.valor, 0) * 100) / 100;
  assert.strictEqual(soma, 485.40, "a soma rateada é o total, no centavo");
  // o resíduo do arredondamento vai no maior item, como nas parcelas
  assert.strictEqual(itens[0].valor, 269.95, "a tábua absorve os dois centavos");
  assert.strictEqual(itens[8].valor, 16.11, "o cal");

  // sem desconto, ninguém mexe em nada
  const limpo = modulo.itensRateados(pedidoOurifer({ desconto: 0 }));
  assert.strictEqual(limpo[0].valor, 300, "sem desconto o item vale a tabela");

  // quantidade × unitário quando a loja não mandou o subtotal
  assert.strictEqual(modulo.brutoDoItem({ quantidade: 30, unitario: "10,00" }), 300);
  assert.strictEqual(modulo.brutoDoItem({ bruto: "1.234,50" }), 1234.5, "valor em português");
});

teste("o pedido vira uma conta por item, com etapa e grupo de material", () => {
  let n = 0;
  const contas = modulo.contasDoPedidoDaLoja(
    { obraId: "ob1", cotacaoId: "cot1", prestadorId: "f1", favorecido: "Ourifer", contaId: "material" },
    pedidoOurifer(), () => "c" + (++n));

  assert.strictEqual(contas.length, 11, "uma conta por item, não uma por pedido");
  assert.strictEqual(Math.round(contas.reduce((s, c) => s + c.valor, 0) * 100) / 100, 485.40);
  assert.ok(contas.every(c => c.pedidoId === "ped1" && c.numeroLoja === "136560-109"),
    "todas carregam o pedido, para a baixa em lote achar de volta");
  assert.ok(contas.every(c => c.vencimento === "2026-10-28" && !c.pago));

  // é isto que faz o P&L por etapa e a abertura por subconta funcionarem
  const cal = contas.find(c => c.descricao.indexOf("Cal") === 0);
  assert.strictEqual(cal.etapa, "chapisco_reboco");
  assert.strictEqual(cal.grupoMaterial, "Argamassas");
  assert.strictEqual(cal.contaId, "material");
  const disco = contas.find(c => c.descricao.indexOf("Disco de corte") === 0);
  assert.strictEqual(disco.contaId, "compra_ferramentas", "ferramenta não é material");

  // o mesmo caminho pelo despacho do modo
  const pelaCotacao = modulo.contasDaCotacao(
    { modo: "contaLoja", obraId: "ob1", cotacaoId: "cot1", pedido: pedidoOurifer() }, () => "x" + (++n));
  assert.strictEqual(pelaCotacao.length, 11);
  assert.strictEqual(modulo.modoLancamento("contaLoja").nome, "Conta na loja");
});

teste("o pedido não entra torto", () => {
  assert.deepStrictEqual(modulo.validarPedido(pedidoOurifer(), []).erros, [], "o pedido bom passa");

  const semEtapa = pedidoOurifer();
  semEtapa.itens = semEtapa.itens.map((i, k) => (k < 2 ? { ...i, etapa: "" } : i));
  const r = modulo.validarPedido(semEtapa, []);
  assert.strictEqual(r.ok, false);
  assert.ok(r.erros.some(e => e.indexOf("2 itens") === 0), "diz quantos, não só que tem");

  const repetido = modulo.validarPedido(pedidoOurifer({ id: "ped2" }), [pedidoOurifer()]);
  assert.ok(repetido.erros.some(e => e.indexOf("136560-109") >= 0), "número repetido na loja");
  // o mesmo pedido sendo reeditado não é duplicidade
  assert.deepStrictEqual(modulo.validarPedido(pedidoOurifer(), [pedidoOurifer()]).erros, []);

  const vazio = modulo.validarPedido(modulo.pedidoVazio("P-002"), []);
  assert.strictEqual(vazio.erros.length, 2, "sem item e sem número da loja");
});

teste("a fila de pagamento agrupa por loja e a baixa paga só o escolhido", () => {
  const conta = (id, pedidoId, valor, quem, venc) => ({
    id, pedidoId, numeroPedido: "P", numeroLoja: pedidoId, cotacaoId: "cot1", obraId: "ob1",
    prestadorId: quem, favorecido: quem, valor, vencimento: venc, pago: false,
  });
  const contas = [
    conta("a", "136560-109", 485.40, "Ourifer",  "2026-10-28"),
    conta("b", "136594-109",  13.95, "Ourifer",  "2026-10-28"),
    conta("c", "136614-109", 615.42, "Ourifer",  "2026-10-28"),
    conta("d", "9001",       200.00, "Pantanal", "2026-11-05"),
    { ...conta("e", "136400-109", 99, "Ourifer", "2026-09-10"), pago: true },
    { id: "f", obraId: "ob1", valor: 50, pago: false },                       // avulsa, sem pedido
    { ...conta("g", "8000", 70, "Ourifer", "2026-10-28"), obraId: "ob2" },    // outra obra
  ];

  const fila = modulo.pedidosPendentes(contas, { obraId: "ob1" });
  assert.deepStrictEqual(fila.lojas.map(l => l.favorecido), ["Ourifer", "Pantanal"], "maior primeiro");
  assert.strictEqual(fila.lojas[0].valor, 1114.77, "o acumulado da Ourifer no mês");
  assert.strictEqual(fila.lojas[0].pedidos.length, 3, "pago e conta avulsa ficam de fora");
  assert.strictEqual(fila.total, 1314.77);

  const escolhidos = fila.lojas[0].pedidos.map(p => p.pedidoId);
  const baixa = modulo.baixarPedidos(contas, escolhidos, { pagoEm: "2026-10-28" }, "Renato", "2026-10-28T12:00:00.000Z");
  assert.strictEqual(baixa.total, 1114.77, "a soma dos itens é o valor que sai do caixa");
  assert.ok(["a", "b", "c"].every(id => baixa.contas.find(c => c.id === id).pago));
  assert.strictEqual(baixa.contas.find(c => c.id === "d").pago, false, "a Pantanal não foi escolhida");
  assert.strictEqual(baixa.contas.find(c => c.id === "a").valorPago, 485.40);
  assert.strictEqual(modulo.pedidosPendentes(baixa.contas, { obraId: "ob1" }).lojas.length, 1,
    "depois da baixa só sobra a Pantanal");
});

teste("pedido lançado errado se conserta — até alguém pagar", () => {
  let n = 0;
  const contas = modulo.contasDoPedidoDaLoja(
    { obraId: "ob1", cotacaoId: "cot1", favorecido: "Ourifer", contaId: "material" },
    pedidoOurifer(), () => "c" + (++n));

  // nada pago: dá para refazer e dá para apagar
  assert.strictEqual(modulo.podeMexerNoPedido(contas, "ped1").pode, true);
  const limpo = modulo.removerContasDoPedido(contas, "ped1");
  assert.strictEqual(limpo.length, 0, "some o pedido inteiro");

  // conta de outro pedido não é tocada
  const comOutro = contas.concat([{ id: "z", pedidoId: "ped2", valor: 10, pago: false }]);
  assert.deepStrictEqual(modulo.removerContasDoPedido(comOutro, "ped1").map(c => c.id), ["z"]);

  // um item pago trava tudo: o gasto não pode sumir da obra
  const comPago = contas.map((c, i) => (i === 0 ? { ...c, pago: true, valorPago: c.valor } : c));
  const trava = modulo.podeMexerNoPedido(comPago, "ped1");
  assert.strictEqual(trava.pode, false);
  assert.ok(trava.motivo.indexOf("Um item") === 0, "diz que é um só");
  const doisPagos = contas.map((c, i) => (i < 2 ? { ...c, pago: true } : c));
  assert.ok(modulo.podeMexerNoPedido(doisPagos, "ped1").motivo.indexOf("2 itens") === 0);

  // e, se ainda assim a remoção for chamada, o que foi pago fica
  const sobra = modulo.removerContasDoPedido(comPago, "ped1");
  assert.strictEqual(sobra.length, 1);
  assert.strictEqual(sobra[0].pago, true);

  assert.strictEqual(modulo.podeMexerNoPedido(contas, "").pode, false, "sem id não mexe");
});

teste("a lista mostra o pedido, não os onze itens — e o item continua lá dentro", () => {
  let n = 0;
  const doPedido = modulo.contasDoPedidoDaLoja(
    { obraId: "ob1", cotacaoId: "cot1", favorecido: "Ourifer", prestadorId: "f1", contaId: "material" },
    pedidoOurifer(), () => "c" + (++n));
  const avulsa = { id: "av1", obraId: "ob1", descricao: "Caçamba de entulho", valor: 350, vencimento: "2026-10-05", pago: false };
  const parcela = { id: "pc1", obraId: "ob1", origem: "contrato", descricao: "Empreiteiro 1/3", valor: 5000, vencimento: "2026-10-10", pago: false };

  const linhas = modulo.linhasDePedido([avulsa].concat(doPedido).concat([parcela]));
  assert.deepStrictEqual(linhas.map(l => l.tipo), ["conta", "pedido", "conta"],
    "onze contas viram uma linha; avulsa e parcela passam direto");

  const ped = linhas[1];
  assert.strictEqual(ped.contas.length, 11, "os itens continuam dentro da linha");
  assert.strictEqual(ped.valor, 485.40, "o total do pedido é a soma dos itens");
  assert.strictEqual(ped.numeroLoja, "136560-109");
  assert.strictEqual(ped.favorecido, "Ourifer");
  assert.strictEqual(ped.vencimento, "2026-10-28", "vence pela data mais cedo dos itens");
  assert.strictEqual(ped.pago, false);
  assert.strictEqual(ped.aberto, 485.40);

  // meio pago: nem aberto nem quitado
  const meio = doPedido.map((c, i) => (i < 3 ? { ...c, pago: true, valorPago: c.valor } : c));
  const parcial = modulo.linhasDePedido(meio)[0];
  assert.strictEqual(parcial.parcial, true);
  assert.strictEqual(parcial.pago, false);
  assert.strictEqual(parcial.aberto, Math.round((485.40 - parcial.valorPago) * 100) / 100);

  // pago inteiro
  const tudo = modulo.linhasDePedido(doPedido.map(c => ({ ...c, pago: true, valorPago: c.valor })))[0];
  assert.strictEqual(tudo.pago, true);
  assert.strictEqual(tudo.valorPago, 485.40);
  assert.strictEqual(tudo.aberto, 0);

  // a baixa em lote carrega o comprovante para todos os itens do pedido
  const r = modulo.baixarPedidos(doPedido, ["ped1"],
    { pagoEm: "2026-10-28", comprovante: { nome: "boleto.pdf" } }, "Renato", "2026-10-28T12:00:00.000Z");
  assert.strictEqual(r.total, 485.40);
  assert.ok(r.contas.every(c => c.pago && c.comprovante && c.comprovante.nome === "boleto.pdf"),
    "um boleto só vale por todos os itens");

  assert.deepStrictEqual(modulo.linhasDePedido(null), []);
});

teste("os pedidos se acumulam debaixo do nome da loja, com o total somado", () => {
  let n = 0;
  const id = () => "c" + (++n);
  const base = { obraId: "ob1", cotacaoId: "cot1", favorecido: "Ourifer", prestadorId: "f1", contaId: "material" };
  const ped1 = modulo.contasDoPedidoDaLoja(base, pedidoOurifer(), id);
  const ped2 = modulo.contasDoPedidoDaLoja(base,
    { ...pedidoOurifer(), id: "ped2", numero: 2, numeroLoja: "136594-109", desconto: "",
      vencimento: "2026-11-28",
      itens: [{ id: "i1", descricao: "Arame recozido", quantidade: "1", unidade: "un", unitario: "13,95", bruto: "13,95", etapa: "fundacao" }] },
    id);
  const deOutraLoja = modulo.contasDoPedidoDaLoja(
    { ...base, favorecido: "Pantanal", prestadorId: "f2" },
    { ...pedidoOurifer(), id: "ped3", numero: 3, numeroLoja: "A-1", desconto: "",
      itens: [{ id: "i1", descricao: "Cimento", quantidade: "10", unidade: "sc", unitario: "40,00", bruto: "400,00", etapa: "fundacao" }] },
    id);
  const avulsa = { id: "av1", obraId: "ob1", descricao: "Ca\u00e7amba de entulho", valor: 350, vencimento: "2026-10-05", pago: false };

  const linhas = modulo.linhasDeLoja([avulsa].concat(ped1).concat(ped2).concat(deOutraLoja));
  assert.deepStrictEqual(linhas.map(l => l.tipo), ["conta", "loja", "loja"],
    "a avulsa passa direto; cada loja vira uma linha s\u00f3");

  const ourifer = linhas[1];
  assert.strictEqual(ourifer.favorecido, "Ourifer");
  assert.strictEqual(ourifer.pedidos.length, 2, "os dois pedidos ficam debaixo dela");
  assert.strictEqual(ourifer.valor, 499.35, "485,40 + 13,95 \u00e9 o que se deve \u00e0 loja");
  assert.strictEqual(ourifer.contas.length, 12, "os itens continuam l\u00e1, dois n\u00edveis abaixo");
  assert.strictEqual(ourifer.vencimento, "2026-10-28", "cobra pela data mais cedo dos pedidos");
  assert.deepStrictEqual(ourifer.pedidoIds, ["ped1", "ped2"]);
  assert.strictEqual(ourifer.pago, false);
  assert.strictEqual(ourifer.aberto, 499.35);
  assert.strictEqual(ourifer.pedidosEmAberto, 2);

  assert.strictEqual(linhas[2].favorecido, "Pantanal", "loja diferente n\u00e3o se mistura");
  assert.strictEqual(linhas[2].pedidos.length, 1);

  // um pedido pago, o outro n\u00e3o: a loja fica parcial
  const meio = ped1.map(c => ({ ...c, pago: true, valorPago: c.valor })).concat(ped2);
  const parcial = modulo.linhasDeLoja(meio)[0];
  assert.strictEqual(parcial.parcial, true);
  assert.strictEqual(parcial.pago, false);
  assert.strictEqual(parcial.valorPago, 485.40);
  assert.strictEqual(parcial.aberto, 13.95, "sobra o que ainda n\u00e3o foi pago");
  assert.strictEqual(parcial.pedidosEmAberto, 1);

  // tudo pago
  const quitada = modulo.linhasDeLoja(ped1.concat(ped2).map(c => ({ ...c, pago: true, valorPago: c.valor })))[0];
  assert.strictEqual(quitada.pago, true);
  assert.strictEqual(quitada.aberto, 0);

  // a loja liga para fechar: um pagamento s\u00f3 baixa os dois pedidos
  const r = modulo.baixarPedidos(ped1.concat(ped2), ourifer.pedidoIds,
    { pagoEm: "2026-10-28", comprovante: { nome: "pix.pdf" } }, "Renato", "2026-10-28T12:00:00.000Z");
  assert.strictEqual(r.total, 499.35);
  assert.ok(r.contas.every(c => c.pago), "os doze itens dos dois pedidos saem quitados");

  // na lista j\u00e1 separada por fornecedor o n\u00edvel da loja seria o nome repetido
  const semNivel = modulo.linhasDeLoja(ped1.concat(ped2), { semNivelDeLoja: true });
  assert.deepStrictEqual(semNivel.map(l => l.tipo), ["pedido", "pedido"]);
  assert.deepStrictEqual(semNivel[0].pedidoIds, ["ped1"], "o pedido sozinho tamb\u00e9m sabe se pagar");

  assert.deepStrictEqual(modulo.linhasDeLoja(null), []);
});

teste("o aviso conta os dias de verdade e acompanha a data", () => {
  const hoje = "2026-09-29";
  const rot = (venc, extra) => modulo.rotuloSituacaoConta(Object.assign({ vencimento: venc }, extra || {}), hoje).label;

  assert.strictEqual(rot("2026-09-29"), "Vence hoje");
  assert.strictEqual(rot("2026-09-30"), "Vence amanh\u00e3");
  assert.strictEqual(rot("2026-10-01"), "Vence em 2 dias");
  assert.strictEqual(rot("2026-10-06"), "Vence em 7 dias");
  // fora da semana volta a ser o estado, sem contagem
  assert.strictEqual(rot("2026-10-07"), "Em aberto");
  assert.strictEqual(rot("2026-10-28"), "Em aberto");

  // atraso: a loja pergunta h\u00e1 quanto tempo, n\u00e3o s\u00f3 que venceu
  assert.strictEqual(rot("2026-09-28"), "Venceu ontem");
  assert.strictEqual(rot("2026-09-26"), "Vencida h\u00e1 3 dias");

  // paga e sem data n\u00e3o contam dia nenhum
  assert.strictEqual(rot("2026-09-20", { pago: true }), "Paga");
  assert.strictEqual(rot(""), "Sem data");

  // mudar o vencimento muda a frase: \u00e9 o que estava faltando na tela
  const conta = { vencimento: "2026-10-06" };
  assert.strictEqual(modulo.rotuloSituacaoConta(conta, hoje).label, "Vence em 7 dias");
  assert.strictEqual(modulo.rotuloSituacaoConta({ ...conta, vencimento: hoje }, hoje).label, "Vence hoje");
});

teste("o que pede aten\u00e7\u00e3o hoje vem em negrito; o resto, n\u00e3o", () => {
  const hoje = "2026-09-29";
  const forte = (venc) => modulo.rotuloSituacaoConta({ vencimento: venc }, hoje).forte;
  assert.strictEqual(forte("2026-09-29"), true, "vence hoje \u00e9 para ver primeiro");
  assert.strictEqual(forte("2026-09-26"), true, "vencida tamb\u00e9m");
  assert.strictEqual(forte("2026-09-30"), false);
  assert.strictEqual(forte("2026-10-20"), false);
});

teste("os dias at\u00e9 o vencimento, com sinal", () => {
  const hoje = "2026-09-29";
  assert.strictEqual(modulo.diasParaVencer({ vencimento: "2026-09-29" }, hoje), 0);
  assert.strictEqual(modulo.diasParaVencer({ vencimento: "2026-10-06" }, hoje), 7);
  assert.strictEqual(modulo.diasParaVencer({ vencimento: "2026-09-26" }, hoje), -3);
  assert.strictEqual(modulo.diasParaVencer({ vencimento: "" }, hoje), null);
  assert.strictEqual(modulo.diasParaVencer(null, hoje), null);
});

teste("a faixa continua a mesma \u2014 os totais e os filtros n\u00e3o mudam", () => {
  const hoje = "2026-09-29";
  assert.strictEqual(modulo.situacaoConta({ vencimento: "2026-09-29" }, hoje), "vencendo");
  assert.strictEqual(modulo.situacaoConta({ vencimento: "2026-09-26" }, hoje), "vencido");
  assert.strictEqual(modulo.situacaoConta({ vencimento: "2026-10-20" }, hoje), "aberto");
});

teste("a chave que se copia: a da fatura ganha da do cadastro", () => {
  const loja = { id: "f1", nome: "R. J. Ferreira Ltda", pixTipo: "cnpj",
                 pixChave: "08.617.563/0001-35", pixBeneficiario: "OURIFER" };

  // sem nada na fatura, vale o cadastro
  const doCadastro = modulo.pixDoPagamento({ favorecido: "Ourifer" }, loja);
  assert.strictEqual(doCadastro.tem, true);
  assert.strictEqual(doCadastro.valor, "08.617.563/0001-35");
  assert.strictEqual(doCadastro.rotulo, "PIX · CNPJ", "o rótulo diz que é PIX, não só o tipo da chave");
  assert.strictEqual(doCadastro.beneficiario, "OURIFER");
  assert.strictEqual(doCadastro.copiaECola, false);

  // o copia-e-cola da fatura manda: ele já traz valor e identificador
  const colar = "00020126580014BR.GOV.BCB.PIX0136abc-123" + "x".repeat(60);
  const daFatura = modulo.pixDoPagamento({ pixCopiaECola: colar, favorecido: "Ourifer" }, loja);
  assert.strictEqual(daFatura.valor, colar);
  assert.strictEqual(daFatura.rotulo, "PIX copia e cola");
  assert.strictEqual(daFatura.copiaECola, true);
  assert.strictEqual(daFatura.beneficiario, "OURIFER", "o beneficiário continua vindo do cadastro");

  // chave própria da fatura, com o tipo dela
  const outra = modulo.pixDoPagamento({ pixChave: "pagamentos@ourifer.com.br", pixTipo: "email" }, loja);
  assert.strictEqual(outra.valor, "pagamentos@ourifer.com.br");
  assert.strictEqual(outra.rotulo, "PIX · E-mail");
  const porTelefone = modulo.pixDoPagamento({}, { nome: "Ferro Pronto Ourinhos LTDA", pixTipo: "telefone", pixChave: "18996979916" });
  assert.strictEqual(porTelefone.rotulo, "PIX · Telefone", "telefone como chave não pode parecer o telefone da loja");

  // sem chave em lugar nenhum, o botão não aparece
  assert.strictEqual(modulo.pixDoPagamento({ favorecido: "Pantanal" }, { id: "f2", nome: "Pantanal" }).tem, false);
  assert.strictEqual(modulo.pixDoPagamento(null, null).tem, false);

  // sem beneficiário cadastrado, vale o nome da loja
  const semNome = modulo.pixDoPagamento({}, { nome: "Pantanal", pixChave: "11122233344" });
  assert.strictEqual(semNome.beneficiario, "Pantanal");

  // o resumo só encurta o que não cabe
  assert.strictEqual(modulo.pixResumido("08.617.563/0001-35"), "08.617.563/0001-35");
  const curto = modulo.pixResumido(colar, 20);
  assert.ok(curto.length <= 20 && curto.indexOf("…") > 0, "corta no meio e marca");
  assert.strictEqual(modulo.pixResumido(""), "");

  assert.strictEqual(modulo.nomeDoTipoPix("aleatoria"), "Chave aleatória");
  assert.strictEqual(modulo.nomeDoTipoPix("xpto"), "Chave PIX", "tipo desconhecido não quebra");
  assert.strictEqual(modulo.TIPOS_PIX.length, 5);
});

teste("o pedido leva o copia-e-cola para as contas que gera", () => {
  let n = 0;
  const colar = "00020126580014BR.GOV.BCB.PIX";
  const contas = modulo.contasDoPedidoDaLoja(
    { obraId: "ob1", cotacaoId: "cot1", prestadorId: "f1", favorecido: "Ourifer" },
    pedidoOurifer({ pixCopiaECola: colar }), () => "c" + (++n));
  assert.ok(contas.every(c => c.pixCopiaECola === colar), "toda conta do pedido sabe como se paga");
  const linha = modulo.linhasDePedido(contas)[0];
  assert.strictEqual(linha.pixCopiaECola, colar, "e a linha da fila também");
  assert.strictEqual(modulo.pixDoPagamento(linha, { id: "f1", nome: "Ourifer" }).valor, colar);
});


// ── O item da conta a pagar ────────────────────────────
teste("a conta contábil do pedido sai uma vez, não por item", () => {
  assert.deepStrictEqual(modulo.contasDoPedidoDeConta(
    [{ contaId: "material" }, { contaId: "material" }, { contaId: "material" }]), ["material"]);
});

teste("pedido que mistura contas mostra as duas", () => {
  assert.deepStrictEqual(modulo.contasDoPedidoDeConta(
    [{ contaId: "material" }, { contaId: "ferramentas" }, { contaId: "material" }]),
    ["material", "ferramentas"]);
  assert.deepStrictEqual(modulo.contasDoPedidoDeConta([]), []);
  assert.deepStrictEqual(modulo.contasDoPedidoDeConta([{ contaId: "" }]), []);
});

teste("o unitário sai do valor rateado, não do preço de tabela", () => {
  assert.strictEqual(modulo.unitarioDaConta({ quantidade: 100, valor: 585 }), 5.85);
  assert.strictEqual(modulo.unitarioDaConta({ quantidade: 3, valor: 10 }), 3.33);
});

teste("item pago usa o que foi pago de verdade", () => {
  assert.strictEqual(modulo.unitarioDaConta({ quantidade: 2, valor: 100, pago: true, valorPago: 90 }), 45);
});

teste("sem quantidade ou sem valor não se inventa unitário", () => {
  assert.strictEqual(modulo.unitarioDaConta({ quantidade: 0, valor: 50 }), null);
  assert.strictEqual(modulo.unitarioDaConta({ quantidade: 5, valor: 0 }), null);
  assert.strictEqual(modulo.unitarioDaConta(null), null);
});


// ── Apagar um pedido que nunca devia ter entrado ──────────
const cpTeste = [
  { id: "a", pedidoId: "p1", valor: 100, pago: false },
  { id: "b", pedidoId: "p1", valor: 50, pago: true, valorPago: 48 },
  { id: "c", pedidoId: "p2", valor: 30, pago: false },
  { id: "d", pedidoId: "", valor: 20, pago: false },
];

teste("apagar o pedido leva também o que já foi baixado", () => {
  const r = modulo.apagarPedidoInteiro(cpTeste, "p1");
  assert.deepStrictEqual(r.map(c => c.id), ["c", "d"]);
});

teste("e não encosta em conta de outro pedido nem em avulsa", () => {
  assert.deepStrictEqual(modulo.apagarPedidoInteiro(cpTeste, "p2").map(c => c.id), ["a", "b", "d"]);
  assert.deepStrictEqual(modulo.apagarPedidoInteiro(cpTeste, "").map(c => c.id), ["a", "b", "c", "d"]);
  assert.deepStrictEqual(modulo.apagarPedidoInteiro(cpTeste, "naoexiste").map(c => c.id), ["a", "b", "c", "d"]);
});

teste("remover e apagar são coisas diferentes: um poupa o pago, o outro não", () => {
  // relançar um pedido poupa o que já foi pago
  assert.deepStrictEqual(modulo.removerContasDoPedido(cpTeste, "p1").map(c => c.id), ["b", "c", "d"]);
  // apagar diz que ele nunca existiu
  assert.deepStrictEqual(modulo.apagarPedidoInteiro(cpTeste, "p1").map(c => c.id), ["c", "d"]);
});

teste("o resumo diz em números o que vai sair", () => {
  assert.deepStrictEqual(modulo.resumoDoQueSai(cpTeste, "p1"),
    { quantas: 2, valor: 150, pagas: 1, valorPago: 48 });
  assert.deepStrictEqual(modulo.resumoDoQueSai(cpTeste, "p2"),
    { quantas: 1, valor: 30, pagas: 0, valorPago: 0 });
});

teste("pedido que não existe não tem o que sair", () => {
  assert.deepStrictEqual(modulo.resumoDoQueSai(cpTeste, "naoexiste"),
    { quantas: 0, valor: 0, pagas: 0, valorPago: 0 });
  assert.deepStrictEqual(modulo.resumoDoQueSai([], "p1"),
    { quantas: 0, valor: 0, pagas: 0, valorPago: 0 });
});

teste("a nota fiscal identifica a compra tão bem quanto o pedido", () => {
  // Nota fiscal não tem número de pedido. Exigir um deixava quem anexou a
  // nota sem saída: tinha que inventar um número para conseguir lançar.
  const comNota = pedidoOurifer({ numeroLoja: "", numeroNota: "8623" });
  assert.deepStrictEqual(modulo.validarPedido(comNota, []).erros, []);

  const comPedido = pedidoOurifer({ numeroNota: "" });
  assert.deepStrictEqual(modulo.validarPedido(comPedido, []).erros, []);

  const semNenhum = pedidoOurifer({ numeroLoja: "", numeroNota: "" });
  const r = modulo.validarPedido(semNenhum, []);
  assert.strictEqual(r.ok, false);
  assert.ok(r.erros.some(e => /n[úu]mero da nota fiscal/i.test(e)),
    "e o recado diz que a nota serve: " + r.erros.join(" | "));
});

teste("a mesma nota não entra duas vezes", () => {
  const nota = pedidoOurifer({ numeroLoja: "", numeroNota: "8623" });
  const outra = pedidoOurifer({ id: "ped2", numeroLoja: "", numeroNota: "8623" });
  const r = modulo.validarPedido(outra, [nota]);
  assert.ok(r.erros.some(e => /A nota 8623 j[áa] foi lan[çc]ada/.test(e)), r.erros.join(" | "));
  // reeditar a mesma não é duplicidade
  assert.deepStrictEqual(modulo.validarPedido(nota, [nota]).erros, []);
});

teste("zero à esquerda e ponto não criam uma nota nova", () => {
  // o papel imprime "Nº 000.008.623"; a pessoa digita "8623"
  assert.strictEqual(modulo.chaveDoDocumento("000.008.623"), "8623");
  assert.strictEqual(modulo.chaveDoDocumento("8623"), "8623");
  assert.strictEqual(modulo.chaveDoDocumento("8.623"), "8623");
  const a = pedidoOurifer({ numeroLoja: "", numeroNota: "000.008.623" });
  const b = pedidoOurifer({ id: "ped2", numeroLoja: "", numeroNota: "8623" });
  assert.ok(modulo.validarPedido(b, [a]).erros.some(e => /j[áa] foi lan[çc]ada/.test(e)),
    "senão a mesma nota entraria duas vezes sem ninguém notar");
});

teste("número de pedido com letra continua comparando como antes", () => {
  assert.strictEqual(modulo.chaveDoDocumento("136560-109"), "136560109");
  assert.strictEqual(modulo.chaveDoDocumento("A-0012"), "a0012", "letra não perde o zero");
});


// ── O registro da edicao conta a historia ──────────────────────
teste("o registro da edicao diz o que mudou, nao so que mudou", () => {
  const antes = { quantidade: 11, unidade: "m3", unitario: 343.64, valor: 3780.04, etapa: "fundacao" };
  const d = modulo.detalheDaEdicaoDaConta(antes, { ...antes, quantidade: 7, valor: 2405.48 });
  assert.ok(/quantidade 11 \u2192 7 m3/.test(d), d);
  assert.ok(/valor/.test(d) && /2\.405,48/.test(d), d);
  assert.ok(!/unit/.test(d), "o unitario nao mudou, nao entra no registro: " + d);
});

teste("sem mudanca nenhuma o detalhe sai vazio", () => {
  const c = { quantidade: 7, unidade: "m3", unitario: 100, valor: 700, etapa: "fundacao" };
  assert.strictEqual(modulo.detalheDaEdicaoDaConta(c, { ...c }), "");
});

teste("mudanca de etapa e de vencimento tambem ficam registradas", () => {
  const a = { valor: 700, etapa: "fundacao", vencimento: "2026-10-10" };
  const d = modulo.detalheDaEdicaoDaConta(a, { ...a, etapa: "estrutura", vencimento: "2026-11-10" });
  assert.ok(/etapa fundacao \u2192 estrutura/.test(d), d);
  assert.ok(/vencimento 2026-10-10 \u2192 2026-11-10/.test(d), d);
});

teste("valor digitado com virgula nao vira mudanca falsa", () => {
  // a tela devolve "3.780,04" como texto; o numero por tras e o mesmo
  const a = { quantidade: 11, unidade: "m3", valor: 3780.04 };
  assert.strictEqual(modulo.detalheDaEdicaoDaConta(a, { ...a, valor: "3.780,04" }), "");
});

// ── O numero de documento da parcela de contrato ───────────────
teste("a parcela de contrato nao perde o numero de documento na ressincronia", () => {
  const ct = { id: "k1", obraId: "o1", nomeContratado: "ADRIANO", tipoProfissional: "empreiteiro",
    valor: 10000, modalidade: "parcelado", parcelas: 2, periodicidade: "mensal", dataInicio: "2026-10-05" };
  const base = modulo.contasDoContrato(ct);
  assert.ok(base.length >= 2);
  // a tela numera uma vez
  const numeradas = modulo.numerarContas(base, [{ id: "o1", contasPagar: [] }], []);
  const n1 = numeradas[0].numeroDoc;
  assert.ok(n1, "a parcela tem que sair daqui com numero");
  // e a regra do contrato roda de novo, como a cada abertura da tela
  const depois = modulo.sincronizarContasDoContrato(numeradas, ct);
  const mesma = depois.find(c => c.id === numeradas[0].id);
  assert.strictEqual(mesma.numeroDoc, n1, "o numero nao pode mudar a cada abertura da tela");
});

teste("ja numerada, a lista nao consome numero novo", () => {
  const ct = { id: "k1", obraId: "o1", nomeContratado: "ADRIANO", tipoProfissional: "empreiteiro",
    valor: 10000, modalidade: "parcelado", parcelas: 2, periodicidade: "mensal", dataInicio: "2026-10-05" };
  const numeradas = modulo.numerarContas(modulo.contasDoContrato(ct), [{ id: "o1", contasPagar: [] }], []);
  const dedup = modulo.sincronizarContasDoContrato(numeradas, ct)
    .filter(c => c.origem === "contrato").map(c => c.numeroDoc);
  assert.strictEqual(new Set(dedup).size, dedup.length, "dois numeros iguais quebrariam a prestacao de contas");
});

teste("parcela paga tambem guarda o numero", () => {
  const ct = { id: "k1", obraId: "o1", nomeContratado: "ADRIANO", tipoProfissional: "empreiteiro",
    valor: 10000, modalidade: "parcelado", parcelas: 2, periodicidade: "mensal", dataInicio: "2026-10-05" };
  const numeradas = modulo.numerarContas(modulo.contasDoContrato(ct), [{ id: "o1", contasPagar: [] }], []);
  const paga = numeradas.map((c, i) => i === 0 ? { ...c, pago: true, pagoEm: "2026-10-05", valorPago: c.valor } : c);
  const depois = modulo.sincronizarContasDoContrato(paga, ct);
  assert.strictEqual(depois.find(c => c.id === paga[0].id).numeroDoc, numeradas[0].numeroDoc);
});


// ── Estimado × realizado por etapa, com o orçamento da obra ────
const ORC_OBRA = { versao: 1, itens: [
  { etapa: "Fundação", subEtapa: "Brocas e baldrames", item: "Concreto", unidade: "m3", qtd: 11, preco: 343.64, total: 3780.04 },
  { etapa: "Supra estrutura e paredes", subEtapa: "Paredes", item: "Tijolo", unidade: "un", qtd: 1000, preco: 2, total: 2000 },
  { etapa: "Viga Respaldo e Laje", subEtapa: "Laje Pav 1", item: "Laje", unidade: "m2", qtd: 50, preco: 100, total: 5000 },
  { etapa: "Construção existente", subEtapa: "Parede de drywall", item: "Drywall", unidade: "m2", qtd: 10, preco: 50, total: 500 },
] };

teste("o orcado por etapa sai do orcamento, traduzido para os ids da obra", () => {
  const por = modulo.estimativaPorEtapaDoOrcamento(ORC_OBRA);
  assert.strictEqual(por.fundacao, 3780.04);
  assert.strictEqual(por.supra_paredes_1, 2000);
  assert.strictEqual(por.laje_2, 5000, "'Pav 1' da planilha e o pavimento de cima");
  assert.strictEqual(por[""], 500, "o que nao traduz aparece como sem etapa, nao some");
});

teste("sem total gravado, o orcado sai de qtd x preco", () => {
  const por = modulo.estimativaPorEtapaDoOrcamento({ itens: [
    { etapa: "Fundação", item: "Concreto", qtd: 10, preco: 50 }] });
  assert.strictEqual(por.fundacao, 500);
});

teste("o quadro por etapa poe orcado e realizado lado a lado", () => {
  const contas = [
    { id: "c1", contaId: "material", etapa: "fundacao", valor: 2405.48, valorPago: 2405.48, pago: true },
    { id: "c2", contaId: "material", etapa: "supra_paredes_1", valor: 2500, valorPago: 2500, pago: true },
  ];
  const r = modulo.plPorEtapa([], contas, { orcamento: ORC_OBRA });
  assert.strictEqual(r.temOrcamento, true);
  const por = {};
  for (const l of r.linhas) por[l.etapaId] = l;
  assert.strictEqual(por.fundacao.orcado, 3780.04);
  assert.strictEqual(por.fundacao.realizado, 2405.48);
  assert.strictEqual(por.fundacao.saldoOrcado, 1374.56, "gastou menos do que orcou");
  assert.strictEqual(por.supra_paredes_1.saldoOrcado, -500, "esta e a etapa que estourou");
  assert.ok(por.laje_2, "etapa orcada e ainda nao gasta aparece");
  assert.strictEqual(por.laje_2.realizado, 0);
});

teste("sem orcamento, o quadro por etapa continua exatamente como era", () => {
  const contas = [{ id: "c1", contaId: "material", etapa: "fundacao", valor: 100, valorPago: 100, pago: true }];
  const r = modulo.plPorEtapa([{ contaId: "material", etapaId: "fundacao", valor: 150 }], contas, {});
  assert.strictEqual(r.temOrcamento, false);
  assert.strictEqual(r.orcado, null);
  assert.strictEqual(r.linhas[0].orcado, null);
  assert.strictEqual(r.linhas[0].estimado, 150);
  assert.strictEqual(r.linhas[0].saldo, 50);
});

teste("orcado e estimado nao se somam — sao duas contas do mesmo gasto", () => {
  const contas = [];
  const est = [{ contaId: "material", etapaId: "", valor: 11280.04 }];
  const r = modulo.plPorEtapa(est, contas, { orcamento: ORC_OBRA });
  assert.strictEqual(r.estimado, 11280.04, "o estimado do P&L fica intacto");
  assert.strictEqual(r.orcado, 11280.04, "e o orcamento soma o dele, na coluna dele");
  const linhaSem = r.linhas.find(l => l.etapaId === "");
  assert.strictEqual(linhaSem.estimado, 11280.04);
  assert.strictEqual(linhaSem.orcado, 500, "so o que o orcamento nao soube classificar");
});


// ── A corrente: orcamento → catalogo → compra → pagamento ──────
const INS_CAT = [
  { codigo: "CON-001", nome: "Concreto FCK25", unidade: "m3", grupo: "Concreto", etapaPadrao: "fundacao" },
  { codigo: "ACO-8",   nome: "Vergalhão 8mm",  unidade: "br", grupo: "Aço",      etapaPadrao: "fundacao" },
];
const ORC_LIG = { itens: [
  { etapa: "Fundação", item: "Concreto FCK25", insumoCodigo: "CON-001", unidade: "m3", qtd: 11, preco: 343.64, total: 3780.04 },
  { etapa: "Fundação", item: "Vergalhão 8mm",  insumoCodigo: "ACO-8",   unidade: "br", qtd: 40, preco: 12.14, total: 485.60 },
  { etapa: "Fundação", item: "Arame que ninguem cadastrou", unidade: "kg", qtd: 5, preco: 20, total: 100 },
] };
const CONTAS_LIG = [
  { id: "a", contaId: "material", insumoCodigo: "CON-001", etapa: "fundacao", numeroDoc: "0001",
    quantidade: 7, unidade: "m3", valor: 2405.48, valorPago: 2405.48, pago: true, pagoEm: "2026-10-05" },
  { id: "b", contaId: "material", insumoCodigo: "ACO-8", etapa: "fundacao", numeroDoc: "0002",
    quantidade: 40, unidade: "br", valor: 485.60, valorPago: 485.60, pago: true, pagoEm: "2026-10-06" },
  { id: "c", contaId: "material", descricao: "Caçamba", numeroDoc: "0003",
    valor: 300, valorPago: 300, pago: true, pagoEm: "2026-10-07" },
];

teste("por insumo: o confronto que responde em m3, nao so em reais", () => {
  const r = modulo.plPorInsumo(ORC_LIG, CONTAS_LIG, INS_CAT);
  const concreto = r.find(x => x.insumoCodigo === "CON-001");
  assert.strictEqual(concreto.nome, "Concreto FCK25");
  assert.strictEqual(concreto.qtdOrcada, 11);
  assert.strictEqual(concreto.qtdRealizada, 7, "consumiu menos do que orcou");
  assert.strictEqual(concreto.saldoQtd, 4);
  assert.strictEqual(concreto.orcado, 3780.04);
  assert.strictEqual(concreto.realizado, 2405.48);
  assert.strictEqual(concreto.unidade, "m3");
  assert.strictEqual(concreto.grupo, "Concreto");
});

teste("linha de orcamento sem codigo nao entra no confronto por insumo", () => {
  const r = modulo.plPorInsumo(ORC_LIG, CONTAS_LIG, INS_CAT);
  assert.strictEqual(r.length, 2, "o arame nao cadastrado nao vira linha fantasma");
  assert.ok(!r.some(x => !x.insumoCodigo));
});

teste("a conferencia aponta onde a corrente arrebenta, com quantos e quanto", () => {
  const obra = { id: "o1", clienteId: "c1", orcamento: ORC_LIG, contasPagar: CONTAS_LIG };
  const c = modulo.conferenciaDaLigacao(obra, INS_CAT);
  assert.strictEqual(c.ok, false);
  const por = {};
  for (const f of c.furos) por[f.titulo] = f;
  assert.strictEqual(por["Orçamento sem item do catálogo"].quantos, 1);
  assert.strictEqual(por["Orçamento sem item do catálogo"].valor, 100);
  assert.strictEqual(por["Pagamento sem etapa"].quantos, 1, "a caçamba");
  assert.strictEqual(por["Pagamento sem etapa"].valor, 300);
  assert.strictEqual(por["Material sem item do catálogo"].quantos, 1);
  assert.ok(!por["Transação sem número de referência"], "todas tem numero aqui");
});

teste("o quanto da obra e rastreavel ate o item orcado", () => {
  const obra = { id: "o1", clienteId: "c1", orcamento: ORC_LIG, contasPagar: CONTAS_LIG };
  const c = modulo.conferenciaDaLigacao(obra, INS_CAT);
  assert.strictEqual(c.totalPago, 3191.08);
  assert.strictEqual(c.ligado, 2891.08, "a caçamba nao tem insumo nem etapa");
  assert.strictEqual(c.pctLigado, 90.6);
});

teste("obra sem cliente nao chega a base nenhuma — e isso e um furo", () => {
  const c = modulo.conferenciaDaLigacao({ id: "o1", orcamento: { itens: [] }, contasPagar: [] }, INS_CAT);
  assert.ok(c.furos.some(f => /sem cliente/i.test(f.titulo)));
});

teste("corrente inteira ligada nao reclama de nada", () => {
  const c = modulo.conferenciaDaLigacao({
    id: "o1", clienteId: "c1",
    orcamento: { itens: [ORC_LIG.itens[0]] },
    contasPagar: [CONTAS_LIG[0]],
  }, INS_CAT);
  assert.strictEqual(c.ok, true, JSON.stringify(c.furos));
  assert.strictEqual(c.pctLigado, 100);
});

teste("a transacao carrega as dimensoes das tres bases", () => {
  const d = modulo.dimensoesDaConta(CONTAS_LIG[0],
    { id: "o1", nome: "Jacarezinho M1", clienteId: "c1", empreendimento: true },
    { id: "c1", nome: "Padovan" }, INS_CAT);
  assert.strictEqual(d.clienteId, "c1");
  assert.strictEqual(d.empreendimentoId, "c1", "obra do escritorio alimenta a base do empreendimento");
  assert.strictEqual(d.obraId, "o1");
  assert.strictEqual(d.insumoCodigo, "CON-001");
  assert.strictEqual(d.insumo, "Concreto FCK25");
  assert.strictEqual(d.grupoMaterial, "Concreto");
  assert.strictEqual(d.etapa, "fundacao");
  assert.strictEqual(d.competencia, "2026-10");
  assert.strictEqual(d.numeroDoc, "0001");
  assert.strictEqual(d.quantidade, 7);
});

teste("obra de cliente nao vira empreendimento do escritorio", () => {
  const d = modulo.dimensoesDaConta(CONTAS_LIG[0], { id: "o1", clienteId: "c1" }, { id: "c1", nome: "COBOP" }, INS_CAT);
  assert.strictEqual(d.empreendimentoId, "", "senao a obra do cliente entraria no resultado do escritorio");
});

teste("grupo: um vocabulario so, traduzindo o que ficou gravado antes", () => {
  assert.strictEqual(modulo.grupoCanonico("Louças"), "Louças e metais");
  assert.strictEqual(modulo.grupoCanonico("Metais"), "Louças e metais");
  assert.strictEqual(modulo.grupoCanonico("Tubulação PVC"), "Hidráulica");
  assert.strictEqual(modulo.grupoCanonico("locacao de ferramentas"), "Locação de equipamentos");
  assert.strictEqual(modulo.grupoCanonico("FORROS"), "Forros e gesso", "a caixa nao pode importar");
  assert.strictEqual(modulo.grupoCanonico("Cimento"), "Cimento", "o que ja esta certo passa reto");
  assert.strictEqual(modulo.grupoCanonico("Grupo novo que inventaram"), "Grupo novo que inventaram",
    "nao se joga fora informacao que nao se entende");
  assert.strictEqual(modulo.grupoCanonico(""), "");
});

teste("o quadro por grupo soma Loucas com Metais numa linha so", () => {
  const itens = [{ contaId: "material", grupoMaterial: "Louças", valor: 100 }];
  const contas = [{ contaId: "material", grupoMaterial: "Metais", valor: 60, valorPago: 60, pago: true }];
  const sub = modulo.subcontasDaConta(itens, contas, "material", {});
  assert.strictEqual(sub.length, 1, "antes eram duas linhas que nunca se encontravam");
  assert.strictEqual(sub[0].nome, "Louças e metais");
  assert.strictEqual(sub[0].estimado, 100);
  assert.strictEqual(sub[0].realizado, 60);
});

teste("o grupo vem do catalogo; o gravado e so reserva", () => {
  const ins = { codigo: "X", grupo: "Louças e metais" };
  assert.strictEqual(modulo.grupoDoItem(ins, "Tintas"), "Louças e metais", "o catalogo manda");
  assert.strictEqual(modulo.grupoDoItem(null, "Metais"), "Louças e metais", "sem catalogo, traduz o gravado");
  assert.strictEqual(modulo.grupoDoItem(null, ""), "");
});

teste("compra parcelada no boleto leva a etapa da cotacao para cada parcela", () => {
  const contas = modulo.contasDaCotacao({ cotacaoId: "c1", obraId: "o1", contaId: "material", etapaId: "fundacao",
    descricao: "Concreto", valor: 3000, parcelas: 3, primeiroVencimento: "2026-10-10", modo: "parcelas" },
    (() => { let i = 0; return () => "x" + (++i); })());
  assert.strictEqual(contas.length, 3);
  assert.ok(contas.every(c => c.etapa === "fundacao"), JSON.stringify(contas.map(c => c.etapa)));
});

teste("parcela de contrato leva a etapa quando o contrato e de uma etapa so", () => {
  const ct = { id: "k1", obraId: "o1", nomeContratado: "Paulo Serralheiro", tipoProfissional: "serralheiro",
    valor: 3000, modalidade: "parcelado", parcelas: 2, periodicidade: "mensal", dataInicio: "2026-10-05",
    etapa: "portoes" };
  assert.ok(modulo.contasDoContrato(ct).every(c => c.etapa === "portoes"));
  const civil = { ...ct, etapa: "" };
  // sem etapa no contrato, a mao de obra vai para Prestadores de servicos (nov/26)
  assert.ok(modulo.contasDoContrato(civil).every(c => c.etapa === "prestadores"), "mao de obra sem etapa vai para Prestadores");
});

teste("a conferencia nao chama de furo o que a regra dispensa", () => {
  const obra = { id: "o1", clienteId: "c1", orcamento: { itens: [] }, contasPagar: [
    { id: "t", contaId: "tarifas_bancarias", valor: 35, valorPago: 35, pago: true, pagoEm: "2026-10-01", numeroDoc: "1" },
    { id: "f", contaId: "frete", etapa: "fundacao", valor: 350, valorPago: 350, pago: true, pagoEm: "2026-10-01", numeroDoc: "2" },
    { id: "k", contaId: "empreiteiro", origem: "contrato", valor: 9142.86, valorPago: 9142.86, pago: true, pagoEm: "2026-10-09", numeroDoc: "3" },
  ] };
  const c = modulo.conferenciaDaLigacao(obra, []);
  assert.ok(!c.furos.some(f => /sem etapa/.test(f.titulo)), JSON.stringify(c.furos.map(f => f.titulo)));
  assert.ok(!c.furos.some(f => /sem item/.test(f.titulo)), "frete nao tem item");
});

teste("o mesmo papel nao entra duas vezes: chave da nota ou ID do Pix", () => {
  const chave = "35260912345678000190550010000086231000008623";
  const contas = modulo.contasDaEntrada({ situacao: "pago", pagamento: { data: "2026-09-29" },
    chaveNota: "3526 0912 3456 7800 0190 5500 1000 0086 2310 0000 8623", idTransacao: "e00000000202609291530abcdefgh1234",
    itens: [{ descricao: "Cimento", quantidade: 8, total: 304, contaId: "material" }] }, { obraId: "o1", numeroDoc: "0200" });
  assert.strictEqual(contas[0].chaveNota, chave);
  assert.strictEqual(contas[0].idTransacao, "E00000000202609291530ABCDEFGH1234");
  const obras = [{ id: "o0", nome: "Outra", contasPagar: [] }, { id: "o1", nome: "Jacarezinho M1", contasPagar: contas }];
  const porChave = modulo.papelJaLancado(obras, { chaveNota: chave });
  assert.deepStrictEqual(porChave, { obraId: "o1", obraNome: "Jacarezinho M1", ref: "0200", por: "chave" });
  const porPix = modulo.papelJaLancado(obras, { idTransacao: "E00000000202609291530abcdEFGH1234" });
  assert.strictEqual(porPix.por, "pix");
  assert.strictEqual(modulo.papelJaLancado(obras, { chaveNota: "123" }), null, "chave incompleta nao trava nada");
  assert.strictEqual(modulo.papelJaLancado(obras, {}), null);
  assert.strictEqual(modulo.papelJaLancado([{ id: "x", contasPagar: [{ chaveNota: "" }] }], { chaveNota: "" }), null);
});

// ── Papéis em lote ──
const CONTAS_LOTE = [
  { id: "a", numeroDoc: "0049", valor: 2541, pago: true, pagoEm: "2026-07-08", favorecido: "Pantanal Aço", descricao: "Formas" },
  { id: "b", numeroDoc: "0056", valor: 12.8, pago: true, pagoEm: "2026-07-14", favorecido: "Pedágio Jacarezinho" },
  { id: "c", numeroDoc: "0057", valor: 12.8, pago: true, pagoEm: "2026-07-14", favorecido: "Pedágio Jacarezinho" },
  { id: "d1", numeroDoc: "0105", valor: 315, pago: true, pagoEm: "2026-09-22", favorecido: "CONSTRU FACIL ACABAMENTO LTDA" },
  { id: "d2", numeroDoc: "0106", valor: 528, pago: true, pagoEm: "2026-09-22", favorecido: "CONSTRU FACIL ACABAMENTO LTDA" },
  { id: "d3", numeroDoc: "0107", valor: 26.8, pago: true, pagoEm: "2026-09-22", favorecido: "CONSTRU FACIL ACABAMENTO LTDA" },
  { id: "e1", numeroDoc: "0173", pedidoId: "p", valor: 260, pago: true, pagoEm: "2026-09-29", prestadorId: "rc", numeroNota: "8623", chaveNota: "4".repeat(44) },
  { id: "e2", numeroDoc: "0173", pedidoId: "p", valor: 44, pago: true, pagoEm: "2026-09-29", prestadorId: "rc", numeroNota: "8623" },
];
const GRUPOS_LOTE = modulo.gruposDeContasPorRef(CONTAS_LOTE, [{ id: "rc", nome: "Rei do Cimento" }]);

teste("lote: as contas se juntam pela referencia", () => {
  const g = GRUPOS_LOTE.find((x) => x.ref === "0173");
  assert.strictEqual(g.valor, 304);
  assert.deepStrictEqual(g.contaIds, ["e1", "e2"]);
  assert.strictEqual(g.favorecido, "Rei do Cimento");
});

teste("lote: valor unico e fornecedor parecido e casamento seguro", () => {
  const r = modulo.casarPapelComContas({ tipo: "comprovante", valor: 2541, pagoEm: "2026-07-22", lidoComo: "PANTANAL SOLUÇÕES EM FERRO" }, GRUPOS_LOTE);
  assert.strictEqual(r.seguro, true);
  assert.deepStrictEqual(r.candidatos[0].refs, ["0049"]);
});

teste("lote: chave da nota igual encerra a conversa", () => {
  const r = modulo.casarPapelComContas({ tipo: "nota", valor: 999, chave: "4".repeat(44) }, GRUPOS_LOTE);
  assert.strictEqual(r.seguro, true);
  assert.deepStrictEqual(r.candidatos[0].refs, ["0173"]);
});

teste("lote: nota dividida em etapas casa com a soma das refs seguidas", () => {
  const r = modulo.casarPapelComContas({ tipo: "nota", valor: 869.8, pagoEm: "2026-08-18", lidoComo: "CONSTRU FACIL ACABAMENTO" }, GRUPOS_LOTE);
  assert.deepStrictEqual(r.candidatos[0].refs, ["0105", "0106", "0107"]);
});

teste("lote: pedagios iguais empatam e nao vao marcados; cada um ganha uma conta", () => {
  const p1 = { tipo: "comprovante", valor: 12.8, pagoEm: "2026-07-04", lidoComo: "EPR LITORAL PIONEIRO" };
  const lidos = [p1, { ...p1 }].map((papel) => ({ papel, casamento: modulo.casarPapelComContas(papel, GRUPOS_LOTE) }));
  assert.strictEqual(lidos[0].casamento.seguro, false);
  assert.strictEqual(lidos[0].casamento.empate, true);
  const d = modulo.distribuirPapeisDoLote(lidos);
  assert.notStrictEqual(d[0].escolhido.refs[0], d[1].escolhido.refs[0]);
  assert.strictEqual(d[0].marcado, false);
});

teste("lote: nota e comprovante da mesma compra vao para a mesma conta", () => {
  const nota = { tipo: "nota", valor: 2541, lidoComo: "Pantanal" }, pix = { tipo: "comprovante", valor: 2541, lidoComo: "Pantanal" };
  const lidos = [nota, pix].map((papel) => ({ papel, casamento: modulo.casarPapelComContas(papel, GRUPOS_LOTE) }));
  const d = modulo.distribuirPapeisDoLote(lidos);
  assert.deepStrictEqual(d[0].escolhido.refs, ["0049"]);
  assert.deepStrictEqual(d[1].escolhido.refs, ["0049"]);
  const dois = modulo.distribuirPapeisDoLote([lidos[1], { ...lidos[1] }]);
  assert.strictEqual(dois[1].escolhido, null, "dois comprovantes do mesmo valor nao disputam a mesma conta");
});

teste("lote: sem valor parecido nao ha candidato", () => {
  const r = modulo.casarPapelComContas({ valor: 7206, lidoComo: "Daniel Tonet" }, GRUPOS_LOTE);
  assert.strictEqual(r.candidatos.length, 0);
  assert.strictEqual(r.seguro, false);
});

teste("lote: planilha de ligacao arquivo;ref", () => {
  const m = modulo.ligacaoDoCsv("arquivo;ref\n4113;0062+0063+0064\r\n4209,166\n\nlixo\n3274\t0001");
  assert.deepStrictEqual(m.get("4113"), ["0062", "0063", "0064"]);
  assert.deepStrictEqual(m.get("4209"), ["0166"]);
  assert.deepStrictEqual(m.get("3274"), ["0001"]);
  assert.strictEqual(m.size, 3);
  assert.strictEqual(modulo.numeroDoArquivo("4113 - nota.pdf"), "4113");
  assert.strictEqual(modulo.numeroDoArquivo("04113.pdf"), "4113");
  assert.strictEqual(modulo.numeroDoArquivo("nota.pdf"), "");
});

teste("procurar contas: ref, fornecedor, valor, papel e filtros", () => {
  const cs = [
    { id: "1", numeroDoc: "0049", descricao: "Formas metálicas", favorecido: "Pantanal Aço", valor: 2541, contaId: "material", etapa: "fundacao", anexos: [{ nome: "4096.pdf" }] },
    { id: "2", numeroDoc: "0056", descricao: "Pedágio", favorecido: "Pedágio Jacarezinho", valor: 12.8, contaId: "outros", etapa: "" },
    { id: "3", numeroDoc: "0173", descricao: "AREIA FINA", prestadorId: "rc", valor: 260, contaId: "material", etapa: "fundacao", numeroNota: "8623", comprovante: { nome: "nf.pdf" } },
  ];
  const op = { nomePrestador: (id) => (id === "rc" ? "Rei do Cimento" : ""), nomeConta: (id) => (id === "material" ? "Material" : "Outros") };
  const ids = (f) => modulo.buscarContas(cs, f, op).map((c) => c.id).join(",");
  assert.strictEqual(ids({ texto: "0049" }), "1");
  assert.strictEqual(ids({ texto: "pantanal aco" }), "1", "sem acento casa");
  assert.strictEqual(ids({ texto: "12,80" }), "2");
  assert.strictEqual(ids({ texto: "2.541,00" }), "1");
  assert.strictEqual(ids({ texto: "4096" }), "1", "pelo nome do papel");
  assert.strictEqual(ids({ texto: "rei cimento" }), "3", "pelo nome do prestador");
  assert.strictEqual(ids({ texto: "8623" }), "3");
  assert.strictEqual(ids({ texto: "reidocimento" }), "3", "nome colado tambem acha");
  assert.strictEqual(ids({ papel: "sem" }), "2");
  assert.strictEqual(ids({ papel: "com" }), "1,3");
  assert.strictEqual(ids({ contaId: "material", texto: "fundacao" }), "", "etapa so por id, nao por texto sem nomeEtapa");
  assert.strictEqual(ids({ contaId: "material", etapa: "fundacao" }), "1,3");
  assert.strictEqual(ids({}), "1,2,3");
  assert.strictEqual(modulo.temPapel(cs[1]), false);
});

teste("nota paga nao vira conta de loja; pedido a pagar continua sob a loja", () => {
  const it = (id, ped, extra) => ({ id, pedidoId: ped, prestadorId: "rc", favorecido: "Rei do Cimento", valor: 10, vencimento: "2026-09-29", origem: "avulsa", ...extra });
  const contas = [
    it("a", "p1", { pago: true, pagoEm: "2026-09-29", valorPago: 10, numeroNota: "8623" }),
    it("b", "p1", { pago: true, pagoEm: "2026-09-29", valorPago: 10, numeroNota: "8623" }),
    it("c", "p2", { origem: "cotacao", cotacaoId: "loja1", numeroLoja: "777" }),
    it("d", "p3", { pago: true, pagoEm: "2026-09-24", valorPago: 10, doc: "4204" }),
  ];
  const linhas = modulo.linhasDeLoja(contas);
  const notas = linhas.filter((l) => l.tipo === "pedido");
  assert.deepStrictEqual(notas.map((l) => modulo.rotuloDoPedido(l)), ["Nota 8623", "Nota 4204"]);
  const loja = linhas.find((l) => l.tipo === "loja");
  assert.ok(loja, "o pedido a pagar continua sob a loja");
  assert.deepStrictEqual(loja.pedidoIds, ["p2"]);
  assert.strictEqual(modulo.rotuloDoPedido(loja.pedidos[0]), "Pedido 777");
});

teste("prestador de serviço recebe Pagamento, não Pedido; loja continua com Pedido", () => {
  const it = (id, ped, contaId, extra) => ({ id, pedidoId: ped, prestadorId: "ct", favorecido: "Carlos Trindade", valor: 100,
    vencimento: "2026-10-02", origem: "cotacao", cotacaoId: "q" + ped, contaId, ...extra });
  const contas = [it("a", "p1", "empreiteiro"), it("b", "p2", "empreiteiro"), it("c", "p3", "pedreiros")];
  const loja = modulo.linhasDeLoja(contas).find((l) => l.tipo === "loja");
  assert.ok(loja);
  assert.ok(modulo.pedidoEhServico(loja), "todos os itens são mão de obra");
  assert.strictEqual(modulo.rotuloDoPedido(loja.pedidos[0]).trim(), "Pagamento");
  assert.strictEqual(modulo.palavraDoPedido(loja, 3), "pagamentos");
  assert.strictEqual(modulo.palavraDoPedido(loja.pedidos[0], 1), "pagamento");
  // material, ou mistura de material com mão de obra: é pedido
  const misto = modulo.linhasDePedido([it("d", "p4", "material"), it("e", "p4", "empreiteiro")]).find((l) => l.tipo === "pedido");
  assert.strictEqual(modulo.rotuloDoPedido(misto).trim(), "Pedido");
  assert.strictEqual(modulo.palavraDoPedido(misto, 2), "pedidos");
  // sem conta escolhida ainda: continua pedido
  assert.strictEqual(modulo.pedidoEhServico({ contas: [{ id: "x" }] }), false);
});

teste("prestação de contas: resumo por conta, uma nota por número de papel, arquivos com o nome do número", () => {
  const pdf = (id, nome, tipo) => ({ url: "https://x/" + id, public_id: id, nome, tipo });
  const obras = [{ id: "o1", nome: "Jacarezinho Módulo 1", clienteId: "c1", contasPagar: [
    { id: "a1", doc: "4226", numeroDoc: "0323", numeroNota: "41", pedidoId: "p1", favorecido: "Angela", descricao: "Andaimes de 1x1m",
      valor: 80, valorPago: 80, pago: true, pagoEm: "2026-10-22", vencimento: "2026-10-22", contaId: "aluguel_equip", comprovante: pdf("f1", "4226.pdf", "nota") },
    { id: "a2", doc: "4226", numeroDoc: "0323", numeroNota: "41", pedidoId: "p1", favorecido: "Angela", descricao: "Plataformas",
      valor: 120, valorPago: 120, pago: true, pagoEm: "2026-10-22", vencimento: "2026-10-22", contaId: "aluguel_equip", comprovante: pdf("f1", "4226.pdf", "nota") },
    { id: "b1", doc: "4227", numeroDoc: "0324", pedidoId: "p2", favorecido: "Posto", descricao: "Gasolina",
      valor: 134.93, valorPago: 134.93, pago: true, pagoEm: "2026-10-09", vencimento: "2026-10-09", contaId: "combustivel",
      anexos: [pdf("f2", "Gasolina Jacarezinho.pdf"), pdf("f3", "cupom.jpg", "nota")] },
    { id: "c1", numeroDoc: "0325", pedidoId: "p3", favorecido: "Danieli", descricao: "Empreiteiro",
      valor: 400, valorPago: 400, pago: true, pagoEm: "2026-10-09", vencimento: "2026-10-09", contaId: "empreiteiro" },
    { id: "c2", numeroDoc: "0331", pedidoId: "p6", favorecido: "Posto", descricao: "Pedágio",
      valor: 12.8, valorPago: 12.8, pago: true, pagoEm: "2026-10-10", vencimento: "2026-10-10", contaId: "combustivel",
      anexos: [pdf("f9", "WhatsApp Image 2026-10-09 at 13.49.40 (2) comprovante do pedágio da rodovia.jpeg")] },
    { id: "d1", numeroDoc: "0326", pedidoId: "p4", favorecido: "Loja", descricao: "Cimento", valor: 50, pago: false, vencimento: "2026-11-01", contaId: "material" },
    { id: "e1", doc: "4228", numeroDoc: "0327", pedidoId: "p5", favorecido: "Comprador", descricao: "Venda casa 1", valor: 1000, valorPago: 1000, pago: true,
      pagoEm: "2026-10-15", vencimento: "2026-10-15", contaId: "venda_imovel", anexos: [pdf("f4", "4228.pdf")] },
  ] }];
  const L = modulo.linhasDaBase(obras, { clientes: [{ id: "c1", nome: "Jacarezinho" }], planoContas: [
    { id: "aluguel_equip", nome: "Aluguel de ferramentas e equipamentos" }, { id: "combustivel", nome: "Combustível" },
    { id: "empreiteiro", nome: "Empreiteiro" }, { id: "material", nome: "Material" }, { id: "venda_imovel", nome: "Venda de imóvel" }] });
  const pc = modulo.prestacaoDeContas(L);
  assert.deepStrictEqual(pc.notas.map((n) => [n.numero, n.valor, n.arquivos]),
    [["4226", 200, ["4226.pdf"]], ["4227", 134.93, ["4227.pdf", "4227-2.pdf"]], ["4228", 1000, ["4228.pdf"]], ["", 400, []],
     ["", 12.8, ["sem-numero-ref0331.pdf"]]], "sem número: nome curto, pela referência");
  assert.strictEqual(pc.entradas, 1000, "a venda do imóvel é entrada, fora do total das saídas");
  assert.strictEqual(pc.nEntradas, 1);
  assert.strictEqual(pc.notas[0].nf, "41");
  assert.strictEqual(pc.notas[0].descricao, "Andaimes de 1x1m e mais 1");
  assert.deepStrictEqual(pc.resumo.map((r) => [r.conta, r.transacoes, r.valor]),
    [["Empreiteiro", 1, 400], ["Aluguel de ferramentas e equipamentos", 1, 200], ["Combustível", 2, 147.73], ["Venda de imóvel", 1, 1000]]);
  assert.strictEqual(pc.total, 747.73);
  assert.strictEqual(pc.semNumero, 2);
  assert.strictEqual(pc.semArquivo, 1);
  assert.strictEqual(pc.aPagarFora, 1, "o cimento a pagar não entra");
  assert.deepStrictEqual(pc.arquivos.map((a) => a.nome), ["4226.pdf", "4227.pdf", "4227-2.pdf", "4228.pdf", "sem-numero-ref0331.pdf"], "o mesmo arquivo nos dois itens vai uma vez");
  assert.strictEqual(pc.de, "2026-10-09");
  assert.deepStrictEqual(pc.arquivos.filter((a) => a.daImagem).map((a) => a.nome), ["4227-2.pdf", "sem-numero-ref0331.pdf"],
    "foto e print saem em PDF na prestação");
});

teste("custo lançado pelo extrato: a nota inteira ganha UM número e o papel (tipo pedido) vai para a prestação", () => {
  const papel = { url: "https://x/ped", public_id: "ped", nome: "PEDÁGIOS JACAREZINHO.pdf", tipo: "pedido" };
  const contas = [
    { id: "k1", pedidoId: "px", numeroDoc: "0329", pago: true, pagoEm: "2026-10-09", valor: 100, contaId: "frete", anexos: [papel] },
    { id: "k2", pedidoId: "px", numeroDoc: "0329", pago: true, pagoEm: "2026-10-09", valor: 57.2, contaId: "frete", anexos: [papel] },
  ];
  const r = modulo.numerarPapeisDasPagas(contas, 4243, () => true);
  assert.deepStrictEqual(r.contas.map((c) => c.doc), ["4243", "4243"]);
  assert.strictEqual(r.contas[0].anexos[0].nome, "4243.pdf", "o arquivo passa a se chamar pelo número");
  assert.strictEqual(r.proximo, 4244);
  const L = modulo.linhasDaBase([{ id: "o1", nome: "Obra", contasPagar: r.contas }], {});
  const pc = modulo.prestacaoDeContas(L);
  assert.deepStrictEqual(pc.notas.map((n) => [n.numero, n.valor, n.arquivos]), [["4243", 157.2, ["4243.pdf"]]]);
});

teste("realizado: pago, cartão, compra a prazo e conta avulsa a pagar entram; parcela de contrato a pagar não", () => {
  assert.strictEqual(modulo.contaNoRealizado({ pago: true, valor: 10 }), true);
  assert.strictEqual(modulo.contaNoRealizado({ pago: false, valor: 10, parcelaCartao: { grupo: "g" } }), true);
  assert.strictEqual(modulo.contaNoRealizado({ pago: false, valor: 155.72, pedidoId: "p1" }), true, "boleto da compra a vencer: o material já está na obra");
  assert.strictEqual(modulo.contaNoRealizado({ pago: false, valor: 10833.33, contratoId: "c1" }), false, "parcela de contrato: serviço ainda por fazer");
  assert.strictEqual(modulo.contaNoRealizado({ pago: false, valor: 10, pedidoId: "p1", contratoId: "c1" }), false);
  assert.strictEqual(modulo.contaNoRealizado({ pago: false, valor: 500 }), true, "conta avulsa a pagar também é custo lançado");
  assert.strictEqual(modulo.contaNoRealizado({ pago: false, valor: 500, vendaId: "v1" }), false);
});

teste("chamadas arrastadas: colisão de nome com nome e de nome sobre a linha de outra", () => {
  const ok = [{ x: 10, ini: 11, fim: 30, r: 0 }, { x: 50, ini: 51, fim: 70, r: 0 }];
  assert.strictEqual(modulo.cpMarcosColidem(ok), false);
  assert.strictEqual(modulo.cpMarcosColidem([{ x: 10, ini: 11, fim: 55, r: 0 }, { x: 50, ini: 51, fim: 70, r: 0 }]), true, "nome encosta no outro");
  assert.strictEqual(modulo.cpMarcosColidem([{ x: 10, ini: 11, fim: 55, r: 1 }, { x: 50, ini: 51, fim: 70, r: 0 }]), true, "nome sobre a linha de chamada do outro");
  assert.strictEqual(modulo.cpMarcosColidem([{ x: 10, ini: 11, fim: 55, r: 0 }, { x: 50, ini: 51, fim: 70, r: 1 }]), false, "um acima do outro, sem cruzar");
});

teste("prestação por competência: o realizado é o mesmo do físico-financeiro (a pagar entra; contrato por fazer não)", () => {
  const obra = { id: "o1", estimativaPL: [{ id: "e1", contaId: "material", valor: 1000 }, { id: "e2", contaId: "empreiteiro", valor: 1000 }],
    contasPagar: [
      { id: "a", contaId: "material", valor: 100, pago: true, valorPago: 100, pagoEm: "2026-09-10", vencimento: "2026-09-10" },
      { id: "b", contaId: "material", valor: 200, pago: false, vencimento: "2026-12-02", pedidoId: "p1", compraEm: "2026-11-09" },
      { id: "c", contaId: "empreiteiro", valor: 300, pago: false, vencimento: "2027-01-10", contratoId: "ct1" },
    ] };
  const comp = modulo.fisicoFinanceiroDaPrestacao(obra, { regime: "competencia", hoje: "2026-11-20" });
  assert.strictEqual(comp.total.realizado, 300, "pago + compra a prazo");
  assert.strictEqual(comp.total.aPagar, 300, "parcela de contrato ainda por fazer");
  const caixa = modulo.fisicoFinanceiroDaPrestacao(obra, { regime: "caixa", hoje: "2026-11-20" });
  assert.strictEqual(caixa.total.realizado, 100);
  const cm = modulo.custosMensais(obra, { regime: "competencia", hoje: "2026-11-20" });
  assert.strictEqual(cm.meses.reduce((t, m) => t + m.custo, 0), 300, "o gráfico de custo por competência bate com o realizado");
});

teste("linhas de chamada à mão: pôr, trocar, apagar; por chave (todos / obra); viram os marcos do gráfico", () => {
  let l = modulo.cpMudarMarco([], "2027-09", "Liberação A");
  l = modulo.cpMudarMarco(l, "2027-04", "Liberação B");
  assert.deepStrictEqual(l.map((x) => x.mes), ["2027-04", "2027-09"], "em ordem de mês");
  l = modulo.cpMudarMarco(l, "2027-04", "  Texto novo ");
  assert.deepStrictEqual(l, [{ mes: "2027-04", texto: "Texto novo" }, { mes: "2027-09", texto: "Liberação A" }]);
  l = modulo.cpMudarMarco(l, "2027-09", "");
  assert.deepStrictEqual(l.map((x) => x.mes), ["2027-04"], "texto vazio apaga");
  const g = { todos: l, o1: [{ mes: "2027-01", texto: "Só da obra" }, { mes: "x", texto: "inválido" }] };
  assert.deepStrictEqual(modulo.cpMarcosManuais(g, "todos"), [{ chave: "2027-04", rotulo: "Texto novo", dx: 0, dy: 0 }]);
  assert.deepStrictEqual(modulo.cpMarcosManuais(g, "o1"), [{ chave: "2027-01", rotulo: "Só da obra", dx: 0, dy: 0 }]);
  assert.deepStrictEqual(modulo.cpMarcosManuais(null, "todos"), []);
  // arrastar: guarda o lugar; trocar o texto não perde o lugar
  let m = modulo.cpMoverMarco([{ mes: "2027-04", texto: "A" }], "2027-04", 1.234, -2.5);
  assert.deepStrictEqual(m, [{ mes: "2027-04", texto: "A", dx: 1.23, dy: -2.5 }]);
  m = modulo.cpMudarMarco(m, "2027-04", "B");
  assert.deepStrictEqual(m, [{ mes: "2027-04", texto: "B", dx: 1.23, dy: -2.5 }]);
  assert.strictEqual(modulo.cpMoverMarco(m, "2027-04", 0, -40)[0].dy, -6, "não sobe sem limite");
  assert.deepStrictEqual(modulo.cpMarcosManuais({ t: m }, "t")[0], { chave: "2027-04", rotulo: "B", dx: 1.23, dy: -2.5 });
});

teste("prestação: pagamento e estorno que se anulam não pedem arquivo; o que tem valor continua pedindo", () => {
  const L = modulo.linhasDaBase([{ id: "o1", nome: "Obra", contasPagar: [
    { id: "i1", doc: "4042", numeroDoc: "0501", pago: true, pagoEm: "2026-03-06", valor: 298.1, contaId: "outras_taxas", descricao: "IPTU" },
    { id: "i2", doc: "4042", numeroDoc: "0502", pago: true, pagoEm: "2026-03-10", valor: -298.1, contaId: "outras_taxas", descricao: "Estorno — IPTU" },
    { id: "i3", doc: "4050", numeroDoc: "0503", pago: true, pagoEm: "2026-03-10", valor: 50, contaId: "outras_taxas", descricao: "Taxa" },
  ] }], {});
  const pc = modulo.prestacaoDeContas(L);
  const n = (num) => pc.notas.find((x) => x.numero === num);
  assert.strictEqual(n("4042").valor, 0);
  assert.strictEqual(n("4042").semArquivo, false, "total zero: nada saiu, nada a comprovar");
  assert.strictEqual(n("4050").semArquivo, true);
  assert.strictEqual(pc.semArquivo, 1);
});

teste("número do papel: parcelas pagas em meses diferentes têm números diferentes; pedidos pagos juntos, um só", () => {
  const parc = (id, ped, pagoEm) => ({ id, numeroDoc: "0400", pedidoId: ped, pago: true, pagoEm, valor: 100 });
  const r = modulo.numerarPapeisDasPagas([parc("b1", "p1", "2026-09-10"), parc("b2", "p2", "2026-10-10")], 4215, () => true);
  assert.deepStrictEqual(r.contas.map((c) => c.doc), ["4215", "4216"]);
  const nota = (id) => ({ id, numeroDoc: "0401", pedidoId: "pX", pago: true, pagoEm: "2026-10-10", valor: 10 });
  assert.deepStrictEqual(modulo.numerarPapeisDasPagas([nota("i1"), nota("i2")], 4300, () => true).contas.map((c) => c.doc), ["4300", "4300"],
    "itens da mesma nota pagos no mesmo dia: um número");
  const ped = (id, p) => ({ id, numeroDoc: "05" + p, pedidoId: p, pago: true, pagoEm: "2026-10-20", valor: 10, pagamentoConjunto: "pg1" });
  assert.deepStrictEqual(modulo.numerarPapeisDasPagas([ped("a", "1"), ped("b", "2")], 4400, () => true).contas.map((c) => c.doc), ["4400", "4400"]);
});

teste("número do papel: item desfeito e pago de novo em outro dia não repete o número da nota que segue paga", () => {
  const item = (id, extra) => ({ id, numeroDoc: "0410", pedidoId: "pN", valor: 10, ...extra });
  // nota de 2 itens paga em 10/10 com o número 4500; o item i2 foi desfeito
  const pagaAntes = [item("i1", { pago: true, pagoEm: "2026-10-10", doc: "4500" })];
  const desfeito = modulo.contaEmAberto(item("i2", { pago: true, pagoEm: "2026-10-10", doc: "4500" }), "Renato", "2026-10-12T10:00:00Z");
  assert.strictEqual(desfeito.doc, "4500", "desfazer guarda o número (o papel fica)");
  // pago de novo em 15/10: outra transação → número novo, e i1 segue com 4500
  const repaga = { ...desfeito, pago: true, pagoEm: "2026-10-15" };
  const r = modulo.numerarPapeisDasPagas(pagaAntes.concat([repaga]), 4600, (c) => c.id === "i2");
  assert.deepStrictEqual(r.contas.map((c) => c.doc), ["4500", "4600"]);
  assert.strictEqual(r.proximo, 4601);
  // pago de novo no MESMO dia, junto da nota: continua a mesma transação e o mesmo número
  const mesmoDia = { ...desfeito, pago: true, pagoEm: "2026-10-10" };
  const r2 = modulo.numerarPapeisDasPagas(pagaAntes.concat([mesmoDia]), 4600, (c) => c.id === "i2");
  assert.deepStrictEqual(r2.contas.map((c) => c.doc), ["4500", "4500"]);
  assert.strictEqual(r2.proximo, 4600);
  // a nota inteira desfeita e paga de novo: guarda o número dela
  const sozinha = modulo.numerarPapeisDasPagas([{ ...repaga }], 4600, () => true);
  assert.deepStrictEqual(sozinha.contas.map((c) => c.doc), ["4500"]);
});

teste("base de dados: uma linha por item, nas colunas da planilha do escritório", () => {
  const obras = [{ id: "o1", nome: "Jacarezinho Módulo 1", clienteId: "c1", contasPagar: [
    { id: "a", numeroDoc: "0173", numeroNota: "8623", prestadorId: "rc", descricao: "Areia Fina", insumoCodigo: "ARE-1",
      quantidade: 2, unidade: "m3", valor: 260, valorPago: 260, pago: true, pagoEm: "2026-09-29", vencimento: "2026-09-29",
      contaId: "material", etapa: "fundacao", registros: [{ ato: "criada", em: "2026-10-04T03:31:00Z" }], comprovante: { url: "u" } },
    { id: "a2", numeroDoc: "0173", numeroNota: "8623", prestadorId: "rc", descricao: "Cimento CP II", quantidade: 10, unidade: "sacos",
      valor: 340, valorPago: 340, pago: true, pagoEm: "2026-09-29", contaId: "material", etapa: "fundacao" },
    { id: "b", numeroDoc: "0051", doc: "4098", favorecido: "Krona", descricao: "Tubo 40mm", quantidade: 4, unidade: "unidades",
      valor: 137.45, valorPago: 137.45, pago: true, pagoEm: "2026-07-08", grupoMaterial: "Tubulação PVC", contaId: "material", etapa: "esgoto_pluvial",
      importadoEm: "2026-09-20T10:00:00Z" },
    { id: "c", numeroDoc: "0180", favorecido: "Ourifer", descricao: "Fita crepe", valor: 12, vencimento: "2026-10-28", pago: false, contaId: "material" },
    { id: "d", numeroDoc: "0215", origem: "contrato", contratoId: "k1", servico: "Obra Civil", favorecido: "Adriano", descricao: "Parcela 11/14 (quinzenal)",
      valor: 9142.86, vencimento: "2026-11-26", pago: false, contaId: "empreiteiro" },
    { id: "e", numeroDoc: "0175", origem: "cotacao", cotacaoId: "q1", favorecido: "Ferro Pronto", descricao: "Aço Vergalhões — Vigas Baldrame",
      valor: 2537.23, valorPago: 2537.23, pago: true, pagoEm: "2026-10-01", contaId: "material", registros: [{ ato: "paga", em: "2026-10-01T10:00:00Z" }] },
    { id: "e2", numeroDoc: "0174", origem: "cotacao", cotacaoId: "q1", parcelasTotal: 5, favorecido: "Ferro Pronto", descricao: "Aço Vergalhões — Pilares",
      valor: 1020.64, vencimento: "2026-11-09", pago: false, contaId: "material" },
    { id: "f", numeroDoc: "0181", origem: "cotacao", cotacaoId: "q2", pedidoId: "p9", numeroLoja: "136614-109", favorecido: "OURIFER",
      descricao: "Cabo Flexsil 750 V 4.00 Preto", insumoCodigo: "X", quantidade: 100, unidade: "Mts", valor: 585, vencimento: "2026-10-27", pago: false, contaId: "material" },
  ], cotacoes: [{ id: "q1", titulo: "Aço Vergalhões", lancadoEm: "2026-09-20T12:00:00Z" }, { id: "q2", titulo: "OURIFER" }],
     contratos: [{ id: "k1", criadoEm: "2026-08-01T09:00:00Z" }] }];
  const lancamentos = [{ id: "x", tipo: "escritorio", origem: { obraId: "o1", tipo: "doc", refId: "4098" }, descricao: "Tubulação esgoto",
    valor: 5406.92, competencia: "2026-07", unidadeId: "empreendimento" }];
  const L = modulo.linhasDaBase(obras, { clientes: [{ id: "c1", nome: "Jacarezinho Mod 1" }], prestadores: [{ id: "rc", nome: "Rei do Cimento" }],
    insumos: [{ codigo: "ARE-1", nome: "Areia Fina", grupo: "Areia e pedra", unidade: "m3" }, { codigo: "X", nome: "Prego", unidade: "Unidades" },
      { codigo: "PRE-001", nome: "Empreiteiro", grupo: "Prestadores de serviços", tipo: "prestador", unidade: "m2" },
      { codigo: "PRE-017", nome: "Gestão Obra", grupo: "Prestadores de serviços", tipo: "prestador", unidade: "m2" }],
    etapas: [{ id: "fundacao", nome: "Fundação" }], planoContas: [{ id: "material", nome: "Material" }], lancamentos });
  assert.deepStrictEqual(L.map((l) => l.id), ["d", "e2", "c", "f", "e", "a", "a2", "b"], "mais recente primeiro");
  const a = L.find((l) => l.id === "a");
  assert.strictEqual(a.fornecedor, "Rei do Cimento");
  assert.strictEqual(a.nota, "8623");
  assert.strictEqual(a.unitario, 130);
  assert.strictEqual(a.grupo, "Areia e pedra", "sem grupo na conta, vem do catálogo");
  assert.strictEqual(a.etapa, "Fundação");
  assert.strictEqual(a.conta, "Material");
  assert.strictEqual(a.entradaEm, "2026-10-04");
  assert.strictEqual(a.papeis, 1);
  assert.strictEqual(a.unidadeNegocio, "Gestão de obras");
  assert.strictEqual(a.valorNota, 600, "o total da nota soma os itens da mesma Ref");
  assert.strictEqual(a.descricaoLanc, "Nota 8623");
  assert.strictEqual(a.insumoNome, "Areia Fina");
  assert.strictEqual(L.find((l) => l.id === "a2").insumoNome, "Cimento CP II", "sem catálogo, o item da nota");
  assert.strictEqual(a.competencia, "2026-09");
  const b = L.find((l) => l.id === "b");
  assert.strictEqual(b.nota, "4098", "a planilha antiga traz o nº do papel");
  assert.strictEqual(b.entradaEm, "2026-09-20");
  assert.strictEqual(b.descricaoLanc, "Tubulação esgoto", "a descrição é a do lançamento do escritório");
  assert.strictEqual(b.valorNota, 5406.92);
  assert.strictEqual(b.unidadeNegocio, "Empreendimento");
  assert.strictEqual(b.unidade, "Unidades", "a grafia do catálogo");
  assert.strictEqual(b.insumoNome, "Tubo 40mm");
  const c = L.find((l) => l.id === "c");
  assert.strictEqual(c.quantidade, 1, "sem quantidade: 1 unidade pelo valor");
  assert.strictEqual(c.unidade, "Unidades");
  assert.strictEqual(c.unitario, 12);
  assert.strictEqual(c.pagoEm, "");
  assert.strictEqual(c.dataLanc, c.entradaEm, "data do lançamento = entrada no sistema");
  assert.strictEqual(c.competencia, "2026-10");
  assert.strictEqual(c.insumoNome, "Outros", "sem insumo nem grupo: Outros");
  const d = L.find((l) => l.id === "d");
  assert.strictEqual(d.descricaoLanc, "Obra Civil — Parcela 11/14 (quinzenal)");
  assert.strictEqual(d.insumoNome, "Empreiteiro", "obra civil aponta para o prestador do catálogo");
  assert.strictEqual(d.insumoCodigo, "PRE-001");
  assert.strictEqual(d.etapa, "Prestadores de serviços");
  assert.strictEqual(d.grupo, "Prestadores de serviços");
  assert.strictEqual(d.quantidade, 1);
  assert.strictEqual(d.unitario, 9142.86);
  assert.strictEqual(d.entradaEm, "2026-08-01", "a parcela entrou com o contrato");
  const e = L.find((l) => l.id === "e");
  assert.strictEqual(e.descricaoLanc, "Aço Vergalhões");
  assert.strictEqual(e.insumoNome, "Vigas Baldrame");
  assert.strictEqual(e.entradaEm, "2026-09-20", "o pedido entrou quando foi lançado");
  const e2 = L.find((l) => l.id === "e2");
  assert.strictEqual(e2.descricaoLanc, "Aço Vergalhões — Pilares", "compra paga por entrega: a parcela é a transação");
  assert.strictEqual(e2.insumoNome, "Aço Vergalhões");
  const f = L.find((l) => l.id === "f");
  assert.strictEqual(f.descricaoLanc, "Pedido 136614-109", "título igual à loja não descreve: vale o pedido");
  assert.strictEqual(f.insumoNome, "Prego", "o nome do catálogo");
  assert.deepStrictEqual(modulo.filtrarBase(L, { situacao: "pago" }).map((l) => l.id), ["e", "a", "a2", "b"]);
  assert.deepStrictEqual(modulo.filtrarBase(L, { grupo: "Tubulação PVC" }).map((l) => l.id), ["b"]);
  assert.deepStrictEqual(modulo.filtrarBase(L, { de: "2026-09-01", ate: "2026-09-30" }).map((l) => l.id), ["a", "a2"]);
  assert.deepStrictEqual(modulo.filtrarBase(L, { texto: "krona" }).map((l) => l.id), ["b"]);
  const t = modulo.tabelaDaBase(L);
  assert.deepStrictEqual(t[0].slice(0, 18), ["Ref", "Nome Cliente", "Projeto / obra", "Unidade negócio", "Fornecedor", "Descrição Lançamento",
    "Conta contábil", "Nota / Comprovante", "Valor total nota", "Período Contábil", "Data do lançamento", "Nome Insumo (catálogo)",
    "Unidade", "Quantidade", "Preço", "Valor", "Etapa", "Grupo Materiais"]);
  assert.strictEqual(t.length, 9);
  assert.strictEqual(t[5][t[0].indexOf("Situação")], "Pago");
  assert.strictEqual(t[1][t[0].indexOf("Quantidade")], 1);
  assert.strictEqual(t[1][t[0].indexOf("Data do lançamento")], "2026-08-01", "a parcela entrou com o contrato");
  assert.strictEqual(t[1][t[0].indexOf("Período Contábil")], "2026-11", "competência no vencimento");
  const p = modulo.planilhaDaBase(t);
  const col = (n) => p.colunas.find((c) => c.titulo === n);
  assert.strictEqual(p.colunas.length, 18, "o relatório tem as 18 colunas do modelo");
  assert.strictEqual(p.linhas[0].length, 18);
  assert.strictEqual(col("Ref").alinhar, "center");
  assert.strictEqual(col("Nota / Comprovante").alinhar, "center", "nota centralizada");
  assert.strictEqual(col("Nota / Comprovante").tipo, "numeroTexto", "nota vai como número");
  assert.strictEqual(col("Ref").formato, "0", "a Ref sai como número puro, sem o zero na frente");
  assert.strictEqual(col("Descrição Lançamento").alinhar, "", "descrição fica à esquerda");
  assert.strictEqual(col("Valor").formato, '"R$"\\ #,##0.00');
  assert.strictEqual(col("Período Contábil").formato, "[$-416]mmm\\-yy;@");
  assert.strictEqual(col("Data do lançamento").formato, "[$-416]d\\-mmm\\-yy;@");
  assert.ok(col("Fornecedor").largura > col("Ref").largura);
  assert.ok(col("Descrição Lançamento").largura >= 30);
  assert.ok(p.colunas.every((c) => c.largura <= 45), "texto longo para em 45");
});

teste("número do papel: segue a série dos arquivos e dá nome ao arquivo", () => {
  const obras = [{ id: "o1", contasPagar: [3274, 3275, 3276, 4213, 4214].map((n) => ({ id: "x" + n, doc: String(n) })) }];
  const lancs = [{ documento: "4210" }, { documento: "8623" }, { documento: "" }, { documento: "NF 12" }];
  assert.strictEqual(modulo.proximoNumeroDePapel(obras, lancs), 4215, "o 8623 solto não puxa a série");
  const contas = [
    { id: "a", numeroDoc: "0180", pedidoId: "p1", pago: true, anexos: [{ public_id: "k1", nome: "WhatsApp Image 2026.jpeg" }] },
    { id: "b", numeroDoc: "0180", pedidoId: "p1", pago: true, anexos: [{ public_id: "k1", nome: "WhatsApp Image 2026.jpeg" }, { public_id: "k2", nome: "nota.PDF" }] },
    { id: "c", numeroDoc: "0185", pago: true, comprovante: { url: "u", nome: "image.png" } },
    { id: "d", numeroDoc: "0051", doc: "4098", pago: true, anexos: [{ public_id: "k9", nome: "4098.pdf" }, { public_id: "k8", nome: "foto.jpg" }] },
    { id: "e", numeroDoc: "0190", pago: false },
    { id: "f", numeroDoc: "0191", pago: true },
  ];
  const r = modulo.numerarPapeisDasPagas(contas, 4215, (c) => c.id !== "f");
  const por = (id) => r.contas.find((c) => c.id === id);
  assert.strictEqual(por("a").doc, "4215", "a transação inteira leva um número só");
  assert.strictEqual(por("b").doc, "4215");
  assert.strictEqual(por("a").anexos[0].nome, "4215.jpeg");
  assert.strictEqual(por("b").anexos[1].nome, "4215-2.pdf", "o segundo papel da mesma transação");
  assert.strictEqual(por("c").doc, "4216");
  assert.strictEqual(por("c").comprovante.nome, "4216.png");
  assert.strictEqual(por("d").doc, "4098", "quem já tem número fica com ele");
  assert.strictEqual(por("d").anexos[0].nome, "4098.pdf");
  assert.strictEqual(por("d").anexos[1].nome, "4098-2.jpg");
  assert.strictEqual(por("e").doc, undefined, "a pagar não ganha número");
  assert.strictEqual(por("f").doc, undefined, "fora da gravação de agora não mexe");
  assert.strictEqual(r.proximo, 4217);
});

teste("contrato aponta para o prestador do catálogo", () => {
  const ins = [{ codigo: "PRE-017", nome: "Gestão Obra", grupo: "Prestadores de serviços", tipo: "prestador" },
    { codigo: "PRE-008", nome: "Serralheiro", grupo: "Prestadores de serviços", tipo: "prestador" },
    { codigo: "PRE-001", nome: "Pedreiros Casa", grupo: "Prestadores de serviços", tipo: "prestador" }];
  const L = modulo.linhasDaBase([{ id: "o", contasPagar: [
    { id: "g", contratoId: "k1", servico: "Gerenciamento de Obra", descricao: "Parcela 1/12", valor: 10, vencimento: "2026-08-05", contaId: "taxa_admin_obra" },
    { id: "s", contratoId: "k2", servico: "Serralheria", descricao: "ACM — entrada", valor: 10, vencimento: "2026-08-05", contaId: "serralheiro" },
  ], contratos: [{ id: "k1" }, { id: "k2", tipoProfissional: "serralheiro" }] }], { insumos: ins });
  assert.strictEqual(L.find((l) => l.id === "g").insumoNome, "Gestão Obra");
  assert.strictEqual(L.find((l) => l.id === "s").insumoNome, "Serralheiro");
  assert.strictEqual(L.find((l) => l.id === "s").grupo, "Prestadores de serviços");
});

teste("completar a base: lista o que as regras preenchem e só isso", () => {
  const dados = {
    obras: [
      { id: "ob", nome: "Cobop", contasPagar: [
        { id: "p1", numeroDoc: "0185", pago: true, pagoEm: "2026-10-10", favorecido: "Padovan", descricao: "Parcela 3/12", comprovante: { url: "u1", nome: "image.png" } },
        { id: "p0", numeroDoc: "0183", pago: true, pagoEm: "2026-08-05", favorecido: "Padovan", descricao: "Parcela 1/12", comprovante: { url: "u0", nome: "x.png" } },
        { id: "a1", numeroDoc: "0174", cotacaoId: "q", descricao: "Aço — brocas", pago: false },
        { id: "u1", numeroDoc: "0179", descricao: "Perfuração", unidade: "unidades", pago: false },
      ] },
      { id: "m1", nome: "M1", contasPagar: [
        ...[3274, 3275, 3276].map((n) => ({ id: "v" + n, doc: String(n), pago: true, descricao: "x" })),
        { id: "t1", numeroDoc: "0051", pedidoId: "nota-1", pago: true, pagoEm: "2026-09-29", descricao: "PVC -  Esgoto – Tubo 40mm", anexos: [{ public_id: "k", nome: "nfe.pdf" }] },
        { id: "t2", numeroDoc: "0051", pedidoId: "nota-1", pago: true, pagoEm: "2026-09-29", descricao: "Lixa", anexos: [{ public_id: "k", nome: "nfe.pdf" }] },
      ] },
    ],
    lancamentos: [{ id: "L", tipo: "escritorio", documento: "8623", descricao: "Pedido 8623", origem: { obraId: "m1", tipo: "pedido", refId: "nota-1|material|2026-09-29" } }],
    materiais: [{ codigo: "HID-033", nome: "PVC - Esgoto - Tubo 40mm", unidade: "Unidades" }, { codigo: "PRE-001", nome: "Pedreiros Casa", aliases: ["X"] }],
  };
  const ajustes = { contas: [{ obraId: "ob", ref: "0174", cotacaoId: "q", etapa: "fundacao", grupoMaterial: "Aço" }],
    catalogo: [{ codigo: "PRE-001", de: "Pedreiros Casa", para: "Empreiteiro" }] };
  const r = modulo.completarBase(dados, { ajustes, quem: "Renato", agora: "2026-10-05T00:00:00Z", etapas: [{ id: "fundacao", nome: "Fundação" }] });
  const conta = (ob, id) => r.dados.obras.find((o) => o.id === ob).contasPagar.find((c) => c.id === id);
  assert.strictEqual(conta("ob", "p0").doc, "3277", "o pago mais antigo leva o primeiro número");
  assert.strictEqual(conta("ob", "p0").comprovante.nome, "3277.png");
  assert.strictEqual(conta("m1", "t1").doc, "3278");
  assert.strictEqual(conta("m1", "t2").doc, "3278", "a transação inteira com um número");
  assert.strictEqual(conta("m1", "t1").anexos[0].nome, "3278.pdf");
  assert.strictEqual(conta("ob", "p1").doc, "3279");
  assert.strictEqual(r.dados.lancamentos[0].documento, "3278", "o escritório leva o mesmo número");
  assert.strictEqual(conta("m1", "t1").insumoCodigo, "HID-033", "nome igual ao do catálogo");
  assert.strictEqual(conta("m1", "t2").insumoCodigo, undefined);
  assert.strictEqual(conta("ob", "u1").unidade, "Unidades");
  assert.strictEqual(conta("ob", "a1").etapa, "fundacao");
  assert.strictEqual(conta("ob", "a1").grupoMaterial, "Aço");
  assert.strictEqual(r.dados.materiais[1].nome, "Empreiteiro");
  assert.deepStrictEqual(r.dados.materiais[1].aliases, ["X", "Pedreiros Casa"]);
  assert.strictEqual(r.grupos.papel.length, 3);
  assert.strictEqual(r.grupos.escritorio.length, 1);
  assert.ok(conta("ob", "p0").registros.some((x) => x.ato === "editada" && /3277/.test(x.detalhe)));
  // rodar de novo sobre o resultado não acha mais nada
  const r2 = modulo.completarBase(r.dados, { ajustes, quem: "Renato" });
  assert.strictEqual(r2.total, 0);
});

teste("a tela da base mostra cada célula como o Excel", () => {
  const T = modulo.textoDaCelula;
  assert.strictEqual(T("0194", { tipo: "numeroTexto" }), "194");
  assert.strictEqual(T(10833.37, { tipo: "moeda" }), "R$ 10.833,37");
  assert.strictEqual(T("2027-07", { tipo: "mes" }), "jul-27");
  assert.strictEqual(T("2026-09-08", { tipo: "data" }), "8-set-26");
  assert.strictEqual(T(4, { tipo: "numero" }), "4,00");
  assert.strictEqual(T("", { tipo: "moeda" }), "");
  assert.strictEqual(modulo.alinhamentoDaCelula({ tipo: "moeda", alinhar: "" }), "right");
  assert.strictEqual(modulo.alinhamentoDaCelula({ tipo: "texto", alinhar: "center" }), "center");
});

teste("filtro pelo título da coluna, como no Excel", () => {
  const relat = { colunas: [{ titulo: "Ref", tipo: "numeroTexto" }, { titulo: "Fornecedor", tipo: "texto" }, { titulo: "Valor", tipo: "moeda" }],
    linhas: [["0194", "Padovan", 10833.37], ["0021", "OURIFER", 13.95], ["0180", "OURIFER", 485.4], ["0011", "", 70]] };
  const F = modulo.filtrarPorColunas;
  assert.deepStrictEqual(F(relat, {}, null), [0, 1, 2, 3]);
  assert.deepStrictEqual(F(relat, { Fornecedor: ["OURIFER"] }, null), [1, 2]);
  assert.deepStrictEqual(F(relat, { Fornecedor: [""] }, null), [3], "(Vazias)");
  assert.deepStrictEqual(F(relat, {}, { titulo: "Valor", dir: -1 }), [0, 2, 3, 1], "maior valor primeiro");
  assert.deepStrictEqual(F(relat, {}, { titulo: "Ref", dir: 1 }), [3, 1, 2, 0], "ref como número");
  assert.deepStrictEqual(F(relat, {}, { titulo: "Fornecedor", dir: 1 }), [1, 2, 0, 3], "vazias no fim");
  assert.deepStrictEqual(F(relat, { Fornecedor: ["OURIFER"] }, { titulo: "Valor", dir: 1 }), [1, 2]);
  const v = modulo.valoresDaColuna(relat, "Fornecedor", { Valor: ["R$ 13,95", "R$ 70,00"] });
  assert.deepStrictEqual(v.map((x) => [x.texto, x.n]), [["OURIFER", 1], ["", 1]], "só o que passa nos outros filtros");
  assert.deepStrictEqual(modulo.valoresDaColuna(relat, "Ref", {}).map((x) => x.texto), ["11", "21", "180", "194"]);
});

teste("base do escritório: uma linha por transação do extrato", () => {
  const obras = [
    { id: "cob", nome: "Reforma Loja Cobop", clientePagaDireto: true, contasPagar: [
      { id: "x1", numeroDoc: "0174", descricao: "Aço", valor: 3063.73, valorPago: 3063.73, pago: true, pagoEm: "2026-10-01" }] },
    { id: "m1", nome: "Módulo 1", contasPagar: [
      { id: "a", numeroDoc: "0173", pedidoId: "p", descricao: "Areia Fina", valor: 260, valorPago: 260, pago: true, pagoEm: "2026-09-29", quantidade: 2, unidade: "m3" },
      { id: "b", numeroDoc: "0173", pedidoId: "p", descricao: "Prego", valor: 44, valorPago: 44, pago: true, pagoEm: "2026-09-29" },
      { id: "c", numeroDoc: "0190", descricao: "Ainda a pagar", valor: 10, pago: false, vencimento: "2026-11-01" }] },
  ];
  const lancs = [
    { id: "L1", tipo: "escritorio", origem: { obraId: "m1", tipo: "pedido", refId: "p|material|2026-09-29" }, valor: 304, descricao: "Pedido 8623", competencia: "2026-09" },
    { id: "L2", tipo: "escritorio", contaId: "aluguel", unidadeId: "escritorio", descricao: "Aluguel sala", fornecedor: "Imobiliária", valor: 2500,
      lancadoEm: "2026-09-10", competencia: "2026-09", documento: "4199", cliente: "ESCRITÓRIO" },
  ];
  const L = modulo.linhasDoEscritorio(obras, lancs, {
    contaDoEscritorio: (id) => (id === "aluguel" ? { nome: "Aluguel", grupo: "despesas" } : null),
    grupoDoEscritorio: (id) => (id === "despesas" ? { titulo: "DESPESAS ESCRITÓRIO", sinal: -1 } : null) });
  assert.deepStrictEqual(L.map((l) => l.id).sort(), ["lanc:L1", "lanc:L2"], "Cobop e a conta a pagar não entram; a compra da obra é uma linha");
  const al = L.find((l) => l.id === "lanc:L2");
  assert.strictEqual(al.total, 2500, "sem valor negativo");
  assert.strictEqual(al.sinal, -1, "mas sabe que é saída");
  // o estorno vai no sentido contrário do grupo: receita devolvida é saída
  const est = modulo.linhasDoEscritorio([], [{ id: "E", tipo: "escritorio", contaId: "rec", valor: -10833.33, competencia: "2026-09", lancadoEm: "2026-09-28" }], {
    contaDoEscritorio: () => ({ nome: "Receita Gestão", grupo: "receitas" }),
    grupoDoEscritorio: () => ({ titulo: "RECEITAS ESCRITÓRIO", sinal: 1 }) })[0];
  assert.strictEqual(est.sinal, -1);
  assert.strictEqual(est.total, 10833.33);
  assert.strictEqual(al.insumoNome, "Aluguel");
  assert.strictEqual(al.conta, "Aluguel");
  assert.strictEqual(al.grupo, "Despesas escritório");
  assert.strictEqual(al.unidadeNegocio, "Escritório");
  assert.strictEqual(al.nota, "4199");
  assert.strictEqual(al.competencia, "2026-09");
  const p = L.find((l) => l.id === "lanc:L1");
  assert.strictEqual(p.valorNota, 304);
  assert.strictEqual(p.obra, "Módulo 1", "o nome da obra vem da origem");
  assert.strictEqual(al.emitirNota, undefined, "Emitir nota fiscal saiu da base");
  const t = modulo.tabelaDaBase(L, modulo.BASE_COLUNAS_ESCRITORIO);
  assert.deepStrictEqual(t[0], ["Ref", "Nome Cliente", "Unidade negócio", "Projeto / obra", "Fornecedor", "Descrição Lançamento",
    "Conta contábil", "Nota / Comprovante", "Valor total nota", "Período Contábil", "Data do lançamento", "Meio", "Afeta saldo"]);
  const pl = modulo.planilhaDaBase(t, modulo.BASE_RELATORIO_ESCRITORIO);
  assert.strictEqual(pl.colunas.length, 13);
  // afeta o saldo: a transferência entre contas e o que o escritório marca não
  const afeta = modulo.linhasDoEscritorio([], [
    { id: "A1", tipo: "escritorio", contaId: "x", valor: 10, lancadoEm: "2026-09-01", competencia: "2026-09" },
    { id: "A2", tipo: "escritorio", contaId: "tr", valor: 10, lancadoEm: "2026-09-01", competencia: "2026-09" },
    { id: "A3", tipo: "escritorio", contaId: "x", valor: 10, lancadoEm: "2026-09-01", competencia: "2026-09", _afetaSaldo: false },
  ], { contaDoEscritorio: (id) => (id === "tr" ? { id, nome: "Transferência entre contas", interna: true } : { id, nome: "Outra" }) });
  assert.deepStrictEqual(afeta.map((l) => l.lancId + ":" + l.afetaSaldo).sort(), ["A1:Sim", "A2:Não", "A3:Não"]);
  // o meio (Sicoob, Cora, o cartão) vem de quem chama, e entra na busca
  const comMeio = modulo.linhasDoEscritorio([], [{ id: "M1", tipo: "escritorio", contaId: "x", valor: 10, lancadoEm: "2026-09-01", competencia: "2026-09" }],
    { meioDoLancamento: () => "Cora" });
  assert.strictEqual(comMeio[0].meio, "Cora");
  assert.deepStrictEqual(modulo.filtrarBase(comMeio, { texto: "cora" }).map((l) => l.id), ["lanc:M1"]);
  // o estorno sai negativo SÓ no Excel: a tabela dinâmica por conta bate com o extrato
  const gest = modulo.linhasDoEscritorio([], [
    { id: "G1", tipo: "escritorio", contaId: "rec_gestao", valor: 5000, lancadoEm: "2026-09-05", competencia: "2026-09" },
    { id: "G2", tipo: "escritorio", contaId: "rec_gestao", valor: -1200, lancadoEm: "2026-09-20", competencia: "2026-09" },
  ], {});
  assert.ok(gest.every((l) => l.valorNota > 0), "na tela, sem sinal");
  const exp = modulo.tabelaDaBase(modulo.linhasParaExportar(gest), modulo.BASE_COLUNAS_ESCRITORIO);
  const iValor = exp[0].indexOf("Valor total nota");
  assert.deepStrictEqual(exp.slice(1).map((l) => l[iValor]).sort((a, b) => a - b), [-1200, 5000]);
  assert.strictEqual(exp.slice(1).reduce((t, l) => t + l[iValor], 0), 3800);
  assert.deepStrictEqual(modulo.filtrarBase(L, { texto: "aluguel" }).map((l) => l.id), ["lanc:L2"]);
});

teste("o desconto do pedido aparece para quem paga: tabela, desconto e total", () => {
  const ped = { id: "p1", desconto: 343.5, vencimento: "2026-11-02", itens: [
    { descricao: "Tábua", quantidade: 60, unitario: 38.9, bruto: 2334 },
    { descricao: "Sarrafo", quantidade: 50, unitario: 5.9, bruto: 295 },
    { descricao: "Arame", quantidade: 20, unitario: 14.8, bruto: 296 },
    { descricao: "Prego", quantidade: 10, unitario: 14.9, bruto: 149 },
    { descricao: "Disco", quantidade: 2, unitario: 2.5, bruto: 5 },
    { descricao: "Lâmina", quantidade: 3, unitario: 21.5, bruto: 64.5 }] };
  let n = 0;
  const contas = modulo.contasDoPedidoDaLoja({ obraId: "o1", cotacaoId: "l1" }, ped, () => "c" + (++n));
  const d = modulo.descontoDasContas(contas, []);
  assert.strictEqual(d.bruto, 3143.5);
  assert.strictEqual(d.total, 2800);
  assert.strictEqual(d.desconto, 343.5);
  assert.strictEqual(d.pct, 10.9);
  // pedido antigo, sem valorTabela nas contas: lê do pedido guardado na conta da loja
  const antigas = contas.map(({ valorTabela, ...c }) => ({ ...c, pedidoId: "p1" }));
  const d2 = modulo.descontoDasContas(antigas, [{ id: "l1", contaLoja: true, pedidos: [ped] }]);
  assert.strictEqual(d2.desconto, 343.5);
  assert.strictEqual(modulo.descontoDasContas(antigas, []), null, "sem pedido e sem tabela, nada a dizer");
  const semDesc = modulo.contasDoPedidoDaLoja({ obraId: "o1" }, { ...ped, desconto: 0 }, () => "x" + (++n));
  assert.strictEqual(modulo.descontoDasContas(semDesc, []), null);
});

teste("folha da loja: um pagamento por linha, com comprovante e nota fiscal", () => {
  const pix = { url: "http://x/pix", public_id: "pix", nome: "4225.png", formato: "png", resourceType: "image" };
  const nf = { url: "http://x/nf", public_id: "nf", nome: "4225-2.pdf", formato: "pdf", resourceType: "raw", tipo: "nota" };
  const ped = { url: "http://x/ped", public_id: "ped", nome: "pedido.png", tipo: "pedido" };
  // a nota entrou depois pelo "+ papel": o comprovante da baixa foi para a lista de anexos
  const itens = [1, 2, 3, 4, 5, 6].map((n) => ({ id: "i" + n, pedidoId: "p1", numeroLoja: "24787-120", numeroDoc: "0201",
    descricao: "Item " + n, valor: 100, valorPago: 100, pago: true, pagoEm: "2026-11-02", anexos: [pix, nf, ped] }));
  const f = modulo.folhaDeComprovantes(itens, "Ourifer");
  assert.strictEqual(f.linhas.length, 1, "seis itens pagos juntos são um pagamento");
  const l = f.linhas[0];
  assert.strictEqual(l.titulo, "Pedido 24787-120 · 6 itens");
  assert.strictEqual(l.valor, 600);
  assert.strictEqual(l.comprovante.public_id, "pix", "o comprovante continua valendo depois que a nota entra");
  assert.strictEqual(f.semComprovante, 0);
  assert.deepStrictEqual(l.papeis.map((a) => a.rotulo), ["Comprovante", "Nota fiscal"], "o papel do pedido não vai para a loja");
  assert.strictEqual(f.notas, 1);
  const arq = modulo.arquivosDaFolha(f);
  assert.deepStrictEqual(arq.map((a) => a.nome), ["4225.png", "4225-2.pdf"]);
});

teste("arquivos da folha: nome repetido não sobrescreve outro no zip", () => {
  const a = { url: "u1", public_id: "a", nome: "comprovante.png" };
  const b = { url: "u2", public_id: "b", nome: "comprovante.png" };
  const f = modulo.folhaDeComprovantes([
    { id: "1", pago: true, valor: 10, pagoEm: "2026-01-01", comprovante: a },
    { id: "2", pago: true, valor: 20, pagoEm: "2026-01-02", comprovante: b }], "Loja");
  assert.deepStrictEqual(modulo.arquivosDaFolha(f).map((x) => x.nome), ["comprovante.png", "comprovante (2).png"]);
});

teste("exportar: quem exporta escolhe comprovante, nota fiscal e boleto", () => {
  const pix = { url: "u-pix", public_id: "pix", nome: "4230.png" };
  const nf = { url: "u-nf", public_id: "nf", nome: "4230-2.pdf", formato: "pdf", tipo: "nota" };
  const bol = { url: "u-bol", public_id: "bol", nome: "4230-3.pdf", formato: "pdf", tipo: "boleto" };
  const f = modulo.folhaDeComprovantes([{ id: "1", pago: true, valor: 50, pagoEm: "2026-11-01", anexos: [pix, nf, bol] }], "Loja");
  assert.deepStrictEqual(f.linhas[0].papeis.map((a) => a.tipoDoPapel), ["comprovante", "nota", "boleto"]);
  assert.strictEqual(f.boletos, 1);
  const padrao = Object.fromEntries(modulo.PAPEIS_DA_FOLHA.map((t) => [t.id, t.padrao]));
  assert.deepStrictEqual(modulo.arquivosDaFolha(f, padrao).map((a) => a.nome), ["4230.png", "4230-2.pdf"], "boleto vai desmarcado");
  assert.deepStrictEqual(modulo.arquivosDaFolha(f, { comprovante: false, nota: true, boleto: true }).map((a) => a.nome), ["4230-2.pdf", "4230-3.pdf"]);
  assert.strictEqual(modulo.arquivosDaFolha(f).length, 3, "sem escolha, vai tudo");
});

teste("entrega conferida: a foto assinada acende o entregue e não vira comprovante", () => {
  const foto = { url: "u-ent", public_id: "ent", nome: "4231-2.jpg", tipo: "entrega" };
  const pix = { url: "u-pix", public_id: "pix", nome: "4231.png" };
  const contas = [{ id: "1", pedidoId: "p", pago: true, valor: 10, pagoEm: "2026-11-01", anexos: [pix, foto] },
    { id: "2", pedidoId: "p", pago: true, valor: 20, pagoEm: "2026-11-01", anexos: [pix, foto] }];
  assert.strictEqual(modulo.entregaConferida(contas).public_id, "ent");
  assert.strictEqual(modulo.entregaConferida([{ id: "3", anexos: [pix] }]), null, "sem foto, sem entregue");
  const f = modulo.folhaDeComprovantes(contas, "Loja");
  assert.strictEqual(f.linhas[0].comprovantes.length, 1, "a foto da entrega não conta como comprovante");
  assert.strictEqual(f.entregas, 1);
  const padrao = Object.fromEntries(modulo.PAPEIS_DA_FOLHA.map((t) => [t.id, t.padrao]));
  assert.deepStrictEqual(modulo.arquivosDaFolha(f, padrao).map((a) => a.nome), ["4231.png"], "entrega vai desmarcada");
  assert.deepStrictEqual(modulo.arquivosDaFolha(f, { ...padrao, entrega: true }).map((a) => a.nome), ["4231.png", "4231-2.jpg"]);
});

teste("base: pedido antigo da conta da loja não pega a data do último pedido lançado", () => {
  const loja = { id: "l1", contaLoja: true, titulo: "OURIFER", lancadoEm: "2026-10-05T21:14:28.573Z",
    pedidos: [{ id: "p1", numeroLoja: "136560-109", data: "2026-09-28", lancadoEm: "2026-10-01T18:49:39.080Z" },
      { id: "p2", numeroLoja: "24787-120", data: "2026-10-05", lancadoEm: "2026-10-05T21:14:28.573Z" }] };
  const obra = { id: "o1", nome: "Cobop", cotacoes: [loja], contasPagar: [
    { id: "a", cotacaoId: "l1", pedidoId: "p1", numeroLoja: "136560-109", descricao: "Cimento", valor: 100, vencimento: "2026-10-28" },
    { id: "b", cotacaoId: "l1", pedidoId: "p2", numeroLoja: "24787-120", descricao: "Tábua", valor: 200, vencimento: "2026-11-02" }] };
  const linhas = modulo.linhasDaBase([obra], {});
  const datas = Object.fromEntries(linhas.map((l) => [l.descricaoLanc, l.dataLanc]));
  assert.strictEqual(datas["Pedido 136560-109"], "2026-10-01");
  assert.strictEqual(datas["Pedido 24787-120"], "2026-10-05");
});

teste("base do escritório: data do lançamento é o dia em que entrou no sistema", () => {
  const ls = [
    { id: "ponte:x", tipo: "escritorio", lancadoEm: "2026-09-24", criadoEm: "2026-10-06T18:26:09.587Z", competencia: "2026-09", valor: 59.96, descricao: "Vassoura" },
    { id: "imp_muk7wqx3_4725", tipo: "escritorio", lancadoEm: "2026-09-23", competencia: "2026-09", valor: 529, descricao: "Impermeabilizantes", importado: true },
    { id: "imp_1", tipo: "escritorio", lancadoEm: "2026-09-24", competencia: "2026-09", valor: 232.86, descricao: "Conta de luz", importado: true },
  ];
  const L = modulo.linhasDoEscritorio([], ls, {});
  const d = Object.fromEntries(L.map((l) => [l.descricaoLanc, [l.dataLanc, l.competencia, l.pagoEm]]));
  assert.deepStrictEqual(d["Vassoura"], ["2026-10-06", "2026-09", "2026-09-24"], "entrou em 06/10; o movimento continua em setembro");
  assert.deepStrictEqual(d["Impermeabilizantes"], ["2026-09-27", "2026-09", "2026-09-23"],
    "importado em 27/09 (o instante está no id): é o dia em que entrou no VICKE, igual à conta irmã na base da obra");
  assert.deepStrictEqual(d["Conta de luz"], ["2026-09-24", "2026-09", "2026-09-24"], "sem carimbo nenhum (nem no id): o dia do movimento");
});

teste("planilha da obra: o item do catálogo volta pela coluna “Itens da nota fiscal”", () => {
  const tabela = [
    ["#", "Cod. Cliente", "Nome Cliente", "Unidade negócio", "Projeto / obra", "Fornecedor", "Descrição Lançamento", "Conta contábil",
      "Nota / Comprovante", "Emitir nota fiscal", "Valor total nota", "Período Contábil", "Data do lançamento", "CC do escritório",
      "Itens da nota fiscal", "Valor", "Quantidade", "Unidade", "Etapa", "Grupo Materiais"],
    ["6299", "202229", "Jacarezinho", "Gestão de obras", "Módulo 1", "Ourimadeiras", "Impermeabilizantes", "Material ", "4182", "Não", "529",
      "23/09/2026", "23/09/2026", "Sim", "Impermeabilizantes - Vedatop 18KG", "529", "10", "Unidades", "Bruto - Impermeabilização", "Impermeabilizantes"],
    ["6300", "", "", "", "", "Posto", "Pedágio", "Outros", "4189", "", "12,8", "", "", "", "Outros", "12,8", "", "", "", ""],
  ];
  const L = modulo.linhasDaPlanilhaDaObra(tabela);
  assert.deepStrictEqual(L[0], { nota: "4182", item: "Impermeabilizantes - Vedatop 18KG", valor: 529, quantidade: 10, unidade: "Unidades", grupo: "Impermeabilizantes" });
  const dados = {
    obras: [{ id: "xflr1rp", nome: "Jacarezinho Módulo 1", contasPagar: [
      { id: "e8g2scs", doc: "4182", numeroDoc: "0136", valor: 529, descricao: "Impermeabilizantes", pago: true, pagoEm: "2026-09-23", importadoEm: "2026-09-27", grupoMaterial: "Impermeabilizantes" },
      { id: "p1", doc: "4189", numeroDoc: "0140", valor: 12.8, descricao: "Pedágio", pago: true, pagoEm: "2026-09-24" },
    ] }, { id: "outra", nome: "Outra", contasPagar: [{ id: "z", doc: "4182", valor: 529, descricao: "Impermeabilizantes", pago: true }] }],
    lancamentos: [],
    materiais: [{ codigo: "IMP-004", nome: "Impermeabilizantes - Vedatop 18KG", grupo: "Impermeabilizantes", unidade: "Unidades" },
                { codigo: "OUT-001", nome: "Pedágio rodoviário", grupo: "Outros" }],
  };
  const r = modulo.completarBase(dados, { planilha: L, obraId: "xflr1rp", quem: "Renato", agora: "2026-10-06T21:00:00Z" });
  const c = r.dados.obras[0].contasPagar[0];
  assert.strictEqual(c.insumoCodigo, "IMP-004");
  assert.strictEqual(r.grupos.planilha.length, 1);
  assert.ok(!r.dados.obras[0].contasPagar[1].insumoCodigo, "“Outros” não é item do catálogo");
  assert.ok(!r.dados.obras[1].contasPagar[0].insumoCodigo, "aberto da obra, não mexe nas outras");
  assert.strictEqual(r.dados.obras[1], dados.obras[1]);
});

teste("planilha da obra: o item que falta no catálogo é cadastrado (código do grupo) e a conta já sai ligada", () => {
  const L = [{ nota: "4181", item: "PVC - Alimentação Água Fria - Tê 40mm", valor: 37.47, quantidade: 3, unidade: "Unidades", grupo: "Tubulação PVC" },
             { nota: "4155", item: "Impermeabilizantes - Veda Concreto 18L", valor: 428, quantidade: 1, unidade: "Unidades", grupo: "Impermeabilizantes" },
             { nota: "4183", item: "Impermeabilizantes - Veda Concreto 18L", valor: 428, quantidade: 1, unidade: "Unidades", grupo: "Impermeabilizantes" },
             { nota: "4181", item: "PVC -  Alimentação - Engate Flexível 40cm", valor: 369.36, quantidade: 9, unidade: "Unidades", grupo: "Tubulação PVC" }];
  const dados = { lancamentos: [], obras: [{ id: "o", nome: "Obra", contasPagar: [
      { id: "a", doc: "4181", valor: 37.47, descricao: "PVC - Alimentação Água Fria - Tê 40mm", etapa: "hidraulica", contaId: "material", grupoMaterial: "Tubulação PVC" },
      { id: "b", doc: "4155", valor: 428, descricao: "Impermeabilizantes - Veda Concreto 18L", etapa: "imp_baldrame", contaId: "material" },
      { id: "c", doc: "4183", valor: 428, descricao: "Veda Concreto", etapa: "imp_baldrame", contaId: "material" },
      { id: "d", doc: "4181", valor: 369.36, descricao: "PVC -  Alimentação - Engate Flexível 40cm", etapa: "hidraulica", contaId: "material" }] }],
    materiais: [{ codigo: "HID-089", nome: "PVC - Alimentação Água Fria - Tê 32mm", grupo: "Hidráulica" },
                { codigo: "HID-237", nome: "PVC -  Alimentação - Engate 40cm", grupo: "Hidráulica", aliases: ["PVC -  Alimentação - Engate 40cm"] },
                { codigo: "IMP-012", nome: "Impermeabilizantes - Vedalit 900ml", grupo: "Impermeabilizantes" }] };
  const r = modulo.completarBase(dados, { planilha: L, obraId: "o", agora: "2026-10-06T22:00:00Z" });
  const novos = r.dados.materiais.filter((m) => !dados.materiais.some((x) => x.codigo === m.codigo));
  assert.deepStrictEqual(novos.map((m) => [m.codigo, m.nome, m.grupo, m.etapaPadrao]).sort(),
    [["HID-238", "PVC - Alimentação Água Fria - Tê 40mm", "Hidráulica", "hidraulica"],
     ["IMP-013", "Impermeabilizantes - Veda Concreto 18L", "Impermeabilizantes", "imp_baldrame"]]);
  assert.ok(r.dados.materials === undefined);
  assert.ok(r.dados.materiais.find((m) => m.codigo === "HID-237").aliases.indexOf("PVC -  Alimentação - Engate Flexível 40cm") >= 0, "o Engate Flexível vira apelido do HID-237");
  assert.deepStrictEqual(r.dados.obras[0].contasPagar.map((c) => c.insumoCodigo), ["HID-238", "IMP-013", "IMP-013", "HID-237"]);
  assert.strictEqual(r.grupos.novos.length, 3);
  const sem = modulo.completarBase(dados, { planilha: L, obraId: "o", grupos: ["planilha"] });
  assert.strictEqual(sem.dados.materiais.length, 3, "desmarcado, o catálogo não muda");
  assert.ok(!sem.dados.obras[0].contasPagar[0].insumoCodigo);
});

teste("planilha da obra: sem o valor igual não liga; “Outros” vai à parte; grupo desmarcado não grava", () => {
  const L = [{ nota: "4216", item: "Ferramentas - Vassoura c/ cabo", valor: 59.96, quantidade: 1, unidade: "Unidades" },
             { nota: "4189", item: "Outros", valor: 12.8, quantidade: 0, unidade: "" }];
  const dados = { lancamentos: [], obras: [{ id: "o", nome: "Obra", contasPagar: [
      { id: "aj", doc: "4216", valor: 0.01, descricao: "ajuste planilha", pago: true },
      { id: "pd", doc: "4189", valor: 12.8, descricao: "Pedágio", pago: true },
      { id: "sp", valor: 5, descricao: "sem papel", pago: true, pagoEm: "2026-09-01" }] }],
    materiais: [{ codigo: "FER-041", nome: "Ferramentas - Vassoura c/ cabo", grupo: "Ferramentas" }, { codigo: "OUT-004", nome: "Outros", grupo: "Outros" }] };
  const r = modulo.completarBase(dados, { planilha: L });
  assert.ok(!r.dados.obras[0].contasPagar[0].insumoCodigo, "mesmo número, valor diferente: não é o mesmo item");
  assert.strictEqual(r.grupos.outros.length, 1);
  assert.strictEqual(r.grupos.planilha.length, 0);
  const s = modulo.completarBase(dados, { planilha: L, grupos: ["planilha"] });
  assert.ok(!s.dados.obras[0].contasPagar[1].insumoCodigo, "“Outros” desmarcado não grava");
  assert.ok(!s.dados.obras[0].contasPagar[2].doc, "número do papel desmarcado não grava");
  assert.strictEqual(s.total, 0);
});


teste("o papel do pedido final vai junto para cada conta do pedido", () => {
  let n = 0;
  const ped = { ...pedidoOurifer(), anexo: { url: "https://x/p.pdf", public_id: "papelPed", nome: "cobop.pdf" } };
  const contas = modulo.contasDoPedidoDaLoja({ obraId: "ob1", cotacaoId: "cot1", contaId: "material" }, ped, () => "c" + (++n));
  assert.ok(contas.every((c) => c.anexos && c.anexos.length === 1 && c.anexos[0].public_id === "papelPed" && c.anexos[0].tipo === "pedido"));
  const sem = modulo.contasDoPedidoDaLoja({ obraId: "ob1" }, pedidoOurifer(), () => "d" + (++n));
  assert.ok(sem.every((c) => !c.anexos), "pedido sem papel não inventa anexo");
});


// ── Conta → etapa/grupo: tudo ligado, em todas as portas ───────
teste("mao de obra traz etapa e grupo Prestadores; material nao", () => {
  // sem etapa escolhida, todo oficio vai para a etapa de Prestadores de servicos (nov/26)
  assert.deepStrictEqual(modulo.padraoDaContaObra("empreiteiro"), { etapa: "prestadores", grupoMaterial: "Prestadores de serviços" });
  assert.deepStrictEqual(modulo.padraoDaContaObra("pintor"), { etapa: "prestadores", grupoMaterial: "Prestadores de serviços" });
  assert.deepStrictEqual(modulo.padraoDaContaObra("pedreiros"), { etapa: "prestadores", grupoMaterial: "Prestadores de serviços" });
  assert.deepStrictEqual(modulo.padraoDaContaObra("material"), { etapa: "", grupoMaterial: "" });
  assert.deepStrictEqual(modulo.padraoDaContaObra("taxa_admin_obra"), { etapa: "", grupoMaterial: "" });
});

teste("comPadraoDaConta so preenche o que esta em branco", () => {
  const a = modulo.comPadraoDaConta({ contaId: "pedreiros", etapa: "", grupoMaterial: "" });
  assert.strictEqual(a.etapa, "prestadores");
  assert.strictEqual(a.grupoMaterial, "Prestadores de serviços");
  const b = modulo.comPadraoDaConta({ contaId: "pedreiros", etapa: "fundacao", grupoMaterial: "" });
  assert.strictEqual(b.etapa, "fundacao", "etapa escolhida fica");
  assert.strictEqual(b.grupoMaterial, "", "grupo so entra junto com a etapa padrao");
  const c = { contaId: "material", etapa: "" };
  assert.strictEqual(modulo.comPadraoDaConta(c), c);
});

teste("trocar a conta troca o padrao, mas nao o que foi escolhido a mao", () => {
  const emp = modulo.trocarContaComPadrao({ contaId: "material", etapa: "", grupoMaterial: "" }, "empreiteiro");
  assert.strictEqual(emp.etapa, "prestadores");
  assert.strictEqual(modulo.trocarContaComPadrao(emp, "pintor").etapa, "prestadores");
  // a etapa do oficio posta pelo padrao antigo tambem sai ao trocar a conta
  const antigo = { contaId: "empreiteiro", etapa: "prest_empreiteiro", grupoMaterial: "Prestadores de serviços" };
  assert.strictEqual(modulo.trocarContaComPadrao(antigo, "material").etapa, "");
  assert.strictEqual(modulo.trocarContaComPadrao(antigo, "pintor").etapa, "prestadores");
  assert.strictEqual(emp.grupoMaterial, "Prestadores de serviços");
  const volta = modulo.trocarContaComPadrao(emp, "material");
  assert.strictEqual(volta.etapa, "");
  assert.strictEqual(volta.grupoMaterial, "");
  const mao = modulo.trocarContaComPadrao({ contaId: "material", etapa: "alvenaria", grupoMaterial: "Blocos" }, "pedreiros");
  assert.strictEqual(mao.etapa, "alvenaria");
  assert.strictEqual(mao.grupoMaterial, "Blocos");
});

teste("parcelas do contrato do empreiteiro nascem em Prestadores de servicos", () => {
  const ct = { id: "k9", obraId: "o1", nomeContratado: "ADRIANO", tipoProfissional: "empreiteiro",
    valor: 10000, modalidade: "parcelado", parcelas: 2, periodicidade: "mensal", dataInicio: "2026-10-05" };
  const cs = modulo.contasDoContrato(ct);
  assert.ok(cs.length >= 2);
  for (const c of cs) {
    assert.strictEqual(c.etapa, "prestadores");
    assert.strictEqual(c.grupoMaterial, "Prestadores de serviços");
  }
  // contrato de uma etapa so continua na etapa dele
  const so = modulo.contasDoContrato({ ...ct, etapa: "esquadrias" });
  assert.strictEqual(so[0].etapa, "esquadrias");
  // parcela ja paga, gravada sem etapa, ganha a etapa na ressincronia (so preenche)
  const paga = { ...cs[0], etapa: "", grupoMaterial: "", pago: true, pagoEm: "2026-10-05", valorPago: 5000 };
  const depois = modulo.sincronizarContasDoContrato([paga, ...cs.slice(1)], ct);
  const p1 = depois.find(c => c.id === paga.id);
  assert.strictEqual(p1.pago, true);
  assert.strictEqual(p1.etapa, "prestadores");
});

teste("pedido, compra, entregas e entrada ligam a mao de obra", () => {
  const ped = modulo.contasDoPedidoDaLoja({ obraId: "o1", contaId: "eletricista" },
    { id: "p1", vencimento: "2026-10-10", itens: [{ descricao: "Instalação", quantidade: 1, unitario: 500, bruto: 500 }] });
  assert.strictEqual(ped[0].etapa, "prestadores");
  const cot = modulo.contasDaCotacao({ obraId: "o1", contaId: "pintor", valor: 900, descricao: "Pintura", primeiroVencimento: "2026-10-10" });
  assert.ok(cot.length >= 1);
  assert.ok(cot.every(c => c.etapa === "prestadores" && c.grupoMaterial === "Prestadores de serviços"));
  const ent = modulo.contasDaEntrada({ situacao: "apagar", prestadorId: "f1", favorecido: "ADRIANO",
    apagar: { vencimento: "2026-10-28", parcelas: 1 },
    itens: [{ descricao: "Empreiteiro", contaId: "empreiteiro", total: 400 }] }, { obraId: "o1" });
  assert.strictEqual(ent[0].etapa, "prestadores");
  assert.strictEqual(ent[0].grupoMaterial, "Prestadores de serviços");
  const mat = modulo.contasDaEntrada({ situacao: "apagar", prestadorId: "f1", apagar: { vencimento: "2026-10-28" },
    itens: [{ descricao: "Cimento", contaId: "material", total: 40, etapa: "alvenaria" }] }, { obraId: "o1" });
  assert.strictEqual(mat[0].etapa, "alvenaria");
});

teste("orçado por etapa: a etapa do catálogo manda sobre a da fórmula", () => {
  const orcamento = { itens: [
    { etapa: "Louças e metais", subEtapa: "Estimativa por ambientes", item: "Metal - Hidráulica - Base Registro Gaveta 3/4", insumoCodigo: "LOU-047", total: 300 },
    { etapa: "Hidráulica (água fria e quente)", subEtapa: "Estimativa por ambientes", item: "PVC Tubo 25mm", total: 100 },
    { etapa: "Louças e metais", subEtapa: "Estimativa por ambientes", item: "Louças - Sanitário padrão Alto", total: 900 },
  ] };
  const cat = [{ codigo: "LOU-047", nome: "Metal - Hidráulica - Base Registro Gaveta 3/4", etapaPadrao: "hidraulica", grupo: "Louças e metais" }];
  const pl = modulo.plPorEtapa([], [{ id: "c", pago: true, valor: 319, valorPago: 319, contaId: "material", etapa: "hidraulica" }], { orcamento, insumos: cat });
  const hid = pl.linhas.find((l) => l.etapaId === "hidraulica");
  assert.strictEqual(hid.orcado, 400, "registro (pelo catálogo) + tubo");
  assert.strictEqual(hid.realizado, 319);
  assert.strictEqual(pl.linhas.find((l) => l.etapaId === "loucas_metais").orcado, 900);
});


// ── catálogo como fonte: pavimento, conta padrão, orçado × realizado item a item ──
const CAT_PAV = [
  { codigo: "TIJ-001", nome: "Cerâmicas - Tijolo - Bloco 6 Furos", unidade: "Unidades", grupo: "Tijolos e canaletas", etapaPadrao: "supra_paredes", contaPadrao: "material" },
  { codigo: "LAJ-004", nome: "Laje Pré Moldada Treliça Piso", unidade: "m2", grupo: "Lajes", etapaPadrao: "laje", contaPadrao: "material" },
  { codigo: "LOU-047", nome: "Metal - Hidráulica - Base Registro Gaveta 3/4", unidade: "Unidades", grupo: "Louças e metais", etapaPadrao: "metais", contaPadrao: "material" },
  { codigo: "CIM-001", nome: "Sacos de cimento 50kg", unidade: "Unidades", grupo: "Cimento", etapaPadrao: "", contaPadrao: "material" },
  { codigo: "EQP-004", nome: "Boiler Pressurizado 500L", unidade: "Unidades", grupo: "Equipamentos e sistemas", etapaPadrao: "aquecimento", contaPadrao: "equipamentos" },
  { codigo: "PRE-001", nome: "Empreiteiro", unidade: "m2", grupo: "Prestadores de serviços", etapaPadrao: "prest_empreiteiro", contaPadrao: "empreiteiro", tipo: "prestador" },
  { codigo: "PRE-010", nome: "Pedreiros Muro Divisa", unidade: "m2", grupo: "Prestadores de serviços", etapaPadrao: "prest_empreiteiro", contaPadrao: "empreiteiro", tipo: "prestador" },
];

teste("taxonomia: Térreo/Pav 1/Pav 2, etapas novas e a família por pavimento no catálogo", () => {
  const ids = modulo.ETAPAS_OBRA.map((e) => e.id);
  for (const id of ["supra_paredes_3", "laje_3", "metais", "cercas", "equipamentos_sistemas", "deposito_reembolsos", "prest_empreiteiro"])
    assert.ok(ids.includes(id), id);
  assert.strictEqual(modulo.nomeDaEtapaObra("supra_paredes_1"), "Supraestrutura e paredes Térreo");
  assert.strictEqual(modulo.nomeDaEtapaObra("laje_2"), "Laje Pav 1");
  assert.strictEqual(modulo.nomeDaEtapaObra("supra_paredes"), "Supraestrutura e paredes (por pavimento)");
  assert.strictEqual(modulo.macroDaEtapaObra("ferramentas"), "Ferramentas");
  assert.strictEqual(modulo.macroDaEtapaObra("demolicoes"), "Demolições e entulhos");
  assert.strictEqual(modulo.macroDaEtapaObra("bancadas"), "Granito");
  const cat = modulo.etapasDoCatalogo().map((e) => e.id);
  assert.ok(cat.indexOf("supra_paredes") === cat.indexOf("supra_paredes_1") - 1, "família logo antes do térreo");
  assert.ok(modulo.PLANO_CONTAS.some((c) => c.id === "equipamentos" && c.grupo === "materiais"));
});

teste("orçamento: tijolo por pavimento segue o pavimento da fórmula; fora da família, a fórmula", () => {
  const e = (etapa, subEtapa, codigo) => modulo.etapaDaLinhaDoOrcamento({ etapa, subEtapa, insumoCodigo: codigo }, CAT_PAV);
  assert.strictEqual(e("Supra estrutura e paredes", "Paredes Pav. Térreo", "TIJ-001"), "supra_paredes_1");
  assert.strictEqual(e("Supra estrutura e paredes", "Paredes Pav 1", "TIJ-001"), "supra_paredes_2");
  assert.strictEqual(e("Supra estrutura e paredes", "Paredes Pav 2", "TIJ-001"), "supra_paredes_3");
  assert.strictEqual(e("Viga Respaldo e Laje", "Laje Pav 1", "LAJ-004"), "laje_2");
  assert.strictEqual(e("Piscina", "Paredes", "TIJ-001"), "piscina_supra", "o tijolo da piscina fica na piscina");
  assert.strictEqual(e("Louças e metais", "Estimativa por ambientes", "LOU-047"), "metais", "etapa fixa do catálogo manda");
  assert.strictEqual(e("Fundação", "Brocas", "CIM-001"), "fundacao", "sem etapa: a da fórmula");
});

teste("lançamento: escolher o item fixa conta, etapa e grupo; por pavimento pede o pavimento", () => {
  const boiler = modulo.lancamentoComInsumo({ contaId: "material", etapa: "fundacao" }, CAT_PAV[4]);
  assert.strictEqual(boiler.contaId, "equipamentos");
  assert.strictEqual(boiler.etapa, "aquecimento");
  assert.strictEqual(boiler.grupoMaterial, "Equipamentos e sistemas");
  const tij = modulo.lancamentoComInsumo({ contaId: "", etapa: "fundacao" }, CAT_PAV[0]);
  assert.strictEqual(tij.etapa, "", "etapa de outra família sai: falta o pavimento");
  assert.ok(modulo.faltaPavimento(CAT_PAV[0], tij.etapa));
  const tij2 = modulo.lancamentoComInsumo({ etapa: "supra_paredes_2" }, CAT_PAV[0]);
  assert.strictEqual(tij2.etapa, "supra_paredes_2", "pavimento já escolhido fica");
  assert.ok(!modulo.faltaPavimento(CAT_PAV[0], "supra_paredes_2"));
  const cim = modulo.lancamentoComInsumo({ etapa: "laje_1" }, CAT_PAV[3]);
  assert.strictEqual(cim.etapa, "laje_1", "insumo sem etapa: fica a de quem lança");
  const ops = modulo.opcoesDeEtapaDoLancamento(CAT_PAV[0], "— etapa —");
  assert.deepStrictEqual(ops.slice(1, 4).map((o) => o.valor), ["supra_paredes_1", "supra_paredes_2", "supra_paredes_3"]);
  assert.strictEqual(ops[1].rotulo, "Térreo — Supraestrutura e paredes");
  assert.strictEqual(ops[1].grupo, "Escolha o pavimento");
  // a família nunca vira etapa gravada
  assert.strictEqual(modulo.comPadraoDoInsumo({ insumoCodigo: "TIJ-001", etapa: "" }, CAT_PAV).etapa, "");
  assert.strictEqual(modulo.comPadraoDoInsumo({ insumoCodigo: "EQP-004", etapa: "", contaId: "" }, CAT_PAV).contaId, "equipamentos");
  assert.strictEqual(modulo.etapaFixaDoInsumo(CAT_PAV[1]), "");
});

teste("orçado × realizado item a item: pavimento, conversão e mão de obra pela conta", () => {
  const obra = {
    orcamento: { itens: [
      { etapa: "Supra estrutura e paredes", subEtapa: "Paredes Pav. Térreo", item: "Tijolo", insumoCodigo: "TIJ-001", qtd: 3000, preco: 0.85, total: 2550, unidade: "Unidades" },
      { etapa: "Supra estrutura e paredes", subEtapa: "Paredes Pav 1", item: "Tijolo", insumoCodigo: "TIJ-001", qtd: 2000, preco: 0.85, total: 1700, unidade: "Unidades" },
      { etapa: "Prestadores de serviços", subEtapa: "Prestadores de serviços", item: "Empreiteiro", qtd: 100, preco: 1000, total: 100000 },
      { etapa: "Prestadores de serviços", subEtapa: "Prestadores de serviços", item: "Pedreiros Muro Divisa", qtd: 100, preco: 59, total: 5900 },
    ] },
    contasPagar: [
      { id: "a", pago: true, valorPago: 2700, contaId: "material", insumoCodigo: "TIJ-001", etapa: "supra_paredes_1", quantidade: 3100, unidade: "Unidades" },
      { id: "b", pago: false, valor: 900, contaId: "material", insumoCodigo: "TIJ-001", etapa: "supra_paredes_2", quantidade: 1000, unidade: "Unidades" },
      { id: "c", pago: true, valorPago: 40000, contaId: "empreiteiro", etapa: "prestadores" },
      { id: "d", pago: true, valorPago: 350, contaId: "frete", etapa: "supra_paredes_1" },
      { id: "e", pago: true, valorPago: 5000, contaId: "deposito_proprio" },
    ],
  };
  const r = modulo.orcadoXRealizadoPorItem(obra, CAT_PAV);
  const supra = r.macros.find((m) => m.macro === "Supraestrutura e paredes");
  assert.ok(supra, JSON.stringify(r.macros.map((m) => m.macro)));
  const ter = supra.etapas.find((e) => e.etapaId === "supra_paredes_1");
  const pav1 = supra.etapas.find((e) => e.etapaId === "supra_paredes_2");
  const tijT = ter.itens.find((i) => i.insumoCodigo === "TIJ-001");
  assert.strictEqual(tijT.orcado, 2550); assert.strictEqual(tijT.realizado, 2700);
  assert.strictEqual(tijT.qtdOrcada, 3000); assert.strictEqual(tijT.qtdRealizada, 3100); assert.strictEqual(tijT.saldo, -150);
  assert.ok(ter.itens.some((i) => /Frete \(sem item\)/.test(i.nome) && i.realizado === 350), "conta sem item aparece");
  const tijP = pav1.itens.find((i) => i.insumoCodigo === "TIJ-001");
  // comprado e ainda a pagar: já no realizado, marcado como a vencer
  assert.strictEqual(tijP.realizado, 900); assert.strictEqual(tijP.aPagar, 0); assert.strictEqual(tijP.aVencer, 900);
  const prest = r.macros.find((m) => m.macro === "Prestadores de serviços");
  const emp = prest.etapas.flatMap((e) => e.itens).find((i) => i.contaId === "empreiteiro");
  assert.strictEqual(emp.orcado, 105900, "as linhas de pedreiro e o empreiteiro somam na conta");
  assert.strictEqual(emp.realizado, 40000, "pago na etapa genérica casa assim mesmo");
  assert.strictEqual(emp.etapaId, "prest_empreiteiro");
  assert.strictEqual(r.totais.realizado, 43950, "receita fora do custo");
  const junto = modulo.orcadoXRealizadoPorItem(obra, CAT_PAV, { porEtapa: false });
  const tij = junto.itens.find((i) => i.insumoCodigo === "TIJ-001");
  assert.strictEqual(tij.orcado, 4250);
});


// ── Correções da revisão (área obra) ─────────────────────────────
teste("equipamento paga por medição quinzenal, mesmo com modalidade antiga gravada", () => {
  const e = { ...modulo.contratoVazio(null, "c1", "o1", "terraplanagem"), prazoQtd: 30, prazoUnidade: "dias", dataInicio: "2026-11-02",
    itens: [{ descricao: "Escavadeira", unidade: "hora", valorUnitario: 250, quantidade: 40 }] };
  assert.strictEqual(e.modelo, "servicoEquipamento");
  assert.strictEqual(e.modalidade, "medicao");
  assert.strictEqual(e.medicaoPeriodicidade, "quinzenal");
  const l = modulo.parcelasAPagar(e);
  assert.deepStrictEqual(l.map((x) => [x.descricao, x.valor, x.vencimento]),
    [["Medição 1/2 (estimada)", 5000, "2026-11-22"], ["Medição 2/2 (estimada)", 5000, "2026-12-07"]]);
  // contrato gravado antes, com "parcelado": continua por medição, como o texto
  const antigo = modulo.parcelasAPagar({ ...e, modalidade: "parcelado", parcelas: 3, medicaoPeriodicidade: "mensal" });
  assert.ok(antigo.every((x) => /^Medição/.test(x.descricao)), JSON.stringify(antigo));
});

teste("retenção da última parcela: marcada e com vencimento no fim do prazo", () => {
  const c = base({ valor: 12000, parcelas: 6, periodicidade: "quinzenais", dataInicio: "2026-11-02", prazoQtd: 4, prazoUnidade: "meses" });
  const l = modulo.parcelasAPagar(c);
  assert.strictEqual(l.length, 6);
  assert.strictEqual(soma(l), 12000);
  const u = l[5];
  assert.strictEqual(u.descricao, "Parcela 6/6 (quinzenal, retida até o aceite)");
  assert.strictEqual(u.vencimento, "2027-03-02", "fim do prazo: 02/11 + 4 meses");
  assert.ok(u.estimada && u.retida);
  assert.ok(!/retida/.test(l[4].descricao));
  // retenção desligada: calendário normal
  const sem = modulo.parcelasAPagar({ ...c, opcoes: { ...c.opcoes, retencao: false } });
  assert.strictEqual(sem[5].descricao, "Parcela 6/6 (quinzenal)");
  assert.strictEqual(sem[5].vencimento, "2027-01-22");
});

teste("retenção percentual: cada parcela paga o resto e o retido volta no aceite", () => {
  const c = base({ valor: 10000, parcelas: 4, retencaoPct: 5, dataInicio: "2026-11-02", prazoQtd: 4, prazoUnidade: "meses" });
  const l = modulo.parcelasAPagar(c);
  assert.deepStrictEqual(l.map((x) => x.valor), [2375, 2375, 2375, 2375, 500]);
  assert.strictEqual(soma(l), 10000, "o total continua o do contrato");
  assert.strictEqual(l[4].descricao, "Retenção — liberação no aceite");
  assert.strictEqual(l[4].vencimento, "2027-03-02");
  assert.ok(l[4].estimada);
  // centavos: 3 × 3333,33/3333,34 com 7% → soma fecha
  const c3 = modulo.parcelasAPagar(base({ valor: 10000, parcelas: 3, retencaoPct: 7, dataInicio: "2026-11-02" }));
  assert.strictEqual(soma(c3), 10000);
  // gerenciamento não tem cláusula de retenção
  const g = { ...modulo.contratoVazio(null, "c1", "o1", "gestaoObra"), valor: 12000, parcelas: 4, dataInicio: "2026-11-02", opcoes: { retencao: true } };
  assert.ok(modulo.parcelasAPagar(g).every((x) => !/retid|Retenção/.test(x.descricao)));
});

teste("retenção percentual em contrato com parcelas já pagas cheias: o total não passa do contrato", () => {
  const c = { ...base({ valor: 10000, parcelas: 4, retencaoPct: 5, dataInicio: "2026-11-02", prazoQtd: 4, prazoUnidade: "meses" }), id: "ctR" };
  const novas = modulo.contasDoContrato(c);
  // as duas primeiras foram pagas antes da retenção existir: 2.500 cada
  const pagas = novas.slice(0, 2).map((x) => ({ ...x, valor: 2500, valorPago: 2500, pago: true, pagoEm: "2026-11-20" }));
  const r = modulo.sincronizarContasDoContrato(pagas, c);
  const doCtr = r.filter((x) => x.contratoId === "ctR");
  assert.strictEqual(soma(doCtr), 10000, JSON.stringify(doCtr.map((x) => [x.descricao, x.valor])));
  assert.strictEqual(doCtr.find((x) => x.retencao).valor, 250, "retém só das duas em aberto");
  // parcelas com valor ajustado à mão (1ª menor, última maior), como no
  // contrato da Cobop: o total continua o do contrato
  const cA = { ...c, id: "ctA", valor: 128000, parcelas: 14, ajustesValor: { "ctA:1": 6000, "ctA:14": 12285.68 } };
  const novasA = modulo.contasDoContrato(cA);
  const pagaA = [{ ...novasA[0], valor: 6000, valorPago: 6000, pago: true, pagoEm: "2026-10-09" }];
  const rA = modulo.sincronizarContasDoContrato(pagaA, cA).filter((x) => x.contratoId === "ctA");
  assert.strictEqual(soma(rA), 128000, JSON.stringify(rA.map((x) => x.valor)));
  assert.strictEqual(rA.find((x) => x.retencao).valor, 5485.68);
  // tudo pago cheio: não sobra linha de retenção
  const todas = novas.filter((x) => !x.retencao).map((x) => ({ ...x, valor: 2500, valorPago: 2500, pago: true, pagoEm: "2026-11-20" }));
  const r2 = modulo.sincronizarContasDoContrato(todas, c).filter((x) => x.contratoId === "ctR");
  assert.ok(!r2.some((x) => x.retencao && !x.pago));
  assert.strictEqual(soma(r2), 10000);
});

teste("mensal a partir do dia 31 volta ao 31 nos meses que têm", () => {
  const c = base({ valor: 6000, parcelas: 4, periodicidade: "mensais", dataInicio: "2027-01-31" });
  assert.deepStrictEqual(modulo.parcelasAPagar(c).map((x) => x.vencimento), ["2027-02-28", "2027-03-31", "2027-04-30", "2027-05-31"]);
});

teste("entrada + parcelas sem nº de parcelas: o saldo vira uma parcela", () => {
  const c = base({ modalidade: "entradaParcelas", valor: 10000, entradaPct: 30, parcelas: "", dataInicio: "2026-11-02", dataAssinatura: "2026-11-01",
    opcoes: { retencao: false } });
  const l = modulo.parcelasAPagar(c);
  assert.deepStrictEqual(l.map((x) => [x.descricao, x.valor]), [["Entrada", 3000], ["Parcela 1/1 (quinzenal)", 7000]]);
  assert.strictEqual(soma(l), 10000);
});

teste("global antigo sem entradaEscopo paga item a item, como o texto", () => {
  const lg = { modelo: "empreitadaGlobal", valor: 0, entradaPct: 50, dataAssinatura: "2026-10-01",
    itens: [{ descricao: "Portão", valor: 5000 }, { descricao: "Grade", valor: 3000 }] };
  assert.deepStrictEqual(modulo.parcelasAPagar(lg).map((x) => x.descricao),
    ["Portão — entrada", "Portão — conclusão", "Grade — entrada", "Grade — conclusão"]);
});

teste("Entrada a pagar de loja com conta: vira pedido da conta, com o nº do PEDIDO (não de nota) e o desconto", () => {
  const l = { situacao: "apagar", prestadorId: "f1", numeroLoja: "24893-120", numeroNota: "", emitido: "2026-10-09", desconto: 15,
    apagar: { vencimento: "", parcelas: "1" },
    itens: [{ descricao: "Ferro Ca50 10,00mm - 3/8", insumoCodigo: "ACO-001", quantidade: 3, unidade: "Unidades", total: 134.7, bruto: 149.7, etapa: "fundacao", contaId: "material" }] };
  const p = modulo.pedidoDaEntrada(l, 30);
  assert.strictEqual(p.numeroLoja, "24893-120");
  assert.strictEqual(p.numeroNota, "");
  assert.strictEqual(p.vencimento, "2026-11-08", "sem vencimento no papel, vale o prazo da loja");
  assert.strictEqual(p.itens[0].bruto, 149.7);
  const contas = modulo.contasDoPedidoDaLoja({ obraId: "o1", cotacaoId: "loja", prestadorId: "f1", favorecido: "OURIFER" }, { ...p, numero: "0225" });
  assert.strictEqual(contas.length, 1);
  assert.strictEqual(contas[0].valor, 134.7);
  assert.strictEqual(contas[0].numeroLoja, "24893-120");
  assert.strictEqual(contas[0].numeroNota, "");
  assert.strictEqual(modulo.pedidoDaEntrada({ ...l, apagar: { vencimento: "2026-11-05" } }, 30).vencimento, "2026-11-05");
  // fora da conta da loja, a conta avulsa também guarda o nº do pedido no lugar certo
  const av = modulo.contasDaEntrada(l, { obraId: "o1" });
  assert.strictEqual(av[0].numeroLoja, "24893-120");
  assert.strictEqual(av[0].numeroNota, "");
});



teste("Vencimento do pedido: os itens em aberto mudam, o pago fica, o histórico diz de onde para onde", () => {
  const contas = [
    { id: "a", pedidoId: "p1", vencimento: "2026-10-28", valor: 10 },
    { id: "b", pedidoId: "p1", vencimento: "2026-10-28", valor: 5, pago: true, pagoEm: "2026-10-01" },
    { id: "c", pedidoId: "p2", vencimento: "2026-10-28", valor: 7 },
  ];
  const r = modulo.comVencimentoNovo(contas, ["a", "b"], "2026-11-10", "Renato", "2026-10-11T12:00:00Z");
  assert.strictEqual(r[0].vencimento, "2026-11-10");
  assert.strictEqual(r[0].registros.slice(-1)[0].detalhe, "vencimento 2026-10-28 → 2026-11-10");
  assert.strictEqual(r[1], contas[1]);          // pago: intocado
  assert.strictEqual(r[2], contas[2]);          // fora da lista
  assert.strictEqual(modulo.comVencimentoNovo(contas, ["a"], "", "R"), contas); // sem data: nada muda
  const cot = [{ id: "k", pedidos: [{ id: "p1", vencimento: "2026-10-28" }, { id: "p9", vencimento: "2026-10-01" }] }, { id: "z", pedidos: [] }];
  const rc = modulo.cotacoesComVencimento(cot, ["p1"], "2026-11-10");
  assert.strictEqual(rc[0].pedidos[0].vencimento, "2026-11-10");
  assert.strictEqual(rc[0].pedidos[1].vencimento, "2026-10-01");
  assert.strictEqual(rc[1], cot[1]);
});


teste("planejamento: da venda entra o recebido; o a receber é só informação", () => {
  const obra = { contasPagar: [
    { id: "s1", contaId: "venda_imovel", vendaId: "v1", parteVenda: "sinal", valor: 5000, pago: true, valorPago: 5000 },
    { id: "s2", contaId: "venda_imovel", vendaId: "v1", parteVenda: "sinal", valor: 7000, pago: true, valorPago: 7000 },
    { id: "p1", contaId: "venda_imovel", vendaId: "v1", parteVenda: "parcela", valor: 1925.8, pago: true, valorPago: 1925.8 },
    ...[2, 3, 4, 5, 6, 7].map((k) => ({ id: "p" + k, contaId: "venda_imovel", vendaId: "v1", parteVenda: "parcela", valor: 1925.8, pago: false })),
    ...Array.from({ length: 13 }, (_, i) => ({ id: "q" + i, contaId: "venda_imovel", vendaId: "v1", parteVenda: "parcela", valor: 843.2, pago: false })),
    { id: "f1", contaId: "venda_imovel", vendaId: "v1", parteVenda: "financiamento", valor: 182200, pago: false },
  ] };
  const cs = modulo.contasDoPlanejamento(obra);
  assert.strictEqual(modulo.realizadoPorConta(cs).venda_imovel, 13925.8);
  assert.strictEqual(modulo.aReceberDaVendaNoPlanejamento(cs), 204716.4);
  const g = modulo.subcontasDaConta([], cs, "venda_imovel");
  assert.deepStrictEqual(g.map((x) => [x.nome, x.realizado]), [["Recebido", 13925.8]]);
});

teste("planejamento por etapa: os ofícios (empreiteiro, pintor…) somam em Prestadores de serviços", () => {
  const contas = [
    { id: "a", contaId: "empreiteiro", etapa: "prest_empreiteiro", valor: 9524.88, pago: true, valorPago: 9524.88 },
    { id: "b", contaId: "pedreiro", etapa: "prestadores", valor: 16118.3, pago: true, valorPago: 16118.3 },
    { id: "c", contaId: "material", etapa: "fundacao", valor: 100, pago: true, valorPago: 100 },
  ];
  const pe = modulo.plPorEtapa([], contas, {});
  const p = pe.linhas.find((l) => l.etapaId === "prestadores");
  assert.ok(p, JSON.stringify(pe.linhas.map((l) => l.etapaId)));
  assert.strictEqual(p.realizado, 25643.18); assert.strictEqual(p.notas, 2); assert.strictEqual(p.nome, "Prestadores de serviços");
  assert.ok(!pe.linhas.some((l) => l.etapaId === "prest_empreiteiro"));
});

teste("prestação da obra: regimes, pré-obra, custos e recebimentos mensais, fluxo de caixa", () => {
  const obra = { id: "o1", nome: "Obra", estimativaPL: [{ contaId: "material", valor: 10000 }, { contaId: "pedreiros", valor: 5000 }],
    contasPagar: [
      { id: "m0", contaId: "material", valor: 500, pago: true, valorPago: 500, pagoEm: "2026-07-20", vencimento: "2026-07-20" },
      { id: "m1", contaId: "material", valor: 1200, pago: true, valorPago: 1200, pagoEm: "2026-09-10", vencimento: "2026-09-08" },
      { id: "m2", contaId: "material", valor: 800, pago: true, valorPago: 800, pagoEm: "2026-10-05", vencimento: "2026-09-30" },
      { id: "k1", contaId: "material", valor: 300, pago: false, parcelaCartao: { grupo: "k1", k: 1, de: 2 }, vencimento: "2026-11-10" },
      { id: "p1", contaId: "pedreiros", valor: 2000, pago: false, vencimento: "2026-11-20", favorecido: "Pedreiro", parcela: 2, parcelasTotal: 3 },
      { id: "p0", contaId: "pedreiros", valor: 1000, pago: false, vencimento: "2026-10-20" },
      { id: "t1", contaId: "terreno_aquisicao", valor: 50000, pago: true, valorPago: 50000, pagoEm: "2026-06-01" },
      { id: "v1", contaId: "venda_imovel", vendaId: "v", valor: 12000, pago: true, valorPago: 12000, pagoEm: "2026-09-03", vencimento: "2026-09-01" },
      { id: "v2", contaId: "venda_imovel", vendaId: "v", valor: 3000, pago: false, vencimento: "2026-10-01" },
      { id: "v3", contaId: "venda_imovel", vendaId: "v", valor: 3000, pago: false, vencimento: "2026-12-01" },
    ],
    cronogramaRecebimento: [{ mes: "2026-12", valor: 20000, tipo: "assinar" }, { mes: "2027-01", valor: 40000 }],
  };
  const op = { hoje: "2026-11-16", inicio: "2026-08-01" };
  // caixa: realizado = pago; o resto a pagar
  const ffc = modulo.fisicoFinanceiroDaPrestacao(obra, { ...op, regime: "caixa" });
  assert.strictEqual(ffc.total.realizado, 2500); assert.strictEqual(ffc.total.aPagar, 3300); assert.strictEqual(ffc.total.saldo, 9200);
  assert.strictEqual(ffc.custoPrevisto, 15000); assert.strictEqual(ffc.pago, 2500);
  // competência: tudo o que foi lançado é realizado, sem a pagar
  const ffk = modulo.fisicoFinanceiroDaPrestacao(obra, { ...op, regime: "competencia" });
  assert.strictEqual(ffk.total.realizado, 5800); assert.strictEqual(ffk.total.aPagar, 0);
  // a pagar da obra inteira (sem venda), por vencimento, com a parcela
  assert.deepStrictEqual(ffc.aPagarLista.map((x) => [x.id, x.parcela, x.atrasada]), [["p0", "", true], ["k1", "1/2", true], ["p1", "2/3", false]]);
  // conferência com as notas de outubro só
  const cf = modulo.conferenciaDaPrestacao(ffc, [{ id: "m2", pago: true, total: 800, contaId: "material" }]);
  assert.strictEqual(cf.foraDoPeriodo, 1700); assert.strictEqual(cf.confere, true, JSON.stringify(cf));
  const cfk = modulo.conferenciaDaPrestacao(ffk, [{ id: "m2", pago: true, total: 800, contaId: "material" }, { id: "t1", pago: true, total: 50000, contaId: "terreno_aquisicao" }]);
  assert.strictEqual(cfk.naoPago, 3300); assert.strictEqual(cfk.foraDoFF, 50000); assert.strictEqual(cfk.confere, true, JSON.stringify(cfk));
  // custos mês a mês: julho vira pré-obra; caixa separa pago / vencido / a pagar
  const cm = modulo.custosMensais(obra, { ...op, regime: "caixa" });
  assert.deepStrictEqual(cm.meses.map((m) => [m.chave, m.pago, m.vencido, m.aberto]),
    [["pre", 500, 0, 0], ["2026-08", 0, 0, 0], ["2026-09", 1200, 0, 0], ["2026-10", 800, 1000, 0], ["2026-11", 0, 300, 2000]]);
  assert.strictEqual(cm.meses[0].rotulo, "Pré-obra");
  const ck = modulo.custosMensais(obra, { ...op, regime: "competencia" });
  assert.deepStrictEqual(ck.meses.map((m) => [m.chave, m.custo]), [["pre", 500], ["2026-08", 0], ["2026-09", 2000], ["2026-10", 1000], ["2026-11", 2300]]);
  // recebimentos: recebido, contrato assinado, a assinar, venda futura
  const rm = modulo.recebimentosMensais(obra, { ...op, regime: "caixa" });
  assert.deepStrictEqual(rm.meses.map((m) => [m.chave, m.recebido, m.assinado, m.assinar, m.estimativa]),
    [["2026-08", 0, 0, 0, 0], ["2026-09", 12000, 0, 0, 0], ["2026-10", 0, 3000, 0, 0], ["2026-11", 0, 0, 0, 0], ["2026-12", 0, 3000, 20000, 0], ["2027-01", 0, 0, 0, 40000]]);
  assert.strictEqual(rm.total.geral, 78000);
  // fluxo de caixa até o término: o que falta (15000 − 2500) em 3 meses (nov, dez, jan)
  const fc = modulo.fluxoDeCaixaDaObra(obra, { ...op, termino: "2027-01-31" });
  assert.strictEqual(fc.aRealizar, 12500); assert.strictEqual(fc.mesesRestantes, 3);
  const porMes = Object.fromEntries(fc.linhas.map((l) => [l.chave, l]));
  assert.deepStrictEqual(["2026-11", "2026-12", "2027-01"].map((k) => porMes[k].custoARealizar), [4166.66, 4166.66, 4166.68]);
  assert.strictEqual(porMes["2026-11"].recebimentoPrevisto, 3000, "a parcela vencida de outubro entra em novembro");
  assert.strictEqual(porMes["2026-12"].recebimentoPrevisto, 23000);
  assert.strictEqual(porMes["pre"].custoRealizado, 500);
  assert.strictEqual(fc.total.saidas, 15000);
  assert.strictEqual(fc.total.entradas, 78000);
  assert.strictEqual(fc.linhas[fc.linhas.length - 1].acumulado, 63000);
  assert.ok(modulo.fluxoDeCaixaDaObra(obra, op).erro);
  // recebimento previsto depois do término não recebe custo a realizar
  const depois = modulo.fluxoDeCaixaDaObra({ ...obra, cronogramaRecebimento: obra.cronogramaRecebimento.concat([{ mes: "2027-04", valor: 1000 }]) }, { ...op, termino: "2027-01-31" });
  assert.strictEqual(depois.total.custoARealizar, 12500);
  assert.strictEqual(depois.linhas.find((l) => l.chave === "2027-04").custoARealizar, 0);
});

teste("recebimentos: contrato pendente vira 'a assinar' e a projeção da unidade vira venda futura", () => {
  const obra = { vendas: [{ id: "va", unidadeId: "u1", contratoPendente: true }, { id: "vb", unidadeId: "u2" }],
    unidadesVenda: [{ id: "u1" }, { id: "u2" }, { id: "u3", projecao: { parcelas: [{ valor: 20000, vencimento: "2027-02-20" }, { valor: 190000, vencimento: "2027-08-01" }] } },
      { id: "u2b", projecao: null }],
    contasPagar: [
      { id: "a1", contaId: "venda_imovel", vendaId: "va", valor: 5000, pago: true, valorPago: 5000, pagoEm: "2026-11-05" },
      { id: "a2", contaId: "venda_imovel", vendaId: "va", valor: 5000, pago: false, vencimento: "2026-12-05" },
      { id: "b1", contaId: "venda_imovel", vendaId: "vb", valor: 7000, pago: false, vencimento: "2026-12-05" },
    ] };
  const rm = modulo.recebimentosMensais(obra, { regime: "caixa" });
  const dez = rm.meses.find((m) => m.chave === "2026-12");
  assert.strictEqual(dez.assinar, 5000); assert.strictEqual(dez.assinado, 7000);
  assert.strictEqual(rm.total.recebido, 5000);
  assert.strictEqual(rm.total.estimativa, 210000);
  assert.strictEqual(rm.meses.find((m) => m.chave === "2027-08").estimativa, 190000);
  assert.ok(rm.temCronograma);
});

teste("anel do custo com o que falta conta a conta: percentual do custo projetado", () => {
  const p = modulo.progressoCusto({ estimado: 298057.42, realizado: 210673.48, falta: 116825.15 });
  assert.strictEqual(p.resta, 116825.15);
  assert.strictEqual(p.projetado, 327498.63);
  assert.strictEqual(p.pct, 64);
  assert.strictEqual(p.acima, true);
});

teste("falta por etapa: concluída fecha com economia ou estouro, aberta ainda gasta o que sobra", () => {
  const porEtapa = { linhas: [
    { etapaId: "fund", nome: "Fundação", estimado: 50000, realizado: 46000 },      // concluída, economia 4.000
    { etapaId: "alv", nome: "Alvenaria", estimado: 40000, realizado: 43500 },     // concluída, estouro 3.500
    { etapaId: "cob", nome: "Cobertura", estimado: 30000, realizado: 12000 },     // aberta, falta 18.000
    { etapaId: "acab", nome: "Acabamento", estimado: 20000, realizado: 21000 },   // aberta já acima: falta 0, estouro 1.000
    { etapaId: "pint", nome: "Pintura", estimado: 10000, realizado: 0 },          // aberta, falta 10.000
    { etapaId: null, nome: "Sem etapa", estimado: 0, realizado: 2500 },          // nada falta
  ] };
  const f = modulo.faltaPorEtapa(porEtapa, { fund: { data: "2026-10-01" }, alv: { data: "2026-11-01" } });
  assert.strictEqual(f.falta, 28000);
  assert.strictEqual(f.economia, 4000);
  assert.strictEqual(f.estouroConcluidas, 3500);
  assert.strictEqual(f.estouroAbertas, 1000);
  assert.strictEqual(f.gasto, 125000);
  assert.strictEqual(f.estimado, 150000);
  assert.strictEqual(f.projetado, 153000); // 150.000 − 4.000 + 3.500 + 1.000 + 2.500 (sem etapa)
  assert.strictEqual(f.linhas.find((l) => l.etapaId === "fund").falta, 0);
  // a mesma obra sem nada concluído: a fundação ainda "tem" 4.000 para gastar
  assert.strictEqual(modulo.faltaPorEtapa(porEtapa, {}).falta, 32000);
  const p = modulo.progressoCusto({ estimado: 150000, realizado: 125000, falta: f.falta });
  assert.strictEqual(p.projetado, 153000);
  assert.strictEqual(p.acima, true);
});

teste("vendas recebidas não contam o aporte do investidor (mútuo) nem o recurso próprio do empreendimento", () => {
  const obra = { id: "m1", unidadesVenda: [{ id: "u1" }], vendas: [{ id: "v1", unidadeId: "u1" }],
    entradas: [{ id: "e1", data: "2026-12-09", valor: 30000, contaId: "mutuo_investidor" }, { id: "e2", data: "2026-12-10", valor: 8000, contaId: "deposito_proprio" }],
    contasPagar: [{ id: "a1", contaId: "venda_imovel", vendaId: "v1", valor: 40300, pago: true, valorPago: 40300, pagoEm: "2026-12-17" },
      { id: "a2", contaId: "mutuo_investidor", valor: 20000, pago: true, valorPago: 20000, pagoEm: "2026-12-21" }] };
  assert.strictEqual(modulo.recebimentosMensais(obra, { regime: "caixa" }).total.recebido, 40300);
  // obra de cliente: o depósito do cliente continua sendo o que a obra recebe
  const cliente = { id: "c1", entradas: [{ id: "e3", data: "2026-12-10", valor: 8000, contaId: "deposito_proprio" }], contasPagar: [] };
  assert.strictEqual(modulo.recebimentosMensais(cliente, { regime: "caixa" }).total.recebido, 8000);
});

teste("empreendimento com módulos: junta tudo numa obra só e resume por módulo", () => {
  const m1 = { id: "m1", nome: "Módulo 1", clienteId: "e", dataInicio: "2026-08-01", dataFim: "2027-06-30",
    estimativaPL: [{ contaId: "material", valor: 10000 }], unidadesVenda: [{ id: "u1", nome: "Casa 01" }], vendas: [{ id: "v1", unidadeId: "u1" }],
    contasPagar: [{ id: "a", contaId: "material", valor: 3000, pago: true, valorPago: 3000, pagoEm: "2026-09-01" },
      { id: "v", contaId: "venda_imovel", vendaId: "v1", valor: 5000, pago: true, valorPago: 5000, pagoEm: "2026-09-10" }] };
  const m2 = { id: "m2", nome: "Módulo 2", clienteId: "e", dataInicio: "2025-04-01",
    estimativaPL: [{ contaId: "material", valor: 4000 }], contasPagar: [{ id: "b", contaId: "material", valor: 1000, pago: false, vencimento: "2026-12-01" }] };
  const o = modulo.obraDoEmpreendimento([m1, m2], "Empreendimento Jacarezinho");
  assert.strictEqual(o.nome, "Empreendimento Jacarezinho"); assert.strictEqual(o.contasPagar.length, 3);
  assert.strictEqual(o.dataInicio, "2025-04-01"); assert.strictEqual(o.dataFim, "2027-06-30");
  assert.strictEqual(o.unidadesVenda[0].nome, "Módulo 1 · Casa 01");
  const ff = modulo.fisicoFinanceiroDaPrestacao(o, { regime: "caixa", hoje: "2026-11-16" });
  assert.strictEqual(ff.total.estimado, 14000); assert.strictEqual(ff.total.realizado, 3000); assert.strictEqual(ff.total.aPagar, 1000);
  const r = modulo.resumoPorModulo([m1, m2], { despesa: "caixa", entrada: "caixa", hoje: "2026-11-16" });
  assert.deepStrictEqual(r.map((x) => [x.nome, x.estimado, x.realizado, x.aPagar, x.recebido]), [["Módulo 1", 10000, 3000, 0, 5000], ["Módulo 2", 4000, 0, 1000, 0]]);
  for (const x of r) assert.strictEqual(Math.round((x.recebido + x.aReceber) * 100), Math.round(x.vendasEstimadas * 100));
  const rmF = modulo.recebimentosMensais({ vendas: [{ id: "vA", unidadeId: "u1", contratoPendente: true }, { id: "vB", unidadeId: "u2" }],
    contasPagar: [{ id: "a", contaId: "venda_imovel", vendaId: "vA", valor: 100, pago: false, vencimento: "2026-12-10" },
      { id: "b", contaId: "venda_imovel", vendaId: "vB", valor: 50, pago: false, vencimento: "2026-12-10" }],
    unidadesVenda: [{ id: "u3", projecao: { parcelas: [{ vencimento: "2027-01-10", valor: 70 }] } }] }, { regime: "caixa" });
  assert.strictEqual(rmF.total.firme, 150); assert.strictEqual(rmF.total.estimativa, 70); assert.strictEqual(rmF.total.geral, 220);
  assert.strictEqual(rmF.meses.find((m) => m.chave === "2026-12").firme, 150);
  assert.deepStrictEqual(modulo.CP_FAIXAS_RECEB.map((f) => f[2]), ["Recebido", "Contratos firmes", "Vendas estimadas"]);
  // datas por módulo: pré-obra de cada um pelo início dele, custo que falta até o término dele
  const A = { id: "A", nome: "Módulo A", dataInicio: "2026-01-01", dataFim: "2026-06-30", estimativaPL: [{ contaId: "material", valor: 1000 }],
    contasPagar: [{ id: "a1", contaId: "material", valor: 100, pago: true, valorPago: 100, pagoEm: "2025-12-10" }] };
  const Bm = { id: "B", nome: "Módulo B", dataInicio: "2026-03-01", dataFim: "", estimativaPL: [{ contaId: "material", valor: 600 }],
    contasPagar: [{ id: "b1", contaId: "material", valor: 50, pago: true, valorPago: 50, pagoEm: "2026-02-10" }] };
  assert.deepStrictEqual(modulo.cpDatasDosModulos([A, Bm], { B: { termino: "2026-05-31" } }).map((d) => [d.id, d.inicio, d.termino]),
    [["A", "2026-01-01", "2026-06-30"], ["B", "2026-03-01", "2026-05-31"]]);
  const semB = modulo.prestacaoMensalDosModulos([A, Bm], { despesa: "caixa", entrada: "caixa", hoje: "2026-04-15" });
  assert.ok(semB.fc.erro && semB.fc.erro.includes("Módulo B"));
  const pm = modulo.prestacaoMensalDosModulos([A, Bm], { despesa: "caixa", entrada: "caixa", hoje: "2026-04-15", datas: { B: { termino: "2026-05-31" } } });
  // sem o início do empreendimento: pré-obra antes do primeiro início; o resto mês a mês
  assert.strictEqual(pm.cm.meses.find((m) => m.chave === "pre").pago, 100);
  assert.strictEqual(pm.cm.meses.find((m) => m.chave === "2026-02").pago, 50);
  assert.strictEqual(pm.inicio, "2026-01-01"); assert.strictEqual(pm.termino, "2026-06-30");
  // com o início do empreendimento: tudo antes dele é pré-obra
  const pe = modulo.prestacaoMensalDosModulos([A, Bm], { despesa: "caixa", entrada: "caixa", hoje: "2026-04-15", inicio: "2026-03-01", datas: { B: { termino: "2026-05-31" } } });
  assert.strictEqual(pe.cm.meses.find((m) => m.chave === "pre").pago, 150); assert.strictEqual(pe.cm.meses[1].chave, "2026-03");
  // recebimento futuro antes do início não vai para pré-obra
  const rf = modulo.recebimentosMensais({ cronogramaRecebimento: [{ id: "r", mes: "2026-08", valor: 10 }] }, { regime: "caixa", inicio: "2027-01-01", hoje: "2026-04-15" });
  assert.ok(!rf.meses.some((m) => m.chave === "pre")); assert.strictEqual(rf.meses.find((m) => m.chave === "2026-08").estimativa, 10);
  // módulo que começa no futuro: o custo que falta vai do início ao término dele
  const C = { id: "C", nome: "Módulo C", estimativaPL: [{ contaId: "material", valor: 300 }], contasPagar: [] };
  const pc2 = modulo.prestacaoMensalDosModulos([A, C], { despesa: "caixa", entrada: "caixa", hoje: "2026-04-15", datas: { C: { inicio: "2026-08-01", termino: "2026-10-31" } } });
  const lc = (k) => (pc2.fc.linhas.find((l) => l.chave === k) || {}).custoARealizar;
  assert.strictEqual(lc("2026-07"), 0); assert.strictEqual(lc("2026-08"), 100); assert.strictEqual(lc("2026-10"), 100);
  // competência: parcela do cartão no mês da compra
  const cc = modulo.custosMensais({ contasPagar: [{ id: "k1", contaId: "material", valor: 50, pago: false, vencimento: "2027-02-15", formaPagamento: "cartao",
    compraEm: "2026-09-01", parcelaCartao: { k: 6, de: 6, compraEm: "2026-09-01" } }, { id: "k2", contaId: "material", valor: 30, pago: true, valorPago: 30, pagoEm: "2026-10-05", vencimento: "2026-10-05" }] },
    { regime: "competencia", hoje: "2026-11-16" });
  assert.deepStrictEqual(cc.meses.map((m) => [m.chave, m.custo]), [["2026-09", 50], ["2026-10", 30]]);
  // fluxo na competência: o realizado é o lançado (pago ou não); o que falta é o previsto menos o lançado
  const ob2 = { estimativaPL: [{ contaId: "material", valor: 500 }], contasPagar: [{ id: "p", contaId: "material", valor: 100, pago: true, valorPago: 100, pagoEm: "2026-09-10", vencimento: "2026-09-10" },
    { id: "q", contaId: "material", valor: 60, pago: false, vencimento: "2026-12-10" }] };
  const fCx = modulo.fluxoDeCaixaDaObra(ob2, { hoje: "2026-11-16", termino: "2027-01-31" });
  const fCo = modulo.fluxoDeCaixaDaObra(ob2, { hoje: "2026-11-16", termino: "2027-01-31", regime: "competencia" });
  assert.strictEqual(fCx.total.custoRealizado, 100); assert.strictEqual(fCx.aRealizar, 400);
  assert.strictEqual(fCo.total.custoRealizado, 160); assert.strictEqual(fCo.aRealizar, 340);
  assert.strictEqual(fCo.total.custoRealizado + fCo.total.custoARealizar, 500);
  const prc = modulo.cpPercentualRealizado([{ id: "a", estimado: 200, realizado: 50 }, { id: "b", estimado: 0, realizado: 30 }, { id: "c", estimado: 300, realizado: 0 }]);
  assert.deepStrictEqual(prc.porId, { a: 25, c: 0 }); assert.strictEqual(prc.total, 10);
  const ctf = modulo.contratosFirmes({ unidadesVenda: [{ id: "u1", nome: "Casa 01" }],
    vendas: [{ id: "v1", unidadeId: "u1", comprador: "Comprador A", data: "2026-09-16", valor: 1000, desconto: 100, juros: 20, provisaoDoc: 50, contratoPendente: true }],
    contasPagar: [{ id: "s", vendaId: "v1", contaId: "venda_imovel", valor: 200, pago: true, valorPago: 200, descricao: "Sinal" },
      { id: "p1", vendaId: "v1", contaId: "venda_imovel", valor: 135, pago: false, vencimento: "2026-12-10", descricao: "Casa 01 · Parcela 1/2" },
      { id: "p2", vendaId: "v1", contaId: "venda_imovel", valor: 135, pago: false, vencimento: "2027-01-10", descricao: "Casa 01 · Parcela 2/2" },
      { id: "f", vendaId: "v1", contaId: "venda_imovel", valor: 500, pago: false, vencimento: "2027-04-01", descricao: "Casa 01 · Financiamento" }] }, { hoje: "2026-11-16" });
  assert.strictEqual(ctf.length, 1);
  assert.deepStrictEqual([ctf[0].unidade, ctf[0].liquido, ctf[0].total, ctf[0].recebido, ctf[0].aReceber, ctf[0].sinal, ctf[0].parcelas.n, ctf[0].financiamento, ctf[0].proxima.vencimento, ctf[0].pendente],
    ["Casa 01", 900, 970, 200, 770, 200, 2, 500, "2026-12-10", true]);
  assert.strictEqual(modulo.cpPeriodoDireto(ctf[0]), " (12/2026 a 01/2027)");
  const rmA = { meses: [{ chave: "2027-04", recebido: 0, assinado: 350000, assinar: 0, estimativa: 0 }, { chave: "2027-05", recebido: 0, assinado: 2000, assinar: 0, estimativa: 0 }] };
  const rmB = { meses: [{ chave: "2027-04", recebido: 0, assinado: 0, assinar: 0, estimativa: 180000 }, { chave: "2027-09", recebido: 0, assinado: 0, assinar: 0, estimativa: 518000 }] };
  const som = { meses: [{ chave: "2027-04", estimativa: 530000 }, { chave: "2027-05", assinado: 2000 }, { chave: "2027-09", estimativa: 518000 }] };
  assert.deepStrictEqual(modulo.cpMarcosDoRecebimento([{ nome: "Jacarezinho Módulo 1", rm: rmA }, { nome: "Jacarezinho Módulo 2", rm: rmB }], som),
    [{ chave: "2027-04", rotulo: "Liberação CEF · Mód. 1 e 2" }, { chave: "2027-09", rotulo: "Liberação CEF · Mód. 2" }]);
  assert.deepStrictEqual(modulo.cpMarcosDoRecebimento([{ nome: "", rm: rmA }], rmA), [{ chave: "2027-04", rotulo: "Liberação CEF" }]);
  // o nome que passa por cima da linha do próximo empurra o próximo para baixo
  assert.deepStrictEqual(modulo.cpLinhasDosMarcos([{ x: 0, largura: 100 }, { x: 300, largura: 100 }, { x: 350, largura: 100 }, { x: 380, largura: 50 }]).map((z) => z.linha), [0, 0, 1, 2]);
  // perto da borda: o nome vai para a esquerda da linha; o da direita fica em cima
  const borda = modulo.cpLinhasDosMarcos([{ x: 500, largura: 120 }, { x: 560, largura: 120 }], 600, 5);
  assert.deepStrictEqual(borda.map((z) => [z.linha, Math.round(z.inicio)]), [[1, 375], [0, 435]]);
  // A: 900 até jun (3 meses: abr, mai, jun = 300); B: 550 até mai (2 meses: abr, mai = 275)
  const lin = (k) => pm.fc.linhas.find((l) => l.chave === k);
  assert.strictEqual(lin("2026-04").custoARealizar, 575); assert.strictEqual(lin("2026-05").custoARealizar, 575); assert.strictEqual(lin("2026-06").custoARealizar, 300);
  assert.strictEqual(pm.fc.aRealizar, 1450); assert.ok(pm.fc.porModulo);
  assert.strictEqual(pm.fc.linhas[pm.fc.linhas.length - 1].acumulado, -1600);
  assert.deepStrictEqual(modulo.CP_COLUNAS_POR_MODULO.map((c) => c[1]), ["Custo estimado", "Custo realizado", "Vendas estimadas", "Vendas recebidas", "Vendas a receber"]);
});

teste("competência: a compra a prazo cai no mês da compra, não no do vencimento", () => {
  // a Entrada a prazo guarda o dia da emissão do papel em todas as parcelas
  const ps = modulo.contasDaEntrada({ situacao: "apagar", emitido: "2026-11-09", apagar: { vencimento: "2026-12-02", parcelas: 2 },
    itens: [{ descricao: "Caixa", total: 100, contaId: "material" }] }, { obraId: "o1" });
  assert.deepStrictEqual(ps.map((c) => [c.vencimento.slice(0, 7), c.compraEm]), [["2026-12", "2026-11-09"], ["2027-01", "2026-11-09"]]);
  // paga na hora não guarda (no cartão o dia da compra é o da passada)
  const pg = modulo.contasDaEntrada({ situacao: "pago", emitido: "2026-11-05", pagamento: { data: "2026-11-07" }, itens: [{ descricao: "x", total: 10 }] }, {});
  assert.strictEqual(pg[0].compraEm, undefined);
  const obra = { cotacoes: [{ id: "ct", pedidos: [{ id: "pd", data: "2026-09-28" }] }], contasPagar: [
    // já lançada sem o dia guardado: a chave da NF-e diz o mês (2611)
    { id: "a", contaId: "material", valor: 669.4, pago: false, vencimento: "2026-12-02", chaveNota: "35261108617563000135550020000053531001882307" },
    { id: "b", contaId: "material", valor: 669.4, pago: false, vencimento: "2027-01-01", chaveNota: "35261108617563000135550020000053531001882307" },
    // do pedido da loja: o dia do pedido
    { id: "c", contaId: "material", valor: 50, pago: false, vencimento: "2026-10-13", pedidoId: "pd" },
    // código de 44 dígitos que não é NF-e (conta de água): o vencimento
    { id: "e", contaId: "material", valor: 5, pago: true, pagoEm: "2026-09-23", vencimento: "2026-09-23", chaveNota: "84650000003413400800000000000000000006100020" },
    // sem como saber a compra: o vencimento
    { id: "d", contaId: "material", valor: 30, pago: true, pagoEm: "2026-10-01", vencimento: "2026-09-29" }] };
  const cm = modulo.custosMensais(obra, { regime: "competencia", hoje: "2026-11-22" });
  const mes = (k) => (cm.meses.find((m) => m.chave === k) || {}).custo || 0;
  assert.deepStrictEqual([mes("2026-09"), mes("2026-10"), mes("2026-11"), mes("2026-12"), mes("2027-01")], [85, 0, 1338.8, 0, 0]);
  // no caixa nada muda: cada parcela no vencimento
  const cx = modulo.custosMensais(obra, { regime: "caixa", hoje: "2026-11-22" });
  assert.strictEqual((cx.meses.find((m) => m.chave === "2026-12") || {}).aberto, 669.4);
});

teste("data do lançamento: o refeito leva o carimbo de quando o antigo entrou", () => {
  assert.strictEqual(modulo.cpCarimboDeEntrada({ id: "x", criadoEm: "2026-10-01T12:00:00.000Z" }), "2026-10-01T12:00:00.000Z");
  assert.strictEqual(modulo.cpCarimboDeEntrada({ id: "imp_muk7wqx3_3972" }), "2026-09-27T19:34:48.903Z");
  assert.strictEqual(modulo.cpCarimboDeEntrada({ id: "ponte:o:conta:c" }), "");
});

teste("resumo da prestação para o investidor: números e séries, sem nota, fornecedor nem comprador", () => {
  const dados = {
    pc: { transacoes: [{ fornecedor: "Loja", papeis: [{ url: "x" }] }] }, ctPC: [{ comprador: "Fulano" }],
    ffPC: { regime: "caixa", total: { estimado: 100, realizado: 40, aPagar: 10, saldo: 50 },
      blocos: [{ titulo: "Materiais", noTotal: true, estimado: 60, realizado: 30, aPagar: 5, saldo: 25, linhas: [{ conta: "Cimento" }] }, { titulo: "Fora", noTotal: false, estimado: 1 }] },
    cmPC: { regime: "caixa", series: ["pago"], meses: [{ chave: "2026-11", rotulo: "nov/26", pago: 40.004, vencido: 0, aberto: 10, custo: 0, extra: "x" }] },
    rmPC: { meses: [{ chave: "2026-12", rotulo: "dez/26", recebido: 0, firme: 500, estimativa: 0 }], total: { recebido: 0 }, marcos: [{ chave: "2026-12", rotulo: "Sinal", dx: 3 }] },
    fcPC: { mesHoje: "2026-11", total: { resultado: -10 }, linhas: [{ chave: "2026-11", rotulo: "nov/26", custoRealizado: 40, custoARealizar: 0, recebido: 0, recebimentoPrevisto: 0, resultado: -40, acumulado: -40 }] },
    modulosPC: [{ id: "o1", nome: "Módulo 1", estimado: 100, realizado: 40, recebido: 0 }] };
  dados.ctPC = [{ unidade: "Módulo 1 · Casa 01", comprador: "Fulano", total: 200, recebido: 50, aReceber: 150, financiamento: 100, financiamentoEm: "2027-04-01", pendente: true }];
  dados.prPC = { total: 12, ultimos7: 3, de: "2026-10-01", ate: "2026-11-30", porStatus: [{ status: "Novo", n: 5 }], meses: [{ mes: "2026-11", n: 7, acumulado: 12 }], serie: [{ iso: "x", nome: "Fulano" }] };
  const r = modulo.resumoDaPrestacaoParaInvestidor({ despesa: "caixa", entrada: "caixa", inicio: "2026-06-01" }, dados, "Módulo 1", { ffModulos: { o1: { nome: "Módulo 1", ff: dados.ffPC } } });
  const txt = JSON.stringify(r);
  assert.ok(!/Loja|Fulano|papeis|extra/.test(txt), txt);
  // as contas do físico-financeiro vão (é o custo conta a conta), com o grupo fora do custo marcado
  assert.deepStrictEqual(r.ff.blocos.map((b) => [b.titulo, b.noTotal]), [["Materiais", true], ["Fora", false]]);
  assert.strictEqual(r.ff.blocos[0].linhas[0].conta, "Cimento");
  assert.strictEqual(r.ffModulos.o1.ff.total.realizado, 40);
  assert.deepStrictEqual(r.contratos, [{ unidade: "Casa 01", total: 200, recebido: 50, aReceber: 150, financiamento: 100, financiamentoEm: "2027-04-01", pendente: true }]);
  assert.deepStrictEqual([r.procura.total, r.procura.meses], [12, [{ mes: "2026-11", n: 7, acumulado: 12 }]]);
  // a série do gráfico de cadastros vai só com a contagem de cada dia
  assert.deepStrictEqual(r.procura.serie, [{ iso: "x", n: 0, acumulado: 0 }]);
  assert.strictEqual(r.cm.meses[0].pago, 40);
  assert.deepStrictEqual(r.rm.marcos, [{ chave: "2026-12", rotulo: "Sinal", dx: 3 }]);
  assert.strictEqual(r.fc.linhas[0].acumulado, -40);
  assert.strictEqual(modulo.resumoDaPrestacaoParaInvestidor({}, { fcPC: { erro: "sem data" } }).fc, null);
});

teste("resumo para o investidor: cada módulo com todos os números (para escolher no portal)", () => {
  const ff = (r) => ({ regime: "caixa", total: { estimado: 100, realizado: r, aPagar: 0, saldo: 100 - r }, blocos: [] });
  const porModulo = {
    o1: { nome: "Módulo 1", ffPC: ff(40), cmPC: { regime: "caixa", series: ["pago"], meses: [{ chave: "2026-11", rotulo: "nov/26", pago: 40 }] },
      rmPC: { meses: [{ chave: "2026-12", rotulo: "dez/26", recebido: 10 }], total: { recebido: 10 }, marcos: [] },
      fcPC: { mesHoje: "2026-11", total: { custoRealizado: 40, custoARealizar: 60, recebido: 10, recebimentoPrevisto: 200, resultado: 110 }, linhas: [] },
      ctPC: [{ unidade: "Módulo 1 · Casa 01", comprador: "Fulano", total: 200, recebido: 10, aReceber: 190 }] },
    o2: { nome: "Módulo 2", ffPC: ff(5) },
  };
  const r = modulo.resumoDaPrestacaoParaInvestidor({ abrangencia: "todos" }, { ffPC: ff(45) }, "Todos", { porModulo });
  assert.deepStrictEqual(Object.keys(r.porModulo), ["o1", "o2"]);
  assert.strictEqual(r.porModulo.o1.ff.total.realizado, 40);
  assert.strictEqual(r.porModulo.o1.cm.meses[0].pago, 40);
  assert.strictEqual(r.porModulo.o1.rm.total.recebido, 10);
  assert.strictEqual(r.porModulo.o1.fc.total.resultado, 110);
  assert.deepStrictEqual(r.porModulo.o1.contratos.map((c) => c.unidade), ["Casa 01"]);
  assert.ok(!/Fulano/.test(JSON.stringify(r)));
  // módulo sem séries: só o físico-financeiro, o resto vazio
  assert.deepStrictEqual([r.porModulo.o2.cm, r.porModulo.o2.rm, r.porModulo.o2.fc, r.porModulo.o2.contratos], [null, null, null, []]);
  // o físico-financeiro de cada módulo continua em ffModulos (portal antigo)
  assert.strictEqual(r.ffModulos.o2.ff.total.realizado, 5);
});

teste("relação de custo por nota para o portal: conta, etapa, compra, fornecedor e papéis; estimado por etapa", () => {
  const obra = { id: "o1", estimativaPL: [{ contaId: "material", valor: 1000, etapaId: "fundacao" }, { contaId: "material", valor: 500, etapaId: "" }, { contaId: "venda_imovel", valor: 9999 }],
    contasPagar: [
      { id: "a", contaId: "material", etapaId: "fundacao", valor: 300, pago: true, valorPago: 300, pagoEm: "2026-10-05", compraEm: "2026-09-20", favorecido: "Loja", descricao: "Cimento", doc: "101",
        anexos: [{ url: "https://x/101.pdf", nome: "101.pdf" }] },
      { id: "b", contaId: "material", valor: 120, pago: false, vencimento: "2026-12-10", favorecido: "Loja 2", descricao: "Areia", parcela: 1, parcelasTotal: 2 },
      { id: "v", contaId: "venda_imovel", vendaId: "x", valor: 5000, pago: true },
    ] };
  const r = modulo.cpNotasParaInvestidor([obra]);
  assert.deepStrictEqual(r.notas.map((n) => [n.id, n.obraId, n.contaId, n.etapaId, n.data, n.fornecedor, n.valor, n.pago, n.parcela, n.papeis.length]),
    [["a", "o1", "material", "fundacao", "2026-09-20", "Loja", 300, true, "", 1], ["b", "o1", "material", "", "2026-12-10", "Loja 2", 120, false, "1/2", 0]]);
  assert.deepStrictEqual(r.estEtapas.map((e) => [e.etapaId, e.estimado]).sort(), [["", 500], ["fundacao", 1000]]);
});

teste("gestão de obra: 1ª parcela no PIX na assinatura (com a chave), as demais por boleto no dia 05", () => {
  const c = { ...modulo.contratoVazio("gerenciamentoObra", "c1", "o1", "gestaoObra"), id: "ct1", valor: 32500, parcelas: 5, periodicidade: "mensais", diaVencimento: 5,
    dataAssinatura: "2026-12-07", meioPrimeiraParcela: "pix", primeiraNaAssinatura: true, nomeContratado: "Escritório",
    pixRecebedor: { chave: "36.122.417/0001-74", tipo: "CNPJ", beneficiario: "Escritório" } };
  const cs = modulo.contasDoContrato(c);
  assert.deepStrictEqual(cs.map((x) => [x.vencimento, x.valor, x.meio]), [["2026-12-07", 6500, "pix"], ["2027-01-05", 6500, "boleto"], ["2027-02-05", 6500, "boleto"], ["2027-03-05", 6500, "boleto"], ["2027-04-05", 6500, "boleto"]]);
  assert.ok(/PIX na assinatura$/.test(cs[0].descricao) && /— boleto$/.test(cs[1].descricao));
  const pix = modulo.pixDoPagamento(cs[0], null);
  assert.deepStrictEqual([pix.tem, pix.valor, pix.rotulo], [true, "36.122.417/0001-74", "PIX · CNPJ"]);
  assert.strictEqual(modulo.pixDoPagamento(cs[1], null).tem, false);
  // sem a escolha, nada muda: todas pelo meio do contrato, descrição de sempre
  const sem = modulo.contasDoContrato({ ...c, meioPrimeiraParcela: "", primeiraNaAssinatura: false });
  assert.ok(sem.every((x) => x.meio === "boleto" && !/—/.test(x.descricao)) && sem[0].vencimento === "2027-01-05");
});

teste("gestão de obra: data do 1º pagamento escolhida; demais todo dia 05 ou a cada 30 dias", () => {
  const c = { ...modulo.contratoVazio("gerenciamentoObra", "c1", "o1", "gestaoObra"), id: "ct1", valor: 32500, parcelas: 5, periodicidade: "mensais", diaVencimento: 5,
    dataAssinatura: "2026-12-07", meioPrimeiraParcela: "pix", primeiraParcelaEm: "2026-12-10", nomeContratado: "Escritório", ajustesVencimento: { "ct1:1": "2027-12-08" } };
  const v = (x) => modulo.contasDoContrato(x).map((y) => y.vencimento);
  // o ajuste antigo à mão ainda manda até o modal limpá-lo; sem ele, a data escolhida
  assert.deepStrictEqual(v({ ...c, ajustesVencimento: undefined }), ["2026-12-10", "2027-01-05", "2027-02-05", "2027-03-05", "2027-04-05"]);
  assert.ok(/— PIX$/.test(modulo.contasDoContrato({ ...c, ajustesVencimento: undefined })[0].descricao));
  assert.deepStrictEqual(v({ ...c, ajustesVencimento: undefined, demaisVencem: "30dias" }), ["2026-12-10", "2027-01-09", "2027-02-08", "2027-03-10", "2027-04-09"]);
  // sem dia: o mesmo dia da 1ª nos meses seguintes; dia 31 encolhe só em fevereiro
  assert.deepStrictEqual(v({ ...c, ajustesVencimento: undefined, diaVencimento: "", primeiraParcelaEm: "2026-12-31" }), ["2026-12-31", "2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]);
  // 1º pagamento no dia da assinatura: "PIX na assinatura"
  assert.ok(/PIX na assinatura$/.test(modulo.contasDoContrato({ ...c, ajustesVencimento: undefined, primeiraParcelaEm: "2026-12-07" })[0].descricao));
});

teste("cliente informa o pagamento da parcela do escritório: não é baixa, fica na regravação, e o escritório baixa depois", () => {
  const c = { ...modulo.contratoVazio("gerenciamentoObra", "c1", "o1", "gestaoObra"), id: "ct1", valor: 32500, parcelas: 5, periodicidade: "mensais", diaVencimento: 5,
    dataAssinatura: "2026-12-07", meioPrimeiraParcela: "pix", primeiraNaAssinatura: true, meioPagamento: "boleto", prestadorId: "__escritorio__", obraId: "o1" };
  const contas = modulo.contasDoContrato(c);
  const comp = { url: "https://x/c.pdf", nome: "comprovante.pdf" };
  const inf = modulo.contaComPagamentoInformado(contas[0], { data: "2026-12-07", valor: 6500, comprovante: comp }, "Cliente", "2026-12-07T15:00:00.000Z");
  assert.strictEqual(inf.pago, contas[0].pago);
  assert.deepStrictEqual([inf.pagamentoInformado.data, inf.pagamentoInformado.valor, inf.pagamentoInformado.por, inf.comprovante.nome], ["2026-12-07", 6500, "Cliente", "comprovante.pdf"]);
  assert.strictEqual(modulo.registrosDaConta(inf).slice(-1)[0].ato, "informado");
  // o contrato regravado não leva o aviso embora
  const re = modulo.sincronizarContasDoContrato([inf, ...contas.slice(1)], c);
  const p1 = re.find((x) => x.id === inf.id);
  assert.ok(p1.pagamentoInformado && p1.comprovante && !p1.pago);
  // retirar o aviso
  const sem = modulo.contaSemPagamentoInformado(inf, "Cliente", "2026-12-07T16:00:00.000Z");
  assert.ok(!sem.pagamentoInformado && !sem.comprovante && modulo.registrosDaConta(sem).slice(-1)[0].ato === "informeRetirado");
  // o escritório baixa: fica paga, com o comprovante do cliente
  const paga = modulo.contaPaga(inf, { pagoEm: "2026-12-07", valorPago: 6500, comprovante: inf.comprovante }, "Escritório", "2026-12-08T10:00:00.000Z");
  assert.ok(paga.pago && paga.comprovante.nome === "comprovante.pdf");
});

teste("boletos lidos casam com as parcelas pelo valor e pelo vencimento", () => {
  const contas = [
    { id: "p1", valor: 6500, vencimento: "2026-12-07", pago: true },
    { id: "p2", valor: 6500, vencimento: "2027-01-05" }, { id: "p3", valor: 6500, vencimento: "2027-02-05" },
    { id: "p4", valor: 6500, vencimento: "2027-03-05" }, { id: "x", valor: 999, vencimento: "2027-01-05" },
  ];
  const r = modulo.cpCasarBoletos([
    { valor: 6500, vencimento: "2027-02-05" }, { valor: 6500, vencimento: "2027-01-06" }, { valor: 6500, vencimento: "2027-03-05" }, { valor: 6500, vencimento: "2027-03-05" }, { valor: 1234, vencimento: "2027-01-05" },
  ], contas);
  assert.deepStrictEqual(r.map((x) => x.contaId), ["p3", "p2", "p4", "", ""]);
});

console.log(`\n${passou} passou, ${falhou} falhou`);
if (falhou) process.exit(1);
