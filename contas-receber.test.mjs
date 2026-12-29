// Contas a receber (contas-receber.jsx) — node puro, sem framework.
//   node contas-receber.test.mjs
// Carrega a parte pura do financeiro do escritório (as regras de projeto e da
// ponte da obra) e a parte pura do Contas a receber.
process.env.TZ = process.env.TZ || "America/Sao_Paulo";

import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import assert from "assert";

const raiz = dirname(fileURLToPath(import.meta.url));
const ler = (f) => readFileSync(join(raiz, "src", "modules", f), "utf8");
const ef = ler("escritorio-financeiro.jsx");
const cr = ler("contas-receber.jsx");
const puroEf = ef.slice(0, ef.indexOf("// UI — daqui para baixo"));
const a = cr.indexOf("// ── A receber: parte pura"), b = cr.indexOf("// ── A receber: fim da parte pura");
if (a < 0 || b < 0) throw new Error("marcadores da parte pura não encontrados");
const M = new Function(puroEf + "\n" + cr.slice(a, b) + `
  return { crSomarMeses, crGerarParcelas, novasContasAReceber, itensAReceber, resumoAReceber, candidatosDoRecebimento,
    receberContaAReceber, desfazerRecebimento, ligarParcelaDeProjeto, extratoEscritorio, lancamentosDoEscritorio,
    planoDaVenda, planoDaProjecao, obraComProjecao, obraComNotaDaVenda, obraComNovoVencimentoDaVenda, obraComVenda, obraSemVenda, contasRecebidasCriadasPelaVenda, resultadoDoEmpreendimento, composicaoDoResultado, resumoDasVendas, entradasDeVendaSoltas, contasDaVenda, gruposDeParcelas, conferenciaDaVenda, provisaoDaVenda, obraComProvisao, obraComDespesaDaProvisao, acertoDaProvisao, obraSemMovDaProvisao, procuraDoCsv, procuraResumo };`)();

const testes = [];
const teste = (nome, fn) => testes.push([nome, fn]);
const soma = (l) => Math.round(l.reduce((t, x) => t + x.valor, 0) * 100) / 100;
let n = 0;
const novoId = () => "id" + (++n);

teste("procura: o CSV do site vira contagem por dia e situação, sem nome nem telefone", () => {
  const csv = "Status;Cliente;Telefone;A parcelar;Cadastro\nNova;Fulano;(43) 9;;15/11/2026\nEnviada;Beltrano;(43) 9;10;13/11/2026\nenviada;X;;;13/11/2026\nContratada;Y;;;10/11/2026\n;Z;;;\n";
  const p = M.procuraDoCsv(csv);
  assert.ok(!p.erro, p.erro);
  assert.strictEqual(p.total, 4); assert.strictEqual(p.de, "2026-11-10"); assert.strictEqual(p.ate, "2026-11-15");
  assert.deepStrictEqual(p.dias["2026-11-13"], { Enviada: 2 });
  assert.ok(!JSON.stringify(p).includes("Fulano") && !JSON.stringify(p).includes("(43)"));
  const r = M.procuraResumo(p);
  assert.strictEqual(r.serie.length, 6); assert.strictEqual(r.serie[r.serie.length - 1].acumulado, 4);
  assert.deepStrictEqual(r.porStatus.map((x) => [x.status, x.n]), [["Nova", 1], ["Enviada", 2], ["Contratada", 1]]);
  assert.deepStrictEqual([r.melhorDia.iso, r.melhorDia.n, r.ultimos7], ["2026-11-13", 2, 4]);
  assert.ok(M.procuraDoCsv("a;b\n1;2").erro);
});

teste("parcelas: entrada + 3 mensais somam o total; dia 31 vira o último dia do mês curto", () => {
  const r = M.crGerarParcelas({ valorTotal: "100.000,00", entrada: "20.000", dataEntrada: "2026-10-31", nParcelas: "3", primeiroVencimento: "2027-01-31" });
  assert.ok(!r.erro, r.erro);
  assert.deepStrictEqual(r.parcelas.map((p) => [p.rotulo, p.valor, p.vencimento]),
    [["Entrada", 20000, "2026-10-31"], ["Parcela 1/3", 26666.66, "2027-01-31"], ["Parcela 2/3", 26666.66, "2027-02-28"], ["Parcela 3/3", 26666.68, "2027-03-31"]]);
  assert.strictEqual(soma(r.parcelas), 100000);
  assert.ok(M.crGerarParcelas({ valorTotal: "", nParcelas: 1 }).erro);
  assert.ok(M.crGerarParcelas({ valorTotal: 100, entrada: 200, dataEntrada: "2026-10-01" }).erro, "entrada maior que o total");
  // à vista: só a entrada
  assert.deepStrictEqual(M.crGerarParcelas({ valorTotal: 500, entrada: 500, dataEntrada: "2026-10-10" }).parcelas.map((p) => p.rotulo), ["Entrada"]);
});

