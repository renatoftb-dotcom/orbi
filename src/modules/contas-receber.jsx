// ═══════════════════════════════════════════════════════════════
// CONTAS A RECEBER — o espelho do Contas a pagar, para o escritório
// ═══════════════════════════════════════════════════════════════
// Tudo o que o escritório tem a receber, numa lista só, por vencimento:
//   - Projetos: as parcelas dos orçamentos ganhos (fechamento.condicao);
//   - Gerenciamento: os honorários das obras (a conta da obra que atravessa
//     para Receita Gestão) — a baixa é feita na obra, que é quem manda para
//     o extrato;
//   - Vendas de empreendimento e outras receitas: cadastradas aqui, com
//     entrada e parcelas.
// Receber = o dinheiro entrou: vira o lançamento do escritório (Receita
// Projetos, Venda de imóvel, a conta escolhida…), no mês do dia informado.
// Se o extrato do banco já trouxe esse dinheiro e ele já foi lançado, o
// recebimento LIGA a esse lançamento em vez de criar outro.
//
// As contas a receber cadastradas aqui moram junto dos lançamentos, com
// tipo "receber": ganham versão e histórico como eles, e nunca entram nas
// contas do extrato (lancamentosDoEscritorio só olha tipo "escritorio").

// ── A receber: parte pura ──────────────────────────────────────
function crHoje() {
  return new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
function crCent(v) { return Math.round((Number(v) || 0) * 100) / 100; }
function crValor(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  if (typeof numeroDeCampo === "function") return Number(numeroDeCampo(v)) || 0;
  const s = String(v == null ? "" : v).replace(/[R$\s]/g, "").trim();
  // "20.000" sem vírgula é milhar, como no resto do app
  const limpo = s.indexOf(",") >= 0 ? s.replace(/\./g, "").replace(",", ".")
    : /^-?\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, "") : s;
  const n = parseFloat(limpo);
  return Number.isFinite(n) ? n : 0;
}
// Soma meses a uma data "AAAA-MM-DD" sem passar pelo fuso: o dia 31 vira o
// último dia do mês curto (31/01 + 1 = 28/02; + 2 = 31/03).
function crSomarMeses(iso, n) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  if (!m) return "";
  const ano = Number(m[1]), mes = Number(m[2]) - 1 + (Number(n) || 0), dia = Number(m[3]);
  const a = ano + Math.floor(mes / 12), mm = ((mes % 12) + 12) % 12;
  const ultimo = new Date(a, mm + 1, 0).getDate();
  return `${a}-${String(mm + 1).padStart(2, "0")}-${String(Math.min(dia, ultimo)).padStart(2, "0")}`;
}
function crDataBR(iso) {
  const s = String(iso || "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s.split("-").reverse().join("/") : "";
}

// Entrada + N parcelas mensais iguais; o centavo que sobra vai na última.
// Devolve as parcelas (somando o total) ou { erro }.
function crGerarParcelas(f) {
  const total = crCent(crValor(f && f.valorTotal));
  if (!(total > 0)) return { erro: "Informe o valor total." };
  const entrada = crCent(crValor(f.entrada));
  if (entrada < 0 || entrada > total) return { erro: "A entrada não pode passar do valor total." };
  const resto = crCent(total - entrada);
  const n = resto > 0 ? Math.max(1, parseInt(String(f.nParcelas || "").replace(/\D/g, ""), 10) || 1) : 0;
  const out = [];
  if (entrada > 0) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(f.dataEntrada || ""))) return { erro: "Informe a data da entrada." };
    out.push({ rotulo: "Entrada", valor: entrada, vencimento: f.dataEntrada });
  }
  if (n > 0) {
    const primeiro = String(f.primeiroVencimento || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(primeiro)) return { erro: "Informe o 1º vencimento das parcelas." };
    const base = Math.floor((resto / n) * 100) / 100;
    for (let i = 0; i < n; i++) {
      const valor = i === n - 1 ? crCent(resto - base * (n - 1)) : base;
      out.push({ rotulo: n === 1 ? (entrada > 0 ? "Saldo" : "Parcela única") : `Parcela ${i + 1}/${n}`, valor, vencimento: crSomarMeses(primeiro, i) });
    }
  }
  return { parcelas: out };
}

// O cadastro vira as contas a receber (uma por parcela, ligadas pelo grupo).
//   f   { tipo: "venda"|"outro", empreendimentoId, cliente, descricao,
//         valorTotal, entrada, dataEntrada, nParcelas, primeiroVencimento,
//         contaId, unidadeId }
//   ctx { clientes, novoId(), agora, quem }
function novasContasAReceber(f, ctx) {
  const c = ctx || {};
  const d = f || {};
  const venda = d.tipo !== "outro";
  if (venda && !d.empreendimentoId) return { erro: "Escolha o empreendimento." };
  if (!String(d.descricao || "").trim()) return { erro: venda ? "Diga o que foi vendido (ex.: Casa 2 — Lote 21)." : "Descreva a receita." };
  if (!venda && !d.contaId) return { erro: "Escolha a conta da receita." };
  const r = crGerarParcelas(d);
  if (r.erro) return r;
  const novoId = typeof c.novoId === "function" ? c.novoId : () => "rc" + Math.random().toString(36).slice(2, 9);
  const grupo = novoId();
  const emp = venda ? (c.clientes || []).find((x) => x && x.id === d.empreendimentoId) : null;
  const agora = c.agora || new Date().toISOString();
  return { contas: r.parcelas.map((p, i) => ({
    id: grupo + "_" + (i + 1),
    tipo: "receber",
    grupoReceber: grupo,
    origemReceber: venda ? "venda" : "outro",
    descricao: String(d.descricao).trim(),
    rotulo: p.rotulo,
    parcela: i + 1, de: r.parcelas.length,
    cliente: String(d.cliente || "").trim(),
    empreendimentoId: venda ? d.empreendimentoId : "",
    projeto: venda && emp ? emp.nome || "" : "",
    contaId: venda ? "emp_venda" : d.contaId,
    unidadeId: venda ? "empreendimento" : (d.unidadeId || "escritorio"),
    valor: p.valor,
    vencimento: p.vencimento,
    recebido: false,
    criadoEm: agora,
    criadoPor: c.quem || "",
  })) };
}

// Tudo a receber, de todas as fontes, num formato só.
function itensAReceber(data, opcoes) {
  const d = data || {};
  const o = opcoes || {};
  const out = [];
  const lancs = d.lancamentos || [];
  const doEscritorio = lancs.filter((l) => l && l.tipo === "escritorio");
  // projetos ganhos
  if (typeof parcelasDosProjetos === "function") {
    for (const p of parcelasDosProjetos(d.orcamentosProjeto, d.clientes, doEscritorio)) {
      if (p.recebida && !o.comRecebidos) continue;
      const l = p.recebida ? doEscritorio.find((x) => x && x.id === p.lancamentoId) : null;
      out.push({ id: `proj:${p.orcId}:${p.numero}`, origem: "projeto", quem: p.cliente || "—", referencia: p.referencia || "",
        rotulo: p.rotulo.charAt(0).toUpperCase() + p.rotulo.slice(1) + (p.permuta ? " · em permuta: " + String(p.permuta.descricao || "").trim() : ""), vencimento: p.data || "", valor: p.valor,
        ...(p.permuta ? { permuta: p.permuta } : {}),
        recebido: !!p.recebida, recebidoEm: l ? String(l.lancadoEm || "").slice(0, 10) : "", lancamentoId: p.lancamentoId || "",
        // recebida: a conta em que o recebimento está (pode ter sido reclassificado)
        contaId: (l && l.contaId) || (typeof contaLancavelDoEscritorio === "function" ? contaLancavelDoEscritorio("rec_projetos") : "rec_projetos"), parcela: p });
    }
  }
  // honorários de gerenciamento (a conta da obra que vira Receita Gestão)
  for (const ob of d.obras || []) {
    if (!ob) continue;
    const cli = (d.clientes || []).find((x) => x && x.id === ob.clienteId) || null;
    const modo = typeof modoDaPonte === "function" ? modoDaPonte(ob, cli) : "";
    for (const c of ob.contasPagar || []) {
      if (!c || (c.pago && !o.comRecebidos)) continue;
      // venda de unidade do empreendimento: recebe-se lá, em Vendas
      if (c.vendaId) {
        out.push({ id: `obra:${ob.id}:${c.id}`, origem: "venda", daObra: true, quem: c.favorecido || "—",
          referencia: [ob.nome, c.descricao].filter(Boolean).join(" · "), rotulo: c.descricao || "Venda",
          vencimento: String(c.vencimento || "").slice(0, 10),
          valor: crCent(c.pago ? (c.valorPago || c.valor) : c.valor), recebido: !!c.pago, recebidoEm: String(c.pagoEm || "").slice(0, 10),
          contaId: "emp_venda", obraId: ob.id, contaObraId: c.id });
        continue;
      }
      const destino = typeof destinoNoEscritorio === "function" ? destinoNoEscritorio(c.contaId, modo) : "";
      const conta = destino && typeof contaEscritorio === "function" ? contaEscritorio(destino) : null;
      if (!conta || conta.grupo !== "receitas") continue;
      out.push({ id: `obra:${ob.id}:${c.id}`, origem: "obra", quem: (cli && cli.nome) || "—", referencia: ob.nome || "",
        rotulo: [c.descricao || "Honorário", c.servico].filter(Boolean).join(" · "), vencimento: String(c.vencimento || "").slice(0, 10),
        valor: crCent(c.pago ? (c.valorPago || c.valor) : c.valor), recebido: !!c.pago, recebidoEm: String(c.pagoEm || "").slice(0, 10),
        contaId: destino, obraId: ob.id, contaObraId: c.id });
    }
  }
  // vendas e outras receitas cadastradas aqui
  for (const r of lancs) {
    if (!r || r.tipo !== "receber") continue;
    if (r.recebido && !o.comRecebidos) continue;
    out.push({ id: r.id, origem: r.origemReceber === "venda" ? "venda" : "outro", quem: r.cliente || "—",
      referencia: r.origemReceber === "venda" ? [r.projeto, r.descricao].filter(Boolean).join(" · ") : r.descricao || "",
      rotulo: r.rotulo || "", vencimento: r.vencimento || "",
      valor: crCent(r.recebido ? (r.valorRecebido != null ? r.valorRecebido : r.valor) : r.valor), recebido: !!r.recebido,
      recebidoEm: r.recebidoEm || "", lancamentoId: r.lancamentoId || "", contaId: r.contaId, conta: r });
  }
  return out.sort((a, b) => String(a.vencimento || "9999").localeCompare(String(b.vencimento || "9999")) || String(a.quem).localeCompare(String(b.quem)));
}

function resumoAReceber(itens, hoje) {
  const h = hoje || crHoje();
  const em30 = (() => { const t = new Date(h + "T12:00:00"); t.setDate(t.getDate() + 30); return t.toISOString().slice(0, 10); })();
  let vencido = 0, proximos = 0, total = 0, n = 0;
  for (const i of itens || []) {
    if (!i || i.recebido) continue;
    total += i.valor; n++;
    if (i.vencimento && i.vencimento < h) vencido += i.valor;
    else if (i.vencimento && i.vencimento <= em30) proximos += i.valor;
  }
  return { vencido: crCent(vencido), proximos: crCent(proximos), total: crCent(total), quantos: n };
}

// Lançamentos do escritório que podem ser ESTE recebimento (o extrato já o
// trouxe): mesma conta (ou, para projeto, Receita Projetos), mesmo valor,
// ainda sem dono, e perto do vencimento.
function candidatosDoRecebimento(item, data) {
  const it = item || {};
  const lancs = ((data || {}).lancamentos || []);
  const usados = new Set(lancs.filter((r) => r && r.tipo === "receber" && r.lancamentoId).map((r) => r.lancamentoId));
  const venc = String(it.vencimento || "");
  const dias = (a, b) => (/^\d{4}-\d{2}-\d{2}$/.test(a) && /^\d{4}-\d{2}-\d{2}$/.test(b)
    ? Math.abs((new Date(a + "T12:00:00") - new Date(b + "T12:00:00")) / 86400000) : 0);
  return lancs.filter((l) => l && l.tipo === "escritorio" && !usados.has(l.id)
    && (l.contaId === it.contaId || (typeof familiaDaContaEscritorio === "function"
      && familiaDaContaEscritorio(l.contaId) === familiaDaContaEscritorio(it.contaId))) && Math.abs(Math.abs(Number(l.valor) || 0) - Number(it.valor || 0)) < 0.01
    && !(l.origem && (l.origem.tipo === "projeto" || l.origem.tipo === "receber" || l.origem.obraId))
    && dias(String(l.lancadoEm || (l.competencia ? l.competencia + "-15" : "")).slice(0, 10), venc) <= 60)
    .slice(0, 5);
}

// O recebimento de uma conta cadastrada aqui (venda/outro). Devolve a lista
// nova de lançamentos (com a conta marcada, o lançamento do escritório e,
// se veio menos, o saldo como nova conta a receber) ou { erro }.
//   ctx { fechamentos, novoId(), numeroDoc(lista), agora, quem, usarLancamentoId }
function receberContaAReceber(lancamentos, contaId, dia, valor, ctx) {
  const c = ctx || {};
  const lista = (lancamentos || []).slice();
  const i = lista.findIndex((x) => x && x.id === contaId && x.tipo === "receber");
  if (i < 0) return { erro: "Conta a receber não encontrada." };
  const r = lista[i];
  if (r.recebido) return { erro: "Esta conta já foi recebida." };
  const agora = c.agora || new Date().toISOString();
  if (c.usarLancamentoId) {
    const l = lista.find((x) => x && x.id === c.usarLancamentoId && x.tipo === "escritorio");
    if (!l) return { erro: "Lançamento não encontrado." };
    lista[i] = { ...r, recebido: true, recebidoEm: String(l.lancadoEm || "").slice(0, 10) || (l.competencia || "") + "-01",
      valorRecebido: crCent(Math.abs(Number(l.valor) || 0)), lancamentoId: l.id, lancamentoExistente: true, recebidoPor: c.quem || "", alteradoEm: agora };
    return { lancamentos: lista };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dia || ""))) return { erro: "Informe o dia em que o dinheiro entrou." };
  const v = crCent(Math.abs(crValor(valor)));
  if (!(v > 0)) return { erro: "Informe o valor recebido." };
  if (v > crCent(r.valor) + 0.005) return { erro: "O valor passa do que falta receber nesta parcela (" + crCent(r.valor).toFixed(2).replace(".", ",") + ")." };
  const competencia = String(dia).slice(0, 7);
  if (typeof bloqueioPorMesFechado === "function") {
    const trava = bloqueioPorMesFechado(competencia, c.fechamentos || {});
    if (trava) return { erro: trava };
  }
  const novoId = typeof c.novoId === "function" ? c.novoId : () => "l" + Math.random().toString(36).slice(2, 9);
  const id = novoId();
  const lanc = {
    id, tipo: "escritorio", contaId: r.contaId, unidadeId: r.unidadeId || "escritorio",
    cliente: r.cliente || "", clienteId: r.empreendimentoId || "", empreendimentoId: r.empreendimentoId || "",
    projeto: r.projeto || "", valor: v, competencia, lancadoEm: String(dia),
    descricao: `${r.origemReceber === "venda" ? "Venda" : "Recebimento"} — ${r.descricao}${r.rotulo ? " · " + r.rotulo : ""}`,
    contaBanco: "sim", origem: { tipo: "receber", refId: r.id }, criadoEm: agora,
    numeroDoc: typeof c.numeroDoc === "function" ? c.numeroDoc(lista) : "",
  };
  lista[i] = { ...r, valor: v, recebido: true, recebidoEm: String(dia), valorRecebido: v, lancamentoId: id, recebidoPor: c.quem || "", alteradoEm: agora };
  lista.push(lanc);
  const falta = crCent(crCent(r.valor) - v);
  if (falta > 0) {
    lista.push({ ...r, id: r.id + "_s" + Date.now().toString(36), valor: falta, rotulo: (r.rotulo || "Parcela") + " (saldo)",
      recebido: false, recebidoEm: "", valorRecebido: undefined, lancamentoId: "", criadoEm: agora });
  }
  return { lancamentos: lista, lancamento: lanc, falta };
}

// Desfazer: a conta volta a aberta. O lançamento que o recebimento criou sai
// (se o mês não está fechado e ele não foi conferido com o banco); o que já
// existia e foi só ligado, fica.
function desfazerRecebimento(lancamentos, contaId, ctx) {
  const c = ctx || {};
  const lista = (lancamentos || []).slice();
  const i = lista.findIndex((x) => x && x.id === contaId && x.tipo === "receber");
  if (i < 0) return { erro: "Conta a receber não encontrada." };
  const r = lista[i];
  if (!r.recebido) return { erro: "Esta conta não está recebida." };
  const l = lista.find((x) => x && x.id === r.lancamentoId);
  if (l && !r.lancamentoExistente) {
    if (typeof bloqueioPorMesFechado === "function") {
      const trava = bloqueioPorMesFechado(l.competencia, c.fechamentos || {});
      if (trava) return { erro: trava + " Reabra o mês no Fechamento para desfazer." };
    }
    if (l.conferido && l.extratoId) return { erro: "O recebimento já foi conferido com o extrato do banco — desfaça a conferência antes." };
  }
  const { recebidoEm, valorRecebido, lancamentoId, lancamentoExistente, recebidoPor, ...resto } = r;
  lista[i] = { ...resto, recebido: false, alteradoEm: c.agora || new Date().toISOString() };
  return { lancamentos: lista.filter((x) => !(x && l && !r.lancamentoExistente && x.id === l.id)) };
}

