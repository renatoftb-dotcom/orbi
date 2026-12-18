// ═══════════════════════════════════════════════════════════════
// ESCRITÓRIO-FINANCEIRO — Taxonomia e cálculo do extrato do escritório
// ═══════════════════════════════════════════════════════════════
// Nasce da planilha que o escritório usa desde 2020 (4.780 lançamentos,
// jan/2020 a nov/2026). Lá são duas abas: uma base de dados, uma linha por
// lançamento, e um P&L mensal montado a partir dela. O P&L não tem fórmula
// nenhuma — são valores colados —, e é esse o motivo deste módulo existir:
// aqui a conta é feita na hora, a partir dos lançamentos.
//
// A regra de ouro da migração: os saldos mensais fechados contra o extrato
// bancário até agosto/2026 NÃO mudam. Podemos reclassificar conta, renomear
// e reagrupar; a matemática e o saldo final de cada mês continuam iguais.
// Por isso a conta de cada bloco é uma soma por conta contábil e mês, do
// mesmo jeito que a planilha faz — e os testes conferem os 83 meses.
//
// Nesta primeira entrega o módulo tem SÓ a taxonomia, as regras de
// validação e o cálculo. Nenhuma UI. Os `id` de conta e unidade são chave
// gravada no lançamento: nunca renomear nem reordenar depois que houver
// dado gravado.
// ═══════════════════════════════════════════════════════════════

// ── Unidades de negócio ─────────────────────────────────────────
// É o eixo que diz de quem é o dinheiro, e ele decide o resto:
//  - Escritório      — o que é do escritório, e é o único que forma resultado.
//  - Projetos        — honorário e custo direto de um projeto.
//  - Gestão de obras — dinheiro do cliente que só PASSA pela conta do
//                      escritório: ele deposita, o escritório paga a obra.
//  - Empreendimento  — investimento do próprio escritório (terreno, casa
//                      para vender). Não é despesa: vira valor do imóvel, e
//                      só vira resultado no dia da venda.
const UNIDADES_NEGOCIO = [
  { id: "escritorio",     nome: "Escritório",      exigeCliente: false, exigeObra: false, exigeEmpreendimento: false },
  { id: "projetos",       nome: "Projetos",        exigeCliente: true,  exigeObra: false, exigeEmpreendimento: false },
  { id: "gestao_obras",   nome: "Gestão de obras", exigeCliente: true,  exigeObra: true,  exigeEmpreendimento: false },
  { id: "empreendimento", nome: "Empreendimento",  exigeCliente: false, exigeObra: false, exigeEmpreendimento: true  },
];

// ── Blocos do extrato ───────────────────────────────────────────
// `sinal` é o que o bloco faz com o dinheiro na conta bancária (+1 entra,
// -1 sai). `resultado` diz se o bloco forma o resultado do escritório —
// dinheiro de cliente em trânsito e investimento em imóvel não formam.
const GRUPOS_ESCRITORIO = [
  { id: "gestao_entradas", titulo: "ENTRADAS GESTÃO",      sinal: +1, resultado: false, bloco: "gestao" },
  { id: "gestao_saidas",   titulo: "SAÍDAS GESTÃO",        sinal: -1, resultado: false, bloco: "gestao" },
  { id: "receitas",        titulo: "RECEITAS ESCRITÓRIO",  sinal: +1, resultado: true,  bloco: "escritorio" },
  { id: "despesas",        titulo: "DESPESAS ESCRITÓRIO",  sinal: -1, resultado: true,  bloco: "escritorio" },
  { id: "emp_entradas",    titulo: "VENDAS DE EMPREENDIMENTO", sinal: +1, resultado: false, bloco: "empreendimento" },
  // Dinheiro que ENTRA para tocar o empreendimento — hoje o do próprio
  // escritório, amanhã o de um investidor. Fica em grupo separado de proprósito:
  // em "vendas" ele viraria lucro que ninguém recebeu, e em "investimento" viraria
  // custo em dobro (entra o dinheiro, depois sai para a obra).
  { id: "emp_aportes",     titulo: "APORTES EM EMPREENDIMENTO", sinal: +1, resultado: false, bloco: "empreendimento" },
  { id: "emp_saidas",      titulo: "INVESTIMENTO EM EMPREENDIMENTO", sinal: -1, resultado: false, bloco: "empreendimento" },
  // O mútuo dos investidores: dinheiro de terceiro que entra no banco para
  // tocar o empreendimento e sai de volta no resgate. Não é venda, nem
  // aporte próprio (que é troca de bolso), nem custo — entra no saldo do
  // banco e não forma resultado. Os juros do resgate vão para as despesas
  // do escritório (Juros de mútuo), fora do custo do empreendimento.
  { id: "emp_mutuos",            titulo: "MÚTUOS DE INVESTIDORES (RECEBIDOS)", sinal: +1, resultado: false, bloco: "empreendimento" },
  { id: "emp_mutuos_devolucoes", titulo: "MÚTUOS DE INVESTIDORES (DEVOLVIDOS)", sinal: -1, resultado: false, bloco: "empreendimento" },
  { id: "socios",          titulo: "RETIRADAS E OUTROS",   sinal: -1, resultado: false, bloco: "socios" },
  { id: "socios_entradas", titulo: "DEVOLUÇÕES E APORTES", sinal: +1, resultado: false, bloco: "socios" },
  // O banco debita e devolve: boleto estornado, débito em duplicidade
  // devolvido. As duas pontas entram na mesma conta — o débito como saída,
  // o crédito como estorno — e se anulam. Mexe no saldo do banco no dia,
  // nunca no resultado.
  { id: "ajustes_bancarios", titulo: "ESTORNOS E AJUSTES BANCÁRIOS", sinal: -1, resultado: false, bloco: "ajustes" },
  // Dinheiro guardado para pagar alguém — provisões e reservas:
  //  · a parte da engenharia que veio junto com o projeto. No recebimento ela
  //    é receita (o projeto inteiro) e custo de parceiro — e o dinheiro fica
  //    aqui até ser pago ao engenheiro, quando sai como estorno da reserva
  //    (sem custo de novo);
  //  · a documentação dos empreendimentos: o que o comprador paga junto com o
  //    imóvel para ITBI, cartório e registro. É dele, não é receita da venda.
  { id: "reservas", titulo: "PROVISÕES E RESERVAS", sinal: +1, resultado: false, bloco: "reservas" },
  // Dinheiro que só troca de bolso entre as contas bancárias do escritório
  // (Sicoob → Cora). Cada transferência são duas linhas, uma em cada conta,
  // que se anulam no saldo total — e nunca entram no resultado.
  { id: "transf_entradas", titulo: "TRANSFERÊNCIAS RECEBIDAS (ENTRE CONTAS)", sinal: +1, resultado: false, bloco: "transferencias" },
  { id: "transf_saidas",   titulo: "TRANSFERÊNCIAS ENVIADAS (ENTRE CONTAS)",  sinal: -1, resultado: false, bloco: "transferencias" },
];

// ── Plano de contas ─────────────────────────────────────────────
// `apelidos` são os nomes exatos que aparecem na planilha — é por eles que
// o importador reconhece o histórico. A comparação ignora maiúsculas e
// acentos, como o SOMASE do Excel faz.
const PLANO_CONTAS_ESCRITORIO = [
  // ── entradas de gestão (dinheiro do cliente) ──────────────
  { id: "dep_consignacao", nome: "Depósito em consignação", grupo: "gestao_entradas", unidades: ["gestao_obras"],
    apelidos: ["Depósito em consignação"] },
  { id: "reembolsos",      nome: "Reembolsos",              grupo: "gestao_entradas", unidades: ["gestao_obras", "projetos"],
    apelidos: ["Reembolsos"] },

  // ── saídas de gestão ──────────────────────────────────────
  { id: "pagamentos_compras", nome: "Pagamentos e compras", grupo: "gestao_saidas", unidades: ["gestao_obras", "projetos"],
    apelidos: ["Pagamentos e compras"] },

  // ── receitas do escritório ────────────────────────────────
  { id: "rec_projetos",   nome: "Receita Projetos",  grupo: "receitas", unidades: ["projetos", "escritorio"],
    apelidos: ["Receita Projetos", "Receita projetos"] },
  { id: "rec_gestao",     nome: "Receita Gestão",    grupo: "receitas", unidades: ["gestao_obras", "escritorio"],
    apelidos: ["Receita Gestão"] },
  { id: "rec_comissoes",  nome: "Receita Comissões", grupo: "receitas", unidades: ["escritorio", "projetos"],
    apelidos: ["Receita Comissões"] },
  { id: "rec_financeira", nome: "Receita Financeira", grupo: "receitas", unidades: ["escritorio"],
    apelidos: ["Receita Financeira"] },

  // ── despesas do escritório ────────────────────────────────
  { id: "parceiros",        nome: "Parceiros Arquitetos e Engenheiros", grupo: "despesas", unidades: ["escritorio", "projetos"],
    apelidos: ["Parceiros Arquitetos e Engenheiros"] },
  { id: "marketing",        nome: "Marketing e Publicidade",  grupo: "despesas", unidades: ["escritorio"], apelidos: ["Marketing e Publicidade"] },
  { id: "cartao_credito",   nome: "Cartão de crédito",        grupo: "despesas", unidades: ["escritorio"], apelidos: ["Cartão de crédito"] },
  { id: "luz_agua_net",     nome: "Luz, Água e Internet",     grupo: "despesas", unidades: ["escritorio"], apelidos: ["Luz, Água e Internet"] },
  { id: "jardim_limpeza",   nome: "Jardim e limpeza",         grupo: "despesas", unidades: ["escritorio"], apelidos: ["Jardim e limpeza"] },
  { id: "contabilidade",    nome: "Contabilidade e outros",   grupo: "despesas", unidades: ["escritorio"], apelidos: ["Contabilidade e outros"] },
  { id: "utensilios",       nome: "Utensílios em geral",      grupo: "despesas", unidades: ["escritorio"], apelidos: ["Utensílios em geral"] },
  { id: "imobilizado",      nome: "Investimento (Máquinas, reforma)", grupo: "despesas", unidades: ["escritorio"],
    apelidos: ["Investimento (Máquinas, reforma)"] },
  { id: "taxas_impostos",   nome: "Taxas e impostos",         grupo: "despesas", unidades: ["escritorio", "projetos"], apelidos: ["Taxas e impostos"] },
  { id: "rrt_impressoes",   nome: "RRTs e Impressões",        grupo: "despesas", unidades: ["escritorio", "projetos"], apelidos: ["RRTs e Impressões"] },
  { id: "desp_outros",      nome: "Outros",                   grupo: "despesas", unidades: ["escritorio"], apelidos: ["Outros"] },
  // juros e multa de boleto pago com atraso: custo financeiro do escritório,
  // não do item comprado (o item entra na obra pelo valor da nota)
  { id: "juros_multas",     nome: "Juros e multas por atraso", grupo: "despesas", unidades: ["escritorio"], apelidos: ["Juros e multas"] },
  // a remuneração paga ao investidor no resgate do mútuo: custo financeiro
  // do escritório, não do empreendimento
  { id: "juros_mutuo",      nome: "Juros de mútuo (investidores)", grupo: "despesas", unidades: ["escritorio"], apelidos: [] },

  // ── empreendimento (novo) ─────────────────────────────────
  // Enquanto constrói, cada custo soma no valor do imóvel e não no
  // resultado do mês. No dia da venda, a receita entra e o custo
  // acumulado sai de uma vez — é lá que o lucro aparece.
  { id: "emp_terreno",    nome: "Aquisição de terreno",   grupo: "emp_saidas",   unidades: ["empreendimento"], apelidos: [] },
  { id: "emp_construcao", nome: "Construção",             grupo: "emp_saidas",   unidades: ["empreendimento"], apelidos: [] },
  { id: "emp_taxas",      nome: "Taxas e registros",      grupo: "emp_saidas",   unidades: ["empreendimento"], apelidos: [] },
  { id: "emp_corretagem", nome: "Corretagem",             grupo: "emp_saidas",   unidades: ["empreendimento"], apelidos: [] },
  // A documentação que o comprador paga junto com o imóvel (ITBI, cartório,
  // registro). Como a engenharia no projeto (custo em Parceiros e o dinheiro
  // guardado na reserva): a Venda de imóvel entra inteira, este custo entra
  // no mesmo mês e o dinheiro fica em Documentação Empreendimentos, fora do
  // disponível. Nenhum dos dois passa pelo banco — é troca de bolso. As
  // despesas de verdade (ITBI, cartório) saem depois da reserva, pelo banco,
  // sem virar custo de novo. Nasce sozinho da provisão da venda.
  { id: "emp_documentacao", nome: "Documentação do comprador", grupo: "emp_saidas", unidades: ["empreendimento"], apelidos: [], interna: true },
  { id: "emp_venda",      nome: "Venda de imóvel",        grupo: "emp_entradas", unidades: ["empreendimento"], apelidos: [] },
  // o desconto concedido na venda: entra negativo, deduzindo as vendas (par
  // fora do banco com a venda pelo valor de tabela — ver provisaoNoEscritorio)
  { id: "emp_desconto_venda", nome: "Desconto de venda", grupo: "emp_entradas", unidades: ["empreendimento"], apelidos: [], interna: true },
  { id: "emp_aporte",     nome: "Aporte no empreendimento", grupo: "emp_aportes", unidades: ["empreendimento"], apelidos: [] },
  // O mútuo do investidor: dinheiro de terceiro que entra na conta do
  // empreendimento — passa pelo banco (ao contrário do aporte próprio) e não
  // é resultado; volta a ele no resgate.
  // o aporte do investidor: entra nos números do empreendimento (soma no
  // saldo dele) e, no pé do extrato, sai do disponível como provisão para a
  // devolução — junto com os juros reservados mês a mês
  { id: "emp_mutuo",      nome: "Aportes de investidores",  grupo: "emp_mutuos", unidades: ["empreendimento"], apelidos: ["Aportes investidores", "Mútuo de investidores"] },
  // a devolução do valor emprestado, no resgate (os juros são despesa do escritório)
  { id: "emp_mutuo_devolucao", nome: "Devolução de mútuo",  grupo: "emp_mutuos_devolucoes", unidades: ["empreendimento"], apelidos: [] },

  // ── sócios (não é resultado; é conta corrente) ────────────
  // O escritório paga algo do sócio pela conta dele e depois é reembolsado.
  // Isso não é despesa nem receita: é dinheiro indo e voltando, e some
  // quando as duas pontas se encontram.
  { id: "retiradas_socios",  nome: "Retiradas Sócios",       grupo: "socios",          unidades: ["escritorio"], apelidos: ["Retiradas Sócios"] },
  { id: "emprestimos",       nome: "Empréstimos",            grupo: "socios",          unidades: ["escritorio"], apelidos: ["Empréstimos"] },
  { id: "adiant_socio",      nome: "Adiantamento a sócio",   grupo: "socios",          unidades: ["escritorio"], apelidos: [] },
  { id: "reemb_socio",       nome: "Reembolso de sócio",     grupo: "socios_entradas", unidades: ["escritorio"], apelidos: [] },

  // ── estornos do banco (não é resultado; débito e crédito se anulam) ──
  // ── transferência entre contas do escritório (só pelo Fechamento) ──
  // `interna`: não aparece para escolher no formulário; nasce do botão
  // "Transferência entre contas" da fila do extrato, já com as duas pontas.
  { id: "transf_saida",   nome: "Transferência entre contas", grupo: "transf_saidas",   unidades: ["escritorio"], apelidos: [], interna: true },
  { id: "transf_entrada", nome: "Transferência entre contas", grupo: "transf_entradas", unidades: ["escritorio"], apelidos: [], interna: true },
  { id: "res_engenharia", nome: "Reserva engenharia (a repassar)", grupo: "reservas", unidades: ["projetos", "escritorio"],
    apelidos: ["Reserva engenharia"] },
  { id: "res_documentacao", nome: "Documentação Empreendimentos", grupo: "reservas", unidades: ["empreendimento"],
    apelidos: ["Provisão de documentação", "Documentação empreendimento"] },
  // Os juros dos investidores, reservados a cada mês contra a despesa Juros
  // de mútuo (fora do banco); no resgate, os juros pagos saem daqui. No pé
  // do extrato a provisão para a devolução é o aporte + estes juros.
  { id: "res_investidores", nome: "Juros reservados para investidores", grupo: "reservas", unidades: ["empreendimento"], apelidos: [] },
  { id: "estornos_bancarios", nome: "Estornos bancários",    grupo: "ajustes_bancarios", unidades: ["escritorio"],
    apelidos: ["Estornos bancários", "Estorno bancário", "Estorno de boleto"] },
];

// ── Texto sem acento e sem caixa, para casar apelido ────────────
function efSemAcento(t) {
  return String(t == null ? "" : t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

function contaEscritorio(id) {
  return PLANO_CONTAS_ESCRITORIO.find((c) => c.id === id) || null;
}

function grupoEscritorio(id) {
  return GRUPOS_ESCRITORIO.find((g) => g.id === id) || null;
}

// ── Plano de contas da empresa (Configuração → Plano de contas) ──
// Os planos de sempre (o do escritório e o das obras) são a base; cada
// empresa acrescenta contas, troca nomes e desativa as que não usa. Fica
// em escritorio.planoContas = { escritorio: {novas, nomes, inativas},
// obra: {novas, nomes, inativas} }. Conta nunca é apagada: desativada, ela
// some das listas de escolha e o histórico continua lendo o nome dela.
// A conta nova de obra chega ao escritório pelo grupo (material → construção,
// mão de obra → construção, serviços → taxas…), como as de sempre.
let EF_PLANOS_ORIGINAIS = null;
let EF_PLANO_APLICADO = null;
function planosOriginaisDeContas() {
  if (!EF_PLANOS_ORIGINAIS) {
    EF_PLANOS_ORIGINAIS = {
      obra: (typeof PLANO_CONTAS !== "undefined" ? PLANO_CONTAS : []).map((c) => ({ ...c })),
      escritorio: PLANO_CONTAS_ESCRITORIO.map((c) => ({ ...c })),
    };
  }
  return EF_PLANOS_ORIGINAIS;
}
// Subconta: conta nova com `pai` (uma conta do mesmo grupo). O nome que o
// sistema mostra é "Pai › Sub" — trocar o nome do pai troca o das filhas.
// A ordem (arrastar na Configuração) fica em `ordem`: por grupo, as contas
// de cima; por "pai:<id>", as subcontas daquela conta.
function planoDeContasMontado(base, cfg, daObra) {
  const c = cfg || {};
  const nomes = c.nomes || {};
  const inativas = new Set(c.inativas || []);
  const inativasPorTipo = c.inativasPorTipo || {};
  const excluidas = new Set(c.excluidas || []);
  const ordem = c.ordem || {};
  const lista = (base || []).filter((x) => !excluidas.has(x.id)).map((x) => ({ ...x })).concat((c.novas || []).filter((x) => !excluidas.has(x.id)).map((x) => ({ ...x, nova: true }))).map((x) => {
    const y = { ...x };
    const nome = String(nomes[x.id] || "").trim();
    if (nome && nome !== x.nome) { y.apelidos = (x.apelidos || []).concat([x.nome]); y.nome = nome; }
    if (inativas.has(x.id)) y.inativa = true; else delete y.inativa;
    if (daObra) {
      // em que tipo de obra a conta vale (empreendimento, gestão) e em qual foi desativada
      if (!Array.isArray(y.tipos)) y.tipos = typeof tiposPadraoDaContaObra === "function" ? tiposPadraoDaContaObra(y) : ["empreendimento", "gestao"];
      const em = Object.keys(inativasPorTipo).filter((t) => (inativasPorTipo[t] || []).indexOf(x.id) >= 0);
      if (em.length) y.inativaEm = em; else delete y.inativaEm;
    }
    return y;
  });
  const porId = new Map(lista.map((x) => [x.id, x]));
  for (const x of lista) delete x.filhas;
  for (const x of lista) {
    if (!x.pai || !porId.has(x.pai)) continue;
    const mae = porId.get(x.pai);
    mae.filhas = (mae.filhas || []).concat([x.id]);
  }
  for (const x of lista) {
    if (!x.pai) continue;
    const pai = porId.get(x.pai);
    const proprio = String(x.nomeProprio || x.nome || "").trim();
    x.nomeProprio = proprio;
    x.nome = pai ? `${pai.nome} › ${proprio}` : proprio;
  }
  const naOrdem = (itens, chave) => {
    const ids = ordem[chave] || [];
    const pos = (x) => { const i = ids.indexOf(x.id); return i < 0 ? ids.length + itens.indexOf(x) : i; };
    return itens.slice().sort((a, b) => pos(a) - pos(b));
  };
  const grupos = [];
  for (const x of lista) if (grupos.indexOf(x.grupo) < 0) grupos.push(x.grupo);
  const out = [];
  for (const g of grupos) {
    const doGrupo = lista.filter((x) => x.grupo === g);
    const tops = doGrupo.filter((x) => !x.pai || !porId.has(x.pai));
    for (const t of naOrdem(tops, g)) {
      out.push(t);
      out.push(...naOrdem(doGrupo.filter((x) => x.pai === t.id), "pai:" + t.id));
    }
  }
  return out;
}
// Monta os planos da empresa em cima dos de sempre, nos mesmos arrays que o
// sistema inteiro lê. Mesma configuração, nada a fazer.
function aplicarPlanoDeContas(cfg) {
  const chave = JSON.stringify(cfg || {});
  if (chave === EF_PLANO_APLICADO) return false;
  const o = planosOriginaisDeContas();
  const c = cfg || {};
  const obra = planoDeContasMontado(o.obra, c.obra, true);
  const esc = planoDeContasMontado(o.escritorio, c.escritorio);
  if (typeof PLANO_CONTAS !== "undefined") PLANO_CONTAS.splice(0, PLANO_CONTAS.length, ...obra);
  PLANO_CONTAS_ESCRITORIO.splice(0, PLANO_CONTAS_ESCRITORIO.length, ...esc);
  EF_PLANO_APLICADO = chave;
  return true;
}
// Os grupos em que se pode criar conta, por área.
const EF_GRUPOS_DO_PLANO = {
  escritorio: ["receitas", "despesas", "socios", "socios_entradas", "reservas"],
  empreendimentos: ["emp_entradas", "emp_aportes", "emp_mutuos", "emp_mutuos_devolucoes", "emp_saidas"],
  gestao: ["gestao_entradas", "gestao_saidas"],
  obra: ["receitas", "terreno", "materiais", "maoDeObra", "servicos"],
};
function efSlugDaConta(t) {
  return efSemAcento(t).replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 32) || "conta";
}
// Conta nova: nome, grupo e (no escritório) as unidades que o grupo já usa.
function contaNovaNoPlano(cfg, area, dados, opcoes) {
  const o = opcoes || {};
  const plano = area === "obra" ? "obra" : "escritorio";
  const nome = String((dados || {}).nome || "").trim();
  const atuais = o.atuais || (plano === "obra" ? (typeof PLANO_CONTAS !== "undefined" ? PLANO_CONTAS : []) : PLANO_CONTAS_ESCRITORIO);
  const pai = (dados || {}).pai ? atuais.find((c) => c && c.id === dados.pai) : null;
  if ((dados || {}).pai && !pai) return { erro: "Conta de cima não encontrada." };
  if (pai && pai.pai) return { erro: "Subconta não tem subconta: crie na conta de cima." };
  const tipoObra = (dados || {}).tipo || "";
  const grupo = pai ? pai.grupo : String((dados || {}).grupo || "");
  if (!nome) return { erro: "Dê um nome à conta." };
  if ((EF_GRUPOS_DO_PLANO[area] || []).indexOf(grupo) < 0) return { erro: "Escolha o grupo da conta." };
  const nomeCheio = pai ? `${pai.nome} › ${nome}` : nome;
  if (atuais.some((c) => c && efSemAcento(c.nome) === efSemAcento(nomeCheio))) return { erro: `Já existe a conta "${nomeCheio}".` };
  const base = (plano === "obra" ? "u_" : "ue_") + (pai ? efSlugDaConta(pai.nomeProprio || pai.nome).slice(0, 14) + "_" : "") + efSlugDaConta(nome);
  let id = base, k = 2;
  while (atuais.some((c) => c && c.id === id)) id = base + "_" + (k++);
  const conta = { id, nome, grupo, ...(pai ? { pai: pai.id, nomeProprio: nome } : {}) };
  // conta de obra: vale no tipo em que foi criada (a subconta, nos tipos da de cima)
  if (plano === "obra") conta.tipos = pai ? (pai.tipos || ["empreendimento", "gestao"]).slice() : (tipoObra ? [tipoObra] : ["empreendimento", "gestao"]);
  if (plano === "escritorio" && pai) { conta.unidades = (pai.unidades || []).slice(); conta.apelidos = []; }
  else if (plano === "escritorio") {
    const us = new Set();
    for (const c of atuais) if (c && c.grupo === grupo) for (const u of c.unidades || []) us.add(u);
    conta.unidades = us.size ? [...us] : (area === "empreendimentos" ? ["empreendimento"] : ["escritorio"]);
    conta.apelidos = [];
  }
  const c = { ...(cfg || {}) };
  const p = { ...(c[plano] || {}) };
  p.novas = (p.novas || []).concat([conta]);
  c[plano] = p;
  return { cfg: c, conta };
}
function contaRenomeadaNoPlano(cfg, area, id, nome, opcoes) {
  const o = opcoes || {};
  const plano = area === "obra" ? "obra" : "escritorio";
  const n = String(nome || "").trim();
  if (!n) return { erro: "Dê um nome à conta." };
  const atuais = o.atuais || (plano === "obra" ? (typeof PLANO_CONTAS !== "undefined" ? PLANO_CONTAS : []) : PLANO_CONTAS_ESCRITORIO);
  const esta = atuais.find((c) => c && c.id === id);
  const pai = esta && esta.pai ? atuais.find((c) => c && c.id === esta.pai) : null;
  const cheio = pai ? `${pai.nome} › ${n}` : n;
  if (atuais.some((c) => c && c.id !== id && efSemAcento(c.nome) === efSemAcento(cheio))) return { erro: `Já existe a conta "${cheio}".` };
  const c = { ...(cfg || {}) };
  const p = { ...(c[plano] || {}) };
  if ((p.novas || []).some((x) => x.id === id)) p.novas = p.novas.map((x) => (x.id === id ? { ...x, nome: n, ...(x.pai ? { nomeProprio: n } : {}) } : x));
  else {
    const original = ((o.originais || planosOriginaisDeContas())[plano] || []).find((x) => x.id === id);
    const nomes = { ...(p.nomes || {}) };
    if (original && original.nome === n) delete nomes[id]; else nomes[id] = n;
    p.nomes = nomes;
  }
  c[plano] = p;
  return { cfg: c };
}
// A ordem de um grupo (chave = id do grupo) ou das subcontas de uma conta
// (chave = "pai:<id>"), como ficou depois de arrastar.
function contasReordenadasNoPlano(cfg, area, chave, ids) {
  const plano = area === "obra" ? "obra" : "escritorio";
  const c = { ...(cfg || {}) };
  const p = { ...(c[plano] || {}) };
  p.ordem = { ...(p.ordem || {}), [chave]: (ids || []).slice() };
  c[plano] = p;
  return { cfg: c };
}
// A conta em que se lança: a própria, ou — se ela virou mãe (tem subconta
// ativa) — a primeira subconta na ordem do plano. Ex.: o recebimento de
// projeto vai para "Receita Projetos › Arquitetura" quando há subcontas.
function contaLancavelDoEscritorio(id) {
  const c = contaEscritorio(id);
  if (!c || !contaSoTotaliza(c)) return id;
  const f = PLANO_CONTAS_ESCRITORIO.find((x) => x && x.pai === c.id && !x.inativa);
  return f ? f.id : id;
}
// Receita Projetos dividida em subcontas: em qual entra a arquitetura e em
// qual a engenharia (pelo nome da subconta). Sem subconta de engenharia,
// `eng` vem vazio e o recebimento fica todo na conta da arquitetura.
function contasDaReceitaDeProjeto() {
  const filhas = PLANO_CONTAS_ESCRITORIO.filter((x) => x && x.pai === "rec_projetos" && !x.inativa);
  const nome = (x) => efSemAcento(x.nomeProprio || x.nome);
  const eng = filhas.find((x) => /engenhar/.test(nome(x)));
  const arq = filhas.find((x) => /arquitet/.test(nome(x))) || filhas.find((x) => x !== eng);
  // só a subconta Engenharia: a arquitetura fica na própria Receita Projetos
  if (!arq) return { arq: eng ? "rec_projetos" : contaLancavelDoEscritorio("rec_projetos"), eng: eng ? eng.id : "" };
  return { arq: arq.id, eng: eng && eng !== arq ? eng.id : "" };
}
// A conta é `raiz` ou uma subconta dela? Regras que olham uma conta pelo id
// (reserva da engenharia, Parceiros, a ponte da obra) valem para a família.
function efDaFamilia(id, raiz) {
  if (!id) return false;
  if (id === raiz) return true;
  const c = contaEscritorio(id);
  return !!(c && c.pai === raiz);
}
// A conta e as subcontas dela contam como a mesma família (mãe › filhas).
function familiaDaContaEscritorio(id) {
  const c = contaEscritorio(id);
  return (c && c.pai) || id;
}
// Conta mãe: com subconta ativa, ela só totaliza — lança-se nas subcontas.
// `tipo` (contas de obra): a filha tem de valer no tipo da obra.
function contaSoTotaliza(c, tipo) {
  if (!c || !(c.filhas || []).length) return false;
  const daObra = typeof PLANO_CONTAS !== "undefined" && PLANO_CONTAS.indexOf(c) >= 0;
  return c.filhas.some((id) => {
    const f = daObra ? PLANO_CONTAS.find((x) => x.id === id) : contaEscritorio(id);
    if (!f) return false;
    return daObra && typeof contaValeNoTipo === "function" ? contaValeNoTipo(f, tipo) : !f.inativa;
  });
}
// Onde a conta é usada: lançamentos do escritório (plano do escritório) ou
// contas, estimativas e entradas das obras (plano da obra), e as subcontas.
function usoDaContaNoPlano(data, area, id, atuais) {
  const d = data || {};
  const plano = area === "obra" ? "obra" : "escritorio";
  let lancamentos = 0;
  if (plano === "escritorio") lancamentos = (d.lancamentos || []).filter((l) => l && l.contaId === id).length;
  else for (const o of d.obras || []) {
    if (!o) continue;
    lancamentos += (o.contasPagar || []).filter((c) => c && c.contaId === id).length
      + (o.estimativaPL || []).filter((i) => i && i.contaId === id).length
      + (o.entradas || []).filter((e) => e && e.contaId === id).length;
  }
  const lista = atuais || (plano === "obra" ? (typeof PLANO_CONTAS !== "undefined" ? PLANO_CONTAS : []) : PLANO_CONTAS_ESCRITORIO);
  const subcontas = lista.filter((c) => c && c.pai === id).length;
  return { lancamentos, subcontas, livre: !lancamentos && !subcontas };
}
// Excluir: só a conta sem uso (sem lançamento e sem subconta). A criada sai
// da configuração; a de sempre fica marcada como excluída e some do plano.
function contaExcluidaNoPlano(cfg, area, id, uso) {
  if (uso && !uso.livre) {
    return { erro: uso.subcontas ? "A conta tem subcontas: exclua as subcontas antes."
      : `A conta tem ${uso.lancamentos} ${uso.lancamentos === 1 ? "lançamento" : "lançamentos"}: não dá para excluir — desative, que ela some das listas e o histórico fica.` };
  }
  const plano = area === "obra" ? "obra" : "escritorio";
  const c = { ...(cfg || {}) };
  const p = { ...(c[plano] || {}) };
  if ((p.novas || []).some((x) => x.id === id)) p.novas = p.novas.filter((x) => x.id !== id);
  else p.excluidas = [...new Set((p.excluidas || []).concat([id]))];
  if (p.nomes && p.nomes[id]) { const n = { ...p.nomes }; delete n[id]; p.nomes = n; }
  c[plano] = p;
  return { cfg: c };
}
// `tipo` (só nas contas de obra): desativa só no empreendimento ou só na
// gestão — a conta continua valendo no outro tipo.
function contaAtivadaNoPlano(cfg, area, id, ativa, tipo) {
  const plano = area === "obra" ? "obra" : "escritorio";
  const c = { ...(cfg || {}) };
  const p = { ...(c[plano] || {}) };
  if (plano === "obra" && tipo) {
    const porTipo = { ...(p.inativasPorTipo || {}) };
    const s = new Set(porTipo[tipo] || []);
    if (ativa) s.delete(id); else s.add(id);
    porTipo[tipo] = [...s];
    p.inativasPorTipo = porTipo;
    // a desativação geral antiga também sai, se a pessoa reativou aqui
    if (ativa && (p.inativas || []).indexOf(id) >= 0) p.inativas = p.inativas.filter((x) => x !== id);
  } else {
    const s = new Set(p.inativas || []);
    if (ativa) s.delete(id); else s.add(id);
    p.inativas = [...s];
  }
  c[plano] = p;
  return { cfg: c };
}

// Nome da planilha → id da conta. O que não casa volta null e vai para a
// fila de classificação do importador: a planilha tem seis linhas com
// conta de obra (Empreiteiro, Serralheiro, Frete) que o P&L dela também
// não soma em lugar nenhum.
function contaPeloApelido(nome) {
  const alvo = efSemAcento(nome);
  if (!alvo) return null;
  for (const c of PLANO_CONTAS_ESCRITORIO) {
    if (efSemAcento(c.nome) === alvo) return c.id;
    for (const a of c.apelidos || []) if (efSemAcento(a) === alvo) return c.id;
  }
  return null;
}

function unidadePeloApelido(nome) {
  const alvo = efSemAcento(nome);
  if (!alvo) return null;
  const u = UNIDADES_NEGOCIO.find((x) => efSemAcento(x.nome) === alvo || x.id === alvo);
  return u ? u.id : null;
}

// ── Regras do lançamento novo ───────────────────────────────────
// Valem do corte em diante. O histórico importado entra como está: ele já
// foi conferido contra o extrato, e reescrever o passado mudaria saldo.
function validarLancamentoEscritorio(l, opcoes) {
  const erros = [];
  const lan = l || {};
  const trava = bloqueioPorMesFechado(lan.competencia, (opcoes || {}).fechamentos);
  if (trava) erros.push(trava);
  const conta = contaEscritorio(lan.contaId);
  if (!conta) erros.push("Escolha a conta.");
  else if (contaSoTotaliza(conta)) erros.push(`A conta “${conta.nome}” tem subcontas: escolha uma delas.`);
  if (!lan.competencia || !/^\d{4}-\d{2}$/.test(String(lan.competencia))) erros.push("Informe o mês de competência.");
  const valor = Number(lan.valor);
  if (!Number.isFinite(valor) || valor === 0) erros.push("Informe o valor.");

  const unidade = UNIDADES_NEGOCIO.find((u) => u.id === lan.unidadeId);
  if (!unidade) erros.push("Escolha a unidade de negócio.");
  if (conta && unidade && (conta.unidades || []).length && !conta.unidades.includes(unidade.id)) {
    const nomes = conta.unidades.map((id) => (UNIDADES_NEGOCIO.find((u) => u.id === id) || {}).nome).filter(Boolean);
    erros.push(`A conta “${conta.nome}” não é do Escritório: escolha ${nomes.join(" ou ")}.`);
  }
  // Obra encerrada (ou ajuste de obra antiga, de antes do cadastro): quem
  // lança marca e assume. Não pede cliente e obra do cadastro — pede o nome,
  // escrito, para o lançamento não ficar sem dono na base.
  if (lan.obraEncerrada && unidade && (unidade.exigeCliente || unidade.exigeObra)) {
    if (!String(lan.cliente || "").trim() && !String(lan.projeto || "").trim()) erros.push("Escreva o cliente ou a obra antiga.");
  } else {
    if (unidade && unidade.exigeCliente && !lan.clienteId) erros.push("Informe o cliente.");
    if (unidade && unidade.exigeObra && !lan.obraId) erros.push("Informe a obra.");
  }
  if (unidade && unidade.exigeEmpreendimento && !lan.empreendimentoId) erros.push("Informe o empreendimento.");
  return erros;
}

// ── Cálculo ─────────────────────────────────────────────────────
// Uma soma por conta e mês, como a planilha faz. O sinal vem do grupo, e
// não do valor: na base tudo é positivo, e os poucos negativos são estorno
// dentro do próprio grupo.
function mesesEntreEscritorio(de, ate) {
  const meses = [];
  if (!/^\d{4}-\d{2}$/.test(String(de)) || !/^\d{4}-\d{2}$/.test(String(ate))) return meses;
  let [a, m] = String(de).split("-").map(Number);
  const [aF, mF] = String(ate).split("-").map(Number);
  while (a < aF || (a === aF && m <= mF)) {
    meses.push(`${a}-${String(m).padStart(2, "0")}`);
    m++; if (m > 12) { m = 1; a++; }
  }
  return meses;
}

const efCentavos = (v) => Math.round((Number(v) || 0) * 100) / 100;

// Devolve, por mês: o valor de cada conta, o total de cada grupo, os saldos
// de cada bloco e o saldo do extrato acumulado.
//
//   saldo do extrato = saldo anterior + saldo da gestão + saldo do
//                      escritório − retiradas + saldo do empreendimento
//
// É a mesma conta da planilha, com o bloco de empreendimento a mais.
function extratoEscritorio(lancamentos, opcoes) {
  const o = opcoes || {};
  const lista = lancamentosParaResultado(lancamentos).filter((l) => l && /^\d{4}-\d{2}$/.test(String(l.competencia)));
  const todos = lista.map((l) => String(l.competencia)).sort();
  const de = o.de || todos[0] || "";
  const ate = o.ate || todos[todos.length - 1] || "";
  const meses = mesesEntreEscritorio(de, ate);

  const porMes = {};
  for (const l of lista) {
    const conta = contaEscritorio(l.contaId);
    if (!conta) continue;                       // não classificado fica de fora, como na planilha
    const m = String(l.competencia);
    const linha = porMes[m] || (porMes[m] = { contas: {}, grupos: {} });
    // Soma em precisão cheia e arredonda só no que sai daqui: arredondar a
    // cada parcela afastaria o saldo do extrato do banco centavo a centavo,
    // ao longo de 83 meses.
    linha.contas[conta.id] = (linha.contas[conta.id] || 0) + (Number(l.valor) || 0);
    linha.grupos[conta.grupo] = (linha.grupos[conta.grupo] || 0) + (Number(l.valor) || 0);
  }

  let saldo = Number(o.saldoAbertura) || 0;
  return meses.map((m) => {
    const linha = porMes[m] || { contas: {}, grupos: {} };
    const g = (id) => linha.grupos[id] || 0;
    const saldoGestao = g("gestao_entradas") - g("gestao_saidas");
    const saldoEscritorio = g("receitas") - g("despesas");
    // o mútuo passa pelo banco: entra no saldo (recebido menos devolvido)
    const saldoEmpreendimento = g("emp_entradas") - g("emp_saidas") + g("emp_mutuos") - g("emp_mutuos_devolucoes");
    const socios = g("socios") - g("socios_entradas");
    const paraInvestimento = saldoEscritorio - socios;
    // débito e crédito estornado se anulam no mês; o que sobrar (estorno
    // que só volta no mês seguinte) mexe no saldo enquanto não volta
    const ajustes = g("ajustes_bancarios");
    const saldoReservas = g("reservas");
    // transferência entre contas: no total as duas pontas se anulam; numa
    // conta só (o saldo dela no Fechamento), é o dinheiro que entrou ou saiu
    const transferencias = g("transf_entradas") - g("transf_saidas");
    saldo = saldo + saldoGestao + paraInvestimento + saldoEmpreendimento - ajustes + saldoReservas + transferencias;
    const contas = {}; for (const k in linha.contas) contas[k] = efCentavos(linha.contas[k]);
    const grupos = {}; for (const k in linha.grupos) grupos[k] = efCentavos(linha.grupos[k]);
    return {
      mes: m,
      contas,
      grupos,
      saldoGestao: efCentavos(saldoGestao),
      saldoEscritorio: efCentavos(saldoEscritorio),
      saldoEmpreendimento: efCentavos(saldoEmpreendimento),
      saldoReservas: efCentavos(saldoReservas),
      retiradas: efCentavos(socios),
      ajustes: efCentavos(ajustes),
      paraInvestimento: efCentavos(paraInvestimento),
      saldoExtrato: efCentavos(saldo),
    };
  });
}

// ── O que compõe um número do quadro ────────────────────────────
// Dois cliques num número do extrato abrem os lançamentos que o formam.
// `alvo`: { conta } (uma linha de conta), { grupo } (o total do grupo) ou
// { saldo } (o saldo do bloco); `periodo`: "2026-09" (o mês) ou "2026" (a
// coluna do ano). Lê a mesma lista que o quadro soma — a fatura do cartão já
// aberta nas compras —, então o total sai igual ao número da célula. Cada
// linha leva o valor com o sinal que tem naquele número (no saldo do
// escritório, a despesa entra negativa).
const EF_SALDOS_DO_QUADRO = {
  saldoGestao: { gestao_entradas: 1, gestao_saidas: -1 },
  saldoEscritorio: { receitas: 1, despesas: -1 },
  saldoEmpreendimento: { emp_entradas: 1, emp_saidas: -1, emp_mutuos: 1, emp_mutuos_devolucoes: -1 },
  retiradas: { socios: 1, socios_entradas: -1 },
  ajustes: { ajustes_bancarios: 1 },
  saldoReservas: { reservas: 1 },
};
function composicaoDoExtrato(lancamentos, alvo, periodo) {
  const a = alvo || {};
  const p = String(periodo || "");
  const linhas = [];
  let total = 0;
  if (!/^\d{4}(-\d{2})?$/.test(p)) return { linhas, total: 0 };
  const pesos = a.saldo ? (EF_SALDOS_DO_QUADRO[a.saldo] || null) : null;
  // `ate`: o saldo acumulado (provisões e reservas): tudo até o fim do período
  const limite = p.length === 4 ? p + "-12" : p;
  for (const l of lancamentosParaResultado(lancamentos)) {
    if (!l || !/^\d{4}-\d{2}$/.test(String(l.competencia))) continue;
    if (a.ate ? String(l.competencia) > limite : !String(l.competencia).startsWith(p)) continue;
    const conta = contaEscritorio(l.contaId);
    if (!conta) continue;
    const sinal = a.contas ? (a.contas.indexOf(conta.id) >= 0 ? 1 : 0)
      : a.conta ? (conta.id === a.conta ? 1 : 0)
      : a.grupo ? (conta.grupo === a.grupo ? 1 : 0)
      : pesos ? (pesos[conta.grupo] || 0) : 0;
    if (!sinal) continue;
    const v = (Number(l.valor) || 0) * sinal;
    total += v;
    linhas.push({ l, conta, valor: efCentavos(v) });
  }
  const dia = (x) => String(x.l.lancadoEm || x.l.competencia || "");
  linhas.sort((x, y) => dia(x).localeCompare(dia(y)) || Math.abs(y.valor) - Math.abs(x.valor));
  return { linhas, total: efCentavos(total) };
}

// ── Reclassificar: trocar a conta contábil de um lançamento ─────
// Só entre contas do mesmo grupo (despesa por despesa, receita por
// receita) que aceitam a unidade do lançamento: o saldo do banco não muda,
// muda só a linha do resultado em que o valor aparece.
function contasParaReclassificar(l) {
  const atual = contaEscritorio((l || {}).contaId);
  if (!atual) return [];
  // todas as contas do mesmo grupo (receita com receita, despesa com despesa);
  // se a unidade do lançamento não serve na conta nova, ela acompanha a conta
  return PLANO_CONTAS_ESCRITORIO.filter((c) => c.grupo === atual.grupo && !c.interna && !c.inativa && !contaSoTotaliza(c) && c.id !== atual.id);
}
function unidadeNaContaNova(l, conta) {
  const us = (conta && conta.unidades) || [];
  return !us.length || us.indexOf((l || {}).unidadeId) >= 0 ? (l || {}).unidadeId : us[0];
}
// O que impede reclassificar por aqui (texto) — ou "" quando pode.
function travaDaReclassificacao(l) {
  const o = (l && l.origem) || {};
  if (!l || !l.id) return "Lançamento sem identificação.";
  if (o.tipo === "faturaLinha") {
    if (/:resto$/.test(String(l.id))) return "É a diferença da fatura (juros, tarifas): fica em Cartão de crédito.";
    if (o.obraId) return "Esta compra do cartão é de uma obra: a conta dela muda na obra.";
  }
  if (lancamentoVeioDaObra(l)) return "Este lançamento vem da obra: a conta dele muda lá, no Contas a pagar da obra.";
  if (ehLigacaoDaGestao(o)) return "É receita do contrato de gestão: fica em Receita Gestão.";
  if (!contasParaReclassificar(l).length) return "Não há outra conta do mesmo grupo.";
  return "";
}
// Troca a conta. `id` é o da linha do resultado: um lançamento, ou uma
// compra dentro da fatura ("fatura:…:3") — aí muda a compra (a do
// escritório, em todas as faturas em que ela tem parcela).
function reclassificarLancamento(lancamentos, id, contaId) {
  const lista = lancamentos || [];
  const nova = contaEscritorio(contaId);
  if (!nova) return { erro: "Escolha a conta." };
  const direto = lista.find((x) => x && x.id === id);
  if (direto) {
    if (direto.contaId === contaId) return { lancamentos: lista, mudou: 0 };
    if (!contasParaReclassificar(direto).some((c) => c.id === contaId)) return { erro: "Esta conta não serve para este lançamento." };
    const unidadeId = unidadeNaContaNova(direto, nova);
    return { lancamentos: lista.map((x) => (x && x.id === id ? { ...x, contaId, ...(unidadeId !== x.unidadeId ? { unidadeId } : {}) } : x)), mudou: 1 };
  }
  const m = /^(.*):(\d+)$/.exec(String(id || ""));
  const fat = m ? lista.find((x) => x && x.id === m[1] && (x.origem || {}).tipo === "fatura") : null;
  const linha = fat && Array.isArray(fat.linhas) ? fat.linhas[Number(m[2]) - 1] : null;
  if (!linha) return { erro: "Lançamento não encontrado." };
  if (linha.obraId || linha.origem === "obra") return { erro: "Esta compra do cartão é de uma obra: a conta dela muda na obra." };
  if (!contaQueSaiDoBanco(contaId)) return { erro: "Compra no cartão só vai para conta de saída." };
  const ref = linha.refId || "";
  const idx = Number(m[2]) - 1;
  // a mesma compra: pelo id dela (em todas as faturas) ou, sem id, só esta linha
  const ehAMesma = (fx, y, i) => (ref ? !!y && y.refId === ref : fx.id === fat.id && i === idx);
  let mudou = 0;
  const novos = lista.map((x) => {
    if (!x) return x;
    if (ref && x.id === ref) { mudou++; return { ...x, contaId }; }
    if ((x.origem || {}).tipo !== "fatura" || !Array.isArray(x.linhas)) return x;
    let mexeu = false;
    const linhas = x.linhas.map((y, i) => (ehAMesma(x, y, i) ? (mexeu = true, { ...y, contaId, destinoContaId: contaId }) : y));
    if (!mexeu) return x;
    mudou++;
    return { ...x, linhas };
  });
  return { lancamentos: novos, mudou };
}

// Quanto já foi investido em cada empreendimento e o que sobrou na venda.
// Enquanto não vende, `resultado` é null — investimento em andamento não é
// lucro nem prejuízo, é dinheiro parado em imóvel.
// `concluido` é o que separa recebimento de resultado. Um sinal de uma
// unidade não apura nada: o custo é das três casas, e jogar tudo contra o
// primeiro sinal mostraria um prejuízo que não existe. Enquanto o
// empreendimento não fecha, o que há é investido e recebido; o resultado
// aparece quando o cadastro deixa de estar em andamento.
function resultadoEmpreendimento(lancamentos, empreendimentoId, opcoes) {
  const o = opcoes || {};
  let investido = 0, vendido = 0, temVenda = false;
  for (const l of lancamentosParaResultado(lancamentos)) {
    if (!l || l.empreendimentoId !== empreendimentoId) continue;
    const conta = contaEscritorio(l.contaId);
    if (!conta) continue;
    if (conta.grupo === "emp_saidas") investido = efCentavos(investido + (Number(l.valor) || 0));
    if (conta.grupo === "emp_entradas") { vendido = efCentavos(vendido + (Number(l.valor) || 0)); temVenda = true; }
  }
  const apurado = temVenda && !!o.concluido;
  return {
    investido, vendido,
    recebido: vendido,
    parcial: temVenda && !o.concluido,
    resultado: apurado ? efCentavos(vendido - investido) : null,
  };
}

// ═════════════════════════════════════════════════════════════
// PONTE OBRA → ESCRITÓRIO
// ═════════════════════════════════════════════════════════════
// A obra registra o dinheiro pela lente de quem constrói: material, mão de
// obra, etapa. O escritório registra pela lente de quem tem a conta no banco:
// entrou, saiu, de quem era. É o mesmo dinheiro visto de dois lugares, e até
// agora ninguém ligava um ao outro — o extrato do escritório só sabia da obra
// quando alguém digitava.
//
// Quem decide o caminho é o dono do dinheiro, e são três casos:
//
//   empreendimento — a obra é do escritório. Tudo passa: terreno, construção,
//                    taxas e a venda. Nada disso forma resultado no mês; soma
//                    no valor do imóvel e vira lucro no dia da venda.
//   gestão         — a obra é do cliente e o dinheiro dele passa pela conta do
//                    escritório. Entra como consignação, sai como pagamento, e
//                    nenhum dos dois é receita: é dinheiro em trânsito.
//   clientePaga    — a obra é do cliente e ele paga os fornecedores direto. Só
//                    o gerenciamento atravessa, porque honorário é do escritório
//                    sempre — custo para ele, receita para cá.
//
// A conta que não tem destino não some: volta na lista de ignoradas, com o
// motivo. É assim que uma conta nova do plano da obra aparece aqui em vez de
// escorregar calada para "Pagamentos e compras".

const PONTE_GRUPOS_CUSTO = ["materiais", "maoDeObra", "servicos"];

function pontePlanoDaObra(opcoes) {
  const o = opcoes || {};
  if (Array.isArray(o.planoObra)) return o.planoObra;
  return typeof PLANO_CONTAS !== "undefined" ? PLANO_CONTAS : [];
}

function ponteGrupoDaConta(contaId, opcoes) {
  const c = pontePlanoDaObra(opcoes).find((x) => x && x.id === contaId);
  return c ? c.grupo : "";
}

function modoDaPonte(obra, cliente) {
  if (typeof ehEmpreendimento === "function" && ehEmpreendimento(cliente)) return "empreendimento";
  return (obra && obra.clientePagaDireto) ? "clientePaga" : "gestao";
}

// Conta da obra + modo → conta do escritório. "" quer dizer que não atravessa.
function destinoNoEscritorio(contaId0, modo, opcoes) {
  const grupo = ponteGrupoDaConta(contaId0, opcoes);
  // subconta do plano da obra segue a regra da conta de cima
  const contaId = typeof contaRaizDaObra === "function" ? contaRaizDaObra(contaId0) : contaId0;
  if (modo === "empreendimento") {
    // gerenciar a própria obra não é receita: seria tirar de um bolso e pôr no outro
    if (contaId === "taxa_admin_obra") return "";
    if (contaId === "venda_imovel") return "emp_venda";
    // complemento da documentação pago pelo comprador: volta para a provisão
    if (contaId === "documentacao_comprador") return "res_documentacao";
    if (contaId === "deposito_proprio") return "emp_aporte";
    if (contaId === "mutuo_investidor") return "emp_mutuo";
    if (grupo === "terreno") return "emp_terreno";
    if (grupo === "materiais" || grupo === "maoDeObra") return "emp_construcao";
    if (grupo === "servicos") return "emp_taxas";
    return "";
  }
  // honorário do escritório atravessa mesmo quando o cliente paga tudo direto
  if (contaId === "taxa_admin_obra") return "rec_gestao";
  if (modo === "clientePaga") return "";
  if (contaId === "deposito_proprio" || contaId === "liberacao_financ") return "dep_consignacao";
  if (contaId === "reembolsos") return "reembolsos";
  if (PONTE_GRUPOS_CUSTO.indexOf(grupo) >= 0) return "pagamentos_compras";
  return "";
}

// ── Provisão de documentação da venda, no escritório ─────────────
// Parte do que o comprador paga (o sinal, em geral) é para a documentação
// dele. Como a engenharia no projeto: a Venda de imóvel fica inteira (é o
// que entrou no banco), e no mesmo mês entra o custo "Documentação do
// comprador" (Investimento em empreendimento) e o mesmo valor em
// "Documentação Empreendimentos" (Provisões e reservas). É um par fora da
// conta: o saldo do banco não muda, e o disponível já sai sem ele. As despesas pagas pela provisão (ITBI, cartório, registro)
// e a devolução ao comprador saem dela, pelo banco, e casam com o extrato.
//
// Nada que já foi lançado é editado (pode estar num mês fechado): mudou a
// provisão, entra um par com a diferença; a venda desfeita, o par que a
// zera. O lançamento de uma despesa tirada do quadro sai, se o mês dele
// ainda estiver aberto.
function ehLancamentoDaProvisao(l, obraId, vendaId) {
  const o = (l && l.origem) || {};
  return o.tipo === "provisao" && o.obraId === obraId && (!vendaId || o.refId === vendaId);
}
function provisaoNoEscritorio(lancamentos, obra, cliente, opcoes) {
  const op = opcoes || {};
  const ob = obra || {};
  if (!ob.id) return lancamentos;
  const hoje = /^\d{4}-\d{2}-\d{2}$/.test(String(op.hoje || "")) ? op.hoje : new Date().toISOString().slice(0, 10);
  const fechamentos = op.fechamentos || {};
  const aberto = (mes) => !bloqueioPorMesFechado(mes, fechamentos);
  const lista = lancamentos || [];
  const daObra = lista.filter((l) => ehLancamentoDaProvisao(l, ob.id));
  const vendas = (ob.vendas || []).filter(Boolean);
  const unidades = (ob.unidadesVenda || []).filter(Boolean);
  const cents = (v) => Math.round((Number(v) || 0) * 100) / 100;
  const comum = (venda) => {
    const un = unidades.find((u) => u && u.id === venda.unidadeId) || {};
    return { tipo: "escritorio", unidadeId: "empreendimento", empreendimentoId: (cliente && cliente.id) || ob.clienteId || "",
      clienteId: (cliente && cliente.id) || ob.clienteId || "", cliente: (cliente && cliente.nome) || "", projeto: ob.nome || "",
      fornecedor: "", fornecedorId: "", documento: "", anexos: [], unidadeVenda: un.nome || "", comprador: venda.comprador || "" };
  };
  const novos = [];
  const tirar = new Set();
  const idsDaVenda = new Set(vendas.map((v) => v.id));
  const vendasComLanc = new Set(daObra.map((l) => l.origem.refId));
  const todas = vendas.concat([...vendasComLanc].filter((id) => !idsDaVenda.has(id)).map((id) => ({ id, provisaoDoc: 0, provisaoMovs: [], _saiu: true })));
  const mesHoje = hoje.slice(0, 7);
  for (const v of todas) {
    const dela = daObra.filter((l) => l.origem.refId === v.id);
    const modelo = dela.find((l) => l.origem.parte === "reserva") || dela[0] || {};
    const { extratoId: _e, historicoBanco: _h, contaBancariaId: _cb, conferidoPor: _cp, ...semBanco } = modelo;
    const base = v._saiu ? semBanco : comum(v);
    const rotulo = v._saiu ? (base.unidadeVenda || "venda desfeita") : `${base.unidadeVenda || "Unidade"}${v.comprador ? " · " + v.comprador : ""}`;
    // venda desfeita: a provisão de mês aberto simplesmente sai; a de mês
    // fechado é zerada por um par contrário (abaixo)
    if (v._saiu) for (const l of dela) if (l.origem.parte !== "mov" && aberto(l.competencia)) tirar.add(l.id);
    // 1) a troca de bolso, fora do banco: custo de documentação → provisão
    const reservado = cents(dela.filter((l) => l.origem.parte === "reserva" && !tirar.has(l.id)).reduce((t, l) => t + (Number(l.valor) || 0), 0));
    const alvo = cents(Number(v.provisaoDoc) || 0);
    const dif = cents(alvo - reservado);
    // no mês da venda (o do sinal), se estiver aberto; fechado, no mês de hoje
    const diaVenda = /^\d{4}-\d{2}-\d{2}$/.test(String(v.data || "")) ? String(v.data) : "";
    const [mesPar, diaPar] = diaVenda && aberto(diaVenda.slice(0, 7)) ? [diaVenda.slice(0, 7), diaVenda] : [mesHoje, hoje];
    if (Math.abs(dif) > 0.005 && aberto(mesPar)) {
      const n = dela.filter((l) => l.origem.parte === "reserva").length + 1;
      const pre = `prov:${ob.id}:${v.id}:${n}`;
      const marca = { competencia: mesPar, lancadoEm: diaPar, contaBanco: "nao", conferido: true, conferidoEm: hoje, criadoEm: new Date().toISOString() };
      const { unidadeVenda: _u, comprador: _c, id: _i, origem: _o, contaId: _k, valor: _v, descricao: _d, ...resto } = base;
      novos.push({ ...resto, ...marca, id: pre + ":venda", contaId: "emp_documentacao", valor: dif,
        descricao: `Custo de documentação — ${rotulo} (vai para a reserva)`, origem: { obraId: ob.id, tipo: "provisao", refId: v.id, parte: "venda" } });
      novos.push({ ...resto, ...marca, id: pre + ":reserva", contaId: "res_documentacao", valor: dif,
        descricao: `Provisão de documentação — ${rotulo}`, origem: { obraId: ob.id, tipo: "provisao", refId: v.id, parte: "reserva" } });
    }
    // 1b) o desconto da venda, fora do banco: a venda pelo valor de tabela
    // e, logo abaixo, o desconto que a deduz. O banco não muda (o par se
    // anula) e o extrato mostra quanto se deixou de receber.
    const descontado = cents(dela.filter((l) => l.origem.parte === "desconto" && !tirar.has(l.id)).reduce((t, l) => t + (Number(l.valor) || 0), 0));
    const alvoD = -cents(Number(v.desconto) || 0);
    const difD = cents(alvoD - descontado);
    if (Math.abs(difD) > 0.005 && aberto(mesPar)) {
      const n = dela.filter((l) => l.origem.parte === "desconto").length + 1;
      const pre = `prov:${ob.id}:${v.id}:d${n}`;
      const marca = { competencia: mesPar, lancadoEm: diaPar, contaBanco: "nao", conferido: true, conferidoEm: hoje, criadoEm: new Date().toISOString() };
      const { unidadeVenda: _u, comprador: _c, id: _i, origem: _o, contaId: _k, valor: _v, descricao: _d, ...resto } = base;
      novos.push({ ...resto, ...marca, id: pre + ":tabela", contaId: "emp_venda", valor: cents(-difD),
        descricao: `Venda de imóvel pelo valor de tabela — ${rotulo} (o desconto vem abaixo)`, origem: { obraId: ob.id, tipo: "provisao", refId: v.id, parte: "tabela" } });
      novos.push({ ...resto, ...marca, id: pre + ":desconto", contaId: "emp_desconto_venda", valor: difD,
        descricao: `Desconto de venda — ${rotulo}`, origem: { obraId: ob.id, tipo: "provisao", refId: v.id, parte: "desconto" } });
    }
    // 2) as despesas e a devolução: saem da provisão, pelo banco
    const movs = (v.provisaoMovs || []).filter((m) => m && (m.tipo === "despesa" || m.tipo === "devolucao"));
    const idsMov = new Set(movs.map((m) => m.id));
    for (const l of dela.filter((x) => x.origem.parte === "mov")) {
      if (!idsMov.has(l.origem.movId) && aberto(l.competencia)) tirar.add(l.id);
    }
    for (const m of movs) {
      const id = `prov:${ob.id}:${v.id}:mov:${m.id}`;
      if (dela.some((l) => l.id === id)) continue;
      const comp = String(m.data || "").slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(comp) || !aberto(comp)) continue;
      const { unidadeVenda: _u, comprador: _c, ...resto } = base;
      novos.push({ ...resto, id, contaId: "res_documentacao", valor: -cents(m.valor), competencia: comp, lancadoEm: String(m.data).slice(0, 10),
        contaBanco: "sim", ...(m.contaBancariaId && m.contaBancariaId !== CONTA_BANCARIA_PRINCIPAL ? { contaBancariaId: m.contaBancariaId } : {}),
        descricao: `${m.tipo === "devolucao" ? "Devolução da provisão ao comprador" : m.descricao || "Despesa de documentação"} — ${rotulo}`,
        criadoEm: new Date().toISOString(), origem: { obraId: ob.id, tipo: "provisao", refId: v.id, parte: "mov", movId: m.id } });
    }
  }
  if (!novos.length && !tirar.size) return lancamentos;
  return lista.filter((l) => !(l && tirar.has(l.id))).concat(novos);
}
// Quanto da provisão da venda já está reservado no escritório.
function provisaoReservadaNoEscritorio(lancamentos, obraId, vendaId) {
  return Math.round((lancamentos || []).filter((l) => ehLancamentoDaProvisao(l, obraId, vendaId) && l.origem.parte === "reserva")
    .reduce((t, l) => t + (Number(l.valor) || 0), 0) * 100) / 100;
}

// A conta paga mudou no que o lançamento do escritório leva? (valor, conta
// contábil, descrição, fornecedor, data, papel). Etapa, grupo e item do
// catálogo são da obra: o escritório não os vê.
const PONTE_CAMPOS_DA_CONTA = ["valor", "valorPago", "contaId", "descricao", "favorecido", "prestadorId", "pagoEm", "vencimento", "doc", "numeroNota", "numeroLoja", "numeroDoc", "formaPagamento", "permutaServicos"];
function contaMudouNaPonte(antes, depois) {
  const a = antes || {}, d = depois || {};
  const v = (x) => (x == null ? "" : String(x));
  return PONTE_CAMPOS_DA_CONTA.some((k) => {
    if (k === "valor" || k === "valorPago") return Math.abs((Number(a[k]) || 0) - (Number(d[k]) || 0)) > 0.005;
    if (k === "vencimento") return !a.pagoEm && !d.pagoEm && v(a[k]) !== v(d[k]);
    if (k === "permutaServicos") return JSON.stringify(a[k] || []) !== JSON.stringify(d[k] || []);
    return v(a[k]) !== v(d[k]);
  });
}

// Mexeu no dinheiro (valor ou data)? Isso não pode em mês fechado; trocar
// a classificação (conta contábil, etapa, grupo, descrição) pode.
function contaMudouNoDinheiro(antes, depois) {
  const a = antes || {}, d = depois || {};
  const v = (x) => (x == null ? "" : String(x));
  if (Math.abs((Number(a.valor) || 0) - (Number(d.valor) || 0)) > 0.005) return true;
  if (Math.abs((Number(a.valorPago) || 0) - (Number(d.valorPago) || 0)) > 0.005) return true;
  if (v(a.pagoEm) !== v(d.pagoEm)) return true;
  return !a.pagoEm && !d.pagoEm && v(a.vencimento) !== v(d.vencimento);
}

// Reclassificar entre contas pode em mês fechado quando não mexe no saldo:
// no escritório, a conta de destino continua no mesmo lado (saída com
// saída, entrada com entrada) e continua atravessando. Material → mão de
// obra, sim; custo → venda, ou algo que deixa de ir para o escritório, não.
function reclassificacaoMexeNoSaldo(antes, depois, modo, opcoes) {
  const a = (antes || {}).contaId || "", d = (depois || {}).contaId || "";
  if (a === d) return false;
  const lado = (contaObra) => {
    const destino = destinoNoEscritorio(contaObra, modo, opcoes);
    if (!destino) return 0;
    const c = contaEscritorio(destino); const g = c && grupoEscritorio(c.grupo);
    return g ? (g.sinal < 0 ? -1 : 1) : 0;
  };
  const la = lado(a), ld = lado(d);
  return la !== ld || la === 0;
}

// O id é derivado da origem, não sorteado: rodar a ponte duas vezes na mesma
// obra não cria o lançamento duas vezes.
// A obra apagada leva junto o que ela mandou para o escritório: a ponte das
// contas pagas, a provisão das vendas e o que mais aponta para ela (com os
// pares de cada um). Mês fechado trava.
function lancamentosSemObra(data, obraId) {
  const d = data || {};
  const atuais = d.lancamentos || [];
  if (!obraId) return { lancamentos: atuais, removidos: [], trava: "" };
  const daObra = (l) => !!l && l.tipo === "escritorio" && (((l.origem || {}).obraId === obraId)
    || String(l.id || "").indexOf(`ponte:${obraId}:`) === 0 || String(l.id || "").indexOf(`prov:${obraId}:`) === 0);
  const ids = new Set(atuais.filter(daObra).map((l) => l.id));
  const sai = (l) => !!l && (ids.has(l.id) || (l.parDe && ids.has(l.parDe)));
  const removidos = atuais.filter(sai);
  if (!removidos.length) return { lancamentos: atuais, removidos: [], trava: "" };
  const fech = fechamentosDoEscritorio(d);
  const fechado = [...new Set(removidos.map((l) => String(l.competencia || "")).filter(Boolean))].sort()
    .find((m) => bloqueioPorMesFechado(m, fech));
  return { lancamentos: atuais.filter((l) => !sai(l)), removidos,
    trava: fechado ? `Esta obra tem lançamentos no escritório em ${efMesPorExtenso(fechado)}, que está fechado. Abra o mês antes de remover a obra.` : "" };
}
function idDaPonte(obraId, tipo, refId) {
  return `ponte:${obraId || "?"}:${tipo}:${refId || "?"}`;
}

function ponteCompetencia(iso) {
  const d = String(iso || "").slice(0, 7);
  return /^\d{4}-\d{2}$/.test(d) ? d : "";
}

// ── Uma nota, uma linha no extrato ──────────────────────────────
// A conta a pagar é por item — é o que faz o custo por etapa funcionar. Mas
// o banco não debita item: debita a nota. Uma compra de onze itens virava
// onze linhas no extrato do escritório contra UM débito no extrato do
// banco, e conferir um contra o outro deixava de ser possível.
//
// Então o que atravessa é o pedido, com o valor total dos itens. O corte é
// por pedido + conta contábil + data de pagamento: um pedido que mistura
// contas do plano não cabe numa linha só (o destino no escritório é outro),
// e itens baixados em datas diferentes são débitos diferentes no banco.
function fontesDasContasPagas(contas) {
  const pagas = (contas || []).filter((c) => c && c.pago);
  const soltas = [], grupos = [], porChave = {};
  const num = (v) => Math.round((Number(v) || 0) * 100) / 100;
  const valorDe = (c) => num(Number(c.valorPago) || Number(c.valor) || 0);
  const dataDe = (c) => String(c.pagoEm || c.vencimento || "").slice(0, 10);
  const fonteDaConta = (c) => ({
    tipo: "conta", refId: refDaParcela(c), contaId: c.contaId || "",
    valor: valorDe(c), data: dataDe(c),
    descricao: c.descricao || "",
    fornecedor: c.favorecido || "", fornecedorId: c.prestadorId || "",
    documento: c.doc || c.numeroNota || c.numeroLoja || "",
    numeroDoc: c.numeroDoc || "",
    anexos: anexosDaTransacao(c),
    // recebimento que entrou numa conta que não é a principal (a Cora)
    ...(c.contaBancariaId ? { contaBancariaId: c.contaBancariaId } : {}),
    ...(c.formaPagamento === "permuta" ? { permuta: true, permutaServicos: c.permutaServicos || [] } : {}),
  });
  for (const c of pagas) {
    if (!c.pedidoId && !c.pagamentoConjunto) { soltas.push(fonteDaConta(c)); continue; }
    // vários pedidos pagos de uma vez (um débito só no banco) viram uma
    // linha só no extrato, como o banco mostra
    // permuta não se junta com o que saiu em dinheiro da mesma nota
    const chave = (c.pagamentoConjunto ? "pg:" + c.pagamentoConjunto : c.pedidoId) + "|" + (c.contaId || "") + "|" + dataDe(c)
      + (c.formaPagamento === "permuta" ? "|permuta" : "");
    if (!porChave[chave]) {
      porChave[chave] = { chave, itens: [], contas: [] };
      grupos.push(porChave[chave]);
    }
    porChave[chave].itens.push(c);
  }
  const doGrupo = (g) => {
    const itens = g.itens;
    // um item só não é grupo: continua sendo a própria conta, com o id de
    // ponte que ela sempre teve
    if (itens.length === 1) return fonteDaConta(itens[0]);
    const p = itens[0];
    const rotulo = p.numeroLoja || p.numeroNota || p.numeroPedido || "";
    const anexos = [], vistos = {};
    for (const c of itens) {
      for (const a of anexosDaTransacao(c) || []) {
        const k = (a && (a.id || a.url || a.nome)) || Math.random();
        if (vistos[k]) continue; vistos[k] = 1; anexos.push(a);
      }
    }
    return {
      tipo: "pedido", refId: g.chave, contaId: p.contaId || "",
      valor: num(itens.reduce((s, c) => s + valorDe(c), 0)),
      data: dataDe(p),
      descricao: p.pagamentoConjunto && new Set(itens.map((c) => c.pedidoId)).size > 1
        ? `Pagamento de ${new Set(itens.map((c) => c.pedidoId)).size} pedidos \u2014 ${itens.length} itens`
        : (rotulo ? "Pedido " + rotulo : "Pedido") + " \u2014 " + itens.length + " itens",
      fornecedor: p.favorecido || "", fornecedorId: p.prestadorId || "",
      documento: p.doc || p.numeroNota || p.numeroLoja || "",
      numeroDoc: p.numeroDoc || "",
      anexos: anexos,
      ...(p.formaPagamento === "permuta" ? { permuta: true, permutaServicos: p.permutaServicos || [] } : {}),
      // Os ids que ESTES itens teriam tido um a um. O que já atravessou
      // assim continua valendo: sem isto, a primeira ponte depois desta
      // mudança mandaria a mesma compra de novo, agora agrupada, e o
      // escritório contaria o gasto duas vezes.
      idsDeAntes: itens.map((c) => c.id),
    };
  };
  return soltas.concat(grupos.map(doGrupo));
}

// ── Permuta ─────────────────────────────────────────────────────
// O escritório pagou com serviço dele em vez de dinheiro. Na obra o custo
// entra inteiro, como qualquer outro. No escritório entra um par FORA DA
// CONTA, como a provisão: o custo (a saída para a obra) e, no mesmo valor e
// no mesmo mês, a receita do serviço dado em troca — um ou mais: projeto de
// arquitetura, de engenharia, acompanhamento, gestão. Nada sai do banco, o
// saldo não muda, e o fechamento não procura essas linhas no extrato. As
// receitas levam a mesma origem do custo: desfazer, apagar ou editar a
// conta na obra leva tudo junto.
const PERMUTA_SERVICOS = [
  { id: "arquitetura",    nome: "Projeto de arquitetura" },
  { id: "engenharia",     nome: "Projeto de engenharia" },
  { id: "acompanhamento", nome: "Acompanhamento de obra" },
  { id: "gestao",         nome: "Gestão de obra" },
];
function efFilhaPeloNome(pai, re, fora) {
  return PLANO_CONTAS_ESCRITORIO.find((x) => x && x.pai === pai && !x.inativa
    && re.test(efSemAcento(x.nomeProprio || x.nome)) && !(fora && fora.test(efSemAcento(x.nomeProprio || x.nome)))) || null;
}
// A conta de receita de cada serviço, no plano do escritório (com as
// subcontas que ele tiver).
function contaDoServicoDaPermuta(servico) {
  const proj = contasDaReceitaDeProjeto();
  if (servico === "engenharia") return proj.eng || proj.arq;
  if (servico === "acompanhamento") {
    const f = efFilhaPeloNome("rec_gestao", /acompanh/) || efFilhaPeloNome("rec_projetos", /acompanh/);
    return f ? f.id : contaLancavelDoEscritorio("rec_gestao");
  }
  if (servico === "gestao") {
    const f = efFilhaPeloNome("rec_gestao", /gest|gerenc|administr/, /acompanh/);
    return f ? f.id : contaLancavelDoEscritorio("rec_gestao");
  }
  return proj.arq;
}
function nomeDoServicoDaPermuta(servico) {
  const s = PERMUTA_SERVICOS.find((x) => x.id === servico);
  return s ? s.nome : "Serviço do escritório";
}
// Os serviços como ficam gravados: só os marcados, com valor em centavos.
// Um serviço só, sem valor, leva o total.
function permutaServicosNormalizados(servicos, total) {
  const lista = (servicos || []).filter((x) => x && PERMUTA_SERVICOS.some((s) => s.id === x.servico));
  const cents = (v) => Math.round((Number(v) || 0) * 100) / 100;
  if (lista.length === 1 && !(cents(lista[0].valor) > 0)) return [{ servico: lista[0].servico, valor: cents(total) }];
  return lista.map((x) => ({ servico: x.servico, valor: cents(x.valor) }));
}
function errosDaPermuta(servicos, total) {
  const lista = permutaServicosNormalizados(servicos, total);
  if (!lista.length) return ["Permuta: marque o serviço do escritório dado em troca."];
  if (lista.some((x) => !(x.valor > 0))) return ["Permuta: informe o valor de cada serviço."];
  const soma = Math.round(lista.reduce((t, x) => t + x.valor, 0) * 100) / 100;
  const alvo = Math.round(Math.abs(Number(total) || 0) * 100) / 100;
  if (Math.abs(soma - alvo) > 0.005) {
    const br = (v) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return [`Permuta: a soma dos serviços (${br(soma)}) tem que dar o valor do lançamento (${br(alvo)}).`];
  }
  return [];
}
// As receitas da permuta para um lançamento de custo da ponte. A nota
// dividida em mais de uma linha leva os serviços na proporção (o último
// fica com o centavo que sobra).
function receitasDaPermuta(custo, servicos) {
  const c = custo || {};
  const quem = String(c.fornecedor || "").trim();
  const lista0 = permutaServicosNormalizados(servicos, c.valor);
  const lista = lista0.length ? lista0 : [{ servico: "arquitetura", valor: Number(c.valor) || 0 }];
  const soma = lista.reduce((t, x) => t + x.valor, 0) || 1;
  const total = Math.round((Number(c.valor) || 0) * 100);
  let usado = 0;
  return lista.map((x, i) => {
    const v = i === lista.length - 1 ? total - usado : Math.round(total * x.valor / soma);
    usado += v;
    const contaId = contaDoServicoDaPermuta(x.servico);
    const deProjeto = efDaFamilia(contaId, "rec_projetos");
    return { ...c, id: c.id + ":permuta" + (i ? ":" + x.servico : ""), unidadeId: deProjeto ? "projetos" : "gestao_obras", contaId,
      valor: v / 100, empreendimentoId: "", clienteId: "", cliente: quem, projeto: "Permuta" + (c.projeto ? " — " + c.projeto : ""),
      fornecedor: "", fornecedorId: "", parDe: c.id,
      descricao: nomeDoServicoDaPermuta(x.servico) + " dado em permuta" + (quem ? " a " + quem : "") + (c.descricao ? " — " + c.descricao : ""),
      origem: { ...(c.origem || {}), parte: "permuta", servico: x.servico },
      contaBanco: "nao", formaPagamento: "permuta", conferido: true };
  });
}

// Monta o que a obra tem para mandar. NÃO grava: devolve as três listas e quem
// chama decide. `lancamentos` é o que entra; `existentes` já foi mandado antes;
// `bloqueados` esbarrou em mês fechado; `ignorados` não atravessa, com o motivo.
function lancamentosDaObraParaEscritorio(obra, cliente, opcoes) {
  const o = opcoes || {};
  const ob = obra || {};
  const modo = modoDaPonte(ob, cliente);
  const jaTem = new Set((o.lancamentos || []).map((l) => l && l.id).filter(Boolean));
  // A receita da gestão lançada no escritório e ligada à parcela não tem o
  // id da ponte, mas é a mesma transação: a origem dela basta.
  for (const l of o.lancamentos || []) {
    const g = l && l.origem;
    if (g && g.obraId && g.tipo && g.refId) jaTem.add(idDaPonte(g.obraId, g.tipo, g.refId));
  }
  const fechamentos = o.fechamentos || {};
  const lancamentos = [], ignorados = [], bloqueados = [], existentes = [];

  const empurrar = (fonte) => {
    const destino = destinoNoEscritorio(fonte.contaId, modo, o);
    if (!destino) {
      ignorados.push({ origem: fonte.refId, descricao: fonte.descricao, valor: fonte.valor,
        motivo: motivoDeIgnorar(fonte.contaId, modo, o) });
      return;
    }
    const id = idDaPonte(ob.id, fonte.tipo, fonte.refId);
    if (jaTem.has(id)) { existentes.push({ id, descricao: fonte.descricao, valor: fonte.valor }); return; }
    // atravessou antes item a item? então já está lá, só com outra cara
    const antes = (fonte.idsDeAntes || []).map((x) => idDaPonte(ob.id, "conta", x));
    if (antes.some((x) => jaTem.has(x))) {
      existentes.push({ id, descricao: fonte.descricao, valor: fonte.valor });
      return;
    }
    const competencia = ponteCompetencia(fonte.data);
    if (!competencia) {
      ignorados.push({ origem: fonte.refId, descricao: fonte.descricao, valor: fonte.valor,
        motivo: "sem data de pagamento" });
      return;
    }
    const trava = bloqueioPorMesFechado(competencia, fechamentos);
    if (trava) {
      bloqueados.push({ id, descricao: fonte.descricao, valor: fonte.valor, competencia, motivo: trava });
      return;
    }
    // O formato é o mesmo que o formulário do escritório grava — `unidadeId`,
    // cliente e projeto por nome —, senão o lançamento existiria no banco sem
    // aparecer em lugar nenhum da tela. `origem` é o extra que a ponte carrega
    // para saber de onde veio e não repetir.
    lancamentos.push({
      id,
      tipo: "escritorio",
      origem: { obraId: ob.id || "", tipo: fonte.tipo, refId: fonte.refId, contaObra: fonte.contaId },
      unidadeId: modo === "empreendimento" ? "empreendimento" : "gestao_obras",
      clienteId: (cliente && cliente.id) || ob.clienteId || "",
      cliente: (cliente && cliente.nome) || "",
      projeto: ob.nome || "",
      empreendimentoId: modo === "empreendimento" ? ((cliente && cliente.id) || "") : "",
      contaId: destino,
      valor: Math.round((Number(fonte.valor) || 0) * 100) / 100,
      competencia,
      lancadoEm: String(fonte.data || "").slice(0, 10),
      descricao: fonte.descricao || "",
      fornecedor: fonte.fornecedor || "",
      fornecedorId: fonte.fornecedorId || "",
      documento: fonte.documento || "",
      // O número de referência é da TRANSAÇÃO: a conta da obra e o
      // lançamento que ela gera aqui carregam o mesmo número. Os papéis, não:
      // o comprovante de obra e de empreendimento mora na obra (e no
      // cliente). Anexo no escritório é só o que a pessoa anexa num
      // lançamento do próprio escritório.
      numeroDoc: fonte.numeroDoc || "",
      anexos: [],
      // Aporte no empreendimento é o próprio escritório pondo dinheiro na obra
      // dele (todo custo do empreendimento sai da conta do escritório): troca
      // de bolso, sem linha no banco. Com "sim", a checagem de débito × crédito
      // contava como entrada e a conferência o dava como "não veio no banco".
      contaBanco: destino === "emp_aporte" || fonte.permuta ? "nao" : "sim",
      ...(!fonte.permuta && fonte.contaBancariaId && fonte.contaBancariaId !== CONTA_BANCARIA_PRINCIPAL ? { contaBancariaId: fonte.contaBancariaId } : {}),
      ...(fonte.permuta ? { formaPagamento: "permuta", conferido: true, conferidoEm: new Date().toISOString().slice(0, 10) } : {}),
      // Quando ele nasceu, para a lista pôr o mais novo na frente dentro do
      // mês. Sem isto, o lançamento recém-criado cai no meio dos outros de
      // setembro e parece que não entrou.
      criadoEm: new Date().toISOString(),
    });
    if (fonte.permuta) lancamentos.push(...receitasDaPermuta(lancamentos[lancamentos.length - 1], fonte.permutaServicos));
  };

  // Paga no cartão não atravessa: o banco não debitou esta compra, vai
  // debitar a FATURA. Mandar a compra agora e a fatura depois contaria o
  // mesmo dinheiro duas vezes no extrato. Fica em ignorados, com o motivo,
  // para o painel e a conferência dizerem onde ela está.
  const noCartao = (c) => !!(c && c.pago && (c.formaPagamento === "cartao" || c.cartaoId));
  const doCliente = (id) => (o.cartoes || []).some((k) => k && k.id === id);
  for (const c of o.contasPagar || []) {
    if (!noCartao(c)) continue;
    ignorados.push({ origem: c.id, descricao: c.descricao || "",
      valor: Number(c.valorPago) || Number(c.valor) || 0,
      motivo: doCliente(c.cartaoId)
        ? "pago no cartão do cliente — não passa pelo escritório"
        : "pago no cartão — entra no escritório pela fatura" });
  }
  // as contas pagas da obra — o dinheiro que saiu, uma linha por nota
  // a parcela de gestão com movimentos já é do extrato: veio daqui
  for (const fonte of fontesDasContasPagas((o.contasPagar || []).filter((c) => !noCartao(c) && !(c && Array.isArray(c.movimentos))))) empurrar(fonte);
  // as entradas da obra — o dinheiro que entrou
  for (const e of o.entradas || []) {
    if (!e) continue;
    empurrar({
      tipo: "entrada", refId: e.id, contaId: e.contaId || "deposito_proprio",
      // a conta bancária em que o dinheiro entrou (o mútuo, na conta do empreendimento)
      ...(e.contaBancariaId ? { contaBancariaId: e.contaBancariaId } : {}),
      valor: Number(e.valor) || 0,
      data: e.data || "",
      descricao: e.descricao || "Entrada da obra",
      fornecedor: "", documento: e.documento || "",
      numeroDoc: e.numeroDoc || "",
      anexos: anexosDaTransacao(e),
    });
  }

  const soma = (lista) => Math.round(lista.reduce((t, x) => t + (Number(x.valor) || 0), 0) * 100) / 100;
  // a receita da permuta não é dinheiro a mais da obra: fica fora do total
  return { modo, lancamentos, existentes, bloqueados, ignorados,
    total: soma(lancamentos.filter((l) => !((l.origem || {}).parte === "permuta"))), totalBloqueado: soma(bloqueados) };
}

// ══════════════════════════════════════════════════════════════
// CARTÃO DE CRÉDITO — A COMPRA, A FATURA E O BANCO
// ══════════════════════════════════════════════════════════════
// Três datas diferentes para o mesmo dinheiro, e confundi-las é o que fez
// a obra e o escritório pararem de bater:
//
//   1. a COMPRA — o concreto entrou na obra no dia 23/09. O custo da obra é
//      integral nesse dia, mesmo que o pagamento se espalhe. Parcelar é
//      decisão de caixa do escritório, não consumo da obra;
//   2. a FATURA — a compra (ou cada parcela dela) cai na fatura do mês,
//      pelo dia de fechamento do cartão. Comprou depois do fechamento, cai
//      na fatura seguinte;
//   3. o BANCO — debita a FATURA, uma linha só, no vencimento. É isso, e
//      só isso, que entra no extrato do escritório.
//
// Por isso a compra no cartão não atravessa sozinha para o escritório: ela
// viraria uma linha que o banco nunca debitou. Quem atravessa é a fatura.
function cartaoVazio() {
  return {
    id: (typeof uid === "function" ? uid() : String(Date.now())),
    nome: "", bandeira: "",
    diaFechamento: 1,   // dia em que a fatura fecha
    diaVencimento: 10,  // dia em que o banco debita
    ativo: true,
  };
}

function cartaoPorId(cartoes, id) {
  return (cartoes || []).find((c) => c && c.id === id) || null;
}

// Em que fatura cai uma compra feita nesta data. Comprou NO dia do
// fechamento ou depois, já é da fatura seguinte — é como o cartão funciona,
// e errar isso joga a compra um mês inteiro fora do lugar.
function faturaDaCompra(cartao, dataIso) {
  const d = String(dataIso || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return "";
  const ano = Number(d.slice(0, 4)), mes = Number(d.slice(5, 7)), dia = Number(d.slice(8, 10));
  const fecha = Math.max(1, Math.min(31, Number((cartao || {}).diaFechamento) || 1));
  let m = mes, a = ano;
  if (dia >= fecha) { m += 1; if (m > 12) { m = 1; a += 1; } }
  return a + "-" + String(m).padStart(2, "0");
}

function somarCompetencia(comp, n) {
  const a = Number(String(comp || "").slice(0, 4)), m = Number(String(comp || "").slice(5, 7));
  if (!a || !m) return "";
  const total = (a * 12) + (m - 1) + (Number(n) || 0);
  return Math.floor(total / 12) + "-" + String((total % 12) + 1).padStart(2, "0");
}

// O plano de parcelas de uma compra: a primeira na fatura em que ela caiu,
// as seguintes mês a mês. Como o cartão faz: a parcela é o valor dividido
// cortado no centavo, e o que sobra vai na PRIMEIRA (5.326,88 em 6x =
// 887,83 + 5 × 887,81, igual à fatura da Cora). Assim a fatura do VICKE
// bate no centavo com a do banco, e a soma fecha no valor da compra.
function parcelasDoCartao(cartao, dataCompra, valor, quantas) {
  const centavos = Math.round((Number(valor) || 0) * 100);
  const n = Math.max(1, Math.floor(Number(quantas) || 1));
  const primeira = faturaDaCompra(cartao, dataCompra);
  if (!(centavos > 0) || !primeira) return [];
  const base = Math.floor(centavos / n);
  const parcelas = [];
  for (let i = 0; i < n; i++) {
    const v = i === 0 ? centavos - base * (n - 1) : base;
    parcelas.push({ parcela: i + 1, de: n, competencia: somarCompetencia(primeira, i), valor: v / 100 });
  }
  return parcelas;
}

// A compra que já vinha sendo paga antes de entrar no VICKE (a fatura traz
// "10/12"): as parcelas de antes estão em faturas que o VICKE não detalhou
// (ou lançou inteiras em Cartão de crédito). Ficam só as de agora em diante —
// senão elas apareceriam como atrasadas na próxima fatura.
function planoAPartirDa(plano, parcelaInicial) {
  const k = Math.floor(Number(parcelaInicial) || 1);
  return k > 1 ? (plano || []).filter((p) => p && p.parcela >= k) : (plano || []);
}

// Marca a conta como paga no cartão. `pagoEm` continua sendo o DIA DA
// COMPRA — é o custo da obra —, e o plano de parcelas fica na conta para a
// fatura encontrar.
function pagamentoNoCartao(conta, cartao, dados) {
  const c = conta || {}, d = dados || {};
  const dataCompra = String(d.pagoEm || "").slice(0, 10);
  const valor = Math.round(((Number(d.valorPago) || Number(c.valor)) || 0) * 100) / 100;
  const parcelas = parcelasDoCartao(cartao, dataCompra, valor, d.parcelas);
  if (!parcelas.length) return null;
  return {
    formaPagamento: "cartao",
    cartaoId: (cartao || {}).id || "",
    parcelasCartao: parcelas,
  };
}

// Tudo que compõe UMA fatura: as parcelas de qualquer obra e os
// lançamentos do próprio escritório feitos naquele cartão, com a
// competência desta fatura.
function linhasDaFatura(obras, lancamentos, cartaoId, competencia, opcoes) {
  const op = opcoes || {};
  const linhas = [];
  if (!cartaoId || !competencia) return linhas;
  for (const o of obras || []) {
    // Para onde a compra iria no escritório se fosse à vista — o mesmo
    // caminho da ponte. É o que a fatura usa para se abrir no resultado.
    const cli = (op.clientes || []).find((x) => x && o && x.id === o.clienteId) || null;
    const modo = modoDaPonte(o, cli);
    for (const c of (o && o.contasPagar) || []) {
      if (!c || c.cartaoId !== cartaoId) continue;
      for (const p of c.parcelasCartao || []) {
        if (!p || p.competencia !== competencia) continue;
        linhas.push({
          origem: "obra", obraId: o.id || "", obra: o.nome || "",
          contaId: c.contaId || "", descricao: c.descricao || "",
          fornecedor: c.favorecido || "", numeroDoc: c.numeroDoc || "",
          compraEm: String(c.compraEm || c.pagoEm || "").slice(0, 10),
          parcela: p.parcela, de: p.de, valor: Math.round((Number(p.valor) || 0) * 100) / 100,
          refId: c.id,
          // a nota da compra: os itens de uma nota (concreto + bomba) são
          // contas separadas na obra, mas o cartão cobra a nota inteira
          nota: (() => {
            const ped = String(c.pedidoId || "").replace(/~p\d+$/, "");
            const k = ped || (c.doc ? "doc:" + c.doc : "");
            return k ? `${o.id || ""}|${k}` : "";
          })(),
          // o papel da compra de obra fica na obra — a fatura não o copia
          anexos: [],
          ...(() => {
            const destino = destinoNoEscritorio(c.contaId, modo, op);
            return {
              destinoContaId: destino,
              unidadeId: destino ? (modo === "empreendimento" ? "empreendimento" : "gestao_obras") : "",
              empreendimentoId: destino && modo === "empreendimento" ? ((cli && cli.id) || o.clienteId || "") : "",
              clienteId: (cli && cli.id) || o.clienteId || "",
            };
          })(),
        });
      }
    }
  }
  for (const l of lancamentos || []) {
    if (!l || l.cartaoId !== cartaoId) continue;
    for (const p of l.parcelasCartao || []) {
      if (!p || p.competencia !== competencia) continue;
      linhas.push({
        origem: "escritorio", obraId: "", obra: "",
        contaId: l.contaId || "", descricao: l.descricao || "",
        fornecedor: l.fornecedor || "", numeroDoc: l.numeroDoc || "",
        compraEm: String(l.lancadoEm || "").slice(0, 10),
        parcela: p.parcela, de: p.de, valor: Math.round((Number(p.valor) || 0) * 100) / 100,
        refId: l.id,
        anexos: anexosDaTransacao(l),
        destinoContaId: l.contaId || "",
        unidadeId: l.unidadeId || "escritorio",
        empreendimentoId: l.empreendimentoId || "",
        clienteId: l.clienteId || "",
      });
    }
  }
  return linhas.sort((a, b) => String(a.compraEm).localeCompare(String(b.compraEm)));
}

// As competências já fechadas deste cartão — toda fatura que virou
// lançamento no extrato.
function faturasFechadas(lancamentos, cartaoId) {
  const set = new Set();
  for (const l of lancamentos || []) {
    const o = (l || {}).origem || {};
    if (o.tipo === "fatura" && o.cartaoId === cartaoId && o.competencia) {
      set.add(o.competencia);
      // as competências atrasadas que esta fatura levou junto também estão
      // fechadas: fechar novembro antes de outubro puxava as compras de
      // outubro, e outubro continuava "aberto" — fechá-lo depois somava as
      // mesmas compras outra vez
      for (const c of Array.isArray(o.cobre) ? o.cobre : []) if (c) set.add(c);
    }
  }
  return set;
}

// O que entra quando você fecha a fatura de um mês: as parcelas daquele
// mês MAIS as que ficaram para trás — a compra lançada com atraso, cuja
// competência caiu num mês que você já fechou.
//
// Sem essa varredura, lançar uma compra depois de fechar o mês dela a
// deixaria órfã para sempre: ela nunca entraria em fatura nenhuma, e o
// extrato do escritório ficaria menor que a fatura do banco. Por isso as
// atrasadas vêm marcadas, e não escondidas: você vê que elas são de outro
// mês antes de confirmar.
function faturaParaFechar(cartao, obras, lancamentos, competencia, opcoes) {
  const cid = (cartao || {}).id || "";
  const fechadas = faturasFechadas(lancamentos, cid);
  const doMes = linhasDaFatura(obras, lancamentos, cid, competencia, opcoes);
  // O que já entrou em alguma fatura deste cartão (a composição fica
  // guardada em `linhas`). A compra lançada DEPOIS de o mês dela fechar não
  // está em fatura nenhuma: ela vem como atrasada na próxima — antes, mês
  // fechado era pulado inteiro e essa compra ficava fora de todas.
  const chaveDaLinha = (l) => [l.origem || "", l.obraId || "", l.refId || "", l.parcela || "", l.refId ? "" : `${l.descricao || ""}|${l.valor}`].join("|");
  const jaFaturadas = new Set();
  const antigas = new Set();
  for (const f of lancamentos || []) {
    const o = (f || {}).origem || {};
    if (o.tipo !== "fatura" || o.cartaoId !== cid) continue;
    for (const l of f.linhas || []) jaFaturadas.add(chaveDaLinha(l));
    // fatura gravada sem a identidade das compras (versão antiga): não dá
    // para saber o que ela levou — o mês dela fica como antes, de fora
    if ((f.linhas || []).some((l) => !l || !l.refId)) {
      antigas.add(o.competencia);
      for (const c of Array.isArray(o.cobre) ? o.cobre : []) antigas.add(c);
    }
  }
  const atrasadas = [];
  for (const comp of competenciasDoCartao(obras, lancamentos, cid)) {
    if (comp >= competencia) continue;
    for (const l of linhasDaFatura(obras, lancamentos, cid, comp, opcoes)) {
      if (fechadas.has(comp) && (antigas.has(comp) || jaFaturadas.has(chaveDaLinha(l)))) continue;
      atrasadas.push({ ...l, competenciaOriginal: comp, atrasada: true });
    }
  }
  const linhas = atrasadas.concat(doMes);
  return {
    competencia,
    jaFechada: fechadas.has(competencia),
    linhas,
    doMes,
    atrasadas,
    total: totalDaFatura(linhas),
    totalDoMes: totalDaFatura(doMes),
    totalAtrasado: totalDaFatura(atrasadas),
  };
}

function totalDaFatura(linhas) {
  return Math.round((linhas || []).reduce((s, l) => s + (Number(l.valor) || 0), 0) * 100) / 100;
}

// Id derivado, como o da ponte: lançar a mesma fatura duas vezes não cria
// duas linhas no extrato.
function idDaFatura(cartaoId, competencia) {
  return `fatura:${cartaoId || "?"}:${competencia || "?"}`;
}

// A fatura virando a ÚNICA linha do extrato do escritório. O banco debitou
// um valor; o extrato mostra um valor. A composição fica guardada em
// `linhas`, para quem clicar ver de onde veio.
function lancamentoDaFatura(cartao, competencia, linhas, opcoes) {
  const o = opcoes || {};
  const total = totalDaFatura(linhas);
  if (!(total > 0)) return null;
  // Vencimento antes (ou no) dia do fechamento — fecha 25, vence 5 — é no
  // mês SEGUINTE: a fatura de setembro é debitada em 5 de outubro. Datada em
  // 5 de setembro, caía no mês errado da conferência com o banco. Só vale
  // para a fatura que se fecha agora; as já gravadas ficam como estão.
  const dv = Math.max(1, Math.min(28, Number((cartao || {}).diaVencimento) || 10));
  const df = Math.max(1, Math.min(31, Number((cartao || {}).diaFechamento) || 1));
  const mesDoVenc = dv <= df ? somarCompetencia(competencia, 1) : competencia;
  const venc = String(o.pagoEm || "").slice(0, 10) || (mesDoVenc + "-" + String(dv).padStart(2, "0"));
  // as competências atrasadas que vieram junto (ver faturasFechadas)
  const cobre = [...new Set((linhas || []).filter((l) => l && l.atrasada && l.competenciaOriginal && l.competenciaOriginal !== competencia)
    .map((l) => l.competenciaOriginal))].sort();
  return {
    id: idDaFatura((cartao || {}).id, competencia),
    tipo: "escritorio",
    origem: { tipo: "fatura", cartaoId: (cartao || {}).id || "", competencia, ...(cobre.length ? { cobre } : {}) },
    unidadeId: "escritorio",
    contaId: "cartao_credito",
    valor: total,
    competencia: String(venc).slice(0, 7),
    lancadoEm: venc,
    descricao: `Fatura ${(cartao || {}).nome || "cartão"} — ${mesAnoPorExtenso(competencia)}`
      + (linhas.length === 1 ? " · 1 compra" : ` · ${linhas.length} compras`),
    fornecedor: (cartao || {}).nome || "",
    documento: "",
    numeroDoc: o.numeroDoc || "",
    contaBanco: "sim",
    // a conta bancária que paga a fatura (a Cora paga a do cartão Cora): é
    // no extrato dela que a fatura casa com o débito
    ...((cartao || {}).contaBancariaId && cartao.contaBancariaId !== CONTA_BANCARIA_PRINCIPAL
      ? { contaBancariaId: cartao.contaBancariaId } : {}),
    // a composição, para a fatura poder ser aberta e conferida
    linhas: linhas.map((l) => ({ obra: l.obra, descricao: l.descricao, fornecedor: l.fornecedor,
      contaId: l.contaId, parcela: l.parcela, de: l.de, valor: l.valor, numeroDoc: l.numeroDoc,
      anexos: l.anexos || [],
      // para onde cada compra vai no resultado (ver lancamentosParaResultado)
      origem: l.origem || "", obraId: l.obraId || "", refId: l.refId || "", compraEm: l.compraEm || "",
      destinoContaId: l.destinoContaId || "", unidadeId: l.unidadeId || "",
      empreendimentoId: l.empreendimentoId || "", clienteId: l.clienteId || "" })),
    // As notas de cada compra sobem para a fatura: é com elas que a fatura se
    // explica na prestação de contas. Uma nota parcelada aparece uma vez só.
    anexos: (() => {
      const vistos = {}, todos = [];
      for (const l of linhas || []) for (const a of l.anexos || []) {
        const k = (a && (a.public_id || a.url)) || "";
        if (!k || vistos[k]) continue; vistos[k] = 1; todos.push(a);
      }
      return todos;
    })(),
    criadoEm: new Date().toISOString(),
  };
}

// ── A fatura no RESULTADO ───────────────────────────────────────
// No extrato e na conferência com o banco a fatura é UMA linha, porque o
// banco debitou um valor. No resultado ela não pode ficar inteira em
// "Cartão de crédito": o concreto pago no cartão é Construção do
// empreendimento, não despesa do escritório. Então, para somar, a fatura se
// abre nas compras que ela contém, cada uma na conta para onde iria se
// tivesse sido paga à vista. O total é o mesmo, no mesmo mês — o saldo do
// extrato não mexe um centavo; muda só em que linha o dinheiro aparece.
//
// A compra que o próprio escritório lança no cartão (com o plano de
// parcelas) é o outro lado da mesma moeda: ela não sai do banco no dia, sai
// dentro da fatura. Somá-la também contaria o mesmo dinheiro duas vezes —
// por isso ela fica fora da soma e entra pela fatura, na conta dela.
//
// Fatura antiga, sem o destino gravado nas linhas, continua como estava:
// inteira em Cartão de crédito.
function compraNoCartaoDoEscritorio(l) {
  const o = (l && l.origem) || {};
  return !!(l && l.cartaoId && Array.isArray(l.parcelasCartao) && l.parcelasCartao.length && o.tipo !== "fatura");
}

function contaQueSaiDoBanco(contaId) {
  const c = contaEscritorio(contaId);
  const g = c && grupoEscritorio(c.grupo);
  return !!(g && g.sinal < 0);
}

function lancamentosParaResultado(lancamentos) {
  const fora = [];
  for (const l of lancamentos || []) {
    if (!l) continue;
    if (compraNoCartaoDoEscritorio(l)) continue;
    const o = l.origem || {};
    const linhas = Array.isArray(l.linhas) ? l.linhas : [];
    if (o.tipo !== "fatura" || !linhas.some((x) => x && x.destinoContaId)) { fora.push(l); continue; }
    const partes = [];
    let soma = 0;
    linhas.forEach((x, i) => {
      const v = efCentavos(x && x.valor);
      if (!(v > 0)) return;
      soma = efCentavos(soma + v);
      // Destino que ENTRARIA no banco (receita, venda) não cabe numa
      // fatura: fica em Cartão de crédito, para o saldo não inverter.
      const destino = x.destinoContaId && contaQueSaiDoBanco(x.destinoContaId) ? x.destinoContaId : "";
      partes.push({
        ...l,
        id: `${l.id}:${i + 1}`,
        origem: { tipo: "faturaLinha", faturaId: l.id, cartaoId: o.cartaoId || "", competencia: o.competencia || "",
          obraId: x.obraId || "", refId: x.refId || "" },
        contaId: destino || l.contaId,
        unidadeId: destino ? (x.unidadeId || l.unidadeId) : l.unidadeId,
        empreendimentoId: destino ? (x.empreendimentoId || "") : (l.empreendimentoId || ""),
        clienteId: destino ? (x.clienteId || "") : (l.clienteId || ""),
        projeto: x.obra || "",
        valor: v,
        descricao: [x.descricao, x.de > 1 ? `parcela ${x.parcela}/${x.de}` : ""].filter(Boolean).join(" · "),
        fornecedor: x.fornecedor || "",
        anexos: x.anexos || [],
        linhas: undefined,
      });
    });
    const resto = efCentavos((Number(l.valor) || 0) - soma);
    // Valor da fatura menor que a soma das compras: algo foi editado à mão.
    // Abrir daria uma linha negativa — melhor somar a fatura como está.
    if (resto < 0 || !partes.length) { fora.push(l); continue; }
    if (resto > 0) partes.push({ ...l, id: `${l.id}:resto`, valor: resto, linhas: undefined,
      origem: { tipo: "faturaLinha", faturaId: l.id, cartaoId: o.cartaoId || "", competencia: o.competencia || "" },
      descricao: "Diferença da fatura (juros, tarifas)" });
    for (const p of partes) fora.push(p);
  }
  return fora;
}

// ── Mexer numa compra do cartão ─────────────────────────────────
// A compra é a fonte: a conta da obra (ou o lançamento do escritório) com o
// plano de parcelas. Editar refaz o plano a partir da data, do valor e do
// número de parcelas — e as faturas se refazem sozinhas, porque são lidas
// dele. A única trava é a fatura FECHADA: ela já virou linha no extrato e
// conferiu com o banco. Mexer no dinheiro de uma parcela que está nela
// deixaria o extrato dizendo uma coisa e a fatura outra.
function fechadasDaCompra(compra, lancamentos) {
  const t = compra || {};
  if (!t.cartaoId) return [];
  const fechadas = faturasFechadas(lancamentos, t.cartaoId);
  return [...new Set((t.parcelasCartao || []).map((p) => p && p.competencia)
    .filter((c) => c && fechadas.has(c)))].sort();
}

// `origem` é "obra" (conta a pagar) ou "escritorio" (lançamento). Devolve a
// compra nova, ou null quando o que veio não forma um plano (sem data, sem
// valor).
function compraEditada(compra, mudancas, cartao, origem) {
  const t = compra || {}, m = mudancas || {};
  const ehObra = origem === "obra";
  const dataAntes = String((ehObra ? t.pagoEm : t.lancadoEm) || "").slice(0, 10);
  const valorAntes = ehObra ? (Number(t.valorPago) || Number(t.valor) || 0) : (Number(t.valor) || 0);
  const data = m.data != null && m.data !== "" ? String(m.data).slice(0, 10) : dataAntes;
  const valor = m.valor != null && m.valor !== "" ? efCentavos(m.valor) : efCentavos(valorAntes);
  const parcelas = m.parcelas != null && m.parcelas !== ""
    ? Math.max(1, Math.floor(Number(m.parcelas) || 1)) : ((((t.parcelasCartao || [])[0]) || {}).de || (t.parcelasCartao || []).length || 1);
  const plano = planoAPartirDa(parcelasDoCartao(cartao, data, valor, parcelas), t.parcelaInicial);
  if (!plano.length) return null;
  const base = { ...t, descricao: m.descricao != null ? String(m.descricao).trim() : (t.descricao || ""),
    formaPagamento: "cartao", cartaoId: (cartao || {}).id || "", parcelasCartao: plano };
  if (ehObra) {
    return { ...base, pagoEm: data, valorPago: valor, valor,
      vencimento: t.vencimento && t.vencimento !== dataAntes ? t.vencimento : data };
  }
  return { ...base, valor, lancadoEm: data, competencia: data.slice(0, 7) };
}

// O que mudou no DINHEIRO da compra — é isso que a fatura fechada trava.
// Trocar só a descrição passa.
// O que muda o dinheiro de um lançamento: valor, mês, data, conta, unidade,
// se passa pelo banco, a obra que recebe o custo, cartão e parcelas.
// Descrição, fornecedor e papel não mexem no saldo de nada.
function lancamentoMexeuNoDinheiro(antes, depois) {
  const a = antes || {}, d = depois || {};
  const n = (v) => Math.round((Number(v) || 0) * 100) / 100;
  return n(a.valor) !== n(d.valor)
    || String(a.competencia || "") !== String(d.competencia || "")
    || String(a.lancadoEm || "").slice(0, 10) !== String(d.lancadoEm || "").slice(0, 10)
    || String(a.contaId || "") !== String(d.contaId || "")
    || String(a.unidadeId || "") !== String(d.unidadeId || "")
    || String(a.contaBanco || "") !== String(d.contaBanco || "")
    || String(a.cartaoId || "") !== String(d.cartaoId || "")
    || !!d.naObra;
}
// O lançamento que veio de uma obra pela ponte (a baixa de uma conta, um
// pedido pago): as duas pontas são a mesma transação. Mudar o dinheiro só
// do lado do escritório deixava a obra com o valor antigo.
function lancamentoVeioDaObra(l) {
  const o = (l && l.origem) || {};
  return !!o.obraId && !o.avulsa && !ehLigacaoDaGestao(o) && ["conta", "pedido", "doc"].indexOf(o.tipo) >= 0;
}

function compraMexeuNoDinheiro(antes, depois) {
  const plano = (x) => JSON.stringify(((x || {}).parcelasCartao || []).map((p) => [p.competencia, p.valor]));
  return plano(antes) !== plano(depois) || (antes || {}).cartaoId !== (depois || {}).cartaoId;
}

// A fatura fechada com o valor que o banco debitou de verdade — juros,
// tarifa, anuidade. A composição não muda; a diferença aparece no resultado
// como uma linha a mais em Cartão de crédito.
function faturaAjustada(lanc, mudancas) {
  const l = lanc || {}, m = mudancas || {};
  const valor = m.valor != null && m.valor !== "" ? efCentavos(m.valor) : efCentavos(l.valor);
  const data = m.data ? String(m.data).slice(0, 10) : String(l.lancadoEm || "").slice(0, 10);
  if (!(valor > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(data)) return null;
  return { ...l, valor, lancadoEm: data, competencia: data.slice(0, 7) };
}

// As faturas que existem num cartão: toda competência que tem alguma linha.
function competenciasDoCartao(obras, lancamentos, cartaoId) {
  const set = new Set();
  for (const o of obras || []) {
    for (const c of (o && o.contasPagar) || []) {
      if (!c || c.cartaoId !== cartaoId) continue;
      for (const p of c.parcelasCartao || []) if (p && p.competencia) set.add(p.competencia);
    }
  }
  for (const l of lancamentos || []) {
    if (!l || l.cartaoId !== cartaoId) continue;
    for (const p of l.parcelasCartao || []) if (p && p.competencia) set.add(p.competencia);
  }
  return [...set].sort();
}

// ── A baixa atravessando sozinha ───────────────────────
// Quando o dinheiro é do escritório, esperar alguém lembrar de apertar um
// botão numa aba de dentro do Planejamento é pedir que o saldo do mês fique
// errado. A baixa já é a decisão: o dinheiro saiu da conta, e o extrato tem
// que saber.
//
// Duas guardas, e as duas importam:
//
//   1. Só as contas que ACABARAM de ser pagas. Rodar a ponte na obra inteira
//      traria de volta tudo que já foi pago antes — e o histórico antigo veio
//      por importação de base, sem id de ponte, então duplicaria em silêncio.
//   2. Só onde o dinheiro passa pela conta do escritório: empreendimento (a
//      obra é dele) e gestão (o dinheiro do cliente transita por lá). Obra
//      marcada como "o cliente paga direto" continua pelo botão: lá só o
//      honorário atravessa, e isso é decisão de quem fecha o mês.
// A baixa e a UNICA rota. Antes havia duas — a baixa, para o que e do
// escritorio, e um botao "mandar" para o resto —, e duas rotas para o mesmo
// dinheiro e exatamente como o mesmo gasto entra duas vezes: uma pela mao,
// outra pelo botao. O botao saiu; o que atravessa, atravessa na hora em que
// o dinheiro sai, sem depender de alguem lembrar.
//
// Nos modos em que so parte do dinheiro passa pela conta do escritorio (a
// obra em que o cliente paga os fornecedores direto, onde so o honorario
// atravessa), quem filtra ja e `destinoNoEscritorio`: o que nao tem destino
// nao vira lancamento. Entao liberar todos os modos aqui nao traz nada que
// nao devesse vir.
function ponteAutomaticaNaBaixa(modo) {
  return true;
}

function lancamentosDaBaixa(obra, cliente, contasPagas, opcoes) {
  const modo = modoDaPonte(obra, cliente);
  const vazio = { modo, lancamentos: [], bloqueados: [], ignorados: [], existentes: [], total: 0 };
  if (!ponteAutomaticaNaBaixa(modo)) return vazio;
  if (!(contasPagas || []).length) return vazio;
  // A ponte recebe SÓ as recém-pagas no lugar da lista inteira da obra; o
  // resto do cálculo — destino, competência, mês fechado, id derivado — é o
  // mesmo de sempre, para preview e automático nunca divergirem.
  const r = lancamentosDaObraParaEscritorio(obra, cliente,
    Object.assign({}, opcoes || {}, { contasPagar: contasPagas, entradas: [] }));
  return Object.assign({}, r, { modo });
}

// ── A transação é UMA, vista de dois lados ──────────────────────
// O lançamento do escritório nasce da conta da obra e aponta para ela em
// `origem`: a conta (tipo "conta"), o pedido inteiro (tipo "pedido", com a
// chave pedido|conta|data — a nota vira uma linha só no extrato) ou o
// número do papel (tipo "doc", o que veio da planilha antiga). Saber quem
// está ligado a quem é o que permite excluir de um lado e o outro ir junto.
function ligaContaAoLancamento(l, obraId, conta) {
  const o = (l && l.origem) || {};
  const c = conta || {};
  if (!o.obraId || o.obraId !== obraId || !c.id) return false;
  if (o.tipo === "conta") return o.refId === refDaParcela(c);
  if (o.tipo === "pedido") {
    // Vários pedidos pagos de uma vez viram uma linha só, com a chave
    // "pg:<conjunto>|conta|data" (ver fontesDasContasPagas). A chave não é
    // o pedido: comparar com `pedidoId` nunca ligava, e desfazer, excluir ou
    // fechar o mês deixava essa linha solta no extrato.
    const [ped, contaId, data] = String(o.refId || "").split("|");
    if (ped.indexOf("pg:") === 0) {
      return !!c.pagamentoConjunto && ped === "pg:" + c.pagamentoConjunto
        && (!contaId || (c.contaId || "") === contaId)
        && (!data || String(c.pagoEm || c.vencimento || "").slice(0, 10) === data);
    }
    return !!c.pedidoId && ped === c.pedidoId;
  }
  if (o.tipo === "doc") return !!c.doc && String(o.refId || "") === String(c.doc);
  return false;
}

function lancamentosLigadosAsContas(lancamentos, obraId, contas) {
  const cs = (contas || []).filter(Boolean);
  if (!cs.length) return [];
  return (lancamentos || []).filter((l) => l && cs.some((c) => ligaContaAoLancamento(l, obraId, c)));
}

// O caminho de volta: as contas da obra que um lançamento representa. O
// pedido leva os itens da mesma nota, conta contábil e data — exatamente o
// recorte que virou aquela linha no extrato.
function contasLigadasAoLancamento(obra, l) {
  const o = (l && l.origem) || {};
  const ob = obra || {};
  if (!o.obraId || o.obraId !== ob.id) return [];
  const contas = (ob.contasPagar || []).filter(Boolean);
  if (o.tipo === "conta") return contas.filter((c) => refDaParcela(c) === o.refId);
  if (o.tipo === "doc") return contas.filter((c) => c.doc && String(c.doc) === String(o.refId));
  if (o.tipo === "pedido") {
    const [ped, contaId, data] = String(o.refId || "").split("|");
    // pagamento conjunto: a chave é a marca do pagamento, não um pedido
    const conjunto = ped.indexOf("pg:") === 0 ? ped.slice(3) : "";
    return contas.filter((c) => (conjunto ? c.pagamentoConjunto === conjunto : c.pedidoId === ped)
      && (!contaId || (c.contaId || "") === contaId)
      && (!data || String(c.pagoEm || c.vencimento || "").slice(0, 10) === data));
  }
  return [];
}

// Conta que saiu da obra (ou deixou de ser paga) leva o lançamento dela
// junto. Relançar um pedido pago apaga as contas antigas e cria outras, com
// ids novos — e o lançamento velho ficava órfão no extrato, somando duas
// vezes o mesmo dinheiro no Investido do empreendimento. Quem some da obra
// some do extrato. Vale para o pedido agrupado (uma linha por nota) e para
// o lançamento antigo ligado pelo número do papel — antes só a conta solta
// saía, e a nota apagada continuava no extrato.
//
// Se só PARTE da nota saiu, a linha da nota sai inteira e `reenviar` diz
// quais contas pagas ficaram dela: quem chama manda essas de novo pela
// ponte, com o valor certo.
function semLancamentosDasContas(lancamentos, obraId, contasRemovidas, contasDepois) {
  const fora = {};
  for (const c of contasRemovidas || []) {
    if (c && c.id) fora[idDaPonte(obraId, "conta", c.id)] = true;
  }
  const ligados = lancamentosLigadosAsContas(lancamentos, obraId, contasRemovidas);
  for (const l of ligados) fora[l.id] = true;
  if (!Object.keys(fora).length) return { lancamentos: lancamentos || [], removidos: 0, reenviar: [] };
  const ficam = (lancamentos || []).filter((l) => !(l && fora[l.id]));
  const saiu = (lancamentos || []).filter((l) => l && fora[l.id]);
  const idsFora = new Set((contasRemovidas || []).map((c) => c && c.id));
  const reenviar = (contasDepois || []).filter((c) => c && c.pago && !idsFora.has(c.id)
    && saiu.some((l) => ligaContaAoLancamento(l, obraId, c)));
  return { lancamentos: ficam, removidos: (lancamentos || []).length - ficam.length, reenviar };
}

function motivoDeIgnorar(contaId0, modo, opcoes) {
  const grupo = ponteGrupoDaConta(contaId0, opcoes);
  const contaId = typeof contaRaizDaObra === "function" ? contaRaizDaObra(contaId0) : contaId0;
  if (!contaId || !grupo) return "conta da obra sem correspondência no escritório";
  if (modo === "clientePaga") return "o cliente paga direto: este dinheiro não passa pelo escritório";
  if (modo === "empreendimento") {
    if (contaId === "taxa_admin_obra") return "gerenciamento da obra própria não é receita";
    if (contaId === "liberacao_financ") return "financiamento é dívida, e não há conta para isso ainda";
    if (contaId === "cartao_credito") return "cartão de crédito não passa pelo escritório";
    return "não atravessa no empreendimento";
  }
  if (contaId === "cartao_credito") return "cartão de crédito não passa pelo escritório";
  if (contaId === "venda_imovel" || grupo === "terreno") return "é do empreendimento, não da gestão";
  return "não atravessa na gestão de obras";
}

// ── Leitura de uma colagem da planilha ──────────────────────────
// O jeito mais curto de trazer seis anos de histórico é copiar as linhas no
// Excel e colar aqui: o navegador recebe as colunas separadas por TAB. Cada
// linha vira um lançamento; o que não for reconhecido volta com o motivo,
// sem gravar nada.
const EF_COLUNAS = {
  cliente: ["nome cliente", "cliente"],
  unidade: ["unidade negocio", "unidade de negocio", "unidade"],
  projeto: ["projeto / obra", "projeto/obra", "projeto", "obra"],
  fornecedor: ["fornecedor"],
  descricao: ["descricao lancamento", "descricao", "historico"],
  conta: ["conta contabil", "conta"],
  documento: ["nota / comprovante", "nota/comprovante", "nota", "documento"],
  // "Emitir nota fiscal" saiu das bases (out/2026): a coluna da planilha
  // antiga é reconhecida só para não ser confundida com a da nota — e fica de fora.
  emitirNota: ["emitir nota fiscal", "emitir nf"],
  valor: ["valor total nota", "valor"],
  competencia: ["periodo contabil", "competencia", "periodo"],
  lancadoEm: ["data do lancamento", "data"],
  contaBanco: ["cc escritorio", "conta do escritorio", "cc"],
};

// "1.234,56", "1234.56", "R$ 1.234,56" → 1234.56. Devolve null quando não é
// número: linha sem valor não vira lançamento.
function efNumero(txt) {
  const t = String(txt == null ? "" : txt).replace(/r\$/i, "").replace(/\s/g, "").trim();
  if (!t) return null;
  // sem vírgula, "1.500" e "2.350.000" são milhar (pt-BR), não decimal
  const limpo = t.indexOf(",") >= 0 ? t.replace(/\./g, "").replace(",", ".")
    : /^-?[1-9]\d{0,2}(\.\d{3})+$/.test(t) ? t.replace(/\./g, "") : t;
  const n = Number(limpo);
  return Number.isFinite(n) ? n : null;
}

// Aceita 25/09/2026, 2026-09-25 e 09/2026 — e devolve sempre o mês.
function efCompetencia(txt) {
  const t = String(txt == null ? "" : txt).trim();
  let m = /^(\d{4})-(\d{2})(-\d{2})?/.exec(t);
  if (m) return `${m[1]}-${m[2]}`;
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(t);
  if (m) return `${m[3]}-${String(m[2]).padStart(2, "0")}`;
  m = /^(\d{1,2})\/(\d{4})$/.exec(t);
  if (m) return `${m[2]}-${String(m[1]).padStart(2, "0")}`;
  return "";
}

const EF_MESES_ABREV = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
function efData(txt) {
  const t = String(txt == null ? "" : txt).trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  // dia/mês/ano com qualquer separador: cada banco escolhe o seu.
  m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/.exec(t);
  if (m) return `${m[3]}-${String(m[2]).padStart(2, "0")}-${String(m[1]).padStart(2, "0")}`;
  // Ano com dois dígitos (25/09/26): a detecção de colunas aceita (efEhData)
  // e o movimento ficava com a data crua — fora de qualquer mês, sumia sem
  // aviso. Extrato bancário é deste século: aa → 20aa.
  m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2})(?!\d)/.exec(t);
  if (m) return `20${m[3]}-${String(m[2]).padStart(2, "0")}-${String(m[1]).padStart(2, "0")}`;
  // mês por extenso: "01 set 2026", "01/SET/2026", "1 de setembro de 2026"
  m = /^(\d{1,2})(?:\s+de\s+|[\s\/.-]+)([a-zç]{3,})\.?(?:\s+de\s+|[\s\/.-]+)(\d{4})$/i.exec(t);
  if (m) {
    const mes = EF_MESES_ABREV.indexOf(efSemAcento(m[2]).slice(0, 3)) + 1;
    if (mes > 0) return `${m[3]}-${String(mes).padStart(2, "0")}-${String(m[1]).padStart(2, "0")}`;
  }
  // AAAAMMDD colado (a Caixa exporta assim: "20260901")
  m = /^(19|20)(\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])$/.exec(t);
  if (m) return `${m[1]}${m[2]}-${m[3]}-${m[4]}`;
  return "";
}

// "Sim" passou pela conta do escritório; "Não" não passou. O resto do que
// a planilha tem nesse campo ("Reemb", "ok", "Não consta no extrato") não é
// resposta a essa pergunta — fica como observação e o campo vem vazio.
function efContaBanco(txt) {
  const t = efSemAcento(txt);
  if (t === "sim" || t === "s") return "sim";
  if (t === "nao" || t === "n") return "nao";
  return "";
}

function interpretarColagemEscritorio(texto, opcoes) {
  const o = opcoes || {};
  const linhas = String(texto == null ? "" : texto).split(/\r?\n/).filter((l) => l.trim() !== "");
  if (!linhas.length) return { itens: [], cabecalho: null, resumo: { total: 0, prontos: 0, comErro: 0 } };

  const parte = (l) => l.split("\t").map((c) => c.trim());
  const primeira = parte(linhas[0]);
  // Cabeçalho é a linha cujas colunas casam com os nomes conhecidos.
  const mapa = {};
  let temCabecalho = false;
  primeira.forEach((titulo, i) => {
    const t = efSemAcento(titulo);
    for (const campo in EF_COLUNAS) {
      if (EF_COLUNAS[campo].includes(t)) { mapa[campo] = i; temCabecalho = true; }
    }
  });
  const corpo = temCabecalho ? linhas.slice(1) : linhas;
  const pos = temCabecalho ? mapa : o.colunas || {};

  const itens = corpo.map((linha, n) => {
    const c = parte(linha);
    const pega = (campo) => (pos[campo] == null ? "" : (c[pos[campo]] || ""));
    const contaOriginal = pega("conta");
    const contaId = contaPeloApelido(contaOriginal);
    const unidadeOriginal = pega("unidade");
    const item = {
      linha: n + 1,
      contaId,
      contaOriginal,
      unidadeId: unidadePeloApelido(unidadeOriginal),
      unidadeOriginal,
      cliente: pega("cliente"),
      projeto: pega("projeto"),
      fornecedor: pega("fornecedor"),
      descricao: pega("descricao"),
      documento: pega("documento"),
      valor: efNumero(pega("valor")),
      competencia: efCompetencia(pega("competencia")),
      lancadoEm: efData(pega("lancadoEm")),
      contaBanco: efContaBanco(pega("contaBanco")),
      observacao: efContaBanco(pega("contaBanco")) ? "" : String(pega("contaBanco") || "").trim(),
      erros: [],
    };
    if (item.valor == null) item.erros.push("sem valor");
    if (!item.competencia) item.erros.push("sem competência");
    if (!contaId) item.erros.push(contaOriginal ? `conta “${contaOriginal}” não existe no plano` : "sem conta");
    return item;
  });

  return {
    itens,
    cabecalho: temCabecalho ? mapa : null,
    resumo: {
      total: itens.length,
      prontos: itens.filter((i) => !i.erros.length).length,
      comErro: itens.filter((i) => i.erros.length).length,
    },
  };
}

// O item lido vira lançamento gravável. O histórico entra como está: as
// regras novas valem do corte em diante, e reescrever o passado mudaria um
// saldo já conferido contra o banco.
function lancamentoDaColagem(item, novoId) {
  const i = item || {};
  return {
    id: novoId || (typeof uid === "function" ? uid() : String(Math.random()).slice(2)),
    tipo: "escritorio",
    contaId: i.contaId || null,
    unidadeId: i.unidadeId || null,
    valor: Number(i.valor) || 0,
    competencia: i.competencia || "",
    lancadoEm: i.lancadoEm || "",
    cliente: i.cliente || "",
    projeto: i.projeto || "",
    fornecedor: i.fornecedor || "",
    descricao: i.descricao || "",
    documento: i.documento || "",
    contaBanco: i.contaBanco || "",
    observacao: i.observacao || "",
    importado: true,
    contaOriginal: i.contaOriginal || "",
    unidadeOriginal: i.unidadeOriginal || "",
  };
}

// Só os lançamentos do escritório — a tabela `lancamentos` também guarda as
// notas de material de obra, que são outra coisa.
function lancamentosDoEscritorio(data) {
  return ((data && data.lancamentos) || []).filter((l) => l && l.tipo === "escritorio");
}


// ── Ler planilha solta (.xlsx/.xlsm) e CSV ──────────────────────
// ── Leitura de planilha (.xlsx/.xlsm) sem dependência ───────────
// O arquivo é um ZIP de XMLs. O navegador já sabe descompactar
// (DecompressionStream), então o que falta é achar as peças dentro do zip e
// ler o XML da aba. Node 18+ também tem, então o teste roda igual.

function efLerU16(b, i) { return b[i] | (b[i + 1] << 8); }
function efLerU32(b, i) { return (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0; }

// Índice do ZIP: percorre o diretório central e guarda onde cada arquivo
// começa. Não lê conteúdo — isso é sob demanda, um arquivo por vez.
function efIndiceZip(buffer) {
  const b = new Uint8Array(buffer);
  let fim = -1;
  for (let i = b.length - 22; i >= 0 && i >= b.length - 66000; i--) {
    if (efLerU32(b, i) === 0x06054b50) { fim = i; break; }
  }
  if (fim < 0) throw new Error("Arquivo não parece uma planilha (.xlsx ou .xlsm).");
  const total = efLerU16(b, fim + 10);
  let p = efLerU32(b, fim + 16);
  const itens = {};
  const texto = new TextDecoder("utf-8");
  for (let n = 0; n < total; n++) {
    if (efLerU32(b, p) !== 0x02014b50) break;
    const metodo = efLerU16(b, p + 10);
    const comprimido = efLerU32(b, p + 20);
    const tamNome = efLerU16(b, p + 28);
    const tamExtra = efLerU16(b, p + 30);
    const tamComent = efLerU16(b, p + 32);
    const local = efLerU32(b, p + 42);
    const nome = texto.decode(b.subarray(p + 46, p + 46 + tamNome));
    itens[nome] = { metodo, comprimido, local };
    p += 46 + tamNome + tamExtra + tamComent;
  }
  return { bytes: b, itens };
}

async function efInflar(pedaco, metodo) {
  if (metodo === 0) return pedaco;
  if (typeof DecompressionStream === "undefined") throw new Error("Este navegador não consegue abrir planilhas; cole os dados ou salve como CSV.");
  const fluxo = new Blob([pedaco]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  const buf = await new Response(fluxo).arrayBuffer();
  return new Uint8Array(buf);
}

async function efArquivoDoZip(zip, nome) {
  const item = zip.itens[nome];
  if (!item) return null;
  const b = zip.bytes;
  const p = item.local;
  if (efLerU32(b, p) !== 0x04034b50) throw new Error("Planilha corrompida.");
  const inicio = p + 30 + efLerU16(b, p + 26) + efLerU16(b, p + 28);
  const cru = b.subarray(inicio, inicio + item.comprimido);
  const aberto = await efInflar(cru, item.metodo);
  return new TextDecoder("utf-8").decode(aberto);
}

// ── XML ─────────────────────────────────────────────────────────
function efTextoXml(t) {
  return String(t == null ? "" : t)
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, "&");
}

function efTextosCompartilhados(xml) {
  if (!xml) return [];
  const fora = [];
  const re = /<si\b[^>]*>([\s\S]*?)<\/si>|<si\b[^>]*\/>/g;
  let m;
  while ((m = re.exec(xml))) {
    const dentro = m[1] || "";
    let texto = "";
    const reT = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
    let t;
    while ((t = reT.exec(dentro))) texto += efTextoXml(t[1]);
    fora.push(texto);
  }
  return fora;
}

// Quais estilos são data: os formatos embutidos do Excel mais os
// personalizados cujo código tem dia/mês/ano fora das aspas.
const EF_FMT_DATA = new Set([14,15,16,17,18,19,20,21,22,27,28,29,30,31,32,33,34,35,36,45,46,47,50,51,52,53,54,55,56,57,58]);
function efEstilosDeData(xml) {
  const datas = new Set();
  if (!xml) return datas;
  const personalizados = {};
  const reN = /<numFmt\b[^>]*numFmtId="(\d+)"[^>]*formatCode="([^"]*)"/g;
  let m;
  while ((m = reN.exec(xml))) personalizados[m[1]] = efTextoXml(m[2]);
  const bloco = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(xml);
  if (!bloco) return datas;
  const reX = /<xf\b[^>]*?numFmtId="(\d+)"[^>]*?(?:\/>|>)/g;
  let i = 0, x;
  while ((x = reX.exec(bloco[1]))) {
    const id = Number(x[1]);
    let ehData = EF_FMT_DATA.has(id);
    if (!ehData && personalizados[x[1]]) {
      const limpo = personalizados[x[1]].replace(/\[[^\]]*\]/g, "").replace(/"[^"]*"/g, "").replace(/\\./g, "");
      ehData = /[ymd]/i.test(limpo) && !/^[^ymd]*$/i.test(limpo);
    }
    if (ehData) datas.add(i);
    i++;
  }
  return datas;
}

// Serial do Excel → "dd/mm/aaaa" (a base é 30/12/1899).
function efDataDoSerial(n) {
  const ms = Math.round((Number(n) - 25569) * 86400000);
  const d = new Date(ms);
  if (!Number.isFinite(d.getTime())) return String(n);
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${d.getUTCFullYear()}`;
}

function efColunaDaRef(ref) {
  let n = 0;
  for (let i = 0; i < ref.length; i++) {
    const c = ref.charCodeAt(i);
    if (c < 65 || c > 90) break;
    n = n * 26 + (c - 64);
  }
  return n - 1;
}

// Uma aba vira matriz de texto. Célula vazia vira "". Linha sem nada some.
function efLinhasDaAba(xml, textos, estilosData) {
  const linhas = [];
  const reLinha = /<row\b[^>]*>([\s\S]*?)<\/row>|<row\b[^>]*\/>/g;
  let mr;
  while ((mr = reLinha.exec(xml))) {
    const corpo = mr[1] || "";
    if (!corpo) continue;
    const celulas = [];
    let largura = 0;
    const reCel = /<c\b([^>]*)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let mc;
    while ((mc = reCel.exec(corpo))) {
      const attrs = mc[1] || "";
      const dentro = mc[2] || "";
      const ref = /r="([A-Z]+)\d+"/.exec(attrs);
      const col = ref ? efColunaDaRef(ref[1]) : celulas.length;
      const tipo = (/t="([^"]+)"/.exec(attrs) || [])[1] || "n";
      const estilo = Number((/s="(\d+)"/.exec(attrs) || [])[1] || -1);
      let valor = "";
      if (tipo === "inlineStr") {
        const reT = /<t\b[^>]*>([\s\S]*?)<\/t>/g; let t;
        while ((t = reT.exec(dentro))) valor += efTextoXml(t[1]);
      } else {
        const v = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(dentro);
        const cru = v ? efTextoXml(v[1]) : "";
        if (tipo === "s") valor = textos[Number(cru)] || "";
        else if (tipo === "b") valor = cru === "1" ? "VERDADEIRO" : "FALSO";
        else if (tipo === "e") valor = "";
        else if (cru === "") valor = "";
        else if (estilosData.has(estilo) && Number(cru) > 0) valor = efDataDoSerial(cru);
        else valor = cru;
      }
      celulas[col] = valor;
      if (col + 1 > largura) largura = col + 1;
    }
    if (!largura) continue;
    const linha = [];
    for (let i = 0; i < largura; i++) linha.push(String(celulas[i] == null ? "" : celulas[i]).replace(/[\t\r\n]+/g, " ").trim());
    if (linha.every((c) => c === "")) continue;
    linhas.push(linha);
  }
  return linhas;
}

// Abre a planilha e devolve as abas com suas linhas.
async function efAbasDaPlanilha(buffer) {
  const zip = efIndiceZip(buffer);
  const textos = efTextosCompartilhados(await efArquivoDoZip(zip, "xl/sharedStrings.xml"));
  const estilosData = efEstilosDeData(await efArquivoDoZip(zip, "xl/styles.xml"));
  const livro = (await efArquivoDoZip(zip, "xl/workbook.xml")) || "";
  const rels = (await efArquivoDoZip(zip, "xl/_rels/workbook.xml.rels")) || "";
  const alvo = {};
  const reR = /<Relationship\b[^>]*Id="([^"]+)"[^>]*Target="([^"]+)"/g;
  let mr;
  while ((mr = reR.exec(rels))) alvo[mr[1]] = efTextoXml(mr[2]).replace(/^\/?xl\//, "").replace(/^\//, "");
  const abas = [];
  const reS = /<sheet\b[^>]*\/>/g;
  let ms;
  while ((ms = reS.exec(livro))) {
    const tag = ms[0];
    const nome = efTextoXml((/name="([^"]*)"/.exec(tag) || [])[1] || "");
    const rid = (/r:id="([^"]+)"/.exec(tag) || [])[1];
    const caminho = "xl/" + (alvo[rid] || `worksheets/sheet${abas.length + 1}.xml`);
    const xml = await efArquivoDoZip(zip, caminho);
    abas.push({ nome, linhas: xml ? efLinhasDaAba(xml, textos, estilosData) : [] });
  }
  return abas;
}


// CSV/TSV também servem: se o separador não for tabulação, converte —
// respeitando aspas, que é onde vírgula dentro de descrição costuma morar.
// O separador é o que aparece em mais linhas (e, empatado, mais vezes) nas
// primeiras linhas do arquivo. Pela 1ª linha só, o título que o banco põe
// em cima ("Extrato Conta Corrente") não tinha separador nenhum e o arquivo
// inteiro virava uma coluna só. Empate: tab, depois ";", depois "," — a
// vírgula do centavo não ganha do ";" que separa as colunas.
function efSeparadorDoTexto(texto) {
  const linhas = String(texto || "").split(/\r?\n/).filter((l) => l.trim() !== "").slice(0, 10)
    .map((l) => l.replace(/"[^"]*"/g, ""));
  let melhor = "\t", nota = [0, 0];
  for (const sep of ["\t", ";", ","]) {
    let comEle = 0, vezes = 0;
    for (const l of linhas) { const n = l.split(sep).length - 1; if (n) { comEle++; vezes += n; } }
    if (comEle > nota[0] || (comEle === nota[0] && vezes > nota[1])) { melhor = sep; nota = [comEle, vezes]; }
  }
  return melhor;
}

function efCsvParaTsv(texto, separador) {
  const sep = separador || efSeparadorDoTexto(texto);
  if (sep === "\t") return String(texto || "");
  const linhas = [];
  let campo = "", linha = [], aspas = false;
  const t = String(texto || "");
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (aspas) {
      if (c === '"') { if (t[i + 1] === '"') { campo += '"'; i++; } else aspas = false; }
      else campo += c;
      continue;
    }
    if (c === '"') { aspas = true; continue; }
    if (c === sep) { linha.push(campo); campo = ""; continue; }
    if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      linha.push(campo); linhas.push(linha); linha = []; campo = "";
      continue;
    }
    campo += c;
  }
  if (campo !== "" || linha.length) { linha.push(campo); linhas.push(linha); }
  return linhas.map((l) => l.map((c) => String(c).replace(/[\t\r\n]+/g, " ").trim()).join("\t")).join("\n");
}

// Qual aba tem os lançamentos: a primeira cuja primeira linha traz conta,
// valor e competência. Assim o arquivo pode ter P&L, resumo, o que for.
function efAbaDeLancamentos(abas) {
  const lista = abas || [];
  const pontos = (aba) => {
    const cab = (aba.linhas && aba.linhas[0]) || [];
    let achou = 0;
    for (const campo of ["conta", "valor", "competencia"]) {
      const nomes = EF_COLUNAS[campo] || [];
      if (cab.some((c) => nomes.includes(efSemAcento(c)))) achou++;
    }
    return achou;
  };
  let melhor = null, melhorPonto = 0;
  for (const aba of lista) {
    const p = pontos(aba);
    if (p > melhorPonto) { melhor = aba; melhorPonto = p; }
  }
  if (melhor && melhorPonto >= 2) return melhor;
  return lista.find((a) => (a.linhas || []).length > 1) || lista[0] || null;
}

// Arquivo solto (planilha, CSV ou texto) → as linhas em formato de colagem.
// Devolve também o nome da aba, para a tela dizer de onde leu.
async function efTextoDoArquivo(arquivo) {
  const nome = String((arquivo && arquivo.name) || "").toLowerCase();
  const ehPlanilha = /\.(xlsx|xlsm|xltx|xltm)$/.test(nome);
  if (ehPlanilha) {
    const abas = await efAbasDaPlanilha(await arquivo.arrayBuffer());
    const aba = efAbaDeLancamentos(abas);
    if (!aba || !aba.linhas.length) throw new Error("Não achei linhas nessa planilha.");
    return { texto: aba.linhas.map((l) => l.join("\t")).join("\n"), aba: aba.nome, abas: abas.map((a) => a.nome) };
  }
  if (/\.(xls|numbers|ods)$/.test(nome)) {
    throw new Error("Esse formato não abre aqui. Salve como .xlsx ou .csv e traga de novo.");
  }
  const texto = await arquivo.text();
  return { texto: efCsvParaTsv(texto), aba: "", abas: [] };
}


// ── Resumo do mês, para a tela de entrada ───────────────────────
// Não recalcula nada: lê as linhas que o extrato já produziu e separa o
// mês de referência do anterior, para a tela mostrar o número e a variação.
// `hoje` entra por parâmetro para o teste não depender do calendário.
function resumoEscritorio(linhas, opcoes) {
  const o = opcoes || {};
  const lista = (linhas || []).filter((l) => l && /^\d{4}-\d{2}$/.test(String(l.mes)));
  if (!lista.length) return null;
  const agora = o.hoje instanceof Date ? o.hoje : new Date();
  const mesDeHoje = o.mes || `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, "0")}`;
  // Mês de referência: o mês corrente quando ele já existe no extrato;
  // senão o último mês que o extrato alcança até hoje; senão o primeiro.
  const ateHoje = lista.filter((l) => String(l.mes) <= mesDeHoje);
  const atual = lista.find((l) => l.mes === mesDeHoje) || ateHoje[ateHoje.length - 1] || lista[0];
  const i = lista.indexOf(atual);
  const anterior = i > 0 ? lista[i - 1] : null;
  const ultimo = lista[lista.length - 1];

  const campos = (l) => ({
    receitas: (l.grupos && l.grupos.receitas) || 0,
    despesas: (l.grupos && l.grupos.despesas) || 0,
    resultado: l.saldoEscritorio || 0,
    retiradas: l.retiradas || 0,
    saldo: l.saldoExtrato || 0,
  });
  const a = campos(atual);
  const b = anterior ? campos(anterior) : null;
  const variacao = (chave) => {
    if (!b) return null;
    const antes = b[chave], agoraV = a[chave];
    if (!antes) return null;
    return (agoraV - antes) / Math.abs(antes);
  };

  return {
    mes: atual.mes,
    mesAnterior: anterior ? anterior.mes : "",
    ...a,
    anterior: b,
    variacao: { receitas: variacao("receitas"), despesas: variacao("despesas"), resultado: variacao("resultado") },
    // Lançamentos com competência à frente do mês de referência já entram
    // no saldo dos meses seguintes: a tela avisa em vez de esconder.
    futuro: ultimo.mes > atual.mes ? { ate: ultimo.mes, saldo: ultimo.saldoExtrato || 0 } : null,
  };
}

// "2026-09" → "setembro de 2026"; com abreviado, "set/26".
const EF_MESES = ["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
function efMesPorExtenso(mes, curto) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(mes || ""));
  if (!m) return String(mes || "");
  const nome = EF_MESES[Number(m[2]) - 1] || "";
  if (curto) return `${nome.slice(0, 3)}/${m[1].slice(2)}`;
  return `${nome} de ${m[1]}`;
}

// "2026-10" → "Outubro 2026". É assim que o mês aparece para quem lê:
// fatura, competência, prévia de parcelas. O "2026-10" fica para o banco
// de dados e para os filtros.
function mesAnoPorExtenso(comp) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(comp || "").trim());
  if (!m) return String(comp || "");
  const nome = EF_MESES[Number(m[2]) - 1] || "";
  return nome.charAt(0).toUpperCase() + nome.slice(1) + " " + m[1];
}

// "2026-09-04" → "04/09/2026", sem passar por Date (fuso não mexe no dia).
function efDiaBR(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso || "");
}


// ── Filtro do painel ────────────────────────────────────────────
// Ano, mês e unidade de negócio. Vazio em qualquer um significa "tudo".
function filtrarLancamentosEscritorio(lancamentos, filtro) {
  const f = filtro || {};
  return (lancamentos || []).filter((l) => {
    if (!l || !/^\d{4}-\d{2}$/.test(String(l.competencia))) return false;
    const [ano, mes] = String(l.competencia).split("-");
    if (f.ano && ano !== String(f.ano)) return false;
    if (f.mes && mes !== String(f.mes).padStart(2, "0")) return false;
    if (f.unidadeId && l.unidadeId !== f.unidadeId) return false;
    return true;
  });
}

// O que o período filtrado somou, por grupo e por conta. O saldo bancário
// não entra aqui: ele é do extrato inteiro, não de um recorte.
function resumoDoPeriodoEscritorio(lancamentos) {
  const grupos = {}, contas = {};
  for (const l of lancamentosParaResultado(lancamentos)) {
    const conta = contaEscritorio(l && l.contaId);
    if (!conta) continue;
    const v = Number(l.valor) || 0;
    grupos[conta.grupo] = (grupos[conta.grupo] || 0) + v;
    contas[conta.id] = (contas[conta.id] || 0) + v;
  }
  const g = (id) => efCentavos(grupos[id] || 0);
  const receitas = g("receitas"), despesas = g("despesas");
  const linhas = Object.keys(contas).map((id) => {
    const c = contaEscritorio(id);
    return { contaId: id, nome: c.nome, grupo: c.grupo, sinal: (grupoEscritorio(c.grupo) || {}).sinal || 1, valor: efCentavos(contas[id]) };
  }).sort((a, b) => b.valor - a.valor);
  return {
    receitas, despesas,
    resultado: efCentavos(receitas - despesas),
    retiradas: efCentavos(g("socios") - g("socios_entradas")),
    entradasGestao: g("gestao_entradas"),
    saidasGestao: g("gestao_saidas"),
    saldoGestao: efCentavos(g("gestao_entradas") - g("gestao_saidas")),
    investimentoEmpreendimento: g("emp_saidas"),
    vendasEmpreendimento: g("emp_entradas"),
    contas: linhas,
    quantidade: (lancamentos || []).length,
  };
}

// ── Fechamento do mês ───────────────────────────────────────────
// Fechar é dizer "conferi este mês contra o extrato do banco e bate".
// Depois disso o mês não recebe mais lançamento — nem por engano, nem por
// importação. O registro guarda o saldo do banco para poder reconferir.
function fechamentosDoEscritorio(data) {
  const f = (((data || {}).escritorio || {}).financeiro || {}).fechamentos;
  return (f && typeof f === "object") ? f : {};
}

// ── Saldo da aplicação (investimento) ──────────────────────────
// O dinheiro aplicado (RDC) não passa pelo extrato da conta: as aplicações
// e os resgates ficam fora da conta. O saldo dele é informado à mão, mês a
// mês, e mora no mesmo registro do fechamento — sem precisar fechar o mês.
// Não mexe no saldo da conta nem no resultado: é para ver o total.
function saldoAplicacaoDoMes(fechamentos, mes) {
  const r = (fechamentos || {})[String(mes)];
  const v = r && r.saldoAplicacao;
  return v == null || v === "" || !Number.isFinite(Number(v)) ? null : efCentavos(Number(v));
}
// O pé do extrato, mês a mês. O saldo calculado pelos lançamentos conta o
// dinheiro aplicado (aplicar e resgatar não são lançamentos — como na
// planilha), então:
//   conta corrente = calculado − aplicação informada no Fechamento;
//   provisões e reservas = o acumulado do bloco (dinheiro de terceiros
//     guardado: a engenharia a repassar, a documentação dos compradores);
//   disponível = conta corrente + aplicação − provisões e reservas.
// Sem a aplicação informada no mês, a conta corrente é o próprio calculado.
function saldosDoPeDoExtrato(linhas, fechamentos) {
  const out = {};
  let reservas = 0;
  const porConta = {};     // o acumulado de cada conta do bloco (engenharia, documentação)
  const doBloco = new Set(PLANO_CONTAS_ESCRITORIO.filter((c) => c.grupo === "reservas").map((c) => c.id));
  const lista = (linhas || []).filter((l) => l && /^\d{4}-\d{2}$/.test(String(l.mes))).slice()
    .sort((a, b) => String(a.mes).localeCompare(String(b.mes)));
  for (const l of lista) {
    reservas += Number(l.saldoReservas) || 0;
    for (const k of Object.keys(l.contas || {})) if (doBloco.has(k)) porConta[k] = (porConta[k] || 0) + (Number(l.contas[k]) || 0);
    // o aporte dos investidores está no saldo do empreendimento (é dinheiro no
    // banco), mas é de terceiros: o que entrou menos o que foi devolvido sai
    // do disponível, na provisão da devolução (com os juros reservados)
    const aporte = (Number((l.contas || {}).emp_mutuo) || 0) - (Number((l.contas || {}).emp_mutuo_devolucao) || 0);
    if (aporte) { reservas += aporte; porConta.res_investidores = (porConta.res_investidores || 0) + aporte; }
    const apl = saldoAplicacaoDoMes(fechamentos, l.mes);
    const total = Number(l.saldoExtrato) || 0;
    const contas = {}; for (const k of Object.keys(porConta)) contas[k] = efCentavos(porConta[k]);
    out[l.mes] = { banco: efCentavos(apl == null ? total : total - apl), aplicacao: apl,
      reservas: efCentavos(reservas), reservasPorConta: contas, disponivel: efCentavos(total - reservas) };
  }
  return out;
}
function comSaldoAplicacao(fechamentos, mes, valor) {
  const f = { ...(fechamentos || {}) };
  const reg = { ...(f[String(mes)] || {}) };
  const n = valor == null || valor === "" ? null : Number(valor);
  if (n == null || !Number.isFinite(n)) delete reg.saldoAplicacao;
  else reg.saldoAplicacao = efCentavos(n);
  if (Object.keys(reg).length) f[String(mes)] = reg; else delete f[String(mes)];
  return f;
}

// ── Receita financeira apurada no mês ───────────────────────────
// As idas e vindas da aplicação (RDC) ficam fora da conta, então o dinheiro
// aplicado continua dentro do saldo calculado: ele é "conta + aplicação",
// sem o rendimento. O que o escritório tem de fato (banco + aplicação) menos
// o calculado é o rendimento do mês — a receita financeira. Antes era
// apurada uma vez por ano, em dezembro; de dez/2025 em diante, todo mês.
function receitaFinanceiraDoMes(saldoCalculado, saldoBanco, saldoAplicacao) {
  if (saldoBanco == null || saldoAplicacao == null || saldoBanco === "" || saldoAplicacao === "") return null;
  return efCentavos((Number(saldoBanco) || 0) + (Number(saldoAplicacao) || 0) - (Number(saldoCalculado) || 0));
}
// O lançamento que zera a diferença: Receita Financeira no último dia do
// mês, fora da conta corrente (o rendimento nasce dentro da aplicação, não
// passa pelo extrato), já conferido. Se o mês já tem o seu, ele é ajustado
// em vez de nascer outro.
function lancamentoDoRendimento(mes, valor, existente) {
  const [a, m] = String(mes).split("-").map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const nome = efMesPorExtenso(mes);
  if (existente) return { ...existente, valor: efCentavos((Number(existente.valor) || 0) + (Number(valor) || 0)) };
  // negativo: a aplicação terminou o mês abaixo do que entrou e saiu dela —
  // o IR e o IOF retidos no resgate passaram o rendimento do mês
  return { contaId: "rec_financeira", unidadeId: "escritorio", competencia: mes,
    lancadoEm: `${mes}-${String(ultimo).padStart(2, "0")}`, valor: efCentavos(valor),
    descricao: Number(valor) < 0 ? `Receita de aplicação financeira — ajuste negativo de ${nome} (IR/IOF retidos no resgate)` : `Receita de aplicação financeira — rendimento de ${nome}`, fornecedor: "Aplicação financeira",
    contaBanco: "nao", conferido: true, conferidoPor: "aplicacao", origem: { tipo: "rendimento", mes } };
}
function rendimentoLancadoNoMes(lancamentos, mes) {
  return (lancamentos || []).find((l) => l && l.origem && l.origem.tipo === "rendimento" && l.origem.parte !== "ir-iof" && String(l.competencia) === String(mes)) || null;
}

// ── A aplicação que voltou menor: IR e IOF do resgate ───────────
// No resgate o banco retém o IR (e o IOF, se for antes de 30 dias) sobre o
// rendimento acumulado. Resgatando tudo, esse imposto sai de uma vez e
// costuma passar o rendimento do próprio mês: banco + aplicação fica ABAIXO
// do calculado. Com o resgate de (quase) todo o saldo anterior e uma
// diferença pequena perto dele, a conclusão é imposto — Taxas e impostos,
// no escritório. Sem resgate total, não se conclui: pede para conferir.
function analiseDaAplicacao(saldoAnterior, aplicacoes, resgates, saldoAtual, diferenca) {
  if (diferenca == null || !(Number(diferenca) <= -0.01)) return null;
  const ant = Number(saldoAnterior) || 0, res = Number(resgates) || 0, falta = efCentavos(-Number(diferenca));
  const parte = ant > 0 ? res / ant : 0;
  if (ant > 0 && parte >= 0.95 && falta <= ant * 0.05) {
    return { tipo: "ir_iof", valor: falta, resgatado: efCentavos(res), saldoAnterior: efCentavos(ant),
      parte: Math.min(1, parte),
      texto: `Resgate total da aplicação: saíram ${efDinheiroPuro(res)} de ${efDinheiroPuro(ant)} (${(Math.min(1, parte) * 100).toFixed(1).replace(".", ",")}%). `
        + `No resgate o banco retém o IR e o IOF sobre o rendimento acumulado, e eles passaram o rendimento do mês — a diferença de ${efDinheiroPuro(falta)} é imposto: entra em Taxas e impostos (Escritório).` };
  }
  return { tipo: "confira", valor: falta,
    texto: ant > 0
      ? `A aplicação ficou ${efDinheiroPuro(falta)} abaixo do esperado sem resgate total (resgatado ${efDinheiroPuro(res)} de ${efDinheiroPuro(ant)}). Confira o saldo da aplicação informado neste mês e no anterior antes de lançar.`
      : `A aplicação ficou ${efDinheiroPuro(falta)} abaixo do esperado. Informe o saldo da aplicação do mês anterior para o VICKE analisar.` };
}
// O lançamento do imposto: Taxas e impostos (Escritório), último dia do
// mês, fora da conta corrente (sai dentro da aplicação), já conferido —
// é a mesma régua do rendimento (banco + aplicação). Um por mês: ajusta.
function lancamentoDoIrDaAplicacao(mes, valor, existente) {
  const [a, m] = String(mes).split("-").map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  if (existente) return { ...existente, valor: efCentavos((Number(existente.valor) || 0) + (Number(valor) || 0)) };
  return { contaId: "taxas_impostos", unidadeId: "escritorio", competencia: mes,
    lancadoEm: `${mes}-${String(ultimo).padStart(2, "0")}`, valor: efCentavos(valor),
    descricao: `IR e IOF retidos no resgate da aplicação — ${efMesPorExtenso(mes)}`, fornecedor: "Aplicação financeira",
    contaBanco: "nao", conferido: true, conferidoPor: "aplicacao", origem: { tipo: "rendimento", parte: "ir-iof", mes } };
}
function irDaAplicacaoNoMes(lancamentos, mes) {
  return (lancamentos || []).find((l) => l && l.origem && l.origem.tipo === "rendimento" && l.origem.parte === "ir-iof" && String(l.competencia) === String(mes)) || null;
}

// O saldo do banco informado no mês (gravado ao sair do campo ou no fecho).
function saldoBancoDoMes(fechamentos, mes) {
  const r = (fechamentos || {})[String(mes)];
  const v = r && r.saldoBanco;
  return v == null || v === "" || !Number.isFinite(Number(v)) ? null : efCentavos(Number(v));
}
function comSaldoBanco(fechamentos, mes, valor) {
  const f = { ...(fechamentos || {}) };
  const reg = { ...(f[String(mes)] || {}) };
  const n = valor == null || valor === "" ? null : Number(valor);
  if (n == null || !Number.isFinite(n)) delete reg.saldoBanco;
  else reg.saldoBanco = efCentavos(n);
  if (Object.keys(reg).length) f[String(mes)] = reg; else delete f[String(mes)];
  return f;
}

function mesEstaFechado(mes, fechamentos) {
  const f = (fechamentos || {})[String(mes)];
  return !!(f && f.fechadoEm);
}

function ultimoMesFechado(fechamentos) {
  const meses = Object.keys(fechamentos || {}).filter((m) => mesEstaFechado(m, fechamentos)).sort();
  return meses.length ? meses[meses.length - 1] : "";
}

// Como está a conferência de um mês: quantos lançamentos já foram marcados
// como vistos no extrato do banco, e quanto ainda falta conferir.
// `opcoes.certos`: ids dos lançamentos que o extrato casou sem dúvida — contam
// como conferidos (pelo extrato) mesmo antes de gravados; a gravação vem no
// fechamento do mês.
function conferenciaDoMes(lancamentos, mes, opcoes) {
  const certos = (opcoes && opcoes.certos) || null;
  // A compra no cartão não aparece no banco — quem aparece é a fatura.
  const doMes = (lancamentos || []).filter((l) => l && String(l.competencia) === String(mes)
    && !compraNoCartaoDoEscritorio(l));
  const pelo = (l) => !l.conferido && !!certos && certos.has(l.id);
  const visto = (l) => !!l.conferido || pelo(l);
  const conferidos = doMes.filter(visto);
  const soma = (lista) => efCentavos(lista.reduce((s, l) => s + (Number(l.valor) || 0), 0));
  return {
    total: doMes.length,
    conferidos: conferidos.length,
    pendentes: doMes.length - conferidos.length,
    peloExtrato: doMes.filter(pelo).length,
    valorConferido: soma(conferidos),
    valorPendente: soma(doMes.filter((l) => !visto(l))),
    lancamentos: doMes.map((l) => (pelo(l) ? { ...l, _peloExtrato: true } : l)),
  };
}

// Os lançamentos que o extrato casou com certeza, prontos para gravar como
// conferidos: ligados à linha do banco (extratoId) e com o histórico dela,
// que é o que ensina o próximo casamento.
function conferidosPeloExtrato(resultado, agora) {
  const quando = agora || new Date().toISOString();
  return ((resultado && resultado.casados) || [])
    .filter((c) => casamentoCerto(c) && c.lancamento && !c.lancamento.conferido)
    .map((c) => ({ ...c.lancamento, conferido: true, conferidoEm: quando, conferidoPor: "extrato",
      extratoId: c.lancamento.extratoId || c.extrato.id || "",
      historicoBanco: c.lancamento.historicoBanco || c.extrato.historico || "" }));
}

// Diferença entre o que o extrato do VICKE diz e o que o banco diz.
// Positiva: o banco tem mais do que o sistema — falta lançar entrada.
function diferencaDeFechamento(saldoCalculado, saldoBanco) {
  if (saldoBanco == null || saldoBanco === "") return null;
  return efCentavos((Number(saldoBanco) || 0) - (Number(saldoCalculado) || 0));
}

// ── Contas bancárias do escritório ──────────────────────────────
// A conta de sempre (a "principal", hoje o Sicoob) não precisa de cadastro:
// o histórico inteiro é dela e os lançamentos dela não levam marca. As
// outras (a Cora) moram em financeiro.contasBancarias; o lançamento que
// passa por uma delas leva `contaBancariaId`, e o extrato dela fica em
// financeiro.extratosContas[id], no mesmo formato do principal.
const CONTA_BANCARIA_PRINCIPAL = "principal";
function contasBancariasDoEscritorio(data) {
  const esc = (data || {}).escritorio || {};
  const fin = esc.financeiro || {};
  const extras = (Array.isArray(fin.contasBancarias) ? fin.contasBancarias : [])
    .filter((c) => c && c.id && c.id !== CONTA_BANCARIA_PRINCIPAL && c.ativa !== false);
  const nome = String(fin.nomeContaPrincipal || esc.banco || "").trim() || "Conta principal";
  return [{ id: CONTA_BANCARIA_PRINCIPAL, nome, principal: true }].concat(extras);
}
function contaBancariaDoLancamento(l) {
  return (l && l.contaBancariaId) || CONTA_BANCARIA_PRINCIPAL;
}
function lancamentosDaContaBancaria(lancamentos, contaId) {
  const alvo = contaId || CONTA_BANCARIA_PRINCIPAL;
  return (lancamentos || []).filter((l) => l && contaBancariaDoLancamento(l) === alvo);
}
function extratosDaContaBancaria(fin, contaId) {
  const f = fin || {};
  if (!contaId || contaId === CONTA_BANCARIA_PRINCIPAL) return (f.extratos && typeof f.extratos === "object") ? f.extratos : {};
  const t = (f.extratosContas || {})[contaId];
  return (t && typeof t === "object") ? t : {};
}
function financeiroComExtratos(fin, contaId, novos) {
  const f = fin || {};
  if (!contaId || contaId === CONTA_BANCARIA_PRINCIPAL) return { ...f, extratos: novos };
  return { ...f, extratosContas: { ...(f.extratosContas || {}), [contaId]: novos } };
}
// A linha de outra conta leva o id da conta na frente: duas contas podem ter
// uma linha igual no mesmo dia (o mesmo Pix, saindo de uma e entrando na
// outra) e a ligação do lançamento não pode confundir as duas.
function comIdsDaContaBancaria(movimentos, contaId) {
  if (!contaId || contaId === CONTA_BANCARIA_PRINCIPAL) return movimentos || [];
  const pre = contaId + ":";
  return (movimentos || []).map((m) => (m && m.id && String(m.id).indexOf(pre) !== 0 ? { ...m, id: pre + m.id } : m));
}
// O saldo do banco da conta no fim do mês. A principal guarda no próprio
// registro do mês; as outras, em fechamentos[mes].contas[id].
function saldoBancoDaContaNoMes(fechamentos, mes, contaId) {
  if (!contaId || contaId === CONTA_BANCARIA_PRINCIPAL) return saldoBancoDoMes(fechamentos, mes);
  const r = (((fechamentos || {})[String(mes)] || {}).contas || {})[contaId];
  const v = r && r.saldoBanco;
  return v == null || v === "" || !Number.isFinite(Number(v)) ? null : efCentavos(Number(v));
}
function comSaldoBancoDaConta(fechamentos, mes, contaId, valor) {
  if (!contaId || contaId === CONTA_BANCARIA_PRINCIPAL) return comSaldoBanco(fechamentos, mes, valor);
  const f = { ...(fechamentos || {}) };
  const reg = { ...(f[String(mes)] || {}) };
  const contas = { ...(reg.contas || {}) };
  const n = valor == null || valor === "" ? null : Number(valor);
  if (n == null || !Number.isFinite(n)) delete contas[contaId];
  else contas[contaId] = { ...(contas[contaId] || {}), saldoBanco: efCentavos(n) };
  if (Object.keys(contas).length) reg.contas = contas; else delete reg.contas;
  if (Object.keys(reg).length) f[String(mes)] = reg; else delete f[String(mes)];
  return f;
}
// Banco que não manda linha de saldo (a Cora): o saldo sai do saldo inicial
// da conta mais todos os movimentos guardados até o fim do mês.
function saldoPeloExtratoDaConta(extratos, mes, saldoInicial) {
  const vistos = new Set();
  let soma = Number(saldoInicial) || 0, achou = false;
  for (const v of Object.values(extratos || {})) {
    for (const m of ((v && v.movimentos) || [])) {
      if (!m || vistos.has(m.id) || !efEhMovimento(m.historico)) continue;
      vistos.add(m.id);
      if (mesDoMovimento(m) > String(mes)) continue;
      soma += Number(m.valor) || 0; achou = true;
    }
  }
  return achou ? efCentavos(soma) : null;
}

// ── Transferência entre as contas do escritório ─────────────────
// A linha do banco que é dinheiro indo de uma conta sua para outra vira DUAS
// linhas ligadas (transferenciaId): a saída na conta de onde saiu e a
// entrada na outra. A ponta da linha que está na tela já nasce ligada a ela
// e conferida; a outra espera o extrato da outra conta, onde casa pelo valor.
// Nenhuma das duas entra no resultado, e no saldo total as duas se anulam.
function lancamentosDaTransferencia(movimento, mes, contaDaLinha, contaOutra, opcoes) {
  const o = opcoes || {};
  const m = movimento || {};
  const valor = Math.round(Math.abs(Number(m.valor) || 0) * 100) / 100;
  if (!(valor > 0)) return { erro: "A linha não tem valor." };
  if (!contaOutra || contaOutra === contaDaLinha) return { erro: "Escolha a outra conta." };
  const bloq = bloqueioPorMesFechado(mes, o.fechamentos);
  if (bloq) return { erro: bloq };
  const sai = Number(m.valor) < 0;
  const de = sai ? contaDaLinha : contaOutra;
  const para = sai ? contaOutra : contaDaLinha;
  const nome = (id) => ((o.contas || []).find((c) => c && c.id === id) || {}).nome || id;
  const base = typeof o.novoId === "function" ? o.novoId() : String(Date.now());
  const marcaDaConta = (id) => (id && id !== CONTA_BANCARIA_PRINCIPAL ? { contaBancariaId: id } : {});
  const agora = o.agora || new Date().toISOString();
  const comum = { tipo: "escritorio", unidadeId: "escritorio", competencia: String(mes), lancadoEm: String(m.data || "").slice(0, 10),
    valor, transferenciaId: "transf:" + base, fornecedor: "", contaBanco: "sim", criadoEm: agora };
  const ligada = { extratoId: m.id || "", historicoBanco: m.historico || "", conferido: true, conferidoEm: agora, conferidoPor: "extrato" };
  // as duas pontas com o mesmo nome; a direção vai junto, de → para
  const descricao = `Transferência entre contas · ${nome(de)} → ${nome(para)}`;
  const saida = { ...comum, id: base + "_s", contaId: "transf_saida", ...marcaDaConta(de),
    descricao, ...(de === contaDaLinha ? ligada : {}) };
  const entrada = { ...comum, id: base + "_e", contaId: "transf_entrada", ...marcaDaConta(para),
    descricao, ...(para === contaDaLinha ? ligada : {}) };
  return { lancamentos: [saida, entrada] };
}

// A linha que tem o seu par na OUTRA conta do escritório: mesmo valor, sinal
// contrário, até 3 dias de distância, e um dos dois lados com cara de
// dinheiro próprio ("MESMA TIT.", o nome ou o CNPJ do escritório). É
// transferência entre contas. `lancamento`: o que já está lançado na linha
// do par (o Pix do Sicoob lançado como cartão, por exemplo).
function parDaTransferencia(m, contaDaLinha, contas, fin, lancamentos, titular) {
  const v = Math.round(Math.abs(Number((m || {}).valor) || 0) * 100) / 100;
  if (!(v > 0) || !m.data) return null;
  const dia = (d) => Date.parse(String(d || "").slice(0, 10) + "T12:00:00Z");
  const d0 = dia(m.data);
  if (!Number.isFinite(d0)) return null;
  let melhor = null;
  for (const c of contas || []) {
    if (!c || c.id === (contaDaLinha || CONTA_BANCARIA_PRINCIPAL)) continue;
    const vistos = new Set();
    for (const x of Object.values(extratosDaContaBancaria(fin, c.id))) {
      for (const g of ((x && x.movimentos) || [])) {
        if (!g || vistos.has(g.id) || !efEhMovimento(g.historico)) continue;
        vistos.add(g.id);
        const vg = Math.round(Math.abs(Number(g.valor) || 0) * 100) / 100;
        if (Math.abs(vg - v) > 0.005 || (Number(g.valor) < 0) === (Number(m.valor) < 0)) continue;
        const dist = Math.abs(dia(g.data) - d0) / 86400000;
        if (!(dist <= 3)) continue;
        if (!pareceEntreContas(m.historico, titular) && !pareceEntreContas(g.historico, titular)) continue;
        if (melhor && melhor.dist <= dist) continue;
        const lancamento = lancamentosDaContaBancaria(lancamentos, c.id)
          .find((l) => l && l.extratoId && efMesmaLinhaDoBanco(l.extratoId, g.id)) || null;
        melhor = { conta: c, movimento: g, lancamento, dist };
      }
    }
  }
  return melhor;
}
// A transferência com o par achado: as duas pontas já ligadas às duas linhas.
// Se o par já tinha um lançamento (o Pix lançado como despesa), ele VIRA a
// outra ponta — mesmo id, mesma ligação com o banco — em vez de ficar ao lado.
function lancamentosDaTransferenciaComPar(m, mes, contaDaLinha, par, opcoes) {
  const o = opcoes || {};
  if (!par || !par.conta) return { erro: "Não achei a outra ponta." };
  const mesOutra = mesDoMovimento(par.movimento) || mes;
  const bloq = bloqueioPorMesFechado(mesOutra, o.fechamentos);
  if (bloq) return { erro: bloq };
  if (par.lancamento && (par.lancamento.origem || {}).obraId) {
    return { erro: `No ${par.conta.nome} esta linha está lançada por uma obra (${par.lancamento.descricao || "conta da obra"}): desfaça lá antes.` };
  }
  if (par.lancamento && par.lancamento.transferenciaId) return { erro: "A outra ponta já é uma transferência." };
  const r = lancamentosDaTransferencia(m, mes, contaDaLinha, par.conta.id, o);
  if (r.erro) return r;
  const daLinha = r.lancamentos.find((l) => contaBancariaDoLancamento(l) === (contaDaLinha || CONTA_BANCARIA_PRINCIPAL));
  const outra = r.lancamentos.find((l) => l !== daLinha);
  const agora = o.agora || new Date().toISOString();
  if (par.lancamento) {
    const a = par.lancamento;
    const convertido = { ...a, contaId: outra.contaId, descricao: outra.descricao, transferenciaId: outra.transferenciaId,
      unidadeId: "escritorio", clienteId: "", cliente: "", obraId: "", empreendimentoId: "", projeto: "", contaBanco: "sim",
      conferido: true, conferidoEm: a.conferidoEm || agora };
    return { lancamentos: [daLinha], alterados: [convertido] };
  }
  return { lancamentos: [daLinha, { ...outra, competencia: mesOutra, lancadoEm: String(par.movimento.data || "").slice(0, 10) || outra.lancadoEm,
    extratoId: par.movimento.id || "", historicoBanco: par.movimento.historico || "", conferido: true, conferidoEm: agora, conferidoPor: "extrato" }],
    alterados: [] };
}

// Um lançamento só entra em mês aberto. A regra vale para o formulário e
// para a importação — mês fechado é passado conferido, não se mexe.
function bloqueioPorMesFechado(competencia, fechamentos) {
  if (!competencia || !mesEstaFechado(competencia, fechamentos)) return "";
  return `${efMesPorExtenso(competencia)} já está fechado: não dá para lançar nesse mês.`;
}
// Lançar num mês fechado, com senha: o mês continua fechado para tudo o
// mais — só a gravação deste lançamento enxerga o mês como aberto.
function fechamentosComLiberacao(fechamentos, mes) {
  if (!mes || !fechamentos || !fechamentos[mes]) return fechamentos;
  const copia = { ...fechamentos };
  delete copia[mes];
  return copia;
}
// O mês fechado que trava o formulário (competência, data do pagamento ou
// 1º vencimento), para o botão de liberar saber qual pedir.
function mesFechadoQueTrava(campos, fechamentos) {
  const c = campos || {};
  const meses = [c.competenciaFixa, c.competencia, String(c.lancadoEm || "").slice(0, 7), String(c.primeiroVencimento || "").slice(0, 7)];
  return meses.find((m) => /^\d{4}-\d{2}$/.test(String(m || "")) && mesEstaFechado(m, fechamentos)) || "";
}



// ── Extrato exportado em HTML (Sicoob e afins) ──────────────────
// A página traz várias tabelas: o cabeçalho da conta, LANÇAMENTOS,
// LANÇAMENTOS FUTUROS e o RESUMO. Valem as linhas com data e valor das
// tabelas de lançamento — os FUTUROS ficam de fora, porque ainda não
// passaram pelo banco (entram no extrato do mês em que acontecerem).
// Dentro da célula, a quebra de linha vira " · " e o resto um espaço:
// "PIX EMITIDO OUTRA IF · Pagamento Pix 53.859.112 0001-69 cimento".
// As entidades com nome do Latin-1 (&Ccedil; &Atilde; &ordm;…), na ordem
// dos códigos 160–255. O extrato em HTML do banco escreve assim: sem elas,
// "APLICA&Ccedil;&Atilde;O RDC" não era reconhecida como aplicação e virava
// movimento na fila, e "D&Eacute;B." não casava com o histórico guardado.
const EF_ENTIDADES_LATIN1 = ("nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 "
  + "acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil "
  + "Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc "
  + "Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth "
  + "ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml").split(" ")
  .reduce((t, nome, i) => { t[nome] = String.fromCharCode(160 + i); return t; }, {});
function efTextoDaCelulaHtml(html) {
  const ent = { ...EF_ENTIDADES_LATIN1, amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
    ndash: "–", mdash: "—", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", bull: "•", hellip: "…", euro: "€" };
  return String(html || "")
    .replace(/<br\s*\/?>/gi, "\u0001")
    .replace(/<\/(strong|b|div|p)>/gi, "\u0001")
    .replace(/<[^>]+>/g, "")
    .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, e) => {
      if (e[0] === "#") return String.fromCharCode(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
      // a caixa importa (&Ccedil; é Ç, &ccedil; é ç); &AMP; e afins, sem caixa
      return ent[e] != null ? ent[e] : (ent[e.toLowerCase()] != null ? ent[e.toLowerCase()] : m);
    })
    .split("\u0001").map((p) => p.replace(/\s+/g, " ").trim()).filter(Boolean).join(" · ");
}
function efLinhasDoHtml(html) {
  const h = String(html || "").replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, "");
  const saida = [];
  const re = /<table[\s\S]*?<\/table>/gi;
  let m, fim = 0;
  while ((m = re.exec(h))) {
    // o título que vem antes da tabela (o texto entre a anterior e esta)
    const antes = efTextoDaCelulaHtml(h.slice(fim, m.index)).toUpperCase();
    fim = m.index + m[0].length;
    if (/FUTURO/.test(antes.slice(-80))) continue;
    const linhas = [];
    const reTr = /<tr[\s\S]*?<\/tr>/gi;
    let tr;
    while ((tr = reTr.exec(m[0]))) {
      const celulas = [];
      const reTd = /<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi;
      let td;
      while ((td = reTd.exec(tr[0]))) celulas.push(efTextoDaCelulaHtml(td[1]));
      if (celulas.some((c) => c !== "")) linhas.push(celulas);
    }
    // só tabela de lançamento: tem linha com data E valor em centavos
    // "SALDO BLOQUEADO" é cheque a compensar, não saldo da conta: fica fora
    const comDado = linhas.filter((l) => l.some(efEhData) && l.some((c) => /\d,\d{2}/.test(c) && efValorDeTexto(c) != null)
      && !l.some((c) => /SALDO BLOQUEADO/i.test(c)));
    if (!comDado.length) continue;
    // o cabeçalho entra uma vez só, para o reconhecimento das colunas
    const cab = linhas.find((l) => !l.some(efEhData) && l.length >= 3);
    if (cab && !saida.length) saida.push(cab);
    comDado.forEach((l) => saida.push(l));
  }
  return saida;
}

// ── Extrato em OFX ──────────────────────────────────────────────
// Cada <STMTTRN> é um lançamento: data (DTPOSTED), valor já com sinal
// (TRNAMT), o código do banco (FITID/CHECKNUM) e o histórico (NAME/MEMO). O
// saldo final (LEDGERBAL) vira uma linha "SALDO DO DIA", que é como o
// fechamento lê o saldo do banco. Vale para o OFX antigo (SGML, sem
// fechar as tags) e o novo (XML).
function efLinhasDoOfx(texto) {
  const t = String(texto || "");
  const campo = (bloco, nome) => {
    const r = new RegExp("<" + nome + ">([^<\\r\\n]*)", "i").exec(bloco);
    return r ? r[1].trim() : "";
  };
  const data = (d) => (/^\d{8}/.test(d) ? `${d.slice(6, 8)}/${d.slice(4, 6)}/${d.slice(0, 4)}` : "");
  const valor = (v) => {
    const n = Number(String(v || "").replace(",", "."));
    return v !== "" && Number.isFinite(n) ? (n < 0 ? "-" : "") + Math.abs(n).toFixed(2).replace(".", ",") : "";
  };
  const linhas = [["Data", "Documento", "Histórico", "Valor"]];
  const re = /<STMTTRN>([\s\S]*?)(?=<\/STMTTRN>|<STMTTRN>|<\/BANKTRANLIST>)/gi;
  let m;
  while ((m = re.exec(t))) {
    const b = m[1];
    // O Sicoob põe o TIPO no MEMO ("PIX EMITIDO OUTRA IF", "RESGATE RDC") e
    // o detalhe no NAME. Tipo primeiro: o histórico sai igual ao do HTML
    // (a mesma linha não duplica se um mês vier num formato e depois no
    // outro) e "RESGATE RDC" continua sendo reconhecido como fora da conta.
    const hist = [campo(b, "MEMO"), campo(b, "NAME")].filter(Boolean)
      .filter((x, i, a) => a.indexOf(x) === i).join(" · ");
    const cheque = campo(b, "CHECKNUM");
    const doc = (cheque && cheque !== "0" ? cheque : "") || campo(b, "REFNUM") || campo(b, "FITID");
    linhas.push([data(campo(b, "DTPOSTED")), doc, hist || campo(b, "TRNTYPE"), valor(campo(b, "TRNAMT"))]);
  }
  const saldo = /<LEDGERBAL>([\s\S]*?)(?=<\/LEDGERBAL>|<AVAILBAL>|<\/STMTRS>)/i.exec(t);
  if (saldo && linhas.length > 1) {
    const d = data(campo(saldo[1], "DTASOF"));
    const v = valor(campo(saldo[1], "BALAMT"));
    if (d && v) linhas.push([d, "", "SALDO DO DIA", v]);
  }
  return linhas.length > 1 ? linhas : [];
}

// ── Extrato em arquivo de posição fixa (CNAB) ───────────────────
// O "arquivo de conciliação" que os bancos entregam para sistemas: CNAB 240
// da FEBRABAN (segmento E — Itaú, Caixa, Santander, Banco do Brasil,
// Bradesco, Sicoob, Sicredi…) e o de 200 posições do Bradesco. As posições
// são fixas: data, valor sem sinal, D/C, histórico e documento. O saldo
// final do lote vira a linha "SALDO DO DIA", como no OFX. Devolve a mesma
// tabela do OFX (Data, Documento, Histórico, Valor) e a conta do arquivo.
function efLinhasDoCnab(texto) {
  const regs = String(texto || "").split(/\r?\n/).map((l) => l.replace(/\r$/, "")).filter((l) => l.trim() !== "");
  if (regs.length < 2) return null;
  const dataDe = (d) => (/^\d{8}$/.test(d) && Number(d.slice(2, 4)) >= 1 && Number(d.slice(2, 4)) <= 12
    ? `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4, 8)}` : "");
  const valorDe = (v, dc) => {
    if (!/^\d+$/.test(v)) return "";
    const n = Number(v) / 100;
    return (String(dc).toUpperCase() === "D" ? "-" : "") + n.toFixed(2).replace(".", ",");
  };
  const cab = [["Data", "Documento", "Histórico", "Valor"]];
  // CNAB 240: registro de 240 posições, lote (8ª posição) e segmento E (14ª)
  const de240 = regs.filter((l) => l.length >= 240);
  if (de240.length >= regs.length * 0.8 && de240.some((l) => l[7] === "3" && l[13] === "E")) {
    const linhas = cab.slice(), contas = new Set();
    for (const l of de240) {
      const tipo = l[7];
      if (tipo === "1") contas.add(l.slice(0, 3) + "/" + l.slice(52, 72).replace(/\s+/g, ""));
      if (tipo === "3" && l[13] === "E") {
        if (l[14] === "5") continue;                       // lançamento futuro: só informativo
        const data = dataDe(l.slice(142, 150)), valor = valorDe(l.slice(150, 168), l[168]);
        if (!data || !valor) continue;
        const hist = l.slice(176, 201).replace(/\s+/g, " ").trim() || ("histórico " + l.slice(172, 176).trim());
        linhas.push([data, l.slice(201, 240).trim().replace(/^0+(?=\d)/, ""), hist, valor]);
      }
      if (tipo === "5") {
        const data = dataDe(l.slice(142, 150)), valor = valorDe(l.slice(150, 168), l[168]);
        if (data && valor) linhas.push([data, "", "SALDO DO DIA", valor]);
      }
    }
    if (linhas.length < 2) return null;
    return { linhas, contas: [...contas], contaDoArquivo: [...contas][0] || "" };
  }
  // 200 posições (Bradesco): registro "1"; na 42ª posição 1 = lançamento,
  // 2 = saldo final
  const de200 = regs.filter((l) => l.length >= 200 && l.length < 240);
  if (de200.length >= regs.length * 0.8 && de200.some((l) => l[0] === "1" && l[41] === "1" && dataDe(l.slice(164, 172)))) {
    const linhas = cab.slice(), contas = new Set();
    for (const l of de200) {
      if (l[0] !== "1") continue;
      contas.add(l.slice(17, 21) + "/" + l.slice(29, 41).replace(/\s+/g, ""));
      const data = dataDe(l.slice(164, 172)), valor = valorDe(l.slice(86, 104), l[104]);
      if (!data || !valor) continue;
      if (l[41] === "1") {
        const hist = [l.slice(49, 74), l.slice(105, 137)].map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean).join(" · ");
        linhas.push([data, l.slice(74, 80).trim().replace(/^0+(?=\d)/, ""), hist || "lançamento", valor]);
      }
      if (l[41] === "2") linhas.push([data, "", "SALDO DO DIA", valor]);
    }
    if (linhas.length < 2) return null;
    return { linhas, contas: [...contas], contaDoArquivo: [...contas][0] || "" };
  }
  return null;
}

// A planilha XML do Excel 2003 (SpreadsheetML): linha a linha, célula a
// célula, respeitando a coluna pulada (ss:Index).
function efLinhasDoExcelXml(texto) {
  const t = String(texto || "");
  const limpa = (x) => String(x || "").replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").trim();
  const linhas = [];
  const reLinha = /<Row\b[^>]*>([\s\S]*?)<\/Row>/gi;
  let m;
  while ((m = reLinha.exec(t))) {
    const linha = [];
    const reCel = /<Cell\b([^>]*?)(?:\/>|>([\s\S]*?)<\/Cell>)/gi;
    let c;
    while ((c = reCel.exec(m[1]))) {
      const idx = /ss:Index="(\d+)"/i.exec(c[1] || "");
      if (idx) while (linha.length < Number(idx[1]) - 1) linha.push("");
      const dado = /<Data\b[^>]*>([\s\S]*?)<\/Data>/i.exec(c[2] || "");
      let v = dado ? limpa(dado[1]) : "";
      // data ISO da planilha (2026-09-01T00:00:00.000) fica dd/mm/aaaa
      const iso = /^(\d{4})-(\d{2})-(\d{2})T/.exec(v);
      if (iso) v = `${iso[3]}/${iso[2]}/${iso[1]}`;
      linha.push(v);
    }
    if (linha.some((x) => x !== "")) linhas.push(linha);
  }
  return linhas;
}

// OFX do CARTÃO (a fatura exportada em OFX): vira a mesma tabela da fatura
// em CSV — Data, cartão (com o final), Descrição, Valor —, e segue o
// caminho do cartão.
function efFaturaDoOfx(texto, linhasOfx) {
  const t = String(texto || "");
  if (!/<CREDITCARDMSGSRSV1>|<CCSTMTRS>|<CCACCTFROM>/i.test(t)) return null;
  const conta = ((/<ACCTID>([^<\r\n]+)/i.exec(t) || [])[1] || "").trim();
  const final = (conta.match(/(\d{4})\D*$/) || [])[1] || "";
  const linhas = [["Data", "Nome no Cartão/Final do Cartão", "Descrição", "Valor"]];
  for (const l of (linhasOfx || []).slice(1)) {
    if (!l || /^saldo do dia$/i.test(String(l[2] || ""))) continue;
    linhas.push([l[0], "Cartão " + (final || ""), l[2], l[3]]);
  }
  return linhas.length > 1 ? linhas : null;
}

// Arquivo solto → a tabela crua, sem supor formato. É o que o
// reconhecimento de colunas precisa para olhar o conteúdo.
async function efTabelaDoArquivo(arquivo) {
  const nome = String((arquivo && arquivo.name) || "").toLowerCase();
  if (/\.(xlsx|xlsm|xltx|xltm)$/.test(nome)) {
    const abas = await efAbasDaPlanilha(await arquivo.arrayBuffer());
    // A aba boa é a que tem mais linhas com data e número.
    const nota = (a) => (a.linhas || []).filter((l) => (l || []).some(efEhData) && (l || []).some((c) => efValorDeTexto(c) != null)).length;
    const escolhida = (abas || []).slice().sort((x, y) => nota(y) - nota(x))[0];
    if (!escolhida || !escolhida.linhas.length) throw new Error("Não achei linhas nessa planilha.");
    return { linhas: escolhida.linhas, aba: escolhida.nome, abas: (abas || []).map((a) => a.nome) };
  }
  if (/\.(numbers|ods)$/.test(nome)) throw new Error("Esse formato não abre aqui. Salve como .xlsx ou .csv.");
  // OFX de banco brasileiro vem em Windows-1252 (CHARSET:1252): lido como
  // UTF-8, "DÉB.TIT" viraria "D�B.TIT".
  let bruto;
  if (typeof arquivo.arrayBuffer === "function" && typeof TextDecoder !== "undefined") {
    const buf = await arquivo.arrayBuffer();
    const b = new Uint8Array(buf.slice(0, 8));
    // PDF não traz o extrato em colunas: o banco tem o mesmo extrato em OFX
    if (/\.pdf$/.test(nome) || (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46)) {
      throw new Error("PDF não traz o extrato em colunas. No banco, exporte o mesmo período em OFX (todos os bancos têm), Excel ou CSV.");
    }
    // .xls de verdade (Excel 97): não abre aqui. Muitos bancos chamam de .xls
    // uma página HTML ou um texto separado — esses seguem abaixo.
    if (b[0] === 0xD0 && b[1] === 0xCF && b[2] === 0x11 && b[3] === 0xE0) {
      throw new Error("Esse Excel é do formato antigo (.xls). Abra e salve como .xlsx, ou exporte o extrato em OFX ou CSV.");
    }
    bruto = new TextDecoder("utf-8").decode(buf);
    const cabeca = bruto.slice(0, 600);
    // banco brasileiro manda muito texto em Windows-1252 (OFX, CSV do
    // Bradesco e do Itaú): lido como UTF-8, "Lançamento" vira "Lan�amento"
    if (/CHARSET:\s*(1252|ISO-?8859-?1)|encoding="(windows-1252|iso-8859-1)"/i.test(cabeca) || bruto.indexOf("\uFFFD") >= 0) {
      bruto = new TextDecoder("windows-1252").decode(buf);
    }
  } else {
    bruto = await arquivo.text();
  }
  // OFX (e o OFC, o formato antigo do Money, com as mesmas marcas)
  if (/\.(ofx|ofc)$/.test(nome) || /<OFX>|OFXHEADER|<OFC>/i.test(bruto.slice(0, 2000))) {
    const linhas = efLinhasDoOfx(bruto);
    if (!linhas.length) throw new Error("Não achei lançamentos nesse OFX.");
    // OFX de cartão de crédito: segue como fatura, com a pista do banco
    // (o código e o nome da instituição) para achar o cartão
    const fatura = efFaturaDoOfx(bruto, linhas);
    if (fatura) {
      const doOfx = (n) => ((new RegExp("<" + n + ">([^<\\r\\n]+)", "i").exec(bruto) || [])[1] || "").trim();
      const dicaDoCartao = [doOfx("ORG"), efNomeDoBancoPeloCodigo(doOfx("FID") || doOfx("BANKID"))].filter(Boolean).join(" ");
      return { linhas: fatura, aba: "OFX", abas: [], ...(dicaDoCartao ? { dicaDoCartao } : {}) };
    }
    // banco e número da conta do OFX: é por eles que o próximo arquivo da
    // mesma conta é reconhecido (o formato é igual em todo banco)
    const doOfx = (n) => ((new RegExp("<" + n + ">([^<\\r\\n]+)", "i").exec(bruto) || [])[1] || "").trim();
    const contaDoArquivo = [doOfx("BANKID"), doOfx("BRANCHID"), doOfx("ACCTID")].filter(Boolean).join("/");
    // o banco (nome e código): o primeiro arquivo de uma conta com o nome
    // do banco ("Cora") vai para ela sem perguntar
    const dicaDoBanco = [doOfx("ORG"), efNomeDoBancoPeloCodigo(doOfx("BANKID") || doOfx("FID"))].filter(Boolean).join(" ");
    return { linhas, aba: "OFX", abas: [], ...(contaDoArquivo ? { contaDoArquivo } : {}), ...(dicaDoBanco ? { dicaDoBanco } : {}) };
  }
  // planilha XML do Excel 2003 (alguns bancos exportam assim, com nome .xls)
  if (/<Workbook[^>]*urn:schemas-microsoft-com:office:spreadsheet/i.test(bruto.slice(0, 3000))) {
    const linhas = efLinhasDoExcelXml(bruto);
    if (!linhas.length) throw new Error("Não achei linhas nessa planilha.");
    return { linhas, aba: "", abas: [] };
  }
  // página HTML — inclusive a que o banco salva com nome .xls
  if (/\.html?$/.test(nome) || /^\s*(<!doctype html|<html|<table|<meta|<head|<style)/i.test(bruto.slice(0, 500))
    || (/\.xls$/.test(nome) && /<table/i.test(bruto))) {
    const linhas = efLinhasDoHtml(bruto);
    if (!linhas.length) throw new Error("Não achei a tabela de lançamentos nesse HTML.");
    return { linhas, aba: "HTML", abas: [] };
  }
  // arquivo de conciliação (CNAB 240 ou 200 posições)
  const cnab = efLinhasDoCnab(bruto);
  if (cnab) {
    if (cnab.contas.length > 1) throw new Error(`Esse arquivo CNAB traz ${cnab.contas.length} contas juntas. Gere um arquivo por conta no banco.`);
    return { linhas: cnab.linhas, aba: "CNAB", abas: [], ...(cnab.contaDoArquivo ? { contaDoArquivo: cnab.contaDoArquivo } : {}) };
  }
  const texto = efCsvParaTsv(bruto.replace(/^\uFEFF/, ""));
  return { linhas: texto.split(/\r?\n/).filter((l) => l.trim() !== "").map((l) => l.split("\t")), aba: "", abas: [] };
}

// ── Reconhecer as colunas de uma tabela qualquer ────────────────
// Cada banco manda o extrato de um jeito e cada escritório tem a sua
// planilha. Em vez de exigir um cabeçalho conhecido, olhamos o CONTEÚDO:
// o que parece data é data, o que tem centavos e sinal é valor, o texto
// mais longo é o histórico. O nome da coluna, quando existe, só confirma.

function efEhData(t) {
  const s = String(t == null ? "" : t).trim();
  if (!s) return false;
  return /^\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}$/.test(s) || /^\d{4}-\d{2}-\d{2}/.test(s);
}

// Número em formato brasileiro ou americano, com ou sem R$ e sinal.
function efValorDeTexto(t) {
  let s = String(t == null ? "" : t).replace(/\s|R\$|\bBRL\b| /gi, "").replace(/^\+/, "").trim();
  if (!s) return null;
  // O Sicoob (e outros) escrevem o lado no fim: "108,02D" é saída,
  // "763,50C" é entrada; o "*" marca saldo bloqueado.
  let lado = 0;
  const cd = /^([\d.,]+)([CD])\*?$/i.exec(s);
  if (cd) { s = cd[1]; lado = cd[2].toUpperCase() === "D" ? -1 : 1; }
  else if (/^[\d.,]+\*$/.test(s)) s = s.slice(0, -1);
  const negativo = lado < 0 || /^\(.*\)$/.test(s) || s.indexOf("-") >= 0;
  s = s.replace(/[()]/g, "").replace(/-/g, "");
  if (!/^[\d.,]+$/.test(s)) return null;
  const virgula = s.lastIndexOf(","), ponto = s.lastIndexOf(".");
  if (virgula >= 0 && virgula > ponto) s = s.replace(/\./g, "").replace(",", ".");
  else if (virgula >= 0) s = s.replace(/,/g, "");
  // "R$ 2.350" (sem centavos): o ponto é milhar, não decimal
  else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return negativo ? -n : n;
}

// Onde está o cabeçalho: a primeira linha das 15 primeiras cujas células
// são texto curto e que é seguida por linhas com dado de verdade. Extrato
// de banco costuma ter um título antes ("EXTRATO CONTA CORRENTE").
function efLinhaDoCabecalho(linhas, limite) {
  const ate = Math.min(linhas.length, limite || 15);
  let melhor = -1, melhorNota = 0;
  for (let i = 0; i < ate; i++) {
    const l = linhas[i] || [];
    const cheias = l.filter((c) => String(c || "").trim() !== "");
    if (cheias.length < 2) continue;
    const textoCurto = cheias.filter((c) => {
      const s = String(c).trim();
      return s.length <= 34 && !efEhData(s) && efValorDeTexto(s) == null;
    }).length;
    const seguintes = linhas.slice(i + 1, i + 6);
    const temDadoAbaixo = seguintes.some((s) => (s || []).some((c) => efEhData(c) || efValorDeTexto(c) != null));
    if (!temDadoAbaixo) continue;
    // o cabeçalho da tabela tem DATA logo abaixo; o do resumo antes dela
    // ("INITIAL_BALANCE;CREDITS;…", Mercado Pago) só tem número
    const proxima = seguintes.find((s) => (s || []).some((c) => String(c == null ? "" : c).trim() !== "")) || [];
    const comDataAbaixo = proxima.some((c) => efEhData(c));
    const nota = textoCurto / cheias.length + (cheias.length >= 3 ? 0.2 : 0) + (comDataAbaixo ? 0.5 : 0);
    if (nota > melhorNota && textoCurto >= 2) { melhorNota = nota; melhor = i; }
  }
  return melhor;
}

// Os nomes de coluna dos extratos dos bancos brasileiros (e dos que
// exportam em inglês, como os relatórios de conta de pagamento), já sem
// acento, sem pontuação e em minúsculas — é assim que o cabeçalho é lido.
const EF_NOMES = {
  data:      ["data", "data lancamento", "data do lancamento", "data de lancamento", "dt lancamento", "data mov", "data movimento",
    "data movimentacao", "dt", "data da operacao", "data operacao", "data transacao", "data contabil", "periodo contabil", "competencia",
    "release date", "date", "transaction date", "dia"],
  valor:     ["valor", "valor total nota", "valor r", "vlr", "montante", "valor da operacao", "valor lancamento", "valor liquido",
    "valor da transacao", "amount", "net amount", "transaction net amount", "settlement net amount", "transaction amount"],
  debito:    ["debito", "saida", "pagamento", "debitos", "saidas", "debit"],
  credito:   ["credito", "entrada", "recebimento", "creditos", "entradas", "credit"],
  documento: ["documento", "doc", "docto", "nota", "nota comprovante", "numero do documento", "n documento", "no documento",
    "num doc", "nr documento", "identificador", "reference id", "autenticacao"],
  historico: ["historico", "descricao", "descricao lancamento", "lancamento", "memo", "fornecedor",
    "identificacao", "estabelecimento", "favorecido", "contraparte", "nome", "description", "transaction type"],
  complemento: ["informacoes complementares", "informacoes", "complemento", "observacao", "detalhamento", "detalhes", "detalhe",
    "transacao", "categoria"],
  saldo:     ["saldo", "saldo do dia", "saldo apos", "saldo apos lancamento", "saldo r", "balance", "partial balance"],
  natureza:  ["tipo", "tipo transacao", "tipo lancamento", "tipo de lancamento", "natureza", "d c", "dc", "c d", "credito debito",
    "entrada saida", "sinal"],
};
// O que diz o lado do dinheiro numa coluna à parte (o valor vem sem sinal)
const EF_SAIDA = /^(d|db|deb|debito|debitos|saida|saidas|s|-|out|debit)$/;
const EF_ENTRADA = /^(c|cr|cred|credito|creditos|entrada|entradas|e|\+|in|credit)$/;
function efLadoDoTexto(t) {
  // número não é lado: "-10,00" é valor (ou saldo), não "saída"
  if (/\d/.test(String(t == null ? "" : t))) return 0;
  const x = efSemAcento(t).replace(/[^a-z+\-]/g, "");
  if (EF_SAIDA.test(x)) return -1;
  if (EF_ENTRADA.test(x)) return 1;
  return 0;
}

// Uma coluna por vez: o que as células dela parecem ser.
function efPerfilDaColuna(valores) {
  const cheias = valores.filter((v) => String(v == null ? "" : v).trim() !== "");
  if (!cheias.length) return { vazia: true };
  const datas = cheias.filter(efEhData).length;
  const numeros = cheias.map(efValorDeTexto).filter((n) => n != null);
  const comCentavos = numeros.filter((n) => Math.round(n * 100) % 100 !== 0).length;
  const negativos = numeros.filter((n) => n < 0).length;
  const textos = cheias.filter((v) => efEhData(v) === false && efValorDeTexto(v) == null);
  const comprimento = textos.length ? textos.reduce((s, t) => s + String(t).length, 0) / textos.length : 0;
  return {
    preenchimento: cheias.length / Math.max(valores.length, 1),
    pData: datas / cheias.length,
    pNumero: numeros.length / cheias.length,
    pCentavos: numeros.length ? comCentavos / numeros.length : 0,
    pNegativo: numeros.length ? negativos / numeros.length : 0,
    pTexto: textos.length / cheias.length,
    comprimento,
    distintos: new Set(cheias.map((v) => String(v))).size,
    total: cheias.length,
  };
}

// Junta tudo: devolve qual coluna é o quê, com a confiança de cada escolha.
function detectarColunasTabela(linhas, opcoes) {
  const o = opcoes || {};
  const iCab = o.linhaCabecalho != null ? o.linhaCabecalho : efLinhaDoCabecalho(linhas);
  // o nome lido sem pontuação: "Valor (R$)", "RELEASE_DATE", "Nº documento"
  const cabecalho = iCab >= 0 ? (linhas[iCab] || []).map((c) => efSemAcento(c).replace(/[º°ª]/g, "").replace(/[^a-z0-9]+/g, " ").trim()) : [];
  const corpo = linhas.slice(iCab >= 0 ? iCab + 1 : 0).filter((l) => (l || []).some((c) => String(c || "").trim() !== ""));
  const largura = Math.max(0, ...linhas.map((l) => (l || []).length));
  const perfis = [];
  for (let c = 0; c < largura; c++) perfis.push(efPerfilDaColuna(corpo.map((l) => (l || [])[c])));

  const peloNome = (campo, c) => {
    const nome = cabecalho[c] || "";
    if (!nome) return 0;
    const lista = EF_NOMES[campo] || [];
    if (lista.includes(nome)) return 1;
    return lista.some((n) => nome.indexOf(n) >= 0 || n.indexOf(nome) >= 0) ? 0.6 : 0;
  };

  const nota = {
    data: (p, c) => (p.vazia ? 0 : p.pData * 2 + peloNome("data", c)),
    valor: (p, c) => (p.vazia ? 0 : p.pNumero * 1.4 + p.pCentavos * 0.6 + p.pNegativo * 0.6 + peloNome("valor", c)
      - (peloNome("saldo", c) ? 2 : 0)),
    documento: (p, c) => (p.vazia ? 0 : peloNome("documento", c) * 1.5 + (p.pTexto > 0.3 && p.comprimento < 14 ? 0.4 : 0)),
    historico: (p, c) => (p.vazia ? 0 : p.pTexto * 1.2 + Math.min(p.comprimento / 40, 1) + peloNome("historico", c) * 2
      - (peloNome("complemento", c) ? 1 : 0)),
    complemento: (p, c) => (p.vazia ? 0 : p.pTexto * 0.8 + Math.min(p.comprimento / 60, 1) + peloNome("complemento", c) * 2),
  };

  const escolhido = {}, confianca = {}, usadas = new Set();
  for (const campo of ["data", "valor", "documento", "historico", "complemento"]) {
    let melhor = -1, melhorNota = 0, segunda = 0;
    perfis.forEach((p, c) => {
      if (usadas.has(c)) return;
      const n = nota[campo](p, c);
      if (n > melhorNota) { segunda = melhorNota; melhorNota = n; melhor = c; }
      else if (n > segunda) segunda = n;
    });
    const minimo = campo === "documento" ? 0.8 : (campo === "complemento" ? 1.2 : 0.9);
    if (melhor >= 0 && melhorNota >= minimo) {
      escolhido[campo] = melhor; usadas.add(melhor);
      confianca[campo] = Math.max(0, Math.min(1, (melhorNota - segunda) / Math.max(melhorNota, 0.001)));
    }
  }

  // Débito e crédito em colunas separadas: dois números sem sinal, um só
  // com saída e outro só com entrada. Nesse caso não existe "valor único".
  let debito = -1, credito = -1;
  perfis.forEach((p, c) => {
    if (p.vazia || p.pNumero < 0.7) return;
    if (peloNome("debito", c) >= 0.6) debito = c;
    if (peloNome("credito", c) >= 0.6) credito = c;
  });
  if (debito >= 0 && credito >= 0) {
    escolhido.debito = debito; escolhido.credito = credito;
    delete escolhido.valor; confianca.valor = 1;
  }

  // O lado do dinheiro numa coluna à parte (D/C, Débito/Crédito,
  // Entrada/Saída): quase todas as células dizem um lado. O valor dessa linha
  // ganha o sinal dela — o banco que já manda o valor com sinal não muda.
  if (escolhido.valor != null) {
    let natureza = -1, melhorN = 0;
    perfis.forEach((p, c) => {
      if (p.vazia || c === escolhido.valor || c === escolhido.data) return;
      const cel = corpo.map((l) => String((l || [])[c] == null ? "" : l[c]).trim()).filter(Boolean);
      if (!cel.length) return;
      const lados = cel.filter((x) => efLadoDoTexto(x) !== 0).length / cel.length;
      const n = lados + (peloNome("natureza", c) ? 0.2 : 0);
      if (lados >= 0.9 && n > melhorN) { melhorN = n; natureza = c; }
    });
    if (natureza >= 0) {
      escolhido.natureza = natureza;
      // a coluna que só diz o lado não é o histórico nem o complemento
      for (const k of ["historico", "complemento", "documento"]) if (escolhido[k] === natureza) delete escolhido[k];
    }
  }

  // Coluna de saldo, quando existe, fica marcada para ser ignorada.
  let saldo = -1;
  perfis.forEach((p, c) => { if (!p.vazia && peloNome("saldo", c) >= 0.6) saldo = c; });
  if (saldo >= 0 && saldo !== escolhido.valor) escolhido.saldo = saldo;

  return {
    linhaCabecalho: iCab,
    colunas: escolhido,
    confianca,
    cabecalho: iCab >= 0 ? (linhas[iCab] || []).map((c) => String(c == null ? "" : c).trim()) : [],
    perfis,
    // Assinatura do formato: serve para lembrar o mapa deste banco/planilha.
    assinatura: (iCab >= 0 ? (linhas[iCab] || []) : []).map((c) => efSemAcento(c)).join("|"),
    completo: escolhido.data != null && (escolhido.valor != null || escolhido.debito != null),
  };
}

// Com o mapa em mãos, as linhas viram movimentos comparáveis.
function movimentosDaTabela(linhas, mapa) {
  const m = (mapa && mapa.colunas) || {};
  const corpo = linhas.slice((mapa && mapa.linhaCabecalho >= 0 ? mapa.linhaCabecalho : -1) + 1);
  const saida = [];
  corpo.forEach((l, i) => {
    const cel = (c) => (c == null ? "" : String((l || [])[c] == null ? "" : (l || [])[c]).trim());
    const data = cel(m.data);
    let valor = null;
    if (m.valor != null) {
      valor = efValorDeTexto(cel(m.valor));
      const lado = m.natureza != null ? efLadoDoTexto(cel(m.natureza)) : 0;
      if (valor != null && lado) valor = lado * Math.abs(valor);
    } else {
      const d = efValorDeTexto(cel(m.debito)), c = efValorDeTexto(cel(m.credito));
      if (d) valor = -Math.abs(d); else if (c) valor = Math.abs(c);
    }
    if (valor == null || !data) return;
    saida.push({
      linha: i + 1,
      data: efData(data) || data,
      valor,
      abs: Math.round(Math.abs(valor) * 100) / 100,
      documento: cel(m.documento),
      historico: [cel(m.historico), cel(m.complemento)].filter(Boolean).join(" · ").replace(/\s+/g, " ").trim(),
    });
  });
  return saida;
}

// ── Conciliação com o extrato do banco ──────────────────────────
// Linhas que não são movimento: saldo do dia, aplicação e resgate,
// e a perna bloqueada do cheque (que volta como liberação no dia seguinte).
const EF_NAO_E_MOVIMENTO = [
  "saldo", "s a l d o", "resgate rdc", "aplicacao", "aplicacao automatica", "resgate automatico",
  "rdc", "dep.cheque bloq", "deposito bloqueado 1d", "credito resgate", "deb fundo", "cdb",
];

// Dinheiro que só troca de bolso: transferência entre contas do próprio
// escritório. Não é receita nem despesa — a fila sugere "não é lançamento"
// (sugere: quem decide é quem fecha).
const EF_ENTRE_CONTAS = ["mesma titularidade", "mesma titular", "mesma tit", "entre contas", "transf propria", "transferencia propria",
  "conta propria", "mesmo titular", "ted mesma", "pix mesma"];
function pareceEntreContas(historico, titular) {
  const h = efSemAcento(historico || "").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ");
  if (EF_ENTRE_CONTAS.some((x) => h.indexOf(x) >= 0)) return true;
  // o banco que não escreve "mesma titularidade" (a Cora) traz o nome ou o
  // CNPJ do próprio escritório na linha: dinheiro dele mesmo
  const so = h.replace(/\s/g, "");
  return (titular || []).some((t) => {
    const x = efSemAcento(t || "").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
    if (!x) return false;
    const digitos = x.replace(/\D/g, "");
    if (digitos.length >= 8 && digitos.length === x.replace(/\s/g, "").length) return so.indexOf(digitos.slice(0, 8)) >= 0;
    return x.length >= 8 && h.indexOf(x) >= 0;
  });
}

function efEhMovimento(historico) {
  const h = efSemAcento(historico);
  if (!h) return true;
  return !EF_NAO_E_MOVIMENTO.some((x) => h.indexOf(x) === 0);
}

// Casa por valor e pelo lado (entrada com entrada, saída com saída), como a
// planilha sempre fez. A data NÃO entra na regra: no
// fluxo real ela é o dia em que se contabiliza, não o dia do banco, então
// serviria só para casar errado. Com dois movimentos do mesmo valor no mês,
// vale a ordem do extrato — o mais antigo casa primeiro, e o que sobra na
// fila é o mais recente, que é justamente o que falta lançar. A tolerância
// de um centavo existe porque parcela dividida arredonda para lados
// diferentes; a distância de dias é informação na tela, não critério.
// Passou pela conta do escritório? O "não" vale, a não ser que o lançamento
// esteja ligado a uma linha do banco: a linha é a prova de que passou. Foi o
// que deixou linhas já lançadas em "Falta lançar" — lançamentos da planilha
// antiga com "não" (ou marcados "fora da conta" enquanto o extrato do mês
// estava sumido) que guardavam a ligação com a linha: a conferência os
// tirava da comparação e a linha deles ficava órfã.
function efPassouPeloBanco(l) {
  if (!l) return false;
  return l.contaBanco !== "nao" || !!String(l.extratoId || "").trim();
}

function conciliarExtrato(movimentos, lancamentos, opcoes) {
  const o = opcoes || {};
  const tolerancia = o.tolerancia == null ? 0.01 : o.tolerancia;
  const doBanco = (movimentos || []).filter((m) => m && efEhMovimento(m.historico));
  const foraDoBanco = (movimentos || []).filter((m) => m && !efEhMovimento(m.historico));
  // Entrada só casa com entrada, saída só com saída. Sem isto um depósito de
  // R$ 18.000 casava com um pagamento de R$ 18.000 e os dois sumiam da
  // conferência — cada um escondendo a falta do outro. A direção do
  // lançamento vem do grupo da conta (e um valor negativo inverte: é estorno);
  // sem conta classificada ela é desconhecida e casa com qualquer lado.
  const direcaoDoLancamento = (l) => {
    const c = contaEscritorio(l.contaId);
    const g = c && grupoEscritorio(c.grupo);
    const v = Number(l.valor) || 0;
    if (!g || !v) return 0;
    return (g.sinal < 0 ? -1 : 1) * (v < 0 ? -1 : 1);
  };
  // O que não passou pela conta (contaBanco "nao": a parte da engenharia que
  // vai para a reserva, o rendimento da aplicação, o marcado "fora da conta")
  // não tem linha no banco para casar — nem deve aparecer como faltando nele.
  // Exceção: marcado "não passou pela conta" mas AINDA NÃO conferido — o
  // caso da compra parcelada da planilha antiga, em que as parcelas a vencer
  // vieram com "não" e depois foram debitadas. Ele ainda pode ter a linha do
  // banco: entra por último, e o par que fizer vem como dúvida, para a
  // pessoa confirmar (e a confirmação corrige o "não").
  // Ligado a uma linha do banco (extratoId), passou pela conta — mesmo que
  // carregue um "não" antigo (ver efPassouPeloBanco): casa com a linha dele.
  const candidatosTodos = (lancamentos || []).filter((l) => !compraNoCartaoDoEscritorio(l) && !(l && !efPassouPeloBanco(l) && l.conferido)).map((l, i) => ({
    l, i, abs: Math.round(Math.abs(Number(l.valor) || 0) * 100) / 100, usado: false, dir: direcaoDoLancamento(l),
    nao: !!(l && !efPassouPeloBanco(l)),
  }));
  // Recebimento de projeto dividido (Arquitetura + Engenharia) lançado antes
  // do extrato: um PIX só no banco, duas partes na base. A parte da
  // engenharia vai junto com a principal (o mesmo recebimento, pelo parDe) e
  // as duas casam como uma, pelo total. Só junta o que é do mesmo
  // recebimento — nunca soma lançamentos soltos para fechar um valor.
  const semLinha = (l) => !String((l && l.extratoId) || "").trim();
  for (const c of candidatosTodos) {
    const o = (c.l && c.l.origem) || {};
    if (o.tipo !== "projeto" || o.parte !== "recebido-eng" || !c.l.parDe || !semLinha(c.l) || c.nao) continue;
    const pai = candidatosTodos.find((x) => x !== c && x.l && x.l.id === c.l.parDe && semLinha(x.l) && !x.nao && !x.junto
      && ((x.l.origem || {}).parte === "recebido"));
    if (!pai) continue;
    pai.abs = Math.round((pai.abs + c.abs) * 100) / 100;
    (pai.partes = pai.partes || []).push(c);
    c.junto = true;
  }
  const candidatos = candidatosTodos.filter((c) => !c.junto);
  // a parte que foi junto casa com a mesma linha (e sai com o mesmo grau de certeza)
  const comPartes = (casado, c) => [casado].concat((c.partes || []).map((pt) => ({ ...casado, lancamento: pt.l, parteDe: 1 + c.partes.length })))
    .map((x, k) => (k === 0 && (c.partes || []).length ? { ...x, parteDe: 1 + c.partes.length } : x));

  const distancia = (m, c) => {
    const d1 = String(m.data || "").slice(0, 10);
    const d2 = String(c.l.lancadoEm || c.l.competencia || "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d1) || !/^\d{4}-\d{2}-\d{2}$/.test(d2)) return 9999;
    return Math.abs((new Date(d1) - new Date(d2)) / 86400000);
  };

  const casados = [], noBancoSemPar = [], naoLancar = [];
  const ignorados = o.ignorados || {};
  const emOrdem = doBanco.slice().sort((a, b) => String(a.data).localeCompare(String(b.data)));
  // O lançamento que nasceu de uma linha do extrato carrega o id dela: casa
  // com ELA, antes de qualquer comparação de valor — com dois Pix de R$ 60
  // no mês, o que foi lançado é o que sai da fila, não o primeiro que aparece.
  const jaCasados = new Set();
  const dirDoMov = (m) => (Number(m.valor) < 0 ? -1 : (Number(m.valor) > 0 ? 1 : 0));
  // Uma linha pode ter MAIS de um lançamento ligado: o pedido pago num Pix só
  // com itens de contas diferentes (material e ferramenta) vira um lançamento
  // por conta, todos com a mesma linha. Casam todos com ela — antes só o
  // primeiro casava e o outro ia para "lançado, não veio no banco".
  // A ligação exata vem primeiro; a por letras e números só vale para o
  // lançamento cujo id de linha não existe mais neste extrato (lido de novo).
  const idsDoExtrato = new Set(emOrdem.map((m) => m.id).filter(Boolean));
  for (const m of emOrdem) {
    if (!m.id) continue;
    const ligados = candidatos.filter((x) => !x.usado && x.l.extratoId
      && (x.l.extratoId === m.id || (!idsDoExtrato.has(x.l.extratoId) && efMesmaLinhaDoBanco(x.l.extratoId, m.id))));
    if (!ligados.length) continue;
    jaCasados.add(m);
    const somaLigados = Math.round(ligados.reduce((s, c) => s + c.abs * (c.dir && c.dir !== dirDoMov(m) ? -1 : 1), 0) * 100) / 100;
    for (const c of ligados) {
      c.usado = true;
      casados.push({ extrato: m, lancamento: c.l, dias: distancia(m, c) === 9999 ? null : distancia(m, c),
        centavos: Math.round((somaLigados - Math.round(Math.abs(Number(m.valor) || 0) * 100) / 100) * 100), ambiguo: false, certeza: "vinculo", pontos: 0, alternativas: [],
        ...(ligados.length > 1 ? { parteDe: ligados.length } : {}) });
    }
  }
  // Os demais casam por valor e lado — mas, quando o mesmo valor aparece
  // mais de uma vez, a escolha não é mais "o primeiro da lista": ganha o par
  // que tem PISTA (o CPF/CNPJ do histórico é o do fornecedor; o nome do
  // histórico está no lançamento). Sem pista nenhuma, vale a ordem de antes
  // (o mais antigo casa primeiro). E cada par sai com o grau de certeza:
  //   vinculo     — o lançamento nasceu desta linha;
  //   unico       — um valor só, dos dois lados: não tem com o que confundir;
  //   desempate   — havia outro do mesmo valor, mas a pista decidiu;
  //   equivalente — havia outro, mas trocar não muda nada (dois lançamentos
  //                 iguais para duas linhas iguais);
  //   duvida      — sobrou para a pessoa olhar.
  const livres = [];
  for (const m of emOrdem) {
    if (jaCasados.has(m)) continue;
    // "Não é lançamento" (transferência entre contas suas, estorno que se
    // anula): sai da fila sem virar lançamento, com o motivo guardado.
    if (m.id && ignorados[m.id]) { naoLancar.push({ ...m, motivo: ignorados[m.id].motivo || "" }); continue; }
    livres.push(m);
  }
  const dirDe = (m) => (Number(m.valor) < 0 ? -1 : (Number(m.valor) > 0 ? 1 : 0));
  const absDe = (m) => (m.abs != null ? Number(m.abs) : Math.round(Math.abs(Number(m.valor) || 0) * 100) / 100);
  const compativel = (m, c) => !c.usado && Math.abs(c.abs - absDe(m)) <= tolerancia
    && (!c.dir || !dirDe(m) || c.dir === dirDe(m));
  const pistas = typeof pistasDoCasamento === "function" ? pistasDoCasamento(lancamentos, o) : null;
  const pares = [];
  livres.forEach((m, im) => {
    candidatos.forEach((c) => {
      if (!compativel(m, c)) return;
      pares.push({ m, im, c, pontos: pistas ? pistas.pontos(m, c.l) : 0 });
    });
  });
  // mais pista primeiro; empatado, a ordem de antes (extrato, depois lista)
  pares.sort((a, b) => (Number(a.c.nao) - Number(b.c.nao)) || (b.pontos - a.pontos) || (a.im - b.im) || (a.c.i - b.c.i));
  const doMov = new Map();
  for (const p of pares) {
    if (p.c.usado || doMov.has(p.m)) continue;
    p.c.usado = true;
    doMov.set(p.m, p);
  }
  // as alternativas de cada par: outros lançamentos que serviam a esta linha
  // e outras linhas que serviam a este lançamento
  const igualLanc = (a, b) => ["contaId", "descricao", "obraId", "projeto", "cliente", "fornecedor", "unidadeId"]
    .every((k) => efSemAcento(a[k] || "") === efSemAcento(b[k] || ""))
    && Math.abs(Math.abs(Number(a.valor) || 0) - Math.abs(Number(b.valor) || 0)) <= tolerancia;
  const igualMov = (a, b) => efSemAcento(a.historico || "") === efSemAcento(b.historico || "")
    && Math.abs((Number(a.valor) || 0) - (Number(b.valor) || 0)) <= tolerancia;
  // A certeza é medida contra TROCAS: dar a esta linha outro lançamento (e
  // ao dono dele, este) tem de custar pista. Trocar com quem é igual não
  // custa nada, mas também não muda nada — é "equivalente".
  const pontosDe = (m, c) => { const x = pares.find((y) => y.m === m && y.c === c); return x ? x.pontos : null; };
  const donoDe = new Map(); doMov.forEach((p, m) => donoDe.set(p.c, m));
  for (const m of livres) {
    const p = doMov.get(m);
    if (!p) { noBancoSemPar.push(m); continue; }
    const outrosLanc = pares.filter((x) => x.m === m && x.c !== p.c);
    const outrasLinhas = pares.filter((x) => x.c === p.c && x.m !== m);
    let certeza = "unico";
    if (outrosLanc.length || outrasLinhas.length) {
      const trocas = [];
      for (const x of outrosLanc) {
        const dono = donoDe.get(x.c);
        if (!dono) { trocas.push({ ganho: p.pontos - x.pontos, igual: igualLanc(x.c.l, p.c.l) }); continue; }
        const volta = pontosDe(dono, p.c);
        if (volta == null) continue;                 // o dono não aceita este lançamento: não há troca
        trocas.push({ ganho: p.pontos + doMov.get(dono).pontos - x.pontos - volta,
          igual: igualLanc(x.c.l, p.c.l) || igualMov(dono, m) });
      }
      for (const x of outrasLinhas) {
        if (!doMov.get(x.m)) trocas.push({ ganho: p.pontos - x.pontos, igual: igualMov(x.m, m) });
      }
      const arriscadas = trocas.filter((t) => t.ganho < 3);
      if (!arriscadas.length) certeza = trocas.length ? "desempate" : "unico";
      else if (arriscadas.every((t) => t.igual)) certeza = "equivalente";
      else certeza = "duvida";
    }
    // marcado "não passou pela conta": casa, mas quem decide é a pessoa
    if (p.c.nao) certeza = "duvida";
    casados.push(...comPartes({
      extrato: m, lancamento: p.c.l,
      dias: distancia(m, p.c) === 9999 ? null : distancia(m, p.c),
      centavos: Math.round((p.c.abs - absDe(m)) * 100),
      ambiguo: outrosLanc.length > 0 || outrasLinhas.length > 0,
      certeza, pontos: p.pontos, marcadoForaDaConta: p.c.nao,
      // as outras opções para a pessoa trocar o par, quando há dúvida
      alternativas: certeza === "duvida" ? outrosLanc.map((x) => x.c.l) : [],
    }, p.c));
  }
  // a fila sai na ordem do extrato, como antes
  noBancoSemPar.sort((a, b) => String(a.data).localeCompare(String(b.data)));
  const contabilizadoSemPar = candidatos.filter((c) => !c.usado && !c.nao).flatMap((c) => [c.l].concat((c.partes || []).map((pt) => pt.l)));
  // Provável duplicado: sobrou sem linha do banco, mas há outro lançamento na
  // MESMA conta e do mesmo valor que já casou — uma entrada no banco, dois
  // lançamentos (a base antiga importada e a ponte da obra, por exemplo).
  const duplicados = {};
  for (const l of contabilizadoSemPar) {
    const v = Math.round(Math.abs(Number(l && l.valor) || 0) * 100);
    const gemeo = casados.find((c) => c.lancamento && c.lancamento.id !== l.id && c.lancamento.contaId === l.contaId
      && Math.round(Math.abs(Number(c.lancamento.valor) || 0) * 100) === v);
    if (gemeo) duplicados[l.id] = { lancamento: gemeo.lancamento, extrato: gemeo.extrato };
  }
  // Sinal invertido: sobrou uma SAÍDA e o banco tem uma ENTRADA do mesmo valor
  // ainda sem lançamento (ou o contrário) — o reembolso lançado como pagamento.
  const invertidos = {};
  for (const l of contabilizadoSemPar) {
    const v = Math.round(Math.abs(Number(l && l.valor) || 0) * 100);
    const c = contaEscritorio(l && l.contaId); const g = c && grupoEscritorio(c.grupo);
    if (!g) continue;
    const lado = (g.sinal < 0 ? -1 : 1) * ((Number(l.valor) || 0) < 0 ? -1 : 1);
    const oposta = noBancoSemPar.find((m) => Math.round(Math.abs(Number(m.valor) || 0) * 100) === v && (Number(m.valor) < 0 ? -1 : 1) === -lado);
    if (oposta) invertidos[l.id] = { extrato: oposta };
  }
  const soma = (lista, f) => Math.round(lista.reduce((s, x) => s + Math.abs(Number(f(x)) || 0), 0) * 100) / 100;
  return {
    casados, noBancoSemPar, contabilizadoSemPar, foraDoBanco, naoLancar, duplicados, invertidos,
    resumo: {
      movimentos: doBanco.length,
      lancamentos: candidatos.filter((c) => !c.nao || c.usado).length,
      // linhas do banco que casaram (uma linha com dois lançamentos conta uma)
      casados: new Set(casados.map((c) => c.extrato)).size,
      noBanco: noBancoSemPar.length,
      contabilizado: contabilizadoSemPar.length,
      valorNoBanco: soma(noBancoSemPar, (m) => m.valor),
      valorContabilizado: soma(contabilizadoSemPar, (l) => l.valor),
      ignoradas: foraDoBanco.length,
      naoLancar: naoLancar.length,
      certos: casados.filter((c) => c.certeza !== "duvida").length,
      duvidas: casados.filter((c) => c.certeza === "duvida").length,
    },
  };
}

// Um par é certo quando não há com o que confundir, quando a pista decidiu
// ou quando trocar não mudaria nada. Esses entram conferidos sozinhos.
function casamentoCerto(c) {
  return !!c && c.certeza !== "duvida";
}

// ── Pistas para desempatar o casamento ──────────────────────────
// O banco escreve pouco: "Pagamento Pix 34.030.843 0001-60" ou
// "Pix ***.144.048-**". Três jeitos de reconhecer de quem é:
//   1. o CPF/CNPJ do fornecedor no cadastro;
//   2. o que já se aprendeu: linhas antigas com esse documento foram
//      lançadas para esse fornecedor (só vale se foi sempre o mesmo);
//   3. palavras do histórico que estão no lançamento (o nome de quem pagou).
// A data não entra: no lançamento é o dia em que se contabilizou.
function pistasDoCasamento(lancamentos, opcoes) {
  const o = opcoes || {};
  const so = (t) => String(t || "").replace(/\D/g, "");
  const nome = (t) => efSemAcento(t || "").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
  const docsDoFornecedor = {};
  for (const f of o.fornecedores || []) {
    const d = so(f && (f.cnpjCpf || f.cnpj || f.cpf || f.documento));
    if (!d) continue;
    if (f.id) docsDoFornecedor["id:" + f.id] = d;
    if (f.nome) docsDoFornecedor["nome:" + nome(f.nome)] = d;
  }
  // documento do histórico → fornecedores já lançados com ele
  const aprendido = {};
  for (const l of o.historico || lancamentos || []) {
    if (!l || !l.historicoBanco) continue;
    const d = documentoDoHistorico(l.historicoBanco);
    const quem = nome(l.fornecedor || "");
    if (!d || !quem) continue;
    (aprendido[d] = aprendido[d] || new Set()).add(quem);
  }
  const genericas = new Set(["pagamento", "recebimento", "transferencia", "outra", "emitido", "recebido", "pix", "debito", "credito",
    "conv", "ltda", "comercio", "servicos", "servico", "materiais", "material", "construcao", "obra", "obras", "de", "da", "do", "e"]);
  return {
    pontos(m, l) {
      if (!m || !l) return 0;
      let p = 0;
      const doc = documentoDoHistorico(m.historico);
      if (doc) {
        if (l.historicoBanco && documentoDoHistorico(l.historicoBanco) === doc) p += 10;
        const dCad = docsDoFornecedor["id:" + (l.fornecedorId || "")] || docsDoFornecedor["nome:" + nome(l.fornecedor)] || "";
        if (dCad && (dCad.indexOf(doc) >= 0 || doc.indexOf(dCad) >= 0)) p += 10;
        const ja = aprendido[doc];
        if (ja && ja.size === 1 && ja.has(nome(l.fornecedor))) p += 8;
      }
      const palavrasM = new Set(chaveDoHistorico(m.historico).split(" ").filter((w) => w.length >= 4 && !genericas.has(w)));
      if (palavrasM.size) {
        const texto = " " + nome([l.fornecedor, l.descricao, l.cliente, l.projeto].join(" ")) + " ";
        let achadas = 0;
        palavrasM.forEach((w) => { if (texto.indexOf(" " + w + " ") >= 0) achadas++; });
        p += Math.min(6, achadas * 3);
      }
      return p;
    },
  };
}

// ── A fila do extrato ───────────────────────────────────────────
// Cada linha do banco ganha um id estável (data, valor, histórico,
// documento e a ordem entre iguais): é ele que guarda o "não é lançamento",
// liga o lançamento à linha de onde nasceu e deixa o extrato salvo de um
// dia para o outro sem duplicar quando o arquivo é arrastado de novo.
// O mesmo extrato lido de novo pode trazer o documento escrito diferente
// ("OURINHOS S" num dia, "OURINHOSS" no outro; "VIVO - SP" e "VIVOSP"), e
// aí o id da linha muda e o lançamento perde a ligação com ela. Para ligar,
// data e valor têm de ser os mesmos; histórico e documento são comparados
// só pelas letras e números.
function efChaveDaLinhaDoBanco(id) {
  const p = String(id || "").split("|");
  if (p.length < 4) return String(id || "");
  const so = (x) => efSemAcento(x).toLowerCase().replace(/[^a-z0-9#]/g, "");
  return [p[0], p[1], so(p[2]), so(p.slice(3).join("|"))].join("|");
}
function efMesmaLinhaDoBanco(a, b) {
  if (!a || !b) return false;
  return a === b || efChaveDaLinhaDoBanco(a) === efChaveDaLinhaDoBanco(b);
}
function comIdsDosMovimentos(movimentos) {
  const vistos = {};
  return (movimentos || []).filter(Boolean).map((m) => {
    const base = [String(m.data || "").slice(0, 10), (Number(m.valor) || 0).toFixed(2),
      efSemAcento(m.historico || "").replace(/\s+/g, " ").slice(0, 60), String(m.documento || "").trim()].join("|");
    vistos[base] = (vistos[base] || 0) + 1;
    return { ...m, id: base + "#" + vistos[base] };
  });
}

// O que vale guardar de cada linha: o resto se refaz.
function extratoParaGuardar(movimentos) {
  return comIdsDosMovimentos(movimentos).map((m) => ({
    id: m.id, data: m.data, valor: m.valor, abs: Math.round(Math.abs(Number(m.valor) || 0) * 100) / 100,
    historico: m.historico || "", documento: m.documento || "",
  }));
}

// O extrato guardado é por MÊS DO MOVIMENTO, não pelo mês que estava na
// tela quando o arquivo chegou: o extrato de setembro arrastado com outubro
// aberto continua sendo de setembro. Um arquivo novo substitui, nos DIAS
// que ele cobre, o que estava guardado nesses dias — onde quer que
// estivesse — e não mexe no resto nem em mês fechado. O "não é lançamento" fica.
function mesDoMovimento(m) { return String((m && m.data) || "").slice(0, 7); }

// ── Débitos × créditos do mês (o "check" da planilha de análise) ─
// Soma os débitos e os créditos do extrato da conta (sem as idas e vindas da
// aplicação, que ficam à parte) e as saídas e entradas contabilizadas no
// mês. O que foi contabilizado e não passou pelo extrato (comissão recebida
// e repassada, por exemplo) aparece nos DOIS lados com o mesmo valor — as
// duas diferenças têm que ser iguais. Diferenças desiguais querem dizer
// lançamento faltando ou com o sinal invertido: um valor V do lado errado
// afasta as duas diferenças em 2V.
function efEhAplicacaoFinanceira(historico) {
  const h = efSemAcento(historico);
  return /\brdc\b|^aplicacao|^resgate|credito resgate|\bcdb\b|deb fundo/.test(h);
}
// Rendimento DA APLICAÇÃO é o lançado pelo fechamento (origem "rendimento")
// ou o que não passou pela conta. Receita financeira que o banco pagou na
// conta (ligada à linha do extrato) é crédito do extrato como qualquer
// outro — pela descrição ("RENDIMENTO POUPANCA") ela saía das entradas e o
// débito × crédito acusava diferença onde não havia. A descrição só decide
// no lançamento sem linha do banco (o da planilha antiga, sem contaBanco).
function ehRendimentoDaAplicacao(l) {
  if (!l || l.contaId !== "rec_financeira") return false;
  if ((l.origem && l.origem.tipo === "rendimento") || !efPassouPeloBanco(l)) return true;
  if (String(l.extratoId || "").trim()) return false;
  return /aplica|rendimento|renda fixa/i.test(String(l.descricao || ""));
}
function checagemDebitoCredito(movimentos, lancamentos, mes) {
  const c = (v) => efCentavos(v);
  const ext = { debitos: 0, creditos: 0, aplicacoes: 0, resgates: 0, linhas: 0 };
  for (const m of movimentos || []) {
    if (!m || mesDoMovimento(m) !== String(mes)) continue;
    const v = Number(m.valor) || 0;
    if (!v) continue;
    if (!efEhMovimento(m.historico)) {
      if (efEhAplicacaoFinanceira(m.historico)) { if (v < 0) ext.aplicacoes -= v; else ext.resgates += v; }
      continue;
    }
    ext.linhas++;
    if (v < 0) ext.debitos -= v; else ext.creditos += v;
  }
  const base = { saidas: 0, entradas: 0, rendimento: 0, irAplicacao: 0, linhas: 0 };
  const lista = [];
  for (const l of lancamentos || []) {
    if (!l || String(l.competencia) !== String(mes)) continue;
    if (compraNoCartaoDoEscritorio(l)) continue;           // no banco quem aparece é a fatura
    const v = Number(l.valor) || 0;
    if (!v) continue;
    if (ehRendimentoDaAplicacao(l)) { base.rendimento += v; continue; }
    if ((l.origem || {}).tipo === "rendimento" && (l.origem || {}).parte === "ir-iof") { base.irAplicacao += v; continue; }
    if (!efPassouPeloBanco(l)) continue;                   // não passou pelo banco (custo e reserva da engenharia)
    const conta = contaEscritorio(l.contaId);
    const g = conta && grupoEscritorio(conta.grupo);
    const sinalConta = g && g.sinal ? g.sinal : 1;
    const entra = (sinalConta > 0) === (v > 0);           // estorno (valor negativo) vai ao contrário
    base.linhas++;
    if (entra) base.entradas += Math.abs(v); else base.saidas += Math.abs(v);
    lista.push({ l, entra, valor: c(Math.abs(v)) });
  }
  for (const k in ext) ext[k] = k === "linhas" ? ext[k] : c(ext[k]);
  for (const k in base) base[k] = k === "linhas" ? base[k] : c(base[k]);
  const difDebito = c(base.saidas - ext.debitos);
  const difCredito = c(base.entradas - ext.creditos);
  const desvio = c(difCredito - difDebito);
  const bate = Math.abs(desvio) < 0.01;
  // um valor do lado errado: entrou como saída (ou o contrário) — afasta 2V
  const metade = c(Math.abs(desvio) / 2);
  const suspeitos = bate ? [] : lista.filter((x) => Math.abs(x.valor - metade) < 0.01 || Math.abs(x.valor - Math.abs(desvio)) < 0.01)
    .map((x) => ({ ...x.l, _lado: x.entra ? "entrada" : "saída" }));
  return { extrato: ext, base, difDebito, difCredito, desvio, bate,
    foraDoExtrato: bate ? difDebito : null, suspeitos };
}

// A aplicação pelo caminho dela: o saldo anterior + o que foi aplicado − o
// que foi resgatado é o que estaria lá sem rendimento; o informado menos
// isso é o rendimento. Tem que bater com banco + aplicação − calculado.
function rendimentoPelaAplicacao(saldoAnterior, aplicacoes, resgates, saldoAtual) {
  if (saldoAnterior == null || saldoAtual == null) return null;
  const principal = efCentavos(Number(saldoAnterior) + (Number(aplicacoes) || 0) - (Number(resgates) || 0));
  return { principal, rendimento: efCentavos(Number(saldoAtual) - principal) };
}
function extratosComArquivo(extratos, movimentos, origem, agora, opcoes) {
  const atuais = (extratos && typeof extratos === "object") ? extratos : {};
  // a linha de outra conta guarda o id com a conta na frente (ver comIdsDaContaBancaria)
  const doArquivo = comIdsDaContaBancaria(extratoParaGuardar(movimentos || []), (opcoes || {}).contaId);
  const fechamentos = (opcoes || {}).fechamentos;
  // Só substitui o mês que o arquivo traz de verdade (com movimento). O
  // extrato de outubro começa com o "SALDO ANTERIOR" de 30/09: essa linha
  // sozinha não pode apagar o setembro inteiro que já estava guardado —
  // ela só se junta a ele.
  const valido = (x) => /^\d{4}-\d{2}$/.test(x);
  const comMovimento = doArquivo.filter((m) => efEhMovimento(m.historico));
  const mesesDoArquivo = [...new Set(comMovimento.map(mesDoMovimento).filter(valido))];
  // Mês fechado já conferiu com o banco: o guardado dele não muda. A tela
  // avisa (`fechados`) em vez de trocar as linhas por baixo do fechamento.
  const fechados = mesesDoArquivo.filter((m) => mesEstaFechado(m, fechamentos));
  const meses = mesesDoArquivo.filter((m) => fechados.indexOf(m) < 0);
  const soSaldo = [...new Set(doArquivo.map(mesDoMovimento).filter(valido))]
    .filter((x) => mesesDoArquivo.indexOf(x) < 0 && !mesEstaFechado(x, fechamentos));
  // E dentro do mês, só os DIAS que o arquivo cobre (do primeiro ao último
  // movimento dele): o "últimos 30 dias" de 25/09 a 03/10 apagava o 1º a 24
  // de setembro que já estava guardado. O resto do mês fica como estava.
  const dias = comMovimento.map((m) => String(m.data || "").slice(0, 10)).filter(Boolean).sort();
  const ini = dias[0] || "", fim = dias[dias.length - 1] || "";
  const dia = (m) => String((m && m.data) || "").slice(0, 10);
  const cobre = (m) => meses.indexOf(mesDoMovimento(m)) >= 0 && dia(m) >= ini && dia(m) <= fim;
  const novos = {};
  for (const [k, v] of Object.entries(atuais)) {
    const sobra = ((v && v.movimentos) || []).filter((m) => !cobre(m));
    novos[k] = { ...v, movimentos: sobra };
  }
  for (const mes of meses) {
    // a linha do arquivo fora dos dias cobertos (o saldo do dia anterior)
    // só entra se ainda não estiver guardada
    const ja = new Set(Object.values(novos).flatMap((v) => ((v && v.movimentos) || []).map((m) => m.id)));
    const entram = doArquivo.filter((m) => mesDoMovimento(m) === mes && (cobre(m) || !ja.has(m.id)));
    novos[mes] = { ...(novos[mes] || {}), origem: origem || "", atualizadoEm: agora || new Date().toISOString(),
      movimentos: (((novos[mes] || {}).movimentos) || []).concat(entram)
        .sort((x, y) => String(x.data).localeCompare(String(y.data))),
      ignorados: ((novos[mes] || {}).ignorados) || {} };
  }
  for (const mes of soSaldo) {
    const ja = new Set(Object.values(novos).flatMap((v) => ((v && v.movimentos) || []).map((m) => m.id)));
    const juntar = doArquivo.filter((m) => mesDoMovimento(m) === mes && !ja.has(m.id));
    if (!juntar.length) continue;
    const atual = novos[mes] || { origem: origem || "", atualizadoEm: agora || new Date().toISOString(), movimentos: [], ignorados: {} };
    novos[mes] = { ...atual, movimentos: ((atual.movimentos) || []).concat(juntar) };
  }
  return { extratos: novos, meses, fechados };
}
// O arquivo é desta conta? Um extrato novo SUBSTITUI os dias que ele cobre —
// o de outra conta (a Cora solta na aba do Sicoob) apagava as linhas do
// Sicoob desses dias. Sinal de outra conta: nos dias do arquivo já havia
// linhas guardadas e nenhuma delas aparece no arquivo.
function arquivoPareceDeOutraConta(extratos, movimentos) {
  const doArquivo = (movimentos || []).filter((m) => m && efEhMovimento(m.historico));
  const dias = doArquivo.map((m) => String(m.data || "").slice(0, 10)).filter(Boolean).sort();
  if (!dias.length) return { outra: false, guardados: 0 };
  const ini = dias[0], fim = dias[dias.length - 1];
  const vistos = new Set(), guardados = [];
  for (const v of Object.values(extratos || {})) {
    for (const m of ((v && v.movimentos) || [])) {
      if (!m || vistos.has(m.id) || !efEhMovimento(m.historico)) continue;
      vistos.add(m.id);
      const d = String(m.data || "").slice(0, 10);
      if (d >= ini && d <= fim) guardados.push(m);
    }
  }
  const comuns = guardados.filter((g) => doArquivo.some((m) => efMesmaLinhaDoBanco(g.id, m.id)));
  return { outra: guardados.length >= 2 && comuns.length === 0, guardados: guardados.length };
}

// De qual conta é o arquivo, pelo CONTEÚDO: a conta cujo extrato guardado
// tem linhas iguais às do arquivo. Sem linha em comum com nenhuma, não dá
// para saber (null) — fica na aba aberta.
function contaDoArquivoPeloConteudo(fin, contas, movimentos) {
  let melhor = null, mais = 0;
  for (const c of contas || []) {
    const ids = comIdsDaContaBancaria(movimentos || [], c.id).filter((m) => m && efEhMovimento(m.historico)).map((m) => m.id);
    if (!ids.length) continue;
    const vistos = new Set();
    let comuns = 0;
    for (const v of Object.values(extratosDaContaBancaria(fin, c.id))) {
      for (const g of ((v && v.movimentos) || [])) {
        if (!g || vistos.has(g.id)) continue;
        vistos.add(g.id);
        if (ids.some((id) => efMesmaLinhaDoBanco(g.id, id))) comuns++;
      }
    }
    if (comuns > mais) { mais = comuns; melhor = c.id; }
  }
  return melhor;
}

// As linhas do mês, de onde estiverem guardadas (sem repetir).
function movimentosGuardadosDoMes(extratos, mes) {
  const vistos = new Set();
  const saida = [];
  for (const v of Object.values(extratos || {})) {
    for (const m of (v && v.movimentos) || []) {
      if (!m || mesDoMovimento(m) !== String(mes) || vistos.has(m.id)) continue;
      vistos.add(m.id); saida.push(m);
    }
  }
  return saida.sort((a, b) => String(a.data).localeCompare(String(b.data)));
}
function ignoradosGuardados(extratos) {
  const r = {};
  for (const v of Object.values(extratos || {})) Object.assign(r, (v && v.ignorados) || {});
  return r;
}
// Marca ou desmarca uma linha como "não é lançamento", sem duplicar a marca.
function extratosComIgnorado(extratos, mes, id, motivo, agora) {
  const novos = { ...(extratos || {}) };
  let tirou = false;
  for (const [k, v] of Object.entries(novos)) {
    if (v && v.ignorados && v.ignorados[id]) {
      const ig = { ...v.ignorados }; delete ig[id];
      novos[k] = { ...v, ignorados: ig }; tirou = true;
    }
  }
  if (tirou) return novos;
  const doMes = novos[mes] || { movimentos: [] };
  novos[mes] = { ...doMes, ignorados: { ...(doMes.ignorados || {}), [id]: { motivo: motivo || "não é lançamento", em: agora || new Date().toISOString() } } };
  return novos;
}

// O saldo do banco no fim do mês, lido do próprio extrato: a última linha
// "SALDO" do mês. Poupa digitar o número que o arquivo já traz.
function saldoDoExtratoNoMes(movimentos, mes) {
  const doMes = (movimentos || []).filter((m) => m && String(m.data || "").slice(0, 7) === String(mes)
    && /^s\s*a\s*l\s*d\s*o/.test(efSemAcento(m.historico || "")) && !/bloquead/.test(efSemAcento(m.historico || ""))
    && Number.isFinite(Number(m.valor)));
  if (!doMes.length) return null;
  const ultimo = doMes.slice().sort((a, b) => String(a.data).localeCompare(String(b.data)) || (a.linha || 0) - (b.linha || 0)).pop();
  return Math.round((Number(ultimo.valor) || 0) * 100) / 100;
}

// A "assinatura" de quem recebeu ou pagou, para reconhecer a mesma linha no
// mês seguinte: o CPF/CNPJ (mesmo mascarado, ***.144.048-**) e as palavras
// do histórico sem números, datas e o jargão do banco.
function documentoDoHistorico(historico) {
  const h = String(historico || "");
  const cnpj = /(\d{2}\.?\d{3}\.?\d{3}[\s/]?\d{4}-?\d{2})/.exec(h);
  if (cnpj) return cnpj[1].replace(/\D/g, "");
  const cpf = /\*{3}\.?(\d{3})\.?(\d{3})-?\*{2}/.exec(h) || /(\d{3})\.(\d{3})\.(\d{3})-(\d{2})/.exec(h);
  return cpf ? cpf.slice(1).join("") : "";
}

const EF_PALAVRAS_DO_BANCO = new Set(["pix", "emitido", "recebido", "outra", "if", "mesma", "pagamento", "transferencia",
  "ted", "doc", "deb", "debito", "cred", "credito", "conv", "tit", "compe", "nome", "cpf", "cnpj", "ag", "conta"]);
function chaveDoHistorico(historico) {
  return efSemAcento(historico || "").replace(/[^a-z\s]/g, " ").split(/\s+/)
    .filter((w) => w.length > 1 && !EF_PALAVRAS_DO_BANCO.has(w)).join(" ").trim();
}

// O que já se lançou de uma linha igual vira a sugestão desta: a conta, a
// unidade, o cliente/obra e o fornecedor do último lançamento com o mesmo
// CPF/CNPJ no histórico — ou, sem documento, com o mesmo histórico.
function sugestaoDoExtrato(movimento, lancamentos) {
  const m = movimento || {};
  const doc = documentoDoHistorico(m.historico);
  const chave = chaveDoHistorico(m.historico);
  const lado = Number(m.valor) < 0 ? -1 : 1;
  const quando = (l) => String(l.criadoEm || l.lancadoEm || "");
  // só a linha do banco ensina: as partes fora do banco de um recebimento
  // (engenharia em Parceiros, a reserva) têm o mesmo histórico, mas não são
  // a escolha de quem lançou
  const lista = (lancamentos || []).filter((l) => l && l.historicoBanco && l.contaId && l.contaBanco !== "nao"
      && !(l.origem && l.origem.parte && l.origem.parte !== "recebido"))
    .slice().sort((a, b) => quando(b).localeCompare(quando(a)));
  const ladoDe = (l) => {
    const c = contaEscritorio(l.contaId); const g = c && grupoEscritorio(c.grupo);
    return g ? (g.sinal < 0 ? -1 : 1) * ((Number(l.valor) || 0) < 0 ? -1 : 1) : 0;
  };
  const mesmoLado = (l) => !ladoDe(l) || ladoDe(l) === lado;
  // O CPF mascarado do Pix às vezes é o de quem PAGA (o próprio titular), e
  // aparece igual em pagamentos a lojas diferentes. Documento que já foi de
  // mais de um fornecedor não identifica ninguém: não vale como pista.
  const comDoc = doc ? lista.filter((l) => mesmoLado(l) && documentoDoHistorico(l.historicoBanco) === doc) : [];
  const docUnico = new Set(comDoc.map((l) => efSemAcento(l.fornecedorId || l.fornecedor || l.contaId))).size === 1;
  // "DEB.TIT.COMPE EFETIVADO" é todo boleto: a chave só com jargão do banco
  // não identifica ninguém e não ensina nada.
  const chaveBoa = chave && !efChaveGenerica(chave);
  const iguais = docUnico && comDoc.length ? comDoc
    : chaveBoa ? lista.filter((l) => mesmoLado(l) && chaveDoHistorico(l.historicoBanco) === chave) : [];
  if (!iguais.length) return null;
  const achado = iguais[0];
  const porDocumento = !!doc && documentoDoHistorico(achado.historicoBanco) === doc;
  // Só se copia o que foi SEMPRE igual nas linhas iguais de antes. O CNPJ
  // que já foi para Utensílios e para Taxas não vira "Lançar assim" numa
  // das duas (a última acertava metade das vezes): as contas por que ele já
  // passou viram opções de um clique, a mais provável primeiro.
  const r = efCamposConstantes(iguais, achado);
  // O que veio de uma obra (pela ponte) se relança pela obra: a sugestão
  // abre o formulário, nunca vira lançamento direto no plano do escritório.
  if (r.contaId) return { campos: r, de: achado, porDocumento, daObra: !!achado.origem, vezes: iguais.length };
  const v = Math.abs(Number(m.valor) || 0);
  const grupos = new Map();
  for (const l of iguais) { const k = EF_MESMA_ESCOLHA[l.contaId] || l.contaId; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(l); }
  const opcoes = [...grupos.entries()].map(([contaId, ls]) => ({
    contaId, vezes: ls.length, de: ls[0], daObra: !!ls[0].origem, campos: efCamposConstantes(ls, ls[0]),
    perto: Math.min(...ls.map((l) => Math.abs(Math.abs(Number(l.valor) || 0) - v))) }))
    // o valor mais perto do desta linha acerta mais que a mais frequente
    // (65% contra 52% no histórico do escritório); empate, a mais usada
    .sort((a, b) => (a.perto - b.perto) || (b.vezes - a.vezes))
    .slice(0, 3);
  return { campos: r, de: achado, porDocumento, daObra: false, vezes: iguais.length, opcoes };
}
const EF_CAMPOS_DA_LINHA = ["contaId", "unidadeId", "cliente", "clienteId", "empreendimentoId", "projeto", "obraId", "fornecedor", "fornecedorId"];
// Contas que são a mesma escolha: o pagamento ao engenheiro foi lançado em
// Parceiros e o VICKE o passou para a Reserva engenharia (comoPagamentoDaReserva
// decide de novo a cada lançamento) — não é conta "variada".
const EF_MESMA_ESCOLHA = { res_engenharia: "parceiros" };
function efCamposConstantes(lista, base) {
  const r = {};
  for (const k of EF_CAMPOS_DA_LINHA) {
    const vals = new Set((lista || []).map((l) => (l && l[k] != null ? String(k === "contaId" ? (EF_MESMA_ESCOLHA[l[k]] || l[k]) : l[k]) : "")));
    if (vals.size === 1 && base && base[k] != null && base[k] !== "") r[k] = base[k];
  }
  return r;
}
const EF_JARGAO_DO_BANCO = new Set(["efetivado", "efetivada", "realizada", "realizado", "recebimento", "fav", "dep", "transf",
  "contas", "dif", "titular", "cheque", "bloq", "saque", "pagto", "pgto", "boleto", "liquidacao", "cobranca", "automatico",
  "sicoob", "cora", "itau", "bradesco", "santander", "caixa", "inter", "nubank"]);
function efChaveGenerica(chave) {
  return !String(chave || "").split(" ").some((w) => w.length >= 3 && !EF_JARGAO_DO_BANCO.has(w) && !EF_PALAVRAS_DO_BANCO.has(w));
}

// ── A conta de costume ──────────────────────────────────────────
// O que já foi lançado do mesmo fornecedor (ou da mesma linha do banco, ou
// com a mesma descrição) diz em que conta essa despesa costuma ir. Se a
// conta escolhida agora é outra, o formulário avisa — só avisa: quem lança
// decide. Precisa de pelo menos 2 lançamentos e 60% deles na mesma conta.
function efChaveDaDescricao(t) {
  return efPalavras(t, 4).filter((w) => !EF_PALAVRAS_DO_BANCO.has(w)).slice(0, 4).join(" ");
}
function contaDeCostume(f, lancamentos) {
  const x = f || {};
  if (!x.contaId || x.contaFonte === "obra") return null;
  const atual = contaEscritorio(x.contaId);
  if (!atual || atual.interna) return null;
  const forn = String(x.fornecedor || "").trim();
  const fornValido = forn && forn !== EF_FORNECEDOR_OUTROS;
  const chaveBanco = chaveDoHistorico(x.historicoBanco);
  const chaveDesc = efChaveDaDescricao(x.descricao);
  const base = (lancamentos || []).filter((l) => l && l.contaId && l.id !== x.id && (l.origem || {}).tipo !== "fatura"
    && contaEscritorio(l.contaId) && !contaEscritorio(l.contaId).interna);
  const regras = [
    ["fornecedor", x.fornecedorId ? (l) => l.fornecedorId === x.fornecedorId
      : fornValido ? (l) => efSemAcento(l.fornecedor || "") === efSemAcento(forn) : null],
    ["banco", chaveBanco ? (l) => !!l.historicoBanco && chaveDoHistorico(l.historicoBanco) === chaveBanco : null],
    ["descricao", chaveDesc ? (l) => efChaveDaDescricao(l.descricao) === chaveDesc : null],
  ];
  for (const [por, bate] of regras) {
    if (!bate) continue;
    const iguais = base.filter(bate);
    if (iguais.length < 2) continue;
    const cont = {};
    for (const l of iguais) cont[l.contaId] = (cont[l.contaId] || 0) + 1;
    const d = efDominante(cont, 2);
    if (!d) return null;                   // sem costume claro: nada a dizer
    if (d.chave === x.contaId) return null; // está na conta de sempre
    const conta = contaEscritorio(d.chave);
    if (!conta) return null;
    const nome = por === "fornecedor" ? (x.fornecedor || (iguais[0] || {}).fornecedor || "")
      : por === "banco" ? String(x.historicoBanco || "").slice(0, 40) : String(x.descricao || "").trim();
    return { contaId: d.chave, conta, vezes: d.vezes, total: d.total, por, nome };
  }
  return null;
}

// ── O palpite: quando não há linha igual para copiar ────────────
// Lê o histórico do banco e o que já foi lançado (no escritório e nas
// obras) e propõe o resto do lançamento, com o porquê de cada campo:
//  - a CONTA da obra pela palavra no extrato ("empreiteiro", "pedreiro",
//    "frete", "eletricista"...);
//  - a OBRA pelo nome citado ("Jacarezinho"); citada mais de uma, fica a
//    que tem pagamentos dessa conta (ou desse fornecedor);
//  - o FORNECEDOR pelo nome no extrato ("SANEPAR") ou, sem nome, pelo
//    histórico: quem recebe quase todos os pagamentos dessa conta nessa obra;
//  - e o caminho de volta: fornecedor conhecido traz a conta e a obra em
//    que ele costuma entrar.
// Só propõe. Nada disso lança sozinho: o formulário abre preenchido e a
// pessoa confere.
const EF_PALAVRAS_GENERICAS = new Set(["material", "materiais", "outros", "outras", "diversos", "taxas", "servicos",
  "adicionais", "construcao", "comercio", "ltda", "loja", "casa", "obra", "obras", "equipamentos", "geral", "compra",
  "compras", "pagamento", "pagamentos", "empresa", "industria", "distribuidora", "mercado", "deposito", "modulo",
  "lotes", "infraestrutura", "alvara", "reforma", "eireli", "epp", "me", "sa", "aluguel", "locacao", "receita",
  "conta", "contas", "vale", "sobre", "escritorio", "reembolso", "reembolsos", "retirada", "transf"]);
function efPalavras(t, min) {
  return efSemAcento(t).replace(/[^a-z0-9]+/g, " ").split(" ")
    .filter((w) => w.length >= (min || 4) && !/^\d+$/.test(w) && !EF_PALAVRAS_GENERICAS.has(w));
}
function efTextoTem(alvo, w) {
  if (alvo.indexOf(" " + w + " ") >= 0) return true;
  // singular/plural: "pedreiros" no plano, "pedreiro" no extrato
  if (w.endsWith("s") && alvo.indexOf(" " + w.slice(0, -1) + " ") >= 0) return true;
  return alvo.indexOf(" " + w + "s ") >= 0;
}
// O favorecido gravado na conta ("Carlos Trindade - Empreiteiro") é o
// fornecedor do cadastro ("Carlos Trindade")?
function efMesmoFornecedor(nomeCadastro, favorecido) {
  const a = efPalavras(nomeCadastro, 3);
  if (!a.length) return false;
  const alvo = " " + efSemAcento(favorecido).replace(/[^a-z0-9]+/g, " ") + " ";
  return a.every((w) => alvo.indexOf(" " + w + " ") >= 0);
}
function efDominante(contagem, minimo, ignorar) {
  const todos = Object.entries(contagem);
  const total = todos.reduce((t, x) => t + x[1], 0);
  // o que não pode ganhar ("Outros") ainda conta no total
  const lista = todos.filter((x) => x[0] !== ignorar).sort((x, y) => y[1] - x[1]);
  if (!lista.length || lista[0][1] < (minimo || 2) || lista[0][1] / total < 0.6) return null;
  return { chave: lista[0][0], vezes: lista[0][1], total };
}

function efSemCategoria(nome) {
  const t = String(nome || "");
  const i = t.indexOf(" - ");
  return i > 0 ? t.slice(i + 3) : t;
}
const EF_DF_CACHE = typeof WeakMap !== "undefined" ? new WeakMap() : null;
function efFrequenciaNoCatalogo(insumos) {
  if (EF_DF_CACHE && EF_DF_CACHE.has(insumos)) return EF_DF_CACHE.get(insumos);
  const df = new Map();
  for (const ins of insumos || []) {
    if (!ins) continue;
    for (const w of new Set(efPalavras(ins.nome, 5))) df.set(w, (df.get(w) || 0) + 1);
  }
  if (EF_DF_CACHE) EF_DF_CACHE.set(insumos, df);
  return df;
}

function palpiteDoExtrato(movimento, ctx) {
  const m = movimento || {}, c = ctx || {};
  if (!(Number(m.valor) < 0)) return null;      // por ora, só o que SAI (custos)
  const texto = String(m.historico || "");
  const alvo = " " + efSemAcento(texto).replace(/[^a-z0-9]+/g, " ") + " ";
  const obras = (c.obras || []).filter((o) => o && o.id);
  const clientes = c.clientes || [];
  const fornecedores = (c.fornecedores || []).filter((f) => f && f.nome && f.ativo !== false);
  const plano = (c.plano || (typeof PLANO_CONTAS !== "undefined" ? PLANO_CONTAS : []))
    .filter((x) => x && x.grupo !== "receitas" && x.grupo !== "excluidas");
  const motivos = [];

  // 1. o fornecedor pelo CNPJ/CPF inteiro no extrato, ou pelo nome escrito
  let forn = null;
  let melhor = 0;
  const docs = (texto.match(/\d[\d.\/\s-]{9,20}\d/g) || []).map((x) => x.replace(/\D/g, "")).filter((x) => x.length === 11 || x.length === 14);
  if (docs.length) {
    const doDoc = fornecedores.filter((f) => docs.indexOf(String(f.cnpjCpf || "").replace(/\D/g, "")) >= 0);
    if (doDoc.length === 1) { forn = doDoc[0]; motivos.push(`fornecedor ${forn.nome}: o CNPJ/CPF do extrato é o do cadastro`); }
  }
  for (const f of forn ? [] : fornecedores) {
    if (f.nome === EF_FORNECEDOR_OUTROS) continue;
    const ws = efPalavras(f.nome, 4).slice(0, 3);
    if (!ws.length || !ws.every((w) => efTextoTem(alvo, w))) continue;
    const peso = ws.join("").length;
    if (peso > melhor) { melhor = peso; forn = f; }
  }
  if (forn && !motivos.length) motivos.push(`fornecedor ${forn.nome}: o nome está no extrato`);

  // contas gravadas nas obras, para contar o histórico
  const contasDe = (o) => (o.contasPagar || []).filter(Boolean);
  // obras citadas pelo nome; o nome inteiro ("Jacarezinho Módulo 1") vale
  // mais que uma palavra dele ("Jacarezinho", que é de seis obras)
  const citadas = obras.map((o) => {
    const inteiro = efSemAcento(o.nome).replace(/[^a-z0-9]+/g, " ").trim();
    const bate = efPalavras(o.nome, 4).filter((w) => efTextoTem(alvo, w)).length;
    return { o, bate: bate + (bate && inteiro && alvo.indexOf(" " + inteiro + " ") >= 0 ? 10 : 0) };
  }).filter((x) => x.bate > 0);

  // 2. a conta da obra pela palavra. Mais de uma palavra bate ("conta de
  // água da casa dos pedreiros")? Fica a conta que essas obras já usam;
  // empate, a palavra mais longa.
  const candidatas = [];
  for (const ct of plano) {
    const w = efPalavras(ct.nome, 4).find((x) => efTextoTem(alvo, x));
    if (w) candidatas.push({ ct, w });
  }
  const baseHist = citadas.length ? citadas.map((x) => x.o) : obras;
  const usos = (ct) => baseHist.reduce((t, o) => t + contasDe(o).filter((x) => x.contaId === ct.id).length, 0);
  candidatas.sort((a, b) => (usos(b.ct) - usos(a.ct)) || (b.w.length - a.w.length));
  let conta = candidatas.length ? candidatas[0].ct : null;
  if (conta) motivos.push(`conta ${conta.nome}: a palavra “${candidatas[0].w}” está no extrato`);
  const ehDoForn = (x, f) => !!f && (x.prestadorId === f.id || efMesmoFornecedor(f.nome, x.favorecido));

  // 3. fornecedor conhecido, conta não: a conta em que ele costuma entrar
  if (forn && !conta) {
    const cont = {};
    for (const o of obras) for (const x of contasDe(o)) if (ehDoForn(x, forn) && x.contaId) cont[x.contaId] = (cont[x.contaId] || 0) + 1;
    const d = efDominante(cont, 2);
    const ct = d && plano.find((x) => x.id === d.chave);
    if (ct) { conta = ct; motivos.push(`conta ${ct.nome}: ${d.vezes} de ${d.total} pagamentos a ${forn.nome}`); }
  }

  // 3b. nem palavra de conta nem fornecedor: o item do catálogo citado
  // ("cimento", "areia", "vibrador") diz a conta — a do item, ou Material
  // Só com obra citada no extrato (uma retirada de sócio não é material de
  // obra), e só com palavra que distingue o item: o prefixo de categoria
  // ("Elétrica - ", "Ferramentas - ") e a palavra que aparece em muitos
  // itens não dizem nada.
  if (!conta && citadas.length && (c.insumos || []).length) {
    const deObra = new Set(obras.flatMap((o) => efPalavras(o.nome, 4)));
    const df = efFrequenciaNoCatalogo(c.insumos);
    let achou = null; melhor = 0;
    for (const ins of c.insumos) {
      if (!ins || ins.ativo === false) continue;
      for (const nome of [efSemCategoria(ins.nome)].concat(ins.aliases || [])) {
        const ws = efPalavras(nome, 5).filter((w) => !deObra.has(w) && !EF_PALAVRAS_DO_BANCO.has(w) && (df.get(w) || 0) <= 12);
        const bate = ws.filter((w) => efTextoTem(alvo, w));
        const peso = bate.join("").length;
        if (peso > melhor) { melhor = peso; achou = { ins, w: bate[0] }; }
      }
    }
    const ct = achou && plano.find((x) => x.id === (achou.ins.contaPadrao || "material"));
    if (ct) { conta = ct; motivos.push(`conta ${ct.nome}: “${achou.w}” é do item ${achou.ins.nome} do catálogo`); }
  }

  // 4. a obra: citada no extrato; entre as citadas, a que tem essa conta
  const pontos = (o) => {
    const cs = contasDe(o);
    return {
      conta: conta ? cs.filter((x) => x.contaId === conta.id).length : 0,
      forn: forn ? cs.filter((x) => ehDoForn(x, forn)).length : 0,
      ultima: cs.reduce((u, x) => { const d = String(x.pagoEm || x.vencimento || ""); return d > u ? d : u; }, ""),
    };
  };
  // o nome inteiro citado manda; depois, o histórico
  const ordem = (a, b) => (Math.floor(b.bate / 10) - Math.floor(a.bate / 10)) || (b.p.forn - a.p.forn) || (b.p.conta - a.p.conta)
    || (b.bate - a.bate) || b.p.ultima.localeCompare(a.p.ultima);
  let obra = null;
  if (citadas.length) {
    const lista = citadas.map((x) => ({ ...x, p: pontos(x.o) })).sort(ordem);
    const [a, b] = lista;
    const decide = !b || a.bate > b.bate || a.p.forn > b.p.forn || a.p.conta > b.p.conta;
    if (decide) {
      obra = a.o;
      const pq = a.p.forn ? `é onde estão os pagamentos a ${forn.nome}`
        : a.p.conta ? `é onde estão os pagamentos de ${conta.nome}` : "o nome está no extrato";
      motivos.push(`obra ${obra.nome}: ${citadas.length > 1 ? "citada no extrato e " : ""}${pq}`);
    }
  } else if (forn || conta) {
    // nenhuma citada: a obra onde esse fornecedor (ou essa conta) mais aparece
    const cont = {};
    for (const o of obras) { const p = pontos(o); const n = forn ? p.forn : 0; if (n) cont[o.id] = n; }
    const d = efDominante(cont, 2);
    if (d) { obra = obras.find((o) => o.id === d.chave); motivos.push(`obra ${obra.nome}: ${d.vezes} de ${d.total} pagamentos a ${forn.nome}`); }
  }

  // 5. conta e obra conhecidas, fornecedor não: quem recebe essa conta nessa obra
  let fornTexto = "";
  if (!forn && conta) {
    const fonte = obra ? [obra] : obras;
    const cont = {};
    for (const o of fonte) for (const x of contasDe(o)) {
      if (x.contaId !== conta.id) continue;
      const nome = String(x.favorecido || "").trim() || (fornecedores.find((f) => f.id === x.prestadorId) || {}).nome || "";
      if (nome) cont[nome] = (cont[nome] || 0) + 1;
    }
    const d = efDominante(cont, 2, EF_FORNECEDOR_OUTROS);
    if (d) {
      forn = fornecedores.find((f) => efMesmoFornecedor(f.nome, d.chave)) || null;
      if (!forn) fornTexto = d.chave;
      motivos.push(`fornecedor ${forn ? forn.nome : d.chave}: ${d.vezes} de ${d.total} pagamentos de ${conta.nome}${obra ? " nesta obra" : ""}`);
    }
  }

  const campos = {};
  if (obra && conta) {
    const cli = clientes.find((x) => x && x.id === obra.clienteId) || null;
    const emp = typeof ehEmpreendimento === "function" ? ehEmpreendimento(cli) : !!(cli && cli.servicos && cli.servicos.empreendimento);
    Object.assign(campos, {
      unidadeId: emp ? "empreendimento" : "gestao_obras", contaFonte: "obra", contaId: conta.id,
      clienteId: cli ? cli.id : "", cliente: cli ? cli.nome : "", empreendimentoId: emp && cli ? cli.id : "",
      obraIdAlvo: obra.id, projeto: obra.nome || "",
    });
  }
  if (forn) { campos.fornecedorId = forn.id; campos.fornecedor = forn.nome; }
  else if (fornTexto) campos.fornecedor = fornTexto;
  if (!Object.keys(campos).length) return null;
  return { campos, motivos, naObra: campos.contaFonte === "obra" };
}

// A sugestão que a fila mostra e o formulário abre: a linha igual do mês
// passado manda; o palpite completa o que ela não diz — ou propõe tudo,
// quando não há linha igual (ou a igual veio de uma obra pela ponte, que não
// diz a conta da obra). O "✓ Lançar assim" continua só para a linha igual.
function sugestaoCompletaDoExtrato(movimento, lancamentos, ctx) {
  const est = sugestaoDeEstorno(movimento, lancamentos, ctx);
  if (est) return est;
  const naObra = contaDaObraParaALinha(movimento, lancamentos, ctx);
  if (naObra) return naObra;
  const parcelaProj = parcelaDeProjetoParaALinha(movimento, lancamentos, ctx);
  if (parcelaProj) return parcelaProj;
  const exato = sugestaoDoExtrato(movimento, lancamentos);
  const p = palpiteDoExtrato(movimento, { ...(ctx || {}), lancamentos });
  if (!p) return exato;
  if (exato && !exato.daObra) {
    const campos = { ...exato.campos };
    const doForn = !campos.fornecedorId && !(campos.fornecedor && campos.fornecedor !== EF_FORNECEDOR_OUTROS);
    if (doForn && (p.campos.fornecedorId || p.campos.fornecedor)) {
      if (p.campos.fornecedorId) campos.fornecedorId = p.campos.fornecedorId;
      campos.fornecedor = p.campos.fornecedor;
      return { ...exato, campos, motivos: p.motivos.filter((x) => /^fornecedor /.test(x)) };
    }
    return exato;
  }
  const campos = p.naObra ? { ...p.campos } : { ...((exato && exato.campos) || {}), ...p.campos };
  return { campos, de: exato ? exato.de : null, porDocumento: false, daObra: p.naObra || !!(exato && exato.daObra),
    palpite: true, motivos: p.motivos };
}

// O formulário de uma linha do banco, como ele abre na fila: data e valor do
// banco, competência = o mês que está sendo fechado, e o que a última linha
// igual ensinou. A data em que entrou no sistema é carimbada ao gravar.
function lancamentoDaLinhaDoExtrato(movimento, mes, sugestao) {
  const m = movimento || {};
  const base = lancamentoDoExtrato(m);
  return {
    ...base,
    competencia: /^\d{4}-\d{2}$/.test(String(mes)) ? String(mes) : base.competencia,
    valor: String(Math.abs(Number(m.valor) || 0).toFixed(2)).replace(".", ","),
    // o lado do banco (entrou ou saiu): é ele que diz se a conta escolhida
    // recebe um lançamento comum ou um estorno
    sinalDoBanco: Number(m.valor) < 0 ? -1 : 1,
    extratoId: m.id || "",
    historicoBanco: m.historico || "",
    // "Pix", "TED", "Tarifa" na coluna do documento do banco não é número de
    // papel: o campo é da nota ou do boleto.
    documento: /\d/.test(String(m.documento || "")) ? String(m.documento) : "",
    cliente: "", projeto: "", fornecedor: "", observacao: "",
    ...((sugestao && sugestao.campos) || {}),
    unidadeId: ((sugestao && sugestao.campos) || {}).unidadeId || "escritorio",
    // receita não tem fornecedor, nem quando a linha igual de antes tinha
    ...(contaDeEntradaNoEscritorio(((sugestao && sugestao.campos) || {}).contaId) ? { fornecedor: "", fornecedorId: "" } : {}),
  };
}

// ── Estorno ─────────────────────────────────────────────────────
// Dinheiro que SAI do banco numa conta de entrada — a receita de gestão
// devolvida ao cliente — não é despesa nova nem receita: é estorno. Entra na
// própria conta com valor negativo, no mês em que o dinheiro voltou; o mês
// em que a receita entrou (já fechado) não muda. O mesmo vale ao contrário:
// entrada numa conta de despesa (a loja devolveu) abate a despesa.
function ehEstornoNaConta(contaId, sinalDoBanco) {
  const c = contaEscritorio(contaId);
  const g = c && grupoEscritorio(c.grupo);
  if (!g || !sinalDoBanco) return false;
  return (g.sinal < 0 ? -1 : 1) !== (Number(sinalDoBanco) < 0 ? -1 : 1);
}

function comSinalDeEstorno(l) {
  if (!l) return l;
  const { sinalDoBanco, ...resto } = l;
  const v = Math.round(Math.abs(efValorDoCampo(l.valor)) * 100) / 100;
  // já passou por aqui (o sinal do banco saiu e o estorno ficou negativo):
  // uma segunda passada não pode desfazer o estorno
  if (sinalDoBanco == null && l.estorno && efValorDoCampo(l.valor) < 0) return { ...resto, valor: -v, estorno: true };
  if (!ehEstornoNaConta(l.contaId, sinalDoBanco)) return { ...resto, valor: v };
  return { ...resto, valor: -v, estorno: true };
}

// Um clique: a linha igual à do mês passado vai com a mesma classificação,
// sem abrir o formulário. Só quando a sugestão basta — conta do escritório,
// cliente/obra que a conta pede, mês aberto. Senão, devolve o porquê e a
// tela abre o formulário.
function lancamentoRapidoDoExtrato(movimento, mes, sugestao, fechamentos, obras, lancamentos) {
  if (!sugestao || !sugestao.campos || !sugestao.campos.contaId) return { erro: "Sem lançamento igual para copiar." };
  if (sugestao.daObra) return { erro: "Custo de obra: confira no formulário." };
  // Regra das duas pontas: copiar um custo antigo só do escritório para um
  // cliente que hoje tem obra no VICKE deixaria a obra sem a conta.
  const cs = sugestao.campos;
  if ((cs.unidadeId === "gestao_obras" || cs.unidadeId === "empreendimento") && EF_CONTAS_COM_PONTA_NA_OBRA.some((r) => efDaFamilia(cs.contaId, r))
    && obrasDoDonoDoLancamento(cs, obras || []).length) {
    return { erro: "Este cliente tem obra no VICKE: escolha a conta em “Custo de uma obra” para entrar no escritório e na obra, ligado." };
  }
  if (ehReceitaDaGestao(sugestao.campos)) return { erro: "Receita da gestão: escolha a parcela do contrato no formulário." };
  const base = lancamentoDaLinhaDoExtrato(movimento, mes, sugestao);
  const l = comSinalDeEstorno({ ...base, valor: Math.round(Math.abs(Number((movimento || {}).valor) || 0) * 100) / 100 });
  const ehEmp = l.unidadeId === "empreendimento";
  const erros = validarLancamentoEscritorio({ ...l, clienteId: l.clienteId || l.cliente,
    obraId: l.unidadeId === "gestao_obras" ? l.obraId : l.projeto,
    empreendimentoId: ehEmp ? l.empreendimentoId : l.projeto }, { fechamentos });
  if (erros.length) return { erro: erros[0] };
  // Engenheiro de um cliente com engenharia guardada: paga da reserva (o
  // custo já entrou no recebimento); o que passar dela é custo em Parceiros.
  if (lancamentos) {
    const daReserva = comoPagamentoDaReserva(l, lancamentos);
    if (daReserva) return { lancamento: daReserva };
  }
  return { lancamento: l };
}

function lancamentoDoExtrato(movimento, extra) {
  const m = movimento || {};
  return {
    tipo: "escritorio",
    contaId: (extra || {}).contaId || null,
    unidadeId: (extra || {}).unidadeId || null,
    valor: Math.round(Math.abs(Number(m.valor) || 0) * 100) / 100,
    competencia: String(m.data || "").slice(0, 7),
    lancadoEm: String(m.data || "").slice(0, 10),
    descricao: (m.historico || "").slice(0, 120),
    documento: m.documento || "",
    contaBanco: "sim",
    conferido: true,
    conferidoEm: new Date().toISOString(),
    doExtrato: true,
  };
}

// O mapa de colunas de cada banco/planilha fica guardado por assinatura:
// da segunda vez o arquivo já entra reconhecido.
function layoutsDoEscritorio(data) {
  const l = (((data || {}).escritorio || {}).financeiro || {}).layouts;
  return (l && typeof l === "object") ? l : {};
}

function layoutSalvo(layouts, assinatura) {
  if (!assinatura) return null;
  const g = (layouts || {})[assinatura];
  return g && g.colunas ? g : null;
}


// ── Empreendimentos ─────────────────────────────────────────────
// Empreendimento é um cliente com um tique no cadastro: tem obra, contas e
// P&L como qualquer outro, mas o dinheiro dele não forma o resultado do mês
// — fica investido no imóvel até a venda.
function ehEmpreendimento(cliente) {
  return !!(cliente && cliente.servicos && cliente.servicos.empreendimento);
}

// Os cartões que pagam uma obra. Obra do escritório (empreendimento) usa os
// cartões do escritório. Obra de cliente NUNCA usa cartão do escritório: o
// cliente paga com o dele, cadastrado na própria obra (`obra.cartoes`). A
// compra no cartão do cliente não atravessa para o escritório nem entra em
// fatura do escritório — a fatura é do cliente.
function obraEhDoEscritorio(data, obra) {
  const d = data || {};
  const cli = obra ? (d.clientes || []).find((c) => c && c.id === obra.clienteId) : null;
  return ehEmpreendimento(cli);
}

function cartoesDaObra(data, obra) {
  if (!obra) return [];
  if (obraEhDoEscritorio(data, obra)) return ((data || {}).escritorio || {}).cartoes || [];
  return (obra.cartoes || []).filter((c) => c && c.ativo !== false);
}

// O cartão do cliente nasce na própria baixa: nome e os dois dias que
// decidem a fatura. Marcado `doCliente` para nunca ser confundido com um
// cartão do escritório.
function validarCartaoDoCliente(campos) {
  const c = campos || {};
  if (!String(c.nome || "").trim()) return "Dê um nome ao cartão do cliente (ex.: Nubank do João).";
  const f = Number(c.diaFechamento), v = Number(c.diaVencimento);
  if (!(f >= 1 && f <= 31)) return "O dia de fechamento do cartão vai de 1 a 31.";
  if (!(v >= 1 && v <= 31)) return "O dia de vencimento do cartão vai de 1 a 31.";
  return "";
}

function cartaoDoClienteNovo(campos, novoId) {
  const c = campos || {};
  return {
    id: typeof novoId === "function" ? novoId() : (typeof uid === "function" ? uid() : String(Date.now())),
    nome: String(c.nome || "").trim(),
    bandeira: String(c.bandeira || "").trim(),
    diaFechamento: Number(c.diaFechamento) || 1,
    diaVencimento: Number(c.diaVencimento) || 10,
    ativo: true,
    doCliente: true,
  };
}

function empreendimentosDoData(data) {
  return ((data || {}).clientes || []).filter(ehEmpreendimento);
}

function nomeDoEmpreendimento(data, id) {
  const c = ((data || {}).clientes || []).find((x) => x && x.id === id);
  return c ? c.nome : "";
}

// O valor digitado em português. "5.000,00" com Number() direto dá NaN — o
// ponto do milhar vira ponto decimal e a vírgula sobra, e o formulário
// respondia "Informe o valor" com o valor ali na tela. Quem lê certo é o
// campo numérico do contrato, e é dele que este formulário passa a viver.
function efValorDoCampo(v) {
  if (typeof numeroDeCampo === "function") return numeroDeCampo(v) || 0;
  const s = String(v == null ? "" : v).trim();
  const limpo = s.indexOf(",") >= 0 ? s.replace(/\./g, "").replace(",", ".") : s;
  const n = parseFloat(limpo);
  return Number.isFinite(n) ? n : 0;
}

// ── O custo da obra, item a item ────────────────────────────────
// A conta a pagar sempre foi POR ITEM — é dela que saem o custo por etapa e
// a abertura por subconta. O que faltava era a tela de contabilização falar
// essa língua: ela criava uma conta com um valor seco, e o gasto entrava na
// obra sem etapa nenhuma.
//
// Quem manda no total é a linha do extrato: foi aquele dinheiro que saiu do
// banco. Os itens somam o preço de tabela; a diferença entre a soma e o que
// saiu é desconto, e se espalha proporcionalmente — é o mesmo
// `itensRateados` que o pedido da loja usa, não uma segunda regra.
//
// Soma MENOR que o pago não é desconto: é item faltando. Aceitar isso seria
// inventar um custo que o papel não tem.
// O preço de tabela de um item: o subtotal que o papel trouxe, ou
// quantidade × unitário. Delega ao `brutoDoItem` do pedido da loja quando
// ele está por perto — que é sempre, no app montado; a conta local existe
// para o teste deste módulo, que roda sozinho.
function efBrutoDoItem(i) {
  if (typeof brutoDoItem === "function") return brutoDoItem(i);
  const it = i || {};
  const sub = efValorDoCampo(it.bruto);
  if (sub > 0) return sub;
  return Math.round(efValorDoCampo(it.quantidade) * efValorDoCampo(it.unitario) * 100) / 100;
}

// Pagamento de uma coisa só — o empreiteiro, a diária, o frete — não é
// soma de itens: é um valor, numa etapa. Vira o único item do custo, igual
// a um item digitado, sem pedir que alguém o digite. A compra de vários
// itens continua item a item.
function itemUnicoDoCusto(valor, etapa, contaId, descricao, grupoMaterial) {
  const v = Math.round((Number(valor) || 0) * 100) / 100;
  return { descricao: String(descricao || "").trim(), insumoCodigo: "", grupoMaterial: grupoMaterial || "",
    quantidade: 1, unidade: "vb", unitario: v, bruto: v, etapa: etapa || "", contaId: contaId || "" };
}
function itensDoCustoOuUnico(itens, valor, etapa, contaId, descricao, grupoMaterial) {
  if ((itens || []).some((i) => i && efBrutoDoItem(i) > 0)) return itens;
  return Number(valor) > 0 ? [itemUnicoDoCusto(valor, etapa, contaId, descricao, grupoMaterial)] : [];
}

// A conta de mão de obra já diz onde o custo entra. Na base do escritório,
// empreiteiro, pedreiro, ajudante… vão para a etapa "Prestadores de
// serviços", grupo "Prestadores de serviços" — é o mesmo vínculo que o
// catálogo faz pelo grupo do insumo. Vem preenchido; dá para trocar.
const EF_PADRAO_MAO_DE_OBRA = { etapa: "prestadores", grupoMaterial: "Prestadores de serviços" };
function padraoDaContaDaObra(contaId, plano) {
  // mesma regra de obra-financeiro (padraoDaContaObra) — uma fonte só
  if (!plano && typeof padraoDaContaObra === "function") return padraoDaContaObra(contaId);
  const lista = plano || (typeof PLANO_CONTAS !== "undefined" ? PLANO_CONTAS : []);
  const c = lista.find((x) => x && x.id === contaId);
  return c && c.grupo === "maoDeObra" ? { ...EF_PADRAO_MAO_DE_OBRA } : { etapa: "", grupoMaterial: "" };
}

function custoDoLancamento(valorPago, itens) {
  const red = (x) => Math.round(x * 100) / 100;
  const comValor = (itens || []).filter((i) => i && efBrutoDoItem(i) > 0);
  const bruto = red(comValor.reduce((s, i) => s + efBrutoDoItem(i), 0));
  const pago = red(Number(valorPago) || 0);
  const desconto = red(Math.max(0, bruto - pago));
  const falta = red(Math.max(0, pago - bruto));
  return {
    itens: comValor.length, bruto: bruto, pago: pago,
    desconto: desconto, falta: falta,
    // Centavo de arredondamento não é buraco: a tolerância é a mesma do
    // pedido da loja, meio centavo.
    fecha: Math.abs(bruto - pago) < 0.005,
  };
}

// ── Unidade do item: só as que existem no catálogo ──────────────
// A nota escreve "SC", "CX", "GL"… e isso não pode virar uma unidade nova
// na lista. Embalagem que se conta (saco, caixa, pacote, galão, lata…) é
// "Unidades" — é o que se comprou, um por um. O que não é nem catálogo nem
// embalagem fica em branco para a pessoa escolher (milheiro e cento NÃO são
// unidade: mil tijolos não são um). Sem catálogo, não há com o que comparar.
const EF_EMBALAGENS_QUE_SE_CONTAM = ["sc", "scs", "saco", "sacos", "cx", "cxs", "caixa", "caixas", "pct", "pcts", "pt", "pacote", "pacotes",
  "fd", "fdo", "fardo", "fardos", "gl", "gal", "galao", "galoes", "lata", "latas", "tb", "tubo", "tubos", "bd", "balde", "baldes",
  "fr", "frasco", "frascos", "bisnaga", "bisnagas", "ct", "cartela", "cartelas", "emb", "embalagem", "embalagens", "kit", "kits", "kt",
  "un", "und", "unid", "unidade", "unidades", "pc", "pcs", "peca", "pecas", "vb", "verba", "sv", "serv", "servico", "servicos",
  "jg", "jogo", "jogos", "cj", "conj", "conjunto", "conjuntos", "par", "pares", "rl", "rolo", "rolos", "br", "barra", "barras", "tambor", "bombona"];
function efChaveUnidade(t) {
  return String(t == null ? "" : t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[.\s]/g, "").trim();
}
// As unidades que o item pode ter: as do catálogo da empresa; catálogo
// vazio, a lista padrão do VICKE.
function efUnidadesDoItem(insumos) {
  const doCat = typeof unidadesDoCatalogo === "function" ? unidadesDoCatalogo(insumos || []) : [];
  if (doCat.length) return doCat;
  return typeof INSUMO_UNIDADES !== "undefined" ? INSUMO_UNIDADES.slice() : [];
}
function efUnidadeDaLista(texto, lista) {
  const v = String(texto == null ? "" : texto).trim();
  if (!v) return "";
  const l = (lista || []).filter(Boolean);
  if (!l.length) return v;
  if (l.indexOf(v) >= 0) return v;
  const p = typeof unidadeNoPadrao === "function" ? unidadeNoPadrao(v, l) : v;
  if (l.indexOf(p) >= 0) return p;
  const k = efChaveUnidade(v);
  const mesma = l.find((u) => efChaveUnidade(u) === k);
  if (mesma) return mesma;
  if (EF_EMBALAGENS_QUE_SE_CONTAM.indexOf(k) >= 0) return l.find((u) => efChaveUnidade(u) === "unidades") || "";
  return "";
}

// Notas que somam MAIS do que saiu do banco: a pessoa pode dizer que a
// diferença é desconto. Fica no lançamento (descontoNotas) e na descrição,
// para aparecer na base de dados; sem desconto, o texto antigo sai.
function descontoDasNotas(soma, linha) {
  const d = Math.round(((Number(soma) || 0) - (Number(linha) || 0)) * 100) / 100;
  return d >= 0.01 ? d : 0;
}
function descricaoComDescontoDasNotas(descricao, desconto) {
  const base = String(descricao || "").replace(/\s*·\s*desconto de R\$\s*[\d.,]+\s*$/i, "").trim();
  if (!(Number(desconto) >= 0.01)) return base;
  return (base ? base + " · " : "") + "desconto de " + efDinheiroPuro(desconto);
}

// O que falta para o custo poder ser gravado. A etapa é erro e não aviso —
// é o que impede a linha "Sem etapa" de crescer no quadro da obra.
function validarCustoEmItens(valorPago, itens, obraId) {
  const erros = [];
  const r = custoDoLancamento(valorPago, itens);
  if (!obraId) erros.push("Escolha a obra que recebe o custo.");
  if (!r.itens) erros.push("Lance pelo menos um item com quantidade e preço.");
  const semEtapa = (itens || []).filter((i) => i && efBrutoDoItem(i) > 0 && !String(i.etapa || "").trim()).length;
  if (semEtapa) erros.push(semEtapa === 1 ? "1 item está sem etapa." : semEtapa + " itens estão sem etapa.");
  // material na etapa de mão de obra: a etapa tem que ser onde ele foi usado
  const incoerentes = typeof etapaIncoerenteComConta === "function"
    ? (itens || []).filter((i) => i && efBrutoDoItem(i) > 0 && etapaIncoerenteComConta(i.contaId, i.etapa)).length : 0;
  if (incoerentes) erros.push((incoerentes === 1 ? "1 item de material está" : incoerentes + " itens de material estão")
    + " na etapa Prestadores de serviços — escolha a etapa da obra onde foi usado.");
  if (!(r.pago > 0)) erros.push("Informe o valor pago.");
  else if (r.falta >= 0.005) {
    erros.push("A soma dos itens é menor que o valor pago — falta item, e o que falta não pode virar desconto.");
  }
  return { ok: !erros.length, erros: erros, resumo: r };
}

// ── Fornecedor: nem todo papel tem um nome que importe ──────────
// Tarifa bancária, estacionamento, a compra de R$ 12 na loja da esquina —
// identificar o fornecedor aí não paga o trabalho de cadastrá-lo. Quem não
// for escolhido entra como "Outros", que é um nome de verdade no relatório:
// some a linha em branco, e a soma de "Outros" diz quanto foi o miúdo.
const EF_FORNECEDOR_OUTROS = "Outros";
// Valor que o seletor usa para dizer "é Outros mesmo", distinto de "ainda
// não mexi no campo" — são a mesma coisa no fim, mas não na tela.
const EF_OPCAO_OUTROS = "__outros";
// O próprio escritório como fornecedor: na receita (e no estorno dela) quem
// presta o serviço é o escritório — não um cadastro de fornecedor.
const EF_OPCAO_ESCRITORIO = "__escritorio";

// Conta de receita do escritório pede o próprio escritório como fornecedor.
function fornecedorPadraoDaConta(contaId, nomeEscritorio) {
  const c = contaEscritorio(contaId);
  return c && c.grupo === "receitas" && nomeEscritorio ? nomeEscritorio : "";
}

// ── Cliente novo de dentro do lançamento ────────────────────────
// O mínimo para o lançamento ter dono: nome, e se houver, documento e
// WhatsApp. O serviço marcado segue a unidade do lançamento (Projetos →
// projeto, Gestão → gestão de obra); o resto do cadastro se completa depois
// em Clientes. Empreendimento não nasce aqui: ele precisa da obra junto.
function clienteRapidoDoLancamento(campos, unidadeId, id) {
  const c = campos || {};
  const nome = String(c.nome || "").trim();
  if (!nome) return null;
  const doc = String(c.cpfCnpj || "").trim();
  const digitos = doc.replace(/\D/g, "");
  const hoje = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  return {
    id, tipo: digitos.length === 14 ? "PJ" : "PF", nome, cpfCnpj: doc, email: "",
    cep: "", logradouro: "", numero: "", complemento: "", bairro: "", cidade: "", estado: "SP",
    representanteNome: "", representanteCpf: "",
    contatos: [{ id: id + "_c", nome: "", telefone: String(c.telefone || "").trim(), cargo: "", whatsapp: !!String(c.telefone || "").trim() }],
    observacoes: "", ativo: true, desde: hoje, status: "",
    servicos: { projeto: unidadeId === "projetos", acompanhamentoObra: false, gestaoObra: unidadeId === "gestao_obras", empreendimento: false },
    criadoEm: new Date().toISOString(), origem: "lancamento",
  };
}

// Conta de entrada (receita, venda, aporte, reserva): dinheiro que CHEGA não
// tem fornecedor — quem paga é o cliente, que já tem campo próprio.
function contaDeEntradaNoEscritorio(contaId) {
  const c = contaEscritorio(contaId);
  const g = c && grupoEscritorio(c.grupo);
  return !!(g && g.sinal > 0);
}
function semFornecedorNaEntrada(l) {
  if (!l || !contaDeEntradaNoEscritorio(l.contaId)) return l;
  return { ...l, fornecedor: "", fornecedorId: "" };
}

// Item do custo que ninguém preencheu: sem descrição, sem catálogo, sem preço.
// Itens de mais uma nota do mesmo pagamento: entram depois dos itens das notas
// anteriores (marcados com o número da nota, para não repetir a mesma nota).
// Se a pessoa já escreveu itens à mão, não mexe (o "Trazer os itens" fica lá).
function itensDasNotas(itensAtuais, lidos, numeroNota) {
  if (!lidos || !lidos.length) return null;
  const atuais = (itensAtuais || []).filter((x) => !itemDoCustoEmBranco(x)), num = String(numeroNota || "");
  if (atuais.length && !atuais.every((x) => x && (x.textoLido || x.notaNumero))) return null;
  if (num && atuais.some((x) => x && x.notaNumero === num)) return null;
  return atuais.concat(lidos.map((x) => ({ ...x, ...(num ? { notaNumero: num } : {}) })));
}
function itemDoCustoEmBranco(x) {
  if (!x) return true;
  return !String(x.descricao || "").trim() && !x.insumoCodigo && !(Number(String(x.bruto || "").replace(/\./g, "").replace(",", ".")) > 0)
    && !(Number(String(x.unitario || "").replace(/\./g, "").replace(",", ".")) > 0);
}

function efNomeDoFornecedor(l) {
  // entrada não tem fornecedor: não vira "Outros" ao gravar
  if (l && contaDeEntradaNoEscritorio(l.contaId)) return "";
  return String((l || {}).fornecedor || "").trim() || EF_FORNECEDOR_OUTROS;
}

// ── Fornecedor só do cadastro, com o nome do cadastro ───────────
// "Ourifer", "OURIFER" e "ourifer" são o mesmo fornecedor: o lançamento
// guarda o id do cadastro e o nome escrito como está lá. Fora do cadastro
// não se contabiliza — ou se escolhe um, ou se cadastra, ou é "Outros"
// (ou o próprio escritório, nas entradas da gestão).
function efChaveDoFornecedor(s) { return efSemAcento(s).replace(/[^a-z0-9]+/g, " ").trim(); }
function fornecedorDoCadastroPeloNome(nome, fornecedores) {
  const k = efChaveDoFornecedor(nome);
  if (!k) return null;
  return (fornecedores || []).find((f) => f && [f.nome, f.razaoSocial, f.fantasia, f.nomeFantasia].some((x) => x && efChaveDoFornecedor(x) === k)) || null;
}
// { fornecedorId, fornecedor } no padrão; { fora: nome } quando não está no
// cadastro; null quando não se aplica (entrada não tem fornecedor).
function fornecedorPadronizado(l, fornecedores, opcoes) {
  const x = l || {}, o = opcoes || {};
  if (contaDeEntradaNoEscritorio(x.contaId) && !String(x.fornecedor || "").trim() && !x.fornecedorId) return null;
  const nome = String(x.fornecedor || "").trim();
  if (x.fornecedorId) {
    const f = (fornecedores || []).find((y) => y && y.id === x.fornecedorId);
    if (f) return { fornecedorId: f.id, fornecedor: f.nome };
  }
  if (!nome || efChaveDoFornecedor(nome) === efChaveDoFornecedor(EF_FORNECEDOR_OUTROS)) return { fornecedorId: "", fornecedor: EF_FORNECEDOR_OUTROS };
  if (o.nomeEscritorio && efChaveDoFornecedor(nome) === efChaveDoFornecedor(o.nomeEscritorio)) return { fornecedorId: "", fornecedor: o.nomeEscritorio };
  const f = fornecedorDoCadastroPeloNome(nome, fornecedores);
  if (f) return { fornecedorId: f.id, fornecedor: f.nome };
  return { fora: nome };
}
function comFornecedorDoCadastro(l, fornecedores, opcoes) {
  const p = fornecedorPadronizado(l, fornecedores, opcoes);
  if (!p || p.fora) return l;
  return (p.fornecedorId === (l.fornecedorId || "") && p.fornecedor === l.fornecedor) ? l : { ...l, ...p };
}
// Os lançamentos fora do padrão, agrupados pelo nome (sem caixa e acento):
// cada grupo com o que o VICKE sugere — o fornecedor do cadastro com o
// mesmo nome, ou um parecido (todas as palavras do cadastro no texto).
function gruposDeFornecedoresForaDoPadrao(lancamentos, fornecedores, opcoes) {
  const grupos = new Map();
  for (const l of lancamentos || []) {
    if (!l || l.tipo !== "escritorio") continue;
    const p = fornecedorPadronizado(l, fornecedores, opcoes);
    if (!p) continue;
    if (!p.fora && p.fornecedorId === (l.fornecedorId || "") && p.fornecedor === String(l.fornecedor || "")) continue;
    const nome = String(l.fornecedor || "").trim();
    const k = p.fora ? "fora:" + efChaveDoFornecedor(nome) : "cad:" + (p.fornecedorId || efChaveDoFornecedor(p.fornecedor));
    if (!grupos.has(k)) grupos.set(k, { chave: k, ids: [], variantes: {}, sugestao: null, exato: false });
    const g = grupos.get(k);
    g.ids.push(l.id);
    g.variantes[nome || "(vazio)"] = (g.variantes[nome || "(vazio)"] || 0) + 1;
    if (!p.fora) { g.exato = true; g.sugestao = p.fornecedorId ? (fornecedores || []).find((f) => f && f.id === p.fornecedorId) || null : null; g.alvo = p; }
  }
  const out = [];
  for (const g of grupos.values()) {
    const vs = Object.entries(g.variantes).sort((a, b) => b[1] - a[1]);
    const nome = vs[0][0];
    if (!g.exato) g.sugestao = (fornecedores || []).find((f) => f && f.nome && typeof efMesmoFornecedor === "function" && efMesmoFornecedor(f.nome, nome)) || null;
    out.push({ ...g, nome, n: g.ids.length, variantes: vs.map(([t, n]) => ({ texto: t, n })) });
  }
  return out.sort((a, b) => (Number(b.exato) - Number(a.exato)) || (b.n - a.n));
}

// ── Os papéis da transação ──────────────────────────────────────
// Nota fiscal, comprovante, boleto: numa lista só. O campo único de
// `comprovante` veio antes e continua valendo — ele é lido como o primeiro
// anexo, e o que já foi gravado não precisa ser remexido para aparecer.
function anexosDaTransacao(x) {
  const t = x || {};
  const lista = Array.isArray(t.anexos) ? t.anexos.filter(Boolean) : [];
  if (!t.comprovante) return lista;
  const jaEsta = lista.some((a) => a && (a.public_id || a.url) &&
    (a.public_id === t.comprovante.public_id || a.url === t.comprovante.url));
  return jaEsta ? lista : [t.comprovante].concat(lista);
}

// O nome que a pessoa reconhece: "Nota fiscal", "Comprovante". O tipo vem
// de quem anexou (a Entrada sabe se leu uma nota ou um comprovante); sem
// ele, o primeiro papel de uma conta paga é o comprovante.
function rotuloDoAnexo(a, i) {
  const tipo = (a || {}).tipo || "";
  if (tipo === "nota") return "Nota fiscal";
  if (tipo === "comprovante") return "Comprovante";
  if (tipo === "boleto") return "Boleto";
  if (tipo === "pedido") return "Pedido";
  if (tipo === "entrega") return "Entregue";
  if (tipo === "proposta") return "Proposta";
  return i === 0 ? "Comprovante" : "Anexo";
}

function comAnexos(x, lista) {
  // Guardar os dois seria pedir para divergirem: quem passa a mexer na lista
  // leva o comprovante antigo para dentro dela e o campo velho sai de cena.
  const novo = Object.assign({}, x || {}, { anexos: (lista || []).filter(Boolean) });
  delete novo.comprovante;
  return novo;
}

// ── De qual plano é a conta do lançamento ───────────────────────
// Dois planos convivem nesta tela, e é de propósito. Uma compra para a obra
// de um cliente, ou para um empreendimento do escritório, é custo DAQUELA
// obra: ela nasce lá, com o nome que a obra usa (Material, Mão de obra), e
// chega ao extrato do escritório pela ponte, já traduzida. O que é do
// escritório — ou do empreendimento mas de obra nenhuma, como corretagem e
// registro em cartório — entra direto no extrato, pelo plano do escritório.
//
// Antes disto o seletor oferecia só o plano do escritório, em qualquer
// unidade: escolhendo Empreendimento apareciam as contas de gestão, que ali
// não valem, e "Material" não aparecia em lugar nenhum.

// Unidade que fala de uma obra de cliente ou de um empreendimento.
function unidadePedeObra(unidadeId) {
  const u = UNIDADES_NEGOCIO.find((x) => x && x.id === unidadeId);
  return !!u && (!!u.exigeObra || !!u.exigeEmpreendimento);
}

// Os grupos do plano da obra que são custo. "excluidas" e as receitas ficam
// de fora: receita de obra tem porta própria, não se lança pelo extrato.
const EF_GRUPOS_CUSTO_OBRA = ["terreno", "materiais", "maoDeObra", "servicos"];

// O id vem prefixado porque os dois planos têm ids iguais — "cartao_credito"
// existe nos dois — e sem o prefixo o seletor não saberia de qual falava.
function valorDaConta(contaId, fonte) {
  return (fonte === "obra" ? "o:" : "e:") + String(contaId == null ? "" : contaId);
}

function contaEscolhida(valor) {
  const s = String(valor == null ? "" : valor);
  if (s.indexOf("o:") === 0) return { fonte: "obra", id: s.slice(2) };
  if (s.indexOf("e:") === 0) return { fonte: "escritorio", id: s.slice(2) };
  // lançamento antigo gravou o id puro, e ele é sempre do escritório
  return { fonte: s ? "escritorio" : "", id: s };
}

function contasDoLancamento(unidadeId, opcoes) {
  const escritorio = PLANO_CONTAS_ESCRITORIO
    .filter((c) => c && !c.interna && !c.inativa && !contaSoTotaliza(c) && (!(c.unidades || []).length || c.unidades.indexOf(unidadeId) >= 0))
    .map((c) => ({ valor: valorDaConta(c.id, "escritorio"), id: c.id, nome: c.nome, grupo: c.grupo, fonte: "escritorio" }));
  if (!unidadePedeObra(unidadeId)) return { obra: [], escritorio: escritorio };
  const obra = pontePlanoDaObra(opcoes)
    .filter((c) => c && EF_GRUPOS_CUSTO_OBRA.indexOf(c.grupo) >= 0
      && (typeof contaValeNoTipo === "function" ? contaValeNoTipo(c, unidadeId === "empreendimento" ? "empreendimento" : unidadeId === "gestao_obras" ? "gestao" : "") : !c.inativa)
      && !contaSoTotaliza(c, unidadeId === "empreendimento" ? "empreendimento" : unidadeId === "gestao_obras" ? "gestao" : ""))
    .map((c) => ({ valor: valorDaConta(c.id, "obra"), id: c.id, nome: c.nome, grupo: c.grupo, fonte: "obra" }));
  return { obra: obra, escritorio: escritorio };
}

// Contas do escritório que, para um cliente/empreendimento com obra no VICKE,
// têm a outra ponta na obra: o custo nasce lá e atravessa.
const EF_CONTAS_COM_PONTA_NA_OBRA = ["pagamentos_compras", "emp_terreno", "emp_construcao", "emp_taxas"];

// As obras entre as quais o custo pode cair.
function obrasDoLancamento(data, clienteId) {
  if (!clienteId) return [];
  return (((data || {}).obras) || []).filter((o) => o && o.clienteId === clienteId);
}

// O que falta para lançar um custo na obra. É outra prova que a do
// escritório: aqui a conta é do plano da obra, e a obra é obrigatória —
// custo sem obra não tem onde morar.
function validarLancamentoNaObra(l, opcoes) {
  const erros = [];
  const lan = l || {};
  const conta = pontePlanoDaObra(opcoes).find((c) => c && c.id === lan.contaId);
  if (!conta) erros.push("Escolha a conta.");
  if (!lan.clienteId) erros.push("Informe o cliente ou o empreendimento.");
  if (!lan.obraIdAlvo) erros.push("Escolha a obra que recebe o custo.");
  const valor = Number(lan.valor);
  if (!Number.isFinite(valor) || !(valor > 0)) erros.push("Informe o valor.");
  if (!lan.lancadoEm) erros.push("Informe a data do pagamento.");
  else {
    const trava = bloqueioPorMesFechado(String(lan.lancadoEm).slice(0, 7), (opcoes || {}).fechamentos);
    if (trava) erros.push(trava);
  }
  return erros;
}

// Para onde o custo da obra vai aparecer no extrato do escritório. Serve de
// aviso na tela: quem lança "Material" num empreendimento precisa saber que
// do outro lado isso se chama "Construção", senão vai procurá-lo pelo nome
// errado no fechamento.
function destinoVisivelDoCusto(contaId, obra, cliente, opcoes) {
  if (!contaId || !obra) return null;
  const modo = modoDaPonte(obra, cliente);
  const destino = destinoNoEscritorio(contaId, modo, opcoes);
  if (!destino) return { modo: modo, conta: null };
  const c = contaEscritorio(destino);
  return { modo: modo, conta: c ? c.nome : "" };
}

// ── Por onde o dinheiro passou: regra, não pergunta ──────────────
// Escritório, Projetos e Empreendimento: quem paga é sempre o escritório —
// passa pela conta dele. Gestão de obras: só a remuneração da gestão (as
// receitas do escritório) passa pela conta; o resto da obra depende do
// cadastro dela — cliente que paga os fornecedores direto não passa pela
// conta do escritório.
function contaBancoPelaRegra(unidadeId, contaId, obra) {
  if (unidadeId !== "gestao_obras") return "sim";
  const c = contaEscritorio(contaId);
  const g = c && grupoEscritorio(c.grupo);
  if (g && g.bloco === "escritorio") return "sim";
  return obra && obra.clientePagaDireto ? "nao" : "sim";
}

// As obras que a gestão pode escolher: as do cliente quando ele já foi
// escolhido; senão todas as de clientes (empreendimento tem unidade própria).
function obrasDaGestao(obras, clientes, clienteId) {
  const emp = new Set((clientes || []).filter((c) => c && ehEmpreendimento(c)).map((c) => c.id));
  return (obras || []).filter((o) => o && o.id && !emp.has(o.clienteId) && (!clienteId || o.clienteId === clienteId));
}

// ══════════════════════════════════════════════════════════════
// RECEITA DA GESTÃO = SALDO DO MÊS NO CONTRATO DE GESTÃO DA OBRA
// ══════════════════════════════════════════════════════════════
// O honorário da gestão nasce na obra: o contrato de gestão vira parcelas
// em contas a pagar (conta "Gerenciamento de obra"), uma por mês. O que
// entra e sai no banco do escritório — o recebimento e o estorno — entra
// no MÊS em que é lançado, na parcela daquele mês: o que já foi pago num
// mês anterior fica onde está.
//
// Cada mês faz o seu saldo: o que entrou menos o que foi devolvido, contra
// o valor da parcela. A diferença, para mais ou para menos, vai para a
// parcela do mês seguinte, com um comentário curto dizendo de onde veio.
// O total do contrato não muda — só a distribuição entre as parcelas.
//
// A parcela guarda os seus `movimentos` ({ lancamentoId, em, valor }); o
// pagamento feito na própria obra, sem movimento, conta como um só. O
// contrato guarda o acerto de cada parcela em `ajustesSaldo` (e a frase em
// `notasSaldo`), para a parcela em aberto não voltar ao valor da regra
// quando as contas são regeradas.
const EF_CONTA_GESTAO_NA_OBRA = "taxa_admin_obra";
const EF_MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

function ehReceitaDaGestao(l) {
  return !!l && l.unidadeId === "gestao_obras" && l.contaId === "rec_gestao";
}

// Conta de entrada do escritório (receita): o papel anexado é o
// comprovante do que entrou — cheque, PIX, depósito —, nunca nota de compra
// com itens para lançar em obra.
function contaEhEntradaEscritorio(contaId) {
  const c = contaEscritorio(contaId);
  const g = c && grupoEscritorio(c.grupo);
  return !!(g && g.sinal > 0);
}

// O nome do papel lido, como a pessoa o reconhece. Cheque se diz cheque;
// numa receita, o papel é o comprovante do recebimento — a IA às vezes o
// lê como "pedido", e a tela dizia "Pedido 85".
function rotuloDoPapelLido(papel, entrada, textoExtra) {
  const pa = papel || {};
  const texto = [pa.descricao, pa.lidoComo, pa.fantasia, textoExtra].filter(Boolean).join(" ");
  if (/\bcheques?\b/i.test(texto)) return "Cheque";
  if (pa.tipo === "comprovante") return "Comprovante";
  if (entrada) return "Comprovante do recebimento";
  if (pa.tipo === "nfse") return "Nota de serviço";
  return pa.ehNota ? "Nota fiscal" : "Pedido";
}

function efCent(v) { return Math.round((Number(v) || 0) * 100) / 100; }

// O dia de hoje no fuso de quem usa (o ISO em UTC já vira o dia seguinte
// às 21h no Brasil). Com uma data dada, é ela.
function efDiaLocal(agoraIso) {
  if (agoraIso) return String(agoraIso).slice(0, 10);
  return new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function efMesCurto(iso) {
  const m = /^(\d{4})-(\d{2})/.exec(String(iso || ""));
  return m ? `${EF_MESES_CURTOS[Number(m[2]) - 1]}/${m[1].slice(2)}` : "";
}

function efMoedaCurta(v) {
  return "R$ " + Math.abs(efCent(v)).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// Versão antiga da ligação (o estorno reabria a parcela): a referência
// ganhava "#n" a cada estorno. Continua valendo para o que já foi gravado.
function refDaParcela(c) {
  const n = ((c && c.estornos) || []).length;
  return n ? `${c.id}#${n}` : ((c && c.id) || "");
}

// Receita Gestão de obra SEM contrato de gestão: entra também na obra, como
// conta paga de "Gerenciamento de obra", só quando o cadastro da obra diz
// que o cliente faz os pagamentos. Obra em que o dinheiro passa pelo
// escritório fica com a receita só no escritório.
function gestaoSemContratoVaiParaObra(obra) {
  return !!(obra && obra.clientePagaDireto);
}

function ehLigacaoDaGestao(origem) {
  const o = origem || {};
  // a conta avulsa de gestão (obra sem contrato) é uma transação comum de
  // duas pontas: excluir um lado apaga o outro, não reabre parcela
  if (o.avulsa) return false;
  return !!o.obraId && (o.tipo === "gestao" || o.tipo === "estorno"
    || (o.tipo === "conta" && !!o.contaObra && (typeof contaRaizDaObra === "function" ? contaRaizDaObra(o.contaObra) : o.contaObra) === EF_CONTA_GESTAO_NA_OBRA));
}

// As parcelas de gestão da obra, por contrato, na ordem do vencimento.
function contasDaGestao(obra, contratoId) {
  return ((obra && obra.contasPagar) || [])
    .filter((c) => c && (typeof contaRaizDaObra === "function" ? contaRaizDaObra(c.contaId) : c.contaId) === EF_CONTA_GESTAO_NA_OBRA
      && (contratoId === undefined || (c.contratoId || "") === (contratoId || "")))
    .slice()
    .sort((a, b) => String(a.vencimento || "").localeCompare(String(b.vencimento || ""))
      || (Number(a.parcela) || 0) - (Number(b.parcela) || 0));
}

// A parcela do mês: a que vence nele; sem nenhuma, a próxima; depois da
// última, a última.
function parcelaDoMesNaGestao(obra, competencia) {
  const comp = String(competencia || "").slice(0, 7);
  const todas = contasDaGestao(obra);
  if (!todas.length || !comp) return null;
  const mes = (c) => String(c.vencimento || "").slice(0, 7);
  return todas.find((c) => mes(c) === comp) || todas.find((c) => mes(c) > comp) || todas[todas.length - 1];
}

// Os movimentos do mês da parcela. O pagamento feito na obra, sem
// movimento guardado, é um movimento só.
function movimentosDaParcela(c) {
  if (c && Array.isArray(c.movimentos)) return c.movimentos;
  if (c && c.pago) return [{ em: c.pagoEm || "", valor: efCent(Number(c.valorPago) || Number(c.valor)), naObra: true }];
  return [];
}

// A parcela que o lançamento movimentou.
function parcelaDoLancamento(obra, l) {
  const o = (l && l.origem) || {};
  if (!obra || !o.obraId || o.obraId !== obra.id) return null;
  const contas = (obra.contasPagar || []).filter(Boolean);
  if (o.tipo === "gestao") return contas.find((c) => c.id === o.refId) || null;
  if (o.tipo === "estorno") return contas.find((c) => c.id === o.parcelaId) || null;
  if (o.tipo === "conta" && !!o.contaObra && (typeof contaRaizDaObra === "function" ? contaRaizDaObra(o.contaObra) : o.contaObra) === EF_CONTA_GESTAO_NA_OBRA) {
    // a referência guarda o "#n" do estorno que havia quando atravessou; se o
    // estorno foi desfeito depois, a parcela é a mesma pelo id
    return contas.find((c) => refDaParcela(c) === o.refId)
      || contas.find((c) => c.id === String(o.refId || "").split("#")[0]) || null;
  }
  return null;
}

function efAto(conta, ato, quem, agora, detalhe) {
  return typeof registrarAto === "function" ? registrarAto(conta, ato, quem, agora, detalhe) : conta;
}
function efParcelaEmAberto(c, quem, agora) {
  if (typeof contaEmAberto === "function") return contaEmAberto(c, quem, agora);
  const { formaPagamento, cartaoId, parcelasCartao, ...r } = c;
  return { ...r, pago: false, pagoEm: "", valorPago: "", contabilizadoEm: "" };
}

// Refaz o saldo, mês a mês, de um contrato de gestão da obra: cada parcela
// paga fecha no que entrou no mês dela, e a diferença para o valor
// devido vai para a seguinte. Determinístico: pode rodar quantas vezes
// for, depois de incluir, mudar ou tirar um movimento.
function recalibrarGestao(obra, contratoId, quem, agoraIso) {
  const ob = obra || {};
  const agora = agoraIso || new Date().toISOString();
  const ct = ((ob.contratos || []).find((x) => x && x.id === contratoId)) || null;
  const saldoAntes = (ct && ct.ajustesSaldo) || {};
  const lista = contasDaGestao(ob, contratoId);
  if (!lista.length) return ob;
  const novas = {}, ajustes = {}, notas = {};
  let leva = 0, levaDe = "";
  lista.forEach((c, i) => {
    const base = efCent((Number(c.valor) || 0) - (Number(saldoAntes[c.id]) || 0));
    const devido = efCent(base + leva);
    const movs = movimentosDaParcela(c);
    const soma = efCent(movs.reduce((t, m) => t + (Number(m && m.valor) || 0), 0));
    const pagou = movs.some((m) => m && Number(m.valor) > 0);
    const prox = lista[i + 1] || null;
    const veio = leva ? (leva > 0 ? `soma ${efMoedaCurta(leva)} que faltou em ${levaDe}`
      : `desconta ${efMoedaCurta(leva)} pago a mais em ${levaDe}`) : "";
    let nc = { ...c };
    let nota = "";
    if (pagou) {
      const sobra = efCent(devido - soma);
      const datas = movs.map((m) => String((m && m.em) || "")).filter(Boolean).sort();
      const pagoEm = datas.length ? datas[datas.length - 1].slice(0, 10) : (c.pagoEm || "");
      const partes = [veio];
      if (Math.abs(sobra) >= 0.01) {
        partes.push(`${soma < 0 ? "devolvido " + efMoedaCurta(soma) + " no mês" : "pago " + efMoedaCurta(soma) + " de " + efMoedaCurta(devido)} · ${sobra > 0 ? "falta" : "sobra"} ${efMoedaCurta(sobra)} → `
          + (prox ? efMesCurto(prox.vencimento) : "sem parcela seguinte"));
      }
      nota = partes.filter(Boolean).join(" · ");
      nc = { ...nc, valor: soma, valorFatura: devido, pago: true, valorPago: soma, pagoEm,
        contabilizadoEm: c.contabilizadoEm || efDiaLocal(agoraIso) };
      if (!c.pago) nc = efAto(nc, "paga", quem, agora);
      ajustes[c.id] = efCent(soma - base);
      leva = sobra; levaDe = efMesCurto(pagoEm || c.vencimento);
    } else {
      // em aberto: recebe o saldo que veio; o estorno lançado neste mês,
      // antes de a parcela ser paga, soma no que ela deve
      let valor = efCent(devido - soma);
      const partes = [veio];
      if (soma < 0) partes.push(`estorno de ${efMoedaCurta(soma)} em ${efMesCurto((movs[movs.length - 1] || {}).em)}`);
      let resto = 0;
      if (valor < 0) { resto = valor; valor = 0; partes.push("coberta pelo pago a mais"); }
      nota = partes.filter(Boolean).join(" · ");
      if (c.pago) nc = efParcelaEmAberto(nc, quem, agora);
      nc = { ...nc, valor };
      delete nc.valorFatura;
      ajustes[c.id] = efCent(valor - base);
      leva = resto; levaDe = levaDe || efMesCurto(c.vencimento);
    }
    if (Math.abs(leva) >= 0.01 && !prox) nota = [nota, `saldo de ${leva > 0 ? "" : "−"}${efMoedaCurta(leva)} sem parcela seguinte`].filter(Boolean).join(" · ");
    if (nota) nc.notaSaldo = nota; else delete nc.notaSaldo;
    if (nota) notas[c.id] = nota;
    // Os papéis dos recebimentos (o cheque, o comprovante do PIX) ficam
    // também na parcela da obra: quem abre a conta da obra vê o papel.
    // Os que vieram de lançamento levam o id dele e saem junto com ele.
    const dosMovs = [];
    movs.forEach((m) => ((m && m.anexos) || []).forEach((a) => { if (a) dosMovs.push({ ...a, lancamentoId: m.lancamentoId || "" }); }));
    const juntos = (Array.isArray(c.anexos) ? c.anexos : []).filter((a) => a && !a.lancamentoId).concat(dosMovs);
    if (juntos.length) nc.anexos = juntos; else delete nc.anexos;
    if (efCent(nc.valor) !== efCent(c.valor) && c.pago === nc.pago) nc = efAto(nc, "recalibrada", quem, agora, nota);
    novas[c.id] = nc;
  });
  for (const k of Object.keys(ajustes)) if (Math.abs(ajustes[k]) < 0.005) delete ajustes[k];
  const contratos = ct ? (ob.contratos || []).map((x) => {
    if (!x || x.id !== ct.id) return x;
    const y = { ...x };
    if (Object.keys(ajustes).length) y.ajustesSaldo = ajustes; else delete y.ajustesSaldo;
    if (Object.keys(notas).length) y.notasSaldo = notas; else delete y.notasSaldo;
    if (Math.abs(leva) >= 0.01) y.saldoGestao = efCent(leva); else delete y.saldoGestao;
    return y;
  }) : ob.contratos;
  return { ...ob, contratos,
    contasPagar: (ob.contasPagar || []).map((c) => (c && novas[c.id] ? novas[c.id] : c)) };
}

// Desfaz na obra o que o lançamento tinha feito. A forma de agora tira o
// movimento e refaz o saldo; as antigas (a receita que baixou a parcela, o
// estorno que a reabriu) voltam como estavam.
function desfazerGestaoNaObra(obra, l, quem, agoraIso) {
  const o = (l && l.origem) || {};
  const ob = obra || {};
  if (!ehLigacaoDaGestao(o) || o.obraId !== ob.id) return { obra: ob };
  const agora = agoraIso || new Date().toISOString();
  const p = parcelaDoLancamento(ob, l);
  if (!p) return { obra: ob };
  const troca = (nova) => ({ ...ob, contasPagar: (ob.contasPagar || []).map((c) => (c && c.id === p.id ? nova : c)) });
  if (o.tipo === "gestao") {
    const movs = (p.movimentos || []).filter((m) => m && m.lancamentoId !== l.id);
    let nova = { ...p, movimentos: movs };
    if (!movs.length) {
      delete nova.movimentos;
      if (nova.pago) nova = efParcelaEmAberto(nova, quem, agora);
    } else if (!movs.some((m) => Number(m.valor) > 0) && nova.pago) {
      nova = efParcelaEmAberto(nova, quem, agora);
    }
    return { obra: recalibrarGestao(troca(nova), p.contratoId || "", quem, agora) };
  }
  if (o.tipo === "conta") {
    if (!p.pago) return { obra: ob };
    if (o.baixou === false) {
      if (o.pagoEmAntes == null || o.pagoEmAntes === p.pagoEm) return { obra: ob };
      return { obra: troca(efAto({ ...p, pagoEm: o.pagoEmAntes }, "editada", quem, agora)) };
    }
    return { obra: troca(efParcelaEmAberto(p, quem, agora)) };
  }
  // estorno antigo: a parcela volta ao pagamento de antes
  const lista = p.estornos || [];
  const i = lista.findIndex((e) => e && e.lancamentoId === l.id);
  if (i < 0) return { obra: ob };
  if (i !== lista.length - 1 || p.pago) {
    return { obra: ob, erro: `A parcela ${p.parcela || ""} foi paga de novo depois deste estorno. Desfaça esse pagamento antes.`.replace("  ", " ") };
  }
  const e = lista[i];
  const a = e.antes || {};
  const nova = efAto({ ...p, pago: true, pagoEm: a.pagoEm || e.em || "", valorPago: efCent(a.valorPago || e.valor),
    contabilizadoEm: a.contabilizadoEm || efDiaLocal(agoraIso), estornos: lista.slice(0, i) }, "paga", quem, agora, "estorno desfeito");
  if (!nova.estornos.length) delete nova.estornos;
  return { obra: troca(nova) };
}

// O lançamento `l` (com id) entra no saldo do mês dele, na parcela daquele
// mês. `antes` é o lançamento como estava gravado: o que ele tinha feito é
// desfeito primeiro. Devolve a obra nova e a `origem` do lançamento.
function gestaoNaObra(obra, l, antes, quem, agoraIso) {
  const ob0 = obra || {};
  const lan = l || {};
  const agora = agoraIso || new Date().toISOString();
  let ob = ob0;
  const ant = antes && ehLigacaoDaGestao(antes.origem) && antes.origem.obraId === ob0.id ? antes : null;
  if (ant) {
    const d = desfazerGestaoNaObra(ob, ant, quem, agora);
    if (d.erro) return { obra: ob0, erro: d.erro };
    ob = d.obra;
  }
  const estorno = Number(lan.valor) < 0 || !!lan.estorno;
  const valor = efCent(Math.abs(Number(lan.valor) || 0));
  if (!(valor > 0)) return { obra: ob, origem: null };
  const em = String(lan.lancadoEm || "").slice(0, 10);
  const comp = String(lan.competencia || em).slice(0, 7);
  const p = parcelaDoMesNaGestao(ob, comp);
  if (!p) return { obra: ob, origem: null };
  const papeis = anexosDaTransacao(lan).filter((a) => a && (a.url || a.public_id));
  const mov = { lancamentoId: lan.id || "", em: em || `${comp}-01`, valor: estorno ? -valor : valor,
    ...(papeis.length ? { anexos: papeis.map((a) => ({ ...a })) } : {}) };
  let movs;
  if (!estorno && p.pago && !Array.isArray(p.movimentos) && Math.abs(efCent(Number(p.valorPago) || Number(p.valor)) - valor) < 0.01) {
    // já baixada na obra, no mesmo valor: é esse pagamento — passa a ter a
    // data do banco
    movs = [mov];
  } else {
    movs = movimentosDaParcela(p).concat([mov]);
  }
  const obraMov = { ...ob, contasPagar: (ob.contasPagar || []).map((c) => (c && c.id === p.id ? { ...c, movimentos: movs } : c)) };
  return { obra: recalibrarGestao(obraMov, p.contratoId || "", quem, agora),
    origem: { obraId: ob.id, tipo: "gestao", refId: p.id, contratoId: p.contratoId || "", contaObra: EF_CONTA_GESTAO_NA_OBRA } };
}

// O que a tela mostra antes de gravar: a parcela do mês e o saldo dela, a
// parcela seguinte (antes e depois) e o pago do contrato.
function previaDaGestao(obra, l, antes) {
  const ob = obra || {};
  const r = gestaoNaObra(ob, l, antes, "", "2000-01-01T00:00:00Z");
  if (r.erro) return { erro: r.erro };
  if (!r.origem) return null;
  const pago = (o, cid) => efCent(contasDaGestao(o, cid).reduce((t, c) => t + movimentosDaParcela(c).reduce((s, m) => s + (Number(m.valor) || 0), 0), 0));
  const total = (o, cid) => efCent(contasDaGestao(o, cid).reduce((t, c) => t + (Number(c.valor) || 0), 0));
  const cid = r.origem.contratoId;
  const depois = contasDaGestao(r.obra, cid);
  const i = depois.findIndex((c) => c.id === r.origem.refId);
  const p = depois[i];
  const prox = depois.slice(i + 1).find((c) => !c.pago) || null;
  const proxAntes = prox ? (ob.contasPagar || []).find((c) => c && c.id === prox.id) : null;
  const pctDe = (v, t) => (t > 0 ? Math.round((v / t) * 1000) / 10 : 0);
  const tot = total(r.obra, cid);
  return {
    mes: efMesCurto(l && (l.competencia || l.lancadoEm)),
    parcela: { n: Number(p.parcela) || i + 1, de: Number(p.totalParcelas) || depois.length, pago: !!p.pago,
      valorPago: efCent(p.valorPago), fatura: efCent(p.valorFatura != null ? p.valorFatura : p.valor), nota: p.notaSaldo || "" },
    proxima: prox ? { n: Number(prox.parcela) || 0, vencimento: prox.vencimento || "", antes: efCent(proxAntes ? proxAntes.valor : prox.valor),
      depois: efCent(prox.valor), nota: prox.notaSaldo || "" } : null,
    contrato: { antes: pago(ob, cid), depois: pago(r.obra, cid), total: tot,
      pctAntes: pctDe(pago(ob, cid), tot), pctDepois: pctDe(pago(r.obra, cid), tot) },
  };
}

// ── Campo de valor em reais, formatado enquanto se digita ──────────
// A tela mostra 18.000,50; o que vai para o formulário é "18000,50" — sem
// ponto de milhar, que o leitor de número (numeroDeCampo, efNumero) leria
// como decimal quando não há vírgula. Os pontos são da tela: quem digita
// só põe os números e, se quiser centavos, a vírgula.
function valorBRDigitado(texto, opcoes) {
  const bruto = String(texto == null ? "" : texto);
  const neg = !!(opcoes && opcoes.negativo) && /^\s*-/.test(bruto);
  let t = bruto.replace(/[^\d,]/g, "");
  const i = t.indexOf(",");
  if (i >= 0) t = t.slice(0, i + 1) + t.slice(i + 1).replace(/,/g, "").slice(0, 2);
  t = t.replace(/^0+(?=\d)/, "");
  if (t.charAt(0) === ",") t = "0" + t;
  return (neg ? "-" : "") + t;
}
// O valor que já estava no formulário (número, "18000,00", "18.000,00").
// Sem vírgula, o ponto é decimal — a mesma leitura do resto do sistema.
function valorBRDeFora(v) {
  if (v == null || v === "") return "";
  if (typeof v === "number") return Number.isFinite(v) ? valorBRDigitado(String(v).replace(".", ","), { negativo: true }) : "";
  const s = String(v).replace(/r\$/i, "").replace(/\s/g, "");
  return valorBRDigitado(s.indexOf(",") >= 0 ? s.replace(/\./g, "") : s.replace(".", ","), { negativo: true });
}
function valorBRNaTela(canon) {
  const s = String(canon || "");
  const neg = s.charAt(0) === "-";
  const partes = (neg ? s.slice(1) : s).split(",");
  const inteira = (partes[0] || "").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return (neg ? "-" : "") + inteira + (partes.length > 1 ? "," + partes[1] : "");
}
// As casas decimais que ainda faltam no que está na tela ("210.000" → ",00",
// "210.000,5" → "0"): o campo mostra em cinza enquanto a pessoa digita.
function valorBRCasasQueFaltam(tela) {
  const s = String(tela || "");
  if (!/\d/.test(s)) return "";
  const i = s.indexOf(",");
  if (i < 0) return ",00";
  return "00".slice(0, Math.max(0, 2 - (s.length - i - 1)));
}
// O estorno já gravado (valor negativo, ou marcado como estorno) é editado
// com o sinal dele: o campo de valor só lê números, e abrir um estorno de
// −500 e salvar gravava +500 — a saída virava entrada sem ninguém pedir.
function efSinalFixoDoEstorno(inicial) {
  const i = inicial || {};
  return !!(i.id && (i.estorno || efValorDoCampo(i.valor) < 0));
}
function efValorComSinalDoEstorno(v, inicial) {
  const n = efValorDoCampo(v);
  return efSinalFixoDoEstorno(inicial) ? -Math.abs(n) : n;
}
// Ao sair do campo: sempre com os centavos.
function valorBRCompleto(canon) {
  const s = String(canon || "");
  if (!s || s === "-") return "";
  const neg = s.charAt(0) === "-";
  const partes = (neg ? s.slice(1) : s).split(",");
  if (!partes[0] && !partes[1]) return "";
  return (neg ? "-" : "") + (partes[0] || "0") + "," + String(partes[1] || "").padEnd(2, "0").slice(0, 2);
}

// Ctrl+V de um arquivo copiado no Explorer/Finder: o navegador entrega o
// arquivo no evento de colar. Só interessa o primeiro arquivo — texto colado
// (um número no campo de saldo, por exemplo) segue o caminho normal.
function arquivoDoColar(dados) {
  if (!dados) return null;
  const arquivos = dados.files;
  if (arquivos && arquivos.length) return arquivos[0];
  const itens = dados.items || [];
  for (let i = 0; i < itens.length; i++) {
    const it = itens[i];
    if (it && it.kind === "file" && typeof it.getAsFile === "function") {
      const f = it.getAsFile();
      if (f) return f;
    }
  }
  return null;
}

// ── Estorno no extrato: achar o lançamento original ─────────────
// "ESTORNO PIX EMITIDO · Estorno Pix 76.966.860/0001-46" é o banco
// devolvendo um pagamento. O original é a saída do MESMO valor, antes, de
// preferência com o mesmo documento (CNPJ/CPF) no histórico do banco ou no
// cadastro do fornecedor. Achado, o estorno vai para a mesma conta, unidade,
// cliente/obra e fornecedor — e, se o original nasceu numa obra, para a
// mesma conta e etapa da obra.
function ehLinhaDeEstorno(historico) { return /^estorno\b/.test(efSemAcento(historico)); }
function ladoNoBancoDoLancamento(l) {
  const c = contaEscritorio(l && l.contaId); const g = c && grupoEscritorio(c.grupo);
  return g ? (g.sinal < 0 ? -1 : 1) * ((Number(l.valor) || 0) < 0 ? -1 : 1) : 0;
}
function originalDoEstorno(movimento, lancamentos, opcoes) {
  const m = movimento || {};
  if (!ehLinhaDeEstorno(m.historico)) return null;
  const valor = efCentavos(Math.abs(Number(m.valor) || 0));
  if (!(valor > 0)) return null;
  const ladoOriginal = Number(m.valor) > 0 ? -1 : 1;     // o crédito estorna uma saída
  const ate = String(m.data || "").slice(0, 10);
  const desde = (() => { const d = new Date(ate + "T12:00:00Z"); if (isNaN(d)) return ""; d.setUTCDate(d.getUTCDate() - 180); return d.toISOString().slice(0, 10); })();
  const doc = documentoDoHistorico(m.historico);
  const digitos = (x) => String(x || "").replace(/\D/g, "");
  const fornPorId = new Map(((opcoes && opcoes.fornecedores) || []).filter(Boolean).map((f) => [f.id, f]));
  const jaEstornados = new Set((lancamentos || []).map((l) => l && l.estornoDe).filter(Boolean));
  const dataDe = (l) => String(l.lancadoEm || "").slice(0, 10);
  const cands = (lancamentos || []).filter((l) => l && !l.estorno && !jaEstornados.has(l.id)
    && Math.abs(efCentavos(Math.abs(Number(l.valor) || 0)) - valor) < 0.01
    && ladoNoBancoDoLancamento(l) === ladoOriginal
    && dataDe(l) && (!ate || dataDe(l) <= ate) && (!desde || dataDe(l) >= desde));
  if (!cands.length) return null;
  const pontos = (l) => {
    let p = 0;
    if (doc && documentoDoHistorico(l.historicoBanco) === doc) p += 10;
    const f = l.fornecedorId ? fornPorId.get(l.fornecedorId) : null;
    if (doc && f && digitos(f.cnpjCpf) === doc) p += 6;
    if (/pix/i.test(m.historico || "") && /pix/i.test(l.historicoBanco || "")) p += 1;
    return p;
  };
  const lista = cands.map((l) => ({ l, p: pontos(l) }))
    .sort((a, b) => (b.p - a.p) || dataDe(b.l).localeCompare(dataDe(a.l)));
  const [a, b] = lista;
  // Empate sem pista (dois pagamentos do mesmo valor): se os empatados têm a
  // MESMA classificação — três taxas iguais da prefeitura na mesma obra —,
  // qualquer um serve e o estorno sai igual. Se diferem, não se chuta.
  if (b && a.p === b.p && a.p < 6) {
    const chave = (l) => [l.contaId, l.unidadeId, l.clienteId || l.cliente, l.projeto, l.obraId, l.empreendimentoId,
      efSemAcento(l.fornecedor), (l.origem || {}).obraId, (l.origem || {}).contaObra].map((x) => String(x || "")).join("|");
    const empatados = lista.filter((x) => x.p === a.p);
    if (empatados.some((x) => chave(x.l) !== chave(a.l))) return null;
  }
  return { lancamento: a.l, porDocumento: a.p >= 6 };
}
// A sugestão do estorno: os campos do original. Original que nasceu numa
// obra volta para a obra, na mesma conta e etapa (item a item, se eram
// vários) — e a tela grava como estorno.
// A conta da obra que é a outra ponta de um lançamento da base antiga, que
// veio sem ligação: o mesmo papel (doc = documento) ou o mesmo valor pago até
// 3 dias de diferença — e que nenhum outro lançamento já reclame para si.
function contasDaObraSemLigacao(o, obras, lancamentos) {
  const dia = String((o && o.lancadoEm) || "").slice(0, 10);
  const valor = efCentavos(Math.abs(Number(o && o.valor) || 0));
  const achadas = [], peloPapel = [];
  for (const ob of obras || []) {
    if (!ob) continue;
    for (const k of (ob.contasPagar || [])) {
      if (!k || !k.pago || k.estorno) continue;
      const v = efCentavos(Math.abs(Number(k.valorPago) || Number(k.valor) || 0));
      const mesmoPapel = !!o.documento && String(k.doc || "") === String(o.documento);
      // mesmo valor no mesmo dia — ou até 3 dias de diferença (a obra anota o
      // dia em que lançou, o escritório o dia do banco)
      const mesmoDia = Math.abs(v - valor) < 0.01 && efDias(String(k.pagoEm || "").slice(0, 10), dia) <= 3;
      if (!mesmoPapel && !mesmoDia) continue;
      if (lancamentosLigadosAsContas(lancamentos, ob.id, [k]).length) continue;
      (mesmoPapel ? peloPapel : achadas).push({ ob, k });
    }
  }
  // o mesmo papel decide: duas RRTs iguais no mesmo dia se separam pelo número
  return peloPapel.length ? peloPapel : achadas;
}
// As obras do dono do lançamento (cliente da gestão ou empreendimento).
function obrasDoDonoDoLancamento(o, obras) {
  const origem = (o && o.origem) || {};
  if (origem.obraId) return (obras || []).filter((x) => x && x.id === origem.obraId);
  const dono = (o && (o.empreendimentoId || o.clienteId)) || "";
  return dono ? (obras || []).filter((x) => x && x.clienteId === dono) : [];
}

function sugestaoDeEstorno(movimento, lancamentos, ctx) {
  const c = ctx || {};
  const achado = originalDoEstorno(movimento, lancamentos, c);
  if (!achado) return null;
  const o = achado.lancamento;
  const dia = String(o.lancadoEm || "").slice(0, 10).split("-").reverse().join("/");
  const nomeConta = (contaEscritorio(o.contaId) || {}).nome || o.contaId;
  const motivos = [`estorno do lançamento de ${dia}: ${nomeConta}${o.fornecedor ? " · " + o.fornecedor : ""}${o.projeto ? " · " + o.projeto : ""}`
    + (achado.porDocumento ? " (mesmo CNPJ/CPF)" : " (mesmo valor)")];
  const desc = "Estorno — " + String(o.descricao || nomeConta).replace(/^estorno\s*[—-]\s*/i, "");
  const origem = o.origem || {};
  let obra = origem.obraId ? ((c.obras || []).find((x) => x && x.id === origem.obraId) || null) : null;
  let contasDaObra = obra ? contasLigadasAoLancamento(obra, o) : [];
  // Regra das duas pontas: o que existe no escritório E na obra/empreendimento
  // estorna nas duas. Original de obra que não está ligado (veio da base
  // antiga) procura a conta dele na obra — mesmo papel, ou mesmo valor no
  // mesmo dia — e, achando uma só, liga junto com o estorno. Não achando,
  // não estorna só de um lado: manda para o formulário, já no caminho da obra.
  let ligarOriginal = null;
  const ladoDeObra = o.unidadeId === "gestao_obras" || o.unidadeId === "empreendimento" || !!origem.obraId;
  if (ladoDeObra && !(obra && contasDaObra.length)) {
    const dono = o.empreendimentoId || o.clienteId || "";
    const obrasDele = origem.obraId ? (obra ? [obra] : [])
      : (dono ? (c.obras || []).filter((x) => x && x.clienteId === dono) : []);
    if (obrasDele.length || origem.obraId) {
      const candidatas = contasDaObraSemLigacao(o, obrasDele, lancamentos);
      if (candidatas.length === 1) {
        obra = candidatas[0].ob; contasDaObra = [candidatas[0].k];
        ligarOriginal = { id: o.id, origem: { obraId: obra.id, tipo: "conta", refId: candidatas[0].k.id, contaObra: candidatas[0].k.contaId } };
      } else {
        const ob0 = obrasDele.length === 1 ? obrasDele[0] : null;
        const cli = (c.clientes || []).find((x) => x && x.id === ((ob0 && ob0.clienteId) || dono)) || null;
        const emp = ehEmpreendimento(cli) || o.unidadeId === "empreendimento";
        const nomes = obrasDele.map((x) => x.nome).filter(Boolean).join(", ") || "da obra";
        return { campos: { unidadeId: emp ? "empreendimento" : "gestao_obras", contaFonte: "obra", contaId: "",
            clienteId: cli ? cli.id : (o.clienteId || ""), cliente: cli ? cli.nome : (o.cliente || ""), empreendimentoId: emp ? (cli ? cli.id : dono) : "",
            obraIdAlvo: ob0 ? ob0.id : "", projeto: ob0 ? (ob0.nome || "") : (o.projeto || ""),
            fornecedor: o.fornecedor || "", fornecedorId: o.fornecedorId || "", descricao: desc, estornoDe: o.id },
          de: o, estorno: true, daObra: true, naObra: true, motivos,
          bloqueio: `O lançamento original está só no escritório — a obra ${nomes} não tem a conta dele ligada. `
            + "Escolha a conta e a etapa da obra para o estorno sair nas duas bases." };
      }
    }
  }
  if (obra && contasDaObra.length) {
    const cli = (c.clientes || []).find((x) => x && x.id === obra.clienteId) || null;
    const emp = ehEmpreendimento(cli);
    const c0 = contasDaObra[0];
    const campos = {
      unidadeId: emp ? "empreendimento" : "gestao_obras", contaFonte: "obra", contaId: c0.contaId,
      clienteId: cli ? cli.id : "", cliente: cli ? cli.nome : "", empreendimentoId: emp && cli ? cli.id : "",
      obraIdAlvo: obra.id, projeto: obra.nome || "", fornecedor: o.fornecedor || "", fornecedorId: o.fornecedorId || "",
      descricao: desc, estornoDe: o.id, ...(ligarOriginal ? { ligarOriginal } : {}),
    };
    if (contasDaObra.length === 1) campos.etapaUnica = c0.etapa || "";
    else campos.itens = contasDaObra.map((x) => ({ descricao: x.descricao || "", insumoCodigo: x.insumoCodigo || "",
      grupoMaterial: x.grupoMaterial || "", quantidade: Math.abs(Number(x.quantidade) || 1), unidade: x.unidade || "vb",
      unitario: Math.abs(Number(x.unitario) || 0), bruto: efCentavos(Math.abs(Number(x.valorPago) || Number(x.valor) || 0)),
      etapa: x.etapa || "", contaId: x.contaId || c0.contaId }));
    return { campos, de: o, estorno: true, daObra: true, naObra: true, motivos };
  }
  const campos = { descricao: desc, estornoDe: o.id };
  for (const k of ["contaId", "unidadeId", "cliente", "clienteId", "empreendimentoId", "projeto", "obraId", "fornecedor", "fornecedorId", "obraEncerrada"]) {
    if (o[k] != null && o[k] !== "") campos[k] = o[k];
  }
  return { campos, de: o, estorno: true, daObra: false, motivos };
}
// O lançamento pronto do estorno, para gravar sem abrir o formulário.
function lancamentoDoEstornoDoExtrato(movimento, mes, sug, fechamentos) {
  if (!sug || !sug.estorno) return { erro: "Sem o lançamento original." };
  if (sug.bloqueio) return { erro: sug.bloqueio };
  const base = lancamentoDaLinhaDoExtrato(movimento, mes, sug);
  const valor = efCentavos(Math.abs(Number((movimento || {}).valor) || 0));
  if (sug.naObra) {
    const c = sug.campos;
    const nomeConta = ((typeof PLANO_CONTAS !== "undefined" ? PLANO_CONTAS : []).find((x) => x && x.id === c.contaId) || {}).nome || "";
    const itens = (c.itens && c.itens.length) ? c.itens : itensDoCustoOuUnico([], valor, c.etapaUnica || "", c.contaId, c.descricao || nomeConta, "");
    if (!itens.length || itens.some((i) => !i.etapa)) return { erro: "Estorno de obra: confira a etapa no formulário." };
    const { etapaUnica, sinalDoBanco, ...resto } = base;
    const trava = bloqueioPorMesFechado(String(base.lancadoEm || "").slice(0, 7), fechamentos);
    if (trava) return { erro: trava };
    return { lancamento: { ...resto, valor, itens, naObra: true, estornoNaObra: true } };
  }
  const l = comSinalDeEstorno({ ...base, valor });
  const ehEmp = l.unidadeId === "empreendimento";
  // o original pode ser da base antiga (obra pelo nome, sem cadastro): o
  // estorno espelha o original e vale pelo mesmo nome
  const erros = validarLancamentoEscritorio({ ...l, clienteId: l.clienteId || l.cliente,
    obraId: l.unidadeId === "gestao_obras" ? (l.obraId || l.projeto) : l.projeto,
    empreendimentoId: ehEmp ? l.empreendimentoId : l.projeto }, { fechamentos });
  return erros.length ? { erro: erros[0] } : { lancamento: l };
}

// ── Já está na obra: a outra ponta lançada antes ────────────────
// A conta foi lançada (ou importada) na obra e paga, mas nunca atravessou
// para o escritório — e agora a linha do banco aparece pendente. Lançá-la
// "de novo" pelo custo de obra criaria um segundo custo na obra. A trava:
// antes de lançar, procurar nas obras uma conta paga, do mesmo valor, perto
// da data do banco, que nenhum lançamento do escritório reclame — e LIGAR em
// vez de lançar.
function efDias(a, b) {
  const t = (s) => new Date(String(s || "").slice(0, 10) + "T12:00:00Z").getTime();
  const d = Math.abs(t(a) - t(b)) / 864e5;
  return Number.isFinite(d) ? d : Infinity;
}
function efPalavrasDaLinha(t) { return new Set(efSemAcento(t).split(/[^a-z0-9]+/).filter((w) => w.length >= 4)); }
// As contas pagas de uma obra que valem `valor`, até `janela` dias de `dia`,
// sem lançamento do escritório ligado. Pedido com vários itens conta como
// UMA transação (a mesma nota), como na ponte.
function contasIguaisNaObra(obra, valor, dia, lancamentos, janela) {
  const ob = obra || {};
  const v = efCentavos(Math.abs(Number(valor) || 0));
  // a planilha da obra costuma registrar semanas DEPOIS do banco (a data é a
  // do lançamento, não a do pagamento): aceita até `depois` dias à frente e
  // `antes` dias para trás
  const j = typeof janela === "object" && janela ? janela : { antes: janela == null ? 20 : janela, depois: janela == null ? 45 : janela };
  const achadas = [];
  const fontes = fontesDasContasPagas((ob.contasPagar || []).filter((c) => c && !c.estorno
    && !(c.formaPagamento === "cartao" || c.cartaoId) && !Array.isArray(c.movimentos)));
  for (const fonte of fontes) {
    if (Math.abs(efCentavos(fonte.valor) - v) >= 0.01) continue;
    const dias = efDias(fonte.data, dia);
    const depois = String(fonte.data || "").slice(0, 10) >= String(dia || "").slice(0, 10);
    if (!(dias <= (depois ? j.depois : j.antes))) continue;
    const contas = contasLigadasAoLancamento(ob, { origem: { obraId: ob.id, tipo: fonte.tipo, refId: fonte.refId } });
    if (!contas.length) continue;
    const id = idDaPonte(ob.id, fonte.tipo, fonte.refId);
    if ((lancamentos || []).some((l) => l && l.id === id)) continue;
    if (lancamentosLigadosAsContas(lancamentos, ob.id, contas).length) continue;
    achadas.push({ obra: ob, fonte, contas, dias });
  }
  return achadas;
}
function contaDaObraParaALinha(movimento, lancamentos, ctx) {
  const m = movimento || {};
  if (!(Number(m.valor) < 0)) return null;            // só o que saiu do banco
  const c = ctx || {};
  const hist = efPalavrasDaLinha(m.historico);
  const cands = [];
  for (const ob of c.obras || []) {
    if (!ob) continue;
    const cli = (c.clientes || []).find((x) => x && x.id === ob.clienteId) || null;
    const modo = modoDaPonte(ob, cli);
    for (const a of contasIguaisNaObra(ob, m.valor, m.data, lancamentos, { antes: 20, depois: 45 })) {
      if (!destinoNoEscritorio(a.fonte.contaId, modo, c)) continue;   // não passa pelo escritório
      const desc = efPalavrasDaLinha(a.fonte.descricao + " " + (a.fonte.fornecedor || "") + " " + (ob.nome || ""));
      let texto = 0; for (const w of desc) if (hist.has(w)) texto++;
      cands.push({ ...a, cliente: cli, texto });
    }
  }
  if (!cands.length) return null;
  cands.sort((x, y) => (y.texto - x.texto) || (x.dias - y.dias));
  const [a, b] = cands;
  // dois do mesmo valor sem nada que os separe: não escolhe por conta própria
  if (b && b.texto === a.texto && b.dias === a.dias) return null;
  const dia = String(a.fonte.data || "").slice(0, 10).split("-").reverse().join("/");
  return {
    jaNaObra: true, daObra: true, obra: a.obra, cliente: a.cliente, fonte: a.fonte, contas: a.contas, planoObra: c.planoObra,
    campos: { unidadeId: ehEmpreendimento(a.cliente) ? "empreendimento" : "gestao_obras", contaFonte: "obra", contaId: a.fonte.contaId,
      clienteId: (a.cliente && a.cliente.id) || a.obra.clienteId || "", cliente: (a.cliente && a.cliente.nome) || "",
      obraIdAlvo: a.obra.id, projeto: a.obra.nome || "", fornecedor: a.fonte.fornecedor || "", descricao: a.fonte.descricao || "" },
    motivos: [`já está na obra ${a.obra.nome || ""}: ${a.fonte.descricao || "conta"}${a.fonte.fornecedor ? " · " + a.fonte.fornecedor : ""} · paga em ${dia}`],
  };
}
// O lançamento do escritório que liga a linha do banco à conta da obra: é o
// mesmo que a ponte faria na baixa (mesmo id, mesma conta de destino, mesmo
// número de referência), com a data e o mês do banco.
function lancamentoDaLigacaoComObra(movimento, mes, sug, fechamentos, lancamentos) {
  if (!sug || !sug.jaNaObra) return { erro: "Sem conta na obra para ligar." };
  const r = lancamentosDaObraParaEscritorio(sug.obra, sug.cliente,
    { contasPagar: sug.contas, entradas: [], fechamentos, lancamentos, planoObra: sug.planoObra });
  const l = r.lancamentos[0];
  if (!l) return { erro: ((r.bloqueados[0] || r.ignorados[0] || {}).motivo) || "A conta da obra não atravessa para o escritório." };
  const m = movimento || {};
  const competencia = /^\d{4}-\d{2}$/.test(String(mes)) ? String(mes) : String(m.data || "").slice(0, 7);
  const trava = bloqueioPorMesFechado(competencia, fechamentos);
  if (trava) return { erro: trava };
  return { lancamento: { ...l, competencia, lancadoEm: String(m.data || l.lancadoEm).slice(0, 10),
    extratoId: m.id || "", historicoBanco: m.historico || "",
    ligarObra: { obraId: sug.obra.id, contaIds: sug.contas.map((c) => c.id) } } };
}

// ── Investido no empreendimento: o custo da obra inteira ─────────
// O escritório só vê o que passou pela conta dele. O empreendimento custou
// mais: compra no cartão, boleto pago por fora, aporte de sócio. O investido
// é o que o escritório tem (o banco manda) MAIS as contas pagas na obra que
// não têm lançamento no escritório — nem ligado, nem achável pelo papel ou
// pelo valor no dia (base antiga ainda sem ligação não conta duas vezes).
function investidoDoEmpreendimento(cliente, obras, lancamentos, opcoes) {
  const o = opcoes || {};
  const id = (cliente && cliente.id) || "";
  const pelaConta = resultadoEmpreendimento(lancamentos, id, o).investido;
  const obrasDele = (obras || []).filter((x) => x && x.clienteId === id);
  // Índices feitos uma vez: com ~5 mil lançamentos e milhares de contas,
  // procurar a ligação de cada conta na base inteira custava meio segundo a
  // cada desenho da tela. Só lançamento com origem.obraId pode ligar uma
  // conta daquela obra; só conta paga de mesmo valor (ou mesmo papel) pode
  // ser a outra ponta de um lançamento antigo sem ligação.
  const idsDasObras = new Set(obrasDele.map((x) => x.id));
  const ligadosPorObra = new Map();
  // A compra no cartão vira linha da fatura quando a fatura fecha — e essa
  // linha já conta em "pela conta" (emp_construcao). A conta da obra não
  // tem lançamento ligado, então contava de novo "por fora". O que as
  // faturas já cobriram de cada conta (obraId|refId) sai do "por fora".
  const cobertoPelaFatura = new Map();
  for (const l of lancamentos || []) {
    const og = (l && l.origem) || {};
    if (og.obraId && idsDasObras.has(og.obraId)) {
      if (!ligadosPorObra.has(og.obraId)) ligadosPorObra.set(og.obraId, []);
      ligadosPorObra.get(og.obraId).push(l);
    }
    if (og.tipo === "fatura" && Array.isArray(l.linhas)) {
      for (const x of l.linhas) {
        if (!x || !x.obraId || !x.refId || !idsDasObras.has(x.obraId)) continue;
        const k = x.obraId + "|" + x.refId;
        cobertoPelaFatura.set(k, efCentavos((cobertoPelaFatura.get(k) || 0) + (Number(x.valor) || 0)));
      }
    }
  }
  const temLigacao = (ob, k) => (ligadosPorObra.get(ob.id) || []).some((l) => ligaContaAoLancamento(l, ob.id, k));
  const valoresPagos = new Set(), papeis = new Set();
  for (const ob of obrasDele) {
    for (const k of ob.contasPagar || []) {
      if (!k || !k.pago || k.estorno) continue;
      valoresPagos.add(Math.round(Math.abs(Number(k.valorPago) || Number(k.valor) || 0) * 100));
      if (k.doc) papeis.add(String(k.doc));
    }
  }
  // as contas da obra que a base antiga do escritório já tem, sem ligação
  const achadas = new Set();
  for (const l of lancamentos || []) {
    if (!l || l.empreendimentoId !== id || (l.origem && l.origem.obraId)) continue;
    const c = contaEscritorio(l.contaId);
    if (!c || c.grupo !== "emp_saidas") continue;
    // sem conta de mesmo valor nem de mesmo papel, não há o que achar
    if (!valoresPagos.has(Math.round(Math.abs(Number(l.valor) || 0) * 100))
      && !(l.documento && papeis.has(String(l.documento)))) continue;
    const a = contasDaObraSemLigacao(l, obrasDele, lancamentos);
    if (a.length === 1) achadas.add(a[0].k.id);
  }
  let foraDaConta = 0;
  for (const ob of obrasDele) {
    for (const k of ob.contasPagar || []) {
      if (!k || !k.pago || achadas.has(k.id)) continue;
      if (EF_GRUPOS_CUSTO_OBRA.indexOf(ponteGrupoDaConta(k.contaId, o)) < 0) continue;
      if (temLigacao(ob, k)) continue;
      const valor = Number(k.valorPago) || Number(k.valor) || 0;
      // parcela do cartão em fatura fechada já está "pela conta"; o resto
      // das parcelas (faturas ainda abertas) segue por fora
      const coberto = cobertoPelaFatura.get(ob.id + "|" + k.id) || 0;
      foraDaConta = efCentavos(foraDaConta + (coberto ? Math.max(0, efCentavos(valor - coberto)) : valor));
    }
  }
  return { pelaConta, foraDaConta, total: efCentavos(pelaConta + foraDaConta) };
}

// ── Projetos ganhos: o que falta receber ─────────────────────────
// O orçamento ganho guarda o que foi fechado: valor, desconto e a condição
// (antecipado, parcelado, por etapas), com cada parcela, valor e data. Isso
// é o "a receber" do escritório — e nada vira receita antes do dinheiro cair
// no banco. Quando cai, a parcela inteira é Receita Projetos; a parte da
// engenharia é também custo de Parceiros e fica na reserva até pagar o
// engenheiro. Recebida = há lançamento ligado à parcela (origem "projeto").
// Como a parcela aparece nas descrições: "pagamento único antecipado",
// "parcela 2/4", "etapa 1/4 · Estudo Preliminar".
function rotuloDaParcelaDeProjeto(tipo, numero, total, nome) {
  if (total === 1) return tipo === "antecipado" ? "pagamento único antecipado" : "pagamento único";
  if (tipo === "etapas") return `etapa ${numero}/${total}${nome ? " · " + nome : ""}`;
  return `parcela ${numero}/${total}`;
}
function parcelasDosProjetos(orcamentos, clientes, lancamentos) {
  const out = [];
  const recebidos = new Map();
  for (const l of lancamentos || []) {
    const o = l && l.origem;
    if (!o || o.tipo !== "projeto" || o.parte !== "recebido") continue;
    recebidos.set(o.orcId + "|" + o.parcela, l);
  }
  for (const o of orcamentos || []) {
    if (!o || o.status !== "ganho" || !o.fechamento) continue;
    const f = o.fechamento;
    const ps = ((f.condicao && f.condicao.parcelas) || []).filter((p) => p && Number(p.valor) > 0);
    if (!ps.length) continue;
    const total = efCentavos(Number(f.valorTotalFechado) || ps.reduce((t, p) => t + Number(p.valor), 0));
    const eng = f.inclEng === false ? 0 : efCentavos(Number(f.valorEngFechado) || 0);
    const fracEng = total > 0 ? Math.min(1, Math.max(0, eng / total)) : 0;
    const cli = (clientes || []).find((c) => c && c.id === o.clienteId) || null;
    const tipo = (f.condicao && f.condicao.tipo) || "";
    // a última parcela fecha a conta da engenharia (3 × 1.666,67 daria um
    // centavo a mais que os 5.000 fechados) — quando as parcelas somam o total
    const somaPs = efCentavos(ps.reduce((t, p) => t + Number(p.valor), 0));
    const fechaNaUltima = eng > 0 && Math.abs(somaPs - total) < 0.01;
    let engAntes = 0;
    ps.forEach((p, i) => {
      const numero = Number(p.numero) || i + 1;
      const valor = efCentavos(p.valor);
      const engParte = fechaNaUltima && i === ps.length - 1
        ? efCentavos(Math.min(valor, Math.max(0, eng - engAntes)))
        : efCentavos(valor * fracEng);
      engAntes = efCentavos(engAntes + engParte);
      const l = recebidos.get(o.id + "|" + numero) || null;
      out.push({ orcId: o.id, numero, totalParcelas: ps.length, nome: p.nome || `Parcela ${numero}`,
        rotulo: rotuloDaParcelaDeProjeto(tipo, numero, ps.length, p.nome), valor, data: String(p.data || "").slice(0, 10),
        arq: efCentavos(valor - engParte), eng: engParte, clienteId: o.clienteId || "", cliente: (cli && cli.nome) || "",
        referencia: o.referencia || "", recebida: !!l, lancamentoId: l ? l.id : "" });
    });
  }
  return out;
}
// A linha de crédito do banco que é uma parcela de projeto a receber: o
// mesmo valor; com duas parcelas iguais, decide o nome do cliente no
// histórico e depois a data mais perto do vencimento.
function parcelaDeProjetoParaALinha(movimento, lancamentos, ctx) {
  const m = movimento || {};
  if (!(Number(m.valor) > 0)) return null;
  const c = ctx || {};
  const v = efCentavos(Number(m.valor));
  const hist = efPalavrasDaLinha(m.historico);
  const cands = parcelasDosProjetos(c.orcamentos, c.clientes, lancamentos)
    .filter((p) => !p.recebida && Math.abs(p.valor - v) < 0.01)
    .map((p) => { let t = 0; for (const w of efPalavrasDaLinha(p.cliente)) if (hist.has(w)) t++; return { p, t, d: p.data ? efDias(p.data, m.data) : 999 }; })
    .sort((a, b) => (b.t - a.t) || (a.d - b.d));
  if (!cands.length) return null;
  const [a, b] = cands;
  if (b && b.t === a.t && b.d === a.d) return null;
  const p = a.p;
  return { parcelaProjeto: p, daObra: false,
    campos: { unidadeId: "projetos", contaId: contasDaReceitaDeProjeto().arq, clienteId: p.clienteId, cliente: p.cliente, projeto: p.referencia,
      descricao: `Recebimento de projeto — ${p.rotulo}` },
    motivos: [`parcela ${p.numero}/${p.totalParcelas} do projeto ${p.cliente}${p.referencia ? " · " + p.referencia : ""}`] };
}
// O recebimento: a linha inteira em Receita Projetos (é o que o banco
// mostra) e, se o projeto tem engenharia, a parte dela entra como custo em
// Parceiros e como dinheiro guardado na reserva — um par fora do banco, que
// não muda o saldo.
// ── Engenharia: custo reconhecido no recebimento, pago pela reserva ──
// O projeto recebido entra inteiro em Receita de projetos; a parte da
// engenharia vira, no mesmo dia, custo em "Parceiros Arquitetos e
// Engenheiros" e dinheiro guardado na Reserva engenharia (os dois fora da
// conta). Quando o engenheiro é pago, o dinheiro sai da RESERVA — o custo já
// foi reconhecido; lançar em Parceiros de novo contaria duas vezes.
function saldoDaReservaEngenharia(lancamentos, clienteId) {
  if (!clienteId) return 0;
  let t = 0;
  for (const l of lancamentos || []) if (l && efDaFamilia(l.contaId, "res_engenharia") && l.clienteId === clienteId) t += Number(l.valor) || 0;
  return efCentavos(t);
}
// Saída em Parceiros de um cliente que tem engenharia guardada:
//   cabe na reserva  → vira saída da reserva (valor negativo na conta dela,
//                      pela conta do banco) — nada de custo de novo;
//   passa da reserva → o pagamento fica em Parceiros (é a linha do banco,
//                      inteira) e um par fora do banco tira dele a parte que
//                      a reserva cobre: só o que passou é custo novo.
// Saída lançada DIRETO na reserva (a fila copia o pagamento anterior, que
// já tinha virado res_engenharia; ou a pessoa escolhe a reserva) passa pela
// mesma régua: o que cabe sai da reserva, o que passa é custo em Parceiros.
// Sem isso a reserva do cliente ficava negativa e o custo não aparecia.
function ehSaidaDiretaNaReserva(l) {
  return !!l && efDaFamilia(l.contaId, "res_engenharia") && efPassouPeloBanco(l)
    && (efValorDoCampo(l.valor) < 0 || Number(l.sinalDoBanco) < 0);
}
function comoPagamentoDaReserva(l, lancamentos) {
  if (ehSaidaDiretaNaReserva(l)) {
    const { sinalDoBanco: _s, estorno: _e, pagoDaReserva: _p, ...semSinal } = l;
    const comoParceiro = { ...semSinal, contaId: "parceiros", valor: efCentavos(Math.abs(efValorDoCampo(l.valor))) };
    // reserva vazia (ou sem cliente): o pagamento inteiro é custo
    return comoPagamentoDaReserva(comoParceiro, lancamentos) || comoParceiro;
  }
  if (!l || !efDaFamilia(l.contaId, "parceiros") || l.estorno) return null;
  const v = efCentavos(Math.abs(efValorDoCampo(l.valor)));
  const saldo = saldoDaReservaEngenharia(lancamentos, l.clienteId);
  if (!(v > 0) || !(saldo > 0)) return null;
  const { sinalDoBanco: _s, ...resto } = l;
  if (v <= saldo + 0.005) {
    return { ...resto, contaId: "res_engenharia", valor: -v, estorno: true, pagoDaReserva: v,
      descricao: l.descricao || "Pagamento da engenharia (da reserva)" };
  }
  const comum = { tipo: "escritorio", unidadeId: l.unidadeId, clienteId: l.clienteId, cliente: l.cliente, projeto: l.projeto,
    competencia: l.competencia, lancadoEm: l.lancadoEm, fornecedor: l.fornecedor || "", contaBanco: "nao", conferido: true, estorno: true };
  const nome = l.descricao || "Pagamento da engenharia";
  return { ...resto, valor: v, pagoDaReserva: saldo, recebimentoExtras: [
    { ...comum, contaId: "parceiros", valor: -saldo, descricao: `Parte paga pela reserva — ${nome}` },
    { ...comum, contaId: "res_engenharia", valor: -saldo, descricao: `Reserva engenharia usada — ${nome}` },
  ] };
}

// Os pares do recebimento gravados com o principal: id e documento dele.
// O que passa pela conta (a receita da engenharia) leva a marca da linha do
// banco, como o principal; o que fica fora da conta já nasce conferido.
function extraDoRecebimento(x, base, i, numeroDoc, agora, marca) {
  const noBanco = (x || {}).contaBanco !== "nao";
  return { ...x, ...(noBanco && marca ? marca : {}), id: base + "_" + (i + 1), parDe: base, numeroDoc, criadoEm: agora,
    ...(noBanco ? {} : { conferidoEm: agora }) };
}
function lancamentosDoRecebimento(movimento, mes, sug, fechamentos) {
  const m = movimento || {};
  const p = sug && sug.parcelaProjeto;
  if (!p) return { erro: "Sem parcela de projeto." };
  const competencia = /^\d{4}-\d{2}$/.test(String(mes)) ? String(mes) : String(m.data || "").slice(0, 7);
  const trava = bloqueioPorMesFechado(competencia, fechamentos);
  if (trava) return { erro: trava };
  const valor = efCentavos(Math.abs(Number(m.valor) || 0));
  const comum = { tipo: "escritorio", unidadeId: "projetos", clienteId: p.clienteId, cliente: p.cliente, projeto: p.referencia,
    competencia, lancadoEm: String(m.data || "").slice(0, 10), fornecedor: "" };
  const orig = (parte) => ({ tipo: "projeto", orcId: p.orcId, parcela: p.numero, parte });
  const contas = contasDaReceitaDeProjeto();
  const eng = efCentavos(Math.min(p.eng, valor));
  // Com a subconta Engenharia, a receita já entra dividida: Arquitetura e
  // Engenharia, as duas pela conta e ligadas à mesma linha do banco. Lançada
  // antes do extrato, o fechamento soma as duas (mesmo recebimento) e casa
  // o total com o PIX. Sem a subconta, a linha inteira fica na conta da
  // arquitetura, como antes.
  const divide = !!contas.eng && eng > 0;
  const arqParte = divide ? efCentavos(valor - eng) : valor;
  const soEng = divide && arqParte < 0.005;          // projeto só de engenharia
  const banco = { contaBanco: "sim", extratoId: m.id || "", historicoBanco: m.historico || "" };
  const principal = { ...comum, ...banco, contaId: soEng ? contas.eng : contas.arq, valor: soEng ? eng : arqParte,
    descricao: `Recebimento de projeto — ${p.rotulo}${divide && !soEng ? " (arquitetura)" : ""}`, origem: orig("recebido") };
  const extras = eng > 0 ? [
    ...(divide && !soEng ? [
      { ...comum, ...banco, contaId: contas.eng, valor: eng,
        descricao: `Recebimento de projeto — ${p.rotulo} (engenharia)`, origem: orig("recebido-eng") },
    ] : []),
    { ...comum, contaId: "parceiros", valor: eng, contaBanco: "nao", conferido: true,
      descricao: `Custo da engenharia (parceiro) — ${p.rotulo}`, origem: orig("eng-custo") },
    { ...comum, contaId: "res_engenharia", valor: eng, contaBanco: "nao", conferido: true,
      descricao: `Reserva para pagar a engenharia — ${p.rotulo}`, origem: orig("eng-reserva") },
  ] : [];
  return { lancamento: { ...principal, recebimentoExtras: extras } };
}

// Projeto ganho com parcela JÁ RECEBIDA (o antecipado que caiu na conta no
// dia do fechamento): os mesmos lançamentos do "Receber parcela" da fila —
// a parcela inteira em Receita de projetos, pela conta, e a parte da
// engenharia indo para a reserva —, sem esperar o extrato. Quando o extrato
// chegar, a linha do PIX casa com o lançamento pelo valor.
//   orc         o orçamento já com status "ganho" e o fechamento
//   numeros     as parcelas recebidas (1, 2…)
//   ctx         { clientes, lancamentos, fechamentos, novoId(), numeroDoc(lista), agora }
function lancamentosDoGanhoRecebido(orc, numeros, ctx) {
  const c = ctx || {};
  const quais = new Set((numeros || []).map(Number));
  if (!orc || !quais.size) return { lancamentos: [] };
  const lancs = (c.lancamentos || []).slice();
  const parcelas = parcelasDosProjetos([orc], c.clientes, lancs).filter((p) => quais.has(p.numero) && !p.recebida);
  const novos = [];
  for (const p of parcelas) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.data)) return { erro: `A ${p.nome} está sem data — informe o dia em que o cliente pagou.` };
    const r = lancamentosDoRecebimento({ id: "", data: p.data, valor: p.valor, historico: "" }, p.data.slice(0, 7), { parcelaProjeto: p }, c.fechamentos);
    if (r.erro) return { erro: r.erro };
    const { recebimentoExtras, extratoId: _e, historicoBanco: _h, ...principal } = r.lancamento;
    const agora = c.agora || new Date().toISOString();
    const id = typeof c.novoId === "function" ? c.novoId() : String(Date.now());
    const numeroDoc = typeof c.numeroDoc === "function" ? c.numeroDoc(lancs.concat(novos)) : "";
    novos.push({ ...principal, id, numeroDoc, criadoEm: agora },
      ...recebimentoExtras.map((x, i) => extraDoRecebimento(x, id, i, numeroDoc, agora)));
  }
  return { lancamentos: novos };
}
// Parcela recebida marcada à mão, em "Projetos a receber": para o escritório
// que não traz o extrato do banco, era o único jeito de o projeto ganho
// virar Receita de projetos depois do fechamento. Mesmos lançamentos do
// "Receber parcela" da fila; o dia e o valor são os que a pessoa informa.
// Quando o extrato chegar, a linha casa com o lançamento pelo valor.
//   p     a parcela (de parcelasDosProjetos)
//   ctx   { lancamentos, fechamentos, novoId(), numeroDoc(lista), agora }
function lancamentosDaParcelaRecebida(p, dia, valor, ctx) {
  const c = ctx || {};
  if (!p) return { erro: "Parcela não encontrada." };
  if (p.recebida) return { erro: "Esta parcela já foi recebida." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dia || ""))) return { erro: "Informe o dia em que o dinheiro entrou." };
  const v = efCentavos(Math.abs(efValorDoCampo(valor)));
  if (!(v > 0)) return { erro: "Informe o valor recebido." };
  const r = lancamentosDoRecebimento({ id: "", data: dia, valor: v, historico: "" }, String(dia).slice(0, 7), { parcelaProjeto: p }, c.fechamentos);
  if (r.erro) return { erro: r.erro };
  const { recebimentoExtras, extratoId: _e, historicoBanco: _h, ...principal } = r.lancamento;
  const agora = c.agora || new Date().toISOString();
  const id = typeof c.novoId === "function" ? c.novoId() : String(Date.now());
  const numeroDoc = typeof c.numeroDoc === "function" ? c.numeroDoc(c.lancamentos || []) : "";
  return { lancamentos: [{ ...principal, id, numeroDoc, criadoEm: agora },
    ...recebimentoExtras.map((x, i) => extraDoRecebimento(x, id, i, numeroDoc, agora))] };
}
// O orçamento ganho que volta atrás (perdido ou excluído): o que o ganho
// lançou no escritório sai junto — a receita, o custo da engenharia, a
// reserva e a passagem para a subconta Engenharia. Mês fechado trava.
//   devolve { lancamentos, removidos, recebido, ligadoAoBanco, trava }
function lancamentosSemOrcamento(data, orcId) {
  const d = data || {};
  const atuais = d.lancamentos || [];
  const doOrc = (l) => !!l && (l.origem || {}).tipo === "projeto" && (l.origem || {}).orcId === orcId;
  const doOrcL = atuais.filter(doOrc);
  // o lançamento do extrato que foi LIGADO à parcela (A receber, "usar
  // este") não nasceu do ganho: volta a ser o que era, sem a ligação
  const ligados = new Map(doOrcL.filter((l) => (l.origem || {}).ligado).map((l) => [l.id, l]));
  const ids = new Set(doOrcL.map((l) => l.id));
  const sai = (l) => !!l && ((ids.has(l.id) && !ligados.has(l.id)) || (l.parDe && ids.has(l.parDe)));
  const removidos = atuais.filter(sai);
  const vazio = { lancamentos: atuais, removidos: [], devolvidos: 0, recebido: 0, ligadoAoBanco: false, trava: "" };
  if (!removidos.length && !ligados.size) return vazio;
  const volta = (l) => { const { origem: o, ...resto } = l; return { ...resto, ...((o && o.antes) || {}) }; };
  const lista = atuais.filter((l) => !sai(l)).map((l) => (l && ligados.has(l.id) ? volta(l) : l));
  const fech = fechamentosDoEscritorio(d);
  const meses = [...new Set(removidos.concat([...ligados.values()]).map((l) => String(l.competencia || "")).filter(Boolean))].sort();
  const fechado = meses.find((m) => bloqueioPorMesFechado(m, fech));
  // o engenheiro já foi pago pela reserva: sem o recebimento ela ficaria negativa
  const clientes = [...new Set(removidos.map((l) => l.clienteId).filter(Boolean))];
  const negativo = clientes.map((c) => saldoDaReservaEngenharia(lista, c)).find((v) => v < -0.005);
  // o que nasceu do ganho (o par do lançamento ligado volta junto com ele)
  const doGanho = removidos.filter((l) => !(l.parDe && ligados.has(l.parDe)));
  const recebido = efCentavos(doGanho.filter((l) => ["recebido", "recebido-eng"].indexOf((l.origem || {}).parte) >= 0).reduce((t, l) => t + (Number(l.valor) || 0), 0));
  const trava = fechado ? `O recebimento deste projeto está em ${efMesPorExtenso(fechado)}, que está fechado. Abra o mês antes.`
    : negativo != null ? `O engenheiro já foi pago pela reserva deste cliente: sem o recebimento, a reserva ficaria negativa em R$ ${Math.abs(negativo).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}. Reclassifique ou desfaça esse pagamento antes.`
    : "";
  return { lancamentos: lista, removidos, doGanho: doGanho.length, devolvidos: ligados.size, recebido,
    ligadoAoBanco: doGanho.some((l) => String(l.extratoId || "").trim()), trava };
}
// O aviso da janela de confirmação (ou "" quando não há o que avisar): o
// projeto que sai de Em Andamento, o recebimento que sai do financeiro e a
// obra que já nasceu dele (essa fica).
function avisoDoOrcamentoQueVolta(r, data, orcId) {
  const d = data || {};
  const partes = [];
  if (orcId && (d.projetos || []).some((p) => p && p.orcId === orcId)) partes.push("O projeto sai de Em Andamento (Etapas).");
  if (r && r.devolvidos) partes.push(r.devolvidos === 1 ? "O recebimento lançado pelo extrato volta a ficar sem projeto (continua no financeiro)."
    : `${r.devolvidos} recebimentos lançados pelo extrato voltam a ficar sem projeto (continuam no financeiro).`);
  const nGanho = r ? (r.doGanho != null ? r.doGanho : (r.removidos || []).length) : 0;
  if (nGanho) {
    partes.push(`O recebimento lançado no ganho sai do financeiro do escritório: R$ ${Number(r.recebido || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} de receita`
      + ` e o que veio junto (engenharia, custo em Parceiros e reserva) — ${nGanho} lançamentos.`
      + (r.ligadoAoBanco ? " A linha do banco volta a ficar pendente no fechamento." : ""));
  }
  const obra = orcId ? (d.obras || []).find((o) => o && o.orcId === orcId) : null;
  if (obra) partes.push(`A obra que nasceu deste projeto${obra.referencia ? ` (${obra.referencia})` : ""} continua em Obras.`);
  return partes.join(" ");
}
// Projetos de Em Andamento só existem para orçamento ganho: o que perdeu,
// voltou a rascunho ou foi excluído sai da lista (o projeto sem orçamento fica).
function projetosDosGanhos(projetos, orcamentos) {
  if (!Array.isArray(projetos) || !Array.isArray(orcamentos)) return projetos;
  const ganhos = new Set(orcamentos.filter((o) => o && o.status === "ganho").map((o) => o.id));
  const fica = projetos.filter((p) => !p || !p.orcId || ganhos.has(p.orcId));
  return fica.length === projetos.length ? projetos : fica;
}
// O mesmo, a partir do data inteiro — é o que as telas de "Marcar como Ganho"
// chamam. Devolve a lista de lançamentos já com os novos (ou o erro).
function lancamentosComGanhoRecebido(data, orcGanho) {
  const d = data || {};
  const atuais = d.lancamentos || [];
  const ps = ((orcGanho && orcGanho.fechamento && orcGanho.fechamento.condicao) || {}).parcelas || [];
  const numeros = ps.map((p, i) => (p && p.recebida ? Number(p.numero) || i + 1 : 0)).filter(Boolean);
  if (!numeros.length) return { lancamentos: atuais, novos: [] };
  const r = lancamentosDoGanhoRecebido(orcGanho, numeros, {
    clientes: d.clientes || [], lancamentos: atuais, fechamentos: fechamentosDoEscritorio(d),
    novoId: typeof uid === "function" ? uid : undefined,
    numeroDoc: typeof proximaReferencia === "function" ? (lista) => proximaReferencia(d.obras || [], lista) : undefined,
  });
  if (r.erro) return { erro: r.erro };
  return { lancamentos: atuais.concat(r.lancamentos), novos: r.lancamentos };
}

// ── Entrada única do Fechamento: bancos e cartões juntos ────────
// Os extratos de todas as contas e as faturas dos cartões entram pela mesma
// porta. Cada arquivo é reconhecido (de qual conta, de qual cartão) e
// guardado no lugar dele; a conferência do mês soma tudo: as linhas que
// estão no banco ou na fatura e não estão na base vão para uma fila só, e o
// débito × crédito soma as contas sem o dinheiro que só trocou de conta.

// O arquivo é de cartão? A fatura exportada pelo banco traz uma coluna do
// cartão ("Nome no Cartão/Final do Cartão"). Devolve a linha do cabeçalho.
// O arquivo é fatura de cartão? A fatura exportada traz o que o extrato de
// conta não tem: o cartão (final, nome no cartão, portador), a parcela, o
// estabelecimento, a cotação do dólar ou o valor "em R$" ao lado do "em
// US$". Devolve a linha do cabeçalho (ou -1). Arquivo sem nenhuma dessas
// marcas pode ser fatura assim mesmo: a pessoa diz, e o formato fica
// lembrado.
const EF_MARCA_DE_CARTAO = /final do cart|nome no cart|numero do cart|cartao final|final cartao|portador|titular do cart|^cartao$|^final$/;
const EF_MARCA_DE_FATURA = /^parcelas?$|parcela|estabelecimento|cotacao|em us|us\$|valor em r|em r\$|^title$|installment|merchant/;
function efCabecalhoDeCartao(linhas) {
  const ate = Math.min((linhas || []).length, 15);
  for (let i = 0; i < ate; i++) {
    const l = (linhas[i] || []).map((c) => efSemAcento(c));
    if (!l.some((c) => /^data|^dt\b|^date$/.test(c))) continue;
    if (l.some((c) => EF_MARCA_DE_CARTAO.test(c)) || l.some((c) => EF_MARCA_DE_FATURA.test(c))) return i;
  }
  return -1;
}

// Fatura sem as palavras de cartão no cabeçalho ("Data,Lançamento,Valor"):
// é fatura se não tem coluna de saldo e (a) o texto antes da tabela fala em
// fatura/cartão ("Itaucard", "final 4321"), ou (b) um quinto das linhas
// tem marca de compra parcelada ("Parcela 2 de 6", "Compra à vista",
// "LOJA      1/5"). "01/09" solto no histórico não conta: é data.
const EF_MARCA_DE_PARCELA = /\bparc(ela)?s?\.?\s*\d{1,2}\s*(\/|de)\s*\d{1,2}\b|\bcompra a vista\b|\s{2,}\d{1,2}\/\d{1,2}$|^\d{1,2} de \d{1,2}$/;
function efPareceFatura(linhas) {
  const h = efLinhaDoCabecalho(linhas || []);
  if (h < 0) return false;
  const cab = (linhas[h] || []).map((c) => efSemAcento(c));
  if (cab.some((c) => /saldo|balance|deb_cred|^d\/c$/.test(c))) return false;
  if (cab.filter((c) => /credito|debito|entrada|saida/.test(c)).length >= 2) return false;
  const antes = linhas.slice(0, h).map((l) => (l || []).join(" ")).join(" ");
  if (/fatura|cartao|\bcard\b|final \d{4}|itaucard|vencimento da fatura/.test(efSemAcento(antes))) return true;
  const corpo = linhas.slice(h + 1).filter((l) => (l || []).some((c) => efData(c)));
  if (corpo.length < 2) return false;
  const marcadas = corpo.filter((l) => (l || []).some((c) => EF_MARCA_DE_PARCELA.test(efSemAcento(String(c == null ? "" : c).trim())))).length;
  return marcadas / corpo.length >= 0.2;
}

// "Parcela 2/6", "PARC 02/06", "2 de 6" — sem confundir com a data.
function efParcelaDoTexto(t) {
  const s = efSemAcento(t);
  const r = /(?:^|[^\d\/])(\d{1,2})\s*(?:\/|\bde\b)\s*(\d{1,2})(?![\d\/])/.exec(s);
  if (!r) return null;
  const k = Number(r[1]), n = Number(r[2]);
  if (!(n >= 2 && n <= 48 && k >= 1 && k <= n)) return null;
  return { parcela: k, de: n };
}

// As colunas da fatura: pelo NOME quando o conteúdo confirma, senão pelo
// CONTEÚDO das linhas. Cada banco monta a fatura de um jeito — "Valor Moeda
// Local" vazia (Cora), "Valor (em US$)" antes do "Valor (em R$)" (C6), o
// final do cartão (8821) que também é número, a data ISO (Nubank) que vira
// número se lida como valor. O que se olha em cada coluna: quantas linhas
// têm data, número, texto, parcela ("2/6") e um final de 4 dígitos.
function colunasDaFatura(linhas, h) {
  const cab = (linhas[h] || []).map((c) => efSemAcento(c));
  const corpo = (linhas || []).slice(h + 1, h + 201).filter((l) => (l || []).some((c) => String(c == null ? "" : c).trim()));
  const n = Math.max(1, corpo.length);
  const largura = Math.max(cab.length, ...corpo.map((l) => (l || []).length), 0);
  const estat = [];
  for (let c = 0; c < largura; c++) {
    let datas = 0, semAno = 0, numeros = 0, textos = 0, parcelas = 0, finais = 0, letras = 0, vazias = 0;
    for (const l of corpo) {
      const v = String((l || [])[c] == null ? "" : l[c]).trim();
      if (!v) { vazias++; continue; }
      if (efData(v)) { datas++; continue; }
      if (/^\d{2}[\/.-]\d{2}$/.test(v) || /^\d{1,2}[\s\/.-]+(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-z]*\.?$/i.test(efSemAcento(v))) { semAno++; continue; }
      if (/^\d{4}$/.test(v) || /^[*x.\s\d]*\d{4}$/i.test(v) && /[*x]/i.test(v)) finais++;
      if (efParcelaDoTexto(v) && v.length <= 12) parcelas++;
      const num = efValorDeTexto(v);
      if (num != null && num !== 0 && !/^\d{4}$/.test(v)) numeros++;
      if (/[a-z]{3,}/i.test(efSemAcento(v))) { textos++; letras += v.length; }
    }
    estat.push({ c, nome: cab[c] || "", datas: datas / n, semAno: semAno / n, numeros: numeros / n, textos: textos / n, parcelas: parcelas / n,
      finais: finais / n, tamanho: textos ? letras / textos : 0, vazias: vazias / n });
  }
  const pelo = (re, nao) => estat.filter((e) => re.test(e.nome) && !(nao && nao.test(e.nome)));
  const naoReais = /dolar|us\$|usd|em us|cotacao|conversao|moeda estrangeira|iof|cambio/;
  // data: a da compra primeiro (há fatura com a de lançamento também)
  const comData = estat.filter((e) => e.datas >= 0.6);
  const data = (pelo(/data (da|de) compra|data da transacao|^data compra/).find((e) => e.datas >= 0.6)
    || pelo(/^data|^dt\b|^date$/).find((e) => e.datas >= 0.6) || comData.sort((a, b) => b.datas - a.datas)[0]
    // sem ano ("01/09"): só a coluna que se chama data
    || pelo(/^data|^dt\b|^date$/).find((e) => e.semAno >= 0.6) || { c: -1 }).c;
  // final do cartão: pelo nome, ou a coluna com 4 dígitos em quase todas as linhas
  const final = ((pelo(/final/, /valor/)[0]) || (pelo(/cart/, /valor|categoria/).find((e) => e.finais > 0.5))
    || estat.find((e) => e.finais >= 0.8 && e.c !== data) || { c: -1 }).c;
  const parcela = (pelo(/parcel|installment/, /valor/)[0] || estat.find((e) => e.c !== data && e.parcelas >= 0.5 && e.textos < 0.5) || { c: -1 }).c;
  // valor: só coluna com número; o nome desempata (R$ > "valor" > o resto)
  const usadas = new Set([data, final, parcela]);
  const comNumero = estat.filter((e) => !usadas.has(e.c) && e.numeros >= 0.5 && !naoReais.test(e.nome));
  const peso = (e) => (/em r\$|valor em r|valor r\$|\(r\$\)|valor brl|^r\$$/.test(e.nome) ? 3
    : /^valor$|^amount$|^montante$/.test(e.nome) ? 2 : /valor|amount|montante|r\$/.test(e.nome) ? 1 : 0);
  const valor = (comNumero.sort((a, b) => (peso(b) - peso(a)) || (b.numeros - a.numeros))[0] || { c: -1 }).c;
  usadas.add(valor);
  // descrição: pelo nome, senão a coluna de texto mais comprida
  const textoDe = estat.filter((e) => !usadas.has(e.c) && e.textos >= 0.5);
  const historico = (pelo(/descri|estabelec|historico|lancamento|transac|loja|^title$|merchant|detalhe/, /data|valor|final|categoria|tipo/)
    .find((e) => !usadas.has(e.c) && e.textos >= 0.5)
    || textoDe.filter((e) => !/categoria|tipo|nome no|portador|titular|moeda/.test(e.nome)).sort((a, b) => b.tamanho - a.tamanho)[0]
    || { c: -1 }).c;
  return { data, valor, historico, final, parcela };
}

// Para a pessoa apontar as colunas da fatura que não deu para ler: cada
// coluna com o nome e um exemplo do que tem nela, e o palpite de cada uma.
function colunasParaEscolher(linhas) {
  const l = linhas || [];
  let h = efCabecalhoDeCartao(l);
  if (h < 0) h = efLinhaDoCabecalho(l);
  // "cabeçalho" com data dentro é linha de compra: o arquivo não tem cabeçalho
  if (h >= 0 && (l[h] || []).some((c) => efData(c))) h = -1;
  const cab = h >= 0 ? (l[h] || []) : [];
  const corpo = l.slice(h + 1).filter((r) => (r || []).some((c) => String(c == null ? "" : c).trim()));
  const largura = Math.max(cab.length, ...corpo.slice(0, 20).map((r) => (r || []).length), 0);
  const amostra = (i) => { const r = corpo.find((x) => String(((x || [])[i]) == null ? "" : x[i]).trim()); return r ? String(r[i]).trim() : ""; };
  const opcoes = [];
  for (let i = 0; i < largura; i++) {
    const nome = String(cab[i] == null ? "" : cab[i]).trim() || `Coluna ${i + 1}`;
    const ex = amostra(i);
    opcoes.push({ i, rotulo: ex ? `${nome} — ${ex.slice(0, 24)}` : nome });
  }
  const sug = colunasDaFatura(l, h);
  return { h, opcoes, sugestao: { data: sug.data, valor: sug.valor, historico: sug.historico } };
}

// As compras da fatura, no sinal do banco: compra é saída (negativa), o
// crédito na fatura (estorno da loja) é entrada. O pagamento da própria
// fatura não é compra e fica de fora.
function movimentosDoCartao(linhas, opcoes) {
  const o = opcoes || {};
  // com o cabeçalho de fatura; sem ele (a pessoa disse que é cartão), o
  // cabeçalho que a leitura de extrato acharia
  let h = efCabecalhoDeCartao(linhas);
  if (h < 0) {
    if (!(o.forcar || o.colunas || efPareceFatura(linhas))) return { erro: "não é fatura de cartão" };
    h = efLinhaDoCabecalho(linhas);
    // "cabeçalho" com data dentro é compra: o arquivo não tem cabeçalho, e
    // as colunas saem só do conteúdo (h = -1: todas as linhas são compra)
    if (h >= 0 && (linhas[h] || []).some((c) => efData(c))) h = -1;
  }
  const colunasDoArquivo = colunasDaFatura(linhas, h);
  const escolhidas = o.colunas || {};
  const pegar = (k) => (escolhidas[k] != null && escolhidas[k] !== "" ? Number(escolhidas[k]) : colunasDoArquivo[k]);
  const cData = pegar("data"), cValor = pegar("valor"), cHist = pegar("historico");
  const cCartao = colunasDoArquivo.final, cParcela = colunasDoArquivo.parcela;
  if (cData < 0 || cValor < 0) return { erro: "não achei a data ou o valor na fatura", semColunas: true };
  const crus = [];
  const finais = {};
  // fatura sem o ano na data ("01/09", Bradesco): o ano de hoje — ou o
  // anterior, se a data cairia mais de um mês no futuro
  const hoje = String(o.hoje || new Date().toISOString()).slice(0, 10);
  // a linha tida como cabeçalho, com data na coluna apontada, é compra
  const inicio = o.colunas && h >= 0 && efData(String(((linhas[h] || [])[cData]) == null ? "" : linhas[h][cData])) ? h : h + 1;
  const comAno = (t) => {
    const x = String(t || "").trim();
    let m = /^(\d{1,2})[\/.-](\d{1,2})$/.exec(x);
    const ext = /^(\d{1,2})[\s\/.-]+([a-zç]{3,})\.?$/i.exec(x);
    if (!m && ext && EF_MESES_ABREV.indexOf(efSemAcento(ext[2]).slice(0, 3)) >= 0) m = [x, ext[1], String(EF_MESES_ABREV.indexOf(efSemAcento(ext[2]).slice(0, 3)) + 1)];
    if (!m) return "";
    let a = Number(hoje.slice(0, 4));
    const d = (ano) => `${ano}-${String(m[2]).padStart(2, "0")}-${String(m[1]).padStart(2, "0")}`;
    if (somarCompetencia(d(a).slice(0, 7), -1) > hoje.slice(0, 7)) a -= 1;
    return d(a);
  };
  // o final escrito antes da tabela ("final 4321")
  const fimAntes = (/final\D{0,6}(\d{4})\b/.exec(efSemAcento((h > 0 ? linhas.slice(0, h) : []).map((l) => (l || []).join(" ")).join(" "))) || [])[1] || "";
  for (const l of linhas.slice(inicio)) {
    const cel = (c) => (c < 0 ? "" : String((l || [])[c] == null ? "" : l[c]).trim());
    const data = efData(cel(cData)) || comAno(cel(cData));
    const v = efValorDeTexto(cel(cValor));
    if (!data || v == null || !v) continue;
    const hist = cel(cHist >= 0 ? cHist : -1) || (l || []).filter((x, i) => i !== cData && i !== cValor && i !== cCartao).join(" ").trim();
    // linha de resumo da fatura (saldo anterior, total) não é compra
    if (/^(saldo|total|subtotal)\b/.test(efSemAcento(hist))) continue;
    const fim = (cel(cCartao).match(/(\d{4})\D*$/) || [])[1] || "";
    if (fim) finais[fim] = (finais[fim] || 0) + 1;
    // a parcela: na coluna dela, no texto, ou em qualquer outra coluna de texto
    // ("Tipo: Parcela 2 de 6")
    const outras = (l || []).filter((x, i) => i !== cData && i !== cValor && i !== cParcela && i !== cHist).join(" ");
    const p = efParcelaDoTexto(cel(cParcela)) || efParcelaDoTexto(hist) || efParcelaDoTexto(outras);
    crus.push({ data, v, historico: hist.replace(/\s+/g, " "), ...(p || {}) });
  }
  if (!crus.length) return { erro: "não achei nenhuma linha com data e valor", semColunas: true };
  // o lado da compra é o da maioria das linhas que não são pagamento
  const ehPagamento = (x) => /pagamento|pagto|pgto|pag fatura|pagamento recebido/.test(efSemAcento(x.historico)) && !x.parcela;
  const compras = crus.filter((x) => !ehPagamento(x));
  const negativas = compras.filter((x) => x.v < 0).length;
  const ladoCompra = negativas > compras.length / 2 ? -1 : 1;
  const movimentos = [];
  for (const x of crus) {
    const ehCompra = (x.v < 0 ? -1 : 1) === ladoCompra;
    if (!ehCompra && ehPagamento(x)) continue;          // o pagamento da fatura
    movimentos.push({ data: x.data, valor: efCentavos(ehCompra ? -Math.abs(x.v) : Math.abs(x.v)),
      historico: x.historico, ...(x.parcela ? { parcela: x.parcela, de: x.de } : {}) });
  }
  const final = Object.keys(finais).sort((a, b) => finais[b] - finais[a])[0] || fimAntes;
  return { final, movimentos };
}

// Em que fatura cai cada linha. A fatura traz a compra parcelada com a data
// da compra e o "2/6": cai na fatura da compra mais 1. Há banco que põe a
// data da parcela; o arquivo é UMA fatura, então vale a leitura que deixa
// as linhas juntas.
function comCompetenciaDaFatura(movimentos, cartao) {
  const lista = (movimentos || []).filter(Boolean);
  const pelaCompra = lista.map((m) => somarCompetencia(faturaDaCompra(cartao, m.data), (m.parcela || 1) - 1));
  const pelaData = lista.map((m) => faturaDaCompra(cartao, m.data));
  const distintas = (a) => new Set(a.filter(Boolean)).size;
  const usar = distintas(pelaData) < distintas(pelaCompra) ? pelaData : pelaCompra;
  return lista.map((m, i) => ({ ...m, competencia: usar[i] || "" }));
}

// Id estável de cada linha da fatura (o mesmo arquivo trazido de novo não
// duplica): cartão, dia, valor, texto e a parcela.
function comIdsDoCartao(movimentos, cartaoId) {
  const vistos = {};
  return (movimentos || []).map((m) => {
    const base = ["cartao", cartaoId || "?", String(m.data || "").slice(0, 10), (Number(m.valor) || 0).toFixed(2),
      efSemAcento(m.historico || "").replace(/[^a-z0-9]+/g, "").slice(0, 40), m.parcela ? m.parcela + "/" + m.de : ""].join("|");
    vistos[base] = (vistos[base] || 0) + 1;
    return { ...m, id: base + "#" + vistos[base] };
  });
}

// As faturas guardadas de um cartão: { "2026-09": { movimentos, ignorados, origem, atualizadoEm } }.
function faturasGuardadasDoCartao(fin, cartaoId) {
  const t = ((fin || {}).faturasArquivo || {})[cartaoId];
  return t && typeof t === "object" ? t : {};
}
// O arquivo novo substitui, inteiras, as faturas que ele traz; o "não é
// lançamento" de cada linha fica. Fatura já fechada não muda.
function faturasComArquivo(guardadas, movimentos, origem, agora, opcoes) {
  const o = opcoes || {};
  const novas = { ...(guardadas || {}) };
  const porComp = {};
  for (const m of movimentos || []) if (m && m.competencia) (porComp[m.competencia] = porComp[m.competencia] || []).push(m);
  const fechadas = o.fechadas || new Set();
  const competencias = [], jaFechadas = [];
  for (const [comp, lista] of Object.entries(porComp)) {
    if (fechadas.has(comp) && (novas[comp] || {}).movimentos && novas[comp].movimentos.length) { jaFechadas.push(comp); continue; }
    novas[comp] = { ...(novas[comp] || {}), origem: origem || "", atualizadoEm: agora || new Date().toISOString(),
      movimentos: lista.slice().sort((a, b) => String(a.data).localeCompare(String(b.data))),
      ignorados: ((novas[comp] || {}).ignorados) || {} };
    competencias.push(comp);
  }
  return { faturas: novas, competencias: competencias.sort(), fechadas: jaFechadas };
}
function financeiroComFaturas(fin, cartaoId, faturas) {
  const f = fin || {};
  return { ...f, faturasArquivo: { ...(f.faturasArquivo || {}), [cartaoId]: faturas } };
}
function faturasComIgnorado(faturas, competencia, id, motivo, agora) {
  const novas = { ...(faturas || {}) };
  const doMes = novas[competencia] || { movimentos: [] };
  const ig = { ...(doMes.ignorados || {}) };
  if (ig[id]) delete ig[id]; else ig[id] = { motivo: motivo || "não é lançamento", em: agora || new Date().toISOString() };
  novas[competencia] = { ...doMes, ignorados: ig };
  return novas;
}

// O mês em que o banco debita a fatura (fecha 25, vence 5: no mês seguinte)
// — a mesma regra de lancamentoDaFatura.
function mesDoPagamentoDaFatura(cartao, competencia) {
  const dv = Math.max(1, Math.min(28, Number((cartao || {}).diaVencimento) || 10));
  const df = Math.max(1, Math.min(31, Number((cartao || {}).diaFechamento) || 1));
  return dv <= df ? somarCompetencia(competencia, 1) : competencia;
}

// ── Compra no cartão na obra: uma conta por parcela ─────────────
// A obra (e o empreendimento) registra o que SAIU do caixa: a compra de
// 7.200 em 5x no cartão do escritório vira 5 contas de 1.440, cada uma
// vencendo no dia em que o banco debita a fatura dela. A parcela fica "a
// pagar" até a fatura ser fechada no Fechamento; fechada, fica paga no dia
// do débito. A primeira parcela guarda o id da compra (é o id que as
// faturas já fechadas apontam); as outras, "<id>~p<k>".
function ehParcelaDoCartao(c) { return !!(c && c.parcelaCartao && c.parcelaCartao.grupo); }
// As faturas fechadas de um cartão e o dia do débito de cada uma.
function faturasPagasDoCartao(lancamentos, cartaoId) {
  const r = new Map();
  for (const l of lancamentos || []) {
    const o = (l || {}).origem || {};
    if (o.tipo !== "fatura" || o.cartaoId !== cartaoId || !o.competencia) continue;
    const dia = String(l.lancadoEm || "").slice(0, 10) || `${o.competencia}-01`;
    r.set(o.competencia, dia);
    for (const c of Array.isArray(o.cobre) ? o.cobre : []) if (c && !r.has(c)) r.set(c, dia);
  }
  return r;
}
function vencimentoDaFaturaDoCartao(cartao, competencia) {
  const dv = Math.max(1, Math.min(28, Number((cartao || {}).diaVencimento) || 10));
  return `${mesDoPagamentoDaFatura(cartao, competencia)}-${String(dv).padStart(2, "0")}`;
}
// Os itens da nota divididos na proporção da parcela: somadas as parcelas,
// quantidade e valor voltam ao da compra.
const EF_CAMPOS_DO_ITEM = ["quantidade", "bruto", "total", "valor", "valorNota", "desconto"];
function itensNaProporcao(itens, f, ultima, todasAsOutras) {
  return (itens || []).map((it, i) => {
    if (!it) return it;
    const n = { ...it };
    for (const k of EF_CAMPOS_DO_ITEM) {
      const v = Number(it[k]);
      if (!Number.isFinite(v) || it[k] === "" || it[k] == null) continue;
      const casas = k === "quantidade" ? 10000 : 100;
      // a última parcela leva a sobra do arredondamento
      n[k] = ultima ? Math.round((v - (todasAsOutras[i] && todasAsOutras[i][k] || 0)) * casas) / casas : Math.round(v * f * casas) / casas;
    }
    return n;
  });
}
// A compra (uma conta, com o plano do cartão) em contas de parcela.
function contaEmParcelasDoCartao(conta, cartao, pagas) {
  const c = conta || {};
  const plano = (c.parcelasCartao || []).filter(Boolean);
  if (!c.cartaoId || !plano.length || ehParcelaDoCartao(c)) return [c];
  const total = efCentavos(plano.reduce((t, p) => t + (Number(p.valor) || 0), 0));
  const compraEm = String(c.compraEm || c.pagoEm || c.vencimento || "").slice(0, 10);
  const { id, valor: _v, valorPago: _vp, pago: _p, pagoEm: _pe, vencimento: _ve, parcelasCartao: _pc, itens, quantidade, contabilizadoEm: _ce, ...base } = c;
  const somaOutras = (itens || []).map(() => ({}));
  let qtdOutras = 0;
  return plano.map((p, i) => {
    const ultima = i === plano.length - 1;
    const f = total > 0 ? (Number(p.valor) || 0) / total : 0;
    const itensDela = Array.isArray(itens) && itens.length ? itensNaProporcao(itens, f, ultima, somaOutras) : itens;
    if (!ultima && Array.isArray(itensDela)) itensDela.forEach((it, k) => { for (const campo of EF_CAMPOS_DO_ITEM) if (it && Number.isFinite(Number(it[campo]))) somaOutras[k][campo] = (somaOutras[k][campo] || 0) + Number(it[campo]); });
    let q;
    if (quantidade !== "" && quantidade != null && Number.isFinite(Number(quantidade))) {
      q = ultima ? Math.round((Number(quantidade) - qtdOutras) * 10000) / 10000 : Math.round(Number(quantidade) * f * 10000) / 10000;
      qtdOutras += q;
    }
    const paga = pagas && pagas.get ? pagas.get(p.competencia) : "";
    return {
      ...base, id: i === 0 ? id : `${id}~p${p.parcela}`,
      // o pedido da loja: cada parcela é um pedido (vence numa fatura só)
      ...(base.pedidoId && i > 0 ? { pedidoId: `${base.pedidoId}~p${p.parcela}` } : {}),
      ...(itensDela !== undefined ? { itens: itensDela } : {}), ...(q !== undefined ? { quantidade: q } : {}),
      valor: efCentavos(p.valor), formaPagamento: "cartao", cartaoId: c.cartaoId, parcelasCartao: [p],
      vencimento: vencimentoDaFaturaDoCartao(cartao, p.competencia), compraEm,
      parcelaCartao: { grupo: id, k: p.parcela, de: p.de, total, compraEm },
      pago: !!paga, pagoEm: paga || "", valorPago: paga ? efCentavos(p.valor) : "",
    };
  });
}
// As parcelas de volta numa compra só (para editar ou excluir a compra
// inteira pelo cartão): o valor, a data e o plano da compra.
function compraDoGrupoDoCartao(contas, grupo) {
  const ps = (contas || []).filter((c) => c && c.parcelaCartao && c.parcelaCartao.grupo === grupo)
    .sort((a, b) => (Number(a.parcelaCartao.k) || 0) - (Number(b.parcelaCartao.k) || 0));
  if (!ps.length) return null;
  const pri = ps.find((c) => c.id === grupo) || ps[0];
  const { parcelaCartao, ...base } = pri;
  const soma = (k) => ps.reduce((t, c) => t + (Number(c[k]) || 0), 0);
  const itens = Array.isArray(pri.itens) && pri.itens.length
    ? pri.itens.map((it, i) => { if (!it) return it; const n = { ...it };
      for (const k of EF_CAMPOS_DO_ITEM) if (Number.isFinite(Number(it[k])) && it[k] !== "" && it[k] != null) {
        const casas = k === "quantidade" ? 10000 : 100;
        n[k] = Math.round(ps.reduce((t, c) => t + (Number(((c.itens || [])[i] || {})[k]) || 0), 0) * casas) / casas;
      }
      return n; }) : pri.itens;
  const total = efCentavos(soma("valor"));
  if (base.pedidoId) base.pedidoId = String(base.pedidoId).replace(/~p\d+$/, "");
  return { ...base, id: grupo, valor: total, valorPago: total, pago: true, pagoEm: parcelaCartao.compraEm || pri.compraEm || "",
    vencimento: parcelaCartao.compraEm || pri.compraEm || "", itens,
    ...(pri.quantidade !== undefined && pri.quantidade !== "" ? { quantidade: Math.round(soma("quantidade") * 10000) / 10000 } : {}),
    parcelasCartao: ps.map((c) => (c.parcelasCartao || [])[0]).filter(Boolean) };
}
// Todas as obras: a compra no cartão do ESCRITÓRIO vira parcelas, e cada
// parcela fica paga (ou não) pela fatura dela. O cartão do cliente fica
// como está — quem paga a fatura dele é o cliente. Devolve o mesmo array
// quando nada muda.
function obrasComCartaoEmParcelas(obras, lancamentos, cartoes) {
  const doEscritorio = new Map((cartoes || []).filter((c) => c && c.id).map((c) => [c.id, c]));
  if (!doEscritorio.size) return obras;
  const pagasPor = new Map();
  const pagas = (id) => { if (!pagasPor.has(id)) pagasPor.set(id, faturasPagasDoCartao(lancamentos, id)); return pagasPor.get(id); };
  let mudou = false;
  const novas = (obras || []).map((o) => {
    if (!o || !Array.isArray(o.contasPagar) || !o.contasPagar.some((c) => c && c.cartaoId && doEscritorio.has(c.cartaoId))) return o;
    let mexeu = false;
    const contas = [];
    for (const c of o.contasPagar) {
      const cartao = c && c.cartaoId ? doEscritorio.get(c.cartaoId) : null;
      if (!cartao || !(c.parcelasCartao || []).length) { contas.push(c); continue; }
      if (!ehParcelaDoCartao(c)) { contas.push(...contaEmParcelasDoCartao(c, cartao, pagas(cartao.id))); mexeu = true; continue; }
      // a parcela já separada: paga se a fatura dela foi fechada
      const p = (c.parcelasCartao || [])[0] || {};
      const dia = pagas(cartao.id).get(p.competencia) || "";
      if (!!c.pago !== !!dia || (dia && c.pagoEm !== dia)) {
        contas.push({ ...c, pago: !!dia, pagoEm: dia, valorPago: dia ? efCentavos(c.valor) : "" }); mexeu = true;
      } else contas.push(c);
    }
    if (!mexeu) return o;
    mudou = true;
    return { ...o, contasPagar: contas };
  });
  return mudou ? novas : obras;
}

// O banco pelo código da compensação (o OFX traz o código, não o nome)
const EF_BANCOS_PELO_CODIGO = {
  "001": "banco do brasil bb", "033": "santander", "041": "banrisul", "070": "brb", "077": "inter", "085": "ailos",
  "102": "xp", "104": "caixa", "136": "unicred", "197": "stone", "208": "btg", "212": "original", "237": "bradesco",
  "260": "nubank nu", "290": "pagbank pagseguro", "323": "mercado pago", "336": "c6", "341": "itau", "380": "picpay",
  "403": "cora", "422": "safra", "655": "neon", "748": "sicredi", "756": "sicoob bancoob",
};
function efNomeDoBancoPeloCodigo(codigo) {
  const c = String(codigo || "").replace(/\D/g, "");
  return c ? (EF_BANCOS_PELO_CODIGO[c.padStart(3, "0").slice(-3)] || "") : "";
}
// A conta do arquivo pelo banco: a pista ("Cora SCD SA cora", "sicoob
// bancoob") contra o nome das contas cadastradas. Só quando UMA conta bate —
// duas contas no mesmo banco continuam perguntando.
// Formatos de CSV conhecidos (as colunas do cabeçalho) e o banco de cada um.
const EF_BANCO_PELO_FORMATO = {
  "data|transacao|tipo transacao|identificacao|valor": "cora",
};
const EF_PALAVRAS_DE_BANCO_GENERICAS = new Set(["banco", "bank", "sa", "s", "a", "scd", "scfi", "do", "da", "de", "dos", "das",
  "conta", "contas", "corrente", "instituicao", "pagamento", "pagamentos", "financeira", "credito", "cooperativa", "ltda", "me",
  "digital", "brasil", "principal"]);
function contaPeloBancoDoArquivo(contas, dica) {
  const pal = (t) => efSemAcento(t || "").replace(/[^a-z0-9]+/g, " ").split(" ").filter((w) => w.length >= 2 && !EF_PALAVRAS_DE_BANCO_GENERICAS.has(w));
  const doBanco = new Set(pal(dica));
  if (!doBanco.size) return "";
  const batem = (contas || []).filter((c) => c && c.id && pal(c.nome).some((w) => doBanco.has(w)));
  return batem.length === 1 ? batem[0].id : "";
}

// O cartão do arquivo:
//   1. pelo final (8821) — cartão com outro final cadastrado não é ele;
//   2. sobrando um só cartão sem final cadastrado, é ele;
//   3. sobrando mais de um, pela pista do arquivo (o banco, a bandeira, o
//      nome do arquivo) contra o nome do cartão: "Sicoob Mastercard" casa
//      com o OFX do banco 756 que fala em MASTERCARD.
function cartaoDoArquivo(cartoes, final, dica) {
  const ativos = (cartoes || []).filter((c) => c && c.ativo !== false);
  const so = (x) => String(x || "").replace(/\D/g, "").slice(-4);
  const f = so(final);
  if (f) {
    const igual = ativos.find((c) => so(c.final) === f);
    if (igual) return igual;
  }
  const semFinal = ativos.filter((c) => !so(c.final));
  if (semFinal.length === 1) return semFinal[0];
  if (!semFinal.length || !dica) return null;
  const texto = " " + efSemAcento(dica).replace(/[^a-z0-9]+/g, " ") + " ";
  const notas = semFinal.map((c) => ({ c, n: efSemAcento(c.nome || "").split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !["cartao", "empresarial", "credito", "pro", "pj", "black", "gold", "platinum"].includes(w))
    .filter((w) => texto.indexOf(" " + w + " ") >= 0).length }));
  notas.sort((a, b) => b.n - a.n);
  return notas[0].n > 0 && (notas.length < 2 || notas[0].n > notas[1].n) ? notas[0].c : null;
}

// Corrigir uma parcela do cartão num lançamento do escritório: o valor da
// parcela daquela fatura passa a ser o do banco, e o total da compra
// acompanha a diferença. Tirar a parcela: se era a única, o lançamento sai
// (devolve null).
function lancamentoComParcelaAjustada(l, competencia, parcela, valor) {
  if (!l) return l;
  let dif = 0;
  const parcelasCartao = (l.parcelasCartao || []).map((p) => {
    if (!p || p.competencia !== competencia || Number(p.parcela) !== Number(parcela)) return p;
    dif = efCentavos(Number(valor) - (Number(p.valor) || 0));
    return { ...p, valor: efCentavos(Number(valor)) };
  });
  if (!dif) return l;
  const v = Number(l.valor) || 0;
  return { ...l, parcelasCartao, valor: efCentavos(v + (v < 0 ? -dif : dif)) };
}
function lancamentoSemParcela(l, competencia, parcela) {
  if (!l) return l;
  const fora = (l.parcelasCartao || []).filter((p) => p && p.competencia === competencia && Number(p.parcela) === Number(parcela));
  if (!fora.length) return l;
  const resto = (l.parcelasCartao || []).filter((p) => !fora.includes(p));
  if (!resto.length) return null;
  const tira = efCentavos(fora.reduce((t, p) => t + (Number(p.valor) || 0), 0));
  const v = Number(l.valor) || 0;
  return { ...l, parcelasCartao: resto, valor: efCentavos(v + (v < 0 ? tira : -tira)) };
}

// A fatura do arquivo contra a do VICKE (as parcelas das obras e do
// escritório nesse cartão). Casa pelo valor; havendo mais de um igual, pela
// parcela (2/6) e pela data da compra. O que está no arquivo e não no VICKE
// é o que falta lançar; o que está no VICKE e não veio na fatura, avisa.
function conferenciaDaFatura(cartao, guardada, obras, lancamentos, competencia, opcoes) {
  const o = opcoes || {};
  const ign = (guardada && guardada.ignorados) || {};
  const doArquivo = ((guardada && guardada.movimentos) || []).filter((m) => m && m.competencia === competencia);
  const fatura = faturaParaFechar(cartao, obras, lancamentos, competencia, { clientes: o.clientes || [] });
  const linhas = fatura.linhas.map((l, i) => ({ l, i, usado: false }));
  const casadas = [], faltam = [], naoLancar = [];
  const ordem = doArquivo.slice().sort((a, b) => String(a.data).localeCompare(String(b.data)));
  // Primeiro, a nota inteira: o banco cobra numa linha só (887,81) a nota
  // que na obra tem dois itens (concreto 634,48 + bomba 253,33). Só junta
  // itens da MESMA nota e da mesma parcela, e só quando a soma bate.
  const juntas = new Set();
  for (const m of ordem) {
    if (ign[m.id] || !(Number(m.valor) < 0)) continue;
    const v = Math.abs(Number(m.valor) || 0);
    const grupos = {};
    for (const x of linhas) {
      if (x.usado || !x.l.nota || Number(x.l.valor) < 0) continue;
      if (m.parcela && (x.l.parcela !== m.parcela || x.l.de !== m.de)) continue;
      const k = x.l.nota + "|" + x.l.parcela;
      (grupos[k] = grupos[k] || []).push(x);
    }
    const grupo = Object.values(grupos).find((g) => g.length > 1
      && Math.abs(efCentavos(g.reduce((t, x) => t + (Number(x.l.valor) || 0), 0)) - v) <= 0.011);
    if (!grupo) continue;
    for (const x of grupo) { x.usado = true; casadas.push({ movimento: m, linha: x.l, parteDaNota: grupo.length }); }
    juntas.add(m);
  }
  for (const m of ordem) {
    if (ign[m.id]) { naoLancar.push({ ...m, motivo: ign[m.id].motivo || "" }); continue; }
    if (juntas.has(m)) continue;
    const v = Math.abs(Number(m.valor) || 0);
    const credito = Number(m.valor) > 0;
    const cands = linhas.filter((x) => !x.usado && Math.abs(Math.abs(Number(x.l.valor) || 0) - v) <= 0.011
      && (Number(x.l.valor) < 0) === credito);
    if (!cands.length) { faltam.push(m); continue; }
    const nota = (x) => (m.parcela && x.l.parcela === m.parcela && x.l.de === m.de ? 0 : 100) + Math.min(99, efDias(x.l.compraEm, m.data));
    cands.sort((a, b) => nota(a) - nota(b) || a.i - b.i);
    cands[0].usado = true;
    casadas.push({ movimento: m, linha: cands[0].l });
  }
  // Mesma parcela, centavos de diferença: a última parcela vem com o
  // arredondamento (9 × 75,19 e a 10ª de 75,22). É a mesma compra — não é
  // para lançar de novo (lançar duplicava a parcela); o VICKE ajusta a
  // parcela ao valor do banco antes de fechar.
  const ajustes = [];
  const teto = (de) => Math.min(1, 0.01 * Math.max(1, Number(de) || 1) + 0.011);
  for (const m of faltam.slice()) {
    if (!(Number(m.valor) < 0) || !m.parcela || !m.de) continue;
    const v = efCentavos(Math.abs(Number(m.valor)));
    const x = linhas.find((y) => !y.usado && Number(y.l.parcela) === Number(m.parcela) && Number(y.l.de) === Number(m.de)
      && Number(y.l.valor) > 0 && efDias(y.l.compraEm, m.data) <= 3 && Math.abs(Number(y.l.valor) - v) <= teto(m.de));
    if (!x) continue;
    x.usado = true;
    faltam.splice(faltam.indexOf(m), 1);
    const a = { movimento: m, linha: x.l, de: x.l.valor, para: v };
    casadas.push({ ...a, ajuste: true });
    ajustes.push(a);
  }
  // A mesma parcela no VICKE duas vezes: a compra já estava (9/10 e 10/10
  // previstas) e a 10/10 foi lançada de novo. A que sobra não veio no
  // arquivo porque o banco a cobrou na outra.
  const duplicadas = [];
  for (const x of linhas) {
    if (x.usado || Number(x.l.de) < 2) continue;
    const par = casadas.find((c) => c.linha && c.linha.refId !== x.l.refId && c.linha.origem === x.l.origem
      && Number(c.linha.parcela) === Number(x.l.parcela) && Number(c.linha.de) === Number(x.l.de)
      && efDias(c.linha.compraEm, x.l.compraEm) <= 3 && Math.abs(Number(c.linha.valor) - Number(x.l.valor)) <= teto(x.l.de));
    if (par) duplicadas.push({ linha: x.l, lancadaDeNovo: par.linha });
  }
  const soNoVicke = linhas.filter((x) => !x.usado).map((x) => x.l);
  const totalArquivo = efCentavos(doArquivo.filter((m) => !ign[m.id]).reduce((s, m) => s - (Number(m.valor) || 0), 0));
  // "Não é lançamento" numa linha da fatura só vale para o que se anula
  // (a compra e o estorno dela): sobrando valor, é compra tirada da conta.
  const somaIgnoradas = efCentavos(doArquivo.filter((m) => ign[m.id]).reduce((s, m) => s + (Number(m.valor) || 0), 0));
  const ignoradasNaoAnulam = Math.abs(somaIgnoradas) >= 0.01;
  const lancFatura = (lancamentos || []).find((l) => l && l.id === idDaFatura((cartao || {}).id, competencia)) || null;
  return {
    cartao, competencia, temArquivo: doArquivo.length > 0,
    casadas, faltam, naoLancar, soNoVicke, ajustes, duplicadas,
    totalArquivo, totalVicke: fatura.total, linhasVicke: fatura.linhas,
    jaFechada: fatura.jaFechada, lancamentoDaFatura: lancFatura,
    trazidoEm: (doArquivo.length && guardada && guardada.atualizadoEm) || "",
    somaIgnoradas, ignoradasNaoAnulam,
    pronta: doArquivo.length > 0 && !fatura.jaFechada && !faltam.length && !soNoVicke.length && !ajustes.length && !ignoradasNaoAnulam
      && Math.abs(totalArquivo - fatura.total) < 0.01 && fatura.total > 0,
  };
}

// Por que a fatura ainda não pode fechar — em uma frase. Vazio: pode.
// Toda compra do cartão tem que ter a linha dela na fatura do banco: sem o
// arquivo, ou com qualquer diferença entre ele e o VICKE, não fecha — nem
// quando o débito do banco por acaso soma igual.
function motivoParaNaoFecharFatura(conf) {
  const c = conf || {};
  if (c.jaFechada) return "A fatura já está fechada.";
  if (!c.temArquivo) return "Falta o arquivo da fatura do banco: sem ele as compras não são conferidas uma a uma.";
  const n = (x, um, varios) => (x === 1 ? um : x + " " + varios);
  if ((c.faltam || []).length) return `Faltam lançar ${n(c.faltam.length, "1 compra", "compras")} do arquivo do banco.`;
  if ((c.duplicadas || []).length) return `${n(c.duplicadas.length, "1 parcela está", "parcelas estão")} duas vezes no VICKE.`;
  if ((c.ajustes || []).length) return `${n(c.ajustes.length, "1 parcela tem", "parcelas têm")} centavos de diferença do banco.`;
  if ((c.soNoVicke || []).length) return `${n(c.soNoVicke.length, "1 compra está", "compras estão")} no VICKE e não ${c.soNoVicke.length === 1 ? "veio" : "vieram"} no arquivo do banco.`;
  if (c.ignoradasNaoAnulam) return `As linhas marcadas "não é lançamento" somam ${efDinheiroPuro(Math.abs(c.somaIgnoradas))} — só vale para compra e estorno que se anulam.`;
  if (Math.abs((Number(c.totalArquivo) || 0) - (Number(c.totalVicke) || 0)) >= 0.01) return `Arquivo do banco ${efDinheiroPuro(c.totalArquivo)} × VICKE ${efDinheiroPuro(c.totalVicke)}.`;
  if (!(Number(c.totalVicke) > 0)) return "A fatura não tem compras.";
  return c.pronta ? "" : "A fatura ainda não confere com o arquivo do banco.";
}
// A conferência da fatura a partir do que está guardado no financeiro.
function conferenciaDaFaturaGuardada(fin, cartao, obras, lancamentos, competencia, opcoes) {
  const g = faturasGuardadasDoCartao(fin || {}, (cartao || {}).id)[competencia] || null;
  return conferenciaDaFatura(cartao, g, obras, lancamentos, competencia, opcoes);
}

// ── Todo lançamento tem contrapartida: o extrato do banco ou o do cartão ──
// "Fora da conta" (contaBanco "nao", sem linha do banco e sem cartão) só é
// aceito no que o próprio VICKE gera e confere por outro caminho: o
// rendimento da aplicação (saldo da aplicação), as provisões da venda e da
// documentação, a parte da engenharia que fica na reserva e a permuta. O
// resto — marcado à mão como "não passou pela conta" — é pendência: não
// tem par em extrato nenhum.
function efForaDoBancoPermitido(l) {
  const o = (l && l.origem) || {};
  return o.tipo === "rendimento" || o.tipo === "provisao" || o.tipo === "fatura"
    || (o.tipo === "projeto" && /^eng-/.test(String(o.parte || "")))
    || (l && l.formaPagamento === "permuta") || o.parte === "permuta";
}
function lancamentosSemContrapartida(lancamentos, mes) {
  return (lancamentos || []).filter((l) => l && String(l.competencia || "") === String(mes)
    && !compraNoCartaoDoEscritorio(l) && !efPassouPeloBanco(l) && !efForaDoBancoPermitido(l));
}

// Compra do cartão que a obra já tem como conta paga, mas à vista: a nota
// de Jacarezinho paga no cartão da Cora. Uma conta (ou as contas da mesma
// nota) cujo plano de parcelas, a partir da data da compra, dá esta parcela.
function contasDaObraParaACompraDoCartao(movimento, cartao, obras, lancamentos, opcoes) {
  const m = movimento || {};
  if (!(Number(m.valor) < 0) || !cartao) return null;
  const v = efCentavos(Math.abs(Number(m.valor)));
  const k = Number(m.parcela) || 1, n = Number(m.de) || 1;
  const fechamentos = (opcoes || {}).fechamentos;
  let melhor = null;
  for (const ob of obras || []) {
    const livres = ((ob && ob.contasPagar) || []).filter((c) => c && c.pago && !c.estorno && !c.cartaoId
      && c.formaPagamento !== "cartao" && !Array.isArray(c.movimentos));
    const grupos = {};
    for (const c of livres) {
      const dia = String(c.pagoEm || c.vencimento || "").slice(0, 10);
      const chave = (c.pedidoId || c.pagamentoConjunto || c.numeroDoc || ("c:" + c.id)) + "|" + dia;
      (grupos[chave] = grupos[chave] || []).push(c);
    }
    for (const contas of Object.values(grupos)) {
      const dia = String(contas[0].pagoEm || contas[0].vencimento || "").slice(0, 10);
      const dias = efDias(dia, m.data);
      if (!(dias <= 45)) continue;
      const total = efCentavos(contas.reduce((s, c) => s + (Number(c.valorPago) || Number(c.valor) || 0), 0));
      const plano = parcelasDoCartao(cartao, dia, total, n);
      if (!plano[k - 1] || Math.abs(plano[k - 1].valor - v) > 0.011) continue;
      // o que já atravessou para o escritório como saída do banco: se casou
      // com uma linha do banco, foi pago pela conta mesmo — não é esta compra
      const ligados = lancamentosLigadosAsContas(lancamentos, ob.id, contas);
      if (ligados.some((l) => String(l.extratoId || "").trim())) continue;
      if (ligados.some((l) => bloqueioPorMesFechado(l.competencia, fechamentos))) continue;
      if (melhor && melhor.dias <= dias) continue;
      melhor = { obra: ob, contas, total, dataCompra: dia, parcelas: n, ligados, dias };
    }
  }
  return melhor;
}

// As contas viram compra no cartão. Nota com várias contas: cada uma leva o
// seu plano, e a diferença de centavos por parcela vai para a maior — a
// soma de cada fatura fica igual à da compra inteira (é o que o banco cobra).
function contasNoCartao(contas, cartao, dataCompra, parcelas) {
  const lista = (contas || []).map((c) => ({ ...c, ...(pagamentoNoCartao(c, cartao,
    { pagoEm: dataCompra, valorPago: Number(c.valorPago) || Number(c.valor) || 0, parcelas }) || {}) }));
  if (lista.length < 2 || lista.some((c) => !Array.isArray(c.parcelasCartao))) return lista;
  const total = efCentavos(lista.reduce((s, c) => s + (Number(c.valorPago) || Number(c.valor) || 0), 0));
  const plano = parcelasDoCartao(cartao, dataCompra, total, parcelas);
  const iMaior = lista.reduce((a, c, i) => ((Number(c.valorPago) || Number(c.valor) || 0) > (Number(lista[a].valorPago) || Number(lista[a].valor) || 0) ? i : a), 0);
  const ps = lista[iMaior].parcelasCartao.map((p) => ({ ...p }));
  plano.forEach((p, k) => {
    const soma = efCentavos(lista.reduce((s, c) => s + (Number((c.parcelasCartao[k] || {}).valor) || 0), 0));
    const d = efCentavos(p.valor - soma);
    if (d && ps[k]) ps[k].valor = efCentavos(ps[k].valor + d);
  });
  if (ps.some((p) => !(p.valor > 0))) return lista;
  lista[iMaior] = { ...lista[iMaior], parcelasCartao: ps };
  return lista;
}

// A linha do banco que paga a fatura de um cartão ("Pagamento da fatura",
// "DEB CARTAO"): a fatura em aberto de um cartão pago por ESTA conta, paga
// até o mês da linha, com o total igual ao débito. Sem total igual, mas com
// cara de fatura, devolve a mais próxima (para dizer quanto falta).
function faturaParaALinhaDoBanco(movimento, contaDaLinha, cartoes, obras, lancamentos, opcoes) {
  const m = movimento || {};
  if (!(Number(m.valor) < 0)) return null;
  const v = efCentavos(Math.abs(Number(m.valor)));
  const mesLinha = mesDoMovimento(m);
  const conta = contaDaLinha || CONTA_BANCARIA_PRINCIPAL;
  const pareceFatura = /fatura|cartao|cartoes|card|visa|master/.test(efSemAcento(m.historico || ""));
  let exata = null, perto = null, peloArquivo = null;
  const o = opcoes || {};
  for (const c of (cartoes || []).filter((x) => x && x.ativo !== false)) {
    if ((c.contaBancariaId || CONTA_BANCARIA_PRINCIPAL) !== conta) continue;
    const fechadas = faturasFechadas(lancamentos, c.id);
    // o arquivo da fatura já trazido no Fechamento (a entrada do mês) conta:
    // ele diz o que falta lançar — não se pede o arquivo de novo
    const guardadas = o.fin ? faturasGuardadasDoCartao(o.fin, c.id) : {};
    const comps = new Set(competenciasDoCartao(obras, lancamentos, c.id).concat(Object.keys(guardadas).filter((k) => /^\d{4}-\d{2}$/.test(k))));
    for (const comp of comps) {
      if (fechadas.has(comp) || mesDoPagamentoDaFatura(c, comp) > mesLinha) continue;
      const f = faturaParaFechar(c, obras, lancamentos, comp, { clientes: o.clientes || [] });
      if (f.jaFechada) continue;
      const conf = guardadas[comp] ? conferenciaDaFatura(c, guardadas[comp], obras, lancamentos, comp, { clientes: o.clientes || [] }) : null;
      const arquivo = conf && conf.temArquivo ? { total: conf.totalArquivo, faltam: conf.faltam.length,
        valorFaltam: efCentavos(conf.faltam.reduce((t, m) => t - (Number(m.valor) || 0), 0)), soNoVicke: conf.soNoVicke.length,
        bateComODebito: Math.abs(conf.totalArquivo - v) < 0.01 } : null;
      if (!f.linhas.length && !arquivo) continue;
      const dif = efCentavos(v - f.total);
      const motivo = motivoParaNaoFecharFatura(conf || { temArquivo: false });
      const achada = { cartao: c, competencia: comp, total: f.total, compras: f.linhas.length, diferenca: dif, motivo, ...(arquivo ? { arquivo } : {}) };
      // igual ao VICKE E conferida com o arquivo do banco: só aí este débito fecha a fatura
      if (f.linhas.length && Math.abs(dif) < 0.01 && !motivo) { if (!exata || comp > exata.competencia) exata = achada; }
      else if (f.linhas.length && Math.abs(dif) < 0.01) { if (!peloArquivo || comp > peloArquivo.competencia) peloArquivo = achada; }
      else {
        if (arquivo && arquivo.bateComODebito && (!peloArquivo || comp > peloArquivo.competencia)) peloArquivo = achada;
        if (!perto || Math.abs(dif) < Math.abs(perto.diferenca)) perto = achada;
      }
    }
  }
  if (exata) return { ...exata, exata: true };
  // o arquivo guardado soma exatamente este débito: é esta fatura
  if (peloArquivo) return { ...peloArquivo, exata: false };
  return pareceFatura && perto ? { ...perto, exata: false } : null;
}

// Trava contra a fatura em dobro: o débito do banco lançado À MÃO em
// "Cartão de crédito" quando o cartão pago por essa conta tem fatura aberta
// naquele mês com compras já no VICKE. As compras já são despesa (cada uma
// na obra ou na conta dela); o débito é só o pagamento — fecha-se a fatura.
// Devolve a fatura (para a mensagem) ou null.
function faturaPagaPeloLancamento(l, cartoes, obras, lancamentos, opcoes) {
  const x = l || {};
  if (!efDaFamilia(x.contaId, "cartao_credito") || x.cartaoId || x.formaPagamento === "cartao") return null;
  if ((x.origem || {}).tipo === "fatura" || (x.origem || {}).tipo === "faturaLinha" || !efPassouPeloBanco(x)) return null;
  if (!(efValorDoCampo(x.valor) > 0)) return null;
  const conta = contaBancariaDoLancamento(x);
  const mes = String(x.competencia || "");
  for (const c of (cartoes || []).filter((k) => k && k.ativo !== false)) {
    if ((c.contaBancariaId || CONTA_BANCARIA_PRINCIPAL) !== conta) continue;
    const fechadas = faturasFechadas(lancamentos, c.id);
    for (const comp of competenciasDoCartao(obras, lancamentos, c.id)) {
      if (fechadas.has(comp) || mesDoPagamentoDaFatura(c, comp) !== mes) continue;
      const f = faturaParaFechar(c, obras, lancamentos, comp, { clientes: (opcoes || {}).clientes || [] });
      if (f.linhas.length && !f.jaFechada) return { cartao: c, competencia: comp, total: f.total, compras: f.linhas.length };
    }
  }
  return null;
}
// Cartão de crédito não entra como UMA despesa: cada compra entra pela
// fatura (conferida com o arquivo do banco) e o débito do banco fecha a
// fatura. Lançado inteiro em "Cartão de crédito", o que foi comprado não
// tem contrapartida no extrato do cartão. A fatura fechada (origem
// "fatura") e a compra no cartão não caem aqui.
function cartaoComoDespesaUnica(l) {
  const x = l || {};
  if (!efDaFamilia(x.contaId, "cartao_credito") || x.cartaoId || x.formaPagamento === "cartao") return "";
  const o = x.origem || {};
  if (o.tipo === "fatura" || o.tipo === "faturaLinha") return "";
  return "Cartão de crédito não se lança como uma despesa só: cada compra entra pela fatura do cartão (com o arquivo do banco), "
    + "e o débito do banco fecha a fatura — sem despesa nova. Se o cartão ainda não está cadastrado, cadastre em Cartões e traga a fatura.";
}
function avisoDaFaturaEmDobro(f) {
  if (!f) return "";
  return `Este débito é o pagamento da fatura de ${mesAnoPorExtenso(f.competencia)} do ${f.cartao.nome || "cartão"}: `
    + `${f.compras === 1 ? "1 compra já está" : f.compras + " compras já estão"} no VICKE (${efDinheiroPuro(f.total)}), cada uma na obra ou na conta dela. `
    + "Lançá-lo em Cartão de crédito somaria a despesa duas vezes. Feche a fatura: no Fechamento, a linha do débito tem o botão “Fechar a fatura”.";
}
function efDinheiroPuro(v) {
  return "R$ " + Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// A fatura que já estava no extrato do jeito antigo: o débito do banco
// lançado inteiro em "Cartão de crédito", sem as compras. Fechar a fatura
// agora SUBSTITUI esse lançamento (fica a mesma linha do banco, o mesmo
// valor e a mesma referência) — senão o débito contaria duas vezes.
function lancamentoAntigoDaFatura(lancamentos, cartao, competencia, total) {
  const pagadora = (cartao || {}).contaBancariaId || CONTA_BANCARIA_PRINCIPAL;
  const mes = mesDoPagamentoDaFatura(cartao, competencia);
  const v = efCentavos(Math.abs(Number(total) || 0));
  const achados = (lancamentos || []).filter((l) => l && l.contaId === "cartao_credito" && ((l.origem || {}).tipo !== "fatura")
    && !compraNoCartaoDoEscritorio(l) && String(l.competencia) === mes && contaBancariaDoLancamento(l) === pagadora
    && Math.abs(efCentavos(Math.abs(Number(l.valor) || 0)) - v) < 0.01);
  return achados.sort((a, b) => Number(!!b.extratoId) - Number(!!a.extratoId))[0] || null;
}
function faturaNoLugarDoAntigo(fatura, antigo) {
  if (!fatura || !antigo) return fatura;
  return { ...fatura, lancadoEm: antigo.lancadoEm || fatura.lancadoEm, competencia: antigo.competencia || fatura.competencia,
    numeroDoc: antigo.numeroDoc || fatura.numeroDoc,
    ...(antigo.extratoId ? { extratoId: antigo.extratoId, historicoBanco: antigo.historicoBanco || "" } : {}),
    ...(antigo.conferido ? { conferido: true, conferidoEm: antigo.conferidoEm || "" } : {}),
    ...(antigo.contaBancariaId ? { contaBancariaId: antigo.contaBancariaId } : {}),
    substituiu: antigo.id };
}

// As parcelas que ainda vão cair nas faturas abertas de um cartão — as
// compras de hoje que se pagam nos meses seguintes. Uma linha por parcela,
// no mês em que o banco vai debitar a fatura, na conta/obra/unidade da
// compra: é o "a pagar" do cartão. Não afeta o saldo (ainda não saiu do
// banco); quando a fatura fecha, a mesma parcela vira a linha da fatura.
function parcelasAPagarDoCartao(cartao, obras, lancamentos, opcoes) {
  const o = opcoes || {};
  if (!cartao || !cartao.id) return [];
  const fechadas = faturasFechadas(lancamentos, cartao.id);
  const linhas = [];
  for (const comp of competenciasDoCartao(obras, lancamentos, cartao.id)) {
    if (fechadas.has(comp)) continue;
    const mesPaga = mesDoPagamentoDaFatura(cartao, comp);
    for (const x of linhasDaFatura(obras, lancamentos, cartao.id, comp, { clientes: o.clientes || [] })) {
      const destino = x.destinoContaId && contaQueSaiDoBanco(x.destinoContaId) ? x.destinoContaId : "cartao_credito";
      linhas.push({
        id: `apagar:${cartao.id}:${comp}:${x.origem}:${x.refId || ""}:${x.parcela || 1}`,
        tipo: "escritorio",
        origem: { tipo: "parcelaAPagar", cartaoId: cartao.id, competencia: comp, refId: x.refId || "", obraId: x.obraId || "", de: x.origem },
        contaId: destino,
        unidadeId: destino !== "cartao_credito" ? (x.unidadeId || "escritorio") : "escritorio",
        clienteId: x.clienteId || "", empreendimentoId: x.empreendimentoId || "", projeto: x.obra || "",
        valor: efCentavos(x.valor), competencia: mesPaga, lancadoEm: x.compraEm || "",
        descricao: [x.descricao, x.de > 1 ? `parcela ${x.parcela}/${x.de}` : "", `a pagar na fatura de ${mesAnoPorExtenso(comp)}`].filter(Boolean).join(" · "),
        fornecedor: x.fornecedor || "", numeroDoc: x.numeroDoc || "", anexos: x.anexos || [],
        _afetaSaldo: false,
      });
    }
  }
  return linhas;
}

// ── Contas a pagar do escritório: o parcelado na conta (boleto) ───
// A compra parcelada que sai da conta do banco (boleto, carnê, débito
// programado): cada parcela fica "a pagar" com vencimento e valor. Ela NÃO
// é lançamento enquanto o banco não debita — o extrato e o resultado só
// veem dinheiro que saiu. Quando a linha do banco chega no Fechamento, casa
// com a parcela (mesmo valor, perto do vencimento) e vira o lançamento.
function aPagarDoEscritorio(fin) {
  const l = (fin || {}).aPagar;
  return Array.isArray(l) ? l.filter(Boolean) : [];
}
// O mesmo dia do mês seguinte (31 em mês de 30 dias vira 30).
function efSomarMeses(iso, n) {
  const d = String(iso || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return "";
  const comp = somarCompetencia(d.slice(0, 7), n);
  const [a, m] = comp.split("-").map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return comp + "-" + String(Math.min(Number(d.slice(8, 10)), ultimo)).padStart(2, "0");
}
// O plano das parcelas: o valor dividido cortado no centavo, a sobra na
// primeira (como o cartão). `parcelaAtual` > 1: a compra já vinha sendo
// paga — o plano começa nela.
function planoParceladoNaConta(dados) {
  const d = dados || {};
  const n = Math.max(1, Math.floor(Number(d.parcelas) || 1));
  const total = efCentavos(d.total != null ? d.total : (Number(d.valorParcela) || 0) * n);
  const centavos = Math.round(total * 100);
  const primeiro = String(d.primeiroVencimento || "").slice(0, 10);
  if (!(centavos > 0) || n < 2 || !/^\d{4}-\d{2}-\d{2}$/.test(primeiro)) return [];
  const base = Math.floor(centavos / n);
  const k0 = Math.max(1, Math.min(n, Math.floor(Number(d.parcelaAtual) || 1)));
  const plano = [];
  for (let i = k0; i <= n; i++) {
    const v = i === 1 ? centavos - base * (n - 1) : base;
    plano.push({ parcela: i, de: n, vencimento: efSomarMeses(primeiro, i - k0), valor: v / 100 });
  }
  return plano;
}
// ── Boleto pago com atraso: o que passa da parcela é juros ──────
// A linha do banco paga a parcela MAIS os juros; a parcela é a parte da
// nota. Até 10% (ou R$ 1) acima ainda é a mesma parcela — além disso não é.
function tetoDeJuros(valorDevido) { return Math.max(1, efCentavos((Number(valorDevido) || 0) * 0.1)); }
function jurosDaLinha(valorLinha, valorDevido) {
  const j = efCentavos((Number(valorLinha) || 0) - (Number(valorDevido) || 0));
  return j >= 0.01 && j <= tetoDeJuros(valorDevido) ? j : 0;
}
// O lançamento dos juros, no escritório, ligado à mesma linha do banco.
function lancamentoDeJuros(valor, base, opcoes) {
  const b = base || {}, o = opcoes || {};
  return { tipo: "escritorio", contaId: "juros_multas", unidadeId: "escritorio", valor: efCentavos(valor),
    competencia: b.competencia || String(b.lancadoEm || "").slice(0, 7), lancadoEm: b.lancadoEm || "",
    descricao: ["Juros por atraso", o.sobre].filter(Boolean).join(" — "), fornecedor: b.fornecedor || "Outros",
    ...(b.fornecedorId ? { fornecedorId: b.fornecedorId } : {}), documento: b.documento || "", contaBanco: "sim",
    origem: { tipo: "juros", ...(o.origem || {}) } };
}
// A nota inteira, paga em parcelas: cada parcela leva a sua parte de CADA
// item (os itens entram inteiros na obra, somando a nota), cortada no
// centavo — a sobra vai no maior item, e cada parcela soma o valor dela.
function contasEmParcelas(contas, plano) {
  const cs = (contas || []).filter(Boolean);
  const total = efCentavos(cs.reduce((t, c) => t + (Number(c.valor) || 0), 0));
  if (!(total > 0) || !(plano || []).length) return [];
  const maior = cs.reduce((k, c, i) => (Number(c.valor) > Number(cs[k].valor) ? i : k), 0);
  return plano.map((p) => {
    const f = (Number(p.valor) || 0) / total;
    const partes = cs.map((c) => {
      const q = Number(c.quantidade);
      return { ...c, valor: efCentavos((Number(c.valor) || 0) * f),
        ...(Number.isFinite(q) && q ? { quantidade: Math.round(q * f * 10000) / 10000 } : {}),
        ...(Number(c.valorTabela) > 0 ? { valorTabela: efCentavos(Number(c.valorTabela) * f) } : {}) };
    });
    const sobra = efCentavos(Number(p.valor) - partes.reduce((t, c) => t + c.valor, 0));
    if (sobra) partes[maior] = { ...partes[maior], valor: efCentavos(partes[maior].valor + sobra) };
    return { parcela: p.parcela, de: p.de, vencimento: p.vencimento, valor: efCentavos(p.valor), contas: partes };
  });
}

// As parcelas viram itens a pagar, com o que o lançamento vai precisar.
function itensAPagarDoLancamento(l, plano, opcoes) {
  const o = opcoes || {};
  const grupoId = o.grupoId || ("ap" + Date.now().toString(36));
  const agora = o.agora || new Date().toISOString();
  const campos = ["contaId", "unidadeId", "clienteId", "cliente", "obraId", "projeto", "empreendimentoId",
    "fornecedor", "fornecedorId", "descricao", "documento", "contaBancariaId", "observacao"];
  const base = {};
  for (const k of campos) if (l && l[k] != null && l[k] !== "") base[k] = l[k];
  return (plano || []).map((p) => ({ ...base, id: grupoId + "_" + p.parcela, grupoId, parcela: p.parcela, de: p.de,
    vencimento: p.vencimento, valor: efCentavos(p.valor), criadoEm: agora, pago: false }));
}
// A linha do banco que paga uma parcela a pagar: saída, da mesma conta, do
// mesmo valor, até 20 dias do vencimento. A mais perto do vencimento ganha.
function parcelaAPagarParaALinha(m, contaDaLinha, aPagar) {
  if (!m || !(Number(m.valor) < 0)) return null;
  const v = efCentavos(Math.abs(Number(m.valor)));
  const conta = contaDaLinha || CONTA_BANCARIA_PRINCIPAL;
  let melhor = null;
  for (const it of aPagar || []) {
    if (!it || it.pago) continue;
    if ((it.contaBancariaId || CONTA_BANCARIA_PRINCIPAL) !== conta) continue;
    const exato = Math.abs(efCentavos(it.valor) - v) <= 0.01;
    const juros = exato ? 0 : jurosDaLinha(v, it.valor);
    if (!exato && !juros) continue;
    const dias = efDias(it.vencimento, m.data);
    // com juros, só pago DEPOIS do vencimento (atraso): até 60 dias
    if (!exato && String(m.data || "").slice(0, 10) <= String(it.vencimento || "").slice(0, 10)) continue;
    if (!(dias <= (exato ? 20 : 60))) continue;
    const nota = (exato ? 0 : 1000) + dias;
    if (!melhor || nota < melhor.nota) melhor = { item: it, dias, nota, juros };
  }
  return melhor ? (melhor.juros ? { ...melhor.item, _juros: melhor.juros } : melhor.item) : null;
}
// A linha de crédito que é uma parcela de venda do empreendimento a receber
// (conta da obra com vendaId, em aberto): o mesmo valor; com várias iguais,
// ganha a que tem o nome do comprador no histórico e, depois, a de
// vencimento mais antigo — paga-se na ordem.
function parcelaDaVendaParaALinha(m, obras) {
  if (!m || !(Number(m.valor) > 0)) return null;
  const v = efCentavos(Number(m.valor));
  const hist = efPalavrasDaLinha(m.historico);
  const cands = [];
  for (const ob of obras || []) {
    if (!ob) continue;
    for (const c of ob.contasPagar || []) {
      if (!c || !c.vendaId || c.pago || Math.abs(efCentavos(Number(c.valor) || 0) - v) > 0.01) continue;
      let texto = 0; for (const w of efPalavrasDaLinha(c.favorecido)) if (hist.has(w)) texto++;
      cands.push({ obra: ob, conta: c, texto });
    }
  }
  if (!cands.length) return null;
  cands.sort((a, b) => (b.texto - a.texto) || String(a.conta.vencimento || "").localeCompare(String(b.conta.vencimento || "")));
  return cands[0];
}
// A parcela paga vira o lançamento, ligado à linha do banco.
function lancamentoDaParcelaAPagar(it, m, mes, opcoes) {
  const o = opcoes || {};
  const agora = o.agora || new Date().toISOString();
  const { id: _i, grupoId, parcela, de, vencimento: _v, pago: _p, criadoEm: _c, ...campos } = it || {};
  const { _juros: _j, ...semJuros } = campos;
  const pagoNaLinha = efCentavos(Math.abs(Number((m || {}).valor) || it.valor));
  return { ...semJuros, tipo: "escritorio", unidadeId: campos.unidadeId || "escritorio",
    // com juros, a parcela fica no valor dela; os juros são outro lançamento
    valor: jurosDaLinha(pagoNaLinha, it.valor) ? efCentavos(it.valor) : pagoNaLinha, competencia: String(mes || mesDoMovimento(m)),
    lancadoEm: String((m || {}).data || "").slice(0, 10), contaBanco: "sim",
    descricao: [campos.descricao, `parcela ${parcela}/${de}`].filter(Boolean).join(" · "),
    extratoId: (m || {}).id || "", historicoBanco: (m || {}).historico || "",
    conferido: true, conferidoEm: agora, conferidoPor: "extrato",
    origem: { tipo: "aPagar", grupoId, parcela, de, itemId: it.id } };
}
function aPagarComParcelaPaga(aPagar, itemId, dados) {
  return (aPagar || []).map((it) => (it && it.id === itemId ? { ...it, pago: true, ...(dados || {}) } : it));
}

// As parcelas a pagar na Base de dados: uma linha por parcela, no mês do
// vencimento. Não afetam o saldo — ainda não saíram do banco.
function linhasDaBaseDoAPagar(aPagar) {
  return (aPagar || []).filter((it) => it && !it.pago).map((it) => ({
    id: "apconta:" + it.id, tipo: "escritorio",
    origem: { tipo: "aPagarConta", itemId: it.id, grupoId: it.grupoId || "" },
    contaId: it.contaId || "", unidadeId: it.unidadeId || "escritorio",
    clienteId: it.clienteId || "", cliente: it.cliente || "", obraId: it.obraId || "", projeto: it.projeto || "",
    empreendimentoId: it.empreendimentoId || "", fornecedor: it.fornecedor || "",
    valor: efCentavos(it.valor), competencia: String(it.vencimento || "").slice(0, 7), lancadoEm: it.vencimento || "",
    descricao: [it.descricao, `parcela ${it.parcela}/${it.de}`, `a pagar em ${efDiaBR(it.vencimento)}`].filter(Boolean).join(" · "),
    contaBanco: "sim", ...(it.contaBancariaId ? { contaBancariaId: it.contaBancariaId } : {}),
    _afetaSaldo: false,
  }));
}
// As compras a prazo das obras que ainda não saíram do banco (o boleto da
// loja): na Base de dados, uma linha por nota e vencimento — a mesma que a
// ponte vai lançar quando a conta for baixada, na mesma conta do escritório.
// Não afetam o saldo, como as parcelas do cartão a pagar. Fica de fora o que
// a ponte não traria (o cliente paga direto ao fornecedor), o cartão (entra
// pela fatura), a parcela de contrato ainda por fazer, a venda e o que é
// receita do escritório (o gerenciamento a receber).
function aPagarDasObrasNaBase(obras, clientes, opcoes) {
  const linhas = [];
  for (const ob of obras || []) {
    if (!ob || !ob.id) continue;
    const abertas = (ob.contasPagar || []).filter((c) => c && !c.pago && !c.vendaId && !c.contratoId && !c.parcelaCartao
      && !c.cartaoId && c.formaPagamento !== "cartao" && !Array.isArray(c.movimentos) && Number(c.valor) > 0
      && /^\d{4}-\d{2}-\d{2}/.test(String(c.vencimento || "")));
    if (!abertas.length) continue;
    const cliente = (clientes || []).find((x) => x && x.id === ob.clienteId) || null;
    const comoPagas = abertas.map((c) => ({ ...c, pago: true, pagoEm: String(c.vencimento).slice(0, 10), valorPago: c.valor }));
    const r = lancamentosDaObraParaEscritorio(ob, cliente, { ...(opcoes || {}), contasPagar: comoPagas, entradas: [], fechamentos: {}, lancamentos: [] });
    const obComoPaga = { ...ob, contasPagar: comoPagas };
    for (const l of r.lancamentos) {
      const conta = contaEscritorio(l.contaId);
      const grupo = conta && grupoEscritorio(conta.grupo);
      if (grupo && grupo.sinal > 0) continue;
      // como a parcela do cartão: o período contábil é o mês em que o banco
      // vai debitar (o vencimento); a data do lançamento, o dia em que a
      // compra entrou no sistema (o mesmo da conta na obra) — nunca uma data
      // estimada, que podia cair no futuro
      const vence = l.lancadoEm;
      const [c0] = contasLigadasAoLancamento(obComoPaga, l);
      const iso = (x) => { const d = String(x || "").slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : ""; };
      const criada = c0 && ((c0.registros || []).find((r) => r && r.ato === "criada") || {}).em;
      const entrou = (c0 && (criada || c0.importadoEm)) || "";
      const compra = (c0 && iso(c0.compraEm)) || (typeof cpDiaLocal === "function" ? cpDiaLocal(entrou) : iso(entrou)) || vence;
      const { criadoEm, ...semCriado } = l;
      linhas.push({ ...semCriado, id: "apobra:" + l.id, origem: { ...l.origem, tipo: "aPagarObra", de: l.origem.tipo },
        ...(entrou ? { criadoEm: entrou } : {}),
        lancadoEm: compra, competencia: String(vence).slice(0, 7),
        descricao: [l.descricao, `a pagar em ${efDiaBR(vence)}`].filter(Boolean).join(" · "),
        _afetaSaldo: false });
    }
  }
  return linhas;
}
// Excluir uma parcela; com `todas`, ela e as seguintes do mesmo grupo que
// ainda não foram pagas.
function aPagarSemParcela(aPagar, itemId, todas) {
  const lista = aPagar || [];
  const it = lista.find((x) => x && x.id === itemId);
  if (!it) return lista;
  return lista.filter((x) => !(x && (x.id === itemId
    || (todas && !x.pago && x.grupoId && x.grupoId === it.grupoId && Number(x.parcela) > Number(it.parcela)))));
}
// O resumo do a pagar: vencidas, as deste mês e as seguintes.
function resumoDoAPagar(itens, hoje) {
  const d = String(hoje || "").slice(0, 10);
  const mes = d.slice(0, 7);
  const r = { vencidas: 0, nVencidas: 0, esteMes: 0, nEsteMes: 0, depois: 0, nDepois: 0 };
  for (const it of itens || []) {
    if (!it || it.pago) continue;
    const v = Number(it.valor) || 0;
    const venc = String(it.vencimento || "").slice(0, 10);
    if (venc < d) { r.vencidas += v; r.nVencidas++; }
    else if (venc.slice(0, 7) === mes) { r.esteMes += v; r.nEsteMes++; }
    else { r.depois += v; r.nDepois++; }
  }
  r.vencidas = efCentavos(r.vencidas); r.esteMes = efCentavos(r.esteMes); r.depois = efCentavos(r.depois);
  return r;
}

const EF_CONTAS_INTERNAS = new Set(PLANO_CONTAS_ESCRITORIO.filter((c) => c.interna).map((c) => c.id));

// O débito × crédito de todas as contas, sem a transferência entre elas: a
// linha que saiu do Sicoob e entrou na Cora não é débito nem crédito do
// escritório — só trocou de bolso.
function checagemSemTransferencias(movimentos, lancamentos, mes, conciliacao) {
  const fora = new Set();
  for (const c of ((conciliacao || {}).casados || [])) {
    if (c && c.lancamento && EF_CONTAS_INTERNAS.has(c.lancamento.contaId) && c.extrato) fora.add(c.extrato.id);
  }
  for (const m of ((conciliacao || {}).naoLancar || [])) if (m && /transfer/i.test(String(m.motivo || ""))) fora.add(m.id);
  const transf = { debitos: 0, creditos: 0 };
  const movs = (movimentos || []).filter((m) => {
    if (!m || !fora.has(m.id)) return true;
    if (mesDoMovimento(m) === String(mes)) { if (Number(m.valor) < 0) transf.debitos -= Number(m.valor); else transf.creditos += Number(m.valor) || 0; }
    return false;
  });
  const lancs = (lancamentos || []).filter((l) => l && !EF_CONTAS_INTERNAS.has(l.contaId));
  const ch = checagemDebitoCredito(movs, lancs, mes);
  return { ...ch, transferencias: { debitos: efCentavos(transf.debitos), creditos: efCentavos(transf.creditos) } };
}

// Soma as checagens das contas numa só.
function somarChecagens(lista) {
  const c = (v) => efCentavos(v);
  const ext = { debitos: 0, creditos: 0, aplicacoes: 0, resgates: 0, linhas: 0 };
  const base = { saidas: 0, entradas: 0, rendimento: 0, irAplicacao: 0, linhas: 0 };
  const transferencias = { debitos: 0, creditos: 0 };
  let suspeitos = [];
  for (const ch of lista || []) {
    if (!ch) continue;
    for (const k in ext) ext[k] += Number(ch.extrato[k]) || 0;
    for (const k in base) base[k] += Number(ch.base[k]) || 0;
    if (ch.transferencias) { transferencias.debitos += ch.transferencias.debitos; transferencias.creditos += ch.transferencias.creditos; }
    suspeitos = suspeitos.concat(ch.suspeitos || []);
  }
  for (const k in ext) if (k !== "linhas") ext[k] = c(ext[k]);
  for (const k in base) if (k !== "linhas") base[k] = c(base[k]);
  const difDebito = c(base.saidas - ext.debitos);
  const difCredito = c(base.entradas - ext.creditos);
  const desvio = c(difCredito - difDebito);
  const bate = Math.abs(desvio) < 0.01;
  const metade = c(Math.abs(desvio) / 2);
  return { extrato: ext, base, difDebito, difCredito, desvio, bate, foraDoExtrato: bate ? difDebito : null,
    suspeitos: bate ? [] : suspeitos.filter((l) => Math.abs(Math.abs(Number(l.valor) || 0) - metade) < 0.01 || Math.abs(Math.abs(Number(l.valor) || 0) - Math.abs(desvio)) < 0.01),
    transferencias: { debitos: c(transferencias.debitos), creditos: c(transferencias.creditos) } };
}

// Os nomes de quem emitiu o papel (a regra mora em cotacoes-obra.jsx,
// cotNomesDoPapel — a mesma da Entrada da obra).
function efNomesDoPapel(pa) {
  return typeof cotNomesDoPapel === "function" ? cotNomesDoPapel(pa) : [];
}

// Quando o arquivo foi trazido para o VICKE: "21/11 às 14:32" (hora local).
function efQuandoTrazido(iso) {
  const d = iso ? new Date(iso) : null;
  if (!d || isNaN(d.getTime())) return "";
  const p2 = (n) => String(n).padStart(2, "0");
  return `${p2(d.getDate())}/${p2(d.getMonth() + 1)} às ${p2(d.getHours())}:${p2(d.getMinutes())}`;
}

// A conferência do mês com tudo junto: cada conta com o extrato dela, cada
// cartão com a fatura paga no mês. Cada linha da fila sai marcada com o meio
// (_meio: a conta ou o cartão) — é por ele que o lançamento nasce no lugar
// certo.
function conferenciaUnificada(opcoes) {
  const o = opcoes || {};
  const mes = String(o.mes || "");
  const fin = o.fin || {};
  const lancamentos = o.lancamentos || [];
  const meios = [];
  const res = { casados: [], noBancoSemPar: [], contabilizadoSemPar: [], foraDoBanco: [], naoLancar: [], duplicados: {}, invertidos: {} };
  const checagens = [];
  for (const conta of o.contas || []) {
    const ext = extratosDaContaBancaria(fin, conta.id);
    const movs = movimentosGuardadosDoMes(ext, mes);
    const lancs = lancamentosDaContaBancaria(lancamentos, conta.id).filter((l) => String(l.competencia) === mes);
    const guardado = ext[mes] || Object.values(ext).find((v) => v && (v.movimentos || []).some((m) => mesDoMovimento(m) === mes)) || null;
    const dosMovimentos = movs.filter((m) => efEhMovimento(m.historico));
    const meio = { id: conta.id, tipo: "conta", nome: conta.nome, conta, linhas: dosMovimentos.length,
      ultimoDia: dosMovimentos.map((m) => String(m.data || "").slice(0, 10)).sort().pop() || "",
      guardado, trazidoEm: (guardado && guardado.atualizadoEm) || "",
      lancamentos: lancs.length, conciliacao: null, checagem: null };
    if (movs.length) {
      const r = conciliarExtrato(movs, lancs, { ignorados: ignoradosGuardados(ext), fornecedores: o.fornecedores || [], historico: lancamentos });
      const marca = (m) => ({ ...m, _meio: conta.id });
      res.casados.push(...r.casados.map((c) => ({ ...c, extrato: marca(c.extrato), _meio: conta.id })));
      res.noBancoSemPar.push(...r.noBancoSemPar.map(marca));
      res.contabilizadoSemPar.push(...r.contabilizadoSemPar);
      res.foraDoBanco.push(...r.foraDoBanco.map(marca));
      res.naoLancar.push(...r.naoLancar.map(marca));
      Object.assign(res.duplicados, r.duplicados);
      Object.assign(res.invertidos, r.invertidos);
      meio.conciliacao = r;
      meio.checagem = checagemSemTransferencias(movs, lancs, mes, r);
      meio.saldoLido = saldoDoExtratoNoMes(movs, mes);
      checagens.push(meio.checagem);
    }
    meios.push(meio);
  }
  const faturas = [];
  for (const cartao of (o.cartoes || []).filter((c) => c && c.ativo !== false)) {
    const guardadas = faturasGuardadasDoCartao(fin, cartao.id);
    const comps = new Set(Object.keys(guardadas).concat(competenciasDoCartao(o.obras || [], lancamentos, cartao.id)));
    const doMes = [...comps].filter((c) => /^\d{4}-\d{2}$/.test(c) && mesDoPagamentoDaFatura(cartao, c) === mes).sort();
    const doCartao = [];
    for (const comp of doMes) {
      const f = conferenciaDaFatura(cartao, guardadas[comp], o.obras || [], lancamentos, comp, { clientes: o.clientes || [] });
      if (!f.temArquivo && !f.linhasVicke.length && !f.lancamentoDaFatura) continue;
      const marca = (m) => ({ ...m, _meio: cartao.id, _cartao: true });
      res.noBancoSemPar.push(...f.faltam.map(marca));
      res.naoLancar.push(...f.naoLancar.map(marca));
      doCartao.push(f);
      faturas.push(f);
    }
    meios.push({ id: cartao.id, tipo: "cartao", nome: cartao.nome || "Cartão", cartao, faturas: doCartao,
      linhas: doCartao.reduce((s, f) => s + f.casadas.length + f.faltam.length, 0) });
  }
  res.noBancoSemPar.sort((a, b) => String(a.data).localeCompare(String(b.data)));
  const soma = (lista, f) => efCentavos(lista.reduce((s, x) => s + Math.abs(Number(f(x)) || 0), 0));
  const contasComExtrato = meios.filter((m) => m.conciliacao);
  const r = (k) => contasComExtrato.reduce((s, m) => s + (Number(m.conciliacao.resumo[k]) || 0), 0);
  res.resumo = {
    movimentos: r("movimentos") + faturas.reduce((s, f) => s + f.casadas.length + f.faltam.length, 0),
    lancamentos: r("lancamentos"),
    casados: r("casados") + faturas.reduce((s, f) => s + f.casadas.length, 0),
    noBanco: res.noBancoSemPar.length,
    contabilizado: res.contabilizadoSemPar.length,
    valorNoBanco: soma(res.noBancoSemPar, (m) => m.valor),
    valorContabilizado: soma(res.contabilizadoSemPar, (l) => l.valor),
    ignoradas: r("ignoradas"),
    naoLancar: res.naoLancar.length,
    certos: r("certos"), duvidas: r("duvidas"),
  };
  return { meios, resultado: res, checagem: checagens.length ? somarChecagens(checagens) : null, faturas };
}

// ── O que a pessoa já respondeu uma vez volta sozinho ──────────────
// A loja escreve "Mts" para a areia que o catálogo conta em m3, e "SACO"
// para o cimento que o catálogo conta em Unidades. Respondido uma vez
// ("1 m3 = 1 Mts", "só trocar o nome"), a resposta fica no insumo
// (insumo.conversoes, pela unidade da loja) e a próxima nota já entra
// convertida — o total do item não muda, só a unidade e o preço unitário.
function efConversaoAprendida(item, insumo) {
  if (!item || !insumo || typeof divergenciaDeUnidade !== "function" || typeof unidadeCanonica !== "function") return null;
  const div = divergenciaDeUnidade(item.unidade, insumo);
  if (!div) return null;
  const fator = Number((insumo.conversoes || {})[unidadeCanonica(div.daLoja)]) || 0;
  if (!(fator > 0)) return null;
  const q = efValorDoCampo(item.quantidade), u = efValorDoCampo(item.unitario);
  const conv = fator === 1 ? { quantidade: item.quantidade, unitario: item.unitario }
    : { quantidade: Math.round((q / fator) * 10000) / 10000, unitario: Math.round(u * fator * 1e6) / 1e6 };
  return { unidade: div.doCatalogo, quantidade: conv.quantidade, unitario: conv.unitario,
    convertido: { de: div.daLoja, para: div.doCatalogo, fator, quantidade: item.quantidade, unitario: item.unitario } };
}
// As conversões confirmadas no lançamento vão para o catálogo junto com a
// gravação dele (como os apelidos da loja).
function efCatalogoComConversoes(lista, pares) {
  let mudou = false;
  const out = (lista || []).map((ins) => {
    if (!ins) return ins;
    const meus = (pares || []).filter((x) => x && (x.codigo === ins.codigo || x.codigo === ins.id) && Number(x.fator) > 0);
    if (!meus.length) return ins;
    const conv = { ...(ins.conversoes || {}) };
    let aqui = false;
    for (const x of meus) {
      const k = typeof unidadeCanonica === "function" ? unidadeCanonica(x.unidade) : String(x.unidade || "");
      if (k && conv[k] !== Number(x.fator)) { conv[k] = Number(x.fator); aqui = true; }
    }
    if (!aqui) return ins;
    mudou = true;
    return { ...ins, conversoes: conv };
  });
  return { insumos: out, mudou };
}
// Só se liga o que é SEMPRE igual. O disjuntor vai sempre para a
// elétrica; a areia vai para a fundação, a alvenaria e o reboco — essa não
// se liga, e a etapa continua sendo perguntada. Com um valor só em todo o
// histórico, ele vem preenchido (e com o aviso); com dois ou mais, nada.
function efValorConstante(registros) {
  const vals = (registros || []).filter((r) => r && String(r.valor == null ? "" : r.valor).trim());
  if (!vals.length) return null;
  if (new Set(vals.map((r) => r.valor)).size !== 1) return { varia: true, vezes: vals.length };
  return { valor: vals[0].valor, vezes: vals.length, data: vals.reduce((m, r) => (String(r.data || "") > m ? String(r.data || "") : m), "") };
}
function efEtapaConstante(obras, filtro) {
  const regs = [];
  for (const o of obras || []) for (const c of (o && o.contasPagar) || []) {
    if (c && filtro(c)) regs.push({ valor: String(c.etapa || "").trim(), data: String(c.pagoEm || c.vencimento || "").slice(0, 10) });
  }
  const r = efValorConstante(regs);
  return r && !r.varia ? { etapa: r.valor, vezes: r.vezes, data: r.data } : null;
}
// O item do catálogo: em todas as obras, sempre a mesma etapa?
function efEtapaAprendidaDoInsumo(obras, insumoCodigo) {
  if (!insumoCodigo) return null;
  return efEtapaConstante(obras, (c) => c.insumoCodigo === insumoCodigo);
}
// O fornecedor: tudo o que ele vendeu foi sempre para a mesma etapa?
function efEtapaAprendidaDoFornecedor(obras, prestadorId) {
  if (!prestadorId) return null;
  return efEtapaConstante(obras, (c) => c.prestadorId === prestadorId);
}

// Fornecedor → conta contábil, quando ele foi SEMPRE para a mesma conta (na
// obra ou no escritório); vende para contas variadas, não se liga. Sem
// histórico, o ofício do cadastro
// (empreiteiro → Empreiteiro, serralheiro → Serralheiro). Sugestão: vem
// preenchida só quando a conta está em branco; senão aparece para um clique.
function efContaDoFornecedor(prestadorId, ctx) {
  const id = String(prestadorId || "");
  if (!id) return null;
  const c = ctx || {};
  const regs = [];
  for (const o of c.obras || []) for (const k of (o && o.contasPagar) || []) {
    if (k && k.prestadorId === id && k.contaId) regs.push({ valor: "obra|" + k.contaId, data: String(k.pagoEm || k.vencimento || "").slice(0, 10) });
  }
  for (const l of c.lancamentos || []) {
    if (!l || l.fornecedorId !== id || !l.contaId || l.contaFonte === "obra" || lancamentoVeioDaObra(l)) continue;
    regs.push({ valor: "escritorio|" + l.contaId, data: String(l.lancadoEm || "").slice(0, 10) });
  }
  const r = efValorConstante(regs);
  // vende para contas variadas (material, frete, ferramentas…): não se liga
  if (r && r.varia) return null;
  if (r) { const [fonte, contaId] = r.valor.split("|"); return { contaId, fonte, data: r.data, vezes: r.vezes, origem: "historico" }; }
  const p = (c.prestadores || []).find((x) => x && x.id === id) || null;
  const cat = p ? String(p.categoria || "").trim().toLowerCase() : "";
  if (cat && typeof TIPOS_PROFISSIONAL !== "undefined" && typeof contaDoTipo === "function") {
    const t = TIPOS_PROFISSIONAL.find((x) => (x.categorias || []).some((y) => String(y).toLowerCase() === cat));
    if (t && t.id !== "outro") return { contaId: contaDoTipo(t.id), fonte: "obra", data: "", origem: "cadastro", tipo: t.nome };
  }
  return null;
}

// ── O boleto da obra que o banco debitou ─────────────────────────
// A compra parcelada no boleto (e a parcela do contrato) mora na obra como
// conta A PAGAR. Quando o débito chega no extrato, a linha É essa parcela:
// mesmo valor (somadas as contas da mesma parcela, quando a compra foi
// rateada por item), vencimento perto do dia do banco, na obra cujo custo
// passa pelo escritório. Dar baixa por aqui paga as contas na obra com a
// data do banco e faz a ponte — um registro só, sem lançar de novo no
// escritório (era assim que a parcela virava duas: a da obra, que seguia
// aberta, e a lançada solta da linha do banco).
function parcelaDaObraParaALinha(movimento, ctx) {
  const m = movimento || {};
  if (!(Number(m.valor) < 0)) return null;
  const c = ctx || {};
  const v = efCentavos(Math.abs(Number(m.valor)));
  const hist = efPalavrasDaLinha(m.historico);
  const cands = [];
  for (const ob of c.obras || []) {
    if (!ob) continue;
    const cli = (c.clientes || []).find((x) => x && x.id === ob.clienteId) || null;
    const modo = modoDaPonte(ob, cli);
    if (!ponteAutomaticaNaBaixa(modo)) continue;
    const grupos = new Map();
    for (const k of ob.contasPagar || []) {
      if (!k || k.pago || k.estorno || k.vendaId || k.formaPagamento === "cartao" || k.cartaoId || Array.isArray(k.movimentos)) continue;
      if (!(Number(k.valor) > 0) || !k.vencimento) continue;
      const chave = [k.pedidoId || k.contratoId || k.numeroNota || k.id, k.parcela || 0, String(k.vencimento).slice(0, 10)].join("|");
      if (!grupos.has(chave)) grupos.set(chave, []);
      grupos.get(chave).push(k);
    }
    for (const contas of grupos.values()) {
      const total = efCentavos(contas.reduce((t, k) => t + (Number(k.valor) || 0), 0));
      const exato = Math.abs(total - v) < 0.01;
      const juros = exato ? 0 : jurosDaLinha(v, total);
      if (!exato && !juros) continue;
      const vencimento = String(contas[0].vencimento).slice(0, 10);
      const dias = efDias(vencimento, m.data);
      // juros só no pago depois do vencimento
      if (!exato && String(m.data || "").slice(0, 10) <= vencimento) continue;
      if (!(dias <= (exato ? 15 : 60))) continue;
      const destino = destinoNoEscritorio(contas[0].contaId, modo, c);
      if (!destino || !contas.every((k) => destinoNoEscritorio(k.contaId, modo, c))) continue;
      let texto = 0;
      for (const w of efPalavrasDaLinha([contas[0].favorecido, contas[0].descricao, ob.nome].join(" "))) if (hist.has(w)) texto++;
      cands.push({ obra: ob, cliente: cli, contas, total, vencimento, dias, texto, destino, juros,
        parcela: Number(contas[0].parcela) || 0, de: Number(contas[0].parcelasTotal) || 0 });
    }
  }
  if (!cands.length) return null;
  // o valor exato vem antes da parcela com juros
  cands.sort((a, b) => (Number(!!a.juros) - Number(!!b.juros)) || (b.texto - a.texto) || (a.dias - b.dias));
  const [a, b] = cands;
  // dois iguais sem nada que os separe: não escolhe sozinho
  if (b && !!b.juros === !!a.juros && b.texto === a.texto && b.dias === a.dias) return null;
  return a;
}

// ── Investidores: aportes e juros reservados para a devolução ───
// Cada depósito rende do dia em que entrou (15% para 180 dias, nunca mais
// de 15%). No fechamento de cada mês, o que rendeu até o último dia e
// ainda não foi reservado vira um par fora do banco: Juros de mútuo
// (despesa do escritório) e a reserva Aportes de investidores (a devolver).
const EF_MUTUO_PCT = 15, EF_MUTUO_DIAS = 180;
function efAportesDoInvestidor(inv) {
  return ((inv && inv.aportes) || []).filter((a) => a && /^\d{4}-\d{2}-\d{2}$/.test(String(a.data || "").slice(0, 10)) && Number(a.valor) > 0)
    .slice().sort((a, b) => String(a.data).localeCompare(String(b.data)));
}
function jurosAcumuladosDoInvestidor(inv, ateIso) {
  const ate = String(ateIso || "").slice(0, 10);
  let t = 0;
  for (const a of efAportesDoInvestidor(inv)) {
    const d = String(a.data).slice(0, 10);
    if (d > ate) continue;
    const dias = Math.max(0, Math.round((Date.parse(ate + "T12:00:00Z") - Date.parse(d + "T12:00:00Z")) / 864e5));
    t += Number(a.valor) * Math.min(EF_MUTUO_PCT, EF_MUTUO_PCT * dias / EF_MUTUO_DIAS) / 100;
  }
  return efCentavos(t);
}
function jurosReservadosDoInvestidor(lancamentos, investidorId, ateMes) {
  return efCentavos((lancamentos || []).filter((l) => l && l.contaId === "res_investidores" && l.origem && l.origem.parte === "mutuo-reserva"
    && l.origem.investidorId === investidorId && (!ateMes || String(l.competencia || "") <= ateMes)).reduce((t, l) => t + (Number(l.valor) || 0), 0));
}
function jurosDosInvestidoresAReservar(clientes, lancamentos, mes) {
  if (!/^\d{4}-\d{2}$/.test(String(mes || ""))) return [];
  const [a, m] = String(mes).split("-").map(Number);
  const fim = `${mes}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, "0")}`;
  const out = [];
  for (const cli of clientes || []) {
    for (const inv of (cli && cli.investidores) || []) {
      const ap = efAportesDoInvestidor(inv);
      if (!ap.length || String(ap[0].data) > fim) continue;
      const quitado = /^\d{4}-\d{2}-\d{2}$/.test(String(inv.quitadoEm || "")) ? String(inv.quitadoEm) : "";
      if (quitado && quitado < mes + "-01") continue;
      const ate = quitado && quitado < fim ? quitado : fim;
      const acumulado = jurosAcumuladosDoInvestidor(inv, ate);
      const reservado = jurosReservadosDoInvestidor(lancamentos, inv.id, mes);
      const falta = efCentavos(acumulado - reservado);
      if (falta >= 0.01) out.push({ clienteId: cli.id, cliente: cli.nome || "", investidorId: inv.id, investidor: inv.nome || "", ate,
        depositado: efCentavos(ap.reduce((t, x) => t + Number(x.valor), 0)), acumulado, reservado, valor: falta });
    }
  }
  return out;
}
// O par do mês: a despesa e a reserva, fora do banco, já conferidos.
function lancamentosDosJurosDoInvestidor(item, mes) {
  const base = { tipo: "escritorio", competencia: mes, lancadoEm: item.ate, contaBanco: "nao", conferido: true, conferidoPor: "provisao",
    fornecedor: "", fornecedorId: "", documento: "", anexos: [] };
  const pre = `mutuoprov:${item.investidorId}:${mes}:${Math.round(item.acumulado * 100)}`;
  return [
    { ...base, id: pre + ":juros", contaId: "juros_mutuo", valor: item.valor, unidadeId: "escritorio",
      descricao: `Juros de mútuo — ${item.investidor} (${item.cliente}), rendidos até ${efDiaBR(item.ate)}`,
      origem: { tipo: "provisao", parte: "mutuo-juros", investidorId: item.investidorId, clienteId: item.clienteId, mes } },
    { ...base, id: pre + ":reserva", contaId: "res_investidores", valor: item.valor, unidadeId: "empreendimento",
      empreendimentoId: item.clienteId, clienteId: item.clienteId, cliente: item.cliente,
      descricao: `Juros reservados para a devolução — ${item.investidor}`,
      origem: { tipo: "provisao", parte: "mutuo-reserva", investidorId: item.investidorId, clienteId: item.clienteId, mes } },
  ];
}
// A linha de crédito que é o depósito de um investidor: o nome dele no
// histórico (duas palavras do nome, pelo menos). Quem deposita pode ser
// outra pessoa — aí a pessoa escolhe o investidor no formulário.
function investidorParaALinha(m, clientes) {
  if (!m || !(Number(m.valor) > 0)) return null;
  const hist = " " + efSemAcento(m.historico).replace(/[^a-z0-9]+/g, " ") + " ";
  const cands = [];
  for (const cli of clientes || []) {
    for (const inv of (cli && cli.investidores) || []) {
      if (!inv || inv.quitadoEm) continue;
      const ws = efSemAcento(inv.nome).split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !["da", "de", "do", "dos", "das"].includes(w));
      const hits = ws.filter((w) => hist.includes(" " + w + " ")).length;
      if (ws.length && hits >= Math.min(2, ws.length)) cands.push({ cli, inv, hits });
    }
  }
  if (!cands.length) return null;
  cands.sort((a, b) => b.hits - a.hits);
  if (cands[1] && cands[1].hits === cands[0].hits) return null;
  return cands[0];
}

// ── Contas a pagar e a receber no Fechamento ────────────────────
// Tudo o que vence até o fim do mês e ainda está em aberto precisa de um
// par no extrato: casando sozinho (a sugestão da linha do banco), some
// daqui; sem par, é pendência — com a opção de associar a uma linha do
// banco ou dizer que fica para o mês seguinte. Fontes: as contas a pagar
// das obras que passam pelo banco do escritório (e as parcelas de venda a
// receber), o A pagar do escritório e as parcelas de projeto a receber.
// A chave é a mesma que a sugestão da linha usa, para saber o que já casou.
function chaveDaContaDoMes(origem, dados) {
  const d = dados || {};
  if (origem === "obra") return "obra:" + d.obraId + ":" + (d.contaIds || []).slice().sort().join(",");
  if (origem === "venda") return "venda:" + d.obraId + ":" + d.contaId;
  if (origem === "aPagar") return "ap:" + d.itemId;
  if (origem === "projeto") return "proj:" + d.orcId + "|" + d.numero;
  return "";
}
function contasAPagarEReceberDoMes(opcoes) {
  const o = opcoes || {};
  const mes = String(o.mes || "");
  if (!/^\d{4}-\d{2}$/.test(mes)) return [];
  const [a, m] = mes.split("-").map(Number);
  const fim = `${mes}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, "0")}`;
  const adiados = o.adiados || {};
  const out = [];
  const vence = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || "").slice(0, 10)) && String(d).slice(0, 10) <= fim;
  const push = (x) => { if (!adiados[x.chave]) out.push({ ...x, atrasada: x.vencimento < mes + "-01" }); };
  for (const ob of o.obras || []) {
    if (!ob) continue;
    const cli = (o.clientes || []).find((c) => c && c.id === ob.clienteId) || null;
    const modo = modoDaPonte(ob, cli);
    if (modo === "clientePaga") continue;          // o cliente paga direto: não passa pelo banco do escritório
    const grupos = new Map();
    for (const k of ob.contasPagar || []) {
      if (!k || k.pago || k.estorno || k.formaPagamento === "cartao" || k.cartaoId || Array.isArray(k.movimentos)) continue;
      if (!(Number(k.valor) > 0) || !vence(k.vencimento)) continue;
      if (k.vendaId) {
        push({ chave: chaveDaContaDoMes("venda", { obraId: ob.id, contaId: k.id }), tipo: "receber", origem: "venda", obraId: ob.id, obra: ob.nome || "",
          contaId: k.id, descricao: k.descricao || "Parcela da venda", quem: k.favorecido || "", vencimento: String(k.vencimento).slice(0, 10), valor: efCentavos(k.valor) });
        continue;
      }
      if (!destinoNoEscritorio(k.contaId, modo, o)) continue;
      const chave = [k.pedidoId || k.contratoId || k.numeroNota || k.id, k.parcela || 0, String(k.vencimento).slice(0, 10)].join("|");
      if (!grupos.has(chave)) grupos.set(chave, []);
      grupos.get(chave).push(k);
    }
    for (const contas of grupos.values()) {
      const k0 = contas[0], ids = contas.map((k) => k.id);
      // a taxa de gestão da obra é conta da obra, mas para o escritório é entrada
      const destino = destinoNoEscritorio(k0.contaId, modo, o);
      const tipo = destino && !contaQueSaiDoBanco(destino) ? "receber" : "pagar";
      push({ chave: chaveDaContaDoMes("obra", { obraId: ob.id, contaIds: ids }), tipo, origem: "obra", obraId: ob.id, obra: ob.nome || "", contaIds: ids,
        descricao: contas.length > 1 ? `${String(k0.descricao || "").replace(/\s*\(parcela \d+\/\d+\)\s*$/, "")} e mais ${contas.length - 1}` : (k0.descricao || "Conta a pagar"),
        quem: k0.favorecido || "", numeroNota: k0.numeroNota || "", parcela: Number(k0.parcela) || 0, de: Number(k0.parcelasTotal) || 0,
        vencimento: String(k0.vencimento).slice(0, 10), valor: efCentavos(contas.reduce((t, k) => t + (Number(k.valor) || 0), 0)) });
    }
  }
  for (const it of o.aPagar || []) {
    if (!it || it.pago || !(Number(it.valor) > 0) || !vence(it.vencimento)) continue;
    push({ chave: chaveDaContaDoMes("aPagar", { itemId: it.id }), tipo: "pagar", origem: "aPagar", itemId: it.id, descricao: it.descricao || "A pagar",
      quem: it.fornecedor || "", parcela: it.parcela || 0, de: it.de || 0, vencimento: String(it.vencimento).slice(0, 10), valor: efCentavos(it.valor) });
  }
  for (const pp of parcelasDosProjetos(o.orcamentos, o.clientes, o.lancamentos)) {
    if (pp.recebida || !vence(pp.data)) continue;
    push({ chave: chaveDaContaDoMes("projeto", { orcId: pp.orcId, numero: pp.numero }), tipo: "receber", origem: "projeto", orcId: pp.orcId, numero: pp.numero,
      descricao: `Projeto ${pp.referencia || ""} — ${pp.rotulo}`.trim(), quem: pp.cliente || "", parcela: pp.numero, de: pp.totalParcelas,
      vencimento: pp.data, valor: efCentavos(pp.valor) });
  }
  return out.sort((x, y) => String(x.vencimento).localeCompare(String(y.vencimento)));
}
// As linhas do banco que podem ser o pagamento (ou o recebimento) de uma
// conta: a direção certa, a mais perto do valor e da data primeiro.
function linhasParaAssociar(item, linhas) {
  const sinal = item && item.tipo === "receber" ? 1 : -1;
  return (linhas || []).filter((m) => m && !m._cartao && Math.sign(Number(m.valor) || 0) === sinal)
    .map((m) => ({ m, dv: Math.abs(Math.abs(Number(m.valor)) - Number(item.valor)), dd: efDias(m.data, item.vencimento) }))
    .sort((x, y) => (x.dv - y.dv) || (x.dd - y.dd)).map((x) => x.m);
}

// UI — daqui para baixo é tela (JSX). Os testes cortam neste marcador.

// Os papéis da transação, cada um abrindo numa aba. É o mesmo componente
// na conta a pagar, no extrato do escritório e na fatura do cartão — o
// papel anexado na contabilização tem que ser achado de qualquer ponta.
function LinksDeAnexo({ transacao, compacto, aoTrocar, aoTirar, ocupado }) {
  // O arquivo abre no visor do VICKE, não por link cru: o storage guarda o
  // PDF sem extensão, e o navegador baixava um arquivo com nome de código
  // que o computador não sabe abrir. O visor reembala como PDF e o "Baixar"
  // de lá sai com o nome certo.
  // Com aoTrocar/aoTirar, cada papel ganha "trocar" e "tirar" — o papel em
  // branco ou errado se corrige ali mesmo, sem refazer a conta.
  const [vendo, setVendo] = useState(null);
  const [tirando, setTirando] = useState(null);
  const trocandoRef = useRef(null);
  const entrada = useRef(null);
  const lista = anexosDaTransacao(transacao).filter((a) => a && a.url);
  if (!lista.length) return null;
  const chave = (a, i) => a.public_id || a.url || String(i);
  const acao = { background: "none", border: "none", padding: 0, fontSize: 11, color: "#6b7280", cursor: ocupado ? "default" : "pointer", textDecoration: "underline", fontFamily: "inherit" };
  return (
    <span style={{ display: "inline-flex", gap: compacto ? 6 : 10, flexWrap: "wrap", alignItems: "center" }}>
      {vendo && typeof VisorProposta === "function" && (
        <VisorProposta anexo={vendo} aoFechar={() => setVendo(null)} />
      )}
      {aoTrocar && (
        <input ref={entrada} type="file" accept="application/pdf,image/*" style={{ display: "none" }}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => { const f = e.target.files && e.target.files[0]; e.target.value = ""; if (f && trocandoRef.current) aoTrocar(trocandoRef.current, f); }} />
      )}
      {lista.map((a, i) => (
        <span key={chave(a, i)} style={{ display: "inline-flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
          <a href={a.url} target="_blank" rel="noopener noreferrer"
            onClick={(e) => {
              e.stopPropagation();
              if (typeof VisorProposta === "function") { e.preventDefault(); setVendo(a); }
            }}
            title={a.nome || rotuloDoAnexo(a, i)}
            style={{ fontSize: compacto ? 11 : 11.5, color: a.tipo === "entrega" ? "#15803d" : "#0474f4", textDecoration: "none",
              fontWeight: a.tipo === "entrega" ? 600 : 400,
              whiteSpace: "nowrap", display: "inline-flex", alignItems: "center", gap: 3 }}>
            {a.tipo === "entrega" ? <span aria-hidden="true">{"\u2713"}</span>
              : (typeof IconePapel === "function" ? <IconePapel /> : <span aria-hidden="true">{"\u{1F4CE}"}</span>)}
            {compacto ? rotuloDoAnexo(a, i) : rotuloDoAnexo(a, i) + (a.nome ? " · " + a.nome : "")}
          </a>
          {aoTrocar && tirando !== chave(a, i) && (
            <button type="button" style={acao} disabled={!!ocupado}
              onClick={(e) => { e.stopPropagation(); trocandoRef.current = a; entrada.current && entrada.current.click(); }}>trocar</button>
          )}
          {aoTirar && (tirando === chave(a, i) ? (
            <span style={{ fontSize: 11, color: "#b91c1c" }}>
              tirar este papel?{" "}
              <button type="button" style={{ ...acao, color: "#b91c1c" }} disabled={!!ocupado}
                onClick={(e) => { e.stopPropagation(); setTirando(null); aoTirar(a); }}>sim</button>
              {" · "}
              <button type="button" style={acao} onClick={(e) => { e.stopPropagation(); setTirando(null); }}>não</button>
            </span>
          ) : (
            <button type="button" style={acao} disabled={!!ocupado}
              onClick={(e) => { e.stopPropagation(); setTirando(chave(a, i)); }}>tirar</button>
          ))}
        </span>
      ))}
    </span>
  );
}

// ── UI — a aba Financeiro do Escritório ─────────────────────────
// Três telas: o extrato mês a mês (que é o que você já olhava na planilha),
// a lista de lançamentos e a importação. Tudo em cima das mesmas funções
// puras acima, que são as testadas.

// A aba "Tudo" do Fechamento: todas as contas e cartões juntos.
const EF_TODAS_AS_CONTAS = "__todas";

const EF_ESTILO = {
  wrap: { display: "grid", gap: 16 },
  abas: { display: "flex", gap: 8, flexWrap: "wrap" },
  aba: (on) => ({ font: "inherit", fontSize: 13, padding: "7px 16px", borderRadius: 10, cursor: "pointer",
    border: `1px solid ${on ? "#0474f4" : "rgba(38,36,33,0.14)"}`, background: on ? "#0474f4" : "#fff",
    color: on ? "#fff" : "#262421", fontWeight: on ? 600 : 500, fontFamily: "inherit" }),
  card: { background: "#fff", border: "1px solid rgba(38,36,33,0.14)", borderRadius: 14, padding: 16 },
  quadro: { background: "#fff", border: "1px solid rgba(38,36,33,0.14)", borderRadius: 14, overflow: "auto" },
  // boxSizing é o que impede o campo de transbordar a coluna: sem ele,
  // "100% + 20 de padding + 2 de borda" passa da largura da célula e as
  // bordas de um campo entram por cima do vizinho.
  input: { width: "100%", boxSizing: "border-box", padding: "8px 10px", borderRadius: 9,
    border: "1px solid rgba(38,36,33,0.18)", fontSize: 13, fontFamily: "inherit",
    background: "#fff", color: "#262421" },
  rot: { fontSize: 11, fontWeight: 600, color: "#6b7280", marginBottom: 4, lineHeight: 1.3 },
  btn: { background: "#0474f4", color: "#fff", border: "none", borderRadius: 10, padding: "9px 18px",
    fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" },
  btnSec: { background: "#fff", color: "#262421", border: "1px solid rgba(38,36,33,0.18)", borderRadius: 10,
    padding: "8px 14px", fontSize: 12.5, cursor: "pointer", fontFamily: "inherit" },
};

const EF_MES_CURTO = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
// Na lista, o estorno aparece como estorno — não como valor negativo solto.
function efValorDoLancamento(l) {
  const v = Number((l || {}).valor) || 0;
  return v < 0 ? "estorno " + efDinheiro(-v) : efDinheiro(v);
}

function efDinheiro(v) {
  const n = Number(v) || 0;
  return (n < 0 ? "− " : "") + "R$ " + Math.abs(n).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// O extrato: blocos em linhas, meses em colunas. Mesma leitura da planilha,
// com cada bloco somando só o que é dele.
function ExtratoEscritorioQuadro({ linhas, ano, aoTrocarAno, fechamentos, lancamentos, clientes, aoReclassificar }) {
  const S = EF_ESTILO;
  // Dois cliques (ou dois toques) num número abrem o que o compõe. O toque
  // duplo é contado aqui, e não pelo dblclick do navegador, que no celular
  // vira zoom.
  const [abrindo, setAbrindo] = useState(null);       // { titulo, alvo, periodo }
  const [verReservas, setVerReservas] = useState(false); // o que compõe as provisões e reservas, no pé
  const [maesFechadas, setMaesFechadas] = useState({});   // conta mãe recolhida (abre aberta)
  const alternarMae = (id) => setMaesFechadas((f) => ({ ...f, [id]: !f[id] }));
  const ultimoToque = useRef({ k: "", t: 0 });
  const podeAbrir = Array.isArray(lancamentos);
  const toque = (k, abrir) => (e) => {
    if (!podeAbrir) return;
    const agora = Date.now();
    if (ultimoToque.current.k === k && agora - ultimoToque.current.t < 450) {
      ultimoToque.current = { k: "", t: 0 };
      try { window.getSelection().removeAllRanges(); } catch (_) { /* nada */ }
      abrir();
    } else ultimoToque.current = { k, t: agora };
  };
  // O quadro rola dentro de uma caixa que termina no pé da janela: a barra
  // de rolagem para o lado fica sempre à vista (não lá embaixo, depois da
  // última linha), e os meses no alto e os nomes das contas à esquerda
  // ficam presos enquanto se rola — como "congelar painéis" no Excel.
  const caixaRef = useRef(null);
  if (typeof useArrastarParaRolar === "function") useArrastarParaRolar(caixaRef);
  const [alturaCaixa, setAlturaCaixa] = useState(0);
  useEffect(() => {
    const medir = () => {
      const g = caixaRef.current;
      if (!g || typeof window === "undefined") return;
      const topo = g.getBoundingClientRect().top;
      const alt = Math.max(280, Math.round(window.innerHeight - Math.max(topo, 0) - 16));
      setAlturaCaixa((a) => (Math.abs(a - alt) > 2 ? alt : a));
    };
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  });
  const anos = [...new Set(linhas.map((l) => l.mes.slice(0, 4)))];
  const doAno = linhas.filter((l) => l.mes.startsWith(ano));
  if (!doAno.length) {
    return <div style={{ ...S.card, textAlign: "center", color: "#6b7280", fontSize: 13 }}>
      Nenhum lançamento em {ano}.
    </div>;
  }
  const blocos = [
    { titulo: "Gestão de obras — dinheiro do cliente", grupos: ["gestao_entradas", "gestao_saidas"], saldo: "saldoGestao", rotulo: "Saldo da gestão",
      totais: { gestao_entradas: "Entradas da gestão", gestao_saidas: "Saídas da gestão" } },
    { titulo: "Escritório", grupos: ["receitas", "despesas"], saldo: "saldoEscritorio", rotulo: "Resultado do escritório",
      totais: { receitas: "Receitas do escritório", despesas: "Custo do escritório" } },
    { titulo: "Empreendimentos", grupos: ["emp_aportes", "emp_entradas", "emp_mutuos", "emp_mutuos_devolucoes", "emp_saidas"], saldo: "saldoEmpreendimento", rotulo: "Saldo de empreendimentos",
      totais: { emp_aportes: "Aportes", emp_entradas: "Vendas", emp_mutuos: "Mútuos recebidos", emp_mutuos_devolucoes: "Mútuos devolvidos", emp_saidas: "Investido" } },
    { titulo: "Sócios", grupos: ["socios", "socios_entradas"], saldo: "retiradas", rotulo: "Retiradas e empréstimos",
      totais: { socios: "Retiradas e empréstimos", socios_entradas: "Devoluções e aportes" } },
    { titulo: "Estornos bancários", grupos: ["ajustes_bancarios"], saldo: "ajustes", rotulo: "Em aberto com o banco" },
    // Provisões e reservas não têm bloco aqui: são saldo guardado, e aparecem
    // no pé, descontadas do disponível, com o que as compõe ao expandir.
  ];
  const soma = (f) => doAno.reduce((s, m) => s + (f(m) || 0), 0);
  const cel = (v) => (!v ? <span style={{ color: "#d1d5db" }}>—</span>
    : <span style={v < 0 ? { color: "#b91c1c" } : undefined}>{efDinheiro(v)}</span>);
  const td = { padding: "7px 12px", textAlign: "right", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" };
  // no celular a coluna dos nomes não pode comer a tela: até 42% da largura,
  // e o nome comprido quebra a linha em vez de empurrar os meses para fora
  const tdNome = { ...td, textAlign: "left", position: "sticky", left: 0, background: "#fff", minWidth: "min(230px, 42vw)",
    maxWidth: "max(230px, 42vw)", whiteSpace: "normal", zIndex: 1,
    boxShadow: "1px 0 0 rgba(38,36,33,0.10)" };
  // título dos meses: preso no alto; o canto (preso nos dois sentidos) por cima de tudo
  const th = { ...td, fontSize: 11, textTransform: "uppercase", letterSpacing: .4, position: "sticky", top: 0, background: "#fff", zIndex: 2,
    boxShadow: "0 1px 0 rgba(38,36,33,0.12)" };
  // número que tem algo dentro: mãozinha e o aviso do que os dois cliques fazem
  const clicavel = (v) => (podeAbrir && Math.abs(Number(v) || 0) >= 0.005
    ? { cursor: "pointer", userSelect: "none", WebkitUserSelect: "none" } : {});
  const abre = (k, titulo, alvo, periodo, v) => (podeAbrir && Math.abs(Number(v) || 0) >= 0.005
    ? toque(k, () => setAbrindo({ titulo, alvo, periodo })) : undefined);

  return (
    <div style={{ display: "grid", gap: 12 }}>
      {abrindo && (
        <ComposicaoDoNumero titulo={abrindo.titulo} periodo={abrindo.periodo}
          composicao={composicaoDoExtrato(lancamentos, abrindo.alvo, abrindo.periodo)} ate={!!abrindo.alvo.ate}
          mostrarConta={!abrindo.alvo.conta} clientes={clientes} aoFechar={() => setAbrindo(null)}
          aoReclassificar={abrindo.alvo.ate ? null : aoReclassificar} />
      )}
      <div style={S.abas}>
        {anos.map((a) => (
          <button key={a} style={S.aba(a === ano)} onClick={() => aoTrocarAno(a)}>{a}</button>
        ))}
      </div>
      {podeAbrir && (
        <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: -4 }}>
          Clique duas vezes num número para ver os lançamentos que o formam.
        </div>
      )}
      <div ref={caixaRef} data-vk-extrato-quadro="1" style={{ ...S.quadro, maxHeight: alturaCaixa || "calc(100vh - 140px)", overscrollBehavior: "contain" }}>
        <style>{`[data-vk-extrato-quadro="1"]::-webkit-scrollbar{width:12px;height:12px}
[data-vk-extrato-quadro="1"]::-webkit-scrollbar-track{background:#f3f4f6}
[data-vk-extrato-quadro="1"]::-webkit-scrollbar-thumb{background:#9ca3af;border-radius:8px;border:3px solid #f3f4f6}
[data-vk-extrato-quadro="1"]::-webkit-scrollbar-thumb:hover{background:#6b7280}
[data-vk-extrato-quadro="1"] tr[data-vk-linha-sel="1"] > td{background:#e8f1fe !important}`}</style>
        {/* um clique marca a linha (como no Excel); clicar noutra passa a marca para ela */}
        <table style={{ borderCollapse: "separate", borderSpacing: 0, width: "100%", fontSize: 12.5 }}
          onClick={(e) => {
            const tr = e.target && e.target.closest ? e.target.closest("tbody tr, tfoot tr") : null;
            if (!tr) return;
            e.currentTarget.querySelectorAll('tr[data-vk-linha-sel="1"]').forEach((x) => { if (x !== tr) x.removeAttribute("data-vk-linha-sel"); });
            tr.setAttribute("data-vk-linha-sel", "1");
          }}>
          <thead>
            <tr style={{ color: "#6b7280" }}>
              <th style={{ ...th, ...tdNome, fontSize: 11, textTransform: "uppercase", letterSpacing: .4, top: 0, zIndex: 3,
                boxShadow: "1px 1px 0 rgba(38,36,33,0.12)" }}></th>
              {doAno.map((m) => (
                <th key={m.mes} style={th}>
                  {EF_MES_CURTO[Number(m.mes.slice(5)) - 1]}
                </th>
              ))}
              <th style={th}>Ano</th>
            </tr>
          </thead>
          <tbody>
            {/* Cada grupo abre pelo TOTAL (a primeira coisa que se lê) e as
                contas que o compõem vêm logo abaixo, menores e mais claras.
                No fim do bloco, o saldo. Bloco de um grupo só abre direto
                pelo saldo — o total do grupo seria o mesmo número. */}
            {blocos.map((b) => {
              const contas = b.grupos.flatMap((g) => PLANO_CONTAS_ESCRITORIO.filter((c) => c.grupo === g));
              // conta mãe: o valor dela é o dela + o das subcontas; as subcontas
              // vêm logo abaixo, recuadas (o que ficou na mãe, "sem subconta")
              const idsDe = (c) => [c.id].concat(c.filhas || []);
              const vDe = (c, m, so) => (so ? (m.contas[c.id] || 0) : idsDe(c).reduce((t, id) => t + (m.contas[id] || 0), 0));
              const usada = (c, so) => doAno.some((m) => vDe(c, m, so) !== 0);
              const usadas = contas.filter((c) => (c.pai && contas.some((x) => x.id === c.pai)) ? usada(c, true) : usada(c, false));
              if (!usadas.length && !doAno.some((m) => m[b.saldo])) return null;
              const grupos = b.grupos.filter((g) => usadas.some((c) => c.grupo === g));
              const umSo = grupos.length <= 1;
              const linhaTitulo = { background: "#f5f7fa", borderTop: "1px solid rgba(38,36,33,0.12)" };
              const tdGrupo = { ...td, fontWeight: 600, fontSize: 13, color: "#262421", paddingTop: 10, paddingBottom: 4 };
              const tdItem = { ...td, fontSize: 11.5, color: "#6b7280", paddingTop: 3, paddingBottom: 3 };
              const tdSaldo = { ...td, fontWeight: 700, fontSize: 13, borderTop: "1px solid rgba(38,36,33,0.14)", background: "#fbfcfd", paddingTop: 9, paddingBottom: 9 };
              const itens = (lista0) => {
                const lista = [];
                for (const c of lista0) {
                  const ehFilha = !!(c.pai && lista0.some((x) => x.id === c.pai));
                  const ehMae = !ehFilha && (c.filhas || []).length > 0;
                  lista.push({ c, ids: ehMae ? idsDe(c) : [c.id], nivel: ehFilha ? 2 : 1, mae: ehMae, rotulo: ehFilha ? (c.nomeProprio || c.nome) : c.nome });
                  // o que foi lançado na própria mãe aparece como uma linha dela
                  const filhasUsadas = ehMae ? lista0.filter((x) => x.pai === c.id) : [];
                  if (ehMae && filhasUsadas.length && usada(c, true)) {
                    const ultima = filhasUsadas[filhasUsadas.length - 1];
                    lista.push({ depoisDe: ultima.id, c, ids: [c.id], nivel: 2, rotulo: "sem subconta", semSub: true });
                  }
                }
                // a linha "sem subconta" vai depois da última filha da mãe
                const ordenada = [];
                for (const it of lista.filter((x) => !x.semSub)) {
                  ordenada.push(it);
                  for (const x of lista.filter((y) => y.semSub && y.depoisDe === it.c.id && it.nivel === 2)) ordenada.push(x);
                }
                const visiveis = ordenada.filter((it) => !(it.nivel === 2 && maesFechadas[it.semSub ? it.c.id : it.c.pai]));
                return visiveis.map((it, k) => {
                  const ult = k === visiveis.length - 1;
                  const fechada = it.mae && !!maesFechadas[it.c.id];
                  const v = (m) => it.ids.reduce((t, id) => t + (m.contas[id] || 0), 0);
                  const alvo = it.ids.length > 1 ? { contas: it.ids } : { conta: it.ids[0] };
                  const chave = it.semSub ? it.c.id + ":so" : it.c.id;
                  const estilo = { ...tdItem, paddingBottom: ult ? 8 : 3, ...(it.nivel === 2 ? { fontSize: 10.5 } : {}) };
                  return (
                    <tr key={chave} data-vk-item-conta={chave}>
                      <td style={{ ...tdNome, ...estilo, textAlign: "left", whiteSpace: "normal", paddingLeft: it.nivel === 2 ? 46 : 30 }}>
                        {it.mae ? (
                          <button type="button" data-vk-recolher-mae={it.c.id} aria-expanded={!fechada}
                            onClick={(e) => { e.stopPropagation(); alternarMae(it.c.id); }}
                            style={{ border: "none", background: "none", padding: "0 4px 0 0", marginLeft: -16, width: 16, cursor: "pointer", color: "#0474f4", fontSize: 11, fontFamily: "inherit" }}
                            title={fechada ? "Mostrar as subcontas" : "Esconder as subcontas"}>{fechada ? "▸" : "▾"}</button>
                        ) : null}
                        {it.nivel === 2 ? <span style={{ color: "#c0c4cc" }}>↳ </span> : null}{it.semSub ? <i>{it.rotulo}</i> : it.rotulo}</td>
                      {doAno.map((m) => <td key={m.mes} style={{ ...estilo, ...clicavel(v(m)) }}
                        data-vk-celula={`conta:${chave}:${m.mes}`} onClick={abre(`conta:${chave}:${m.mes}`, it.c.nome, alvo, m.mes, v(m))}>{cel(v(m))}</td>)}
                      <td style={{ ...estilo, ...clicavel(soma(v)) }}
                        data-vk-celula={`conta:${chave}:${ano}`} onClick={abre(`conta:${chave}:${ano}`, it.c.nome, alvo, ano, soma(v))}>{cel(soma(v))}</td>
                    </tr>
                  );
                });
              };
              const sinalDe = (g) => ((grupoEscritorio(g) || {}).sinal < 0 ? "−" : "+");
              return (
                <Fragment key={b.titulo}>
                  <tr>
                    <td style={{ ...tdNome, ...linhaTitulo, fontWeight: 700, fontSize: 11.5, textTransform: "uppercase", letterSpacing: .5, color: "#374151" }}>{b.titulo}</td>
                    {doAno.map((m) => <td key={m.mes} style={{ ...td, ...linhaTitulo }} />)}
                    <td style={{ ...td, ...linhaTitulo }} />
                  </tr>
                  {umSo ? (
                    <>
                      <tr data-vk-total-grupo={grupos[0] || b.saldo}>
                        <td style={{ ...tdNome, ...tdGrupo, textAlign: "left", whiteSpace: "normal" }}>{b.rotulo}</td>
                        {doAno.map((m) => <td key={m.mes} style={{ ...tdGrupo, ...clicavel(m[b.saldo]) }} data-vk-celula={`saldo:${b.saldo}:${m.mes}`}
                          onClick={abre(`saldo:${b.saldo}:${m.mes}`, b.rotulo, { saldo: b.saldo }, m.mes, m[b.saldo])}>{cel(m[b.saldo] || 0)}</td>)}
                        <td style={{ ...tdGrupo, ...clicavel(soma((m) => m[b.saldo] || 0)) }} data-vk-celula={`saldo:${b.saldo}:${ano}`}
                          onClick={abre(`saldo:${b.saldo}:${ano}`, b.rotulo, { saldo: b.saldo }, ano, soma((m) => m[b.saldo] || 0))}>{cel(soma((m) => m[b.saldo] || 0))}</td>
                      </tr>
                      {itens(usadas)}
                    </>
                  ) : (
                    <>
                      {grupos.map((g) => (
                        <Fragment key={g}>
                          <tr data-vk-total-grupo={g}>
                            <td style={{ ...tdNome, ...tdGrupo, textAlign: "left", whiteSpace: "normal" }}>
                              <span style={{ color: "#9ca3af", fontWeight: 500, marginRight: 6 }}>{sinalDe(g)}</span>{(b.totais || {})[g] || g}
                            </td>
                            {doAno.map((m) => <td key={m.mes} style={{ ...tdGrupo, ...clicavel((m.grupos || {})[g]) }} data-vk-celula={`grupo:${g}:${m.mes}`}
                              onClick={abre(`grupo:${g}:${m.mes}`, (b.totais || {})[g] || g, { grupo: g }, m.mes, (m.grupos || {})[g])}>{cel((m.grupos || {})[g] || 0)}</td>)}
                            <td style={{ ...tdGrupo, ...clicavel(soma((m) => (m.grupos || {})[g] || 0)) }} data-vk-celula={`grupo:${g}:${ano}`}
                              onClick={abre(`grupo:${g}:${ano}`, (b.totais || {})[g] || g, { grupo: g }, ano, soma((m) => (m.grupos || {})[g] || 0))}>{cel(soma((m) => (m.grupos || {})[g] || 0))}</td>
                          </tr>
                          {itens(usadas.filter((c) => c.grupo === g))}
                        </Fragment>
                      ))}
                      <tr data-vk-saldo-bloco={b.saldo}>
                        <td style={{ ...tdNome, ...tdSaldo, textAlign: "left", whiteSpace: "normal" }}>= {b.rotulo}</td>
                        {doAno.map((m) => <td key={m.mes} style={{ ...tdSaldo, ...clicavel(m[b.saldo]) }} data-vk-celula={`saldo:${b.saldo}:${m.mes}`}
                          onClick={abre(`saldo:${b.saldo}:${m.mes}`, b.rotulo, { saldo: b.saldo }, m.mes, m[b.saldo])}>{cel(m[b.saldo] || 0)}</td>)}
                        <td style={{ ...tdSaldo, ...clicavel(soma((m) => m[b.saldo] || 0)) }} data-vk-celula={`saldo:${b.saldo}:${ano}`}
                          onClick={abre(`saldo:${b.saldo}:${ano}`, b.rotulo, { saldo: b.saldo }, ano, soma((m) => m[b.saldo] || 0))}>{cel(soma((m) => m[b.saldo] || 0))}</td>
                      </tr>
                    </>
                  )}
                </Fragment>
              );
            })}
            {(() => {
              // O pé: conta corrente, aplicação, menos o que é de terceiros
              // (provisões e reservas) = o que está disponível de verdade.
              const pe = saldosDoPeDoExtrato(linhas, fechamentos);
              const ult = doAno[doAno.length - 1];
              const de = (m) => pe[m.mes] || { banco: m.saldoExtrato, aplicacao: null, reservas: 0, disponivel: m.saldoExtrato };
              const vazio = <span style={{ color: "#d1d5db" }}>—</span>;
              const temApl = doAno.some((m) => de(m).aplicacao != null);
              const temRes = doAno.some((m) => Math.abs(de(m).reservas) > 0.005);
              const azul = { background: "#f0f7ff", borderTop: "2px solid #0474f4" };
              const menos = (v) => (Math.abs(v) < 0.005 ? vazio : <span style={{ color: "#b45309" }}>− {efDinheiro(v)}</span>);
              const contasRes = PLANO_CONTAS_ESCRITORIO.filter((c) => c.grupo === "reservas"
                && doAno.some((m) => Math.abs(((de(m).reservasPorConta || {})[c.id]) || 0) > 0.005));
              return (
                <>
                  <tr data-vk-linha-banco="1">
                    <td style={{ ...tdNome, fontWeight: 700, ...azul }}>Saldo do extrato <span style={{ fontWeight: 400, color: "#6b7280" }}>(conta corrente)</span></td>
                    {doAno.map((m) => <td key={m.mes} style={{ ...td, fontWeight: 700, ...azul }}>{cel(de(m).banco)}</td>)}
                    <td style={{ ...td, fontWeight: 700, ...azul }}>{cel(de(ult).banco)}</td>
                  </tr>
                  {temApl && (
                    <tr data-vk-linha-aplicacao="1">
                      <td style={{ ...tdNome, color: "#4b5563" }}>+ Aplicação (investimento)</td>
                      {doAno.map((m) => <td key={m.mes} style={td}>{de(m).aplicacao == null ? vazio : cel(de(m).aplicacao)}</td>)}
                      <td style={td}>{de(ult).aplicacao == null ? vazio : cel(de(ult).aplicacao)}</td>
                    </tr>
                  )}
                  {temRes && (
                    <tr data-vk-linha-reservas="1" style={{ cursor: "pointer" }} onClick={() => setVerReservas(!verReservas)}>
                      <td style={{ ...tdNome, color: "#4b5563" }}>
                        <button type="button" data-vk-expandir-reservas="1" aria-expanded={verReservas}
                          onClick={(e) => { e.stopPropagation(); setVerReservas(!verReservas); }}
                          style={{ border: "none", background: "none", padding: "0 6px 0 0", cursor: "pointer", color: "#0474f4", fontSize: 12, fontFamily: "inherit" }}
                          title={verReservas ? "Esconder o que compõe" : "Ver o que compõe"}>{verReservas ? "▾" : "▸"}</button>
                        − Provisões e reservas</td>
                      {doAno.map((m) => <td key={m.mes} style={td}>{menos(de(m).reservas)}</td>)}
                      <td style={td}>{menos(de(ult).reservas)}</td>
                    </tr>
                  )}
                  {temRes && verReservas && contasRes.map((c) => {
                    // dois cliques: os lançamentos que formam o saldo da reserva até o mês
                    const vr = (m) => ((de(m).reservasPorConta || {})[c.id]) || 0;
                    const celRes = (k, periodo, v) => ({ style: { ...td, fontSize: 12.5, color: "#6b7280", ...clicavel(v) }, "data-vk-celula": k,
                      onClick: abre(k, c.nome, { conta: c.id, ate: true }, periodo, v) });
                    return (
                      <tr key={c.id} data-vk-reserva-conta={c.id}>
                        <td style={{ ...tdNome, paddingLeft: 34, color: "#6b7280", fontSize: 12.5 }}>{c.id === "res_investidores" ? "Devolução a investidores (aportes + juros)" : c.nome}</td>
                        {doAno.map((m) => <td key={m.mes} {...celRes(`res:${c.id}:${m.mes}`, m.mes, vr(m))}>{menos(vr(m))}</td>)}
                        <td {...celRes(`res:${c.id}:${ano}`, ano, vr(ult))}>{menos(vr(ult))}</td>
                      </tr>
                    );
                  })}
                  <tr data-vk-linha-disponivel="1">
                    <td style={{ ...tdNome, fontWeight: 700 }}>= Saldo disponível</td>
                    {doAno.map((m) => <td key={m.mes} style={{ ...td, fontWeight: 700 }}>{cel(de(m).disponivel)}</td>)}
                    <td style={{ ...td, fontWeight: 700 }}>{cel(de(ult).disponivel)}</td>
                  </tr>
                </>
              );
            })()}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// A janela com o que compõe um número do quadro. Fecha só pelo Fechar.
function ComposicaoDoNumero({ titulo, periodo, composicao, mostrarConta, clientes, aoFechar, aoReclassificar, ate }) {
  const S = EF_ESTILO;
  // Reclassificar: a linha aberta (id), a conta escolhida e o recado.
  const [reclass, setReclass] = useState(null);   // { id, contaId, trava, erro }
  const [recado, setRecado] = useState("");
  function salvarReclass(l) {
    if (!reclass || !reclass.contaId) { setReclass({ ...reclass, erro: "Escolha a conta." }); return; }
    const r = aoReclassificar(l, reclass.contaId);
    if (r && r.erro) { setReclass({ ...reclass, erro: r.erro }); return; }
    setRecado(`“${l.descricao || "Lançamento"}” foi para ${(contaEscritorio(reclass.contaId) || {}).nome || "a conta escolhida"}.`);
    setReclass(null);
  }
  const { linhas, total } = composicao || { linhas: [], total: 0 };
  const quando = ate
    ? `saldo até ${/^\d{4}-\d{2}$/.test(String(periodo)) ? efMesPorExtenso(periodo) : `dezembro de ${periodo}`}`
    : /^\d{4}-\d{2}$/.test(String(periodo)) ? efMesPorExtenso(periodo) : `ano de ${periodo}`;
  const nomeCli = (id) => ((clientes || []).find((c) => c && c.id === id) || {}).nome || "";
  const unidade = (id) => (UNIDADES_NEGOCIO.find((u) => u.id === id) || {}).nome || "";
  useEffect(() => {
    const esc = (e) => { if (e.key === "Escape") aoFechar(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);
  return (
    <div data-vk-composicao="1" style={{ position: "fixed", inset: 0, background: "rgba(17,24,39,0.45)", zIndex: 1000,
      display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "max(16px, 4vh) 12px", overflowY: "auto" }}>
      <div style={{ background: "#fff", borderRadius: 16, width: "min(860px, 100%)", boxShadow: "0 20px 50px rgba(0,0,0,0.25)",
        display: "flex", flexDirection: "column", maxHeight: "calc(100vh - 32px)" }}>
        <div style={{ padding: "16px 18px 12px", borderBottom: "1px solid rgba(38,36,33,0.10)", display: "flex", gap: 12, alignItems: "flex-start" }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: "#111827" }}>{titulo}</div>
            <div style={{ fontSize: 12.5, color: "#6b7280", marginTop: 2 }}>
              {quando} · {linhas.length === 1 ? "1 lançamento" : `${linhas.length} lançamentos`} ·{" "}
              <b style={{ color: total < 0 ? "#b91c1c" : "#111827" }}>{efDinheiro(total)}</b>
            </div>
          </div>
          <button style={S.btnSec} onClick={aoFechar}>Fechar</button>
        </div>
        <div style={{ overflowY: "auto", padding: "4px 0" }}>
          {recado && <div data-vk-reclassificado="1" style={{ margin: "8px 18px 4px", padding: "8px 12px", borderRadius: 10, background: "#eef5ff", color: "#0474f4", fontSize: 12.5 }}>✓ {recado}</div>}
          {!linhas.length && <div style={{ padding: 18, fontSize: 13, color: "#6b7280" }}>Nenhum lançamento.</div>}
          {linhas.map(({ l, conta, valor }, i) => {
            const quem = [l.fornecedor && l.fornecedor !== "Outros" ? l.fornecedor : "", nomeCli(l.clienteId) || l.cliente || "", l.projeto || ""]
              .filter((x, j, arr) => x && arr.indexOf(x) === j);
            const detalhe = [unidade(l.unidadeId), mostrarConta ? conta.nome : "", ...quem].filter(Boolean).join(" · ");
            const aberta = !!reclass && reclass.id === l.id;
            return (
              <div key={(l.id || "") + ":" + i} data-vk-composicao-linha="1" style={{ display: "flex", gap: 12, alignItems: "flex-start",
                padding: "10px 18px", borderTop: i ? "1px solid #f3f4f6" : "none" }}>
                <div style={{ width: 52, flex: "0 0 52px", fontSize: 12, color: "#6b7280", paddingTop: 1, fontVariantNumeric: "tabular-nums" }}>
                  {l.lancadoEm ? efDiaBR(l.lancadoEm).slice(0, 5) : "—"}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, color: "#111827", overflowWrap: "anywhere" }}>{l.descricao || "(sem descrição)"}</div>
                  {detalhe && <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 2, overflowWrap: "anywhere" }}>{detalhe}</div>}
                  <div style={{ fontSize: 11, marginTop: 3, display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                    <span style={{ color: l.extratoId ? "#15803d" : (l.contaBanco === "nao" ? "#6b7280" : "#92400e") }}>
                      {l.extratoId ? "✓ ligado à linha do banco" : ((l.origem || {}).tipo === "faturaLinha" ? "compra da fatura do cartão"
                        : l.contaBanco === "nao" ? "fora da conta corrente" : "sem linha do banco")}
                    </span>
                    {typeof LinksDeAnexo === "function" && <LinksDeAnexo transacao={l} compacto />}
                  </div>
                  {aberta && (
                    <div data-vk-reclassificar-form="1" style={{ marginTop: 8, padding: "10px 12px", borderRadius: 10, background: "#f9fafb",
                      border: "1px solid rgba(38,36,33,0.1)", display: "grid", gap: 8 }}>
                      {reclass.trava ? (
                        <div style={{ fontSize: 12, color: "#92400e" }}>{reclass.trava}</div>
                      ) : (
                        <>
                          <div style={{ fontSize: 11.5, color: "#4b5563" }}>
                            Hoje em <b>{conta.nome}</b>. Escolha a conta certa — o saldo do banco não muda, só a linha do resultado.
                          </div>
                          <div data-campo="reclassificar">
                            <Selecao style={{ ...S.input, cursor: "pointer" }} value={reclass.contaId || ""} placeholder="Procurar conta…"
                              onChange={(e) => setReclass({ ...reclass, contaId: e.target.value, erro: "" })}>
                              <option value="">Escolha a conta contábil</option>
                              {contasParaReclassificar(l).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                            </Selecao>
                          </div>
                        </>
                      )}
                      {reclass.erro && <div style={{ fontSize: 12, color: "#b91c1c" }}>{reclass.erro}</div>}
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        {!reclass.trava && <button data-vk-reclassificar-salvar="1" style={{ ...S.btn, padding: "6px 14px", fontSize: 12.5 }} onClick={() => salvarReclass(l)}>Salvar</button>}
                        <button style={{ ...S.btnSec, padding: "6px 14px", fontSize: 12.5 }} onClick={() => setReclass(null)}>{reclass.trava ? "Fechar" : "Cancelar"}</button>
                      </div>
                    </div>
                  )}
                </div>
                <div style={{ display: "grid", gap: 6, justifyItems: "end", flex: "none" }}>
                  <div style={{ fontSize: 13, fontWeight: 600, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums",
                    color: valor < 0 ? "#b91c1c" : "#111827" }}>{efDinheiro(valor)}</div>
                  {aoReclassificar && !aberta && (
                    <button data-vk-reclassificar="1" style={{ ...S.btnSec, padding: "4px 10px", fontSize: 11.5 }}
                      onClick={() => { setRecado(""); setReclass({ id: l.id, contaId: "", trava: travaDaReclassificacao(l), erro: "" }); }}>Reclassificar</button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <div style={{ padding: "10px 18px 14px", borderTop: "1px solid rgba(38,36,33,0.10)", display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ flex: 1, fontSize: 13 }}>Total <b style={{ marginLeft: 6 }}>{efDinheiro(total)}</b></div>
          <button style={S.btnSec} onClick={aoFechar}>Fechar</button>
        </div>
      </div>
    </div>
  );
}

// Formulário de um lançamento. As travas são as do validarLancamento: a
// mensagem aparece antes de gravar, não depois.
function CadastroRapidoDeCliente({ form, aoMudar, erro, aoSalvar, aoCancelar }) {
  const S = EF_ESTILO;
  if (!form) return null;
  const mexer = (k, v) => aoMudar({ ...form, [k]: v });
  const noEnter = (e) => { if (e.key === "Enter") { e.preventDefault(); aoSalvar(); } };
  const rot = { fontSize: 11.5, color: "#4b5563", fontWeight: 600, marginBottom: 4 };
  return (
    <div data-vk-cliente-rapido style={{ marginTop: 4, padding: 12, borderRadius: 12, border: "1.5px solid #0474f4", background: "#f7fbff" }}>
      <div style={{ fontSize: 12.5, fontWeight: 700, color: "#0474f4", marginBottom: 8 }}>Cadastrar cliente</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
        <div style={{ flex: "2 1 220px", minWidth: 0 }}>
          <div style={rot}>Nome *</div>
          <input style={S.input} autoFocus value={form.nome || ""} onChange={(e) => mexer("nome", e.target.value)} onKeyDown={noEnter} />
        </div>
        <div style={{ flex: "1 1 170px", minWidth: 0 }}>
          <div style={rot}>CPF / CNPJ</div>
          <input style={S.input} value={form.cpfCnpj || ""} onChange={(e) => mexer("cpfCnpj", e.target.value)} onKeyDown={noEnter} placeholder="opcional" />
        </div>
        <div style={{ flex: "1 1 170px", minWidth: 0 }}>
          <div style={rot}>WhatsApp</div>
          <input style={S.input} value={form.telefone || ""} onChange={(e) => mexer("telefone", e.target.value)} onKeyDown={noEnter} placeholder="(DDD) número" />
        </div>
      </div>
      <div style={{ fontSize: 11, color: "#6b7280", marginTop: 6 }}>Só o nome é obrigatório — o resto do cadastro se completa depois em Clientes.</div>
      {erro && <div style={{ fontSize: 11.5, color: "#dc2626", marginTop: 6 }}>{erro}</div>}
      <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
        <button type="button" style={{ ...S.btn, fontSize: 12, padding: "6px 14px" }} onClick={aoSalvar}>Cadastrar e usar</button>
        <button type="button" style={{ ...S.btnSec, fontSize: 12, padding: "6px 14px" }} onClick={aoCancelar}>Cancelar</button>
      </div>
    </div>
  );
}

function FormLancamentoEscritorio({ inicial, aoSalvar, aoCancelar, fechamentos, clientes, obras, lancamentos, prestadores, aoCriarPrestador, aoCriarCliente, insumos, cartoes, aoCadastrarInsumo, competenciaFixa, titulo, rotuloSalvar, atalhos, nomeEscritorio, motivos, contasBancarias }) {
  const S = EF_ESTILO;
  const [f, setF] = useState(() => ({
    contaId: "", contaFonte: "", obraIdAlvo: "", fornecedorId: "", anexos: [], itens: [],
    unidadeId: "escritorio", valor: "", competencia: "", lancadoEm: "",
    cliente: "", clienteId: "", empreendimentoId: "", projeto: "", fornecedor: "", descricao: "", documento: "", contaBanco: "sim",
    ...(inicial || {}),
    ...(competenciaFixa ? { competencia: competenciaFixa } : {}),
    // o número de parcelas da compra (a primeira do plano diz "de N" — o plano
    // pode começar no meio, ver planoAPartirDa)
    parcelas: (inicial && Array.isArray(inicial.parcelasCartao) && inicial.parcelasCartao.length
      && ((inicial.parcelasCartao[0] || {}).de || inicial.parcelasCartao.length)) || (inicial && inicial.parcelas) || 1,
  }));
  const lancNovo = !(inicial && inicial.id);
  const [tentou, setTentou] = useState(false);
  const [pedindoSenha, setPedindoSenha] = useState("");
  const [outroPagamento, setOutroPagamento] = useState(false);
  const [pagarDaReserva, setPagarDaReserva] = useState(true);
  const [erroAnexo, setErroAnexo] = useState("");
  const [novoPrest, setNovoPrest] = useState(null);   // { nome, categoria }
  const [novoCli, setNovoCli] = useState(null);       // { nome, cpfCnpj, telefone }
  const [erroCli, setErroCli] = useState("");
  const [erroPrest, setErroPrest] = useState("");
  const [lendoComprov, setLendoComprov] = useState(false);
  const [avisosLidos, setAvisosLidos] = useState([]);
  // O que o comprovante disse e o lançamento já dizia diferente. Não corrige
  // nada sozinho: só põe à vista, porque na conciliação do extrato isto
  // costuma ser comprovante colado na linha errada.
  const [divergencia, setDivergencia] = useState(null);
  // O papel que a trava tirou (valor de outra linha) — guardado para o
  // "é deste lançamento, anexar mesmo assim".
  const [papelRecusado, setPapelRecusado] = useState(null);
  const recusadoRef = useRef(null);
  // Várias notas pagas num pagamento só (um boleto, um Pix): cada nota menor
  // que a linha entra como parte, e a soma aparece até bater com o valor.
  const [somaNotas, setSomaNotas] = useState(null);   // { soma, linha, n }
  // as notas lidas neste lançamento (o XML não fica anexado: o valor dele fica aqui)
  const notasLidasRef = useRef([]);
  // "Contabilizar mesmo assim": o papel que a trava tirou entra anexado E
  // conta na soma das notas (a pessoa viu o aviso e decidiu)
  function contabilizarRecusadoMesmoAssim(comoDesconto) {
    const a0 = recusadoRef.current; if (!a0) return;
    const { lidos: itensLidos, ...a } = a0;
    const marcado = { ...a, tipo: "nota", parteDaSoma: true, contabilizadoMesmoAssim: true };
    const lista = anexosDaTransacao(f).concat(a.public_id || a.url ? [marcado] : []);
    if (!(a.public_id || a.url)) notasLidasRef.current = notasLidasRef.current.concat([{ valor: a.valor, cnpj: a.cnpj || "", numero: a.numero || "", parteDaSoma: true, xml: true }]);
    setF((p) => {
      const novo = comAnexos({ ...p }, anexosDaTransacao(p).concat(a.public_id || a.url ? [marcado] : []));
      if (comoDesconto === true) novo.descontoDasNotas = true;
      if (a.numero) { const nums = String(p.documento || "").split(/[,;/]\s*/).map((x) => x.trim()).filter((x) => /\d/.test(x)); if (!nums.includes(String(a.numero))) {
        novo.documento = nums.concat([String(a.numero)]).join(", ");
        // a descrição "fornecedor — notas 1, 2" acompanha a nota que entrou
        if (/ — notas? [\d,\s]+$/.test(String(p.descricao || ""))) novo.descricao = String(p.descricao).replace(/ — notas? [\d,\s]+$/, " — notas " + novo.documento);
      } }
      const comItensDaNota = itensDasNotas(p.itens, itensLidos || [], a.numero);
      if (comItensDaNota) novo.itens = comItensDaNota;
      return novo;
    });
    // as notas que entraram sozinhas passam a contar na soma junto com esta
    const partes = lista.filter((x) => x && Number(x.valor) > 0 && (x.parteDaSoma || x.tipo === "nota")).concat(notasLidasRef.current.filter((n) => n.xml && n.parteDaSoma));
    const linha = efValorDoCampo(f.valor);
    setSomaNotas({ soma: Math.round(partes.reduce((t, x) => t + Number(x.valor), 0) * 100) / 100, linha, n: partes.length, mesmoAssim: true });
    recusadoRef.current = null;
    setPapelRecusado(null);
  }
  // A nota inteira, paga em parcelas (boleto 2x): a linha do banco é uma
  // parcela dela. A nota entra anexada, com os itens inteiros, e o
  // lançamento passa a parcelado — a parcela é a nota dividida, e o que a
  // linha passou disso é juros.
  function notaPagaEmParcelas() {
    const a0 = recusadoRef.current; if (!a0) return;
    const { lidos: itensLidos, ...a } = a0;
    const linha = efValorDoCampo(f.valor);
    const total = efCentavos(Number(a.valor) || 0);
    if (!(linha > 0) || !(total > linha)) return;
    const n = Math.max(2, Math.min(48, Math.round(total / linha)));
    const marcado = { ...a, tipo: "nota", notaParcelada: true, parcelas: n };
    const emitente = (papelRecusado && papelRecusado.favorecido) || "";
    setF((p) => {
      const novo = comAnexos({ ...p }, anexosDaTransacao(p).concat(a.public_id || a.url ? [marcado] : []));
      const comItens = itensDasNotas(p.itens, itensLidos || [], a.numero);
      return { ...novo, formaPagamento: "parcelado", contaBanco: "sim", cartaoId: "",
        parcelas: String(n), parcelaAtual: p.parcelaAtual || 1, totalDaNota: total,
        documento: a.numero ? String(a.numero) : p.documento,
        descricao: String(p.descricao || "").trim() && !/^D[ÉE]B|^PIX|^TED|^PAG/i.test(String(p.descricao || "").trim()) ? p.descricao
          : [emitente, a.numero ? "nota " + a.numero : ""].filter(Boolean).join(" — ") || p.descricao,
        ...(comItens ? { itens: comItens } : {}) };
    });
    recusadoRef.current = null;
    setPapelRecusado(null);
    setSomaNotas(null);
  }
  // "Não tem mais nota": o que falta para a linha fica sem papel. Na obra
  // vira um item "Sem nota" (a pessoa escolhe a etapa); no escritório, fica
  // dito na descrição.
  function naoTemMaisNota() {
    if (!somaNotas) return;
    const falta = efCentavos(somaNotas.linha - somaNotas.soma);
    if (!(falta >= 0.01)) return;
    setF((p) => {
      if (naObra) {
        const item = { id: "semnota" + Date.now(), descricao: "Sem nota — diferença do pagamento", insumoCodigo: "", quantidade: 1,
          unidade: "Unidades", unitario: falta, bruto: falta, etapa: "", contaId: p.contaId || "" };
        return { ...p, itens: (p.itens || []).filter((x) => !itemDoCustoEmBranco(x)).concat([item]) };
      }
      const desc = String(p.descricao || "").replace(/\s*·\s*R\$\s*[\d.,]+ sem nota\s*$/i, "");
      return { ...p, descricao: `${desc} · ${efDinheiroPuro(falta)} sem nota` };
    });
    setSomaNotas((x) => (x ? { ...x, semMais: true } : x));
  }
  function anexarRecusadoMesmoAssim() {
    const a = recusadoRef.current;
    if (a) { const { lidos: _l, ...semItens } = a; if (semItens.public_id || semItens.url) setF((p) => comAnexos({ ...p }, anexosDaTransacao(p).concat([{ ...semItens, conferidoForaDoValor: true }]))); }
    recusadoRef.current = null;
    setPapelRecusado(null);
  }
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  // A mesma IA da Entrada: lê foto, print e PDF de qualquer papel.
  const iaDisponivel = typeof useIaDisponivel === "function" ? useIaDisponivel() : false;

  // ── O papel anexado vira o lançamento ──
  // Qualquer arquivo: foto, print e PDF vão para a IA (e o PDF que ela não
  // ler, para o leitor do VICKE); o XML da nota é lido aqui, exato. Do papel
  // saem fornecedor (pelo CNPJ, depois pelo nome), número da nota,
  // descrição e os itens — casados com o catálogo de insumos pelo mesmo
  // caminho da Entrada. Só preenche o que está VAZIO: valor e data são do
  // banco, e o que divergir vira aviso, não correção.
  const [lida, setLida] = useState(null);        // { origem, papel, itens, casados }
  // o arquivo que está sendo lido: com vários de uma vez, cada leitura marca
  // o anexo DELE (pelo nome), e não o último da lista
  const arquivoLendoRef = useRef("");
  const indiceDoAnexoLido = (lista) => {
    const nome = arquivoLendoRef.current;
    let ultimo = -1;
    for (let x = (lista || []).length - 1; x >= 0; x--) {
      const a = lista[x];
      if (!a || a.tipo) continue;
      if (ultimo < 0) ultimo = x;
      if (nome && a.nome === nome) return x;
    }
    return ultimo;
  };
  const [progresso, setProgresso] = useState(null);
  async function lerPapel(arquivo) {
    arquivoLendoRef.current = (arquivo && arquivo.name) || "";
    setLendoComprov(true); setErroAnexo(""); setDivergencia(null); setAvisosLidos([]); setProgresso(null);
    setPapelRecusado(null); recusadoRef.current = null; setSomaNotas(null);
    try {
      const r = typeof lerPapelDoLancamento === "function"
        ? await lerPapelDoLancamento(arquivo, { iaDisponivel, aoProgresso: (pr) => setProgresso(pr) })
        : { ficha: null, erro: "Leitor indisponível." };
      if (!r.ficha) { setErroAnexo((r.erro || "Não reconheci o papel.") + " O arquivo fica anexado do mesmo jeito."); return; }
      aplicarFicha(r.ficha, r.origem);
      if (r.aviso) setAvisosLidos((x) => [r.aviso].concat(x));
    } catch (e) {
      setErroAnexo((e && e.message) || "Não consegui ler o papel — ele fica anexado do mesmo jeito.");
    } finally {
      setLendoComprov(false); setProgresso(null);
    }
  }
  function aplicarFicha(ficha, origem) {
    const pa = (ficha && ficha.papel) || {};
    const digitos = (x) => String(x || "").replace(/\D/g, "");
    // O valor do PAPEL (total da nota, valor pago) — nunca a soma dos itens,
    // que não tem o desconto do rodapé e sairia sempre "diferente do banco".
    const valorLido = Math.round((Number(pa.valor) || 0) * 100) / 100;
    const emitente = pa.fantasia || pa.lidoComo || "";
    const pelaCnpj = digitos(pa.cnpj).length >= 11
      ? (prestadores || []).find((x) => x && digitos(x.cnpjCpf) === digitos(pa.cnpj)) : null;
    // O fornecedor pela regra única (CNPJ, depois o nome por partes — a mesma
    // da Entrada da obra): fornecedorDoPapel, em cotacoes-obra.jsx.
    const doCadastro = pelaCnpj || (typeof fornecedorDoPapel === "function" ? fornecedorDoPapel(prestadores || [], pa) : null);
    // Itens de nota, pedido ou cupom — casados com o catálogo.
    const comItens = (ficha.itens || []).filter((x) => x && String(x.descricao || "").trim());
    // Numa receita o papel é o comprovante do que entrou: sem itens, sem
    // pergunta de obra para material.
    const entrada = f.contaFonte !== "obra" && contaEhEntradaEscritorio(f.contaId);
    const textoDosItens = comItens.map((x) => x.descricao).join(" ");
    const rotulo = rotuloDoPapelLido(pa, entrada, textoDosItens);
    const ehDeItens = !entrada && rotulo !== "Cheque" && comItens.length && ["nota", "pedido", "lista"].indexOf(pa.tipo) >= 0;
    const uLista = efUnidadesDoItem(insumos);
    const lidos = ehDeItens && typeof itensDaEntrada === "function"
      ? itensDaEntrada({ itens: comItens }, "orcamento", insumos || []).map((x0) => {
          const ins = x0.insumoCodigo ? (insumos || []).find((m) => m && (m.codigo === x0.insumoCodigo || m.id === x0.insumoCodigo)) : null;
          // a conversão já respondida antes (pela unidade da loja) vale primeiro;
          // depois, a unidade tem que ser uma do catálogo
          const conv = ins ? efConversaoAprendida(x0, ins) : null;
          const x1 = conv ? { ...x0, ...conv } : x0;
          const unNota = String(x1.unidade || "").trim(), un = efUnidadeDaLista(unNota, uLista);
          const x = { ...x1, unidade: un, ...(unNota && un !== unNota ? { unidadeDaNota: unNota } : {}) };
          return { ...x, textoLido: x.descricao,
            etapa: x.etapa || (typeof etapaFixaDoInsumo === "function" ? etapaFixaDoInsumo(ins) : (ins && ins.etapaPadrao)) || "",
            contaId: (ins && ins.contaPadrao) || x.contaId || "material",
            grupoMaterial: x.grupoMaterial || (ins && ins.grupo) || "" };
        })
      : [];
    const tipoPapel = (entrada || rotulo === "Cheque" || pa.tipo === "comprovante") ? "comprovante" : (pa.ehNota || pa.tipo === "nfse" || pa.tipo === "nota") ? "nota"
      : (typeof tipoDoAnexoDaEntrada === "function" ? tipoDoAnexoDaEntrada(pa) : "pedido");
    // Papel de OUTRA linha: o valor dele não é o desta (o comprovante do Pix de
    // R$ 160 anexado na linha do boleto de R$ 710). A trava abaixo tira o
    // papel — antes a descrição, o fornecedor e o número saíam do papel
    // errado, e ele ficava anexado no lançamento.
    const valorDaLinha = efValorDoCampo(f.valor);
    // (diferença pequena — juros do boleto, desconto da nota — é o mesmo
    // pagamento: aí preenche, e o aviso de divergência continua aparecendo)
    let deOutraLinha = valorLido > 0 && valorDaLinha > 0
      && Math.abs(valorLido - valorDaLinha) > Math.max(1, valorDaLinha * 0.05);
    // SOMA DE NOTAS: a nota é menor que a linha e, somada às notas já
    // anexadas (do mesmo fornecedor), não passa dela → é uma das notas que
    // este pagamento quita. Fica anexada como parte, e a soma aparece.
    const anexosAgora = anexosDaTransacao(f);
    const doAnexo = anexosAgora.filter((a) => a && a.tipo && Number(a.valor) > 0 && (a.parteDaSoma || a.tipo === "nota"));
    const chaveNota = (a) => (a.numero ? "n" + a.numero : "v" + a.valor + "|" + digitos(a.cnpj));
    const vistas = new Set(doAnexo.map(chaveNota));
    // a mesma nota lida de novo não conta duas vezes
    const partesAntes = doAnexo.concat(notasLidasRef.current.filter((a) => !vistas.has(chaveNota(a)))).filter((a) => chaveNota(a) !== chaveNota({ numero: pa.numeroNota || "", valor: valorLido, cnpj: pa.cnpj }));
    const somaAntes = Math.round(partesAntes.reduce((t, a) => t + Number(a.valor), 0) * 100) / 100;
    const cnpjDe = (a) => digitos(a && a.cnpj);
    const mesmoFornecedor = !partesAntes.length || !digitos(pa.cnpj) || partesAntes.every((a) => !cnpjDe(a) || cnpjDe(a) === digitos(pa.cnpj));
    const tolSoma = Math.max(1, valorDaLinha * 0.01);
    // (o CNPJ lido de uma nota às vezes é o do comprador: fornecedor diferente
    // não barra a soma, só vira aviso — quem decide é a soma bater com a linha)
    // papel de COMPRA: nota fiscal, pedido, cupom, "venda sem valor fiscal" —
    // todos dizem o que foi comprado e somam no pagamento. O comprovante do
    // Pix ou do boleto não (ele é o próprio pagamento).
    const ehNotaLida = tipoPapel !== "comprovante" && (tipoPapel === "nota" || tipoPapel === "pedido" || pa.tipo === "pedido" || pa.tipo === "lista"
      || /nota|pedido|cupom|venda|or[cç]amento/i.test(rotulo || "") || !!pa.ehNota);
    const parteDaSoma = deOutraLinha && valorLido < valorDaLinha && ehNotaLida
      && somaAntes + valorLido <= valorDaLinha + tolSoma;
    const motivoRecusa = !deOutraLinha ? "" : !ehNotaLida ? "papel" : valorLido >= valorDaLinha ? "maior" : "estoura";
    if (valorLido > 0 && tipoPapel === "nota" && !deOutraLinha) notasLidasRef.current = notasLidasRef.current.concat([{ valor: valorLido, cnpj: pa.cnpj || "", numero: pa.numeroNota || "", xml: origem === "xml" }]);
    if (parteDaSoma) {
      deOutraLinha = false;
      notasLidasRef.current = notasLidasRef.current.concat([{ valor: valorLido, cnpj: pa.cnpj || "", numero: pa.numeroNota || "", parteDaSoma: true, xml: origem === "xml" }]);
      const soma = Math.round((somaAntes + valorLido) * 100) / 100, n = partesAntes.length + 1;
      setF((p) => {
        const novo = { ...p }, lista = anexosDaTransacao(p);
        let k = -1;
        k = indiceDoAnexoLido(lista);
        // as notas anteriores, que entraram sozinhas, passam a ser parte da soma também
        const marcada = lista.map((a, x) => (x === k ? { ...a, tipo: "nota", valor: valorLido, cnpj: pa.cnpj || "", numero: pa.numeroNota || "", parteDaSoma: true }
          : a && a.tipo === "nota" && Number(a.valor) > 0 ? { ...a, parteDaSoma: true } : a));
        // fornecedor e descrição do primeiro papel; o documento junta os números das notas
        const semFornecedor = !p.fornecedorId && (!String(p.fornecedor || "").trim() || p.fornecedor === EF_FORNECEDOR_OUTROS);
        if (semFornecedor && doCadastro) { novo.fornecedorId = doCadastro.id; novo.fornecedor = doCadastro.nome || ""; }
        if (pa.numeroNota) { const nums = String(p.documento || "").split(/[,;/]\s*/).map((x) => x.trim()).filter((x) => /\d/.test(x)); if (!nums.includes(String(pa.numeroNota))) novo.documento = nums.concat([String(pa.numeroNota)]).join(", "); }
        if (!String(p.descricao || "").trim() || p.descricao === p.historicoBanco || / — notas [\d, ]+$/.test(p.descricao || "")) novo.descricao = [emitente, "notas " + (novo.documento || p.documento || pa.numeroNota || "")].filter(Boolean).join(" — ");
        const comItensDaNota = itensDasNotas(p.itens, lidos, pa.numeroNota);
        if (comItensDaNota) novo.itens = comItensDaNota;
        return comAnexos(novo, marcada);
      });
      setLida((x) => ({ origem: origem || "", papel: pa, rotulo, itens: ((x && x.lidos) || []).length + lidos.length, casados: ((x && x.lidos) || []).concat(lidos).filter((y) => y.insumoCodigo).length,
        lidos: ((x && x.lidos) || []).concat(lidos), cadastro: entrada ? null : (doCadastro || null) }));
      setDivergencia(null); setPapelRecusado(null);
      setSomaNotas({ soma, linha: valorDaLinha, n, outroFornecedor: !mesmoFornecedor });
      return;
    }
    // JÁ PARCELADO: a nota inteira cabe nas N parcelas desta linha (a linha
    // é uma parcela, com ou sem juros de atraso) → entra como a nota do
    // parcelamento, com os itens inteiros. Não é "papel de outra linha".
    const nParc = Math.max(1, Math.floor(Number(f.parcelas) || 0));
    const parcelaDaNota = nParc >= 2 ? efCentavos(valorLido / nParc) : 0;
    const ehNotaParcelada = deOutraLinha && ehNotaLida && f.formaPagamento === "parcelado" && !!f.extratoId && nParc >= 2 && valorLido > valorDaLinha
      && (Math.abs(valorDaLinha - parcelaDaNota) <= 0.01 * nParc || !!jurosDaLinha(valorDaLinha, parcelaDaNota));
    if (ehNotaParcelada) {
      setF((p) => {
        const lista = anexosDaTransacao(p);
        let k = -1;
        k = indiceDoAnexoLido(lista);
        const marcada = lista.map((a, x) => (x === k ? { ...a, tipo: "nota", valor: valorLido, cnpj: pa.cnpj || "", numero: pa.numeroNota || "", notaParcelada: true, parcelas: nParc } : a));
        const novo = { ...p, totalDaNota: efCentavos(valorLido) };
        const semFornecedor = !p.fornecedorId && (!String(p.fornecedor || "").trim() || p.fornecedor === EF_FORNECEDOR_OUTROS);
        if (semFornecedor && doCadastro) { novo.fornecedorId = doCadastro.id; novo.fornecedor = doCadastro.nome || ""; }
        if (pa.numeroNota) novo.documento = String(pa.numeroNota);
        if (!String(p.descricao || "").trim() || p.descricao === p.historicoBanco) novo.descricao = [emitente, pa.numeroNota ? "nota " + pa.numeroNota : ""].filter(Boolean).join(" — ") || p.descricao;
        const comItensDaNota = itensDasNotas(p.itens, lidos, pa.numeroNota);
        if (comItensDaNota) novo.itens = comItensDaNota;
        return comAnexos(novo, marcada);
      });
      setLida({ origem: origem || "", papel: pa, rotulo, itens: lidos.length, casados: lidos.filter((y) => y.insumoCodigo).length, lidos, cadastro: entrada ? null : (doCadastro || null) });
      setDivergencia(null); setPapelRecusado(null); setSomaNotas(null);
      return;
    }
    // TRAVA: papel de outra linha não fica anexado. Sai da lista, nada é
    // preenchido, e o aviso diz o que o papel é. Só volta se a pessoa disser
    // que é deste lançamento mesmo (nota paga em parcelas, um boleto que paga
    // várias notas) — aí fica, mas ainda sem preencher nada.
    if (deOutraLinha) {
      const quando0 = pa.pagoEm || pa.emitido || "";
      // (o XML não vira anexo: guarda só o que foi lido, para o "contabilizar mesmo assim")
      const lido0 = { tipo: tipoPapel, valor: valorLido, cnpj: pa.cnpj || "", numero: pa.numeroNota || pa.numeroPedido || "", lidos };
      recusadoRef.current = lido0;
      setF((p) => {
        const lista0 = anexosDaTransacao(p);
        let k0 = -1;
        k0 = indiceDoAnexoLido(lista0);
        if (k0 < 0) return p;
        recusadoRef.current = { ...lista0[k0], ...lido0 };
        return comAnexos({ ...p }, lista0.filter((_, x) => x !== k0));
      });
      setLida(null);
      setDivergencia(null);
      setPapelRecusado({ valor: valorLido, valorDaLinha, favorecido: emitente || "", data: quando0, rotulo, motivo: motivoRecusa, somaAntes });
      return;
    }
    setF((p) => {
      const novo = { ...p };
      if (valorLido > 0 && !(efValorDoCampo(p.valor) > 0)) novo.valor = valorLido.toFixed(2).replace(".", ",");
      if (pa.pagoEm && !p.lancadoEm) novo.lancadoEm = pa.pagoEm;
      // numa receita, a data do papel (a do cheque) não é o mês do recebimento
      const dataDoPapel = pa.pagoEm || (entrada ? "" : pa.emitido);
      if (dataDoPapel && !p.competencia) novo.competencia = dataDoPapel.slice(0, 7);
      // receita: quem presta o serviço é o escritório — o nome do banco ou
      // de quem assinou o cheque não vira fornecedor
      const semFornecedor = !entrada && !p.fornecedorId && (!String(p.fornecedor || "").trim() || p.fornecedor === EF_FORNECEDOR_OUTROS);
      // Fornecedor só do cadastro, com o nome de lá. O nome como veio no papel
      // não entra no campo: fica o aviso para escolher na lista ou cadastrar.
      if (semFornecedor && doCadastro) { novo.fornecedorId = doCadastro.id; novo.fornecedor = doCadastro.nome || ""; }
      const nota = pa.numeroNota || pa.numeroPedido || "";
      if (nota && !/\d/.test(String(p.documento || ""))) novo.documento = String(nota);
      if (!String(p.descricao || "").trim() || p.descricao === p.historicoBanco) {
        const resumo = [emitente, pa.numeroNota ? "NF " + pa.numeroNota : "",
          lidos.length ? (lidos.length === 1 ? lidos[0].descricao : lidos.length + " itens")
            : (pa.descricao || (comItens.length === 1 ? comItens[0].descricao : ""))].filter(Boolean).join(" · ");
        if (resumo) novo.descricao = resumo.slice(0, 160);
      }
      // a linha em branco (aberta no "+ item" e não preenchida) não segura
      // os itens do papel: só o que a pessoa já escreveu é que fica
      if (lidos.length && (p.itens || []).every(itemDoCustoEmBranco)) novo.itens = pa.numeroNota ? lidos.map((x) => ({ ...x, notaNumero: String(pa.numeroNota) })) : lidos;
      novo.notaLida = { tipo: pa.tipo || "", numero: pa.numeroNota || pa.numeroPedido || "", chave: pa.chave || "",
        emitido: pa.emitido || "", emitente: pa.lidoComo || "", cnpj: pa.cnpj || "", valor: valorLido,
        desconto: Number(pa.desconto) || 0, origem: origem || "" };
      // O último papel anexado, ainda sem nome, é este.
      const lista = anexosDaTransacao(p);
      let k = -1;
      k = indiceDoAnexoLido(lista);
      if (k >= 0) return comAnexos(novo, lista.map((a, x) => (x === k ? { ...a, tipo: tipoPapel, ...(valorLido > 0 ? { valor: valorLido, cnpj: pa.cnpj || "", numero: pa.numeroNota || pa.numeroPedido || "" } : {}) } : a)));
      return novo;
    });
    setLida({ origem: origem || "", papel: pa, rotulo, itens: lidos.length, casados: lidos.filter((x) => x.insumoCodigo).length, lidos,
      cadastro: entrada ? null : (doCadastro || null) });
    setAvisosLidos((ficha.avisos || []).filter((x) => !/Como foi pago|^Este arquivo tem|Confira os itens/.test(x)));
    const valorForm = efValorDoCampo(f.valor);
    const quando = pa.pagoEm || "";
    const difValor = valorLido > 0 && valorForm > 0 && Math.abs(valorLido - valorForm) >= 0.01;
    const difData = !!(quando && f.lancadoEm && quando !== f.lancadoEm);
    setDivergencia(difValor || difData
      ? { valor: difValor ? valorLido : 0, data: difData ? quando : "", favorecido: emitente || "" }
      : null);
  }
  // Conta do plano da OBRA: o lançamento não nasce aqui, nasce lá — e chega
  // ao extrato do escritório pela ponte, já traduzido.
  const naObra = f.contaFonte === "obra";
  // Crédito do banco numa conta de custo da obra (PIX estornado, loja que
  // devolveu): é estorno — abate o custo, não soma.
  const estornoNaObra = naObra && Number(f.sinalDoBanco) > 0;
  const opcoesConta = contasDoLancamento(f.unidadeId, {});
  const escolherConta = (valor) => {
    const esc = contaEscolhida(valor);
    const c = esc.fonte === "escritorio" ? contaEscritorio(esc.id) : null;
    const us = c && (c.unidades || []).length ? c.unidades : [];
    setF((p) => ({ ...p, contaId: esc.id, contaFonte: esc.fonte,
      unidadeId: us.length && !us.includes(p.unidadeId) ? us[0] : p.unidadeId,
      obraIdAlvo: esc.fonte === "obra" ? p.obraIdAlvo : "" }));
  };
  // Fornecedor → conta: { contaId, fonte, origem, aplicada } — aplicada
  // quando a conta estava em branco; senão fica como sugestão de um clique.
  const [contaDoFornecedor, setContaDoFornecedor] = useState(null);
  const nomeDaContaSugerida = (sug) => {
    if (!sug) return "";
    if (sug.fonte === "obra") return ((typeof PLANO_CONTAS !== "undefined" ? PLANO_CONTAS : []).find((c) => c && c.id === sug.contaId) || {}).nome || sug.contaId;
    return (contaEscritorio(sug.contaId) || {}).nome || sug.contaId;
  };
  const ligarContaAoFornecedor = (prestadorId) => {
    const sug = efContaDoFornecedor(prestadorId, { obras, lancamentos, prestadores });
    if (!sug) { setContaDoFornecedor(null); return; }
    const valor = valorDaConta(sug.contaId, sug.fonte);
    const existe = (opcoesConta.obra || []).concat(opcoesConta.escritorio || []).some((o) => o && o.valor === valor);
    if (!existe) { setContaDoFornecedor(null); return; }
    if (f.contaId && valorDaConta(f.contaId, f.contaFonte || "escritorio") === valor) { setContaDoFornecedor(null); return; }
    if (!f.contaId) { escolherConta(valor); setContaDoFornecedor({ ...sug, aplicada: true }); return; }
    setContaDoFornecedor({ ...sug, aplicada: false });
  };
  const obrasDoCliente = obrasDoLancamento({ obras: obras || [] }, f.clienteId);
  // Cliente com uma obra só não é uma escolha: é a resposta. Perguntar
  // seria pedir que ele confirmasse o óbvio em todo lançamento.
  useEffect(() => {
    if (f.contaFonte !== "obra") return;
    if (f.obraIdAlvo) return;
    if (obrasDoCliente.length !== 1) return;
    const unica = obrasDoCliente[0];
    setF((p) => ({ ...p, obraIdAlvo: unica.id, projeto: unica.nome || p.projeto }));
  }, [f.contaFonte, f.obraIdAlvo, f.clienteId, obrasDoCliente.length]);
  // Gestão de obras: a obra é obrigatória e vem do cadastro. Cliente com
  // uma obra só já a tem escolhida; lançamento copiado do mês passado traz
  // o nome dela, e o nome acha a obra.
  useEffect(() => {
    if (f.unidadeId !== "gestao_obras" || f.obraId || f.contaFonte === "obra" || f.obraEncerrada) return;
    const lista = obrasDaGestao(obras, clientes, f.clienteId);
    const pelo = f.projeto ? lista.find((o) => efSemAcento(String(o.nome || "")).trim().toLowerCase() === efSemAcento(String(f.projeto)).trim().toLowerCase()) : null;
    const unica = !pelo && f.clienteId && lista.length === 1 ? lista[0] : null;
    const o = pelo || unica;
    if (o) setF((p) => ({ ...p, obraId: o.id, projeto: o.nome || p.projeto }));
  }, [f.unidadeId, f.obraId, f.clienteId, f.projeto, f.contaFonte]);
  // Receita (e toda conta de entrada) não tem fornecedor: o campo some e o
  // lançamento grava sem ele.
  const entradaSemFornecedor = !naObra && contaDeEntradaNoEscritorio(f.contaId);
  const obraAlvo = obrasDoCliente.find((o) => o && o.id === f.obraIdAlvo) || null;
  const clienteAlvo = (clientes || []).find((c) => c && c.id === f.clienteId) || null;
  const destinoDoCusto = naObra ? destinoVisivelDoCusto(f.contaId, obraAlvo, clienteAlvo, {}) : null;
  // Nota com itens é material de obra quase sempre: a tela pergunta de qual
  // obra — primeiro as que o histórico do banco ou o papel citam.
  function escolherObra(o) {
    if (!o) return;
    const cli = (clientes || []).find((c) => c && c.id === o.clienteId) || null;
    const emp = !!(cli && ehEmpreendimento(cli));
    const unidade = emp ? "empreendimento" : "gestao_obras";
    const ops = contasDoLancamento(unidade, {});
    const mat = ops.obra.find((c) => c.id === "material") || ops.obra[0] || null;
    setF((p) => ({ ...p, unidadeId: unidade, contaFonte: mat ? "obra" : p.contaFonte, contaId: mat ? mat.id : p.contaId,
      clienteId: cli ? cli.id : p.clienteId, cliente: cli ? cli.nome : p.cliente,
      empreendimentoId: emp ? cli.id : "", obraIdAlvo: o.id, projeto: o.nome || p.projeto }));
  }
  const textoParaObra = [f.historicoBanco, f.descricao, lida && lida.papel && lida.papel.descricao].filter(Boolean).join(" ");
  const entradaNoForm = !naObra && contaEhEntradaEscritorio(f.contaId);
  const obraJaEscolhida = f.obraId ? (obras || []).find((o) => o && o.id === f.obraId) || null : null;
  const obrasCitadas = (() => {
    if (naObra || entradaNoForm || !(f.itens || []).length) return [];
    const citadas = typeof obrasCitadasNoTexto === "function" ? obrasCitadasNoTexto(textoParaObra, obras || []) : [];
    // a obra já escolhida no lançamento vem primeiro: é ela, quase sempre
    const lista = obraJaEscolhida ? [obraJaEscolhida].concat(citadas.filter((o) => o && o.id !== obraJaEscolhida.id)) : citadas;
    return lista.slice(0, 4);
  })();
  function aceitarSugestoes() {
    const lista = f.itens || [];
    lista.forEach((it, i) => { if (!it.insumoCodigo && it.sugestao && it.sugestao.codigo) porInsumo(i, it.sugestao.codigo); });
  }

  // ── Os itens do custo ──
  const itensDoCusto = f.itens || [];
  // sem item: pagamento único — o valor inteiro numa etapa
  const custoUnico = naObra && !itensDoCusto.some((i) => i && efBrutoDoItem(i) > 0);
  const nomeContaObra = ((typeof PLANO_CONTAS !== "undefined" ? PLANO_CONTAS : []).find((c) => c && c.id === f.contaId) || {}).nome || "";
  // conta de mão de obra: etapa e grupo "Prestadores de serviços" já vêm
  const padraoConta = naObra ? padraoDaContaDaObra(f.contaId) : { etapa: "", grupoMaterial: "" };
  const etapaUnicaEfetiva = f.etapaUnica != null ? f.etapaUnica : padraoConta.etapa;
  // Parcelado na obra (a linha do banco é UMA parcela da nota): os itens
  // entram inteiros — a régua deles é a nota (ou a parcela × o número de
  // parcelas), não o que saiu hoje do banco.
  const parceladoNaObra = naObra && f.formaPagamento === "parcelado" && !!f.extratoId;
  const totalDaNotaParcelada = Number(f.totalDaNota) > 0 ? efCentavos(Number(f.totalDaNota)) : 0;
  const valorDosItens = parceladoNaObra
    ? (totalDaNotaParcelada || efCentavos(efValorDoCampo(f.valor) * Math.max(1, Math.floor(Number(f.parcelas) || 1))))
    : efValorDoCampo(f.valor);
  const itensEfetivos = naObra
    ? itensDoCustoOuUnico(itensDoCusto, valorDosItens, etapaUnicaEfetiva, f.contaId, f.descricao || nomeContaObra,
      etapaUnicaEfetiva && etapaUnicaEfetiva === padraoConta.etapa ? padraoConta.grupoMaterial : "")
    : itensDoCusto;
  const resumoCusto = naObra ? custoDoLancamento(valorDosItens, itensDoCusto) : null;
  const unidadesLista = efUnidadesDoItem(insumos);
  const itensSemUnidade = naObra && unidadesLista.length
    ? itensDoCusto.filter((i) => i && efBrutoDoItem(i) > 0 && !efUnidadeDaLista(i.unidade, unidadesLista)).length : 0;
  const etapasDaObra = typeof ETAPAS_OBRA !== "undefined" ? ETAPAS_OBRA : [];
  const opcoesInsumo = (insumos || [])
    .filter((i) => i && i.ativo !== false)
    .map((i) => ({ valor: i.codigo || i.id, rotulo: i.nome, grupo: i.grupo || "",
      extra: (i.aliases || []).join(" ") }));
  const mexerItem = (i, muda) => setF((p) => ({ ...p,
    itens: (p.itens || []).map((x, j) => (j === i ? { ...x, ...muda } : x)) }));
  // Mexeu na quantidade ou no preço: o total do item é refeito. O total que
  // veio do papel só vale enquanto ninguém mexe — senão o campo mostrava um
  // preço novo com o total antigo.
  const mexerQtdOuPreco = (i, muda) => setF((p) => ({ ...p,
    itens: (p.itens || []).map((x, j) => {
      if (j !== i) return x;
      const n = { ...x, ...muda };
      const q = efValorDoCampo(n.quantidade), u = efValorDoCampo(n.unitario);
      return { ...n, bruto: q > 0 && u > 0 ? Math.round(q * u * 100) / 100 : "" };
    }) }));
  const tirarItem = (i) => setF((p) => ({ ...p, itens: (p.itens || []).filter((x, j) => j !== i) }));
  // A resposta dada aqui ("1 m3 = 1 Mts") vai para o catálogo ao gravar.
  const lembrarConversao = (i, unidadeDaLoja, fator) => setF((p) => {
    const it = (p.itens || [])[i] || {};
    if (!it.insumoCodigo || !(Number(fator) > 0) || !String(unidadeDaLoja || "").trim()) return p;
    return { ...p, aprenderConv: (p.aprenderConv || [])
      .filter((x) => !(x.codigo === it.insumoCodigo && x.unidade === unidadeDaLoja))
      .concat([{ codigo: it.insumoCodigo, unidade: unidadeDaLoja, fator: Number(fator) }]) };
  });
  const desfazerConversao = (i) => setF((p) => ({ ...p,
    itens: (p.itens || []).map((x, j) => (j === i && x.convertido
      ? { ...x, unidade: x.convertido.de, quantidade: x.convertido.quantidade, unitario: x.convertido.unitario, convertido: null, conversaoDesfeita: true }
      : x)) }));
  // O que já foi respondido antes entra sozinho: a unidade convertida pelo
  // que o catálogo aprendeu e a etapa — a do item, se ele foi sempre para a
  // mesma; senão a do fornecedor, se tudo o que ele vendeu foi para uma só.
  // Item ou fornecedor de etapas variadas não se liga: a etapa é perguntada.
  // Escolhida (ou apagada) à mão, não volta.
  useEffect(() => {
    if (!naObra) return;
    setF((p) => {
      let mudou = false;
      const itens = (p.itens || []).map((it) => {
        if (!it) return it;
        let n = it;
        if (it.insumoCodigo && !it.convertido && !it.conversaoDesfeita) {
          const ins = (insumos || []).find((m) => m && (m.codigo === it.insumoCodigo || m.id === it.insumoCodigo)) || null;
          const c = efConversaoAprendida(it, ins);
          if (c) { n = { ...n, ...c }; mudou = true; }
        }
        if (!String(n.etapa || "").trim() && !n.etapaEscolhida) {
          const pi = efEtapaAprendidaDoInsumo(obras, n.insumoCodigo);
          const u = pi ? { ...pi, por: "item" } : (p.fornecedorId && efEtapaAprendidaDoFornecedor(obras, p.fornecedorId)
            ? { ...efEtapaAprendidaDoFornecedor(obras, p.fornecedorId), por: "fornecedor" } : null);
          if (u) { n = { ...n, etapa: u.etapa, etapaDaUltima: u }; mudou = true; }
        }
        return n;
      });
      // pagamento único, sem itens: a etapa do fornecedor, se for uma só
      let extra = {};
      const temItem = itens.some((i) => i && efBrutoDoItem(i) > 0);
      if (!temItem && p.etapaUnica == null && !padraoDaContaDaObra(p.contaId).etapa && p.fornecedorId) {
        const u = efEtapaAprendidaDoFornecedor(obras, p.fornecedorId);
        if (u) { extra = { etapaUnica: u.etapa, etapaUnicaAprendida: u }; mudou = true; }
      }
      return mudou ? { ...p, itens, ...extra } : p;
    });
  }, [naObra, f.itens, f.fornecedorId, f.contaId, insumos]);
  // o item novo já vem com a etapa do pagamento único, se ela foi escolhida
  const novoItem = () => setF((p) => ({ ...p,
    itens: (p.itens || []).concat([{ ...(typeof itemDoPedidoVazio === "function" ? itemDoPedidoVazio()
      : { id: String(Date.now()), descricao: "", insumoCodigo: "", quantidade: "", unidade: "", unitario: "", etapa: "", contaId: "" }),
      ...((p.etapaUnica != null ? p.etapaUnica : padraoConta.etapa)
        ? { etapa: p.etapaUnica != null ? p.etapaUnica : padraoConta.etapa } : {}),
      ...(padraoConta.grupoMaterial && (p.etapaUnica == null || p.etapaUnica === padraoConta.etapa)
        ? { grupoMaterial: padraoConta.grupoMaterial } : {}) }]) }));
  // O insumo escolhido traz o que ele já sabe: unidade, etapa e conta
  // contábil. O que a pessoa tiver posto à mão continua valendo.
  const porInsumo = (i, codigo, recemCadastrado) => {
    const ins = recemCadastrado || (insumos || []).find((x) => x && (x.codigo === codigo || x.id === codigo)) || null;
    if (!ins) { mexerItem(i, { insumoCodigo: codigo }); return; }
    const atual = itensDoCusto[i] || {};
    // Item que veio do papel: o texto da loja vira apelido do insumo ao gravar.
    if (atual.textoLido && (ins.codigo || ins.id)) {
      setF((p) => ({ ...p, aprender: (p.aprender || []).filter((x) => x.descricao !== atual.textoLido)
        .concat([{ codigo: ins.codigo || ins.id, descricao: atual.textoLido }]) }));
    }
    mexerItem(i, {
      sugestao: null,
      insumoCodigo: ins.codigo || ins.id || "",
      descricao: atual.descricao || ins.nome || "",
      grupoMaterial: ins.grupo || "",
      unidade: atual.unidade || ins.unidade || "",
      etapa: (typeof etapaFixaDoInsumo === "function" ? etapaFixaDoInsumo(ins) : (ins && ins.etapaPadrao)) || (typeof familiaDoInsumo === "function" && familiaDoInsumo(ins) ? "" : atual.etapa) || "",
      contaId: ins.contaPadrao || atual.contaId || f.contaId || "",
      unitario: atual.unitario || (ins.precoReferencia > 0 ? ins.precoReferencia : ""),
    });
  };

  const conta = naObra ? null : contaEscritorio(f.contaId);
  // Mês fechado liberado com senha só para este lançamento
  const liberado = f.liberadoNoMesFechado && f.liberadoNoMesFechado.mes;
  const fechamentosDoForm = liberado ? fechamentosComLiberacao(fechamentos, liberado) : fechamentos;
  const mesQueTrava = mesFechadoQueTrava({ ...f, competenciaFixa }, fechamentosDoForm);
  // só o administrador libera lançamento em mês fechado
  const podeLiberarMes = (() => { const pm = typeof getPermissoes === "function" ? getPermissoes() : null;
    return !!(pm && (pm.isAdmin || pm.isMaster)); })();
  const unidadesOk = conta && (conta.unidades || []).length ? conta.unidades : UNIDADES_NEGOCIO.map((u) => u.id);
  // Empreendimento é cliente com tique: quando a unidade é Empreendimento, a
  // lista de escolha só traz esses, e o id escolhido vale pelos dois campos.
  const ehEmp = f.unidadeId === "empreendimento";
  const unidadeDoForm = UNIDADES_NEGOCIO.find((u) => u.id === f.unidadeId) || null;
  const podeObraAntiga = f.contaFonte !== "obra" && !ehEmp && !!unidadeDoForm && (unidadeDoForm.exigeCliente || unidadeDoForm.exigeObra);
  const obraAntiga = podeObraAntiga && !!f.obraEncerrada;
  const doCadastro = (clientes || []).filter((c) => c && (ehEmp ? ehEmpreendimento(c) : true));
  const erros = naObra
    ? validarLancamentoNaObra({ ...f, valor: efValorDoCampo(f.valor) }, { fechamentos: fechamentosDoForm })
        .concat(validarCustoEmItens(valorDosItens, itensEfetivos, f.obraIdAlvo).erros
          .filter((e) => !/Escolha a obra|Informe o valor pago/.test(e))
          .map((e) => (custoUnico && /sem etapa/.test(e) ? "Escolha a etapa da obra." : e)))
        .concat(itensSemUnidade ? [itensSemUnidade === 1 ? "1 item está sem unidade — escolha uma da lista." : itensSemUnidade + " itens estão sem unidade — escolha uma da lista."] : [])
    : validarLancamentoEscritorio({ ...f, valor: efValorDoCampo(f.valor), obraEncerrada: obraAntiga,
        // parcelado sem extrato: nada entra agora — o mês é o do 1º vencimento
        ...(f.formaPagamento === "parcelado" && !naObra && !f.extratoId ? { competencia: String(f.primeiroVencimento || "").slice(0, 7) } : {}),
        clienteId: f.clienteId || f.cliente,
        // na gestão, a obra é escolhida da lista (o id); lançamento antigo,
        // de antes da lista, segue valendo pelo nome
        obraId: f.unidadeId === "gestao_obras" ? (f.obraId || (lancNovo ? "" : f.projeto)) : f.projeto,
        empreendimentoId: ehEmp ? f.empreendimentoId : f.projeto }, { fechamentos: fechamentosDoForm });

  // ── Pago no cartão ──
  // A compra entra integral, na data dela, na conta escolhida (ou na obra);
  // no banco ela só sai dentro da fatura. Por isso o lançamento fica fora da
  // conferência com o banco e do resultado até a fatura fechar.
  const cartoesAtivos = (cartoes || []).filter((c) => c && c.ativo !== false);
  const noCartao = f.formaPagamento === "cartao";
  // Parcelado na conta (boleto, carnê): a parcela de hoje (a linha do banco,
  // quando vem do extrato) e as seguintes ficam a pagar, com vencimento.
  const noParcelado = f.formaPagamento === "parcelado" && (!naObra || !!f.extratoId);
  const hojeIso = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  // com a nota inteira anexada, a parcela é a nota dividida — e o que a
  // linha do banco passou disso é juros (boleto pago com atraso)
  const planoParcelado = noParcelado ? planoParceladoNaConta(f.extratoId
    ? (totalDaNotaParcelada ? { total: totalDaNotaParcelada, parcelas: f.parcelas, parcelaAtual: f.parcelaAtual, primeiroVencimento: f.lancadoEm }
      : { valorParcela: efValorDoCampo(f.valor), parcelas: f.parcelas, parcelaAtual: f.parcelaAtual, primeiroVencimento: f.lancadoEm })
    : { total: efValorDoCampo(f.valor), parcelas: f.parcelas, primeiroVencimento: f.primeiroVencimento || f.lancadoEm }) : [];
  const difParcela = noParcelado && f.extratoId && planoParcelado.length ? efCentavos(efValorDoCampo(f.valor) - planoParcelado[0].valor) : 0;
  const jurosParcela = difParcela >= 0.01 ? jurosDaLinha(efValorDoCampo(f.valor), planoParcelado[0].valor) : 0;
  const errosParcelado = !noParcelado ? []
    : [Number(f.parcelas) >= 2 ? "" : "Parcelado: informe 2 parcelas ou mais.",
      f.extratoId && (Number(f.parcelaAtual) < 1 || Number(f.parcelaAtual) > Number(f.parcelas)) ? "A parcela de hoje tem que estar entre 1 e o total." : "",
      !f.extratoId && !(f.primeiroVencimento || f.lancadoEm) ? "Informe o 1º vencimento." : "",
      Number(f.parcelas) >= 2 && !planoParcelado.length ? "Informe o valor." : "",
      naObra && Number(f.parcelaAtual || 1) !== 1 ? "Na obra, o parcelado começa pela parcela 1: os itens entram inteiros com ela." : "",
      difParcela < -0.009 ? `O que saiu do banco (${efDinheiro(efValorDoCampo(f.valor))}) é menor que a parcela da nota (${efDinheiro(planoParcelado[0].valor)}) — confira o número de parcelas.` : "",
      difParcela >= 0.01 && !jurosParcela ? `A linha passa a parcela da nota em ${efDinheiro(difParcela)} — é demais para juros; confira o número de parcelas.` : ""].filter(Boolean);
  // Lançamento novo: por onde o dinheiro passou sai da regra (unidade, conta
  // e cadastro da obra) — e linha do banco passou pelo banco, sempre. O
  // antigo, ao editar, fica como foi gravado.
  const obraDaGestao = f.unidadeId === "gestao_obras" && f.obraId ? (obras || []).find((o) => o && o.id === f.obraId) || null : null;
  const regraBanco = f.extratoId ? "sim" : contaBancoPelaRegra(f.unidadeId, f.contaId, obraDaGestao);
  // ── Receita da gestão: entra no saldo do mês do contrato ──
  // O recebimento e o estorno entram no mês em que são lançados, na parcela
  // daquele mês do contrato de gestão da obra; a diferença para o valor
  // dela vai para a parcela do mês seguinte.
  const estornoNoForm = !!(f.sinalDoBanco && f.contaId && ehEstornoNaConta(f.contaId, f.sinalDoBanco))
    || !!f.estorno || (!lancNovo && Number((inicial || {}).valor) < 0);
  const ligadoAntes = !!(inicial && ehLigacaoDaGestao(inicial.origem));
  const temGestao = !naObra && ehReceitaDaGestao(f) && !!obraDaGestao && contasDaGestao(obraDaGestao).length > 0;
  // Obra SEM contrato de gestão, com o cliente pagando direto: sem parcela,
  // a receita ficaria só no escritório. Lança dos dois lados: uma conta paga
  // de "Gerenciamento de obra" na obra, ligada a este lançamento.
  const jaLigadoNaObra = !!(inicial && inicial.origem && inicial.origem.obraId);
  const gestaoSemContrato = !naObra && ehReceitaDaGestao(f) && !!obraDaGestao && contasDaGestao(obraDaGestao).length === 0
    && gestaoSemContratoVaiParaObra(obraDaGestao) && !jaLigadoNaObra && !(f.sinalDoBanco && ehEstornoNaConta(f.contaId, f.sinalDoBanco)) && !f.estorno
    && !(!lancNovo && Number((inicial || {}).valor) < 0);
  // Não é pergunta: quem decide é o cadastro da obra ("O cliente realiza
  // os pagamentos"). Marcado, vai para a obra sozinho; desmarcado, fica só
  // no escritório.
  const gestaoAvulsa = gestaoSemContrato;
  // O lançamento antigo, de antes da ligação, só entra se a pessoa marcar:
  // o pagamento dele pode já estar contado na parcela, baixado na obra.
  const foraDaGestao = f.foraDaGestao != null ? !!f.foraDaGestao : (!lancNovo && !ligadoAntes);
  const previaGestao = temGestao && !foraDaGestao
    ? previaDaGestao(obraDaGestao, { id: f.id || "__novo",
        valor: (estornoNoForm ? -1 : 1) * Math.abs(efValorDoCampo(f.valor)),
        lancadoEm: f.lancadoEm, competencia: competenciaFixa || f.competencia || String(f.lancadoEm || "").slice(0, 7) },
      ligadoAntes ? inicial : null)
    : null;
  const errosGestao = previaGestao && previaGestao.erro ? [previaGestao.erro] : [];
  const cartaoEscolhido = noCartao ? cartaoPorId(cartoesAtivos, f.cartaoId) : null;
  const planoCartao = cartaoEscolhido
    ? parcelasDoCartao(cartaoEscolhido, f.lancadoEm, efValorDoCampo(f.valor), f.parcelas) : [];
  const naPermuta = naObra && f.formaPagamento === "permuta";
  const comoFoiPago = noCartao ? "cartao" : naPermuta ? "permuta" : noParcelado ? "parcelado" : (f.contaBanco === "nao" ? "nao" : "sim");
  const errosCartao = !noCartao ? []
    : [!cartaoEscolhido ? "Escolha o cartão." : "", !f.lancadoEm ? "Informe a data da compra." : ""].filter(Boolean);
  // Regra das duas pontas: cliente/empreendimento com obra no VICKE não
  // recebe custo só no escritório — vai pela conta da obra, que lança nos
  // dois lados ligados (e o estorno, quando vier, sai dos dois).
  const errosDuasPontas = (lancNovo && !naObra && (f.unidadeId === "gestao_obras" || f.unidadeId === "empreendimento")
    && EF_CONTAS_COM_PONTA_NA_OBRA.some((r) => efDaFamilia(f.contaId, r)) && obrasDoCliente.length > 0)
    ? [`${obrasDoCliente.length === 1 ? "A obra " + (obrasDoCliente[0].nome || "") + " está" : "As obras deste cliente estão"} no VICKE: escolha a conta em “Custo de uma obra” — assim entra no escritório e na obra, ligado.`]
    : [];
  // Trava contra o custo em dobro: a obra já tem uma conta paga, do mesmo
  // valor e perto desta data, que o escritório ainda não tem. O certo é
  // ligar (na fila do extrato, "Ligar à obra"); lançar de novo só marcando
  // que é outro pagamento.
  const iguaisNaObra = (lancNovo && naObra && !estornoNaObra && obraAlvo && efValorDoCampo(f.valor) > 0 && f.lancadoEm)
    ? contasIguaisNaObra(obraAlvo, efValorDoCampo(f.valor), f.lancadoEm, lancamentos || [], { antes: 20, depois: 45 }) : [];
  const errosDobro = iguaisNaObra.length && !outroPagamento
    ? ["Já existe essa conta paga na obra — marque “é outro pagamento” para lançar de novo."] : [];
  // Engenheiro pago de um cliente que tem engenharia guardada na reserva: o
  // custo já entrou quando o projeto foi recebido — o pagamento sai da reserva.
  const saldoReservaCli = (lancNovo && !naObra && !noCartao && f.contaId === "parceiros" && !estornoNoForm)
    ? saldoDaReservaEngenharia(lancamentos || [], f.clienteId) : 0;
  // Saída escolhida direto na reserva: não é opção, é teto — o que passar do
  // saldo do cliente vai para Parceiros (ver comoPagamentoDaReserva).
  const saidaNaReserva = lancNovo && !naObra && !noCartao && ehSaidaDiretaNaReserva({ ...f, valor: efValorDoCampo(f.valor),
    contaBanco: f.extratoId ? "sim" : regraBanco });
  const saldoDaReservaNaSaida = saidaNaReserva ? Math.max(0, saldoDaReservaEngenharia(lancamentos || [], f.clienteId)) : 0;
  const passaDaReserva = saidaNaReserva ? efCentavos(Math.max(0, Math.abs(efValorDoCampo(f.valor)) - saldoDaReservaNaSaida)) : 0;
  const usaReserva = saldoReservaCli > 0 && pagarDaReserva;
  const excedeReserva = usaReserva ? efCentavos(Math.max(0, efValorDoCampo(f.valor) - saldoReservaCli)) : 0;
  const servicosDaPermuta = naPermuta ? permutaServicosNormalizados((f.permutaServicos || []).map((x) => ({ ...x, valor: efValorDoCampo(x.valor) })), efValorDoCampo(f.valor)) : [];
  const errosPermuta = naPermuta ? errosDaPermuta(servicosDaPermuta, efValorDoCampo(f.valor)) : [];
  // aporte de investidor: de quem é o depósito (vai para a conta dele)
  const ehAporteDeInvestidor = !naObra && (f.contaId === "emp_mutuo" || f.contaId === "res_investidores");
  const cliDoAporte = ehAporteDeInvestidor ? (clientes || []).find((c) => c && c.id === (f.empreendimentoId || f.clienteId)) || null : null;
  const investidoresDoForm = ((cliDoAporte && cliDoAporte.investidores) || []).filter((x) => x && !x.quitadoEm);
  const errosInvestidor = ehAporteDeInvestidor && !f.investidorId ? ["Escolha o investidor do aporte."] : [];
  // fornecedor só do cadastro (ou Outros / o próprio escritório)
  const fornForm = !entradaSemFornecedor && !entradaNoForm ? fornecedorPadronizado(f, prestadores, { nomeEscritorio }) : null;
  const errosFornecedor = fornForm && fornForm.fora
    ? [`Fornecedor “${fornForm.fora}” fora do cadastro — escolha um do cadastro, cadastre (+ fornecedor) ou use “Outros”.`] : [];
  const todosErros = errosInvestidor.concat(errosFornecedor).concat(erros).concat(errosCartao).concat(errosGestao).concat(errosDuasPontas).concat(errosDobro).concat(errosParcelado).concat(errosPermuta);
  const comCartao = (x) => {
    if (!noCartao) return { ...x, formaPagamento: naObra ? (naPermuta ? "permuta" : "avista") : (x.formaPagamento === "cartao" ? "" : x.formaPagamento),
      permutaServicos: naPermuta ? servicosDaPermuta : undefined,
      cartaoId: "", parcelasCartao: undefined };
    return { ...x, formaPagamento: "cartao", cartaoId: cartaoEscolhido.id, contaBanco: "nao",
      parcelasCartao: planoAPartirDa(planoCartao, f.parcelaInicial) };
  };

  const campo = (rot, filho, chave) => <div data-campo={chave} style={{ minWidth: 0 }}><div style={S.rot}>{rot}</div>{filho}</div>;
  function salvar() {
    setTentou(true);
    if (todosErros.length) return;
    const limpos = (f.itens || []).map((x) => { const y = { ...x }; delete y.sugestao; delete y.textoLido;
      if (unidadesLista.length && y.unidade) y.unidade = efUnidadeDaLista(y.unidade, unidadesLista);
      return y; });
    const g = { ...f, itens: entradaNoForm ? [] : limpos, ...(fornForm && !fornForm.fora ? fornForm : {}) };
    // desconto das notas: o valor do momento de gravar (se entrou ou saiu nota depois do clique)
    if (somaNotas) {
      const dn = f.descontoDasNotas ? descontoDasNotas(somaNotas.soma, somaNotas.linha) : 0;
      g.descontoNotas = dn; g.descontoDasNotas = !!dn;
      g.descricao = descricaoComDescontoDasNotas(f.descricao, dn);
    }
    if (naObra) {
      const { etapaUnica: _e, etapaUnicaAprendida: _ea, ...semEtapaUnica } = g;
      aoSalvar(comCartao({ ...semEtapaUnica, naObra: true, valor: efValorDoCampo(g.valor), estornoNaObra,
        itens: custoUnico ? itensEfetivos : limpos,
        ...(noParcelado ? { parceladoNaConta: { plano: planoParcelado, juros: jurosParcela, total: valorDosItens } } : {}) }));
      return;
    }
    // O contrato de gestão só é mexido quando a tela o mostrou; o lançamento
    // que estava ligado e deixou de ser receita da gestão sai do saldo.
    const { foraDaGestao: _fora, parcelaGestaoId: _p, parcelaGestaoObra: _o, ...semObraDaParcela } = g;
    if (obraAntiga) { semObraDaParcela.obraEncerrada = true; semObraDaParcela.clienteId = ""; semObraDaParcela.obraId = ""; }
    else delete semObraDaParcela.obraEncerrada;
    const noContrato = temGestao ? !foraDaGestao : (ligadoAntes ? false : undefined);
    if (noContrato !== undefined) semObraDaParcela.noContratoGestao = noContrato;
    const { gestaoAvulsa: _ga, ...semMarcaAvulsa } = semObraDaParcela;
    const pronto0 = semFornecedorNaEntrada(comCartao({ ...semMarcaAvulsa, ...(competenciaFixa ? { competencia: competenciaFixa } : {}),
      ...(lancNovo && !noCartao ? { contaBanco: regraBanco } : {}),
      ...(gestaoAvulsa ? { gestaoAvulsaNaObra: true } : {}),
      tipo: "escritorio", valor: efValorComSinalDoEstorno(g.valor, inicial) }));
    // parcelado na conta: vai o plano; quem chama grava a parcela de hoje (se
    // veio do extrato) e põe as outras no Contas a pagar
    if (ehAporteDeInvestidor && f.investidorId) { aoSalvar({ ...pronto0, aporteDeInvestidor: { clienteId: (cliDoAporte || {}).id || "", investidorId: f.investidorId } }); return; }
    const pronto = noParcelado ? { ...pronto0, contaBanco: "sim", formaPagamento: "parcelado", parceladoNaConta: { plano: planoParcelado, juros: jurosParcela },
      ...(f.extratoId ? {} : { competencia: String(f.primeiroVencimento || "").slice(0, 7), lancadoEm: f.primeiroVencimento }) } : pronto0;
    aoSalvar(((usaReserva || saidaNaReserva) && comoPagamentoDaReserva(pronto, lancamentos || [])) || pronto);
  }
  // Na fila, quem lança 50 linhas não larga o teclado: Enter num campo de
  // texto lança e abre a próxima, Esc fecha. A lista de escolha aberta e o
  // cadastro rápido de fornecedor ficam com as teclas deles (eles marcam o
  // evento como tratado).
  function aoTeclar(e) {
    if (!atalhos || e.defaultPrevented || novoPrest) return;
    if (e.key === "Escape") { e.preventDefault(); aoCancelar(); return; }
    if (e.key !== "Enter" || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
    const alvo = e.target || {};
    const tipo = String(alvo.type || "text").toLowerCase();
    if (alvo.tagName !== "INPUT" || ["checkbox", "radio", "file", "button", "submit"].indexOf(tipo) >= 0) return;
    e.preventDefault();
    salvar();
  }
  // Aberto pela fila, o cursor já vai para onde se trabalha: a conta, se
  // ainda falta; senão a descrição — e aí um Enter lança. É também o que
  // deixa o Esc funcionar logo depois do "Lançar e seguir".
  const refForm = useRef(null);
  useEffect(() => {
    if (!atalhos || !refForm.current) return;
    const alvo = refForm.current.querySelector(f.contaId ? '[data-campo="descricao"] input' : '[data-campo="conta"] button');
    if (alvo && typeof alvo.focus === "function") alvo.focus();
  }, []);
  return (
    <div ref={refForm} onKeyDown={aoTeclar} style={{ ...S.card, borderColor: "rgba(4,116,244,0.35)", background: "#f7fbff", display: "grid", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
        <div style={{ fontSize: 13, fontWeight: 700 }}>{titulo || (inicial && inicial.id ? "Editar lançamento" : "Novo lançamento")}</div>
        {/* O número da transação: é por ele que a prestação de contas acha
            o lançamento e os papéis dele. Sai da sequência sozinho ao
            gravar — não há o que digitar aqui. */}
        <div style={{ fontSize: 11.5, color: "#6b7280" }}>
          {f.numeroDoc ? <>referência <b style={{ color: "#111827" }}>{f.numeroDoc}</b></> : "a referência sai ao gravar"}
        </div>
      </div>
      {/* O porquê de cada campo que veio preenchido sem linha igual para
          copiar — para conferir antes de lançar, não para lançar no escuro. */}
      {lancNovo && (motivos || []).length > 0 && (
        <div data-vk-palpite-form="1" style={{ fontSize: 12, color: "#1e3a8a", background: "#eef5ff", border: "1px solid rgba(4,116,244,0.22)",
          borderRadius: 10, padding: "8px 10px", lineHeight: 1.5 }}>
          <b>Pré-preenchido pelo histórico</b> — confira antes de lançar:
          {(motivos || []).map((x, i) => <div key={i}>· {x}</div>)}
        </div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
        gap: 12, alignItems: "end" }}>
        {/* A unidade vem PRIMEIRO porque é ela que decide quais contas
            existem: no empreendimento não há "Depósito em consignação", e
            no escritório não há "Material". Trocar a unidade limpa a conta
            escolhida se ela não valer mais ali. */}
        {campo("Unidade de negócio", (
          <Selecao style={{ ...S.input, cursor: "pointer" }} value={f.unidadeId} onChange={(e) => {
            const nova = e.target.value;
            setF((p) => {
              const ops = contasDoLancamento(nova, {});
              const aindaVale = (p.contaFonte === "obra")
                ? ops.obra.some((c) => c.id === p.contaId)
                : ops.escritorio.some((c) => c.id === p.contaId);
              return { ...p, unidadeId: nova,
                contaId: aindaVale ? p.contaId : "",
                contaFonte: aindaVale ? p.contaFonte : "",
                obraIdAlvo: aindaVale && p.contaFonte === "obra" ? p.obraIdAlvo : "" };
            });
          }}>
            {/* Todas as unidades, sempre. Antes a lista vinha cortada pela conta
                já escolhida (a sugestão "Reembolsos" escondia Empreendimento e
                Escritório); trocar para uma unidade em que a conta não vale
                limpa a conta, e escolhe-se a dela. */}
            {UNIDADES_NEGOCIO.map((u) => (
              <option key={u.id} value={u.id}>{u.nome}{unidadesOk.includes(u.id) ? "" : " · troca a conta"}</option>
            ))}
          </Selecao>
        ))}
        {campo("Conta", (
          <Selecao style={{ ...S.input, cursor: "pointer" }}
            value={f.contaId ? valorDaConta(f.contaId, f.contaFonte || "escritorio") : ""}
            onChange={(e) => { escolherConta(e.target.value); setContaDoFornecedor(null); }}>
            <option value="">— escolha —</option>
            {/* Primeiro o que é custo de uma obra: é o caso mais comum vindo
                do extrato, e é o que não existia aqui até agora. */}
            {opcoesConta.obra.length > 0 && (
              <optgroup label="CUSTO DE UMA OBRA (entra na obra e atravessa)">
                {opcoesConta.obra.map((c) => <option key={c.valor} value={c.valor}>{c.nome}</option>)}
              </optgroup>
            )}
            {GRUPOS_ESCRITORIO.map((g) => {
              const doGrupo = opcoesConta.escritorio.filter((c) => c.grupo === g.id);
              if (!doGrupo.length) return null;
              return (
                <optgroup key={g.id} label={g.titulo}>
                  {doGrupo.map((c) => <option key={c.valor} value={c.valor}>{c.nome}</option>)}
                </optgroup>
              );
            })}
          </Selecao>
        ), "conta")}
        {campo(noCartao && Number(f.parcelas) > 1 ? "Valor da compra (todas as parcelas)"
          : noParcelado ? (f.extratoId ? (totalDaNotaParcelada ? "Valor pago nesta linha" : "Valor da parcela") : "Valor total (todas as parcelas)") : "Valor", <CampoValorBR style={S.input} valor={f.valor} placeholder="0,00"
          negativo={efSinalFixoDoEstorno(inicial)} aoMudar={(v) => set("valor", v)} />)}
        {/* No fechamento, a competência é o mês que se está fechando: não
            é uma escolha, e um mês errado aqui sumiria da conferência. */}
        {!naObra && !(noParcelado && !f.extratoId) && (competenciaFixa
          ? campo("Competência", <div style={{ ...S.input, background: "#f3f4f6", color: "#374151",
              display: "flex", alignItems: "center", minHeight: 36 }}>
              {efMesPorExtenso(competenciaFixa)}<span style={{ color: "#9ca3af", marginLeft: 6, fontSize: 11.5 }}>· do fechamento</span></div>)
          : campo("Competência", <input style={S.input} type="month" value={f.competencia}
              onChange={(e) => set("competencia", e.target.value)} />))}
        {!(noParcelado && !f.extratoId) && campo("Data do pagamento", <input style={S.input} type="date" value={f.lancadoEm}
          onChange={(e) => set("lancadoEm", e.target.value)} />)}
        {/* Lançamento novo: o "fora da conta" não é escolha — sai da regra.
            Sobra escolher entre a conta e o cartão do escritório. */}
        {lancNovo && !naObra ? campo("Como foi pago", (regraBanco !== "sim" && !f.extratoId) ? (
          <div data-vk-como-pago="1" style={{ ...S.input, background: "#f3f4f6", color: "#374151", display: "flex", alignItems: "center", minHeight: 36 }}>
            Pago pelo cliente, fora da conta
          </div>
        ) : (
          <Selecao style={{ ...S.input, cursor: "pointer" }} value={noCartao ? "cartao" : noParcelado ? "parcelado" : "sim"} onChange={(e) => {
            const v = e.target.value;
            if (v === "cartao") {
              setF((p) => ({ ...p, formaPagamento: "cartao", contaBanco: "nao",
                cartaoId: p.cartaoId || (cartoesAtivos[0] ? cartoesAtivos[0].id : ""), parcelas: p.parcelas || 1 }));
            } else if (v === "parcelado") {
              setF((p) => ({ ...p, formaPagamento: "parcelado", contaBanco: "sim", cartaoId: "",
                parcelas: Number(p.parcelas) > 1 ? p.parcelas : 2, parcelaAtual: p.parcelaAtual || 1,
                primeiroVencimento: p.primeiroVencimento || p.lancadoEm || hojeIso }));
            } else {
              setF((p) => ({ ...p, formaPagamento: "", contaBanco: "sim", cartaoId: "" }));
            }
          }}>
            <option value="sim">Conta do escritório — à vista</option>
            <option value="parcelado">Conta do escritório — parcelado (boleto)</option>
            {!f.extratoId && f.unidadeId !== "gestao_obras" && (cartoesAtivos.length > 0 || noCartao) && <option value="cartao">Cartão do escritório</option>}
          </Selecao>
        ), "comoPago") : (campo("Como foi pago", (
          <Selecao style={{ ...S.input, cursor: "pointer" }} value={comoFoiPago} onChange={(e) => {
            const v = e.target.value;
            if (v === "cartao") {
              setF((p) => ({ ...p, formaPagamento: "cartao", contaBanco: "nao",
                cartaoId: p.cartaoId || (cartoesAtivos[0] ? cartoesAtivos[0].id : ""), parcelas: p.parcelas || 1 }));
            } else if (v === "permuta") {
              setF((p) => ({ ...p, formaPagamento: "permuta", contaBanco: "nao", cartaoId: "" }));
            } else if (v === "parcelado") {
              setF((p) => ({ ...p, formaPagamento: "parcelado", contaBanco: "sim", cartaoId: "",
                parcelas: Number(p.parcelas) > 1 ? p.parcelas : 2, parcelaAtual: 1 }));
            } else {
              setF((p) => ({ ...p, formaPagamento: "", contaBanco: v, cartaoId: "" }));
            }
          }}>
            <option value="sim">Conta do escritório</option>
            {naObra && f.extratoId && <option value="parcelado">Conta do escritório — parcelado (boleto)</option>}
            {(cartoesAtivos.length > 0 || noCartao) && <option value="cartao">Cartão do escritório</option>}
            <option value="nao">Fora da conta do escritório</option>
            {naObra && !f.extratoId && <option value="permuta">Permuta (sem dinheiro)</option>}
          </Selecao>
        )))}
        {naPermuta && (
          <div data-vk-nota-permuta="1" style={{ gridColumn: "1 / -1", padding: "8px 12px", borderRadius: 10, background: "#f7fbff",
            border: "1px solid rgba(4,116,244,0.18)", fontSize: 12, color: "#374151", lineHeight: 1.5 }}>
            Permuta: o custo entra na obra, mas nada sai do banco. No escritório entram, fora da conta e no mesmo valor, a receita dos serviços dados em troca e o custo da obra — o fechamento não procura essas linhas no extrato.
          </div>
        )}
        {naPermuta && <CamposDaPermuta servicos={f.permutaServicos || []} total={efValorDoCampo(f.valor)} mostrarErros={tentou}
          estiloInput={S.input} aoMudar={(lista) => set("permutaServicos", lista)} />}
        {noParcelado && campo("Parcelas", <input style={S.input} inputMode="numeric" value={f.parcelas} data-vk-parcelado-n="1"
          onChange={(e) => set("parcelas", e.target.value.replace(/\D/g, "").slice(0, 2))} />)}
        {noParcelado && f.extratoId && campo("Esta é a parcela", <input style={S.input} inputMode="numeric" value={f.parcelaAtual || ""} data-vk-parcelado-k="1"
          onChange={(e) => set("parcelaAtual", e.target.value.replace(/\D/g, "").slice(0, 2))} />)}
        {noParcelado && !f.extratoId && campo("1º vencimento", <input style={S.input} type="date" value={f.primeiroVencimento || ""} data-vk-parcelado-venc="1"
          onChange={(e) => set("primeiroVencimento", e.target.value)} />)}
        {noParcelado && !f.extratoId && (contasBancarias || []).length > 1 && campo("Conta que paga", (
          <Selecao style={{ ...S.input, cursor: "pointer" }} value={f.contaBancariaId || CONTA_BANCARIA_PRINCIPAL}
            onChange={(e) => set("contaBancariaId", e.target.value === CONTA_BANCARIA_PRINCIPAL ? "" : e.target.value)}>
            {(contasBancarias || []).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </Selecao>
        ), "contaPaga")}
        {noParcelado && planoParcelado.length > 0 && (
          <div data-vk-plano-parcelado="1" style={{ gridColumn: "1 / -1", display: "grid", gap: 6, padding: "10px 12px", borderRadius: 10,
            background: "#f7fbff", border: "1px solid rgba(4,116,244,0.18)" }}>
            <div style={{ fontSize: 12, color: "#374151", lineHeight: 1.45 }}>
              {planoParcelado[0].de} parcelas{planoParcelado[0].parcela > 1 ? <> — as parcelas 1 a {planoParcelado[0].parcela - 1} já foram pagas</> : null}.
              {" "}{f.extratoId
                ? <>A parcela {planoParcelado[0].parcela} é esta linha do banco e entra agora; as seguintes ficam no <b>Contas a pagar</b> e saem de lá quando o banco debitar.</>
                : <>Todas ficam no <b>Contas a pagar</b>, cada uma no vencimento dela; saem de lá quando o banco debitar, no Fechamento.</>}
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {planoParcelado.map((p, i) => (
                <span key={p.parcela} style={{ fontSize: 11, padding: "3px 8px", borderRadius: 999, whiteSpace: "nowrap",
                  background: i === 0 && f.extratoId ? "#0474f4" : "#fff", color: i === 0 && f.extratoId ? "#fff" : "#374151",
                  border: `1px solid ${i === 0 && f.extratoId ? "#0474f4" : "rgba(38,36,33,0.15)"}` }}>
                  {p.parcela}/{p.de} · {efDiaBR(p.vencimento)} · {efDinheiro(p.valor)}
                </span>
              ))}
            </div>
            {f.extratoId && totalDaNotaParcelada > 0 && (
              <div data-vk-parcela-da-nota="1" style={{ fontSize: 12, color: "#374151", lineHeight: 1.45 }}>
                Nota de <b>{efDinheiro(totalDaNotaParcelada)}</b> em {planoParcelado[0].de} parcelas.
                {jurosParcela
                  ? <> Esta linha: parcela de {efDinheiro(planoParcelado[0].valor)} + <b data-vk-juros-parcela="1">juros de {efDinheiro(jurosParcela)}</b> = {efDinheiro(efValorDoCampo(f.valor))}. Os juros entram em <b>Juros e multas por atraso</b> (Escritório), na mesma linha do banco.</>
                  : null}
                {naObra ? <> Os itens entram <b>inteiros</b> na obra ({efDinheiro(valorDosItens)}); cada parcela leva a sua parte deles, e a de {efDiaBR((planoParcelado[1] || planoParcelado[0]).vencimento)} fica no Contas a pagar da obra.</> : null}
              </div>
            )}
          </div>
        )}
        {noCartao && campo("Cartão", (
          <Selecao style={{ ...S.input, cursor: "pointer" }} value={f.cartaoId || ""} onChange={(e) => set("cartaoId", e.target.value)}>
            <option value="">Escolha…</option>
            {cartoesAtivos.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </Selecao>
        ))}
        {noCartao && campo("Parcelas", <input style={S.input} inputMode="numeric" value={f.parcelas}
          onChange={(e) => set("parcelas", e.target.value.replace(/\D/g, "").slice(0, 2))} />)}
        {/* O plano no cartão, visível: em que fatura cai cada parcela. A de
            agora entra neste mês; as seguintes ficam programadas nas faturas
            dos meses seguintes — o fechamento delas só pede compra nova. */}
        {noCartao && cartaoEscolhido && planoCartao.length > 0 && (() => {
          const plano = planoAPartirDa(planoCartao, f.parcelaInicial);
          const k0 = Number(f.parcelaInicial) > 1 ? Number(f.parcelaInicial) : 1;
          return (
            <div data-vk-plano-cartao="1" style={{ gridColumn: "1 / -1", display: "grid", gap: 6, padding: "10px 12px", borderRadius: 10,
              background: "#f7fbff", border: "1px solid rgba(4,116,244,0.18)" }}>
              <div style={{ fontSize: 12, color: "#374151", lineHeight: 1.45 }}>
                {plano.length === 1 && planoCartao.length === 1
                  ? <>À vista no cartão: entra na fatura de <b>{mesAnoPorExtenso(plano[0].competencia)}</b>.</>
                  : <>{planoCartao.length} parcelas de <b>{efDinheiro(planoCartao[planoCartao.length - 1].valor)}</b>
                    {k0 > 1 ? <> — as parcelas 1 a {k0 - 1} já foram pagas em faturas anteriores</> : null}.
                    {" "}A parcela {plano[0].parcela} entra na fatura de <b>{mesAnoPorExtenso(plano[0].competencia)}</b>
                    {plano.length > 1 ? "; as seguintes ficam programadas e entram sozinhas nas próximas faturas." : "."}</>}
              </div>
              {plano.length > 1 && (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {plano.map((p, i) => (
                    <span key={p.parcela} style={{ fontSize: 11, padding: "3px 8px", borderRadius: 999, whiteSpace: "nowrap",
                      background: i === 0 ? "#0474f4" : "#fff", color: i === 0 ? "#fff" : "#374151", border: `1px solid ${i === 0 ? "#0474f4" : "rgba(38,36,33,0.15)"}` }}>
                      {p.parcela}/{p.de} · {mesAnoPorExtenso(p.competencia)} · {efDinheiro(p.valor)}
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        })()}
        {obraAntiga ? campo("Cliente", <input style={S.input} value={f.cliente || ""} placeholder="como está na base antiga"
          onChange={(e) => setF((p) => ({ ...p, cliente: e.target.value, clienteId: "" }))} />) : campo(ehEmp ? "Empreendimento" : "Cliente", (
          <Selecao style={{ ...S.input, cursor: "pointer" }}
            value={f.clienteId || ""}
            aoCriar={!ehEmp && aoCriarCliente ? (termo) => { setErroCli(""); setNovoCli({ nome: termo || "", cpfCnpj: "", telefone: "" }); } : undefined}
            criarRotulo="cliente"
            onChange={(e) => {
              const c = doCadastro.find((x) => x.id === e.target.value);
              setF((p) => ({ ...p, clienteId: e.target.value, cliente: c ? c.nome : "",
                empreendimentoId: c && ehEmpreendimento(c) ? c.id : "" }));
            }}>
            <option value="">{f.cliente && !f.clienteId ? f.cliente : "— escolha —"}</option>
            {doCadastro.map((c) => (
              <option key={c.id} value={c.id}>{c.nome}{ehEmpreendimento(c) && !ehEmp ? " · empreendimento" : ""}</option>
            ))}
          </Selecao>
        ))}
        {novoCli && (
          <div style={{ gridColumn: "1 / -1" }}>
            <CadastroRapidoDeCliente form={novoCli} aoMudar={setNovoCli} erro={erroCli}
              aoSalvar={() => {
                if (!String(novoCli.nome || "").trim()) { setErroCli("Escreva o nome."); return; }
                const criado = aoCriarCliente ? aoCriarCliente(novoCli, f.unidadeId) : null;
                if (!criado) { setErroCli("Não consegui cadastrar agora."); return; }
                setF((p) => ({ ...p, clienteId: criado.id, cliente: criado.nome || "", empreendimentoId: "" }));
                setNovoCli(null); setErroCli("");
              }}
              aoCancelar={() => { setNovoCli(null); setErroCli(""); }} />
          </div>
        )}
        {ehEmp && !doCadastro.length && (
          <div style={{ gridColumn: "1 / -1", fontSize: 12, color: "#b45309" }}>
            Nenhum empreendimento cadastrado ainda. Abra Clientes, cadastre o empreendimento e marque
            “É um empreendimento do escritório”.
          </div>
        )}
        {obraAntiga
          ? campo("Obra", <input style={S.input} value={f.projeto || ""} placeholder="como está na base antiga"
              onChange={(e) => setF((p) => ({ ...p, projeto: e.target.value, obraId: "" }))} />)
          : naObra
          ? campo("Obra que recebe o custo", (
              <SelectBusca style={S.input} value={f.obraIdAlvo}
                onChange={(v) => setF((p) => ({ ...p, obraIdAlvo: v,
                  projeto: (obrasDoCliente.find((o) => o && o.id === v) || {}).nome || p.projeto }))}
                placeholder="Procurar obra…"
                opcoes={[{ valor: "", rotulo: f.clienteId ? "— escolha a obra —" : "— escolha o cliente antes —" }]
                  .concat(obrasDoCliente.map((o) => ({ valor: o.id, rotulo: o.nome || "Obra" })))} />
            ))
          : f.unidadeId === "gestao_obras"
            ? campo("Obra", (
                <SelectBusca style={S.input} value={f.obraId || ""}
                  onChange={(v) => {
                    const o = (obras || []).find((x) => x && x.id === v) || null;
                    const cli = o ? (clientes || []).find((c) => c && c.id === o.clienteId) : null;
                    setF((p) => ({ ...p, obraId: v, projeto: o ? o.nome || "" : "",
                      clienteId: cli ? cli.id : p.clienteId, cliente: cli ? cli.nome : p.cliente }));
                  }}
                  placeholder="Procurar obra…"
                  opcoes={[{ valor: "", rotulo: "— escolha a obra —" }].concat(obrasDaGestao(obras, clientes, f.clienteId)
                    .map((o) => ({ valor: o.id, rotulo: o.nome || "Obra",
                      grupo: ((clientes || []).find((c) => c && c.id === o.clienteId) || {}).nome || "" })))} />
              ), "obra")
            : campo("Projeto", <input style={S.input} value={f.projeto} onChange={(e) => set("projeto", e.target.value)} />)}
        {ehAporteDeInvestidor && campo("Investidor", (
          <Selecao style={{ ...S.input, cursor: "pointer", ...(tentou && !f.investidorId ? { borderColor: "#dc2626" } : {}) }} value={f.investidorId || ""} data-vk-investidor="1"
            onChange={(e) => set("investidorId", e.target.value)}>
            <option value="">{investidoresDoForm.length ? "— escolha o investidor —" : "sem investidor neste empreendimento"}</option>
            {investidoresDoForm.map((x) => {
              const dep = efAportesDoInvestidor(x).reduce((t, a) => t + Number(a.valor), 0);
              return <option key={x.id} value={x.id}>{x.nome}{Number(x.valor) > 0 ? ` — depositado ${efDinheiro(dep)} de ${efDinheiro(Number(x.valor))}` : ""}</option>;
            })}
          </Selecao>
        ), "investidor")}
        {!entradaSemFornecedor && campo("Fornecedor", (<>
          <SelectBusca style={S.input}
            /* Campo em branco já é "Outros" no fim, então ele diz isso desde
               o começo: o que está escrito ali é o que vai ser gravado. */
            value={f.fornecedorId
              || (nomeEscritorio && f.fornecedor === nomeEscritorio ? EF_OPCAO_ESCRITORIO
                : f.fornecedor && f.fornecedor !== EF_FORNECEDOR_OUTROS ? "" : EF_OPCAO_OUTROS)}
            onChange={(v) => {
              if (v === EF_OPCAO_OUTROS) { setF((p) => ({ ...p, fornecedorId: "", fornecedor: EF_FORNECEDOR_OUTROS })); setContaDoFornecedor(null); return; }
              if (v === EF_OPCAO_ESCRITORIO) { setF((p) => ({ ...p, fornecedorId: "", fornecedor: nomeEscritorio })); setContaDoFornecedor(null); return; }
              const pr = (prestadores || []).find((x) => x && x.id === v) || null;
              setF((p) => ({ ...p, fornecedorId: v, fornecedor: pr ? pr.nome : "" }));
              ligarContaAoFornecedor(v);
            }}
            placeholder="Procurar fornecedor…"
            aoCriar={(termo) => { setErroPrest(""); setNovoPrest({ nome: termo || "", categoria: "Loja / Comércio" }); }}
            criarRotulo="fornecedor"
            opcoes={(nomeEscritorio ? [{ valor: EF_OPCAO_ESCRITORIO, rotulo: `${nomeEscritorio} — o próprio escritório` }] : [])
              .concat([{ valor: EF_OPCAO_OUTROS, rotulo: "Outros — não identificado" }])
              .concat(f.fornecedor && !f.fornecedorId && f.fornecedor !== EF_FORNECEDOR_OUTROS && f.fornecedor !== nomeEscritorio
                ? [{ valor: "", rotulo: f.fornecedor }] : [])
              .concat((prestadores || []).map((x) => ({ valor: x.id, rotulo: x.nome, grupo: x.categoria || "" })))} />
          {contaDoFornecedor && (contaDoFornecedor.aplicada ? (
            <div data-vk-conta-do-fornecedor="aplicada" style={{ fontSize: 11, color: "#1e40af", marginTop: 4, lineHeight: 1.4 }}>
              conta <b>{nomeDaContaSugerida(contaDoFornecedor)}</b> {contaDoFornecedor.origem === "cadastro"
                ? `pelo ofício do cadastro (${contaDoFornecedor.tipo})` : `este fornecedor foi sempre para esta conta (${contaDoFornecedor.vezes} ${contaDoFornecedor.vezes === 1 ? "lançamento" : "lançamentos"})`} — confira
            </div>
          ) : (
            <div data-vk-conta-do-fornecedor="sugerida" style={{ fontSize: 11.5, color: "#374151", marginTop: 4, lineHeight: 1.4,
              display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
              <span>{contaDoFornecedor.origem === "cadastro" ? "Pelo cadastro, este fornecedor é" : "Este fornecedor foi sempre para"} <b>{nomeDaContaSugerida(contaDoFornecedor)}</b></span>
              <button type="button" style={{ ...S.btnSec, padding: "3px 10px", fontSize: 11.5, color: "#0474f4", borderColor: "rgba(4,116,244,0.4)" }}
                onClick={() => { escolherConta(valorDaConta(contaDoFornecedor.contaId, contaDoFornecedor.fonte)); setContaDoFornecedor(null); }}>usar</button>
            </div>
          ))}
        </>))}
        {novoPrest && (
          <div style={{ gridColumn: "1 / -1" }}>
            <CadastroRapidoDePrestador form={novoPrest} aoMudar={setNovoPrest} erro={erroPrest} fornecedores={prestadores}
              aoSalvar={() => {
                if (!String(novoPrest.nome || "").trim()) { setErroPrest("Escreva o nome."); return; }
                const criado = aoCriarPrestador ? aoCriarPrestador(novoPrest) : null;
                if (!criado) { setErroPrest("Não consegui cadastrar agora."); return; }
                setF((p) => ({ ...p, fornecedorId: criado.id, fornecedor: criado.nome || "" }));
                setNovoPrest(null); setErroPrest("");
              }}
              aoCancelar={() => { setNovoPrest(null); setErroPrest(""); }} />
          </div>
        )}
        {campo("Nº da nota / boleto", <input style={S.input} value={f.documento}
          placeholder="o número do papel, não a forma de pagamento"
          onChange={(e) => set("documento", e.target.value)} />)}
      </div>
      {/* Obra encerrada: a obra antiga não está no cadastro (ou já fechou) e
          o lançamento é um acerto dela — um estorno, uma devolução. Marcado,
          cliente e obra viram texto e a trava de "informe a obra" sai. */}
      {podeObraAntiga && (
        <label data-vk-obra-encerrada="1" style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "#4b5563", cursor: "pointer", marginTop: -4 }}>
          <input type="checkbox" checked={!!f.obraEncerrada}
            onChange={(e) => { const v = e.target.checked;
              setF((p) => ({ ...p, obraEncerrada: v, ...(v ? { clienteId: "", obraId: "" } : {}) })); }} />
          Obra encerrada / ajuste de obra antiga — lançar sem cliente e obra do cadastro
        </label>
      )}
      {/* O que este lançamento faz no contrato de gestão da obra, antes de
          gravar: a parcela que baixa (ou volta a abrir) e o percentual pago. */}
      {temGestao && (() => {
        const pctTxt = (v) => String(v).replace(".", ",") + "%";
        const caixa = { fontSize: 12.5, color: "#1e3a5f", background: "#f0f7ff", border: "1px solid rgba(4,116,244,0.25)",
          borderRadius: 10, padding: "9px 11px", lineHeight: 1.5, display: "grid", gap: 4 };
        const obraNome = (obraDaGestao && obraDaGestao.nome) || "da obra";
        const marca = (
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "#4b5563", cursor: "pointer" }}>
            <input type="checkbox" checked={!foraDaGestao} onChange={(e) => set("foraDaGestao", !e.target.checked)} />
            Entra no saldo do contrato de gestão de {obraNome}
          </label>
        );
        if (foraDaGestao || !previaGestao || previaGestao.erro) {
          return <div data-vk-gestao="fora" style={caixa}>{marca}{foraDaGestao && <span>Fora do contrato: as parcelas não mudam.</span>}</div>;
        }
        const pv = previaGestao;
        return (
          <div data-vk-gestao="saldo" style={caixa}>
            <div>
              Entra no saldo de <b>{pv.mes}</b> · parcela {pv.parcela.n}/{pv.parcela.de}:{" "}
              {pv.parcela.pago && pv.parcela.valorPago < 0
                ? <>no mês, devolvido mais do que entrou: <b>{efDinheiro(Math.abs(pv.parcela.valorPago))}</b>.</>
                : pv.parcela.pago
                ? <>pago no mês <b>{efDinheiro(pv.parcela.valorPago)}</b> de {efDinheiro(pv.parcela.fatura)}.</>
                : <>em aberto, deve <b>{efDinheiro(pv.parcela.fatura)}</b>.</>}
            </div>
            {(() => {
              // O outro lado da mesma transação: a conta da obra do cliente.
              const nomeNaObra = (((typeof PLANO_CONTAS !== "undefined" ? PLANO_CONTAS : []).find((c) => c && c.id === EF_CONTA_GESTAO_NA_OBRA)) || {}).nome || "Gestão de obra";
              const papeis = anexosDaTransacao(f).length;
              const oPapel = !papeis ? "" : lida && lida.rotulo === "Cheque" && papeis === 1 ? "o cheque" : papeis === 1 ? "o comprovante" : `os ${papeis} papéis`;
              const dia = String(f.lancadoEm || "").slice(0, 10).split("-").reverse().join("/");
              return (
                <div data-vk-gestao-obra="1">
                  Na obra <b>{obraNome}</b>, conta <b>{nomeNaObra}</b>: a parcela {pv.parcela.n}/{pv.parcela.de}{" "}
                  {pv.parcela.pago ? <>fica <b>paga</b>{dia ? ` em ${dia}` : ""}</> : "continua em aberto"}
                  {oPapel ? <>, com {oPapel} anexado{papeis > 1 ? "s" : ""}</> : null}.
                </div>
              );
            })()}
            {pv.proxima && Math.abs(pv.proxima.antes - pv.proxima.depois) >= 0.01 && (
              <div>
                Parcela {pv.proxima.n} ({efMesCurto(pv.proxima.vencimento)}) passa de {efDinheiro(pv.proxima.antes)} a <b>{efDinheiro(pv.proxima.depois)}</b>
                {pv.proxima.nota ? <span style={{ color: "#4b5563" }}> — {pv.proxima.nota}</span> : null}.
              </div>
            )}
            <div>
              Contrato: pago {efDinheiro(pv.contrato.antes)} ({pctTxt(pv.contrato.pctAntes)})
              {Math.abs(pv.contrato.depois - pv.contrato.antes) >= 0.01
                ? <> → <b>{efDinheiro(pv.contrato.depois)}</b> ({pctTxt(pv.contrato.pctDepois)})</> : null} de {efDinheiro(pv.contrato.total)}.
            </div>
            {marca}
          </div>
        );
      })()}
      {/* Saída numa conta de entrada (ou o contrário): é estorno, e a tela
          diz antes de gravar — em vez de somar receita que voltou. */}
      {!naObra && f.sinalDoBanco && f.contaId && ehEstornoNaConta(f.contaId, f.sinalDoBanco) && (() => {
        const c = contaEscritorio(f.contaId);
        const g = c && grupoEscritorio(c.grupo);
        const entrada = g && g.sinal > 0;
        const mes = f.competencia ? efMesPorExtenso(f.competencia) : "do mês";
        return (
          <div data-vk-estorno="1" style={{ fontSize: 12.5, color: "#92400e", background: "#fffbeb", border: "1px solid rgba(180,83,9,0.25)",
            borderRadius: 10, padding: "9px 11px", marginBottom: 12, lineHeight: 1.45 }}>
            <b>Estorno.</b> {entrada ? "Dinheiro que saiu do banco" : "Dinheiro que entrou no banco"} numa conta de {entrada ? "receita" : "despesa"}:
            entra como <b>− {efDinheiro(Math.abs(efValorDoCampo(f.valor)))}</b> em <b>{c.nome}</b>, abatendo {entrada ? "a receita" : "a despesa"} de {mes}.
            O mês em que {entrada ? "a receita entrou" : "a despesa foi paga"}, se já fechado, não muda.
          </div>
        );
      })()}
      {campo("Descrição", <input style={S.input} value={f.descricao} onChange={(e) => set("descricao", e.target.value)} />, "descricao")}
      {/* A conta de costume: o mesmo fornecedor (ou a mesma linha do banco,
          ou a mesma descrição) sempre foi lançado noutra conta — avisa. */}
      {(() => {
        if (naObra) return null;
        const c = contaDeCostume(f, lancamentos || []);
        if (!c) return null;
        const agora = (contaEscritorio(f.contaId) || {}).nome || "outra conta";
        const quem = c.por === "fornecedor" ? <>Os lançamentos de <b>{c.nome}</b> costumam ir</>
          : c.por === "banco" ? <>Esta linha do banco costuma ir</> : <>“{c.nome}” costuma ir</>;
        return (
          <div data-vk-conta-costume="1" style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", padding: "9px 12px",
            borderRadius: 10, background: "#fffbeb", border: "1px solid rgba(180,83,9,0.35)", fontSize: 12.5, color: "#78350f", lineHeight: 1.45 }}>
            <span style={{ flex: "1 1 260px", minWidth: 0 }}>
              ⚠ {quem} em <b>{c.conta.nome}</b> ({c.vezes} de {c.total} {c.total === 1 ? "lançamento" : "lançamentos"}). Agora está em <b>{agora}</b>.
            </span>
            <button type="button" data-vk-usar-costume="1" style={{ ...S.btnSec, padding: "5px 12px", fontSize: 12, color: "#0474f4", borderColor: "rgba(4,116,244,0.4)" }}
              onClick={() => setF((p) => {
                const us = (c.conta.unidades || []);
                return { ...p, contaId: c.contaId, contaFonte: "escritorio", obraIdAlvo: "",
                  unidadeId: us.length && !us.includes(p.unidadeId) ? us[0] : p.unidadeId };
              })}>Usar {c.conta.nome}</button>
          </div>
        );
      })()}
      {/* ── O custo, item a item ──
          A conta a pagar sempre foi por item; é daqui que saem o custo por
          etapa e a abertura por subconta. Escolher o insumo traz unidade,
          etapa e conta contábil do catálogo — a etapa não se digita, ela
          vem com o material. */}
      {naObra && (
        <div style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 12, padding: 12, background: "#fff" }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap", marginBottom: 8 }}>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: "#111827" }}>{itensDoCusto.length ? "O que foi comprado" : "Onde entra na obra"}</div>
            <div style={{ fontSize: 11.5, color: "#6b7280" }}>
              o custo por etapa da obra sai daqui
            </div>
            {/* a nota de cimento, areia e cal vai toda para a fundação: uma
                escolha só, em vez de uma por item (cada item ainda muda à parte) */}
            {itensDoCusto.length > 1 && (
              <div data-vk-etapa-todos="1" style={{ minWidth: 220, flex: "0 1 280px", marginLeft: "auto",
                ...(typeof window !== "undefined" && window.innerWidth < 640 ? { flex: "1 1 100%", marginLeft: 0 } : {}) }}>
                <SelectBusca style={{ ...S.input, padding: "6px 10px", fontSize: 12 }} value=""
                  onChange={(v) => { if (v) setF((p) => ({ ...p, itens: (p.itens || []).map((x) => ({ ...x, etapa: v, etapaDaUltima: null, etapaEscolhida: true })) })); }}
                  placeholder="Procurar etapa…"
                  opcoes={(typeof opcoesDeEtapaDoLancamento === "function" ? opcoesDeEtapaDoLancamento(null, "Mesma etapa para todos…")
                    : [{ valor: "", rotulo: "Mesma etapa para todos…" }]
                      .concat(etapasDaObra.map((e) => ({ valor: e.id, rotulo: e.nome || e.titulo || e.id }))))} />
              </div>
            )}
            {itensDoCusto.filter((x) => !x.insumoCodigo && x.sugestao && x.sugestao.codigo).length > 1 && (
              <button type="button" style={{ ...S.btnSec, marginLeft: itensDoCusto.length > 1 ? 0 : "auto", padding: "4px 10px", fontSize: 11.5, color: "#0474f4",
                borderColor: "rgba(4,116,244,0.4)" }} onClick={aceitarSugestoes}>
                ✓ aceitar as {itensDoCusto.filter((x) => !x.insumoCodigo && x.sugestao && x.sugestao.codigo).length} sugestões
              </button>
            )}
          </div>

          {!itensDoCusto.length && (
            <div data-vk-custo-unico="1" style={{ display: "grid", gap: 10, marginBottom: 10, alignItems: "end",
              gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
              <div style={{ minWidth: 0 }}>
                <div style={S.rot}>Etapa da obra</div>
                <SelectBusca style={S.input} value={etapaUnicaEfetiva || ""}
                  onChange={(v) => setF((p) => ({ ...p, etapaUnica: v, etapaUnicaAprendida: null }))}
                  placeholder="Procurar etapa…"
                  opcoes={typeof opcoesDeEtapaDoLancamento === "function" ? opcoesDeEtapaDoLancamento(null, "— escolha a etapa —")
                    : [{ valor: "", rotulo: "— escolha a etapa —" }]
                    .concat(etapasDaObra.map((e) => ({ valor: e.id, rotulo: e.nome || e.titulo || e.id })))} />
                {f.etapaUnicaAprendida && f.etapaUnica === f.etapaUnicaAprendida.etapa && (
                  <div data-vk-etapa-aprendida="fornecedor" style={{ fontSize: 11, color: "#1e40af", marginTop: 4, lineHeight: 1.4 }}>
                    tudo o que este fornecedor vendeu foi para esta etapa ({f.etapaUnicaAprendida.vezes} {f.etapaUnicaAprendida.vezes === 1 ? "lançamento" : "lançamentos"}) — confira
                  </div>
                )}
              </div>
              <div style={{ fontSize: 12, color: "#4b5563", lineHeight: 1.45, paddingBottom: 4 }}>
                Pagamento único: <b style={{ color: "#111827" }}>{efDinheiro(efValorDoCampo(f.valor))}</b> inteiro nesta etapa
                {nomeContaObra ? <>, conta <b style={{ color: "#111827" }}>{nomeContaObra}</b></> : null}
                {padraoConta.etapa && etapaUnicaEfetiva === padraoConta.etapa ? <>, grupo <b style={{ color: "#111827" }}>{padraoConta.grupoMaterial}</b> (o padrão da conta)</> : null}.
                Compra de vários itens? Detalhe item a item.
              </div>
            </div>
          )}

          {itensDoCusto.map((it, i) => {
            const bruto = efBrutoDoItem(it);
            return (
              <div key={it.id || i} style={{ display: "grid", gap: 8, marginBottom: 10, paddingBottom: 10,
                borderBottom: i < itensDoCusto.length - 1 ? "1px solid rgba(38,36,33,0.08)" : "none",
                gridTemplateColumns: "1fr" }}>
                <div style={{ display: "grid", gap: 8,
                  gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", alignItems: "end" }}>
                  <div style={{ minWidth: 0, gridColumn: "1 / -1" }}>
                    <div style={S.rot}>Item do catálogo</div>
                    {typeof CampoItemDoCatalogo === "function" ? (
                      <CampoItemDoCatalogo codigo={it.insumoCodigo} descricao={it.descricao} unidade={it.unidade}
                        insumos={insumos} aoEscolher={(ins) => porInsumo(i, ins.codigo || ins.id, ins)}
                        aoCadastrar={aoCadastrarInsumo}
                        aoLimpar={() => mexerItem(i, { insumoCodigo: "" })} />
                    ) : (
                      <SelectBusca style={S.input} value={it.insumoCodigo}
                        onChange={(v) => porInsumo(i, v)}
                        placeholder="Procurar no catálogo…"
                        opcoes={[{ valor: "", rotulo: it.descricao || "— escolha o material —" }].concat(opcoesInsumo)} />
                    )}
                    {/* O que veio do papel: a aposta do catálogo a um toque, e
                        o texto da loja à vista — é ele que vira apelido. */}
                    {!it.insumoCodigo && it.sugestao && it.sugestao.codigo && (
                      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 6, fontSize: 12 }}>
                        <span style={{ color: "#4b5563" }}>Parece <b style={{ color: "#111827" }}>{it.sugestao.nome || it.sugestao.codigo}</b></span>
                        <button type="button" style={{ ...S.btnSec, padding: "3px 10px", fontSize: 11.5, color: "#0474f4", borderColor: "rgba(4,116,244,0.4)" }}
                          onClick={() => porInsumo(i, it.sugestao.codigo)}>✓ é este</button>
                      </div>
                    )}
                    {it.textoLido && (
                      <div style={{ fontSize: 11, color: "#9ca3af", marginTop: 4 }}>
                        na nota: “{it.textoLido}”{!it.insumoCodigo && !(it.sugestao && it.sugestao.codigo) ? " — não achei no catálogo; escolha ou cadastre acima" : ""}
                      </div>
                    )}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={S.rot}>Quantidade</div>
                    {/* número em português: vírgula no decimal, ponto no milhar —
                        o leitor do papel entrega 6.55, e era assim que aparecia */}
                    <CampoNumeroBR estilo={S.input} valor={it.quantidade} casas={0} maxCasas={4} placeholder="0"
                      aoMudar={(v) => mexerQtdOuPreco(i, { quantidade: v })} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={S.rot}>Unidade</div>
                    <CampoUnidadeDoItem valor={efUnidadeDaLista(it.unidade, unidadesLista)} estilo={S.input}
                      unidades={unidadesLista}
                      insumo={it.insumoCodigo ? (insumos || []).find((m) => m && m.codigo === it.insumoCodigo) : null}
                      quantidade={it.quantidade} unitario={it.unitario}
                      aoConverter={(c, info) => { mexerItem(i, { unidade: c.unidade, quantidade: c.quantidade, unitario: c.unitario, convertido: null });
                        if (info && info.fator > 0) lembrarConversao(i, info.daLoja, info.fator); }}
                      aoTrocarNome={(div) => { mexerItem(i, { unidade: div.doCatalogo, convertido: null }); lembrarConversao(i, div.daLoja, 1); }}
                      aoMudar={(v) => mexerItem(i, { unidade: v, convertido: null })} />
                    {(() => {
                      const naLista = efUnidadeDaLista(it.unidade, unidadesLista), daNota = String(it.unidadeDaNota || it.unidade || "").trim();
                      if (!daNota || naLista === daNota || it.convertido) return null;
                      return naLista
                        ? <div data-vk-unidade-da-nota="1" style={{ fontSize: 11, color: "#6b7280", marginTop: 3 }}>na nota: {daNota}</div>
                        : <div data-vk-unidade-fora="1" style={{ fontSize: 11, color: "#b45309", marginTop: 3, lineHeight: 1.35 }}>na nota: <b>{daNota}</b> — não existe no catálogo; escolha uma unidade da lista</div>;
                    })()}
                    {it.convertido && (
                      <div data-vk-unidade-aprendida="1" style={{ fontSize: 11, color: "#166534", marginTop: 4, lineHeight: 1.45,
                        background: "#f0fdf4", border: "1px solid rgba(21,128,61,0.25)", borderRadius: 8, padding: "6px 8px" }}>
                        ✓ na nota: {String(it.convertido.quantidade).replace(".", ",")} {it.convertido.de}
                        {it.convertido.fator === 1 ? ` — ${it.convertido.de} é ${it.convertido.para}, como da última vez`
                          : ` — convertido como da última vez (1 ${String(it.convertido.para).replace(/s$/, "")} = ${String(it.convertido.fator).replace(".", ",")} ${it.convertido.de})`}
                        {" · "}
                        <button type="button" onClick={() => desfazerConversao(i)}
                          style={{ background: "none", border: "none", padding: 0, color: "#166534", cursor: "pointer", fontFamily: "inherit", fontSize: 11, textDecoration: "underline" }}>desfazer</button>
                      </div>
                    )}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={S.rot}>Preço unitário</div>
                    <CampoNumeroBR estilo={S.input} valor={it.unitario} casas={2} maxCasas={4} placeholder="0,00"
                      aoMudar={(v) => mexerQtdOuPreco(i, { unitario: v })} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={S.rot}>Total do item</div>
                    <div style={{ ...S.input, background: "#f9fafb", fontVariantNumeric: "tabular-nums",
                      display: "flex", alignItems: "center", minHeight: 36 }}>{efDinheiro(bruto)}</div>
                  </div>
                  {(() => {
                    const insEt = it.insumoCodigo ? (insumos || []).find((m) => m && (m.codigo === it.insumoCodigo || m.id === it.insumoCodigo)) : null;
                    const pedePav = typeof faltaPavimento === "function" && faltaPavimento(insEt, it.etapa);
                    return (
                      <div style={{ minWidth: 0 }}>
                        <div style={{ ...S.rot, color: pedePav ? "#b45309" : S.rot.color }}>{pedePav ? "Etapa — escolha o pavimento" : "Etapa"}</div>
                        <SelectBusca style={pedePav ? { ...S.input, borderColor: "#f59e0b" } : S.input} value={it.etapa}
                          onChange={(v) => mexerItem(i, { etapa: v, etapaDaUltima: null, etapaEscolhida: true })}
                          placeholder={pedePav ? "Térreo, Pav 1 ou Pav 2…" : "Procurar etapa…"}
                          opcoes={typeof opcoesDeEtapaDoLancamento === "function" ? opcoesDeEtapaDoLancamento(insEt, "— escolha a etapa —")
                            : [{ valor: "", rotulo: "— escolha a etapa —" }]
                            .concat(etapasDaObra.map((e) => ({ valor: e.id, rotulo: e.nome || e.titulo || e.id })))} />
                        {it.etapaDaUltima && it.etapa === it.etapaDaUltima.etapa && (
                          <div data-vk-etapa-aprendida="1" style={{ fontSize: 11, color: "#1e40af", marginTop: 4, lineHeight: 1.4 }}>
                            {it.etapaDaUltima.por === "fornecedor"
                              ? `tudo o que este fornecedor vendeu foi para esta etapa (${it.etapaDaUltima.vezes} ${it.etapaDaUltima.vezes === 1 ? "lançamento" : "lançamentos"})`
                              : it.etapaDaUltima.vezes > 1 ? `este item foi sempre para esta etapa (${it.etapaDaUltima.vezes} compras)` : "como na única compra anterior deste item"} — confira
                          </div>
                        )}
                      </div>
                    );
                  })()}
                  <div style={{ minWidth: 0, display: "flex", alignItems: "flex-end" }}>
                    <button type="button" style={{ ...S.btnSec, color: "#dc2626" }}
                      onClick={() => tirarItem(i)}>Tirar</button>
                  </div>
                </div>
              </div>
            );
          })}

          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginTop: 4 }}>
            <button type="button" style={S.btnSec} onClick={novoItem}>{itensDoCusto.length ? "+ item" : "Detalhar em itens"}</button>
            {/* os itens que o papel trouxe e não estão na lista (ela já tinha
                coisa escrita quando o papel foi lido): um clique traz */}
            {lida && (lida.lidos || []).length > 0 && !itensDoCusto.some((x) => x && x.textoLido) && (
              <button type="button" data-vk-itens-do-papel style={{ ...S.btnSec, color: "#0474f4" }}
                onClick={() => setF((p) => ({ ...p, itens: (p.itens || []).filter((x) => !itemDoCustoEmBranco(x)).concat(lida.lidos) }))}>
                Trazer {lida.lidos.length === 1 ? "o item" : `os ${lida.lidos.length} itens`} do papel
              </button>
            )}
            {resumoCusto && resumoCusto.itens > 0 && (
              <div style={{ fontSize: 12, color: "#4b5563" }}>
                soma dos itens <b style={{ color: "#111827" }}>{efDinheiro(resumoCusto.bruto)}</b>
                {" · "}pago <b style={{ color: "#111827" }}>{efDinheiro(resumoCusto.pago)}</b>
              </div>
            )}
          </div>

          {/* A diferença entre a soma e o que saiu do banco: para baixo é
              desconto e se rateia; para cima é item faltando, e aí não se
              grava — inventar custo que o papel não tem é pior que travar. */}
          {resumoCusto && resumoCusto.itens > 0 && resumoCusto.desconto >= 0.005 && (
            <div style={{ fontSize: 12, color: "#1e3a5f", marginTop: 8, padding: "8px 10px", borderRadius: 10,
              border: "1px solid rgba(4,116,244,0.3)", background: "#eef5ff" }}>
              A soma passa o pago em <b>{efDinheiro(resumoCusto.desconto)}</b> — entra como desconto,
              espalhado nos itens na proporção de cada um. É o mesmo rateio do pedido da loja.
            </div>
          )}
          {resumoCusto && resumoCusto.itens > 0 && resumoCusto.falta >= 0.005 && (
            <div style={{ fontSize: 12, color: "#b45309", marginTop: 8, padding: "8px 10px", borderRadius: 10,
              border: "1px solid rgba(245,158,11,0.45)", background: "#fffbeb" }}>
              Faltam <b>{efDinheiro(resumoCusto.falta)}</b> para fechar com o que saiu do banco —
              falta item. O que falta não pode virar desconto.
            </div>
          )}
        </div>
      )}

      {/* Lançando "Material" num empreendimento, do outro lado isso se chama
          "Construção". Quem fecha o mês precisa saber disso ANTES de gravar,
          senão vai procurar a vassoura pelo nome errado no extrato. */}
      {naObra && (
        <div style={{ fontSize: 12, lineHeight: 1.5, padding: "10px 12px", borderRadius: 10,
          border: "1px solid rgba(4,116,244,0.35)", background: "#eef5ff", color: "#1e3a5f" }}>
          {!obraAlvo ? (
            <>Escolha o cliente e a obra: este custo nasce na obra, e é de lá que ele atravessa para o extrato do escritório.</>
          ) : destinoDoCusto && destinoDoCusto.conta && estornoNaObra ? (
            <span data-vk-estorno-obra="1">
              <b>Estorno.</b> Dinheiro que entrou no banco numa conta de custo da obra: entra em <b>{(obraAlvo.nome || "obra")}</b> como
              <b> − {efDinheiro(Math.abs(efValorDoCampo(f.valor)))}</b> em <b>{nomeContaObra || "a conta"}</b>, abatendo o custo (na etapa escolhida),
              e no extrato do escritório como estorno em <b>{destinoDoCusto.conta}</b> — entrada, como no banco.
            </span>
          ) : destinoDoCusto && destinoDoCusto.conta && naPermuta ? (
            <span data-vk-destino-permuta="1">
              Entra em <b>{(obraAlvo.nome || "obra")}</b> como custo. No escritório, fora da conta: <b>{destinoDoCusto.conta}</b> e,
              no mesmo valor, a receita dos serviços dados em troca ({servicosDaPermuta.length ? servicosDaPermuta.map((x) => nomeDoServicoDaPermuta(x.servico)).join(", ") : "marque os serviços acima"}). Nada sai do banco, e o fechamento não procura no extrato.
            </span>
          ) : destinoDoCusto && destinoDoCusto.conta ? (
            <>
              Entra em <b>{(obraAlvo.nome || "obra")}</b> como custo, e aparece no extrato do
              escritório como <b>{destinoDoCusto.conta}</b> — um valor só, lido dos dois lados.
              A competência sai da data do pagamento.
            </>
          ) : (
            <>
              Entra em <b>{(obraAlvo.nome || "obra")}</b> como custo, mas <b>não</b> atravessa para o
              extrato do escritório:{" "}
              {destinoDoCusto && destinoDoCusto.modo === "clientePaga"
                ? "esta obra está marcada como “cliente paga direto”, então o dinheiro não passa pela conta do escritório."
                : "esta conta não tem correspondência no plano do escritório."}
            </>
          )}
        </div>
      )}
      {saldoReservaCli > 0 && (
        <label data-vk-paga-reserva="1" style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 12.5, lineHeight: 1.5, cursor: "pointer",
          color: "#1e3a8a", background: "#eff6ff", border: "1px solid rgba(4,116,244,0.3)", borderRadius: 10, padding: "9px 11px" }}>
          <input type="checkbox" checked={pagarDaReserva} onChange={(e) => setPagarDaReserva(e.target.checked)} style={{ marginTop: 3, accentColor: "#0474f4", flexShrink: 0 }} />
          <span>
            <b>Pagar da reserva da engenharia</b> — este cliente tem <b>{efDinheiro(saldoReservaCli)}</b> guardados. O custo do engenheiro já entrou em
            Parceiros quando o projeto foi recebido; o pagamento sai da reserva, sem contar o custo de novo.
            {excedeReserva > 0 && <> Passa da reserva: <b>{efDinheiro(saldoReservaCli)}</b> saem dela e só <b>{efDinheiro(excedeReserva)}</b> entram como custo novo em Parceiros.</>}
          </span>
        </label>
      )}
      {saidaNaReserva && passaDaReserva > 0 && (
        <div data-vk-reserva-teto="1" style={{ fontSize: 12.5, lineHeight: 1.5, color: "#1e3a8a", background: "#eff6ff",
          border: "1px solid rgba(4,116,244,0.3)", borderRadius: 10, padding: "9px 11px" }}>
          A reserva da engenharia deste cliente tem <b>{efDinheiro(saldoDaReservaNaSaida)}</b>: só isso sai dela; os{" "}
          <b>{efDinheiro(passaDaReserva)}</b> que passam entram como custo em Parceiros.
        </div>
      )}
      {iguaisNaObra.length > 0 && (
        <div data-vk-dobro-obra="1" style={{ fontSize: 12.5, color: "#92400e", background: "#fffbeb", border: "1px solid rgba(180,83,9,0.3)",
          borderRadius: 10, padding: "9px 11px", lineHeight: 1.5 }}>
          <b>Já está na obra.</b> {(obraAlvo && obraAlvo.nome) || "A obra"} já tem {iguaisNaObra.length === 1 ? "esta conta paga" : iguaisNaObra.length + " contas pagas"} de{" "}
          <b>{efDinheiro(efValorDoCampo(f.valor))}</b>, sem lançamento no escritório:{" "}
          {iguaisNaObra.slice(0, 3).map((a) => `${a.fonte.descricao || "conta"} (${String(a.fonte.data || "").split("-").reverse().join("/")})`).join(", ")}.
          {" "}Se é o mesmo pagamento, cancele e use <b>“Ligar à obra”</b> na linha do extrato — lançar aqui criaria o custo duas vezes.
          <label style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 6, cursor: "pointer", color: "#374151" }}>
            <input type="checkbox" data-vk-outro-pagamento checked={outroPagamento} onChange={(e) => setOutroPagamento(e.target.checked)} />
            É outro pagamento — lançar mesmo assim
          </label>
        </div>
      )}
      {/* O comprovante fica guardado no lançamento. Não é obrigatório: a
          linha do extrato vale por si — mas a conciliação de daqui a um ano
          vai querer o papel junto. */}
      <div>
        <div style={S.rot}>
          Documentos — nota fiscal, comprovante, boleto (opcional)
        </div>
        {typeof CampoDocumentos === "function" ? (
          <CampoDocumentos
            anexos={anexosDaTransacao(f)}
            categoria="comprovante_pagamento"
            lendo={lendoComprov}
            aoLerPdf={lerPapel}
            aoLerOutro={lerPapel}
            leFoto={iaDisponivel !== false}
            progresso={progresso}
            rotuloLendo="Lendo o papel…"
            aceita="application/pdf,image/*,.xml,text/xml,application/xml,.txt,text/plain,.eml,.html"
            aoMudar={(lista) => setF((p) => { const novo = comAnexos(p, lista);
              // tirou a nota do parcelamento: a parcela volta a ser o valor da linha
              if (p.totalDaNota && anexosDaTransacao(p).some((a) => a && a.notaParcelada) && !lista.some((a) => a && a.notaParcelada)) novo.totalDaNota = 0;
              if (!lista.length) { setDivergencia(null); setErroAnexo(""); setPapelRecusado(null); recusadoRef.current = null; }
              // tirou uma das notas da soma: refaz a conta com as que ficaram
              // (a nota que veio por XML não fica na lista de anexos e continua valendo)
              const igual = (a, b) => (a.numero && b.numero ? String(a.numero) === String(b.numero) : Number(a.valor) === Number(b.valor));
              notasLidasRef.current = notasLidasRef.current.filter((n) => n.xml || lista.some((a) => a && igual(a, n)));
              const partes = lista.filter((a) => a && a.parteDaSoma && Number(a.valor) > 0).concat(notasLidasRef.current.filter((n) => n.xml && n.parteDaSoma));
              const linhaS = efValorDoCampo(p.valor);
              setSomaNotas(partes.length && linhaS > 0 ? { soma: Math.round(partes.reduce((t, a) => t + Number(a.valor), 0) * 100) / 100, linha: linhaS, n: partes.length } : null);
              return novo; })}
            onErro={setErroAnexo} />
        ) : null}
        {erroAnexo && <div style={{ fontSize: 12, color: "#b45309", marginTop: 6 }}>{erroAnexo}</div>}
        {avisosLidos.map((x, k) => <div key={k} style={{ fontSize: 12, color: "#b45309", marginTop: 6 }}>{x}</div>)}
        {papelRecusado && (
          <div data-vk-papel-recusado="1" style={{ fontSize: 12.5, color: "#991b1b", background: "#fef2f2", border: "1px solid rgba(185,28,28,0.3)",
            borderRadius: 10, padding: "9px 11px", marginTop: 6, lineHeight: 1.5 }}>
            <b>Este papel não bate com a linha — ainda não anexei.</b>{" "}
            {papelRecusado.rotulo ? papelRecusado.rotulo + " de " : "Ele é de "}<b>{efDinheiro(papelRecusado.valor)}</b>
            {papelRecusado.favorecido ? <> para <b>{papelRecusado.favorecido}</b></> : ""}
            {papelRecusado.data ? ` (${typeof dataDoDiaBR === "function" ? dataDoDiaBR(papelRecusado.data) : papelRecusado.data})` : ""}
            ; a linha é de <b>{efDinheiro(papelRecusado.valorDaLinha)}</b>.{" "}
            {papelRecusado.motivo === "estoura" && papelRecusado.somaAntes > 0
              ? <>Com as notas já anexadas ({efDinheiro(papelRecusado.somaAntes)}) a soma passaria a {efDinheiro(papelRecusado.somaAntes + papelRecusado.valor)}, acima da linha.</>
              : papelRecusado.motivo === "papel" ? "Não parece nota, pedido ou cupom de compra." : "O valor é maior que o da linha."}
            {" "}Pode ser de outro pagamento — confira.
            <div style={{ marginTop: 8, display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" data-vk-contabilizar-mesmo-assim="1" onClick={() => contabilizarRecusadoMesmoAssim(false)}
                style={{ background: "#fff", border: "1px solid rgba(185,28,28,0.4)", borderRadius: 8, padding: "5px 10px", fontSize: 12.5, color: "#991b1b", cursor: "pointer", fontFamily: "inherit", fontWeight: 600 }}>
                Contabilizar mesmo assim
              </button>
              {papelRecusado.motivo === "maior" && f.extratoId && (
                <button type="button" data-vk-nota-em-parcelas="1" onClick={notaPagaEmParcelas}
                  style={{ background: "#0474f4", border: "1px solid #0474f4", borderRadius: 8, padding: "5px 10px", fontSize: 12.5, color: "#fff", cursor: "pointer", fontFamily: "inherit", fontWeight: 600 }}>
                  É a nota inteira, paga em {Math.max(2, Math.round((Number(papelRecusado.valor) || 0) / (Number(papelRecusado.valorDaLinha) || 1)))} parcelas
                </button>
              )}
              {papelRecusado.motivo !== "papel" && (
                <button type="button" data-vk-contabilizar-com-desconto="1" onClick={() => contabilizarRecusadoMesmoAssim(true)}
                  style={{ background: "#fff", border: "1px solid rgba(185,28,28,0.4)", borderRadius: 8, padding: "5px 10px", fontSize: 12.5, color: "#991b1b", cursor: "pointer", fontFamily: "inherit", fontWeight: 600 }}>
                  Contabilizar e lançar a diferença como desconto
                </button>
              )}
              <button type="button" data-vk-anexar-mesmo-assim="1" onClick={anexarRecusadoMesmoAssim}
                style={{ background: "none", border: "none", padding: "5px 2px", fontSize: 12, color: "#6b7280", cursor: "pointer", textDecoration: "underline", fontFamily: "inherit" }}>
                Só anexar, sem contar na soma (nota paga em parcelas)
              </button>
            </div>
          </div>
        )}
        {somaNotas && (() => {
          const falta = Math.round((somaNotas.linha - somaNotas.soma) * 100) / 100, fechou = Math.abs(falta) <= Math.max(1, somaNotas.linha * 0.01);
          const desc = descontoDasNotas(somaNotas.soma, somaNotas.linha);
          const botaoDesc = { background: "#fff", border: "1px solid currentColor", borderRadius: 8, padding: "4px 10px", fontSize: 12.5, color: "inherit", cursor: "pointer", fontFamily: "inherit", fontWeight: 600, marginTop: 6 };
          if (desc && f.descontoDasNotas) return (
            <div data-vk-soma-notas="1" data-vk-desconto-notas="1" style={{ fontSize: 12.5, color: "#047857", background: "#ecfdf5", border: "1px solid #a7f3d0", borderRadius: 10, padding: "9px 11px", marginTop: 6, lineHeight: 1.5 }}>
              <b>{somaNotas.n} nota{somaNotas.n > 1 ? "s" : ""} somando {efDinheiro(somaNotas.soma)}</b>; o pago foi {efDinheiro(somaNotas.linha)}.{" "}
              Fechou: a diferença de <b>{efDinheiro(desc)}</b> entra como desconto{naObra ? ", espalhado nos itens na proporção de cada um" : ""}.
              {somaNotas.outroFornecedor && <div style={{ marginTop: 4, color: "#92400e" }}>A última nota tem outro CNPJ de emitente — confira se é deste pagamento.</div>}
              <div><button type="button" data-vk-tirar-desconto="1" onClick={() => set("descontoDasNotas", false)}
                style={{ background: "none", border: "none", padding: "4px 0 0", fontSize: 12, color: "#6b7280", cursor: "pointer", textDecoration: "underline", fontFamily: "inherit" }}>
                Não é desconto — desfazer
              </button></div>
            </div>
          );
          const pedeDesc = desc ? (
            <div><button type="button" data-vk-lancar-desconto="1" style={botaoDesc} onClick={() => set("descontoDasNotas", true)}>
              Lançar a diferença ({efDinheiro(desc)}) como desconto
            </button></div>
          ) : null;
          if (!fechou && falta < 0) return (
            <div data-vk-soma-notas="1" style={{ fontSize: 12.5, color: "#92400e", background: "#fffbeb", border: "1px solid #fde68a", borderRadius: 10, padding: "9px 11px", marginTop: 6, lineHeight: 1.5 }}>
              <b>{somaNotas.n} notas somando {efDinheiro(somaNotas.soma)}</b> — passa {efDinheiro(-falta)} do valor da linha ({efDinheiro(somaNotas.linha)}). Contabilizado como você pediu; confira se todas são deste pagamento.
              {pedeDesc}
            </div>
          );
          return (
            <div data-vk-soma-notas="1" style={{ fontSize: 12.5, color: fechou ? "#047857" : "#92400e", background: fechou ? "#ecfdf5" : "#fffbeb", border: `1px solid ${fechou ? "#a7f3d0" : "#fde68a"}`,
              borderRadius: 10, padding: "9px 11px", marginTop: 6, lineHeight: 1.5 }}>
              <b>{somaNotas.n} nota{somaNotas.n > 1 ? "s" : ""} somando {efDinheiro(somaNotas.soma)}</b> de {efDinheiro(somaNotas.linha)} desta linha.{" "}
              {fechou ? (Math.abs(falta) >= 0.01 ? `Fechou (diferença de ${efDinheiro(Math.abs(falta))}, juros ou desconto).` : "Fechou certinho.")
                : somaNotas.semMais ? <>Faltam <b>{efDinheiro(falta)}</b>, sem nota{naObra ? " — entrou como um item “Sem nota”: escolha a etapa dele" : " — fica registrado na descrição"}.</>
                : lendoComprov ? <>Faltam <b>{efDinheiro(falta)}</b> — lendo o próximo papel…</>
                : (
                  <span data-vk-tem-mais-nota="1">
                    Faltam <b>{efDinheiro(falta)}</b> para fechar com a linha. <b>Tem mais alguma nota ou pedido deste pagamento?</b> Arraste aqui em cima — pode ser vários de uma vez.
                    <span style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 6 }}>
                      <button type="button" data-vk-nao-tem-mais="1" onClick={naoTemMaisNota}
                        style={{ background: "#fff", border: "1px solid #d97706", borderRadius: 8, padding: "4px 10px", fontSize: 12.5, color: "#92400e", cursor: "pointer", fontFamily: "inherit", fontWeight: 600 }}>
                        Não tem mais — {efDinheiro(falta)} sem nota
                      </button>
                    </span>
                  </span>
                )}
              {somaNotas.outroFornecedor && <div style={{ marginTop: 4, color: "#92400e" }}>A última nota tem outro CNPJ de emitente — confira se é deste pagamento.</div>}
              {pedeDesc}
            </div>
          );
        })()}
        {divergencia && (
          <div style={{ fontSize: 12, color: "#b45309", marginTop: 6, lineHeight: 1.45 }}>
            O papel não bate com esta linha:
            {divergencia.valor ? ` ele diz ${efDinheiro(divergencia.valor)}` : ""}
            {divergencia.data ? ` ${divergencia.valor ? "e" : "ele diz"} pago em ${typeof dataDoDiaBR === "function" ? dataDoDiaBR(divergencia.data) : divergencia.data}` : ""}
            {divergencia.favorecido ? ` (para ${divergencia.favorecido})` : ""}.
            Confira se é o papel desta linha do extrato.
          </div>
        )}
      </div>
      {lida && (
        <div style={{ fontSize: 12, lineHeight: 1.5, padding: "8px 10px", borderRadius: 10, background: "#fff",
          border: "1px solid rgba(38,36,33,0.12)", color: "#374151" }}>
          {somaNotas && somaNotas.n > 1 && (
            <div data-vk-lida-varias style={{ marginBottom: 2 }}>
              <b style={{ color: "#111827" }}>{somaNotas.n} notas somadas{f.documento ? " (" + f.documento + ")" : ""}</b>
              {" · " + efDinheiro(somaNotas.soma)}
              {lida.itens ? ` · ${lida.itens} ${lida.itens === 1 ? "item" : "itens"} no total, ${lida.casados} no catálogo` : ""}
              <span style={{ color: "#9ca3af" }}> — última lida:</span>
            </div>
          )}
          <b style={{ color: "#111827" }}>
            {lida.rotulo || rotuloDoPapelLido(lida.papel, entradaNoForm)}{lida.papel.numeroNota || lida.papel.numeroPedido ? " " + (lida.papel.numeroNota || lida.papel.numeroPedido) : ""}
          </b>
          {(lida.papel.fantasia || lida.papel.lidoComo) ? " · " + (lida.papel.fantasia || lida.papel.lidoComo) : ""}
          {lida.papel.cnpj ? " · " + String(lida.papel.cnpj).replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5") : ""}
          {lida.papel.emitido ? (lida.rotulo === "Cheque" || /^Comprovante/.test(lida.rotulo || "") ? " · de " : " · emitida ") + lida.papel.emitido.split("-").reverse().join("/") : ""}
          {lida.papel.valor ? " · " + efDinheiro(lida.papel.valor) : ""}
          {Number(lida.papel.desconto) > 0 ? ` (desconto ${efDinheiro(lida.papel.desconto)})` : ""}
          {lida.itens && !(somaNotas && somaNotas.n > 1) ? ` · ${lida.itens} ${lida.itens === 1 ? "item" : "itens"}, ${lida.casados} no catálogo` : ""}
          <span style={{ color: "#9ca3af" }}> — lido {lida.origem === "xml" ? "do XML" : lida.origem === "ia" ? "pela IA" : "pelo leitor do VICKE"}</span>
          {lida.cadastro ? <span style={{ color: "#0474f4" }}> · fornecedor {lida.cadastro.nome}</span>
            : (lida.papel.lidoComo && !entradaNoForm && !f.fornecedorId && !novoPrest && (<>
              <span data-vk-fornecedor-fora-do-cadastro style={{ color: "#b45309" }}> · fornecedor fora do cadastro — escolha em Fornecedor ou</span>
              <button type="button" style={{ background: "none", border: "none", padding: 0, marginLeft: 6, fontSize: 12, color: "#0474f4",
                cursor: "pointer", textDecoration: "underline", fontFamily: "inherit" }}
                onClick={() => { setErroPrest(""); setNovoPrest({ nome: efNomesDoPapel(lida.papel)[0] || lida.papel.fantasia || lida.papel.lidoComo, categoria: "Loja / Comércio",
                  cnpjCpf: lida.papel.cnpj || "" }); }}>
                + cadastrar {efNomesDoPapel(lida.papel)[0] || lida.papel.fantasia || lida.papel.lidoComo}
              </button>
            </>))}
        </div>
      )}
      {!naObra && !entradaNoForm && (f.itens || []).length > 0 && (
        <div style={{ fontSize: 12, lineHeight: 1.5, padding: "8px 10px", borderRadius: 10,
          border: "1px solid rgba(4,116,244,0.3)", background: "#eef5ff", color: "#1e3a5f", display: "grid", gap: 6 }}>
          <div>
            <b>{f.itens.length} {f.itens.length === 1 ? "item" : "itens"} na nota</b>
            {": " + f.itens.slice(0, 4).map((x) => x.descricao).join(" · ") + (f.itens.length > 4 ? " …" : "")}.
            {" "}Se for material de obra, escolha a obra: o custo entra nela por etapa, item a item, com o catálogo.
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
            {obrasCitadas.map((o) => (
              <button key={o.id} type="button" style={{ ...S.btnSec, padding: "4px 10px", fontSize: 12, color: "#0474f4",
                borderColor: "rgba(4,116,244,0.4)" }} onClick={() => escolherObra(o)}>{o.nome}</button>
            ))}
            <div style={{ minWidth: 200, flex: "1 1 200px" }}>
              <SelectBusca style={S.input} value=""
                onChange={(v) => escolherObra((obras || []).find((o) => o && o.id === v))}
                placeholder="Procurar obra…"
                opcoes={[{ valor: "", rotulo: obrasCitadas.length ? "outra obra…" : "escolher a obra…" }]
                  .concat((obras || []).filter((o) => o && o.nome).map((o) => ({ valor: o.id, rotulo: o.nome })))} />
            </div>
          </div>
        </div>
      )}
      {noCartao && planoCartao.length > 0 && (
        <div style={{ fontSize: 12, color: "#4b5563" }}>
          Cai nas faturas de <b>{planoCartao.map((x) => `${mesAnoPorExtenso(x.competencia)} (${efDinheiro(x.valor)})`).join(" · ")}</b>.
          {" "}{naObra ? "O custo da obra é integral nesta data;" : "A compra conta na conta escolhida;"} o
          extrato do escritório recebe quando você fechar a fatura, em Cartões.
        </div>
      )}
      {liberado && (
        <div data-vk-mes-liberado="1" style={{ fontSize: 12, color: "#166534" }}>
          🔓 Liberado com a senha de liberação para lançar em {efMesPorExtenso(liberado)} — o mês continua fechado para todo o resto.
        </div>
      )}
      {pedindoSenha && (
        <JanelaSenhaMesFechado mes={pedindoSenha} aoCancelar={() => setPedindoSenha("")}
          aoConfirmar={() => { const mes = pedindoSenha; setPedindoSenha("");
            setF((p) => ({ ...p, liberadoNoMesFechado: { mes, em: new Date().toISOString() } })); }} />
      )}
      {tentou && todosErros.length > 0 && (
        <div style={{ fontSize: 12, color: "#b91c1c" }}>
          {todosErros.join(" · ")}
          {mesQueTrava && todosErros.some((e) => /já está fechado/.test(e)) && (podeLiberarMes ? (
            <button type="button" data-vk-liberar-mes="1" onClick={() => setPedindoSenha(mesQueTrava)}
              style={{ ...S.btnSec, marginLeft: 10, padding: "4px 10px", fontSize: 12 }}>
              🔒 Lançar mesmo assim (senha de liberação)
            </button>
          ) : (
            <span data-vk-liberar-so-admin="1" style={{ marginLeft: 8, color: "#6b7280" }}>Só o administrador pode lançar em mês fechado.</span>
          ))}
          {/* A trava de cliente e obra fica no pé; a saída dela (obra
              encerrada) mora lá em cima, junto dos campos. O atalho fica aqui,
              onde o olho já está. */}
          {podeObraAntiga && !obraAntiga && todosErros.some((e) => /Informe o cliente|Informe a obra/.test(e)) && (
            <button type="button" data-vk-obra-encerrada-atalho="1"
              onClick={() => setF((p) => ({ ...p, obraEncerrada: true, clienteId: "", obraId: "" }))}
              style={{ background: "none", border: "none", padding: 0, marginLeft: 8, fontSize: 12, color: "#0474f4",
                cursor: "pointer", textDecoration: "underline", fontFamily: "inherit" }}>
              É obra encerrada / ajuste de obra antiga?
            </button>
          )}
        </div>
      )}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", alignItems: "center" }}>
        {atalhos && <span style={{ fontSize: 11, color: "#9ca3af", marginRight: "auto" }}>Enter lança · Esc fecha</span>}
        <button style={EF_ESTILO.btnSec} onClick={aoCancelar}>Cancelar</button>
        <button style={EF_ESTILO.btn} onClick={salvar}>{rotuloSalvar || "Salvar"}</button>
      </div>
    </div>
  );
}

// A aba inteira. O extrato é o que se olha todo dia; a lista é onde se
// lança; a importação é a porta de entrada do histórico da planilha.

// Painel de entrada do Financeiro: o mês corrente em quatro números.
// Sem abas e sem botões — quem quiser detalhe vai pelo menu lateral.
function ResumoEscritorioPainel({ resumo, quantidade, aoVerExtrato }) {
  const S = EF_ESTILO;
  if (!resumo) {
    return (
      <div style={{ ...S.card, textAlign: "center", color: "#6b7280", fontSize: 13 }}>
        Nenhum lançamento ainda. Traga o histórico em <strong>Importar</strong>, no menu ao lado.
      </div>
    );
  }
  const anterior = resumo.mesAnterior ? efMesPorExtenso(resumo.mesAnterior).split(" de ")[0] : "";
  const comparacao = (v) => {
    if (v == null || !anterior) return "";
    const p = Math.round(Math.abs(v) * 100);
    if (!p) return `no mesmo nível de ${anterior}`;
    return `${p}% ${v > 0 ? "acima" : "abaixo"} de ${anterior}`;
  };
  const cartao = (rotulo, valor, apoio, destaque) => (
    <div key={rotulo} style={{ ...S.card, display: "grid", gap: 2 }}>
      <div style={{ fontSize: 10.5, textTransform: "uppercase", letterSpacing: .5, color: "#6b7280" }}>{rotulo}</div>
      <div style={{ fontSize: destaque ? 26 : 20, fontWeight: 700, marginTop: 2, fontVariantNumeric: "tabular-nums",
        color: destaque ? "#0474f4" : "#262421" }}>{valor}</div>
      <div style={{ fontSize: 11.5, color: "#6b7280" }}>{apoio}</div>
    </div>
  );
  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div>
        <div style={{ fontSize: 15, fontWeight: 700 }}>{efMesPorExtenso(resumo.mes).replace(/^./, (c) => c.toUpperCase())}</div>
        <div style={{ fontSize: 12.5, color: "#6b7280", marginTop: 2 }}>
          {quantidade} lançamentos no histórico
          {resumo.futuro ? ` · já inclui competências até ${efMesPorExtenso(resumo.futuro.ate, true)}` : ""}
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 12 }}>
        {cartao("Saldo do extrato", efDinheiro(resumo.saldo), `fechamento de ${efMesPorExtenso(resumo.mes, true)}`, true)}
        {cartao("Receitas do mês", efDinheiro(resumo.receitas), comparacao(resumo.variacao.receitas) || "projetos, gestão, comissões")}
        {cartao("Despesas do mês", efDinheiro(resumo.despesas), comparacao(resumo.variacao.despesas) || "custo do escritório")}
        {cartao("Resultado do mês", efDinheiro(resumo.resultado), comparacao(resumo.variacao.resultado) || "antes das retiradas")}
      </div>
      <div style={{ ...S.card, display: "flex", flexWrap: "wrap", gap: 16, alignItems: "center", fontSize: 12.5, color: "#4b5563" }}>
        <span>Retiradas no mês: <strong style={{ color: "#262421" }}>{efDinheiro(resumo.retiradas)}</strong></span>
        {resumo.futuro && (
          <span>Saldo previsto até {efMesPorExtenso(resumo.futuro.ate, true)}: <strong style={{ color: "#262421" }}>{efDinheiro(resumo.futuro.saldo)}</strong></span>
        )}
        {aoVerExtrato && (
          <button onClick={aoVerExtrato} style={{ ...S.btnSec, marginLeft: "auto" }}>Ver o extrato completo</button>
        )}
      </div>
    </div>
  );
}



// Quadro dos empreendimentos: quanto já foi investido em cada um e o que
// sobrou quando vendeu. Enquanto não vende, resultado não existe — é imóvel
// parado, não lucro nem prejuízo.
function EmpreendimentosQuadro({ data, lancs, aoFiltrar }) {
  const S = EF_ESTILO;
  const lista = empreendimentosDoData(data);
  // Investido de cada empreendimento: uma conta só por mudança dos dados,
  // não a cada desenho do painel (cada tecla no formulário redesenha tudo).
  const contas = useMemo(() => {
    const m = new Map();
    for (const c of lista) {
      // "Em andamento" desmarcado no cadastro = empreendimento fechado.
      const r0 = resultadoEmpreendimento(lancs, c.id, { concluido: c.ativo === false });
      const inv = investidoDoEmpreendimento(c, (data || {}).obras || [], lancs);
      m.set(c.id, { r0, inv });
    }
    return m;
    // lancs é refeito a cada desenho (filtro de data.lancamentos): a chave é
    // o próprio data, que só muda quando algo é gravado
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);
  if (!lista.length) return null;
  return (
    <div style={{ display: "grid", gap: 6 }}>
      <div style={{ fontSize: 13, fontWeight: 700 }}>Empreendimentos</div>
      <div style={S.quadro}>
        <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 12.5 }}>
          <thead>
            <tr>
              {["Empreendimento", "Investido", "Recebido em vendas", "Resultado", ""].map((h, i) => (
                <th key={i} style={{ textAlign: i === 0 || i === 4 ? "left" : "right", padding: "8px 12px",
                  fontSize: 11, color: "#6b7280", fontWeight: 600, borderBottom: "1px solid rgba(38,36,33,0.12)" }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lista.map((c) => {
              const { r0, inv } = contas.get(c.id);
              // o resultado da venda é contra o custo inteiro, não só o que passou pela conta
              const r = { ...r0, investido: inv.total, resultado: r0.resultado == null ? null : efCentavos(r0.vendido - inv.total) };
              return (
                <tr key={c.id} style={{ borderTop: "1px solid rgba(38,36,33,0.06)" }}>
                  <td style={{ padding: "7px 12px" }}>{c.nome}</td>
                  <td style={{ padding: "7px 12px", textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
                    {efDinheiro(r.investido)}
                    {inv.foraDaConta !== 0 && (
                      <div data-vk-investido-partes style={{ fontSize: 11, color: "#6b7280", marginTop: 2, lineHeight: 1.35 }}>
                        <span style={{ whiteSpace: "nowrap" }}>{efDinheiro(inv.pelaConta)} pela conta</span>{" · "}
                        <span style={{ whiteSpace: "nowrap" }}>{efDinheiro(inv.foraDaConta)} por fora</span>
                      </div>
                    )}
                  </td>
                  <td style={{ padding: "7px 12px", textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
                    {r.recebido ? efDinheiro(r.recebido) : "—"}
                  </td>
                  <td style={{ padding: "7px 12px", textAlign: "right", fontVariantNumeric: "tabular-nums",
                    color: r.resultado == null ? "#6b7280" : "#0474f4" }}>
                    {r.resultado != null ? efDinheiro(r.resultado)
                      : (r.parcial ? "venda em curso" : "em andamento")}
                  </td>
                  <td style={{ padding: "5px 12px" }}>
                    {aoFiltrar && <button style={S.btnSec} onClick={() => aoFiltrar(c.id)}>Ver lançamentos</button>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div style={{ fontSize: 11.5, color: "#6b7280" }}>
        Investido é o custo da obra inteira: o que passou pela conta do escritório mais o que foi pago na obra por fora
        (cartão, boleto de outra conta) e ainda não tem lançamento aqui. O investido não entra no resultado do mês. Enquanto houver unidade por vender, o que entra é
        recebimento, não lucro — o resultado é apurado quando você desmarca “Em andamento” no cadastro.
      </div>
    </div>
  );
}

// Projetos ganhos com parcela ainda por receber: o "a receber" do
// escritório. Some sozinho quando a parcela é recebida pela fila do extrato.
function ProjetosAReceberQuadro({ data, lancs, aoReceber }) {
  const S = EF_ESTILO;
  const [abrindo, setAbrindo] = useState("");      // orcId|numero da parcela com o formulário aberto
  const [dia, setDia] = useState("");
  const [valor, setValor] = useState("");
  const [erro, setErro] = useState("");
  const pend = parcelasDosProjetos((data || {}).orcamentosProjeto, (data || {}).clientes, lancs)
    .filter((p) => !p.recebida).sort((a, b) => String(a.data).localeCompare(String(b.data)));
  if (!pend.length) return null;
  const hoje = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const abrir = (p) => {
    setAbrindo(p.orcId + "|" + p.numero); setErro("");
    setDia(p.data && p.data <= hoje ? p.data : hoje);
    setValor(efCentavos(p.valor).toFixed(2).replace(".", ","));
  };
  const confirmar = (p) => {
    const r = aoReceber ? aoReceber(p, dia, valor) : { erro: "Indisponível." };
    if (r && r.erro) { setErro(r.erro); return; }
    setAbrindo(""); setErro("");
  };
  const total = efCentavos(pend.reduce((t, p) => t + p.valor, 0));
  const td = { padding: "7px 12px", fontSize: 12.5 };
  return (
    <div data-vk-a-receber style={{ display: "grid", gap: 6 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 6 }}>
        <div style={{ fontSize: 13, fontWeight: 700 }}>Projetos a receber</div>
        <div style={{ fontSize: 12, color: "#4b5563" }}>{pend.length} parcela{pend.length > 1 ? "s" : ""} · <b>{efDinheiro(total)}</b></div>
      </div>
      <div style={S.quadro}>
        {pend.map((p, i) => {
          const vencida = p.data && p.data < hoje;
          return (
            <div key={p.orcId + "|" + p.numero} style={{ display: "flex", flexWrap: "wrap", gap: "4px 12px", alignItems: "center",
              borderTop: i ? "1px solid rgba(38,36,33,0.06)" : "none", ...td }}>
              <div style={{ flex: "1 1 220px", minWidth: 0 }}>
                <div>{p.cliente || "—"}{p.referencia ? <span style={{ color: "#6b7280" }}> · {p.referencia}</span> : null}</div>
                <div style={{ fontSize: 11.5, color: "#6b7280" }}>
                  {p.rotulo.charAt(0).toUpperCase() + p.rotulo.slice(1)}{p.eng > 0 ? ` · ${efDinheiro(p.eng)} é engenharia (custo de parceiro, guardado na reserva)` : ""}
                </div>
              </div>
              <div style={{ display: "flex", gap: 14, alignItems: "baseline", marginLeft: "auto" }}>
                <div style={{ fontSize: 12, color: vencida ? "#b91c1c" : "#6b7280", whiteSpace: "nowrap" }}>
                  {p.data ? (vencida ? "venceu " : "vence ") + p.data.split("-").reverse().join("/") : "sem data"}
                </div>
                <div style={{ fontVariantNumeric: "tabular-nums", fontWeight: 600, whiteSpace: "nowrap", minWidth: 100, textAlign: "right" }}>{efDinheiro(p.valor)}</div>
                {aoReceber && abrindo !== p.orcId + "|" + p.numero && (
                  <button type="button" data-vk-receber-parcela onClick={() => abrir(p)}
                    style={{ ...S.btnSec, padding: "5px 12px", fontSize: 12 }}>Receber</button>
                )}
              </div>
              {abrindo === p.orcId + "|" + p.numero && (
                <div data-vk-receber-form style={{ flexBasis: "100%", display: "flex", flexWrap: "wrap", gap: 8, alignItems: "flex-end", paddingTop: 6 }}>
                  <label style={{ display: "grid", gap: 3 }}>
                    <span style={{ fontSize: 10.5, textTransform: "uppercase", letterSpacing: .5, color: "#6b7280" }}>Dia em que entrou</span>
                    <input type="date" value={dia} max={hoje} onChange={(e) => setDia(e.target.value)}
                      style={{ ...S.input, padding: "6px 10px", width: 160 }} />
                  </label>
                  <label style={{ display: "grid", gap: 3 }}>
                    <span style={{ fontSize: 10.5, textTransform: "uppercase", letterSpacing: .5, color: "#6b7280" }}>Valor recebido</span>
                    <input inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)}
                      style={{ ...S.input, padding: "6px 10px", width: 130 }} />
                  </label>
                  <button type="button" data-vk-receber-confirmar onClick={() => confirmar(p)}
                    style={{ ...S.btn, padding: "7px 14px", fontSize: 12.5 }}>Lançar recebimento</button>
                  <button type="button" onClick={() => { setAbrindo(""); setErro(""); }}
                    style={{ ...S.btnSec, padding: "7px 14px", fontSize: 12.5 }}>Cancelar</button>
                  {erro && <div style={{ flexBasis: "100%", fontSize: 12, color: "#b91c1c" }}>{erro}</div>}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div style={{ fontSize: 11.5, color: "#6b7280" }}>
        Vem dos orçamentos marcados como Ganho. Recebeu? “Receber” lança a parcela em Receita de projetos
        {" "}(com a parte da engenharia na reserva). Quem traz o extrato do banco também pode receber por lá — “✓ Receber parcela”.
      </div>
    </div>
  );
}

// ── Painel do financeiro ────────────────────────────────────────
// A tela de entrada: filtro em cima, os números do recorte no meio e o
// caminho para lançar, ver o extrato e fechar o mês.
function EFSeletor({ rotulo, valor, aoTrocar, opcoes }) {
  return (
    <label style={{ display: "grid", gap: 3 }}>
      <span style={{ fontSize: 10.5, textTransform: "uppercase", letterSpacing: .5, color: "#6b7280" }}>{rotulo}</span>
      <Selecao value={valor} onChange={(e) => aoTrocar(e.target.value)}
        style={{ ...EF_ESTILO.input, padding: "7px 10px", minWidth: 130, cursor: "pointer" }}>
        {opcoes.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
      </Selecao>
    </label>
  );
}

function PainelFinanceiroEscritorio({ lancs, linhas, fechamentos, filtro, aoFiltrar, aoIr, dadosDoPainel, aoReceberParcela }) {
  const S = EF_ESTILO;
  const anos = [...new Set((linhas || []).map((l) => l.mes.slice(0, 4)))].sort();
  const doFiltro = filtrarLancamentosEscritorio(lancs, filtro);
  // o resultado olha a fatura aberta nas compras; a lista continua com uma linha
  const r = resumoDoPeriodoEscritorio(filtrarLancamentosEscritorio(lancamentosParaResultado(lancs), filtro));
  const unidade = UNIDADES_NEGOCIO.find((u) => u.id === filtro.unidadeId);

  // Saldo do extrato: é do banco inteiro, então só faz sentido sem recorte
  // de unidade. Mostra o saldo do último mês dentro do período filtrado.
  const dentro = (linhas || []).filter((l) => {
    const [a, m] = l.mes.split("-");
    if (filtro.ano && a !== filtro.ano) return false;
    if (filtro.mes && m !== filtro.mes) return false;
    return true;
  });
  const fim = dentro.length ? dentro[dentro.length - 1] : null;
  const fechadoAte = ultimoMesFechado(fechamentos);

  const periodo = filtro.mes
    ? efMesPorExtenso(`${filtro.ano || anos[anos.length - 1]}-${filtro.mes}`)
    : (filtro.ano ? `ano de ${filtro.ano}` : "todo o histórico");

  const cartao = (rotulo, valor, apoio, destaque) => (
    <div key={rotulo} style={{ ...S.card, display: "grid", gap: 2 }}>
      <div style={{ fontSize: 10.5, textTransform: "uppercase", letterSpacing: .5, color: "#6b7280" }}>{rotulo}</div>
      <div style={{ fontSize: destaque ? 24 : 19, fontWeight: 700, marginTop: 2, fontVariantNumeric: "tabular-nums",
        color: destaque ? "#0474f4" : "#262421" }}>{valor}</div>
      <div style={{ fontSize: 11.5, color: "#6b7280" }}>{apoio}</div>
    </div>
  );

  const porGrupo = GRUPOS_ESCRITORIO
    .map((g) => ({ grupo: g, contas: r.contas.filter((c) => c.grupo === g.id) }))
    .filter((b) => b.contas.length);

  return (
    <div style={{ display: "grid", gap: 14 }}>
      {/* Filtro + caminhos */}
      <div style={{ ...S.card, display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}>
        <EFSeletor rotulo="Ano" valor={filtro.ano} aoTrocar={(v) => aoFiltrar({ ...filtro, ano: v })}
          opcoes={[["", "Todos"], ...anos.map((a) => [a, a])]} />
        <EFSeletor rotulo="Mês" valor={filtro.mes} aoTrocar={(v) => aoFiltrar({ ...filtro, mes: v })}
          opcoes={[["", "Todos"], ...Array.from({ length: 12 }, (_, i) => {
            const m = String(i + 1).padStart(2, "0");
            return [m, efMesPorExtenso(`2000-${m}`).split(" de ")[0].replace(/^./, (c) => c.toUpperCase())];
          })]} />
        <EFSeletor rotulo="Unidade de negócio" valor={filtro.unidadeId} aoTrocar={(v) => aoFiltrar({ ...filtro, unidadeId: v })}
          opcoes={[["", "Todas"], ...UNIDADES_NEGOCIO.map((u) => [u.id, u.nome])]} />
        <div style={{ marginLeft: "auto", display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button style={S.btnSec} onClick={() => aoIr("base")}>Base de dados</button>
          <button style={S.btnSec} onClick={() => aoIr("extrato")}>Extrato</button>
          <button style={S.btn} onClick={() => aoIr("fechamento")}>Fechamento</button>
        </div>
      </div>

      {!doFiltro.length ? (
        <>
          <div style={{ ...S.card, textAlign: "center", color: "#6b7280", fontSize: 13 }}>
            Nenhum lançamento em {periodo}{unidade ? ` para ${unidade.nome}` : ""}.
          </div>
          {/* O a receber não depende de haver lançamento: o escritório que
              ainda não lançou nada (ou não traz extrato) é justamente quem
              precisa receber a primeira parcela por aqui. */}
          <ProjetosAReceberQuadro data={dadosDoPainel} lancs={lancs} aoReceber={aoReceberParcela} />
        </>
      ) : (
        <>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
            <div style={{ fontSize: 15, fontWeight: 700 }}>
              {periodo.replace(/^./, (c) => c.toUpperCase())}{unidade ? ` · ${unidade.nome}` : ""}
            </div>
            <div style={{ fontSize: 12.5, color: "#6b7280" }}>
              {r.quantidade} lançamentos
              {fechadoAte ? ` · fechado até ${efMesPorExtenso(fechadoAte, true)}` : " · nenhum mês fechado ainda"}
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(185px, 1fr))", gap: 12 }}>
            {!unidade && fim
              ? cartao("Saldo do extrato", efDinheiro((saldosDoPeDoExtrato(linhas, fechamentos)[fim.mes] || { banco: fim.saldoExtrato }).banco), `conta corrente · ${efMesPorExtenso(fim.mes, true)}`, true)
              : cartao("Movimento no período", efDinheiro(r.receitas + r.entradasGestao + r.vendasEmpreendimento),
                  "entradas — o saldo do banco não se divide por unidade", true)}
            {cartao("Receitas", efDinheiro(r.receitas), "projetos, gestão, comissões")}
            {cartao("Despesas", efDinheiro(r.despesas), "custo do escritório")}
            {cartao("Resultado", efDinheiro(r.resultado), "antes das retiradas")}
            {cartao("Retiradas", efDinheiro(r.retiradas), "sócios e empréstimos")}
            {(r.entradasGestao || r.saidasGestao) ? cartao("Dinheiro de cliente",
              efDinheiro(Math.abs(r.saldoGestao)),
              `entrou ${efDinheiro(r.entradasGestao)} · saiu ${efDinheiro(r.saidasGestao)}`) : null}
            {(r.investimentoEmpreendimento || r.vendasEmpreendimento) ? cartao("Empreendimento",
              efDinheiro(r.vendasEmpreendimento - r.investimentoEmpreendimento),
              `investido ${efDinheiro(r.investimentoEmpreendimento)} · vendido ${efDinheiro(r.vendasEmpreendimento)}`) : null}
          </div>

          {/* Conferência em dia: a régua do fechamento, vista todo dia. */}
          {(() => {
            const emFoco = filtro.mes ? `${filtro.ano || anos[anos.length - 1]}-${filtro.mes}` : (fim ? fim.mes : "");
            if (!emFoco) return null;
            const c = conferenciaDoMes(lancs, emFoco);
            if (!c.total) return null;
            const pronto = !c.pendentes;
            return (
              <div style={{ ...S.card, display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap", fontSize: 12.5, color: "#4b5563" }}>
                <span>Conferência de {efMesPorExtenso(emFoco, true)}:{" "}
                  <strong style={{ color: pronto ? "#0474f4" : "#262421" }}>{c.conferidos} de {c.total}</strong> no extrato do banco</span>
                {!pronto && <span>falta conferir {efDinheiro(c.valorPendente)}</span>}
                <div style={{ flex: 1, minWidth: 120, height: 5, borderRadius: 3, background: "#eef2f7", overflow: "hidden" }}>
                  <div style={{ width: `${Math.round((c.conferidos / c.total) * 100)}%`, height: "100%", background: "#0474f4" }} />
                </div>
                <button style={S.btnSec} onClick={() => aoIr("fechamento", emFoco)}>
                  {pronto ? "Fechar o mês" : "Continuar conferindo"}
                </button>
              </div>
            );
          })()}

          <EmpreendimentosQuadro data={dadosDoPainel} lancs={lancs}
            aoFiltrar={() => aoFiltrar({ ...filtro, unidadeId: "empreendimento" })} />

          <ProjetosAReceberQuadro data={dadosDoPainel} lancs={lancs} aoReceber={aoReceberParcela} />

          <div style={S.quadro}>
            <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 12.5 }}>
              <tbody>
                {porGrupo.map((b) => (
                  <Fragment key={b.grupo.id}>
                    <tr>
                      <td colSpan={2} style={{ padding: "8px 12px", fontWeight: 700, background: "#f5f7fa",
                        borderTop: "1px solid rgba(38,36,33,0.12)" }}>{b.grupo.titulo}</td>
                    </tr>
                    {b.contas.map((c) => (
                      <tr key={c.contaId} style={{ borderTop: "1px solid rgba(38,36,33,0.06)" }}>
                        <td style={{ padding: "7px 12px", color: "#4b5563" }}>{c.sinal < 0 ? "− " : "+ "}{c.nome}</td>
                        <td style={{ padding: "7px 12px", textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{efDinheiro(c.valor)}</td>
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}


// Barra do mapa de colunas: mostra o que foi reconhecido e deixa corrigir.
// Reconhecer errado em silêncio é pior do que perguntar.
function MapaDeColunas({ mapa, aoCorrigir }) {
  const S = EF_ESTILO;
  if (!mapa) return null;
  const campos = [["data", "Data"], ["valor", "Valor"], ["debito", "Débito"], ["credito", "Crédito"],
    ["historico", "Histórico"], ["complemento", "Complemento"], ["documento", "Documento"]];
  const largura = Math.max(mapa.cabecalho.length, ...mapa.perfis.map((_, i) => i + 1));
  const opcoes = [["", "—"]].concat(Array.from({ length: largura }, (_, i) =>
    [String(i), `${String.fromCharCode(65 + i)}${mapa.cabecalho[i] ? " · " + mapa.cabecalho[i] : ""}`]));
  const duvidoso = campos.some(([k]) => mapa.colunas[k] != null && (mapa.confianca[k] != null && mapa.confianca[k] < 0.3));
  return (
    <div style={{ ...S.card, display: "grid", gap: 10 }}>
      <div style={{ fontSize: 12.5, color: "#4b5563" }}>
        {mapa.lembrado
          ? "Reconheci este formato de outras vezes."
          : "Reconheci as colunas pelo conteúdo do arquivo."}
        {duvidoso ? " Confira as que ficaram em dúvida." : " Se alguma estiver trocada, corrija aqui."}
      </div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        {campos.filter(([k]) => mapa.colunas[k] != null || ["data", "valor", "historico"].includes(k)).map(([k, r]) => (
          <label key={k} style={{ display: "grid", gap: 3 }}>
            <span style={{ fontSize: 10.5, textTransform: "uppercase", letterSpacing: .5, color: "#6b7280" }}>{r}</span>
            <Selecao value={mapa.colunas[k] == null ? "" : String(mapa.colunas[k])}
              onChange={(e) => aoCorrigir(k, e.target.value === "" ? null : Number(e.target.value))}
              style={{ ...S.input, padding: "7px 10px", minWidth: 150, cursor: "pointer",
                borderColor: (mapa.confianca[k] != null && mapa.confianca[k] < 0.3) ? "#f59e0b" : "rgba(38,36,33,0.18)" }}>
              {opcoes.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
            </Selecao>
          </label>
        ))}
      </div>
    </div>
  );
}

// A conferência contra o extrato: as duas filas que o fechamento precisa.
// ── A fila do extrato ───────────────────────────────────────────
// O que veio no banco e ainda não está na base, lançado ali mesmo: clicar na
// linha abre o formulário embaixo dela, já com data, valor e competência do
// fechamento; gravar tira a linha da fila e abre a seguinte. A linha igual à
// do mês passado vai num clique; várias iguais (tarifas) vão de uma vez.
function FilaDoExtrato({ linhas, naoLancar, fila, ocupado }) {
  const S = EF_ESTILO;
  const [aberto, setAberto] = useState("");
  const [formMesmoAssim, setFormMesmoAssim] = useState({});   // linha com cara de fatura que a pessoa diz não ser
  const [motivo, setMotivo] = useState({});      // id → por que não foi direto
  // id → a opção (conta) escolhida entre as que a linha igual já teve
  const [escolhaDaLinha, setEscolhaDaLinha] = useState({});
  const [marcados, setMarcados] = useState({});
  const [contaLote, setContaLote] = useState("");
  const [erroLote, setErroLote] = useState("");
  const [verIgnorados, setVerIgnorados] = useState(false);
  const [transferindo, setTransferindo] = useState("");   // linha escolhendo a outra conta
  // No "Tudo", as linhas de cada conta e de cada cartão vêm juntas: a conta
  // principal, as outras contas, depois os cartões; dentro de cada um, pela data.
  const nomeDoGrupo = (m) => (fila.meioDaLinha ? ((fila.meioDaLinha(m) || {}).nome || "") : "");
  const lista = (linhas || []).filter((m) => m && m.id).map((m, i) => ({ m, i }))
    .sort((a, b) => !fila.meioDaLinha ? a.i - b.i
      : ((a.m._cartao ? 2 : a.m._meio === CONTA_BANCARIA_PRINCIPAL ? 0 : 1) - (b.m._cartao ? 2 : b.m._meio === CONTA_BANCARIA_PRINCIPAL ? 0 : 1))
        || nomeDoGrupo(a.m).localeCompare(nomeDoGrupo(b.m), "pt-BR")
        || String(a.m.data || "").localeCompare(String(b.m.data || ""))
        || a.i - b.i)
    .map((x) => x.m);
  const ids = lista.map((m) => m.id);
  const proximaDe = (id) => { const k = ids.indexOf(id); return ids[k + 1] || ids[k - 1] || ""; };
  const dataBR = (d) => String(d || "").slice(0, 10).split("-").reverse().join("/");
  const escolhidos = lista.filter((m) => marcados[m.id]);
  const totalLote = escolhidos.reduce((s, m) => s + Math.abs(Number(m.valor) || 0), 0);
  // A conta do lote segue o lado do dinheiro: saída só oferece despesa,
  // entrada só receita. Misturado, oferece tudo.
  const lados = new Set(escolhidos.map((m) => (Number(m.valor) < 0 ? -1 : 1)));
  const contasLote = contasDoLancamento("escritorio", {}).escritorio.filter((c) => {
    const g = grupoEscritorio(c.grupo);
    return lados.size !== 1 || !g || g.sinal === [...lados][0];
  });

  function transferir(m, outra) {
    if (aberto === m.id) setAberto(proximaDe(m.id));
    Promise.resolve(fila.transferir(m, outra)).catch(console.error);
  }
  // Do formulário, segue para a próxima linha; do "Lançar assim", não abre nada.
  function lancar(m, l, seguir) {
    const prox = proximaDe(m.id);
    if (fila.lancar(l) === false) return;
    setMarcados((x) => { const n = { ...x }; delete n[m.id]; return n; });
    setMotivo((x) => { const n = { ...x }; delete n[m.id]; return n; });
    if (seguir) setAberto(prox);
  }
  function rapido(m) {
    const r = fila.rapido(m);
    if (r && r.lancamento) { lancar(m, r.lancamento, false); return; }
    setMotivo((x) => ({ ...x, [m.id]: (r && r.erro) || "" }));
    setAberto(m.id);
  }
  // Uma das contas por que a linha igual já passou: lança direto com ela;
  // se faltar algo, abre o formulário já com ela escolhida.
  function escolherOpcao(m, op) {
    const r = fila.escolher ? fila.escolher(m, op) : null;
    if (r && r.lancamento) { lancar(m, r.lancamento, false); return; }
    setEscolhaDaLinha((x) => ({ ...x, [m.id]: op }));
    setMotivo((x) => ({ ...x, [m.id]: (r && r.erro) || "" }));
    setAberto(m.id);
  }
  function lancarLote() {
    setErroLote("");
    if (!contaLote) { setErroLote("Escolha a conta."); return; }
    const r = fila.lancarVarias(escolhidos, contaLote, "escritorio");
    if (r && r.erro) { setErroLote(r.erro); return; }
    if (escolhidos.some((m) => m.id === aberto)) setAberto("");
    setMarcados({}); setContaLote("");
  }
  function marcarTudo(v) {
    setMarcados(v ? Object.fromEntries(ids.map((id) => [id, true])) : {});
  }
  // As que já têm classificação pronta (a mesma do mês passado, e que valida
  // sozinha): todas de uma vez, numa gravada só.
  // as que têm o par na outra conta: transferência, não lançamento
  const comPar = fila.parTransferencia ? lista.map((m) => ({ m, par: fila.parTransferencia(m) })).filter((x) => x.par) : [];
  const idsComPar = new Set(comPar.map((x) => x.m.id));
  const prontas = lista.filter((m) => { if (idsComPar.has(m.id)) return false; const r = fila.rapido(m); return r && r.lancamento && !r.lancamento.naObra && !r.lancamento.ligarObra && !r.lancamento.aporteDeInvestidor && !r.lancamento.recebimentoExtras && !r.lancamento.ligarCartao && !r.lancamento.fecharFaturaDaLinha && !r.lancamento.baixarParcela && !r.lancamento.receberVenda && !r.lancamento.baixarNaObra; });
  function lancarSugeridas() {
    setErroLote("");
    const r = fila.lancarSugeridas(prontas);
    if (r && r.erro) { setErroLote(r.erro); return; }
    if (prontas.some((m) => m.id === aberto)) setAberto("");
    setMarcados({});
  }

  const dinheiro = (m) => (
    <span style={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", fontWeight: 600,
      color: Number(m.valor) < 0 ? "#262421" : "#0474f4" }}>
      {efDinheiro(Math.abs(Number(m.valor) || 0))}
      <span style={{ fontSize: 10.5, fontWeight: 500, color: "#9ca3af", marginLeft: 5 }}>{Number(m.valor) < 0 ? "saída" : "entrada"}</span>
    </span>
  );

  return (
    <div style={{ display: "grid", gap: 8 }}>
      {lista.length > 0 && (
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <div style={{ fontSize: 13, fontWeight: 700 }}>Falta lançar</div>
          <div style={{ fontSize: 12, color: "#6b7280" }}>
            {lista.length} {lista.length === 1 ? "linha" : "linhas"} {fila.meioDaLinha ? "dos extratos e faturas" : "do banco"} · clique na linha para lançar
          </div>
          {comPar.length > 1 && (
            <button data-vk-transferir-pares="1" style={{ ...S.btnSec, padding: "5px 12px", fontSize: 12, color: "#0474f4", borderColor: "rgba(4,116,244,0.4)",
              opacity: ocupado ? .45 : 1 }} disabled={!!ocupado}
              onClick={() => Promise.resolve(fila.transferirPares(comPar)).catch(console.error)}>
              ⇄ Lançar as {comPar.length} transferências entre contas
            </button>
          )}
          {prontas.length > 1 && (
            <button style={{ ...S.btnSec, padding: "5px 12px", fontSize: 12, color: "#0474f4", borderColor: "rgba(4,116,244,0.4)",
              opacity: ocupado ? .45 : 1 }} disabled={!!ocupado} onClick={lancarSugeridas}>
              ✓ Lançar as {prontas.length} sugeridas
            </button>
          )}
          <label style={{ marginLeft: "auto", fontSize: 12, color: "#4b5563", display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
            <input type="checkbox" checked={escolhidos.length === lista.length && lista.length > 0}
              onChange={(e) => marcarTudo(e.target.checked)} />
            Marcar todas
          </label>
        </div>
      )}

      {erroLote && !escolhidos.length && <div style={{ fontSize: 12, color: "#b45309" }}>{erroLote}</div>}
      {escolhidos.length > 0 && (
        <div style={{ ...S.card, padding: 12, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap",
          borderColor: "rgba(4,116,244,0.35)", background: "#f7fbff" }}>
          <span style={{ fontSize: 12.5 }}>
            <b>{escolhidos.length}</b> {escolhidos.length === 1 ? "linha" : "linhas"} · {efDinheiro(totalLote)}
          </span>
          <Selecao style={{ ...S.input, width: "auto", minWidth: 200, flex: "1 1 200px", cursor: "pointer" }}
            value={contaLote} onChange={(e) => setContaLote(e.target.value)}>
            <option value="">— conta para todas —</option>
            {GRUPOS_ESCRITORIO.map((g) => {
              const doGrupo = contasLote.filter((c) => c.grupo === g.id);
              if (!doGrupo.length) return null;
              return <optgroup key={g.id} label={g.titulo}>
                {doGrupo.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </optgroup>;
            })}
          </Selecao>
          <button style={{ ...S.btn, opacity: ocupado ? .45 : 1 }} disabled={!!ocupado} onClick={lancarLote}>
            Lançar {escolhidos.length === 1 ? "a linha" : `as ${escolhidos.length}`}
          </button>
          <button style={S.btnSec} onClick={() => setMarcados({})}>Limpar</button>
          {erroLote && <div style={{ flexBasis: "100%", fontSize: 12, color: "#b45309" }}>{erroLote}</div>}
          <div style={{ flexBasis: "100%", fontSize: 11.5, color: "#6b7280" }}>
            Para o que é do escritório e não pede cliente — tarifa, água, aluguel. Cada linha vira um lançamento, já conferido.
          </div>
        </div>
      )}

      {lista.length > 0 && (
        <div style={{ ...S.quadro, overflow: "visible" }}>
          {lista.map((m, k) => {
            const sug = fila.sugestao(m);
            const contaSug = sug && sug.campos && sug.campos.contaId ? contaEscritorio(sug.campos.contaId) : null;
            const aberta = aberto === m.id;
            const par = fila.parTransferencia ? fila.parTransferencia(m) : null;
            // a linha da fatura do cartão é compra, não dinheiro entre contas
            const entreContas = !m._cartao && (!!par || pareceEntreContas(m.historico, fila.titular));
            const outrasContas = fila.outrasContasDe ? fila.outrasContasDe(m) : fila.outrasContas;
            const podeTransferir = !!fila.transferir && !m._cartao && outrasContas.length > 0;
            const meio = fila.meioDaLinha ? fila.meioDaLinha(m) : null;
            // o título do grupo, quando começa outra conta ou outro cartão
            const novoGrupo = !!(meio && meio.nome) && (k === 0 || nomeDoGrupo(lista[k - 1]) !== meio.nome || !!lista[k - 1]._cartao !== !!m._cartao);
            const doGrupo = novoGrupo ? lista.filter((x) => nomeDoGrupo(x) === meio.nome && !!x._cartao === !!m._cartao) : [];
            return (
              <Fragment key={m.id}>
              {novoGrupo && (
                <div data-vk-grupo-fila={meio.nome} style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap", padding: "9px 12px 7px",
                  background: meio.cartao ? "#fdf2f8" : "#eef5ff", borderTop: k ? "1px solid rgba(38,36,33,0.12)" : "none",
                  borderRadius: k ? 0 : "14px 14px 0 0" }}>
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: meio.cartao ? "#9d174d" : "#0474f4" }}>{meio.cartao ? "💳 " : ""}{meio.nome}</span>
                  <span style={{ fontSize: 11.5, color: "#6b7280" }}>
                    {doGrupo.length} {doGrupo.length === 1 ? "linha" : "linhas"} · {efDinheiro(efCentavos(doGrupo.reduce((t, x) => t + Math.abs(Number(x.valor) || 0), 0)))}
                  </span>
                </div>
              )}
              <div style={{ borderTop: k && !novoGrupo ? "1px solid rgba(38,36,33,0.08)" : "none",
                background: aberta ? "#f7fbff" : "transparent" }}>
                <div onClick={() => setAberto(aberta ? "" : m.id)}
                  style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "9px 12px", cursor: "pointer", flexWrap: "wrap" }}>
                  <input type="checkbox" checked={!!marcados[m.id]} onClick={(e) => e.stopPropagation()}
                    onChange={(e) => setMarcados((x) => ({ ...x, [m.id]: e.target.checked }))} style={{ marginTop: 3 }} />
                  <div style={{ fontSize: 12, color: "#6b7280", whiteSpace: "nowrap", paddingTop: 1 }}>{dataBR(m.data)}</div>
                  <div style={{ flex: "1 1 220px", minWidth: 0 }}>
                    <div style={{ fontSize: 12.5, color: "#262421", overflowWrap: "anywhere" }}>
                      {meio && meio.nome && (
                        <span data-vk-meio-da-linha={m._meio} style={{ display: "inline-block", fontSize: 10.5, fontWeight: 600, padding: "1px 7px", borderRadius: 999, marginRight: 6,
                          background: meio.cartao ? "#fdf2f8" : "#eef5ff", color: meio.cartao ? "#9d174d" : "#0474f4", verticalAlign: 1 }}>
                          {meio.cartao ? "💳 " : ""}{meio.nome}
                        </span>
                      )}
                      {m.historico || m.documento || "—"}
                      {m._cartao && m.de > 1 ? <span style={{ color: "#6b7280" }}> · parcela {m.parcela}/{m.de}</span> : null}
                    </div>
                    {par && (
                      <div data-vk-par-transferencia="1" style={{ fontSize: 11.5, color: "#0474f4", marginTop: 2, lineHeight: 1.4 }}>
                        ⇄ Transferência entre contas: {Number(m.valor) < 0 ? "entrou na conta" : "saiu da conta"} {par.conta.nome} em {dataBR(par.movimento.data)}
                        {par.lancamento ? <span style={{ color: "#b45309" }}> — lá está lançada como {(contaEscritorio(par.lancamento.contaId) || {}).nome || "outra conta"}; vira a outra ponta</span> : null}
                      </div>
                    )}
                    {entreContas && !contaSug && !par && (
                      <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 2 }}>
                        parece transferência entre contas suas — não entra no resultado
                      </div>
                    )}
                    {sug && sug.palpite && (
                      <div data-vk-palpite="1" style={{ fontSize: 11.5, color: "#6b7280", marginTop: 2 }}>
                        sugestão: <b style={{ color: "#374151" }}>{[
                          sug.campos.contaFonte === "obra" ? ((typeof PLANO_CONTAS !== "undefined" ? PLANO_CONTAS : []).find((x) => x.id === sug.campos.contaId) || {}).nome : (contaSug && contaSug.nome),
                          sug.campos.projeto, sug.campos.fornecedor].filter(Boolean).join(" · ")}</b>
                      </div>
                    )}
                    {sug && sug.estorno && !sug.bloqueio && (
                      <div data-vk-estorno-achado="1" style={{ fontSize: 11.5, color: "#047857", marginTop: 2 }}>
                        ↺ {(sug.motivos || [])[0]} — volta para a mesma conta, como estorno{sug.naObra ? ", no escritório e na obra" : ""}
                      </div>
                    )}
                    {sug && sug.parcelaProjeto && (
                      <div data-vk-parcela-projeto="1" style={{ fontSize: 11.5, color: "#0474f4", marginTop: 2 }}>
                        ⇠ {(sug.motivos || [])[0]} — {sug.parcelaProjeto.eng > 0
                          ? `${efDinheiro(Number(m.valor))} receita de projeto · ${efDinheiro(Math.min(sug.parcelaProjeto.eng, Number(m.valor)))} de engenharia em Parceiros, guardado na reserva`
                          : "receita de projeto"}
                      </div>
                    )}
                    {sug && sug.faturaDoCartao && (
                      <div data-vk-fatura-da-linha="1" style={{ fontSize: 11.5, color: sug.faturaDoCartao.exata ? "#0474f4" : "#b45309", marginTop: 2, lineHeight: 1.4 }}>
                        💳 {sug.faturaDoCartao.exata
                          ? `${(sug.motivos || [])[0]} — fecha a fatura ligada a este débito; no resultado, cada compra vai para a linha dela`
                          : sug.faturaDoCartao.arquivo
                            ? `fatura de ${mesAnoPorExtenso(sug.faturaDoCartao.competencia)} do ${sug.faturaDoCartao.cartao.nome}: o arquivo soma ${efDinheiro(sug.faturaDoCartao.arquivo.total)}${sug.faturaDoCartao.arquivo.bateComODebito ? " (igual a este débito)" : ""}, o VICKE ${efDinheiro(sug.faturaDoCartao.total)}`
                              + (sug.faturaDoCartao.arquivo.faltam ? ` — falta lançar ${sug.faturaDoCartao.arquivo.faltam === 1 ? "1 compra" : sug.faturaDoCartao.arquivo.faltam + " compras"} do arquivo (${efDinheiro(sug.faturaDoCartao.arquivo.valorFaltam)}), na fila abaixo` : "")
                              + (sug.faturaDoCartao.arquivo.soNoVicke ? ` — ${sug.faturaDoCartao.arquivo.soNoVicke} no VICKE não ${sug.faturaDoCartao.arquivo.soNoVicke === 1 ? "veio" : "vieram"} no arquivo (veja em Contas e cartões no mês)` : "")
                              + `; depois disso, este débito fecha a fatura`
                            : Math.abs(sug.faturaDoCartao.diferenca) < 0.01
                            ? `fatura de ${mesAnoPorExtenso(sug.faturaDoCartao.competencia)} do ${sug.faturaDoCartao.cartao.nome}: o VICKE soma igual a este débito, mas ainda não fecha — ${sug.faturaDoCartao.motivo || "falta conferir com o arquivo do banco"}`
                            : `parece a fatura de ${mesAnoPorExtenso(sug.faturaDoCartao.competencia)} do ${sug.faturaDoCartao.cartao.nome}, mas no VICKE ela soma ${efDinheiro(sug.faturaDoCartao.total)} (${sug.faturaDoCartao.diferenca > 0 ? "faltam" : "sobram"} ${efDinheiro(Math.abs(sug.faturaDoCartao.diferenca))}) — traga o arquivo da fatura para ver o que falta`}
                      </div>
                    )}
                    {sug && sug.parcelaAPagar && (
                      <div data-vk-parcela-a-pagar="1" style={{ fontSize: 11.5, color: "#0474f4", marginTop: 2, lineHeight: 1.4 }}>
                        📄 {(sug.motivos || [])[0]} — sai do A pagar e vira o lançamento desta linha
                      </div>
                    )}
                    {sug && sug.parcelaDaVenda && (
                      <div data-vk-parcela-da-venda="1" style={{ fontSize: 11.5, color: "#0474f4", marginTop: 2, lineHeight: 1.4 }}>
                        🏠 <b>Empreendimento {sug.parcelaDaVenda.obra.nome || "—"}</b> · {String((sug.motivos || [])[0] || "").replace((sug.parcelaDaVenda.obra.nome || "\u0000") + " · ", "")}
                        <div data-vk-destino-da-venda="1" style={{ color: "#374151", marginTop: 1 }}>
                          Ao receber: a parcela fica recebida em <b>Vendas do {sug.parcelaDaVenda.obra.nome || "empreendimento"}</b> e
                          entra no extrato do escritório em <b>{(contaEscritorio(sug.parcelaDaVenda.contaNoEscritorio) || {}).nome || "Venda de imóvel"}</b> (Empreendimento), ligada a esta linha.
                        </div>
                      </div>
                    )}
                    {sug && sug.parcelaDaObra && (
                      <div data-vk-parcela-da-obra="1" style={{ fontSize: 11.5, color: "#0474f4", marginTop: 2, lineHeight: 1.4 }}>
                        🧾 <b>{ehEmpreendimento(sug.parcelaDaObra.cliente) ? "Empreendimento" : "Obra"} {sug.parcelaDaObra.obra.nome || "—"}</b> · {(sug.motivos || [])[0]}
                        <div data-vk-destino-da-obra="1" style={{ color: "#374151", marginTop: 1 }}>
                          Ao dar baixa: {sug.parcelaDaObra.contas.length === 1 ? "a conta fica paga" : `as ${sug.parcelaDaObra.contas.length} contas desta parcela ficam pagas`} em {dataBR(m.data)} no <b>Contas a pagar da obra {sug.parcelaDaObra.obra.nome || ""}</b> e
                          {" "}entra{sug.parcelaDaObra.contas.length === 1 ? "" : "m"} no extrato do escritório em <b>{(contaEscritorio(sug.parcelaDaObra.destino) || {}).nome || "custo da obra"}</b>, ligada{sug.parcelaDaObra.contas.length === 1 ? "" : "s"} a esta linha — sem lançar de novo.
                        </div>
                      </div>
                    )}
                    {sug && sug.cartaoObra && (
                      <div data-vk-cartao-na-obra="1" style={{ fontSize: 11.5, color: "#0474f4", marginTop: 2 }}>
                        ⇄ {(sug.motivos || [])[0]} — vira compra no cartão em {sug.cartaoObra.parcelas}x, sem lançar de novo
                      </div>
                    )}
                    {sug && sug.jaNaObra && (
                      <div data-vk-ja-na-obra="1" style={{ fontSize: 11.5, color: "#0474f4", marginTop: 2 }}>
                        ⇄ {(sug.motivos || [])[0]} — liga as duas pontas, sem lançar de novo
                      </div>
                    )}
                    {sug && sug.estorno && sug.bloqueio && (
                      <div data-vk-estorno-sem-ligacao="1" style={{ fontSize: 11.5, color: "#b45309", marginTop: 2 }}>
                        ↺ {(sug.motivos || [])[0]}. {sug.bloqueio}
                      </div>
                    )}
                    {sug && sug.aporteInvestidor && (
                      <div data-vk-aporte-investidor="1" style={{ fontSize: 11.5, color: "#0474f4", marginTop: 2 }}>
                        💰 {(sug.motivos || [])[0]} — entra na conta do investidor e em Aportes de investidores (empreendimento)
                      </div>
                    )}
                    {contaSug && !(sug && (sug.palpite || sug.estorno || sug.parcelaProjeto || sug.parcelaAPagar || sug.parcelaDaVenda || sug.parcelaDaObra || sug.aporteInvestidor)) && (
                      <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 2 }}>
                        {sug.vezes > 1 ? `sempre assim (${sug.vezes} vezes)` : `como em ${dataBR(sug.de && sug.de.lancadoEm) || "lançamento anterior"}`}: <b style={{ color: "#374151" }}>{contaSug.nome}</b>
                        {sug.campos.cliente ? ` · ${sug.campos.cliente}` : ""}
                      </div>
                    )}
                    {sug && !contaSug && Array.isArray(sug.opcoes) && sug.opcoes.length > 0 && !m._cartao && !aberta
                      && !(sug.estorno || sug.parcelaProjeto || sug.parcelaAPagar || sug.parcelaDaVenda || sug.parcelaDaObra || sug.faturaDoCartao) && (
                      <div data-vk-opcoes-da-linha="1" onClick={(e) => e.stopPropagation()}
                        style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginTop: 4, fontSize: 11.5, color: "#6b7280" }}>
                        <span>esta linha já foi para contas diferentes:</span>
                        {sug.opcoes.map((op) => {
                          const c = contaEscritorio(op.contaId);
                          const nome = c ? c.nome : ((typeof PLANO_CONTAS !== "undefined" ? PLANO_CONTAS : []).find((x) => x.id === op.contaId) || {}).nome || op.contaId;
                          return (
                            <button key={op.contaId} type="button" data-vk-opcao-conta={op.contaId} disabled={!!ocupado}
                              onClick={(e) => { e.stopPropagation(); escolherOpcao(m, op); }}
                              style={{ ...S.btnSec, padding: "4px 10px", fontSize: 11.5, color: "#0474f4", borderColor: "rgba(4,116,244,0.4)", minHeight: 30 }}>
                              {nome}{op.campos.cliente ? ` · ${op.campos.cliente}` : ""} <span style={{ color: "#6b7280" }}>· {op.vezes}x</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  <div style={{ marginLeft: "auto", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end" }}>
                    {dinheiro(m)}
                    {sug && sug.faturaDoCartao && sug.faturaDoCartao.exata && !aberta ? (
                      <button data-vk-fechar-fatura-linha="1" style={{ ...S.btnSec, padding: "5px 10px", fontSize: 12, color: "#fff", background: "#0474f4", borderColor: "#0474f4" }}
                        disabled={!!ocupado}
                        onClick={(e) => { e.stopPropagation(); rapido(m); }}>✓ Fechar a fatura</button>
                    ) : sug && sug.parcelaAPagar && !aberta ? (
                      <button data-vk-baixar-parcela="1" style={{ ...S.btnSec, padding: "5px 10px", fontSize: 12, color: "#fff", background: "#0474f4", borderColor: "#0474f4" }}
                        disabled={!!ocupado}
                        onClick={(e) => { e.stopPropagation(); rapido(m); }}>✓ Baixar parcela</button>
                    ) : sug && sug.parcelaDaObra && !aberta ? (
                      <button data-vk-baixar-na-obra="1" style={{ ...S.btnSec, padding: "5px 10px", fontSize: 12, color: "#fff", background: "#0474f4", borderColor: "#0474f4" }}
                        disabled={!!ocupado}
                        onClick={(e) => { e.stopPropagation(); rapido(m); }}>✓ Dar baixa na obra</button>
                    ) : sug && sug.parcelaDaVenda && !aberta ? (
                      <button data-vk-receber-venda-linha="1" style={{ ...S.btnSec, padding: "5px 10px", fontSize: 12, color: "#fff", background: "#0474f4", borderColor: "#0474f4" }}
                        disabled={!!ocupado}
                        onClick={(e) => { e.stopPropagation(); rapido(m); }}>✓ Receber parcela</button>
                    ) : sug && sug.cartaoObra && !aberta ? (
                      <button data-vk-ligar-cartao="1" style={{ ...S.btnSec, padding: "5px 10px", fontSize: 12, color: "#0474f4", borderColor: "rgba(4,116,244,0.4)" }}
                        disabled={!!ocupado}
                        onClick={(e) => { e.stopPropagation(); rapido(m); }}>✓ Ligar à obra</button>
                    ) : sug && sug.parcelaProjeto && !aberta ? (
                      <button data-vk-receber-parcela="1" style={{ ...S.btnSec, padding: "5px 10px", fontSize: 12, color: "#0474f4", borderColor: "rgba(4,116,244,0.4)" }}
                        disabled={!!ocupado}
                        onClick={(e) => { e.stopPropagation(); rapido(m); }}>✓ Receber parcela</button>
                    ) : sug && sug.jaNaObra && !aberta ? (
                      <button data-vk-ligar-obra="1" style={{ ...S.btnSec, padding: "5px 10px", fontSize: 12, color: "#0474f4", borderColor: "rgba(4,116,244,0.4)" }}
                        disabled={!!ocupado}
                        onClick={(e) => { e.stopPropagation(); rapido(m); }}>✓ Ligar à obra</button>
                    ) : sug && sug.estorno && !sug.bloqueio && !aberta ? (
                      <button data-vk-lancar-estorno="1" style={{ ...S.btnSec, padding: "5px 10px", fontSize: 12, color: "#047857", borderColor: "rgba(4,120,87,0.45)" }}
                        disabled={!!ocupado}
                        onClick={(e) => { e.stopPropagation(); rapido(m); }}>✓ Lançar estorno</button>
                    ) : contaSug && !sug.daObra && !sug.faturaDoCartao && !aberta && !par && (
                      <button style={{ ...S.btnSec, padding: "5px 10px", fontSize: 12, color: "#0474f4", borderColor: "rgba(4,116,244,0.4)" }}
                        disabled={!!ocupado}
                        onClick={(e) => { e.stopPropagation(); rapido(m); }}>✓ Lançar assim</button>
                    )}
                    <button style={{ ...S.btnSec, padding: "5px 10px", fontSize: 12 }}
                      onClick={(e) => { e.stopPropagation(); setAberto(aberta ? "" : m.id); }}>{aberta ? "Fechar" : "Lançar"}</button>
                    {par && !aberta ? (
                      <button data-vk-transferir-par="1" style={{ ...S.btnSec, padding: "5px 10px", fontSize: 12, color: "#fff", background: "#0474f4", borderColor: "#0474f4" }}
                        disabled={!!ocupado}
                        onClick={(e) => { e.stopPropagation(); Promise.resolve(fila.transferirPar(m, par)).catch(console.error); }}>
                        ✓ Transferência entre contas
                      </button>
                    ) : podeTransferir && (entreContas || transferindo === m.id) ? (
                      outrasContas.length > 1 && transferindo === m.id ? (
                        <span style={{ display: "inline-flex", gap: 6, flexWrap: "wrap", alignItems: "center", fontSize: 11.5, color: "#4b5563" }}>
                          {Number(m.valor) < 0 ? "para" : "de"}
                          {outrasContas.map((c) => (
                            <button key={c.id} style={{ ...S.btnSec, padding: "4px 9px", fontSize: 11.5 }} disabled={!!ocupado}
                              onClick={(e) => { e.stopPropagation(); setTransferindo(""); transferir(m, c.id); }}>{c.nome}</button>
                          ))}
                          <button style={{ ...S.btnSec, padding: "4px 9px", fontSize: 11.5 }} onClick={(e) => { e.stopPropagation(); setTransferindo(""); }}>Cancelar</button>
                        </span>
                      ) : (
                        <button data-vk-transferencia="1" style={{ ...S.btnSec, padding: "5px 10px", fontSize: 12, color: "#0474f4", borderColor: "rgba(4,116,244,0.4)" }}
                          disabled={!!ocupado}
                          title={Number(m.valor) < 0 ? `Saiu desta conta para ${outrasContas.map((c) => c.nome).join(" ou ")}` : `Veio de ${outrasContas.map((c) => c.nome).join(" ou ")}`}
                          onClick={(e) => { e.stopPropagation(); if (outrasContas.length > 1) setTransferindo(m.id); else transferir(m, outrasContas[0].id); }}>
                          ⇄ Transferência entre contas
                        </button>
                      )
                    ) : entreContas && !contaSug ? (
                      <button style={{ ...S.btnSec, padding: "5px 10px", fontSize: 12, color: "#0474f4", borderColor: "rgba(4,116,244,0.4)" }}
                        onClick={(e) => { e.stopPropagation(); if (aberta) setAberto(proximaDe(m.id)); fila.naoE(m, "transferência entre contas"); }}>
                        ✓ Não é lançamento
                      </button>
                    ) : (
                      <button style={{ background: "none", border: "none", padding: "5px 2px", fontSize: 11.5, color: "#6b7280",
                        cursor: "pointer", textDecoration: "underline", fontFamily: "inherit" }}
                        onClick={(e) => { e.stopPropagation(); if (aberta) setAberto(proximaDe(m.id)); fila.naoE(m); }}>
                        Não é lançamento
                      </button>
                    )}
                    {/* a linha sem cara de transferência também pode ser uma */}
                    {podeTransferir && !entreContas && !par && transferindo !== m.id && (
                      <button style={{ background: "none", border: "none", padding: "5px 2px", fontSize: 11.5, color: "#6b7280",
                        cursor: "pointer", textDecoration: "underline", fontFamily: "inherit" }} disabled={!!ocupado}
                        onClick={(e) => { e.stopPropagation(); if (outrasContas.length > 1) setTransferindo(m.id); else transferir(m, outrasContas[0].id); }}>
                        Transferência entre contas
                      </button>
                    )}
                  </div>
                </div>
                {aberta && (
                  <div style={{ padding: "0 12px 12px" }}>
                    {motivo[m.id] && (
                      <div style={{ fontSize: 12, color: "#b45309", margin: "0 0 8px" }}>
                        Não deu para lançar direto: {motivo[m.id]}
                      </div>
                    )}
                    {sug && sug.faturaDoCartao && !sug.faturaDoCartao.exata && !formMesmoAssim[m.id] ? (
                      <div data-vk-fatura-incompleta="1" style={{ border: "1px solid rgba(180,83,9,0.35)", background: "#fffbf5", borderRadius: 12,
                        padding: "12px 14px", display: "grid", gap: 10, fontSize: 12.5, color: "#1f2937", lineHeight: 1.45 }}>
                        <div>💳 <b>Este débito parece a fatura de {mesAnoPorExtenso(sug.faturaDoCartao.competencia)} do {sug.faturaDoCartao.cartao.nome}</b>{Math.abs(sug.faturaDoCartao.diferenca) < 0.01 ? ", e o VICKE soma o mesmo valor — mas ela ainda não confere com o arquivo do banco." : `, mas no VICKE ela ainda soma ${efDinheiro(sug.faturaDoCartao.total)}.`}</div>
                        {sug.faturaDoCartao.motivo && <div data-vk-motivo-fatura="1" style={{ color: "#92400e" }}>{sug.faturaDoCartao.motivo}</div>}
                        <div style={{ color: "#4b5563" }}>
                          Lance antes as compras que faltam (na fila, nas linhas do cartão). Quando a fatura bater, este débito fecha a fatura — sem despesa nova.
                          Lançar o débito como despesa somaria duas vezes as compras que já estão no VICKE.
                        </div>
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "flex-end", alignItems: "center" }}>
                          {!(sug.faturaDoCartao.arquivo && sug.faturaDoCartao.arquivo.bateComODebito) && Math.abs(sug.faturaDoCartao.diferenca) >= 0.01 && (
                            <button style={{ background: "none", border: "none", padding: "5px 2px", fontSize: 11.5, color: "#6b7280", cursor: "pointer", textDecoration: "underline", fontFamily: "inherit" }}
                              onClick={() => setFormMesmoAssim((x) => ({ ...x, [m.id]: true }))}>Não é esta fatura — lançar pelo formulário</button>
                          )}
                          <button style={{ ...S.btnSec, padding: "7px 14px", fontSize: 12.5 }} onClick={() => setAberto("")}>Fechar</button>
                        </div>
                      </div>
                    ) : sug && sug.faturaDoCartao && sug.faturaDoCartao.exata ? (
                      // O débito que paga a fatura NÃO se lança pelo formulário:
                      // as compras já são despesa (cada uma na obra ou na conta
                      // dela) — lançar o débito somaria a despesa duas vezes.
                      // Fechar a fatura faz dele a linha do extrato, sem despesa nova.
                      <div data-vk-fatura-sem-formulario="1" style={{ border: "1px solid rgba(4,116,244,0.35)", background: "#f5f9ff", borderRadius: 12,
                        padding: "12px 14px", display: "grid", gap: 10, fontSize: 12.5, color: "#1f2937", lineHeight: 1.45 }}>
                        <div>
                          💳 <b>Este débito é a fatura de {mesAnoPorExtenso(sug.faturaDoCartao.competencia)} do {sug.faturaDoCartao.cartao.nome}</b>
                          {" "}({efDinheiro(sug.faturaDoCartao.total)}, {sug.faturaDoCartao.compras === 1 ? "1 compra" : sug.faturaDoCartao.compras + " compras"}).
                        </div>
                        <div style={{ color: "#4b5563" }}>
                          As compras já estão lançadas, cada uma na obra ou na conta dela. Lançar este débito pelo formulário somaria a despesa duas vezes.
                          Feche a fatura: ela vira a linha deste débito no extrato e não aumenta a despesa.
                        </div>
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
                          <button style={{ ...S.btnSec, padding: "7px 14px", fontSize: 12.5 }} onClick={() => setAberto("")}>Cancelar</button>
                          <button data-vk-fechar-fatura-painel="1" style={{ ...S.btn, padding: "7px 14px", fontSize: 12.5 }} disabled={!!ocupado}
                            onClick={() => { setAberto(""); rapido(m); }}>✓ Fechar a fatura</button>
                        </div>
                      </div>
                    ) : (
                    <FormLancamentoEscritorio key={m.id} {...fila.formProps}
                      inicial={fila.inicial(m, escolhaDaLinha[m.id])} competenciaFixa={fila.mes} motivos={(sug && sug.motivos) || []}
                      titulo={m._cartao ? `Compra no cartão${meio && meio.nome ? " " + meio.nome : ""} · ${dataBR(m.data)}${m.de > 1 ? ` · parcela ${m.parcela}/${m.de} — o valor é o da compra inteira, confira na nota` : ""}` : `Lançar · ${dataBR(m.data)}`}
                      rotuloSalvar="Lançar e seguir" atalhos
                      aoSalvar={(l) => lancar(m, l, true)} aoCancelar={() => setAberto("")} />
                    )}
                  </div>
                )}
              </div>
              </Fragment>
            );
          })}
        </div>
      )}

      {(naoLancar || []).length > 0 && (
        <div style={{ fontSize: 12, color: "#6b7280" }}>
          <button style={{ background: "none", border: "none", padding: 0, fontSize: 12, color: "#6b7280",
            cursor: "pointer", textDecoration: "underline", fontFamily: "inherit" }}
            onClick={() => setVerIgnorados((v) => !v)}>
            {verIgnorados ? "Esconder" : "Ver"} {naoLancar.length} {naoLancar.length === 1 ? "linha marcada" : "linhas marcadas"} como “não é lançamento”
          </button>
          {verIgnorados && (
            <div style={{ ...S.quadro, marginTop: 6 }}>
              {naoLancar.map((m, k) => (
                <div key={m.id} style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", padding: "7px 12px",
                  borderTop: k ? "1px solid rgba(38,36,33,0.06)" : "none" }}>
                  <span style={{ whiteSpace: "nowrap" }}>{dataBR(m.data)}</span>
                  <span style={{ flex: "1 1 200px", color: "#4b5563", overflowWrap: "anywhere" }}>{m.historico || m.documento || "—"}
                    {m.motivo && m.motivo !== "não é lançamento" ? <span style={{ color: "#9ca3af" }}> · {m.motivo}</span> : null}</span>
                  {dinheiro(m)}
                  <button style={{ ...S.btnSec, padding: "4px 10px", fontSize: 11.5 }} onClick={() => fila.naoE(m)}>Desfazer</button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ConferenciaComExtrato({ resultado, mapa, aoCorrigir, aoLancar, aoMarcarCasados, aoConfirmarPar, aoDescartar, aoExcluir, ocupado, fila, semResumo, esconder }) {
  const S = EF_ESTILO;
  const [escolha, setEscolha] = useState({});
  if (!resultado) return null;
  // o débito que é a fatura do cartão fica em "Faturas dos cartões" (uma vez só)
  const noBanco = (resultado.noBancoSemPar || []).filter((m) => !(esconder && esconder(m)));
  const r = resultado.resumo;
  const casados = (resultado.casados || []).filter((c) => c && c.lancamento);
  const certosAbertos = casados.filter((c) => casamentoCerto(c) && !c.lancamento.conferido).length;
  // a parte da engenharia de um recebimento dividido segue a linha principal
  // (a mesma linha do banco): uma linha de dúvida por recebimento
  const parteQueSegue = (c) => ((c.lancamento.origem || {}).parte === "recebido-eng") && !!c.lancamento.parDe
    && casados.some((x) => x !== c && x.extrato === c.extrato && x.lancamento && x.lancamento.id === c.lancamento.parDe);
  const duvidas = casados.filter((c) => !casamentoCerto(c) && !c.lancamento.conferido && !parteQueSegue(c));
  const dia = (d) => String(d || "").slice(0, 10).split("-").reverse().join("/");
  const cartao = (rot, n, apoio, cor) => (
    <div key={rot} style={{ ...S.card, display: "grid", gap: 2 }}>
      <div style={{ fontSize: 10.5, textTransform: "uppercase", letterSpacing: .5, color: "#6b7280" }}>{rot}</div>
      <div style={{ fontSize: 20, fontWeight: 700, color: cor || "#262421" }}>{n}</div>
      <div style={{ fontSize: 11.5, color: "#6b7280" }}>{apoio}</div>
    </div>
  );
  return (
    <div style={{ display: "grid", gap: 14 }}>
      <MapaDeColunas mapa={mapa} aoCorrigir={aoCorrigir} />

      {!semResumo && <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 12 }}>
        {cartao("Casaram", r.casados, `de ${r.movimentos} movimentos do banco`, "#0474f4")}
        {cartao(fila && fila.meioDaLinha ? "Falta lançar" : "No banco, falta lançar", r.noBanco, efDinheiro(r.valorNoBanco))}
        {cartao("Lançado, não veio no banco", r.contabilizado, efDinheiro(r.valorContabilizado))}
        {cartao("Fora da conta", r.ignoradas + (r.naoLancar || 0), "saldo, aplicação, o que não é lançamento")}
      </div>}

      {/* O que casou sem dúvida não pede clique: conta como conferido e é
          gravado assim no fechamento do mês. Só a dúvida vem para a pessoa. */}
      {certosAbertos > 0 && (
        <div data-vk-certos="1" style={{ ...S.card, display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap", fontSize: 12.5, color: "#4b5563" }}>
          <span><strong style={{ color: "#0474f4" }}>{certosAbertos}</strong> {certosAbertos === 1 ? "lançamento casou" : "lançamentos casaram"} com o banco sem dúvida
            — já contam como conferidos e ficam gravados assim quando você fechar o mês.</span>
        </div>
      )}
      {duvidas.length > 0 && (
        <div data-vk-duvidas="1" style={{ ...S.card, display: "grid", gap: 10 }}>
          <div>
            <div style={{ fontSize: 13, fontWeight: 700 }}>
              {duvidas.length === 1 ? "1 casamento em dúvida" : `${duvidas.length} casamentos em dúvida`}
            </div>
            <div style={{ fontSize: 12, color: "#6b7280", marginTop: 2 }}>
              {duvidas.every((c) => c.marcadoForaDaConta)
                ? "O banco tem a linha, mas o lançamento está marcado como “não passou pela conta”. Confira o par."
                : "O mesmo valor aparece mais de uma vez e o banco não diz de quem é. Confira o par — ou troque pelo lançamento certo."}
            </div>
          </div>
          {duvidas.map((c) => {
            const m = c.extrato;
            const opcoes = [c.lancamento].concat(c.alternativas || []);
            const idEscolhido = escolha[m.id] || c.lancamento.id;
            const escolhido = opcoes.find((l) => l.id === idEscolhido) || c.lancamento;
            const rot = (l) => [l.descricao || l.fornecedor || "—", [l.cliente, l.projeto].filter(Boolean).join(" · "),
              l.lancadoEm ? "lançado " + dia(l.lancadoEm) : ""].filter(Boolean).join(" — ");
            return (
              <div key={m.id || m.historico + m.data} style={{ border: "1px solid rgba(38,36,33,0.12)", borderRadius: 12, padding: "10px 12px",
                display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", alignItems: "center" }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 10.5, textTransform: "uppercase", letterSpacing: .5, color: "#6b7280" }}>No banco · {dia(m.data)}</div>
                  <div style={{ fontSize: 12.5, color: "#262421", wordBreak: "break-word" }}>{m.historico || "—"}</div>
                  <div style={{ fontSize: 13, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{efDinheiro(Math.abs(m.valor))}</div>
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 10.5, textTransform: "uppercase", letterSpacing: .5, color: "#6b7280" }}>É este lançamento?</div>
                  {c.marcadoForaDaConta && escolhido.id === c.lancamento.id && (
                    <div data-vk-marcado-fora style={{ fontSize: 11.5, color: "#b45309", marginBottom: 4, lineHeight: 1.4 }}>
                      Está marcado como “não passou pela conta” (parcela a vencer da planilha antiga, provavelmente). Confirmar liga à linha do banco e corrige para “passou”.
                    </div>
                  )}
                  {opcoes.length > 1 ? (
                    <select value={idEscolhido} onChange={(e) => setEscolha((x) => ({ ...x, [m.id]: e.target.value }))}
                      style={{ ...S.input, width: "100%", fontSize: 12.5 }}>
                      {opcoes.map((l) => <option key={l.id} value={l.id}>{rot(l)}</option>)}
                    </select>
                  ) : (
                    <div style={{ fontSize: 12.5 }}>{rot(escolhido)}</div>
                  )}
                </div>
                <div style={{ display: "flex", justifyContent: "flex-end" }}>
                  <button style={{ ...S.btn, opacity: ocupado ? .45 : 1 }} disabled={!!ocupado || !aoConfirmarPar}
                    onClick={() => aoConfirmarPar && aoConfirmarPar(m, escolhido)}>Confirmar</button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {fila ? (
        <FilaDoExtrato linhas={noBanco} naoLancar={resultado.naoLancar} fila={fila} ocupado={ocupado} />
      ) : noBanco.length > 0 && (
        <div style={{ display: "grid", gap: 6 }}>
          <div style={{ fontSize: 13, fontWeight: 700 }}>No extrato e ainda não contabilizado</div>
          <div style={S.quadro}>
            <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 12.5 }}>
              <tbody>
                {noBanco.map((m, i) => (
                  <tr key={i} style={{ borderTop: "1px solid rgba(38,36,33,0.06)" }}>
                    <td style={{ padding: "7px 12px", whiteSpace: "nowrap", color: "#6b7280" }}>
                      {String(m.data || "").split("-").reverse().join("/")}
                    </td>
                    <td style={{ padding: "7px 12px" }}>{m.historico || m.documento || "—"}</td>
                    <td style={{ padding: "7px 12px", textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                      {efDinheiro(Math.abs(m.valor))}
                    </td>
                    <td style={{ padding: "5px 12px", textAlign: "right", whiteSpace: "nowrap" }}>
                      <button style={S.btnSec} onClick={() => aoLancar(m)}>Lançar</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {resultado.contabilizadoSemPar.length > 0 && (
        <div style={{ display: "grid", gap: 6 }}>
          <div style={{ fontSize: 13, fontWeight: 700 }}>Contabilizado e não apareceu no extrato</div>
          {/* Uma linha por lançamento que quebra no celular: o que é (conta,
              descrição, cliente) em cima, valor e ações embaixo — a tabela
              larga escondia, no celular, justamente qual era o lançamento. */}
          <div style={{ ...S.quadro, overflow: "visible" }}>
            {resultado.contabilizadoSemPar.map((l, i) => (
              <div key={l.id} data-vk-sem-par style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px 12px",
                padding: "8px 12px", borderTop: i ? "1px solid rgba(38,36,33,0.06)" : "none", fontSize: 12.5 }}>
                <div style={{ flex: "1 1 260px", minWidth: 0, display: "flex", flexWrap: "wrap", gap: "2px 12px" }}>
                  <span style={{ color: "#6b7280", minWidth: 130 }}>{(contaEscritorio(l.contaId) || {}).nome || "—"}</span>
                  <span style={{ flex: "1 1 160px", minWidth: 0 }}>{l.descricao || l.fornecedor || "—"}</span>
                  <span style={{ color: "#6b7280", flex: "1 1 160px", minWidth: 0 }}>{[l.cliente, l.projeto].filter(Boolean).join(" · ")}</span>
                  {(resultado.invertidos || {})[l.id] && (() => {
                    const m = resultado.invertidos[l.id].extrato;
                    const entrada = Number(m.valor) > 0;
                    return (
                      <span data-vk-invertido style={{ flexBasis: "100%", fontSize: 11.5, color: "#b45309" }}>
                        ⚠ sinal invertido? O banco tem uma {entrada ? "entrada" : "saída"} do mesmo valor em {String(m.data || "").slice(0, 10).split("-").reverse().join("/")} ainda
                        sem lançamento ({String(m.historico || "").slice(0, 70)}). Se for {entrada ? "o reembolso deste pagamento" : "o pagamento desta entrada"}, edite
                        este lançamento para {entrada ? "uma conta de entrada (Reembolsos)" : "uma conta de saída"} — não exclua.
                      </span>
                    );
                  })()}
                  {(resultado.duplicados || {})[l.id] && !(resultado.invertidos || {})[l.id] && (() => {
                    const g = resultado.duplicados[l.id];
                    const d = (x) => String(x || "").slice(0, 10).split("-").reverse().join("/");
                    const ligado = !!(g.lancamento.origem && g.lancamento.origem.obraId);
                    return (
                      <span data-vk-duplicado style={{ flexBasis: "100%", fontSize: 11.5, color: "#b45309" }}>
                        ⚠ provável duplicado: “{g.lancamento.descricao || "lançamento"}” ({d(g.lancamento.lancadoEm)}), do mesmo valor e na mesma conta,
                        já casou com a linha do banco de {d(g.extrato.data)}.{ligado ? " Aquele está ligado à obra — exclua este." : ""}
                      </span>
                    );
                  })()}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginLeft: "auto", flexWrap: "wrap", justifyContent: "flex-end" }}>
                  <span style={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", marginRight: 6 }}>{efValorDoLancamento(l)}</span>
                  {/* Sem a saída "não passou pela conta": todo lançamento tem par no
                      extrato do banco ou no do cartão. Pago no cartão ou em outra
                      conta: edite o lançamento; lançado por engano: exclua. */}
                  {/* Lançado por engano: sai da base ali mesmo. A exclusão é a
                      mesma da Base de dados — trava de mês fechado, a conta da
                      obra que é a mesma transação sai junto, e pede confirmação. */}
                  {aoExcluir && (
                    <button data-vk-excluir-sem-par style={{ ...S.btnSec, color: "#b91c1c" }} disabled={!!ocupado}
                      onClick={() => aoExcluir(l)}>Excluir</button>
                  )}
                </div>
              </div>
            ))}
          </div>
          <div style={{ fontSize: 11.5, color: "#6b7280" }}>
            Todo lançamento precisa da linha dele no extrato do banco ou na fatura do cartão. Se foi pago no cartão ou por outra conta,
            corrija o lançamento na Base de dados; se foi lançado por engano, exclua.
          </div>
        </div>
      )}
    </div>
  );
}

// ── Padronizar fornecedores (o que já está gravado) ─────────────
// Os lançamentos com fornecedor fora do padrão, agrupados pelo nome. O que
// tem o mesmo nome no cadastro já vem ligado; o resto, quem confere decide:
// ligar a um do cadastro, cadastrar como novo ou "Outros". Só grava no
// "Aplicar", depois de confirmar o que muda.
function PadronizarFornecedores({ lancamentos, fornecedores, nomeEscritorio, aoAplicar, aoFechar, ocupado }) {
  const S = EF_ESTILO;
  const grupos = useMemo(() => gruposDeFornecedoresForaDoPadrao(lancamentos, fornecedores, { nomeEscritorio }), [lancamentos, fornecedores, nomeEscritorio]);
  const [decisoes, setDecisoes] = useState({});
  const [busca, setBusca] = useState("");
  const cad = (fornecedores || []).filter((f) => f && f.ativo !== false).slice().sort((a, b) => String(a.nome).localeCompare(String(b.nome), "pt-BR"));
  const decisaoDe = (g) => decisoes[g.chave] || (g.exato ? { acao: "alvo" } : { acao: "" });
  const mudar = (g, d) => setDecisoes((x) => ({ ...x, [g.chave]: { ...decisaoDe(g), ...d } }));
  const k = efChaveDoFornecedor(busca);
  const visiveis = grupos.filter((g) => !k || g.variantes.some((v) => efChaveDoFornecedor(v.texto).includes(k)));
  const prontos = grupos.filter((g) => { const d = decisaoDe(g); return d.acao === "alvo" || d.acao === "outros" || (d.acao === "ligar" && d.fornecedorId) || (d.acao === "cadastrar" && String(d.nome != null ? d.nome : g.nome).trim()); });
  const nLanc = prontos.reduce((t, g) => t + g.n, 0);
  return (
    <div data-vk-padronizar-fornecedores="1" style={{ ...S.card, display: "grid", gap: 10, border: "1px solid rgba(4,116,244,0.3)", background: "#f7fbff", marginBottom: 14 }}>
      <div style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap" }}>
        <div style={{ fontSize: 14, fontWeight: 700 }}>Padronizar fornecedores</div>
        <div style={{ fontSize: 12, color: "#4b5563" }}>{grupos.length} nomes fora do padrão · {grupos.reduce((t, g) => t + g.n, 0)} lançamentos</div>
        <button type="button" onClick={aoFechar} style={{ ...S.btnSec, marginLeft: "auto" }}>Fechar</button>
      </div>
      <div style={{ fontSize: 12, color: "#374151", lineHeight: 1.45 }}>
        Cada lançamento passa a ter o fornecedor do cadastro, com o nome escrito como está lá. Os que têm o mesmo nome no cadastro já vêm ligados;
        para os outros, escolha: ligar a um do cadastro, cadastrar como novo ou “Outros”. O que ficar em “decidir depois” não muda.
      </div>
      <input style={{ ...S.input, maxWidth: 360 }} value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Procurar nome" />
      <div style={{ ...S.quadro, maxHeight: 520, overflowY: "auto" }}>
        {visiveis.map((g, i) => {
          const d = decisaoDe(g);
          return (
            <div key={g.chave} data-vk-grupo-fornecedor={g.chave} style={{ display: "flex", flexWrap: "wrap", gap: "6px 12px", alignItems: "center", padding: "8px 12px", borderTop: i ? "1px solid rgba(38,36,33,0.06)" : "none", fontSize: 12.5 }}>
              <div style={{ flex: "1 1 240px", minWidth: 0 }}>
                <b>{g.variantes.map((v) => `“${v.texto}”`).join(", ")}</b> <span style={{ color: "#6b7280" }}>· {g.n} {g.n === 1 ? "lançamento" : "lançamentos"}</span>
                {g.exato
                  ? <div style={{ fontSize: 11.5, color: "#047857" }}>mesmo nome no cadastro: {g.alvo && g.alvo.fornecedor}{g.alvo && !g.alvo.fornecedorId ? " (o próprio escritório / Outros)" : ""}</div>
                  : g.sugestao ? <div style={{ fontSize: 11.5, color: "#1e40af" }}>parecido no cadastro: {g.sugestao.nome}</div>
                  : <div style={{ fontSize: 11.5, color: "#b45309" }}>não está no cadastro</div>}
              </div>
              <select data-vk-acao-fornecedor value={d.acao} style={{ ...S.input, width: 190, fontSize: 12.5, padding: "6px 8px" }}
                onChange={(e) => mudar(g, { acao: e.target.value, ...(e.target.value === "ligar" && !d.fornecedorId && g.sugestao ? { fornecedorId: g.sugestao.id } : {}) })}>
                {g.exato && <option value="alvo">Usar o do cadastro</option>}
                <option value="">Decidir depois</option>
                <option value="ligar">Ligar a um do cadastro</option>
                <option value="cadastrar">Cadastrar como novo</option>
                <option value="outros">Outros</option>
              </select>
              {d.acao === "ligar" && (
                <select data-vk-ligar-a value={d.fornecedorId || ""} style={{ ...S.input, width: 220, fontSize: 12.5, padding: "6px 8px" }} onChange={(e) => mudar(g, { fornecedorId: e.target.value })}>
                  <option value="">Escolha o fornecedor</option>
                  {cad.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
                </select>
              )}
              {d.acao === "cadastrar" && (
                <input data-vk-nome-novo style={{ ...S.input, width: 220, fontSize: 12.5, padding: "6px 8px" }} value={d.nome != null ? d.nome : g.nome}
                  onChange={(e) => mudar(g, { nome: e.target.value })} placeholder="Nome do fornecedor" />
              )}
            </div>
          );
        })}
        {!visiveis.length && <div style={{ padding: 12, fontSize: 12.5, color: "#6b7280" }}>{grupos.length ? "Nada com esse nome." : "Todos os fornecedores estão no padrão."}</div>}
      </div>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end" }}>
        <span style={{ fontSize: 12, color: "#4b5563", marginRight: "auto" }}>{prontos.length} {prontos.length === 1 ? "nome decidido" : "nomes decididos"} · {nLanc} lançamentos mudam</span>
        <button data-vk-aplicar-padronizacao style={S.btn} disabled={!prontos.length || !!ocupado} onClick={() => aoAplicar(prontos.map((g) => ({ grupo: g, decisao: decisaoDe(g) })))}>Aplicar</button>
      </div>
    </div>
  );
}

// ── Contas a pagar e a receber sem par no extrato ───────────────
// Uma linha por conta vencida no mês e ainda em aberto. Associar: escolhe a
// linha do banco (a direção certa, a mais parecida primeiro) e dá a baixa.
function ContasDoMesSemPar({ contas, ocupado, fechado }) {
  const S = EF_ESTILO;
  const [escolha, setEscolha] = useState({});
  const itens = (contas && contas.itens) || [];
  const dia = (d) => String(d || "").slice(0, 10).split("-").reverse().join("/");
  return (
    <div data-vk-contas-do-mes="1" style={{ ...S.card, display: "grid", gap: 8 }}>
      <div style={{ fontSize: 13, fontWeight: 700 }}>Contas a pagar e a receber sem pagamento no extrato</div>
      <div style={{ fontSize: 12, color: "#4b5563", lineHeight: 1.45 }}>
        Venceram até o fim do mês e ainda estão em aberto. Se o pagamento está numa linha do banco que não casou sozinha, associe as duas;
        se não foi pago neste mês, deixe para o mês seguinte.{contas && contas.casadas ? ` (${contas.casadas === 1 ? "1 outra casou" : contas.casadas + " outras casaram"} sozinha com uma linha do banco — está na lista do banco, com o botão de baixa.)` : ""}
      </div>
      <div style={{ ...S.quadro, overflow: "visible" }}>
        {itens.map((it, i) => {
          const opcoes = linhasParaAssociar(it, contas.linhas);
          const sel = escolha[it.chave] != null ? escolha[it.chave] : (opcoes[0] ? opcoes[0].id : "");
          const linha = opcoes.find((m) => m.id === sel) || null;
          return (
            <div key={it.chave} data-vk-conta-do-mes={it.chave} style={{ display: "grid", gap: 6, padding: "9px 12px", borderTop: i ? "1px solid rgba(38,36,33,0.06)" : "none", fontSize: 12.5 }}>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "2px 12px", alignItems: "baseline" }}>
                <span style={{ fontSize: 11, fontWeight: 600, padding: "1px 7px", borderRadius: 999, background: it.tipo === "pagar" ? "#fef2f2" : "#ecfdf5", color: it.tipo === "pagar" ? "#b91c1c" : "#047857" }}>
                  {it.tipo === "pagar" ? "a pagar" : "a receber"}</span>
                <span style={{ color: it.atrasada ? "#b45309" : "#6b7280", whiteSpace: "nowrap" }}>vence {dia(it.vencimento)}{it.atrasada ? " · atrasada" : ""}</span>
                <span style={{ flex: "1 1 220px", minWidth: 0 }}>
                  <b>{it.descricao}</b>{it.de > 1 ? ` · parcela ${it.parcela}/${it.de}` : ""}{it.quem ? " · " + it.quem : ""}{it.obra ? <span style={{ color: "#6b7280" }}> · {it.obra}</span> : ""}
                </span>
                <span style={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", fontWeight: 600 }}>{efDinheiro(it.valor)}</span>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                {opcoes.length > 0 ? (
                  <select data-vk-associar-linha value={sel} disabled={!!ocupado || fechado}
                    onChange={(e) => setEscolha((x) => ({ ...x, [it.chave]: e.target.value }))}
                    style={{ ...S.input, flex: "1 1 260px", minWidth: 0, maxWidth: "100%", fontSize: 12.5, padding: "6px 8px" }}>
                    {opcoes.map((m) => <option key={m.id} value={m.id}>{dia(m.data)} · {efDinheiro(Math.abs(Number(m.valor)))} · {String(m.historico || "").slice(0, 50)}</option>)}
                  </select>
                ) : <span style={{ flex: "1 1 260px", color: "#6b7280", fontSize: 12 }}>Nenhuma linha do banco sem par {it.tipo === "pagar" ? "de saída" : "de entrada"} no mês.</span>}
                {opcoes.length > 0 && contas.associar && (
                  <button data-vk-associar style={S.btn} disabled={!!ocupado || fechado || !linha} onClick={() => contas.associar(it, linha)}>Associar</button>
                )}
                {contas.adiar && (
                  <button data-vk-adiar style={S.btnSec} disabled={!!ocupado || fechado} onClick={() => contas.adiar(it)}>Fica para o mês seguinte</button>
                )}
              </div>
              {linha && it.tipo === "pagar" && Math.abs(Number(linha.valor)) - it.valor >= 0.01 && (
                <div style={{ fontSize: 11.5, color: "#92400e" }}>A linha passa a conta em {efDinheiro(efCentavos(Math.abs(Number(linha.valor)) - it.valor))}: entra como juros por atraso.</div>
              )}
              {linha && it.tipo === "pagar" && it.valor - Math.abs(Number(linha.valor)) >= 0.01 && (
                <div style={{ fontSize: 11.5, color: "#b91c1c" }}>A linha é menor que a conta — se foi desconto, corrija o valor da conta antes.</div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── As faturas dos cartões no Fechamento ────────────────────────
// Cada fatura aparece UMA vez, com o que foi conferido (arquivo do banco ×
// VICKE, o débito no extrato) e uma ação só: fechar a fatura. Fechar liga o
// débito do banco às compras — não cria despesa nova. O débito que paga a
// fatura não aparece de novo na lista do banco.
function FaturasDoMes({ faturas, linhas, fila, lancs, aoFecharFatura, aoAjustarParcela, ocupado, fechado }) {
  const S = EF_ESTILO;
  const [aberta, setAberta] = useState("");
  const dia = (d) => String(d || "").slice(0, 10).split("-").reverse().join("/");
  const sug = (m) => (fila && fila.sugestao ? fila.sugestao(m) : null);
  const debitoDa = (f) => (linhas || []).find((m) => {
    if (!m || m._cartao) return false;
    const g = sug(m);
    const fc = g && g.faturaDoCartao;
    return !!(fc && fc.exata && fc.cartao && fc.cartao.id === (f.cartao || {}).id && fc.competencia === f.competencia);
  }) || null;
  const fecharPelaLinha = (m) => {
    const r = fila && fila.rapido ? fila.rapido(m) : null;
    if (r && r.lancamento && fila.lancar) fila.lancar(r.lancamento);
  };
  const ok = (t) => <div style={{ fontSize: 12.5, color: "#166534", background: "#f0fdf4", borderRadius: 8, padding: "7px 10px", lineHeight: 1.4 }}>✓ {t}</div>;
  const falta = (t) => <div style={{ fontSize: 12.5, color: "#92400e", background: "#fffbeb", borderRadius: 8, padding: "7px 10px", lineHeight: 1.4 }}>{t}</div>;
  return (
    <div data-vk-faturas-do-mes="1" style={{ ...S.card, display: "grid", gap: 10 }}>
      <div style={{ fontSize: 13, fontWeight: 700 }}>Faturas dos cartões</div>
      {(faturas || []).map((f) => {
        const chave = (f.cartao || {}).id + f.competencia;
        const deb = !f.jaFechada ? debitoDa(f) : null;
        const antigo = !f.jaFechada && !deb ? lancamentoAntigoDaFatura(lancs, f.cartao, f.competencia, f.totalVicke) : null;
        // fecha SÓ conferida com o arquivo do banco — o débito igual não basta
        const pelaLinha = !!deb && f.pronta;
        const pelaConferencia = !deb && f.pronta && !!aoFecharFatura;
        const pode = !fechado && !f.jaFechada && (pelaLinha || pelaConferencia);
        const porque = !f.jaFechada ? motivoParaNaoFecharFatura(f) : "";
        const nCompras = (f.linhasVicke || []).length;
        return (
          <div key={chave} data-vk-fatura-do-mes={chave} style={{ border: "1px solid rgba(38,36,33,0.12)", borderRadius: 12, padding: "12px 14px", display: "grid", gap: 8 }}>
            <div style={{ display: "flex", gap: "4px 12px", alignItems: "baseline", flexWrap: "wrap" }}>
              <span style={{ fontSize: 14, fontWeight: 600 }}>💳 {(f.cartao || {}).nome || "Cartão"}</span>
              <span style={{ fontSize: 12.5, color: "#4b5563" }}>fatura de {mesAnoPorExtenso(f.competencia)}</span>
              <span style={{ marginLeft: "auto", fontSize: 15, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{efDinheiro(f.temArquivo ? f.totalArquivo : f.totalVicke)}</span>
            </div>
            {f.jaFechada ? ok("Fatura fechada") : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 8 }}>
                {!f.temArquivo ? falta("Falta o arquivo da fatura (etapa 1): sem ele as compras não são conferidas uma a uma — mesmo com o débito do banco igual ao VICKE, ela não fecha.")
                  : f.faltam.length ? falta(`Faltam lançar ${f.faltam.length === 1 ? "1 compra" : f.faltam.length + " compras"} do arquivo — estão abaixo, nas linhas do cartão.`)
                  : (f.duplicadas || []).length ? falta(`${f.duplicadas.length === 1 ? "1 parcela está" : f.duplicadas.length + " parcelas estão"} duas vezes no VICKE — a compra foi lançada de novo. Corrija abaixo.`)
                  : (f.ajustes || []).length ? falta(`${f.ajustes.length === 1 ? "1 parcela tem" : f.ajustes.length + " parcelas têm"} centavos de diferença do banco (arredondamento da parcela). Ajuste abaixo.`)
                  : f.soNoVicke.length ? falta(`${f.soNoVicke.length === 1 ? "1 compra está" : f.soNoVicke.length + " compras estão"} no VICKE e não ${f.soNoVicke.length === 1 ? "veio" : "vieram"} no arquivo.`)
                  : f.ignoradasNaoAnulam ? falta(porque)
                  : Math.abs(f.totalArquivo - f.totalVicke) >= 0.01 ? falta(`Arquivo ${efDinheiro(f.totalArquivo)} × VICKE ${efDinheiro(f.totalVicke)}: diferença de ${efDinheiro(efCentavos(f.totalArquivo - f.totalVicke))}.`)
                  : ok(`Arquivo do banco = VICKE (${nCompras === 1 ? "1 compra" : nCompras + " compras"})`)}
                {deb ? ok(`Débito no banco em ${dia(deb.data)}, mesmo valor`)
                  : antigo ? ok(`O débito de ${dia(antigo.lancadoEm)} já estava lançado em Cartão de crédito: ao fechar, a fatura entra no lugar dele — a despesa não conta duas vezes`)
                  : f.pronta ? falta("O débito desta fatura ainda não apareceu no extrato do banco.") : null}
              </div>
            )}
            {!f.jaFechada && ((f.duplicadas || []).length > 0 || (f.ajustes || []).length > 0) && (
              <div data-vk-correcoes-fatura="1" style={{ ...S.quadro, fontSize: 12.5 }}>
                {(f.duplicadas || []).map((d, i) => {
                  const nome = d.linha.descricao || d.linha.fornecedor || "compra";
                  const daObra = d.linha.origem !== "escritorio";
                  return (
                    <div key={"d" + i} data-vk-parcela-duplicada="1" style={{ display: "flex", gap: "6px 12px", flexWrap: "wrap", alignItems: "center", padding: "8px 10px", borderTop: i ? "1px solid rgba(38,36,33,0.06)" : "none" }}>
                      <span style={{ flex: "1 1 280px", minWidth: 0, lineHeight: 1.45 }}>
                        <b>{nome} · {d.linha.parcela}/{d.linha.de}</b> está duas vezes: {efDinheiro(d.linha.valor)} (da compra de {dia(d.linha.compraEm)})
                        e {efDinheiro(d.lancadaDeNovo.valor)} (lançada de novo — é o valor do banco).
                      </span>
                      {daObra ? <span style={{ color: "#6b7280" }}>corrija na conta da obra {d.linha.obra}</span> : (
                        <button type="button" data-vk-corrigir-duplicada="1" style={S.btnSec} disabled={!aoAjustarParcela || !!ocupado || fechado}
                          onClick={() => aoAjustarParcela({ refId: d.linha.refId, competencia: f.competencia, parcela: d.linha.parcela, de: d.linha.de, para: d.lancadaDeNovo.valor,
                            tirarRefId: d.lancadaDeNovo.refId, nome, cartao: f.cartao })}>
                          Deixar uma só, com {efDinheiro(d.lancadaDeNovo.valor)}
                        </button>
                      )}
                    </div>
                  );
                })}
                {(f.ajustes || []).map((a, i) => {
                  const nome = a.linha.descricao || a.linha.fornecedor || "compra";
                  const daObra = a.linha.origem !== "escritorio";
                  return (
                    <div key={"a" + i} data-vk-parcela-centavos="1" style={{ display: "flex", gap: "6px 12px", flexWrap: "wrap", alignItems: "center", padding: "8px 10px", borderTop: i || (f.duplicadas || []).length ? "1px solid rgba(38,36,33,0.06)" : "none" }}>
                      <span style={{ flex: "1 1 280px", minWidth: 0, lineHeight: 1.45 }}>
                        <b>{nome} · {a.linha.parcela}/{a.linha.de}</b>: VICKE {efDinheiro(a.de)}, banco {efDinheiro(a.para)}.
                      </span>
                      {daObra ? <span style={{ color: "#6b7280" }}>corrija na conta da obra {a.linha.obra}</span> : (
                        <button type="button" data-vk-ajustar-centavos="1" style={S.btnSec} disabled={!aoAjustarParcela || !!ocupado || fechado}
                          onClick={() => aoAjustarParcela({ refId: a.linha.refId, competencia: f.competencia, parcela: a.linha.parcela, de: a.linha.de, para: a.para, nome, cartao: f.cartao })}>
                          Usar o valor do banco
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            {f.temArquivo && f.soNoVicke.length > 0 && !f.jaFechada && (
              <button type="button" onClick={() => setAberta(aberta === chave ? "" : chave)}
                style={{ justifySelf: "start", background: "none", border: "none", padding: 0, fontSize: 12, color: "#0474f4", cursor: "pointer", fontFamily: "inherit" }}>
                {aberta === chave ? "esconder" : "ver"} as que estão só no VICKE</button>
            )}
            {aberta === chave && (
              <div style={{ ...S.quadro, fontSize: 12 }}>
                {f.soNoVicke.map((l, i) => (
                  <div key={i} style={{ display: "flex", gap: 10, flexWrap: "wrap", padding: "6px 10px", borderTop: i ? "1px solid rgba(38,36,33,0.06)" : "none" }}>
                    <span style={{ color: "#6b7280", whiteSpace: "nowrap" }}>{dia(l.compraEm)}</span>
                    <span style={{ flex: "1 1 200px", minWidth: 0 }}>{[l.obra, l.descricao || l.fornecedor].filter(Boolean).join(" · ") || "—"}{l.de > 1 ? ` · ${l.parcela}/${l.de}` : ""}</span>
                    <span style={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{efDinheiro(l.valor)}</span>
                  </div>
                ))}
              </div>
            )}
            {!f.jaFechada && (
              <div style={{ display: "flex", gap: "6px 12px", alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end" }}>
                <span style={{ fontSize: 12, color: "#4b5563", marginRight: "auto" }}>
                  {pode ? "Fechar liga o débito do banco às compras. Não cria despesa nova."
                    : "Fecha quando o arquivo do banco e o VICKE baterem, compra a compra."}</span>
                <button data-vk-fechar-fatura-mes={chave} style={{ ...S.btn, opacity: pode && !ocupado ? 1 : .45 }} disabled={!pode || !!ocupado}
                  onClick={() => { if (pelaLinha) fecharPelaLinha(deb); else if (pelaConferencia) aoFecharFatura(f); }}>Fechar a fatura</button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ── Fechamento do mês ───────────────────────────────────────────
// Conferência item a item contra o extrato do banco. Enquanto a diferença
// não zera, o mês não fecha; depois de fechado, não entra lançamento nele.
// O campo de valor da tela: pontos de milhar e vírgula aparecem enquanto
// se digita; o cursor fica onde estava, contado pelos números.
// Lançar num mês fechado: só o administrador, com a senha de liberação do
// escritório (separada do login, conferida no servidor, que registra quem
// liberou). Não reabre o mês: só este lançamento passa. Fecha só por Cancelar.
function JanelaSenhaMesFechado({ mes, aoConfirmar, aoCancelar }) {
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  async function confirmar() {
    if (!senha) { setErro("Digite a senha de liberação."); return; }
    setOcupado(true); setErro("");
    try {
      await api.liberacao.conferir(senha, "lancar_mes_fechado:" + mes);
      setSenha(""); aoConfirmar();
    } catch (e) {
      setErro((e && e.message) || "Não deu para conferir a senha.");
    } finally { setOcupado(false); }
  }
  return (
    <div role="dialog" aria-modal="true" data-vk-janela-senha-mes="1"
      style={{ position: "fixed", inset: 0, zIndex: 1200, background: "rgba(17,24,39,0.45)", display: "flex",
        alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div style={{ background: "#fff", borderRadius: 14, padding: 20, width: "100%", maxWidth: 420, boxSizing: "border-box",
        boxShadow: "0 18px 40px rgba(0,0,0,0.18)", fontFamily: "inherit" }}>
        <div style={{ fontSize: 16, fontWeight: 700, color: "#111827" }}>Lançar em {efMesPorExtenso(mes)}</div>
        <div style={{ fontSize: 13, color: "#4b5563", lineHeight: 1.5, marginTop: 6 }}>
          O mês está fechado. Com a senha de liberação, só este lançamento entra nele — o mês continua fechado para
          todo o resto, e fica registrado quem liberou.
        </div>
        <form onSubmit={(e) => { e.preventDefault(); confirmar(); }} style={{ marginTop: 14 }}>
          <input type="password" autoComplete="off" autoFocus value={senha} data-vk-senha-mes="1"
            onChange={(e) => { setSenha(e.target.value); setErro(""); }} placeholder="Digite a senha de liberação"
            style={{ width: "100%", boxSizing: "border-box", padding: "9px 12px", borderRadius: 10,
              border: "1px solid rgba(38,36,33,0.2)", fontSize: 14, fontFamily: "inherit" }} />
          {erro && <div data-vk-senha-erro="1" style={{ fontSize: 12, color: "#b91c1c", marginTop: 6 }}>{erro}</div>}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 16 }}>
            <button type="button" onClick={aoCancelar} style={{ padding: "8px 14px", borderRadius: 10, border: "1px solid rgba(38,36,33,0.2)",
              background: "#fff", fontSize: 13, cursor: "pointer", fontFamily: "inherit" }}>Cancelar</button>
            <button type="submit" disabled={ocupado} data-vk-confirmar-senha-mes="1" style={{ padding: "8px 14px", borderRadius: 10, border: "none",
              background: "#0474f4", color: "#fff", fontSize: 13, fontWeight: 600, cursor: ocupado ? "wait" : "pointer", fontFamily: "inherit" }}>
              {ocupado ? "Conferindo…" : "Liberar este lançamento"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// Permuta: quais serviços do escritório foram dados em troca, e quanto de
// cada um. Um só leva o valor todo; mais de um, a soma tem que fechar.
// Usado no lançamento do escritório, na Entrada e na baixa da obra.
function CamposDaPermuta({ servicos, total, aoMudar, mostrarErros, estiloInput }) {
  const lista = Array.isArray(servicos) ? servicos : [];
  const marcados = lista.map((x) => x.servico);
  const varios = lista.length > 1;
  const br = (v) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const trocar = (id) => aoMudar(marcados.indexOf(id) >= 0 ? lista.filter((x) => x.servico !== id)
    : PERMUTA_SERVICOS.filter((s) => s.id === id || marcados.indexOf(s.id) >= 0).map((s) => lista.find((x) => x.servico === s.id) || { servico: s.id, valor: "" }));
  const valorDe = (id, v) => aoMudar(lista.map((x) => (x.servico === id ? { ...x, valor: v } : x)));
  const erros = mostrarErros ? errosDaPermuta(lista.map((x) => ({ ...x, valor: efValorDoCampo(x.valor) })), total) : [];
  return (
    <div data-vk-permuta-servicos="1" style={{ gridColumn: "1 / -1", display: "grid", gap: 8, padding: "10px 12px", borderRadius: 10,
      background: "#fff", border: "1px solid rgba(38,36,33,0.12)" }}>
      <div style={{ fontSize: 12.5, fontWeight: 600, color: "#262421" }}>
        Serviço do escritório dado em troca <span style={{ fontWeight: 400, color: "#6b7280" }}>· pode marcar mais de um</span>
      </div>
      {PERMUTA_SERVICOS.map((s) => {
        const it = lista.find((x) => x.servico === s.id);
        return (
          <div key={s.id} style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", minWidth: 0 }}>
            <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", fontSize: 13, color: "#262421", flex: "1 1 200px", minWidth: 0 }}>
              <input type="checkbox" data-vk-permuta-servico={s.id} checked={!!it} onChange={() => trocar(s.id)} />
              {s.nome}
            </label>
            {it && varios && (
              <div style={{ flex: "0 1 160px", minWidth: 120 }}>
                <CampoValorBR style={estiloInput} valor={it.valor} placeholder="0,00" data-vk-permuta-valor={s.id}
                  aoMudar={(v) => valorDe(s.id, v)} />
              </div>
            )}
            {it && !varios && <span style={{ fontSize: 12, color: "#6b7280" }}>leva o valor todo ({br(Math.abs(Number(total) || 0))})</span>}
          </div>
        );
      })}
      {erros.map((e) => <div key={e} data-vk-permuta-erro="1" style={{ fontSize: 12, color: "#b45309" }}>{e}</div>)}
    </div>
  );
}

function CampoValorBR({ valor, aoMudar, negativo, style, onBlur, casas, ...resto }) {
  const ref = useRef(null);
  const [foco, setFoco] = useState(false);
  const [fantasma, setFantasma] = useState(null);
  const cursor = useRef(null);
  const canon = valorBRDeFora(valor);
  const tela = valorBRNaTela(canon);
  const conta = (t) => (String(t).match(/[\d,-]/g) || []).length;
  useEffect(() => {
    const el = ref.current;
    if (cursor.current == null || !el || (typeof document !== "undefined" && document.activeElement !== el)) { cursor.current = null; return; }
    const alvo = cursor.current;
    cursor.current = null;
    let pos = 0, n = 0;
    while (pos < el.value.length && n < alvo) { if (/[\d,-]/.test(el.value.charAt(pos))) n++; pos++; }
    try { el.setSelectionRange(pos, pos); } catch (e) { /* campo sem seleção */ }
  });
  // `casas`: enquanto digita, as casas decimais que faltam aparecem em cinza
  // logo depois do número ("210.000" + ",00"); ao sair do campo elas entram.
  const faltam = casas && foco ? valorBRCasasQueFaltam(tela) : "";
  useEffect(() => {
    const el = ref.current;
    if (!faltam || !el || typeof document === "undefined") { if (fantasma) setFantasma(null); return; }
    const cs = window.getComputedStyle(el);
    const ctx = (CampoValorBR.tela || (CampoValorBR.tela = document.createElement("canvas"))).getContext("2d");
    if (!ctx) return;
    ctx.font = cs.fontStyle + " " + cs.fontWeight + " " + cs.fontSize + " " + cs.fontFamily;
    const esq = (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.paddingLeft) || 0) + ctx.measureText(el.value).width - el.scrollLeft;
    const caberia = el.offsetWidth - (parseFloat(cs.paddingRight) || 0) - (parseFloat(cs.borderRightWidth) || 0) - ctx.measureText(faltam).width;
    if (esq > caberia) { if (fantasma) setFantasma(null); return; }
    const novo = { left: Math.round(esq), font: ctx.font, top: el.offsetTop, height: el.offsetHeight };
    if (!fantasma || fantasma.left !== novo.left || fantasma.font !== novo.font || fantasma.top !== novo.top || fantasma.height !== novo.height) setFantasma(novo);
  });
  const campo = (
    <input ref={ref} {...resto} style={casas ? { ...(style || {}), width: "100%", boxSizing: "border-box" } : style} type="text" inputMode="decimal" value={tela}
      onFocus={(e) => { if (casas) setFoco(true); if (resto.onFocus) resto.onFocus(e); }}
      onChange={(e) => {
        const bruto = e.target.value;
        const sel = e.target.selectionStart == null ? bruto.length : e.target.selectionStart;
        let novo = valorBRDigitado(bruto, { negativo });
        let antes = conta(valorBRDigitado(bruto.slice(0, sel), { negativo }));
        // Apagar só o ponto de milhar não mudaria nada (ele volta): apaga o
        // número ao lado dele, como a pessoa esperava.
        const tipo = (e.nativeEvent && e.nativeEvent.inputType) || "";
        if (novo === canon && bruto.length === tela.length - 1 && /^delete/.test(tipo)) {
          const k = tipo === "deleteContentForward" ? antes : antes - 1;
          if (k >= 0 && k < canon.length && /\d/.test(canon.charAt(k))) {
            novo = valorBRDigitado(canon.slice(0, k) + canon.slice(k + 1), { negativo });
            antes = k;
          }
        }
        cursor.current = Math.min(antes, conta(novo));
        aoMudar(novo);
      }}
      onBlur={(e) => {
        if (casas) setFoco(false);
        const completo = valorBRCompleto(valorBRDigitado(e.target.value, { negativo }));
        if (completo !== canon) aoMudar(completo);
        if (onBlur) onBlur(e);
      }} />
  );
  if (!casas) return campo;
  const largura = style && style.width != null ? style.width : "100%";
  return (
    <span style={{ position: "relative", display: "block", width: largura, maxWidth: "100%" }}>
      {campo}
      {faltam && fantasma && (
        <span data-vk-casas-faltando="1" aria-hidden="true" style={{ position: "absolute", left: fantasma.left, top: fantasma.top, height: fantasma.height,
          display: "flex", alignItems: "center", font: fantasma.font, color: "#9ca3af", pointerEvents: "none", whiteSpace: "pre" }}>{faltam}</span>
      )}
    </span>
  );
}

// ── "Tudo": uma linha por meio (conta ou cartão) ────────────────
// Cada conta com o saldo do banco (o informado, ou o lido do extrato), o
// calculado e a diferença; cada cartão com a fatura paga no mês, arquivo ×
// VICKE. O saldo de cada conta se digita aqui e grava ao sair do campo.
function SaldoDaContaNoMes({ meio, mes, fechado, aoGuardar }) {
  const S = EF_ESTILO;
  const inicial = () => (meio.banco == null ? "" : Number(meio.banco).toFixed(2).replace(".", ","));
  const [v, setV] = useState(inicial);
  useEffect(() => { setV(inicial()); }, [mes, meio.banco, meio.id]);
  return (
    <CampoValorBR style={{ ...S.input, width: "100%", boxSizing: "border-box", padding: "6px 9px", fontSize: 12.5, textAlign: "right" }} valor={v} placeholder="Digite o saldo" negativo
      disabled={fechado || !aoGuardar} aoMudar={setV} data-vk-saldo-meio={meio.id}
      onBlur={(e) => {
        if (!aoGuardar || fechado) return;
        const n = efNumero(valorBRCompleto(valorBRDigitado(e.target.value, { negativo: true })));
        if (n !== meio.gravado && !(n === meio.lido && meio.gravado == null)) aoGuardar(meio.id, mes, n == null ? "" : n);
      }} />
  );
}

function QuadroDosMeios({ unificado, mes, fechado, ocupado, semCartoes }) {
  const S = EF_ESTILO;
  const [aberta, setAberta] = useState("");
  const u = unificado || {};
  const dia = (d) => String(d || "").slice(0, 10).split("-").reverse().join("/");
  const num = { fontSize: 12.5, textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" };
  const th = { textAlign: "left", fontSize: 10.5, textTransform: "uppercase", letterSpacing: .4, color: "#6b7280", fontWeight: 600,
    padding: "6px 0", whiteSpace: "nowrap" };
  const corDif = (d) => (d == null ? "#6b7280" : d === 0 ? "#0474f4" : "#b45309");
  const contas = (u.lista || []).filter((x) => x.tipo === "conta");
  const cartoes = semCartoes ? [] : (u.lista || []).filter((x) => x.tipo === "cartao");
  const totalDif = u.totalBanco == null ? null : efCentavos(u.totalBanco + (u.totalAplicacao || 0) - u.totalCalculado);
  const largo = typeof window === "undefined" || window.innerWidth >= 700;
  return (
    <div data-vk-meios="1" style={{ ...S.card, display: "grid", gap: 10, minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
        <div style={{ fontSize: 13, fontWeight: 700 }}>{semCartoes ? "Saldo de cada conta" : "Contas e cartões no mês"}</div>
        <div style={{ fontSize: 12, color: "#6b7280" }}>{semCartoes ? "o saldo do banco no fim do mês contra o calculado" : "cada extrato e cada fatura conferidos juntos"}</div>
      </div>
      {/* uma linha por conta que quebra no celular: o nome e o extrato em
          cima, banco, calculado e diferença embaixo — sem rolar de lado */}
      <div style={{ display: "grid" }}>
        {largo && (
          <div style={{ display: "flex", gap: 10, padding: "0 2px 6px", borderBottom: "1px solid rgba(38,36,33,0.12)" }}>
            <span style={{ ...th, flex: "1 1 160px" }}>Conta</span><span style={{ ...th, flex: "1 1 180px" }}>Extrato do mês</span>
            <span style={{ ...th, width: 140, textAlign: "right" }}>Banco</span><span style={{ ...th, width: 120, textAlign: "right" }}>Calculado</span>
            <span style={{ ...th, width: 120, textAlign: "right" }}>Diferença</span>
          </div>
        )}
        {contas.map((x, i) => (
          <div key={x.id} data-vk-meio={x.id} style={{ display: "flex", flexWrap: "wrap", gap: "4px 10px", alignItems: "flex-start",
            padding: "8px 2px", borderTop: i ? "1px solid rgba(38,36,33,0.06)" : "none" }}>
            <span style={{ flex: "1 1 160px", fontSize: 12.5, fontWeight: 600, paddingTop: 6 }}>{x.nome}</span>
            <span style={{ flex: "1 1 180px", fontSize: 12.5, color: "#6b7280", paddingTop: 6 }}>
              {x.linhas ? `${x.linhas} ${x.linhas === 1 ? "linha" : "linhas"}` : "sem extrato"}
              {x.guardado && x.guardado.atualizadoEm ? <span style={{ color: "#9ca3af" }}> · trazido {dia(x.guardado.atualizadoEm)}</span> : null}
            </span>
            <div style={{ display: "flex", gap: 10, marginLeft: "auto", alignItems: "flex-start" }}>
              <div style={{ width: 140, textAlign: "right" }}>
                {!largo && <div style={{ ...th, padding: 0, border: "none", textAlign: "right" }}>Banco</div>}
                <SaldoDaContaNoMes meio={x} mes={mes} fechado={fechado} aoGuardar={u.aoGuardarSaldo} />
                {x.gravado == null && x.lido != null && <div style={{ fontSize: 10.5, color: "#6b7280", marginTop: 2 }}>lido do extrato</div>}
                {x.aplicacao != null && <div data-vk-meio-aplicacao="1" style={{ fontSize: 10.5, color: "#6b7280", marginTop: 2, whiteSpace: "nowrap" }}>+ aplicação {efDinheiro(x.aplicacao)}</div>}
                {x.aplicacao == null && x.id === CONTA_BANCARIA_PRINCIPAL && x.diferenca != null && Math.abs(x.diferenca) >= 0.01 && (
                  <div style={{ fontSize: 10.5, color: "#b45309", marginTop: 2, whiteSpace: "normal" }}>informe a aplicação no alto</div>
                )}
              </div>
              <div style={{ width: largo ? 120 : 92, ...num, padding: largo ? "6px 0 0" : 0 }}>
                {!largo && <div style={{ ...th, padding: 0, border: "none", textAlign: "right" }}>Calculado</div>}
                <div style={{ paddingTop: largo ? 0 : 6 }}>{efDinheiro(x.calculado)}</div>
              </div>
              <div style={{ width: largo ? 120 : 92, ...num, padding: largo ? "6px 0 0" : 0, fontWeight: 700, color: corDif(x.diferenca) }}>
                {!largo && <div style={{ ...th, padding: 0, border: "none", textAlign: "right" }}>Diferença</div>}
                <div style={{ paddingTop: largo ? 0 : 6, whiteSpace: "normal" }}>{x.diferenca == null ? (x.temMovimento ? "informe o saldo" : "—") : x.diferenca === 0 ? "✓ bate" : efDinheiro(x.diferenca)}</div>
              </div>
            </div>
          </div>
        ))}
        {contas.length > 1 && (
          <div data-vk-meios-total="1" style={{ display: "flex", flexWrap: "wrap", gap: "4px 10px", padding: "8px 2px", borderTop: "1px solid rgba(38,36,33,0.18)", fontWeight: 700, fontSize: 12.5 }}>
            <span style={{ flex: "1 1 160px" }}>Todas as contas</span>
            <div style={{ display: "flex", gap: 10, marginLeft: "auto" }}>
              <span style={{ width: 140, ...num, padding: 0 }}>{u.totalBanco == null ? "—" : efDinheiro(u.totalBanco)}</span>
              <span style={{ width: largo ? 120 : 92, ...num, padding: 0 }}>{efDinheiro(u.totalCalculado)}</span>
              <span style={{ width: largo ? 120 : 92, ...num, padding: 0, color: corDif(totalDif) }}>{totalDif == null ? "—" : totalDif === 0 ? "✓ bate" : efDinheiro(totalDif)}</span>
            </div>
          </div>
        )}
      </div>
      {cartoes.map((x) => (
        <div key={x.id} data-vk-meio={x.id} style={{ borderTop: "1px solid rgba(38,36,33,0.08)", paddingTop: 10, display: "grid", gap: 6 }}>
          <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap" }}>
            <span style={{ fontSize: 12.5, fontWeight: 600 }}>💳 {x.nome}</span>
            {!x.faturas.length && <span style={{ fontSize: 12, color: "#6b7280" }}>nenhuma fatura paga neste mês — traga o arquivo da fatura para conferir</span>}
          </div>
          {x.faturas.map((f) => {
            const chave = x.id + f.competencia;
            const status = f.jaFechada ? { t: "✓ fatura fechada", c: "#0474f4" }
              : !f.temArquivo ? { t: "sem o arquivo da fatura — fecha pelo débito do banco na fila, se o valor bater", c: "#6b7280" }
              : f.pronta ? { t: "✓ bate com o VICKE — pronta para fechar", c: "#0474f4" }
              : f.faltam.length ? { t: `falta lançar ${f.faltam.length} ${f.faltam.length === 1 ? "compra" : "compras"} (na fila abaixo)`, c: "#b45309" }
              : f.soNoVicke.length ? { t: `${f.soNoVicke.length} no VICKE e não ${f.soNoVicke.length === 1 ? "veio" : "vieram"} na fatura`, c: "#b45309" }
              : { t: `diferença de ${efDinheiro(efCentavos(f.totalArquivo - f.totalVicke))}`, c: "#b45309" };
            return (
              <div key={chave} data-vk-fatura-do-mes={chave} style={{ display: "grid", gap: 6, paddingLeft: 4 }}>
                <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", fontSize: 12.5 }}>
                  <span>Fatura de {mesAnoPorExtenso(f.competencia)}</span>
                  {f.temArquivo && <span style={{ color: "#4b5563" }}>arquivo <b style={{ fontVariantNumeric: "tabular-nums" }}>{efDinheiro(f.totalArquivo)}</b></span>}
                  <span style={{ color: "#4b5563" }}>VICKE <b style={{ fontVariantNumeric: "tabular-nums" }}>{efDinheiro(f.totalVicke)}</b></span>
                  <span style={{ color: status.c, fontWeight: 600 }}>{status.t}</span>
                  {f.pronta && u.aoFecharFatura && (
                    <button data-vk-fechar-fatura-mes={chave} style={{ ...S.btn, padding: "5px 12px", fontSize: 12, marginLeft: "auto", opacity: ocupado ? .45 : 1 }}
                      disabled={!!ocupado} onClick={() => u.aoFecharFatura(f)}>Fechar fatura</button>
                  )}
                  {f.temArquivo && f.soNoVicke.length > 0 && (
                    <button style={{ background: "none", border: "none", padding: 0, fontSize: 12, color: "#4b5563", cursor: "pointer", textDecoration: "underline", fontFamily: "inherit" }}
                      onClick={() => setAberta(aberta === chave ? "" : chave)}>{aberta === chave ? "esconder" : "ver"}</button>
                  )}
                </div>
                {aberta === chave && f.soNoVicke.length > 0 && (
                  <div data-vk-so-no-vicke="1" style={{ ...S.quadro, fontSize: 12 }}>
                    {f.soNoVicke.map((l, i) => (
                      <div key={i} style={{ display: "flex", gap: 10, flexWrap: "wrap", padding: "6px 10px", borderTop: i ? "1px solid rgba(38,36,33,0.06)" : "none" }}>
                        <span style={{ color: "#6b7280", whiteSpace: "nowrap" }}>{dia(l.compraEm)}</span>
                        <span style={{ flex: "1 1 200px", minWidth: 0 }}>{[l.obra, l.descricao || l.fornecedor].filter(Boolean).join(" · ") || "—"}{l.de > 1 ? ` · ${l.parcela}/${l.de}` : ""}{l.atrasada ? " · de fatura anterior" : ""}</span>
                        <span style={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{efDinheiro(l.valor)}</span>
                      </div>
                    ))}
                    <div style={{ padding: "6px 10px", color: "#6b7280", borderTop: "1px solid rgba(38,36,33,0.06)" }}>
                      Está no VICKE nesta fatura e não veio no arquivo do banco: confira a data da compra e as parcelas em Cartões.
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

// ── A entrada do mês ────────────────────────────────────────────
// Ao abrir o Fechamento: uma janela para trazer todos os extratos e faturas
// de uma vez. Cada arquivo é reconhecido (de qual conta, de qual cartão) e o
// checklist marca, com o ponto azul, o que já chegou. Dá para pular.
function itensDoChecklist(meios, mes) {
  const dia = (d) => String(d || "").slice(0, 10).split("-").reverse().slice(0, 2).join("/");
  const trazido = (iso) => { const q = efQuandoTrazido(iso); return q ? " · trazido em " + q : ""; };
  const itens = [];
  for (const mi of meios || []) {
    if (mi.tipo === "conta") {
      itens.push({ id: mi.id, nome: mi.nome, tipo: "conta", feito: mi.linhas > 0,
        detalhe: mi.linhas > 0 ? `${mi.linhas} ${mi.linhas === 1 ? "linha" : "linhas"}${mi.ultimoDia ? " · até " + dia(mi.ultimoDia) : ""}${trazido(mi.trazidoEm)}` : "falta o extrato" });
      continue;
    }
    const fs = mi.faturas || [];
    const fechada = fs.find((f) => f.jaFechada);
    const comArquivo = fs.find((f) => f.temArquivo);
    const esperada = fs.find((f) => f.linhasVicke && f.linhasVicke.length);
    const comData = fs.find((f) => f.trazidoEm);
    itens.push({ id: mi.id, nome: mi.nome, tipo: "cartao", feito: !!(fechada || comArquivo),
      opcional: !fs.length,
      detalhe: fechada ? `fatura de ${mesAnoPorExtenso(fechada.competencia)} fechada${trazido(comData && comData.trazidoEm)}`
        : comArquivo ? `fatura de ${mesAnoPorExtenso(comArquivo.competencia)} · ${comArquivo.casadas.length + comArquivo.faltam.length} compras${trazido(comArquivo.trazidoEm)}`
        : esperada ? `falta a fatura de ${mesAnoPorExtenso(esperada.competencia)}`
        : "traga a fatura do mês, se houver" });
  }
  return itens;
}

function EntradaDosExtratos({ mes, unificado, contas, receber, ocupado, aviso, aoFechar }) {
  const S = EF_ESTILO;
  const entrada = useRef(null);
  const [arrastando, setArrastando] = useState(false);
  const itens = itensDoChecklist((unificado && unificado.lista) || [], mes);
  const feitos = itens.filter((x) => x.feito).length;
  const obrigatorios = itens.filter((x) => !x.opcional);
  const tudo = obrigatorios.length > 0 && obrigatorios.every((x) => x.feito);
  useEffect(() => {
    const esc = (e) => { if (e.key === "Escape") aoFechar(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);
  const ponto = (feito, opcional) => (
    <span aria-hidden="true" style={{ width: 20, height: 20, borderRadius: 999, flex: "0 0 20px", display: "inline-flex", alignItems: "center",
      justifyContent: "center", fontSize: 11, fontWeight: 700, color: "#fff", transition: "background .2s, border-color .2s",
      background: feito ? "#0474f4" : "#fff", border: `2px solid ${feito ? "#0474f4" : opcional ? "rgba(38,36,33,0.15)" : "rgba(4,116,244,0.35)"}` }}>
      {feito ? "✓" : ""}
    </span>
  );
  return (
    <div data-vk-entrada-extratos="1" style={{ position: "fixed", inset: 0, background: "rgba(17,24,39,0.45)", zIndex: 1000,
      display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "max(16px, 6vh) 12px", overflowY: "auto" }}>
      <div style={{ background: "#fff", borderRadius: 18, width: "min(560px, 100%)", boxShadow: "0 20px 50px rgba(0,0,0,0.25)",
        display: "flex", flexDirection: "column", maxHeight: "calc(100vh - 32px)" }}>
        <div style={{ padding: "18px 20px 6px", display: "flex", gap: 12, alignItems: "flex-start" }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: "#111827" }}>Extratos de {efMesPorExtenso(mes)}</div>
            <div style={{ fontSize: 12.5, color: "#6b7280", marginTop: 3, lineHeight: 1.45 }}>
              Traga os extratos das contas e as faturas dos cartões, todos juntos. Cada arquivo vai para o lugar dele.
            </div>
          </div>
          <button style={{ ...S.btnSec, padding: "6px 12px" }} onClick={aoFechar}>Pular</button>
        </div>
        <div style={{ overflowY: "auto", padding: "10px 20px 4px", display: "grid", gap: 12 }}>
          <div data-vk-entrada-soltar="1"
            onDragOver={(e) => { e.preventDefault(); if (!arrastando) setArrastando(true); }}
            onDragLeave={(e) => { if (e.currentTarget === e.target) setArrastando(false); }}
            onDrop={(e) => { e.preventDefault(); setArrastando(false); receber(e.dataTransfer && e.dataTransfer.files); }}
            onClick={() => entrada.current && entrada.current.click()}
            style={{ border: `1.5px dashed ${arrastando ? "#0474f4" : "rgba(38,36,33,0.22)"}`, background: arrastando ? "#eef5ff" : "#fafbfc",
              borderRadius: 14, padding: "22px 14px", textAlign: "center", cursor: "pointer", transition: "background .12s, border-color .12s" }}>
            <div style={{ fontSize: 13.5, fontWeight: 600, color: arrastando ? "#0474f4" : "#262421" }}>
              {ocupado ? ocupado : arrastando ? "Pode soltar" : "Arraste os arquivos aqui ou clique para escolher"}
            </div>
            <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 4 }}>OFX, CNAB, Excel, CSV ou HTML — vários de uma vez</div>
          </div>
          <input ref={entrada} type="file" multiple data-vk-entrada-arquivos="1" style={{ display: "none" }}
            accept=".xlsx,.xlsm,.xls,.csv,.tsv,.txt,.ofx,.ofc,.html,.htm,.xml,.ret,.rem,.cnab,.pdf"
            onChange={(e) => { const fs = Array.from(e.target.files || []); e.target.value = ""; receber(fs); }} />
          <ArquivosEsperando unificado={unificado} contas={contas} />
          {aviso && <div data-vk-entrada-aviso="1" style={{ fontSize: 12, color: "#0474f4", lineHeight: 1.45 }}>{aviso}</div>}
          <div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 6 }}>
              <span style={{ fontSize: 10.5, textTransform: "uppercase", letterSpacing: .5, color: "#6b7280", fontWeight: 600 }}>Checklist</span>
              <span style={{ fontSize: 11.5, color: "#9ca3af" }}>{feitos} de {itens.length}</span>
            </div>
            <div style={{ display: "grid" }}>
              {itens.map((x, k) => (
                <div key={x.id} data-vk-checklist-item={x.id} data-vk-feito={x.feito ? "1" : "0"}
                  style={{ display: "flex", gap: 12, alignItems: "center", padding: "9px 2px", borderTop: k ? "1px solid rgba(38,36,33,0.06)" : "none" }}>
                  {ponto(x.feito, x.opcional)}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>{x.tipo === "cartao" ? "💳 " : ""}{x.nome}</div>
                    <div style={{ fontSize: 11.5, color: x.feito ? "#4b5563" : "#9ca3af", marginTop: 1 }}>{x.detalhe}</div>
                  </div>
                  <span style={{ fontSize: 10.5, color: "#9ca3af", whiteSpace: "nowrap" }}>{x.tipo === "cartao" ? "cartão" : "conta"}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div style={{ padding: "12px 20px 16px", display: "flex", gap: 8, justifyContent: "flex-end", alignItems: "center",
          borderTop: "1px solid rgba(38,36,33,0.08)", marginTop: 8 }}>
          <span style={{ fontSize: 11.5, color: "#6b7280", marginRight: "auto" }}>
            {tudo ? "Tudo chegou." : "Dá para pular e trazer depois."}
          </span>
          <button style={S.btnSec} onClick={aoFechar}>Fechar</button>
          <button data-vk-entrada-conferir="1" style={S.btn} onClick={aoFechar}>Conferir o mês</button>
        </div>
      </div>
    </div>
  );
}

// Os arquivos que chegaram sem dizer de onde são: a pessoa escolhe.
function ArquivosEsperando({ unificado, contas }) {
  const S = EF_ESTILO;
  const [escolha, setEscolha] = useState({});
  const [colunas, setColunas] = useState({});      // { [p.id]: { data, valor, historico } }
  const lista = (unificado && unificado.pendentes) || [];
  if (!lista.length) return null;
  const sel = { ...S.input, width: "auto", minWidth: 150, maxWidth: "100%", padding: "6px 9px", cursor: "pointer" };
  return (
    <div data-vk-pendentes="1" style={{ display: "grid", gap: 8 }}>
      {lista.map((p) => {
        // arquivo sem dono pode ser conta ou cartão (fatura sem marca)
        const cartoesOp = unificado.cartoes || [];
        const soCartao = p.tipo === "cartao";
        const opcoes = soCartao ? cartoesOp : (contas || []).concat(cartoesOp);
        const v = escolha[p.id] != null ? escolha[p.id] : (p.cartaoSugerido || (soCartao && cartoesOp.length === 1 ? cartoesOp[0].id : ""));
        const ehCartao = cartoesOp.some((c) => c.id === v);
        // fatura que não deu para ler: a pessoa aponta as colunas aqui mesmo
        const naoLe = (soCartao || ehCartao) && (() => { const r = movimentosDoCartao(p.linhas || [], { forcar: true }); return !!r.erro || !r.movimentos.length; })();
        const precisaColunas = (!!p.semColunas && (soCartao || ehCartao)) || naoLe;
        const guia = precisaColunas ? colunasParaEscolher(p.linhas) : null;
        const cols = precisaColunas ? { ...guia.sugestao, ...(colunas[p.id] || {}) } : null;
        const colunasOk = !precisaColunas || (cols.data >= 0 && cols.valor >= 0 && cols.data !== cols.valor);
        const mudarCol = (k, val) => setColunas((x) => ({ ...x, [p.id]: { ...(x[p.id] || {}), [k]: Number(val) } }));
        return (
          <div key={p.id} data-vk-pendente={p.nome} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap",
            padding: "8px 10px", border: "1px solid rgba(180,83,9,0.35)", background: "#fffbeb", borderRadius: 10, fontSize: 12.5 }}>
            <span style={{ flex: "1 1 220px", minWidth: 0, overflowWrap: "anywhere" }}><b>{p.nome}</b> — {p.motivo || "de onde é?"}</span>
            {opcoes.length > 0 && (
              <select style={sel} value={v} data-vk-pendente-destino="1"
                onChange={(e) => setEscolha((x) => ({ ...x, [p.id]: e.target.value }))}>
                <option value="">{soCartao ? "— cartão —" : cartoesOp.length ? "— conta ou cartão —" : "— conta —"}</option>
                {soCartao || !cartoesOp.length
                  ? opcoes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)
                  : (<>
                    <optgroup label="Extrato da conta">{(contas || []).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</optgroup>
                    <optgroup label="Fatura do cartão">{cartoesOp.map((c) => <option key={c.id} value={c.id}>💳 {c.nome}</option>)}</optgroup>
                  </>)}
              </select>
            )}
            {precisaColunas && (
              <div data-vk-colunas-fatura="1" style={{ flexBasis: "100%", display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
                <div style={{ flexBasis: "100%", fontSize: 12, color: "#78350f" }}>
                  Não consegui ler esta fatura sozinho. Aponte as colunas uma vez — o formato fica lembrado para as próximas.
                </div>
                {[["data", "Data da compra"], ["valor", "Valor (R$)"], ["historico", "Descrição"]].map(([k, rot]) => (
                  <label key={k} style={{ display: "grid", gap: 3, flex: "1 1 160px", minWidth: 0 }}>
                    <span style={{ fontSize: 10.5, textTransform: "uppercase", letterSpacing: .4, color: "#6b7280" }}>{rot}</span>
                    <select style={{ ...sel, width: "100%" }} value={cols[k] >= 0 ? cols[k] : ""} data-vk-coluna-fatura={k}
                      onChange={(e) => mudarCol(k, e.target.value === "" ? -1 : e.target.value)}>
                      <option value="">— escolha —</option>
                      {guia.opcoes.map((o) => <option key={o.i} value={o.i}>{o.rotulo}</option>)}
                    </select>
                  </label>
                ))}
              </div>
            )}
            {opcoes.length > 0 && (
              <button data-vk-pendente-guardar="1" style={{ ...S.btn, padding: "6px 12px", fontSize: 12, opacity: v && colunasOk ? 1 : .45 }} disabled={!v || !colunasOk}
                onClick={() => unificado.aoDestinar(p, v, precisaColunas ? { data: cols.data, valor: cols.valor, historico: cols.historico } : null)}>
                {p.semColunas && !precisaColunas ? "Escolher colunas" : "Guardar"}</button>
            )}
            <button style={{ ...S.btnSec, padding: "6px 12px", fontSize: 12 }} onClick={() => unificado.aoDescartar(p)}>Descartar</button>
          </div>
        );
      })}
    </div>
  );
}

function FechamentoEscritorioTela({ lancs, linhas, fechamentos, mes, aoTrocarMes, aoMarcar, aoMarcarTodos, aoFechar, aoReabrir, ocupado, extrato, aoGuardarAplicacao, aoGuardarBanco, aoLancarIrAplicacao, contasDoMes, jurosInvestidores, aoLancarRendimento, contas, unificado }) {
  const S = EF_ESTILO;
  const contaId = (contas && contas.atual && contas.atual.id) || CONTA_BANCARIA_PRINCIPAL;
  const naPrincipal = contaId === CONTA_BANCARIA_PRINCIPAL;
  // "Tudo": todas as contas e cartões juntos (o mês fecha daqui também)
  const modoTodas = !!unificado;
  const variasContas = !!(contas && contas.lista && contas.lista.length > 1);
  const nomePrincipal = ((contas && contas.lista) || []).find((c) => c.principal)?.nome || "conta principal";
  const [formConta, setFormConta] = useState(null);   // { id?, nome, saldoInicial, desde }
  // A conferência é feita ao longo do mês, com o extrato parcial: por isso
  // a tela abre mostrando só o que ainda falta bater.
  const [soPendentes, setSoPendentes] = useState(true);
  // O fechamento em quatro etapas — arquivos, pendências, saldos, fechar.
  // "" = a tela escolhe: a primeira que ainda não está certa.
  const [etapaEscolhida, setEtapaEscolhida] = useState("");
  const [verConferencia, setVerConferencia] = useState(false);
  useEffect(() => { setEtapaEscolhida(""); }, [mes]);
  const meses = (linhas || []).map((l) => l.mes);
  const linha = (linhas || []).find((l) => l.mes === mes);
  const certos = useMemo(() => new Set(((extrato && extrato.resultado && extrato.resultado.casados) || [])
    .filter((c) => casamentoCerto(c) && c.lancamento).map((c) => c.lancamento.id)), [extrato && extrato.resultado]);
  const conf = conferenciaDoMes(lancs, mes, { certos });
  // O lançamento que casou com o banco, mas em dúvida: a confirmação também
  // fica na linha dele aqui, não só no quadro lá de cima.
  const duvidaDe = useMemo(() => {
    const m = {};
    for (const c of ((extrato && extrato.resultado && extrato.resultado.casados) || [])) {
      if (c && c.lancamento && !casamentoCerto(c) && !c.lancamento.conferido) m[c.lancamento.id] = c;
    }
    return m;
  }, [extrato && extrato.resultado]);
  const registro = (fechamentos || {})[mes] || {};
  const fechado = mesEstaFechado(mes, fechamentos);
  // O saldo do banco: o que foi informado ao fechar; sem ele, o da última
  // linha SALDO do extrato do mês — o arquivo já traz o número.
  const saldoLido = extrato && extrato.saldoLido != null ? extrato.saldoLido : null;
  // o saldo gravado é o DESTA conta (a principal no registro do mês, as
  // outras em registro.contas)
  const saldoBancoGravado = saldoBancoDaContaNoMes(fechamentos, mes, contaId);
  const bancoInicial = () => (saldoBancoGravado != null ? Number(saldoBancoGravado).toFixed(2).replace(".", ",")
    : saldoLido != null ? saldoLido.toFixed(2).replace(".", ",") : "");
  const [banco, setBanco] = useState(() => bancoInicial());
  // Volta ao gravado só quando muda o mês ou o saldo gravado/lido — não a
  // cada gravação do registro (a aplicação grava nele e apagava o saldo do
  // banco que estava sendo digitado).
  useEffect(() => {
    setBanco(bancoInicial());
  }, [mes, saldoBancoGravado, saldoLido, contaId]);
  const bancoDoExtrato = saldoBancoGravado == null && saldoLido != null && efNumero(banco) === saldoLido;
  const saldoBanco = modoTodas ? unificado.totalBanco : efNumero(banco);
  const calculado = modoTodas ? unificado.totalCalculado : (linha ? linha.saldoExtrato : 0);
  // fechar pelo "Tudo" grava o saldo da conta principal, como fechar nela
  const saldoParaFechar = modoTodas ? unificado.saldoPrincipal : saldoBanco;
  const aplicacaoGravada = saldoAplicacaoDoMes(fechamentos, mes);
  const [aplicacao, setAplicacao] = useState(aplicacaoGravada == null ? "" : aplicacaoGravada.toFixed(2).replace(".", ","));
  // Com a aplicação informada, a régua é banco + aplicação: a diferença
  // para o calculado é a receita financeira do mês.
  const aplicacaoAtual = efNumero(aplicacao);
  const mesAntApl = (() => { const [a, m] = String(mes).split("-").map(Number); return new Date(Date.UTC(a, m - 2, 1)).toISOString().slice(0, 7); })();
  const rendimentoDoMes = rendimentoLancadoNoMes(lancs, mes);
  const comAplicacao = aplicacaoAtual != null;
  const diferenca = comAplicacao
    ? receitaFinanceiraDoMes(calculado, saldoBanco, aplicacaoAtual)
    : diferencaDeFechamento(calculado, saldoBanco == null ? "" : saldoBanco);
  // a aplicação voltou menor: o VICKE diz se é o IR/IOF do resgate total
  const extAplic = extrato && extrato.checagem ? extrato.checagem.extrato || {} : {};
  const analiseApl = comAplicacao ? analiseDaAplicacao(saldoAplicacaoDoMes(fechamentos, mesAntApl), extAplic.aplicacoes, extAplic.resgates, aplicacaoAtual, diferenca) : null;
  // o mês fecha pela conta principal (que confere as outras junto)
  const podeFechar = !fechado && diferenca === 0 && !ocupado && (modoTodas || (naPrincipal && !(contas && contas.todas)));
  useEffect(() => {
    setAplicacao(aplicacaoGravada == null ? "" : aplicacaoGravada.toFixed(2).replace(".", ","));
  }, [mes, aplicacaoGravada]);
  // Colar o extrato: com a tela de fechamento aberta, um Ctrl+V de arquivo
  // em qualquer ponto dela entra como se tivesse sido arrastado.
  const receberRef = useRef(null);
  receberRef.current = extrato && extrato.receber;
  const temExtrato = !!extrato;
  useEffect(() => {
    if (!temExtrato || typeof window === "undefined") return undefined;
    const aoColar = (e) => {
      // Já tratado por outro campo (o anexo do lançamento), ou há um campo de
      // anexo aberto na tela, ou colando dentro de um campo de texto: o
      // arquivo não é extrato.
      if (e.defaultPrevented || (window.__vkCampoAnexoNaTela || 0) > 0) return;
      const alvo = e.target;
      if (alvo && (alvo.tagName === "INPUT" || alvo.tagName === "TEXTAREA" || alvo.isContentEditable)) return;
      const f = arquivoDoColar(e.clipboardData);
      if (!f || !receberRef.current) return;
      e.preventDefault();
      receberRef.current(f);
    };
    window.addEventListener("paste", aoColar);
    return () => window.removeEventListener("paste", aoColar);
  }, [temExtrato]);

  const salvarFormConta = async () => {
    const f = formConta || {};
    if (!String(f.nome || "").trim()) return;
    await contas.aoSalvar({ ...f, saldoInicial: efNumero(f.saldoInicial) || 0 });
    setFormConta(null);
  };
  const outraSit = (id) => ((contas && contas.outras) || []).find((x) => x.conta.id === id) || null;

  // ── As verificações do mês: cada etapa tem a sua, e o mês só fecha com
  // todas certas. O que falta aparece por extenso, com o caminho.
  const res = extrato && extrato.resultado;
  const fila = extrato && extrato.fila;
  const sugDe = (m) => (fila && fila.sugestao ? fila.sugestao(m) : null);
  // o débito que é a fatura (valor igual ao VICKE) sai da lista do banco: a
  // fatura aparece uma vez só, em "Faturas dos cartões", com o botão dela
  const ehDebitoDeFatura = (m) => {
    if (!modoTodas || !m || m._cartao) return false;
    const sg = sugDe(m);
    return !!(sg && sg.faturaDoCartao && sg.faturaDoCartao.exata);
  };
  const itensArq = modoTodas ? itensDoChecklist((unificado && unificado.lista) || [], mes) : [];
  const arqObrig = itensArq.filter((x) => !x.opcional);
  const semDono = modoTodas ? ((unificado && unificado.pendentes) || []).length : 0;
  const arquivosOk = modoTodas ? (arqObrig.length > 0 && arqObrig.every((x) => x.feito) && !semDono)
    : !!(res && ((extrato.guardado) || (extrato.origem) || (res.resumo && res.resumo.movimentos > 0)));
  const faturasDoMes = modoTodas ? ((unificado && unificado.faturas) || []).filter((f) => f && (f.temArquivo || (f.linhasVicke || []).length || f.lancamentoDaFatura)) : [];
  const faturasAbertas = faturasDoMes.filter((f) => !f.jaFechada);
  const linhasBanco = res ? (res.noBancoSemPar || []).filter((m) => !ehDebitoDeFatura(m)) : [];
  const duvidasN = res ? (res.casados || []).filter((c) => c && c.lancamento && !casamentoCerto(c) && !c.lancamento.conferido
    && !((c.lancamento.origem || {}).parte === "recebido-eng")).length : 0;
  const semBancoN = res ? (res.contabilizadoSemPar || []).length : 0;
  // marcados "fora da conta" à mão: sem par no banco nem no cartão
  const semContrapartida = lancamentosSemContrapartida(lancs, mes);
  const contasAbertas = (contasDoMes && contasDoMes.itens) || [];
  const jurosAReservar = (jurosInvestidores && jurosInvestidores.itens) || [];
  const pendenciasN = linhasBanco.length + faturasAbertas.length + duvidasN + semBancoN + semContrapartida.length + contasAbertas.length + (jurosAReservar.length ? 1 : 0);
  const pendenciasOk = !!res && pendenciasN === 0;
  const checagemOk = !(extrato && extrato.checagem) || !!extrato.checagem.bate;
  const temAplicacaoNoMes = !!(extrato && extrato.checagem && ((extrato.checagem.extrato || {}).aplicacoes || (extrato.checagem.extrato || {}).resgates));
  const aplicacaoOk = !temAplicacaoNoMes || aplicacaoGravada != null;
  const saldoOk = diferenca === 0;
  const saldosOk = saldoOk && checagemOk && aplicacaoOk;
  // com cartão ou outra conta, o mês fecha SÓ em "Tudo": na aba de uma
  // conta as faturas dos cartões não entram na conferência
  const lugarOk = modoTodas || (naPrincipal && !(contas && contas.todas));
  const verificacoes = [
    { id: "arquivos", ok: arquivosOk, texto: modoTodas ? `Extratos e faturas do mês trazidos (${itensArq.filter((x) => x.feito).length} de ${itensArq.length})` : "Extrato do mês trazido" },
    { id: "pendencias", ok: pendenciasOk, texto: !res ? "Pendências: traga o extrato para conferir" : pendenciasN ? `Pendências resolvidas — ${pendenciasN === 1 ? "falta 1" : "faltam " + pendenciasN}` : "Pendências resolvidas" },
    { id: "saldos", ok: saldoOk, texto: diferenca == null ? "Saldo do banco informado e igual ao calculado" : saldoOk ? "Saldo do banco igual ao calculado" : `Saldo do banco igual ao calculado — diferença de ${efDinheiro(diferenca)}` },
    { id: "saldos", ok: checagemOk, texto: "Débitos × créditos do mês batem com o banco" },
    ...(temAplicacaoNoMes ? [{ id: "saldos", ok: aplicacaoOk, texto: "Saldo da aplicação do mês informado" }] : []),
  ];
  const tudoCerto = verificacoes.every((v) => v.ok) && lugarOk;
  const etapas = [
    { id: "arquivos", n: 1, nome: "Arquivos", ok: arquivosOk,
      status: modoTodas ? `${itensArq.filter((x) => x.feito).length} de ${itensArq.length} trazidos${semDono ? ` · ${semDono} sem dono` : ""}` : (arquivosOk ? "extrato trazido" : "falta o extrato") },
    { id: "pendencias", n: 2, nome: "Pendências", ok: pendenciasOk,
      status: !res ? "depois dos arquivos" : pendenciasN ? (pendenciasN === 1 ? "1 pendência" : `${pendenciasN} pendências`) : "tudo resolvido" },
    { id: "saldos", n: 3, nome: "Saldos", ok: saldosOk,
      status: saldosOk ? "tudo confere" : diferenca == null ? "informe o saldo" : !saldoOk ? `diferença ${efDinheiro(diferenca)}` : !checagemOk ? "débito × crédito não bate" : "informe a aplicação" },
    { id: "fechar", n: 4, nome: "Fechar o mês", ok: fechado,
      status: fechado ? "mês fechado" : tudoCerto ? "pronto para fechar" : "bloqueado" },
  ];
  const etapaAtual = etapaEscolhida || (fechado ? "fechar" : ((etapas.find((e) => !e.ok) || etapas[3]).id));
  const irPara = (id) => setEtapaEscolhida(id);
  const proxima = (id) => { const i = etapas.findIndex((e) => e.id === id); return etapas[i + 1] || null; };
  const rodapeDaEtapa = (id, ok, aviso) => {
    const px = proxima(id);
    if (!px) return null;
    return (
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end" }}>
        {!ok && aviso && (
          <span style={{ fontSize: 12.5, color: "#b45309", marginRight: "auto", lineHeight: 1.5 }}>
            {aviso}{px.id !== "fechar" && <span style={{ color: "#4b5563" }}> Dá para seguir e ir conferindo o que já chegou; o mês só fecha com tudo completo.</span>}
          </span>
        )}
        {/* Fechamento parcial: as etapas 1 a 3 não travam a seguinte — só o
            "Fechar o mês" exige tudo verde. */}
        <button data-vk-proxima-etapa={px.id} data-vk-parcial={ok ? undefined : "1"}
          style={ok || px.id !== "fechar" ? (ok ? S.btn : { ...S.btnSec, minHeight: 40 }) : { ...S.btn, opacity: .45 }}
          disabled={!ok && px.id === "fechar"} onClick={() => irPara(px.id)}>
          {ok || px.id === "fechar" ? `Próximo: ${px.nome.toLowerCase()} →` : `Seguir para ${px.nome.toLowerCase()} assim mesmo →`}</button>
      </div>
    );
  };
  const cabecalhoDaEtapa = (titulo, explica) => (
    <div style={{ display: "grid", gap: 3 }}>
      <div style={{ fontSize: 15, fontWeight: 700, color: "#111827" }}>{titulo}</div>
      <div style={{ fontSize: 12.5, color: "#4b5563", lineHeight: 1.5 }}>{explica}</div>
    </div>
  );

  return (
    <div style={{ display: "grid", gap: 14 }}>
      {/* As contas bancárias do escritório: cada uma confere com o extrato
          dela; o mês fecha na principal, com as outras batendo. */}
      {contas && (
        <div data-vk-contas-banco="1" style={{ ...S.card, display: "grid", gap: 10, padding: "12px 16px" }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <span style={{ fontSize: 10.5, textTransform: "uppercase", letterSpacing: .5, color: "#6b7280", marginRight: 4 }}>Conta</span>
            {contas.todas && (
              <button data-vk-conta-banco={EF_TODAS_AS_CONTAS} style={S.aba(modoTodas)} onClick={() => contas.aoTrocar(EF_TODAS_AS_CONTAS)}
                title="Todos os extratos e faturas juntos">Tudo</button>
            )}
            {contas.lista.map((c) => {
              const sit = c.principal ? null : outraSit(c.id);
              const marca = !sit || !sit.temMovimento ? "" : sit.diferenca === 0 ? " ✓" : " •";
              return (
                <button key={c.id} data-vk-conta-banco={c.id} style={S.aba(c.id === contaId)} onClick={() => contas.aoTrocar(c.id)}
                  title={sit && sit.temMovimento ? (sit.diferenca === 0 ? "bate com o banco" : sit.diferenca == null ? "falta o extrato" : `diferença ${efDinheiro(sit.diferenca)}`) : ""}>
                  {c.nome}{marca}
                </button>
              );
            })}
            {!formConta && (
              <button style={{ ...S.btnSec, padding: "6px 12px" }} data-vk-nova-conta-banco="1"
                onClick={() => setFormConta({ nome: "", saldoInicial: "", desde: mes })}>＋ Conta bancária</button>
            )}
            {!formConta && !modoTodas && (
              <button style={{ background: "none", border: "none", padding: "6px 2px", fontSize: 12, color: "#6b7280", cursor: "pointer", textDecoration: "underline", fontFamily: "inherit" }}
                onClick={() => setFormConta({ ...contas.atual, saldoInicial: contas.atual.saldoInicial == null ? "" : String(contas.atual.saldoInicial).replace(".", ",") })}>
                editar {contas.atual.nome}
              </button>
            )}
          </div>
          {formConta && (
            <div data-vk-form-conta-banco="1" style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end",
              padding: 12, border: "1px solid rgba(38,36,33,0.12)", borderRadius: 12 }}>
              <div style={{ flex: "2 1 200px", minWidth: 0 }}><div style={S.rot}>Nome da conta</div>
                <input style={S.input} autoFocus value={formConta.nome} placeholder="Digite o nome do banco"
                  onChange={(e) => setFormConta({ ...formConta, nome: e.target.value })} /></div>
              {formConta.id !== CONTA_BANCARIA_PRINCIPAL && (
                <>
                  <div style={{ flex: "1 1 140px", minWidth: 0 }}><div style={S.rot}>Saldo no início</div>
                    <CampoValorBR style={S.input} valor={formConta.saldoInicial} placeholder="0,00" negativo
                      aoMudar={(v) => setFormConta({ ...formConta, saldoInicial: v })} /></div>
                  <div style={{ flex: "1 1 150px", minWidth: 0 }}><div style={S.rot}>Desde (mês)</div>
                    <input style={S.input} type="month" value={formConta.desde || ""}
                      onChange={(e) => setFormConta({ ...formConta, desde: e.target.value })} /></div>
                </>
              )}
              <div style={{ display: "flex", gap: 8 }}>
                <button style={S.btnSec} onClick={() => setFormConta(null)}>Cancelar</button>
                <button style={{ ...S.btn, opacity: String(formConta.nome || "").trim() ? 1 : .45 }} disabled={!String(formConta.nome || "").trim()}
                  onClick={salvarFormConta}>Salvar</button>
              </div>
            </div>
          )}
          {modoTodas ? (
            <div style={{ fontSize: 11.5, color: "#6b7280", lineHeight: 1.45 }}>
              Todas as contas e cartões juntos. Dinheiro de uma conta sua para outra é <b>transferência</b>: fica fora do resultado.
            </div>
          ) : variasContas && (
            <div style={{ fontSize: 11.5, color: "#6b7280", lineHeight: 1.45 }}>
              Cada conta confere com o extrato dela. Dinheiro que vai de uma conta sua para a outra é <b>transferência entre contas</b>:
              não entra no resultado e, no saldo total, as duas pontas se anulam.
            </div>
          )}
        </div>
      )}
      {/* O mês e as quatro etapas. Cada etapa diz o que falta; o mês só
          fecha com todas certas. */}
      <div data-vk-fecho-cabecalho="1" style={{ ...S.card, display: "grid", gap: 12 }}>
        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <Selecao value={mes} onChange={(e) => aoTrocarMes(e.target.value)} aria-label="Mês do fechamento"
            style={{ ...S.input, padding: "7px 10px", width: 200, cursor: "pointer", fontWeight: 600 }}>
            {meses.slice().sort((a, b) => String(b).localeCompare(String(a)))
              .map((m) => <option key={m} value={m}>{efMesPorExtenso(m) + (mesEstaFechado(m, fechamentos) ? " ✓" : "")}</option>)}
          </Selecao>
          <span style={{ fontSize: 12.5, color: fechado ? "#15803d" : "#4b5563", fontWeight: fechado ? 600 : 400 }}>
            {fechado ? `✓ Fechado em ${String(registro.fechadoEm || "").slice(0, 10).split("-").reverse().join("/")}`
              : "Quatro etapas. Dá para ir conferindo aos poucos; o mês só fecha com tudo conferido."}
          </span>
          {ocupado && <span style={{ fontSize: 12, color: "#6b7280", marginLeft: "auto" }}>{ocupado}</span>}
        </div>
        <nav aria-label="Etapas do fechamento" data-vk-etapas-fecho="1"
          style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 8 }}>
          {etapas.map((e) => {
            const ativa = etapaAtual === e.id;
            const corStatus = e.ok ? "#15803d" : (e.id === "pendencias" && res) || (e.id === "saldos" && pendenciasOk) ? "#b45309" : "#6b7280";
            return (
              <button key={e.id} type="button" data-vk-etapa={e.id} data-vk-etapa-ok={e.ok ? "1" : "0"} aria-current={ativa ? "step" : undefined}
                onClick={() => irPara(e.id)}
                style={{ display: "flex", gap: 10, alignItems: "center", padding: "10px 12px", minHeight: 52, borderRadius: 12, cursor: "pointer",
                  fontFamily: "inherit", textAlign: "left", background: ativa ? "#fff" : "#f8fafc",
                  border: ativa ? "2px solid #0474f4" : "1px solid rgba(38,36,33,0.12)" }}>
                <span aria-hidden="true" style={{ flex: "0 0 26px", width: 26, height: 26, borderRadius: 999, display: "inline-flex", alignItems: "center",
                  justifyContent: "center", fontSize: 12.5, fontWeight: 700,
                  background: e.ok ? "#15803d" : ativa ? "#0474f4" : "#e5e7eb", color: e.ok || ativa ? "#fff" : "#374151" }}>{e.ok ? "✓" : e.n}</span>
                <span style={{ display: "grid", gap: 1, minWidth: 0 }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>{e.nome}</span>
                  <span style={{ fontSize: 11.5, color: corStatus, fontWeight: e.ok ? 600 : 500 }}>{e.status}</span>
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* ── Etapa 3 · Saldos ── */}
      {etapaAtual === "saldos" && (
        <div style={{ ...S.card, display: "grid", gap: 6 }}>
          {cabecalhoDaEtapa("3 · Saldos", "O saldo de cada conta no último dia do mês, como o banco mostra, contra o que o VICKE calcula. Com a aplicação informada, a régua é banco + aplicação.")}
        </div>
      )}
      {/* Todos os blocos com a mesma régua: rótulo, campo (38px) e uma linha
          de apoio embaixo. Assim os campos e os números ficam sempre na mesma
          altura, tenham ou não a linha de apoio. */}
      {etapaAtual === "saldos" && (() => {
        const rot = { fontSize: 10.5, textTransform: "uppercase", letterSpacing: .5, color: "#6b7280", lineHeight: "14px", height: 14, whiteSpace: "nowrap" };
        const apoio = { fontSize: 10.5, color: "#6b7280", lineHeight: "14px", minHeight: 14, whiteSpace: "nowrap" };
        const caixa = { height: 38, boxSizing: "border-box" };
        const numero = { ...caixa, display: "flex", alignItems: "center", fontSize: 16, fontWeight: 700, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" };
        const bloco = (chave, rotulo, controle, linhaDeApoio, extra) => (
          <div key={chave} data-vk-bloco-fecho={chave} style={{ display: "grid", gridTemplateRows: "14px 38px auto", gap: 4, ...(extra || {}) }}>
            <span style={rot}>{rotulo}</span>
            {controle}
            <span style={apoio}>{linhaDeApoio || "\u00a0"}</span>
          </div>
        );
        const totalComBanco = aplicacaoGravada != null && saldoBanco != null ? efCentavos(saldoBanco + aplicacaoGravada) : null;
        return (
          <div style={{ ...S.card, display: "flex", gap: 16, alignItems: "flex-start", flexWrap: "wrap" }}>
            {modoTodas ? bloco("banco", "Saldo dos bancos", (
              <div data-vk-total-bancos="1" style={numero}>{saldoBanco == null
                ? <span style={{ fontSize: 13, fontWeight: 500, color: "#6b7280" }}>informe na tabela</span> : efDinheiro(saldoBanco)}</div>
            ), "soma das contas") : bloco("banco", "Saldo do banco", (
              <CampoValorBR style={{ ...S.input, ...caixa, width: 150 }} valor={banco} placeholder="0,00" negativo
                disabled={fechado} aoMudar={setBanco}
                onBlur={(e) => {
                  // grava o saldo digitado no mês (sem fechar): é ele que soma
                  // com a aplicação no total do Extrato
                  if (!aoGuardarBanco || fechado) return;
                  const v = efNumero(valorBRCompleto(valorBRDigitado(e.target.value, { negativo: true })));
                  if (v !== saldoBancoGravado) aoGuardarBanco(mes, v == null ? "" : v);
                }} />
            ), bancoDoExtrato ? "lido do extrato" : "")}
            {bloco("calculado", "Saldo calculado", <div style={numero}>{efDinheiro(calculado)}</div>)}
            {bloco("diferenca", comAplicacao ? "Receita financeira" : "Diferença", (
              <div style={{ ...numero, color: diferenca === 0 ? "#0474f4" : (diferenca == null ? "#6b7280" : comAplicacao && diferenca > 0 ? "#047857" : "#b45309") }}>
                {diferenca == null ? "informe o saldo" : efDinheiro(diferenca)}
              </div>
            ), comAplicacao && diferenca != null
              ? (diferenca > 0 ? "banco + aplicação − calculado" : diferenca < 0 ? (analiseApl && analiseApl.tipo === "ir_iof" ? "IR e IOF do resgate total" : "aplicação abaixo do esperado") : rendimentoDoMes ? "rendimento lançado" : "")
              : "")}
            {/* A aplicação não entra na conferência com o banco: é outro saldo,
                informado à mão, e grava ao sair do campo — sem fechar o mês. */}
            {aoGuardarAplicacao && bloco("aplicacao", "Saldo da aplicação", (
              <CampoValorBR style={{ ...S.input, ...caixa, width: 150 }} valor={aplicacao} placeholder="0,00" disabled={fechado}
                aoMudar={setAplicacao}
                onBlur={(e) => {
                  const v = efNumero(valorBRCompleto(valorBRDigitado(e.target.value)));
                  if (v !== aplicacaoGravada) aoGuardarAplicacao(mes, v == null ? "" : v);
                }} />
            ), aplicacaoGravada == null ? "investimento · fim do mês" : "", { paddingLeft: 16, borderLeft: "1px solid rgba(38,36,33,0.12)" })}
            {/* O total é o que o escritório tem: a conta corrente (o saldo do
                banco) mais o que está aplicado. */}
            {aoGuardarAplicacao && aplicacaoGravada != null && bloco("total", "Conta + aplicação", (
              <div data-vk-total-disponivel="1" style={numero}>{totalComBanco == null ? <span style={{ fontSize: 13, fontWeight: 500, color: "#6b7280" }}>informe o saldo do banco</span> : efDinheiro(totalComBanco)}</div>
            ))}
            {!fechado && analiseApl && (
              <div data-vk-analise-aplicacao={analiseApl.tipo} style={{ flexBasis: "100%", fontSize: 12.5, lineHeight: 1.5, borderRadius: 10, padding: "9px 11px",
                color: analiseApl.tipo === "ir_iof" ? "#1e3a5f" : "#92400e", background: analiseApl.tipo === "ir_iof" ? "#eef5ff" : "#fffbeb",
                border: `1px solid ${analiseApl.tipo === "ir_iof" ? "rgba(4,116,244,0.3)" : "#fde68a"}`,
                display: "flex", gap: "8px 14px", flexWrap: "wrap", alignItems: "center" }}>
                <span style={{ flex: "1 1 320px", minWidth: 0 }}>{analiseApl.texto}</span>
                {analiseApl.tipo === "ir_iof" && aoLancarIrAplicacao && (
                  <button data-vk-lancar-ir-aplicacao="1" style={{ ...S.btn, background: "#0474f4", borderColor: "#0474f4", whiteSpace: "nowrap" }}
                    disabled={!!ocupado} onClick={() => aoLancarIrAplicacao(mes, analiseApl.valor)}>
                    Lançar {efDinheiro(analiseApl.valor)} em Taxas e impostos
                  </button>
                )}
              </div>
            )}
            {!fechado && comAplicacao && diferenca != null && diferenca !== 0 && aoLancarRendimento && !(analiseApl && analiseApl.tipo === "ir_iof") && bloco("acao", "", (
              <div style={{ ...caixa, display: "flex", gap: 8, alignItems: "center" }}>
                {/* O rendimento apurado vira lançamento em Receita Financeira:
                    com ele, o calculado chega em banco + aplicação e o mês fecha. */}
                <button data-vk-lancar-rendimento="1" style={{ ...S.btn, ...caixa, background: "#047857", borderColor: "#047857" }}
                  disabled={!!ocupado} onClick={() => aoLancarRendimento(mes, diferenca)}>
                  {diferenca > 0 ? "Lançar receita financeira" : `Lançar ajuste da aplicação (${efDinheiro(diferenca)})`}
                </button>
              </div>
            ), "", { marginLeft: "auto" })}
            {!fechado && !naPrincipal && !modoTodas && bloco("onde", "", (
              <span data-vk-fecha-na-principal="1" style={{ fontSize: 12, color: diferenca === 0 ? "#0474f4" : "#6b7280", maxWidth: 220, lineHeight: 1.35 }}>
                {diferenca === 0 ? "✓ esta conta bate. " : ""}O mês fecha na {nomePrincipal}, conferindo esta junto.
              </span>
            ), "", { marginLeft: "auto" })}
          </div>
        );
      })()}

      {/* ── Etapa 1 · Arquivos ──
          Trazer o extrato do banco: o arquivo vem como o banco manda e o
          reconhecimento das colunas é por conteúdo. */}
      {etapaAtual === "arquivos" && extrato && (
        <div style={{ ...S.card, display: "grid", gap: 12 }}>
          {cabecalhoDaEtapa("1 · Extratos e faturas do mês", "Tudo o que o banco e os cartões dizem sobre o mês. Sem todos os arquivos, as pendências não ficam completas.")}
          {modoTodas && itensArq.length > 0 && (
            <div data-vk-arquivos-do-mes="1" style={{ display: "grid", border: "1px solid rgba(38,36,33,0.10)", borderRadius: 12 }}>
              {itensArq.map((x, k) => (
                <div key={x.id} data-vk-arquivo-item={x.id} style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", padding: "9px 12px",
                  borderTop: k ? "1px solid rgba(38,36,33,0.06)" : "none" }}>
                  <span aria-hidden="true" style={{ width: 20, height: 20, borderRadius: 999, flex: "0 0 20px", display: "inline-flex", alignItems: "center",
                    justifyContent: "center", fontSize: 11, fontWeight: 700, color: "#fff",
                    background: x.feito ? "#15803d" : "#fff", border: `2px solid ${x.feito ? "#15803d" : x.opcional ? "rgba(38,36,33,0.15)" : "#d97706"}` }}>{x.feito ? "✓" : ""}</span>
                  <span style={{ flex: "1 1 200px", fontSize: 13, fontWeight: 600 }}>{x.tipo === "cartao" ? "💳 " : ""}{x.nome}</span>
                  <span style={{ fontSize: 12, color: x.feito ? "#4b5563" : x.opcional ? "#6b7280" : "#b45309" }}>{x.detalhe}</span>
                </div>
              ))}
            </div>
          )}
          <div
            onDragOver={(e) => { e.preventDefault(); extrato.setArrastando(true); }}
            onDragLeave={(e) => { if (e.currentTarget === e.target) extrato.setArrastando(false); }}
            onDrop={(e) => {
              e.preventDefault();
              const fs = e.dataTransfer && e.dataTransfer.files;
              if (extrato.receberVarios) extrato.receberVarios(fs); else extrato.receber(fs && fs[0]);
            }}
            onClick={() => extrato.entrada.current && extrato.entrada.current.click()}
            style={{
              border: `1.5px dashed ${extrato.arrastando ? "#0474f4" : "rgba(38,36,33,0.22)"}`,
              background: extrato.arrastando ? "#eef5ff" : "#fff",
              borderRadius: 14, padding: "20px 16px", textAlign: "center", cursor: "pointer",
            }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: extrato.arrastando ? "#0474f4" : "#262421" }}>
              {extrato.arrastando ? "Pode soltar" : extrato.receberVarios
                ? "Arraste os extratos e as faturas — vários de uma vez — ou clique para escolher"
                : "Arraste, cole (Ctrl+V) ou clique para escolher o extrato"}
            </div>
            <div style={{ fontSize: 12, color: "#6b7280", marginTop: 4 }}>
              {extrato.receberVarios ? "de qualquer banco — OFX, CNAB, Excel, CSV ou HTML; faturas de cartão em CSV ou OFX — cada arquivo vai para o lugar dele"
                : extrato.origem ? `Li de ${extrato.origem}`
                : extrato.guardado ? `Extrato guardado${extrato.guardado.origem ? ` (${extrato.guardado.origem})` : ""}, de ${String(extrato.guardado.atualizadoEm || "").slice(0, 10).split("-").reverse().join("/")} — traga o novo para atualizar`
                : "qualquer banco — OFX, CNAB, Excel, CSV ou HTML"}
            </div>
          </div>
          <input ref={extrato.entrada} type="file" accept=".xlsx,.xlsm,.xls,.csv,.tsv,.txt,.ofx,.ofc,.html,.htm,.xml,.ret,.rem,.cnab,.pdf" style={{ display: "none" }}
            multiple={!!extrato.receberVarios} data-vk-entrada-extrato="1"
            onChange={(e) => {
              const fs = Array.from(e.target.files || []); e.target.value = "";
              if (extrato.receberVarios) extrato.receberVarios(fs); else extrato.receber(fs[0]);
            }} />
          {modoTodas && <ArquivosEsperando unificado={unificado} contas={(contas && contas.lista) || []} />}
          {rodapeDaEtapa("arquivos", arquivosOk, semDono ? "Diga de onde é cada arquivo acima." : "Traga os arquivos que faltam.")}
        </div>
      )}

      {etapaAtual === "saldos" && modoTodas && <QuadroDosMeios unificado={unificado} mes={mes} fechado={fechado} ocupado={ocupado} semCartoes />}

      {/* O "check" da planilha de análise: débitos × saídas e créditos ×
          entradas. As duas diferenças têm que ser iguais — o que foi
          contabilizado fora do extrato entra nos dois lados. */}
      {etapaAtual === "saldos" && extrato && extrato.checagem && (() => {
        const ch = extrato.checagem;
        const ant = (() => { const [a, m] = String(mes).split("-").map(Number); const d = new Date(Date.UTC(a, m - 2, 1)); return d.toISOString().slice(0, 7); })();
        const aplAnterior = saldoAplicacaoDoMes(fechamentos, ant);
        const pelaAplicacao = rendimentoPelaAplicacao(aplAnterior, ch.extrato.aplicacoes, ch.extrato.resgates, aplicacaoAtual);
        const th = { textAlign: "right", fontSize: 10, textTransform: "uppercase", letterSpacing: .3, color: "#6b7280", fontWeight: 600, padding: "4px 6px", whiteSpace: "nowrap" };
        const td = { textAlign: "right", padding: "6px 6px", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" };
        const tdN = { ...td, textAlign: "left", color: "#374151" };
        const efNum = (v) => (Number(v) || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        const cor = ch.bate ? "#0474f4" : "#b45309";
        // O que ainda está na fila "falta lançar" explica a diferença? Então
        // não é sinal invertido: é lançar o que falta.
        const pend = ((extrato.resultado && extrato.resultado.noBancoSemPar) || []).filter((m) => m && !m._cartao && efEhMovimento(m.historico));
        const pendDeb = efCentavos(pend.filter((m) => Number(m.valor) < 0).reduce((t, m) => t - Number(m.valor), 0));
        const pendCred = efCentavos(pend.filter((m) => Number(m.valor) > 0).reduce((t, m) => t + Number(m.valor), 0));
        const restoDesvio = efCentavos((ch.difCredito + pendCred) - (ch.difDebito + pendDeb));
        const faltaExplica = !ch.bate && pend.length > 0 && Math.abs(restoDesvio) < 0.01;
        return (
          <div data-vk-checagem="1" style={{ ...S.card, display: "grid", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
              <div style={{ fontSize: 13, fontWeight: 700 }}>Débitos × créditos do mês{modoTodas ? " — todas as contas" : ""}</div>
              <div style={{ fontSize: 12, color: cor, fontWeight: 600 }}>
                {ch.bate
                  ? (Math.abs(ch.foraDoExtrato) >= 0.01
                    ? `✓ bate — ${efDinheiro(Math.abs(ch.foraDoExtrato))} contabilizado fora do extrato, nos dois lados`
                    : "✓ bate — tudo o que foi contabilizado passou pelo extrato")
                  : faltaExplica ? `falta lançar ${pend.length === 1 ? "1 linha" : pend.length + " linhas"} do extrato`
                  : `✗ não bate — as diferenças se afastam ${efDinheiro(Math.abs(ch.desvio))}`}
              </div>
            </div>
            <div style={{ overflowX: "auto" }}>
              {/* valores sem "R$" (dito no título da coluna): cabe no celular */}
              <table style={{ borderCollapse: "collapse", fontSize: 12.5 }}>
                <thead><tr><th style={{ ...th, textAlign: "left", paddingLeft: 0 }}>R$</th><th style={th}>Extrato</th><th style={th}>Contabilizado</th><th style={th}>Diferença</th></tr></thead>
                <tbody>
                  <tr><td style={{ ...tdN, paddingLeft: 0 }}>Débitos</td><td style={td}>{efNum(ch.extrato.debitos)}</td><td style={td}>{efNum(ch.base.saidas)}</td>
                    <td style={{ ...td, fontWeight: 700, color: cor }}>{efNum(Math.abs(ch.difDebito))}</td></tr>
                  <tr><td style={{ ...tdN, paddingLeft: 0 }}>Créditos</td><td style={td}>{efNum(ch.extrato.creditos)}</td><td style={td}>{efNum(ch.base.entradas)}</td>
                    <td style={{ ...td, fontWeight: 700, color: cor }}>{efNum(Math.abs(ch.difCredito))}</td></tr>
                </tbody>
              </table>
            </div>
            {modoTodas && ch.transferencias && (ch.transferencias.debitos || ch.transferencias.creditos) ? (
              <div data-vk-sem-transferencias="1" style={{ fontSize: 12, color: "#4b5563", lineHeight: 1.5 }}>
                Fora da soma, transferência entre as suas contas: {efDinheiro(ch.transferencias.debitos)} saiu de uma
                e {efDinheiro(ch.transferencias.creditos)} entrou na outra.
              </div>
            ) : null}
            {faltaExplica && (
              <div style={{ fontSize: 12, color: "#4b5563", lineHeight: 1.5 }}>
                A diferença é o que ainda falta lançar do extrato ({pend.length === 1 ? "1 linha" : pend.length + " linhas"}
                {pendCred ? `, ${efDinheiro(pendCred)} em créditos` : ""}{pendDeb ? `, ${efDinheiro(pendDeb)} em débitos` : ""}) — lançando, o check fecha.
              </div>
            )}
            {!ch.bate && !faltaExplica && (
              <div style={{ fontSize: 12, color: "#92400e", lineHeight: 1.5 }}>
                Falta lançamento ou tem valor com o sinal invertido. Um valor do lado errado afasta as diferenças em duas vezes ele:
                procure um lançamento de <b>{efDinheiro(Math.abs(ch.desvio) / 2)}</b>
                {ch.suspeitos.length ? <> — no mês: {ch.suspeitos.slice(0, 6).map((l, i) => (
                  <span key={i}>{i ? " · " : ""}<b>{l.descricao || "sem descrição"}</b> ({contaEscritorio(l.contaId)?.nome || l.contaId}, entrou como {l._lado})</span>
                ))}</> : "."}
              </div>
            )}
            <div style={{ fontSize: 12, color: "#4b5563", lineHeight: 1.6 }}>
              <b>Aplicação no extrato:</b> aplicado {efDinheiro(ch.extrato.aplicacoes)} · resgatado {efDinheiro(ch.extrato.resgates)}
              {pelaAplicacao
                ? <> · {efMesPorExtenso(ant, true)} {efDinheiro(aplAnterior)} + aplicado − resgatado = <b>{efDinheiro(pelaAplicacao.principal)}</b>;
                    informado {efDinheiro(aplicacaoAtual)} → rendimento <b style={{ color: "#047857" }}>{efDinheiro(pelaAplicacao.rendimento)}</b>
                    {diferenca != null && comAplicacao && Math.abs(pelaAplicacao.rendimento - (diferenca + (ch.base.rendimento || 0) - (ch.base.irAplicacao || 0))) >= 0.01
                      ? <span style={{ color: "#b45309" }}> (não bate com banco + aplicação − calculado: confira)</span> : null}</>
                : aplicacaoAtual == null ? " · informe o saldo da aplicação do mês" : ` · informe a aplicação de ${efMesPorExtenso(ant)} para conferir o rendimento por ela`}
              {ch.base.rendimento ? <> · receita financeira lançada no mês: {efDinheiro(ch.base.rendimento)}</> : null}
              {ch.base.irAplicacao ? <> · IR e IOF do resgate lançados: {efDinheiro(ch.base.irAplicacao)}</> : null}
            </div>
          </div>
        );
      })()}

      {etapaAtual === "saldos" && (
        <div style={{ ...S.card, display: "grid", gap: 8 }}>
          {rodapeDaEtapa("saldos", saldosOk, diferenca == null ? "Informe o saldo do banco."
            : !saldoOk ? "O saldo calculado ainda não bate com o banco: resolva as pendências ou confira os lançamentos."
            : !checagemOk ? "Débitos × créditos não batem." : "Informe o saldo da aplicação.")}
        </div>
      )}

      {/* ── Etapa 2 · Pendências ── tudo o que falta resolver, num lugar só,
          cada item com uma ação; cada coisa aparece uma vez. */}
      {etapaAtual === "pendencias" && (
        <div style={{ ...S.card, display: "grid", gap: 6 }}>
          {cabecalhoDaEtapa("2 · Pendências", !res ? "Traga o extrato do mês (etapa 1) para ver o que falta."
            : pendenciasN ? "Tudo o que falta resolver, num lugar só. Cada item tem a sua ação — e o VICKE trava o que lançaria em dobro."
            : "✓ Nada pendente: tudo o que está no banco e nas faturas já está no VICKE.")}
        </div>
      )}
      {etapaAtual === "pendencias" && modoTodas && faturasDoMes.length > 0 && (
        <FaturasDoMes faturas={faturasDoMes} linhas={(res && res.noBancoSemPar) || []} fila={fila} lancs={lancs}
          aoFecharFatura={unificado && unificado.aoFecharFatura} aoAjustarParcela={unificado && unificado.aoAjustarParcela} ocupado={ocupado} fechado={fechado} />
      )}
      {etapaAtual === "pendencias" && jurosAReservar.length > 0 && (
        <div data-vk-juros-investidores="1" style={{ ...EF_ESTILO.card, display: "grid", gap: 8 }}>
          <div style={{ fontSize: 13, fontWeight: 700 }}>Juros dos investidores a reservar</div>
          <div style={{ fontSize: 12, color: "#4b5563", lineHeight: 1.45 }}>
            Cada depósito rende do dia em que entrou (15% em 180 dias). O que rendeu até o fim do mês vai para Juros reservados para investidores,
            contra a despesa Juros de mútuo, fora do banco. No pé do extrato, a provisão da devolução é o aporte + estes juros.
          </div>
          <div style={{ ...EF_ESTILO.quadro, overflow: "visible" }}>
            {jurosAReservar.map((x, i) => (
              <div key={x.investidorId} data-vk-juros-investidor={x.investidorId} style={{ display: "flex", flexWrap: "wrap", gap: "4px 12px", padding: "8px 12px", borderTop: i ? "1px solid rgba(38,36,33,0.06)" : "none", fontSize: 12.5, alignItems: "baseline" }}>
                <span style={{ flex: "1 1 220px", minWidth: 0 }}><b>{x.investidor}</b> <span style={{ color: "#6b7280" }}>· {x.cliente}</span></span>
                <span style={{ color: "#6b7280" }}>depositado {efDinheiro(x.depositado)} · rendeu até {String(x.ate).split("-").reverse().join("/")}: {efDinheiro(x.acumulado)}{x.reservado ? ` (já reservado ${efDinheiro(x.reservado)})` : ""}</span>
                <span style={{ fontVariantNumeric: "tabular-nums", fontWeight: 600, whiteSpace: "nowrap" }}>a reservar {efDinheiro(x.valor)}</span>
              </div>
            ))}
          </div>
          {jurosInvestidores.reservar && (
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button data-vk-reservar-juros="1" style={EF_ESTILO.btn} disabled={!!ocupado || fechado} onClick={() => jurosInvestidores.reservar(mes, jurosAReservar)}>
                Reservar {efDinheiro(efCentavos(jurosAReservar.reduce((t, x) => t + x.valor, 0)))}
              </button>
            </div>
          )}
        </div>
      )}
      {etapaAtual === "pendencias" && contasAbertas.length > 0 && (
        <ContasDoMesSemPar contas={contasDoMes} ocupado={ocupado} fechado={fechado} />
      )}
      {etapaAtual === "pendencias" && semContrapartida.length > 0 && (
        <div data-vk-sem-contrapartida="1" style={{ ...EF_ESTILO.card, display: "grid", gap: 8 }}>
          <div style={{ fontSize: 13, fontWeight: 700 }}>Sem contrapartida no banco nem no cartão</div>
          <div style={{ fontSize: 12, color: "#4b5563", lineHeight: 1.45 }}>
            Marcados como "não passou pela conta": não têm linha no extrato do banco nem na fatura do cartão, e o mês não fecha assim.
            Se passou pelo banco, devolva para a conferência; se foi no cartão, edite o lançamento na Base de dados; se não aconteceu, exclua.
          </div>
          <div style={{ ...EF_ESTILO.quadro, overflow: "visible" }}>
            {semContrapartida.map((l, i) => (
              <div key={l.id} data-vk-sem-contrapartida-linha style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px 12px",
                padding: "8px 12px", borderTop: i ? "1px solid rgba(38,36,33,0.06)" : "none", fontSize: 12.5 }}>
                <span style={{ color: "#6b7280", minWidth: 80 }}>{String(l.lancadoEm || "").slice(0, 10).split("-").reverse().join("/")}</span>
                <span style={{ color: "#6b7280", minWidth: 130 }}>{(contaEscritorio(l.contaId) || {}).nome || "—"}</span>
                <span style={{ flex: "1 1 160px", minWidth: 0 }}>{l.descricao || l.fornecedor || "—"}</span>
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginLeft: "auto", flexWrap: "wrap" }}>
                  <span style={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", marginRight: 6 }}>{efDinheiro(l.valor)}</span>
                  {extrato && extrato.voltarAoBanco && (
                    <button data-vk-voltar-ao-banco style={EF_ESTILO.btnSec} disabled={!!ocupado || fechado} onClick={() => extrato.voltarAoBanco(l)}>Passou pelo banco</button>
                  )}
                  {extrato && extrato.excluir && (
                    <button data-vk-excluir-sem-contrapartida style={{ ...EF_ESTILO.btnSec, color: "#b91c1c" }} disabled={!!ocupado || fechado} onClick={() => extrato.excluir(l)}>Excluir</button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {etapaAtual === "pendencias" && res && (
        <ConferenciaComExtrato
          resultado={res} mapa={extrato.mapa} aoCorrigir={extrato.corrigir}
          aoLancar={extrato.lancar} aoMarcarCasados={extrato.marcarCasados} aoConfirmarPar={extrato.confirmarPar}
          aoDescartar={extrato.descartar} aoExcluir={extrato.excluir} ocupado={ocupado} fila={fila}
          semResumo esconder={modoTodas ? ehDebitoDeFatura : null} />
      )}
      {etapaAtual === "pendencias" && (
        <div style={{ ...S.card, display: "grid", gap: 8 }}>
          {conf.total > 0 && (
            <button type="button" data-vk-ver-conferencia="1" onClick={() => setVerConferencia((v) => !v)}
              style={{ justifySelf: "start", background: "none", border: "none", padding: "4px 0", fontSize: 12.5, color: "#0474f4", cursor: "pointer", fontFamily: "inherit" }}>
              {verConferencia ? "▾" : "▸"} Lançamentos do mês: {conf.conferidos} de {conf.total} conferidos
              {conf.pendentes > 0 ? ` — ${conf.pendentes} sem conferir` : ""}
            </button>
          )}
          {rodapeDaEtapa("pendencias", pendenciasOk, !res ? "Traga o extrato do mês." : `Resolva ${pendenciasN === 1 ? "a pendência" : "as " + pendenciasN + " pendências"} acima.`)}
        </div>
      )}

      {/* ── Etapa 4 · Fechar ── a lista de verificação; o botão só libera com
          tudo verde. Fechado, o mês não aceita lançamento novo. */}
      {etapaAtual === "fechar" && (
        <div data-vk-etapa-fechar="1" style={{ ...S.card, display: "grid", gap: 12 }}>
          {cabecalhoDaEtapa(`4 · Fechar ${efMesPorExtenso(mes)}`, "Fechado, o mês não aceita lançamento novo nem mudança de valor, data ou conta. Para mexer de novo, é preciso reabrir.")}
          <div style={{ display: "grid", border: "1px solid rgba(38,36,33,0.10)", borderRadius: 12 }}>
            {verificacoes.map((v, k) => (
              <div key={k} data-vk-verificacao={v.id} data-vk-ok={v.ok ? "1" : "0"} style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap",
                padding: "10px 12px", borderTop: k ? "1px solid rgba(38,36,33,0.06)" : "none" }}>
                <span aria-hidden="true" style={{ flex: "0 0 22px", width: 22, height: 22, borderRadius: 999, display: "inline-flex", alignItems: "center",
                  justifyContent: "center", fontSize: 11.5, fontWeight: 700, background: v.ok ? "#dcfce7" : "#ffedd5", color: v.ok ? "#166534" : "#9a3412" }}>{v.ok ? "✓" : "✕"}</span>
                <span style={{ flex: "1 1 240px", fontSize: 13 }}>{v.texto}</span>
                {!v.ok && !fechado && (
                  <button type="button" onClick={() => irPara(v.id)}
                    style={{ background: "none", border: "none", padding: "6px 0", fontSize: 12.5, color: "#0474f4", textDecoration: "underline", cursor: "pointer", fontFamily: "inherit" }}>
                    Resolver</button>
                )}
              </div>
            ))}
            {!lugarOk && (
              <div style={{ display: "flex", gap: 10, alignItems: "center", padding: "10px 12px", borderTop: "1px solid rgba(38,36,33,0.06)", fontSize: 13, color: "#9a3412" }}>
                {contas && contas.todas ? "✕ O mês fecha em “Tudo”, conferindo as contas e as faturas dos cartões juntas."
                  : <>✕ O mês fecha na {nomePrincipal} (ou em “Tudo”), conferindo as outras contas junto.</>}
              </div>
            )}
          </div>
          {conf.pendentes > 0 && !fechado && (
            <div style={{ fontSize: 12, color: "#4b5563", lineHeight: 1.5 }}>
              {conf.pendentes === 1 ? "1 lançamento" : conf.pendentes + " lançamentos"} sem marca de conferido (fora do banco ou da fatura) — não impede o fechamento;
              o que passou pelo banco já foi conferido pelo extrato.
            </div>
          )}
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end" }}>
            {fechado ? (
              <button style={S.btnSec} onClick={() => aoReabrir(mes)}>Reabrir {efMesPorExtenso(mes)}</button>
            ) : (
              <>
                <span style={{ fontSize: 12.5, color: tudoCerto ? "#15803d" : "#b45309", marginRight: "auto" }}>
                  {tudoCerto ? "✓ Tudo conferido." : "Bloqueado até todos os itens ficarem verdes."}</span>
                <button data-vk-fechar-mes="1" style={{ ...S.btn, opacity: tudoCerto && !ocupado ? 1 : .45 }} disabled={!tudoCerto || !!ocupado}
                  onClick={() => { if (tudoCerto) aoFechar(mes, saldoParaFechar); }}>Fechar {efMesPorExtenso(mes)}</button>
              </>
            )}
          </div>
        </div>
      )}

      {etapaAtual === "pendencias" && verConferencia && (<>
      <div style={{ ...S.card, display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap", fontSize: 12.5, color: "#4b5563" }}>
        <span><strong style={{ color: "#262421" }}>{conf.conferidos}</strong> de {conf.total} conferidos
          {conf.peloExtrato > 0 && <span style={{ color: "#6b7280" }}> ({conf.peloExtrato} pelo extrato)</span>}</span>
        {conf.pendentes > 0 && <span>Falta conferir {efDinheiro(conf.valorPendente)} em {conf.pendentes} lançamentos</span>}
        {fechado && <span style={{ color: "#0474f4" }}>Mês fechado em {String(registro.fechadoEm || "").slice(0, 10).split("-").reverse().join("/")}</span>}
        <label style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
          <input type="checkbox" checked={soPendentes} onChange={(e) => setSoPendentes(e.target.checked)} />
          Mostrar só o que falta conferir
        </label>
        {/* Com o extrato conferindo sozinho, "desmarcar todos" só desfaria a
            parte gravada e confundiria: some quando há conferidos pelo extrato. */}
        {!fechado && conf.total > 0 && (conf.pendentes > 0 || !conf.peloExtrato) && (
          <button style={S.btnSec} disabled={!!ocupado}
            onClick={() => aoMarcarTodos(mes, conf.pendentes > 0)}>
            {conf.pendentes > 0 ? "Marcar todos como conferidos" : "Desmarcar todos"}
          </button>
        )}
      </div>

      {!conf.total ? (
        <div style={{ ...S.card, textAlign: "center", color: "#6b7280", fontSize: 13 }}>
          Nenhum lançamento em {efMesPorExtenso(mes)}.
        </div>
      ) : soPendentes && !conf.pendentes ? (
        <div style={{ ...S.card, textAlign: "center", color: "#6b7280", fontSize: 13 }}>
          Nada falta conferir em {efMesPorExtenso(mes)}.
        </div>
      ) : (
        <div style={{ ...S.quadro, maxHeight: 520 }}>
          <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 12.5 }}>
            <thead>
              <tr>
                {["", "Conta", "Cliente / obra", "Descrição", "Valor"].map((h, i) => (
                  <th key={i} style={{ position: "sticky", top: 0, background: "#fff", textAlign: i === 4 ? "right" : "left",
                    padding: "8px 12px", fontSize: 11, color: "#6b7280", fontWeight: 600,
                    borderBottom: "1px solid rgba(38,36,33,0.12)" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {conf.lancamentos.filter((l) => !soPendentes || !(l.conferido || l._peloExtrato)).map((l) => {
                const conta = contaEscritorio(l.contaId);
                return (
                  <tr key={l.id} style={{ borderTop: "1px solid rgba(38,36,33,0.06)", background: (l.conferido || l._peloExtrato) ? "#f8fafc" : "transparent" }}>
                    <td style={{ padding: "6px 12px", whiteSpace: "nowrap" }}>
                      {l._peloExtrato ? (
                        <span title="Casou com o banco sem dúvida — fica conferido ao fechar o mês"
                          style={{ fontSize: 10.5, color: "#0474f4", fontWeight: 600 }}>✓ extrato</span>
                      ) : (
                        <input type="checkbox" checked={!!l.conferido} disabled={fechado || !!ocupado}
                          onChange={() => aoMarcar(l)} style={{ cursor: fechado ? "default" : "pointer" }} />
                      )}
                    </td>
                    <td style={{ padding: "6px 12px", color: l.conferido ? "#9ca3af" : "#262421" }}>{conta ? conta.nome : "—"}</td>
                    <td style={{ padding: "6px 12px", color: "#6b7280" }}>{[l.cliente, l.projeto].filter(Boolean).join(" · ") || "—"}</td>
                    <td style={{ padding: "6px 12px", color: "#6b7280" }}>{l.descricao || l.fornecedor || "—"}
                      {duvidaDe[l.id] && !l.conferido && (
                        <div data-vk-par-na-linha={l.id} style={{ fontSize: 11.5, color: "#b45309", marginTop: 3, lineHeight: 1.4 }}>
                          No banco em {String(duvidaDe[l.id].extrato.data || "").slice(0, 10).split("-").reverse().join("/")}
                          {duvidaDe[l.id].extrato.historico ? ` (${String(duvidaDe[l.id].extrato.historico).slice(0, 40)})` : ""}
                          {duvidaDe[l.id].marcadoForaDaConta ? " — estava marcado “não passou pela conta”." : "."}{" "}
                          {extrato && extrato.confirmarPar && !fechado && (
                            <button type="button" disabled={!!ocupado} onClick={() => extrato.confirmarPar(duvidaDe[l.id].extrato, l)}
                              style={{ color: "#0474f4", background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: "inherit", fontSize: 11.5, fontWeight: 600 }}>
                              É este — confirmar
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: "6px 12px", textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{efValorDoLancamento(l)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      </>)}
    </div>
  );
}

// ── Cartões do escritório e as faturas ──────────────────────────
// Uma tela só, porque é um fluxo só: cadastra o cartão, vê o que foi
// comprado nele, fecha a fatura. Fechar é o ato que leva o total para o
// extrato — e é manual de propósito: quem confere é você, contra a fatura
// que o banco mandou.
// Os cartões moram dentro do cadastro do escritório — é config do
// escritório, e de lá já vai e volta do banco sem precisar de rota nova.
function cartoesDoEscritorio(data) {
  return ((data || {}).escritorio || {}).cartoes || [];
}

// ── O cartão de um pagamento ────────────────────────────────────
// Usado na baixa do contas a pagar e na Entrada. Escolhe entre os cartões
// da obra; em obra de cliente, cadastra o cartão do cliente ali mesmo
// (`novoCartao`), que é gravado junto com o pagamento.
// `valor`: { cartaoId, parcelas, novoCartao: { nome, diaFechamento, diaVencimento } | null }
function CampoCartaoDoPagamento({ cartoes, doCliente, valor, aoMudar, total, dataCompra, isMobile, estilo, dinheiro }) {
  const v = valor || {};
  const lista = cartoes || [];
  const st = estilo || {};
  const input = st.input || { border: "1.5px solid rgba(38,36,33,0.16)", borderRadius: 10, padding: "8px 11px", fontSize: 13, width: "100%", boxSizing: "border-box", fontFamily: "inherit" };
  const label = st.label || { fontSize: 12, color: "#4b5563", fontWeight: 500, display: "block", marginBottom: 5 };
  const moeda = dinheiro || ((x) => (typeof fmtMoedaCtr === "function" ? fmtMoedaCtr(x) : "R$ " + Number(x || 0).toFixed(2)));
  const mudar = (m) => aoMudar({ ...v, ...m });
  const cadastrando = !!v.novoCartao || (doCliente && !lista.length);
  if (!doCliente && !lista.length) {
    return (
      <div style={{ fontSize: 11.5, color: "#b45309", marginTop: 8 }}>
        Nenhum cartão cadastrado. Cadastre em Escritório → Cartões.
      </div>
    );
  }
  const novo = v.novoCartao || { nome: "", diaFechamento: "", diaVencimento: "" };
  const cartao = cadastrando
    ? { diaFechamento: Number(novo.diaFechamento) || 0, diaVencimento: Number(novo.diaVencimento) || 0 }
    : (cartaoPorId(lista, v.cartaoId) || lista[0]);
  const previa = cartao && cartao.diaFechamento ? parcelasDoCartao(cartao, dataCompra, total, v.parcelas) : [];
  const link = { background: "none", border: "none", padding: 0, color: "#0474f4", cursor: "pointer", fontFamily: "inherit", fontSize: 11.5, textDecoration: "underline" };
  return (
    <div data-vk-cartao-pagamento="1" style={{ marginTop: 10 }}>
      {cadastrando ? (
        <div style={{ border: "1px solid rgba(4,116,244,0.25)", background: "#f7fbff", borderRadius: 10, padding: 10 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "#111827", marginBottom: 6 }}>Cartão do cliente</div>
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "2fr 1fr 1fr 1fr", gap: 8 }}>
            <div style={{ gridColumn: isMobile ? "1 / -1" : "auto" }}>
              <label style={label}>Nome do cartão</label>
              <input style={input} value={novo.nome} placeholder="Digite o nome do cartão" data-vk-cartao-nome="1"
                onChange={(e) => mudar({ novoCartao: { ...novo, nome: e.target.value } })} />
            </div>
            <div>
              <label style={label}>Fecha dia</label>
              <input style={input} inputMode="numeric" value={novo.diaFechamento} placeholder="Dia (1 a 31)" data-vk-cartao-fecha="1"
                onChange={(e) => mudar({ novoCartao: { ...novo, diaFechamento: e.target.value.replace(/\D/g, "").slice(0, 2) } })} />
            </div>
            <div>
              <label style={label}>Vence dia</label>
              <input style={input} inputMode="numeric" value={novo.diaVencimento} placeholder="Dia (1 a 31)" data-vk-cartao-vence="1"
                onChange={(e) => mudar({ novoCartao: { ...novo, diaVencimento: e.target.value.replace(/\D/g, "").slice(0, 2) } })} />
            </div>
            <div>
              <label style={label}>Parcelas</label>
              <input style={input} inputMode="numeric" value={v.parcelas || 1}
                onChange={(e) => mudar({ parcelas: e.target.value.replace(/\D/g, "").slice(0, 2) })} />
            </div>
          </div>
          <div style={{ fontSize: 11, color: "#4b5563", marginTop: 6 }}>
            Fica guardado nesta obra para as próximas baixas. Não é cartão do escritório.
            {lista.length > 0 && (
              <button type="button" style={{ ...link, marginLeft: 8 }} onClick={() => mudar({ novoCartao: null })}>usar um cartão já cadastrado</button>
            )}
          </div>
        </div>
      ) : (
        <>
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "2fr 1fr", gap: 10 }}>
            <div>
              <label style={label}>{doCliente ? "Cartão do cliente" : "Cartão"}</label>
              <SelectBusca style={input} value={v.cartaoId || (lista[0] || {}).id || ""}
                onChange={(id) => mudar({ cartaoId: id })}
                opcoes={lista.map((c) => ({ valor: c.id, rotulo: c.nome }))} />
            </div>
            <div>
              <label style={label}>Parcelas</label>
              <input style={input} inputMode="numeric" value={v.parcelas || 1}
                onChange={(e) => mudar({ parcelas: e.target.value.replace(/\D/g, "").slice(0, 2) })} />
            </div>
          </div>
          {doCliente && (
            <button type="button" style={{ ...link, marginTop: 6 }}
              onClick={() => mudar({ novoCartao: { nome: "", diaFechamento: "", diaVencimento: "" } })}>＋ outro cartão do cliente</button>
          )}
        </>
      )}
      {previa.length > 0 && (
        <div style={{ fontSize: 11.5, color: "#4b5563", marginTop: 8, lineHeight: 1.6 }}>
          Vai cair {previa.length === 1 ? "na fatura de " : "nas faturas de "}
          <b style={{ color: "#111827" }}>
            {previa.map((p) => (typeof mesAnoPorExtenso === "function" ? mesAnoPorExtenso(p.competencia) : p.competencia) + " (" + moeda(p.valor) + ")").join(" · ")}
          </b>
          {doCliente
            ? ". O custo da obra entra nesta data; a fatura é do cliente e não passa pelo escritório."
            : ". O custo da obra é integral hoje; o extrato do escritório só recebe a fatura, quando você fechar."}
        </div>
      )}
    </div>
  );
}

function CartoesEscritorio({ data, save, isMobile, podeEditar, dialogo, quem }) {
  const S = EF_ESTILO;
  const cartoes = cartoesDoEscritorio(data);
  const obras = (data && data.obras) || [];
  const lancs = (data && data.lancamentos) || [];
  const [form, setForm] = useState(null);
  const [escolhido, setEscolhido] = useState(cartoes[0] ? cartoes[0].id : "");
  const [mes, setMes] = useState("");
  const [fechando, setFechando] = useState(false);
  const [editando, setEditando] = useState(null);       // { linha, descricao, data, valor, parcelas, cartaoId }
  const [editFatura, setEditFatura] = useState(null);   // { valor, data }
  const fechamentos = fechamentosDoEscritorio(data);
  const contasBanco = contasBancariasDoEscritorio(data);

  const cartao = cartaoPorId(cartoes, escolhido) || cartoes[0] || null;
  const comps = cartao ? competenciasDoCartao(obras, lancs, cartao.id) : [];
  const fechadas = cartao ? faturasFechadas(lancs, cartao.id) : new Set();
  const compAtual = mes || comps.find((c) => !fechadas.has(c)) || comps[comps.length - 1] || "";
  const fatura = cartao && compAtual ? faturaParaFechar(cartao, obras, lancs, compAtual, { clientes: (data && data.clientes) || [] }) : null;

  function salvarCartao() {
    const f = form || {};
    if (!String(f.nome || "").trim()) { dialogo.alertar({ titulo: "Dê um nome ao cartão", tipo: "aviso" }); return; }
    const limpo = { ...f, nome: String(f.nome).trim(),
      diaFechamento: Math.max(1, Math.min(31, Number(f.diaFechamento) || 1)),
      diaVencimento: Math.max(1, Math.min(31, Number(f.diaVencimento) || 10)) };
    const existe = cartoes.some((c) => c.id === limpo.id);
    const lista = existe ? cartoes.map((c) => (c.id === limpo.id ? limpo : c)) : [...cartoes, limpo];
    save({ ...data, escritorio: { ...(data.escritorio || {}), cartoes: lista } });
    setEscolhido(limpo.id);
    setForm(null);
  }

  // A linha da fatura no extrato: é ela que diz que a fatura está fechada.
  // Excluir essa linha em Lançamentos é o que reabre a fatura.
  const lancDaFatura = cartao && compAtual ? lancs.find((l) => l && l.id === idDaFatura(cartao.id, compAtual)) || null : null;

  async function fecharFatura() {
    if (!fatura || !fatura.linhas.length || fechando || fatura.jaFechada) return;
    // a mesma trava do Fechamento: só conferida, compra a compra, com o arquivo do banco
    const finC = ((data || {}).escritorio || {}).financeiro || {};
    const porqueNao = motivoParaNaoFecharFatura(conferenciaDaFaturaGuardada(finC, cartao, obras, lancs, compAtual, { clientes: (data && data.clientes) || [] }));
    if (porqueNao) { dialogo.alertar({ titulo: "A fatura ainda não confere", mensagem: porqueNao + " Traga o arquivo e confira no Fechamento.", tipo: "aviso" }); return; }
    const ok = await dialogo.confirmar({
      titulo: `Fechar a fatura de ${mesAnoPorExtenso(compAtual)}?`,
      mensagem: `${efDinheiro(fatura.total)} entram no extrato do escritório como UMA linha, na conta Cartão de crédito`
        + (fatura.atrasadas.length ? `, incluindo ${fatura.atrasadas.length} compra(s) de meses que ficaram em aberto.` : ".")
        + " Confira contra a fatura que o banco mandou antes de confirmar.",
      confirmar: "Fechar fatura",
    });
    if (!ok) return;
    const previa = lancamentoDaFatura(cartao, compAtual, fatura.linhas, {});
    const trava = previa ? bloqueioPorMesFechado(previa.competencia, fechamentos) : "";
    if (trava) { dialogo.alertar({ titulo: "Não dá para fechar a fatura", mensagem: trava, tipo: "aviso" }); return; }
    setFechando(true);
    try {
      const l = previa;
      // A tela FICA no mês que acabou de fechar, mostrando o status novo.
      // Pular sozinha para o mês seguinte parecia que nada tinha acontecido
      // — e o botão de fechar estava lá de novo, agora de outra fatura.
      if (l) { await save({ ...data, lancamentos: [...lancs, l] }); setMes(compAtual); }
    } catch (e) {
      dialogo.alertar({ titulo: "A fatura não foi fechada", mensagem: (e && e.message) || "Tente de novo.", tipo: "aviso" });
    } finally { setFechando(false); }
  }

  // ── Editar / excluir uma compra da fatura ──
  // A compra mora na obra (conta a pagar) ou no escritório (lançamento);
  // aqui só se acha a fonte e grava nela — a fatura é lida de lá.
  const fonteDaLinha = (l) => {
    if (!l) return null;
    if (l.origem === "obra") {
      const obra = obras.find((o) => o && o.id === l.obraId);
      const c = obra && (obra.contasPagar || []).find((x) => x && x.id === l.refId);
      // parcela de compra no cartão: edita (e exclui) a compra inteira
      if (c && ehParcelaDoCartao(c)) {
        const compra = compraDoGrupoDoCartao(obra.contasPagar, c.parcelaCartao.grupo);
        return compra ? { tipo: "obra", obra, compra, grupo: c.parcelaCartao.grupo } : null;
      }
      return c ? { tipo: "obra", obra, compra: c } : null;
    }
    const c = lancs.find((x) => x && x.id === l.refId);
    return c ? { tipo: "escritorio", compra: c } : null;
  };
  const gravarFonte = (f, nova) => {
    if (f.tipo === "obra") {
      // a compra em parcelas sai inteira e volta (já editada) inteira — o
      // gravar a divide de novo, uma conta por parcela
      const daCompra = (x) => x && (f.grupo ? (x.parcelaCartao && x.parcelaCartao.grupo === f.grupo) : x.id === f.compra.id);
      return save({ ...data, obras: obras.map((o) => {
        if (!o || o.id !== f.obra.id) return o;
        const lista = [];
        let pos = false;
        for (const x of o.contasPagar || []) {
          if (daCompra(x)) { if (!pos && nova) lista.push(nova); pos = true; continue; }
          lista.push(x);
        }
        return { ...o, contasPagar: lista };
      }) });
    }
    return save({ ...data, lancamentos: lancs.flatMap((x) => (x && x.id === f.compra.id ? (nova ? [nova] : []) : [x])) });
  };
  const travaDaFatura = (f) => {
    const fech = fechadasDaCompra(f.compra, lancs);
    return fech.length ? `Esta compra tem parcela na fatura de ${fech.map(mesAnoPorExtenso).join(", ")}, que já está fechada.`
      + " Reabra essa fatura (nos ⋯ ao lado do mês) para mudar valor, data, parcelas ou cartão." : "";
  };
  function abrirEdicao(l) {
    const f = fonteDaLinha(l);
    if (!f) { dialogo.alertar({ titulo: "Não achei esta compra", mensagem: "Ela pode ter sido apagada em outro lugar.", tipo: "aviso" }); return; }
    const c = f.compra;
    const valor = f.tipo === "obra" ? (Number(c.valorPago) || Number(c.valor) || 0) : (Number(c.valor) || 0);
    setEditFatura(null);
    setEditando({ linha: l, descricao: c.descricao || "", data: String((f.tipo === "obra" ? c.pagoEm : c.lancadoEm) || "").slice(0, 10),
      valor: valor.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      parcelas: String((c.parcelasCartao || []).length || 1), cartaoId: c.cartaoId || (cartao && cartao.id) || "" });
  }
  async function salvarEdicao() {
    const e = editando; if (!e) return;
    const f = fonteDaLinha(e.linha);
    if (!f) return;
    const cartaoNovo = cartaoPorId(cartoes, e.cartaoId);
    if (!cartaoNovo) { dialogo.alertar({ titulo: "Escolha o cartão", tipo: "aviso" }); return; }
    const nova = compraEditada(f.compra, { descricao: e.descricao, data: e.data, valor: efValorDoCampo(e.valor), parcelas: e.parcelas },
      cartaoNovo, f.tipo);
    if (!nova) { dialogo.alertar({ titulo: "Confira a data e o valor", mensagem: "A compra precisa de data e de valor maior que zero.", tipo: "aviso" }); return; }
    if (compraMexeuNoDinheiro(f.compra, nova)) {
      const trava = travaDaFatura(f);
      if (trava) { dialogo.alertar({ titulo: "Fatura fechada", mensagem: trava, tipo: "aviso" }); return; }
    }
    const final = f.tipo === "obra" && typeof registrarAto === "function"
      ? registrarAto(nova, "editada", quem || "", new Date().toISOString(), "pela fatura do cartão") : nova;
    try { await gravarFonte(f, final); setEditando(null); }
    catch (err) { dialogo.alertar({ titulo: "Não gravou", mensagem: (err && err.message) || "Tente de novo.", tipo: "aviso" }); }
  }
  async function excluirCompra(l) {
    const f = fonteDaLinha(l);
    if (!f) return;
    const trava = travaDaFatura(f);
    if (trava) { dialogo.alertar({ titulo: "Fatura fechada", mensagem: trava, tipo: "aviso" }); return; }
    const c = f.compra;
    const valor = f.tipo === "obra" ? (Number(c.valorPago) || Number(c.valor) || 0) : (Number(c.valor) || 0);
    const n = (c.parcelasCartao || []).length || 1;
    const ok = await dialogo.confirmar({
      titulo: "Excluir esta compra?",
      mensagem: `${c.descricao || "Compra"} · ${efDinheiro(valor)}${n > 1 ? ` em ${n}x` : ""}. Ela sai `
        + (f.tipo === "obra" ? `do contas a pagar da obra ${f.obra.nome || ""} ` : "dos lançamentos do escritório ")
        + "e de todas as faturas deste cartão.",
      confirmar: "Excluir", destrutivo: true,
    });
    if (!ok) return;
    if (editando && editando.linha && editando.linha.refId === l.refId) setEditando(null);
    try { await gravarFonte(f, null); }
    catch (err) { dialogo.alertar({ titulo: "Não excluiu", mensagem: (err && err.message) || "Tente de novo.", tipo: "aviso" }); }
  }

  // ── A fatura fechada: ajustar o valor debitado ou reabrir ──
  async function salvarFatura() {
    if (!editFatura || !lancDaFatura) return;
    const nova = faturaAjustada(lancDaFatura, { valor: efValorDoCampo(editFatura.valor), data: editFatura.data });
    if (!nova) { dialogo.alertar({ titulo: "Confira o valor e a data", tipo: "aviso" }); return; }
    const trava = bloqueioPorMesFechado(lancDaFatura.competencia, fechamentos) || bloqueioPorMesFechado(nova.competencia, fechamentos);
    if (trava) { dialogo.alertar({ titulo: "Mês fechado", mensagem: trava, tipo: "aviso" }); return; }
    try { await save({ ...data, lancamentos: lancs.map((x) => (x && x.id === nova.id ? nova : x)) }); setEditFatura(null); }
    catch (err) { dialogo.alertar({ titulo: "Não gravou", mensagem: (err && err.message) || "Tente de novo.", tipo: "aviso" }); }
  }
  async function reabrirFatura() {
    if (!lancDaFatura) return;
    const trava = bloqueioPorMesFechado(lancDaFatura.competencia, fechamentos);
    if (trava) { dialogo.alertar({ titulo: "Mês fechado", mensagem: trava + " Reabra o mês no Fechamento antes.", tipo: "aviso" }); return; }
    const ok = await dialogo.confirmar({
      titulo: `Reabrir a fatura de ${mesAnoPorExtenso(compAtual)}?`,
      mensagem: `A linha de ${efDinheiro(lancDaFatura.valor)} sai do extrato do escritório e a fatura volta a ficar aberta — `
        + "aí dá para editar ou excluir as compras dela e fechar de novo.",
      confirmar: "Reabrir", destrutivo: true,
    });
    if (!ok) return;
    try { await save({ ...data, lancamentos: lancs.filter((x) => !(x && x.id === lancDaFatura.id)) }); setEditFatura(null); }
    catch (err) { dialogo.alertar({ titulo: "Não reabriu", mensagem: (err && err.message) || "Tente de novo.", tipo: "aviso" }); }
  }

  const cel = { fontSize: 12.5, padding: "7px 10px", borderTop: "1px solid rgba(38,36,33,0.06)" };
  const num = { ...cel, textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" };
  const cab = { fontSize: 10, color: "#6b7280", textTransform: "uppercase", letterSpacing: 0.4,
    fontWeight: 600, padding: "8px 10px", textAlign: "left" };

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div style={S.card}>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 12 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>Cartões do escritório</div>
          {podeEditar && !form && (
            <button style={{ ...S.btnSec, marginLeft: "auto" }} onClick={() => setForm(cartaoVazio())}>＋ Novo cartão</button>
          )}
        </div>
        <div style={{ fontSize: 12, color: "#4b5563", lineHeight: 1.5, marginBottom: 12 }}>
          A compra no cartão entra na obra pelo valor cheio, na data em que foi feita — o parcelamento é do caixa
          do escritório, não consumo da obra. O que vai para o extrato é a <b>fatura</b>, uma linha com o total,
          porque é isso que o banco debita.
        </div>

        {form && (
          <div style={{ display: "grid", gap: 10, gridTemplateColumns: isMobile ? "1fr" : "2fr 1fr 1fr auto",
            alignItems: "end", padding: 12, border: "1px solid rgba(38,36,33,0.12)", borderRadius: 12, marginBottom: 12 }}>
            <div style={{ gridColumn: "1 / -1", display: "flex", gap: 10, flexWrap: "wrap" }}>
              {contasBanco.length > 1 && (
                <div style={{ flex: "1 1 220px", maxWidth: 320, minWidth: 0 }}><div style={S.rot}>Conta que paga a fatura</div>
                  <select style={{ ...S.input, cursor: "pointer" }} data-vk-cartao-conta-banco="1"
                    value={form.contaBancariaId || CONTA_BANCARIA_PRINCIPAL}
                    onChange={(e) => setForm({ ...form, contaBancariaId: e.target.value === CONTA_BANCARIA_PRINCIPAL ? "" : e.target.value })}>
                    {contasBanco.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                  </select></div>
              )}
              {/* o final do cartão é como a fatura que chega no Fechamento
                  acha o cartão dela */}
              <div style={{ flex: "0 1 160px", minWidth: 0 }}><div style={S.rot}>Final do cartão</div>
                <input style={S.input} inputMode="numeric" value={form.final || ""} placeholder="4 últimos dígitos" data-vk-cartao-final="1"
                  onChange={(e) => setForm({ ...form, final: e.target.value.replace(/\D/g, "").slice(0, 4) })} /></div>
            </div>
            <div><div style={S.rot}>Nome do cartão</div>
              <input style={S.input} value={form.nome} placeholder="Digite o nome do cartão"
                onChange={(e) => setForm({ ...form, nome: e.target.value })} /></div>
            <div><div style={S.rot}>Fecha no dia</div>
              <input style={S.input} inputMode="numeric" value={form.diaFechamento}
                onChange={(e) => setForm({ ...form, diaFechamento: e.target.value })} /></div>
            <div><div style={S.rot}>Vence no dia</div>
              <input style={S.input} inputMode="numeric" value={form.diaVencimento}
                onChange={(e) => setForm({ ...form, diaVencimento: e.target.value })} /></div>
            <div style={{ display: "flex", gap: 8 }}>
              <button style={S.btn} onClick={salvarCartao}>Salvar</button>
              <button style={S.btnSec} onClick={() => setForm(null)}>Cancelar</button>
            </div>
          </div>
        )}

        {cartoes.length === 0 ? (
          <div style={{ fontSize: 12.5, color: "#6b7280" }}>Nenhum cartão cadastrado ainda.</div>
        ) : (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {cartoes.map((c) => (
              <button key={c.id} onClick={() => { setEscolhido(c.id); setMes(""); }}
                style={{ ...S.aba(cartao && c.id === cartao.id), textAlign: "left" }}>
                {c.nome}
                <span style={{ fontWeight: 400, opacity: 0.75 }}> · fecha {c.diaFechamento}, vence {c.diaVencimento}</span>
              </button>
            ))}
            {podeEditar && cartao && !form && (
              <button style={S.btnSec} onClick={() => setForm({ ...cartao })}>Editar {cartao.nome}</button>
            )}
          </div>
        )}
      </div>

      {cartao && (
        <div style={S.card}>
          <div style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap", marginBottom: 10 }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>Fatura</div>
            {comps.length > 0 && (
              <select style={{ ...S.input, width: "auto", minWidth: 150 }} value={compAtual}
                onChange={(e) => setMes(e.target.value)}>
                {comps.map((c) => (
                  <option key={c} value={c}>{mesAnoPorExtenso(c)}{fechadas.has(c) ? " · fechada" : " · aberta"}</option>
                ))}
              </select>
            )}
            {compAtual && (
              <span style={{ fontSize: 11, fontWeight: 700, borderRadius: 999, padding: "3px 10px",
                background: fechadas.has(compAtual) ? "#0474f4" : "#fff",
                color: fechadas.has(compAtual) ? "#fff" : "#0474f4",
                border: "1px solid #0474f4" }}>
                {fechadas.has(compAtual) ? "Fechada" : "Aberta"}
              </span>
            )}
            {podeEditar && lancDaFatura && typeof MenuDeAcoes === "function" && (
              <MenuDeAcoes compacto toque={isMobile} title="Mais ações da fatura" itens={[
                { rotulo: "Editar valor debitado", onClick: () => { setEditando(null);
                  setEditFatura({ valor: (Number(lancDaFatura.valor) || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
                    data: String(lancDaFatura.lancadoEm || "").slice(0, 10) }); } },
                { rotulo: "Reabrir fatura", destrutivo: true, onClick: reabrirFatura },
              ]} />
            )}
          </div>

          {!fatura || !fatura.linhas.length ? (
            <div style={{ fontSize: 12.5, color: "#6b7280" }}>
              {fatura && fatura.jaFechada
                ? "Esta fatura já foi fechada e está no extrato do escritório."
                : "Nenhuma compra neste cartão ainda. Lance uma compra em contas a pagar escolhendo Cartão na hora de pagar."}
            </div>
          ) : (
            <>
              <div style={{ ...S.quadro, marginBottom: 12 }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead><tr>
                    <th style={cab}>Compra</th>
                    {!isMobile && <th style={cab}>Obra</th>}
                    {!isMobile && <th style={cab}>Fornecedor</th>}
                    <th style={{ ...cab, textAlign: "center" }}>Parcela</th>
                    <th style={{ ...cab, textAlign: "right" }}>Valor</th>
                    {podeEditar && <th style={{ ...cab, width: isMobile ? 44 : 40 }} aria-label="Ações" />}
                  </tr></thead>
                  <tbody>
                    {fatura.linhas.map((l, i) => (
                      <tr key={i} style={l.atrasada ? { background: "#fffbeb" } : null}>
                        <td style={cel}>
                          {l.descricao}
                          <div style={{ fontSize: 10.5, color: "#9ca3af" }}>
                            {efDiaBR(l.compraEm)}{l.numeroDoc ? " · nº " + l.numeroDoc : ""}
                            {l.atrasada ? ` · de ${mesAnoPorExtenso(l.competenciaOriginal)}, ficou em aberto` : ""}
                          </div>
                          {/* onde a compra pesa no resultado: a fatura é uma linha no
                              banco, mas cada compra conta na conta dela */}
                          <div style={{ fontSize: 10.5, color: "#6b7280" }}>
                            no resultado: {((contaEscritorio(l.destinoContaId) || {}).nome) || "Cartão de crédito"}
                          </div>
                          <LinksDeAnexo transacao={l} compacto />
                        </td>
                        {!isMobile && <td style={cel}>{l.obra || "Escritório"}</td>}
                        {!isMobile && <td style={cel}>{l.fornecedor || "—"}</td>}
                        <td style={{ ...cel, textAlign: "center" }}>{l.de > 1 ? `${l.parcela}/${l.de}` : "—"}</td>
                        <td style={num}>{efDinheiro(l.valor)}</td>
                        {podeEditar && (
                          <td style={{ ...cel, textAlign: "right", padding: "4px 6px" }}>
                            {typeof MenuDeAcoes === "function" && (
                              <MenuDeAcoes compacto toque={isMobile} title="Mais ações da compra" itens={[
                                { rotulo: "Editar", onClick: () => abrirEdicao(l) },
                                { rotulo: "Excluir", destrutivo: true, onClick: () => excluirCompra(l) },
                              ]} />
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                    <tr>
                      <td style={{ ...cel, fontWeight: 700 }} colSpan={isMobile ? 2 : 4}>
                        TOTAL DA FATURA
                        {fatura.atrasadas.length > 0 && (
                          <div style={{ fontSize: 10.5, fontWeight: 400, color: "#92400e" }}>
                            inclui {efDinheiro(fatura.totalAtrasado)} de meses que ficaram em aberto
                          </div>
                        )}
                      </td>
                      <td style={{ ...num, fontWeight: 700 }}>{efDinheiro(fatura.total)}</td>
                      {podeEditar && <td style={cel} />}
                    </tr>
                  </tbody>
                </table>
              </div>

              {editando && (() => {
                const f = fonteDaLinha(editando.linha);
                const trava = f ? travaDaFatura(f) : "";
                const cartaoNovo = cartaoPorId(cartoes, editando.cartaoId);
                const plano = cartaoNovo ? parcelasDoCartao(cartaoNovo, editando.data, efValorDoCampo(editando.valor), editando.parcelas) : [];
                const mexe = (k, v) => setEditando({ ...editando, [k]: v });
                const bloq = !!trava;
                const inp = { ...S.input, ...(bloq ? { background: "#f3f4f6", color: "#6b7280" } : {}) };
                return (
                  <div style={{ border: "1px solid rgba(4,116,244,0.35)", background: "#f7fbff", borderRadius: 12, padding: 12,
                    display: "grid", gap: 10, marginBottom: 12 }}>
                    <div style={{ fontSize: 13, fontWeight: 700 }}>Editar compra
                      <span style={{ fontWeight: 400, color: "#6b7280" }}> · {editando.linha.obra || "Escritório"}</span></div>
                    {trava && <div style={{ fontSize: 12, color: "#92400e" }}>{trava} A descrição dá para mudar.</div>}
                    <div style={{ display: "grid", gap: 10, gridTemplateColumns: isMobile ? "1fr" : "2fr 1fr 1fr 0.6fr 1.2fr", alignItems: "end" }}>
                      <div style={{ minWidth: 0 }}><div style={S.rot}>Descrição</div>
                        <input style={S.input} value={editando.descricao} onChange={(e) => mexe("descricao", e.target.value)} /></div>
                      <div style={{ minWidth: 0 }}><div style={S.rot}>Data da compra</div>
                        <input style={inp} type="date" disabled={bloq} value={editando.data} onChange={(e) => mexe("data", e.target.value)} /></div>
                      <div style={{ minWidth: 0 }}><div style={S.rot}>Valor total da compra</div>
                        <CampoValorBR style={inp} disabled={bloq} valor={editando.valor} aoMudar={(v) => mexe("valor", v)} /></div>
                      <div style={{ minWidth: 0 }}><div style={S.rot}>Parcelas</div>
                        <input style={inp} inputMode="numeric" disabled={bloq} value={editando.parcelas}
                          onChange={(e) => mexe("parcelas", e.target.value.replace(/\D/g, "").slice(0, 2))} /></div>
                      <div style={{ minWidth: 0 }}><div style={S.rot}>Cartão</div>
                        <select style={{ ...inp, cursor: bloq ? "default" : "pointer" }} disabled={bloq} value={editando.cartaoId}
                          onChange={(e) => mexe("cartaoId", e.target.value)}>
                          {cartoes.filter((c) => c && (c.ativo !== false || c.id === editando.cartaoId))
                            .map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                        </select></div>
                    </div>
                    {!bloq && plano.length > 0 && (
                      <div style={{ fontSize: 12, color: "#4b5563" }}>
                        Fica nas faturas de <b>{plano.map((x) => `${mesAnoPorExtenso(x.competencia)} (${efDinheiro(x.valor)})`).join(" · ")}</b>.
                        {f && f.tipo === "obra" ? " O custo da obra muda junto, na data da compra." : ""}
                      </div>
                    )}
                    <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                      <button style={S.btnSec} onClick={() => setEditando(null)}>Cancelar</button>
                      <button style={S.btn} onClick={salvarEdicao}>Salvar</button>
                    </div>
                  </div>
                );
              })()}

              {editFatura && lancDaFatura && (
                <div style={{ border: "1px solid rgba(4,116,244,0.35)", background: "#f7fbff", borderRadius: 12, padding: 12,
                  display: "grid", gap: 10, marginBottom: 12 }}>
                  <div style={{ fontSize: 13, fontWeight: 700 }}>Valor que o banco debitou</div>
                  <div style={{ fontSize: 12, color: "#4b5563" }}>
                    Use quando a fatura do banco vier diferente da soma das compras — juros, tarifa, anuidade. A diferença
                    entra no resultado em Cartão de crédito; as compras continuam na conta delas.
                  </div>
                  <div style={{ display: "grid", gap: 10, gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", alignItems: "end", maxWidth: 520 }}>
                    <div style={{ minWidth: 0 }}><div style={S.rot}>Valor debitado</div>
                      <CampoValorBR style={S.input} valor={editFatura.valor}
                        aoMudar={(v) => setEditFatura({ ...editFatura, valor: v })} /></div>
                    <div style={{ minWidth: 0 }}><div style={S.rot}>Data do débito</div>
                      <input style={S.input} type="date" value={editFatura.data}
                        onChange={(e) => setEditFatura({ ...editFatura, data: e.target.value })} /></div>
                  </div>
                  <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                    <button style={S.btnSec} onClick={() => setEditFatura(null)}>Cancelar</button>
                    <button style={S.btn} onClick={salvarFatura}>Salvar</button>
                  </div>
                </div>
              )}

              {fatura.jaFechada ? (
                <div style={{ fontSize: 12.5, color: "#1f2937", padding: "10px 12px", borderRadius: 10,
                  background: "#eef5ff", border: "1px solid rgba(4,116,244,0.25)", lineHeight: 1.5 }}>
                  <b>Fatura fechada.</b> Está no extrato do escritório como uma linha de{" "}
                  <b>{efDinheiro(lancDaFatura ? lancDaFatura.valor : fatura.total)}</b>
                  {lancDaFatura && lancDaFatura.lancadoEm ? <>, em {efDiaBR(lancDaFatura.lancadoEm)}</> : null}.
                  {" "}Para mexer nas compras dela, use ⋯ → Reabrir fatura (ou exclua essa linha em Lançamentos).
                  {!lancDaFatura && (() => {
                    // fechada por tabela: as compras entraram, atrasadas, na fatura de outro mês
                    const quem = lancs.find((x) => x && x.origem && x.origem.tipo === "fatura" && x.origem.cartaoId === (cartao && cartao.id)
                      && Array.isArray(x.origem.cobre) && x.origem.cobre.indexOf(compAtual) >= 0);
                    return quem ? <div data-vk-fatura-coberta="1" style={{ color: "#4b5563", marginTop: 4 }}>
                      As compras deste mês entraram na fatura de {mesAnoPorExtenso(quem.origem.competencia)}, como atrasadas — é lá que se reabre.
                    </div> : null;
                  })()}
                  {lancDaFatura && fatura.total - (Number(lancDaFatura.valor) || 0) >= 0.01 && (
                    <div style={{ color: "#92400e", marginTop: 4 }}>
                      Depois de fechada entrou compra nesta fatura ({efDinheiro(fatura.total)} hoje). Ela vai para a próxima
                      fatura aberta como atrasada.
                    </div>
                  )}
                  {lancDaFatura && (Number(lancDaFatura.valor) || 0) - fatura.total >= 0.01 && (
                    <div style={{ color: "#4b5563", marginTop: 4 }}>
                      O banco debitou {efDinheiro((Number(lancDaFatura.valor) || 0) - fatura.total)} a mais que as compras
                      (juros, tarifa) — essa diferença entra no resultado em Cartão de crédito.
                    </div>
                  )}
                </div>
              ) : podeEditar ? (
                <button style={{ ...S.btn, background: fechando ? "#9ca3af" : "#262421" }}
                  onClick={fecharFatura} disabled={fechando}>
                  {fechando ? "Fechando…" : `Fechar fatura · ${efDinheiro(fatura.total)}`}
                </button>
              ) : null}
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ── Quadros + fluxo por mês do escritório (A pagar e A receber) ──
// O mesmo desenho do Contas a pagar da obra: os quatro quadros do topo
// trocam o que o gráfico desenha (e o que a lista mostra); clicar numa barra
// mostra só aquele mês; clicar fora do gráfico volta a todos. O gráfico é o
// da obra (GraficoFluxoMensal, em contas-pagar.jsx).
const EF_FLUXO_TEXTOS = {
  pagar: { aPagar: "A pagar", vencidas: "Vencido", pagas: "Pago", todas: "Total",
    faixa: { pago: "Pago", vencido: "Vencido", aberto: "A pagar" }, conta: ["conta", "contas"] },
  receber: { aPagar: "A receber", vencidas: "Vencido", pagas: "Recebido", todas: "Total",
    faixa: { pago: "Recebido", vencido: "Vencido", aberto: "A receber" }, conta: ["conta", "contas"] },
};
// a conta passa pelo quadro escolhido e pelo mês clicado?
function efPassaNoFluxo(c, filtro, mes, hoje) {
  if (mes && String((c || {}).vencimento || "").slice(0, 7) !== mes) return false;
  if (filtro === "pagas") return !!c.pago;
  if (filtro === "aPagar") return !c.pago;
  if (filtro === "vencidas") return !c.pago && !!c.vencimento && String(c.vencimento) < hoje;
  return true;
}
function FluxoDoEscritorio({ contas, tipo, filtro, aoFiltrar, mes, aoEscolherMes, hoje, subPago, subTotal, uid: idGrafico }) {
  const T = EF_FLUXO_TEXTOS[tipo] || EF_FLUXO_TEXTOS.pagar;
  const AZUL = "#0474f4";
  const [estreito, setEstreito] = useState(typeof window !== "undefined" && window.innerWidth < 768);
  useEffect(() => {
    const f = () => setEstreito(window.innerWidth < 768);
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);
  const refGrafico = useRef(null);
  useEffect(() => {
    if (!mes || typeof document === "undefined") return;
    const fora = (ev) => {
      const alvo = ev.target;
      if (refGrafico.current && refGrafico.current.contains(alvo)) return;
      if (alvo && alvo.closest && alvo.closest("[data-vk-mantem-mes]")) return;
      aoEscolherMes("");
    };
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, [mes]);
  const temGrafico = typeof GraficoFluxoMensal === "function" && typeof fluxoMensal === "function";
  const t = typeof totaisContas === "function" ? totaisContas(contas, hoje) : { total: 0, aberto: 0, vencido: 0, pago: 0, qtdAberto: 0, qtdVencido: 0 };
  const fluxo = temGrafico ? fluxoMensal(contas, hoje) : { meses: [], semData: 0 };
  const series = typeof seriesDoFiltro === "function" ? seriesDoFiltro(filtro) : ["vencido", "aberto"];
  const faixas = typeof CP_FAIXAS !== "undefined" ? CP_FAIXAS : [];
  const nomeFiltro = (T[filtro] || T.todas).toLowerCase();
  const dinheiro = (v) => efDinheiro(v);
  const tile = (rot, valor, sub, f) => {
    const ativo = filtro === f;
    return (
      <button type="button" data-vk-quadro-fluxo={f} onClick={() => aoFiltrar(ativo && f !== "todas" ? "todas" : f)}
        style={{ border: `1.5px solid ${ativo ? AZUL : "rgba(38,36,33,0.14)"}`, borderRadius: 14, padding: "12px 14px",
          background: "#fff", cursor: "pointer", fontFamily: "inherit", textAlign: "left", width: "100%" }}>
        <div style={{ fontSize: 11.5, color: ativo ? AZUL : "#4b5563", marginBottom: 4, fontWeight: ativo ? 700 : 400 }}>{rot}</div>
        <div style={{ fontSize: 18, fontWeight: 700, color: ativo ? AZUL : "#111827" }}>{dinheiro(valor)}</div>
        {sub ? <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 3 }}>{sub}</div> : null}
      </button>
    );
  };
  const nomeDoMes = (k) => (typeof rotuloMes === "function" ? rotuloMes(k) : mesAnoPorExtenso(k));
  return (
    <>
      <div style={{ display: "grid", gridTemplateColumns: estreito ? "1fr 1fr" : "repeat(4, 1fr)", gap: 12 }}>
        {tile(T.aPagar, t.aberto, `${t.qtdAberto} ${t.qtdAberto === 1 ? T.conta[0] : T.conta[1]}`, "aPagar")}
        {tile(T.vencidas, t.vencido, `${t.qtdVencido} em atraso`, "vencidas")}
        {tile(T.pagas, t.pago, subPago, "pagas")}
        {tile(T.todas, t.total, subTotal, "todas")}
      </div>
      {temGrafico && fluxo.meses.length > 0 && (
        <div ref={refGrafico} data-vk-fluxo-mes="1" style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 14, padding: "14px 16px", background: "#fff", minWidth: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 10, marginBottom: 10 }}>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: "#111827" }}>Fluxo por mês</div>
            <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
              {[...faixas].filter(([k]) => series.indexOf(k) >= 0).reverse().map(([k, cor]) => (
                <span key={k} style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11.5, color: "#4b5563" }}>
                  <span style={{ width: 9, height: 9, borderRadius: 2, background: cor, display: "inline-block" }} />{T.faixa[k]}
                </span>
              ))}
            </div>
          </div>
          <GraficoFluxoMensal fluxo={fluxo} hojeIso={hoje} uid={idGrafico} onEscolherMes={(k) => aoEscolherMes(mes === k ? "" : k)} mesSelecionado={mes} series={series} />
          <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 6 }}>
            Mostrando {nomeFiltro} — os quadros acima trocam o que o gráfico desenha. Valores em milhares quando passam de mil. Clique num mês para ver só as contas dele; clique fora do gráfico para voltar a todas.
            {fluxo.semData > 0 ? ` ${fluxo.semData} ${fluxo.semData === 1 ? "conta" : "contas"} sem vencimento (${dinheiro(fluxo.semDataValor)}) fora do gráfico.` : ""}
          </div>
        </div>
      )}
      {(filtro !== "aPagar" || mes) && (
        <div data-vk-mantem-mes="1" style={{ fontSize: 11.5, color: "#4b5563" }}>
          {`Mostrando ${mes ? nomeDoMes(mes).toLowerCase() : ""}${mes && filtro !== "todas" ? " · " : ""}${filtro === "todas" ? (mes ? "" : "todas as contas") : `só ${nomeFiltro}`} · `}
          <button type="button" onClick={() => { aoFiltrar("aPagar"); aoEscolherMes(""); }} style={{ background: "none", border: "none", padding: 0, color: AZUL, cursor: "pointer", fontFamily: "inherit", fontSize: 11.5 }}>voltar ao padrão</button>
        </div>
      )}
    </>
  );
}

// ── A pagar do escritório ───────────────────────────────────────
// Os boletos e carnês parcelados na conta (cada parcela com vencimento) e
// as parcelas que ainda vão cair nas faturas abertas dos cartões. Nada aqui
// afeta o saldo: vira lançamento quando o banco debita (no Fechamento).
function ContasAPagarEscritorio({ itens, faturas, contasBancarias, podeEditar, aoNova, aoGuardar }) {
  const S = EF_ESTILO;
  const hoje = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const [editando, setEditando] = useState(null);
  const [aberta, setAberta] = useState("");
  // os quadros do topo e a barra clicada filtram a lista, como na obra
  const [filtro, setFiltro] = useState("aPagar");
  const [mes, setMes] = useState("");
  const lista = (itens || []).filter((it) => it && efPassaNoFluxo(it, filtro, mes, hoje))
    .slice().sort((a, b) => String(a.vencimento).localeCompare(String(b.vencimento)) || (Number(a.parcela) - Number(b.parcela)));
  const faturasDaVez = (faturas || []).filter((f) => efPassaNoFluxo({ vencimento: f.vencimento, pago: false }, filtro, mes, hoje));
  // o que o gráfico soma: cada parcela do boleto e cada fatura aberta
  const contasDoFluxo = (itens || []).filter(Boolean).map((it) => ({ vencimento: it.vencimento, valor: it.valor, pago: !!it.pago, valorPago: it.valor }))
    .concat((faturas || []).map((f) => ({ vencimento: f.vencimento, valor: f.total, pago: false })));
  const nomeConta = (id) => (contaEscritorio(id) || {}).nome || "";
  const nomeBanco = (id) => ((contasBancarias || []).find((c) => c.id === (id || CONTA_BANCARIA_PRINCIPAL)) || {}).nome || "";
  const variasContas = (contasBancarias || []).length > 1;
  const meses = [];
  for (const it of lista) {
    const m = String(it.vencimento || "").slice(0, 7);
    let g = meses.find((x) => x.mes === m);
    if (!g) { g = { mes: m, itens: [], total: 0 }; meses.push(g); }
    g.itens.push(it); if (!it.pago) g.total = efCentavos(g.total + Number(it.valor || 0));
  }
  const temSeguintes = (it) => (itens || []).some((x) => x && !x.pago && x.grupoId === it.grupoId && Number(x.parcela) > Number(it.parcela));
  async function excluir(it, todas) {
    const ok = await dialogo.confirmar({
      titulo: todas ? "Excluir esta parcela e as seguintes?" : "Excluir esta parcela?",
      mensagem: `${it.descricao || "Conta"} · parcela ${it.parcela}/${it.de} · ${efDinheiro(it.valor)} · vence ${efDiaBR(it.vencimento)}.`
        + " Ela sai do A pagar; nenhum lançamento muda.",
      confirmar: "Excluir", destrutivo: true,
    });
    if (!ok) return;
    setEditando(null);
    aoGuardar(aPagarSemParcela(itens, it.id, todas));
  }
  function guardarEdicao() {
    const e = editando;
    const v = efValorDoCampo(e.valor);
    if (!(v > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(String(e.vencimento || ""))) return;
    aoGuardar((itens || []).map((x) => (x && x.id === e.id ? { ...x, vencimento: e.vencimento, valor: efCentavos(v),
      descricao: String(e.descricao || "").trim() || x.descricao } : x)));
    setEditando(null);
  }
  const chip = (t, cor, fundo) => (
    <span style={{ fontSize: 10.5, fontWeight: 600, padding: "2px 8px", borderRadius: 999, whiteSpace: "nowrap", color: cor, background: fundo }}>{t}</span>
  );
  return (
    <div data-vk-a-pagar="1" style={{ display: "grid", gap: 14, minWidth: 0 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, flexWrap: "wrap" }}>
        <div style={{ minWidth: 0, flex: "1 1 260px" }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>Contas a pagar</div>
          <div style={{ fontSize: 12.5, color: "#4b5563", marginTop: 2, lineHeight: 1.45 }}>
            Boletos e carnês parcelados na conta do escritório e as parcelas que ainda vão cair nas faturas dos cartões.
            Nada aqui afeta o saldo: cada parcela vira lançamento quando o banco debita, no Fechamento.
          </div>
        </div>
        {podeEditar && aoNova && <button data-vk-nova-parcelada="1" style={S.btn} onClick={aoNova}>+ Nova conta parcelada</button>}
      </div>
      <FluxoDoEscritorio contas={contasDoFluxo} tipo="pagar" filtro={filtro} aoFiltrar={setFiltro} mes={mes} aoEscolherMes={setMes}
        hoje={hoje} subPago="já debitado no banco" subTotal="boletos + faturas abertas" uid="escritorio-pagar" />

      <div data-vk-mantem-mes="1" style={{ ...S.card, display: "grid", gap: 10, minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 700 }}>Boletos e carnês</div>
        {!meses.length && (
          <div style={{ fontSize: 12.5, color: "#6b7280", padding: "6px 0" }}>
            {(itens || []).length ? "Nenhuma parcela neste filtro." : "Nenhuma parcela a pagar. Ao lançar uma conta, escolha “Conta do escritório — parcelado (boleto)” em Como foi pago."}
          </div>
        )}
        {meses.map((g) => (
          <div key={g.mes} data-vk-a-pagar-mes={g.mes} style={{ display: "grid", gap: 0 }}>
            <div style={{ display: "flex", gap: 10, alignItems: "baseline", padding: "6px 0", borderBottom: "1px solid rgba(38,36,33,0.12)" }}>
              <span style={{ fontSize: 12, fontWeight: 700, textTransform: "capitalize" }}>{mesAnoPorExtenso(g.mes)}</span>
              <span style={{ marginLeft: "auto", fontSize: 12, fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{efDinheiro(g.total)}</span>
            </div>
            {g.itens.map((it) => {
              const vencida = !it.pago && String(it.vencimento) < hoje;
              const ed = editando && editando.id === it.id ? editando : null;
              return (
                <div key={it.id} data-vk-a-pagar-item={it.id} style={{ padding: "8px 0", borderBottom: "1px solid rgba(38,36,33,0.06)", display: "grid", gap: 8 }}>
                  <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", fontSize: 12.5 }}>
                    <span style={{ color: vencida ? "#b45309" : "#6b7280", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", minWidth: 42 }}>{efDiaBR(it.vencimento).slice(0, 5)}</span>
                    <span style={{ flex: "1 1 200px", minWidth: 0, overflowWrap: "anywhere", color: it.pago ? "#6b7280" : "#111827" }}>
                      <b style={{ fontWeight: 600 }}>{it.descricao || it.fornecedor || "Conta"}</b>
                      {it.fornecedor && it.descricao && it.fornecedor !== "Outros" ? <span style={{ color: "#6b7280" }}> · {it.fornecedor}</span> : null}
                      <span style={{ color: "#6b7280" }}> · {nomeConta(it.contaId)}{variasContas ? ` · ${nomeBanco(it.contaBancariaId)}` : ""}</span>
                    </span>
                    {chip(`${it.parcela}/${it.de}`, "#374151", "#f3f4f6")}
                    {it.pago ? chip(`paga ${efDiaBR(it.pagoEm).slice(0, 5)}`, "#047857", "#ecfdf5")
                      : vencida ? chip("vencida", "#b45309", "#fffbeb") : chip("a vencer", "#0474f4", "#eef5ff")}
                    <span style={{ fontWeight: 600, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", minWidth: 86, textAlign: "right" }}>{efDinheiro(it.valor)}</span>
                    {podeEditar && !it.pago && !ed && (
                      <button data-vk-editar-a-pagar="1" style={{ ...S.btnSec, padding: "4px 10px", fontSize: 12 }}
                        onClick={() => setEditando({ id: it.id, vencimento: it.vencimento, descricao: it.descricao || "",
                          valor: Number(it.valor).toFixed(2).replace(".", ",") })}>Editar</button>
                    )}
                  </div>
                  {ed && (
                    <div data-vk-editando-a-pagar="1" style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                      padding: "10px 12px", borderRadius: 10, background: "#f9fafb", border: "1px solid rgba(38,36,33,0.1)" }}>
                      <div><div style={S.rot}>Vencimento</div>
                        <input type="date" style={S.input} value={ed.vencimento || ""} onChange={(e) => setEditando({ ...ed, vencimento: e.target.value })} /></div>
                      <div><div style={S.rot}>Valor da parcela</div>
                        <CampoValorBR style={S.input} valor={ed.valor} placeholder="0,00" aoMudar={(v) => setEditando({ ...ed, valor: v })} /></div>
                      <div style={{ gridColumn: "1 / -1" }}><div style={S.rot}>Descrição</div>
                        <input style={S.input} value={ed.descricao} placeholder="Digite a descrição da conta" onChange={(e) => setEditando({ ...ed, descricao: e.target.value })} /></div>
                      <div style={{ gridColumn: "1 / -1", display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <button style={S.btn} onClick={guardarEdicao}>Salvar</button>
                        <button style={S.btnSec} onClick={() => setEditando(null)}>Cancelar</button>
                        <span style={{ flex: 1 }} />
                        <button data-vk-excluir-a-pagar="1" style={{ ...S.btnSec, color: "#b91c1c" }} onClick={() => excluir(it, false)}>Excluir esta parcela</button>
                        {temSeguintes(it) && <button style={{ ...S.btnSec, color: "#b91c1c" }} onClick={() => excluir(it, true)}>Excluir esta e as seguintes</button>}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <div data-vk-mantem-mes="1" style={{ ...S.card, display: "grid", gap: 10, minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 700 }}>Cartões — faturas abertas</div>
        {!faturasDaVez.length && <div style={{ fontSize: 12.5, color: "#6b7280" }}>{(faturas || []).length ? "Nenhuma fatura neste filtro." : "Nenhuma parcela de cartão a pagar."}</div>}
        {faturasDaVez.map((f) => {
          const chave = f.cartaoId + f.competencia;
          return (
            <div key={chave} data-vk-a-pagar-fatura={chave} style={{ borderBottom: "1px solid rgba(38,36,33,0.06)", paddingBottom: 8 }}>
              <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", fontSize: 12.5 }}>
                <span style={{ color: "#6b7280", whiteSpace: "nowrap", minWidth: 42 }}>{efDiaBR(f.vencimento).slice(0, 5)}</span>
                <span style={{ flex: "1 1 200px", minWidth: 0 }}>💳 <b style={{ fontWeight: 600 }}>{f.cartaoNome}</b>
                  <span style={{ color: "#6b7280" }}> · fatura de {mesAnoPorExtenso(f.competencia)} · {f.linhas.length === 1 ? "1 parcela" : `${f.linhas.length} parcelas`}</span></span>
                <span style={{ fontWeight: 600, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", minWidth: 86, textAlign: "right" }}>{efDinheiro(f.total)}</span>
                <button style={{ ...S.btnSec, padding: "4px 10px", fontSize: 12 }} onClick={() => setAberta(aberta === chave ? "" : chave)}>{aberta === chave ? "Esconder" : "Ver"}</button>
              </div>
              {aberta === chave && (
                <div style={{ ...S.quadro, marginTop: 8, fontSize: 12 }}>
                  {f.linhas.map((l, i) => (
                    <div key={l.id} style={{ display: "flex", gap: 10, flexWrap: "wrap", padding: "6px 10px", borderTop: i ? "1px solid rgba(38,36,33,0.06)" : "none" }}>
                      <span style={{ color: "#6b7280", whiteSpace: "nowrap" }}>{efDiaBR(l.lancadoEm)}</span>
                      <span style={{ flex: "1 1 200px", minWidth: 0, overflowWrap: "anywhere" }}>{[l.projeto, String(l.descricao || "").replace(/ · a pagar na fatura de .*$/, "") || l.fornecedor].filter(Boolean).join(" · ") || "—"}</span>
                      <span style={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{efDinheiro(l.valor)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function FinanceiroEscritorio({ data, save, onReload, vista, aoIrPara }) {
  const S = EF_ESTILO;
  const perm = typeof getPermissoes === "function" ? getPermissoes("financeiro") : { podeEditar: true, podeExcluir: true };
  // `vista` vem do menu lateral: cada item abre direto a sua tela e o
  // cabeçalho de abas some. Sem ela (Escritório aberto pelo caminho antigo),
  // as abas continuam aparecendo.
  // "Lançamentos" virou a Base de dados: quem chega pelo nome antigo cai nela
  const abaDaVista = (v) => (v === "lancamentos" ? "base" : v);
  const [aba, setAbaCrua] = useState(["resumo", "fechamento"].includes(vista) ? "extrato" : (abaDaVista(vista) || "extrato"));
  const setAba = (v) => setAbaCrua(abaDaVista(v));
  useEffect(() => { if (vista && !["resumo", "fechamento"].includes(vista)) setAbaCrua(abaDaVista(vista)); }, [vista]);
  const [padronizando, setPadronizando] = useState(false);
  const [form, setForm] = useState(null);
  const [texto, setTexto] = useState("");
  const [lido, setLido] = useState(null);
  const [arrastando, setArrastando] = useState(false);
  const [origem, setOrigem] = useState("");
  const entradaArquivo = useRef(null);
  const [ocupado, setOcupado] = useState("");
  const [aviso, setAviso] = useState("");
  const [busca, setBusca] = useState("");
  // Filtro do painel e mês em conferência. O mês começa no primeiro que
  // ainda não foi fechado — é nele que o trabalho do dia acontece.
  const [filtro, setFiltro] = useState(() => {
    const hoje = new Date();
    return { ano: String(hoje.getFullYear()), mes: String(hoje.getMonth() + 1).padStart(2, "0"), unidadeId: "" };
  });
  const [mesFecho, setMesFecho] = useState("");
  // A conta bancária em conferência no Fechamento (Sicoob, Cora…). Vazio:
  // "Tudo" quando há mais de um meio (outra conta ou um cartão).
  const [contaFecho, setContaFecho] = useState("");

  const lancs = lancamentosDoEscritorio(data);
  // o que o palpite da fila do extrato lê: obras (com as contas), clientes
  // e o cadastro de fornecedores
  const ctxDoPalpite = { obras: (data || {}).obras || [], clientes: (data || {}).clientes || [], fornecedores: (data || {}).fornecedores || [],
    orcamentos: (data || {}).orcamentosProjeto || [],
    insumos: (data || {}).materiais || [] };
  const cfgFin = ((data || {}).escritorio || {}).financeiro || {};
  const saldoAbertura = Number(cfgFin.saldoAbertura) || 0;
  const linhas = extratoEscritorio(lancs, { saldoAbertura });
  const contasBanco = contasBancariasDoEscritorio(data);
  const variasContas = contasBanco.length > 1;
  // Com mais de um meio de pagamento, o Fechamento abre em "Tudo": todos os
  // extratos e faturas entram juntos e a fila é uma só. As abas das contas
  // continuam para conferir uma conta sozinha.
  const cartoesAtivos = cartoesDoEscritorio(data).filter((c) => c && c.ativo !== false);
  const unificavel = variasContas || cartoesAtivos.length > 0;
  const contaEfetiva = contaFecho || (unificavel ? EF_TODAS_AS_CONTAS : CONTA_BANCARIA_PRINCIPAL);
  const modoTodas = unificavel && contaEfetiva === EF_TODAS_AS_CONTAS;
  const contaAtual = (!modoTodas && contasBanco.find((c) => c.id === contaEfetiva)) || contasBanco[0];
  // Ao abrir o Fechamento com mais de um meio: a janela para trazer os
  // extratos do mês, com o checklist. Dá para pular.
  const [entradaDoMes, setEntradaDoMes] = useState(false);
  useEffect(() => {
    // a entrada dos arquivos agora é a etapa 1 da própria tela (sem janela por cima)
    if (vista === "fechamento" && unificavel) { setContaFecho(""); setAviso(""); }
  }, [vista]);
  const ehPrincipal = contaAtual.id === CONTA_BANCARIA_PRINCIPAL;
  // na conferência, só os lançamentos que passam por esta conta
  const lancsDaConta = variasContas ? lancamentosDaContaBancaria(lancs, contaAtual.id) : lancs;
  // a régua do título do escritório e os nomes que identificam dinheiro dele
  // mesmo (transferência entre as contas)
  const titular = [((data || {}).escritorio || {}).cnpj, ((data || {}).escritorio || {}).razaoSocial,
    ...((Array.isArray(cfgFin.nomesTitular) ? cfgFin.nomesTitular : []))].filter(Boolean);
  const fechamentos = fechamentosDoEscritorio(data);
  // O mês da conferência é o de hoje — é nele que o extrato parcial chega.
  // Se ele já estiver fechado, vai para o primeiro aberto depois dele; e se
  // o histórico nem chegou em hoje, fica no último mês que existe.
  const mesDeHoje = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}`;
  // Mês novo ainda sem lançamento (o dia 1º, ou o extrato que acabou de
  // chegar) também se fecha: sem ele no seletor, não havia onde conferir o
  // extrato. Entram o mês de hoje e os meses dos extratos guardados, com o
  // saldo levado do mês anterior.
  const mesesForaDasLinhas = [...new Set([mesDeHoje].concat(Object.keys((cfgFin.extratos && typeof cfgFin.extratos === "object") ? cfgFin.extratos : {})))]
    .filter((m) => /^\d{4}-\d{2}$/.test(m) && !linhas.some((l) => l.mes === m));
  const linhasDoFecho = !mesesForaDasLinhas.length ? linhas : (() => {
    const todos = linhas.map((l) => l.mes).concat(mesesForaDasLinhas).sort();
    return extratoEscritorio(lancs, { saldoAbertura, de: todos[0], ate: todos[todos.length - 1] });
  })();
  const mesesDoExtrato = linhasDoFecho.map((l) => l.mes);
  const primeiroAberto = (mesesDoExtrato.includes(mesDeHoje) && !mesEstaFechado(mesDeHoje, fechamentos))
    ? mesDeHoje
    : (mesesDoExtrato.filter((m) => m >= mesDeHoje).find((m) => !mesEstaFechado(m, fechamentos))
      || mesesDoExtrato.find((m) => !mesEstaFechado(m, fechamentos))
      || mesesDoExtrato[mesesDoExtrato.length - 1] || "");
  const mesEmConferencia = mesFecho && mesesDoExtrato.includes(mesFecho) ? mesFecho : primeiroAberto;
  // O saldo calculado de UMA conta: só os lançamentos dela, a partir do saldo
  // de abertura dela. Com uma conta só, é o extrato inteiro, como sempre.
  const linhasDaContaBancaria = (conta) => {
    if (!variasContas) return linhasDoFecho;
    const ab = conta.id === CONTA_BANCARIA_PRINCIPAL ? saldoAbertura : (Number(conta.saldoInicial) || 0);
    return extratoEscritorio(lancamentosDaContaBancaria(lancs, conta.id),
      { saldoAbertura: ab, de: mesesDoExtrato[0], ate: mesesDoExtrato[mesesDoExtrato.length - 1] });
  };
  const linhasDaConta = linhasDaContaBancaria(contaAtual);
  // A sugestão e o "lançar assim" de cada linha da fila: uma conta por linha
  // enquanto os dados e o mês não mudam. Antes, cada desenho refazia as duas
  // para todas as linhas (marcar uma caixinha recalculava a fila inteira).
  const memoDaFila = useMemo(() => ({ sugestao: new Map(), rapido: new Map(), par: new Map() }), [data, mesEmConferencia, contaFecho]);
  const daMemoDaFila = (tipo, m, calcular) => {
    const cache = memoDaFila[tipo];
    if (!m || !m.id) return calcular();
    if (!cache.has(m.id)) cache.set(m.id, calcular());
    return cache.get(m.id);
  };
  const [ano, setAno] = useState("");
  const anoAtual = ano || (linhas.length ? linhas[linhas.length - 1].mes.slice(0, 4) : String(new Date().getFullYear()));

  const outrosLancamentos = ((data || {}).lancamentos || []).filter((l) => !l || l.tipo !== "escritorio");
  const gravar = (novosDoEscritorio, extra) =>
    save({ ...data, ...(extra || {}), lancamentos: [...outrosLancamentos, ...novosDoEscritorio] }).catch(console.error);

  // "Receber" em Projetos a receber: a parcela vira Receita de projetos sem
  // depender do extrato do banco.
  function receberParcelaDeProjeto(p, dia, valor) {
    const r = lancamentosDaParcelaRecebida(p, dia, valor, {
      lancamentos: lancs, fechamentos,
      novoId: typeof uid === "function" ? uid : undefined,
      numeroDoc: typeof proximaReferencia === "function" ? (lista) => proximaReferencia((data || {}).obras || [], lista) : undefined,
    });
    if (r.erro) return r;
    gravar([...lancs, ...r.lancamentos]);
    if (typeof toast !== "undefined" && toast.sucesso) toast.sucesso("Recebimento lançado em Receita de projetos");
    return { ok: true };
  }

  // O que a pessoa confirmou ("este item da nota é aquele insumo") vira
  // apelido no catálogo — é assim que a próxima nota da mesma loja casa
  // sozinha. Vai junto na gravada do lançamento, nunca numa separada.
  function catalogoQueAprendeu(l) {
    const pares = (l && Array.isArray(l.aprender)) ? l.aprender : [];
    // as unidades respondidas ("1 m3 = 1 Mts") também ficam no catálogo
    const convs = (l && Array.isArray(l.aprenderConv)) ? l.aprenderConv : [];
    if (!pares.length && !convs.length) return {};
    let lista = (data || {}).materiais || [];
    let mudou = false;
    if (typeof comApelidoDaLoja === "function") {
      for (const par of pares) {
        const r = comApelidoDaLoja(lista, par.codigo, par.descricao);
        lista = r.insumos; if (r.mudou) mudou = true;
      }
    }
    if (convs.length) { const r = efCatalogoComConversoes(lista, convs); lista = r.insumos; if (r.mudou) mudou = true; }
    return mudou ? { materiais: lista } : {};
  }
  const semAprender = (l) => { const x = { ...(l || {}) }; delete x.aprender; delete x.aprenderConv; return x; };

  // Custo de uma obra lançado a partir do extrato. Ele NÃO vira lançamento
  // do escritório escrito à mão: vira conta a pagar na obra, já baixada, e
  // quem o põe no extrato é a mesma ponte que já traz as baixas feitas lá
  // dentro. Assim existe um número só — o custo por etapa da obra e o
  // Investido do empreendimento leem o mesmo lançamento, e desfazer de um
  // lado desfaz do outro.
  //
  // Obras e lançamentos vão na MESMA gravada: duas seguidas partem do mesmo
  // retrato antigo de `data`, e a segunda apaga o que a primeira escreveu.
  // Receita da gestão de obra SEM contrato: vira conta paga de
  // "Gerenciamento de obra" na obra, e o lançamento do escritório nasce dela
  // pela ponte (Receita Gestão), ligado — as duas pontas da mesma transação.
  // Editando um lançamento que já existia, ele é substituído pelo ligado,
  // com a mesma referência e a mesma marca do extrato.
  function lancarGestaoAvulsaNaObra(l, marca) {
    const { gestaoAvulsaNaObra: _g, sinalDoBanco: _s, noContratoGestao: _n, ...resto } = l || {};
    const valor = Math.round(Math.abs(Number(resto.valor) || 0) * 100) / 100;
    if (!(valor > 0) || !resto.obraId) return false;
    const obraAlvo = (((data || {}).obras) || []).find((o) => o && o.id === resto.obraId) || null;
    if (!gestaoSemContratoVaiParaObra(obraAlvo)) return false;
    const nomeEsc = String(((data || {}).escritorio || {}).nome || "").trim() || "Escritório";
    lancarCustoNaObra({ ...resto, ...(marca || {}), naObra: true, obraIdAlvo: resto.obraId, contaId: EF_CONTA_GESTAO_NA_OBRA,
      itens: [itemUnicoDoCusto(valor, "", EF_CONTA_GESTAO_NA_OBRA, "Gerenciamento de obra", "")],
      fornecedor: nomeEsc, fornecedorId: "", valor, formaPagamento: "", estornoNaObra: false,
      gestaoAvulsa: { descricao: String(resto.descricao || "").trim(), substitui: resto.id || "", numeroDoc: resto.numeroDoc || "",
        criadoEm: resto.criadoEm || "" } });
    return true;
  }

  function lancarCustoNaObra(l) {
    const todas = (data || {}).obras || [];
    const obra = todas.find((o) => o && o.id === l.obraIdAlvo);
    if (!obra) return;
    const cliente = ((data || {}).clientes || []).find((c) => c && c.id === obra.clienteId) || null;
    const quem = typeof nomeDeQuem === "function" ? nomeDeQuem(perm && perm.usuario) : "";
    const valor = Number(l.valor) || 0;
    // UMA CONTA POR ITEM — é o que já faz o custo por etapa e a abertura por
    // subconta funcionarem, sem código novo: eles leem `etapa` e
    // `grupoMaterial` de cada conta. O `pedidoId` costura tudo de volta, e o
    // desconto (a diferença entre a soma dos itens e o que saiu do banco) se
    // espalha proporcionalmente pelo mesmo `itensRateados` do pedido da loja.
    // parcelado: a régua dos itens é a nota inteira (o total das parcelas)
    const pc = l.parceladoNaConta && (l.parceladoNaConta.plano || []).length ? l.parceladoNaConta : null;
    const resumo = custoDoLancamento(pc ? Number(pc.total) || valor : valor, l.itens || []);
    const papel = { ...pedidoVazio(""),
      numeroNota: l.documento || "",
      data: l.lancadoEm, vencimento: l.lancadoEm,
      desconto: resumo.desconto,
      itens: (l.itens || []).filter((i) => i && efBrutoDoItem(i) > 0),
      observacao: String(l.descricao || "").trim() };
    const contasDoPapel = contasDoPedidoDaLoja({
      obraId: obra.id, cotacaoId: "", contaId: l.contaId,
      prestadorId: l.fornecedorId || "", favorecido: efNomeDoFornecedor(l),
      observacao: String(l.descricao || "").trim(),
    }, papel, typeof uid === "function" ? uid : undefined);

    // Um papel, um número. A nota tem dez itens e dez contas, mas é UMA
    // transação: dar dez referências faria a prestação de contas procurar
    // dez papéis que não existem.
    const av = l.gestaoAvulsa || null;
    const numeroDoc = (av && av.numeroDoc) || proximaReferencia(todas, lancamentosDoEscritorio(data));
    const papeis = anexosDaTransacao(l);
    // No cartão, cada conta leva o seu plano de parcelas: a fatura acha
    // por ele, e a ponte não manda a compra sozinha para o extrato.
    const cartaoDoCusto = l.formaPagamento === "cartao" ? cartaoPorId(cartoesDoEscritorio(data), l.cartaoId) : null;
    // Estorno (crédito do banco numa conta de custo): as contas nascem com
    // valor e quantidade negativos — o custo da etapa cai — e a ponte leva o
    // valor negativo ao escritório, que é o estorno de lá.
    const est = !!l.estornoNaObra;
    const contasDoLancamento = est ? contasDoPapel.map((c) => ({ ...c, estorno: true,
      valor: -Math.abs(Number(c.valor) || 0),
      ...(c.quantidade != null && c.quantidade !== "" ? { quantidade: -Math.abs(Number(c.quantidade) || 0) } : {}),
      descricao: /^estorno/i.test(String(c.descricao || "")) ? c.descricao : ("Estorno — " + (c.descricao || "")).trim() })) : contasDoPapel;
    if (pc) {
      // cada parcela leva a sua parte de cada item; a desta linha nasce paga
      // (a ponte leva ao escritório, ligada à linha), as outras ficam a pagar
      // na obra, no vencimento — e casam com o banco quando ele debitar
      const partes = contasEmParcelas(contasDoPapel, pc.plano);
      if (!partes.length) return;
      const contas = [];
      partes.forEach((pt, k) => {
        for (const c of pt.contas) {
          const base = registrarAto({ ...c, id: typeof uid === "function" ? uid() : c.id + "_" + pt.parcela, numeroDoc,
            parcela: pt.parcela, parcelasTotal: pt.de, vencimento: k === 0 ? l.lancadoEm : pt.vencimento,
            descricao: c.descricao }, "criada", quem);
          contas.push(comAnexos(k === 0 ? contaPaga(base, { pagoEm: l.lancadoEm, valorPago: Number(c.valor) || 0 }, quem) : base, papeis));
        }
      });
      const numeradas = typeof numerarPapeisDasPagas === "function" && typeof proximoNumeroDePapel === "function"
        ? numerarPapeisDasPagas(contas, proximoNumeroDePapel(todas, lancamentosDoEscritorio(data)), (c) => !!c.pago).contas : contas;
      const pagas = numeradas.filter((c) => c.pago);
      const obraNova = { ...obra, contasPagar: (obra.contasPagar || []).concat(numeradas) };
      const ponte = lancamentosDaBaixa(obraNova, cliente, pagas, { fechamentos: fechamentosDoEscritorio(data), lancamentos: lancamentosDoEscritorio(data) });
      if (!ponte.lancamentos.length) {
        const motivo = ((ponte.bloqueados || [])[0] || (ponte.ignorados || [])[0] || {}).motivo || "A conta não atravessa para o escritório.";
        dialogo.alertar({ titulo: "Não deu para lançar", mensagem: motivo, tipo: "aviso" });
        return;
      }
      const marca = l.extratoId ? { extratoId: l.extratoId, historicoBanco: l.historicoBanco || "", conferido: true,
        conferidoEm: l.conferidoEm || new Date().toISOString(), ...(l.contaBancariaId ? { contaBancariaId: l.contaBancariaId } : {}) } : {};
      const daPonte = ponte.lancamentos.map((x) => padronizarForn({ ...x, ...marca }));
      const p0 = pc.plano[0];
      const doJuros = Number(pc.juros) > 0 ? [{ ...lancamentoDeJuros(pc.juros, { competencia: (daPonte[0] || {}).competencia || String(l.lancadoEm || "").slice(0, 7),
          lancadoEm: l.lancadoEm, fornecedor: efNomeDoFornecedor(l), fornecedorId: l.fornecedorId || "", documento: l.documento || "" },
          { sobre: [String(l.descricao || "").trim() || (l.documento ? "nota " + l.documento : ""), `parcela ${p0.parcela}/${p0.de}`, obra.nome].filter(Boolean).join(" · "), origem: { obraId: obra.id } }),
        ...marca, id: typeof uid === "function" ? uid() : "j" + Date.now(), numeroDoc, criadoEm: new Date().toISOString() }] : [];
      const substituido = l.id ? l.id : "";
      save({ ...data, ...catalogoQueAprendeu(l),
        obras: todas.map((o) => (o && o.id === obra.id ? obraNova : o)),
        lancamentos: [...outrosLancamentos, ...lancs.filter((x) => !(substituido && x && x.id === substituido)), ...daPonte, ...doJuros],
      }).catch(console.error);
      setForm(null);
      return;
    }
    const novas = contasDoLancamento.map((c) => {
      let paga = contaPaga(registrarAto({ ...c, numeroDoc: numeroDoc }, "criada", quem),
        { pagoEm: l.lancadoEm, valorPago: Number(c.valor) || 0 }, quem);
      const plano = cartaoDoCusto
        ? pagamentoNoCartao(paga, cartaoDoCusto, { pagoEm: l.lancadoEm, valorPago: Number(c.valor) || 0, parcelas: l.parcelas })
        : null;
      // compra que já vinha sendo paga: só as parcelas de agora em diante
      if (plano && Number(l.parcelaInicial) > 1) { plano.parcelasCartao = planoAPartirDa(plano.parcelasCartao, l.parcelaInicial); plano.parcelaInicial = Number(l.parcelaInicial); }
      const permuta = l.formaPagamento === "permuta" && !l.extratoId;
      paga = plano ? { ...paga, ...plano } : { ...paga, formaPagamento: permuta ? "permuta" : "avista",
        ...(permuta ? { permutaServicos: l.permutaServicos || [] } : {}) };
      return comAnexos(paga, papeis);
    });
    if (!novas.length) return;
    // O número do papel: o custo lançado pelo extrato já nasce pago, e
    // pago sem número não acha o arquivo na prestação de contas. A nota
    // inteira leva UM número (as contas dela dividem a referência), e os
    // arquivos passam a se chamar por ele.
    const numeradas = typeof numerarPapeisDasPagas === "function" && typeof proximoNumeroDePapel === "function"
      ? numerarPapeisDasPagas(novas, proximoNumeroDePapel(todas, lancamentosDoEscritorio(data)), () => true).contas
      : novas;
    const obraNova = { ...obra, contasPagar: (obra.contasPagar || []).concat(numeradas) };
    const liberado = l.liberadoNoMesFechado && l.liberadoNoMesFechado.mes;
    const ponte0 = lancamentosDaBaixa(obraNova, cliente, numeradas,
      { fechamentos: fechamentosComLiberacao(fechamentosDoEscritorio(data), liberado), lancamentos: lancamentosDoEscritorio(data) });
    const ponte = liberado ? { ...ponte0, lancamentos: ponte0.lancamentos.map((x) => ({ ...x, liberadoNoMesFechado: l.liberadoNoMesFechado })) } : ponte0;
    // Vindo da fila do extrato, o que atravessa leva a marca da linha do banco.
    const marca = l.extratoId ? { extratoId: l.extratoId, historicoBanco: l.historicoBanco || "",
      conferido: true, conferidoEm: l.conferidoEm || new Date().toISOString(),
      ...(l.contaBancariaId ? { contaBancariaId: l.contaBancariaId } : {}) } : null;
    const daPonte = (marca ? ponte.lancamentos.map((x) => ({ ...x, ...marca })) : ponte.lancamentos).map(padronizarForn)
      .map((x) => (est ? { ...x, estorno: true, ...(l.estornoDe ? { estornoDe: l.estornoDe } : {}) } : x))
      // gestão avulsa: o lançamento leva a descrição que a pessoa escreveu e
      // a marca de que a conta da obra não é parcela de contrato
      .map((x) => (av ? { ...x, origem: { ...(x.origem || {}), avulsa: true },
        ...(av.descricao ? { descricao: av.descricao } : {}), ...(av.criadoEm ? { criadoEm: av.criadoEm } : {}) } : x));
    // Original da base antiga achado na obra pelo estorno: fica ligado à conta
    // dele agora — as duas pontas passam a ser a mesma transação.
    const lig = l.ligarOriginal;
    const lancsLigados0 = lig && lig.id ? lancs.map((x) => (x && x.id === lig.id ? { ...x, origem: lig.origem } : x)) : lancs;
    // o lançamento que existia (editado para ligar à obra) dá lugar ao ligado
    // — sem isto ele ficava, e o custo contava duas vezes no escritório
    const substituido = (av && av.substitui) || (l.id && !av ? l.id : "");
    const lancsLigados = substituido && daPonte.length ? lancsLigados0.filter((x) => x && x.id !== substituido) : lancsLigados0;
    save({ ...data, ...catalogoQueAprendeu(l),
      obras: todas.map((o) => (o && o.id === obra.id ? obraNova : o)),
      lancamentos: [...outrosLancamentos, ...lancsLigados, ...daPonte],
    }).catch(console.error);
    setForm(null);
  }

  // O fornecedor que ainda não existe entra sem sair da tela — quem está
  // conciliando o extrato não pode ser mandado para o cadastro e ter que
  // recomeçar a classificação quando voltar.
  // Cliente novo de dentro do lançamento: mesmo nome já cadastrado é o mesmo
  // cliente (não duplica).
  function criarClienteDoLancamento(campos, unidadeId) {
    const todos = (data || {}).clientes || [];
    const nome = String((campos || {}).nome || "").trim();
    if (!nome) return null;
    const igual = todos.find((x) => x && efSemAcento(x.nome) === efSemAcento(nome));
    if (igual) return igual;
    const novo = clienteRapidoDoLancamento(campos, unidadeId, typeof uid === "function" ? uid() : String(Date.now()));
    if (!novo) return null;
    save({ ...data, clientes: todos.concat([novo]) }).catch(console.error);
    return novo;
  }

  // Padronizar fornecedores: liga cada grupo ao cadastro (ou cadastra, ou
  // "Outros"), mostra o que muda e grava numa vez só — lançamentos e
  // fornecedores novos juntos. O fornecedor não mexe no dinheiro: mês
  // fechado não trava.
  async function aplicarPadronizacaoDeFornecedores(escolhas) {
    const cadastro = (data || {}).fornecedores || [];
    const novos = [];
    const mapa = new Map();
    const resumo = [];
    for (const { grupo: g, decisao: d } of escolhas || []) {
      let alvo = null;
      if (d.acao === "alvo" && g.alvo) alvo = { fornecedorId: g.alvo.fornecedorId || "", fornecedor: g.alvo.fornecedor };
      else if (d.acao === "outros") alvo = { fornecedorId: "", fornecedor: EF_FORNECEDOR_OUTROS };
      else if (d.acao === "ligar") { const f = cadastro.find((x) => x && x.id === d.fornecedorId); if (f) alvo = { fornecedorId: f.id, fornecedor: f.nome }; }
      else if (d.acao === "cadastrar") {
        const nome = String(d.nome != null ? d.nome : g.nome).trim();
        if (!nome) continue;
        let f = fornecedorDoCadastroPeloNome(nome, cadastro.concat(novos));
        if (!f && typeof criarPrestadorRapido === "function") { f = criarPrestadorRapido({ nome, categoria: "Loja / Comércio" }, typeof uid === "function" ? uid() : "f" + Date.now() + novos.length); if (f) novos.push(f); }
        if (f) alvo = { fornecedorId: f.id, fornecedor: f.nome };
      }
      if (!alvo) continue;
      for (const id of g.ids) mapa.set(id, alvo);
      resumo.push(`${g.variantes.map((v) => v.texto).join(" / ")} → ${alvo.fornecedor} (${g.n})`);
    }
    if (!mapa.size) return;
    const ok = await dialogo.confirmar({
      titulo: `Padronizar ${mapa.size} ${mapa.size === 1 ? "lançamento" : "lançamentos"}?`,
      mensagem: resumo.slice(0, 12).join(" · ") + (resumo.length > 12 ? ` · e mais ${resumo.length - 12}` : "")
        + (novos.length ? `. Entram no cadastro: ${novos.map((f) => f.nome).join(", ")}.` : ".") + " Só o fornecedor muda — valor, conta e mês ficam como estão.",
      confirmar: "Padronizar",
    });
    if (!ok) return;
    gravar(lancs.map((l) => (l && mapa.has(l.id) ? { ...l, ...mapa.get(l.id) } : l)), novos.length ? { fornecedores: cadastro.concat(novos) } : undefined);
    setAviso(`${mapa.size} lançamentos padronizados${novos.length ? `; ${novos.length} fornecedor(es) novo(s) no cadastro` : ""}.`);
  }

  // O depósito do investidor: numa gravação só, o investidor ganha o
  // depósito (rende do dia dele), o módulo a entrada "Mútuo de investidor" e
  // o escritório o lançamento em Aportes de investidores (a devolver),
  // ligado à linha do banco.
  function lancarAporteDoInvestidor(l, marca) {
    const x = (l && l.aporteDeInvestidor) || {};
    const clientes = (data || {}).clientes || [];
    const cli = clientes.find((c) => c && c.id === x.clienteId);
    const inv = cli && (cli.investidores || []).find((i) => i && i.id === x.investidorId);
    if (!cli || !inv) { dialogo.alertar({ titulo: "Investidor não encontrado", mensagem: "Escolha o empreendimento e o investidor de novo.", tipo: "aviso" }); return false; }
    const obras = (data || {}).obras || [];
    const obraAlvo = obras.find((o) => o && o.id === inv.obraId) || obras.find((o) => o && o.clienteId === cli.id) || null;
    if (!obraAlvo) { dialogo.alertar({ titulo: "Sem módulo", mensagem: "Não achei o módulo do investidor.", tipo: "aviso" }); return false; }
    const valor = efCentavos(Math.abs(efValorDoCampo(l.valor)));
    const dia = String(l.lancadoEm || "").slice(0, 10);
    if (!(valor > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(dia)) return false;
    const aporteId = typeof uid === "function" ? uid() : "ap" + Date.now();
    const contaBancariaId = (marca && marca.contaBancariaId) || l.contaBancariaId || "";
    const entrada = { id: `mutuo_${inv.id}_${aporteId}`, contaId: "mutuo_investidor", valor, data: dia,
      descricao: `Aporte — ${inv.nome || "investidor"}`, investidorId: inv.id, aporteId, ...(contaBancariaId ? { contaBancariaId } : {}) };
    const r = lancamentosDaObraParaEscritorio({ ...obraAlvo, entradas: [...(obraAlvo.entradas || []), entrada] }, cli,
      { contasPagar: [], entradas: [entrada], fechamentos, lancamentos: lancs });
    if (r.bloqueados && r.bloqueados.length) { dialogo.alertar({ titulo: "Mês fechado", mensagem: r.bloqueados[0].motivo || "O mês está fechado.", tipo: "aviso" }); return false; }
    if (!r.lancamentos.length) { dialogo.alertar({ titulo: "Não deu para lançar", mensagem: ((r.ignorados || [])[0] || {}).motivo || "O aporte não atravessou para o escritório.", tipo: "aviso" }); return false; }
    const agora = new Date().toISOString();
    const quem = typeof nomeDeQuem === "function" ? nomeDeQuem(perm && perm.usuario) : "";
    const m = marca || (l.extratoId ? { extratoId: l.extratoId, historicoBanco: l.historicoBanco || "", conferido: true, conferidoEm: agora, conferidoPor: "extrato" } : {});
    const daPonte = r.lancamentos.map((y) => ({ ...y, ...m, fornecedor: "", fornecedorId: "", ...(contaBancariaId ? { contaBancariaId } : {}) }));
    const aporte = { id: aporteId, data: dia, valor, entradaId: entrada.id, extratoId: m.extratoId || "", registradoEm: agora, por: quem };
    const novoInv = { ...inv, aportes: [...(inv.aportes || []), aporte],
      dataCredito: inv.dataCredito && inv.dataCredito < dia ? inv.dataCredito : dia, creditoLancadoEm: inv.creditoLancadoEm || agora, atualizadoEm: agora, atualizadoPor: quem };
    save({ ...data,
      obras: obras.map((o) => (o && o.id === obraAlvo.id ? { ...o, entradas: [...(o.entradas || []), entrada] } : o)),
      clientes: clientes.map((c) => (c && c.id === cli.id ? { ...c, investidores: (c.investidores || []).map((i) => (i && i.id === inv.id ? novoInv : i)) } : c)),
      lancamentos: [...outrosLancamentos, ...lancs, ...daPonte] }).catch(console.error);
    const dep = efCentavos(efAportesDoInvestidor(novoInv).reduce((t, a) => t + Number(a.valor), 0));
    setAviso(`Aporte de ${inv.nome}: ${efDinheiro(valor)} — depositado ${efDinheiro(dep)}${Number(inv.valor) > 0 ? ` de ${efDinheiro(Number(inv.valor))}` : ""}.`);
    setForm(null);
    return true;
  }
  // Fechamento: reservar os juros dos investidores rendidos no mês.
  async function reservarJurosDosInvestidores(mes, itens) {
    if (!(itens || []).length) return;
    const trava = bloqueioPorMesFechado(mes, fechamentos);
    if (trava) { dialogo.alertar({ titulo: "Mês fechado", mensagem: trava, tipo: "aviso" }); return; }
    const total = efCentavos(itens.reduce((t, x) => t + x.valor, 0));
    const ok = await dialogo.confirmar({
      titulo: `Reservar os juros dos investidores de ${efMesPorExtenso(mes)}?`,
      mensagem: itens.map((x) => `${x.investidor}: ${efDinheiro(x.valor)}`).join(" · ")
        + `. Entram ${efDinheiro(total)} em Juros de mútuo (despesa do escritório) e o mesmo valor em Juros reservados para investidores, fora do banco — a provisão da devolução passa a ser o aporte com os juros.`,
      confirmar: "Reservar",
    });
    if (!ok) return;
    const agora = new Date().toISOString();
    gravar([...lancs, ...itens.flatMap((x) => lancamentosDosJurosDoInvestidor(x, mes)).map((y) => ({ ...y, conferidoEm: agora, criadoEm: agora }))]);
    setAviso(`Juros dos investidores de ${efMesPorExtenso(mes)} reservados: ${efDinheiro(total)}.`);
  }

  function criarPrestadorDoLancamento(campos) {
    const todos = (data || {}).fornecedores || [];
    const nome = String((campos || {}).nome || "").trim();
    if (!nome) return null;
    const chave = (s) => efSemAcento(s);
    const igual = todos.find((x) => x && chave(x.nome) === chave(nome));
    if (igual) return igual;
    const novo = typeof criarPrestadorRapido === "function"
      ? criarPrestadorRapido({ nome, telefone: String((campos || {}).telefone || "").trim(),
          categoria: String((campos || {}).categoria || "").trim() || "Loja / Comércio",
          ...((campos || {}).cnpjCpf ? { cnpjCpf: String(campos.cnpjCpf), tipo: String(campos.cnpjCpf).replace(/\D/g, "").length === 11 ? "PF" : "PJ" } : {}) },
          typeof uid === "function" ? uid() : String(Date.now()))
      : null;
    if (!novo) return null;
    save({ ...data, fornecedores: todos.concat([novo]) }).catch(console.error);
    return novo;
  }

  // Receita da gestão (e o estorno dela): a parcela do contrato na obra
  // anda junto. Devolve o lançamento com a origem nova e as obras, para
  // irem na MESMA gravada — duas seguidas partiriam do mesmo retrato de
  // `data`, e a segunda apagaria a primeira.
  function comGestaoNaObra(l, antes) {
    const todas = (data || {}).obras || [];
    const quem = typeof nomeDeQuem === "function" ? nomeDeQuem(perm && perm.usuario) : "";
    const { noContratoGestao, foraDaGestao, parcelaGestaoId, parcelaGestaoObra, ...limpo } = l || {};
    if (noContratoGestao === undefined) return { lancamento: limpo, obras: null };
    const tinha = antes && ehLigacaoDaGestao(antes.origem) ? antes : null;
    const entra = !!(noContratoGestao && ehReceitaDaGestao(limpo) && limpo.obraId);
    let obras = todas;
    const naObra = (obraId, fn) => {
      const ob = obras.find((o) => o && o.id === obraId);
      if (!ob) return { erro: "A obra do contrato de gestão não foi encontrada." };
      const r = fn(ob);
      if (!r.erro) obras = obras.map((o) => (o && o.id === obraId ? r.obra : o));
      return r;
    };
    let base = tinha;
    let origem = limpo.origem;
    if (tinha && (!entra || tinha.origem.obraId !== limpo.obraId)) {
      const r = naObra(tinha.origem.obraId, (ob) => desfazerGestaoNaObra(ob, tinha, quem));
      if (r.erro && obras.some((o) => o && o.id === tinha.origem.obraId)) return { erro: r.erro };
      base = null; origem = undefined;
    }
    if (entra) {
      const r = naObra(limpo.obraId, (ob) => gestaoNaObra(ob, limpo, base, quem));
      if (r.erro) return { erro: r.erro };
      origem = r.origem || undefined;
    }
    const lancamento = { ...limpo };
    if (origem) lancamento.origem = origem; else delete lancamento.origem;
    return { lancamento, obras: obras === todas ? null : obras };
  }
  function avisarGestao(erro) {
    dialogo.alertar({ titulo: "Parcela da gestão", mensagem: erro, tipo: "aviso" });
  }

  // Receita financeira do mês (rendimento da aplicação): um lançamento por
  // mês, ajustado se já existir. Pergunta antes, com o valor e o mês.
  async function lancarRendimento(mes, valor) {
    if (!valor) return;
    const existente = rendimentoLancadoNoMes(lancs, mes);
    const ok = await dialogo.confirmar({
      titulo: valor > 0 ? `Lançar a receita financeira de ${efMesPorExtenso(mes)}?` : `Lançar o ajuste da aplicação de ${efMesPorExtenso(mes)}?`,
      mensagem: existente
        ? `O rendimento já lançado no mês (${efDinheiro(existente.valor)}) passa a ${efDinheiro(efCentavos(Number(existente.valor) + valor))}.`
        : valor < 0
        ? `A aplicação terminou o mês ${efDinheiro(-valor)} abaixo do esperado (saldo anterior + aplicado − resgatado). Em geral é o IR e o IOF retidos no resgate, maiores que o rendimento do mês. `
          + `Entra ${efDinheiro(valor)} em Receita Financeira (Escritório), no último dia do mês, fora da conta corrente. Com ele, o calculado chega em banco + aplicação.`
        : `Entra ${efDinheiro(valor)} em Receita Financeira (Escritório), no último dia do mês, fora da conta corrente — o rendimento nasce dentro da aplicação. Com ele, o calculado chega em banco + aplicação.`,
      confirmar: "Lançar",
    });
    if (!ok) return;
    salvarLancamento(lancamentoDoRendimento(mes, valor, existente));
  }

  // IR e IOF retidos no resgate total da aplicação: Taxas e impostos.
  async function lancarIrDaAplicacao(mes, valor) {
    if (!(valor > 0)) return;
    const existente = irDaAplicacaoNoMes(lancs, mes);
    const ok = await dialogo.confirmar({
      titulo: `Lançar o IR e o IOF do resgate de ${efMesPorExtenso(mes)}?`,
      mensagem: existente
        ? `O IR e IOF já lançados no mês (${efDinheiro(existente.valor)}) passam a ${efDinheiro(efCentavos(Number(existente.valor) + valor))}.`
        : `Entra ${efDinheiro(valor)} em Taxas e impostos (Escritório), no último dia do mês, fora da conta corrente — o imposto foi retido dentro da aplicação, no resgate. Com ele, o calculado chega em banco + aplicação.`,
      confirmar: "Lançar",
    });
    if (!ok) return;
    salvarLancamento(lancamentoDoIrDaAplicacao(mes, valor, existente));
  }

  // Fornecedor do lançamento: o id e o nome do cadastro. Fora do cadastro,
  // não grava (só quando o fornecedor é novo ou mudou — o antigo, editado
  // em outra coisa, segue; a Base de dados tem o "Padronizar fornecedores").
  function fornecedorParaGravar(l, antes) {
    if (!l || !l.contaId) return { l };
    const mexeu = !antes || String(antes.fornecedor || "") !== String(l.fornecedor || "") || String(antes.fornecedorId || "") !== String(l.fornecedorId || "");
    if (!mexeu) return { l };
    const p = fornecedorPadronizado(l, (data || {}).fornecedores || [], { nomeEscritorio: (((data || {}).escritorio || {}).nome || "").trim() });
    if (!p) return { l };
    if (p.fora) return { erro: `O fornecedor “${p.fora}” não está no cadastro. Escolha um fornecedor do cadastro, cadastre-o ou use “Outros”.` };
    return { l: { ...l, ...p } };
  }
  const padronizarForn = (x) => comFornecedorDoCadastro(x, (data || {}).fornecedores || [], { nomeEscritorio: (((data || {}).escritorio || {}).nome || "").trim() });

  function salvarLancamento(l) {
    {
      const fp = fornecedorParaGravar(l, l && l.id ? lancs.find((x) => x && x.id === l.id) : null);
      if (fp.erro) { dialogo.alertar({ titulo: "Fornecedor fora do cadastro", mensagem: fp.erro, tipo: "aviso" }); return; }
      l = fp.l;
    }
    // Editar não tira nem põe dinheiro em mês fechado: o mês de ANTES também
    // conta (mudar a competência de agosto, fechado, para setembro mudava o
    // saldo conferido de agosto).
    const antesDaEdicao = l && l.id ? lancs.find((x) => x && x.id === l.id) : null;
    // o débito da fatura em Cartão de crédito, com as compras já no VICKE
    if (!antesDaEdicao || antesDaEdicao.contaId !== (l || {}).contaId) {
      const emDobro = faturaPagaPeloLancamento(l, cartoesAtivos, (data || {}).obras || [], lancs, { clientes: (data || {}).clientes || [] });
      if (emDobro) { dialogo.alertar({ titulo: "Isso é o pagamento da fatura", tipo: "aviso", mensagem: avisoDaFaturaEmDobro(emDobro) }); return; }
      const unica = cartaoComoDespesaUnica(l);
      if (unica) { dialogo.alertar({ titulo: "Cartão de crédito entra compra a compra", tipo: "aviso", mensagem: unica }); return; }
    }
    if (antesDaEdicao && lancamentoMexeuNoDinheiro(antesDaEdicao, l)) {
      const travaAntes = bloqueioPorMesFechado(antesDaEdicao.competencia, fechamentos);
      if (travaAntes) {
        dialogo.alertar({ titulo: "Mês fechado", tipo: "aviso",
          mensagem: String(travaAntes).replace(/:[^:]*$/, ".") + " Para mudar valor, data, mês ou conta deste lançamento, reabra o mês no Fechamento antes. A descrição e o papel podem mudar." });
        return;
      }
      if (lancamentoVeioDaObra(antesDaEdicao)) {
        const ob = (((data || {}).obras || []).find((o) => o && o.id === antesDaEdicao.origem.obraId)) || null;
        dialogo.alertar({ titulo: "Este lançamento vem da obra", tipo: "aviso",
          mensagem: `Ele é a baixa de uma conta ${ob ? "da obra " + (ob.nome || "") : "de uma obra"}. Valor, data, mês e conta mudam lá, no Contas a pagar — `
            + "a linha do extrato acompanha. Por aqui dá para mudar a descrição e o papel." });
        return;
      }
    }
    if (l && l.aporteDeInvestidor) { lancarAporteDoInvestidor(l, null); return; }
    if (l && l.naObra) { lancarCustoNaObra(l); return; }
    if (l && !l.id && l.parceladoNaConta) { if (lancarParceladoNaConta(l, null)) setForm(null); return; }
    if (l && l.gestaoAvulsaNaObra) {
      const antes = l.id ? lancs.find((x) => x && x.id === l.id) : null;
      const marca = antes && antes.extratoId ? { extratoId: antes.extratoId, historicoBanco: antes.historicoBanco || "",
        conferido: !!antes.conferido, conferidoEm: antes.conferidoEm || "" } : null;
      if (lancarGestaoAvulsaNaObra({ ...l, numeroDoc: l.numeroDoc || (antes && antes.numeroDoc) || "", criadoEm: (antes && antes.criadoEm) || "" }, marca)) return;
    }
    // Lançamento novo que vem com pares fora do banco (o pagamento do
    // engenheiro que passa da reserva): grava os dois juntos, ligados.
    if (l && !l.id && Array.isArray(l.recebimentoExtras)) {
      const { recebimentoExtras, sinalDoBanco: _s, ...semExtras } = l;
      const agora = new Date().toISOString();
      const base = typeof uid === "function" ? uid() : String(Date.now());
      const numeroDoc = l.numeroDoc || proximaReferencia((data || {}).obras || [], lancs);
      gravar([...lancs, { ...semExtras, id: base, numeroDoc, criadoEm: agora, fornecedor: efNomeDoFornecedor(l), tipo: "escritorio" },
        ...recebimentoExtras.map((x, i) => extraDoRecebimento(x, base, i, numeroDoc, agora))]);
      setForm(null);
      return;
    }
    // A compra no cartão que já está numa fatura fechada só muda a
    // descrição por aqui; o dinheiro dela está conferido com o banco.
    const antes = l.id ? lancs.find((x) => x && x.id === l.id) : null;
    if (antes && compraNoCartaoDoEscritorio(antes) && fechadasDaCompra(antes, lancs).length
      && compraMexeuNoDinheiro(antes, l)) {
      dialogo.alertar({ titulo: "Está numa fatura fechada", tipo: "aviso",
        mensagem: `Esta compra tem parcela na fatura de ${fechadasDaCompra(antes, lancs).map(mesAnoPorExtenso).join(", ")}, `
          + "que já está fechada. Reabra a fatura em Cartões (⋯ ao lado do mês) para mudar valor, data, parcelas ou cartão." });
      return;
    }
    const id = l.id || (typeof uid === "function" ? uid() : String(Date.now()));
    const semEle = lancs.filter((x) => x.id !== id);
    // Toda transação sai daqui com referência. Quem já tem a sua não é
    // renumerado — número de papel entregue não muda.
    const numeroDoc = l.numeroDoc
      || proximaReferencia((data || {}).obras || [], lancs);
    // Quando entrou no sistema — é a "Data do lançamento" da base. Editar não
    // muda: o lançamento continua tendo entrado no dia em que entrou.
    const criadoEm = (antes && antes.criadoEm) || l.criadoEm || new Date().toISOString();
    const g = comGestaoNaObra({ ...l, id }, antes);
    if (g.erro) { avisarGestao(g.erro); return; }
    gravar([...semEle, { ...semAprender(g.lancamento), id, numeroDoc, criadoEm, fornecedor: efNomeDoFornecedor(l), tipo: "escritorio" }],
      { ...catalogoQueAprendeu(l), ...(g.obras ? { obras: g.obras } : {}) });
    setForm(null);
  }

  // O comprovante aberto no visor. Guardado aqui em cima porque a lista e o
  // formulário são duas telas do mesmo painel.
  const [vendoComprovante, setVendoComprovante] = useState(null);
  // A fatura do cartão é uma linha só no extrato, mas guarda as compras por
  // dentro: clicar nela abre a composição, cada compra com a sua nota.
  const [faturaAberta, setFaturaAberta] = useState(null);

  async function excluirLancamento(l) {
    // Mês conferido com o banco não perde linha: o saldo dele está fechado.
    const trava = bloqueioPorMesFechado(l.competencia, fechamentos);
    if (trava) { dialogo.alertar({ titulo: "Mês fechado", mensagem: trava + " Reabra o mês no Fechamento antes.", tipo: "aviso" }); return; }
    // Compra no cartão já dentro de fatura fechada: sai só reabrindo a fatura.
    const fechadasDela = compraNoCartaoDoEscritorio(l) ? fechadasDaCompra(l, lancs) : [];
    if (fechadasDela.length) {
      dialogo.alertar({ titulo: "Está numa fatura fechada", tipo: "aviso",
        mensagem: `Esta compra tem parcela na fatura de ${fechadasDela.map(mesAnoPorExtenso).join(", ")}, que já está fechada. `
          + "Reabra a fatura em Cartões (⋯ ao lado do mês) antes de excluir." });
      return;
    }
    // Receita da gestão ligada a uma parcela: a parcela do contrato não sai
    // da obra — a receita que a baixou a reabre, e o estorno excluído a
    // devolve paga.
    if (ehLigacaoDaGestao(l.origem)) {
      const quem = typeof nomeDeQuem === "function" ? nomeDeQuem(perm && perm.usuario) : "";
      const obG = (((data || {}).obras || []).find((o) => o && o.id === l.origem.obraId)) || null;
      const pG = obG ? parcelaDoLancamento(obG, l) : null;
      const d = obG ? desfazerGestaoNaObra(obG, l, quem) : { obra: null };
      if (d.erro) { avisarGestao(d.erro); return; }
      const mudou = !!(obG && d.obra && d.obra !== obG);
      const txtParcela = pG ? `parcela ${pG.parcela || ""}${pG.totalParcelas ? "/" + pG.totalParcelas : ""}`.replace(" /", "/") : "";
      const doSaldo = l.origem.tipo === "gestao";
      const ok = await dialogo.confirmar({
        titulo: "Excluir este lançamento?",
        mensagem: `${contaEscritorio(l.contaId)?.nome || "Lançamento"} · ${Number(l.valor) < 0 ? "estorno " + efDinheiro(Math.abs(Number(l.valor))) : efDinheiro(l.valor)} · ${mesAnoPorExtenso(l.competencia)}`
          + (!pG ? `. Atenção: ele é da gestão de ${(obG && obG.nome) || "uma obra"}, mas a parcela dele não foi encontrada no contrato — nada muda na obra; confira lá depois.` : "")
          + (mudou && doSaldo ? `. Sai do saldo de ${efMesCurto(l.competencia || l.lancadoEm)} do contrato de gestão de ${obG.nome || "obra"} — a ${txtParcela} e as seguintes são recalculadas.` : "")
          + (mudou && l.origem.tipo === "estorno" ? `. A ${txtParcela} do contrato de gestão de ${obG.nome || "obra"} volta a ficar paga — o estorno é desfeito.` : "")
          + (mudou && l.origem.tipo === "conta" ? `. A ${txtParcela} do contrato de gestão de ${obG.nome || "obra"} volta a ficar em aberto.` : ""),
        confirmar: "Excluir", destrutivo: true,
      });
      if (!ok) return;
      const novosG = lancs.filter((x) => x.id !== l.id);
      if (mudou) {
        save({ ...data, obras: ((data || {}).obras || []).map((o) => (o && o.id === obG.id ? d.obra : o)),
          lancamentos: [...outrosLancamentos, ...novosG] }).catch(console.error);
        return;
      }
      gravar(novosG);
      return;
    }
    const daFatura = ((l.origem || {}).tipo === "fatura");
    // Veio de uma obra: a conta de lá é a mesma transação, e sai junto.
    const origem = l.origem || {};
    let obra = origem.obraId ? (((data || {}).obras || []).find((o) => o && o.id === origem.obraId) || null) : null;
    let contasJuntas = obra ? contasLigadasAoLancamento(obra, l) : [];
    const entradaJunta = obra && origem.tipo === "entrada" ? (obra.entradas || []).find((e) => e && e.id === origem.refId) : null;
    // Regra das duas pontas: lançamento da base antiga, sem ligação, cuja
    // conta existe na obra (mesmo papel ou mesmo valor no mesmo dia) sai junto
    // com ela — senão a obra ficaria com um custo que o escritório não tem.
    if (!contasJuntas.length && !entradaJunta && (l.unidadeId === "gestao_obras" || l.unidadeId === "empreendimento")) {
      const achadas = contasDaObraSemLigacao(l, obrasDoDonoDoLancamento(l, (data || {}).obras || []), lancs);
      if (achadas.length === 1) { obra = achadas[0].ob; contasJuntas = [achadas[0].k]; }
    }
    const refs = [...new Set(contasJuntas.map((c) => c.numeroDoc).filter(Boolean))];
    // Pares lançados juntos (recebimento do projeto, pagamento da engenharia):
    // são a mesma transação — saem todos, nunca só um lado.
    const idPrincipal = l.parDe || l.id;
    const paresJuntos = lancs.filter((x) => x && x.id !== l.id && (x.id === idPrincipal || x.parDe === idPrincipal));
    const ok = await dialogo.confirmar({
      titulo: daFatura ? "Excluir a linha da fatura?" : "Excluir este lançamento?",
      mensagem: `${contaEscritorio(l.contaId)?.nome || "Lançamento"} · ${efDinheiro(l.valor)} · ${mesAnoPorExtenso(l.competencia)}`
        + (daFatura ? `. A fatura de ${mesAnoPorExtenso(l.origem.competencia)} volta a ficar ABERTA em Cartões — as compras dela continuam lá, `
          + "e dá para editar e fechar de novo." : "")
        + (compraNoCartaoDoEscritorio(l) ? ". A compra sai também das faturas abertas do cartão." : "")
        + (contasJuntas.length ? `. Sai também da obra ${obra.nome || ""}: ${contasJuntas.length === 1 ? "1 conta" : contasJuntas.length + " contas"}`
          + (refs.length ? ` (ref ${refs.join(", ")})` : "") + " — é a mesma transação." : "")
        + (entradaJunta ? `. Sai também a entrada da obra ${obra.nome || ""} — é a mesma transação.` : "")
        + (paresJuntos.length ? `. Saem junto ${paresJuntos.length === 1 ? "1 lançamento ligado" : paresJuntos.length + " lançamentos ligados"} (${paresJuntos.map((x) => (contaEscritorio(x.contaId) || {}).nome || "lançamento").join(", ")}) — é a mesma transação.` : "")
        + (origem.obraId && !contasJuntas.length && !entradaJunta
          ? `. Atenção: ele aponta para ${obra ? "a obra " + (obra.nome || "") : "uma obra"}, mas a conta de lá não foi encontrada — nada muda na obra; confira lá depois.` : ""),
      confirmar: "Excluir", destrutivo: true,
    });
    if (!ok) return;
    const saem = new Set([l.id, ...paresJuntos.map((x) => x.id)]);
    const novos = lancs.filter((x) => !saem.has(x.id));
    if (obra && (contasJuntas.length || entradaJunta)) {
      const fora = new Set(contasJuntas.map((c) => c.id));
      const obras = ((data || {}).obras || []).map((o) => (o && o.id === obra.id ? {
        ...o,
        contasPagar: (o.contasPagar || []).filter((c) => !(c && fora.has(c.id))),
        entradas: entradaJunta ? (o.entradas || []).filter((e) => !(e && e.id === entradaJunta.id)) : o.entradas,
      } : o));
      save({ ...data, obras, lancamentos: [...outrosLancamentos, ...novos] }).catch(console.error);
      return;
    }
    gravar(novos);
  }

  // Arquivo solto: lê a planilha (ou CSV), joga as linhas na caixa e já
  // confere. O usuário vê o mesmo resumo de sempre antes de gravar.
  async function receberArquivo(arquivo) {
    if (!arquivo) return;
    setArrastando(false);
    setOcupado(`Lendo ${arquivo.name}…`);
    setAviso(""); setLido(null); setOrigem("");
    try {
      const { texto: lidoTexto, aba } = await efTextoDoArquivo(arquivo);
      if (!String(lidoTexto || "").trim()) throw new Error("O arquivo está vazio.");
      setTexto(lidoTexto);
      setLido(interpretarColagemEscritorio(lidoTexto));
      setOrigem(aba ? `${arquivo.name} · aba “${aba}”` : arquivo.name);
      setOcupado("");
    } catch (e) {
      setOcupado("");
      setAviso("Não consegui ler o arquivo: " + ((e && e.message) || "formato não reconhecido"));
    }
  }

  // ── Extrato do banco na tela de fechamento ────────────────────
  // O arquivo vem como o banco manda: o mapa de colunas é reconhecido pelo
  // conteúdo, guardado por assinatura e reutilizado na próxima vez.
  const [tabelaExtrato, setTabelaExtrato] = useState(null);
  const [mapaExtrato, setMapaExtrato] = useState(null);
  const [arrastandoExtrato, setArrastandoExtrato] = useState(false);
  const [origemExtrato, setOrigemExtrato] = useState("");
  const entradaExtrato = useRef(null);
  const layouts = layoutsDoEscritorio(data);

  async function receberExtrato(arquivo) {
    if (!arquivo) return;
    setArrastandoExtrato(false);
    setOcupado(`Lendo ${arquivo.name}…`); setAviso("");
    try {
      const { linhas, aba } = await efTabelaDoArquivo(arquivo);
      if (!linhas || !linhas.length) throw new Error("O arquivo está vazio.");
      let mapa = detectarColunasTabela(linhas);
      const guardado = layoutSalvo(layouts, mapa.assinatura);
      if (guardado) mapa = { ...mapa, colunas: { ...guardado.colunas }, lembrado: true };
      // De qual conta é o arquivo: primeiro pelo conteúdo (linhas iguais às
      // já guardadas de uma conta); senão, pelo formato lembrado COM a conta.
      // Formato lembrado sem conta (de antes de haver outras) não decide.
      if (variasContas) {
        let alvo = null;
        if (mapa.completo) alvo = contaDoArquivoPeloConteudo(cfgFin, contasBanco, comIdsDosMovimentos(movimentosDaTabela(linhas, mapa)));
        if (!alvo && guardado && guardado.contaBancariaId && aba !== "OFX" && aba !== "CNAB") alvo = guardado.contaBancariaId;
        const daConta = alvo ? contasBanco.find((c) => c.id === alvo) : null;
        if (daConta && daConta.id !== contaAtual.id) {
          setContaFecho(daConta.id);
          setAviso(`Este extrato é da conta ${daConta.nome} — abri a conferência dela.`);
        }
      }
      setTabelaExtrato(linhas); setMapaExtrato(mapa);
      setOrigemExtrato(aba ? `${arquivo.name} · aba “${aba}”` : arquivo.name);
      setOcupado("");
      if (!mapa.completo) setAviso("Não reconheci a coluna de data ou de valor — escolha nos campos acima.");
    } catch (e) {
      setOcupado("");
      setAviso("Não consegui ler o extrato: " + ((e && e.message) || "formato não reconhecido"));
    }
  }

  function corrigirColuna(campo, coluna) {
    setMapaExtrato((m) => {
      if (!m) return m;
      const colunas = { ...m.colunas };
      if (coluna == null) delete colunas[campo]; else colunas[campo] = coluna;
      if (campo === "valor" && coluna != null) { delete colunas.debito; delete colunas.credito; }
      if ((campo === "debito" || campo === "credito") && coluna != null) delete colunas.valor;
      return { ...m, colunas, lembrado: false, confianca: { ...m.confianca, [campo]: 1 } };
    });
  }

  // O extrato lido fica guardado no mês: trocar de tela, fechar o navegador
  // ou voltar outro dia não apaga a fila. O arquivo arrastado de novo
  // substitui as linhas; o "não é lançamento" de cada linha fica.
  const extratosGuardados = extratosDaContaBancaria(cfgFin, contaAtual.id);
  const doArquivoTodos = (tabelaExtrato && mapaExtrato && mapaExtrato.completo)
    ? comIdsDaContaBancaria(comIdsDosMovimentos(movimentosDaTabela(tabelaExtrato, mapaExtrato)), contaAtual.id) : null;
  // Do arquivo, só as linhas do mês em conferência: o extrato de setembro
  // não entra no fechamento de outubro.
  const doArquivo = doArquivoTodos ? doArquivoTodos.filter((m) => mesDoMovimento(m) === String(mesEmConferencia)) : null;
  const guardadosDoMes = movimentosGuardadosDoMes(extratosGuardados, mesEmConferencia);
  const guardadoDoMes = extratosGuardados[mesEmConferencia]
    || (guardadosDoMes.length ? Object.values(extratosGuardados).find((v) => v && (v.movimentos || []).some((m) => mesDoMovimento(m) === String(mesEmConferencia))) : null)
    || null;
  // O arquivo só vale para este mês se trouxer movimento dele: o extrato de
  // outubro tem o "SALDO ANTERIOR" de 30/09, e isso não é o setembro.
  const arquivoServe = !!(doArquivo && doArquivo.some((m) => efEhMovimento(m.historico)));
  // O arquivo que cobre só parte do mês (os "últimos 30 dias") se junta ao
  // que já estava guardado: a fila mostra o mês inteiro, não só os dias do
  // arquivo. Mês fechado fica com o guardado — o arquivo não o muda.
  const mesFechadoNoArquivo = mesEstaFechado(mesEmConferencia, fechamentos);
  const doArquivoNoMes = !arquivoServe ? null
    : (mesFechadoNoArquivo ? (guardadosDoMes.length ? guardadosDoMes : doArquivo)
      : movimentosGuardadosDoMes(extratosComArquivo(extratosGuardados, doArquivoTodos, origemExtrato, "", { fechamentos, contaId: contaAtual.id }).extratos, mesEmConferencia));
  const movimentosExtrato = arquivoServe ? doArquivoNoMes : (guardadosDoMes.length ? guardadosDoMes : null);
  const ignoradosDoMes = ignoradosGuardados(extratosGuardados);
  const conciliacaoDaConta = !modoTodas && movimentosExtrato
    ? conciliarExtrato(movimentosExtrato, lancsDaConta.filter((l) => String(l.competencia) === String(mesEmConferencia)),
        { ignorados: ignoradosDoMes, fornecedores: (data && data.fornecedores) || [], historico: lancs })
    : null;
  // "Tudo": cada conta com o extrato dela e cada cartão com a fatura paga no
  // mês, numa conferência só (ver conferenciaUnificada).
  const unificada = useMemo(() => (modoTodas ? conferenciaUnificada({
    fin: cfgFin, contas: contasBanco, cartoes: cartoesAtivos, lancamentos: lancs,
    obras: (data || {}).obras || [], clientes: (data || {}).clientes || [], fornecedores: (data || {}).fornecedores || [],
    mes: mesEmConferencia,
  }) : null), [data, mesEmConferencia, modoTodas]);
  const conciliacao = modoTodas ? (unificada ? unificada.resultado : null) : conciliacaoDaConta;
  // A situação de cada meio no mês: o saldo do banco (o informado; senão o
  // da linha SALDO do extrato; na conta sem essa linha, o somado), o
  // calculado pelo VICKE e a diferença. Os cartões não têm saldo: têm a
  // fatura do mês.
  const meiosDoMes = !unificada ? null : (() => {
    const linhasMeios = unificada.meios.map((mi) => {
      if (mi.tipo !== "conta") return mi;
      const c = mi.conta;
      const ls = linhasDaContaBancaria(c);
      const linhaMes = ls.find((x) => x.mes === mesEmConferencia);
      const antes = ls.filter((x) => x.mes < mesEmConferencia).pop();
      const inicial = c.id === CONTA_BANCARIA_PRINCIPAL ? saldoAbertura : (Number(c.saldoInicial) || 0);
      const calculado = linhaMes ? linhaMes.saldoExtrato : (antes ? antes.saldoExtrato : inicial);
      const gravado = saldoBancoDaContaNoMes(fechamentos, mesEmConferencia, c.id);
      const lido = mi.saldoLido != null ? mi.saldoLido
        : (c.id === CONTA_BANCARIA_PRINCIPAL ? null : saldoPeloExtratoDaConta(extratosDaContaBancaria(cfgFin, c.id), mesEmConferencia, c.saldoInicial));
      const temMovimento = mi.linhas > 0 || mi.lancamentos > 0;
      const banco = gravado != null ? gravado : lido;
      // a principal tem a aplicação: o dinheiro aplicado está no calculado,
      // então a régua dela é banco + aplicação
      const aplicacao = c.id === CONTA_BANCARIA_PRINCIPAL ? saldoAplicacaoDoMes(fechamentos, mesEmConferencia) : null;
      return { ...mi, calculado, gravado, lido, banco, temMovimento, aplicacao,
        diferenca: banco == null ? null : efCentavos(banco + (aplicacao || 0) - calculado) };
    });
    const contas = linhasMeios.filter((x) => x.tipo === "conta");
    const faltaSaldo = contas.some((x) => x.temMovimento && x.banco == null);
    const totalBanco = faltaSaldo ? null : efCentavos(contas.reduce((t, x) => t + (x.banco != null ? x.banco : x.calculado), 0));
    const totalCalculado = efCentavos(contas.reduce((t, x) => t + x.calculado, 0));
    const principal = contas.find((x) => x.id === CONTA_BANCARIA_PRINCIPAL) || null;
    const totalAplicacao = principal && principal.aplicacao != null ? principal.aplicacao : null;
    return { lista: linhasMeios, totalBanco, totalCalculado, totalAplicacao, saldoPrincipal: principal ? principal.banco : null };
  })();
  // Banco que traz a linha SALDO (Sicoob) diz o saldo; o que não traz (Cora)
  // tem o saldo somado: saldo inicial da conta + os movimentos guardados.
  const extratosParaSaldo = arquivoServe && !mesFechadoNoArquivo
    ? extratosComArquivo(extratosGuardados, doArquivoTodos, origemExtrato, "", { fechamentos, contaId: contaAtual.id }).extratos : extratosGuardados;
  const saldoLidoDoExtrato = movimentosExtrato ? (saldoDoExtratoNoMes(movimentosExtrato, mesEmConferencia)
    ?? (ehPrincipal ? null : saldoPeloExtratoDaConta(extratosParaSaldo, mesEmConferencia, contaAtual.saldoInicial))) : null;

  function guardarExtratos(novos) {
    const esc = (data || {}).escritorio || {};
    return save({ ...data, escritorio: { ...esc, financeiro: financeiroComExtratos(cfgFin, contaAtual.id, novos) } });
  }
  // Arquivo novo e com as colunas certas: guarda cada linha no mês dela
  // (uma vez por conteúdo) e, se o arquivo não tem nada do mês aberto, vai
  // para o mês dele.
  const assinaturaDoArquivo = doArquivoTodos ? doArquivoTodos.map((m) => m.id).join("~") : "";
  const guardandoExtrato = useRef("");
  useEffect(() => {
    if (!doArquivoTodos || !doArquivoTodos.length) return;
    if (guardandoExtrato.current === assinaturaDoArquivo) return;
    guardandoExtrato.current = assinaturaDoArquivo;
    // Arquivo de outra conta: não guarda (apagaria as linhas desta conta
    // nesses dias) e devolve a tela ao extrato guardado.
    const deOutra = arquivoPareceDeOutraConta(extratosGuardados, doArquivoTodos);
    if (deOutra.outra) {
      setTabelaExtrato(null); setMapaExtrato(null); setOrigemExtrato("");
      setAviso(`Este extrato não tem nenhuma linha em comum com o da conta ${contaAtual.nome} nos mesmos dias `
        + `(${deOutra.guardados} linhas guardadas) — parece ser de outra conta, e não foi guardado. `
        + (variasContas ? "Abra a aba da conta certa e traga o arquivo de novo." : "Cadastre a conta em “＋ Conta bancária” e traga o arquivo na aba dela."));
      return;
    }
    const r = extratosComArquivo(extratosGuardados, doArquivoTodos, origemExtrato, new Date().toISOString(), { fechamentos, contaId: contaAtual.id });
    // o mês do arquivo pode ainda não ter lançamento: ele entra no seletor
    // assim que o extrato dele é guardado (logo abaixo)
    const mesesAbertos = r.meses.filter((m) => !mesEstaFechado(m, fechamentos)).sort();
    // mês fechado: o extrato guardado dele fica como estava — e a pessoa sabe
    const avisoFechado = r.fechados.length
      ? `${r.fechados.map((m) => efMesPorExtenso(m)).join(" e ")} já ${r.fechados.length > 1 ? "estão fechados" : "está fechado"}: as linhas do arquivo desse mês não foram guardadas (reabra o mês para trocar o extrato).`
      : "";
    if (r.meses.length && !r.meses.includes(String(mesEmConferencia)) && mesesAbertos.length) {
      setMesFecho(mesesAbertos[mesesAbertos.length - 1]);
      setAviso(`O extrato é de ${r.meses.map((m) => efMesPorExtenso(m)).join(" e ")} — abri ${efMesPorExtenso(mesesAbertos[mesesAbertos.length - 1])}.`
        + (avisoFechado ? " " + avisoFechado : ""));
    } else if (avisoFechado) setAviso(avisoFechado);
    // O mapa das colunas deste banco vai na MESMA gravada: duas seguidas
    // partiriam do mesmo retrato de `data` e a segunda apagaria a primeira.
    const novosLayouts = mapaExtrato && mapaExtrato.assinatura && !mapaExtrato.lembrado
      ? { ...layouts, [mapaExtrato.assinatura]: layoutParaLembrar() }
      : layouts;
    const esc = (data || {}).escritorio || {};
    Promise.resolve(save({ ...data, escritorio: { ...esc, financeiro: { ...financeiroComExtratos(cfgFin, contaAtual.id, r.extratos), layouts: novosLayouts } } }))
      .then(() => { if (novosLayouts !== layouts) setMapaExtrato((m) => (m ? { ...m, lembrado: true } : m)); })
      .catch(console.error);
  }, [assinaturaDoArquivo]);

  // Guardar o mapa para a próxima vez que este banco aparecer — e de qual
  // conta ele é: o próximo arquivo igual abre direto na conta certa. O OFX
  // tem o mesmo formato em todo banco, então não diz a conta.
  function layoutParaLembrar() {
    const visto = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    // OFX e CNAB têm o mesmo formato em todo banco: o formato não diz a conta
    const ofx = /\b(OFX|CNAB)\b/.test(String(origemExtrato || ""));
    return { colunas: mapaExtrato.colunas, visto, ...(variasContas && !ofx ? { contaBancariaId: contaAtual.id } : {}) };
  }
  function lembrarLayout() {
    if (!mapaExtrato || !mapaExtrato.assinatura || mapaExtrato.lembrado) return Promise.resolve();
    const esc = (data || {}).escritorio || {};
    const novos = { ...layouts, [mapaExtrato.assinatura]: layoutParaLembrar() };
    return save({ ...data, escritorio: { ...esc, financeiro: { ...cfgFin, layouts: novos } } });
  }

  async function marcarCasadosDoExtrato() {
    if (!conciliacao || !conciliacao.casados.length) return;
    const agora = new Date().toISOString();
    const novos = conciliacao.casados.filter((c) => !c.lancamento.conferido)
      .map((c) => ({ ...c.lancamento, conferido: true, conferidoEm: agora }));
    setOcupado(`Marcando ${novos.length} lançamentos…`);
    try {
      const lote = 400;
      for (let i = 0; i < novos.length; i += lote) await api.lancamentos.batch(novos.slice(i, i + lote));
      await lembrarLayout();
      setOcupado("");
      setAviso(`${novos.length} lançamentos conferidos pelo extrato.`);
      if (onReload) await onReload();
    } catch (e) {
      setOcupado("");
      setAviso("Não consegui marcar: " + ((e && e.message) || "falha no envio"));
    }
  }

  // Lançar a partir da linha do banco: abre o formulário já preenchido.
  function lancarDoExtrato(movimento) {
    lembrarLayout().catch(console.error);
    setForm({
      ...lancamentoDoExtrato(movimento),
      valor: String(Math.abs(Number(movimento.valor) || 0)).replace(".", ","),
      cliente: "", projeto: "", fornecedor: "", observacao: "",
    });
    setAba("base");
    if (aoIrPara) aoIrPara("base");
  }

  // A marca da conta bancária no que nasce da fila (a principal não leva).
  const marcaDaContaBancaria = () => (contaAtual.id !== CONTA_BANCARIA_PRINCIPAL ? { contaBancariaId: contaAtual.id } : {});

  // "Transferência entre contas": a linha vira as duas pontas ligadas.
  async function transferirDoExtrato(m, outra) {
    const r = lancamentosDaTransferencia(m, mesEmConferencia, contaDaLinha(m), outra, {
      contas: contasBanco, fechamentos, novoId: typeof uid === "function" ? uid : undefined });
    if (r.erro) { setAviso(r.erro); return; }
    await gravar([...lancs, ...r.lancamentos]);
    const nomeOutra = (contasBanco.find((c) => c.id === outra) || {}).nome || "a outra conta";
    setAviso(`Transferência lançada: ${efDinheiro(r.lancamentos[0].valor)} ${Number(m.valor) < 0 ? "para" : "de"} ${nomeOutra}. `
      + `A outra ponta casa sozinha quando o extrato de ${nomeOutra} for conferido.`);
  }

  // Transferência com o par achado na outra conta: um clique, as duas pontas.
  async function transferirComPar(m, par) {
    const r = lancamentosDaTransferenciaComPar(m, mesEmConferencia, contaDaLinha(m), par, {
      contas: contasBanco, fechamentos, novoId: typeof uid === "function" ? uid : undefined });
    if (r.erro) { setAviso(r.erro); return false; }
    const trocados = new Map((r.alterados || []).map((l) => [l.id, l]));
    await gravar([...lancs.map((l) => (l && trocados.has(l.id) ? trocados.get(l.id) : l)), ...r.lancamentos]);
    setAviso(`Transferência entre contas: ${efDinheiro(Math.abs(Number(m.valor) || 0))} ${Number(m.valor) < 0 ? "para" : "de"} ${par.conta.nome}`
      + (r.alterados && r.alterados.length ? ` — o lançamento que estava no ${par.conta.nome} virou a outra ponta.` : "."));
    return true;
  }
  async function transferirVariosComPar(itens) {
    let todos = lancs.slice(), n = 0;
    for (const { m, par } of itens || []) {
      const r = lancamentosDaTransferenciaComPar(m, mesEmConferencia, contaDaLinha(m), par, {
        contas: contasBanco, fechamentos, novoId: typeof uid === "function" ? uid : undefined });
      if (r.erro) continue;
      const trocados = new Map((r.alterados || []).map((l) => [l.id, l]));
      todos = [...todos.map((l) => (l && trocados.has(l.id) ? trocados.get(l.id) : l)), ...r.lancamentos];
      n++;
    }
    if (!n) return;
    await gravar(todos);
    setAviso(`${n} ${n === 1 ? "transferência lançada" : "transferências lançadas"} entre as contas.`);
  }

  // Cadastro das contas bancárias (a principal só troca de nome).
  async function salvarContaBancaria(c) {
    const esc = (data || {}).escritorio || {};
    if (c.id === CONTA_BANCARIA_PRINCIPAL) {
      await save({ ...data, escritorio: { ...esc, financeiro: { ...cfgFin, nomeContaPrincipal: String(c.nome || "").trim() } } });
      return;
    }
    const atuais = Array.isArray(cfgFin.contasBancarias) ? cfgFin.contasBancarias : [];
    const limpo = { id: c.id || (typeof uid === "function" ? uid() : String(Date.now())), nome: String(c.nome || "").trim(),
      saldoInicial: efCentavos(Number(c.saldoInicial) || 0), desde: String(c.desde || "").slice(0, 7), ativa: true };
    const lista = atuais.some((x) => x && x.id === limpo.id) ? atuais.map((x) => (x && x.id === limpo.id ? { ...x, ...limpo } : x)) : [...atuais, limpo];
    await save({ ...data, escritorio: { ...esc, financeiro: { ...cfgFin, contasBancarias: lista } } });
    setContaFecho(limpo.id);
  }
  function trocarContaDoFecho(id) {
    if (id === contaEfetiva) return;
    // o arquivo lido é da conta que estava aberta: não pode virar extrato da outra
    setTabelaExtrato(null); setMapaExtrato(null); setOrigemExtrato(""); setAviso("");
    setContaFecho(id);
  }

  // Por onde o dinheiro de cada lançamento passou — a coluna "Meio" da Base
  // de dados: a conta do banco, o cartão da compra, ou fora da conta.
  const meioDoLancamento = useMemo(() => {
    const nomes = {};
    for (const c of contasBanco) nomes[c.id] = c.nome;
    const cartoes = {};
    for (const c of cartoesDoEscritorio(data)) if (c && c.id) cartoes[c.id] = c.nome || "Cartão";
    return (l) => {
      if (!l) return "";
      if (compraNoCartaoDoEscritorio(l)) return "Cartão " + (cartoes[l.cartaoId] || "");
      if (["faturaLinha", "parcelaAPagar"].includes((l.origem || {}).tipo)) return "Cartão " + (cartoes[l.origem.cartaoId] || "");
      if (!efPassouPeloBanco(l)) return "Fora da conta";
      return nomes[contaBancariaDoLancamento(l)] || nomes[CONTA_BANCARIA_PRINCIPAL] || "";
    };
  }, [data]);

  // A Base de dados com cada compra do cartão na linha dela: a fatura fechada
  // se abre nas compras (cada uma na conta, obra e unidade dela, no mês da
  // fatura, Meio = o cartão), como no resultado. Assim a tabela dinâmica por
  // conta dá o mesmo número do extrato — antes a fatura inteira caía em
  // "Cartão de crédito". A compra do escritório no cartão entra pela fatura.
  // A fatura inteira (a linha que o banco debitou) e a compra do escritório
  // no cartão continuam na base — é com elas que se confere o banco e se
  // edita a compra —, marcadas "não afeta o saldo": quem afeta são as
  // compras da fatura.
  const lancamentosDaBase = useMemo(() => {
    const clientes = (data || {}).clientes || [];
    const todos = lancamentosDoEscritorio(data);
    const abertas = new Set();
    const partes = lancamentosParaResultado(todos).map((l) => {
      if ((l.origem || {}).tipo !== "faturaLinha") return l;
      abertas.add(l.origem.faturaId);
      if (l.cliente || !l.clienteId) return l;
      const cli = clientes.find((c) => c && c.id === l.clienteId);
      return cli ? { ...l, cliente: cli.nome || "" } : l;
    });
    // a fatura inteira continua (é a linha do banco); a compra no cartão
    // aparece pelas parcelas: as das faturas fechadas (acima, afetam o
    // saldo) e as que ainda vão cair (abaixo, a pagar)
    const naoAfetam = todos.filter((l) => l && abertas.has(l.id)).map((l) => ({ ...l, _afetaSaldo: false }));
    const aPagar = cartoesDoEscritorio(data).filter((c) => c && c.id)
      .flatMap((c) => parcelasAPagarDoCartao(c, (data || {}).obras || [], todos, { clientes }))
      .map((l) => {
        if (l.cliente || !l.clienteId) return l;
        const cli = clientes.find((c) => c && c.id === l.clienteId);
        return cli ? { ...l, cliente: cli.nome || "" } : l;
      });
    return partes.concat(naoAfetam, aPagar, linhasDaBaseDoAPagar(aPagarDoEscritorio(cfgFin)),
      aPagarDasObrasNaBase((data || {}).obras || [], clientes));
  }, [data]);
  // As faturas abertas dos cartões, para o A pagar: as parcelas que ainda
  // vão cair, por cartão e por fatura, no dia em que o banco debita.
  const faturasAPagar = useMemo(() => {
    const todos = lancamentosDoEscritorio(data);
    const r = [];
    for (const c of cartoesDoEscritorio(data).filter((x) => x && x.id && x.ativo !== false)) {
      const dv = String(Math.max(1, Math.min(28, Number(c.diaVencimento) || 10))).padStart(2, "0");
      const porComp = new Map();
      for (const l of parcelasAPagarDoCartao(c, (data || {}).obras || [], todos, { clientes: (data || {}).clientes || [] })) {
        const comp = l.origem.competencia;
        if (!porComp.has(comp)) porComp.set(comp, { cartaoId: c.id, cartaoNome: c.nome || "Cartão", competencia: comp,
          vencimento: `${l.competencia}-${dv}`, linhas: [], total: 0 });
        const f = porComp.get(comp);
        f.linhas.push(l); f.total = efCentavos(f.total + Number(l.valor || 0));
      }
      r.push(...porComp.values());
    }
    return r.sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  }, [data]);
  // a linha que é parte de outra (a compra dentro da fatura, a parcela a
  // pagar) edita a de origem: a fatura, ou a compra do escritório no cartão
  const faturaDaParte = (l) => {
    const o = (l && l.origem) || {};
    if (o.tipo === "faturaLinha") return lancs.find((x) => x && x.id === o.faturaId) || l;
    if (o.tipo === "parcelaAPagar") return (o.de === "escritorio" && lancs.find((x) => x && x.id === o.refId)) || null;
    if (o.tipo === "aPagarConta") return null;
    return l;
  };
  const irParaAPagar = () => { if (aoIrPara) aoIrPara("pagar"); else setAba("pagar"); };
  const avisarAPagarDaObra = () => dialogo.alertar({ titulo: "Compra a prazo da obra", tipo: "aviso",
    mensagem: "Esta parcela é de uma compra a prazo lançada na obra: valor, vencimento e baixa ficam no Contas a pagar da obra. Paga, ela vira o lançamento aqui." });
  const avisarCompraDaObra = () => dialogo.alertar({ titulo: "Compra de obra no cartão", tipo: "aviso",
    mensagem: "Esta parcela é de uma compra lançada na obra: valor, data e parcelas mudam lá, no Contas a pagar da obra, ou em Cartões." });

  // ── "Tudo": vários arquivos de uma vez ──
  // Cada arquivo é lido e reconhecido: fatura de cartão (pelo cabeçalho e
  // pelo final do cartão) ou extrato de uma conta (pelas linhas em comum com
  // o que já está guardado, pelo número da conta no OFX ou pelo formato
  // lembrado). Tudo vai numa gravada só. O que não deu para saber de onde é
  // fica esperando a pessoa escolher.
  const [pendentes, setPendentes] = useState([]);
  async function receberArquivosTodos(lista) {
    const arquivos = Array.from(lista || []).filter(Boolean);
    if (!arquivos.length) return;
    setArrastandoExtrato(false); setAviso("");
    setOcupado(`Lendo ${arquivos.length === 1 ? arquivos[0].name : arquivos.length + " arquivos"}…`);
    const lidos = [];
    for (const arq of arquivos) {
      try { lidos.push({ nome: arq.name, ...(await efTabelaDoArquivo(arq)) }); }
      catch (e) { lidos.push({ nome: arq.name, erro: (e && e.message) || "formato não reconhecido" }); }
    }
    setOcupado("");
    await guardarArquivosLidos(lidos);
  }
  async function guardarArquivosLidos(lidos) {
    let fin = cfgFin;
    let cartoes = cartoesDoEscritorio(data);
    let mudouCartoes = false;
    let layoutsNovos = layouts;
    const feitos = [], esperando = [], meses = [], problemas = [];
    const agora = new Date().toISOString();
    const hoje = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const nomeDaConta = (id) => (contasBanco.find((c) => c.id === id) || {}).nome || "conta";
    const fechouTexto = (lista) => (lista.length ? ` (${lista.map((m) => efMesPorExtenso(m)).join(" e ")} já fechado: ficou como estava)` : "");
    for (const x of lidos) {
      if (x.erro) { problemas.push(`${x.nome}: ${x.erro}`); continue; }
      const origemDoArquivo = x.aba && !["OFX", "HTML", "CNAB"].includes(x.aba) ? `${x.nome} · aba “${x.aba}”` : x.nome;
      const formatoPadrao = x.aba === "OFX" || x.aba === "CNAB";
      // fatura de cartão: pelo cabeçalho de fatura, pelo formato que já foi
      // dito ser de um cartão, ou porque a pessoa escolheu o cartão
      const assinaturaDoArquivo = detectarColunasTabela(x.linhas).assinatura;
      const formatoDoCartao = assinaturaDoArquivo ? (layoutsNovos || {})[assinaturaDoArquivo] : null;
      const destinoCartao = x.destino && cartaoPorId(cartoes, x.destino) ? x.destino
        : (!x.destino && formatoDoCartao && formatoDoCartao.cartaoId && cartaoPorId(cartoes, formatoDoCartao.cartaoId) ? formatoDoCartao.cartaoId : "");
      if (destinoCartao || (!x.destino && (efCabecalhoDeCartao(x.linhas) >= 0 || efPareceFatura(x.linhas)))) {
        const colunasCartao = x.colunasCartao || (formatoDoCartao && formatoDoCartao.colunasCartao) || null;
        const lido = movimentosDoCartao(x.linhas, { forcar: !!destinoCartao, ...(colunasCartao ? { colunas: colunasCartao } : {}) });
        if (lido.erro || !lido.movimentos.length) {
          // não travar: a pessoa aponta data, valor e descrição, e o formato fica lembrado
          if (lido.semColunas || lido.erro) {
            esperando.push({ ...x, id: x.nome + "|" + agora + "|" + esperando.length, tipo: "cartao", semColunas: true,
              cartaoSugerido: destinoCartao || "", motivo: "não consegui ler as colunas desta fatura — aponte a data, o valor e a descrição" });
          } else problemas.push(`${x.nome}: li como fatura de cartão, mas não achei nenhuma compra`);
          continue;
        }
        // a pista: o banco do arquivo, o nome dele e o texto das compras (a bandeira)
        const dica = [x.dicaDoCartao, x.nome, ...(x.linhas || []).slice(0, 40).map((l) => (l || []).join(" "))].join(" ");
        const cartao = destinoCartao ? cartaoPorId(cartoes, destinoCartao) : cartaoDoArquivo(cartoes, lido.final, dica);
        if (!cartao) {
          esperando.push({ ...x, id: x.nome + "|" + agora + "|" + esperando.length, tipo: "cartao",
            motivo: cartoes.length ? `de qual cartão é${lido.final ? " o final " + lido.final : ""}?` : "cadastre o cartão em Cartões antes" });
          continue;
        }
        if (lido.final && !String(cartao.final || "").trim()) {
          cartoes = cartoes.map((c) => (c.id === cartao.id ? { ...c, final: lido.final } : c)); mudouCartoes = true;
        }
        // o formato fica lembrado como deste cartão: a próxima fatura igual vai sozinha
        if (assinaturaDoArquivo && (x.destino || x.colunasCartao) && !formatoPadrao) {
          layoutsNovos = { ...layoutsNovos, [assinaturaDoArquivo]: { cartaoId: cartao.id, visto: hoje,
            ...(colunasCartao ? { colunasCartao } : {}) } };
        }
        const movs = comIdsDoCartao(comCompetenciaDaFatura(lido.movimentos, cartao), cartao.id);
        const r = faturasComArquivo(faturasGuardadasDoCartao(fin, cartao.id), movs, origemDoArquivo, agora,
          { fechadas: faturasFechadas(lancs, cartao.id) });
        fin = financeiroComFaturas(fin, cartao.id, r.faturas);
        meses.push(...r.competencias.map((c) => mesDoPagamentoDaFatura(cartao, c)));
        const fechadasTxt = r.fechadas.map((c) => mesAnoPorExtenso(c)).join(" e ");
        // Arquivo só com fatura já fechada: não entrou nada — dizer isso, e
        // não "linhas da fatura de —", que parecia que tinha guardado.
        feitos.push(!r.competencias.length && r.fechadas.length
          ? `${cartao.nome}: este arquivo é a fatura de ${fechadasTxt}, que já está fechada — nada mudou. Confira se trouxe a fatura do mês certo.`
          : `${cartao.nome}: ${movs.length} ${movs.length === 1 ? "linha" : "linhas"} da fatura de ${r.competencias.map((c) => mesAnoPorExtenso(c)).join(", ") || "—"}`
            + (r.fechadas.length ? ` (fatura de ${fechadasTxt} já fechada: ficou como estava)` : ""));
        continue;
      }
      // extrato de banco
      let mapa = detectarColunasTabela(x.linhas);
      const lembrado0 = layoutSalvo(layoutsNovos, mapa.assinatura);
      // formato lembrado de um cartão (que saiu do cadastro) não diz as colunas
      const lembrado = lembrado0 && !lembrado0.cartaoId ? lembrado0 : null;
      if (lembrado) mapa = { ...mapa, colunas: { ...lembrado.colunas }, lembrado: true };
      if (!mapa.completo) {
        esperando.push({ ...x, id: x.nome + "|" + agora + "|" + esperando.length, tipo: "banco", mapa, semColunas: true,
          motivo: "não reconheci a coluna de data ou de valor" });
        continue;
      }
      const crus = comIdsDosMovimentos(movimentosDaTabela(x.linhas, mapa));
      // OFX e CNAB trazem banco, agência e conta: o próximo arquivo da mesma
      // conta é reconhecido por eles
      const chaveOfx = formatoPadrao && x.contaDoArquivo ? x.aba.toLowerCase() + ":" + x.contaDoArquivo : "";
      let contaId = x.destino || contaDoArquivoPeloConteudo(fin, contasBanco, crus) || "";
      if (!contaId && chaveOfx) contaId = (fin.arquivosDasContas || {})[chaveOfx] || "";
      // primeira vez deste OFX/CNAB: o banco dele contra o nome das contas
      if (!contaId && formatoPadrao) {
        const dica = [x.dicaDoBanco || efNomeDoBancoPeloCodigo(String(x.contaDoArquivo || "").split("/")[0]), x.nome].join(" ");
        contaId = contaPeloBancoDoArquivo(contasBanco, dica);
      }
      if (!contaId && lembrado && lembrado.contaBancariaId && !formatoPadrao) contaId = lembrado.contaBancariaId;
      // CSV/Excel sem memória: o banco pelo formato conhecido ou pelo nome do arquivo
      if (!contaId && !formatoPadrao) contaId = contaPeloBancoDoArquivo(contasBanco, [x.nome, EF_BANCO_PELO_FORMATO[mapa.assinatura] || ""].join(" "));
      // uma conta só e nenhum cartão: só pode ser dela. Com cartão, o arquivo
      // sem marca de fatura pode ser a fatura — pergunta
      if (!contaId && !variasContas && !cartoes.some((c) => c && c.ativo !== false)) contaId = CONTA_BANCARIA_PRINCIPAL;
      if (!contaId || !contasBanco.some((c) => c.id === contaId)) {
        esperando.push({ ...x, id: x.nome + "|" + agora + "|" + esperando.length, tipo: "banco", mapa,
          motivo: cartoes.some((c) => c && c.ativo !== false) ? "é o extrato de qual conta, ou a fatura de qual cartão?" : "de qual conta é este extrato?" });
        continue;
      }
      const movs = comIdsDaContaBancaria(crus, contaId);
      const ext = extratosDaContaBancaria(fin, contaId);
      const deOutra = !x.destino ? arquivoPareceDeOutraConta(ext, movs) : { outra: false };
      if (deOutra.outra) {
        esperando.push({ ...x, id: x.nome + "|" + agora + "|" + esperando.length, tipo: "banco", mapa,
          motivo: `não tem linha em comum com o extrato da ${nomeDaConta(contaId)} — de qual conta é?` });
        continue;
      }
      const r = extratosComArquivo(ext, movs, origemDoArquivo, agora, { fechamentos, contaId });
      fin = financeiroComExtratos(fin, contaId, r.extratos);
      // o formato fica lembrado com a conta: o próximo arquivo igual vai sozinho
      if (mapa.assinatura && !mapa.lembrado) {
        layoutsNovos = { ...layoutsNovos, [mapa.assinatura]: { colunas: mapa.colunas, visto: hoje,
          ...(!formatoPadrao ? { contaBancariaId: contaId } : {}) } };
      } else if (mapa.assinatura && lembrado && !lembrado.contaBancariaId && !formatoPadrao) {
        layoutsNovos = { ...layoutsNovos, [mapa.assinatura]: { ...lembrado, contaBancariaId: contaId } };
      }
      if (chaveOfx) fin = { ...fin, arquivosDasContas: { ...(fin.arquivosDasContas || {}), [chaveOfx]: contaId } };
      meses.push(...r.meses);
      const n = movs.filter((m) => efEhMovimento(m.historico)).length;
      feitos.push(`${nomeDaConta(contaId)}: ${n} ${n === 1 ? "linha" : "linhas"}${r.meses.length ? " de " + r.meses.map((m) => efMesPorExtenso(m)).join(" e ") : ""}${fechouTexto(r.fechados)}`);
    }
    setPendentes((p) => p.filter((y) => !lidos.some((x) => x.id && x.id === y.id)).concat(esperando));
    const mudouFin = fin !== cfgFin || layoutsNovos !== layouts;
    if (mudouFin || mudouCartoes) {
      const esc = (data || {}).escritorio || {};
      try {
        await save({ ...data, escritorio: { ...esc, financeiro: { ...fin, layouts: layoutsNovos }, ...(mudouCartoes ? { cartoes } : {}) } });
      } catch (e) {
        setAviso("Não consegui guardar: " + ((e && e.message) || "falha no envio"));
        return;
      }
    }
    // o arquivo de outro mês abre o mês dele (o mais novo que ainda está aberto)
    const abertos = [...new Set(meses)].filter((m) => /^\d{4}-\d{2}$/.test(m) && !mesEstaFechado(m, fechamentos)).sort();
    if (abertos.length && !abertos.includes(String(mesEmConferencia))) {
      setMesFecho(abertos[abertos.length - 1]);
      feitos.push(`abri ${efMesPorExtenso(abertos[abertos.length - 1])}`);
    }
    const naoLi = problemas.length ? `Não li ${problemas.join(" · ")}` : "";
    if (feitos.length) setAviso("Guardado — " + feitos.join(" · ") + (esperando.length ? ` · ${esperando.length === 1 ? "1 arquivo espera" : esperando.length + " arquivos esperam"} você dizer de onde é` : "") + (naoLi ? " · " + naoLi : ""));
    else if (naoLi) setAviso(naoLi + (esperando.length ? ` · ${esperando.length === 1 ? "1 arquivo espera" : esperando.length + " arquivos esperam"} você dizer de onde é` : ""));
    else if (esperando.length) setAviso(`${esperando.length === 1 ? "1 arquivo espera" : esperando.length + " arquivos esperam"} você dizer de onde é.`);
  }
  // O arquivo que esperava: a pessoa diz de onde é. Sem colunas reconhecidas,
  // ele vai para a aba da conta, onde as colunas se escolhem à mão.
  function destinarPendente(p, destino, colunas) {
    if (!p || !destino) return;
    // fatura de cartão: vai com as colunas apontadas (ou sem elas, pelo cartão)
    if (cartaoPorId(cartoesAtivos, destino)) {
      setPendentes((x) => x.filter((y) => y.id !== p.id));
      guardarArquivosLidos([{ ...p, destino, ...(colunas ? { colunasCartao: colunas } : {}) }]).catch(console.error);
      return;
    }
    if (p.semColunas) {
      setPendentes((x) => x.filter((y) => y.id !== p.id));
      setContaFecho(destino);
      setTabelaExtrato(p.linhas); setMapaExtrato(p.mapa); setOrigemExtrato(p.nome);
      setAviso(`Escolha as colunas do arquivo ${p.nome} na conta ${(contasBanco.find((c) => c.id === destino) || {}).nome || ""}.`);
      return;
    }
    guardarArquivosLidos([{ ...p, destino }]).catch(console.error);
  }
  function descartarPendente(p) { setPendentes((x) => x.filter((y) => y.id !== p.id)); }

  // ── A linha da fila e o meio dela ──
  // No "Tudo" cada linha diz de onde veio (_meio): a conta do extrato ou o
  // cartão da fatura. É por ele que o lançamento nasce no lugar certo.
  const contaDaLinha = (m) => (modoTodas && m && m._meio && !m._cartao ? m._meio : contaAtual.id);
  const marcaDaLinha = (m) => { const id = contaDaLinha(m); return id !== CONTA_BANCARIA_PRINCIPAL ? { contaBancariaId: id } : {}; };
  const cartaoDaLinha = (m) => (m && m._cartao ? cartaoPorId(cartoesAtivos, m._meio) : null);
  const nomeDoMeio = (id) => ((contasBanco.find((c) => c.id === id) || cartoesAtivos.find((c) => c.id === id) || {}).nome || "");
  // A data da compra: a fatura traz a da compra (com o "2/6"); se o banco
  // pôs a data da parcela, volta os meses da parcela.
  function dataDaCompraDaLinha(m, cartao) {
    const k = Number(m.parcela) || 1;
    const d = String(m.data || "").slice(0, 10);
    if (k <= 1 || somarCompetencia(faturaDaCompra(cartao, d), k - 1) === m.competencia) return d;
    const [a, mm, dd] = d.split("-").map(Number);
    const x = new Date(Date.UTC(a, mm - 1 - (k - 1), Math.min(dd, 28)));
    return x.toISOString().slice(0, 10);
  }
  // A linha da fatura vira compra no cartão: o valor da compra inteira (a
  // parcela × as parcelas — confira na nota), na data dela, com o plano.
  function compraNoCartaoDaLinha(l, m, cartao) {
    const n = Number(m.de) || 1;
    const dia = dataDaCompraDaLinha(m, cartao);
    const total = efCentavos(Math.abs(Number(m.valor) || 0) * n);
    const { sinalDoBanco: _s, extratoId: _e, contaBancariaId: _c, ...resto } = l || {};
    // a descrição é a da compra: o "10/12" do banco sai (cada parcela diz a sua)
    const semParcela = (t) => String(t || "").replace(/(^|\s)(parc(ela)?\.?\s*)?\d{1,2}\s*(\/|de)\s*\d{1,2}(?![\d\/])/gi, " ").replace(/\s+/g, " ").trim();
    return { ...resto, descricao: semParcela(resto.descricao || m.historico), valor: total, lancadoEm: dia, competencia: String(mesEmConferencia), historicoBanco: m.historico || "",
      formaPagamento: "cartao", cartaoId: cartao.id, contaBanco: "nao", parcelas: n,
      ...(Number(m.parcela) > 1 ? { parcelaInicial: Number(m.parcela) } : {}),
      parcelasCartao: planoAPartirDa(parcelasDoCartao(cartao, dia, total, n), m.parcela) };
  }
  function sugestaoDaLinha(m) {
    if (!m || !m._cartao) {
      // o débito que paga a fatura de um cartão desta conta: fecha a fatura
      // (no resultado, cada compra vai para a linha dela) — nunca "Cartão de
      // crédito" inteiro como despesa do escritório
      const fat = faturaParaALinhaDoBanco(m, contaDaLinha(m), cartoesAtivos, (data || {}).obras || [], lancs, { clientes: (data || {}).clientes || [], fin: cfgFin });
      if (fat && fat.exata) return { campos: {}, faturaDoCartao: fat,
        motivos: [`fatura de ${mesAnoPorExtenso(fat.competencia)} do ${fat.cartao.nome}: ${efDinheiro(fat.total)}, ${fat.compras === 1 ? "1 compra" : fat.compras + " compras"}`] };
      // a parcela de um boleto que estava a pagar: a linha é ela
      const pv = parcelaDaVendaParaALinha(m, (data || {}).obras || []);
      if (pv) {
        const contaVenda = pv.conta.contaId === "documentacao_comprador" ? "res_documentacao" : "emp_venda";
        return { campos: { contaId: contaVenda, unidadeId: "empreendimento" }, parcelaDaVenda: { ...pv, contaNoEscritorio: contaVenda },
          motivos: [`${pv.obra.nome ? pv.obra.nome + " · " : ""}${pv.conta.descricao || "parcela da venda"}${pv.conta.favorecido ? " · " + pv.conta.favorecido : ""}, vence ${efDiaBR(pv.conta.vencimento)}`] };
      }
      const po = parcelaDaObraParaALinha(m, ctxDoPalpite);
      if (po) {
        const k0 = po.contas[0];
        return { campos: { contaFonte: "obra", contaId: k0.contaId, obraIdAlvo: po.obra.id, projeto: po.obra.nome || "" }, parcelaDaObra: po,
          motivos: [`${k0.descricao || "conta a pagar"}${k0.favorecido ? " · " + k0.favorecido : ""}${po.de > 1 ? ` · parcela ${po.parcela}/${po.de}` : ""}, vence ${efDiaBR(po.vencimento)}`
            + (po.juros ? ` — ${efDinheiro(po.total)} + juros de ${efDinheiro(po.juros)} (pago com atraso)` : "")] };
      }
      const pi = investidorParaALinha(m, (data || {}).clientes || []);
      if (pi) {
        const dep = efCentavos(efAportesDoInvestidor(pi.inv).reduce((t, a) => t + Number(a.valor), 0));
        return { campos: { unidadeId: "empreendimento", contaId: "emp_mutuo", clienteId: pi.cli.id, cliente: pi.cli.nome || "", empreendimentoId: pi.cli.id, investidorId: pi.inv.id },
          aporteInvestidor: pi,
          motivos: [`aporte de ${pi.inv.nome} (${pi.cli.nome}) — já depositado ${efDinheiro(dep)}${Number(pi.inv.valor) > 0 ? ` de ${efDinheiro(Number(pi.inv.valor))}` : ""}`] };
      }
      const ap = parcelaAPagarParaALinha(m, contaDaLinha(m), aPagarDoEscritorio(cfgFin));
      if (ap) return { campos: { contaId: ap.contaId, unidadeId: ap.unidadeId }, parcelaAPagar: ap,
        motivos: [`parcela ${ap.parcela}/${ap.de}${ap.descricao ? " de " + ap.descricao : ""}, a pagar em ${efDiaBR(ap.vencimento)}`
          + (ap._juros ? ` — ${efDinheiro(ap.valor)} + juros de ${efDinheiro(ap._juros)} (pago com atraso)` : "")] };
      const s0 = sugestaoCompletaDoExtrato(m, lancs, ctxDoPalpite);
      return fat ? { ...(s0 || { campos: {} }), faturaDoCartao: fat } : s0;
    }
    const cartao = cartaoDaLinha(m);
    const naObra = cartao ? contasDaObraParaACompraDoCartao(m, cartao, (data || {}).obras || [], lancs, { fechamentos }) : null;
    // da linha do banco, a fatura só aproveita o palpite da conta: estorno,
    // parcela de projeto e conta paga na obra são coisas do extrato
    const s = sugestaoCompletaDoExtrato(m, lancs, ctxDoPalpite);
    const simples = s && !(s.estorno || s.jaNaObra || s.parcelaProjeto) ? s : sugestaoDoExtrato(m, lancs);
    if (naObra) return { ...(simples || { campos: {} }), cartaoObra: naObra, motivos: [`${naObra.contas.length === 1 ? "conta" : "nota de " + naObra.contas.length + " contas"} de ${efDinheiro(naObra.total)} paga em ${efDiaBR(naObra.dataCompra)} na obra ${naObra.obra.nome || ""}`] };
    return simples;
  }
  function rapidoDaLinha(m) {
    if (!m || !m._cartao) {
      const sf = daMemoDaFila("sugestao", m, () => sugestaoDaLinha(m));
      if (sf && sf.faturaDoCartao && sf.faturaDoCartao.exata) {
        const f = sf.faturaDoCartao;
        return { lancamento: { fecharFaturaDaLinha: { cartaoId: f.cartao.id, competencia: f.competencia, extratoId: m.id || "",
          historicoBanco: m.historico || "", data: String(m.data || "").slice(0, 10), ...marcaDaLinha(m) } } };
      }
      // parece a fatura, mas ela ainda não confere: não vira despesa nenhuma
      if (sf && sf.faturaDoCartao && !sf.faturaDoCartao.exata && (sf.faturaDoCartao.arquivo || Math.abs(sf.faturaDoCartao.diferenca) < 0.01))
        return { erro: `este débito é a fatura de ${mesAnoPorExtenso(sf.faturaDoCartao.competencia)} do ${sf.faturaDoCartao.cartao.nome} — ${sf.faturaDoCartao.motivo || "ela ainda não confere com o arquivo do banco"} Resolva em "Faturas dos cartões"; aí este débito fecha a fatura.` };
      if (sf && sf.aporteInvestidor) return { lancamento: { ...lancamentoDaLinhaDoExtrato(m, mesEmConferencia, null), ...sf.campos, ...marcaDaLinha(m),
        valor: efCentavos(Math.abs(Number(m.valor) || 0)), aporteDeInvestidor: { clienteId: sf.aporteInvestidor.cli.id, investidorId: sf.aporteInvestidor.inv.id } } };
      if (sf && sf.parcelaAPagar) return { lancamento: { baixarParcela: { itemId: sf.parcelaAPagar.id, m } } };
      if (sf && sf.parcelaDaVenda) return { lancamento: { receberVenda: { obraId: sf.parcelaDaVenda.obra.id, contaId: sf.parcelaDaVenda.conta.id, m } } };
      if (sf && sf.parcelaDaObra) return { lancamento: { baixarNaObra: { obraId: sf.parcelaDaObra.obra.id, contaIds: sf.parcelaDaObra.contas.map((k) => k.id), m } } };
      const r = rapidoDoExtrato(m);
      return r && r.lancamento ? { ...r, lancamento: { ...r.lancamento, ...marcaDaLinha(m) } } : r;
    }
    const cartao = cartaoDaLinha(m);
    if (!cartao) return { erro: "O cartão desta fatura não está cadastrado." };
    const s = sugestaoDaLinha(m);
    if (s && s.cartaoObra) {
      const x = s.cartaoObra;
      return { lancamento: { ligarCartao: { obraId: x.obra.id, contaIds: x.contas.map((c) => c.id), dataCompra: x.dataCompra,
        parcelas: x.parcelas, cartaoId: cartao.id, ligadosIds: (x.ligados || []).map((l) => l.id), aPartirDa: Number(m.parcela) || 1 } } };
    }
    if (Number(m.valor) > 0) return { erro: "Crédito na fatura: lance pelo formulário." };
    const r = lancamentoRapidoDoExtrato({ ...m, id: "" }, mesEmConferencia, sugestaoDoExtrato(m, lancs), fechamentos, (data || {}).obras || [], lancs);
    if (!r.lancamento) return r;
    if (r.lancamento.naObra || r.lancamento.ligarObra || r.lancamento.recebimentoExtras) return { erro: "Escolha onde lançar." };
    return { lancamento: compraNoCartaoDaLinha(r.lancamento, m, cartao) };
  }
  function inicialDaLinha(m, escolha) {
    const sug0 = daMemoDaFila("sugestao", m, () => sugestaoDaLinha(m));
    // conta escolhida entre as opções da linha: vem com os campos dela
    const sug = escolha ? { ...(sug0 || {}), campos: { ...((sug0 || {}).campos || {}), ...(escolha.campos || {}) }, opcoes: null } : sug0;
    const base = lancamentoDaLinhaDoExtrato(m, mesEmConferencia, sug && sug.cartaoObra ? null : sug);
    // Parcela da venda achada: o formulário já vem com o empreendimento, a
    // obra e a parcela — e lançar daqui dá baixa nela, como o "Receber
    // parcela" (sem isso, a receita entrava solta e a parcela ficava aberta).
    if (m && !m._cartao && sug && sug.parcelaDaVenda) {
      const pv = sug.parcelaDaVenda;
      const cli = ((data || {}).clientes || []).find((c) => c && c.id === pv.obra.clienteId) || null;
      return { ...base, ...marcaDaLinha(m), ...sug.campos,
        clienteId: cli ? cli.id : (pv.obra.clienteId || ""), cliente: cli ? cli.nome || "" : "",
        empreendimentoId: cli && ehEmpreendimento(cli) ? cli.id : "",
        projeto: pv.obra.nome || "",
        descricao: [pv.conta.descricao, pv.conta.favorecido].filter(Boolean).join(" · ") || base.descricao,
        receberVenda: { obraId: pv.obra.id, contaId: pv.conta.id, m } };
    }
    if (m && !m._cartao && sug && sug.parcelaDaObra) {
      const po = sug.parcelaDaObra;
      const cli = po.cliente;
      return { ...base, ...marcaDaLinha(m), ...sug.campos,
        unidadeId: cli && ehEmpreendimento(cli) ? "empreendimento" : "gestao_obras",
        clienteId: cli ? cli.id : (po.obra.clienteId || ""), cliente: cli ? cli.nome || "" : "",
        empreendimentoId: cli && ehEmpreendimento(cli) ? cli.id : "",
        fornecedor: po.contas[0].favorecido || "", fornecedorId: po.contas[0].prestadorId || "",
        descricao: po.contas[0].descricao || base.descricao,
        baixarNaObra: { obraId: po.obra.id, contaIds: po.contas.map((k) => k.id), m } };
    }
    if (!m || !m._cartao) return { ...base, ...marcaDaLinha(m) };
    const cartao = cartaoDaLinha(m);
    if (!cartao) return base;
    const c = compraNoCartaoDaLinha(base, m, cartao);
    return { ...c, valor: String(c.valor.toFixed(2)).replace(".", ",") };
  }
  // A compra do cartão que a obra tinha à vista: as contas passam a ser do
  // cartão (com as parcelas) e a saída à vista que tinha atravessado para o
  // escritório sai — no banco, quem debita é a fatura.
  function ligarCompraDoCartao(x) {
    const cartao = cartaoPorId(cartoesAtivos, x.cartaoId);
    const obras = (data || {}).obras || [];
    const ob = obras.find((o) => o && o.id === x.obraId);
    if (!cartao || !ob) return false;
    const ids = new Set(x.contaIds || []);
    const quem = typeof nomeDeQuem === "function" ? nomeDeQuem(perm && perm.usuario) : "";
    const agora = new Date().toISOString();
    const conv = contasNoCartao((ob.contasPagar || []).filter((c) => c && ids.has(c.id)), cartao, x.dataCompra, x.parcelas)
      .map((c) => (Number(x.aPartirDa) > 1 ? { ...c, parcelaInicial: Number(x.aPartirDa), parcelasCartao: planoAPartirDa(c.parcelasCartao, x.aPartirDa) } : c));
    const porId = new Map(conv.map((c) => [c.id, { ...c, registros: [...(c.registros || []),
      { em: agora, ato: "paga no cartão", por: quem, detalhe: `${cartao.nome || "cartão"} · ${x.parcelas}x` }] }]));
    const obraNova = { ...ob, contasPagar: (ob.contasPagar || []).map((c) => (c && porId.has(c.id) ? porId.get(c.id) : c)) };
    const fora = new Set(x.ligadosIds || []);
    save({ ...data, obras: obras.map((o) => (o && o.id === ob.id ? obraNova : o)),
      lancamentos: [...outrosLancamentos, ...lancs.filter((l) => !(l && fora.has(l.id)))] }).catch(console.error);
    setAviso(`${conv.length === 1 ? "A conta" : `As ${conv.length} contas`} da obra ${ob.nome || ""} ${conv.length === 1 ? "passou" : "passaram"} a ser compra no ${cartao.nome}, em ${x.parcelas}x`
      + (fora.size ? ` — a saída à vista que tinha ido para o extrato saiu (quem debita é a fatura).` : "."));
    return true;
  }
  // Fechar a fatura do mês daqui: ela vira a linha do extrato da conta que a
  // paga, no dia em que o banco debitou (achado no extrato dessa conta).
  async function fecharFaturaDoMes(f) {
    const cartao = f && f.cartao;
    if (!cartao) return;
    const obras = (data || {}).obras || [];
    const fat = faturaParaFechar(cartao, obras, lancs, f.competencia, { clientes: (data || {}).clientes || [] });
    if (!fat.linhas.length || fat.jaFechada) return;
    const porqueNao = motivoParaNaoFecharFatura(conferenciaDaFaturaGuardada(cfgFin, cartao, obras, lancs, f.competencia, { clientes: (data || {}).clientes || [] }));
    if (porqueNao) { dialogo.alertar({ titulo: "A fatura ainda não confere", mensagem: porqueNao, tipo: "aviso" }); return; }
    const pagadora = cartao.contaBancariaId || CONTA_BANCARIA_PRINCIPAL;
    const debito = movimentosGuardadosDoMes(extratosDaContaBancaria(cfgFin, pagadora), mesDoPagamentoDaFatura(cartao, f.competencia))
      .find((m) => Number(m.valor) < 0 && Math.abs(Math.abs(Number(m.valor)) - fat.total) < 0.01);
    const antigo = lancamentoAntigoDaFatura(lancs, cartao, f.competencia, fat.total);
    const l = faturaNoLugarDoAntigo(lancamentoDaFatura(cartao, f.competencia, fat.linhas, { pagoEm: debito ? debito.data : "",
      numeroDoc: typeof proximaReferencia === "function" ? proximaReferencia(obras, lancs) : "" }), antigo);
    if (!l) return;
    const trava = bloqueioPorMesFechado(l.competencia, fechamentos);
    if (trava) { dialogo.alertar({ titulo: "Não dá para fechar a fatura", mensagem: trava, tipo: "aviso" }); return; }
    const ok = await dialogo.confirmar({
      titulo: `Fechar a fatura de ${mesAnoPorExtenso(f.competencia)} do ${cartao.nome}?`,
      mensagem: `${efDinheiro(fat.total)} — ${fat.linhas.length === 1 ? "1 compra" : fat.linhas.length + " compras"}, iguais às da fatura do banco. `
        + (antigo
          ? `O débito já estava lançado inteiro como “${antigo.descricao || "Cartão de crédito"}” (${efDinheiro(Math.abs(Number(antigo.valor)))}, ${efDiaBR(antigo.lancadoEm)}): a fatura entra no lugar dele, na mesma linha do banco. `
          : `Entra UMA linha no extrato da ${nomeDoMeio(pagadora) || "conta"}${debito ? `, em ${efDiaBR(debito.data)}, casando com o débito do banco` : ""}. `)
        + "No resultado, cada compra vai para a linha dela (obra, empreendimento ou escritório).",
      confirmar: "Fechar fatura",
    });
    if (!ok) return;
    gravar([...lancs.filter((x) => !(antigo && x && x.id === antigo.id)), l]);
    setAviso(`Fatura de ${mesAnoPorExtenso(f.competencia)} do ${cartao.nome} fechada: ${efDinheiro(fat.total)}.`);
  }

  // Corrigir a parcela que não bate com a fatura do banco: o valor passa a
  // ser o do banco; se a compra tinha sido lançada de novo, a parcela
  // repetida sai (e o lançamento repetido, se só tinha ela).
  async function ajustarParcelaDaFatura(x) {
    const alvo = lancs.find((l) => l && l.id === x.refId);
    if (!alvo) return;
    const trava = bloqueioPorMesFechado(x.competencia, fechamentos);
    if (trava) { dialogo.alertar({ titulo: "Não dá para corrigir a parcela", mensagem: trava, tipo: "aviso" }); return; }
    const dup = x.tirarRefId ? lancs.find((l) => l && l.id === x.tirarRefId) : null;
    const semDup = dup ? lancamentoSemParcela(dup, x.competencia, x.parcela) : undefined;
    const de = ((alvo.parcelasCartao || []).find((p) => p && p.competencia === x.competencia && Number(p.parcela) === Number(x.parcela)) || {}).valor;
    const ok = await dialogo.confirmar({
      titulo: `Corrigir ${x.nome} ${x.parcela}/${x.de}?`,
      mensagem: `A parcela ${x.parcela}/${x.de} da fatura de ${mesAnoPorExtenso(x.competencia)} passa de ${efDinheiro(de)} para ${efDinheiro(x.para)}, o valor do banco.`
        + (dup ? (semDup === null
          ? ` O lançamento repetido (“${dup.descricao || "compra"}”, ${efDinheiro(Math.abs(Number(dup.valor) || 0))}) sai — ele só tinha esta parcela.`
          : ` A parcela repetida sai do lançamento “${dup.descricao || "compra"}”.`) : ""),
      confirmar: "Corrigir",
    });
    if (!ok) return;
    let lista = lancs.map((l) => (l && l.id === alvo.id ? lancamentoComParcelaAjustada(l, x.competencia, x.parcela, x.para) : l));
    if (dup) lista = semDup === null ? lista.filter((l) => !(l && l.id === dup.id)) : lista.map((l) => (l && l.id === dup.id ? semDup : l));
    gravar(lista);
    setAviso(`${x.nome} ${x.parcela}/${x.de} corrigida: ${efDinheiro(x.para)}${dup ? ", sem a parcela repetida" : ""}.`);
  }

  // ── Contas a pagar e a receber do mês, no Fechamento ──
  function contasDoMesParaTela() {
    const reg = (fechamentos || {})[String(mesEmConferencia)] || {};
    const itens = contasAPagarEReceberDoMes({ obras: (data || {}).obras || [], clientes: (data || {}).clientes || [], aPagar: aPagarDoEscritorio(cfgFin),
      orcamentos: (data || {}).orcamentosProjeto, lancamentos: lancs, mes: mesEmConferencia, adiados: reg.adiados || {} });
    const linhas = ((conciliacao && conciliacao.noBancoSemPar) || []).filter((m) => m && !m._cartao);
    // o que uma linha do banco já sugere casar ("Dar baixa", "Receber") não é pendência à parte
    const casadas = new Set();
    for (const m of linhas) {
      const sg = daMemoDaFila("sugestao", m, () => sugestaoDaLinha(m));
      if (!sg) continue;
      if (sg.parcelaDaObra) casadas.add(chaveDaContaDoMes("obra", { obraId: sg.parcelaDaObra.obra.id, contaIds: sg.parcelaDaObra.contas.map((k) => k.id) }));
      if (sg.parcelaAPagar) casadas.add(chaveDaContaDoMes("aPagar", { itemId: sg.parcelaAPagar.id }));
      if (sg.parcelaDaVenda) casadas.add(chaveDaContaDoMes("venda", { obraId: sg.parcelaDaVenda.obra.id, contaId: sg.parcelaDaVenda.conta.id }));
      if (sg.parcelaProjeto) casadas.add(chaveDaContaDoMes("projeto", { orcId: sg.parcelaProjeto.orcId, numero: sg.parcelaProjeto.numero }));
    }
    return { itens: itens.filter((x) => !casadas.has(x.chave)), casadas: itens.length - itens.filter((x) => !casadas.has(x.chave)).length, linhas,
      associar: perm.podeEditar ? associarContaALinha : null, adiar: perm.podeEditar ? adiarContaDoMes : null };
  }
  // Associar à mão uma conta a pagar (ou a receber) a uma linha do banco:
  // é a mesma baixa da sugestão automática — o que o banco pagou a mais é
  // juros, num lançamento à parte; pago a menos não se associa (a conta tem
  // que ser corrigida antes, com o desconto).
  async function associarContaALinha(item, m) {
    if (!item || !m) return false;
    const banco = efCentavos(Math.abs(Number(m.valor) || 0));
    const dif = efCentavos(banco - Number(item.valor));
    if (item.tipo === "pagar" && dif < -0.009) {
      dialogo.alertar({ titulo: "O banco pagou menos que a conta", tipo: "aviso",
        mensagem: `A linha é de ${efDinheiro(banco)} e a conta, de ${efDinheiro(item.valor)}. Se foi desconto, corrija o valor da conta antes de associar.` });
      return false;
    }
    const ok = await dialogo.confirmar({
      titulo: "Associar a conta à linha do banco?",
      mensagem: `${item.descricao}${item.quem ? " · " + item.quem : ""} (${efDinheiro(item.valor)}, vence ${efDiaBR(item.vencimento)}) com a linha de ${efDiaBR(m.data)}: ${String(m.historico || "").slice(0, 60)} (${efDinheiro(banco)}).`
        + (item.tipo === "pagar" && dif >= 0.01 ? ` A diferença de ${efDinheiro(dif)} entra como juros por atraso.` : "")
        + (item.tipo === "receber" && Math.abs(dif) >= 0.01 ? ` O recebido (${efDinheiro(banco)}) é o que entra.` : ""),
      confirmar: "Associar",
    });
    if (!ok) return false;
    if (item.origem === "obra") return baixarContasDaObraPelaLinha({ obraId: item.obraId, contaIds: item.contaIds, m, diferencaLivre: item.tipo === "pagar", semJuros: item.tipo !== "pagar" });
    if (item.origem === "aPagar") return baixarParcelaAPagar({ itemId: item.itemId, m, diferencaLivre: true });
    if (item.origem === "venda") return receberParcelaDaVenda({ obraId: item.obraId, contaId: item.contaId, m });
    if (item.origem === "projeto") {
      const pp = parcelasDosProjetos((data || {}).orcamentosProjeto, (data || {}).clientes, lancs).find((x) => x.orcId === item.orcId && x.numero === item.numero);
      const r = lancamentosDaParcelaRecebida(pp, String(m.data || "").slice(0, 10), banco, {
        lancamentos: lancs, fechamentos, novoId: typeof uid === "function" ? uid : undefined,
        numeroDoc: typeof proximaReferencia === "function" ? (lista) => proximaReferencia((data || {}).obras || [], lista) : undefined });
      if (r.erro) { dialogo.alertar({ titulo: "Não deu para associar", mensagem: r.erro, tipo: "aviso" }); return false; }
      const agora = new Date().toISOString();
      const marca = { extratoId: m.id || "", historicoBanco: m.historico || "", conferido: true, conferidoEm: agora, conferidoPor: "extrato", ...marcaDaLinha(m) };
      gravar([...lancs, ...r.lancamentos.map((l) => (efPassouPeloBanco(l) ? { ...l, ...marca } : l))]);
      setAviso(`Parcela do projeto recebida: ${efDinheiro(banco)}, ligada à linha de ${efDiaBR(m.data)}.`);
      return true;
    }
    return false;
  }
  // Não foi paga (ou recebida) neste mês: sai das pendências DESTE mês e
  // volta no seguinte, ainda em aberto.
  function adiarContaDoMes(item) {
    if (!item) return;
    const mes = String(mesEmConferencia);
    if (mesEstaFechado(mes, fechamentos)) return;
    const reg = (fechamentos || {})[mes] || {};
    const quem = typeof nomeDeQuem === "function" ? nomeDeQuem(perm && perm.usuario) : "";
    guardarFechamentos({ ...(fechamentos || {}), [mes]: { ...reg, adiados: { ...(reg.adiados || {}), [item.chave]: { em: new Date().toISOString(), por: quem } } } }).catch(console.error);
    setAviso(`${item.descricao} fica para o mês seguinte — continua em aberto.`);
  }

  // A linha do banco que paga a fatura: a fatura fecha ali, já ligada a essa
  // linha (sai da fila e conta como conferida), no dia do débito.
  function fecharFaturaPelaLinha(x) {
    const cartao = cartaoPorId(cartoesAtivos, x.cartaoId);
    if (!cartao) return false;
    const obras = (data || {}).obras || [];
    const fat = faturaParaFechar(cartao, obras, lancs, x.competencia, { clientes: (data || {}).clientes || [] });
    if (!fat.linhas.length || fat.jaFechada) return false;
    const porqueNao = motivoParaNaoFecharFatura(conferenciaDaFaturaGuardada(cfgFin, cartao, obras, lancs, x.competencia, { clientes: (data || {}).clientes || [] }));
    if (porqueNao) { dialogo.alertar({ titulo: "A fatura ainda não confere", mensagem: porqueNao, tipo: "aviso" }); return false; }
    const l = lancamentoDaFatura(cartao, x.competencia, fat.linhas, { pagoEm: x.data,
      numeroDoc: typeof proximaReferencia === "function" ? proximaReferencia(obras, lancs) : "" });
    if (!l) return false;
    const trava = bloqueioPorMesFechado(l.competencia, fechamentos);
    if (trava) { dialogo.alertar({ titulo: "Não dá para fechar a fatura", mensagem: trava, tipo: "aviso" }); return false; }
    const agora = new Date().toISOString();
    gravar([...lancs, { ...l, extratoId: x.extratoId || "", historicoBanco: x.historicoBanco || "",
      conferido: true, conferidoEm: agora, conferidoPor: "extrato",
      ...(x.contaBancariaId ? { contaBancariaId: x.contaBancariaId } : {}) }]);
    setAviso(`Fatura de ${mesAnoPorExtenso(x.competencia)} do ${cartao.nome} fechada: ${efDinheiro(fat.total)}, ligada ao débito de ${efDiaBR(x.data)}.`);
    return true;
  }

  // O saldo do banco de uma conta no mês, digitado na tabela do "Tudo".
  function guardarSaldoDaConta(contaId, mes, v) {
    return guardarFechamentos(comSaldoBancoDaConta(fechamentos, mes, contaId, v)).catch(console.error);
  }

  // Reclassificar pelo detalhe do número do quadro: só a conta contábil muda.
  function reclassificarDoQuadro(l, contaId) {
    const trava = travaDaReclassificacao(l);
    if (trava) return { erro: trava };
    const r = reclassificarLancamento(lancs, l.id, contaId);
    if (r.erro) return r;
    if (r.mudou) gravar(r.lancamentos);
    return { ok: true };
  }

  // ── Contas a pagar: o parcelado na conta (boleto) ──
  // Do formulário sem extrato: todas as parcelas ficam a pagar, nenhuma é
  // lançamento ainda. Da linha do banco: a parcela de hoje é a linha (entra
  // conferida) e as seguintes ficam a pagar. Uma gravada só.
  function lancarParceladoNaConta(l, marca) {
    const plano = ((l && l.parceladoNaConta) || {}).plano || [];
    if (!plano.length) return false;
    const { parceladoNaConta: _p, sinalDoBanco: _s, parcelaAtual: _k, primeiroVencimento: _v, formaPagamento: _f, parcelas: _n, ...base0 } = l;
    const base = { ...semAprender(base0), contaBanco: "sim", fornecedor: efNomeDoFornecedor(l) };
    if (marca && !base.contaBancariaId && marca.contaBancariaId) base.contaBancariaId = marca.contaBancariaId;
    const agora = new Date().toISOString();
    const grupoId = "ap" + (typeof uid === "function" ? uid() : Date.now().toString(36));
    const novos = [];
    const resto = marca ? plano.slice(1) : plano;
    if (marca) {
      const p = plano[0];
      const trava = bloqueioPorMesFechado(base.competencia, fechamentos);
      if (trava) { dialogo.alertar({ titulo: "Mês fechado", mensagem: trava, tipo: "aviso" }); return false; }
      novos.push({ ...base, ...marca, contaBanco: "sim", id: typeof uid === "function" ? uid() : String(Date.now()),
        numeroDoc: base.numeroDoc || proximaReferencia((data || {}).obras || [], lancs), criadoEm: agora, tipo: "escritorio",
        valor: p.valor, descricao: [base.descricao, `parcela ${p.parcela}/${p.de}`].filter(Boolean).join(" · "),
        origem: { tipo: "aPagar", grupoId, parcela: p.parcela, de: p.de } });
      const juros = Number(((l && l.parceladoNaConta) || {}).juros) || 0;
      if (juros > 0) novos.push({ ...lancamentoDeJuros(juros, { ...base, competencia: base.competencia }, { sobre: [base.descricao, `parcela ${p.parcela}/${p.de}`].filter(Boolean).join(" · "), origem: { grupoId } }),
        ...marca, contaBanco: "sim", id: (typeof uid === "function" ? uid() : "j" + Date.now()), numeroDoc: novos[0].numeroDoc, criadoEm: agora });
    }
    const itens = itensAPagarDoLancamento(base, resto, { grupoId, agora });
    const esc = (data || {}).escritorio || {};
    gravar([...lancs, ...novos], { ...catalogoQueAprendeu(l),
      escritorio: { ...esc, financeiro: { ...cfgFin, aPagar: [...aPagarDoEscritorio(cfgFin), ...itens] } } });
    const n = plano[0].de;
    setAviso(marca
      ? `Parcela ${plano[0].parcela}/${n} lançada; ${itens.length === 1 ? "a outra ficou" : `as outras ${itens.length} ficaram`} em A pagar.`
      : `${itens.length} parcelas em A pagar (${efDinheiro(efCentavos(itens.reduce((t, x) => t + x.valor, 0)))}). Cada uma vira lançamento quando o banco debitar.`);
    return true;
  }
  // A linha do banco que paga uma parcela a pagar: a parcela vira o
  // lançamento, ligado à linha, e sai do A pagar como paga.
  function baixarParcelaAPagar(x) {
    const lista = aPagarDoEscritorio(cfgFin);
    const it = lista.find((i) => i && i.id === x.itemId);
    if (!it || it.pago || !x.m) return false;
    const agora = new Date().toISOString();
    const l0 = lancamentoDaParcelaAPagar(it, x.m, mesEmConferencia, { agora });
    const trava = bloqueioPorMesFechado(l0.competencia, fechamentos);
    if (trava) { dialogo.alertar({ titulo: "Mês fechado", mensagem: trava, tipo: "aviso" }); return false; }
    const id = typeof uid === "function" ? uid() : String(Date.now());
    const juros = x.diferencaLivre ? Math.max(0, efCentavos(Math.abs(Number(x.m.valor) || 0) - Number(it.valor))) : jurosDaLinha(Math.abs(Number(x.m.valor) || 0), it.valor);
    const l = { ...l0, ...(juros ? { valor: efCentavos(it.valor) } : {}), ...marcaDaLinha(x.m), id, numeroDoc: proximaReferencia((data || {}).obras || [], lancs), criadoEm: agora };
    const esc = (data || {}).escritorio || {};
    const doJuros = juros ? [{ ...lancamentoDeJuros(juros, l, { sobre: [it.descricao, `parcela ${it.parcela}/${it.de}`].filter(Boolean).join(" · "), origem: { itemId: it.id } }),
      extratoId: l.extratoId, historicoBanco: l.historicoBanco, conferido: true, conferidoEm: agora, conferidoPor: "extrato", ...marcaDaLinha(x.m),
      id: (typeof uid === "function" ? uid() : "j" + Date.now()), numeroDoc: l.numeroDoc, criadoEm: agora }] : [];
    gravar([...lancs, l, ...doJuros], { escritorio: { ...esc, financeiro: { ...cfgFin,
      aPagar: aPagarComParcelaPaga(lista, it.id, { pagoEm: l.lancadoEm, lancamentoId: id }) } } });
    setAviso(`Parcela ${it.parcela}/${it.de}${it.descricao ? " de " + it.descricao : ""} paga: ${efDinheiro(l.valor)}.`);
    return true;
  }
  // A linha de crédito que recebe uma parcela de venda do empreendimento: a
  // conta da obra passa a recebida (no dia e na conta do banco) e a ponte
  // gera o lançamento, já ligado à linha — a mesma coisa que o Receber da
  // tela de Vendas faria, sem a linha ficar pendente.
  // As contas a pagar da obra pagas pela linha do banco: pagas na obra com a
  // data e a conta do banco, e a ponte leva para o escritório, ligada à linha.
  function baixarContasDaObraPelaLinha(x) {
    const obras = (data || {}).obras || [];
    const obra = obras.find((o) => o && o.id === x.obraId);
    const ids = new Set(x.contaIds || []);
    const contas = obra ? (obra.contasPagar || []).filter((k) => k && ids.has(k.id)) : [];
    if (!contas.length || contas.some((k) => k.pago) || !x.m) {
      dialogo.alertar({ titulo: "Não deu para dar baixa", tipo: "aviso", mensagem: "A conta da obra mudou ou já foi paga. Abra a linha de novo." });
      return false;
    }
    const agora = new Date().toISOString();
    const quem = typeof nomeDeQuem === "function" ? nomeDeQuem(perm && perm.usuario) : "";
    const dia = String(x.m.data || "").slice(0, 10);
    const conta = marcaDaLinha(x.m).contaBancariaId || "";
    const pagas = contas.map((k) => ({ ...contaPaga(k, { pagoEm: dia, valorPago: efCentavos(Number(k.valor) || 0) }, quem),
      ...(conta ? { contaBancariaId: conta } : {}), passouPelaConta: true }));
    const porId = new Map(pagas.map((k) => [k.id, k]));
    const obraNova = { ...obra, contasPagar: (obra.contasPagar || []).map((k) => (k && porId.has(k.id) ? porId.get(k.id) : k)) };
    const cliente = ((data || {}).clientes || []).find((k) => k && k.id === obra.clienteId) || null;
    const ponte = lancamentosDaBaixa(obraNova, cliente, pagas, { fechamentos, lancamentos: lancs });
    if (!ponte.lancamentos.length) {
      const motivo = ((ponte.bloqueados || [])[0] || (ponte.ignorados || [])[0] || {}).motivo || "A conta não atravessa para o escritório.";
      dialogo.alertar({ titulo: "Não deu para dar baixa", mensagem: motivo, tipo: "aviso" });
      return false;
    }
    const marca = { extratoId: x.m.id || "", historicoBanco: x.m.historico || "", conferido: true, conferidoEm: agora, contaBanco: "sim", ...marcaDaLinha(x.m) };
    // pago com atraso: o que passou da parcela é juros, no escritório
    const devido = efCentavos(contas.reduce((t, k) => t + (Number(k.valor) || 0), 0));
    const juros = x.semJuros ? 0 : x.diferencaLivre ? Math.max(0, efCentavos(Math.abs(Number(x.m.valor) || 0) - devido)) : jurosDaLinha(Math.abs(Number(x.m.valor) || 0), devido);
    const k0 = contas[0];
    const doJuros = juros ? [{ ...lancamentoDeJuros(juros, { competencia: String(mesEmConferencia), lancadoEm: dia, fornecedor: k0.favorecido || "", documento: k0.numeroNota || "" },
      { sobre: [k0.descricao, Number(k0.parcelasTotal) > 1 ? `parcela ${k0.parcela}/${k0.parcelasTotal}` : "", obra.nome].filter(Boolean).join(" · "), origem: { obraId: obra.id, contaIds: contas.map((k) => k.id) } }),
      ...marca, id: typeof uid === "function" ? uid() : "j" + Date.now(), numeroDoc: (ponte.lancamentos[0] || {}).numeroDoc || "", criadoEm: agora }] : [];
    save({ ...data, obras: obras.map((o) => (o && o.id === obra.id ? obraNova : o)),
      lancamentos: [...outrosLancamentos, ...lancs, ...ponte.lancamentos.map((l) => padronizarForn({ ...l, ...marca, competencia: String(mesEmConferencia) })), ...doJuros] }).catch(console.error);
    setAviso(`${contas.length === 1 ? "Conta paga" : contas.length + " contas pagas"} na obra ${obra.nome || ""}: ${efDinheiro(Math.abs(Number(x.m.valor) || 0))}${juros ? ` (${efDinheiro(devido)} + juros de ${efDinheiro(juros)})` : ""}.`);
    return true;
  }
  function receberParcelaDaVenda(x) {
    const obras = (data || {}).obras || [];
    const obra = obras.find((o) => o && o.id === x.obraId);
    const c = obra && (obra.contasPagar || []).find((k) => k && k.id === x.contaId);
    if (!c || c.pago || !x.m) return false;
    const agora = new Date().toISOString();
    const quem = typeof nomeDeQuem === "function" ? nomeDeQuem(perm && perm.usuario) : "";
    const dia = String(x.m.data || "").slice(0, 10);
    const conta = marcaDaLinha(x.m).contaBancariaId || "";
    const paga = { ...contaPaga(c, { pagoEm: dia, valorPago: efCentavos(Number(x.m.valor)) }, quem),
      ...(conta ? { contaBancariaId: conta } : {}), passouPelaConta: true };
    const obraNova = { ...obra, contasPagar: (obra.contasPagar || []).map((k) => (k && k.id === c.id ? paga : k)) };
    const cliente = ((data || {}).clientes || []).find((k) => k && k.id === obra.clienteId) || null;
    const ponte = lancamentosDaBaixa(obraNova, cliente, [paga], { fechamentos, lancamentos: lancs });
    if (!ponte.lancamentos.length) {
      const motivo = ((ponte.bloqueados || [])[0] || (ponte.ignorados || [])[0] || {}).motivo || "A parcela não atravessa para o escritório.";
      dialogo.alertar({ titulo: "Não deu para receber", mensagem: motivo, tipo: "aviso" });
      return false;
    }
    const marca = { extratoId: x.m.id || "", historicoBanco: x.m.historico || "", conferido: true, conferidoEm: agora, ...marcaDaLinha(x.m) };
    save({ ...data, obras: obras.map((o) => (o && o.id === obra.id ? obraNova : o)),
      lancamentos: [...outrosLancamentos, ...lancs, ...ponte.lancamentos.map((l) => ({ ...l, ...marca, competencia: String(mesEmConferencia) }))] }).catch(console.error);
    setAviso(`${c.descricao || "Parcela"} recebida: ${efDinheiro(paga.valorPago)}.`);
    return true;
  }
  // Editar ou tirar uma parcela a pagar (a que já foi paga não muda aqui:
  // ela é lançamento, e o lançamento se edita na Base).
  function guardarAPagar(lista) {
    const esc = (data || {}).escritorio || {};
    return save({ ...data, escritorio: { ...esc, financeiro: { ...cfgFin, aPagar: lista } } }).catch(console.error);
  }

  // ── A fila: lançar sem sair do Fechamento ──
  // A linha do banco vira lançamento ali mesmo: competência = o mês que está
  // sendo fechado, conferido, ligado à linha (extratoId) e com o histórico do
  // banco guardado — é ele que ensina a próxima linha igual.
  function lancarLinhaDoExtrato(l) {
    if (l && !l.id) {
      const fp = fornecedorParaGravar(l, null);
      if (fp.erro) { dialogo.alertar({ titulo: "Fornecedor fora do cadastro", mensagem: fp.erro, tipo: "aviso" }); return false; }
      l = fp.l;
    }
    const agora = new Date().toISOString();
    const emDobro = l && !l.id ? faturaPagaPeloLancamento({ ...l, contaBancariaId: l.contaBancariaId || (marcaDaContaBancaria() || {}).contaBancariaId },
      cartoesAtivos, (data || {}).obras || [], lancs, { clientes: (data || {}).clientes || [] }) : null;
    if (emDobro) { dialogo.alertar({ titulo: "Isso é o pagamento da fatura", tipo: "aviso", mensagem: avisoDaFaturaEmDobro(emDobro) }); return false; }
    const unica = l && !l.id ? cartaoComoDespesaUnica(l) : "";
    if (unica) { dialogo.alertar({ titulo: "Cartão de crédito entra compra a compra", tipo: "aviso", mensagem: unica }); return false; }
    // a conta bancária vem na linha (o "Tudo" sabe de qual extrato ela é);
    // a compra no cartão não tem conta: quem passa pelo banco é a fatura
    const marca = { extratoId: l.extratoId || "", historicoBanco: l.historicoBanco || "",
      conferido: true, conferidoEm: agora, contaBanco: l.contaBanco || "sim",
      ...(l.contaBancariaId || l.formaPagamento === "cartao" ? {} : marcaDaContaBancaria()) };
    if (l && l.ligarCartao) return ligarCompraDoCartao(l.ligarCartao);
    if (l && l.fecharFaturaDaLinha) return fecharFaturaPelaLinha(l.fecharFaturaDaLinha);
    if (l && l.baixarParcela) return baixarParcelaAPagar(l.baixarParcela);
    // Do formulário: dá baixa na parcela se ele continua sendo a venda; se a
    // pessoa trocou a conta, é outro lançamento — sem a ligação.
    // do formulário: continua sendo a mesma conta da mesma obra → dá baixa nela
    if (l && l.baixarNaObra && (!l.contaFonte || (l.contaFonte === "obra" && l.obraIdAlvo === l.baixarNaObra.obraId))) {
      const x = l.baixarNaObra;
      return baixarContasDaObraPelaLinha(l.contaFonte ? { ...x, m: { ...x.m, data: l.lancadoEm || x.m.data } } : x);
    }
    if (l && l.baixarNaObra) { const { baixarNaObra: _bo, ...semBaixa } = l; l = semBaixa; }
    if (l && l.receberVenda && (!l.contaId || ["emp_venda", "res_documentacao"].includes(l.contaId))) {
      const x = l.receberVenda;
      return receberParcelaDaVenda(l.contaId ? { ...x, m: { ...x.m, data: l.lancadoEm || x.m.data,
        valor: efValorDoCampo(l.valor) > 0 ? efValorDoCampo(l.valor) : x.m.valor } } : x);
    }
    if (l && l.receberVenda) { const { receberVenda: _rv, ...semVenda } = l; l = semVenda; }
    if (l && l.aporteDeInvestidor) return lancarAporteDoInvestidor(l, marca);
    // parcelado com custo na obra: as parcelas nascem na obra (os itens inteiros)
    if (l && l.naObra) { const { sinalDoBanco, ...semSinal } = l; lancarCustoNaObra({ ...semSinal, ...marca }); return true; }
    if (l && l.parceladoNaConta) return lancarParceladoNaConta(l, marca);
    if (l && l.gestaoAvulsaNaObra && lancarGestaoAvulsaNaObra(l, marca)) return true;
    // Parcela de projeto recebida: a linha inteira em Receita Projetos e,
    // havendo engenharia, o custo do parceiro e a reserva que vai pagá-lo.
    if (l && Array.isArray(l.recebimentoExtras)) {
      const { recebimentoExtras, sinalDoBanco: _s, ...semExtras } = l;
      const base = typeof uid === "function" ? uid() : String(Date.now());
      const numeroDoc = proximaReferencia((data || {}).obras || [], lancs);
      const novos = [{ ...semExtras, ...marca, id: base, numeroDoc, criadoEm: agora },
        ...recebimentoExtras.map((x, i) => extraDoRecebimento(x, base, i, numeroDoc, agora, marca))];
      gravar([...lancs, ...novos]);
      return true;
    }
    // A conta já estava paga na obra: liga, não lança de novo. A conta passa
    // a constar como paga pela conta do escritório, e o lançamento é o da
    // ponte — mesmo id e mesma referência da conta.
    if (l && l.ligarObra) {
      const { ligarObra, sinalDoBanco: _s, ...semLig } = l;
      const quem = typeof nomeDeQuem === "function" ? nomeDeQuem(perm && perm.usuario) : "";
      const ids = new Set(ligarObra.contaIds || []);
      const obras = ((data || {}).obras || []).map((o) => (o && o.id === ligarObra.obraId ? { ...o,
        contasPagar: (o.contasPagar || []).map((c) => (c && ids.has(c.id) ? { ...c, passouPelaConta: true,
          registros: [...(c.registros || []), { em: agora, ato: "ligada ao extrato", por: quem, detalhe: l.historicoBanco || "" }] } : c)) } : o));
      save({ ...data, obras, lancamentos: [...outrosLancamentos, ...lancs, { ...semLig, ...marca, criadoEm: agora }] }).catch(console.error);
      return true;
    }
    l = comSinalDeEstorno(l);
    const id = typeof uid === "function" ? uid() : String(Date.now());
    const numeroDoc = l.numeroDoc || proximaReferencia((data || {}).obras || [], lancs);
    const g = comGestaoNaObra({ ...l, id }, null);
    if (g.erro) { avisarGestao(g.erro); return false; }
    gravar([...lancs, { ...semAprender(g.lancamento), ...marca, id, numeroDoc, criadoEm: agora, fornecedor: efNomeDoFornecedor(l), tipo: "escritorio" }],
      { ...catalogoQueAprendeu(l), ...(g.obras ? { obras: g.obras } : {}) });
    return true;
  }

  // Várias linhas iguais de uma vez (as tarifas do mês, a conta de água):
  // uma conta só para todas. O que a conta pedir a mais (cliente, obra)
  // manda lançar uma a uma.
  function lancarVariasDoExtrato(movimentos, contaId, unidadeId) {
    const agora = new Date().toISOString();
    let ref = null;
    const novos = [];
    for (const m of movimentos || []) {
      const l0 = comSinalDeEstorno({ ...lancamentoDaLinhaDoExtrato(m, mesEmConferencia, null), contaId, unidadeId,
        valor: Math.round(Math.abs(Number(m.valor) || 0) * 100) / 100, ...marcaDaLinha(m) });
      // a linha da fatura vira compra no cartão, com o plano de parcelas
      const cartaoDela = cartaoDaLinha(m);
      if (!cartaoDela) {
        const emDobro = faturaPagaPeloLancamento(l0, cartoesAtivos, (data || {}).obras || [], lancs, { clientes: (data || {}).clientes || [] });
        if (emDobro) return { erro: avisoDaFaturaEmDobro(emDobro) };
        const unica = cartaoComoDespesaUnica(l0);
        if (unica) return { erro: unica };
        const fp0 = fornecedorParaGravar(l0, null);
        if (fp0.erro) return { erro: fp0.erro };
      }
      if (m && m._cartao && (!cartaoDela || Number(m.valor) > 0)) return { erro: "Crédito na fatura: lance uma linha por vez." };
      const l = cartaoDela ? compraNoCartaoDaLinha(l0, m, cartaoDela) : l0;
      const erros = validarLancamentoEscritorio(l, { fechamentos });
      if (erros.length) return { erro: erros[0] + " Lance esta conta uma linha por vez." };
      // saída da reserva tem teto (o saldo do cliente): uma linha por vez
      if (ehSaidaDiretaNaReserva(l)) return { erro: "Pagamento da reserva da engenharia: lance uma linha por vez." };
      ref = proximaReferencia((data || {}).obras || [], lancs.concat(novos));
      const { sinalDoBanco: _sb, ...semSinal } = l;
      novos.push(padronizarForn({ ...semSinal, id: (typeof uid === "function" ? uid() : String(Date.now())) + "_" + novos.length,
        numeroDoc: ref, criadoEm: agora, conferido: true, conferidoEm: agora,
        fornecedor: efNomeDoFornecedor(l), tipo: "escritorio" }));
    }
    if (!novos.length) return { erro: "Nenhuma linha escolhida." };
    gravar([...lancs, ...novos]);
    setAviso(`${novos.length} lançamentos criados em ${(contaEscritorio(contaId) || {}).nome || "conta"}.`);
    return { ok: true };
  }

  // Todas as que a sugestão resolve sozinha: uma gravada só (várias seguidas
  // partiriam do mesmo retrato de `lancs` e só a última ficaria).
  // Um clique na linha do banco: o estorno com o original achado vai direto,
  // até o de obra (nas duas pontas); senão, a linha igual do mês passado.
  function rapidoDoExtrato(m) {
    const est = sugestaoDeEstorno(m, lancs, ctxDoPalpite);
    if (est) return lancamentoDoEstornoDoExtrato(m, mesEmConferencia, est, fechamentos);
    const naObra = contaDaObraParaALinha(m, lancs, ctxDoPalpite);
    if (naObra) return lancamentoDaLigacaoComObra(m, mesEmConferencia, naObra, fechamentos, lancs);
    const parcelaProj = parcelaDeProjetoParaALinha(m, lancs, ctxDoPalpite);
    if (parcelaProj) return lancamentosDoRecebimento(m, mesEmConferencia, parcelaProj, fechamentos);
    return lancamentoRapidoDoExtrato(m, mesEmConferencia, sugestaoDoExtrato(m, lancs), fechamentos, (data || {}).obras || [], lancs);
  }

  function lancarSugeridasDoExtrato(movimentos) {
    const agora = new Date().toISOString();
    const novos = [];
    for (const m of movimentos || []) {
      // o mesmo caminho do botão da linha — o estorno com o original achado
      // vai como estorno; o que entra numa obra fica para lançar um a um
      const r = rapidoDaLinha(m);
      if (!r.lancamento || r.lancamento.naObra || r.lancamento.ligarObra || r.lancamento.aporteDeInvestidor || r.lancamento.recebimentoExtras || r.lancamento.ligarCartao || r.lancamento.fecharFaturaDaLinha || r.lancamento.baixarParcela || r.lancamento.receberVenda || r.lancamento.baixarNaObra) continue;
      const l = r.lancamento;
      novos.push({ ...l, id: (typeof uid === "function" ? uid() : String(Date.now())) + "_" + novos.length,
        numeroDoc: proximaReferencia((data || {}).obras || [], lancs.concat(novos)),
        criadoEm: agora, conferido: true, conferidoEm: agora, contaBanco: m && m._cartao ? "nao" : "sim",
        ...(m && m._cartao ? {} : marcaDaLinha(m)),
        fornecedor: efNomeDoFornecedor(l), tipo: "escritorio" });
    }
    if (!novos.length) return { erro: "Nenhuma linha com sugestão pronta." };
    gravar([...lancs, ...novos]);
    setAviso(`${novos.length} lançamentos criados pelas sugestões.`);
    return { ok: true };
  }

  // "Não é lançamento": a linha sai da fila com o motivo, sem virar nada.
  async function naoELancamento(m, motivo) {
    const agora = new Date().toISOString();
    const esc = (data || {}).escritorio || {};
    // linha da fatura: a marca fica na fatura guardada do cartão
    if (m && m._cartao) {
      const fat = faturasComIgnorado(faturasGuardadasDoCartao(cfgFin, m._meio), m.competencia, m.id, motivo, agora);
      await save({ ...data, escritorio: { ...esc, financeiro: financeiroComFaturas(cfgFin, m._meio, fat) } });
      return;
    }
    const id = contaDaLinha(m);
    await save({ ...data, escritorio: { ...esc, financeiro: financeiroComExtratos(cfgFin, id,
      extratosComIgnorado(extratosDaContaBancaria(cfgFin, id), mesEmConferencia, m.id, motivo, agora)) } });
  }

  // "Não passou pela conta": tira da fila sem apagar o lançamento.
  async function marcarForaDoBanco(l) {
    const ok = await dialogo.confirmar({
      titulo: "Marcar como fora da conta do escritório?",
      mensagem: `${(contaEscritorio(l.contaId) || {}).nome || "Lançamento"} · ${efDinheiro(l.valor)}. Ele sai da conferência do banco e continua no extrato do VICKE.`,
      confirmar: "Marcar",
    });
    if (!ok) return;
    // fora da conta não tem linha do banco: a ligação com a linha sai junto
    // (senão a linha volta a casar com ele quando o extrato for lido de novo)
    gravar(lancs.map((x) => x.id === l.id ? { ...x, contaBanco: "nao", conferido: true, conferidoEm: new Date().toISOString(), extratoId: "" } : x));
  }

  // O lançamento marcado "fora da conta" que passou pelo banco: volta para
  // a conferência — e só sai dela casando com a linha do extrato.
  function voltarParaOBanco(l) {
    gravar(lancs.map((x) => (x.id === l.id ? { ...x, contaBanco: "sim", conferido: false, conferidoEm: "" } : x)));
  }

  // Conferência: marca um lançamento como visto no extrato do banco. É o
  // trabalho do dia a dia — por isso vai um a um, sem cerimônia.
  function marcarConferido(l) {
    const agora = new Date().toISOString();
    gravar(lancs.map((x) => x.id === l.id
      ? (x.conferido ? { ...x, conferido: false, conferidoEm: "" } : { ...x, conferido: true, conferidoEm: agora })
      : x));
  }

  // O mês inteiro de uma vez vai pelo lote: são centenas de lançamentos e o
  // save() normal mandaria um pedido para cada.
  async function marcarMesInteiro(mes, marcando) {
    const agora = new Date().toISOString();
    const alvo = lancs.filter((l) => String(l.competencia) === String(mes) && !!l.conferido !== marcando);
    if (!alvo.length) return;
    const novos = alvo.map((l) => marcando ? { ...l, conferido: true, conferidoEm: agora } : { ...l, conferido: false, conferidoEm: "" });
    setOcupado(marcando ? "Marcando o mês…" : "Desmarcando…");
    try {
      const lote = 400;
      for (let i = 0; i < novos.length; i += lote) await api.lancamentos.batch(novos.slice(i, i + lote));
      setOcupado("");
      if (onReload) await onReload();
    } catch (e) {
      setOcupado("");
      setAviso("Não consegui marcar: " + ((e && e.message) || "falha no envio"));
    }
  }

  function guardarFechamentos(novos) {
    const esc = (data || {}).escritorio || {};
    return save({ ...data, escritorio: { ...esc, financeiro: { ...cfgFin, fechamentos: novos } } });
  }

  // Confirmar um par em dúvida: liga o lançamento à linha do banco e marca
  // conferido. Com a ligação gravada, o próximo casamento já sabe.
  async function confirmarParDoExtrato(m, l) {
    if (!m || !l) return;
    // a linha do banco é a prova de que passou pela conta: o "não" da
    // planilha antiga (parcela a vencer) deixa de valer
    const marcar = (x) => ({ ...x, conferido: true, conferidoEm: new Date().toISOString(), conferidoPor: "extrato",
      extratoId: m.id || x.extratoId || "", historicoBanco: m.historico || x.historicoBanco || "",
      ...(x.contaBanco === "nao" ? { contaBanco: "sim" } : {}) });
    // recebimento de projeto dividido (Arquitetura + Engenharia): as partes
    // que passam pela conta são um PIX só — confirmar uma liga as duas
    const ehParteEng = (x) => !!x && ((x.origem || {}).tipo === "projeto") && (x.origem || {}).parte === "recebido-eng";
    const raiz = ehParteEng(l) && l.parDe ? l.parDe : l.id;
    const juntos = lancs.filter((x) => x && x.id !== l.id && !String(x.extratoId || "").trim()
      && ((x.id === raiz && (x.origem || {}).parte === "recebido") || (x.parDe === raiz && ehParteEng(x))));
    const novos = [marcar(l)].concat(juntos.map(marcar));
    setOcupado("Confirmando…");
    try {
      await api.lancamentos.batch(novos);
      setOcupado("");
      if (onReload) await onReload();
    } catch (e) {
      setOcupado("");
      setAviso("Não consegui confirmar: " + ((e && e.message) || "falha no envio"));
    }
  }

  // Cada conta além da principal, no mês: o calculado dela, o saldo do banco
  // (informado ou somado do extrato guardado) e a diferença.
  function situacaoDasOutrasContas(mes) {
    return contasBanco.filter((c) => c.id !== CONTA_BANCARIA_PRINCIPAL).map((c) => {
      const ls = linhasDaContaBancaria(c);
      const linha = ls.find((x) => x.mes === mes);
      const temMovimento = lancamentosDaContaBancaria(lancs, c.id).some((l) => String(l.competencia) === String(mes))
        || movimentosGuardadosDoMes(extratosDaContaBancaria(cfgFin, c.id), mes).length > 0;
      const banco = saldoBancoDaContaNoMes(fechamentos, mes, c.id)
        ?? saldoPeloExtratoDaConta(extratosDaContaBancaria(cfgFin, c.id), mes, c.saldoInicial);
      const calculado = linha ? linha.saldoExtrato : (Number(c.saldoInicial) || 0);
      return { conta: c, temMovimento, banco, calculado, diferenca: banco == null ? null : efCentavos(banco - calculado) };
    });
  }

  async function fecharMes(mes, saldoBanco) {
    // o mês fecha pela conta principal, e só com as outras batendo também
    if (variasContas) {
      const pendentes = situacaoDasOutrasContas(mes).filter((x) => x.temMovimento && x.diferenca !== 0);
      if (pendentes.length) {
        await dialogo.alertar({ titulo: `${efMesPorExtenso(mes)} ainda não fecha`, tipo: "aviso",
          mensagem: pendentes.map((x) => x.diferenca == null
            ? `${x.conta.nome}: traga o extrato do mês ou informe o saldo do banco.`
            : `${x.conta.nome}: diferença de ${efDinheiro(x.diferenca)} entre o banco e o calculado.`).join(" ") });
        return;
      }
    }
    const certosDoMes = mes === mesEmConferencia && conciliacao ? conferidosPeloExtrato(conciliacao) : [];
    const conf = conferenciaDoMes(lancs, mes, { certos: new Set(certosDoMes.map((l) => l.id)) });
    if (conf.pendentes) {
      const seguir = await dialogo.confirmar({
        titulo: `Fechar ${efMesPorExtenso(mes)} com ${conf.pendentes} sem conferir?`,
        mensagem: `O saldo bate com o banco, mas ${efDinheiro(conf.valorPendente)} ainda não foi marcado como conferido. Depois de fechado, o mês não aceita lançamento novo.`,
        confirmar: "Fechar assim mesmo",
      });
      if (!seguir) return;
    }
    // o que casou sem dúvida vai gravado como conferido, junto com o fecho
    if (certosDoMes.length) {
      setOcupado(`Gravando ${certosDoMes.length} conferidos pelo extrato…`);
      try {
        const lote = 400;
        for (let i = 0; i < certosDoMes.length; i += lote) await api.lancamentos.batch(certosDoMes.slice(i, i + lote));
        setOcupado("");
      } catch (e) {
        setOcupado("");
        setAviso("Não consegui gravar os conferidos: " + ((e && e.message) || "falha no envio") + ". O mês não foi fechado.");
        return;
      }
    }
    // o saldo de cada outra conta fica guardado no fecho, como o da principal
    let comOutras = fechamentos;
    if (variasContas) for (const x of situacaoDasOutrasContas(mes)) if (x.temMovimento && x.banco != null) comOutras = comSaldoBancoDaConta(comOutras, mes, x.conta.id, x.banco);
    await guardarFechamentos({ ...comOutras, [mes]: { ...(comOutras[mes] || {}), saldoBanco: Number(saldoBanco) || 0, fechadoEm: new Date().toISOString() } });
    if (certosDoMes.length && onReload) await onReload();
    setAviso(`${efMesPorExtenso(mes)} fechado.`);
  }

  async function reabrirMes(mes) {
    const ok = await dialogo.confirmar({
      titulo: `Reabrir ${efMesPorExtenso(mes)}?`,
      mensagem: "O mês volta a aceitar lançamento. O saldo do banco que você informou fica guardado.",
      confirmar: "Reabrir",
    });
    if (!ok) return;
    const reg = fechamentos[mes] || {};
    await guardarFechamentos({ ...fechamentos, [mes]: { ...reg, fechadoEm: "" } });
    setAviso(`${efMesPorExtenso(mes)} reaberto.`);
  }

  // Importação: vai direto pelo lote, sem passar pelo save() normal — o
  // save compara o que mudou e mandaria os milhares de lançamentos um a um.
  async function importar() {
    if (!lido || !lido.resumo.prontos) return;
    const prontos = lido.itens.filter((i) => !i.erros.length)
      .map((i) => lancamentoDaColagem(i, `imp_${Date.now().toString(36)}_${i.linha}`));
    const emMesFechado = prontos.filter((l) => mesEstaFechado(l.competencia, fechamentos));
    if (emMesFechado.length) {
      setAviso(`${emMesFechado.length} linhas caem em meses já fechados e não podem entrar. Reabra o mês em Fechamento, ou tire essas linhas do arquivo.`);
      return;
    }
    setOcupado(`Importando ${prontos.length} lançamentos…`);
    setAviso("");
    try {
      const lote = 400;
      for (let i = 0; i < prontos.length; i += lote) {
        await api.lancamentos.batch(prontos.slice(i, i + lote));
        setOcupado(`Importando… ${Math.min(i + lote, prontos.length)} de ${prontos.length}`);
      }
      setTexto(""); setLido(null);
      setOcupado("");
      setAviso(`${prontos.length} lançamentos importados.`);
      if (onReload) await onReload();
      setAba("extrato");
    } catch (e) {
      setOcupado("");
      setAviso("Não consegui importar: " + ((e && e.message) || "falha no envio"));
    }
  }

  const ultimo = linhas[linhas.length - 1];
  const fechados = linhas.filter((l) => l.mes <= "2026-08");
  const u12 = fechados.slice(-12);
  const media = (f) => (u12.length ? u12.reduce((s, m) => s + (f(m) || 0), 0) / u12.length : 0);

  const desenharForm = () => (
    <div style={{ marginBottom: 14 }}><FormLancamentoEscritorio fechamentos={fechamentos} clientes={(data || {}).clientes || []}
            nomeEscritorio={(((data || {}).escritorio || {}).nome || "").trim()}
            obras={(data || {}).obras || []} lancamentos={lancs}
            prestadores={((data || {}).fornecedores || []).filter((x) => x && x.ativo !== false)}
            insumos={((data || {}).materiais || []).filter((x) => x && x.ativo !== false)}
            cartoes={cartoesDoEscritorio(data)} contasBancarias={contasBanco}
            aoCadastrarInsumo={(campos) => typeof cadastrarInsumoNoCatalogo === "function"
              ? cadastrarInsumoNoCatalogo(data, save, campos) : null}
            aoCriarPrestador={criarPrestadorDoLancamento}
            aoCriarCliente={criarClienteDoLancamento}
            inicial={form} aoSalvar={salvarLancamento} aoCancelar={() => setForm(null)} /></div>
  );
  return (
    <div style={S.wrap}>
      {!vista && (
        <div style={S.abas}>
          {[["extrato", "Extrato"], ["base", `Base de dados (${lancs.length})`], ["pagar", "A pagar"], ["cartoes", "Cartões"], ["importar", "Importar"]].map(([k, r]) => (
            <button key={k} style={S.aba(aba === k)} onClick={() => setAba(k)}>{r}</button>
          ))}
        </div>
      )}

      {vista === "resumo" && (
        <PainelFinanceiroEscritorio
          dadosDoPainel={data}
          lancs={lancs} linhas={linhas} fechamentos={fechamentos}
          aoReceberParcela={receberParcelaDeProjeto}
          filtro={filtro} aoFiltrar={setFiltro}
          aoIr={(destino, mes) => {
            if (mes) setMesFecho(mes);
            if (aoIrPara) aoIrPara(destino); else setAba(destino);
          }} />
      )}

      {vista === "fechamento" && (
        <FechamentoEscritorioTela
          lancs={modoTodas ? lancs : lancsDaConta} linhas={modoTodas ? linhasDoFecho : linhasDaConta} fechamentos={fechamentos}
          contas={{ lista: contasBanco, atual: modoTodas ? { id: EF_TODAS_AS_CONTAS, nome: "Tudo" } : contaAtual,
            aoTrocar: trocarContaDoFecho, aoSalvar: salvarContaBancaria, todas: unificavel,
            outras: variasContas ? situacaoDasOutrasContas(mesEmConferencia) : [] }}
          unificado={modoTodas && meiosDoMes ? {
            ...meiosDoMes, faturas: unificada.faturas, pendentes,
            nomeDoMeio, aoGuardarSaldo: guardarSaldoDaConta, aoFecharFatura: perm.podeEditar ? fecharFaturaDoMes : null, aoAjustarParcela: perm.podeEditar ? ajustarParcelaDaFatura : null,
            aoDestinar: destinarPendente, aoDescartar: descartarPendente,
            cartoes: cartoesAtivos,
            aoAbrirChecklist: () => { setAviso(""); setEntradaDoMes(true); },
          } : null}
          mes={mesEmConferencia} aoTrocarMes={setMesFecho}
          aoMarcar={marcarConferido} aoMarcarTodos={marcarMesInteiro}
          aoFechar={fecharMes} aoReabrir={reabrirMes} ocupado={ocupado}
          aoGuardarAplicacao={ehPrincipal || modoTodas ? (mes, v) => guardarFechamentos(comSaldoAplicacao(fechamentos, mes, v)).catch(console.error) : null}
          aoGuardarBanco={(mes, v) => guardarFechamentos(comSaldoBancoDaConta(fechamentos, mes, contaAtual.id, v)).catch(console.error)}
          aoLancarRendimento={ehPrincipal || modoTodas ? lancarRendimento : null}
          aoLancarIrAplicacao={ehPrincipal || modoTodas ? lancarIrDaAplicacao : null}
          contasDoMes={ehPrincipal || modoTodas ? contasDoMesParaTela() : null}
          jurosInvestidores={ehPrincipal || modoTodas ? { itens: jurosDosInvestidoresAReservar((data || {}).clientes || [], lancs, mesEmConferencia),
            reservar: perm.podeEditar ? reservarJurosDosInvestidores : null } : null}
          extrato={{
            arrastando: arrastandoExtrato, setArrastando: setArrastandoExtrato,
            origem: modoTodas ? "" : origemExtrato, entrada: entradaExtrato,
            receber: modoTodas ? (f) => receberArquivosTodos([f]) : receberExtrato,
            receberVarios: modoTodas ? receberArquivosTodos : null,
            mapa: mapaExtrato, corrigir: corrigirColuna, resultado: conciliacao,
            lancar: lancarDoExtrato, marcarCasados: marcarCasadosDoExtrato, confirmarPar: confirmarParDoExtrato, descartar: marcarForaDoBanco, voltarAoBanco: voltarParaOBanco, excluir: perm.podeExcluir ? excluirLancamento : null,
            guardado: !modoTodas && !arquivoServe && guardadoDoMes ? guardadoDoMes : null,
            saldoLido: modoTodas ? null : saldoLidoDoExtrato,
            checagem: modoTodas ? (unificada ? unificada.checagem : null)
              : movimentosExtrato ? checagemDebitoCredito(movimentosExtrato, lancsDaConta, mesEmConferencia) : null,
            fila: {
              mes: mesEmConferencia,
              titular,
              transferir: variasContas ? transferirDoExtrato : null,
              parTransferencia: variasContas ? (m) => (m && m._cartao ? null
                : daMemoDaFila("par", m, () => parDaTransferencia(m, contaDaLinha(m), contasBanco, cfgFin, lancs, titular))) : null,
              transferirPar: transferirComPar,
              transferirPares: transferirVariosComPar,
              outrasContas: contasBanco.filter((c) => c.id !== contaAtual.id),
              outrasContasDe: (m) => contasBanco.filter((c) => c.id !== contaDaLinha(m)),
              // no "Tudo", cada linha mostra de onde veio
              meioDaLinha: modoTodas ? (m) => (m && m._meio ? { nome: nomeDoMeio(m._meio), cartao: !!m._cartao } : null) : null,
              inicial: inicialDaLinha,
              sugestao: (m) => daMemoDaFila("sugestao", m, () => sugestaoDaLinha(m)),
              lancar: lancarLinhaDoExtrato,
              rapido: (m) => daMemoDaFila("rapido", m, () => rapidoDaLinha(m)),
              escolher: (m, op) => {
                if (!m || m._cartao || !op) return null;
                const sug = daMemoDaFila("sugestao", m, () => sugestaoDaLinha(m)) || {};
                const r = lancamentoRapidoDoExtrato(m, mesEmConferencia, { campos: { ...(sug.campos || {}), ...(op.campos || {}) }, de: op.de, daObra: op.daObra },
                  fechamentos, (data || {}).obras || [], lancs);
                return r && r.lancamento ? { lancamento: { ...r.lancamento, ...marcaDaLinha(m) } } : r;
              },
              lancarVarias: lancarVariasDoExtrato,
              lancarSugeridas: lancarSugeridasDoExtrato,
              naoE: naoELancamento,
              formProps: {
                fechamentos, clientes: (data || {}).clientes || [], obras: (data || {}).obras || [], lancamentos: lancs,
                nomeEscritorio: (((data || {}).escritorio || {}).nome || "").trim(),
                prestadores: ((data || {}).fornecedores || []).filter((x) => x && x.ativo !== false),
                insumos: ((data || {}).materiais || []).filter((x) => x && x.ativo !== false),
                cartoes: cartoesDoEscritorio(data), contasBancarias: contasBanco,
                aoCadastrarInsumo: (campos) => typeof cadastrarInsumoNoCatalogo === "function" ? cadastrarInsumoNoCatalogo(data, save, campos) : null,
                aoCriarPrestador: criarPrestadorDoLancamento,
                aoCriarCliente: criarClienteDoLancamento,
              },
            },
          }} />
      )}

      {vista === "fechamento" && entradaDoMes && modoTodas && meiosDoMes && (
        <EntradaDosExtratos mes={mesEmConferencia} contas={contasBanco} receber={receberArquivosTodos} ocupado={ocupado} aviso={aviso}
          unificado={{ ...meiosDoMes, pendentes, cartoes: cartoesAtivos, aoDestinar: destinarPendente, aoDescartar: descartarPendente }}
          aoFechar={() => setEntradaDoMes(false)} />
      )}

      {aviso && <div style={{ fontSize: 12.5, color: "#0474f4" }}>{aviso}</div>}

      {!["resumo", "fechamento"].includes(vista) && aba === "extrato" && (
        <>
          {!lancs.length ? (
            <div style={{ ...S.card, textAlign: "center", color: "#6b7280", fontSize: 13 }}>
              Nenhum lançamento ainda. Traga o histórico pela aba <strong>Importar</strong>, ou lance o primeiro em Lançamentos.
            </div>
          ) : (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12 }}>
                {[["Saldo do extrato", efDinheiro((saldosDoPeDoExtrato(linhas, fechamentos)[ultimo.mes] || { banco: ultimo.saldoExtrato }).banco), `conta corrente · ${ultimo.mes}`],
                  ["Receitas — média 12m", efDinheiro(media((m) => m.grupos.receitas || 0)), "projetos, gestão, comissões"],
                  ["Despesas — média 12m", efDinheiro(media((m) => m.grupos.despesas || 0)), "custo do escritório"],
                  ["Resultado — média 12m", efDinheiro(media((m) => m.saldoEscritorio || 0)), "antes das retiradas"]].map(([r, n, p]) => (
                  <div key={r} style={S.card}>
                    <div style={{ fontSize: 10.5, textTransform: "uppercase", letterSpacing: .5, color: "#6b7280" }}>{r}</div>
                    <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4, fontVariantNumeric: "tabular-nums" }}>{n}</div>
                    <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 2 }}>{p}</div>
                  </div>
                ))}
              </div>
              <ExtratoEscritorioQuadro linhas={linhas} ano={anoAtual} aoTrocarAno={setAno} fechamentos={fechamentos}
                lancamentos={lancs} clientes={(data || {}).clientes || []}
                aoReclassificar={perm.podeEditar ? reclassificarDoQuadro : null} />
            </>
          )}
        </>
      )}

      {!["resumo", "fechamento"].includes(vista) && aba === "base" && (
        <div style={{ ...S.card, minWidth: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: "#111827" }}>Base de dados</div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, flexWrap: "wrap", marginTop: 2, marginBottom: 14 }}>
            <div style={{ fontSize: 12, color: "#4b5563" }}>Todos os lançamentos do escritório, uma linha por transação · o item a item das notas fica na base de cada obra</div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {perm.podeEditar && !form && !padronizando && (() => {
                const n = gruposDeFornecedoresForaDoPadrao(lancs, (data || {}).fornecedores || [], { nomeEscritorio: (((data || {}).escritorio || {}).nome || "").trim() }).length;
                return n > 0 ? <button data-vk-abrir-padronizar style={S.btnSec} onClick={() => setPadronizando(true)}>Padronizar fornecedores ({n})</button> : null;
              })()}
              {perm.podeEditar && !form && (
                <button style={S.btn} onClick={() => setForm({})}>+ Novo lançamento</button>
              )}
            </div>
          </div>
          {padronizando && perm.podeEditar && (
            <PadronizarFornecedores lancamentos={lancs} fornecedores={(data || {}).fornecedores || []} ocupado={ocupado}
              nomeEscritorio={(((data || {}).escritorio || {}).nome || "").trim()}
              aoAplicar={aplicarPadronizacaoDeFornecedores} aoFechar={() => setPadronizando(false)} />
          )}
          {form && desenharForm()}
          {vendoComprovante && typeof VisorProposta === "function" && (
            <VisorProposta anexo={vendoComprovante} aoFechar={() => setVendoComprovante(null)} />
          )}
          <BaseDeDados obras={(data || {}).obras || []} clientes={(data || {}).clientes || []}
            prestadores={(data || {}).fornecedores || []}
            insumos={typeof insumosDoCatalogo === "function" ? insumosDoCatalogo(data) : []}
            lancamentos={lancamentosDaBase} doEscritorio meioDoLancamento={meioDoLancamento}
            acoes={{
              // a compra da fatura é uma parte dela: editar e excluir agem na fatura
              editar: perm.podeEditar ? (l) => { if ((l.origem || {}).tipo === "aPagarConta") { irParaAPagar(); return; } if ((l.origem || {}).tipo === "aPagarObra") { avisarAPagarDaObra(); return; } const x = faturaDaParte(l); if (!x) { avisarCompraDaObra(); return; } setForm(x); if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" }); } : null,
              excluir: perm.podeExcluir ? (l) => { if ((l.origem || {}).tipo === "aPagarConta") { irParaAPagar(); return; } if ((l.origem || {}).tipo === "aPagarObra") { avisarAPagarDaObra(); return; } const x = faturaDaParte(l); if (!x) { avisarCompraDaObra(); return; } excluirLancamento(x); } : null,
              verPapel: (a) => setVendoComprovante(a),
            }}
            completar={perm.podeEditar !== false ? { data, save, quem: typeof nomeDeQuem === "function" ? nomeDeQuem(perm && perm.usuario) : "" } : null}
            isMobile={typeof window !== "undefined" && window.innerWidth < 768} nomeDoArquivo="base de dados" />
        </div>
      )}

      {!["resumo", "fechamento"].includes(vista) && aba === "pagar" && (
        <>
          {form && desenharForm()}
          <ContasAPagarEscritorio itens={aPagarDoEscritorio(cfgFin)} faturas={faturasAPagar} contasBancarias={contasBanco}
            podeEditar={!!perm.podeEditar} aoGuardar={guardarAPagar}
            aoNova={form ? null : () => { setAviso(""); setForm({ formaPagamento: "parcelado", contaBanco: "sim", parcelas: 2,
              primeiroVencimento: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10) }); }} />
        </>
      )}

      {!["resumo", "fechamento"].includes(vista) && aba === "cartoes" && (
        <CartoesEscritorio data={data} save={save} isMobile={typeof window !== "undefined" && window.innerWidth < 768}
          podeEditar={!!perm.podeEditar} dialogo={dialogo}
          quem={typeof nomeDeQuem === "function" ? nomeDeQuem(perm && perm.usuario) : ""} />
      )}

      {!["resumo", "fechamento"].includes(vista) && aba === "importar" && (
        <>
          <div style={{ ...S.card, display: "grid", gap: 10 }}>
            <div style={{ fontSize: 13, fontWeight: 700 }}>Saldo de abertura</div>
            <div style={{ fontSize: 12.5, color: "#4b5563" }}>
              O saldo que a conta do escritório tinha antes do primeiro lançamento. É dele que o extrato parte.
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input style={{ ...S.input, maxWidth: 200 }} inputMode="decimal" defaultValue={saldoAbertura || ""}
                placeholder="0,00" onBlur={(e) => {
                  const v = efNumero(e.target.value) || 0;
                  if (v === saldoAbertura) return;
                  save({ ...data, escritorio: { ...((data || {}).escritorio || {}), financeiro: { ...cfgFin, saldoAbertura: v } } }).catch(console.error);
                }} />
              <span style={{ fontSize: 12, color: "#6b7280" }}>hoje: {efDinheiro(saldoAbertura)}</span>
            </div>
          </div>

          <div style={{ ...S.card, display: "grid", gap: 10 }}>
            <div style={{ fontSize: 13, fontWeight: 700 }}>Trazer a planilha</div>
            <div style={{ fontSize: 12.5, color: "#4b5563", lineHeight: 1.5 }}>
              Arraste o arquivo da planilha aqui — ele acha sozinho a aba da base de dados.
              Se preferir, cole as linhas copiadas do Excel. Nada é gravado antes de você conferir o resumo.
            </div>
            <div
              onDragOver={(e) => { e.preventDefault(); if (!arrastando) setArrastando(true); }}
              onDragLeave={(e) => { if (e.currentTarget === e.target) setArrastando(false); }}
              onDrop={(e) => { e.preventDefault(); receberArquivo(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]); }}
              onClick={() => entradaArquivo.current && entradaArquivo.current.click()}
              style={{
                border: `1.5px dashed ${arrastando ? "#0474f4" : "rgba(38,36,33,0.22)"}`,
                background: arrastando ? "#eef5ff" : "#fff",
                borderRadius: 14, padding: "26px 16px", textAlign: "center", cursor: "pointer",
                transition: "background .12s, border-color .12s",
              }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: arrastando ? "#0474f4" : "#262421" }}>
                {arrastando ? "Pode soltar" : "Arraste a planilha aqui"}
              </div>
              <div style={{ fontSize: 12, color: "#6b7280", marginTop: 4 }}>
                .xlsx, .xlsm ou .csv — ou clique para escolher
              </div>
              {origem && !arrastando && (
                <div style={{ fontSize: 12, color: "#0474f4", marginTop: 8 }}>Li de {origem}</div>
              )}
            </div>
            <input ref={entradaArquivo} type="file" accept=".xlsx,.xlsm,.xltx,.xltm,.csv,.tsv,.txt" style={{ display: "none" }}
              onChange={(e) => { const f = e.target.files && e.target.files[0]; e.target.value = ""; receberArquivo(f); }} />
            <details>
              <summary style={{ fontSize: 12.5, color: "#4b5563", cursor: "pointer" }}>Ou colar as linhas</summary>
              <textarea style={{ ...S.input, minHeight: 130, marginTop: 8, fontFamily: "ui-monospace, monospace", fontSize: 11.5 }}
                value={texto} placeholder="Cole aqui as linhas copiadas do Excel"
                onChange={(e) => { setTexto(e.target.value); setLido(null); setOrigem(""); }} />
            </details>
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
              {ocupado && <span style={{ fontSize: 12, color: "#6b7280", marginRight: "auto" }}>{ocupado}</span>}
              <button style={S.btnSec} onClick={() => { setTexto(""); setLido(null); setOrigem(""); }}>Limpar</button>
              <button style={S.btn} onClick={() => setLido(interpretarColagemEscritorio(texto))}>Conferir</button>
            </div>
          </div>

          {lido && (
            <div style={{ ...S.card, display: "grid", gap: 10 }}>
              <div style={{ fontSize: 12.5 }}>
                <strong>{lido.resumo.total}</strong> linhas lidas ·{" "}
                <strong style={{ color: "#0474f4" }}>{lido.resumo.prontos} prontas</strong>
                {lido.resumo.comErro ? ` · ${lido.resumo.comErro} para revisar` : ""}
                {!lido.cabecalho && <span style={{ color: "#b45309" }}> · não achei o cabeçalho na primeira linha</span>}
              </div>
              {lido.resumo.comErro > 0 && (
                <div style={{ ...S.quadro, maxHeight: 220 }}>
                  <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 12 }}>
                    <tbody>
                      {lido.itens.filter((i) => i.erros.length).slice(0, 50).map((i) => (
                        <tr key={i.linha} style={{ borderTop: "1px solid rgba(38,36,33,0.06)" }}>
                          <td style={{ padding: "6px 10px", color: "#6b7280" }}>linha {i.linha}</td>
                          <td style={{ padding: "6px 10px" }}>{i.descricao || i.fornecedor || "—"}</td>
                          <td style={{ padding: "6px 10px", color: "#b45309" }}>{i.erros.join(" · ")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", alignItems: "center" }}>
                {ocupado && <span style={{ fontSize: 12, color: "#6b7280", marginRight: "auto" }}>{ocupado}</span>}
                <button style={{ ...S.btn, opacity: lido.resumo.prontos && !ocupado ? 1 : .45 }}
                  disabled={!lido.resumo.prontos || !!ocupado} onClick={importar}>
                  Importar {lido.resumo.prontos} lançamentos
                </button>
              </div>
              <div style={{ fontSize: 11.5, color: "#6b7280" }}>
                As linhas para revisar não são gravadas. O histórico entra como está: as regras novas valem para o que você lançar daqui em diante.
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ── Configuração → Plano de contas ──────────────────────────────
// Três planos: o do escritório (receitas, despesas, sócios, reservas), o de
// empreendimento e o de gestão de obra. Empreendimento e gestão têm duas
// partes: as contas da obra (contas a pagar, Físico-Financeiro) — o
// empreendimento com terreno e venda de unidades, a gestão sem — e as do
// extrato do escritório. Criar, criar subconta, renomear, ordenar
// arrastando e desativar.
function PlanoDeContasConfig({ data, save, podeEditar }) {
  const S = EF_ESTILO;
  const [aba, setAba] = useState("escritorio");
  const [nova, setNova] = useState(null);             // { chaveForm, area, tipo, grupo, pai?, nome, erro }
  const [renomeando, setRenomeando] = useState(null); // { id, area, nome, erro }
  const [verInativas, setVerInativas] = useState(true);
  const [arrasto, setArrasto] = useState(null);       // { area, chave, id, irmaos, sobre }
  const arrastoRef = useRef(null);
  arrastoRef.current = arrasto;
  const esc = (data || {}).escritorio || {};
  const cfg = esc.planoContas || {};
  if (typeof aplicarPlanoDeContas === "function") aplicarPlanoDeContas(cfg);
  const planoObra = typeof PLANO_CONTAS !== "undefined" ? PLANO_CONTAS : [];
  const gruposDaObra = typeof GRUPOS_PL !== "undefined" ? GRUPOS_PL : [];
  const gravar = (novoCfg) => {
    aplicarPlanoDeContas(novoCfg);
    return save({ ...data, escritorio: { ...esc, planoContas: novoCfg } }).catch(console.error);
  };
  useEffect(() => {
    if (!arrasto) return undefined;
    const mover = (e) => {
      const a = arrastoRef.current; if (!a) return;
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const linha = el && el.closest ? el.closest("[data-vk-conta-plano]") : null;
      const id = linha && linha.getAttribute("data-vk-conta-plano");
      if (id && linha.getAttribute("data-vk-chave") === a.chaveDom && id !== a.sobre) setArrasto({ ...a, sobre: id });
      if (e.cancelable) e.preventDefault();
    };
    const soltar = () => {
      const a = arrastoRef.current; setArrasto(null);
      if (!a || !a.sobre || a.sobre === a.id) return;
      const de = a.irmaos.indexOf(a.id), para = a.irmaos.indexOf(a.sobre);
      const resto = a.irmaos.filter((x) => x !== a.id);
      resto.splice(resto.indexOf(a.sobre) + (de < para ? 1 : 0), 0, a.id);
      gravar(contasReordenadasNoPlano(cfg, a.area, a.chave, resto).cfg);
    };
    window.addEventListener("pointermove", mover, { passive: false });
    window.addEventListener("pointerup", soltar);
    window.addEventListener("pointercancel", soltar);
    return () => { window.removeEventListener("pointermove", mover); window.removeEventListener("pointerup", soltar); window.removeEventListener("pointercancel", soltar); };
  }, [!!arrasto]);
  function criar() {
    const r = contaNovaNoPlano(cfg, nova.area, { nome: nova.nome, grupo: nova.grupo, ...(nova.pai ? { pai: nova.pai } : {}), ...(nova.tipo ? { tipo: nova.tipo } : {}) });
    if (r.erro) { setNova({ ...nova, erro: r.erro }); return; }
    gravar(r.cfg); setNova(null);
  }
  function renomear() {
    const r = contaRenomeadaNoPlano(cfg, renomeando.area, renomeando.id, renomeando.nome);
    if (r.erro) { setRenomeando({ ...renomeando, erro: r.erro }); return; }
    gravar(r.cfg); setRenomeando(null);
  }
  async function excluir(area, c) {
    const uso = usoDaContaNoPlano(data, area, c.id);
    const r0 = contaExcluidaNoPlano(cfg, area, c.id, uso);
    if (r0.erro) { dialogo.alertar({ titulo: "Não dá para excluir", tipo: "aviso", mensagem: r0.erro }); return; }
    const ok = await dialogo.confirmar({ titulo: "Excluir a conta?", confirmar: "Excluir", destrutivo: true,
      mensagem: `${c.nome}. Ela não tem lançamentos e sai do plano de contas.` });
    if (ok) gravar(r0.cfg);
  }
  const btn = { ...(S.btnSec || {}), padding: "4px 10px", fontSize: 12 };
  const inp = { ...(S.input || {}), width: "100%" };
  const nomeTipo = { empreendimento: "Empreendimento", gestao: "Gestão de obra" };

  // Um grupo do plano. `area`: "obra" (contas da obra, num `tipo`) ou a área
  // do escritório ("escritorio", "empreendimentos", "gestao").
  const grupo = (area, g, tipo) => {
    const ehObra = area === "obra";
    const plano = ehObra ? planoObra : PLANO_CONTAS_ESCRITORIO;
    const valeAqui = (c) => !ehObra || (c.tipos || ["empreendimento", "gestao"]).indexOf(tipo) >= 0;
    const desativada = (c) => !!(c.inativa || (ehObra && (c.inativaEm || []).indexOf(tipo) >= 0));
    const contas = plano.filter((c) => c && c.grupo === g && !c.interna && valeAqui(c) && (verInativas || !desativada(c)));
    const chaveForm = area + ":" + (tipo || "") + ":" + g;
    const titulo = ehObra ? ((gruposDaObra.find((y) => y.id === g) || {}).titulo || g) : ((grupoEscritorio(g) || {}).titulo || g);
    return (
      <div key={chaveForm} data-vk-grupo-plano={g} data-vk-area-grupo={area + (tipo ? ":" + tipo : "")} style={{ border: "1px solid rgba(38,36,33,0.12)", borderRadius: 12, overflow: "hidden" }}>
        <div style={{ display: "flex", gap: 8, alignItems: "center", padding: "8px 12px", background: "#fafafa" }}>
          <span style={{ flex: 1, fontSize: 11, fontWeight: 700, color: "#4b5563", letterSpacing: .4, textTransform: "uppercase" }}>{titulo}</span>
          {podeEditar && !(nova && nova.chaveForm === chaveForm && !nova.pai) && (
            <button type="button" data-vk-nova-conta-plano={g} style={btn} onClick={() => { setRenomeando(null); setNova({ chaveForm, area, tipo, grupo: g, nome: "", erro: "" }); }}>+ Conta</button>
          )}
        </div>
        {nova && nova.chaveForm === chaveForm && !nova.pai && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", padding: "8px 12px", borderTop: "1px solid rgba(38,36,33,0.07)", background: "#f7fbff" }}>
            <input data-vk-nome-conta-nova="1" autoFocus style={{ ...inp, flex: "1 1 220px", width: "auto" }} value={nova.nome} placeholder="Digite o nome da conta"
              onChange={(e) => setNova({ ...nova, nome: e.target.value, erro: "" })} onKeyDown={(e) => { if (e.key === "Enter") criar(); }} />
            <button type="button" data-vk-criar-conta="1" style={{ ...(S.btn || {}), padding: "7px 14px", fontSize: 12.5 }} onClick={criar}>Criar</button>
            <button type="button" style={{ ...btn, padding: "7px 14px" }} onClick={() => setNova(null)}>Cancelar</button>
            {nova.erro && <div style={{ flexBasis: "100%", fontSize: 12, color: "#b91c1c" }}>{nova.erro}</div>}
          </div>
        )}
        {contas.map((c) => {
          const aqui = renomeando && renomeando.id === c.id;
          const chave = c.pai ? "pai:" + c.pai : g;
          const chaveDom = chaveForm + "|" + chave;
          const irmaos = plano.filter((x) => x && x.grupo === g && !x.interna && valeAqui(x) && (c.pai ? x.pai === c.pai : !x.pai)).map((x) => x.id);
          const arrastando = arrasto && arrasto.id === c.id;
          const alvo = arrasto && arrasto.chaveDom === chaveDom && arrasto.sobre === c.id && arrasto.id !== c.id;
          const desce = alvo && arrasto.irmaos.indexOf(arrasto.id) < arrasto.irmaos.indexOf(c.id);
          const off = desativada(c);
          const outros = ehObra ? (c.tipos || []).filter((t) => t !== tipo) : [];
          return (
            <Fragment key={c.id}>
              <div data-vk-conta-plano={c.id} data-vk-chave={chaveDom} style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center",
                padding: c.pai ? "6px 12px 6px 34px" : "7px 12px", background: arrastando ? "#eef5ff" : c.pai ? "#fcfcfd" : "#fff",
                borderTop: alvo && !desce ? "2px solid #0474f4" : "1px solid rgba(38,36,33,0.07)",
                borderBottom: alvo && desce ? "2px solid #0474f4" : "none", opacity: off ? 0.55 : 1, userSelect: arrasto ? "none" : "auto" }}>
                {podeEditar && !aqui && (
                  <span data-vk-arrastar-conta={c.id} title="Arraste para ordenar"
                    onPointerDown={(e) => { e.preventDefault(); setArrasto({ area, chave, chaveDom, id: c.id, irmaos, sobre: c.id }); }}
                    style={{ cursor: "grab", touchAction: "none", color: "#9ca3af", fontSize: 14, lineHeight: 1, padding: "4px 2px", userSelect: "none" }}>⋮⋮</span>
                )}
                {aqui ? (
                  <>
                    <input data-vk-renomear-campo="1" autoFocus style={{ ...inp, flex: "1 1 220px", width: "auto" }} value={renomeando.nome}
                      onChange={(e) => setRenomeando({ ...renomeando, nome: e.target.value, erro: "" })} onKeyDown={(e) => { if (e.key === "Enter") renomear(); }} />
                    <button type="button" data-vk-salvar-nome="1" style={{ ...(S.btn || {}), padding: "6px 12px", fontSize: 12.5 }} onClick={renomear}>Salvar</button>
                    <button type="button" style={{ ...btn, padding: "6px 12px" }} onClick={() => setRenomeando(null)}>Cancelar</button>
                    {renomeando.erro && <div style={{ flexBasis: "100%", fontSize: 12, color: "#b91c1c" }}>{renomeando.erro}</div>}
                  </>
                ) : (
                  <>
                    <span style={{ flex: "1 1 140px", minWidth: 0, fontSize: c.pai ? 12.5 : 13, color: c.pai ? "#374151" : "#111827" }}>
                      {c.pai ? <><span style={{ color: "#9ca3af" }}>↳ </span>{c.nomeProprio || c.nome}</> : c.nome}
                      {c.nova && <span style={{ fontSize: 10.5, marginLeft: 6, padding: "1px 7px", borderRadius: 999, background: "#eef5ff", color: "#0474f4" }}>criada</span>}
                      {off && <span style={{ fontSize: 10.5, marginLeft: 6, padding: "1px 7px", borderRadius: 999, background: "#f3f4f6", color: "#4b5563" }}>desativada</span>}
                      {outros.length > 0 && <span title="O nome é o mesmo nos dois planos" style={{ fontSize: 10.5, marginLeft: 6, color: "#9ca3af" }}>também em {outros.map((t) => nomeTipo[t]).join(", ")}</span>}
                    </span>
                    {podeEditar && (
                      <span style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
                        {!c.pai && <button type="button" data-vk-nova-subconta={c.id} style={btn} title="Criar uma subconta dentro desta"
                          onClick={() => { setRenomeando(null); setNova({ chaveForm, area, tipo, grupo: g, pai: c.id, nome: "", erro: "" }); }}>+ Sub</button>}
                        <button type="button" data-vk-renomear-conta={c.id} style={btn} onClick={() => { setNova(null); setRenomeando({ id: c.id, area, nome: c.pai ? (c.nomeProprio || c.nome) : c.nome, erro: "" }); }}>Renomear</button>
                        <button type="button" data-vk-excluir-conta={c.id} style={{ ...btn, color: "#b91c1c" }} onClick={() => excluir(area, c)}>Excluir</button>
                        {off
                          ? <button type="button" data-vk-reativar-conta={c.id} style={btn} onClick={() => gravar(contaAtivadaNoPlano(cfg, area, c.id, true, ehObra ? tipo : undefined).cfg)}>Reativar</button>
                          : <button type="button" data-vk-desativar-conta={c.id} style={{ ...btn, color: "#b91c1c" }} onClick={() => gravar(contaAtivadaNoPlano(cfg, area, c.id, false, ehObra ? tipo : undefined).cfg)}>Desativar</button>}
                      </span>
                    )}
                  </>
                )}
              </div>
              {nova && nova.pai && nova.chaveForm === chaveForm && (() => {
                const filhas = contas.filter((x) => x.pai === nova.pai);
                const ultima = filhas.length ? filhas[filhas.length - 1].id : nova.pai;
                if (ultima !== c.id) return null;
                return (
                  <div data-vk-form-subconta="1" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", padding: "8px 12px 8px 34px", borderTop: "1px solid rgba(38,36,33,0.07)", background: "#f7fbff" }}>
                    <span style={{ fontSize: 12, color: "#4b5563", flexBasis: "100%" }}>Subconta de <b>{(plano.find((x) => x.id === nova.pai) || {}).nome}</b></span>
                    <input data-vk-nome-subconta="1" autoFocus style={{ ...inp, flex: "1 1 200px", width: "auto" }} value={nova.nome} placeholder="Digite o nome da subconta"
                      onChange={(e) => setNova({ ...nova, nome: e.target.value, erro: "" })} onKeyDown={(e) => { if (e.key === "Enter") criar(); }} />
                    <button type="button" data-vk-criar-subconta="1" style={{ ...(S.btn || {}), padding: "7px 14px", fontSize: 12.5 }} onClick={criar}>Criar</button>
                    <button type="button" style={{ ...btn, padding: "7px 14px" }} onClick={() => setNova(null)}>Cancelar</button>
                    {nova.erro && <div style={{ flexBasis: "100%", fontSize: 12, color: "#b91c1c" }}>{nova.erro}</div>}
                  </div>
                );
              })()}
            </Fragment>
          );
        })}
        {!contas.length && <div style={{ padding: "8px 12px", fontSize: 12, color: "#6b7280", borderTop: "1px solid rgba(38,36,33,0.07)" }}>Nenhuma conta neste grupo.</div>}
      </div>
    );
  };
  const secao = (titulo, texto, filhos) => (
    <div style={{ display: "grid", gap: 10 }}>
      <div>
        <div style={{ fontSize: 13.5, fontWeight: 700, color: "#111827" }}>{titulo}</div>
        {texto && <div style={{ fontSize: 12, color: "#4b5563", marginTop: 2 }}>{texto}</div>}
      </div>
      {filhos}
    </div>
  );
  const gruposDaObraNoTipo = (tipo) => EF_GRUPOS_DO_PLANO.obra.filter((g) => tipo === "empreendimento" || g !== "terreno");
  const abas = [["escritorio", "Escritório"], ["empreendimento", "Empreendimento"], ["gestao", "Gestão de obra"]];
  return (
    <div data-vk-plano-contas="1" style={{ display: "grid", gap: 16 }}>
      <div>
        <div style={{ fontSize: 16, fontWeight: 700, color: "#111827" }}>Plano de contas</div>
        <div style={{ fontSize: 12.5, color: "#4b5563", marginTop: 2 }}>
          Um plano para o escritório, um para empreendimento e um para gestão de obra. Crie contas e subcontas, troque nomes,
          arraste pelo ⋮⋮ para ordenar e desative as que não usa — conta desativada some das listas de escolha, e o que já foi lançado nela continua como está.
        </div>
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
        {abas.map(([v, r]) => (
          <button key={v} type="button" data-vk-area-plano={v} onClick={() => { setAba(v); setNova(null); setRenomeando(null); }}
            style={{ fontFamily: "inherit", fontSize: 12.5, padding: "6px 12px", borderRadius: 999, cursor: "pointer",
              border: `1px solid ${aba === v ? "#0474f4" : "rgba(38,36,33,0.16)"}`, background: aba === v ? "#eef5ff" : "#fff",
              color: aba === v ? "#0474f4" : "#4b5563", fontWeight: aba === v ? 600 : 500 }}>{r}</button>
        ))}
        <label style={{ marginLeft: "auto", display: "flex", gap: 6, alignItems: "center", fontSize: 12, color: "#4b5563" }}>
          <input type="checkbox" checked={verInativas} onChange={(e) => setVerInativas(e.target.checked)} /> mostrar desativadas
        </label>
      </div>
      {aba === "escritorio" && secao("Escritório", "Receitas, despesas, sócios e reservas do escritório.",
        EF_GRUPOS_DO_PLANO.escritorio.map((g) => grupo("escritorio", g)))}
      {aba === "empreendimento" && (
        <>
          {secao("Contas da obra do empreendimento", "As contas de cada obra de empreendimento (contas a pagar, Físico-Financeiro, Resultado): terreno, construção, venda das unidades.",
            gruposDaObraNoTipo("empreendimento").map((g) => grupo("obra", g, "empreendimento")))}
          {secao("No extrato do escritório", "Como o empreendimento aparece no extrato: vendas, aportes e o investido. As contas da obra chegam aqui pelo grupo.",
            EF_GRUPOS_DO_PLANO.empreendimentos.map((g) => grupo("empreendimentos", g)))}
        </>
      )}
      {aba === "gestao" && (
        <>
          {secao("Contas da obra de gestão", "As contas de cada obra de cliente (gestão de obra): sem terreno nem venda de unidade.",
            gruposDaObraNoTipo("gestao").map((g) => grupo("obra", g, "gestao")))}
          {secao("No extrato do escritório", "O dinheiro do cliente que passa pela conta do escritório na gestão.",
            EF_GRUPOS_DO_PLANO.gestao.map((g) => grupo("gestao", g)))}
        </>
      )}
    </div>
  );
}