const CLIENTES = [{ id: "emp1", nome: "Jacarezinho Módulo 1", servicos: { empreendimento: true } }, { id: "c1", nome: "Ana" }];

teste("venda de empreendimento vira contas a receber (tipo receber) e não entra no extrato do escritório", () => {
  const r = M.novasContasAReceber({ tipo: "venda", empreendimentoId: "emp1", cliente: "Bruno", descricao: "Casa 2 — Lote 21",
    valorTotal: 300000, entrada: 60000, dataEntrada: "2026-10-20", nParcelas: 2, primeiroVencimento: "2026-11-20" }, { clientes: CLIENTES, novoId, quem: "Renato" });
  assert.ok(!r.erro, r.erro);
  assert.strictEqual(r.contas.length, 3);
  assert.ok(r.contas.every((c) => c.tipo === "receber" && c.contaId === "emp_venda" && c.unidadeId === "empreendimento" && c.empreendimentoId === "emp1" && c.projeto === "Jacarezinho Módulo 1"));
  assert.strictEqual(soma(r.contas), 300000);
  assert.strictEqual(M.lancamentosDoEscritorio({ lancamentos: r.contas }).length, 0);
  assert.ok(M.novasContasAReceber({ tipo: "venda", descricao: "x", valorTotal: 1, entrada: 1, dataEntrada: "2026-10-01" }, {}).erro, "sem empreendimento");
  assert.ok(M.novasContasAReceber({ tipo: "outro", descricao: "x", valorTotal: 1, entrada: 1, dataEntrada: "2026-10-01" }, {}).erro, "sem conta");
});

teste("receber: lança Venda de imóvel no mês do dia; recebido a menos deixa o saldo a receber; mês fechado recusa", () => {
  const { contas } = M.novasContasAReceber({ tipo: "venda", empreendimentoId: "emp1", cliente: "Bruno", descricao: "Casa 2",
    valorTotal: 100000, entrada: 0, nParcelas: 1, primeiroVencimento: "2026-10-15" }, { clientes: CLIENTES, novoId });
  const id = contas[0].id;
  const fech = { "2026-09": { fechadoEm: "x" } };
  assert.ok(/fechado/.test(M.receberContaAReceber(contas, id, "2026-09-30", 100000, { fechamentos: fech, novoId }).erro));
  const r = M.receberContaAReceber(contas, id, "2026-10-16", "80.000,00", { fechamentos: fech, novoId, quem: "Renato" });
  assert.ok(!r.erro, r.erro);
  assert.strictEqual(r.falta, 20000);
  const lanc = r.lancamentos.find((l) => l.tipo === "escritorio");
  assert.deepStrictEqual([lanc.contaId, lanc.valor, lanc.competencia, lanc.unidadeId, lanc.empreendimentoId, lanc.contaBanco, lanc.origem.tipo],
    ["emp_venda", 80000, "2026-10", "empreendimento", "emp1", "sim", "receber"]);
  const abertas = r.lancamentos.filter((l) => l.tipo === "receber" && !l.recebido);
  assert.deepStrictEqual(abertas.map((l) => l.valor), [20000], "o saldo continua a receber");
  // no extrato do escritório: venda de 80.000 no bloco do empreendimento
  const ext = M.extratoEscritorio(M.lancamentosDoEscritorio({ lancamentos: r.lancamentos }), { saldoAbertura: 0 }).find((x) => x.mes === "2026-10");
  assert.strictEqual(ext.saldoEmpreendimento, 80000);
  // a lista: 1 recebida (escondida por padrão) e o saldo aberto
  const itens = M.itensAReceber({ lancamentos: r.lancamentos, clientes: CLIENTES });
  assert.deepStrictEqual(itens.map((i) => [i.origem, i.valor]), [["venda", 20000]]);
  // desfazer tira o lançamento criado
  const d = M.desfazerRecebimento(r.lancamentos, id, { fechamentos: fech });
  assert.ok(!d.erro, d.erro);
  assert.ok(!d.lancamentos.some((l) => l.id === lanc.id));
  assert.ok(!d.lancamentos.find((l) => l.id === id).recebido);
  // valor acima do que falta: recusa
  assert.ok(M.receberContaAReceber(contas, id, "2026-10-16", 100001, { novoId }).erro);
});