// Parcela de projeto já lançada pelo extrato (sem a ligação de origem):
// ganha a ligação, e sai do "a receber" sem outro lançamento. Com projeto
// que tem engenharia, o recebimento ganha as mesmas partes do ganho — a
// receita dividida (Arquitetura + Engenharia, as duas na mesma linha do
// banco), o custo em Parceiros e a reserva. O que o lançamento era antes
// fica guardado: se o projeto voltar atrás, ele volta a ser o que era.
// Mês fechado: só a ligação, sem mexer em conta e valor.
function ligarParcelaDeProjeto(lancamentos, parcela, lancamentoId, opcoes) {
  const o = opcoes || {};
  const lista = (lancamentos || []).slice();
  const i = lista.findIndex((x) => x && x.id === lancamentoId && x.tipo === "escritorio");
  if (i < 0 || !parcela) return { erro: "Lançamento não encontrado." };
  const l = lista[i];
  if (l.origem) return { erro: "Este lançamento já está ligado a outra coisa." };
  const antes = { contaId: l.contaId, valor: l.valor, descricao: l.descricao || "" };
  const origem = { tipo: "projeto", orcId: parcela.orcId, parcela: parcela.numero, parte: "recebido", ligado: true, antes };
  const r = typeof lancamentosDoRecebimento === "function"
    ? lancamentosDoRecebimento({ id: l.extratoId || "", data: l.lancadoEm || "", valor: l.valor, historico: l.historicoBanco || "" },
      l.competencia, { parcelaProjeto: parcela }, o.fechamentos || {})
    : null;
  if (!r || r.erro || !r.lancamento) {
    lista[i] = { ...l, origem };
    return { lancamentos: lista };
  }
  const rl = r.lancamento;
  lista[i] = { ...l, contaId: rl.contaId, valor: rl.valor, origem };
  const marca = { extratoId: l.extratoId || "", historicoBanco: l.historicoBanco || "",
    ...(l.conferido ? { conferido: true, conferidoEm: l.conferidoEm || "", conferidoPor: l.conferidoPor || "" } : {}),
    ...(l.contaBancariaId ? { contaBancariaId: l.contaBancariaId } : {}) };
  const agora = o.agora || new Date().toISOString();
  const extras = (rl.recebimentoExtras || []).map((x, k) => (typeof extraDoRecebimento === "function"
    ? extraDoRecebimento({ ...x, competencia: l.competencia, lancadoEm: l.lancadoEm }, l.id, k, l.numeroDoc || "", agora, marca)
    : { ...x, id: l.id + "_" + (k + 1), parDe: l.id }));
  return { lancamentos: lista.concat(extras) };
}
// ── Vendas do empreendimento ────────────────────────────────────
// As unidades (com o preço estimado) e a venda de cada uma: sinal (um ou
// mais), parcelas e a liberação do financiamento do banco. O que falta
// receber mora nas contas da obra com a conta "Venda de imóvel" e o
// `vendaId` — recebida, a ponte leva para o escritório (Venda de imóvel do
// empreendimento), como qualquer baixa da obra. Ficam fora do contas a pagar.
const CR_PARTES_DA_VENDA = { sinal: "Sinal", parcela: "Parcela", financiamento: "Financiamento", complemento: "Complemento da documentação" };
function unidadesDaObra(obra) { return ((obra || {}).unidadesVenda || []).filter(Boolean); }
function vendasDaObra(obra) { return ((obra || {}).vendas || []).filter(Boolean); }
function contasDaVenda(contas, vendaId) {
  const ordem = { sinal: 0, parcela: 1, financiamento: 2, complemento: 3 };
  return (contas || []).filter((c) => c && c.vendaId === vendaId)
    .sort((a, b) => (ordem[a.parteVenda] - ordem[b.parteVenda]) || String(a.vencimento || a.pagoEm || "").localeCompare(String(b.vencimento || b.pagoEm || "")));
}
// Os sinais que já entraram na obra (Venda de imóvel, pagos, sem venda): a
// venda nova os aproveita em vez de lançar de novo.
function entradasDeVendaSoltas(contas) {
  return (contas || []).filter((c) => c && c.contaId === "venda_imovel" && c.pago && !c.vendaId);
}
// As parcelas da venda em grupos de valor ("1 a 7 de 1.900, 8 a 20 de 875"):
// cada grupo diz até qual parcela vai e o valor de cada uma; o primeiro
// começa na 1 e cada um começa logo depois do anterior. Sem `grupos`, vale o
// formato antigo (nParcelas × valorParcela). Linhas vazias são ignoradas.
function gruposDeParcelas(d) {
  const f = d || {};
  const brutos = Array.isArray(f.grupos) ? f.grupos
    : (Number(f.nParcelas) > 0 ? [{ ate: f.nParcelas, valor: f.valorParcela }] : []);
  const grupos = [];
  let de = 1;
  for (const g of brutos) {
    const vazio = (g.ate == null || String(g.ate).trim() === "") && !(crValor(g.valor) > 0);
    if (vazio) continue;
    const ate = Math.floor(Number(String(g.ate == null ? "" : g.ate).replace(/\D/g, "")) || 0);
    if (!(ate >= de)) return { erro: grupos.length ? `O grupo que começa na parcela ${de} precisa ir até a parcela ${de} ou mais.` : "Informe até qual parcela vai o grupo." };
    const valor = crCent(crValor(g.valor));
    if (!(valor > 0)) return { erro: `Informe o valor das parcelas ${de} a ${ate}.` };
    grupos.push({ de, ate, valor });
    de = ate + 1;
  }
  const n = grupos.length ? grupos[grupos.length - 1].ate : 0;
  return { grupos, n, total: crCent(grupos.reduce((t, g) => t + (g.ate - g.de + 1) * g.valor, 0)) };
}
// Sinal + parcelas + financiamento contra a venda e a provisão: o que falta,
// ou o que passa (juros/correção das parcelas).
// O desconto sai do que o comprador paga: venda − desconto + provisão.
function conferenciaDaVenda(soma, valor, provisao, desconto) {
  const dif = crCent((Number(soma) || 0) - (Number(valor) || 0) + (Number(desconto) || 0) - (Number(provisao) || 0));
  return { dif, faltam: dif < -0.005 ? crCent(-dif) : 0, juros: dif > 0.005 ? dif : 0 };
}
// A venda e o que falta receber. `f`: { unidadeId, comprador, data, valor, provisao,
// sinais: [{ valor, data, contaId? }], grupos: [{ ate, valor }] (ou nParcelas, valorParcela),
// primeiroVencimento, financiamento, dataFinanciamento }.
function planoDaVenda(f, ctx) {
  const o = ctx || {};
  const d = f || {};
  const un = (o.unidades || []).find((u) => u && u.id === d.unidadeId);
  if (!un) return { erro: "Escolha a unidade." };
  if (!String(d.comprador || "").trim()) return { erro: "Informe o comprador." };
  const valor = crCent(crValor(d.valor));
  if (!(valor > 0)) return { erro: "Informe o valor da venda." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(d.data || ""))) return { erro: "Informe a data da venda." };
  const soltas = new Map(entradasDeVendaSoltas(o.contas).map((c) => [c.id, c]));
  const sinais = (d.sinais || []).map((x) => {
    if (x && x.contaId) { const c = soltas.get(x.contaId); return c ? { contaId: c.id, valor: crCent(Number(c.valorPago) || Number(c.valor)), data: c.pagoEm || c.vencimento || "" } : null; }
    return { valor: crCent(crValor(x && x.valor)), data: String((x && x.data) || "") };
  }).filter((x) => x && x.valor > 0);
  for (const x of sinais) if (!x.contaId && !/^\d{4}-\d{2}-\d{2}$/.test(x.data)) return { erro: "Informe a data de cada sinal." };
  const gp = gruposDeParcelas(d);
  if (gp.erro) return { erro: gp.erro };
  const n = gp.n;
  if (n > 0 && !/^\d{4}-\d{2}-\d{2}$/.test(String(d.primeiroVencimento || ""))) return { erro: "Informe o 1º vencimento das parcelas." };
  const fin = crCent(crValor(d.financiamento));
  if (fin > 0 && !/^\d{4}-\d{2}-\d{2}$/.test(String(d.dataFinanciamento || ""))) return { erro: "Informe a data prevista da liberação do financiamento." };
  const prov = crCent(crValor(d.provisao));
  if (prov < 0) return { erro: "A provisão de documentação não pode ser negativa." };
  const desc = crCent(crValor(d.desconto));
  if (desc < 0) return { erro: "O desconto não pode ser negativo." };
  if (desc >= valor) return { erro: "O desconto tem que ser menor que o valor da venda." };
  const soma = crCent(sinais.reduce((t, x) => t + x.valor, 0) + gp.total + fin);
  // O que o comprador paga = venda + provisão de documentação + juros/correção
  // das parcelas. A sobra além de venda + provisão é o juro/correção.
  const conf = conferenciaDaVenda(soma, valor, prov, desc);
  if (conf.faltam > 0) {
    return { erro: `Sinal + parcelas + financiamento dão ${crBRL(soma)}; venda${desc ? " − desconto" : ""}${prov ? " + provisão" : ""} é ${crBRL(valor - desc + prov)} — faltam ${crBRL(conf.faltam)}.` };
  }
  const vendaId = o.novoId ? o.novoId() : "v" + Date.now().toString(36);
  const agora = o.agora || new Date().toISOString();
  const comprador = String(d.comprador).trim();
  const base = (parte, k, de, valorParte, venc) => ({
    id: o.novoId ? o.novoId() : vendaId + "_" + parte + k, obraId: o.obraId || "", origem: "avulsa",
    descricao: `${un.nome} · ${CR_PARTES_DA_VENDA[parte]}${de > 1 ? ` ${k}/${de}` : ""}`, favorecido: comprador,
    contaId: "venda_imovel", etapa: "outros", valor: valorParte, vencimento: venc, pago: false, pagoEm: "", valorPago: "",
    vendaId, parteVenda: parte, ...(de > 1 ? { parcela: k, totalParcelas: de } : {}), criadoEm: agora,
    registros: [{ em: agora, ato: "criada", por: o.quem || "", detalhe: `venda da ${un.nome} a ${comprador}` }],
  });
  const novas = [];
  const ligar = [];
  const sinaisNovos = sinais.filter((x) => !x.contaId);
  sinais.forEach((x) => { if (x.contaId) ligar.push(x.contaId); });
  sinaisNovos.forEach((x, i) => novas.push(base("sinal", i + 1, sinaisNovos.length, x.valor, x.data)));
  for (const g of gp.grupos) for (let k = g.de; k <= g.ate; k++) novas.push(base("parcela", k, n, g.valor, crSomarMeses(d.primeiroVencimento, k - 1)));
  if (fin > 0) novas.push(base("financiamento", 1, 1, fin, d.dataFinanciamento));
  const venda = { id: vendaId, unidadeId: un.id, comprador, data: d.data, valor, criadoEm: agora, por: o.quem || "",
    ...(prov > 0 ? { provisaoDoc: prov } : {}), ...(desc > 0 ? { desconto: desc } : {}), ...(conf.juros > 0 ? { juros: conf.juros } : {}),
    ...(String(d.observacao || "").trim() ? { observacao: String(d.observacao).trim() } : {}),
    ...(d.contratoPendente ? { contratoPendente: true } : {}) };
  return { venda, novas, ligar };
}
function obraComVenda(obra, plano) {
  const o = obra || {};
  const ligar = new Set(plano.ligar || []);
  const contas = (o.contasPagar || []).map((c) => (c && ligar.has(c.id) ? { ...c, vendaId: plano.venda.id, parteVenda: "sinal" } : c))
    .concat(plano.novas || []);
  // vendida de verdade, a projeção da unidade sai
  const unidades = unidadesDaObra(o).map((u) => {
    if (u.id !== plano.venda.unidadeId || !u.projecao) return u;
    const { projecao: _p, ...sem } = u;
    return sem;
  });
  return { ...o, vendas: vendasDaObra(o).concat([plano.venda]), contasPagar: contas, ...(o.unidadesVenda ? { unidadesVenda: unidades } : {}) };
}
// Desfazer a venda: sai tudo o que a venda criou — parcelas, financiamento,
// complemento, sinal lançado nela —, recebido ou não. O recebido sai com o
// lançamento dele no escritório, e a linha do banco volta a ficar pendente
// no Fechamento (registrando a venda de novo, ela se liga outra vez). Os
// sinais que JÁ estavam na obra antes da venda ficam, soltos, como antes.
function contaCriadaPelaVenda(c) {
  if (!c || !c.vendaId) return false;
  if (c.parteVenda !== "sinal") return true;
  return (c.registros || []).some((r) => r && r.ato === "criada" && /^venda d/.test(String(r.detalhe || "")));
}
function contasRecebidasCriadasPelaVenda(obra, vendaId) {
  return ((obra || {}).contasPagar || []).filter((c) => c && c.vendaId === vendaId && c.pago && contaCriadaPelaVenda(c));
}
function obraSemVenda(obra, vendaId) {
  const o = obra || {};
  const contas = [];
  for (const c of o.contasPagar || []) {
    if (!c || c.vendaId !== vendaId) { contas.push(c); continue; }
    if (contaCriadaPelaVenda(c)) continue;
    const { vendaId: _v, parteVenda: _p, ...resto } = c;
    contas.push(resto);
  }
  return { ...o, vendas: vendasDaObra(o).filter((v) => v.id !== vendaId), contasPagar: contas };
}
// ── Provisão de documentação da venda ──
// Parte do que o comprador paga fica reservada para a documentação (ITBI,
// cartório, registro). As despesas saem dela; no acerto, a sobra é devolvida
// ao comprador ou a falta vira um complemento a receber. Fica na venda:
// `provisaoDoc` (valor) e `provisaoMovs` [{ id, tipo, descricao, valor, data }],
// tipo despesa | devolucao | complemento. Não entra no custo da obra.
const CR_MOV_DA_PROVISAO = { despesa: "Despesa", devolucao: "Devolvido ao comprador", complemento: "Complemento do comprador" };
function provisaoDaVenda(venda) {
  const v = venda || {};
  const movs = (v.provisaoMovs || []).filter(Boolean).slice().sort((a, b) => String(a.data || "").localeCompare(String(b.data || "")));
  const soma = (t) => crCent(movs.filter((m) => m.tipo === t).reduce((x, m) => x + (Number(m.valor) || 0), 0));
  const valor = crCent(Number(v.provisaoDoc) || 0);
  const gasto = soma("despesa"), devolvido = soma("devolucao"), complemento = soma("complemento");
  return { valor, gasto, devolvido, complemento, saldo: crCent(valor + complemento - gasto - devolvido), movs };
}
// ── Projeção de venda de uma unidade ainda disponível ───────────
// O que se espera vender: quando, por quanto e como o dinheiro entra
// (sinal, parcelas, financiamento). Não cria contas: vira a "venda futura"
// do recebimento mês a mês (e da prestação de contas), e o preço da
// unidade a vender no resultado. Registrada a venda de verdade, sai.
function planoDaProjecao(f) {
  const d = f || {};
  const valor = crCent(crValor(d.valor));
  if (!(valor > 0)) return { erro: "Informe o valor previsto da venda." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(d.data || ""))) return { erro: "Informe a data prevista da venda." };
  const sinais = (d.sinais || []).filter((x) => x && !x.contaId).map((x) => ({ valor: crCent(crValor(x.valor)), data: String(x.data || "") })).filter((x) => x.valor > 0);
  for (const x of sinais) if (!/^\d{4}-\d{2}-\d{2}$/.test(x.data)) return { erro: "Informe a data de cada sinal." };
  const gp = gruposDeParcelas(d);
  if (gp.erro) return { erro: gp.erro };
  if (gp.n > 0 && !/^\d{4}-\d{2}-\d{2}$/.test(String(d.primeiroVencimento || ""))) return { erro: "Informe o 1º vencimento das parcelas." };
  const fin = crCent(crValor(d.financiamento));
  if (fin > 0 && !/^\d{4}-\d{2}-\d{2}$/.test(String(d.dataFinanciamento || ""))) return { erro: "Informe a data prevista da liberação do financiamento." };
  const soma = crCent(sinais.reduce((t, x) => t + x.valor, 0) + gp.total + fin);
  // sem forma de pagamento: o valor inteiro entra na data prevista
  const parcelas = [];
  if (soma === 0) parcelas.push({ parte: "venda", valor, vencimento: d.data });
  else {
    const conf = conferenciaDaVenda(soma, valor, 0, 0);
    if (conf.faltam > 0) return { erro: `Sinal + parcelas + financiamento dão ${crBRL(soma)}; a venda prevista é ${crBRL(valor)} — faltam ${crBRL(conf.faltam)}.` };
    sinais.forEach((x) => parcelas.push({ parte: "sinal", valor: x.valor, vencimento: x.data }));
    for (const g of gp.grupos) for (let k = g.de; k <= g.ate; k++) parcelas.push({ parte: "parcela", valor: g.valor, vencimento: crSomarMeses(d.primeiroVencimento, k - 1), parcela: k, de: gp.n });
    if (fin > 0) parcelas.push({ parte: "financiamento", valor: fin, vencimento: d.dataFinanciamento });
  }
  const interessado = String(d.comprador || "").trim();
  return { projecao: { data: d.data, valor, ...(interessado ? { interessado } : {}),
    sinais, grupos: gp.grupos.map((g) => ({ ate: g.ate, valor: g.valor })), primeiroVencimento: d.primeiroVencimento || "",
    financiamento: fin, dataFinanciamento: fin > 0 ? d.dataFinanciamento : "", parcelas,
    ...(String(d.observacao || "").trim() ? { observacao: String(d.observacao).trim() } : {}) } };
}
function obraComProjecao(obra, unidadeId, projecao) {
  const o = obra || {};
  return { ...o, unidadesVenda: unidadesDaObra(o).map((u) => {
    if (u.id !== unidadeId) return u;
    const { projecao: _p, ...sem } = u;
    return projecao ? { ...sem, projecao } : sem;
  }) };
}
// O comentário da venda e o contrato ainda sem assinatura: as parcelas
// que faltam receber dela entram como "contrato a assinar".
function obraComNotaDaVenda(obra, vendaId, nota) {
  const n = nota || {};
  return obraComVendaAlterada(obra, vendaId, (v) => {
    const { observacao: _o, contratoPendente: _c, ...sem } = v;
    const obs = String(n.observacao || "").trim();
    return { ...sem, ...(obs ? { observacao: obs } : {}), ...(n.contratoPendente ? { contratoPendente: true } : {}) };
  });
}
// Mudar a data de um recebimento da venda ainda não recebido (o sinal, uma
// parcela, a liberação do financiamento): só o vencimento muda, com o
// registro do que era. O recebido não se mexe por aqui — desfaz e recebe de novo.
function obraComNovoVencimentoDaVenda(obra, contaId, novaData, quem, agoraIso) {
  const o = obra || {};
  const d = String(novaData || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return { erro: "Informe a nova data." };
  const c = (o.contasPagar || []).find((x) => x && x.id === contaId);
  if (!c || !c.vendaId) return { erro: "Recebimento não encontrado." };
  if (c.pago) return { erro: "Já recebido: desfaça o recebimento antes de mudar a data." };
  const antes = String(c.vencimento || "").slice(0, 10);
  if (antes === d) return { obra: o, mudou: false };
  const br = (x) => (x ? x.split("-").reverse().join("/") : "sem data");
  const linha = { em: agoraIso || new Date().toISOString(), ato: "editada", por: String(quem || "").trim(), detalhe: `vencimento ${br(antes)} → ${br(d)}` };
  const nova = { ...c, vencimento: d, registros: [...(c.registros || []), linha] };
  return { obra: { ...o, contasPagar: (o.contasPagar || []).map((x) => (x && x.id === contaId ? nova : x)) }, mudou: true };
}
function obraComVendaAlterada(obra, vendaId, fn) {
  const o = obra || {};
  return { ...o, vendas: vendasDaObra(o).map((v) => (v.id === vendaId ? fn(v) : v)) };
}
function obraComProvisao(obra, vendaId, valor) {
  const n = crCent(crValor(valor));
  return obraComVendaAlterada(obra, vendaId, (v) => {
    const { provisaoDoc: _p, ...resto } = v;
    return n > 0 ? { ...resto, provisaoDoc: n } : resto;
  });
}
function obraComDespesaDaProvisao(obra, vendaId, mov) {
  return obraComVendaAlterada(obra, vendaId, (v) => ({ ...v, provisaoMovs: (v.provisaoMovs || []).concat([mov]) }));
}
// Acerto com o comprador: a sobra volta para ele; a falta ele complementa
// (vira um recebimento da venda, como as parcelas).
function acertoDaProvisao(obra, vendaId, ctx) {
  const o = ctx || {};
  const venda = vendasDaObra(obra).find((v) => v.id === vendaId);
  if (!venda) return { erro: "Venda não encontrada." };
  const p = provisaoDaVenda(venda);
  if (Math.abs(p.saldo) < 0.005) return { erro: "A provisão já está zerada." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(o.data || ""))) return { erro: "Informe a data." };
  const id = o.novoId ? o.novoId() : "pm" + Date.now().toString(36);
  const agora = o.agora || new Date().toISOString();
  if (p.saldo > 0) {
    const mov = { id, tipo: "devolucao", descricao: "Devolução ao comprador", valor: p.saldo, data: o.data, em: agora, por: o.quem || "",
      ...(o.contaBancariaId ? { contaBancariaId: o.contaBancariaId } : {}) };
    return { obra: obraComDespesaDaProvisao(obra, vendaId, mov) };
  }
  const un = unidadesDaObra(obra).find((u) => u.id === venda.unidadeId) || {};
  const contaId = o.novoId ? o.novoId() : id + "c";
  const conta = { id: contaId, obraId: o.obraId || (obra || {}).id || "", origem: "avulsa",
    descricao: `${un.nome || "Unidade"} · ${CR_PARTES_DA_VENDA.complemento}`, favorecido: venda.comprador,
    contaId: "documentacao_comprador", etapa: "outros", valor: crCent(-p.saldo), vencimento: o.data, pago: false, pagoEm: "", valorPago: "",
    vendaId, parteVenda: "complemento", criadoEm: agora,
    registros: [{ em: agora, ato: "criada", por: o.quem || "", detalhe: "complemento da provisão de documentação" }] };
  const mov = { id, tipo: "complemento", descricao: "Complemento do comprador", valor: crCent(-p.saldo), data: o.data, contaId, em: agora, por: o.quem || "" };
  const comMov = obraComDespesaDaProvisao(obra, vendaId, mov);
  return { obra: { ...comMov, contasPagar: (comMov.contasPagar || []).concat([conta]) } };
}
// Tirar um lançamento da provisão; o complemento só sai se ainda não foi recebido.
function obraSemMovDaProvisao(obra, vendaId, movId) {
  const venda = vendasDaObra(obra).find((v) => v.id === vendaId);
  const mov = venda && (venda.provisaoMovs || []).find((m) => m && m.id === movId);
  if (!mov) return { erro: "Lançamento não encontrado." };
  let contas = (obra || {}).contasPagar || [];
  if (mov.contaId) {
    const c = contas.find((x) => x && x.id === mov.contaId);
    if (c && c.pago) return { erro: "O complemento já foi recebido: desfaça o recebimento antes." };
    contas = contas.filter((x) => !(x && x.id === mov.contaId));
  }
  const nova = obraComVendaAlterada(obra, vendaId, (v) => ({ ...v, provisaoMovs: (v.provisaoMovs || []).filter((m) => m && m.id !== movId) }));
  return { obra: { ...nova, contasPagar: contas } };
}
// O quadro das unidades: a venda de cada uma, o recebido e o que falta.
function resumoDasVendas(obra) {
  const contas = (obra || {}).contasPagar || [];
  const vendas = vendasDaObra(obra);
  const linhas = unidadesDaObra(obra).map((u) => {
    const v = vendas.find((x) => x.unidadeId === u.id) || null;
    const cs = v ? contasDaVenda(contas, v.id) : [];
    const recebido = crCent(cs.filter((c) => c.pago).reduce((t, c) => t + (Number(c.valorPago) || Number(c.valor) || 0), 0));
    const aReceber = crCent(cs.filter((c) => !c.pago).reduce((t, c) => t + (Number(c.valor) || 0), 0));
    return { unidade: u, venda: v, contas: cs, recebido, aReceber, estimado: crCent(crValor(u.precoEstimado)) };
  });
  const soma = (k) => crCent(linhas.reduce((t, l) => t + (Number(l[k]) || 0), 0));
  return { linhas, unidades: linhas.length, vendidas: linhas.filter((l) => l.venda).length,
    estimado: soma("estimado"), vendido: crCent(linhas.reduce((t, l) => t + (l.venda ? l.venda.valor : 0), 0)),
    descontos: crCent(linhas.reduce((t, l) => t + (l.venda ? Number(l.venda.desconto) || 0 : 0), 0)),
    recebido: soma("recebido"), aReceber: soma("aReceber") };
}
function crBRL(v) { return "R$ " + crCent(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

// ── Resultado do empreendimento (P&L) ──────────────────────────
// Outra pergunta que o Físico-Financeiro: lá é "gastei mais ou menos que o
// planejado"; aqui é "o empreendimento dá lucro". Por competência:
//   receita = as vendas pelo contrato (sem a provisão de documentação, que é
//             do comprador) + as unidades a vender pelo preço estimado + os
//             juros/correção das parcelas (receita financeira);
//   custo   = por grupo, o maior entre o estimado e o já incorrido (toda conta
//             lançada na obra, paga ou a pagar — a compra no cartão inteira);
//   por unidade, o custo rateado pela área (sem área, em partes iguais).
const CR_GRUPOS_DO_CUSTO = [["terreno", "Terreno"], ["materiais", "Material & insumos"],
  ["maoDeObra", "Mão de obra & prestadores"], ["servicos", "Serviços & taxas"], ["outros", "Outros custos"]];
// Os lançamentos e as estimativas que entram no custo, cada um com o grupo. O
// quadro e a janela "o que compõe" leem daqui: o total é sempre o mesmo.
function custosDoResultado(obra, ctx) {
  const c = ctx || {}, plano = c.plano || [];
  const conta = (id) => plano.find((p) => p && p.id === id) || {};
  const doCusto = (id) => { const g = conta(id).grupo || ""; return g === "receitas" || g === "excluidas" ? "" : (CR_GRUPOS_DO_CUSTO.some(([x]) => x === g) ? g : "outros"); };
  const lancados = [], estimados = [];
  for (const ct of (obra || {}).contasPagar || []) {
    if (!ct || ct.vendaId || ct.contaId === "documentacao_comprador") continue;
    const g = doCusto(ct.contaId);
    if (g) lancados.push({ grupo: g, contaId: ct.contaId || "", valor: ct.pago ? (Number(ct.valorPago) || Number(ct.valor) || 0) : (Number(ct.valor) || 0), c: ct });
  }
  const est = c.estimativaPorConta || {};
  for (const k of Object.keys(est)) { const g = doCusto(k); if (g) estimados.push({ grupo: g, contaId: k, valor: Number(est[k]) || 0 }); }
  return { lancados, estimados, nomeDaConta: (id) => conta(id).nome || (id ? String(id) : "Sem conta contábil") };
}
function resultadoDoEmpreendimento(obra, ctx) {
  const o = obra || {};
  const incorrido = {}, estimado = {}, base = custosDoResultado(o, ctx);
  for (const x of base.lancados) incorrido[x.grupo] = crCent((incorrido[x.grupo] || 0) + x.valor);
  for (const x of base.estimados) estimado[x.grupo] = crCent((estimado[x.grupo] || 0) + x.valor);
  const grupos = CR_GRUPOS_DO_CUSTO.map(([id, nome]) => {
    const i = incorrido[id] || 0, e = estimado[id] || 0;
    return { id, nome, incorrido: i, estimado: e, previsto: crCent(Math.max(i, e)) };
  }).filter((g) => g.incorrido || g.estimado);
  const soma = (k) => crCent(grupos.reduce((t, g) => t + g[k], 0));
  const custo = { incorrido: soma("incorrido"), estimado: soma("estimado"), previsto: soma("previsto") };
  const vendas = vendasDaObra(o);
  const unidades = unidadesDaObra(o);
  const areas = unidades.map((u) => crValor(u.area));
  const comArea = areas.length && areas.every((a) => a > 0);
  const somaArea = comArea ? areas.reduce((t, a) => t + a, 0) : unidades.length;
  const linhas = unidades.map((u, i) => {
    const v = vendas.find((x) => x.unidadeId === u.id) || null;
    const peso = somaArea ? (comArea ? areas[i] : 1) / somaArea : 0;
    const preco = v ? crCent(v.valor) : crCent((u.projecao && u.projecao.valor) || crValor(u.precoEstimado));
    const desconto = v ? crCent(Number(v.desconto) || 0) : 0;
    const juros = v ? crCent(Number(v.juros) || 0) : 0;
    const custoU = crCent(custo.previsto * peso);
    const liquido = crCent(preco - desconto + juros);
    const res = crCent(liquido - custoU);
    return { unidade: u, venda: v, preco, desconto, juros, custo: custoU, resultado: res, margem: liquido > 0 ? res / liquido : null, peso };
  });
  const receita = {
    vendida: crCent(linhas.filter((l) => l.venda).reduce((t, l) => t + l.preco, 0)),
    estoque: crCent(linhas.filter((l) => !l.venda).reduce((t, l) => t + l.preco, 0)),
    juros: crCent(linhas.reduce((t, l) => t + l.juros, 0)),
    descontos: crCent(linhas.reduce((t, l) => t + l.desconto, 0)),
  };
  receita.total = crCent(receita.vendida - receita.descontos + receita.estoque + receita.juros);
  const resultado = crCent(receita.total - custo.previsto);
  const vend = linhas.filter((l) => l.venda);
  const rv = crCent(vend.reduce((t, l) => t + l.preco - l.desconto + l.juros, 0));
  const cv = crCent(vend.reduce((t, l) => t + l.custo, 0));
  return {
    grupos, custo, receita, unidades: linhas,
    resultado: { valor: resultado, margem: receita.total > 0 ? resultado / receita.total : null },
    vendidas: { quantas: vend.length, receita: rv, custo: cv, resultado: crCent(rv - cv), margem: rv > 0 ? (rv - cv) / rv : null },
    executado: custo.previsto > 0 ? custo.incorrido / custo.previsto : null,
    rateio: comArea ? "área" : "partes iguais",
  };
}

// ── O que compõe um número do resultado ────────────────────────
// Dois cliques num valor da tela abrem o que o forma. `alvo`:
//   { receita: "vendida" | "descontos" | "estoque" | "juros" | "total" }
//   { grupo, coluna: "previsto" | "estimado" | "incorrido" }
//   { custo: "previsto" | "estimado" | "incorrido" } · { resultado: true }
//   { unidade, coluna: "receita" | "custo" | "resultado" }
// Devolve { titulo, sub, total, nota, linhas: [{ nome, detalhe, data, valor, abre }],
// contas } — `contas` só no previsto de um grupo: cada conta contábil com o
// estimado, o lançado e os lançamentos dela. `abre` é o alvo de dentro.
function composicaoDoResultado(obra, ctx, alvo) {
  const a = alvo || {}, r = resultadoDoEmpreendimento(obra, ctx), b = custosDoResultado(obra, ctx);
  const soma = (l) => crCent(l.reduce((t, x) => t + (Number(x.valor) || 0), 0));
  const dinJ = (v) => crBRL(v).replace(" ", "\u00a0");
  const br = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d || "")); return m ? `${m[3]}/${m[2]}/${m[1]}` : ""; };
  const COL = { previsto: "previsto", estimado: "estimado", incorrido: "já lançado" };
  const fim = (x) => ({ sub: "", nota: "", ...x, total: x.total != null ? x.total : soma(x.linhas) });
  const doLancamento = (x, comConta) => {
    const c = x.c, quando = c.pago ? c.pagoEm || c.vencimento : c.vencimento;
    return { id: c.id, data: String(quando || "").slice(0, 10), nome: c.descricao || c.servico || "(sem descrição)", valor: crCent(x.valor),
      detalhe: [comConta ? b.nomeDaConta(x.contaId) : "", c.favorecido && c.favorecido !== c.descricao ? c.favorecido : "",
        c.pago ? `pago em ${br(quando) || "—"}` : `a pagar${br(c.vencimento) ? `, vence ${br(c.vencimento)}` : ""}`].filter(Boolean).join(" · "), conta: c };
  };
  const porData = (l) => l.sort((x, y) => String(x.data || "9").localeCompare(String(y.data || "9")) || Math.abs(y.valor) - Math.abs(x.valor));
  const itens = ((obra || {}).estimativaPL || []).filter(Boolean);
  // a estimativa da conta: item a item quando os itens fecham com ela
  const doEstimado = (e, comConta) => {
    const meus = itens.filter((i) => (i.contaId || "mo_diversos") === e.contaId && Number(i.valor)), nome = b.nomeDaConta(e.contaId);
    if (!meus.length || Math.abs(soma(meus) - crCent(e.valor)) > 0.005) return [{ nome, detalhe: "", valor: crCent(e.valor) }];
    return meus.map((i) => { const d = String(i.descricao || i.observacao || "").trim(); return { nome: d && d !== nome ? d : nome, detalhe: comConta && d && d !== nome ? nome : "", valor: crCent(Number(i.valor)) }; });
  };
  if (a.grupo) {
    const g = r.grupos.find((x) => x.id === a.grupo); if (!g) return null;
    const lan = b.lancados.filter((x) => x.grupo === g.id), est = b.estimados.filter((x) => x.grupo === g.id && x.valor), col = a.coluna || "previsto";
    if (col === "incorrido") return fim({ titulo: g.nome, sub: COL[col], linhas: porData(lan.map((x) => doLancamento(x, true))), nota: "Toda conta lançada na obra neste grupo, paga ou a pagar. A compra no cartão conta inteira." });
    if (col === "estimado") return fim({ titulo: g.nome, sub: COL[col], linhas: est.flatMap((e) => doEstimado(e, true)).sort((x, y) => y.valor - x.valor), nota: "Vem do Físico-Financeiro → Preencher." });
    const ids = [...new Set([...est.map((x) => x.contaId), ...lan.map((x) => x.contaId)])];
    const contas = ids.map((id) => { const l = porData(lan.filter((x) => x.contaId === id).map((x) => doLancamento(x, false))), e = est.filter((x) => x.contaId === id); return { id, nome: b.nomeDaConta(id), estimado: soma(e), incorrido: soma(l), lancamentos: l }; })
      .sort((x, y) => Math.max(y.estimado, y.incorrido) - Math.max(x.estimado, x.incorrido));
    const passou = g.incorrido > g.estimado;
    return { titulo: g.nome, sub: COL[col], total: g.previsto, estimado: g.estimado, incorrido: g.incorrido, falta: crCent(g.estimado - g.incorrido), vale: passou ? "incorrido" : "estimado", linhas: [], contas,
      nota: passou ? "O previsto é o maior entre o estimado e o já lançado. Aqui o lançado passou da estimativa, então vale o lançado." : "O previsto é o maior entre o estimado e o já lançado. Aqui vale o estimado: o que falta lançar ainda deve ser gasto." };
  }
  if (a.custo) return fim({ titulo: "Custo total", sub: COL[a.custo], linhas: r.grupos.map((g) => ({ nome: g.nome, detalhe: a.custo === "previsto" ? `estimado ${dinJ(g.estimado)} · lançado ${dinJ(g.incorrido)}` : "", valor: g[a.custo], abre: { grupo: g.id, coluna: a.custo } })).filter((x) => x.valor) });
  const vend = r.unidades.filter((l) => l.venda), quem = (l) => [l.venda.comprador || "", br(l.venda.data)].filter(Boolean).join(" · ");
  const u = a.unidade ? r.unidades.find((l) => l.unidade.id === a.unidade) : null;
  if (a.unidade) {
    if (!u) return null; const nome = u.unidade.nome;
    const receita = [{ nome: u.venda ? "Preço da venda" : u.unidade.projecao && u.unidade.projecao.valor ? "Venda projetada" : "Preço estimado", detalhe: u.venda ? quem(u) : "", valor: u.preco },
      ...(u.desconto ? [{ nome: "Desconto na venda", detalhe: "", valor: -u.desconto }] : []), ...(u.juros ? [{ nome: "Juros/correção das parcelas", detalhe: "", valor: u.juros }] : [])];
    if (a.coluna === "receita") return fim({ titulo: nome, sub: "receita", linhas: receita });
    if (a.coluna === "custo") {
      const linhas = r.grupos.map((g) => ({ nome: g.nome, detalhe: `${(u.peso * 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}% de ${dinJ(g.previsto)}`, valor: crCent(g.previsto * u.peso), abre: { grupo: g.id, coluna: "previsto" } }));
      const dif = crCent(u.custo - soma(linhas)); if (dif && linhas.length) linhas[linhas.length - 1].valor = crCent(linhas[linhas.length - 1].valor + dif); // centavos do rateio
      return fim({ titulo: nome, sub: "custo", linhas, nota: `O custo do empreendimento é rateado por ${r.rateio}${r.rateio === "área" ? " das unidades" : " entre as unidades"}.` });
    }
    return fim({ titulo: nome, sub: "resultado", linhas: [{ nome: "Receita", detalhe: "", valor: soma(receita), abre: { unidade: a.unidade, coluna: "receita" } }, { nome: "Custo", detalhe: `rateado por ${r.rateio}`, valor: -u.custo, abre: { unidade: a.unidade, coluna: "custo" } }] });
  }
  if (a.resultado) return fim({ titulo: "Resultado", sub: "previsto", linhas: [{ nome: "Receita total", detalhe: "", valor: r.receita.total, abre: { receita: "total" } }, { nome: "Custo total previsto", detalhe: "", valor: -r.custo.previsto, abre: { custo: "previsto" } }] });
  if (a.receita === "vendida") return fim({ titulo: "Vendas contratadas", sub: "pelo contrato", linhas: vend.map((l) => ({ nome: l.unidade.nome, detalhe: quem(l), valor: l.preco })), nota: "O preço do contrato, antes do desconto. A provisão de documentação não entra: é do comprador." });
  if (a.receita === "descontos") return fim({ titulo: "Descontos de venda", linhas: vend.filter((l) => l.desconto).map((l) => ({ nome: l.unidade.nome, detalhe: quem(l), valor: -l.desconto })) });
  if (a.receita === "juros") return fim({ titulo: "Receita financeira", sub: "juros/correção das parcelas", linhas: vend.filter((l) => l.juros).map((l) => ({ nome: l.unidade.nome, detalhe: quem(l), valor: l.juros })), nota: "O que o comprador paga acima do preço, por parcelar." });
  if (a.receita === "estoque") return fim({ titulo: "Unidades a vender", sub: "preço estimado", linhas: r.unidades.filter((l) => !l.venda).map((l) => { const p = l.unidade.projecao; return { nome: l.unidade.nome, detalhe: p && p.valor ? `venda projetada${br(p.data) ? ` para ${br(p.data)}` : ""}` : "preço estimado da unidade", valor: l.preco }; }) });
  if (a.receita === "total") return fim({ titulo: "Receita total", sub: "VGV", linhas: [{ nome: "Vendas contratadas", valor: r.receita.vendida, abre: { receita: "vendida" } }, { nome: "Descontos de venda", valor: -r.receita.descontos, abre: { receita: "descontos" } },
    { nome: "Unidades a vender (preço estimado)", valor: r.receita.estoque, abre: { receita: "estoque" } }, { nome: "Receita financeira (juros/correção)", valor: r.receita.juros, abre: { receita: "juros" } }].filter((x) => x.valor) });
  return null;
}