teste("o extrato já trouxe a venda: o recebimento liga ao lançamento existente, sem duplicar; desfazer não apaga esse lançamento", () => {
  const { contas } = M.novasContasAReceber({ tipo: "venda", empreendimentoId: "emp1", cliente: "Bruno", descricao: "Casa 3",
    valorTotal: 50000, entrada: 0, nParcelas: 1, primeiroVencimento: "2026-10-10" }, { clientes: CLIENTES, novoId });
  const doExtrato = { id: "lx", tipo: "escritorio", contaId: "emp_venda", valor: 50000, competencia: "2026-10", lancadoEm: "2026-10-12", descricao: "PIX RECEBIDO BRUNO", extratoId: "b1", conferido: true };
  const lancs = contas.concat([doExtrato, { id: "ly", tipo: "escritorio", contaId: "emp_venda", valor: 49000, competencia: "2026-10", lancadoEm: "2026-10-12" }]);
  const it = M.itensAReceber({ lancamentos: lancs, clientes: CLIENTES })[0];
  assert.deepStrictEqual(M.candidatosDoRecebimento(it, { lancamentos: lancs }).map((l) => l.id), ["lx"]);
  const r = M.receberContaAReceber(lancs, it.id, "", "", { usarLancamentoId: "lx" });
  assert.ok(!r.erro, r.erro);
  assert.strictEqual(r.lancamentos.filter((l) => l.tipo === "escritorio").length, 2, "nenhum lançamento novo");
  assert.strictEqual(M.candidatosDoRecebimento(it, { lancamentos: r.lancamentos }).length, 0, "já usado");
  const d = M.desfazerRecebimento(r.lancamentos, it.id, {});
  assert.ok(d.lancamentos.some((l) => l.id === "lx"), "o lançamento do extrato fica");
});

teste("a lista junta projetos ganhos, honorários de gerenciamento das obras e as vendas", () => {
  const orc = { id: "ORC-0001", clienteId: "c1", referencia: "Casa Ana", status: "ganho",
    fechamento: { valorTotalFechado: 10000, condicao: { tipo: "parcelado", parcelas: [{ nome: "1ª", valor: 5000, data: "2026-10-05" }, { nome: "2ª", valor: 5000, data: "2026-11-05" }] } } };
  const obra = { id: "o1", nome: "Reforma Loja", clienteId: "c1", contasPagar: [
    { id: "g1", contaId: "taxa_admin_obra", descricao: "Parcela 4/12", valor: 10833.33, vencimento: "2026-11-05" },
    { id: "g0", contaId: "taxa_admin_obra", descricao: "Parcela 3/12", valor: 10833.33, vencimento: "2026-10-05", pago: true },
    { id: "m1", contaId: "material", descricao: "Cimento", valor: 300, vencimento: "2026-10-10" }] };
  const itens = M.itensAReceber({ orcamentosProjeto: [orc], obras: [obra], clientes: CLIENTES, lancamentos: [] });
  assert.deepStrictEqual(itens.map((i) => [i.origem, i.vencimento, i.valor]),
    [["projeto", "2026-10-05", 5000], ["projeto", "2026-11-05", 5000], ["obra", "2026-11-05", 10833.33]]);
  const res = M.resumoAReceber(itens, "2026-10-24");
  assert.deepStrictEqual([res.vencido, res.proximos, res.total], [5000, 15833.33, 20833.33]);
  // a parcela de projeto já lançada pelo extrato (sem origem) se liga
  const doExtrato = { id: "lp", tipo: "escritorio", contaId: "rec_projetos", valor: 5000, competencia: "2026-10", lancadoEm: "2026-10-06" };
  const cand = M.candidatosDoRecebimento(itens[0], { lancamentos: [doExtrato] });
  assert.deepStrictEqual(cand.map((l) => l.id), ["lp"]);
  const r = M.ligarParcelaDeProjeto([doExtrato], itens[0].parcela, "lp");
  const depois = M.itensAReceber({ orcamentosProjeto: [orc], obras: [], clientes: CLIENTES, lancamentos: r.lancamentos });
  assert.deepStrictEqual(depois.map((i) => i.vencimento), ["2026-11-05"], "a 1ª saiu do a receber");
});

let ok = 0, falhou = 0;
teste("vendas do empreendimento: unidade, sinal já recebido + parcelas + financiamento; o que falta receber", () => {
  const sinal1 = { id: "s1", contaId: "venda_imovel", descricao: "Pagamento sinal Residência 01", valor: 5000, valorPago: 5000, pago: true, pagoEm: "2026-09-24" };
  const sinal2 = { id: "s2", contaId: "venda_imovel", descricao: "Residência 01", valor: 7000, valorPago: 7000, pago: true, pagoEm: "2026-09-24" };
  const obra = { id: "o1", nome: "Módulo 1", unidadesVenda: [{ id: "u1", nome: "Residência 01", area: "45,93", precoEstimado: 210000 }, { id: "u2", nome: "Residência 02", precoEstimado: 210000 }],
    contasPagar: [sinal1, sinal2, { id: "x", contaId: "material", valor: 100, pago: true }] };
  assert.deepStrictEqual(M.entradasDeVendaSoltas(obra.contasPagar).map((c) => c.id), ["s1", "s2"]);
  const f = { unidadeId: "u1", comprador: "Comprador Exemplo", data: "2026-09-20", valor: "200.000,00",
    sinais: [{ contaId: "s1" }, { contaId: "s2" }], nParcelas: "4", valorParcela: "2.000,00", primeiroVencimento: "2026-10-20",
    financiamento: "180.000,00", dataFinanciamento: "2027-03-15" };
  // a soma não fecha: avisa quanto falta
  assert.match(M.planoDaVenda({ ...f, financiamento: "170.000" }, { unidades: obra.unidadesVenda, contas: obra.contasPagar }).erro, /faltam R\$ 10\.000,00/);
  let n = 0;
  const p = M.planoDaVenda(f, { unidades: obra.unidadesVenda, contas: obra.contasPagar, obraId: "o1", novoId: () => "n" + (++n), quem: "R" });
  assert.ok(!p.erro, p.erro);
  assert.deepStrictEqual(p.ligar, ["s1", "s2"]);
  assert.deepStrictEqual(p.novas.map((c) => [c.parteVenda, c.valor, c.vencimento, c.contaId, c.pago]),
    [["parcela", 2000, "2026-10-20", "venda_imovel", false], ["parcela", 2000, "2026-11-20", "venda_imovel", false], ["parcela", 2000, "2026-12-20", "venda_imovel", false],
     ["parcela", 2000, "2027-01-20", "venda_imovel", false], ["financiamento", 180000, "2027-03-15", "venda_imovel", false]]);
  const o2 = M.obraComVenda(obra, p);
  assert.deepStrictEqual(o2.contasPagar.filter((c) => c.vendaId).map((c) => c.id), ["s1", "s2", "n2", "n3", "n4", "n5", "n6"]);
  const r = M.resumoDasVendas(o2);
  assert.deepStrictEqual([r.unidades, r.vendidas, r.estimado, r.vendido, r.recebido, r.aReceber], [2, 1, 420000, 200000, 12000, 188000]);
  assert.strictEqual(r.linhas[0].contas[0].parteVenda, "sinal");
  // desfazer: sai tudo o que a venda criou (até parcela recebida); os sinais
  // que já estavam na obra ficam, soltos de novo
  const criada = o2.contasPagar.find((c) => c.parteVenda === "parcela");
  const o2b = { ...o2, contasPagar: o2.contasPagar.map((c) => (c.id === criada.id ? { ...c, pago: true, pagoEm: "2026-10-21", valorPago: c.valor } : c)) };
  assert.deepStrictEqual(M.contasRecebidasCriadasPelaVenda(o2b, p.venda.id).map((c) => c.id), [criada.id]);
  const o3 = M.obraSemVenda(o2b, p.venda.id);
  assert.deepStrictEqual(o3.contasPagar.map((c) => c.id), ["s1", "s2", "x"]);
  assert.ok(!o3.contasPagar[0].vendaId && !o3.vendas.length);
});

teste("venda com parcelas escalonadas: 1 a 7 de 1.900 e 8 a 20 de 875; ou 20 iguais", () => {
  const unidades = [{ id: "u1", nome: "Casa 1", precoEstimado: 200000 }];
  const g = M.gruposDeParcelas({ grupos: [{ ate: "7", valor: "1.900,00" }, { ate: "20", valor: "875,00" }] });
  assert.deepStrictEqual(g.grupos, [{ de: 1, ate: 7, valor: 1900 }, { de: 8, ate: 20, valor: 875 }]);
  assert.strictEqual(g.n, 20); assert.strictEqual(g.total, 7 * 1900 + 13 * 875);
  const f = { unidadeId: "u1", comprador: "Comprador", data: "2026-11-05", valor: String(7 * 1900 + 13 * 875 + 150000).replace(".", ","),
    sinais: [], grupos: [{ ate: "7", valor: "1.900,00" }, { ate: "20", valor: "875,00" }, { ate: "", valor: "" }],
    primeiroVencimento: "2026-12-10", financiamento: "150.000,00", dataFinanciamento: "2027-05-10" };
  const p = M.planoDaVenda(f, { unidades, contas: [], obraId: "o1", novoId });
  assert.ok(!p.erro, p.erro);
  const parc = p.novas.filter((c) => c.parteVenda === "parcela");
  assert.strictEqual(parc.length, 20);
  assert.strictEqual(parc[6].valor, 1900); assert.strictEqual(parc[7].valor, 875);
  assert.strictEqual(parc[7].parcela, 8); assert.strictEqual(parc[7].totalParcelas, 20);
  assert.strictEqual(parc[7].vencimento, "2027-07-10"); assert.strictEqual(parc[19].vencimento, "2028-07-10");
  // um grupo só: 20 iguais
  const u = M.gruposDeParcelas({ grupos: [{ ate: "20", valor: "2.500,00" }] });
  assert.strictEqual(u.n, 20); assert.strictEqual(u.total, 50000);
  // erros: grupo que volta para trás, valor faltando
  assert.ok(M.gruposDeParcelas({ grupos: [{ ate: "7", valor: "100" }, { ate: "5", valor: "50" }] }).erro);
  assert.ok(M.gruposDeParcelas({ grupos: [{ ate: "7", valor: "" }] }).erro);
  assert.strictEqual(M.gruposDeParcelas({ grupos: [{ ate: "", valor: "" }] }).n, 0);
});