// ── Procura: os cadastros do site (as simulações) ──────────────
// Do CSV exportado do site fica só a contagem: quantos se cadastraram em cada
// dia e em que situação estão (nova, enviada, contratada…). Nome, telefone e
// renda não entram no VICKE.
const PROCURA_ORDEM = ["Nova", "Simulada", "Enviada", "Proposta gerada", "Contratada", "Não qualificado"];
function procuraSemAcento(t) { return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim(); }
function procuraDoCsv(texto) {
  const linhas = String(texto || "").replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  if (linhas.length < 2) return { erro: "O arquivo está vazio." };
  const sep = (linhas[0].match(/;/g) || []).length >= (linhas[0].match(/,/g) || []).length ? ";" : ",";
  const cortar = (l) => l.split(sep).map((x) => x.replace(/^"|"$/g, "").trim());
  const cab = cortar(linhas[0]).map(procuraSemAcento);
  const iS = cab.indexOf("status"), iD = cab.indexOf("cadastro");
  if (iS < 0 || iD < 0) return { erro: "Não achei as colunas Status e Cadastro. Use o arquivo de simulações exportado do site." };
  const dias = {};
  let total = 0, ignoradas = 0;
  for (const l of linhas.slice(1)) {
    const c = cortar(l);
    const m = String(c[iD] || "").match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (!m) { ignoradas += 1; continue; }
    const iso = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    const bruto = String(c[iS] || "").trim() || "Nova";
    const status = PROCURA_ORDEM.find((x) => procuraSemAcento(x) === procuraSemAcento(bruto)) || bruto;
    const d = dias[iso] || (dias[iso] = {});
    d[status] = (d[status] || 0) + 1;
    total += 1;
  }
  if (!total) return { erro: "Nenhum cadastro com data no arquivo." };
  const chaves = Object.keys(dias).sort();
  return { dias, total, de: chaves[0], ate: chaves[chaves.length - 1], ignoradas };
}
// O resumo: o dia a dia (com os dias sem cadastro, para a curva), o
// acumulado, o mês, a situação e os números de destaque.
function procuraResumo(procura) {
  const p = procura || {};
  const dias = p.dias || {};
  const chaves = Object.keys(dias).filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k)).sort();
  if (!chaves.length) return null;
  const somaDia = (k) => Object.values(dias[k] || {}).reduce((t, n) => t + (Number(n) || 0), 0);
  const serie = [];
  let acum = 0;
  for (let t = new Date(chaves[0] + "T12:00:00Z"), fim = new Date(chaves[chaves.length - 1] + "T12:00:00Z"); t <= fim; t = new Date(t.getTime() + 86400000)) {
    const iso = t.toISOString().slice(0, 10), n = somaDia(iso);
    acum += n;
    serie.push({ iso, n, acumulado: acum });
  }
  const porStatus = {};
  for (const k of chaves) for (const [st, n] of Object.entries(dias[k] || {})) porStatus[st] = (porStatus[st] || 0) + (Number(n) || 0);
  const ordem = Object.keys(porStatus).sort((a, b) => {
    const ia = PROCURA_ORDEM.indexOf(a), ib = PROCURA_ORDEM.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
  });
  const meses = [];
  for (const d of serie) {
    const m = d.iso.slice(0, 7);
    const ult = meses[meses.length - 1];
    if (!ult || ult.mes !== m) meses.push({ mes: m, n: d.n, acumulado: d.acumulado });
    else { ult.n += d.n; ult.acumulado = d.acumulado; }
  }
  const melhor = serie.reduce((b, d) => (d.n > b.n ? d : b), serie[0]);
  const ultimos = (q) => serie.slice(-q).reduce((t, d) => t + d.n, 0);
  return { total: acum, de: serie[0].iso, ate: serie[serie.length - 1].iso, serie, meses,
    porStatus: ordem.map((st) => ({ status: st, n: porStatus[st] })), melhorDia: melhor, ultimos7: ultimos(7), ultimos14: ultimos(14),
    enviadoEm: p.enviadoEm || "", arquivo: p.arquivo || "" };
}

// ── A receber: fim da parte pura ───────────────────────────────

const CR_ORIGENS = [
  ["", "Todos"], ["projeto", "Projetos"], ["obra", "Gerenciamento"], ["venda", "Vendas"], ["outro", "Outras"],
];
const CR_ROTULO_ORIGEM = { projeto: "Projeto", obra: "Gerenciamento", venda: "Venda", outro: "Receita" };