teste("provisão de documentação: venda + provisão + juros; despesas, devolução e complemento", () => {
  const unidades = [{ id: "u1", nome: "Casa 01", precoEstimado: 210000 }];
  const f = { unidadeId: "u1", comprador: "Comprador", data: "2026-10-31", valor: "210.000,00", provisao: "6.000,00",
    sinais: [{ valor: "12.000,00", data: "2026-09-24" }], grupos: [{ ate: "7", valor: "1.925,80" }, { ate: "20", valor: "843,20" }],
    primeiroVencimento: "2026-11-22", financiamento: "182.200,00", dataFinanciamento: "2027-04-01" };
  const p = M.planoDaVenda(f, { unidades, contas: [], obraId: "o1", novoId });
  assert.ok(!p.erro, p.erro);
  assert.strictEqual(p.venda.provisaoDoc, 6000);
  assert.strictEqual(p.venda.juros, 2642.2); // 218.642,20 − 210.000 − 6.000
  // faltando: sem a provisão inteira coberta
  const curto = M.planoDaVenda({ ...f, provisao: "10.000,00" }, { unidades, contas: [], obraId: "o1", novoId });
  assert.ok(/faltam/.test(curto.erro), curto.erro);
  assert.deepStrictEqual(M.conferenciaDaVenda(216000, 210000, 6000), { dif: 0, faltam: 0, juros: 0 });

  let obra = M.obraComVenda({ id: "o1", unidadesVenda: unidades, contasPagar: [] }, p);
  const vid = p.venda.id;
  obra = M.obraComDespesaDaProvisao(obra, vid, { id: "d1", tipo: "despesa", descricao: "ITBI", valor: 4200, data: "2026-11-10" });
  obra = M.obraComDespesaDaProvisao(obra, vid, { id: "d2", tipo: "despesa", descricao: "Registro", valor: 1300, data: "2026-12-01" });
  let pv = M.provisaoDaVenda(obra.vendas[0]);
  assert.strictEqual(pv.gasto, 5500); assert.strictEqual(pv.saldo, 500);
  // sobra: devolução zera
  const dev = M.acertoDaProvisao(obra, vid, { data: "2026-12-05", novoId });
  assert.ok(!dev.erro, dev.erro);
  assert.strictEqual(M.provisaoDaVenda(dev.obra.vendas[0]).saldo, 0);
  assert.ok(M.acertoDaProvisao(dev.obra, vid, { data: "2026-12-05", novoId }).erro); // já zerada
  // falta: complemento vira recebimento da venda
  obra = M.obraComDespesaDaProvisao(obra, vid, { id: "d3", tipo: "despesa", descricao: "Certidões", valor: 800, data: "2026-12-02" });
  const comp = M.acertoDaProvisao(obra, vid, { data: "2026-12-20", novoId });
  assert.ok(!comp.erro, comp.erro);
  const c = comp.obra.contasPagar.find((x) => x.parteVenda === "complemento");
  assert.strictEqual(c.valor, 300); assert.strictEqual(c.vendaId, vid); assert.strictEqual(c.vencimento, "2026-12-20");
  assert.strictEqual(M.provisaoDaVenda(comp.obra.vendas[0]).saldo, 0);
  // tirar o complemento tira a conta; recebido, não deixa
  const mc = comp.obra.vendas[0].provisaoMovs.find((m) => m.tipo === "complemento");
  const sem = M.obraSemMovDaProvisao(comp.obra, vid, mc.id);
  assert.ok(!sem.obra.contasPagar.some((x) => x.parteVenda === "complemento"));
  const recebido = { ...comp.obra, contasPagar: comp.obra.contasPagar.map((x) => (x.id === c.id ? { ...x, pago: true, pagoEm: "2026-12-20" } : x)) };
  assert.ok(M.obraSemMovDaProvisao(recebido, vid, mc.id).erro);
  // alterar o valor da provisão
  assert.strictEqual(M.obraComProvisao(obra, vid, "7.000,00").vendas[0].provisaoDoc, 7000);
  assert.ok(!("provisaoDoc" in M.obraComProvisao(obra, vid, "").vendas[0]));
});

teste("resultado do empreendimento: venda pelo contrato, estoque pelo estimado, custo previsto rateado por área", () => {
  const plano = [{ id: "venda_imovel", grupo: "receitas" }, { id: "material", grupo: "materiais" }, { id: "empreiteiro", grupo: "maoDeObra" },
    { id: "terreno_aquisicao", grupo: "terreno" }, { id: "reembolsos", grupo: "excluidas" }];
  const obra = {
    unidadesVenda: [{ id: "u1", nome: "Casa 01", area: "45,93", precoEstimado: 210000 }, { id: "u2", nome: "Casa 02", area: "45,93", precoEstimado: 210000 },
      { id: "u3", nome: "Casa 03", area: "91,86", precoEstimado: 400000 }],
    vendas: [{ id: "v1", unidadeId: "u1", valor: 210000, juros: 1942.2, provisaoDoc: 6700 }],
    contasPagar: [
      { id: "a", contaId: "material", valor: 100000, pago: true, valorPago: 100000 },
      { id: "b", contaId: "material", valor: 20000, pago: false },                 // a pagar também é custo incorrido
      { id: "c", contaId: "empreiteiro", valor: 50000, pago: true, valorPago: 50000 },
      { id: "d", contaId: "venda_imovel", vendaId: "v1", valor: 5000, pago: true },  // receita não é custo
      { id: "e", contaId: "reembolsos", valor: 999, pago: true },                   // excluída
    ],
  };
  const r = M.resultadoDoEmpreendimento(obra, { plano, estimativaPorConta: { material: 300000, empreiteiro: 40000, terreno_aquisicao: 60000 } });
  const g = (id) => r.grupos.find((x) => x.id === id);
  assert.deepStrictEqual([g("materiais").incorrido, g("materiais").previsto], [120000, 300000]);
  assert.deepStrictEqual([g("maoDeObra").incorrido, g("maoDeObra").previsto], [50000, 50000], "passou do estimado: vale o incorrido");
  assert.strictEqual(g("terreno").previsto, 60000);
  assert.strictEqual(r.custo.previsto, 410000); assert.strictEqual(r.custo.incorrido, 170000);
  assert.strictEqual(r.receita.vendida, 210000); assert.strictEqual(r.receita.estoque, 610000); assert.strictEqual(r.receita.juros, 1942.2);
  assert.strictEqual(r.resultado.valor, 411942.2);
  // rateio por área: a Casa 01 tem 1/4 da área
  const u1 = r.unidades.find((l) => l.unidade.id === "u1");
  assert.strictEqual(u1.custo, 102500); assert.strictEqual(u1.resultado, 109442.2);
  assert.strictEqual(r.vendidas.quantas, 1); assert.strictEqual(r.rateio, "área");
});