function ContasAReceber({ data, save, aoAbrirObra }) {
  const S = typeof EF_ESTILO !== "undefined" ? EF_ESTILO : {};
  const [filtro, setFiltro] = useState("");
  // os quadros do topo e a barra clicada no gráfico filtram a lista, como no
  // Contas a pagar da obra
  const [quadro, setQuadro] = useState("aPagar");
  const [mesGrafico, setMesGrafico] = useState("");
  const [abrindo, setAbrindo] = useState("");
  const [dia, setDia] = useState("");
  const [valor, setValor] = useState("");
  const [erro, setErro] = useState("");
  const [novo, setNovo] = useState(null);
  const [estreito, setEstreito] = useState(typeof window !== "undefined" && window.innerWidth < 640);
  useEffect(() => {
    const f = () => setEstreito(window.innerWidth < 640);
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);
  const perm = typeof getPermissoes === "function" ? getPermissoes("financeiro") : { podeEditar: true, podeExcluir: true };
  const hoje = crHoje();
  const quem = typeof nomeDeQuem === "function" ? nomeDeQuem(perm.usuario) : ((perm.usuario && perm.usuario.nome) || "");
  const fechamentos = typeof fechamentosDoEscritorio === "function" ? fechamentosDoEscritorio(data) : {};
  const todos = itensAReceber(data, { comRecebidos: true });
  const noQuadro = (i) => (typeof efPassaNoFluxo === "function"
    ? efPassaNoFluxo({ vencimento: i.vencimento, pago: i.recebido }, quadro, mesGrafico, hoje) : !i.recebido);
  const itens = todos.filter((i) => (!filtro || i.origem === filtro) && noQuadro(i));
  // a permuta não é dinheiro: fica fora do fluxo de caixa
  const contasDoFluxo = todos.filter((i) => !i.permuta).map((i) => ({ vencimento: i.vencimento, valor: i.valor, pago: i.recebido, valorPago: i.valor }));
  const dinheiro = (v) => (typeof efDinheiro === "function" ? efDinheiro(v) : "R$ " + crCent(v).toFixed(2).replace(".", ","));
  const novoId = () => (typeof uid === "function" ? uid() : "r" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5));
  const numeroDoc = (lista) => (typeof proximaReferencia === "function" ? proximaReferencia((data || {}).obras || [], lista.filter((x) => x && x.tipo === "escritorio")) : "");
  const gravar = (lancamentos) => Promise.resolve(save({ ...data, lancamentos })).catch(console.error);

  const abrir = (it) => {
    setAbrindo(it.id); setErro("");
    setDia(it.vencimento && it.vencimento <= hoje ? it.vencimento : hoje);
    setValor(crCent(it.valor).toFixed(2).replace(".", ","));
  };
  const fechar = () => { setAbrindo(""); setErro(""); };

  function receber(it, usarLancamentoId) {
    setErro("");
    const lancs = (data || {}).lancamentos || [];
    if (it.origem === "projeto" && it.permuta) {
      // a entrega da permuta para o escritório: custo na conta escolhida e a
      // receita do projeto, fora da conta (a da obra é a baixa lá)
      const orc = (((data || {}).orcamentosProjeto) || []).find((o) => o && o.id === it.parcela.orcId);
      const r = typeof lancamentosDaEntregaNoEscritorio === "function" && orc
        ? lancamentosDaEntregaNoEscritorio(orc, it.parcela.numero, { data: dia, valor }, { clientes: (data || {}).clientes || [],
          lancamentos: lancs.filter((x) => x && x.tipo === "escritorio"), fechamentos, novoId, numeroDoc: (l) => numeroDoc(l), agora: new Date().toISOString() })
        : { erro: "Indisponível." };
      if (r.erro) { setErro(r.erro); return; }
      gravar(lancs.concat(r.lancamentos)); fechar();
      if (typeof toast !== "undefined" && toast.sucesso) toast.sucesso("Permuta entregue · custo e receita do projeto lançados, fora da conta");
      return;
    }
    if (it.origem === "projeto") {
      if (usarLancamentoId) {
        const r = ligarParcelaDeProjeto(lancs, it.parcela, usarLancamentoId, { fechamentos });
        if (r.erro) { setErro(r.erro); return; }
        gravar(r.lancamentos); fechar(); return;
      }
      if (typeof lancamentosDaParcelaRecebida !== "function") { setErro("Indisponível."); return; }
      const r = lancamentosDaParcelaRecebida(it.parcela, dia, valor, { lancamentos: lancs.filter((x) => x && x.tipo === "escritorio"),
        fechamentos, novoId, numeroDoc: (l) => numeroDoc(l), agora: new Date().toISOString() });
      if (r.erro) { setErro(r.erro); return; }
      gravar(lancs.concat(r.lancamentos)); fechar();
      if (typeof toast !== "undefined" && toast.sucesso) toast.sucesso("Recebimento lançado em Receita de projetos");
      return;
    }
    const r = receberContaAReceber(lancs, it.id, dia, valor, { fechamentos, novoId, numeroDoc, quem, usarLancamentoId });
    if (r.erro) { setErro(r.erro); return; }
    gravar(r.lancamentos); fechar();
    if (typeof toast !== "undefined" && toast.sucesso) toast.sucesso(r.falta > 0 ? `Recebido · ${dinheiro(r.falta)} continua a receber` : "Recebimento lançado");
  }
  async function desfazer(it) {
    const ok = await dialogo.confirmar({ titulo: "Desfazer este recebimento?",
      mensagem: it.conta && it.conta.lancamentoExistente
        ? "A conta volta a ficar a receber. O lançamento do extrato continua no escritório."
        : "A conta volta a ficar a receber e o lançamento que o recebimento criou sai do escritório.",
      confirmar: "Desfazer" });
    if (!ok) return;
    const r = desfazerRecebimento((data || {}).lancamentos || [], it.id, { fechamentos });
    if (r.erro) { dialogo.alertar({ titulo: "Não deu para desfazer", mensagem: r.erro, tipo: "aviso" }); return; }
    gravar(r.lancamentos);
  }
  async function excluir(it) {
    const irmas = ((data || {}).lancamentos || []).filter((x) => x && x.tipo === "receber" && x.grupoReceber === it.conta.grupoReceber && !x.recebido);
    const ok = await dialogo.confirmar({ titulo: "Excluir conta a receber?",
      mensagem: irmas.length > 1 ? `Só esta parcela (${it.rotulo}) sai. As outras ${irmas.length - 1} em aberto continuam.` : "A conta sai da lista.",
      confirmar: "Excluir", destrutivo: true });
    if (!ok) return;
    gravar(((data || {}).lancamentos || []).filter((x) => !(x && x.id === it.id)));
  }

  const btn = { ...(S.btnSec || {}), padding: "5px 12px", fontSize: 12 };
  const chip = (on) => ({ font: "inherit", fontSize: 12.5, padding: "5px 12px", borderRadius: 999, cursor: "pointer",
    border: `1px solid ${on ? "#0474f4" : "rgba(38,36,33,0.16)"}`, background: on ? "#eef5ff" : "#fff", color: on ? "#0474f4" : "#262421" });
  const porMes = {};
  for (const it of itens) { const k = (it.vencimento || "").slice(0, 7) || "sem data"; (porMes[k] = porMes[k] || []).push(it); }
  const nomeMes = (k) => (k === "sem data" ? "Sem data" : (typeof mesAnoPorExtenso === "function" ? mesAnoPorExtenso(k) : k));

  return (
    <div data-vk-a-receber-tela style={{ display: "grid", gap: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 700 }}>Contas a receber</div>
          <div style={{ fontSize: 12.5, color: "#6b7280" }}>Projetos ganhos, honorários de gerenciamento, vendas de empreendimento e outras receitas</div>
        </div>
        {perm.podeEditar !== false && !novo && (
          <button type="button" data-vk-nova-receber style={S.btn} onClick={() => setNovo({ tipo: "venda", empreendimentoId: "", cliente: "", descricao: "",
            valorTotal: "", entrada: "", dataEntrada: hoje, nParcelas: "", primeiroVencimento: crSomarMeses(hoje, 1), contaId: "rec_comissoes", unidadeId: "escritorio" })}>
            + Nova conta a receber
          </button>
        )}
      </div>

      {novo && <NovaContaAReceber data={data} f={novo} setF={setNovo} estreito={estreito}
        aoSalvar={(f) => {
          const r = novasContasAReceber(f, { clientes: (data || {}).clientes || [], novoId, quem });
          if (r.erro) return r;
          gravar(((data || {}).lancamentos || []).concat(r.contas));
          setNovo(null);
          if (typeof toast !== "undefined" && toast.sucesso) toast.sucesso(`${r.contas.length} ${r.contas.length === 1 ? "conta a receber criada" : "contas a receber criadas"}`);
          return { ok: true };
        }} />}

      {typeof FluxoDoEscritorio === "function" && (
        <FluxoDoEscritorio contas={contasDoFluxo} tipo="receber" filtro={quadro} aoFiltrar={setQuadro} mes={mesGrafico} aoEscolherMes={setMesGrafico}
          hoje={hoje} subPago="já entrou no banco" subTotal="recebido + a receber" uid="escritorio-receber" />
      )}

      <div data-vk-mantem-mes="1" style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
        {CR_ORIGENS.map(([k, r]) => <button key={k} type="button" style={chip(filtro === k)} onClick={() => setFiltro(k)}>{r}</button>)}
      </div>

      <div data-vk-mantem-mes="1" style={{ display: "grid", gap: 14 }}>
      {!itens.length ? (
        <div style={{ ...(S.card || {}), textAlign: "center", color: "#6b7280", fontSize: 13 }}>
          Nada a receber{filtro || quadro !== "aPagar" || mesGrafico ? " neste filtro" : ""}. Projetos entram quando o orçamento é marcado como Ganho (com as parcelas); vendas e outras receitas, pelo “+ Nova conta a receber”.
        </div>
      ) : Object.keys(porMes).map((mes) => (
        <div key={mes} style={{ display: "grid", gap: 6 }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, color: "#4b5563" }}>
            <b style={{ color: "#262421" }}>{nomeMes(mes)}</b>
            <span>{dinheiro(porMes[mes].filter((i) => !i.recebido).reduce((t, i) => t + i.valor, 0))} a receber</span>
          </div>
          <div style={S.quadro}>
            {porMes[mes].map((it, i) => {
              const vencida = !it.recebido && it.vencimento && it.vencimento < hoje;
              const aberto = abrindo === it.id;
              const cands = aberto ? candidatosDoRecebimento(it, data) : [];
              return (
                <div key={it.id} data-vk-receber-linha style={{ padding: "10px 12px", borderTop: i ? "1px solid rgba(38,36,33,0.06)" : "none", display: "grid", gap: 6 }}>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 12px", alignItems: "center" }}>
                    <div style={{ flex: "1 1 220px", minWidth: 0 }}>
                      <div style={{ fontSize: 13 }}>{it.quem}{it.referencia ? <span style={{ color: "#6b7280" }}> · {it.referencia}</span> : null}</div>
                      <div style={{ fontSize: 11.5, color: "#6b7280" }}>
                        <span style={{ fontWeight: 600, color: "#4b5563" }}>{CR_ROTULO_ORIGEM[it.origem]}</span> · {it.rotulo}
                        {it.recebido ? ` · recebido em ${crDataBR(it.recebidoEm)}` : ""}
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: 12, alignItems: "center", marginLeft: "auto", flexWrap: "wrap", justifyContent: "flex-end" }}>
                      <div style={{ fontSize: 12, color: it.recebido ? "#15803d" : vencida ? "#b91c1c" : "#6b7280", whiteSpace: "nowrap" }}>
                        {it.recebido ? "recebido" : it.vencimento ? (vencida ? "venceu " : "vence ") + crDataBR(it.vencimento) : "sem data"}
                      </div>
                      <div style={{ fontVariantNumeric: "tabular-nums", fontWeight: 600, whiteSpace: "nowrap", minWidth: 96, textAlign: "right" }}>{dinheiro(it.valor)}</div>
                      {!it.recebido && it.permuta && it.permuta.destino === "obra" && (
                        aoAbrirObra
                          ? <button type="button" data-vk-permuta-abrir-obra style={btn} onClick={() => aoAbrirObra(it.permuta.obraId)} title="A entrega é a baixa da conta em permuta, na obra (Contas a pagar)">Entrega na obra</button>
                          : <span style={{ fontSize: 11.5, color: "#6b7280" }}>entrega: baixa na obra</span>
                      )}
                      {!it.recebido && it.origem !== "obra" && !it.daObra && !(it.permuta && it.permuta.destino === "obra") && perm.podeEditar !== false && !aberto && (
                        <button type="button" data-vk-receber-btn style={btn} onClick={() => abrir(it)}>{it.permuta ? "Confirmar entrega" : "Receber"}</button>
                      )}
                      {(it.origem === "obra" || it.daObra) && !it.recebido && (
                        aoAbrirObra
                          ? <button type="button" style={btn} onClick={() => aoAbrirObra(it.obraId)} title={it.daObra ? "O recebimento da venda é feito no empreendimento (Vendas)" : "A baixa do honorário é feita na obra (Contas a pagar)"}>{it.daObra ? "Abrir o empreendimento" : "Abrir a obra"}</button>
                          : <span style={{ fontSize: 11.5, color: "#6b7280" }}>baixa na obra</span>
                      )}
                      {it.recebido && !it.daObra && (it.origem === "venda" || it.origem === "outro") && perm.podeEditar !== false && (
                        <button type="button" style={btn} onClick={() => desfazer(it)}>Desfazer</button>
                      )}
                      {!it.recebido && !it.daObra && (it.origem === "venda" || it.origem === "outro") && perm.podeExcluir && !aberto && (
                        <button type="button" style={{ ...btn, color: "#b91c1c" }} onClick={() => excluir(it)}>Excluir</button>
                      )}
                    </div>
                  </div>
                  {aberto && (
                    <div data-vk-receber-form-cr style={{ display: "grid", gap: 8, background: "#f8fafc", borderRadius: 10, padding: 10 }}>
                      {cands.length > 0 && !it.permuta && (
                        <div style={{ display: "grid", gap: 4 }}>
                          <div style={{ fontSize: 12, color: "#4b5563" }}>Já está no escritório? Use o lançamento que o extrato trouxe — sem lançar de novo:</div>
                          {cands.map((l) => (
                            <div key={l.id} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 12.5 }}>
                              <span>{crDataBR(String(l.lancadoEm || "").slice(0, 10)) || l.competencia} · {dinheiro(Math.abs(l.valor))} · {String(l.descricao || "").slice(0, 60)}</span>
                              <button type="button" style={btn} onClick={() => receber(it, l.id)}>Usar este</button>
                            </div>
                          ))}
                        </div>
                      )}
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
                        <label style={{ display: "grid", gap: 3 }}>
                          <span style={{ fontSize: 10.5, textTransform: "uppercase", letterSpacing: .5, color: "#6b7280" }}>{it.permuta ? "Dia da entrega" : "Dia em que entrou"}</span>
                          <input type="date" value={dia} max={hoje} onChange={(e) => setDia(e.target.value)} style={{ ...(S.input || {}), width: 160 }} />
                        </label>
                        <label style={{ display: "grid", gap: 3 }}>
                          <span style={{ fontSize: 10.5, textTransform: "uppercase", letterSpacing: .5, color: "#6b7280" }}>{it.permuta ? "Valor da entrega" : "Valor recebido"}</span>
                          <input inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} style={{ ...(S.input || {}), width: 130 }} />
                        </label>
                        <button type="button" data-vk-receber-confirmar-cr style={{ ...(S.btn || {}), padding: "7px 14px", fontSize: 12.5 }} onClick={() => receber(it)}>{it.permuta ? "Confirmar entrega" : "Lançar recebimento"}</button>
                        <button type="button" style={{ ...btn, padding: "7px 14px" }} onClick={fechar}>Cancelar</button>
                      </div>
                      {it.origem !== "projeto" && crCent(crValor(valor)) > 0 && crCent(crValor(valor)) < it.valor && (
                        <div style={{ fontSize: 12, color: "#92400e" }}>Recebendo menos: {dinheiro(crCent(it.valor - crValor(valor)))} continua a receber.</div>
                      )}
                      {erro && <div style={{ fontSize: 12, color: "#b91c1c" }}>{erro}</div>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}
      </div>
    </div>
  );
}

function NovaContaAReceber({ data, f, setF, aoSalvar, estreito }) {
  const S = typeof EF_ESTILO !== "undefined" ? EF_ESTILO : {};
  const [erro, setErro] = useState("");
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const venda = f.tipo !== "outro";
  const empreendimentos = ((data || {}).clientes || []).filter((c) => c && c.servicos && c.servicos.empreendimento);
  const receitas = (typeof PLANO_CONTAS_ESCRITORIO !== "undefined" ? PLANO_CONTAS_ESCRITORIO : [])
    .filter((c) => c && c.grupo === "receitas");
  const previa = crGerarParcelas(f);
  const dinheiro = (v) => (typeof efDinheiro === "function" ? efDinheiro(v) : crCent(v).toFixed(2));
  const campo = (rot, el) => (
    <label style={{ display: "grid", gap: 3, minWidth: 0 }}>
      <span style={{ fontSize: 10.5, textTransform: "uppercase", letterSpacing: .5, color: "#6b7280" }}>{rot}</span>{el}
    </label>
  );
  const grade = { display: "grid", gridTemplateColumns: estreito ? "1fr" : "repeat(3, minmax(0, 1fr))", gap: 10 };
  return (
    <div data-vk-nova-receber-form style={{ ...(S.card || {}), display: "grid", gap: 12 }}>
      <div style={{ fontSize: 13, fontWeight: 700 }}>Nova conta a receber</div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {[["venda", "Venda de empreendimento"], ["outro", "Outra receita"]].map(([k, r]) => (
          <button key={k} type="button" onClick={() => set("tipo", k)} style={{ font: "inherit", fontSize: 12.5, padding: "6px 12px", borderRadius: 999, cursor: "pointer",
            border: `1px solid ${f.tipo === k ? "#0474f4" : "rgba(38,36,33,0.16)"}`, background: f.tipo === k ? "#eef5ff" : "#fff", color: f.tipo === k ? "#0474f4" : "#262421" }}>{r}</button>
        ))}
      </div>
      <div style={grade}>
        {venda
          ? campo("Empreendimento", <select style={{ ...(S.input || {}), cursor: "pointer" }} value={f.empreendimentoId} onChange={(e) => set("empreendimentoId", e.target.value)}>
              <option value="">— escolha —</option>
              {empreendimentos.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>)
          : campo("Conta da receita", <select style={{ ...(S.input || {}), cursor: "pointer" }} value={f.contaId} onChange={(e) => set("contaId", e.target.value)}>
              {receitas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>)}
        {campo(venda ? "Comprador" : "De quem", <input style={S.input} value={f.cliente} onChange={(e) => set("cliente", e.target.value)} placeholder={venda ? "nome de quem comprou" : "cliente ou pagador"} />)}
        {campo(venda ? "O que foi vendido" : "Descrição", <input style={S.input} value={f.descricao} onChange={(e) => set("descricao", e.target.value)} placeholder={venda ? "ex.: Casa 2 — Lote 21" : "ex.: Comissão de indicação"} />)}
        {campo("Valor total", <input style={S.input} inputMode="decimal" value={f.valorTotal} onChange={(e) => set("valorTotal", e.target.value)} placeholder="0,00" />)}
        {campo("Entrada (R$)", <input style={S.input} inputMode="decimal" value={f.entrada} onChange={(e) => set("entrada", e.target.value)} placeholder="0,00 (sem entrada)" />)}
        {campo("Data da entrada", <input style={S.input} type="date" value={f.dataEntrada} onChange={(e) => set("dataEntrada", e.target.value)} />)}
        {campo("Nº de parcelas (mensais)", <input style={S.input} inputMode="numeric" value={f.nParcelas} onChange={(e) => set("nParcelas", e.target.value.replace(/\D/g, "").slice(0, 3))} placeholder="1" />)}
        {campo("1º vencimento", <input style={S.input} type="date" value={f.primeiroVencimento} onChange={(e) => set("primeiroVencimento", e.target.value)} />)}
      </div>
      {previa.parcelas && previa.parcelas.length > 0 && (
        <div style={{ fontSize: 12, color: "#4b5563", lineHeight: 1.6 }}>
          {previa.parcelas.slice(0, 6).map((p) => `${p.rotulo}: ${dinheiro(p.valor)} em ${crDataBR(p.vencimento)}`).join(" · ")}
          {previa.parcelas.length > 6 ? ` · … (${previa.parcelas.length} no total)` : ""}
        </div>
      )}
      {erro && <div style={{ fontSize: 12, color: "#b91c1c" }}>{erro}</div>}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
        <button type="button" style={S.btnSec} onClick={() => setF(null)}>Cancelar</button>
        <button type="button" data-vk-nova-receber-salvar style={S.btn} onClick={() => { const r = aoSalvar(f); if (r && r.erro) setErro(r.erro); }}>Criar</button>
      </div>
    </div>
  );
}

// ── Vendas do empreendimento (tela) ─────────────────────────────
// As unidades com o preço estimado; a venda de cada uma (sinal, parcelas,
// financiamento do banco) e o que falta receber. Receber aqui é dar baixa
// na conta da obra — a ponte leva para o escritório.
// ── UI — a procura do empreendimento (cadastros do site) ─────────
const PROCURA_MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
// Os dois gráficos, na mesma linha do tempo: em cima o acumulado (a curva),
// embaixo os cadastros de cada dia.
function GraficoProcura({ resumo }) {
  const r = resumo;
  const caixaRef = useRef(null);
  const nSerie = r && r.serie ? r.serie.length : 0;
  // no celular o gráfico rola para o lado: abre no fim (os dias mais recentes)
  useEffect(() => { const el = caixaRef.current; if (el) el.scrollLeft = el.scrollWidth; }, [nSerie]);
  if (!r || !r.serie || !r.serie.length) return null;
  const s = r.serie, n = s.length;
  const ESQ = 34, DIR = 56, PASSO = Math.max(6, Math.min(16, 900 / n)), W = ESQ + n * PASSO + DIR;
  const H1 = 150, H2 = 80, TOPO = 22, VAO = 34, BASE1 = TOPO + H1, TOPO2 = BASE1 + VAO, BASE2 = TOPO2 + H2, H = BASE2 + 24;
  const maxA = Math.max(1, s[n - 1].acumulado), maxD = Math.max(1, ...s.map((d) => d.n));
  const x = (i) => ESQ + i * PASSO + PASSO / 2;
  const yA = (v) => BASE1 - v / maxA * H1, yD = (v) => v / maxD * H2;
  const linha = s.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${yA(d.acumulado).toFixed(1)}`).join(" ");
  const area = `${linha} L${x(n - 1).toFixed(1)},${BASE1} L${x(0).toFixed(1)},${BASE1} Z`;
  const inicioMes = s.map((d, i) => (d.iso.slice(8) === "01" || i === 0 ? i : -1)).filter((i) => i >= 0);
  const fimMes = s.map((d, i) => (i < n - 1 && s[i + 1].iso.slice(8) === "01" ? i : -1)).filter((i) => i >= 0);
  const dia = (iso) => iso.slice(8, 10) + "/" + iso.slice(5, 7);
  const AZ = "#2563eb";
  return (
    <div ref={caixaRef} style={{ overflowX: "auto" }} data-vk-grafico-procura="1">
      <svg width={W} height={H} role="img" aria-label={`Cadastros: ${r.total} no total`} style={{ display: "block" }}>
        <text x={ESQ} y={12} fontSize="12" fontWeight="700" fill="#111827">Acumulado</text>
        {[0.5, 1].map((f) => <line key={f} x1={ESQ} x2={W - DIR} y1={BASE1 - f * H1} y2={BASE1 - f * H1} stroke="#eef0f3" />)}
        <line x1={ESQ} x2={W - DIR} y1={BASE1} y2={BASE1} stroke="#d1d5db" />
        <path d={area} fill={AZ} opacity="0.08" />
        <path d={linha} fill="none" stroke={AZ} strokeWidth="2" strokeLinejoin="round" />
        {fimMes.map((i) => (
          <g key={"f" + i}>
            <circle cx={x(i)} cy={yA(s[i].acumulado)} r="3.5" fill={AZ} stroke="#fff" strokeWidth="1.5" />
            <text x={x(i)} y={yA(s[i].acumulado) - 8} fontSize="10.5" textAnchor="middle" fill="#6b7280">{s[i].acumulado}</text>
          </g>
        ))}
        <text x={x(n - 1) + 6} y={yA(s[n - 1].acumulado) + 4} fontSize="12" fontWeight="700" fill="#111827">{s[n - 1].acumulado}</text>
        <text x={ESQ} y={TOPO2 - 8} fontSize="12" fontWeight="700" fill="#111827">Por dia</text>
        <line x1={ESQ} x2={W - DIR} y1={BASE2} y2={BASE2} stroke="#d1d5db" />
        {s.map((d, i) => d.n > 0 && (
          <rect key={d.iso} x={x(i) - PASSO * 0.36} y={BASE2 - yD(d.n)} width={PASSO * 0.72} height={yD(d.n)} rx="1.5" fill={AZ}>
            <title>{`${dia(d.iso)}: ${d.n} ${d.n === 1 ? "cadastro" : "cadastros"} · acumulado ${d.acumulado}`}</title>
          </rect>
        ))}
        {r.melhorDia && r.melhorDia.n > 0 && (() => { const i = s.findIndex((d) => d.iso === r.melhorDia.iso);
          return <text x={x(i) + PASSO * 0.6} y={BASE2 - yD(r.melhorDia.n) + 9} fontSize="10.5" fill="#111827">{`${r.melhorDia.n} em ${dia(r.melhorDia.iso)}`}</text>; })()}
        {inicioMes.map((i) => (
          <text key={"m" + i} x={x(i)} y={BASE2 + 16} fontSize="10.5" fill="#6b7280">{PROCURA_MESES[Number(s[i].iso.slice(5, 7)) - 1] + "/" + s[i].iso.slice(2, 4)}</text>
        ))}
      </svg>
    </div>
  );
}
// A tela: sobe o CSV de simulações do site; o VICKE guarda só a contagem.
function ProcuraDoEmpreendimento({ procura, podeEditar, isMobile, aoGravar, aoVoltar, nome }) {
  const r = typeof procuraResumo === "function" ? procuraResumo(procura) : null;
  const [msg, setMsg] = useState(null); // { erro, texto }
  const [lendo, setLendo] = useState(false);
  const dia = (iso) => (iso ? iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4) : "");
  const [sobre, setSobre] = useState(false);
  // o texto do CSV (do arquivo ou colado) vira a procura guardada
  const gravarTexto = (texto, nomeArquivo) => {
    const p = procuraDoCsv(texto);
    setLendo(false);
    if (p.erro) { setMsg({ erro: true, texto: p.erro }); return; }
    const nova = { dias: p.dias, total: p.total, de: p.de, ate: p.ate, arquivo: nomeArquivo, enviadoEm: new Date().toISOString() };
    Promise.resolve(aoGravar(nova)).then(() => setMsg({ texto: `${p.total} cadastros de ${dia(p.de)} a ${dia(p.ate)} — atualizado.` }))
      .catch(() => setMsg({ erro: true, texto: "Não consegui gravar. Tente de novo." }));
  };
  const lerArquivo = (f) => {
    if (!f || !podeEditar) return;
    setLendo(true); setMsg(null);
    const fr = new FileReader();
    fr.onload = () => {
      let texto = new TextDecoder("utf-8").decode(fr.result);
      // planilha salva no Excel vem em Windows-1252: sem isso, os acentos quebram
      if (texto.indexOf("\uFFFD") >= 0) { try { texto = new TextDecoder("windows-1252").decode(fr.result); } catch (e) { /* fica o utf-8 */ } }
      gravarTexto(texto, f.name);
    };
    fr.onerror = () => { setLendo(false); setMsg({ erro: true, texto: "Não consegui ler o arquivo." }); };
    fr.readAsArrayBuffer(f);
  };
  // Ctrl+V em qualquer ponto da tela: o arquivo copiado no Explorer, ou as
  // linhas copiadas da planilha (com o cabeçalho). Colar dentro de um campo
  // de texto segue normal.
  const colarRef = useRef(null);
  colarRef.current = (e) => {
    if (!podeEditar || e.defaultPrevented) return;
    const alvo = e.target;
    if (alvo && (alvo.tagName === "INPUT" || alvo.tagName === "TEXTAREA" || alvo.isContentEditable)) return;
    const d = e.clipboardData;
    const f = d && d.files && d.files[0];
    if (f) { e.preventDefault(); lerArquivo(f); return; }
    const texto = d && typeof d.getData === "function" ? String(d.getData("text/plain") || "") : "";
    if (texto.indexOf("\n") < 0) return;
    e.preventDefault(); setMsg(null);
    // da planilha vem separado por tabulação; o leitor espera o CSV
    gravarTexto(texto.indexOf("\t") >= 0 ? texto.replace(/\t/g, ";") : texto, "colado em " + new Date().toLocaleDateString("pt-BR"));
  };
  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    const aoColar = (e) => colarRef.current && colarRef.current(e);
    document.addEventListener("paste", aoColar);
    return () => document.removeEventListener("paste", aoColar);
  }, []);
  const ler = (ev) => { const f = ev.target.files && ev.target.files[0]; ev.target.value = ""; lerArquivo(f); };
  // o campo: arrasta o arquivo para dentro ou clica para escolher
  const campo = podeEditar && (
    <label data-vk-procura-subir="1"
      onDragOver={(e) => { e.preventDefault(); if (!sobre) setSobre(true); }} onDragLeave={() => setSobre(false)}
      onDrop={(e) => { e.preventDefault(); setSobre(false); lerArquivo(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]); }}
      style={{ display: "block", border: `1.5px dashed ${sobre ? "#0474f4" : "#cbd5e1"}`, borderRadius: 12, background: sobre ? "#f2f7ff" : "#fff",
        padding: r ? "12px 14px" : "26px 16px", textAlign: "center", cursor: lendo ? "wait" : "pointer" }}>
      <div style={{ fontSize: r ? 13 : 14, fontWeight: 600, color: "#111827" }}>
        {lendo ? "Lendo o arquivo…" : r ? "Arraste aqui o CSV novo para atualizar, cole com Ctrl+V ou clique para escolher" : "Arraste aqui o CSV de simulações do site, cole com Ctrl+V ou clique para escolher"}
      </div>
      <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 3 }}>Vale o arquivo ou as linhas copiadas da planilha, com o cabeçalho. Só a data do cadastro e a situação ficam guardadas.</div>
      <input type="file" accept=".csv,text/csv" onChange={ler} style={{ display: "none" }} />
    </label>
  );
  const caixa = { border: "1px solid rgba(38,36,33,0.12)", borderRadius: 12, padding: "14px 16px", background: "#fff", minWidth: 0 };
  const num = (rot, v, sub) => (
    <div style={{ ...caixa, padding: "10px 12px" }}>
      <div style={{ fontSize: 11, color: "#6b7280", textTransform: "uppercase", letterSpacing: 0.3 }}>{rot}</div>
      <div style={{ fontSize: 20, fontWeight: 700, color: "#111827" }}>{v}</div>
      {sub && <div style={{ fontSize: 11.5, color: "#6b7280" }}>{sub}</div>}
    </div>
  );
  return (
    <div data-vk-procura="1" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 14 }}>
      <div>
        {aoVoltar && <button type="button" onClick={aoVoltar} style={{ border: "none", background: "transparent", color: "#4b5563", fontSize: 12, cursor: "pointer", padding: 0, marginBottom: 10, fontFamily: "inherit" }}>← Voltar</button>}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: "#111827" }}>Procura</div>
            <div style={{ fontSize: 12, color: "#4b5563", marginTop: 2 }}>{nome ? nome + " · " : ""}cadastros de simulação no site, por dia</div>
          </div>
        </div>
        <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 6 }}>
          Do arquivo de simulações exportado do site, o VICKE guarda só a data do cadastro e a situação. Nome, telefone e renda não entram.
          {r && r.enviadoEm ? ` Último arquivo: ${r.arquivo || "CSV"}, enviado em ${dia(r.enviadoEm.slice(0, 10))}.` : ""}
        </div>
        {msg && <div data-vk-procura-msg="1" style={{ fontSize: 12.5, marginTop: 8, color: msg.erro ? "#b91c1c" : "#166534" }}>{msg.texto}</div>}
      </div>
      {campo}
      {!r && !podeEditar && <div style={{ ...caixa, fontSize: 13, color: "#6b7280" }}>Nenhum cadastro ainda.</div>}
      {r && <>
        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "repeat(4, minmax(0, 1fr))", gap: 10 }}>
          {num("Cadastros", r.total, `de ${dia(r.de)} a ${dia(r.ate)}`)}
          {num("Últimos 7 dias", r.ultimos7)}
          {num("Últimos 14 dias", r.ultimos14)}
          {num("Melhor dia", r.melhorDia.n, dia(r.melhorDia.iso))}
        </div>
        <div style={caixa}><GraficoProcura resumo={r} /></div>
        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0, 1fr)" : "minmax(0, 1fr) minmax(0, 1fr)", gap: 14 }}>
          <div style={caixa}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#111827", marginBottom: 8 }}>Por mês</div>
            {r.meses.map((m) => (
              <div key={m.mes} style={{ display: "flex", justifyContent: "space-between", fontSize: 13, padding: "5px 0", borderBottom: "1px solid #f1f5f9" }}>
                <span>{PROCURA_MESES[Number(m.mes.slice(5, 7)) - 1]}/{m.mes.slice(2, 4)}</span>
                <span><b>{m.n}</b> <span style={{ color: "#6b7280" }}>· acumulado {m.acumulado}</span></span>
              </div>
            ))}
          </div>
          <div style={caixa}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#111827", marginBottom: 8 }}>Situação</div>
            {r.porStatus.map((x) => (
              <div key={x.status} style={{ display: "flex", justifyContent: "space-between", fontSize: 13, padding: "5px 0", borderBottom: "1px solid #f1f5f9" }}>
                <span>{x.status}</span><b>{x.n}</b>
              </div>
            ))}
          </div>
        </div>
      </>}
    </div>
  );
}

function VendasDoEmpreendimento({ obra, podeEditar, isMobile, quem, aoGravarObra, travaDoMes, aoVoltar, contasBancarias, reservadoNoEscritorio }) {
  const S = typeof EF_ESTILO !== "undefined" ? EF_ESTILO : {};
  const hoje = crHoje();
  const r = resumoDasVendas(obra);
  const contas = (obra || {}).contasPagar || [];
  const [formUn, setFormUn] = useState(null);       // { id?, nome, area, precoEstimado }
  const [formVenda, setFormVenda] = useState(null); // ver planoDaVenda
  const [erroVenda, setErroVenda] = useState("");
  const [recebendo, setRecebendo] = useState(null); // { conta, dia, valor, contaBancaria, erro }
  const [mudandoData, setMudandoData] = useState(null); // { conta, data, erro } — nova data de um recebimento
  // Com mais de uma conta no banco, o recebimento diz em qual entrou: é ela
  // que o lançamento leva, para casar com a linha certa no fechamento.
  const contasDoBanco = (contasBancarias || []).filter(Boolean);
  const variasContas = contasDoBanco.length > 1;
  const [aberta, setAberta] = useState({});
  const [provEd, setProvEd] = useState(null);     // { vendaId, valor, erro } — valor da provisão
  const [provDesp, setProvDesp] = useState(null); // { vendaId, descricao, valor, data, erro } — despesa
  const [provAcerto, setProvAcerto] = useState(null); // { vendaId, data, erro }
  const novoId = () => (typeof uid === "function" ? uid() : "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5));
  const dinheiro = (v) => crBRL(v);
  const rot = { fontSize: 10.5, textTransform: "uppercase", letterSpacing: .4, color: "#6b7280", fontWeight: 600 };
  const inp = { ...(S.input || {}), width: "100%" };
  const btn = { ...(S.btnSec || {}), padding: "5px 12px", fontSize: 12 };
  // valor em reais com a máscara do app (1.234,56 enquanto digita)
  const campoDinheiro = (valor, aoMudar, extra) => {
    const { style: est, ...resto } = extra || {};
    const estilo = { ...inp, ...(est || {}) };
    return typeof CampoValorBR === "function"
      ? <CampoValorBR {...resto} casas style={estilo} valor={valor} placeholder="0,00" aoMudar={aoMudar} />
      : <input {...resto} inputMode="decimal" style={estilo} value={valor} placeholder="0,00" onChange={(e) => aoMudar(e.target.value)} />;
  };

  function salvarUnidade() {
    const f = formUn;
    if (!String(f.nome || "").trim()) { dialogo.alertar({ titulo: "Dê um nome à unidade", tipo: "aviso" }); return; }
    const u = { id: f.id || novoId(), nome: String(f.nome).trim(), area: String(f.area || "").trim(), precoEstimado: crCent(crValor(f.precoEstimado)) };
    const lista = unidadesDaObra(obra);
    aoGravarObra({ ...obra, unidadesVenda: f.id ? lista.map((x) => (x.id === f.id ? { ...x, ...u } : x)) : lista.concat([u]) });
    setFormUn(null);
  }
  async function excluirUnidade(u) {
    if (vendasDaObra(obra).some((v) => v.unidadeId === u.id)) {
      dialogo.alertar({ titulo: "Unidade vendida", tipo: "aviso", mensagem: "Desfaça a venda antes de excluir a unidade." });
      return;
    }
    const ok = await dialogo.confirmar({ titulo: "Excluir a unidade?", mensagem: u.nome, confirmar: "Excluir", destrutivo: true });
    if (ok) aoGravarObra({ ...obra, unidadesVenda: unidadesDaObra(obra).filter((x) => x.id !== u.id) });
  }
  function abrirVenda(u) {
    setErroVenda("");
    setFormVenda({ unidadeId: u.id, comprador: "", data: hoje, valor: u.precoEstimado ? Number(u.precoEstimado).toFixed(2).replace(".", ",") : "",
      provisao: "", sinais: [], grupos: [{ ate: "", valor: "" }], primeiroVencimento: "", financiamento: "", dataFinanciamento: "", observacao: "" });
  }
  // projetar a venda de uma unidade disponível (o mesmo formulário, sem criar contas)
  function abrirProjecao(u) {
    setErroVenda("");
    const p = u.projecao || null;
    const br = (n) => (Number(n) > 0 ? Number(n).toFixed(2).replace(".", ",") : "");
    setFormVenda({ modo: "projecao", unidadeId: u.id, comprador: (p && p.interessado) || "", data: (p && p.data) || hoje,
      valor: br((p && p.valor) || u.precoEstimado), provisao: "", desconto: "",
      sinais: p ? (p.sinais || []).map((x) => ({ valor: br(x.valor), data: x.data })) : [],
      grupos: p && p.grupos && p.grupos.length ? p.grupos.map((g) => ({ ate: String(g.ate), valor: br(g.valor) })) : [{ ate: "", valor: "" }],
      primeiroVencimento: (p && p.primeiroVencimento) || "", financiamento: br(p && p.financiamento), dataFinanciamento: (p && p.dataFinanciamento) || "",
      observacao: (p && p.observacao) || "" });
  }
  function salvarProjecao() {
    const r = planoDaProjecao(formVenda);
    if (r.erro) { setErroVenda(r.erro); return; }
    aoGravarObra(obraComProjecao(obra, formVenda.unidadeId, r.projecao));
    setFormVenda(null);
    if (typeof toast !== "undefined" && toast.sucesso) toast.sucesso("Projeção de venda salva");
  }
  async function tirarProjecao(u) {
    const ok = await dialogo.confirmar({ titulo: "Tirar a projeção?", mensagem: `${u.nome}: a venda prevista sai do recebimento e da prestação de contas.`, confirmar: "Tirar", destrutivo: true });
    if (ok) aoGravarObra(obraComProjecao(obra, u.id, null));
  }
  // o comentário da venda e o contrato pendente de assinatura
  const [nota, setNota] = useState(null); // { vendaId, observacao, contratoPendente }
  function salvarNota() {
    aoGravarObra(obraComNotaDaVenda(obra, nota.vendaId, nota));
    setNota(null);
  }
  function salvarVenda() {
    if (formVenda && formVenda.modo === "projecao") { salvarProjecao(); return; }
    const p = planoDaVenda(formVenda, { unidades: unidadesDaObra(obra), contas, obraId: obra.id, novoId, quem });
    if (p.erro) { setErroVenda(p.erro); return; }
    aoGravarObra(obraComVenda(obra, p));
    setFormVenda(null);
    if (typeof toast !== "undefined" && toast.sucesso) toast.sucesso("Venda registrada");
  }
  async function desfazerVenda(linha) {
    const recebidas = contasRecebidasCriadasPelaVenda(obra, linha.venda.id);
    const trava = recebidas.length && travaDoMes ? travaDoMes(recebidas) : "";
    if (trava) { dialogo.alertar({ titulo: "Não dá para desfazer", tipo: "aviso", mensagem: `${trava} Reabra o mês para desfazer a venda.` }); return; }
    const somaRec = crCent(recebidas.reduce((t, c) => t + (Number(c.valorPago) || Number(c.valor) || 0), 0));
    const ok = await dialogo.confirmar({ titulo: "Desfazer a venda?", confirmar: "Desfazer", destrutivo: true,
      mensagem: `${linha.unidade.nome} · ${linha.venda.comprador}. Sai tudo o que a venda criou, inclusive a provisão no escritório.`
        + (recebidas.length ? ` O que já foi recebido das parcelas (${dinheiro(somaRec)}) sai também, com o lançamento no escritório — a linha do banco volta a ficar pendente no Fechamento.` : "")
        + " Os sinais que já estavam na obra antes da venda ficam, soltos." });
    if (ok) aoGravarObra(obraSemVenda(obra, linha.venda.id));
  }
  function receber() {
    const f = recebendo;
    const valor = crCent(crValor(f.valor));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(f.dia || ""))) { setRecebendo({ ...f, erro: "Informe o dia em que entrou." }); return; }
    if (!(valor > 0)) { setRecebendo({ ...f, erro: "Informe o valor recebido." }); return; }
    if (variasContas && !f.contaBancaria) { setRecebendo({ ...f, erro: "Escolha em qual conta o dinheiro entrou." }); return; }
    const c = f.conta;
    const doBanco = variasContas && f.contaBancaria && f.contaBancaria !== "principal" ? { contaBancariaId: f.contaBancaria } : {};
    const paga = { ...contaPaga(c, { pagoEm: f.dia, valorPago: Math.min(valor, Number(c.valor) || valor) }, quem || ""), ...doBanco };
    const trava = travaDoMes ? travaDoMes([paga]) : "";
    if (trava) { setRecebendo({ ...f, erro: trava }); return; }
    // recebeu menos: o resto continua a receber, na mesma data
    const falta = crCent((Number(c.valor) || 0) - valor);
    const resto = falta > 0.005 ? [{ ...c, id: novoId(), valor: falta, valorPago: "", pago: false, pagoEm: "",
      descricao: c.descricao + " (restante)", registros: [] }] : [];
    const lista = contas.flatMap((x) => (x && x.id === c.id ? [{ ...paga, valor: falta > 0.005 ? valor : paga.valor }].concat(resto) : [x]));
    aoGravarObra({ ...obra, contasPagar: lista });
    setRecebendo(null);
  }
  function salvarNovaData() {
    const f = mudandoData;
    const r = obraComNovoVencimentoDaVenda(obra, f.conta.id, f.data, quem || "");
    if (r.erro) { setMudandoData({ ...f, erro: r.erro }); return; }
    if (r.mudou) aoGravarObra(r.obra);
    setMudandoData(null);
  }
  async function desfazerRecebimentoDaVenda(c) {
    // o lançamento que foi para o escritório está no mês do recebimento:
    // mês fechado não perde linha
    const trava = travaDoMes ? travaDoMes([c]) : "";
    if (trava) { dialogo.alertar({ titulo: "Não dá para desfazer", tipo: "aviso", mensagem: trava }); return; }
    const ok = await dialogo.confirmar({ titulo: "Desfazer este recebimento?", confirmar: "Desfazer",
      mensagem: `${c.descricao} · ${dinheiro(c.valorPago || c.valor)}. Volta a ficar a receber; o lançamento que foi para o escritório sai.` });
    if (ok) aoGravarObra({ ...obra, contasPagar: contas.map((x) => (x && x.id === c.id ? contaEmAberto(x, quem || "") : x)) });
  }

  function salvarValorDaProvisao() {
    const f = provEd;
    if (crValor(f.valor) < 0) { setProvEd({ ...f, erro: "Informe um valor válido." }); return; }
    aoGravarObra(obraComProvisao(obra, f.vendaId, f.valor));
    setProvEd(null);
  }
  function lancarDespesaDaProvisao() {
    const f = provDesp;
    const valor = crCent(crValor(f.valor));
    if (!String(f.descricao || "").trim()) { setProvDesp({ ...f, erro: "Descreva a despesa." }); return; }
    if (!(valor > 0)) { setProvDesp({ ...f, erro: "Informe o valor." }); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(f.data || ""))) { setProvDesp({ ...f, erro: "Informe a data." }); return; }
    if (variasContas && !f.contaBancaria) { setProvDesp({ ...f, erro: "Escolha de qual conta o dinheiro saiu." }); return; }
    const trava = travaDoMes ? travaDoMes([{ pago: true, pagoEm: f.data, contaId: "venda_imovel" }]) : "";
    if (trava) { setProvDesp({ ...f, erro: trava }); return; }
    aoGravarObra(obraComDespesaDaProvisao(obra, f.vendaId, { id: novoId(), tipo: "despesa", descricao: String(f.descricao).trim(),
      valor, data: f.data, em: new Date().toISOString(), por: quem || "",
      ...(variasContas && f.contaBancaria !== "principal" ? { contaBancariaId: f.contaBancaria } : {}) }));
    setProvDesp(null);
  }
  function acertarProvisao() {
    const devolve = provisaoDaVenda(vendasDaObra(obra).find((v) => v.id === provAcerto.vendaId)).saldo > 0;
    if (devolve && variasContas && !provAcerto.contaBancaria) { setProvAcerto({ ...provAcerto, erro: "Escolha de qual conta o dinheiro saiu." }); return; }
    const trava = devolve && travaDoMes ? travaDoMes([{ pago: true, pagoEm: provAcerto.data, contaId: "venda_imovel" }]) : "";
    if (trava) { setProvAcerto({ ...provAcerto, erro: trava }); return; }
    const r = acertoDaProvisao(obra, provAcerto.vendaId, { data: provAcerto.data, novoId, quem, obraId: obra.id,
      ...(devolve && variasContas && provAcerto.contaBancaria !== "principal" ? { contaBancariaId: provAcerto.contaBancaria } : {}) });
    if (r.erro) { setProvAcerto({ ...provAcerto, erro: r.erro }); return; }
    aoGravarObra(r.obra);
    setProvAcerto(null);
  }
  async function tirarMovDaProvisao(vendaId, m) {
    // a despesa (ou devolução) já está no escritório, no mês dela
    const trava = travaDoMes && m && m.data ? travaDoMes([{ pago: true, pagoEm: m.data, contaId: "venda_imovel" }]) : "";
    if (trava) { dialogo.alertar({ titulo: "Não dá para tirar", tipo: "aviso", mensagem: trava }); return; }
    const ok = await dialogo.confirmar({ titulo: "Tirar este lançamento da provisão?", confirmar: "Tirar", destrutivo: true,
      mensagem: `${m.descricao} · ${dinheiro(m.valor)}` });
    if (!ok) return;
    const r = obraSemMovDaProvisao(obra, vendaId, m.id);
    if (r.erro) { dialogo.alertar({ titulo: "Não dá para tirar", tipo: "aviso", mensagem: r.erro }); return; }
    aoGravarObra(r.obra);
  }

  const paraCampoBR = (n) => crCent(n).toFixed(2).replace(".", ",");
  const tile = (t, v, sub) => (
    <div style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 14, padding: "12px 14px", background: "#fff" }}>
      <div style={{ fontSize: 11.5, color: "#4b5563", marginBottom: 4 }}>{t}</div>
      <div style={{ fontSize: 18, fontWeight: 700, color: "#111827" }}>{v}</div>
      {sub ? <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 3 }}>{sub}</div> : null}
    </div>
  );
  const fv = formVenda;
  const provForm = fv ? crCent(crValor(fv.provisao)) : 0;
  const descForm = fv ? crCent(crValor(fv.desconto)) : 0;
  const somaVenda = fv ? crCent((fv.sinais || []).reduce((t, x) => t + (x.contaId
    ? ((c) => Number(c.valorPago) || Number(c.valor) || 0)(entradasDeVendaSoltas(contas).find((c) => c.id === x.contaId) || {}) : crValor(x.valor)), 0)
    + (gruposDeParcelas(fv).total || 0) + crValor(fv.financiamento)) : 0;
  const soltas = entradasDeVendaSoltas(contas);
  const gpForm = fv ? gruposDeParcelas(fv) : { n: 0, total: 0 };

  return (
    <div data-vk-vendas="1" style={{ display: "grid", gap: 14 }}>
      {aoVoltar && <button onClick={aoVoltar} style={{ background: "none", border: "none", padding: 0, color: "#4b5563", cursor: "pointer", fontFamily: "inherit", fontSize: 12, justifySelf: "start" }}>← Voltar</button>}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, flexWrap: "wrap" }}>
        <div style={{ minWidth: 0, flex: "1 1 240px" }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>Vendas</div>
          <div style={{ fontSize: 12.5, color: "#4b5563", marginTop: 2 }}>{(obra || {}).nome} — unidades, vendas e o que falta receber (sinal, parcelas e financiamento)</div>
        </div>
        {podeEditar && !formUn && <button data-vk-nova-unidade="1" style={S.btn} onClick={() => setFormUn({ nome: "", area: "", precoEstimado: "" })}>+ Unidade</button>}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "repeat(4, 1fr)", gap: 12 }}>
        {tile("Unidades", `${r.vendidas} de ${r.unidades} vendidas`, `estimado ${dinheiro(r.estimado)}`)}
        {tile("Vendido", dinheiro(r.vendido), r.vendidas === 1 ? "1 venda" : `${r.vendidas} vendas`)}
        {tile("Recebido", dinheiro(r.recebido), "já entrou")}
        {tile("A receber", dinheiro(r.aReceber), "sinal, parcelas e financiamento")}
      </div>

      {formUn && (
        <div data-vk-form-unidade="1" style={{ ...(S.card || {}), display: "grid", gap: 10, gridTemplateColumns: isMobile ? "1fr" : "2fr 1fr 1fr", alignItems: "end" }}>
          <label style={{ display: "grid", gap: 4 }}><span style={rot}>Unidade</span>
            <input style={inp} value={formUn.nome} placeholder="Digite o nome da unidade" onChange={(e) => setFormUn({ ...formUn, nome: e.target.value })} /></label>
          <label style={{ display: "grid", gap: 4 }}><span style={rot}>Área (m²)</span>
            <input style={inp} inputMode="decimal" value={formUn.area} placeholder="0,00" onChange={(e) => setFormUn({ ...formUn, area: e.target.value })} /></label>
          <label style={{ display: "grid", gap: 4 }}><span style={rot}>Preço estimado de venda</span>
            {campoDinheiro(formUn.precoEstimado, (v) => setFormUn({ ...formUn, precoEstimado: v }))}</label>
          <div style={{ gridColumn: "1 / -1", display: "flex", gap: 8 }}>
            <button style={S.btn} onClick={salvarUnidade}>Salvar</button>
            <button style={S.btnSec} onClick={() => setFormUn(null)}>Cancelar</button>
          </div>
        </div>
      )}

      {!r.linhas.length && !formUn && (
        <div style={{ ...(S.card || {}), textAlign: "center", color: "#6b7280", fontSize: 13 }}>
          Nenhuma unidade cadastrada. Cadastre as unidades com o preço estimado; depois registre a venda de cada uma.
        </div>
      )}

      {r.linhas.map((l) => {
        const u = l.unidade, v = l.venda;
        const ab = aberta[u.id] !== false;
        return (
          <div key={u.id} data-vk-unidade={u.nome} style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 14, background: "#fff", overflow: "hidden" }}>
            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", padding: "11px 14px", background: v ? "#f7fbff" : "#fafafa" }}>
              <div style={{ flex: "1 1 220px", minWidth: 0 }}>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: "#111827" }}>{u.nome}
                  <span style={{ fontSize: 11, fontWeight: 600, marginLeft: 8, padding: "2px 8px", borderRadius: 999,
                    background: v ? "#eef5ff" : "#f3f4f6", color: v ? "#0474f4" : "#4b5563" }}>{v ? "Vendida" : "Disponível"}</span>
                  {v && v.contratoPendente && <span data-vk-contrato-pendente="1" style={{ fontSize: 11, fontWeight: 600, marginLeft: 6, padding: "2px 8px", borderRadius: 999,
                    background: "#fff7ed", color: "#b45309" }}>Contrato a assinar</span>}
                  {!v && u.projecao && <span style={{ fontSize: 11, fontWeight: 600, marginLeft: 6, padding: "2px 8px", borderRadius: 999,
                    background: "#eef5ff", color: "#3b82f6" }}>Venda projetada</span>}</div>
                <div style={{ fontSize: 11.5, color: "#4b5563", marginTop: 2 }}>
                  {[u.area ? `${u.area} m²` : "", `estimado ${dinheiro(l.estimado)}`, v ? `vendida a ${v.comprador} em ${crDataBR(v.data)} por ${dinheiro(v.valor)}${Number(v.desconto) > 0 ? ` com desconto de ${dinheiro(v.desconto)}` : ""}` : ""].filter(Boolean).join(" · ")}
                </div>
                {v && <div style={{ fontSize: 11.5, color: "#4b5563", marginTop: 2 }}>recebido <b>{dinheiro(l.recebido)}</b> · a receber <b>{dinheiro(l.aReceber)}</b></div>}
                {!v && u.projecao && (() => {
                  const pj = u.projecao;
                  const parc = (pj.parcelas || []).filter((x) => x.parte === "parcela");
                  const partes = [(pj.sinais || []).length ? `sinal ${dinheiro((pj.sinais || []).reduce((t, x) => t + x.valor, 0))}` : "",
                    parc.length ? `${parc.length} parcela${parc.length > 1 ? "s" : ""} a partir de ${crDataBR(pj.primeiroVencimento)}` : "",
                    pj.financiamento ? `financiamento ${dinheiro(pj.financiamento)} em ${crDataBR(pj.dataFinanciamento)}` : ""].filter(Boolean);
                  return <div data-vk-projecao={u.id} style={{ fontSize: 11.5, color: "#1e40af", marginTop: 2 }}>
                    Projeção: venda em {crDataBR(pj.data)} por <b>{dinheiro(pj.valor)}</b>{pj.interessado ? ` · interessado: ${pj.interessado}` : ""}{partes.length ? " · " + partes.join(" · ") : " · o valor entra na data prevista"}
                  </div>;
                })()}
                {(v ? v.observacao : u.projecao && u.projecao.observacao) && nota?.vendaId !== (v && v.id) && (
                  <div data-vk-comentario-venda="1" style={{ fontSize: 12, color: "#374151", marginTop: 5, padding: "5px 9px", borderRadius: 8, background: "#fffbeb", border: "1px solid #fde68a" }}>
                    💬 {v ? v.observacao : u.projecao.observacao}
                  </div>
                )}
              </div>
              {podeEditar && (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {!v && <button data-vk-registrar-venda="1" style={{ ...btn, color: "#fff", background: "#0474f4", borderColor: "#0474f4" }} onClick={() => abrirVenda(u)}>Registrar venda</button>}
                  {!v && <button data-vk-projetar-venda="1" style={btn} onClick={() => abrirProjecao(u)}>{u.projecao ? "Editar projeção" : "Projetar venda"}</button>}
                  {!v && u.projecao && <button style={{ ...btn, color: "#b91c1c" }} onClick={() => tirarProjecao(u)}>Tirar projeção</button>}
                  {v && <button data-vk-comentar-venda="1" style={btn} onClick={() => setNota({ vendaId: v.id, observacao: v.observacao || "", contratoPendente: !!v.contratoPendente })}>Comentário</button>}
                  {v && <button style={btn} onClick={() => setAberta({ ...aberta, [u.id]: !ab })}>{ab ? "Esconder" : "Ver recebimentos"}</button>}
                  <button data-vk-editar-unidade="1" style={btn} onClick={() => {
                    setFormUn({ id: u.id, nome: u.nome, area: u.area || "", precoEstimado: u.precoEstimado ? Number(u.precoEstimado).toFixed(2).replace(".", ",") : "" });
                    // o formulário abre no alto da lista: leva a tela até ele
                    setTimeout(() => { const el = typeof document !== "undefined" && document.querySelector("[data-vk-form-unidade]"); if (el && el.scrollIntoView) el.scrollIntoView({ behavior: "smooth", block: "center" }); }, 50);
                  }}>{v ? "Editar unidade" : "Editar"}</button>
                  {v ? <button style={{ ...btn, color: "#b91c1c" }} onClick={() => desfazerVenda(l)}>Desfazer venda</button>
                    : <button style={{ ...btn, color: "#b91c1c" }} onClick={() => excluirUnidade(u)}>Excluir</button>}
                </div>
              )}
            </div>
            {v && nota && nota.vendaId === v.id && (
              <div data-vk-nota-venda="1" style={{ borderTop: "1px solid rgba(38,36,33,0.08)", padding: "10px 14px", display: "grid", gap: 8, background: "#fffdf5" }}>
                <label style={{ display: "grid", gap: 4 }}><span style={rot}>Comentário</span>
                  <textarea rows={2} style={{ ...inp, resize: "vertical", fontFamily: "inherit" }} value={nota.observacao} placeholder="Digite um comentário sobre a venda"
                    onChange={(e) => setNota({ ...nota, observacao: e.target.value })} /></label>
                <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 12.5, cursor: "pointer" }}>
                  <input type="checkbox" data-vk-nota-pendente="1" checked={!!nota.contratoPendente} onChange={(e) => setNota({ ...nota, contratoPendente: e.target.checked })} />
                  Contrato pendente de assinatura <span style={{ color: "#6b7280" }}>— continua como contrato firme no recebimento e na prestação de contas</span>
                </label>
                <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                  <button style={btn} onClick={() => setNota(null)}>Cancelar</button>
                  <button data-vk-nota-salvar="1" style={{ ...btn, color: "#fff", background: "#0474f4", borderColor: "#0474f4" }} onClick={salvarNota}>Salvar</button>
                </div>
              </div>
            )}
            {v && ab && (
              <div style={{ borderTop: "1px solid rgba(38,36,33,0.08)" }}>
                {l.contas.map((c, i) => {
                  const vencida = !c.pago && c.vencimento && c.vencimento < hoje;
                  const aqui = recebendo && recebendo.conta.id === c.id;
                  const mudando = mudandoData && mudandoData.conta.id === c.id;
                  return (
                    <div key={c.id} data-vk-receber-venda={c.id} style={{ padding: "9px 14px", borderTop: i ? "1px solid rgba(38,36,33,0.06)" : "none", display: "grid", gap: 6 }}>
                      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", fontSize: 12.5 }}>
                        <span style={{ flex: "1 1 200px", minWidth: 0 }}>
                          <b style={{ fontWeight: 600 }}>{CR_PARTES_DA_VENDA[c.parteVenda] || "Recebimento"}</b>
                          {c.totalParcelas ? ` ${c.parcela}/${c.totalParcelas}` : ""}
                          <span style={{ color: "#6b7280" }}> · {c.pago ? `recebido em ${crDataBR(c.pagoEm)}` : `${vencida ? "venceu" : "vence"} ${crDataBR(c.vencimento)}`}</span>
                        </span>
                        <span style={{ fontWeight: 600, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", color: c.pago ? "#047857" : vencida ? "#b91c1c" : "#111827" }}>
                          {dinheiro(c.pago ? (c.valorPago || c.valor) : c.valor)}</span>
                        {podeEditar && !c.pago && !aqui && !mudando && (
                          <button data-vk-mudar-data="1" style={btn} onClick={() => { setRecebendo(null); setMudandoData({ conta: c, data: String(c.vencimento || "").slice(0, 10), erro: "" }); }}>Alterar data</button>
                        )}
                        {podeEditar && !c.pago && !aqui && !mudando && (
                          <button data-vk-receber-parte="1" style={btn} onClick={() => { setMudandoData(null); setRecebendo({ conta: c, dia: c.vencimento && c.vencimento <= hoje ? c.vencimento : hoje,
                            valor: Number(c.valor).toFixed(2).replace(".", ","), contaBancaria: "", erro: "" }); }}>Receber</button>
                        )}
                        {podeEditar && c.pago && <button style={btn} onClick={() => desfazerRecebimentoDaVenda(c)}>Desfazer</button>}
                      </div>
                      {mudando && (
                        <div data-vk-janela-data="1" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end", background: "#f8fafc", borderRadius: 10, padding: 10 }}>
                          <label style={{ display: "grid", gap: 3 }}><span style={rot}>Nova data</span>
                            <input type="date" data-vk-nova-data="1" style={{ ...inp, width: 160 }} value={mudandoData.data} onChange={(e) => setMudandoData({ ...mudandoData, data: e.target.value, erro: "" })} /></label>
                          <button data-vk-salvar-data="1" style={{ ...(S.btn || {}), padding: "7px 14px", fontSize: 12.5 }} onClick={salvarNovaData}>Salvar</button>
                          <button style={{ ...btn, padding: "7px 14px" }} onClick={() => setMudandoData(null)}>Cancelar</button>
                          {mudandoData.erro && <div style={{ flexBasis: "100%", fontSize: 12, color: "#b91c1c" }}>{mudandoData.erro}</div>}
                        </div>
                      )}
                      {aqui && (
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end", background: "#f8fafc", borderRadius: 10, padding: 10 }}>
                          <label style={{ display: "grid", gap: 3 }}><span style={rot}>Dia em que entrou</span>
                            <input type="date" style={{ ...inp, width: 160 }} value={recebendo.dia} max={hoje} onChange={(e) => setRecebendo({ ...recebendo, dia: e.target.value })} /></label>
                          <label style={{ display: "grid", gap: 3 }}><span style={rot}>Valor recebido</span>
                            {campoDinheiro(recebendo.valor, (v) => setRecebendo({ ...recebendo, valor: v }), { style: { width: 140 } })}</label>
                          {variasContas && (
                            <label style={{ display: "grid", gap: 3 }}><span style={rot}>Entrou na conta</span>
                              <select data-vk-receber-conta="1" style={{ ...inp, width: 170 }} value={recebendo.contaBancaria}
                                onChange={(e) => setRecebendo({ ...recebendo, contaBancaria: e.target.value, erro: "" })}>
                                <option value="">Escolha a conta</option>
                                {contasDoBanco.map((k) => <option key={k.id} value={k.id}>{k.nome}</option>)}
                              </select></label>
                          )}
                          <button data-vk-confirmar-recebimento="1" style={{ ...(S.btn || {}), padding: "7px 14px", fontSize: 12.5 }} onClick={receber}>Lançar recebimento</button>
                          <button style={{ ...btn, padding: "7px 14px" }} onClick={() => setRecebendo(null)}>Cancelar</button>
                          {recebendo.erro && <div style={{ flexBasis: "100%", fontSize: 12, color: "#b91c1c" }}>{recebendo.erro}</div>}
                        </div>
                      )}
                    </div>
                  );
                })}
                {(() => {
                  const pv = provisaoDaVenda(v);
                  const ed = provEd && provEd.vendaId === v.id;
                  const dp = provDesp && provDesp.vendaId === v.id;
                  const ac = provAcerto && provAcerto.vendaId === v.id;
                  const caixa = { display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end", background: "#f8fafc", borderRadius: 10, padding: 10 };
                  return (
                    <div data-vk-provisao-venda={v.id} style={{ padding: "10px 14px", borderTop: "1px solid rgba(38,36,33,0.08)", background: "#fcfcfd", display: "grid", gap: 8 }}>
                      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", fontSize: 12.5 }}>
                        <span style={{ flex: "1 1 220px", minWidth: 0 }}>
                          <b style={{ fontWeight: 600 }}>Provisão de documentação</b>
                          {v.juros ? <span style={{ color: "#6b7280" }}> · juros/correção das parcelas {dinheiro(v.juros)}</span> : null}
                          {pv.valor > 0 || pv.movs.length ? (
                            <div data-vk-provisao-resumo="1" style={{ color: "#4b5563", marginTop: 2 }}>
                              reservado {dinheiro(pv.valor)} · gasto {dinheiro(pv.gasto)}
                              {pv.devolvido ? ` · devolvido ${dinheiro(pv.devolvido)}` : ""}{pv.complemento ? ` · complemento ${dinheiro(pv.complemento)}` : ""}
                              {" · "}<b style={{ color: pv.saldo < -0.005 ? "#b91c1c" : "#111827" }}>saldo {dinheiro(pv.saldo)}</b>
                            </div>
                          ) : <div style={{ color: "#6b7280", marginTop: 2 }}>Nenhuma provisão nesta venda.</div>}
                          {reservadoNoEscritorio && (pv.valor > 0 || reservadoNoEscritorio(v.id) !== 0) && (() => {
                            const noEsc = reservadoNoEscritorio(v.id);
                            const ok = Math.abs(noEsc - pv.valor) < 0.005;
                            return (
                              <div data-vk-provisao-escritorio="1" style={{ marginTop: 2, color: ok ? "#047857" : "#b45309" }}>
                                {ok ? `✓ reservado no escritório (Documentação Empreendimentos): ${dinheiro(noEsc)}`
                                  : `No escritório: ${dinheiro(noEsc)} de ${dinheiro(pv.valor)} reservados em Documentação Empreendimentos`}
                                {!ok && podeEditar && <button data-vk-provisao-reservar="1" style={{ ...btn, marginLeft: 8, padding: "3px 10px" }}
                                  onClick={() => aoGravarObra({ ...obra, vendas: vendasDaObra(obra).map((x) => ({ ...x })) })}>Reservar agora</button>}
                              </div>
                            );
                          })()}
                        </span>
                        {podeEditar && !ed && <button data-vk-provisao-valor="1" style={btn} onClick={() => setProvEd({ vendaId: v.id, valor: pv.valor ? paraCampoBR(pv.valor) : "", erro: "" })}>{pv.valor ? "Alterar valor" : "+ Provisão"}</button>}
                        {podeEditar && (pv.valor > 0 || pv.movs.length > 0) && !dp && <button data-vk-provisao-despesa="1" style={btn} onClick={() => setProvDesp({ vendaId: v.id, descricao: "", valor: "", data: hoje, contaBancaria: "", erro: "" })}>+ Despesa</button>}
                        {podeEditar && Math.abs(pv.saldo) > 0.005 && pv.movs.length > 0 && !ac && <button data-vk-provisao-acertar="1" style={btn} onClick={() => setProvAcerto({ vendaId: v.id, data: hoje, contaBancaria: "", erro: "" })}>Acertar com o comprador</button>}
                      </div>
                      {pv.movs.map((m) => (
                        <div key={m.id} data-vk-provisao-mov={m.tipo} style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", fontSize: 12, paddingLeft: 10, borderLeft: "2px solid #e5e7eb" }}>
                          <span style={{ flex: "1 1 200px", minWidth: 0 }}>{m.descricao} <span style={{ color: "#6b7280" }}>· {m.tipo === "despesa" ? "despesa · " : ""}{crDataBR(m.data)}</span></span>
                          <span style={{ fontWeight: 600, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", color: m.tipo === "complemento" ? "#047857" : "#111827" }}>
                            {m.tipo === "complemento" ? "+ " : "− "}{dinheiro(m.valor)}</span>
                          {podeEditar && <button style={{ ...btn, padding: "3px 10px" }} onClick={() => tirarMovDaProvisao(v.id, m)}>Tirar</button>}
                        </div>
                      ))}
                      {ed && (
                        <div style={caixa}>
                          <label style={{ display: "grid", gap: 3 }}><span style={rot}>Valor da provisão</span>
                            {campoDinheiro(provEd.valor, (x) => setProvEd({ ...provEd, valor: x, erro: "" }), { style: { width: 160 }, "data-vk-provisao-campo": "1" })}</label>
                          <button data-vk-provisao-salvar="1" style={{ ...(S.btn || {}), padding: "7px 14px", fontSize: 12.5 }} onClick={salvarValorDaProvisao}>Salvar</button>
                          <button style={{ ...btn, padding: "7px 14px" }} onClick={() => setProvEd(null)}>Cancelar</button>
                          {provEd.erro && <div style={{ flexBasis: "100%", fontSize: 12, color: "#b91c1c" }}>{provEd.erro}</div>}
                        </div>
                      )}
                      {dp && (
                        <div style={caixa}>
                          <label style={{ display: "grid", gap: 3, flex: "1 1 200px" }}><span style={rot}>Despesa</span>
                            <input data-vk-provisao-desc="1" style={inp} value={provDesp.descricao} placeholder="Digite a despesa de documentação"
                              onChange={(e) => setProvDesp({ ...provDesp, descricao: e.target.value, erro: "" })} /></label>
                          <label style={{ display: "grid", gap: 3 }}><span style={rot}>Valor</span>
                            {campoDinheiro(provDesp.valor, (x) => setProvDesp({ ...provDesp, valor: x, erro: "" }), { style: { width: 140 }, "data-vk-provisao-desp-valor": "1" })}</label>
                          <label style={{ display: "grid", gap: 3 }}><span style={rot}>Data</span>
                            <input type="date" style={{ ...inp, width: 160 }} value={provDesp.data} onChange={(e) => setProvDesp({ ...provDesp, data: e.target.value, erro: "" })} /></label>
                          {variasContas && (
                            <label style={{ display: "grid", gap: 3 }}><span style={rot}>Saiu da conta</span>
                              <select data-vk-provisao-conta="1" style={{ ...inp, width: 170 }} value={provDesp.contaBancaria}
                                onChange={(e) => setProvDesp({ ...provDesp, contaBancaria: e.target.value, erro: "" })}>
                                <option value="">Escolha a conta</option>
                                {contasDoBanco.map((k) => <option key={k.id} value={k.id}>{k.nome}</option>)}
                              </select></label>
                          )}
                          <button data-vk-provisao-lancar="1" style={{ ...(S.btn || {}), padding: "7px 14px", fontSize: 12.5 }} onClick={lancarDespesaDaProvisao}>Lançar</button>
                          <button style={{ ...btn, padding: "7px 14px" }} onClick={() => setProvDesp(null)}>Cancelar</button>
                          {provDesp.erro && <div style={{ flexBasis: "100%", fontSize: 12, color: "#b91c1c" }}>{provDesp.erro}</div>}
                        </div>
                      )}
                      {ac && (
                        <div style={caixa}>
                          <div style={{ flexBasis: "100%", fontSize: 12.5 }}>
                            {pv.saldo > 0
                              ? <>Sobram <b>{dinheiro(pv.saldo)}</b> da provisão: registrar a devolução ao comprador.</>
                              : <>Faltam <b>{dinheiro(-pv.saldo)}</b>: o comprador complementa — entra em "a receber" desta venda.</>}
                          </div>
                          <label style={{ display: "grid", gap: 3 }}><span style={rot}>{pv.saldo > 0 ? "Data da devolução" : "Vencimento"}</span>
                            <input type="date" style={{ ...inp, width: 160 }} value={provAcerto.data} onChange={(e) => setProvAcerto({ ...provAcerto, data: e.target.value, erro: "" })} /></label>
                          {pv.saldo > 0 && variasContas && (
                            <label style={{ display: "grid", gap: 3 }}><span style={rot}>Saiu da conta</span>
                              <select data-vk-provisao-acerto-conta="1" style={{ ...inp, width: 170 }} value={provAcerto.contaBancaria}
                                onChange={(e) => setProvAcerto({ ...provAcerto, contaBancaria: e.target.value, erro: "" })}>
                                <option value="">Escolha a conta</option>
                                {contasDoBanco.map((k) => <option key={k.id} value={k.id}>{k.nome}</option>)}
                              </select></label>
                          )}
                          <button data-vk-provisao-confirmar-acerto="1" style={{ ...(S.btn || {}), padding: "7px 14px", fontSize: 12.5 }} onClick={acertarProvisao}>{pv.saldo > 0 ? "Registrar devolução" : "Lançar complemento"}</button>
                          <button style={{ ...btn, padding: "7px 14px" }} onClick={() => setProvAcerto(null)}>Cancelar</button>
                          {provAcerto.erro && <div style={{ flexBasis: "100%", fontSize: 12, color: "#b91c1c" }}>{provAcerto.erro}</div>}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        );
      })}

      {fv && (
        <div data-vk-modal-venda="1" style={{ position: "fixed", inset: 0, background: "rgba(17,24,39,0.45)", zIndex: 1000, display: "flex",
          alignItems: "flex-start", justifyContent: "center", padding: "max(16px, 4vh) 12px", overflowY: "auto" }}>
          <div style={{ background: "#fff", borderRadius: 16, width: "min(720px, 100%)", boxShadow: "0 20px 50px rgba(0,0,0,0.25)", padding: 18, display: "grid", gap: 12 }}>
            <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 15, fontWeight: 700 }}>{fv.modo === "projecao" ? "Projetar venda" : "Registrar venda"}</div>
                <div style={{ fontSize: 12.5, color: "#6b7280" }}>{(unidadesDaObra(obra).find((u) => u.id === fv.unidadeId) || {}).nome} — sinal, parcelas e liberação do financiamento</div>
              </div>
              <button style={S.btnSec} onClick={() => setFormVenda(null)}>Fechar</button>
            </div>
            <div style={{ display: "grid", gap: 10, gridTemplateColumns: isMobile ? "1fr" : "2fr 1fr 1fr" }}>
              <label style={{ display: "grid", gap: 4 }}><span style={rot}>{fv.modo === "projecao" ? "Interessado (opcional)" : "Comprador"}</span>
                <input data-vk-venda-comprador="1" style={inp} value={fv.comprador} placeholder="Digite o nome do comprador" onChange={(e) => setFormVenda({ ...fv, comprador: e.target.value })} /></label>
              <label style={{ display: "grid", gap: 4 }}><span style={rot}>{fv.modo === "projecao" ? "Data prevista da venda" : "Data da venda"}</span>
                <input type="date" style={inp} value={fv.data} onChange={(e) => setFormVenda({ ...fv, data: e.target.value })} /></label>
              <label style={{ display: "grid", gap: 4 }}><span style={rot}>Valor da venda</span>
                {campoDinheiro(fv.valor, (v) => setFormVenda({ ...fv, valor: v }), { "data-vk-venda-valor": "1" })}</label>
            </div>
            {fv.modo !== "projecao" && (<>
            <div style={{ display: "grid", gap: 8, gridTemplateColumns: isMobile ? "1fr" : "200px 1fr", alignItems: "end" }}>
              <label style={{ display: "grid", gap: 4 }}><span style={rot}>Desconto na venda</span>
                {campoDinheiro(fv.desconto || "", (v) => setFormVenda({ ...fv, desconto: v }), { "data-vk-venda-desconto": "1" })}</label>
              <div data-vk-venda-desconto-aviso="1" style={{ fontSize: 11.5, color: descForm > 0 ? "#1e40af" : "#6b7280", paddingBottom: 6 }}>
                {descForm > 0
                  ? <>O comprador paga <b>{dinheiro(Math.max(0, crValor(fv.valor) - descForm))}</b>{provForm > 0 ? " mais a provisão" : ""}. No extrato do escritório entra a venda pelo valor cheio e, logo abaixo, <b>Desconto de venda − {dinheiro(descForm)}</b> deduzindo as vendas — fora do banco, no mês da venda.</>
                  : "Valor da venda é o de tabela. Se houve desconto, informe aqui: ele sai do que o comprador paga e aparece deduzindo as vendas."}
              </div>
            </div>
            <div style={{ display: "grid", gap: 8, gridTemplateColumns: isMobile ? "1fr" : "200px 1fr", alignItems: "end" }}>
              <label style={{ display: "grid", gap: 4 }}><span style={rot}>Provisão de documentação</span>
                {campoDinheiro(fv.provisao, (v) => setFormVenda({ ...fv, provisao: v }), { "data-vk-venda-provisao": "1" })}</label>
              <div data-vk-venda-provisao-aviso="1" style={{ fontSize: 11.5, color: provForm > 0 ? "#1e40af" : "#6b7280", paddingBottom: 6 }}>
                {provForm > 0
                  ? <>Ao registrar, <b>{dinheiro(provForm)}</b> saem de Venda de imóvel e entram em <b>Documentação Empreendimentos</b> (Provisões e reservas do escritório), no mês da venda — ou no mês aberto, se ele estiver fechado. Fica reservada para ITBI, cartório e registro.</>
                  : "Paga pelo comprador junto com os pagamentos. Fica reservada para ITBI, cartório e registro — não é receita da venda."}
              </div>
            </div>

            </>)}
            <div style={{ display: "grid", gap: 6 }}>
              <div style={{ fontSize: 12.5, fontWeight: 700 }}>Sinal</div>
              {fv.modo !== "projecao" && soltas.length > 0 && (
                <div style={{ display: "grid", gap: 4, background: "#f8fafc", borderRadius: 10, padding: "8px 10px" }}>
                  <div style={{ fontSize: 11.5, color: "#4b5563" }}>Já recebido nesta obra (Venda de imóvel) — marque o que é sinal desta venda, sem lançar de novo:</div>
                  {soltas.map((c) => {
                    const marcado = (fv.sinais || []).some((x) => x.contaId === c.id);
                    return (
                      <label key={c.id} style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 12.5, cursor: "pointer" }}>
                        <input type="checkbox" data-vk-sinal-existente={c.id} checked={marcado} onChange={(e) => setFormVenda({ ...fv,
                          sinais: e.target.checked ? (fv.sinais || []).concat([{ contaId: c.id }]) : (fv.sinais || []).filter((x) => x.contaId !== c.id) })} />
                        <span>{c.descricao || "Venda de imóvel"} · {crDataBR(c.pagoEm)} · <b>{dinheiro(c.valorPago || c.valor)}</b></span>
                      </label>
                    );
                  })}
                </div>
              )}
              {(fv.sinais || []).map((x, i) => x.contaId ? null : (
                <div key={i} style={{ display: "grid", gap: 8, gridTemplateColumns: isMobile ? "1fr 1fr auto" : "160px 160px auto", alignItems: "end" }}>
                  <label style={{ display: "grid", gap: 4 }}><span style={rot}>Valor</span>
                    {campoDinheiro(x.valor || "", (v) => setFormVenda({ ...fv, sinais: fv.sinais.map((y, j) => (j === i ? { ...y, valor: v } : y)) }))}</label>
                  <label style={{ display: "grid", gap: 4 }}><span style={rot}>Data</span>
                    <input type="date" style={inp} value={x.data || ""} onChange={(e) => setFormVenda({ ...fv, sinais: fv.sinais.map((y, j) => (j === i ? { ...y, data: e.target.value } : y)) })} /></label>
                  <button style={btn} onClick={() => setFormVenda({ ...fv, sinais: fv.sinais.filter((_, j) => j !== i) })}>Tirar</button>
                </div>
              ))}
              <button data-vk-mais-sinal="1" style={{ ...btn, justifySelf: "start" }} onClick={() => setFormVenda({ ...fv, sinais: (fv.sinais || []).concat([{ valor: "", data: hoje }]) })}>+ Sinal a receber</button>
            </div>

            <div style={{ display: "grid", gap: 6 }}>
              <div style={{ fontSize: 12.5, fontWeight: 700 }}>Parcelas</div>
              <div style={{ fontSize: 11.5, color: "#4b5563" }}>Todas iguais: um grupo só. Valores escalonados: um grupo para cada valor.</div>
              {(fv.grupos || []).map((g, i) => {
                const ateAnterior = i ? Math.floor(Number(String(fv.grupos[i - 1].ate || "").replace(/\D/g, "")) || 0) : 0;
                const de = ateAnterior + 1;
                const mudar = (campo, v) => setFormVenda({ ...fv, grupos: fv.grupos.map((y, j) => (j === i ? { ...y, [campo]: v } : y)) });
                return (
                  <div key={i} data-vk-grupo-parcelas={i} style={{ display: "grid", gap: 8, alignItems: "end",
                    gridTemplateColumns: isMobile ? "52px 64px 1fr auto" : "110px 120px 160px auto" }}>
                    <div style={{ display: "grid", gap: 4 }}><span style={rot}>{isMobile ? "De" : "Da parcela"}</span>
                      <input readOnly tabIndex={-1} style={{ ...inp, background: "#f3f4f6", color: "#4b5563" }} value={de} /></div>
                    <label style={{ display: "grid", gap: 4 }}><span style={rot}>{isMobile ? "Até" : "Até a parcela"}</span>
                      <input data-vk-grupo-ate="1" inputMode="numeric" style={inp} value={g.ate} placeholder={String(de)}
                        onChange={(e) => mudar("ate", e.target.value.replace(/\D/g, "").slice(0, 3))} /></label>
                    <label style={{ display: "grid", gap: 4 }}><span style={rot}>Valor de cada</span>
                      {campoDinheiro(g.valor, (v) => mudar("valor", v), { "data-vk-grupo-valor": "1" })}</label>
                    {fv.grupos.length > 1
                      ? <button style={{ ...btn, justifySelf: "start", padding: isMobile ? "8px 8px" : "8px 12px" }} onClick={() => setFormVenda({ ...fv, grupos: fv.grupos.filter((_, j) => j !== i) })}>Tirar</button>
                      : <span />}
                  </div>
                );
              })}
              <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                <button data-vk-mais-grupo="1" style={btn} onClick={() => setFormVenda({ ...fv, grupos: (fv.grupos || []).concat([{ ate: "", valor: "" }]) })}>+ Grupo com outro valor</button>
                {gpForm.n > 0 && !gpForm.erro && <span data-vk-resumo-parcelas="1" style={{ fontSize: 12, color: "#4b5563" }}>
                  {gpForm.n} parcela{gpForm.n > 1 ? "s" : ""} · total <b>{dinheiro(gpForm.total)}</b></span>}
              </div>
              <label style={{ display: "grid", gap: 4, maxWidth: isMobile ? "none" : 180 }}><span style={rot}>1º vencimento</span>
                <input data-vk-venda-venc="1" type="date" style={inp} value={fv.primeiroVencimento} onChange={(e) => setFormVenda({ ...fv, primeiroVencimento: e.target.value })} /></label>
              <div style={{ fontSize: 11, color: "#6b7280" }}>As seguintes vencem no mesmo dia dos meses seguintes.</div>
            </div>

            <div style={{ display: "grid", gap: 6 }}>
              <div style={{ fontSize: 12.5, fontWeight: 700 }}>Financiamento do banco</div>
              <div style={{ display: "grid", gap: 8, gridTemplateColumns: isMobile ? "1fr 1fr" : "160px 160px" }}>
                <label style={{ display: "grid", gap: 4 }}><span style={rot}>Valor</span>
                  {campoDinheiro(fv.financiamento, (v) => setFormVenda({ ...fv, financiamento: v }), { "data-vk-venda-fin": "1" })}</label>
                <label style={{ display: "grid", gap: 4 }}><span style={rot}>Liberação prevista</span>
                  <input data-vk-venda-fin-data="1" type="date" style={inp} value={fv.dataFinanciamento} onChange={(e) => setFormVenda({ ...fv, dataFinanciamento: e.target.value })} /></label>
              </div>
            </div>

            {(() => {
              if (fv.modo === "projecao") {
                const confP = conferenciaDaVenda(somaVenda, crValor(fv.valor), 0, 0);
                const okP = somaVenda === 0 || confP.faltam === 0;
                return (
                  <div data-vk-venda-conferencia="1" style={{ fontSize: 12.5, padding: "8px 12px", borderRadius: 10, background: okP ? "#eef5ff" : "#fffbeb", color: okP ? "#1e40af" : "#92400e" }}>
                    {somaVenda === 0 ? <>Sem forma de pagamento: os <b>{dinheiro(crValor(fv.valor))}</b> entram de uma vez na data prevista.</>
                      : <>Sinal + parcelas + financiamento = <b>{dinheiro(somaVenda)}</b> · venda prevista {dinheiro(crValor(fv.valor))}{confP.faltam > 0 ? ` · faltam ${dinheiro(confP.faltam)}` : " ✓"}</>}
                    {" "}Entra como venda estimada no recebimento e na prestação de contas; não cria contas a receber.
                  </div>
                );
              }
              const conf = conferenciaDaVenda(somaVenda, crValor(fv.valor), provForm, descForm);
              const ok = conf.faltam === 0;
              return (
                <div data-vk-venda-conferencia="1" style={{ fontSize: 12.5, padding: "8px 12px", borderRadius: 10,
                  background: ok ? "#ecfdf5" : "#fffbeb", color: ok ? "#047857" : "#92400e" }}>
                  Sinal + parcelas + financiamento = <b>{dinheiro(somaVenda)}</b> · venda {dinheiro(crValor(fv.valor))}
                  {descForm > 0 ? ` − desconto ${dinheiro(descForm)}` : ""}
                  {provForm > 0 ? ` + provisão ${dinheiro(provForm)}` : ""}
                  {conf.faltam > 0 ? ` · faltam ${dinheiro(conf.faltam)}` : conf.juros > 0 ? <> · ✓ inclui <b>{dinheiro(conf.juros)}</b> de juros/correção das parcelas</> : " ✓"}
                </div>
              );
            })()}
            <label style={{ display: "grid", gap: 4 }}><span style={rot}>Comentário</span>
              <textarea rows={2} data-vk-venda-comentario="1" style={{ ...inp, resize: "vertical", fontFamily: "inherit" }} value={fv.observacao || ""}
                placeholder="Digite um comentário sobre a venda" onChange={(e) => setFormVenda({ ...fv, observacao: e.target.value })} /></label>
            {fv.modo !== "projecao" && (
              <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 12.5, cursor: "pointer" }}>
                <input type="checkbox" data-vk-venda-pendente="1" checked={!!fv.contratoPendente} onChange={(e) => setFormVenda({ ...fv, contratoPendente: e.target.checked })} />
                Contrato pendente de assinatura
              </label>
            )}
            {erroVenda && <div style={{ fontSize: 12.5, color: "#b91c1c" }}>{erroVenda}</div>}
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
              <button style={S.btnSec} onClick={() => setFormVenda(null)}>Cancelar</button>
              <button data-vk-salvar-venda="1" style={S.btn} onClick={salvarVenda}>{fv.modo === "projecao" ? "Salvar projeção" : "Registrar venda"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// A janela com o que compõe um valor do resultado. Fecha só pelo Fechar (ou Esc).
// Linha com seta abre o que está dentro dela; Voltar sobe um nível.
function ComposicaoDoResultado({ compor, inicio, isMobile, aoFechar }) {
  const S = typeof EF_ESTILO !== "undefined" ? EF_ESTILO : {};
  const [pilha, setPilha] = useState([inicio]);
  const [abertas, setAbertas] = useState({});
  useEffect(() => {
    const esc = (e) => { if (e.key === "Escape") aoFechar(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);
  const din = (v) => (v < 0 ? "− " : "") + crBRL(Math.abs(v)).replace(" ", "\u00a0"); // o valor não quebra de linha
  const d = compor(pilha[pilha.length - 1]);
  if (!d) return null;
  const abrir = (x) => { setAbertas({}); setPilha([...pilha, x]); };
  const num = { fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", textAlign: "right" };
  const seta = (aberta) => <span aria-hidden="true" style={{ color: "#6b7280", fontSize: 12, width: 12, flex: "none", textAlign: "center", transform: aberta ? "rotate(90deg)" : "none" }}>›</span>;
  const quadro = (t, v, cor) => (
    <div style={{ minWidth: 0, border: "1px solid rgba(38,36,33,0.12)", borderRadius: 10, padding: isMobile ? "8px 7px" : "8px 10px" }}>
      <div style={{ fontSize: 11, color: "#4b5563" }}>{t}</div>
      <div style={{ fontSize: isMobile ? 12 : 14, whiteSpace: "nowrap", fontWeight: 700, color: cor || "#111827", fontVariantNumeric: "tabular-nums" }}>{din(v)}</div>
    </div>
  );
  const lancamento = (x, i, recuo) => (
    <div key={(x.id || "l") + i} data-vk-comp-linha="1" style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: recuo ? "7px 18px 7px 40px" : "10px 18px", borderTop: "1px solid #f3f4f6", background: recuo ? "#fafafa" : "#fff" }}>
      {x.data !== undefined && <div style={{ flex: "0 0 62px", fontSize: 11.5, color: "#6b7280", paddingTop: 1, fontVariantNumeric: "tabular-nums" }}>{x.data ? `${x.data.slice(8, 10)}/${x.data.slice(5, 7)}/${x.data.slice(2, 4)}` : "—"}</div>}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: recuo ? 12.5 : 13, color: "#111827", overflowWrap: "anywhere" }}>{x.nome}</div>
        {x.detalhe ? <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 2, overflowWrap: "anywhere" }}>{x.detalhe}</div> : null}
        {x.conta && typeof LinksDeAnexo === "function" && <div style={{ fontSize: 11, marginTop: 2 }}><LinksDeAnexo transacao={x.conta} compacto /></div>}
      </div>
      <div style={{ ...num, fontSize: recuo ? 12.5 : 13, fontWeight: 600, color: x.valor < 0 ? "#b91c1c" : "#111827" }}>{din(x.valor)}</div>
    </div>
  );
  const gradeC = isMobile ? "12px minmax(0,1fr) 92px 92px" : "12px minmax(0,1fr) 130px 130px";
  const quantos = d.contas ? `${d.contas.length} ${d.contas.length === 1 ? "conta" : "contas"}` : `${d.linhas.length} ${d.linhas.length === 1 ? "item" : "itens"}`;
  return (
    <div data-vk-comp-resultado="1" style={{ position: "fixed", inset: 0, background: "rgba(17,24,39,0.45)", zIndex: 1000, display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "max(16px, 4vh) 12px", overflowY: "auto" }}>
      <div role="dialog" aria-label={d.titulo} style={{ background: "#fff", borderRadius: 16, width: "min(760px, 100%)", boxShadow: "0 20px 50px rgba(0,0,0,0.25)", display: "flex", flexDirection: "column", maxHeight: "calc(100vh - 32px)" }}>
        <div style={{ padding: "16px 18px 12px", borderBottom: "1px solid rgba(38,36,33,0.10)", display: "flex", gap: 12, alignItems: "flex-start" }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            {pilha.length > 1 && <button data-vk-comp-voltar="1" onClick={() => { setAbertas({}); setPilha(pilha.slice(0, -1)); }} style={{ background: "none", border: "none", padding: "0 0 6px", color: "#4b5563", cursor: "pointer", fontFamily: "inherit", fontSize: 12 }}>← Voltar</button>}
            <div style={{ fontSize: 15, fontWeight: 700, color: "#111827" }}>{d.titulo}</div>
            <div style={{ fontSize: 12.5, color: "#6b7280", marginTop: 2 }}>{[d.sub, quantos].filter(Boolean).join(" · ")} · <b style={{ color: d.total < 0 ? "#b91c1c" : "#111827" }}>{din(d.total)}</b></div>
          </div>
          <button style={S.btnSec} onClick={aoFechar}>Fechar</button>
        </div>
        <div style={{ overflowY: "auto" }}>
          {d.contas && (
            <div style={{ padding: "12px 18px", display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
              {quadro("Estimado", d.estimado)}
              {quadro("Já lançado", d.incorrido)}
              {d.falta >= 0 ? quadro("Falta lançar", d.falta) : quadro("Passou", -d.falta, "#b91c1c")}
            </div>
          )}
          {d.nota ? <div style={{ padding: d.contas ? "0 18px 12px" : "10px 18px", fontSize: 12, color: "#4b5563", lineHeight: 1.45 }}>{d.nota}</div> : null}
          {d.contas && (
            <div style={{ display: "grid", gridTemplateColumns: gradeC, gap: 8, padding: "7px 18px", fontSize: 10.5, fontWeight: 700, color: "#4b5563", letterSpacing: .4, background: "#fafafa", borderTop: "1px solid #f3f4f6" }}>
              <span /><span>CONTA</span><span style={num}>ESTIMADO</span><span style={num}>LANÇADO</span>
            </div>
          )}
          {(d.contas || []).map((c) => { const tem = c.lancamentos.length > 0, ab = !!abertas[c.id]; return (
            <div key={c.id || "sem"}>
              <button data-vk-comp-conta={c.id} disabled={!tem} aria-expanded={tem ? ab : undefined} onClick={() => setAbertas({ ...abertas, [c.id]: !ab })}
                style={{ display: "grid", gridTemplateColumns: gradeC, gap: 8, width: "100%", alignItems: "center", padding: "10px 18px", border: "none", borderTop: "1px solid #f3f4f6", background: "#fff", fontFamily: "inherit", fontSize: 13, color: "#111827", textAlign: "left", cursor: tem ? "pointer" : "default" }}>
                {tem ? seta(ab) : <span />}
                <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{c.nome}
                  <span style={{ display: "block", fontSize: 11.5, color: "#6b7280", marginTop: 1 }}>{tem ? `${c.lancamentos.length} ${c.lancamentos.length === 1 ? "lançamento" : "lançamentos"}` : "nada lançado ainda"}</span></span>
                <span style={{ ...num, color: "#4b5563" }}>{c.estimado ? din(c.estimado) : "—"}</span>
                <span style={{ ...num, fontWeight: 600, color: c.estimado && c.incorrido > c.estimado ? "#b91c1c" : "#111827" }}>{c.incorrido ? din(c.incorrido) : "—"}</span>
              </button>
              {ab && c.lancamentos.map((x, i) => lancamento(x, i, true))}
            </div>); })}
          {!d.contas && !d.linhas.length && <div style={{ padding: 18, fontSize: 13, color: "#6b7280" }}>Nada lançado aqui ainda.</div>}
          {d.linhas.map((x, i) => (x.abre ? (
            <button key={x.nome} data-vk-comp-abre="1" onClick={() => abrir(x.abre)} style={{ display: "flex", gap: 10, width: "100%", alignItems: "center", padding: "11px 18px", border: "none", borderTop: "1px solid #f3f4f6", background: "#fff", fontFamily: "inherit", textAlign: "left", cursor: "pointer" }}>
              <span style={{ flex: 1, minWidth: 0 }}><span style={{ fontSize: 13, color: "#111827" }}>{x.nome}</span>{x.detalhe ? <span style={{ display: "block", fontSize: 11.5, color: "#6b7280", marginTop: 2 }}>{x.detalhe}</span> : null}</span>
              <span style={{ ...num, fontSize: 13, fontWeight: 600, color: x.valor < 0 ? "#b91c1c" : "#111827" }}>{din(x.valor)}</span>{seta(false)}
            </button>) : lancamento(x, i, false)))}
        </div>
        <div style={{ padding: "10px 18px 14px", borderTop: "1px solid rgba(38,36,33,0.10)", display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ flex: 1, minWidth: 0, fontSize: 13 }}>{d.contas ? "Previsto" : "Total"} <b data-vk-comp-total="1" style={{ marginLeft: 6 }}>{din(d.total)}</b></div>
          <button style={S.btnSec} onClick={aoFechar}>Fechar</button>
        </div>
      </div>
    </div>
  );
}

// ── Resultado do empreendimento (tela) ─────────────────────────
function ResultadoDoEmpreendimento({ obra, plano, estimativaPorConta, isMobile, aoVoltar }) {
  const r = resultadoDoEmpreendimento(obra, { plano, estimativaPorConta });
  // dois cliques (ou dois toques, contados aqui: no celular o do navegador vira zoom) abrem o que compõe o valor
  const [abrindo, setAbrindo] = useState(null);
  const ultimo = useRef({ k: "", t: 0 });
  const abre = (alvo, v) => {
    if (Math.abs(Number(v) || 0) < 0.005) return {};
    const k = JSON.stringify(alvo);
    return { "data-vk-abre": k, title: "Clique duas vezes para ver o que compõe", onClick: () => {
      const agora = Date.now();
      if (ultimo.current.k === k && agora - ultimo.current.t < 450) {
        ultimo.current = { k: "", t: 0 };
        try { window.getSelection().removeAllRanges(); } catch (_) { /* nada */ }
        setAbrindo(alvo);
      } else ultimo.current = { k, t: agora };
    } };
  };
  const mao = (v) => (Math.abs(Number(v) || 0) < 0.005 ? {} : { cursor: "pointer", userSelect: "none", WebkitUserSelect: "none", touchAction: "manipulation" });
  const din = (v) => crBRL(v);
  const pct = (x) => (x == null ? "—" : (Math.round(x * 1000) / 10).toLocaleString("pt-BR") + "%");
  const card = { border: "1px solid rgba(38,36,33,0.14)", borderRadius: 14, padding: "12px 14px", background: "#fff" };
  const tile = (t, v, sub, cor, alvo, n) => (
    <div {...(alvo ? abre(alvo, n) : {})} style={{ ...card, ...(alvo ? mao(n) : {}) }}>
      <div style={{ fontSize: 11.5, color: "#4b5563", marginBottom: 4 }}>{t}</div>
      <div style={{ fontSize: 18, fontWeight: 700, color: cor || "#111827", fontVariantNumeric: "tabular-nums" }}>{v}</div>
      {sub ? <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 3 }}>{sub}</div> : null}
    </div>
  );
  const num = { textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" };
  const linha = (rot, v, opc) => {
    const o2 = opc || {};
    return (
      <div key={rot} {...(o2.alvo ? abre(o2.alvo, v) : {})} style={{ ...(o2.alvo ? mao(v) : {}), display: "flex", gap: 10, padding: o2.forte ? "9px 12px" : "6px 12px", borderTop: "1px solid rgba(38,36,33,0.07)",
        background: o2.forte ? "#fafafa" : "#fff", fontSize: o2.forte ? 13 : 12.5, fontWeight: o2.forte ? 700 : 400 }}>
        <span style={{ flex: 1, minWidth: 0, color: o2.sub ? "#6b7280" : "#111827", paddingLeft: o2.sub ? 14 : 0 }}>{rot}</span>
        <span style={{ ...num, color: o2.cor || (v < 0 ? "#b91c1c" : "#111827") }}>{o2.texto != null ? o2.texto : din(v)}</span>
      </div>
    );
  };
  const corRes = r.resultado.valor < 0 ? "#b91c1c" : "#047857";
  return (
    <div data-vk-resultado-emp="1" style={{ display: "grid", gap: 14 }}>
      {aoVoltar && <button onClick={aoVoltar} style={{ background: "none", border: "none", padding: 0, color: "#4b5563", cursor: "pointer", fontFamily: "inherit", fontSize: 12, justifySelf: "start" }}>← Voltar</button>}
      <div>
        <div style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>Resultado (P&amp;L)</div>
        <div style={{ fontSize: 12.5, color: "#4b5563", marginTop: 2 }}>{(obra || {}).nome} — o empreendimento dá lucro? Vendas pelo contrato, custo total previsto</div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "repeat(4, 1fr)", gap: 12 }}>
        {tile("Receita total (VGV)", din(r.receita.total), `${din(r.receita.vendida)} vendido · ${din(r.receita.estoque)} a vender`, null, { receita: "total" }, r.receita.total)}
        {tile("Custo total previsto", din(r.custo.previsto), `${din(r.custo.incorrido)} já incorrido`, null, { custo: "previsto" }, r.custo.previsto)}
        {tile("Resultado previsto", din(r.resultado.valor), `margem ${pct(r.resultado.margem)}`, corRes, { resultado: true }, r.resultado.valor)}
        {tile("Custo executado", pct(r.executado), "do custo previsto", null, { custo: "incorrido" }, r.custo.incorrido)}
      </div>
      <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: -4 }}>{isMobile ? "Toque" : "Clique"} duas vezes num valor para ver o que o compõe.</div>
      {abrindo && <ComposicaoDoResultado compor={(a) => composicaoDoResultado(obra, { plano, estimativaPorConta }, a)} inicio={abrindo} isMobile={isMobile} aoFechar={() => setAbrindo(null)} />}

      <div data-vk-dre="1" style={{ border: "1px solid rgba(38,36,33,0.12)", borderRadius: 12, overflow: "hidden" }}>
        <div style={{ padding: "8px 12px", fontSize: 10.5, fontWeight: 700, color: "#4b5563", letterSpacing: .4, background: "#fafafa" }}>DEMONSTRATIVO DO RESULTADO — PREVISTO</div>
        {linha("Vendas contratadas", r.receita.vendida, { alvo: { receita: "vendida" } })}
        {r.receita.descontos ? linha("(−) Descontos de venda", -r.receita.descontos, { sub: true, alvo: { receita: "descontos" }, texto: "− " + din(r.receita.descontos), cor: "#b91c1c" }) : null}
        {linha("Unidades a vender (preço estimado)", r.receita.estoque, { sub: true, alvo: { receita: "estoque" } })}
        {r.receita.juros ? linha("Receita financeira (juros/correção das parcelas)", r.receita.juros, { sub: true, alvo: { receita: "juros" } }) : null}
        {linha("= Receita total", r.receita.total, { forte: true, alvo: { receita: "total" } })}
        {r.grupos.map((g) => linha(g.nome, -g.previsto, { sub: true, alvo: { grupo: g.id, coluna: "previsto" }, texto: "− " + din(g.previsto), cor: "#b91c1c" }))}
        {linha("= Custo total", -r.custo.previsto, { forte: true, alvo: { custo: "previsto" }, texto: "− " + din(r.custo.previsto), cor: "#b91c1c" })}
        {linha("= Resultado", r.resultado.valor, { forte: true, alvo: { resultado: true }, cor: corRes })}
        {linha("Margem", 0, { texto: pct(r.resultado.margem), cor: "#4b5563" })}
      </div>

      <div data-vk-custo-emp="1" style={{ border: "1px solid rgba(38,36,33,0.12)", borderRadius: 12, overflow: "hidden" }}>
        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0,1fr) 90px 90px" : "minmax(0,1fr) 150px 150px 150px 90px", gap: 8,
          padding: "8px 12px", fontSize: 10.5, fontWeight: 700, color: "#4b5563", letterSpacing: .4, background: "#fafafa" }}>
          <span>CUSTO</span>{!isMobile && <span style={num}>ESTIMADO</span>}<span style={num}>INCORRIDO</span><span style={num}>PREVISTO</span>{!isMobile && <span style={num}>EXECUTADO</span>}
        </div>
        {r.grupos.map((g) => (
          <div key={g.id} style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0,1fr) 90px 90px" : "minmax(0,1fr) 150px 150px 150px 90px", gap: 8,
            padding: "6px 12px", borderTop: "1px solid rgba(38,36,33,0.07)", fontSize: 12.5 }}>
            <span style={{ minWidth: 0 }}>{g.nome}</span>
            {!isMobile && <span {...abre({ grupo: g.id, coluna: "estimado" }, g.estimado)} style={{ ...num, ...mao(g.estimado), color: "#6b7280" }}>{g.estimado ? din(g.estimado) : "—"}</span>}
            <span {...abre({ grupo: g.id, coluna: "incorrido" }, g.incorrido)} style={{ ...num, ...mao(g.incorrido) }}>{din(g.incorrido)}</span>
            <span {...abre({ grupo: g.id, coluna: "previsto" }, g.previsto)} style={{ ...num, ...mao(g.previsto), fontWeight: 600 }}>{din(g.previsto)}</span>
            {!isMobile && <span style={{ ...num, color: "#6b7280" }}>{g.previsto ? pct(g.incorrido / g.previsto) : "—"}</span>}
          </div>
        ))}
        {!r.grupos.length && <div style={{ padding: 12, fontSize: 12.5, color: "#6b7280" }}>Nenhum custo lançado nem estimado ainda.</div>}
      </div>

      {r.unidades.length > 0 && (
        <div data-vk-unidades-res="1" style={{ border: "1px solid rgba(38,36,33,0.12)", borderRadius: 12, overflow: "hidden" }}>
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0,1fr) 92px 92px" : "minmax(0,1fr) 140px 140px 140px 90px", gap: 8,
            padding: "8px 12px", fontSize: 10.5, fontWeight: 700, color: "#4b5563", letterSpacing: .4, background: "#fafafa" }}>
            <span>UNIDADE</span>{!isMobile && <span style={num}>RECEITA</span>}<span style={num}>CUSTO</span><span style={num}>RESULTADO</span>{!isMobile && <span style={num}>MARGEM</span>}
          </div>
          {r.unidades.map((l) => (
            <div key={l.unidade.id} style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0,1fr) 92px 92px" : "minmax(0,1fr) 140px 140px 140px 90px", gap: 8,
              padding: "7px 12px", borderTop: "1px solid rgba(38,36,33,0.07)", fontSize: 12.5, alignItems: "center" }}>
              <span style={{ minWidth: 0 }}>{l.unidade.nome}
                <span style={{ fontSize: 10.5, marginLeft: 6, padding: "1px 7px", borderRadius: 999, background: l.venda ? "#eef5ff" : "#f3f4f6", color: l.venda ? "#0474f4" : "#4b5563" }}>
                  {l.venda ? "vendida" : "a vender"}</span>
                {isMobile && <div style={{ fontSize: 11, color: "#6b7280" }}>receita {din(l.preco - l.desconto + l.juros)}</div>}</span>
              {!isMobile && <span {...abre({ unidade: l.unidade.id, coluna: "receita" }, l.preco)} style={{ ...num, ...mao(l.preco) }}>{din(l.preco - l.desconto + l.juros)}</span>}
              <span {...abre({ unidade: l.unidade.id, coluna: "custo" }, l.custo)} style={{ ...num, ...mao(l.custo) }}>{din(l.custo)}</span>
              <span {...abre({ unidade: l.unidade.id, coluna: "resultado" }, l.resultado)} style={{ ...num, ...mao(l.resultado), fontWeight: 600, color: l.resultado < 0 ? "#b91c1c" : "#047857" }}>{din(l.resultado)}</span>
              {!isMobile && <span style={{ ...num, color: "#6b7280" }}>{pct(l.margem)}</span>}
            </div>
          ))}
          {r.vendidas.quantas > 0 && (
            <div style={{ padding: "8px 12px", borderTop: "1px solid rgba(38,36,33,0.10)", background: "#fafafa", fontSize: 12.5 }}>
              <b>Vendidas ({r.vendidas.quantas}):</b> receita {din(r.vendidas.receita)} · custo {din(r.vendidas.custo)} · resultado{" "}
              <b style={{ color: r.vendidas.resultado < 0 ? "#b91c1c" : "#047857" }}>{din(r.vendidas.resultado)}</b> ({pct(r.vendidas.margem)})
            </div>
          )}
        </div>
      )}
      <div style={{ fontSize: 11, color: "#6b7280", lineHeight: 1.5 }}>
        Por competência. A venda entra pelo contrato, sem a provisão de documentação (é do comprador); as unidades não vendidas entram pelo preço estimado.
        O custo de cada grupo é o maior entre o estimado (Físico-Financeiro → Preencher) e o já incorrido (toda conta lançada na obra, paga ou a pagar).
        Por unidade, o custo é rateado por {r.rateio}. O caixa (o que entrou e saiu do banco) fica no extrato do escritório.
      </div>
    </div>
  );
}