teste("o que compõe cada número do resultado: a janela fecha com o valor clicado", () => {
  const plano = [{ id: "venda_imovel", nome: "Venda", grupo: "receitas" }, { id: "impostos", nome: "Impostos", grupo: "servicos" }, { id: "inss", nome: "INSS", grupo: "servicos" }, { id: "projetos", nome: "Projetos", grupo: "servicos" },
    { id: "material", nome: "Material", grupo: "materiais" }, { id: "terreno", nome: "Terreno", grupo: "terreno" }, { id: "reemb", nome: "Reembolso", grupo: "excluidas" }];
  const estimativaPL = [{ id: "i1", contaId: "impostos", valor: 10000 }, { id: "i2", contaId: "projetos", valor: 9000, descricao: "Arquitetura" }, { id: "i3", contaId: "projetos", valor: 6200, descricao: "Estrutural" }, { id: "i4", contaId: "material", valor: 100 }, { id: "i5", contaId: "terreno", valor: 210000 }];
  const obra = { estimativaPL, unidadesVenda: [{ id: "u1", nome: "Casa 01", precoEstimado: 210000 }, { id: "u2", nome: "Casa 02", precoEstimado: 210000 }, { id: "u3", nome: "Casa 03", precoEstimado: 210000 }],
    vendas: [{ id: "v1", unidadeId: "u1", valor: 210000, juros: 1942.2, comprador: "Ana", data: "2026-10-01" }, { id: "v2", unidadeId: "u2", valor: 210000, desconto: 8400, comprador: "Bruno", data: "2026-11-01" }],
    contasPagar: [{ id: "a", contaId: "impostos", descricao: "Guia", favorecido: "Prefeitura", valor: 3000, pago: true, valorPago: 3010.5, pagoEm: "2026-10-05" }, { id: "b", contaId: "inss", descricao: "INSS da obra", valor: 500, pago: false, vencimento: "2027-01-20" },
      { id: "c", contaId: "material", descricao: "Cimento", valor: 700, pago: true }, { id: "d", contaId: "venda_imovel", vendaId: "v1", valor: 9, pago: true }, { id: "e", contaId: "reemb", valor: 77, pago: true }] };
  const est = {}; for (const i of estimativaPL) est[i.contaId] = (est[i.contaId] || 0) + i.valor; const ctx = { plano, estimativaPorConta: est }, r = M.resultadoDoEmpreendimento(obra, ctx), C = (a) => M.composicaoDoResultado(obra, ctx, a), cent = (x) => Math.round(x * 100) / 100, som = (l) => cent(l.reduce((t, x) => t + x.valor, 0));
  // o caso do pedido: Serviços & taxas previstos
  const s = C({ grupo: "servicos", coluna: "previsto" }); assert.deepStrictEqual([s.total, s.estimado, s.incorrido, s.falta, s.vale], [25200, 25200, 3510.5, 21689.5, "estimado"]);
  assert.deepStrictEqual(s.contas.map((c) => [c.nome, c.estimado, c.incorrido, c.lancamentos.length]), [["Projetos", 15200, 0, 0], ["Impostos", 10000, 3010.5, 1], ["INSS", 0, 500, 1]]);
  assert.ok(/Prefeitura · pago em 05\/10\/2026/.test(s.contas[1].lancamentos[0].detalhe)); assert.ok(/a pagar, vence 20\/01\/2027/.test(s.contas[2].lancamentos[0].detalhe));
  assert.deepStrictEqual(C({ grupo: "servicos", coluna: "estimado" }).linhas.map((l) => [l.nome, l.valor]), [["Impostos", 10000], ["Arquitetura", 9000], ["Estrutural", 6200]]);
  assert.strictEqual(C({ grupo: "materiais", coluna: "previsto" }).vale, "incorrido"); // passou da estimativa
  // todo número da tela é igual ao total da janela, e as linhas somam o total
  const ig = (a, v) => { const c = C(a); assert.ok(c, JSON.stringify(a)); assert.strictEqual(c.total, cent(v), JSON.stringify(a)); if (!c.contas) assert.strictEqual(som(c.linhas), cent(v), JSON.stringify(a)); else assert.deepStrictEqual([som(c.contas.map((x) => ({ valor: x.estimado }))), som(c.contas.map((x) => ({ valor: x.incorrido })))], [c.estimado, c.incorrido]); for (const l of c.linhas) if (l.abre) assert.ok(C(l.abre)); };
  for (const g of r.grupos) for (const k of ["previsto", "estimado", "incorrido"]) ig({ grupo: g.id, coluna: k }, g[k]); for (const k of ["previsto", "estimado", "incorrido"]) ig({ custo: k }, r.custo[k]);
  ig({ receita: "vendida" }, 420000); ig({ receita: "descontos" }, -8400); ig({ receita: "estoque" }, 210000); ig({ receita: "juros" }, 1942.2); ig({ receita: "total" }, r.receita.total); ig({ resultado: true }, r.resultado.valor);
  for (const u of r.unidades) { ig({ unidade: u.unidade.id, coluna: "receita" }, u.preco - u.desconto + u.juros); ig({ unidade: u.unidade.id, coluna: "custo" }, u.custo); ig({ unidade: u.unidade.id, coluna: "resultado" }, u.resultado); }
  assert.strictEqual(C({ grupo: "nada" }), null); assert.strictEqual(C({}), null);
});

teste("desconto na venda: sai do que o comprador paga e deduz a receita do resultado", () => {
  const unidades = [{ id: "u2", nome: "Casa 02", precoEstimado: 210000, area: "70" }];
  const f = { unidadeId: "u2", comprador: "Compradora", data: "2026-11-10", valor: "210.000,00", desconto: "10.000,00", provisao: "6.700,00",
    sinais: [{ valor: "40.300,00", data: "2026-11-23" }], grupos: [{ ate: "", valor: "" }], primeiroVencimento: "",
    financiamento: "166.400,00", dataFinanciamento: "2027-03-01" };
  const p = M.planoDaVenda(f, { unidades, contas: [], obraId: "o1", novoId });
  assert.ok(!p.erro, p.erro);
  assert.strictEqual(p.venda.desconto, 10000); assert.strictEqual(p.venda.valor, 210000); assert.ok(!p.venda.juros);
  // sem o desconto, faltariam 10 mil
  assert.ok(/faltam R\$ 10\.000,00/.test(M.planoDaVenda({ ...f, desconto: "" }, { unidades, contas: [] }).erro));
  assert.ok(/menor/.test(M.planoDaVenda({ ...f, desconto: "210.000,00" }, { unidades, contas: [] }).erro));
  assert.deepStrictEqual(M.conferenciaDaVenda(206700, 210000, 6700, 10000), { dif: 0, faltam: 0, juros: 0 });
  const obra = M.obraComVenda({ id: "o1", unidadesVenda: unidades, contasPagar: [] }, p);
  const r = M.resultadoDoEmpreendimento(obra, { plano: [] });
  assert.strictEqual(r.receita.vendida, 210000); assert.strictEqual(r.receita.descontos, 10000);
  assert.strictEqual(r.receita.total, 200000); assert.strictEqual(r.unidades[0].resultado, 200000);
  assert.strictEqual(M.resumoDasVendas(obra).descontos, 10000);
});

teste("projeção de venda e comentário/contrato pendente", () => {
  const unidades = [{ id: "u3", nome: "Casa 03", precoEstimado: 210000 }];
  const r = M.planoDaProjecao({ valor: "215.000,00", data: "2027-02-15", sinais: [{ valor: "15.000,00", data: "2027-02-20" }],
    grupos: [{ ate: "10", valor: "2.000,00" }], primeiroVencimento: "2027-03-20", financiamento: "180.000,00", dataFinanciamento: "2027-08-01", observacao: "Interessado visitou" });
  assert.ok(!r.erro, r.erro);
  assert.strictEqual(r.projecao.parcelas.length, 12);
  assert.strictEqual(r.projecao.parcelas.reduce((t, p) => t + p.valor, 0), 215000);
  assert.strictEqual(r.projecao.parcelas[2].vencimento, "2027-04-20");
  // sem forma de pagamento: tudo na data prevista
  const r2 = M.planoDaProjecao({ valor: "210.000,00", data: "2027-05-10", grupos: [{ ate: "", valor: "" }] });
  assert.deepStrictEqual(r2.projecao.parcelas, [{ parte: "venda", valor: 210000, vencimento: "2027-05-10" }]);
  assert.ok(/faltam/.test(M.planoDaProjecao({ valor: "210.000,00", data: "2027-05-10", sinais: [{ valor: "10.000,00", data: "2027-05-10" }] }).erro));
  let obra = M.obraComProjecao({ id: "o1", unidadesVenda: unidades, contasPagar: [] }, "u3", r.projecao);
  assert.strictEqual(obra.unidadesVenda[0].projecao.valor, 215000);
  assert.strictEqual(M.resultadoDoEmpreendimento(obra, { plano: [] }).receita.estoque, 215000, "a unidade a vender vale o preço projetado");
  // vendeu de verdade: a projeção sai
  const p = M.planoDaVenda({ unidadeId: "u3", comprador: "C", data: "2027-02-15", valor: "210.000,00", sinais: [{ valor: "210.000,00", data: "2027-02-15" }],
    grupos: [{ ate: "", valor: "" }], contratoPendente: true, observacao: "Cliente pagando, pendente assinatura" }, { unidades, contas: [], obraId: "o1", novoId });
  assert.ok(p.venda.contratoPendente); assert.strictEqual(p.venda.observacao, "Cliente pagando, pendente assinatura");
  obra = M.obraComVenda(obra, p);
  assert.ok(!obra.unidadesVenda[0].projecao);
  // comentário e contrato assinado depois
  obra = M.obraComNotaDaVenda(obra, p.venda.id, { observacao: "Contrato assinado", contratoPendente: false });
  assert.strictEqual(obra.vendas[0].observacao, "Contrato assinado"); assert.ok(!obra.vendas[0].contratoPendente);
  // tirar a projeção
  assert.ok(!M.obraComProjecao({ unidadesVenda: [{ id: "u9", projecao: r.projecao }] }, "u9", null).unidadesVenda[0].projecao);
});

teste("venda: muda a data do sinal ainda não recebido, com registro; recebido não muda", () => {
  const obra = { id: "o1", contasPagar: [
    { id: "s1", vendaId: "v1", parteVenda: "sinal", valor: 40300, pago: false, vencimento: "2026-11-23", registros: [] },
    { id: "s2", vendaId: "v1", parteVenda: "sinal", valor: 100, pago: true, pagoEm: "2026-11-10", vencimento: "2026-11-10" },
    { id: "m1", contaId: "material", valor: 50, pago: false, vencimento: "2026-11-23" }] };
  const r = M.obraComNovoVencimentoDaVenda(obra, "s1", "2026-12-15", "Fulano", "2026-11-23T12:00:00.000Z");
  const c = r.obra.contasPagar.find((x) => x.id === "s1");
  assert.deepStrictEqual([r.mudou, c.vencimento, c.registros[0].detalhe, c.registros[0].por], [true, "2026-12-15", "vencimento 23/11/2026 → 15/12/2026", "Fulano"]);
  assert.strictEqual(r.obra.contasPagar.find((x) => x.id === "m1"), obra.contasPagar[2]);
  assert.ok(M.obraComNovoVencimentoDaVenda(obra, "s2", "2026-12-15").erro);
  assert.ok(M.obraComNovoVencimentoDaVenda(obra, "m1", "2026-12-15").erro, "só recebimento de venda");
  assert.ok(M.obraComNovoVencimentoDaVenda(obra, "s1", "").erro);
  assert.strictEqual(M.obraComNovoVencimentoDaVenda(obra, "s1", "2026-11-23").mudou, false);
});

for (const [nome, fn] of testes) {
  try { fn(); ok++; console.log("  ok  " + nome); }
  catch (e) { falhou++; console.log("  FALHOU  " + nome + "\n        " + (e && e.message)); }
}
console.log(`\n${ok}/${ok + falhou} passaram`);
if (falhou) process.exit(1);
