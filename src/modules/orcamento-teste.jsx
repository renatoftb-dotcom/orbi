// ═══════════════════════════════════════════════════════════════
// MÓDULO ORÇAMENTO VICKE
// ═══════════════════════════════════════════════════════════════
// Fluxo de componentes:
//   TesteOrcamento           (aba de testes do app)
//   └─ FormOrcamentoProjetoTeste   (form principal: define params, etapas, pagamento)
//      └─ PropostaPreview          (preview interativo da proposta)
//         └─ buildPdf() [resultado-pdf.jsx]  (gera PDF com _preview como espelho)
//
// Convenções importantes:
//  - engAtiva = incluiEng && (!temIsoladas || idsIsolados.has(5))
//    ↳ reflete toggle de engenharia + isolamento de etapas
//  - _preview: objeto passado do preview pro PDF com valores já calculados
//    ↳ PDF sempre prioriza P.xxx antes de recalcular (evita divergências)
//  - Cascata circular de %: ao editar uma etapa isolada, ajusta a PRÓXIMA
//    na ordem circular; se é a última, ajusta a primeira.
//  - Inputs numéricos usam o helper NumInput (estado local, commit no blur)
//    para evitar perda de foco durante redistribuição de percentuais.
// ═══════════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════════════
// Helpers top-level de pluralização de cômodos (usados em múltiplos lugares)
// Constantes fora dos componentes: não recriam a cada render
// ═══════════════════════════════════════════════════════════════
const PLURAIS_IRREG = {
  "Sala TV": "salas TV",
  "Sala de jantar": "salas de jantar",
  "Hall de entrada": "halls de entrada",
  "Área de lazer": "áreas de lazer",
  "Lavabo Lazer": "lavabos lazer",
  "Closet Suíte": "closets suíte",
  "Suíte Master": "suítes master",
  "Suíte": "suítes",
  "WC": "WCs",
  "Dormitório": "dormitórios",
  "Escritório": "escritórios",
  "Depósito": "depósitos",
  "Lavabo": "lavabos",
  "Garagem": "garagens",
  "Cozinha": "cozinhas",
  "Lavanderia": "lavanderias",
  "Piscina": "piscinas",
  "Sauna": "saunas",
  "Academia": "academias",
  "Brinquedoteca": "brinquedotecas",
  "Louceiro": "louceiros",
  "Living": "livings",
  "Closet": "closets",
  "Escada": "escadas",
};
const GENERO_AMB = {
  "Garagem":"f","Hall de entrada":"m","Sala TV":"f","Sala de jantar":"f","Living":"m",
  "Cozinha":"f","Lavanderia":"f","Depósito":"m","Lavabo":"m","Escritório":"m",
  "Área de lazer":"f","Piscina":"f","Lavabo Lazer":"m","Sauna":"f","Academia":"f",
  "Brinquedoteca":"f","Louceiro":"m","Dormitório":"m","Closet":"m","WC":"m",
  "Suíte":"f","Closet Suíte":"m","Suíte Master":"f","Escada":"f",
  "Quadra poliesportiva":"f",
};
const NUM_EXT_MASC = ["","um","dois","três","quatro","cinco","seis","sete","oito","nove","dez"];
const NUM_EXT_FEM  = ["","uma","duas","três","quatro","cinco","seis","sete","oito","nove","dez"];

// Formata "N nome" — número por extenso até 10, algarismo acima; pluraliza nome
// Casos especiais: "Garagem" vira "vaga de garagem" / "vagas de garagem"
function formatComodo(nome, qtd) {
  const plural = qtd > 1;
  if (nome === "Garagem") {
    const ext = qtd <= 10 ? NUM_EXT_FEM[qtd] : String(qtd);
    return `${ext} ${plural ? "vagas de garagem" : "vaga de garagem"}`;
  }
  const nomeStr = plural ? (PLURAIS_IRREG[nome] || (nome.toLowerCase() + "s")) : nome.toLowerCase();
  const genero = GENERO_AMB[nome] || "m";
  const ext = genero === "f" ? NUM_EXT_FEM : NUM_EXT_MASC;
  const qtdStr = qtd <= 10 ? ext[qtd] : String(qtd);
  return `${qtdStr} ${nomeStr}`;
}

// ── Orçamento: parte pura ──────────────────────────────────────
// JavaScript comum, sem JSX e sem React: fix-orc.test.mjs carrega só este
// trecho (até o marcador de fim) para testar em node.

// Data local de hoje "AAAA-MM-DD". O usuário está no Brasil (UTC-3):
// toISOString() puro dá o dia seguinte depois das 21h.
function orcHojeLocal() {
  return new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

// Soma n meses a "AAAA-MM-DD" em aritmética de calendário, sem passar por
// new Date("AAAA-MM-DD") (que é UTC) nem por setMonth (que transborda):
// dia 31 + 1 mês cai no último dia do mês seguinte (28/02, 30/04) em vez de
// pular fevereiro. Data vazia ou inválida conta a partir de hoje.
function orcSomarMeses(iso, n) {
  const re = /^(\d{4})-(\d{2})-(\d{2})/;
  const m = re.exec(String(iso || "")) || re.exec(orcHojeLocal());
  const ano = parseInt(m[1], 10), mes = parseInt(m[2], 10) - 1, dia = parseInt(m[3], 10);
  const tot = ano * 12 + mes + (parseInt(n, 10) || 0);
  const a2 = Math.floor(tot / 12), m2 = tot - a2 * 12;
  const ultimoDia = new Date(Date.UTC(a2, m2 + 1, 0)).getUTCDate();
  const d2 = Math.min(dia, ultimoDia);
  return `${String(a2).padStart(4, "0")}-${String(m2 + 1).padStart(2, "0")}-${String(d2).padStart(2, "0")}`;
}

// Divide `total` em n valores iguais, em centavos; a sobra vai 1 centavo por
// vez às primeiras — a soma bate exatamente com o total.
function orcDividirIgual(n, total) {
  if (n <= 0) return [];
  const totalCentavos = Math.round((Number(total) || 0) * 100);
  const vp = Math.floor(totalCentavos / n);
  const sobra = totalCentavos - vp * n;
  return Array.from({ length: n }, (_, i) => (vp + (i < sobra ? 1 : 0)) / 100);
}

// N parcelas iguais, uma por mês a partir de hoje (ou de `hoje`, AAAA-MM-DD).
// Só um serviço avulso, dividido em etapas de pagamento (entrada, conclusão…):
// o pagamento é nessas etapas, sem as modalidades de parcelamento/desconto.
// Com "Oferecer também parcelamento e desconto" (mostrarModalidades), as
// modalidades voltam a aparecer.
function orcServicoDividido(incluiArq, incluiEng, incluiMarc, listaDiv) {
  const l = listaDiv || [];
  return !incluiArq && !incluiEng && !incluiMarc && l.length === 1 && Array.isArray(l[0].etapasPgto) && l[0].etapasPgto.length > 0;
}
function orcSoEtapasDoServico(incluiArq, incluiEng, incluiMarc, listaDiv) {
  return orcServicoDividido(incluiArq, incluiEng, incluiMarc, listaDiv) && !(listaDiv[0] && listaDiv[0].mostrarModalidades);
}
// O % da linha Total da tabela por etapa: o da arquitetura; sem arquitetura,
// o da divisão do serviço avulso (100%), ou "—".
function orcPctDoTotal(incluiArq, pctTotal, listaDiv) {
  if (incluiArq) return `${pctTotal}%`;
  const div = (listaDiv || []).filter((d) => d && Array.isArray(d.etapasPgto) && d.etapasPgto.length);
  if (div.length !== 1 || (listaDiv || []).length !== 1) return "—";
  const soma = Math.round(div[0].etapasPgto.reduce((s, p) => s + (Number(p.pct) || 0), 0) * 100) / 100;
  return `${String(soma).replace(".", ",")}%`;
}
// Parcelas do Ganho a partir de um serviço dividido em etapas de pagamento
// ("Entrada 20%, conclusão da documentação 40%…"): uma parcela por etapa,
// pelo percentual do total fechado; a última fecha os centavos. Datas mês a
// mês a partir de hoje, para a pessoa acertar.
function orcParcelasDasEtapas(etapasPgto, total, hoje) {
  const ps = (etapasPgto || []).filter((p) => p && String(p.nome || "").trim());
  if (!ps.length) return [];
  const T = Math.round((Number(total) || 0) * 100);
  const out = ps.map((p) => ({ nome: String(p.nome).trim(), valor: Math.round(T * (Number(p.pct) || 0) / 100) / 100, data: "", naConclusao: true }));
  const antes = out.slice(0, -1).reduce((s, p) => s + Math.round(p.valor * 100), 0);
  out[out.length - 1].valor = (T - antes) / 100;
  return out;
}
// Vencimento de uma etapa sem data, como vai no contrato: a entrada na
// assinatura; as outras na conclusão da etapa ("na conclusão do serviço").
function orcQuandoDaEtapa(nome) {
  const n = String(nome || "").trim();
  if (!n || /^(entrada|sinal)\b/i.test(n)) return "na assinatura do contrato";
  return "na " + n.charAt(0).toLowerCase() + n.slice(1);
}
function orcGerarParcelasIguais(n, total, nomeBase = "Parcela", hoje) {
  if (n <= 0) return [];
  const base = hoje || orcHojeLocal();
  return orcDividirIgual(n, total).map((v, i) => ({
    nome: `${i + 1}ª ${nomeBase}`, valor: v, data: orcSomarMeses(base, i),
  }));
}

// Muda a quantidade de parcelas SEM refazer as que já existem: nomes e datas
// (que o usuário pode ter acertado) ficam; acrescenta no fim, um mês depois
// da última, ou tira do fim. Os valores são redivididos por igual (é o modo
// "parcelas iguais"). Antes refazia tudo a partir de hoje.
function orcRedimensionarParcelas(atuais, n, total, nomeBase = "Parcela", hoje) {
  const lista = (atuais || []).slice(0, Math.max(0, n));
  while (lista.length < n) {
    const ult = lista[lista.length - 1];
    lista.push({ nome: `${lista.length + 1}ª ${nomeBase}`, valor: 0,
      data: ult ? orcSomarMeses(ult.data, 1) : (hoje || orcHojeLocal()) });
  }
  const valores = orcDividirIgual(lista.length, total);
  return lista.map((p, i) => ({ ...p, valor: valores[i] }));
}

// Tira a parcela i (modo parcelas iguais) mantendo as datas das outras. Os
// nomes no padrão "Nª Parcela" são renumerados para não ficar 1ª, 3ª.
function orcRemoverParcelaIgual(atuais, i, total, nomeBase = "Parcela") {
  if (!atuais || atuais.length <= 1) return atuais;
  const resto = atuais.filter((_, idx) => idx !== i);
  const valores = orcDividirIgual(resto.length, total);
  const padrao = new RegExp("^\\d+ª " + nomeBase + "$");
  return resto.map((p, k) => ({ ...p, valor: valores[k],
    nome: padrao.test(p.nome || "") ? `${k + 1}ª ${nomeBase}` : p.nome }));
}

// Edição do VALOR da parcela i: a próxima (ou a 1ª, se i é a última) compensa
// para a soma continuar igual ao total. O valor digitado fica entre 0 e o que
// sobra depois das outras parcelas — sem esse limite a compensadora ficava
// negativa (12.000 + -2.000 = 10.000) e passava na conferência da soma.
function orcCascataParcela(atuais, i, valor, total) {
  if (!atuais || atuais.length === 0) return atuais;
  let novo = Math.round((parseFloat(valor) || 0) * 100) / 100;
  if (novo < 0) novo = 0;
  if (atuais.length === 1) return [{ ...atuais[0], valor: novo }];
  const j = i === atuais.length - 1 ? 0 : i + 1;
  const somaOutras = Math.round(atuais.reduce((s, p, idx) =>
    (idx === i || idx === j) ? s : s + (parseFloat(p.valor) || 0), 0) * 100) / 100;
  const teto = Math.max(0, Math.round(((Number(total) || 0) - somaOutras) * 100) / 100);
  if (novo > teto) novo = teto;
  const comp = Math.round(((Number(total) || 0) - novo - somaOutras) * 100) / 100;
  return atuais.map((p, idx) => idx === i ? { ...p, valor: novo } : idx === j ? { ...p, valor: comp } : p);
}

// Parcela com valor zero ou negativo não pode ir para o financeiro (vira
// "a receber" negativo ou some da numeração). Só vale quando há o que
// receber: um ganho de valor zero continua podendo ser confirmado.
function orcTemParcelaSemValor(parcelas, total) {
  if (!(Math.round((Number(total) || 0) * 100) > 0)) return false;
  return (parcelas || []).some((p) => !(Math.round((parseFloat(p && p.valor) || 0) * 100) > 0));
}

// Maior número ORC já usado em QUALQUER lugar dos dados: o próprio
// orçamento e tudo que guarda `orcId` — o projeto que nasceu do ganho, os
// lançamentos do financeiro (origem.orcId), receitas. Excluir o orçamento de
// maior número não apaga essas referências; reusar o número fazia o
// orçamento novo herdar recebimentos e projeto do excluído.
function orcMaiorNumeroUsado(data) {
  let max = 0;
  const ver = (v) => { const m = /^ORC-(\d+)$/.exec(String(v || "")); if (m) max = Math.max(max, parseInt(m[1], 10)); };
  for (const o of (data && data.orcamentosProjeto) || []) ver(o && o.id);
  const vistos = new WeakSet();
  const andar = (x) => {
    if (!x || typeof x !== "object" || vistos.has(x)) return;
    vistos.add(x);
    if (Array.isArray(x)) { for (const y of x) andar(y); return; }
    for (const k of Object.keys(x)) {
      const v = x[k];
      if (k === "orcId" || k === "orc_id") ver(v);
      else if (v && typeof v === "object") andar(v);
    }
  };
  andar(data);
  return max;
}
function proximoIdOrcamento(data) {
  return "ORC-" + String(orcMaiorNumeroUsado(data) + 1).padStart(4, "0");
}

// Projeto de Marcenaria: 60% da arquitetura CALCULADA (sem imposto) —
// edição manual do valor da arquitetura não mexe na marcenaria.
const ORC_FATOR_MARCENARIA = 0.6;
function orcPrecoMarcenaria(precoArq) {
  return Math.round((Number(precoArq) || 0) * ORC_FATOR_MARCENARIA * 100) / 100;
}

// Arquitetura e engenharia (sem imposto) de uma proposta — ou da raiz do
// orçamento, se não há proposta —, respeitando o que foi INCLUÍDO: o cálculo
// guarda precoEng mesmo quando a engenharia ficou de fora da proposta.
// Marcenaria (marc) só quando incluída: valor da proposta, do cálculo ou
// 60% da arquitetura calculada (orçamentos de antes da marcenaria).
function orcValoresBase(orc, prop) {
  const o = orc || {};
  const res = o.resultado || {};
  const incArq = ((prop && prop.incluiArq != null) ? prop.incluiArq : o.incluiArq) !== false;
  const incEng = ((prop && prop.incluiEng != null) ? prop.incluiEng : o.incluiEng) !== false;
  const incMarc = !!((prop && prop.incluiMarcenaria != null) ? prop.incluiMarcenaria : o.incluiMarcenaria);
  let arq, eng, marc;
  if (prop) {
    const c = prop.calculo || {};
    arq = prop.arqEdit != null ? prop.arqEdit : (c.precoArq != null ? c.precoArq : (res.precoArq || 0));
    eng = prop.engEdit != null ? prop.engEdit : (c.precoEng != null ? c.precoEng : (res.precoEng || 0));
    marc = prop.marcEdit != null ? prop.marcEdit
      : (c.precoMarc != null ? c.precoMarc : orcPrecoMarcenaria(c.precoArq != null ? c.precoArq : res.precoArq));
  } else {
    arq = res.precoArq || 0;
    eng = res.precoEng || 0;
    marc = res.precoMarc != null ? res.precoMarc : orcPrecoMarcenaria(res.precoArq);
  }
  // Serviços diversos (Incorporação, Regularização...): valor digitado, sem imposto
  const divLista = (prop && Array.isArray(prop.diversos)) ? prop.diversos : (Array.isArray(o.diversos) ? o.diversos : []);
  const div = orcSomaDiversos(divLista);
  return { arq: incArq ? (Number(arq) || 0) : 0, eng: incEng ? (Number(eng) || 0) : 0, marc: incMarc ? (Number(marc) || 0) : 0, div };
}

// Soma (sem imposto) dos serviços diversos que têm nome.
function orcSomaDiversos(lista) {
  return Math.round((lista || []).filter(x => x && String(x.nome || "").trim())
    .reduce((s, x) => s + (Number(x.valor) || 0), 0) * 100) / 100;
}
// "1.234,56" / "1234.56" / 1234.56 → 1234.56
function orcParseValorDiverso(v) {
  if (typeof v === "number") return isFinite(v) ? v : 0;
  let t = String(v == null ? "" : v).replace(/[^\d.,-]/g, "");
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  const n = parseFloat(t);
  return isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

// Valor total do orçamento na lista (tabela, card, ordenação): o que o
// cliente viu na última proposta, ou arquitetura + engenharia incluídas.
function orcValorTotal(orc) {
  const props = (orc && orc.propostas) || [];
  const ult = props.length > 0 ? props[props.length - 1] : null;
  if (ult && ult.valorTotalExibido != null) return ult.valorTotalExibido;
  const v = orcValoresBase(orc, ult);
  return v.arq + v.eng + v.marc + v.div;
}

// Desconto, nº de parcelas e rótulo que o modal de Ganho propõe — da versão
// ESCOLHIDA como fechada (`prop`), não da última: com v1 e v2 enviadas e a
// v1 aceita, o fechamento tem de sair das condições da v1.
function orcOpcoesDoGanho(orc, prop, inclArq, inclEng, etapas, inclMarc, rotuloExtra = "Marcenaria") {
  const o = orc || {};
  const tipoPgto = (prop && prop.tipoPgto) || o.tipoPagamento || o.tipoPgto || "padrao";
  const pick = (...vals) => { for (const v of vals) if (v != null) return v; return 0; };
  if (tipoPgto === "padrao") {
    // Dois ou mais (Arq, Eng, Marcenaria) = pacote completo | só um = individual
    const ehPacote = [inclArq, inclEng, inclMarc].filter(Boolean).length >= 2;
    const descArq = pick(prop?.descArq, o.descontoEtapa, o.descArq, 5);
    const parcArq = pick(prop?.parcArq, o.parcelasEtapa, o.parcArq, 3);
    const descPac = pick(prop?.descPacote, o.descontoPacote, o.descPacote, 10);
    const parcPac = pick(prop?.parcPacote, o.parcelasPacote, o.parcPacote, 4);
    return {
      descAntecipado: ehPacote ? descPac : descArq,
      qtdParcelado:   ehPacote ? parcPac : parcArq,
      blocoLabel:     ehPacote ? "Pacote Completo" : (inclArq ? "Apenas Arquitetura" : inclEng ? "Apenas Engenharia" : inclMarc ? "Apenas " + rotuloExtra : "Apenas Arquitetura"),
    };
  }
  // Tipo "etapas": se TODAS etapas marcadas → pacote (Ctrt Pacote); se subset → etapa a etapa (Ctrt Etapa)
  const lista = etapas || [];
  const ehPacote = lista.length > 0 && lista.filter(e => e.marcado).length === lista.length;
  const descEt  = pick(prop?.descEtCtrt,  o.descontoEtapaCtrt,  o.descEtCtrt,  5);
  const parcEt  = pick(prop?.parcEtCtrt,  o.parcelasEtapaCtrt,  o.parcEtCtrt,  2);
  const descPac = pick(prop?.descPacCtrt, o.descontoPacoteCtrt, o.descPacCtrt, 15);
  const parcPac = pick(prop?.parcPacCtrt, o.parcelasPacoteCtrt, o.parcPacCtrt, 8);
  return {
    descAntecipado: ehPacote ? descPac : descEt,
    qtdParcelado:   ehPacote ? parcPac : parcEt,
    blocoLabel:     ehPacote ? "Pacote de Etapas" : "Etapa a Etapa",
  };
}

// Status ao "Salvar rascunho" na volta do formulário: só o que ainda é
// rascunho (ou novo) vira rascunho. Ganho, perdido e aberto (proposta
// enviada) ficam como estão — rascunho é apagado em 3 dias.
function orcStatusAoSalvarRascunho(orcBase) {
  const st = orcBase && orcBase.status;
  return st && st !== "rascunho" ? st : "rascunho";
}

// Grava por cima do registro ATUAL, não da cópia que a tela guardou: depois
// de uma junção (409) com a mudança de outra pessoa, `base` (o que o
// formulário leu) fica velho, e `{ ...base, ...mudanças }` desfazia a mudança
// dela na gravação seguinte. Junta em 3 vias como a gravação do app
// (mesclar3, api.js): campo que só o outro lado mudou fica com a mudança dele.
function orcMesclarComAtual(base, nosso, atual) {
  if (!nosso || !nosso.id || !atual || atual.id !== nosso.id) return nosso;
  if (!base || base.id !== nosso.id || atual === base) return nosso;
  if (typeof mesclar3 !== "function") return nosso;
  return mesclar3(base, nosso, atual);
}
// ── Conferência do orçamento: as cinco etapas e o que falta ──────
// Uma lista só, usada no formulário (coluna "Conferência"), no passo a
// passo do topo e na trava do "Salvar e Gerar PDF". `bloqueia` = o PDF não
// sai sem isso (o que sai impresso em branco ou errado); o resto é aviso.
const ORC_ETAPAS = [
  { n: 1, nome: "O projeto" },
  { n: 2, nome: "Cômodos e valor" },
  { n: 3, nome: "Pagamento" },
  { n: 4, nome: "A proposta" },
  { n: 5, nome: "Conferir e gerar" },
];
function orcConferencia(e) {
  const x = e || {};
  const tem = (v) => String(v == null ? "" : v).trim() !== "";
  // "CAU A12345-6 · Ourinhos": sem o número, a assinatura sai sem registro
  const cauOk = /\d/.test(String(x.cau || ""));
  const desc = Math.max(Number(x.descArq) || 0, Number(x.descPac) || 0);
  return [
    { id: "ref", etapa: 1, bloqueia: true, ok: tem(x.referencia), texto: "Referência do projeto" },
    { id: "escopo", etapa: 1, bloqueia: true, ok: !!(x.incluiArq || x.incluiEng || x.incluiMarcenaria || x.temDiversos), texto: "Arquitetura, Engenharia, Marcenaria ou um serviço de Diversos incluído" },
    { id: "definicoes", etapa: 1, bloqueia: true, ok: x.definicoesOk !== false, texto: "Tipo de obra, projeto, padrão e tamanho" },
    { id: "comodos", etapa: 2, bloqueia: true, ok: (!!x.temComodos || !!x.temDiversos) && Number(x.total) > 0, texto: "Cômodos e valor calculado" },
    { id: "formas", etapa: 3, bloqueia: true, ok: (x.formas || []).length > 0, texto: "Pelo menos uma forma de pagamento" },
    { id: "desconto", etapa: 3, bloqueia: false, ok: desc <= 15, texto: desc > 15 ? `Desconto de ${desc}% — confira` : "Desconto até 15%" },
    { id: "cidade", etapa: 4, bloqueia: true, ok: tem(x.cidade), texto: "Cidade do escritório (sai no cabeçalho)" },
    { id: "resp", etapa: 4, bloqueia: true, ok: tem(x.responsavel) && cauOk, texto: "Responsável técnico e CAU (saem na assinatura)" },
    { id: "logo", etapa: 4, bloqueia: false, ok: !!x.logo, texto: "Logo do escritório" },
    { id: "whats", etapa: 4, bloqueia: false, ok: tem(x.whatsapp), texto: "WhatsApp do cliente (para enviar)" },
  ];
}
// Por etapa: quantos bloqueios e avisos ficaram em aberto.
function orcEtapasDaConferencia(checks) {
  return ORC_ETAPAS.map((e) => {
    const doPasso = (checks || []).filter((c) => c.etapa === e.n);
    return { ...e, bloqueios: doPasso.filter((c) => c.bloqueia && !c.ok).length, avisos: doPasso.filter((c) => !c.bloqueia && !c.ok).length };
  });
}
// ── Orçamento: fim da parte pura ───────────────────────────────

// ═══════════════════════════════════════════════════════════════
// MÓDULO ORÇAMENTOS (lista centralizada de todos os orçamentos)
// ═══════════════════════════════════════════════════════════════
// Tela inicial: lista com filtros (Ativos/Todos/Rascunho/Em aberto/Ganhos/Perdidos)
// + Novo Orçamento (abre modal pra escolher cliente antes de abrir formulário)
// Status de orçamento: "rascunho" | "aberto" | "ganho" | "perdido"
//
// Quando clica em Ver/Editar ou Novo (após escolher cliente), abre o FormOrcamentoProjetoTeste
// já existente passando os dados do cliente selecionado.
// ═══════════════════════════════════════════════════════════════
function TesteOrcamento({ data, save, onCadastrarCliente }) {
  const [orcBase, setOrcBase] = useState(null);
  const [clienteAtivo, setClienteAtivo] = useState(null); // cliente do orçamento aberto
  const [filtro, setFiltro] = useState("ativos");
  const [busca, setBusca] = useState("");
  const [modalNovoAberto, setModalNovoAberto] = useState(false);
  // Onboarding Beta — placeholder; estado preservado pra integração legada
  // mas não usado: o tutorial vive no app.jsx desde a Fase 9.
  const [onboardingBetaAberto, setOnboardingBetaAberto] = useState(false);
  const [buscaCliente, setBuscaCliente] = useState("");
  const perm = getPermissoes("projetos");
  // Visualização (persistida em localStorage): tabela | cards
  const [viz, setViz] = useVisualizacaoOrcamentos();
  // Ordenação (reseta a cada abertura, NÃO persiste): { col, dir }
  // col: "cliente"|"tipo"|"criado"|"venc"|"status"|"total"   dir: "asc"|"desc"
  const [sort, setSort] = useState({ col: "cliente", dir: "asc" });
  // Filtros de coluna (multiselect): { clientes: Set, tipos: Set, status: Set }
  const [filtrosCol, setFiltrosCol] = useState({ clientes: new Set(), tipos: new Set(), status: new Set() });
  // Proposta sendo visualizada (modal visualizer de snapshot)
  const [propostaVisualizada, setPropostaVisualizada] = useState(null);
  // Orçamento selecionado para marcar como ganho (abre ModalConfirmarGanho)
  const [orcGanho, setOrcGanho] = useState(null);
  // Índice da versão que foi fechada, escolhida dentro do modal de ganho.
  const [ganhoVersao, setGanhoVersao] = useState(null);
  // Orçamento ganho com o contrato aberto (contrato-projeto.jsx)
  const [orcContrato, setOrcContrato] = useState(null);
  // Seleção em massa (tabela): Set de ids + modal de confirmação + modo ativável
  const [modoSelecao, setModoSelecao] = useState(false);
  const [selecionados, setSelecionados] = useState(new Set());
  const [confirmExcluirMassa, setConfirmExcluirMassa] = useState(false);

  const orcamentos = data?.orcamentosProjeto || [];
  const clientes = data?.clientes || [];
  // Últimos dados conhecidos, para salvarOrcamento (ver lá). Cada render traz
  // os do app; entre dois renders, a própria gravação atualiza.
  const dadosRef = useRef(data);
  dadosRef.current = data;

  // Nota: expiração automática de propostas (30 dias) é feita pelo backend
  // via cron job (endpoint POST /admin/manutencao), todo dia às 3h da manhã.

  // Ações do dropdown do card
  async function handleOrcAction(acao, orc) {
    const todos = data.orcamentosProjeto || [];
    const agora = new Date().toISOString();

    // Guard: visualizador não chega aqui pela UI, mas defendemos caso algum código o chame
    if (perm.isVisualizador) {
      dialogo.alertar({ titulo: "Sem permissão", mensagem: "Você não tem permissão para esta ação.", tipo: "aviso" });
      return;
    }

    if (acao === "excluir") {
      if (!perm.podeExcluir) {
        dialogo.alertar({ titulo: "Acesso restrito", mensagem: "Apenas administradores podem excluir orçamentos.", tipo: "aviso" });
        return;
      }
      // ganho com recebimento lançado: o lançamento sai junto
      const volta = typeof lancamentosSemOrcamento === "function" ? lancamentosSemOrcamento(data, orc.id) : { removidos: [] };
      if (volta.trava) { dialogo.alertar({ titulo: /fechado/.test(volta.trava) ? "Mês fechado" : "Desfaça a permuta antes", mensagem: volta.trava, tipo: "aviso" }); return; }
      const avisoVolta = typeof avisoDoOrcamentoQueVolta === "function" ? avisoDoOrcamentoQueVolta(volta, data, orc.id) : "";
      const ok = await dialogo.confirmar({
        titulo: `Excluir orçamento ${orc.id}?`,
        mensagem: "Esta ação não pode ser desfeita." + (avisoVolta ? " " + avisoVolta : ""),
        confirmar: "Excluir",
        destrutivo: true,
      });
      if (!ok) return;
      const novos = todos.filter(o => o.id !== orc.id);
      save({ ...data, orcamentosProjeto: novos, ...((volta.removidos.length || volta.devolvidos || volta.permutaMexeu) ? { lancamentos: volta.lancamentos, ...(volta.permutaMexeu ? { obras: volta.obras } : {}) } : {}) }).catch(console.error);
      return;
    }

    if (acao === "perdido") {
      if (orc.status === "perdido") {
        // Se já está perdido, reabre pra rascunho
        const okR = await dialogo.confirmar({ titulo: "Reabrir este orçamento?", confirmar: "Reabrir" });
        if (!okR) return;
        const novos = todos.map(o => o.id === orc.id ? { ...o, status: "rascunho", concluidoEm: null } : o);
        save({ ...data, orcamentosProjeto: novos }).catch(console.error);
        return;
      }
      // era ganho com recebimento lançado: o lançamento sai junto
      const volta = typeof lancamentosSemOrcamento === "function" ? lancamentosSemOrcamento(data, orc.id) : { removidos: [] };
      if (volta.trava) { dialogo.alertar({ titulo: /fechado/.test(volta.trava) ? "Mês fechado" : "Desfaça a permuta antes", mensagem: volta.trava, tipo: "aviso" }); return; }
      const avisoVolta = typeof avisoDoOrcamentoQueVolta === "function" ? avisoDoOrcamentoQueVolta(volta, data, orc.id) : "";
      const okP = await dialogo.confirmar({
        titulo: `Marcar orçamento ${orc.id} como Perdido?`,
        ...(avisoVolta ? { mensagem: avisoVolta } : {}),
        confirmar: "Marcar como perdido",
      });
      if (!okP) return;
      const novos = todos.map(o =>
        o.id === orc.id
          ? { ...o, status: "perdido", concluidoEm: o.concluidoEm || agora }
          : o
      );
      save({ ...data, orcamentosProjeto: novos, ...((volta.removidos.length || volta.devolvidos || volta.permutaMexeu) ? { lancamentos: volta.lancamentos, ...(volta.permutaMexeu ? { obras: volta.obras } : {}) } : {}) }).catch(console.error);
      return;
    }

    if (acao === "contrato") {
      if (orc.status === "ganho") setOrcContrato(orc);
      return;
    }
    if (acao === "ganho") {
      if (orc.status === "ganho") return; // já ganho
      // Abre modal de confirmação com escopo, valores e condição de pagamento
      setGanhoVersao((orc.propostas || []).length - 1);
      setOrcGanho(orc);
      return;
    }
  }

  // Exclui todos os orçamentos cujo id está em `selecionados`. Limpa a seleção
  // depois de salvar. O confirm modal já foi mostrado quem chama.
  async function excluirEmMassa() {
    if (!perm.podeExcluir) {
      dialogo.alertar({ titulo: "Acesso restrito", mensagem: "Apenas administradores podem excluir orçamentos.", tipo: "aviso" });
      setConfirmExcluirMassa(false);
      return;
    }
    const todos = data.orcamentosProjeto || [];
    const ids = selecionados; // Set
    const novos = todos.filter(o => !ids.has(o.id));
    setConfirmExcluirMassa(false);
    // ganho com recebimento lançado: os lançamentos saem junto (mês fechado trava)
    let lancs = data.lancamentos || [];
    let saem = 0;
    let mexeu = false;
    let obrasM = data.obras || [];
    let obrasMexeu = false;
    if (typeof lancamentosSemOrcamento === "function") {
      for (const id of ids) {
        const v = lancamentosSemOrcamento({ ...data, lancamentos: lancs, obras: obrasM }, id);
        if (v.trava) { dialogo.alertar({ titulo: /fechado/.test(v.trava) ? "Mês fechado" : "Desfaça a permuta antes", mensagem: `${id}: ${v.trava}`, tipo: "aviso" }); return; }
        if (v.removidos.length || v.devolvidos || v.permutaMexeu) { lancs = v.lancamentos; saem += v.removidos.length; mexeu = true; }
        if (v.permutaMexeu) { obrasM = v.obras; obrasMexeu = true; }
      }
    }
    if (saem) {
      const ok = await dialogo.confirmar({ titulo: "Sai também do financeiro",
        mensagem: `Entre os orçamentos excluídos há recebimento lançado no ganho: ${saem} lançamentos saem do financeiro do escritório.`,
        confirmar: "Excluir", destrutivo: true });
      if (!ok) return;
    }
    try {
      await save({ ...data, orcamentosProjeto: novos, ...(mexeu ? { lancamentos: lancs } : {}), ...(obrasMexeu ? { obras: obrasM } : {}) });
      setSelecionados(new Set());
    } catch (e) {
      console.error("Erro ao excluir em massa:", e);
    }
  }

  // Atualiza a probabilidade de um orçamento (chamado pelo ring do card/tabela)
  async function handleChangeProb(orc, novaProb) {
    if (!perm.podeEditar) return; // visualizador não edita probabilidade
    if (![25, 50, 75].includes(novaProb)) return;
    const todos = data.orcamentosProjeto || [];
    const novos = todos.map(o => o.id === orc.id ? { ...o, probabilidade: novaProb } : o);
    try {
      await save({ ...data, orcamentosProjeto: novos });
    } catch (e) {
      console.error("Erro ao atualizar probabilidade:", e);
    }
  }

  // Chamado quando o usuário confirma o modal de ganho com os dados fechados.
  // Estratégia otimista: fecha modal imediatamente (UX rápida), mostra toast de
  // sucesso, e deixa o save() rodar em background. Se falhar, toast de erro
  // alerta o usuário (raro — mas evita perda silenciosa).
  // Antes: setOrcGanho(null) acontecia DEPOIS do await save(), modal travava
  // 1-3 segundos esperando rede. Agora fecha em <16ms.
  async function confirmarGanho(ganhoData) {
    const orc = orcGanho;
    if (!orc) return;
    const todos = data.orcamentosProjeto || [];
    const agora = new Date().toISOString();

    // Cria projeto automaticamente (se ainda não existir)
    const projetosAtuais = data.projetos || [];
    // o projeto que já virou obra (finalizado) não volta para Em Andamento
    const jaExiste = projetosAtuais.some(p => p.orcId === orc.id) || (data.obras || []).some(o => o && o.orcId === orc.id);
    const novosProjetos = jaExiste ? projetosAtuais : [
      ...projetosAtuais,
      {
        id: "PRJ-" + Date.now(),
        orcId: orc.id,
        clienteId: orc.clienteId,
        tipo: orc.tipo,
        subtipo: orc.subtipo,
        padrao: orc.padrao,
        tamanho: orc.tamanho,
        referencia: orc.referencia || "",
        areaTotal: orc.resultado?.areaTotal || 0,
        colunaEtapa: "briefing",
        criadoEm: agora,
      },
    ];

    // A versão fechada é a que fica. As outras eram propostas de negociação;
    // depois do aceite, guardar todas só confunde quem abre o projeto — e o
    // PDF delas sai do storage junto.
    const props = orc.propostas || [];
    const iVer = typeof ganhoVersao === "number" && props[ganhoVersao] ? ganhoVersao : props.length - 1;
    const fechada = props[iVer] || null;
    // O PDF das outras versões só sai do storage DEPOIS que o ganho foi
    // gravado (no .then do save, abaixo): se o recebimento dá erro ou a
    // gravação falha, nada muda no orçamento — e os PDFs não podem sumir.

    // Atualiza o orçamento: status ganho + fechamento
    const novosOrc = todos.map(o =>
      o.id === orc.id
        ? {
            ...o,
            status: "ganho",
            concluidoEm: o.concluidoEm || agora,
            ganhoEm: o.ganhoEm || agora,
            ...(fechada ? { propostas: [fechada], ultimaPropostaEm: fechada.enviadaEm || o.ultimaPropostaEm } : {}),
            fechamento: {
              ...ganhoData,
              versaoFechada: fechada ? rotuloDaVersao(props, iVer) : "",
              fechadoEm: agora,
            },
          }
        : o
    );

    // Parcela paga em permuta: a conta a pagar em permuta nasce na obra (ou
    // a compra que já estava lá passa a pagar o projeto).
    const perm = typeof aplicarPermutasDoGanho === "function"
      ? aplicarPermutasDoGanho(data, novosOrc.find(o => o.id === orc.id)) : null;
    if (perm && perm.erro) {
      dialogo.alertar({ titulo: "Não deu para gravar a permuta", mensagem: perm.erro, tipo: "aviso" });
      return;
    }
    if (perm && perm.mudou) {
      const i = novosOrc.findIndex(o => o.id === orc.id);
      if (i >= 0) novosOrc[i] = perm.orcamento;
    }
    const dataComPermuta = perm && perm.mudou ? { ...data, obras: perm.obras, lancamentos: perm.lancamentos } : data;
    // Parcela que o cliente já pagou: entra agora no financeiro do escritório
    // (receita de projetos + reserva da engenharia), sem esperar o extrato.
    const recebido = typeof lancamentosComGanhoRecebido === "function"
      ? lancamentosComGanhoRecebido(dataComPermuta, novosOrc.find(o => o.id === orc.id)) : { novos: [] };
    if (recebido.erro) {
      dialogo.alertar({ titulo: "Não deu para lançar o recebimento", mensagem: recebido.erro, tipo: "aviso" });
      return;
    }

    // Fecha modal e mostra toast IMEDIATAMENTE — não aguarda save()
    setOrcGanho(null);
    toast.sucesso(recebido.novos && recebido.novos.length
      ? "Orçamento ganho · recebimento lançado no financeiro do escritório"
      : "Orçamento marcado como ganho");

    // Save em background. Falha silenciosa via toast de erro.
    save({ ...data, orcamentosProjeto: novosOrc, projetos: novosProjetos,
      ...(perm && perm.mudou ? { obras: perm.obras, lancamentos: perm.lancamentos } : {}),
      ...(recebido.novos && recebido.novos.length ? { lancamentos: recebido.lancamentos } : {}) })
      .then(() => { props.forEach((p, i) => { if (i !== iVer) esquecerArquivoDaProposta(p); }); })
      // ganho gravado: oferece gerar o contrato (ou fica no menu ⋯ do orçamento)
      .then(async () => {
        const ok = await dialogo.confirmar({ titulo: "Gerar o contrato agora?",
          mensagem: "O contrato sai preenchido com os serviços e o fechamento deste orçamento, o cadastro do cliente e o do escritório. Também dá para gerar depois, no menu ⋯ do orçamento.",
          confirmar: "Gerar contrato", cancelar: "Agora não" });
        if (ok) setOrcContrato(((dadosRef.current || data).orcamentosProjeto || []).find(o => o.id === orc.id) || novosOrc.find(o => o.id === orc.id));
      })
      .catch(e => {
        console.error("Erro ao salvar orçamento ganho:", e);
        toast.erro("Erro ao salvar — tente novamente");
      });
  }

  async function salvarOrcamento(orc) {
    // Visualizador não grava orçamento (a tela já esconde; aqui é a trava).
    if (!perm.podeEditar) return;
    // Dados mais novos que esta tela conhece: duas gravações seguidas (salvar
    // + snapshot da proposta) acontecem antes do re-render.
    const dataAtual = dadosRef.current || data;
    const todos = dataAtual.orcamentosProjeto || [];
    // Número novo: maior já usado em qualquer referência (não só na lista),
    // para nunca reusar o de um orçamento excluído.
    const nextId = () => proximoIdOrcamento(dataAtual);
    const atual = orc.id ? todos.find(o => o.id === orc.id) : null;
    const junto = orcMesclarComAtual(orcBase, orc, atual);
    const novo = {
      ...junto,
      id: junto.id || nextId(),
      criadoEm: junto.criadoEm || new Date().toISOString(),
      clienteId: junto.clienteId || clienteAtivo?.id || null,
      status: junto.status || "rascunho",
    };
    setOrcBase(novo);
    const novos = orc.id ? todos.map(o => o.id === orc.id ? novo : o) : [...todos, novo];

    // Reativação automática: se o cliente está inativo e está criando novo orçamento,
    // reativa automaticamente (cliente voltou a ser ativo).
    let clientesAtualizados = dataAtual.clientes || [];
    const cliId = novo.clienteId;
    if (cliId && !orc.id) { // só em novos orçamentos
      const cli = clientesAtualizados.find(c => c.id === cliId);
      if (cli && cli.ativo === false) {
        const dataFmt = new Date().toLocaleDateString("pt-BR");
        const marcador = `[${dataFmt}] Cliente reativado automaticamente ao iniciar novo orçamento.`;
        const obs = cli.observacoes || "";
        clientesAtualizados = clientesAtualizados.map(c => c.id === cliId ? {
          ...c,
          ativo: true,
          inativadoEm: null,
          inativadoAutomaticamente: false,
          observacoes: obs ? `${obs}\n\n${marcador}` : marcador,
        } : c);
      }
    }

    const novoData = { ...dataAtual, orcamentosProjeto: novos, clientes: clientesAtualizados };
    dadosRef.current = novoData;
    save(novoData).catch(console.error);
  }

  function abrirNovoOrcamento(cliente) {
    setClienteAtivo(cliente);
    setOrcBase(null);
    setModalNovoAberto(false);
    setBuscaCliente("");
  }

  const [modoAbertura, setModoAbertura] = useState(null); // "ver" | "editar" | null

  function abrirOrcamentoExistente(orc, modo = "ver") {
    // Se clicou em "ver" e o orçamento tem proposta enviada, abre o snapshot
    // em vez do formulário de edição. Para editar, o usuário usa outra ação.
    if (modo === "ver" && orc.propostas && orc.propostas.length > 0) {
      modo = "verProposta";
    }
    // Modo "verProposta": abre o visualizador de snapshot (modal com imagens)
    if (modo === "verProposta") {
      const ultima = orc.propostas && orc.propostas.length > 0
        ? orc.propostas[orc.propostas.length - 1]
        : null;
      if (ultima) {
        const cli = clientes.find(c => c.id === orc.clienteId);
        setPropostaVisualizada({
          ...ultima,
          clienteNome: cli?.nome || orc.cliente || "Cliente",
          _orcOrigem: orc,            // guarda referência pra botão Editar
          _indice: orc.propostas.length - 1,
        });
        return;
      }
      // Se não tem proposta, cai no fluxo normal de "ver"
      modo = "ver";
    }
    const cli = clientes.find(c => c.id === orc.clienteId) || { nome: orc.cliente || "Cliente" };
    setClienteAtivo(cli);
    setOrcBase(orc);
    setModoAbertura(modo);
  }

  function voltarParaLista() {
    setOrcBase(null);
    setClienteAtivo(null);
    setModoAbertura(null);
  }

  // Se um orçamento está aberto (novo ou editando), mostra o formulário
  if (clienteAtivo) {
    return (
      <FormOrcamentoProjetoTeste
        clienteNome={clienteAtivo.nome || "Cliente"}
        clienteWA={clienteAtivo.whatsapp || clienteAtivo.telefone || ""}
        orcBase={orcBase}
        onSalvar={salvarOrcamento}
        onVoltar={voltarParaLista}
        // Aberto só para ver: o Voltar não oferece "salvar como rascunho"
        // (que regravava um ganho/perdido como rascunho, apagado em 3 dias).
        // Rascunho fica de fora: na lista, clicar é o único jeito de abrir um
        // rascunho para continuar, e a pergunta ao voltar é o que o salva.
        modoVer={modoAbertura === "ver" && (orcBase?.status || "rascunho") !== "rascunho"}
        modoAbertura={modoAbertura}
        escritorio={data?.escritorio || {}}
        usuario={data?._usuario}
        cub={data?.cub}
      />
    );
  }

  // ─── Lista principal ───
  const totalContadores = {
    rascunho: orcamentos.filter(o => (o.status || "rascunho") === "rascunho").length,
    aberto:   orcamentos.filter(o => o.status === "aberto").length,
    ganho:    orcamentos.filter(o => o.status === "ganho").length,
    perdido:  orcamentos.filter(o => o.status === "perdido").length,
  };
  const totalTodos = orcamentos.length;
  const totalAtivos = totalTodos - totalContadores.perdido;

  // Helper: valor Total do orçamento (usa proposta salva se existir)
  // (orcValorTotal: só soma a engenharia/arquitetura que foi incluída)
  const valorTotalOrc = (o) => orcValorTotal(o);

  // Helper: dias até vencer (null se não aplicável). Negativo = já vencido.
  const diasParaVencer = (o) => {
    if ((o.status || "rascunho") !== "aberto") return null;
    const ult = o.propostas && o.propostas.length > 0 ? o.propostas[o.propostas.length - 1] : null;
    const v = ult?.validadeEdit || ult?.validadeStr;
    if (!v) return null;
    const m = String(v).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (!m) return null;
    const validade = new Date(parseInt(m[3]), parseInt(m[2]) - 1, parseInt(m[1]));
    const hoje = new Date(); hoje.setHours(0,0,0,0); validade.setHours(0,0,0,0);
    return Math.round((validade - hoje) / 86400000);
  };

  const orcFiltrados = orcamentos.filter(o => {
    const st = o.status || "rascunho";
    if (filtro === "ativos"   && st === "perdido") return false;
    if (filtro === "rascunho" && st !== "rascunho") return false;
    if (filtro === "aberto"   && st !== "aberto") return false;
    if (filtro === "ganho"    && st !== "ganho") return false;
    if (filtro === "perdido"  && st !== "perdido") return false;
    if (busca) {
      const cli = clientes.find(c => c.id === o.clienteId);
      const nomeCli = (cli?.nome || o.cliente || "").toLowerCase();
      const ref = (o.referencia || "").toLowerCase();
      const q = busca.toLowerCase();
      if (!nomeCli.includes(q) && !ref.includes(q)) return false;
    }
    // Filtros de coluna (multiselect — vazio = todos)
    if (filtrosCol.clientes.size > 0) {
      const cli = clientes.find(c => c.id === o.clienteId);
      const nomeCli = cli?.nome || o.cliente || "—";
      if (!filtrosCol.clientes.has(nomeCli)) return false;
    }
    if (filtrosCol.tipos.size > 0) {
      if (!filtrosCol.tipos.has(o.tipo || "—")) return false;
    }
    if (filtrosCol.status.size > 0) {
      if (!filtrosCol.status.has(st)) return false;
    }
    return true;
  });

  // Ordenação
  const orcOrdenados = [...orcFiltrados].sort((a, b) => {
    const dir = sort.dir === "asc" ? 1 : -1;
    const aCli = (clientes.find(c => c.id === a.clienteId)?.nome || a.cliente || "").toLowerCase();
    const bCli = (clientes.find(c => c.id === b.clienteId)?.nome || b.cliente || "").toLowerCase();
    if (sort.col === "id") {
      // Extrai número do ORC-NNNN pra ordenar numericamente
      const num = (id) => { const m = String(id || "").match(/(\d+)/); return m ? parseInt(m[1]) : 0; };
      return (num(a.id) - num(b.id)) * dir;
    }
    if (sort.col === "cliente") {
      // Desempate por referência para clientes iguais
      if (aCli !== bCli) return aCli.localeCompare(bCli, "pt-BR") * dir;
      return (a.referencia || "").localeCompare(b.referencia || "", "pt-BR") * dir;
    }
    if (sort.col === "tipo") {
      const aT = (a.tipo || "").toLowerCase();
      const bT = (b.tipo || "").toLowerCase();
      if (aT !== bT) return aT.localeCompare(bT, "pt-BR") * dir;
      return ((a.resultado?.areaTotal || 0) - (b.resultado?.areaTotal || 0)) * dir;
    }
    if (sort.col === "criado") {
      const aD = a.criadoEm ? new Date(a.criadoEm).getTime() : 0;
      const bD = b.criadoEm ? new Date(b.criadoEm).getTime() : 0;
      return (aD - bD) * dir;
    }
    if (sort.col === "venc") {
      // Ordem: vencidos → próximos → distantes → não aplicáveis (sempre no fim)
      const aV = diasParaVencer(a);
      const bV = diasParaVencer(b);
      if (aV == null && bV == null) return aCli.localeCompare(bCli, "pt-BR");
      if (aV == null) return 1;
      if (bV == null) return -1;
      return (aV - bV) * dir;
    }
    if (sort.col === "followup") {
      // Ordem: atrasados → próximos → distantes → não aplicáveis (sempre no fim)
      const aF = calcFollowUp(a);
      const bF = calcFollowUp(b);
      if (!aF.aplicavel && !bF.aplicavel) return aCli.localeCompare(bCli, "pt-BR");
      if (!aF.aplicavel) return 1;
      if (!bF.aplicavel) return -1;
      return ((aF.diasRestantes || 0) - (bF.diasRestantes || 0)) * dir;
    }
    if (sort.col === "prob") {
      const aP = getProbOrc(a);
      const bP = getProbOrc(b);
      if (aP == null && bP == null) return aCli.localeCompare(bCli, "pt-BR");
      if (aP == null) return 1;
      if (bP == null) return -1;
      return (aP - bP) * dir;
    }
    if (sort.col === "status") {
      const ordem = { aberto: 0, rascunho: 1, ganho: 2, perdido: 3 };
      const aS = ordem[a.status || "rascunho"] ?? 99;
      const bS = ordem[b.status || "rascunho"] ?? 99;
      return (aS - bS) * dir;
    }
    if (sort.col === "total") {
      return (valorTotalOrc(a) - valorTotalOrc(b)) * dir;
    }
    return 0;
  });

  // Clientes filtrados no modal de novo
  const clientesFiltrados = buscaCliente.trim()
    ? clientes.filter(c => {
        const q = buscaCliente.toLowerCase();
        return (c.nome || "").toLowerCase().includes(q) ||
               (c.telefone || "").includes(q) ||
               (c.whatsapp || "").includes(q);
      })
    : clientes.slice(0, 20);

  // Onboarding Beta tela cheia (só dev_mode)
  if (onboardingBetaAberto) {
    return (
      <OrcamentoOnboarding
        data={data}
        save={save}
        onVoltar={() => setOnboardingBetaAberto(false)}
        onConcluido={() => setOnboardingBetaAberto(false)}
      />
    );
  }

  return (
    <div style={{
      background:"#fff",
      minHeight:"100vh",
      padding:"28px 32px 60px",
      fontFamily:"'Inter', system-ui, -apple-system, sans-serif",
    }}>
      <div style={{ maxWidth:1100, width:"100%" }}>
      {/* Header */}
      <div style={{ display:"flex", alignItems:"flex-start", justifyContent:"space-between", gap:16, marginBottom:20 }}>
        <div>
          <h2 style={{ color:"#262421", fontWeight:700, fontSize:22, margin:0, letterSpacing:-0.5 }}>Orçamentos</h2>
          <div style={{ color:"#9ca3af", fontSize:13, marginTop:4 }}>Lista de todos os orçamentos do escritório</div>
        </div>
        {perm.podeEditar && (
        <button
          data-tutorial-id="botao-novo-orcamento"
          onClick={() => setModalNovoAberto(true)}
          style={{
            background:"#262421", color:"#fff", border:"1px solid #111",
            borderRadius:7, padding:"8px 14px", fontSize:13, fontWeight:500,
            cursor:"pointer", fontFamily:"inherit",
          }}>
          + Novo Orçamento
        </button>
        )}
      </div>

      {/* Toolbar: filtros + busca + visualização */}
      <div style={{ display:"flex", alignItems:"center", gap:12, marginBottom:12, flexWrap:"wrap" }}>
        <OrcFilterPill label="Ativos"    count={totalAtivos}              active={filtro==="ativos"}   onClick={()=>setFiltro("ativos")} />
        <OrcFilterPill label="Todos"     count={totalTodos}               active={filtro==="todos"}    onClick={()=>setFiltro("todos")} countColor="#9ca3af" />
        <OrcFilterPill label="Rascunho"  count={totalContadores.rascunho} active={filtro==="rascunho"} onClick={()=>setFiltro("rascunho")} countColor="#6b7280" />
        <OrcFilterPill label="Em aberto" count={totalContadores.aberto}   active={filtro==="aberto"}   onClick={()=>setFiltro("aberto")}   countColor="#2563eb" />
        <OrcFilterPill label="Ganhos"    count={totalContadores.ganho}    active={filtro==="ganho"}    onClick={()=>setFiltro("ganho")}    countColor="#16a34a" />
        <OrcFilterPill label="Perdidos"  count={totalContadores.perdido}  active={filtro==="perdido"}  onClick={()=>setFiltro("perdido")}  countColor="#b91c1c" />
        <input
          value={busca}
          onChange={e => setBusca(e.target.value)}
          placeholder="Buscar cliente ou referência…"
          style={{
            flex:1, maxWidth:260, padding:"6px 12px",
            border:"2px solid #d1d5db", borderRadius:6,
            fontSize:12.5, color:"#262421", background:"#fff",
            fontFamily:"inherit", outline:"none",
          }}
        />
        {viz === "cards" && <SortDropdown sort={sort} setSort={setSort} />}
        <ToggleVisualizacao viz={viz} setViz={setViz} />
      </div>

      {/* Chips de filtros ativos (aparecem quando há filtros de coluna aplicados) */}
      {(filtrosCol.clientes.size > 0 || filtrosCol.tipos.size > 0 || filtrosCol.status.size > 0) && (
        <div style={{ display:"flex", alignItems:"center", gap:6, flexWrap:"wrap", marginBottom:12 }}>
          {[...filtrosCol.clientes].map(v => (
            <FiltroChip key={"c-"+v} label={`Cliente: ${v}`} onRemove={() => {
              const n = new Set(filtrosCol.clientes); n.delete(v);
              setFiltrosCol({ ...filtrosCol, clientes: n });
            }} />
          ))}
          {[...filtrosCol.tipos].map(v => (
            <FiltroChip key={"t-"+v} label={`Tipo: ${v}`} onRemove={() => {
              const n = new Set(filtrosCol.tipos); n.delete(v);
              setFiltrosCol({ ...filtrosCol, tipos: n });
            }} />
          ))}
          {[...filtrosCol.status].map(v => (
            <FiltroChip key={"s-"+v} label={`Status: ${({rascunho:"Rascunho",aberto:"Em aberto",ganho:"Ganho",perdido:"Perdido"}[v] || v)}`} onRemove={() => {
              const n = new Set(filtrosCol.status); n.delete(v);
              setFiltrosCol({ ...filtrosCol, status: n });
            }} />
          ))}
          <button
            onClick={() => setFiltrosCol({ clientes: new Set(), tipos: new Set(), status: new Set() })}
            style={{
              fontSize:11.5, color:"#6b7280", background:"transparent",
              border:"none", cursor:"pointer", padding:"3px 6px",
              textDecoration:"underline", fontFamily:"inherit",
            }}>
            Limpar filtros
          </button>
        </div>
      )}

      {/* Barra de ações em massa (aparece enquanto o modo seleção está ligado) */}
      {viz === "tabela" && modoSelecao && (
        <BarraSelecao
          selecionados={selecionados}
          totalVisivel={orcOrdenados.length}
          onSelecionarTodos={() => setSelecionados(new Set(orcOrdenados.map(o => o.id)))}
          onLimpar={() => setSelecionados(new Set())}
          onExcluir={() => setConfirmExcluirMassa(true)}
          onSair={() => { setSelecionados(new Set()); setModoSelecao(false); }}
        />
      )}

      {/* Lista */}
      <div style={{ maxWidth:1100 }}>
        {orcOrdenados.length === 0 ? (
          <div style={{
            padding:"48px 24px", textAlign:"center",
            border:"1px dashed #e5e7eb", borderRadius:9, background:"#fafafa",
            color:"#9ca3af", fontSize:13,
          }}>
            {orcamentos.length === 0
              ? "Nenhum orçamento cadastrado ainda. Clique em + Novo Orçamento para começar."
              : "Nenhum orçamento corresponde aos filtros."}
          </div>
        ) : viz === "tabela" ? (
          <div style={{ border:"2px solid #d1d5db", borderRadius:9, background:"#fff", overflow:"visible" }}>
            <OrcRowHeader
              showCliente={true}
              sort={sort} setSort={setSort}
              filtrosCol={filtrosCol} setFiltrosCol={setFiltrosCol}
              orcamentos={orcamentos} clientes={clientes}
              modoSelecao={modoSelecao}
              onToggleModoSelecao={perm.podeExcluir ? (() => {
                // Ativa o modo. Desativação acontece via "Limpar" na barra ou via
                // "Sair da seleção" caso nenhum esteja marcado (ver abaixo).
                setModoSelecao(true);
              }) : null}
              selecionados={selecionados}
              totalVisivel={orcOrdenados.length}
              onToggleTodos={() => {
                if (selecionados.size >= orcOrdenados.length) setSelecionados(new Set());
                else setSelecionados(new Set(orcOrdenados.map(o => o.id)));
              }}
            />
            {orcOrdenados.map(orc => (
              <OrcRow
                key={orc.id} orc={orc} clientes={clientes}
                onAbrir={(modo) => abrirOrcamentoExistente(orc, modo)}
                onAction={handleOrcAction}
                showCliente={true}
                modoSelecao={modoSelecao}
                selecionado={selecionados.has(orc.id)}
                onToggleSelecao={(id) => {
                  const n = new Set(selecionados);
                  if (n.has(id)) n.delete(id); else n.add(id);
                  setSelecionados(n);
                }}
                onChangeProb={handleChangeProb}
                perm={perm}
              />
            ))}
          </div>
        ) : (
          <div style={{ display:"grid", gridTemplateColumns:"repeat(2, 1fr)", gap:10 }}>
            {orcOrdenados.map(orc => (
              <OrcCard
                key={orc.id} orc={orc} clientes={clientes}
                onAbrir={(modo) => abrirOrcamentoExistente(orc, modo)}
                onAction={handleOrcAction}
                onChangeProb={handleChangeProb}
                perm={perm}
              />
            ))}
          </div>
        )}
      </div>

      {/* Modal confirmar exclusão em massa */}
      {confirmExcluirMassa && (
        <ModalConfirmarExclusaoMassa
          orcs={orcamentos.filter(o => selecionados.has(o.id))}
          clientes={clientes}
          onConfirmar={async () => { await excluirEmMassa(); setModoSelecao(false); }}
          onCancelar={() => setConfirmExcluirMassa(false)}
        />
      )}

      {/* Modal Novo Orçamento */}
      {modalNovoAberto && (
        <ModalNovoOrcamento
          clientes={clientesFiltrados}
          busca={buscaCliente}
          setBusca={setBuscaCliente}
          onSelecionar={abrirNovoOrcamento}
          onFechar={() => { setModalNovoAberto(false); setBuscaCliente(""); }}
          onCadastrarNovo={(nome) => {
            setModalNovoAberto(false);
            setBuscaCliente("");
            if (onCadastrarCliente) onCadastrarCliente(nome || "");
          }}
        />
      )}

      {/* Visualizador de proposta enviada (snapshot de imagens) */}
      {propostaVisualizada && (
        <PropostaVisualizer
          proposta={propostaVisualizada}
          versoes={(propostaVisualizada._orcOrigem || {}).propostas || []}
          aoTrocarVersao={(i) => setPropostaVisualizada((p) => {
            const lista = (p._orcOrigem || {}).propostas || [];
            return lista[i] ? { ...lista[i], clienteNome: p.clienteNome, _orcOrigem: p._orcOrigem, _indice: i } : p;
          })}
          // Excluir versão apaga o PDF do storage: só quem pode excluir (o
          // mesmo critério da tela do cliente). Editar: só quem pode editar.
          aoExcluirVersao={!perm.podeExcluir ? null : () => {
            const p = propostaVisualizada;
            const orc = p._orcOrigem || {};
            const i = typeof p._indice === "number" ? p._indice : (orc.propostas || []).length - 1;
            esquecerArquivoDaProposta((orc.propostas || [])[i]);
            const novo = orcSemVersao(orc, i);
            save({ ...data, orcamentosProjeto: (data.orcamentosProjeto || []).map(o => o.id === orc.id ? novo : o) })
              .catch(console.error);
            const resta = novo.propostas[novo.propostas.length - 1];
            setPropostaVisualizada(resta
              ? { ...resta, clienteNome: p.clienteNome, _orcOrigem: novo, _indice: novo.propostas.length - 1 }
              : null);
          }}
          onFechar={() => setPropostaVisualizada(null)}
          onEditar={!perm.podeEditar ? null : () => {
            const orc = propostaVisualizada._orcOrigem;
            if (!orc) return;
            setPropostaVisualizada(null);
            const cli = clientes.find(c => c.id === orc.clienteId) || { nome: orc.cliente || "Cliente" };
            setClienteAtivo(cli);
            setOrcBase(orc);
            setModoAbertura("editar");
          }}
        />
      )}

      {/* Contrato do orçamento ganho */}
      {orcContrato && typeof ModalContratoDoProjeto === "function" && (
        <ModalContratoDoProjeto
          orc={(orcamentos.find(o => o.id === orcContrato.id)) || orcContrato}
          data={data}
          isMobile={typeof window !== "undefined" && window.innerWidth < 768}
          onClose={() => setOrcContrato(null)}
          aoGuardar={perm.podeEditar ? (novo) => {
            const atual = dadosRef.current || data;
            save({ ...atual, orcamentosProjeto: (atual.orcamentosProjeto || []).map(o => o.id === novo.id ? { ...o, contrato: novo.contrato } : o) }).catch(console.error);
          } : null}
        />
      )}

      {/* Modal de confirmação de ganho */}
      {orcGanho && (
        <ModalConfirmarGanho
          key={`ganho-${orcGanho.id}-${ganhoVersao}`}
          orc={orcGanho}
          indiceVersao={ganhoVersao}
          aoTrocarVersao={setGanhoVersao}
          onClose={() => setOrcGanho(null)}
          onConfirmar={confirmarGanho}
          fechamentos={typeof fechamentosDoEscritorio === "function" ? fechamentosDoEscritorio(data) : {}}
          dados={data}
        />
      )}
      </div>
    </div>
  );
}

// ─── Pill de filtro ──────────────────────────────
function OrcFilterPill({ label, count, active, onClick, countColor }) {
  return (
    <button
      onClick={onClick}
      style={{
        fontSize:12, color: active ? "#b5652f" : "#6b7280",
        border:"1.5px solid " + (active ? "#b5652f" : "rgba(38,36,33,0.16)"),
        borderRadius:20, padding:"5px 12px",
        background: active ? "#fdf6f0" : "#fff",
        cursor:"pointer", fontFamily:"inherit",
        display:"flex", alignItems:"center", gap:5,
      }}>
      {label}
      {count > 0 && (
        <strong style={{ marginLeft:4, color: countColor || "#262421", fontWeight:600 }}>{count}</strong>
      )}
    </button>
  );
}

// ─── Helper: calcula o status de vencimento de um orçamento ───────────────
// Retorna { label, cor, aplicavel } para exibição nas colunas "Venc." da lista.
// Vencimento só se aplica a orçamentos com proposta enviada e em aberto.
// Rascunho, Ganho e Perdido retornam aplicavel=false.
function calcVencimentoOrc(orc) {
  const status = orc.status || "rascunho";
  // Só faz sentido mostrar vencimento pra orçamentos "Em aberto" (proposta enviada, aguardando resposta)
  if (status !== "aberto") {
    return { label: "—", cor: "#d1d5db", aplicavel: false };
  }
  // Busca a data de validade na última proposta. Formato salvo: "dd/mm/yyyy" (string editável).
  const ultProp = orc.propostas && orc.propostas.length > 0
    ? orc.propostas[orc.propostas.length - 1]
    : null;
  const validadeStr = ultProp?.validadeEdit || ultProp?.validadeStr;
  if (!validadeStr) {
    return { label: "—", cor: "#d1d5db", aplicavel: false };
  }
  // Parse "dd/mm/yyyy"
  const m = String(validadeStr).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) {
    return { label: "—", cor: "#d1d5db", aplicavel: false };
  }
  const validade = new Date(parseInt(m[3]), parseInt(m[2]) - 1, parseInt(m[1]));
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  validade.setHours(0, 0, 0, 0);
  const msPorDia = 86400000;
  const dias = Math.round((validade - hoje) / msPorDia);

  if (dias < 0) {
    return { label: "Vencido", cor: "#b91c1c", bold: true, aplicavel: true };
  }
  if (dias === 0) {
    return { label: "Vence hoje", cor: "#b91c1c", bold: true, aplicavel: true };
  }
  if (dias <= 7) {
    return { label: `${dias} ${dias === 1 ? "dia" : "dias"}`, cor: "#b91c1c", bold: false, aplicavel: true };
  }
  return { label: `${dias} dias`, cor: "#6b7280", bold: false, aplicavel: true };
}

// ─── Follow-up (data de retomar contato, 7 dias após envio da proposta) ───
// Regra: orçamento precisa estar em "aberto" + ter proposta enviada.
// Retorna { aplicavel, label, cor, bold, diasRestantes, dataAlvo }
function calcFollowUp(orc) {
  const status = orc.status || "rascunho";
  if (status !== "aberto") return { aplicavel: false, label: "—", cor: "#d1d5db" };
  const ultProp = orc.propostas && orc.propostas.length > 0
    ? orc.propostas[orc.propostas.length - 1]
    : null;
  if (!ultProp || !ultProp.enviadaEm) {
    return { aplicavel: false, label: "—", cor: "#d1d5db" };
  }
  const enviada = new Date(ultProp.enviadaEm);
  if (isNaN(enviada.getTime())) return { aplicavel: false, label: "—", cor: "#d1d5db" };
  const alvo = new Date(enviada);
  alvo.setDate(alvo.getDate() + 7);
  alvo.setHours(0, 0, 0, 0);
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const msPorDia = 86400000;
  const dias = Math.round((alvo - hoje) / msPorDia);
  const dataStr = alvo.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }).replace(".", "");

  if (dias < 0) {
    const atraso = Math.abs(dias);
    return {
      aplicavel: true,
      label: `atrasado ${atraso}d`,
      cor: "#b91c1c", bold: true, diasRestantes: dias, dataAlvo: alvo,
    };
  }
  if (dias === 0) {
    return { aplicavel: true, label: "hoje", cor: "#b45309", bold: true, diasRestantes: 0, dataAlvo: alvo };
  }
  if (dias === 1) {
    return { aplicavel: true, label: "amanhã", cor: "#b45309", bold: false, diasRestantes: 1, dataAlvo: alvo };
  }
  return { aplicavel: true, label: dataStr, cor: "#6b7280", bold: false, diasRestantes: dias, dataAlvo: alvo };
}

// ─── Probabilidade de fechamento (só em "Em aberto") ─────────────────────
// Retorna um dos 3 valores válidos: 25, 50, 75. Default = 50.
function getProbOrc(orc) {
  const status = orc.status || "rascunho";
  if (status !== "aberto") return null;
  const v = orc.probabilidade;
  if (v === 25 || v === 50 || v === 75) return v;
  return 50;
}

// Cores por nível de probabilidade
const PROB_COLORS = {
  25: { ring: "#d97706", bg: "#fef3c7", text: "#92400e" },
  50: { ring: "#4f46e5", bg: "#e0e7ff", text: "#3730a3" },
  75: { ring: "#16a34a", bg: "#dcfce7", text: "#166534" },
};

// Paleta S2: tags de status monocromático (slate)
const STATUS_STYLES_S2 = {
  rascunho: { label: "Rascunho",  bg: "#f1f5f9", color: "#94a3b8", border: "transparent" },
  aberto:   { label: "Em aberto", bg: "#dbeafe", color: "#1e40af", border: "transparent" },
  ganho:    { label: "Ganho",     bg: "#334155", color: "#ffffff", border: "transparent" },
  perdido:  { label: "Perdido",   bg: "#f8fafc", color: "#cbd5e1", border: "#e2e8f0" },
};

// Paleta P4: dots de serviços (slate 3 tons)
const SERVICO_DOT_COLORS = {
  arq: "#334155", // slate-700
  eng: "#64748b", // slate-500
  mar: "#94a3b8", // slate-400
  div: "#cbd5e1", // slate-300
};

// ─── Componente: ring de probabilidade (SVG circular com % no centro) ───
function ProbRing({ prob, size = 32, onChange = null }) {
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    if (!menuOpen) return;
    const h = (e) => { if (!e.target.closest("[data-prob-ring]")) setMenuOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [menuOpen]);

  const cores = PROB_COLORS[prob] || PROB_COLORS[50];
  const stroke = 3;
  const r = (size / 2) - stroke;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - (prob / 100));
  const cx = size / 2;
  const fontSize = size >= 36 ? 10.5 : 9.5;
  const clickable = typeof onChange === "function";

  return (
    <div data-prob-ring style={{ position: "relative", display: "inline-block" }}>
      <div
        onClick={(e) => {
          if (!clickable) return;
          e.stopPropagation();
          setMenuOpen(v => !v);
        }}
        title={`${prob}% de probabilidade${clickable ? " — clique para alterar" : ""}`}
        style={{
          position: "relative",
          display: "inline-flex", alignItems: "center", justifyContent: "center",
          width: size, height: size, flexShrink: 0,
          cursor: clickable ? "pointer" : "default",
        }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <circle cx={cx} cy={cx} r={r} fill="none" stroke="#f3f4f6" strokeWidth={stroke} />
          <circle
            cx={cx} cy={cx} r={r} fill="none"
            stroke={cores.ring} strokeWidth={stroke}
            strokeDasharray={c} strokeDashoffset={offset}
            transform={`rotate(-90 ${cx} ${cx})`}
            strokeLinecap="round"
          />
        </svg>
        <span style={{
          position: "absolute", inset: 0,
          display: "flex", alignItems: "center", justifyContent: "center",
          fontVariantNumeric: "tabular-nums",
          fontWeight: 700, letterSpacing: -0.3,
          fontSize, color: cores.ring,
        }}>
          {prob}%
        </span>
      </div>
      {menuOpen && clickable && (
        <div style={{
          position: "absolute", left: 0, top: `calc(100% + 6px)`, zIndex: 60,
          background: "#fff", border: "2px solid #d1d5db", borderRadius: 12,
          boxShadow: "0 4px 16px rgba(0,0,0,0.1)", minWidth: 100, overflow: "hidden",
        }}>
          <div style={{ padding: "6px 10px 4px", fontSize: 10, fontWeight: 600, color: "#9ca3af", textTransform: "uppercase", letterSpacing: 0.5 }}>
            Probabilidade
          </div>
          {[25, 50, 75].map(v => {
            const vc = PROB_COLORS[v];
            const sel = v === prob;
            return (
              <button key={v}
                onClick={(e) => { e.stopPropagation(); setMenuOpen(false); onChange && onChange(v); }}
                style={{
                  display: "flex", alignItems: "center", gap: 8,
                  width: "100%", textAlign: "left",
                  background: sel ? "#f4f5f7" : "transparent",
                  border: "none",
                  padding: "7px 12px", fontSize: 12.5,
                  color: "#262421", fontFamily: "inherit",
                  cursor: "pointer",
                  fontWeight: sel ? 600 : 400,
                }}
                onMouseEnter={e => { if (!sel) e.currentTarget.style.background = "#fafbfc"; }}
                onMouseLeave={e => { if (!sel) e.currentTarget.style.background = "transparent"; }}>
                <span style={{ width: 8, height: 8, borderRadius: "50%", background: vc.ring }} />
                {v}%
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Componente: linha de dots de serviços (Arq · Eng · Marc) ──────────
function ServicosDots({ orc, textColor = "#6b7280", sepColor = "#d1d5db" }) {
  const items = [];
  if (orc.incluiArq)        items.push({ key: "arq", label: "Arq",  color: SERVICO_DOT_COLORS.arq });
  if (orc.incluiEng)        items.push({ key: "eng", label: "Eng",  color: SERVICO_DOT_COLORS.eng });
  if (orc.incluiMarcenaria) items.push({ key: "mar", label: "Marc", color: SERVICO_DOT_COLORS.mar });
  if (txtDiversosDe(orc).length) items.push({ key: "div", label: "Div", color: SERVICO_DOT_COLORS.div });
  if (items.length === 0)   items.push({ key: "arq", label: "Arq",  color: SERVICO_DOT_COLORS.arq }); // fallback
  const nodes = [];
  items.forEach((it, i) => {
    if (i > 0) {
      nodes.push(<span key={`sep-${it.key}`} style={{ color: sepColor, margin: "0 2px" }}>·</span>);
    }
    nodes.push(
      <span key={`dot-${it.key}`} style={{
        display: "inline-block", width: 5, height: 5, borderRadius: "50%",
        background: it.color,
      }} />
    );
    nodes.push(<span key={`lbl-${it.key}`}>{it.label}</span>);
  });
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, color: textColor }}>
      {nodes}
    </span>
  );
}

// ─── Card de orçamento na lista ──────────────────
function OrcCard({ orc, clientes, onAbrir, onAction, onChangeProb, perm }) {
  const cliente = clientes.find(c => c.id === orc.clienteId);
  const nomeCliente = cliente?.nome || orc.cliente || "—";
  const status = orc.status || "rascunho";
  const area = orc.resultado?.areaTotal || 0;
  const [menuOpen, setMenuOpen] = useState(false);
  // Fallback defensivo: se perm não foi passado (componente usado em outro lugar), busca agora
  if (!perm) perm = getPermissoes("projetos");

  // Fecha menu ao clicar fora
  useEffect(() => {
    if (!menuOpen) return;
    const handler = (e) => {
      if (!e.target.closest(`[data-orc-menu="${orc.id}"]`)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [menuOpen, orc.id]);

  // Valor total: usa última proposta se existir, senão resultado do cálculo base
  const ultimaProposta = orc.propostas && orc.propostas.length > 0
    ? orc.propostas[orc.propostas.length - 1]
    : null;
  // Só soma a engenharia/arquitetura que foi incluída (orcValorTotal)
  const valorTotal = orcValorTotal(orc);

  const tipo = orc.tipo || "—";
  const ref = orc.referencia || "";
  const refEmpty = !orc.referencia;

  const tag = STATUS_STYLES_S2[status] || STATUS_STYLES_S2.rascunho;
  const venc = calcVencimentoOrc(orc);
  const follow = calcFollowUp(orc);
  const prob = getProbOrc(orc);
  const mostrarRing = status === "aberto" && prob != null;
  const mostrarLinhaPrazos = status === "aberto" && (venc.aplicavel || follow.aplicavel);

  return (
    <div
      onClick={() => onAbrir("ver")}
      style={{
        background:"#fafbfc", border:"1px solid #eef0f3", borderRadius: 14,
        padding:"13px 14px",
        transition:"all 0.12s", cursor:"pointer",
        display:"flex", flexDirection:"column", gap:9,
        minWidth:0,
      }}
      onMouseEnter={e => { e.currentTarget.style.borderColor = "#d1d5db"; e.currentTarget.style.background = "#fff"; }}
      onMouseLeave={e => { e.currentTarget.style.borderColor = "#eef0f3"; e.currentTarget.style.background = "#fafbfc"; }}
    >
      {/* Head: Ring (se aberto) | Nome + Ref | Valor + Tipo/Área */}
      <div style={{ display:"flex", alignItems:"center", gap:10, minWidth:0 }}>
        {mostrarRing && (
          <div onClick={e => e.stopPropagation()}>
            <ProbRing
              prob={prob}
              size={32}
              onChange={onChangeProb ? (v) => onChangeProb(orc, v) : null}
            />
          </div>
        )}
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{
            fontSize:13.5, fontWeight:600, color:"#262421",
            overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap",
          }}>
            {nomeCliente}
          </div>
          <div style={{
            fontSize:11.5,
            color: refEmpty ? "#9ca3af" : "#6b7280",
            fontStyle: refEmpty ? "italic" : "normal",
            overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap",
          }}>
            {refEmpty ? "sem referência" : ref}
          </div>
        </div>
        <div style={{
          display:"flex", flexDirection:"column", alignItems:"flex-end", gap:2,
          flexShrink:0,
        }}>
          {valorTotal > 0 && (
            <div style={{
              fontSize:14.5, fontWeight:600, color:"#262421",
              fontVariantNumeric:"tabular-nums", whiteSpace:"nowrap",
            }}>
              R$ {valorTotal.toLocaleString("pt-BR", { minimumFractionDigits:0, maximumFractionDigits:0 })}
            </div>
          )}
          <div style={{ fontSize:10, color:"#9ca3af", whiteSpace:"nowrap" }}>
            {tipo}{area > 0 ? ` · ${area.toLocaleString("pt-BR")}m²` : ""}
          </div>
        </div>
      </div>

      {/* Linha de prazos (só em aberto) */}
      {mostrarLinhaPrazos && (
        <div style={{ display:"flex", alignItems:"center", gap:8, flexWrap:"wrap", fontSize:11 }}>
          {venc.aplicavel && (
            <span style={{
              display:"inline-flex", alignItems:"center", gap:4,
              padding:"2px 7px", borderRadius: 14,
              fontSize:10.5, fontWeight: venc.bold ? 600 : 500,
              background: venc.cor === "#b91c1c" ? "#fef2f2" : "#f3f4f6",
              color: venc.cor,
            }}>
              ⏱ {venc.label === "Vencido" || venc.label === "Vence hoje"
                ? venc.label
                : `Vence em ${venc.label}`}
            </span>
          )}
          {follow.aplicavel && (
            <span style={{
              display:"inline-flex", alignItems:"center", gap:4,
              fontSize:10.5, fontWeight: follow.bold ? 600 : 500,
              color: follow.cor,
            }}>
              📞 Follow-up: {follow.label}
            </span>
          )}
        </div>
      )}

      {/* Footer: ID · Status · Dots | badge proposta | menu ⋯ */}
      <div style={{
        display:"flex", alignItems:"center", justifyContent:"space-between",
        gap:8, paddingTop:8, borderTop:"0.5px solid #eef0f3",
        minHeight:22,
      }}>
        <div style={{ display:"flex", alignItems:"center", gap:10, flexWrap:"wrap", fontSize:11, color:"#6b7280" }}>
          <span style={{
            fontSize:10, color:"#9ca3af",
            fontVariantNumeric:"tabular-nums",
            background:"#eef0f3", padding:"1px 6px", borderRadius:4, fontWeight:500,
          }}>{orc.id}</span>
          <span style={{
            fontSize:9.5, fontWeight:600, textTransform:"uppercase", letterSpacing:0.5,
            padding:"2px 6px", borderRadius:4,
            background: tag.bg, color: tag.color,
            border: tag.border !== "transparent" ? `0.5px solid ${tag.border}` : "none",
          }}>{tag.label}</span>
          <ServicosDots orc={orc} />
          {orc.propostas && orc.propostas.length > 1 && !orc.expirouEm && (
            <span
              onClick={(e) => { e.stopPropagation(); onAbrir("verProposta"); }}
              title="Ver última proposta enviada"
              style={{
                fontSize:9.5, fontWeight:700,
                color:"#16a34a", background:"#dcfce7",
                padding:"1px 6px", borderRadius:4,
                fontVariantNumeric:"tabular-nums", cursor:"pointer",
              }}>
              v{orc.propostas.length}
            </span>
          )}
          {/* expirou e depois foi ganho: o aviso não vale mais */}
          {orc.expirouEm && orc.status !== "ganho" && (
            <span
              onClick={(e) => { e.stopPropagation(); onAbrir("verProposta"); }}
              style={{
                fontSize:10, color:"#b91c1c", fontWeight:500, cursor:"pointer",
              }}>
              ⚠ Proposta expirou
            </span>
          )}
        </div>

        {!perm.isVisualizador && (
        <div onClick={e => e.stopPropagation()}>
          <div style={{ position:"relative" }} data-orc-menu={orc.id}>
            <button onClick={() => setMenuOpen(v => !v)}
              style={{
                background:"transparent", border:"none",
                fontSize:16, color:"#9ca3af", padding:"2px 8px",
                cursor:"pointer", borderRadius:4, fontFamily:"inherit", lineHeight:1,
              }}
              onMouseEnter={e => { e.currentTarget.style.background = "#eef0f3"; }}
              onMouseLeave={e => { e.currentTarget.style.background = "transparent"; }}>
              ⋯
            </button>
            {menuOpen && (
              <div style={{
                position:"absolute", right:0, top:"calc(100% + 4px)", zIndex:999,
                background:"#fff", border:"2px solid #d1d5db", borderRadius: 12,
                boxShadow:"0 4px 16px rgba(0,0,0,0.1)",
                overflow:"hidden",
              }}>
                <button
                  disabled={status === "ganho"}
                  onClick={() => { setMenuOpen(false); onAction && onAction("ganho", orc); }}
                  style={{
                    display:"block", width:"100%", textAlign:"left",
                    background: status === "ganho" ? "#f0fdf4" : "transparent",
                    border:"none",
                    color: status === "ganho" ? "#16a34a" : "#374151",
                    padding:"7px 14px 7px 12px", fontSize:12.5,
                    cursor: status === "ganho" ? "not-allowed" : "pointer",
                    fontFamily:"inherit",
                    fontWeight: status === "ganho" ? 600 : 400,
                    whiteSpace:"nowrap",
                  }}>
                  {status === "ganho" ? "✓ Ganho" : "Ganho"}
                </button>
                {status === "ganho" && (
                  <button data-vk-orc-contrato="1"
                    onClick={() => { setMenuOpen(false); onAction && onAction("contrato", orc); }}
                    style={{ display:"block", width:"100%", textAlign:"left", background:"transparent", border:"none",
                      color:"#0474f4", padding:"7px 14px 7px 12px", fontSize:12.5, cursor:"pointer", fontFamily:"inherit", fontWeight:600, whiteSpace:"nowrap" }}>
                    Gerar contrato
                  </button>
                )}
                <button
                  onClick={() => { setMenuOpen(false); onAction && onAction("perdido", orc); }}
                  style={{
                    display:"block", width:"100%", textAlign:"left",
                    background: status === "perdido" ? "#fef2f2" : "transparent",
                    border:"none",
                    color: status === "perdido" ? "#dc2626" : "#374151",
                    padding:"7px 14px 7px 12px", fontSize:12.5, cursor:"pointer",
                    fontFamily:"inherit",
                    fontWeight: status === "perdido" ? 600 : 400,
                    whiteSpace:"nowrap",
                  }}>
                  {status === "perdido" ? "✓ Perdido" : "Perdido"}
                </button>
                {perm.podeExcluir && (
                <button
                  onClick={() => { setMenuOpen(false); onAction && onAction("excluir", orc); }}
                  style={{
                    display:"block", width:"100%", textAlign:"left",
                    background:"transparent", border:"none",
                    color:"#dc2626", padding:"7px 14px 7px 12px", fontSize:12.5,
                    cursor:"pointer", fontFamily:"inherit", whiteSpace:"nowrap",
                  }}>
                  Excluir
                </button>
                )}
              </div>
            )}
          </div>
        </div>
        )}
      </div>
    </div>
  );
}

// ─── Toggle Tabela/Cards (persiste escolha no localStorage) ───────────────
// Uso: const [viz, setViz] = useVisualizacaoOrcamentos();
//      <ToggleVisualizacao viz={viz} setViz={setViz} />
const VIZ_STORAGE_KEY = "vicke:orcamentos:view";

function useVisualizacaoOrcamentos() {
  const [viz, setVizState] = useState(() => {
    try {
      const v = localStorage.getItem(VIZ_STORAGE_KEY);
      return (v === "tabela" || v === "cards") ? v : "cards";
    } catch { return "cards"; }
  });
  const setViz = (v) => {
    setVizState(v);
    try { localStorage.setItem(VIZ_STORAGE_KEY, v); } catch {}
  };
  return [viz, setViz];
}

function ToggleVisualizacao({ viz, setViz }) {
  const btn = (v, label, icon) => (
    <button
      onClick={() => setViz(v)}
      style={{
        display:"inline-flex", alignItems:"center", gap:6,
        padding:"5px 10px", borderRadius:6,
        fontSize:12, fontFamily:"inherit",
        color: viz === v ? "#262421" : "#6b7280",
        background: viz === v ? "#fff" : "transparent",
        border:"none",
        fontWeight: viz === v ? 600 : 400,
        boxShadow: viz === v ? "0 0 0 0.5px #e5e7eb" : "none",
        cursor:"pointer",
      }}>
      {icon}
      {label}
    </button>
  );
  // Icons (SVG inline pra manter controle fino)
  const iconRows = (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5">
      <line x1="2" y1="4" x2="12" y2="4"/><line x1="2" y1="7" x2="12" y2="7"/><line x1="2" y1="10" x2="12" y2="10"/>
    </svg>
  );
  const iconCards = (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5">
      <rect x="2" y="3" width="10" height="3" rx="1"/><rect x="2" y="8" width="10" height="3" rx="1"/>
    </svg>
  );
  return (
    <div style={{
      display:"inline-flex",
      background:"#f4f5f7",
      borderRadius: 12,
      padding:3,
      gap:2,
    }}>
      {btn("tabela", "Tabela", iconRows)}
      {btn("cards",  "Cards",  iconCards)}
    </div>
  );
}

// ─── Linha de tabela (versão compacta do OrcCard) ─────────────────────────
function OrcRow({ orc, clientes, onAbrir, onAction, showCliente = true,
                 modoSelecao = false, selecionado = false, onToggleSelecao = null,
                 onChangeProb = null, perm = null }) {
  const cliente = clientes.find(c => c.id === orc.clienteId);
  const nomeCliente = cliente?.nome || orc.cliente || "—";
  const status = orc.status || "rascunho";
  const area = orc.resultado?.areaTotal || 0;
  const [menuOpen, setMenuOpen] = useState(false);
  if (!perm) perm = getPermissoes("projetos");

  useEffect(() => {
    if (!menuOpen) return;
    const handler = (e) => {
      if (!e.target.closest(`[data-orc-menu-row="${orc.id}"]`)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [menuOpen, orc.id]);

  // Mesma lógica de valor do OrcCard
  const ultimaProposta = orc.propostas && orc.propostas.length > 0
    ? orc.propostas[orc.propostas.length - 1]
    : null;
  // Só soma a engenharia/arquitetura que foi incluída (orcValorTotal)
  const valorTotal = orcValorTotal(orc);

  const tipo = orc.tipo || "—";
  const refRaw = orc.referencia || "";
  const refEmpty = !refRaw || refRaw === "(sem referência)";
  const venc = calcVencimentoOrc(orc);
  const follow = calcFollowUp(orc);
  const prob = getProbOrc(orc);

  // Paleta S2 (slate monocromático)
  const tag = STATUS_STYLES_S2[status] || STATUS_STYLES_S2.rascunho;

  // Grid novo: ☐ | ID | Cliente/Ref | Tipo/Área | Venc. | Follow | Prob | Status | Total | ⋯
  const gridCols = "26px 85px 1.6fr 1fr 75px 75px 60px 90px 105px 34px";

  return (
    <div
      onClick={() => {
        // No modo seleção, clique na linha toggle seleção (em vez de abrir)
        if (modoSelecao) {
          onToggleSelecao && onToggleSelecao(orc.id);
        } else {
          onAbrir("ver");
        }
      }}
      style={{
        display:"grid",
        gridTemplateColumns: gridCols,
        alignItems:"center", gap:12,
        padding:"10px 14px",
        borderBottom:"0.5px solid #f1f2f4",
        cursor:"pointer", transition:"background 0.1s",
        fontSize:13,
        background: selecionado ? "#f0f9ff" : "transparent",
      }}
      onMouseEnter={e => { if (!selecionado) e.currentTarget.style.background = "#fafbfc"; }}
      onMouseLeave={e => { if (!selecionado) e.currentTarget.style.background = "transparent"; }}
    >
      {/* Coluna -1: Checkbox de seleção (só no modo seleção; senão espaço vazio) */}
      <div onClick={e => e.stopPropagation()} style={{ display:"flex", alignItems:"center" }}>
        {modoSelecao && (
          <CheckboxSelecao
            estado={selecionado}
            onClick={() => onToggleSelecao && onToggleSelecao(orc.id)}
            ariaLabel={`Selecionar ${orc.id}`}
          />
        )}
      </div>

      {/* Coluna 0: ID (pill) */}
      <div style={{ display:"flex", alignItems:"center", minWidth:0 }}>
        <span style={{
          fontSize:10, color:"#9ca3af",
          fontVariantNumeric:"tabular-nums",
          background:"#eef0f3",
          padding:"1px 6px", borderRadius:4, fontWeight:500,
          overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap",
        }}>
          {orc.id}
        </span>
      </div>

      {/* Coluna 1: Cliente em cima, Referência embaixo */}
      <div style={{ minWidth:0 }}>
        <div style={{ display:"flex", alignItems:"center", gap:6, overflow:"hidden" }}>
          {showCliente && (
            <span style={{ fontWeight:600, color:"#262421", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
              {nomeCliente}
            </span>
          )}
          {orc.propostas && orc.propostas.length > 0 && !orc.expirouEm && (
            <span
              onClick={(e) => { e.stopPropagation(); onAbrir("verProposta"); }}
              title={orc.propostas.length > 1 ? `${orc.propostas.length} versões — ver última` : "Ver proposta enviada"}
              style={{
                display:"inline-flex", alignItems:"center", gap:3,
                fontSize:11, color:"#16a34a", fontWeight:500,
                cursor:"pointer", flexShrink:0,
              }}>
              📄
              {orc.propostas.length > 1 && (
                <span style={{
                  fontSize:9.5, fontWeight:700,
                  color:"#16a34a", background:"#dcfce7",
                  padding:"1px 5px", borderRadius:6,
                  fontVariantNumeric:"tabular-nums",
                }}>
                  v{orc.propostas.length}
                </span>
              )}
            </span>
          )}
        </div>
        <div style={{
          fontSize:12, marginTop:2,
          color: refEmpty ? "#9ca3af" : "#6b7280",
          fontStyle: refEmpty ? "italic" : "normal",
          overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap",
        }}>
          {refEmpty ? "sem referência" : refRaw}
        </div>
      </div>

      {/* Coluna 2: Tipo · Área */}
      <div style={{ color:"#6b7280", fontSize:12, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
        {tipo}{area > 0 ? ` · ${area.toLocaleString("pt-BR")}m²` : ""}
      </div>

      {/* Coluna 3: Venc. */}
      <div style={{
        fontSize:12,
        color: venc.aplicavel ? venc.cor : "#d1d5db",
        fontWeight: venc.bold ? 600 : (venc.aplicavel ? 500 : 400),
        fontVariantNumeric:"tabular-nums",
      }}>
        {venc.aplicavel ? venc.label : "—"}
      </div>

      {/* Coluna 4: Follow-up */}
      <div style={{
        fontSize:12,
        color: follow.aplicavel ? follow.cor : "#d1d5db",
        fontWeight: follow.bold ? 600 : (follow.aplicavel ? 500 : 400),
        fontVariantNumeric:"tabular-nums",
      }}>
        {follow.aplicavel ? follow.label : "—"}
      </div>

      {/* Coluna 5: Prob. (só em aberto) */}
      <div onClick={e => e.stopPropagation()}>
        {prob != null ? (
          (() => {
            const pc = PROB_COLORS[prob] || PROB_COLORS[50];
            const clickable = typeof onChangeProb === "function";
            const pill = (
              <span style={{
                display:"inline-flex", alignItems:"center", justifyContent:"center",
                fontSize:10.5, fontWeight:600,
                padding:"1px 7px", borderRadius: 14,
                background: pc.bg, color: pc.text,
                fontVariantNumeric:"tabular-nums",
                cursor: clickable ? "pointer" : "default",
              }}>{prob}%</span>
            );
            // Se clickable, usa o mesmo ProbRing pra consistência de interação
            if (clickable) {
              return (
                <ProbRing
                  prob={prob}
                  size={22}
                  onChange={(v) => onChangeProb(orc, v)}
                />
              );
            }
            return pill;
          })()
        ) : (
          <span style={{ color:"#9ca3af", fontSize:12 }}>—</span>
        )}
      </div>

      {/* Coluna 6: Status (paleta S2) */}
      <div>
        <span style={{
          fontSize:9.5, fontWeight:600, textTransform:"uppercase", letterSpacing:0.5,
          padding:"2px 6px", borderRadius:4,
          background: tag.bg, color: tag.color,
          border: tag.border !== "transparent" ? `0.5px solid ${tag.border}` : "none",
          whiteSpace:"nowrap",
        }}>{tag.label}</span>
      </div>

      {/* Coluna 7: Total */}
      <div style={{ textAlign:"right", fontWeight:600, color:"#262421", fontVariantNumeric:"tabular-nums" }}>
        {valorTotal > 0 ? `R$ ${valorTotal.toLocaleString("pt-BR", { minimumFractionDigits:0, maximumFractionDigits:0 })}` : "—"}
      </div>

      {/* Coluna 7: Menu ações */}
      {perm.isVisualizador ? (
        <div></div>
      ) : (
      <div style={{ position:"relative", display:"flex", justifyContent:"flex-end" }}
           onClick={e => e.stopPropagation()} data-orc-menu-row={orc.id}>
        <button onClick={() => setMenuOpen(v => !v)}
          style={{
            background:"transparent", border:"none",
            fontSize:16, color:"#9ca3af", padding:"4px 8px",
            cursor:"pointer", borderRadius:4, fontFamily:"inherit", lineHeight:1,
          }}
          onMouseEnter={e => { e.currentTarget.style.background = "#f3f4f6"; }}
          onMouseLeave={e => { e.currentTarget.style.background = "transparent"; }}>
          ⋯
        </button>
        {menuOpen && (
          <div style={{
            position:"absolute", right:0, top:"calc(100% + 4px)", zIndex:999,
            background:"#fff", border:"2px solid #d1d5db", borderRadius: 12,
            boxShadow:"0 4px 16px rgba(0,0,0,0.1)", overflow:"hidden", minWidth:130,
          }}>
            <button
              disabled={status === "ganho"}
              onClick={() => { setMenuOpen(false); onAction && onAction("ganho", orc); }}
              style={{ ...menuItemStyle,
                background: status === "ganho" ? "#f0fdf4" : "transparent",
                color: status === "ganho" ? "#16a34a" : "#374151",
                cursor: status === "ganho" ? "not-allowed" : "pointer",
                fontWeight: status === "ganho" ? 600 : 400 }}>
              {status === "ganho" ? "✓ Ganho" : "Ganho"}
            </button>
            {status === "ganho" && (
              <button data-vk-orc-contrato="1"
                onClick={() => { setMenuOpen(false); onAction && onAction("contrato", orc); }}
                style={{ ...menuItemStyle, color:"#0474f4", fontWeight:600 }}>
                Gerar contrato
              </button>
            )}
            <button
              onClick={() => { setMenuOpen(false); onAction && onAction("perdido", orc); }}
              style={{ ...menuItemStyle,
                background: status === "perdido" ? "#fef2f2" : "transparent",
                color: status === "perdido" ? "#dc2626" : "#374151",
                fontWeight: status === "perdido" ? 600 : 400 }}>
              {status === "perdido" ? "✓ Perdido" : "Perdido"}
            </button>
            {perm.podeExcluir && (
              <>
                <div style={{ borderTop:"0.5px solid #f1f2f4" }} />
                <button
                  onClick={() => { setMenuOpen(false); onAction && onAction("excluir", orc); }}
                  style={{ ...menuItemStyle, color:"#dc2626" }}>
                  Excluir
                </button>
              </>
            )}
          </div>
        )}
      </div>
      )}
    </div>
  );
}

const menuItemStyle = {
  display:"block", width:"100%", textAlign:"left",
  background:"transparent", border:"none",
  color:"#374151", padding:"7px 14px", fontSize:12.5,
  cursor:"pointer", fontFamily:"inherit", whiteSpace:"nowrap",
};

// ─── Componentes de ordenação e filtros ─────────────────────────────────

// Checkbox visual usado na seleção em massa. Aceita 3 estados: false, true, "indet"
function CheckboxSelecao({ estado, onClick, ariaLabel }) {
  const marcado = estado === true;
  const indet = estado === "indet";
  return (
    <button
      onClick={(e) => { e.stopPropagation(); onClick && onClick(e); }}
      aria-label={ariaLabel || "Selecionar"}
      style={{
        width:14, height:14, padding:0,
        border: `1px solid ${marcado || indet ? "#262421" : "#9ca3af"}`,
        borderRadius:3,
        background: marcado ? "#262421" : "#fff",
        display:"inline-flex", alignItems:"center", justifyContent:"center",
        cursor:"pointer", fontFamily:"inherit",
      }}>
      {marcado && <span style={{ color:"#fff", fontSize:10, fontWeight:700, lineHeight:1 }}>✓</span>}
      {indet && <span style={{ color:"#262421", fontSize:14, fontWeight:700, lineHeight:1, marginTop:-2 }}>−</span>}
    </button>
  );
}

// Barra preta de ações que aparece enquanto o modo seleção está ativo.
// Mostra "Sair da seleção" quando nada está marcado, e ações completas quando há marcações.
function BarraSelecao({ selecionados, totalVisivel, onSelecionarTodos, onLimpar, onExcluir, onSair }) {
  const size = selecionados ? selecionados.size : 0;
  const todosMarcados = size >= totalVisivel;
  return (
    <div style={{
      background:"#262421", color:"#fff",
      padding:"10px 16px", borderRadius:9,
      display:"flex", alignItems:"center", justifyContent:"space-between",
      marginBottom:12, fontSize:13, flexWrap:"wrap", gap:12,
    }}>
      <div style={{ display:"flex", gap:12, alignItems:"center", flexWrap:"wrap" }}>
        <span style={{ fontWeight:600 }}>
          {size === 0
            ? "Modo seleção"
            : `${size} ${size === 1 ? "selecionado" : "selecionados"}`}
        </span>
        {size > 0 && !todosMarcados && (
          <button onClick={onSelecionarTodos}
            style={{
              padding:"4px 10px", fontSize:12.5,
              background:"transparent", border:"none",
              color:"rgba(255,255,255,0.75)",
              cursor:"pointer", fontFamily:"inherit",
              textDecoration:"underline",
            }}>
            Selecionar todos ({totalVisivel})
          </button>
        )}
      </div>
      <div style={{ display:"flex", gap:8, alignItems:"center" }}>
        {size > 0 ? (
          <>
            <button onClick={onLimpar}
              style={{
                padding:"5px 12px", fontSize:12.5,
                background:"transparent",
                border:"1px solid rgba(255,255,255,0.3)",
                borderRadius:6, color:"#fff",
                cursor:"pointer", fontFamily:"inherit",
              }}>
              Limpar
            </button>
            <button onClick={onExcluir}
              style={{
                padding:"6px 14px", fontSize:12.5,
                background:"#dc2626", border:"none",
                borderRadius:6, color:"#fff", fontWeight:500,
                cursor:"pointer", fontFamily:"inherit",
              }}>
              Excluir {size}
            </button>
          </>
        ) : (
          <button onClick={onSair}
            style={{
              padding:"5px 12px", fontSize:12.5,
              background:"transparent",
              border:"1px solid rgba(255,255,255,0.3)",
              borderRadius:6, color:"#fff",
              cursor:"pointer", fontFamily:"inherit",
            }}>
            Sair da seleção
          </button>
        )}
      </div>
    </div>
  );
}

// Modal estilizado pra confirmar exclusão em massa com lista de IDs
function ModalConfirmarExclusaoMassa({ orcs, clientes, onConfirmar, onCancelar }) {
  const lista = orcs.slice(0, 10); // limita preview pra 10 primeiros
  const temMais = orcs.length > 10;
  return (
    <div
      style={{
        position:"fixed", inset:0,
        background:"rgba(0,0,0,0.5)", zIndex:9999,
        display:"flex", alignItems:"center", justifyContent:"center", padding:20,
      }}>
      <div onClick={e => e.stopPropagation()}
        style={{
          background:"#fff", borderRadius: 16,
          padding:"24px 24px 20px", maxWidth:460, width:"100%",
          boxShadow:"0 8px 32px rgba(0,0,0,0.2)",
          maxHeight:"80vh", display:"flex", flexDirection:"column",
        }}>
        <div style={{ fontSize:16, fontWeight:700, color:"#262421", marginBottom:6 }}>
          Excluir {orcs.length} {orcs.length === 1 ? "orçamento" : "orçamentos"}?
        </div>
        <div style={{ fontSize:13, color:"#6b7280", marginBottom:16, lineHeight:1.5 }}>
          Esta ação não pode ser desfeita. Os seguintes orçamentos serão excluídos permanentemente:
        </div>
        <div style={{
          border:"0.5px solid #e5e7eb", borderRadius: 12,
          background:"#fafbfc", overflow:"auto", flex:1,
          marginBottom:20,
        }}>
          {lista.map(orc => {
            const cli = clientes.find(c => c.id === orc.clienteId);
            const nomeCli = cli?.nome || orc.cliente || "—";
            return (
              <div key={orc.id}
                style={{
                  display:"grid",
                  gridTemplateColumns:"85px 1fr auto",
                  gap:10,
                  padding:"8px 12px",
                  borderBottom:"0.5px solid #f1f2f4",
                  fontSize:12.5, alignItems:"center",
                }}>
                <span style={{ color:"#6b7280", fontVariantNumeric:"tabular-nums", fontWeight:500 }}>{orc.id}</span>
                <span style={{ color:"#262421", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
                  {nomeCli} <span style={{ color:"#9ca3af" }}>· {orc.referencia || "(sem referência)"}</span>
                </span>
                <span style={{ color:"#6b7280", fontSize:11 }}>{orc.tipo || "—"}</span>
              </div>
            );
          })}
          {temMais && (
            <div style={{ padding:"8px 12px", fontSize:12, color:"#6b7280", textAlign:"center", fontStyle:"italic" }}>
              + {orcs.length - 10} {orcs.length - 10 === 1 ? "outro" : "outros"}
            </div>
          )}
        </div>
        <div style={{ display:"flex", gap:8, justifyContent:"flex-end" }}>
          <button onClick={onCancelar}
            style={{
              background:"#fff", color:"#374151",
              border:"1px solid #d1d5db", borderRadius: 12,
              padding:"9px 18px", fontSize:13, fontWeight:500,
              cursor:"pointer", fontFamily:"inherit",
            }}>
            Cancelar
          </button>
          <button onClick={onConfirmar}
            style={{
              background:"#dc2626", color:"#fff",
              border:"none", borderRadius: 12,
              padding:"9px 20px", fontSize:13, fontWeight:600,
              cursor:"pointer", fontFamily:"inherit",
            }}>
            Excluir {orcs.length}
          </button>
        </div>
      </div>
    </div>
  );
}

// Chip mostrando um filtro ativo, com × pra remover
function FiltroChip({ label, onRemove }) {
  return (
    <span style={{
      display:"inline-flex", alignItems:"center", gap:6,
      fontSize:11.5, padding:"4px 4px 4px 10px",
      background:"#fdf6f0", color:"#b5652f",
      border:"0.5px solid rgba(181,101,47,0.35)", borderRadius: 16, fontWeight:500,
    }}>
      {label}
      <button onClick={onRemove}
        style={{
          background:"transparent", border:"none",
          color:"#b5652f", opacity:0.7,
          fontSize:13, fontWeight:700, padding:"0 6px", cursor:"pointer",
          fontFamily:"inherit", lineHeight:1,
        }}>×</button>
    </span>
  );
}

// Dropdown de ordenação pra visualização em cards
function SortDropdown({ sort, setSort }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const h = (e) => { if (!e.target.closest("[data-sort-drop]")) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);
  const opcoes = [
    { col:"id",      dir:"desc", label:"ID mais recente" },
    { col:"id",      dir:"asc",  label:"ID mais antigo" },
    { col:"cliente", dir:"asc",  label:"Cliente A → Z" },
    { col:"cliente", dir:"desc", label:"Cliente Z → A" },
    { col:"criado",  dir:"desc", label:"Mais recente primeiro" },
    { col:"criado",  dir:"asc",  label:"Mais antigo primeiro" },
    { col:"venc",    dir:"asc",  label:"Vencem antes" },
    { col:"total",   dir:"desc", label:"Maior valor" },
    { col:"total",   dir:"asc",  label:"Menor valor" },
  ];
  const atual = opcoes.find(o => o.col === sort.col && o.dir === sort.dir);
  return (
    <div data-sort-drop style={{ position:"relative" }}>
      <button
        onClick={() => setOpen(v => !v)}
        style={{
          display:"inline-flex", alignItems:"center", gap:6,
          padding:"6px 10px", fontSize:12, background:"#fff",
          border:"0.5px solid #e5e7eb", borderRadius:6,
          color:"#374151", cursor:"pointer", fontFamily:"inherit",
        }}>
        <span style={{ color:"#9ca3af" }}>Ordenar:</span>
        {atual ? atual.label : "Padrão"}
        <span style={{ fontSize:9, color:"#9ca3af" }}>▾</span>
      </button>
      {open && (
        <div style={{
          position:"absolute", top:"calc(100% + 4px)", right:0, zIndex:50,
          background:"#fff", border:"2px solid #d1d5db", borderRadius: 12,
          boxShadow:"0 4px 16px rgba(0,0,0,0.1)", minWidth:220, overflow:"hidden", padding:"6px 0",
        }}>
          {opcoes.map(o => {
            const ativo = o.col === sort.col && o.dir === sort.dir;
            return (
              <button key={`${o.col}-${o.dir}`}
                onClick={() => { setSort({ col: o.col, dir: o.dir }); setOpen(false); }}
                style={{
                  display:"block", width:"100%", textAlign:"left",
                  background:"transparent", border:"none",
                  padding:"7px 14px", fontSize:12.5,
                  color: ativo ? "#262421" : "#374151",
                  fontWeight: ativo ? 600 : 400,
                  cursor:"pointer", fontFamily:"inherit", whiteSpace:"nowrap",
                }}
                onMouseEnter={e => { e.currentTarget.style.background = "#f4f5f7"; }}
                onMouseLeave={e => { e.currentTarget.style.background = "transparent"; }}>
                {ativo ? "✓ " : "  "}{o.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Menu popover de uma coluna na tabela. Oferece ordenação + filtro (multiselect).
// Props:
//   col: nome da coluna ("cliente" | "tipo" | "criado" | "venc" | "status" | "total")
//   label: texto do cabeçalho
//   sort, setSort: state de ordenação atual
//   filtrosCol, setFiltrosCol: filtros multiselect por coluna
//   opcoesFiltro: array de { valor, label, count } ou null (coluna sem filtro)
//   chaveFiltro: chave dentro de filtrosCol ("clientes" | "tipos" | "status")
//   align: "left" | "right" pra posicionar popover
function ColunaMenu({ col, label, sort, setSort, filtrosCol, setFiltrosCol,
                     opcoesFiltro = null, chaveFiltro = null, align = "left" }) {
  const [open, setOpen] = useState(false);
  const [busca, setBusca] = useState("");
  // Estado PENDENTE: cópias locais que o usuário edita enquanto o menu está aberto.
  // Só são aplicadas (setSort/setFiltrosCol) quando clica OK.
  // Ao clicar Cancelar, fechar ou clicar fora, as mudanças são descartadas.
  const [sortPend, setSortPend] = useState(sort);
  const [filtroPend, setFiltroPend] = useState(() => new Set(chaveFiltro ? (filtrosCol[chaveFiltro] || []) : []));

  // Ao abrir: sincroniza pendente com o estado aplicado
  useEffect(() => {
    if (open) {
      setSortPend(sort);
      setFiltroPend(new Set(chaveFiltro ? (filtrosCol[chaveFiltro] || []) : []));
      setBusca("");
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fecha ao clicar fora — trata como Cancelar (não aplica)
  useEffect(() => {
    if (!open) return;
    const h = (e) => { if (!e.target.closest(`[data-col-menu="${col}"]`)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open, col]);

  const ativo = sort.col === col;
  const setaIco = ativo ? (sort.dir === "asc" ? "▲" : "▼") : "▾";
  const filtroAtivoCount = chaveFiltro ? (filtrosCol[chaveFiltro]?.size || 0) : 0;

  const opcoesFiltradas = opcoesFiltro && busca
    ? opcoesFiltro.filter(o => o.label.toLowerCase().includes(busca.toLowerCase()))
    : opcoesFiltro;

  const toggleFiltroPend = (valor) => {
    const atual = new Set(filtroPend);
    if (atual.has(valor)) atual.delete(valor);
    else atual.add(valor);
    setFiltroPend(atual);
  };

  const limparFiltroPend = () => setFiltroPend(new Set());

  const aplicarEFechar = () => {
    setSort(sortPend);
    if (chaveFiltro) {
      setFiltrosCol({ ...filtrosCol, [chaveFiltro]: filtroPend });
    }
    setOpen(false);
  };

  const cancelar = () => setOpen(false); // fecha sem aplicar

  // Detecta se o estado pendente difere do aplicado (pra habilitar/desabilitar OK sugestivamente)
  const temMudanca = (() => {
    if (sortPend.col !== sort.col || sortPend.dir !== sort.dir) return true;
    if (chaveFiltro) {
      const aplicado = filtrosCol[chaveFiltro] || new Set();
      if (aplicado.size !== filtroPend.size) return true;
      for (const v of filtroPend) if (!aplicado.has(v)) return true;
    }
    return false;
  })();

  return (
    <div data-col-menu={col} style={{ position:"relative", display:"inline-block" }}>
      <button
        onClick={() => setOpen(v => !v)}
        style={{
          display:"inline-flex", alignItems:"center", gap:5,
          fontSize:10, fontWeight:600, color: ativo || filtroAtivoCount > 0 ? "#262421" : "#9ca3af",
          textTransform:"uppercase", letterSpacing:0.6,
          background:"transparent", border:"none", padding:0,
          cursor:"pointer", fontFamily:"inherit",
        }}>
        {label}
        <span style={{ fontSize:9, color: ativo ? "#262421" : "#9ca3af" }}>{setaIco}</span>
        {filtroAtivoCount > 0 && (
          <span style={{
            fontSize:9, background:"#b5652f", color:"#fff",
            padding:"0 5px", borderRadius: 12, fontWeight:700, marginLeft:2,
          }}>{filtroAtivoCount}</span>
        )}
      </button>
      {open && (
        <div style={{
          position:"absolute",
          top:"calc(100% + 6px)",
          [align]: 0,
          zIndex:50,
          background:"#fff", border:"2px solid #d1d5db", borderRadius: 12,
          boxShadow:"0 4px 16px rgba(0,0,0,0.1)",
          minWidth:220, maxWidth:280, overflow:"hidden",
          textTransform:"none", letterSpacing:"0", fontWeight:400,
          display:"flex", flexDirection:"column",
        }}>
          {/* Ordenar */}
          <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", padding:"8px 14px 4px" }}>
            <span style={{ fontSize:10, fontWeight:600, color:"#9ca3af", textTransform:"uppercase", letterSpacing:0.5 }}>Ordenar</span>
            {sortPend.col === col && (
              <button onClick={() => setSortPend({ col: "cliente", dir: "asc" })}
                style={{ fontSize:11, color:"#6b7280", background:"transparent", border:"none", cursor:"pointer", textDecoration:"underline", fontFamily:"inherit", padding:0 }}
                title="Voltar ao padrão (Cliente A→Z)">
                limpar
              </button>
            )}
          </div>
          {["asc","desc"].map(d => {
            const labels = {
              id:       { asc:"Menor → Maior", desc:"Maior → Menor" },
              cliente:  { asc:"A → Z", desc:"Z → A" },
              tipo:     { asc:"A → Z", desc:"Z → A" },
              criado:   { asc:"Mais antigo", desc:"Mais recente" },
              venc:     { asc:"Vencem antes", desc:"Vencem depois" },
              followup: { asc:"Follow antes", desc:"Follow depois" },
              prob:     { asc:"Menor prob.", desc:"Maior prob." },
              status:   { asc:"Em aberto → Perdido", desc:"Perdido → Em aberto" },
              total:    { asc:"Menor valor", desc:"Maior valor" },
            };
            const sel = sortPend.col === col && sortPend.dir === d;
            return (
              <button key={d}
                onClick={() => setSortPend({ col, dir: d })}
                style={{
                  display:"block", width:"100%", textAlign:"left",
                  background:"transparent", border:"none",
                  padding:"6px 14px", fontSize:12.5,
                  color: sel ? "#262421" : "#374151",
                  fontWeight: sel ? 600 : 400,
                  cursor:"pointer", fontFamily:"inherit",
                }}
                onMouseEnter={e => { e.currentTarget.style.background = "#f4f5f7"; }}
                onMouseLeave={e => { e.currentTarget.style.background = "transparent"; }}>
                {sel ? "✓ " : "  "}{labels[col]?.[d] || d}
              </button>
            );
          })}

          {/* Filtro (se a coluna suporta) */}
          {opcoesFiltro && (
            <>
              <div style={{ borderTop:"0.5px solid #f1f2f4", marginTop:4 }} />
              <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", padding:"8px 14px 4px" }}>
                <span style={{ fontSize:10, fontWeight:600, color:"#9ca3af", textTransform:"uppercase", letterSpacing:0.5 }}>Filtrar</span>
                {filtroPend.size > 0 && (
                  <button onClick={limparFiltroPend}
                    style={{ fontSize:11, color:"#6b7280", background:"transparent", border:"none", cursor:"pointer", textDecoration:"underline", fontFamily:"inherit", padding:0 }}>
                    limpar
                  </button>
                )}
              </div>
              {/* Busca — só se há mais de 5 opções */}
              {opcoesFiltro.length > 5 && (
                <input
                  value={busca}
                  onChange={e => setBusca(e.target.value)}
                  placeholder="Buscar…"
                  style={{
                    margin:"4px 10px 6px", padding:"5px 10px", fontSize:12,
                    border:"0.5px solid #e5e7eb", borderRadius:5,
                    width:"calc(100% - 20px)", boxSizing:"border-box",
                    fontFamily:"inherit", outline:"none",
                  }}
                />
              )}
              <div style={{ maxHeight:220, overflowY:"auto" }}>
                {opcoesFiltradas.length === 0 ? (
                  <div style={{ padding:"8px 14px", fontSize:12, color:"#9ca3af" }}>Nenhum resultado</div>
                ) : opcoesFiltradas.map(op => {
                  const marcado = filtroPend.has(op.valor);
                  return (
                    <button key={op.valor}
                      onClick={() => toggleFiltroPend(op.valor)}
                      style={{
                        display:"flex", alignItems:"center", gap:8,
                        width:"100%", textAlign:"left",
                        background:"transparent", border:"none",
                        padding:"5px 14px", fontSize:12.5, color:"#374151",
                        cursor:"pointer", fontFamily:"inherit",
                      }}
                      onMouseEnter={e => { e.currentTarget.style.background = "#f4f5f7"; }}
                      onMouseLeave={e => { e.currentTarget.style.background = "transparent"; }}>
                      <span style={{
                        width:13, height:13, borderRadius:3,
                        border: `1px solid ${marcado ? "#262421" : "#9ca3af"}`,
                        background: marcado ? "#262421" : "#fff",
                        display:"flex", alignItems:"center", justifyContent:"center",
                        color:"#fff", fontSize:9, fontWeight:700, flexShrink:0,
                      }}>{marcado ? "✓" : ""}</span>
                      <span style={{ flex:1, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{op.label}</span>
                      {op.count != null && (
                        <span style={{ fontSize:11, color:"#9ca3af" }}>{op.count}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* Rodapé com OK/Cancelar */}
          <div style={{
            borderTop:"0.5px solid #f1f2f4",
            padding:"8px 10px",
            display:"flex", justifyContent:"flex-end", gap:6,
            background:"#fafbfc",
          }}>
            <button onClick={cancelar}
              style={{
                padding:"5px 12px", fontSize:12,
                background:"#fff", border:"0.5px solid #e5e7eb", borderRadius:5,
                color:"#374151", cursor:"pointer", fontFamily:"inherit",
              }}
              onMouseEnter={e => { e.currentTarget.style.background = "#f4f5f7"; }}
              onMouseLeave={e => { e.currentTarget.style.background = "#fff"; }}>
              Cancelar
            </button>
            <button onClick={aplicarEFechar}
              style={{
                padding:"5px 14px", fontSize:12,
                background: temMudanca ? "#262421" : "#6b7280",
                border:"none", borderRadius:5,
                color:"#fff", fontWeight:500,
                cursor:"pointer", fontFamily:"inherit",
              }}>
              OK
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// Header da tabela — cada coluna com menu de ordenação/filtro (estilo Excel)
function OrcRowHeader({ showCliente = true, sort, setSort, filtrosCol, setFiltrosCol,
                        orcamentos = [], clientes = [],
                        modoSelecao = false, onToggleModoSelecao = null,
                        selecionados = null, onToggleTodos = null, totalVisivel = 0 }) {
  // Grid: ☐ | ID | Cliente/Ref | Tipo/Área | Venc. | Follow | Prob | Status | Total | ⋯
  const gridCols = "26px 85px 1.6fr 1fr 75px 75px 60px 90px 105px 34px";

  const [menuAcoesOpen, setMenuAcoesOpen] = useState(false);
  useEffect(() => {
    if (!menuAcoesOpen) return;
    const h = (e) => { if (!e.target.closest("[data-hdr-acoes]")) setMenuAcoesOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [menuAcoesOpen]);

  // Monta opções de filtro por coluna a partir do dataset
  const opcoesCliente = (() => {
    if (!showCliente) return null;
    const mapa = new Map();
    orcamentos.forEach(o => {
      const cli = clientes.find(c => c.id === o.clienteId);
      const nome = cli?.nome || o.cliente || "—";
      mapa.set(nome, (mapa.get(nome) || 0) + 1);
    });
    return [...mapa.entries()]
      .sort((a, b) => a[0].localeCompare(b[0], "pt-BR"))
      .map(([nome, n]) => ({ valor: nome, label: nome, count: n }));
  })();
  const opcoesTipo = (() => {
    const mapa = new Map();
    orcamentos.forEach(o => { const t = o.tipo || "—"; mapa.set(t, (mapa.get(t) || 0) + 1); });
    return [...mapa.entries()]
      .sort((a, b) => a[0].localeCompare(b[0], "pt-BR"))
      .map(([t, n]) => ({ valor: t, label: t, count: n }));
  })();
  const opcoesStatus = (() => {
    const labels = { rascunho:"Rascunho", aberto:"Em aberto", ganho:"Ganho", perdido:"Perdido" };
    const mapa = new Map();
    orcamentos.forEach(o => { const s = o.status || "rascunho"; mapa.set(s, (mapa.get(s) || 0) + 1); });
    return [...mapa.entries()]
      .sort((a, b) => (labels[a[0]] || a[0]).localeCompare(labels[b[0]] || b[0], "pt-BR"))
      .map(([s, n]) => ({ valor: s, label: labels[s] || s, count: n }));
  })();

  // Estado do checkbox master
  const selSize = selecionados ? selecionados.size : 0;
  const masterEstado = selSize === 0 ? false : (selSize >= totalVisivel ? true : "indet");

  return (
    <div style={{
      display:"grid",
      gridTemplateColumns: gridCols,
      alignItems:"center", gap:12,
      padding:"9px 14px",
      borderBottom:"2px solid #d1d5db",
      background:"#fafbfc",
    }}>
      {/* Primeira coluna: checkbox master (modo seleção) OU botão ⋯ (modo normal) */}
      <div data-hdr-acoes style={{ position:"relative", display:"flex", alignItems:"center" }}>
        {modoSelecao ? (
          onToggleTodos && (
            <CheckboxSelecao
              estado={masterEstado}
              onClick={onToggleTodos}
              ariaLabel="Selecionar todos"
            />
          )
        ) : (
          onToggleModoSelecao && (
            <button
              onClick={() => setMenuAcoesOpen(v => !v)}
              title="Ações"
              style={{
                background:"transparent", border:"none",
                fontSize:14, color:"#9ca3af", lineHeight:1,
                padding:"2px 4px", cursor:"pointer", borderRadius:4,
                fontFamily:"inherit",
              }}
              onMouseEnter={e => { e.currentTarget.style.background = "#f3f4f6"; e.currentTarget.style.color = "#374151"; }}
              onMouseLeave={e => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = "#9ca3af"; }}>
              ⋯
            </button>
          )
        )}
        {menuAcoesOpen && !modoSelecao && (
          <div style={{
            position:"absolute", left:0, top:"calc(100% + 6px)", zIndex:60,
            background:"#fff", border:"2px solid #d1d5db", borderRadius: 12,
            boxShadow:"0 4px 16px rgba(0,0,0,0.1)", minWidth:180, overflow:"hidden",
            textTransform:"none", letterSpacing:0, fontWeight:400,
          }}>
            <button
              onClick={() => { setMenuAcoesOpen(false); onToggleModoSelecao && onToggleModoSelecao(); }}
              style={{
                display:"flex", alignItems:"center", gap:8,
                width:"100%", textAlign:"left",
                background:"transparent", border:"none",
                padding:"8px 14px", fontSize:12.5, color:"#374151",
                cursor:"pointer", fontFamily:"inherit",
              }}
              onMouseEnter={e => { e.currentTarget.style.background = "#f4f5f7"; }}
              onMouseLeave={e => { e.currentTarget.style.background = "transparent"; }}>
              <svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5">
                <rect x="2" y="2" width="10" height="10" rx="2"/>
                <path d="M5 7l1.5 1.5L9 6"/>
              </svg>
              Selecionar orçamentos
            </button>
          </div>
        )}
      </div>
      <ColunaMenu col="id" label="ID"
        sort={sort} setSort={setSort}
        filtrosCol={filtrosCol} setFiltrosCol={setFiltrosCol}
        align="left" />
      <ColunaMenu col="cliente" label={showCliente ? "Cliente · Referência" : "Referência"}
        sort={sort} setSort={setSort}
        filtrosCol={filtrosCol} setFiltrosCol={setFiltrosCol}
        opcoesFiltro={opcoesCliente} chaveFiltro={showCliente ? "clientes" : null}
        align="left" />
      <ColunaMenu col="tipo" label="Tipo / Área"
        sort={sort} setSort={setSort}
        filtrosCol={filtrosCol} setFiltrosCol={setFiltrosCol}
        opcoesFiltro={opcoesTipo} chaveFiltro="tipos"
        align="left" />
      <ColunaMenu col="venc" label="Venc."
        sort={sort} setSort={setSort}
        filtrosCol={filtrosCol} setFiltrosCol={setFiltrosCol}
        align="left" />
      <ColunaMenu col="followup" label="Follow-up"
        sort={sort} setSort={setSort}
        filtrosCol={filtrosCol} setFiltrosCol={setFiltrosCol}
        align="left" />
      <ColunaMenu col="prob" label="Prob."
        sort={sort} setSort={setSort}
        filtrosCol={filtrosCol} setFiltrosCol={setFiltrosCol}
        align="left" />
      <ColunaMenu col="status" label="Status"
        sort={sort} setSort={setSort}
        filtrosCol={filtrosCol} setFiltrosCol={setFiltrosCol}
        opcoesFiltro={opcoesStatus} chaveFiltro="status"
        align="left" />
      <div style={{ textAlign:"right" }}>
        <ColunaMenu col="total" label="Total"
          sort={sort} setSort={setSort}
          filtrosCol={filtrosCol} setFiltrosCol={setFiltrosCol}
          align="right" />
      </div>
      <div></div>
    </div>
  );
}

// ─── Modal "Diversos": serviços avulsos do orçamento ──────────────────
// Lista o catálogo (TXT_SERVICOS_DIVERSOS). Cada serviço marcado precisa de
// valor (sem imposto); o descritivo vem do padrão e pode ser ajustado.
// Fecha só por Cancelar/✕ ou Salvar — clique fora não fecha.
function ModalServicosDiversos({ inicial, aoSalvar, aoCancelar }) {
  const fmtCampo = (v) => (Number(v) > 0 ? Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "");
  const [lista, setLista] = useState(() => TXT_SERVICOS_DIVERSOS.map(cat => {
    const atual = (inicial || []).find(x => x && x.id === cat.id);
    const base = atual || cat;
    return {
      id: cat.id, marcado: !!atual, aberto: false,
      nome: base.nome || cat.nome,
      valor: atual ? fmtCampo(atual.valor) : "",
      objetivo: base.objetivo != null ? base.objetivo : cat.objetivo,
      itensTxt: (Array.isArray(base.itens) ? base.itens : cat.itens).join("\n"),
      entregaveisTxt: (Array.isArray(base.entregaveis) ? base.entregaveis : cat.entregaveis).join("\n"),
      obs: base.obs != null ? base.obs : cat.obs,
      prazo: base.prazo != null ? base.prazo : cat.prazo,
      etapasPgto: atual && Array.isArray(atual.etapasPgto) ? atual.etapasPgto : null,
      mostrarModalidades: !!(atual && atual.mostrarModalidades),
    };
  }));
  const [erro, setErro] = useState("");
  // "Um valor só": os serviços marcados saem juntos, com um total (sem valor por serviço)
  const [unico, setUnico] = useState(() => (inicial || []).some(x => x && x.valorUnico));
  const [total, setTotal] = useState(() => fmtCampo((inicial || []).filter(x => x && x.valorUnico).reduce((s, x) => s + (Number(x.valor) || 0), 0)));
  // Pedido para a IA: "um total único de 7.500 para instituição e regularização"
  const iaOk = typeof useIaDisponivel === "function" ? useIaDisponivel() : false;
  const [pedido, setPedido] = useState("");
  const [iaEstado, setIaEstado] = useState(null); // { ocupado } | { ok, mensagem, duvida } | { erro }
  async function pedirIA() {
    const texto = String(pedido || "").trim();
    if (!texto || (iaEstado && iaEstado.ocupado)) return;
    setIaEstado({ ocupado: true }); setErro("");
    try {
      const r = await api.ia.comandoDiversos({
        pedido: texto,
        catalogo: TXT_SERVICOS_DIVERSOS.map(c => ({ id: c.id, nome: c.nome })),
        atual: { valorUnico: unico, total: orcParseValorDiverso(total), marcados: lista.filter(x => x.marcado).map(x => ({ id: x.id, valor: orcParseValorDiverso(x.valor) })) },
      });
      const d = (r && r.diversos) || {};
      const porId = new Map((d.servicos || []).map(x => [x.id, x]));
      setLista(l => l.map(x => {
        const v = porId.get(x.id);
        if (!v) return { ...x, marcado: false };
        return { ...x, marcado: true, valor: !d.valorUnico && v.valor > 0 ? fmtCampo(v.valor) : x.valor };
      }));
      setUnico(!!d.valorUnico);
      if (d.valorUnico && d.total > 0) setTotal(fmtCampo(d.total));
      setIaEstado({ ok: true, mensagem: d.mensagem || "Pronto. Confira e salve.", duvida: d.duvida || "" });
      setPedido("");
    } catch (e) { setIaEstado({ erro: (e && e.message) || "A IA não conseguiu entender o pedido." }); }
  }
  const muda = (id, campo, valor) => setLista(l => l.map(x => x.id === id ? { ...x, [campo]: valor } : x));
  const restaurar = (id) => {
    const cat = txtServicoDiverso(id);
    if (!cat) return;
    setLista(l => l.map(x => x.id === id ? { ...x, nome: cat.nome, objetivo: cat.objetivo, itensTxt: cat.itens.join("\n"), entregaveisTxt: cat.entregaveis.join("\n"), obs: cat.obs, prazo: cat.prazo } : x));
  };
  const linhas = (t) => String(t || "").split("\n").map(l => l.trim().replace(/^[•\-*]\s*/, "").trim()).filter(Boolean);
  function salvar() {
    const marcados = lista.filter(x => x.marcado);
    const vTotal = orcParseValorDiverso(total);
    if (unico && marcados.length && !(vTotal > 0)) { setErro("Informe o valor total dos serviços marcados."); return; }
    const semValor = unico ? [] : marcados.filter(x => !(orcParseValorDiverso(x.valor) > 0));
    if (semValor.length) { setErro(`Informe o valor de ${txtLista(semValor.map(x => x.nome || "serviço"))}.`); return; }
    const semNome = marcados.filter(x => !String(x.nome || "").trim());
    if (semNome.length) { setErro("Todo serviço marcado precisa de nome."); return; }
    // com um valor só, o total fica no primeiro serviço (as somas seguem certas)
    // e todos levam valorUnico: nos valores da proposta saem numa linha só
    aoSalvar(marcados.map((x, i) => ({
      id: x.id, nome: String(x.nome).trim(), valor: unico ? (i === 0 ? vTotal : 0) : orcParseValorDiverso(x.valor),
      ...(unico ? { valorUnico: true } : {}),
      ...(x.etapasPgto && x.etapasPgto.length ? { etapasPgto: x.etapasPgto, ...(x.mostrarModalidades ? { mostrarModalidades: true } : {}) } : {}),
      objetivo: String(x.objetivo || "").trim(), itens: linhas(x.itensTxt), entregaveis: linhas(x.entregaveisTxt),
      obs: String(x.obs || "").trim(), prazo: String(x.prazo || "").trim(),
    })));
  }
  const lbl = { fontSize: 11, color: "#6b7280", textTransform: "uppercase", letterSpacing: 0.5, fontWeight: 600, marginBottom: 4, display: "block" };
  const inp = { width: "100%", boxSizing: "border-box", padding: "8px 10px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 13, color: "#262421", fontFamily: "inherit", outline: "none", background: "#fff" };
  return (
    <div data-vk-modal-diversos style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: 16 }}>
      <div style={{ background: "#fff", borderRadius: 16, width: "100%", maxWidth: 620, maxHeight: "92vh", display: "flex", flexDirection: "column", boxShadow: "0 20px 40px rgba(0,0,0,0.15)", overflow: "hidden" }}>
        <div style={{ padding: "18px 20px 12px", borderBottom: "1px solid #f3f4f6", display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
          <div>
            <div style={{ fontSize: 17, fontWeight: 700, color: "#262421" }}>Diversos</div>
            <div style={{ fontSize: 12.5, color: "#6b7280", marginTop: 2 }}>{unico ? "Marque os serviços que entram no orçamento e digite o valor total deles (sem imposto)." : "Marque os serviços que entram no orçamento e digite o valor de cada um (sem imposto)."}</div>
          </div>
          <button type="button" onClick={aoCancelar} aria-label="Fechar" style={{ background: "none", border: "none", color: "#9ca3af", fontSize: 18, cursor: "pointer", fontFamily: "inherit", padding: "2px 6px", lineHeight: 1 }}>✕</button>
        </div>
        <div style={{ padding: "12px 20px", overflowY: "auto", display: "grid", gap: 10 }}>
          {iaOk && (
            <div data-vk-diversos-ia style={{ display: "grid", gap: 6, background: "#f8fafc", border: "1px solid #e5e7eb", borderRadius: 12, padding: "10px 12px" }}>
              <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                <textarea data-vk-diversos-ia-pedido rows={2} value={pedido} placeholder="Digite o que quer, a IA marca os serviços e preenche os valores"
                  onChange={e => setPedido(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); pedirIA(); } }}
                  style={{ ...inp, resize: "vertical", minHeight: 40, lineHeight: 1.4, flex: 1 }} />
                <button type="button" data-vk-diversos-ia-enviar onClick={pedirIA} disabled={!String(pedido).trim() || !!(iaEstado && iaEstado.ocupado)}
                  style={{ padding: "9px 14px", borderRadius: 10, border: "1px solid #0474f4", background: String(pedido).trim() ? "#0474f4" : "#93c5fd", color: "#fff", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" }}>
                  {iaEstado && iaEstado.ocupado ? "Pensando…" : "Aplicar"}</button>
              </div>
              {iaEstado && iaEstado.ok && <div data-vk-diversos-ia-msg style={{ fontSize: 12.5, color: "#047857" }}>{iaEstado.mensagem}</div>}
              {iaEstado && iaEstado.ok && iaEstado.duvida && <div style={{ fontSize: 12.5, color: "#b45309" }}>{iaEstado.duvida}</div>}
              {iaEstado && iaEstado.erro && <div style={{ fontSize: 12.5, color: "#b91c1c" }}>{iaEstado.erro}</div>}
            </div>
          )}
          {lista.map(x => (
            <div key={x.id} data-vk-diverso={x.id} style={{ border: "1px solid " + (x.marcado ? "#262421" : "#e5e7eb"), borderRadius: 12, padding: "10px 12px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", flex: "1 1 220px", minWidth: 0 }}>
                  <input type="checkbox" checked={x.marcado} onChange={e => { muda(x.id, "marcado", e.target.checked); setErro(""); }} style={{ width: 17, height: 17, accentColor: "#262421", flexShrink: 0 }} />
                  <span style={{ fontSize: 14, fontWeight: x.marcado ? 600 : 500, color: "#262421" }}>{txtServicoDiverso(x.id).nome}</span>
                </label>
                {x.marcado && !unico && (
                  <div style={{ display: "flex", alignItems: "center", gap: 6, flex: "0 1 180px" }}>
                    <span style={{ fontSize: 13, color: "#6b7280" }}>R$</span>
                    <input inputMode="decimal" value={x.valor} placeholder="Digite o valor"
                      onChange={e => { muda(x.id, "valor", e.target.value); setErro(""); }}
                      onBlur={e => { const v = orcParseValorDiverso(e.target.value); muda(x.id, "valor", v > 0 ? fmtCampo(v) : e.target.value); }}
                      style={{ ...inp, textAlign: "right" }} />
                  </div>
                )}
              </div>
              {x.marcado && (
                <div style={{ marginTop: 8 }}>
                  <button type="button" onClick={() => muda(x.id, "aberto", !x.aberto)}
                    style={{ background: "none", border: "none", padding: 0, color: "#0474f4", fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>
                    {x.aberto ? "▾ Ocultar descritivo" : "▸ Ver e editar o descritivo"}
                  </button>
                  {x.aberto && (
                    <div style={{ display: "grid", gap: 10, marginTop: 10 }}>
                      <div><span style={lbl}>Nome na proposta</span><input value={x.nome} placeholder="Digite o nome" onChange={e => muda(x.id, "nome", e.target.value)} style={inp} /></div>
                      <div><span style={lbl}>Objetivo</span><textarea rows={3} value={x.objetivo} placeholder="Digite o objetivo" onChange={e => muda(x.id, "objetivo", e.target.value)} style={{ ...inp, resize: "vertical" }} /></div>
                      <div><span style={lbl}>Inclui (um por linha)</span><textarea rows={6} value={x.itensTxt} placeholder="Digite os itens" onChange={e => muda(x.id, "itensTxt", e.target.value)} style={{ ...inp, resize: "vertical" }} /></div>
                      <div><span style={lbl}>Entregáveis (um por linha)</span><textarea rows={4} value={x.entregaveisTxt} placeholder="Digite os entregáveis" onChange={e => muda(x.id, "entregaveisTxt", e.target.value)} style={{ ...inp, resize: "vertical" }} /></div>
                      <div><span style={lbl}>Observação</span><textarea rows={2} value={x.obs} placeholder="Digite a observação" onChange={e => muda(x.id, "obs", e.target.value)} style={{ ...inp, resize: "vertical" }} /></div>
                      <div><span style={lbl}>Prazo</span><textarea rows={2} value={x.prazo} placeholder="Digite o prazo" onChange={e => muda(x.id, "prazo", e.target.value)} style={{ ...inp, resize: "vertical" }} /></div>
                      <div><button type="button" onClick={() => restaurar(x.id)} style={{ background: "none", border: "none", padding: 0, color: "#6b7280", fontSize: 12, textDecoration: "underline", cursor: "pointer", fontFamily: "inherit" }}>Restaurar texto padrão</button></div>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
        <div style={{ padding: "12px 20px 16px", borderTop: "1px solid #f3f4f6", display: "grid", gap: 10 }}>
          <div data-vk-diversos-unico-bloco style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", justifyContent: "space-between" }}>
            <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", fontSize: 13, color: "#262421" }}>
              <input type="checkbox" data-vk-diversos-unico checked={unico} onChange={e => { setUnico(e.target.checked); setErro("");
                if (e.target.checked && !orcParseValorDiverso(total)) { const s = lista.filter(x => x.marcado).reduce((t, x) => t + orcParseValorDiverso(x.valor), 0); if (s > 0) setTotal(fmtCampo(s)); } }}
                style={{ width: 17, height: 17, accentColor: "#262421", flexShrink: 0 }} />
              Um valor só para os serviços marcados
            </label>
            {unico && (
              <div style={{ display: "flex", alignItems: "center", gap: 6, flex: "0 1 200px" }}>
                <span style={{ fontSize: 13, color: "#6b7280", whiteSpace: "nowrap" }}>Total R$</span>
                <input inputMode="decimal" data-vk-diversos-total value={total} placeholder="Digite o valor"
                  onChange={e => { setTotal(e.target.value); setErro(""); }}
                  onBlur={e => { const v = orcParseValorDiverso(e.target.value); setTotal(v > 0 ? fmtCampo(v) : e.target.value); }}
                  style={{ ...inp, textAlign: "right" }} />
              </div>
            )}
          </div>
          {erro && <div style={{ fontSize: 12.5, color: "#b91c1c" }}>{erro}</div>}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <button type="button" onClick={aoCancelar} style={{ padding: "9px 16px", borderRadius: 10, border: "1px solid #d1d5db", background: "#fff", color: "#374151", fontSize: 13.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>Cancelar</button>
            <button type="button" data-vk-diversos-salvar onClick={salvar} style={{ padding: "9px 18px", borderRadius: 10, border: "1px solid #262421", background: "#262421", color: "#fff", fontSize: 13.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>Salvar</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Modal de Novo Orçamento (escolha de cliente) ──
function ModalNovoOrcamento({ clientes, busca, setBusca, onSelecionar, onFechar, onCadastrarNovo }) {
  // Busca por telefone não é nome: só leva para o cadastro o que tem letra.
  const digitado = String(busca || "").trim();
  const nomeDigitado = /[a-zà-ú]/i.test(digitado) ? digitado : "";
  return (
    <div
      style={{
        position:"fixed", inset:0, background:"rgba(0,0,0,0.4)",
        display:"flex", alignItems:"center", justifyContent:"center",
        zIndex:100, padding:20,
      }}>
      <div style={{
        background:"#fff", borderRadius: 16, width:"100%", maxWidth:480, maxHeight:"90vh",
        display:"flex", flexDirection:"column", boxShadow:"0 20px 40px rgba(0,0,0,0.15)", overflow:"hidden",
      }}>
        <div style={{ padding:"20px 24px 12px", borderBottom:"1px solid #f3f4f6", display:"flex", alignItems:"center", justifyContent:"space-between" }}>
          <div style={{ fontSize:17, fontWeight:700, color:"#262421", letterSpacing:-0.3 }}>Novo Orçamento</div>
          <button onClick={onFechar} style={{ background:"none", border:"none", color:"#9ca3af", fontSize:18, cursor:"pointer", fontFamily:"inherit", padding:"2px 6px", lineHeight:1 }}>✕</button>
        </div>
        <div style={{ padding:"16px 24px 20px", overflowY:"auto" }}>
          <div style={{ fontSize:11, color:"#9ca3af", textTransform:"uppercase", letterSpacing:0.6, marginBottom:8, fontWeight:600 }}>
            Para qual cliente?
          </div>
          <input
            value={busca}
            onChange={e => setBusca(e.target.value)}
            placeholder="Buscar cliente por nome ou telefone…"
            autoFocus
            onKeyDown={e => { if (e.key === "Enter" && clientes.length === 0 && String(busca || "").trim()) { e.preventDefault(); onCadastrarNovo(nomeDigitado); } }}
            style={{
              width:"100%", boxSizing:"border-box", padding:"9px 12px",
              border:"2px solid #d1d5db", borderRadius:7,
              fontSize:13, color:"#262421", fontFamily:"inherit",
              outline:"none", background:"#fff",
            }}
          />
          {/* Cadastrar fica logo abaixo da busca: quem não achou o cliente não
              precisa rolar a lista. Com o nome digitado, ele já vai preenchido. */}
          <button
            data-tutorial-id="modal-cadastrar-novo-cliente"
            onClick={() => onCadastrarNovo(nomeDigitado)}
            style={{
              width:"100%", boxSizing:"border-box", marginTop:8, padding:"9px 14px",
              border: clientes.length === 0 && busca ? "1px solid #0474f4" : "1px dashed #d1d5db", borderRadius:7,
              background: clientes.length === 0 && busca ? "#eef5ff" : "#fff",
              fontSize:13, color:"#0474f4", fontWeight:600, textAlign:"left",
              fontFamily:"inherit", cursor:"pointer",
            }}
          >
            {nomeDigitado ? `+ Cadastrar “${nomeDigitado}” como novo cliente` : "+ Cadastrar novo cliente"}
          </button>
          <div style={{
            marginTop:12, maxHeight:280, overflowY:"auto",
            border:"1px solid #f3f4f6", borderRadius:7,
          }}>
            {clientes.length === 0 ? (
              <div style={{ padding:"24px 16px", textAlign:"center", color:"#9ca3af", fontSize:12.5 }}>
                {busca ? "Nenhum cliente encontrado." : "Nenhum cliente cadastrado."}
              </div>
            ) : clientes.map((c, i) => (
              <div
                key={c.id || i}
                onClick={() => onSelecionar(c)}
                style={{
                  padding:"10px 14px",
                  display:"flex", alignItems:"center", justifyContent:"space-between",
                  cursor:"pointer", borderBottom: i < clientes.length - 1 ? "1px solid #f9fafb" : "none",
                  transition:"background 0.1s",
                }}
                onMouseEnter={e => e.currentTarget.style.background = "#f9fafb"}
                onMouseLeave={e => e.currentTarget.style.background = "transparent"}
              >
                <div style={{ fontSize:13, color:"#262421", fontWeight:500 }}>{c.nome || "(sem nome)"}</div>
                <div style={{ fontSize:11.5, color:"#9ca3af" }}>{c.telefone || c.whatsapp || ""}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// Modal Confirmar Ganho
// ═══════════════════════════════════════════════════════════════
// Espelha a estrutura do orçamento (tipo de pagamento, parcelas, etc.)
// Deixa o usuário escolher:
//   1. O que foi fechado (Arq / Eng — só o que estava no orçamento)
//   2. Forma de pagamento (opções que existiam no orçamento)
//   3. Valor fechado total (≤ proposto; distribui proporcional)
//   4. Parcelas (quantidade + datas editáveis)
//
// Ao confirmar:
//   - Marca orçamento como ganho + valorFechado + condicaoFechada
//   - Cria projeto no Kanban Etapas (coluna Briefing)
//   - onConfirmar(ganhoData) — o pai decide como gravar (lançamentos etc.)
// Máscara pt-BR enquanto digita: "15000,5" → "15.000,5". A vírgula é o decimal
// (o ponto digitado sem vírgula vira vírgula); os pontos de milhar são postos sozinhos.
function mascaraNumBR(raw, decimais = 2) {
  const s = String(raw == null ? "" : raw).replace(/[^\d,]/g, "");
  if (!s) return "";
  const iv = s.indexOf(",");
  const temVirgula = iv >= 0 && decimais > 0;
  let inteiro = (iv >= 0 ? s.slice(0, iv) : s).replace(/^0+(?=\d)/, "");
  const dec = iv >= 0 ? s.slice(iv + 1).replace(/,/g, "").slice(0, decimais) : "";
  if (!inteiro) inteiro = "0";
  inteiro = inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return temVirgula ? inteiro + "," + dec : inteiro;
}

// Input numérico no formato brasileiro (1.234,56), formatado enquanto digita.
// Guarda o valor em Number no estado do pai.
function NumBR({ valor, onChange, onFocus: onFocusExt, onBlur: onBlurExt, min, max, decimais = 2, style = {}, ...rest }) {
  const fmt = (n) => {
    if (n == null || isNaN(n)) return "";
    // Normaliza -0 para 0 pra nunca aparecer "-0,00"
    const v = (n === 0 || Object.is(n, -0)) ? 0 : n;
    return v.toLocaleString("pt-BR", {
      minimumFractionDigits: decimais,
      maximumFractionDigits: decimais,
    });
  };
  const [txt, setTxt] = useState(fmt(valor));
  const focadoRef = useRef(false);
  const anteriorRef = useRef(txt);   // último texto que o campo mostrou
  anteriorRef.current = focadoRef.current ? anteriorRef.current : txt;

  // Sincroniza quando o valor muda por fora — MAS SÓ SE NÃO TIVER FOCO.
  // Evita conflito com digitação em andamento (o cursor pular, valor sobrescrito).
  useEffect(() => {
    if (focadoRef.current) return;
    setTxt(fmt(valor));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valor]);

  function parseBR(s) {
    if (s == null) return 0;
    const limpo = String(s).replace(/\./g, "").replace(",", ".").replace(/[^\d.-]/g, "");
    const n = parseFloat(limpo);
    return isNaN(n) ? 0 : n;
  }

  function handleChange(e) {
    let raw = e.target.value;
    const txt = anteriorRef.current;
    let cur = e.target.selectionStart == null ? raw.length : e.target.selectionStart;
    const digitos = (x) => x.replace(/\D/g, "");
    // Ponto digitado sem vírgula no campo = vírgula decimal
    if (raw.length === txt.length + 1 && raw[cur - 1] === "." && !raw.includes(",") && decimais > 0) {
      raw = raw.slice(0, cur - 1) + "," + raw.slice(cur);
    }
    // Backspace sobre um ponto de milhar apaga o dígito antes dele
    if (raw.length === txt.length - 1 && digitos(raw) === digitos(txt) && raw.replace(/\./g, "") === txt.replace(/\./g, "") && cur > 0) {
      raw = raw.slice(0, cur - 1) + raw.slice(cur);
      cur -= 1;
    }
    const novo = mascaraNumBR(raw, decimais);
    // Devolve o cursor ao mesmo dígito (já no DOM, sem esperar o React)
    let alvo = (raw.slice(0, cur).match(/[\d,]/g) || []).length;
    const zerosFora = (raw.replace(/[^\d,]/g, "").match(/^0+(?=\d)/) || [""])[0].length;
    alvo = Math.max(0, alvo - Math.min(zerosFora, alvo));
    let pos = 0, vistos = 0;
    while (pos < novo.length && vistos < alvo) { if (/[\d,]/.test(novo[pos])) vistos++; pos++; }
    e.target.value = novo;
    anteriorRef.current = novo;
    try { e.target.setSelectionRange(pos, pos); } catch (err) {}
    setTxt(novo);
    let n = parseBR(novo);
    if (min != null && n < min) n = min;
    if (max != null && n > max) n = max;
    onChange(n);
  }

  function handleFocus(e) {
    focadoRef.current = true;
    if (onFocusExt) onFocusExt(e);
  }

  function handleBlur(e) {
    focadoRef.current = false;
    // Ao sair, normaliza o texto pro formato BR
    setTxt(fmt(valor));
    if (onBlurExt) onBlurExt(e);
  }

  return (
    <input
      type="text"
      inputMode="decimal"
      value={txt}
      onChange={handleChange}
      onFocus={handleFocus}
      onBlur={handleBlur}
      style={style}
      {...rest}
    />
  );
}

// Input de quantidade de parcelas (1–24).
// Mantém state local durante digitação (aceita string vazia) e só commita no blur/Enter.
// Sincroniza com qtd externa quando input não está focado.
function InputQtdParcelas({ qtd, onCommit, style }) {
  const [valor, setValor] = useState(String(qtd));
  const focadoRef = useRef(false);
  // Debounce do commit ao vivo: enquanto o usuário digita ou clica nas setas,
  // espera 250ms de inatividade antes de chamar onCommit. Evita recálculo a cada
  // tecla/clique (que regenera array de parcelas e datas — caro com 24 parcelas).
  // Boa prática: feedback visual instantâneo no input + recomputação rápida mas
  // sem flicker. Ref ao invés de state pra não causar re-render extra.
  const debounceRef = useRef(null);

  // Sincroniza com valor externo quando não está em edição
  useEffect(() => {
    if (!focadoRef.current) setValor(String(qtd));
  }, [qtd]);

  // Limpa timer pendente quando desmonta (evita commit em componente fantasma)
  useEffect(() => () => { if (debounceRef.current) clearTimeout(debounceRef.current); }, []);

  function commitValor(v) {
    const n = parseInt(v, 10);
    if (isNaN(n) || n < 1) return;
    if (n > 24) return;
    if (n !== qtd) onCommit(n);
  }

  const handleChange = (e) => {
    const v = e.target.value;
    // Permite vazio ou dígitos
    if (v === "" || /^\d{1,2}$/.test(v)) {
      setValor(v);
      // Live update: cancela debounce anterior, agenda novo commit em 250ms.
      // Usuário usando setas ↑↓ vê parcelas regenerarem quase instantâneo.
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => commitValor(v), 250);
    }
  };

  const handleBlur = () => {
    focadoRef.current = false;
    // No blur, força commit imediato (sem esperar debounce) e valida limites
    if (debounceRef.current) { clearTimeout(debounceRef.current); debounceRef.current = null; }
    const n = parseInt(valor, 10);
    if (isNaN(n) || n < 1) { setValor("1"); onCommit(1); return; }
    if (n > 24) { setValor("24"); onCommit(24); return; }
    setValor(String(n));
    if (n !== qtd) onCommit(n);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter") { e.currentTarget.blur(); }
  };

  return (
    <input
      type="number"
      min="1"
      max="24"
      value={valor}
      onFocus={() => { focadoRef.current = true; }}
      onChange={handleChange}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      style={style}
    />
  );
}

function ModalConfirmarGanho({ orc, onClose, onConfirmar, indiceVersao, aoTrocarVersao, fechamentos, dados }) {
  // ── Valores base do orçamento (com/sem imposto conforme orçamento) ──
  // Prioridade: snapshot da proposta FECHADA > campos raiz. Com mais de uma
  // versão enviada, quem fecha é uma delas — e os valores do fechamento têm
  // que sair da versão certa, não sempre da última.
  const propostas = orc.propostas || [];
  const iProp = typeof indiceVersao === "number" && propostas[indiceVersao]
    ? indiceVersao
    : propostas.length - 1;
  const ultPropImp = propostas.length > 0 ? propostas[iProp] : null;

  // ── Detecta tipo do orçamento ──
  // Prioridade: snapshot da proposta enviada > campos raiz > default
  // (o snapshot reflete o que o cliente de fato viu no PDF)
  const tipoPgtoOrc = ultPropImp?.tipoPgto || orc.tipoPagamento || orc.tipoPgto || "padrao";
  const ehTipoEtapas = tipoPgtoOrc === "etapas";

  const temImpostoOrc = ultPropImp?.temImposto ?? orc.temImposto ?? !!orc.incluiImposto;
  const aliqImp       = ultPropImp?.aliqImp ?? orc.aliqImp ?? orc.aliquotaImposto ?? 0;

  // Valores base SEM imposto — prioridade: edições manuais > cálculo > raiz
  // IMPORTANTE: NÃO usar valorArqExibido/valorEngExibido da proposta porque esses
  // já vêm com imposto incluído quando o orçamento tem imposto (arqCIEdit/engCIEdit).
  // Precisamos dos valores LÍQUIDOS pra aplicar comImp() corretamente.
  // orcValoresBase zera a parte que não foi incluída na proposta: o cálculo
  // guarda precoEng mesmo com a engenharia de fora, e o ganho a somava.
  // Serviços diversos entram junto da marcenaria (linha "extra", fora das
  // etapas da arquitetura); o rótulo diz o que entrou.
  const { arq: baseArq, eng: baseEng, marc: baseMarcSo, div: baseDiv } = orcValoresBase(orc, ultPropImp);
  const baseMarc = Math.round((baseMarcSo + baseDiv) * 100) / 100;
  const fonteDiversos = (ultPropImp && Array.isArray(ultPropImp.diversos)) ? ultPropImp : orc;
  const rotuloExtra = txtLista([baseMarcSo > 0 && "Marcenaria", ...txtDiversosDe(fonteDiversos).map(x => x.nome)]) || "Marcenaria";
  // serviço avulso dividido em etapas de pagamento na proposta (só ele no orçamento)
  const divisaoPgto = (() => {
    if (baseArq > 0 || baseEng > 0 || baseMarcSo > 0 || typeof txtDiversosParaValores !== "function") return null;
    // as etapas da proposta enviada; se ela não as tem, as do orçamento.
    // Com "oferecer também parcelamento" as etapas vêm preenchidas do mesmo
    // jeito (é só desmarcar "Por etapas" se o cliente escolheu parcelar).
    const etapasDe = (ds) => { const l = txtDiversosParaValores(ds || []);
      return l.length === 1 && Array.isArray(l[0].etapasPgto) && l[0].etapasPgto.some(p => p && String(p.nome || "").trim()) ? l[0].etapasPgto : null; };
    return etapasDe(fonteDiversos.diversos) || (fonteDiversos !== orc ? etapasDe(orc && orc.diversos) : null);
  })();

  // ── Estados principais ──
  const [incluirImposto, setIncluirImposto] = useState(temImpostoOrc);   // começa marcado se orçamento tem imposto
  const [inclArq, setInclArq]             = useState(baseArq > 0);
  const [inclEng, setInclEng]             = useState(baseEng > 0);
  const [inclMarc, setInclMarc]           = useState(baseMarc > 0);
  const [etapas, setEtapas]               = useState([]);                // preenchido no useEffect
  const [modoEtapas, setModoEtapas]       = useState(false);
  const [jaRecebida, setJaRecebida]       = useState(false);   // 1ª parcela já caiu na conta
  const [totalFechado, setTotalFechado]   = useState(0);
  const [parcelas, setParcelas]           = useState([]);
  const [editandoTotal, setEditandoTotal] = useState(false);
  const [editandoDesconto, setEditandoDesconto] = useState(false);
  const [editandoImposto, setEditandoImposto] = useState(false);
  const [tentouPermuta, setTentouPermuta] = useState(false);

  // Trava o scroll da página atrás enquanto o modal está aberto.
  // Preserva overflow original do body/html pra restaurar ao fechar.
  useEffect(() => {
    const prevBody = document.body.style.overflow;
    const prevHtml = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevBody;
      document.documentElement.style.overflow = prevHtml;
    };
  }, []);

  // Função dinâmica: aplica imposto conforme o state atual
  const comImp = (v) => (incluirImposto && aliqImp > 0 && v > 0)
    ? Math.round(v / (1 - aliqImp/100) * 100) / 100
    : v;

  // Valores efetivos (atuais)
  const orcArq = comImp(baseArq);
  const orcEng = comImp(baseEng);
  const orcMarc = comImp(baseMarc);
  const temArq = orcArq > 0;
  const temEng = orcEng > 0;
  const temMarc = orcMarc > 0;

  // ── Calcula etapas base (só tipo "etapas") — depende de orcArq/orcEng (e portanto imposto) ──
  function calcularEtapasBase() {
    if (!ehTipoEtapas) return [];
    const etapasOrc = ultPropImp?.etapasPct || orc.etapasPct || [];
    if (etapasOrc.length === 0) return [];

    // etapasIsoladas: subset de etapas que foi oferecido ao cliente na proposta.
    // Vazio/undefined = todas as etapas foram oferecidas.
    // Prioridade: snapshot da proposta enviada > raiz do orçamento.
    const isoladasArr = ultPropImp?.etapasIsoladas || orc.etapasIsoladas || [];
    const idsIsolados = new Set(isoladasArr);
    const temIsoladas = idsIsolados.size > 0;
    const engIsolada  = idsIsolados.has(5);

    const totalArqCI = orcArq;
    const totalEngCI = orcEng;
    // Marcenaria não é etapa de arquitetura: entra como linha própria no fim
    // (id "marc"), quando fez parte da proposta.
    const linhaMarc = temMarc ? [{ id: "marc", nome: (baseDiv > 0 ? rotuloExtra : "Projeto de Marcenaria"), pct: 0, valor: orcMarc, marcado: true }] : [];
    return etapasOrc
      // Filtros:
      // • Engenharia (id=5): só aparece se o orc tem Eng (temEng)
      //   — adicionalmente, se tem etapasIsoladas, Eng só aparece se estiver isolada
      // • Etapas Arq: se tem etapasIsoladas, só as isoladas aparecem
      .filter(e => {
        if (e.id === 5) {
          if (!temEng) return false;
          if (temIsoladas && !engIsolada) return false;
          return true;
        }
        if (temIsoladas && !idsIsolados.has(e.id)) return false;
        return true;
      })
      .map(e => {
        const pct = parseFloat(e.pct) || 0;
        const valor = e.id === 5
          ? totalEngCI
          : Math.round(totalArqCI * pct / 100 * 100) / 100;
        return { id: e.id, nome: e.nome, pct, valor, marcado: true };
      }).concat(linhaMarc);
  }

  // Quando incluirImposto muda, recalcula as etapas preservando o estado "marcado"
  useEffect(() => {
    if (!ehTipoEtapas) return;
    const novasEtapas = calcularEtapasBase();
    setEtapas(atuais => {
      // Preserva a marcação atual se já tinha etapas
      if (atuais.length === 0) return novasEtapas;
      const marcadasMap = new Map(atuais.map(e => [e.id, e.marcado]));
      return novasEtapas.map(e => ({
        ...e,
        marcado: marcadasMap.has(e.id) ? marcadasMap.get(e.id) : true,
      }));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incluirImposto]);

  // ── Deriva opções padrão do orçamento (desconto e quantidade de parcelas) ──
  // Prioridade: proposta enviada > raiz do orçamento > fallback.
  // Da versão escolhida como fechada (ultPropImp = propostas[iProp]), não da
  // última — ver orcOpcoesDoGanho.
  const opcoesOrcamento = orcOpcoesDoGanho(orc, ultPropImp, inclArq, inclEng, etapas, inclMarc, rotuloExtra);

  // ── Cálculos derivados ──
  // No tipo "etapas": propTotal = soma das etapas MARCADAS (valor editável)
  // No tipo "padrão": propTotal = Arq (se marcado) + Eng (se marcado)
  let propArq, propEng, propMarc, propTotal;
  if (ehTipoEtapas) {
    // Soma das etapas marcadas
    propTotal = Math.round(etapas.filter(e => e.marcado).reduce((s, e) => s + (parseFloat(e.valor) || 0), 0) * 100) / 100;
    // Para distribuir no resumo: Arq = soma etapas marcadas exceto id=5 (Eng) e "marc" ; Eng = etapa id=5 se marcada
    propArq = Math.round(etapas.filter(e => e.marcado && e.id !== 5 && e.id !== "marc").reduce((s, e) => s + (parseFloat(e.valor) || 0), 0) * 100) / 100;
    propMarc = Math.round(etapas.filter(e => e.marcado && e.id === "marc").reduce((s, e) => s + (parseFloat(e.valor) || 0), 0) * 100) / 100;
    propEng = Math.round((propTotal - propArq - propMarc) * 100) / 100;
  } else {
    propArq = inclArq ? orcArq : 0;
    propEng = inclEng ? orcEng : 0;
    propMarc = inclMarc ? orcMarc : 0;
    propTotal = propArq + propEng + propMarc;
  }

  // Desconto é derivado do totalFechado (fonte única da verdade: totalFechado)
  // `|| 0` no final evita -0 (negative zero) aparecer ao digitar 0% ou em arredondamentos
  const descontoPct = propTotal > 0
    ? (Math.round(((propTotal - totalFechado) / propTotal) * 10000) / 100) || 0
    : 0;

  // Distribui proporcional (Arq/Marcenaria/Eng do total fechado). A
  // engenharia fica com o resto, como antes — no financeiro, a marcenaria
  // entra junto da arquitetura (valor da parcela menos a engenharia).
  let fecArq = 0, fecEng = 0, fecMarc = 0;
  if (propTotal > 0) {
    fecArq = Math.round(totalFechado * (propArq / propTotal) * 100) / 100;
    fecMarc = Math.round(totalFechado * (propMarc / propTotal) * 100) / 100;
    fecEng = Math.round((totalFechado - fecArq - fecMarc) * 100) / 100;
  }
  const descontoRs = Math.round((propTotal - totalFechado) * 100) / 100;

  // Validação: soma das parcelas deve bater com o total fechado
  const somaParcelas = Math.round(parcelas.reduce((s, p) => s + (parseFloat(p.valor) || 0), 0) * 100) / 100;
  const diferencaParcelas = Math.round((somaParcelas - totalFechado) * 100) / 100;
  const temDiferenca = Math.abs(diferencaParcelas) > 0.01;
  // Parcela zerada ou negativa também trava o Confirmar (orcTemParcelaSemValor).
  const temParcelaSemValor = orcTemParcelaSemValor(parcelas, totalFechado);
  // Toda parcela com data: é por ela que a parcela aparece no A receber e
  // casa com o PIX no extrato.
  const temParcelaSemData = parcelas.some((p, i) => !/^\d{4}-\d{2}-\d{2}$/.test(String((p && p.data) || ""))
    && !(modoEtapas && p && p.naConclusao && !(i === 0 && jaRecebida)));
  // A 1ª já recebida vira lançamento agora, no mês da data dela: mês fechado
  // não aceita lançamento novo — melhor dizer aqui do que falhar depois.
  const travaMesRecebida = jaRecebida && parcelas[0] && typeof bloqueioPorMesFechado === "function"
    ? bloqueioPorMesFechado(String(parcelas[0].data || "").slice(0, 7), fechamentos || {}) : "";
  // Parcela paga em permuta: o destino tem que estar completo (obra, etapa,
  // conta e fornecedor — ou a conta do escritório), só com contas do plano.
  const errosPermuta = parcelas.flatMap((p, i) => (p && p.permuta && typeof errosDaPermutaDaParcela === "function"
    ? errosDaPermutaDaParcela(p.permuta).map((e) => `${p.nome || `Parcela ${i + 1}`}: ${e.replace(/^Permuta: /, "")}`)
      // a permuta entra no financeiro na data da parcela: mês fechado não aceita
      .concat(!p.permuta.contaObraId && typeof bloqueioPorMesFechado === "function" && bloqueioPorMesFechado(String(p.data || "").slice(0, 7), fechamentos || {})
        ? [`${p.nome || `Parcela ${i + 1}`}: ${bloqueioPorMesFechado(String(p.data || "").slice(0, 7), fechamentos || {})}`] : []) : []));
  const temPermuta = parcelas.some((p) => p && p.permuta);
  const bloqueiaConfirmar = temDiferenca || temParcelaSemValor || temParcelaSemData || !!travaMesRecebida;

  // ── Helpers ──
  // Gera N parcelas iguais, com a última absorvendo a diferença de arredondamento.
  // Garante que soma(parcelas) === total exatamente (em centavos).
  // Datas em aritmética de calendário (orcSomarMeses): dia 29-31 cai no
  // último dia de fevereiro em vez de pular para março.
  function gerarParcelasIguais(n, total, nomeBase = "Parcela") {
    return orcGerarParcelasIguais(n, total, nomeBase);
  }

  // Refs de controle (devem ser declarados antes dos useEffects que os usam)
  // • etapasInicializadasRef: detecta primeira vez que etapas são preenchidas (tipo etapas)
  // • descAplicadoRef: preserva o último desconto "estável" aplicado — usado pelo useEffect
  //   [etapas] pra não ler o descontoPct sujo do render intermediário (onde totalFechado
  //   ainda é velho e propTotal já é novo).
  const etapasInicializadasRef = useRef(false);
  const descAplicadoRef = useRef(0);

  // ── Inicialização: reset total/parcelas quando ESCOPO muda (Arq/Eng) ──
  // Só reseta qtd de parcelas e desconto quando muda escopo, não quando só muda imposto.
  useEffect(() => {
    let propAtual;
    if (ehTipoEtapas) {
      propAtual = etapas.filter(e => e.marcado).reduce((s, e) => s + (parseFloat(e.valor) || 0), 0);
    } else {
      propAtual = (inclArq ? orcArq : 0) + (inclEng ? orcEng : 0) + (inclMarc ? orcMarc : 0);
    }
    const descBase = divisaoPgto ? 0 : opcoesOrcamento.descAntecipado;
    const qtdBase  = Math.max(1, parseInt(opcoesOrcamento.qtdParcelado) || 1);
    const totalCalc = Math.round(propAtual * (1 - descBase/100) * 100) / 100;
    descAplicadoRef.current = descBase;
    setTotalFechado(totalCalc);
    if (divisaoPgto) { setParcelas(orcParcelasDasEtapas(divisaoPgto, totalCalc)); setModoEtapas(true); return; }
    setParcelas(gerarParcelasIguais(qtdBase, totalCalc, "Parcela"));
    setModoEtapas(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inclArq, inclEng, inclMarc]);

  // ── Recalcula total quando etapas marcadas/valores mudam (tipo etapas) ──
  useEffect(() => {
    if (!ehTipoEtapas) return;
    const propAtual = etapas.filter(e => e.marcado).reduce((s, e) => s + (parseFloat(e.valor) || 0), 0);

    // Primeira vez que etapas são preenchidas: aplica desconto e qtd parcelas do orçamento.
    // As edições manuais posteriores (marcar/desmarcar, editar valor) preservam o desconto atual.
    if (!etapasInicializadasRef.current && etapas.length > 0) {
      etapasInicializadasRef.current = true;
      const descBase = divisaoPgto ? 0 : opcoesOrcamento.descAntecipado;
      const qtdBase  = Math.max(1, parseInt(opcoesOrcamento.qtdParcelado) || 1);
      const novoTotal = Math.round(propAtual * (1 - descBase/100) * 100) / 100;
      descAplicadoRef.current = descBase;
      setTotalFechado(novoTotal);
      // dividido em etapas na proposta: as parcelas já saem por etapa
      if (divisaoPgto) { setParcelas(orcParcelasDasEtapas(divisaoPgto, novoTotal)); setModoEtapas(true); return; }
      setParcelas(gerarParcelasIguais(qtdBase, novoTotal, "Parcela"));
      return;
    }

    // Preserva desconto ESTÁVEL (capturado antes de etapas mudar, via toggleEtapa/mudarValorEtapa)
    const descAtual = descAplicadoRef.current;
    const novoTotal = Math.round(propAtual * (1 - descAtual/100) * 100) / 100;
    setTotalFechado(novoTotal);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [etapas]);

  // Quando totalFechado muda, redistribui o valor das parcelas (mantém quantidade e datas)
  // • Modo normal: divide igualmente em centavos (soma exata)
  // • Modo etapas: mantém os PERCENTUAIS de cada etapa e recalcula os valores proporcionais
  // Na abertura não redistribui: o efeito inicial acabou de montar as
  // parcelas e este rodaria com o total ainda zerado (zerava as etapas).
  const recalcMontadoRef = useRef(false);
  useEffect(() => {
    if (!recalcMontadoRef.current) { recalcMontadoRef.current = true; return; }
    setParcelas(atuais => {
      if (atuais.length === 0) return atuais;
      const n = atuais.length;
      const totalCentavos = Math.round(totalFechado * 100);

      if (modoEtapas) {
        // Preserva percentual de cada etapa (calculado sobre a soma ATUAL das parcelas)
        const somaAtualCentavos = atuais.reduce((s, p) => s + Math.round((parseFloat(p.valor) || 0) * 100), 0);
        // etapas zeradas vindas da proposta: refaz pelos % dela
        if (somaAtualCentavos === 0 && divisaoPgto) {
          const ref = orcParcelasDasEtapas(divisaoPgto, totalFechado);
          if (ref.length === n) return atuais.map((p, i) => ({ ...p, valor: ref[i].valor }));
        }
        if (somaAtualCentavos === 0 || somaAtualCentavos === totalCentavos) return atuais;
        // Distribui em centavos baseado no percentual de cada
        let novosCentavos = atuais.map(p => {
          const vCentavos = Math.round((parseFloat(p.valor) || 0) * 100);
          return Math.floor((vCentavos / somaAtualCentavos) * totalCentavos);
        });
        // Sobra de arredondamento vai pra primeira parcela
        const sobra = totalCentavos - novosCentavos.reduce((s, c) => s + c, 0);
        novosCentavos[0] = novosCentavos[0] + sobra;
        const novosValores = novosCentavos.map(c => c / 100);
        if (atuais.every((p, i) => p.valor === novosValores[i])) return atuais;
        return atuais.map((p, i) => ({ ...p, valor: novosValores[i] }));
      }

      // Modo normal: distribui igualmente
      const vpCentavos = Math.floor(totalCentavos / n);
      const sobra = totalCentavos - (vpCentavos * n);
      const novosValores = Array.from({ length: n }, (_, i) =>
        (vpCentavos + (i < sobra ? 1 : 0)) / 100
      );
      if (atuais.every((p, i) => p.valor === novosValores[i])) return atuais;
      return atuais.map((p, i) => ({ ...p, valor: novosValores[i] }));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [totalFechado]);

  // ── Handlers ──
  // Liga/desliga uma parte do escopo — sempre fica pelo menos uma.
  function toggleEscopo(key) {
    const atual = { arq: inclArq, eng: inclEng, marc: inclMarc };
    const ligados = Object.values(atual).filter(Boolean).length;
    if (atual[key] && ligados <= 1) return;
    if (key === "arq") setInclArq(!inclArq);
    if (key === "eng") setInclEng(!inclEng);
    if (key === "marc") setInclMarc(!inclMarc);
  }

  function toggleEtapa(etapaId) {
    setEtapas(atuais => {
      const novas = atuais.map(e => e.id === etapaId ? { ...e, marcado: !e.marcado } : e);
      // Garante que sempre tem pelo menos 1 etapa marcada
      if (novas.every(e => !e.marcado)) {
        return novas.map(e => e.id === etapaId ? { ...e, marcado: true } : e);
      }
      return novas;
    });
  }

  function mudarValorEtapa(i, novoValor) {
    setEtapas(atuais => {
      if (atuais.length === 0) return atuais;
      let novoV = Math.round((parseFloat(novoValor) || 0) * 100) / 100;
      // Só aplica cascata entre etapas MARCADAS (desmarcadas não entram)
      const marcadasIdx = atuais.map((e, idx) => e.marcado ? idx : -1).filter(x => x !== -1);
      const iMarcada = marcadasIdx.indexOf(i);
      if (iMarcada === -1 || marcadasIdx.length < 2) {
        // Etapa não marcada ou só tem 1 marcada: só atualiza ela
        return atuais.map((e, idx) => idx === i ? { ...e, valor: novoV } : e);
      }
      // Soma total das etapas marcadas ANTES da edição (alvo a preservar)
      const somaAtualMarcadas = marcadasIdx.reduce((s, idx) => s + (parseFloat(atuais[idx].valor) || 0), 0);
      // Índice que compensa: próxima etapa marcada (última volta pra primeira)
      const jMarcada = iMarcada === marcadasIdx.length - 1 ? 0 : iMarcada + 1;
      const jCompensar = marcadasIdx[jMarcada];
      // Soma das etapas marcadas exceto a editada e a que compensa
      const somaOutras = marcadasIdx.reduce((s, idx) => {
        if (idx === i || idx === jCompensar) return s;
        return s + (parseFloat(atuais[idx].valor) || 0);
      }, 0);
      // A etapa editada vai de 0 até o que sobra do total — a que compensa
      // nunca fica negativa (mesma regra das parcelas, orcCascataParcela).
      const teto = Math.max(0, Math.round((somaAtualMarcadas - somaOutras) * 100) / 100);
      if (novoV < 0) novoV = 0;
      if (novoV > teto) novoV = teto;
      // Valor compensador = soma total marcadas - novoV - somaOutras
      const valorCompensador = Math.round((somaAtualMarcadas - novoV - somaOutras) * 100) / 100;

      return atuais.map((e, idx) => {
        if (idx === i) return { ...e, valor: novoV };
        if (idx === jCompensar) return { ...e, valor: valorCompensador };
        return e;
      });
    });
  }

  function mudarQtdParcelas(n) {
    const qtd = Math.max(1, Math.min(24, parseInt(n) || 1));
    // Mantém nomes e datas das parcelas que já existem; só acrescenta/tira no fim.
    setParcelas(atuais => orcRedimensionarParcelas(atuais, qtd, totalFechado, "Parcela"));
  }

  function mudarParcelaCampo(i, campo, valor) {
    if (campo !== "valor") {
      // Para nome/data, apenas atualiza a parcela editada
      setParcelas(atuais => atuais.map((p, idx) => idx === i ? { ...p, [campo]: valor } : p));
      return;
    }
    // Edição de VALOR com cascata: a próxima parcela absorve a diferença.
    // Estratégia: seta o valor novo na parcela i, depois define a parcela j (próxima)
    // como o que falta pra fechar o total (totalFechado - soma das outras).
    // Se for a última parcela editada, a primeira absorve.
    // orcCascataParcela limita o valor para a compensadora não ficar negativa.
    setParcelas(atuais => orcCascataParcela(atuais, i, valor, totalFechado));
  }

  function mudarParcelaPct(i, novoPct) {
    // Converte pct → valor e aplica a mesma cascata de mudarParcelaCampo
    const pctNum = parseFloat(novoPct) || 0;
    const novoValor = Math.round((totalFechado * pctNum / 100) * 100) / 100;
    mudarParcelaCampo(i, "valor", novoValor);
  }

  function adicionarParcela() {
    const ult = parcelas[parcelas.length - 1];
    // Um mês depois da última, em data local com o dia limitado ao fim do mês.
    // Antes: new Date("AAAA-MM-DD") (UTC) + setMonth local + toISOString dava
    // o dia errado, e data vazia lançava RangeError.
    const nome = modoEtapas ? "Nova etapa" : `${parcelas.length + 1}ª Parcela`;
    const novaParcela = modoEtapas ? { nome, valor: 0, data: "", naConclusao: true } : { nome, valor: 0, data: orcSomarMeses(ult && ult.data, 1) };
    if (modoEtapas) {
      // Modo etapas: só adiciona, usuário preenche o valor
      setParcelas([...parcelas, novaParcela]);
    } else {
      // Modo parcelas iguais: redistribui
      setParcelas(gerarParcelasIguais(parcelas.length + 1, totalFechado, "Parcela"));
    }
  }

  function removerParcela(i) {
    if (parcelas.length <= 1) return;
    if (modoEtapas) {
      setParcelas(parcelas.filter((_, idx) => idx !== i));
    } else {
      // Tira a parcela clicada e mantém as datas das outras (antes refazia
      // todas a partir de hoje).
      setParcelas(orcRemoverParcelaIgual(parcelas, i, totalFechado, "Parcela"));
    }
  }

  function trocarModoEtapas() {
    if (modoEtapas) {
      // Voltando para modo parcelas normais: divide total pelo número atual de etapas
      setParcelas(gerarParcelasIguais(parcelas.length || 1, totalFechado, "Parcela"));
      setModoEtapas(false);
    } else {
      // Indo para modo etapas: mantém parcelas atuais mas converte nomes
      setParcelas(atuais => atuais.map((p, i) => ({
        ...p,
        nome: i === 0 ? "Entrada" : (i === atuais.length - 1 ? "Na entrega" : `Etapa ${i + 1}`),
      })));
      setModoEtapas(true);
    }
  }

  // ── Desconto ⇄ Valor fechado (sincronia via totalFechado) ──
  function mudarDesconto(v) {
    let n = parseFloat(v);
    if (isNaN(n)) n = 0;
    if (n < 0) n = 0;
    if (n > 100) n = 100;
    // Captura desconto aplicado (usado depois pra preservar em mudanças de etapa)
    descAplicadoRef.current = n;
    // Converte desconto em totalFechado
    const novoTotal = Math.round(propTotal * (1 - n/100) * 100) / 100;
    setTotalFechado(novoTotal);
  }

  function mudarTotalFechado(v) {
    let n = parseFloat(v);
    if (isNaN(n) || n < 0) n = 0;
    if (n > propTotal) n = propTotal;
    const novoTotal = Math.round(n * 100) / 100;
    // Atualiza desconto aplicado (derivado)
    if (propTotal > 0) {
      descAplicadoRef.current = Math.round(((propTotal - novoTotal) / propTotal) * 10000) / 100;
    }
    setTotalFechado(novoTotal);
  }

  function confirmar() {
    if (temParcelaSemData || travaMesRecebida) return;
    if (errosPermuta.length) {
      setTentouPermuta(true);
      dialogo.alertar({ titulo: "Complete a permuta", mensagem: errosPermuta.join("\n"), tipo: "aviso" });
      return;
    }
    // Bloqueia se houver diferença entre soma das parcelas e total fechado
    if (temDiferenca) {
      dialogo.alertar({
        titulo: "Ajuste os valores das parcelas",
        mensagem: `A soma das parcelas precisa bater com o total fechado.\n\nSoma atual: ${fmtBRL(somaParcelas)}\nTotal fechado: ${fmtBRL(totalFechado)}\nDiferença: ${diferencaParcelas > 0 ? "+" : ""}${fmtBRL(diferencaParcelas)}`,
        tipo: "aviso",
      });
      return;
    }
    if (temParcelaSemValor) {
      dialogo.alertar({
        titulo: "Ajuste os valores das parcelas",
        mensagem: "Toda parcela precisa ter valor maior que zero. Preencha o valor ou remova a parcela.",
        tipo: "aviso",
      });
      return;
    }

    const ganhoData = {
      tipoPagamentoOrc: tipoPgtoOrc,  // "padrao" ou "etapas"
      incluirImposto,
      aliqImposto: incluirImposto ? aliqImp : 0,
      inclArq,
      inclEng,
      inclMarc,
      valorArqFechado: fecArq,
      valorEngFechado: fecEng,
      valorMarcFechado: fecMarc,
      valorTotalFechado: totalFechado,
      descontoPct,
      descontoRs,
      // No tipo "etapas", registra quais etapas foram fechadas com seus valores
      etapasFechadas: ehTipoEtapas
        ? etapas.filter(e => e.marcado).map(e => ({
            id: e.id,
            nome: e.nome,
            pct: e.pct,
            valor: Math.round((parseFloat(e.valor) || 0) * 100) / 100,
          }))
        : null,
      condicao: {
        tipo: modoEtapas ? "etapas" : (parcelas.length === 1 ? "antecipado" : "parcelado"),
        label: parcelas.length && parcelas.every((p) => p.permuta) ? "Permuta"
          : (modoEtapas ? "Por etapas" : (parcelas.length === 1 ? "Antecipado" : `Parcelado ${parcelas.length}x`)) + (parcelas.some((p) => p.permuta) ? " + permuta" : ""),
        parcelas: parcelas.map((p, i) => ({
          numero: i + 1,
          nome: p.nome,
          valor: Math.round((parseFloat(p.valor) || 0) * 100) / 100,
          ...(modoEtapas && p.naConclusao && !(i === 0 && jaRecebida)
            ? { data: "", quando: orcQuandoDaEtapa(p.nome) }
            : { data: p.data }),
          ...(i === 0 && jaRecebida && !p.permuta ? { recebida: true } : {}),
          ...(p.permuta ? { permuta: { ...p.permuta, descricao: String(p.permuta.descricao || "").trim() } } : {}),
        })),
      },
    };
    onConfirmar(ganhoData);
  }

  // ── Formatação ──
  const fmtBRL = v => "R$ " + Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtData = iso => {
    if (!iso) return "";
    const p = iso.split("-");
    return `${p[2]}/${p[1]}/${p[0].slice(2)}`;
  };

  // ── Estilos ──
  const SECTION_TITLE = { fontSize:11, fontWeight:600, color:"#9ca3af", textTransform:"uppercase", letterSpacing:0.8, marginBottom:10 };
  const ROW_LABEL     = { fontSize:11.5, color:"#6b7280", minWidth:60 };
  const INPUT_STYLE   = { fontSize:12.5, padding:"6px 10px", border:"2px solid #d1d5db", borderRadius:6, fontFamily:"inherit", color:"#262421", background:"#fff", outline:"none" };

  return (
    <div
      style={{ position:"fixed", inset:0, background:"rgba(0,0,0,0.4)", display:"flex", alignItems:"flex-start", justifyContent:"center", zIndex:100, padding:"30px 20px 20px" }}>
      <style>{`
        .modal-ganho-date::-webkit-calendar-picker-indicator {
          padding: 0;
          margin-left: -2px;
          margin-right: 0;
          opacity: 0.5;
          cursor: pointer;
        }
        .modal-ganho-date::-webkit-calendar-picker-indicator:hover {
          opacity: 1;
        }
        @media (max-width: 480px) {
          .mg-parc { grid-template-columns: 26px minmax(0,1fr) minmax(0,1.3fr) 18px !important; }
          .mg-parc .mg-pnome { display: none; }
          .mg-etp { grid-template-columns: minmax(0,1.3fr) minmax(0,0.7fr) 70px 14px !important; margin-bottom: 12px !important; }
          .mg-etp > :nth-child(1) { grid-column: 1 / 3; grid-row: 1; }
          .mg-etp > :nth-child(2) { grid-column: 3; grid-row: 1; }
          .mg-etp > :nth-child(3) { grid-column: 1; grid-row: 2; }
          .mg-etp > :nth-child(4) { grid-column: 2 / 5; grid-row: 2; }
          .mg-etp > :nth-child(5) { grid-column: 4; grid-row: 1; }
        }
      `}</style>
      <div style={{ background:"#fff", borderRadius: 16, width:"100%", maxWidth:540, maxHeight:"calc(100vh - 60px)", overflowY:"auto", boxShadow:"0 10px 40px rgba(0,0,0,0.2)" }}>

        {/* Head */}
        <div style={{ padding:"20px 24px 14px", borderBottom:"1px solid #f3f4f6", display:"flex", justifyContent:"space-between", alignItems:"flex-start" }}>
          <div>
            <div style={{ fontSize:16, fontWeight:700, color:"#262421", letterSpacing:-0.3 }}>Marcar como Ganho</div>
            <div style={{ fontSize:12, color:"#9ca3af", marginTop:3 }}>{orc.cliente || "—"} · {orc.id}</div>
          </div>
          <button onClick={onClose} style={{ background:"transparent", border:"none", fontSize:20, color:"#9ca3af", cursor:"pointer", padding:"0 4px", lineHeight:1, fontFamily:"inherit" }}>×</button>
        </div>

        {/* Body */}
        <div style={{ padding:"18px 24px" }}>

          {/* Seção 0: qual proposta o cliente aceitou. Só aparece quando há
              mais de uma versão enviada — com uma só, não há o que escolher. */}
          {propostas.length > 1 && (
            <div style={{ marginBottom:22 }}>
              <div style={SECTION_TITLE}>Qual proposta foi fechada</div>
              <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
                {propostas.map((p, i) => {
                  const atual = i === iProp;
                  const valor = p.valorTotalExibido != null
                    ? p.valorTotalExibido
                    : (() => { const v = orcValoresBase(orc, p); return v.arq + v.eng + v.marc + v.div; })();
                  return (
                    <button key={i} type="button" onClick={() => aoTrocarVersao && aoTrocarVersao(i)}
                      style={{ flex:"1 1 160px", textAlign:"left", cursor: atual ? "default" : "pointer",
                        background: atual ? "#f0f7ff" : "#fff", fontFamily:"inherit",
                        border: `1px solid ${atual ? "rgba(4,116,244,0.45)" : "#e5e7eb"}`,
                        borderRadius: 10, padding:"10px 12px" }}>
                      <div style={{ fontSize:13, fontWeight: atual ? 700 : 600, color:"#111827" }}>
                        Proposta {rotuloDaVersao(propostas, i)}
                      </div>
                      <div style={{ fontSize:11.5, color:"#6b7280", marginTop:2 }}>
                        {valor > 0 ? "R$ " + valor.toLocaleString("pt-BR", { minimumFractionDigits:2, maximumFractionDigits:2 }) : "—"}
                        {p.enviadaEm ? " · " + new Date(p.enviadaEm).toLocaleDateString("pt-BR") : ""}
                      </div>
                    </button>
                  );
                })}
              </div>
              <div style={{ fontSize:11, color:"#9ca3af", marginTop:6 }}>
                As outras versões saem do projeto ao confirmar — vale a que o cliente aceitou.
              </div>
            </div>
          )}

          {/* Seção 1: Escopo */}
          <div style={{ marginBottom:22 }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:10 }}>
              <div style={SECTION_TITLE}>1. O que foi fechado</div>
              {temImpostoOrc && aliqImp > 0 && (
                <div
                  onClick={() => {
                    // Suprime o alerta vermelho durante a transição (evita piscar)
                    setEditandoImposto(true);
                    // Guarda desconto ANTES de mudar o imposto (será aplicado no novo total)
                    const descAtual = descontoPct;
                    const novoIncl = !incluirImposto;
                    setIncluirImposto(novoIncl);
                    // Calcula novo propTotal com o novo estado de imposto
                    const fator = (novoIncl && aliqImp > 0) ? (1 / (1 - aliqImp/100)) : 1;
                    let novoProp;
                    if (ehTipoEtapas) {
                      // As etapas serão recalculadas via useEffect de calcularEtapasBase
                      // Para o total, aproxima usando a soma das marcadas × fator de ajuste
                      const somaMarcadas = etapas.filter(e => e.marcado).reduce((s, e) => s + (parseFloat(e.valor) || 0), 0);
                      const fatorAntigo = (incluirImposto && aliqImp > 0) ? (1 / (1 - aliqImp/100)) : 1;
                      novoProp = Math.round((somaMarcadas / fatorAntigo) * fator * 100) / 100;
                    } else {
                      novoProp = ((inclArq ? baseArq : 0) + (inclEng ? baseEng : 0) + (inclMarc ? baseMarc : 0)) * fator;
                    }
                    const novoTotal = Math.round(novoProp * (1 - descAtual/100) * 100) / 100;
                    setTotalFechado(novoTotal);
                    // Libera o alerta depois que os useEffects propagaram
                    setTimeout(() => setEditandoImposto(false), 300);
                  }}
                  style={{
                    display:"flex", alignItems:"center", gap:6,
                    cursor:"pointer", padding:"4px 10px",
                    border:`1px solid ${incluirImposto ? "#262421" : "#e5e7eb"}`,
                    borderRadius:5,
                    background: incluirImposto ? "#fafafa" : "transparent",
                    fontSize:11, fontWeight:500, color: incluirImposto ? "#262421" : "#6b7280",
                    userSelect:"none",
                  }}>
                  <div style={{
                    width:13, height:13, borderRadius:3,
                    border:`1.5px solid ${incluirImposto ? "#262421" : "#d1d5db"}`,
                    background: incluirImposto ? "#262421" : "#fff",
                    display:"flex", alignItems:"center", justifyContent:"center",
                    color:"#fff", fontSize:9, fontWeight:700, flexShrink:0,
                  }}>{incluirImposto ? "✓" : ""}</div>
                  Incluir imposto ({aliqImp}%)
                </div>
              )}
            </div>

            {ehTipoEtapas ? (
              // ── Tipo "etapas": lista de etapas com checkbox + valor editável ──
              <>
                {etapas.map((e, i) => {
                  const bord = e.marcado ? "#262421" : "#e5e7eb";
                  return (
                    <div key={e.id}
                      style={{
                        display:"flex", alignItems:"center", gap:8,
                        padding:"10px 12px", border:`1px solid ${bord}`, borderRadius:7, marginBottom:6,
                        background: "#fff", transition:"border-color 0.12s",
                      }}>
                      <div onClick={() => toggleEtapa(e.id)} style={{ cursor:"pointer", display:"flex", alignItems:"center", gap:10, flex:1, minWidth:0 }}>
                        <div style={{
                          width:15, height:15, borderRadius:3,
                          border:`1.5px solid ${e.marcado ? "#262421" : "#d1d5db"}`,
                          background: e.marcado ? "#262421" : "#fff",
                          display:"flex", alignItems:"center", justifyContent:"center",
                          color:"#fff", fontSize:10, fontWeight:700, flexShrink:0,
                        }}>{e.marcado ? "✓" : ""}</div>
                        <span style={{ fontSize:13, color: e.marcado ? "#262421" : "#9ca3af", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
                          {e.nome}{e.pct > 0 ? ` · ${e.pct}%` : ""}
                        </span>
                      </div>
                      <NumBR
                        valor={e.valor}
                        onChange={n => mudarValorEtapa(i, n)}
                        min={0}
                        decimais={2}
                        style={{
                          ...INPUT_STYLE, fontSize:12, padding:"5px 8px",
                          textAlign:"right", width:120,
                          opacity: e.marcado ? 1 : 0.4,
                        }}
                      />
                    </div>
                  );
                })}
              </>
            ) : (
              // ── Tipo "padrão": Arq / Eng ──
              <>
                {[
                  { key:"arq", label:"Arquitetura", valor:orcArq, marcado:inclArq, disponivel:temArq },
                  { key:"eng", label:"Engenharia",  valor:orcEng, marcado:inclEng, disponivel:temEng },
                  ...(temMarc ? [{ key:"marc", label:rotuloExtra, valor:orcMarc, marcado:inclMarc, disponivel:true }] : []),
                ].map(item => {
                  const bord = !item.disponivel ? "#e5e7eb" : (item.marcado ? "#262421" : "#e5e7eb");
                  return (
                    <div key={item.key}
                      onClick={() => item.disponivel && toggleEscopo(item.key)}
                      style={{
                        display:"flex", alignItems:"center", justifyContent:"space-between",
                        padding:"10px 12px", border:`1px solid ${bord}`, borderRadius:7, marginBottom:6,
                        cursor: item.disponivel ? "pointer" : "not-allowed",
                        opacity: item.disponivel ? 1 : 0.4,
                        background: item.disponivel ? "#fff" : "#fafafa",
                        transition:"border-color 0.12s",
                      }}>
                      <div style={{ display:"flex", alignItems:"center", gap:10 }}>
                        <div style={{
                          width:15, height:15, borderRadius:3,
                          border:`1.5px solid ${item.marcado ? "#262421" : "#d1d5db"}`,
                          background: item.marcado ? "#262421" : "#fff",
                          display:"flex", alignItems:"center", justifyContent:"center",
                          color:"#fff", fontSize:10, fontWeight:700,
                        }}>{item.marcado ? "✓" : ""}</div>
                        <span style={{ fontSize:13, color:"#262421" }}>{item.label}</span>
                      </div>
                      <span style={{ fontSize:12.5, color: item.disponivel ? "#6b7280" : "#9ca3af" }}>
                        {item.valor > 0 ? fmtBRL(item.valor) : (item.disponivel ? "—" : "não incluso")}
                      </span>
                    </div>
                  );
                })}
              </>
            )}
          </div>

          {/* Seção 2: Forma de pagamento */}
          <div style={{ marginBottom:22 }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:10 }}>
              <div style={SECTION_TITLE}>2. Forma de pagamento</div>
              <button onClick={trocarModoEtapas}
                style={{
                  fontSize:11, color: modoEtapas ? "#262421" : "#6b7280",
                  background: modoEtapas ? "#fafafa" : "transparent",
                  border:`1px ${modoEtapas ? "solid #111" : "solid #e5e7eb"}`,
                  borderRadius:5, padding:"4px 10px", cursor:"pointer",
                  fontFamily:"inherit", fontWeight:500,
                }}>
                {modoEtapas ? "✓ Por etapas" : "Trocar por etapas"}
              </button>
            </div>

            <div style={{
              padding:"14px 16px", border:"2px solid #d1d5db",
              borderRadius:7, background:"#fff",
            }}>
              {/* Linha de controles: Desconto e Parcelas */}
              <div style={{ display:"flex", alignItems:"center", gap:16, marginBottom:12, flexWrap:"wrap" }}>
                <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                  <label style={ROW_LABEL}>Desconto</label>
                  <NumBR valor={descontoPct} onChange={mudarDesconto} min={0} max={100} decimais={2}
                    onFocus={() => setEditandoDesconto(true)}
                    onBlur={() => setEditandoDesconto(false)}
                    style={{ ...INPUT_STYLE, width:80 }} />
                  <span style={{ fontSize:11.5, color:"#9ca3af" }}>%</span>
                </div>
                {!modoEtapas && (
                  <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                    <label style={ROW_LABEL}>Parcelas</label>
                    <InputQtdParcelas
                      qtd={parcelas.length}
                      onCommit={mudarQtdParcelas}
                      style={{ ...INPUT_STYLE, width:70 }}
                    />
                  </div>
                )}
              </div>

              {/* Lista de parcelas/etapas */}
              <div style={{ background:"#fafafa", border:"1px solid #f3f4f6", borderRadius:7, padding:10 }}>
                {parcelas.map((p, i) => {
                  const pct = totalFechado > 0 ? (p.valor / totalFechado) * 100 : 0;
                  return (
                  <div key={i}>
                  <div className={modoEtapas ? "mg-etp" : "mg-parc"} style={{
                    display:"grid",
                    gridTemplateColumns: modoEtapas ? "minmax(0,1fr) 64px 92px 128px 18px" : "100px 100px 105px 18px",
                    gap:5, alignItems:"center", marginBottom:6,
                  }}>
                    {modoEtapas ? (
                      <input type="text" value={p.nome}
                        onChange={e => mudarParcelaCampo(i, "nome", e.target.value)}
                        placeholder="Descrição"
                        style={{ ...INPUT_STYLE, fontSize:12, padding:"5px 8px" }} />
                    ) : (
                      <span style={{ fontSize:11.5, color:"#6b7280", fontWeight:500 }}>
                        {(() => { const m = /^(\S+)(\s.+)$/.exec(p.nome || ""); return m ? <>{m[1]}<span className="mg-pnome">{m[2]}</span></> : p.nome; })()}
                      </span>
                    )}
                    {modoEtapas && (
                      <div style={{ display:"flex", alignItems:"center", gap:2 }}>
                        <NumBR valor={pct} onChange={n => mudarParcelaPct(i, n)} min={0} max={100} decimais={2}
                          style={{ ...INPUT_STYLE, fontSize:12, padding:"5px 6px", textAlign:"right", width:"100%" }} />
                        <span style={{ fontSize:10, color:"#9ca3af" }}>%</span>
                      </div>
                    )}
                    <NumBR valor={p.valor} onChange={n => mudarParcelaCampo(i, "valor", n)} min={0} decimais={2}
                      style={{ ...INPUT_STYLE, fontSize:12, padding:"5px 8px", textAlign:"right" }} />
                    {modoEtapas && p.naConclusao && !(i === 0 && jaRecebida) ? (
                      <div data-vk-ganho-quando={i} style={{ display:"flex", alignItems:"center", justifyContent:"space-between", gap:6, minWidth:0 }}>
                        <span style={{ fontSize:11.5, color:"#374151", whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }} title={orcQuandoDaEtapa(p.nome)}>
                          {/^(entrada|sinal)\b/i.test(String(p.nome || "").trim()) || !String(p.nome || "").trim() ? "na assinatura" : "na conclusão"}
                        </span>
                        <button type="button" title="Pôr uma data de vencimento" onClick={() => setParcelas(a => a.map((x, j) => (j === i ? { ...x, naConclusao: false, data: orcHojeLocal() } : x)))}
                          style={{ background:"none", border:"none", padding:0, color:"#0474f4", fontSize:11, fontWeight:600, cursor:"pointer", fontFamily:"inherit", whiteSpace:"nowrap" }}>pôr data</button>
                      </div>
                    ) : (
                      <div style={{ display:"flex", alignItems:"center", gap:4, minWidth:0 }}>
                        <input type="date" value={p.data}
                          className="modal-ganho-date"
                          onChange={e => mudarParcelaCampo(i, "data", e.target.value)}
                          style={{ ...INPUT_STYLE, fontSize:11.5, padding:"5px 2px 5px 4px", boxSizing:"border-box", width:"100%", minWidth:0 }} />
                        {modoEtapas && !(i === 0 && jaRecebida) && (
                          <button type="button" title="Sem data: vence na conclusão da etapa" data-vk-ganho-semdata={i}
                            onClick={() => setParcelas(a => a.map((x, j) => (j === i ? { ...x, naConclusao: true, data: "" } : x)))}
                            style={{ background:"none", border:"none", padding:0, color:"#6b7280", fontSize:11, cursor:"pointer", fontFamily:"inherit", whiteSpace:"nowrap" }}>sem data</button>
                        )}
                      </div>
                    )}
                    {parcelas.length > 1 ? (
                      <button onClick={() => removerParcela(i)}
                        style={{ background:"transparent", border:"none", color:"#9ca3af", cursor:"pointer", fontSize:14, padding:0, lineHeight:1, fontFamily:"inherit" }}>×</button>
                    ) : <span/>}
                  </div>
                    {typeof PermutaDaParcelaNoGanho === "function" && (
                      <div style={{ display:"flex", justifyContent:"flex-start", margin:"-2px 0 6px" }}>
                        <button type="button" data-vk-ganho-permuta={i}
                          onClick={() => {
                            const liga = !p.permuta;
                            setParcelas(a => a.map((x, j) => (j === i ? (liga ? { ...x, permuta: { destino: "obra", descricao: "" } } : (() => { const { permuta, ...resto } = x; return resto; })()) : x)));
                            if (liga && i === 0) setJaRecebida(false);
                          }}
                          style={{ background:"none", border:"none", padding:0, fontSize:11.5, fontWeight:600, cursor:"pointer", fontFamily:"inherit", color: p.permuta ? "#0474f4" : "#6b7280" }}>
                          {p.permuta ? "✓ paga em permuta · tirar" : "Pagar esta parcela em permuta"}
                        </button>
                      </div>
                    )}
                    {p.permuta && typeof PermutaDaParcelaNoGanho === "function" && (
                      <div style={{ marginBottom:8 }}>
                        <PermutaDaParcelaNoGanho permuta={p.permuta} dados={dados} mostrarErros={tentouPermuta}
                          estiloInput={{ ...INPUT_STYLE, fontSize:12.5 }}
                          aoMudar={(v) => setParcelas(a => a.map((x, j) => (j === i ? { ...x, permuta: v } : x)))}
                          aoLigarCompra={(c) => {
                            const valor = Math.round((Number(c.valorPago) || Number(c.valor) || 0) * 100) / 100;
                            const data = String(c.pagoEm || "").slice(0, 10);
                            setParcelas(a => orcCascataParcela(a.map((x, j) => (j === i && data ? { ...x, data } : x)), i, valor, totalFechado));
                          }} />
                      </div>
                    )}
                  </div>
                  );
                })}
                {modoEtapas && (
                  <button onClick={adicionarParcela}
                    style={{ fontSize:11.5, background:"transparent", border:"1px dashed #d1d5db", borderRadius:5, padding:"5px 10px", cursor:"pointer", color:"#6b7280", fontFamily:"inherit", marginTop:4 }}>
                    + Adicionar etapa
                  </button>
                )}
              </div>

              {/* Já recebida: o cliente pagou no fechamento (antecipado, entrada) */}
              {parcelas.length > 0 && !parcelas[0].permuta && (() => {
                const p0 = parcelas[0];
                const v0 = Math.round((parseFloat(p0.valor) || 0) * 100) / 100;
                const eng0 = inclEng && totalFechado > 0 ? Math.round(v0 * (fecEng / totalFechado) * 100) / 100 : 0;
                return (
                  <div data-vk-ja-recebida style={{ marginTop:10, padding:"9px 10px", border:"1px solid " + (jaRecebida ? "#86efac" : "#e5e7eb"),
                    background: jaRecebida ? "#f0fdf4" : "#fff", borderRadius:7 }}>
                    <label style={{ display:"flex", alignItems:"flex-start", gap:8, cursor:"pointer", fontSize:12.5, color:"#262421", fontWeight:600 }}>
                      <input type="checkbox" checked={jaRecebida} onChange={e => { const v = e.target.checked; setJaRecebida(v);
                        if (v) setParcelas(a => a.map((x, j) => (j === 0 && !/^\d{4}-\d{2}-\d{2}$/.test(String(x.data || "")) ? { ...x, data: orcHojeLocal() } : x))); }}
                        style={{ marginTop:2, accentColor:"#0474f4", flexShrink:0 }} />
                      <span>{parcelas.length === 1 ? "O cliente já pagou — o dinheiro está na conta" : `A ${p0.nome || "1ª parcela"} já foi paga — o dinheiro está na conta`}</span>
                    </label>
                    {jaRecebida && (
                      <div style={{ fontSize:11.5, color:"#4b5563", marginTop:6, paddingLeft:22, lineHeight:1.45 }}>
                        Lança agora no financeiro do escritório, em {fmtData(p0.data) || "—"}: {fmtBRL(v0)} entrando na conta como Receita de projetos
                        {eng0 > 0 && typeof contasDaReceitaDeProjeto === "function" && contasDaReceitaDeProjeto().eng
                          ? <> ({fmtBRL(Math.round((v0 - eng0) * 100) / 100)} em Arquitetura e {fmtBRL(eng0)} em Engenharia)</> : null}
                        {eng0 > 0 ? <>; {fmtBRL(eng0)} da engenharia entra como custo em Parceiros Arquitetos e Engenheiros e fica guardado na Reserva engenharia até pagar o engenheiro</> : null}.
                        Quando o extrato chegar, o PIX casa com este lançamento.
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Alerta de diferença entre soma e total fechado */}
              {temDiferenca && parcelas.length > 1 && !editandoTotal && !editandoDesconto && !editandoImposto && (
                <div style={{
                  marginTop:10, padding:"8px 10px",
                  background:"#fef2f2", border:"1px solid #fecaca",
                  borderRadius:6, fontSize:11.5, color:"#b91c1c",
                  display:"flex", alignItems:"center", gap:6,
                }}>
                  <span style={{ fontSize:13, fontWeight:700 }}>⚠</span>
                  <div>
                    Soma das parcelas ({fmtBRL(somaParcelas)}) não bate com o total fechado ({fmtBRL(totalFechado)}).
                    Diferença: <strong>{diferencaParcelas > 0 ? "+" : ""}{fmtBRL(diferencaParcelas)}</strong>
                  </div>
                </div>
              )}
              {/* Parcela zerada: o botão Confirmar fica travado — sem este aviso
                  (no celular não há o title do botão) não se sabia por quê. */}
              {temParcelaSemValor && !temDiferenca && !editandoTotal && !editandoDesconto && !editandoImposto && (
                <div data-vk-parcela-sem-valor style={{
                  marginTop:10, padding:"8px 10px",
                  background:"#fef2f2", border:"1px solid #fecaca",
                  borderRadius:6, fontSize:11.5, color:"#b91c1c",
                  display:"flex", alignItems:"center", gap:6,
                }}>
                  <span style={{ fontSize:13, fontWeight:700 }}>⚠</span>
                  <div>Toda parcela precisa ter valor maior que zero. Preencha o valor ou remova a parcela.</div>
                </div>
              )}
            </div>
          </div>

          {/* Valor fechado */}
          <div style={{ background:"#fafafa", border:"2px solid #d1d5db", borderRadius: 12, padding:"12px 14px", display:"flex", alignItems:"center", justifyContent:"space-between", gap:12, marginBottom:14 }}>
            <div>
              <div style={{ fontSize:12, color:"#262421", fontWeight:600 }}>Valor fechado total</div>
              <div style={{ fontSize:11, color:"#9ca3af", marginTop:2 }}>
                Proposto {fmtBRL(propTotal)}
                {descontoPct > 0 && ` · ${descontoPct.toFixed(2).replace(/\.?0+$/, "").replace(".", ",")}% de desconto`}
              </div>
            </div>
            <NumBR valor={totalFechado} onChange={mudarTotalFechado} min={0} max={propTotal} decimais={2}
              onFocus={() => setEditandoTotal(true)}
              onBlur={() => setEditandoTotal(false)}
              style={{ fontSize:15, fontWeight:600, padding:"6px 10px", border:"2px solid #d1d5db", borderRadius:6, background:"#fff", width:140, textAlign:"right", fontFamily:"inherit", color:"#262421", outline:"none" }} />
          </div>

          {/* Resumo */}
          <div style={{ background:"#fff", border:"2px solid #d1d5db", borderRadius: 12, padding:"14px 16px" }}>
            <div style={SECTION_TITLE}>Resumo</div>
            {inclArq && (
              <div style={{ display:"flex", justifyContent:"space-between", fontSize:12.5, padding:"3px 0", color:"#374151" }}>
                <span>Arquitetura</span><span>{fmtBRL(fecArq)}</span>
              </div>
            )}
            {fecMarc > 0 && (
              <div style={{ display:"flex", justifyContent:"space-between", fontSize:12.5, padding:"3px 0", color:"#374151" }}>
                <span>{rotuloExtra}</span><span>{fmtBRL(fecMarc)}</span>
              </div>
            )}
            {inclEng && (
              <div style={{ display:"flex", justifyContent:"space-between", fontSize:12.5, padding:"3px 0", color:"#374151" }}>
                <span>Engenharia</span><span>{fmtBRL(fecEng)}</span>
              </div>
            )}
            <div style={{ display:"flex", justifyContent:"space-between", fontSize:13.5, padding:"8px 0 3px 0", borderTop:"1px solid #f3f4f6", marginTop:6, fontWeight:600, color:"#262421" }}>
              <span>Total fechado</span><span>{fmtBRL(totalFechado)}</span>
            </div>
            {incluirImposto && aliqImp > 0 && (() => {
              // Valor do imposto embutido no total fechado: total × aliq
              const valorImposto = Math.round(totalFechado * (aliqImp/100) * 100) / 100;
              return (
                <div style={{ display:"flex", justifyContent:"space-between", fontSize:11, color:"#9ca3af", marginTop:3 }}>
                  <span>inclui imposto ({aliqImp}%)</span>
                  <span>{fmtBRL(valorImposto)}</span>
                </div>
              );
            })()}
            {descontoRs > 0 && (
              <div style={{ fontSize:11, color:"#9ca3af", marginTop:4 }}>
                Desconto de {fmtBRL(descontoRs)}
              </div>
            )}
            <div style={{ fontSize:11.5, color:"#374151", marginTop:8, padding:"8px 10px", background:"#fafafa", borderRadius:6 }}>
              {parcelas.length === 0 ? null : parcelas.length === 1 ? (
                <><strong>{parcelas[0].nome}</strong> · {fmtBRL(parcelas[0].valor)} · {fmtData(parcelas[0].data)}</>
              ) : (
                <>
                  <strong>{parcelas.length} pagamento{parcelas.length !== 1 ? "s" : ""}</strong>
                  <div style={{ marginTop:4, color:"#6b7280", fontSize:11 }}>
                    {parcelas.map((p, i) => (
                      <div key={i} style={{ display:"flex", justifyContent:"space-between", padding:"1px 0" }}>
                        <span>{p.nome}</span>
                        <span>{fmtBRL(p.valor)} · {fmtData(p.data)}</span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* ── O que entra no financeiro e a conferência ──
            Antes de gravar, o que cada parcela vai lançar quando for
            recebida (a mesma divisão do recebimento pelo extrato) e o que
            ainda impede de confirmar. */}
        {!modoEtapas && parcelas.length > 0 && (() => {
          const r2 = (v) => Math.round(v * 100) / 100;
          const fracEng = inclEng && totalFechado > 0 ? fecEng / totalFechado : 0;
          let engAntes = 0;
          const linhas = parcelas.map((p, i) => {
            const v = r2(parseFloat(p.valor) || 0);
            const e = fracEng > 0 ? (i === parcelas.length - 1 ? r2(Math.max(0, Math.min(v, fecEng - engAntes))) : r2(v * fracEng)) : 0;
            engAntes = r2(engAntes + e);
            return { nome: p.nome || `Parcela ${i + 1}`, data: p.data, v, arq: r2(v - e), eng: e, permuta: !!p.permuta };
          });
          const checks = [
            { ok: !temDiferenca, texto: `Soma das parcelas = total fechado (${fmtBRL(totalFechado)})` },
            { ok: !temParcelaSemValor && !temParcelaSemData, texto: "Toda parcela com valor e data" },
            ...(temPermuta ? [{ ok: !errosPermuta.length, texto: errosPermuta.length ? `Permuta incompleta — ${errosPermuta[0]}` : "Permuta com destino completo (nada passa pelo banco)" }] : []),
            ...(jaRecebida ? [{ ok: !travaMesRecebida, texto: travaMesRecebida ? `1ª parcela recebida em mês fechado — ${travaMesRecebida}` : "1ª parcela recebida em mês aberto" }] : []),
          ];
          const th = { padding:"6px 8px", fontWeight:600, fontSize:11, color:"#4b5563", textAlign:"right", whiteSpace:"nowrap" };
          const td = { padding:"6px 8px", fontSize:12, textAlign:"right", whiteSpace:"nowrap", fontVariantNumeric:"tabular-nums" };
          return (
            <div data-vk-ganho-financeiro="1" style={{ padding:"0 24px 14px", display:"grid", gridTemplateColumns:"minmax(0, 1fr)", gap:10 }}>
              <div style={{ background:"#fff", border:"2px solid #d1d5db", borderRadius:12, padding:"12px 14px", minWidth:0 }}>
                <div style={SECTION_TITLE}>O que entra no financeiro</div>
                <div style={{ fontSize:11.5, color:"#4b5563", lineHeight:1.45, marginBottom:8 }}>
                  {temPermuta ? "A parcela em permuta entra agora, fora da conta: o custo no destino e a receita do projeto, na data dela. As outras viram conta a receber. " : "Cada parcela vira uma conta a receber. "}Quando o dinheiro cair no banco, ela se divide assim
                  {fecEng > 0 ? " — a engenharia entra como receita e, no mesmo valor, como custo em Parceiros e reserva para pagar o engenheiro (fora do banco)" : ""}.
                  O projeto vai para Em Andamento; marcar como perdido depois desfaz tudo.
                </div>
                <div style={{ overflowX:"auto" }}>
                  <table style={{ width:"100%", borderCollapse:"collapse", minWidth: fecEng > 0 ? 520 : 320 }}>
                    <thead><tr style={{ background:"#f9fafb" }}>
                      <th style={{ ...th, textAlign:"left" }}>Parcela</th>
                      <th style={th}>{fecMarc > 0 ? (fecArq > 0 ? "Arquitetura + " + rotuloExtra : rotuloExtra) : "Arquitetura"}</th>
                      {fecEng > 0 && <th style={th}>Engenharia</th>}
                      {fecEng > 0 && <th style={th}>Parceiros (custo)</th>}
                      {fecEng > 0 && <th style={th}>Reserva eng.</th>}
                    </tr></thead>
                    <tbody>
                      {linhas.map((l, i) => (
                        <tr key={i} style={{ borderTop:"1px solid #f3f4f6" }}>
                          <td style={{ ...td, textAlign:"left" }}>{l.nome} · {fmtData(l.data) || "sem data"}{l.permuta ? " · em permuta" : ""}</td>
                          <td style={td}>{fmtBRL(l.arq)}</td>
                          {fecEng > 0 && <td style={td}>{fmtBRL(l.eng)}</td>}
                          {fecEng > 0 && <td style={{ ...td, color:"#6b7280" }}>{fmtBRL(l.eng)}</td>}
                          {fecEng > 0 && <td style={{ ...td, color:"#6b7280" }}>{fmtBRL(l.eng)}</td>}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <div data-vk-ganho-conferencia="1" style={{ display:"grid", gap:4 }}>
                {checks.map((c, i) => (
                  <div key={i} data-vk-ok={c.ok ? "1" : "0"} style={{ display:"flex", gap:8, alignItems:"center", fontSize:12.5, color: c.ok ? "#166534" : "#9a3412" }}>
                    <span aria-hidden="true" style={{ width:20, height:20, borderRadius:999, display:"inline-flex", alignItems:"center", justifyContent:"center",
                      fontSize:11, fontWeight:700, background: c.ok ? "#dcfce7" : "#ffedd5" }}>{c.ok ? "✓" : "!"}</span>
                    {c.texto}
                  </div>
                ))}
              </div>
            </div>
          );
        })()}

        {/* Footer */}
        <div style={{ padding:"14px 24px 18px", borderTop:"1px solid #f3f4f6", display:"flex", justifyContent:"flex-end", gap:8 }}>
          <button onClick={onClose}
            style={{ padding:"8px 16px", background:"#fff", border:"2px solid #d1d5db", borderRadius:7, fontSize:12.5, cursor:"pointer", color:"#374151", fontFamily:"inherit" }}>
            Cancelar
          </button>
          <button onClick={confirmar}
            disabled={bloqueiaConfirmar}
            title={temDiferenca ? `A soma das parcelas precisa bater com o total fechado (diferença: ${fmtBRL(diferencaParcelas)})`
              : temParcelaSemValor ? "Toda parcela precisa ter valor maior que zero"
              : temParcelaSemData ? "Toda parcela precisa ter data"
              : travaMesRecebida ? travaMesRecebida : ""}
            style={{
              padding:"8px 18px",
              background: bloqueiaConfirmar ? "#d1d5db" : "#262421",
              color:"#fff", border:"none", borderRadius:7,
              fontSize:12.5, fontWeight:500,
              cursor: bloqueiaConfirmar ? "not-allowed" : "pointer",
              fontFamily:"inherit",
            }}>
            Confirmar
          </button>
        </div>

      </div>
    </div>
  );
}

function AreaDetalhe({ calculo, fmtNum }) {
  const [aberto, setAberto] = useState(false);
  const [engAberto, setEngAberto] = useState(false);
  const fmt2  = (v) => fmtNum(v);
  const brl  = (v) => v.toLocaleString("pt-BR", { style:"currency", currency:"BRL" });
  const m2s  = (v, a) => a > 0 ? ` · R$ ${fmt2(Math.round(v/a*100)/100)}/m²` : "";
  const pct  = (v) => (v * 100).toLocaleString("pt-BR",{minimumFractionDigits:0,maximumFractionDigits:0}) + "%";
  const row  = (lbl, val, opts={}) => (
    <div style={{ display:"flex", justifyContent:"space-between", fontSize:11, marginTop:3, ...opts.style }}>
      <span style={{ color: opts.lblColor||"#6b7280" }}>{lbl}</span>
      <span style={{ color: opts.valColor||"#374151", fontWeight: opts.bold?600:400 }}>{val}</span>
    </div>
  );
  return (
    <div style={{ background:"#f4f5f7", border:"1px solid #dde0e5", borderRadius: 12, padding:"10px 14px", marginBottom:10, fontSize:13, color:"#374151" }}>
      <div style={{ display:"flex", justifyContent:"space-between", marginBottom:4 }}>
        <span style={{ fontSize:13, color:"#828a98" }}>Área útil</span>
        <span style={{ fontSize:14, color:"#374151" }}>{fmt2(calculo.areaBruta)} m²</span>
      </div>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
        <span style={{ fontSize:13, color:"#828a98" }}>Área total (+circ.)</span>
        <div style={{ display:"flex", alignItems:"center", gap:8 }}>
          <span style={{ fontSize:14, fontWeight:600, color:"#262421" }}>{fmt2(calculo.areaTotal)} m²</span>
          <span onClick={() => setAberto(v => !v)}
            style={{ cursor:"pointer", fontSize:11, color:"#828a98", userSelect:"none", lineHeight:1 }}>
            {aberto ? "▲" : "▼"}
          </span>
        </div>
      </div>

      {aberto && (
        <div style={{ marginTop:12, paddingTop:10, borderTop:"1px solid #c8cdd6", display:"flex", flexDirection:"column", gap:5 }}>
          {calculo.isComercial ? (<>
            {/* ── CUB (preço base) por tipo de bloco — está pegando o CUB? qual valor? ── */}
            {(calculo.cubInfoBlocos||[]).length > 0 && (
              <div style={{ border:"1px solid #c8cdd6", borderRadius:6, padding:"6px 8px", marginBottom:4 }}>
                <div style={{ fontSize:10, color:"#828a98", textTransform:"uppercase", letterSpacing:1, marginBottom:4 }}>CUB — Preço base por m² (por tipo)</div>
                {calculo.cubInfoBlocos.map((c, i) => {
                  const ok = c.modo === "dinamico";
                  return (
                    <div key={i} style={{ marginTop: i>0?6:0, paddingTop: i>0?6:0, borderTop: i>0?"1px dashed #dde0e5":"none" }}>
                      <div style={{ display:"flex", justifyContent:"space-between", fontSize:11, fontWeight:600 }}>
                        <span style={{ color:"#374151" }}>{c.label} <span style={{ fontWeight:400, color:"#9aa1ac" }}>({c.padraoSel})</span></span>
                        <span style={{ color: ok?"#15803d":"#b91c1c" }}>
                          {ok ? `✓ ${c.categoria} ${c.padraoCub}` : "⚠ FIXO (não pegou CUB)"}
                        </span>
                      </div>
                      {ok ? (<>
                        <div style={{ display:"flex", justifyContent:"space-between", fontSize:11, marginTop:2 }}>
                          <span style={{ color:"#6b7280" }}>R$ {fmt2(c.cubM2)}/m² × {(c.pct*100).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2})}%</span>
                          <span style={{ color:"#15803d", fontWeight:600 }}>= R$ {fmt2(c.precoBase)}/m²</span>
                        </div>
                        {/* De quando é o número e quem divulgou. Discreto, mas presente:
                            sem isso ninguém refaz a conta de uma proposta antiga. */}
                        {(c.mesCub || c.fonteCub || c.estadoCub) && (
                          <div style={{ fontSize:9.5, color:"#9aa1ac", marginTop:1 }}>
                            {[c.mesCub, c.estadoCub, c.fonteCub].filter(Boolean).join(" · ")}
                          </div>
                        )}
                      </>) : (
                        <div style={{ fontSize:10, color:"#b91c1c", marginTop:2 }}>
                          Base fixa R$ {fmt2(c.precoBase)}/m² — verifique cub.{c.label==="Apartamento"?"PP4":c.label==="Galpão"?"GI":"CSL8"} / pct de calibragem / onboarding.
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            {row("Área útil", fmt2(calculo.areaBruta)+" m²")}
            {row(`+ ${pct(calculo.acrescimoCirk)} Circulação`, `+${fmt2(Math.round(calculo.areaBruta*calculo.acrescimoCirk*100)/100)} m²`)}
            {(calculo.blocosCom||[]).map((b,i) => (
              <div key={i} style={{ borderTop:"1px solid #c8cdd6", marginTop:6, paddingTop:6 }}>
                {b.label === "Área Comum" ? (<>
                  <div style={{ display:"flex", justifyContent:"space-between", fontSize:11, fontWeight:700, color:"#374151", marginBottom:3 }}>
                    <span>Área Comum · {fmt2(b.area1)} m²</span>
                    <span>{brl(b.precoTot)}{m2s(b.precoTot, b.area1)}</span>
                  </div>
                </>) : (<>
                  <div style={{ display:"flex", justifyContent:"space-between", fontSize:11, fontWeight:700, color:"#374151", marginBottom:3 }}>
                    <span>{b.n > 1 ? `${b.n} ${b.label}s` : b.label} · {fmt2(b.area1)} m² cada · total {fmt2(Math.round(b.area1*b.n*100)/100)} m²</span>
                  </div>
                  {row(`${b.label} (1ª unid.)`, `${brl(b.precoUni)}${m2s(b.precoUni, b.area1)}`, { bold: false })}
                  {b.n > 1 && row(`Total ${b.label}s`, `${brl(b.precoTot)}${m2s(b.precoTot, b.area1*b.n)}`, { bold: true, valColor:"#262421" })}
                </>)}
              </div>
            ))}
            {calculo.precoFachada > 0 && (
              <div style={{ borderTop:"1px solid #c8cdd6", marginTop:6, paddingTop:6 }}>
                {row("+15% Fachada", brl(calculo.precoFachada), { bold:false })}
              </div>
            )}
            <div style={{ borderTop:"1px solid #c8cdd6", marginTop:6, paddingTop:6 }}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:4 }}>
                <div style={{ fontSize:10, color:"#828a98", textTransform:"uppercase", letterSpacing:1 }}>Engenharia <span style={{ fontSize:8, fontWeight:400, letterSpacing:0, textTransform:"none" }}>(Faixas de desconto)</span></div>
                <span onClick={() => setEngAberto(v => !v)} style={{ cursor:"pointer", fontSize:11, color:"#828a98", userSelect:"none" }}>{engAberto ? "▲" : "▼"}</span>
              </div>
              {engAberto && calculo.faixasEng.map((f, i) => (
                <div key={i} style={{ display:"flex", justifyContent:"space-between", fontSize:11, marginTop:3 }}>
                  <span style={{ color:"#6b7280" }}>
                    {f.desconto > 0 ? `−${f.desconto.toLocaleString("pt-BR",{minimumFractionDigits:1,maximumFractionDigits:1})}% · ` : ""}{fmt2(f.area)} m² × R$ {fmt2(Math.round(f.fator*50*100)/100)}/m²
                  </span>
                  <span style={{ color:"#374151", fontWeight:500 }}>R$ {fmt2(Math.round(f.preco*100)/100)}</span>
                </div>
              ))}
            </div>
          </>) : (<>
            {/* CUB (preço base) por tipo de projeto — está pegando o CUB? qual valor? */}
            {(calculo.cubInfoBlocos||[]).length > 0 && (
              <div style={{ border:"1px solid #c8cdd6", borderRadius:6, padding:"6px 8px", marginBottom:4 }}>
                <div style={{ fontSize:10, color:"#828a98", textTransform:"uppercase", letterSpacing:1, marginBottom:4 }}>CUB — Preço base por m²</div>
                {calculo.cubInfoBlocos.map((c, i) => {
                  const ok = c.modo === "dinamico";
                  return (
                    <div key={i} style={{ marginTop: i>0?6:0, paddingTop: i>0?6:0, borderTop: i>0?"1px dashed #dde0e5":"none" }}>
                      <div style={{ display:"flex", justifyContent:"space-between", fontSize:11, fontWeight:600 }}>
                        <span style={{ color:"#374151" }}>{c.label} <span style={{ fontWeight:400, color:"#9aa1ac" }}>({c.padraoSel})</span></span>
                        <span style={{ color: ok?"#15803d":"#b91c1c" }}>
                          {ok ? `✓ ${c.categoria} ${c.padraoCub}` : "⚠ FIXO (não pegou CUB)"}
                        </span>
                      </div>
                      {ok ? (<>
                        <div style={{ display:"flex", justifyContent:"space-between", fontSize:11, marginTop:2 }}>
                          <span style={{ color:"#6b7280" }}>R$ {fmt2(c.cubM2)}/m² × {(c.pct*100).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2})}%</span>
                          <span style={{ color:"#15803d", fontWeight:600 }}>= R$ {fmt2(c.precoBase)}/m²</span>
                        </div>
                        {/* De quando é o número e quem divulgou. Discreto, mas presente:
                            sem isso ninguém refaz a conta de uma proposta antiga. */}
                        {(c.mesCub || c.fonteCub || c.estadoCub) && (
                          <div style={{ fontSize:9.5, color:"#9aa1ac", marginTop:1 }}>
                            {[c.mesCub, c.estadoCub, c.fonteCub].filter(Boolean).join(" · ")}
                          </div>
                        )}
                      </>) : (
                        <div style={{ fontSize:10, color:"#b91c1c", marginTop:2 }}>
                          Base fixa R$ {fmt2(c.precoBase)}/m² — verifique cub.{c.cubKey||"R1"} / pct de calibragem / onboarding.
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            {calculo.nRep > 1 && row(`Área Total (${calculo.nRep}x)`, `${fmt2(calculo.areaTotal)} m² → Total ${fmt2(calculo.areaTot)} m²`)}
            {/* Garagem — a área dela JÁ passou pelas faixas junto com o resto, e é
                por isso que o desconto do projeto inteiro é maior. O que aparece
                aqui é o abatimento: sobre a taxa MÉDIA do projeto, ela paga 80%. */}
            {calculo.garagem && (
              <div style={{ borderTop:"1px solid #c8cdd6", marginTop:6, paddingTop:6 }}>
                <div style={{ display:"flex", justifyContent:"space-between", fontSize:11, fontWeight:700, color:"#374151", marginBottom:3 }}>
                  <span>Garagem · {calculo.garagem.vagasPorUnidade} vaga{calculo.garagem.vagasPorUnidade>1?"s":""}/unid. · {calculo.garagem.vagas} vaga{calculo.garagem.vagas>1?"s":""}</span>
                  <span>{fmt2(calculo.garagem.area)} m²</span>
                </div>
                <div style={{ fontSize:10, color:"#9aa1ac", marginBottom:3 }}>
                  5 × 2,5 m + {pct(calculo.acrescimoCirk)} manobra = {fmt2(calculo.garagem.porVaga)} m² por vaga · dentro da metragem que gera as faixas
                </div>
                {row(`Arquitetura · ${Math.round(calculo.garagem.fator*100)}% de R$ ${fmt2(calculo.garagem.arq.taxaMedia)}/m² → R$ ${fmt2(calculo.garagem.arq.taxaGaragem)}/m²`,
                  `− ${brl(calculo.garagem.arq.abatimento)}`, { bold:false })}
                {calculo.garagem.eng.abatimento > 0 && row(`Engenharia · ${Math.round(calculo.garagem.fator*100)}% de R$ ${fmt2(calculo.garagem.eng.taxaMedia)}/m² → R$ ${fmt2(calculo.garagem.eng.taxaGaragem)}/m²`,
                  `− ${brl(calculo.garagem.eng.abatimento)}`, { bold:false })}
                {row("Abatimento da garagem", `− ${brl(calculo.garagem.abatimento)}`, { bold:true, valColor:"#262421" })}
                {/* O preço final aberto em duas partes que somam o total. Sem isto
                    a área do apartamento fica ambígua: quem lê não sabe se a
                    garagem está por dentro ou por fora do número dele. */}
                <div style={{ borderTop:"1px dashed #dde0e5", marginTop:6, paddingTop:6 }}>
                  <div style={{ fontSize:10, color:"#828a98", textTransform:"uppercase", letterSpacing:1, marginBottom:4 }}>
                    Depois dos descontos
                  </div>
                  {row(`Apartamentos · ${fmt2(calculo.garagem.areaApt)} m² · sem garagem`,
                    brl(Math.round((calculo.garagem.aptArq + calculo.garagem.aptEng) * 100) / 100), { bold:false })}
                  {calculo.comuns && row(`Espaços comuns · ${fmt2(calculo.comuns.area)} m² · conta 1×`,
                    brl(Math.round((calculo.comuns.arq + calculo.comuns.eng) * 100) / 100), { bold:false })}
                  {row(`Garagem · ${fmt2(calculo.garagem.area)} m²`,
                    brl(calculo.garagem.valor), { bold:false })}
                  {row(`Total · ${fmt2(Math.round((calculo.garagem.areaApt + calculo.garagem.area + (calculo.comuns?calculo.comuns.area:0)) * 100) / 100)} m²`,
                    brl(Math.round((calculo.garagem.aptArq + calculo.garagem.aptEng + calculo.garagem.valor
                      + (calculo.comuns ? calculo.comuns.arq + calculo.comuns.eng : 0)) * 100) / 100),
                    { bold:true, valColor:"#262421" })}
                </div>
              </div>
            )}
            {row("Total de ambientes", calculo.totalAmbientes)}
            {row("Área útil", fmt2(calculo.areaBruta)+" m²")}
            {calculo.areaPiscina > 0 && row("Piscina (Excluído)", fmt2(calculo.areaPiscina)+" m²")}
            {(() => {
              const base = (calculo.areaBruta||0) + (calculo.areaPiscina||0);
              // Contra a área CONSTRUÍDA, nunca contra a total: a garagem não é
              // circulação, e somada aqui faria os 25% virarem 57%.
              const construida = calculo.areaConstruida != null ? calculo.areaConstruida : calculo.areaTotal;
              const cirkReal = base > 0 ? Math.round((construida/base - 1)*100) : 0;
              const vCirk = Math.round((construida - base)*100)/100;
              return row(`+ ${cirkReal}% Circulação e paredes`, `+${fmt2(vCirk)} m²`);
            })()}
            {calculo.areaGaragemUnid > 0 && row("+ Garagem", `+${fmt2(calculo.areaGaragemUnid)} m²`)}
            {calculo.comuns && (
              <div style={{ borderTop:"1px solid #c8cdd6", marginTop:6, paddingTop:6 }}>
                <div style={{ fontSize:11, fontWeight:700, color:"#374151", marginBottom:3 }}>
                  Espaços comuns do condomínio · conta 1×
                </div>
                {row("Ambientes", calculo.comuns.ambientes)}
                {row("Área útil", fmt2(calculo.comuns.areaUtil)+" m²")}
                {row(`+ ${pct(calculo.acrescimoCirk)} Circulação e paredes`,
                  `+${fmt2(Math.round((calculo.comuns.area - calculo.comuns.areaUtil)*100)/100)} m²`)}
                {row("Área dos comuns", fmt2(calculo.comuns.area)+" m²", { bold:true, valColor:"#262421" })}
                {calculo.comuns.areaQuadra > 0 && row(
                  `− ${Math.round((1-calculo.comuns.fatorQuadra)*100)}% da quadra · ${fmt2(calculo.comuns.areaQuadra)} m²`,
                  `− ${brl(calculo.comuns.abateQuadra)}`, { bold:false })}
                {row("Projeto à parte, pelas faixas da área dele",
                  brl(Math.round((calculo.comuns.arqCheio + calculo.comuns.engCheio) * 100) / 100), { bold:false })}
                {row(`− ${Math.round(calculo.comuns.descontoPct*100)}% por fazer parte do empreendimento`,
                  `− ${brl(calculo.comuns.desconto)}`, { bold:false })}
              </div>
            )}
            <div style={{ borderTop:"1px solid #c8cdd6", marginTop:4, paddingTop:6 }}>
              <div style={{ fontSize:10, color:"#828a98", textTransform:"uppercase", letterSpacing:1, marginBottom:4 }}>Índice multiplicador</div>
              {row("Qtd de cômodos", calculo.indiceComodos.toLocaleString("pt-BR",{minimumFractionDigits:3,maximumFractionDigits:3}))}
              {row("Padrão", calculo.indicePadrao.toLocaleString("pt-BR",{minimumFractionDigits:1,maximumFractionDigits:1}))}
              {row("Fator multiplicar", `x${calculo.fatorMult.toLocaleString("pt-BR",{minimumFractionDigits:3,maximumFractionDigits:3})}`, { bold:true, valColor:"#262421" })}
            </div>
            <div style={{ display:"flex", justifyContent:"space-between", fontSize:11, borderTop:"1px solid #c8cdd6", paddingTop:6, marginTop:2 }}>
              <span style={{ color:"#6b7280" }}>Preço base</span>
              <span style={{ color:"#374151" }}>{fmt2(calculo.precoBaseVal)} × {calculo.fatorMult.toLocaleString("pt-BR",{minimumFractionDigits:3,maximumFractionDigits:3})} = {fmt2(Math.round(calculo.precoBaseVal*calculo.fatorMult*100)/100)} R$/m²</span>
            </div>
            <div style={{ borderTop:"1px solid #c8cdd6", marginTop:4, paddingTop:6 }}>
              <div style={{ fontSize:10, color:"#828a98", textTransform:"uppercase", letterSpacing:1, marginBottom:4 }}>Faixa de Desconto — Arquitetura (1ª Unidade)</div>
              {calculo.faixasArqDet.map((f, i) => (
                <div key={i} style={{ display:"flex", justifyContent:"space-between", fontSize:11, marginTop:3 }}>
                  <span style={{ color:"#6b7280" }}>{f.desconto > 0 ? `−${pct(f.desconto)} · ` : ""}{fmt2(f.area)} m² × R$ {fmt2(Math.round(f.precoM2*100)/100)}/m²</span>
                  <span style={{ color:"#374151", fontWeight:500 }}>R$ {fmt2(f.preco)}</span>
                </div>
              ))}
            </div>
            <div style={{ borderTop:"1px solid #c8cdd6", marginTop:4, paddingTop:6 }}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:4 }}>
                <div style={{ fontSize:10, color:"#828a98", textTransform:"uppercase", letterSpacing:1 }}>Engenharia <span style={{ fontSize:8, fontWeight:400, letterSpacing:0 }}>(Faixas de desconto)</span></div>
                <span onClick={() => setEngAberto(v => !v)} style={{ cursor:"pointer", fontSize:11, color:"#828a98", userSelect:"none" }}>{engAberto ? "▲" : "▼"}</span>
              </div>
              {engAberto && calculo.faixasEng.map((f, i) => (
                <div key={i} style={{ display:"flex", justifyContent:"space-between", fontSize:11, marginTop:3 }}>
                  <span style={{ color:"#6b7280" }}>{f.desconto > 0 ? `−${f.desconto.toLocaleString("pt-BR",{minimumFractionDigits:1,maximumFractionDigits:1})}% · ` : ""}{fmt2(f.area)} m² × R$ {fmt2(Math.round(f.fator*50*100)/100)}/m²</span>
                  <span style={{ color:"#374151", fontWeight:500 }}>R$ {fmt2(Math.round(f.preco*100)/100)}</span>
                </div>
              ))}
            </div>
          </>)}
        </div>
      )}
    </div>
  );
}

function ResumoDetalhes({ calculo, fmtNum, C, temImposto, aliqImp, diversos = [] }) {
  const [arqAberto, setArqAberto] = useState(false);
  const [engAberto, setEngAberto] = useState(false);
  const fmt2   = (v) => v.toLocaleString("pt-BR", { style:"currency", currency:"BRL" });
  const hasRep = calculo.nRep > 1;
  const precoMarc = Number(calculo.precoMarc) || 0;
  const listaDiv = typeof txtDiversosParaValores === "function" ? txtDiversosParaValores(diversos) : txtDiversosDe({ diversos });
  const totalDiv = orcSomaDiversos(listaDiv);
  const totalGeral = calculo.precoArq + calculo.precoEng + precoMarc + totalDiv;
  const m2Total = calculo.areaTot > 0 ? Math.round(totalGeral / calculo.areaTot * 100) / 100 : 0;

  // Imposto inside-out: total já é o líquido; bruto = liquido / (1 - aliq/100)
  const aliq = aliqImp || 16;
  const totalComImp = temImposto && totalGeral > 0
    ? Math.round(totalGeral / (1 - aliq/100) * 100) / 100
    : totalGeral;
  const valorImposto = totalComImp - totalGeral;

  // Ícone "grupo" SVG inline (people-icon)
  const IconUnidades = ({ size = 13 }) => (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" style={{ flexShrink:0 }}>
      <circle cx="6" cy="5" r="2.2" stroke="#828a98" strokeWidth="1.3"/>
      <path d="M2.5 12c0-1.8 1.6-3.2 3.5-3.2s3.5 1.4 3.5 3.2" stroke="#828a98" strokeWidth="1.3" strokeLinecap="round"/>
      <circle cx="11.5" cy="4.5" r="1.6" stroke="#828a98" strokeWidth="1.2"/>
      <path d="M9.5 11c.6-1.2 1.5-2 2.7-2 1.4 0 2.4.9 2.4 2.4" stroke="#828a98" strokeWidth="1.2" strokeLinecap="round"/>
    </svg>
  );

  return (
    <>
      {/* TOTAL GERAL — destaque no topo */}
      <div style={{ marginTop:0, marginBottom:14 }}>
        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:6 }}>
          <div style={{ fontSize:11, color:"#6b7280", textTransform:"uppercase", letterSpacing:1, fontWeight:600 }}>Total Geral</div>
          {hasRep && (
            <div style={{ display:"flex", alignItems:"center", gap:5, fontSize:13, color:"#828a98", fontWeight:500 }}>
              <span>{calculo.nRep} unid · {fmtNum(calculo.areaTot)}/m²</span>
            </div>
          )}
        </div>
        <div style={{ display:"flex", alignItems:"baseline", gap:10 }}>
          <span style={{ fontSize:22, fontWeight:700, color:"#262421" }}>{fmt2(totalComImp)}</span>
          <span style={{ fontSize:13, color:"#828a98" }}>R$ {fmtNum(calculo.areaTot > 0 ? Math.round(totalComImp / calculo.areaTot * 100) / 100 : 0)}/m²</span>
        </div>
        {/* Imposto inline — só quando temImposto E há valor */}
        {temImposto && valorImposto > 0 && (
          <div style={{ fontSize:11.5, color:"#dc2626", marginTop:4, fontWeight:500 }}>
            inclui imposto ({aliq}%) — {fmt2(valorImposto)}
          </div>
        )}
      </div>

      {/* ARQUITETURA */}
      {calculo.precoArq > 0 && (
        <div style={{ paddingTop:14, borderTop:"2px solid #d1d5db" }}>
          <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between" }}>
            <div style={{ display:"flex", alignItems:"center", gap:8 }}>
              <span style={{ fontSize:12, color:"#6b7280", textTransform:"uppercase", letterSpacing:1, fontWeight:600 }}>Arquitetura</span>
              {totalGeral > 0 && (
                <span style={{ fontSize:11, fontWeight:500, color:"#9ca3af" }}>
                  {Math.round(calculo.precoArq / totalGeral * 100)}%
                </span>
              )}
            </div>
            <div data-vk-resumo-vals style={{ display:"flex", alignItems:"center", gap:8 }}>
              <span style={{ fontSize:14.5, fontWeight:700, color:"#262421" }}>{fmt2(calculo.precoArq)}</span>
              <span style={{ fontSize:12, color:"#828a98" }}>R$ {fmtNum(calculo.precoM2Arq)}/m²</span>
              {hasRep && (
                <span onClick={() => setArqAberto(v => !v)} style={{ cursor:"pointer", fontSize:11, color:"#828a98", userSelect:"none", marginLeft:2 }}>
                  {arqAberto ? "▲" : "▼"}
                </span>
              )}
            </div>
          </div>
          {hasRep && arqAberto && (
            <div style={{ marginTop:8, paddingLeft:10, borderLeft:"2px solid #e5e7eb", display:"flex", flexDirection:"column", gap:4 }}>
              {/* Cada unidade tem o SEU percentual: nos tipos escalonados ele cai
                  conforme a área acumulada, e mostrar 25% em todas seria mentir
                  sobre a conta que está do lado. */}
              {calculo.unidades.map(u => {
                const pctU = u.pct != null ? u.pct : calculo.pctRep;
                const pct = u.und > 1 ? Math.round(pctU * 100) : null;
                const m2u = calculo.areaTotal > 0 ? Math.round(u.arq / calculo.areaTotal * 100) / 100 : 0;
                return (
                  <div key={u.und} style={{ display:"flex", justifyContent:"space-between", fontSize:12, color:"#6b7280" }}>
                    <span>Und {u.und}{pct ? ` (${pct}%)` : ""}</span>
                    <span style={{ color:"#374151" }}>{fmt2(u.arq)} <span style={{ color:"#9ca3af", fontSize:11 }}>· {fmtNum(m2u)}/m²</span></span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ENGENHARIA */}
      {calculo.precoEng > 0 && (
        <div style={{ paddingTop:14, marginTop:14, borderTop:"2px solid #d1d5db" }}>
          <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between" }}>
            <div style={{ display:"flex", alignItems:"center", gap:8 }}>
              <span style={{ fontSize:12, color:"#6b7280", textTransform:"uppercase", letterSpacing:1, fontWeight:600 }}>Engenharia</span>
              {totalGeral > 0 && (
                <span style={{ fontSize:11, fontWeight:500, color:"#9ca3af" }}>
                  {Math.round(calculo.precoEng / totalGeral * 100)}%
                </span>
              )}
            </div>
            <div data-vk-resumo-vals style={{ display:"flex", alignItems:"center", gap:8 }}>
              <span style={{ fontSize:14.5, fontWeight:700, color:"#262421" }}>{fmt2(calculo.precoEng)}</span>
              <span style={{ fontSize:12, color:"#828a98" }}>R$ {fmtNum(calculo.precoM2Eng)}/m²</span>
              {hasRep && (
                <span onClick={() => setEngAberto(v => !v)} style={{ cursor:"pointer", fontSize:11, color:"#828a98", userSelect:"none", marginLeft:2 }}>
                  {engAberto ? "▲" : "▼"}
                </span>
              )}
            </div>
          </div>
          {hasRep && engAberto && (
            <div style={{ marginTop:8, paddingLeft:10, borderLeft:"2px solid #e5e7eb", display:"flex", flexDirection:"column", gap:4 }}>
              {calculo.unidades.map(u => {
                const pctU = u.pct != null ? u.pct : calculo.pctRep;
                const pct = u.und > 1 ? Math.round(pctU * 100) : null;
                const m2u = calculo.areaTotal > 0 ? Math.round(u.eng / calculo.areaTotal * 100) / 100 : 0;
                return (
                  <div key={u.und} style={{ display:"flex", justifyContent:"space-between", fontSize:12, color:"#6b7280" }}>
                    <span>Und {u.und}{pct ? ` (${pct}%)` : ""}</span>
                    <span style={{ color:"#374151" }}>{fmt2(u.eng)} <span style={{ color:"#9ca3af", fontSize:11 }}>· {fmtNum(m2u)}/m²</span></span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MARCENARIA — 60% da arquitetura calculada */}
      {precoMarc > 0 && (
        <div data-vk-resumo-marcenaria style={{ paddingTop:14, marginTop:14, borderTop:"2px solid #d1d5db" }}>
          <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", gap:8, flexWrap:"wrap" }}>
            <div style={{ display:"flex", alignItems:"center", gap:8 }}>
              <span style={{ fontSize:12, color:"#6b7280", textTransform:"uppercase", letterSpacing:1, fontWeight:600 }}>Marcenaria</span>
              {totalGeral > 0 && (
                <span style={{ fontSize:11, fontWeight:500, color:"#9ca3af" }}>
                  {Math.round(precoMarc / totalGeral * 100)}%
                </span>
              )}
            </div>
            <div data-vk-resumo-vals style={{ display:"flex", alignItems:"center", gap:8 }}>
              <span style={{ fontSize:14.5, fontWeight:700, color:"#262421" }}>{fmt2(precoMarc)}</span>
              <span style={{ fontSize:12, color:"#828a98" }}>{Math.round(ORC_FATOR_MARCENARIA * 100)}% da arquitetura</span>
            </div>
          </div>
        </div>
      )}

      {/* DIVERSOS — valor digitado de cada serviço */}
      {listaDiv.length > 0 && (
        <div data-vk-resumo-diversos style={{ paddingTop:14, marginTop:14, borderTop:"2px solid #d1d5db", display:"grid", gap:8 }}>
          <span style={{ fontSize:12, color:"#6b7280", textTransform:"uppercase", letterSpacing:1, fontWeight:600 }}>Diversos</span>
          {listaDiv.map((d) => (
            <div key={d.id} style={{ display:"flex", alignItems:"center", justifyContent:"space-between", gap:8, flexWrap:"wrap" }}>
              <span style={{ fontSize:13, color:"#374151" }}>{d.nome}</span>
              <span style={{ fontSize:14.5, fontWeight:700, color:"#262421" }}>{fmt2(Number(d.valor) || 0)}</span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

// ─────────────────────────────────────────────────────────────
// Helpers de edição inline — top-level para preservar identidade
// entre re-renders e manter o foco ao clicar
// ─────────────────────────────────────────────────────────────
function TextoEditavel({ valor, onChange, style={}, multiline=false, placeholder="", readonly=false }) {
  const [editando, setEditando] = useState(false);
  const [tmp, setTmp] = useState(valor);
  // Fase 7: quando readonly, renderiza puramente <span> sem cursor pointer/click.
  // Usado pelo modelo-padrao.jsx em campos que agora vêm do Template e não devem
  // ser editáveis inline no preview.
  if (readonly) {
    return <span style={style}>{valor || placeholder}</span>;
  }
  if (editando) {
    const baseStyle = { fontSize:"inherit", fontWeight:"inherit", color:"inherit", fontFamily:"inherit",
      lineHeight:"inherit", letterSpacing:"inherit", background:"#fffde7",
      border:"1px solid #b0b7c3", borderRadius:4, padding:"2px 6px", outline:"none",
      width:"100%", resize: multiline ? "vertical" : "none", boxSizing:"border-box" };
    return multiline
      ? <textarea autoFocus value={tmp} onChange={e=>setTmp(e.target.value)}
          onBlur={()=>{ onChange(tmp); setEditando(false); }}
          style={{ ...baseStyle, minHeight:60, display:"block" }} />
      : <input autoFocus value={tmp} onChange={e=>setTmp(e.target.value)}
          onBlur={()=>{ onChange(tmp); setEditando(false); }}
          onKeyDown={e=>{ if(e.key==="Enter") e.target.blur(); if(e.key==="Escape") setEditando(false); }}
          style={baseStyle} />;
  }
  return (
    <span onClick={()=>{ setTmp(valor); setEditando(true); }}
      title="Clique para editar"
      style={{ cursor:"pointer", ...style }}>
      {valor || placeholder}
    </span>
  );
}

// Textarea sempre visível com state local — commit apenas no blur.
// Só sincroniza com valor externo quando ele MUDA de fora
// (não quando recebe de volta o próprio valor commitado).
function TextareaControlado({ valor, onCommit, placeholder="", style={}, minHeight=60 }) {
  const [local, setLocal] = useState(valor || "");
  const [focado, setFocado] = useState(false);
  const ultimoExterno = useRef(valor || "");
  useEffect(() => {
    const externo = valor || "";
    if (externo !== ultimoExterno.current) {
      ultimoExterno.current = externo;
      setLocal(externo);
    }
  }, [valor]);
  return (
    <textarea
      value={local}
      onChange={e => setLocal(e.target.value)}
      onFocus={() => setFocado(true)}
      onBlur={() => {
        setFocado(false);
        if (local !== (valor || "")) {
          ultimoExterno.current = local;
          onCommit(local);
        }
      }}
      placeholder={focado ? "" : placeholder}
      style={{ width:"100%", fontSize:13, color:"#6b7280", fontFamily:"inherit", lineHeight:1.7,
        border:"1px solid #c8cdd6", borderRadius:6, padding:"6px 10px", outline:"none",
        resize:"vertical", minHeight, boxSizing:"border-box", background:"#f5f6f8", ...style }}
    />
  );
}

// Input single-line com mesmo visual/comportamento do TextareaControlado
function InputControlado({ valor, onCommit, placeholder="", style={}, multiline=false }) {
  const [local, setLocal] = useState(valor || "");
  const [focado, setFocado] = useState(false);
  const ultimoExterno = useRef(valor || "");
  useEffect(() => {
    const externo = valor || "";
    if (externo !== ultimoExterno.current) {
      ultimoExterno.current = externo;
      setLocal(externo);
    }
  }, [valor]);
  // Multiline: renderiza textarea com auto-resize (rows ajusta ao conteúdo)
  // pra descrição longa não ficar cortada.
  if (multiline) {
    const linhas = String(local || "").split("\n").length;
    return (
      <textarea
        value={local}
        onChange={e => setLocal(e.target.value)}
        onFocus={() => setFocado(true)}
        onBlur={() => {
          setFocado(false);
          if (local !== (valor || "")) {
            ultimoExterno.current = local;
            onCommit(local);
          }
        }}
        placeholder={placeholder}
        rows={Math.max(2, linhas)}
        style={{
          width:"100%",
          fontFamily:"inherit",
          border: focado ? "1px solid #d1d5db" : "1px solid transparent",
          borderRadius:6,
          padding:"6px 8px",
          background: focado ? "#fff" : "transparent",
          outline:"none",
          resize:"vertical",
          minHeight:"3em",
          ...style,
        }}
      />
    );
  }
  return (
    <input
      type="text"
      value={local}
      onChange={e => setLocal(e.target.value)}
      onFocus={() => setFocado(true)}
      onBlur={() => {
        setFocado(false);
        if (local !== (valor || "")) {
          ultimoExterno.current = local;
          onCommit(local);
        }
      }}
      onKeyDown={e => { if (e.key === "Enter") e.target.blur(); }}
      placeholder={focado ? "" : placeholder}
      style={{ fontSize:13, color:"#262421", fontFamily:"inherit", fontWeight:600,
        border:"1px solid #c8cdd6", borderRadius:6, padding:"4px 10px", outline:"none",
        boxSizing:"border-box", background:"#f5f6f8", ...style }}
    />
  );
}

// Input de valor monetário com commit no blur
function EtapaValorInput({ valorAtual, fmtN, onCommit, borderColor, color }) {
  const [local, setLocal] = useState(fmtN(valorAtual));
  const [focado, setFocado] = useState(false);
  const ultimoExterno = useRef(valorAtual);
  useEffect(() => {
    if (!focado && valorAtual !== ultimoExterno.current) {
      ultimoExterno.current = valorAtual;
      setLocal(fmtN(valorAtual));
    }
  }, [valorAtual, focado, fmtN]);
  return (
    <input type="text"
      value={local}
      onChange={e => setLocal(e.target.value)}
      onFocus={e => { setFocado(true); e.target.select(); }}
      onBlur={() => {
        setFocado(false);
        const raw = local.replace(/\./g, "").replace(",", ".");
        const num = parseFloat(raw);
        if (!isNaN(num) && num >= 0) {
          ultimoExterno.current = num;
          onCommit(num);
        } else {
          setLocal(fmtN(valorAtual));
        }
      }}
      onKeyDown={e => { if (e.key === "Enter") e.target.blur(); if (e.key === "Escape") { setLocal(fmtN(valorAtual)); e.target.blur(); } }}
      style={{ width:"100%", fontSize:12, padding:"3px 6px", border:`1px solid ${borderColor}`, borderRadius:4, textAlign:"right", fontFamily:"inherit", outline:"none", fontWeight:500, color, background:"transparent" }} />
  );
}

// Input numérico genérico (inteiro ou decimal) com commit no blur.
// Mantém estado LOCAL durante a digitação pra evitar perda de foco quando
// o estado externo desencadeia re-renders (ex: redistribuição de percentuais).
function NumInput({ valor, onCommit, decimais = 2, min = 0, max = 100, width = 50, style = {} }) {
  const [local, setLocal] = useState(String(valor).replace(".",","));
  const [focado, setFocado] = useState(false);
  const ultimoExterno = useRef(valor);
  useEffect(() => {
    if (!focado && valor !== ultimoExterno.current) {
      ultimoExterno.current = valor;
      setLocal(String(valor).replace(".",","));
    }
  }, [valor, focado]);
  return (
    <input type="text"
      value={local}
      onChange={e => setLocal(e.target.value)}
      onFocus={e => { setFocado(true); e.target.select(); }}
      onBlur={() => {
        setFocado(false);
        const raw = local.replace(",", ".");
        let num = parseFloat(raw);
        if (isNaN(num)) { setLocal(String(valor).replace(".",",")); return; }
        num = Math.max(min, Math.min(max, num));
        if (decimais === 0) num = Math.round(num);
        ultimoExterno.current = num;
        onCommit(num);
      }}
      onKeyDown={e => { if (e.key === "Enter") e.target.blur(); if (e.key === "Escape") { setLocal(String(valor).replace(".",",")); e.target.blur(); } }}
      style={{ width, fontSize:12, padding:"3px 6px", border:"2px solid #d1d5db", borderRadius:4, textAlign:"center", fontFamily:"inherit", outline:"none", ...style }} />
  );
}

// Helper: bloco de opções de pagamento (espelha o PDF)
// tipo: "pacote" (mostra valores) ou "etapaAEtapa" (só descreve)
// Para "pacote": valor, desc%, parcelas
// Para "etapaAEtapa": só desc% e parcelas
function OpcoesPagamento({ tipo, valor, desc, parcelas, fmtV }) {
  const MD = "#6b7280";
  const INK = "#111827";
  const styleContainer = { fontSize:12, color:MD, marginTop:8, lineHeight:1.6 };
  const styleLabel = { fontWeight:600, color:INK };
  const styleValor = { color:INK, fontWeight:600 };
  if (tipo === "etapaAEtapa") {
    return (
      <div style={styleContainer}>
        <div style={{ marginBottom:3 }}>
          <span style={styleLabel}>Opção 1: </span>
          Cada etapa paga antecipadamente com {desc}% de desconto.
        </div>
        <div>
          <span style={styleLabel}>Opção 2: </span>
          {parcelas > 1
            ? <>Cada etapa parcelada em {parcelas}× (entrada + {parcelas-1}× ao longo da etapa). <span style={{ fontSize:10, color:"#9ca3af" }}>sem desconto</span></>
            : <>Cada etapa paga à vista no início.</>}
        </div>
      </div>
    );
  }
  // pacote — mantém layout com valores literais
  const valorComDesc = Math.round(valor * (1 - desc/100) * 100) / 100;
  const parcVal = Math.round(valor / parcelas * 100) / 100;
  return (
    <div style={styleContainer}>
      <div style={{ marginBottom:3 }}>
        <span style={styleLabel}>Opção 1 — Pagamento antecipado ({desc}% de desconto):</span>{" "}
        De {fmtV(valor)} por <span style={styleValor}>{fmtV(valorComDesc)}</span>
      </div>
      <div>
        <span style={styleLabel}>
          Opção 2 — {parcelas > 1 ? `Parcelado em ${parcelas}× sem desconto` : "À vista"}:
        </span>{" "}
        {parcelas > 1
          ? <>Entrada de <span style={styleValor}>{fmtV(parcVal)}</span> + {parcelas-1}× de <span style={styleValor}>{fmtV(parcVal)}</span></>
          : <span style={styleValor}>{fmtV(valor)}</span>}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// VISUALIZADOR DE PROPOSTA (snapshot de imagens do PDF)
// ═══════════════════════════════════════════════════════════════
// Modal overlay que mostra as páginas da proposta como imagens.
// É um registro imutável — literalmente as imagens renderizadas
// do PDF no momento em que a proposta foi enviada ao cliente.
// Tira uma versão da proposta do orçamento. Os rótulos das outras NÃO são
// renumerados: a v2 continua sendo a v2 mesmo que a v1 saia — é assim que o
// cliente recebeu, e renumerar faria a conversa com ele deixar de bater.
// O número da próxima proposta sai do MAIOR já usado, não da contagem: com
// a contagem, apagar a v1 fazia a próxima nascer "v2" de novo — foi o que
// deixou duas propostas com o mesmo nome. Contando pelo maior, a sequência
// nunca reaproveita um número que o cliente já viu.
function proximaVersaoProposta(propostas) {
  const maior = (propostas || []).reduce((mx, p) => {
    const m = /^v(\d+)$/i.exec(String((p && p.versao) || ""));
    return m ? Math.max(mx, parseInt(m[1], 10)) : mx;
  }, 0);
  return "v" + (maior + 1);
}

// Rótulo que a tela mostra. Se o registro veio com nomes repetidos (as
// propostas salvas antes do conserto acima), a posição desempata — duas
// "v2" lado a lado não dizem nada a quem precisa escolher.
function rotuloDaVersao(propostas, i) {
  const lista = propostas || [];
  const v = String((lista[i] || {}).versao || "");
  const repetido = !v || lista.filter((x) => String((x || {}).versao || "") === v).length > 1;
  return repetido ? `v${i + 1}` : v;
}

function orcSemVersao(orc, indice) {
  const props = ((orc || {}).propostas || []).filter((_, i) => i !== indice);
  const ultima = props[props.length - 1] || null;
  return { ...orc, propostas: props, ultimaPropostaEm: ultima ? ultima.enviadaEm : null };
}

// O PDF daquela versão sai do storage junto — guardar arquivo de proposta
// apagada só ocupa espaço. Se o storage recusar, a exclusão continua: o que
// importa é o registro.
function esquecerArquivoDaProposta(proposta) {
  const pid = proposta && proposta.pdfArquivo && proposta.pdfArquivo.publicId;
  if (!pid || typeof api === "undefined" || !api.uploads || !api.uploads.remove) return;
  Promise.resolve(api.uploads.remove(pid)).catch((e) => console.warn("[proposta] não deu para apagar o PDF no storage:", e));
}

function PropostaVisualizer({ proposta, onFechar, onEditar, versoes, aoTrocarVersao, aoExcluirVersao }) {
  const [baixando, setBaixando] = useState(false);
  const [confirmEditar, setConfirmEditar] = useState(false);

  // Fecha com ESC
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onFechar(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onFechar]);

  // Trava scroll da página atrás enquanto o modal está aberto
  useEffect(() => {
    const prevBody = document.body.style.overflow;
    const prevHtml = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevBody;
      document.documentElement.style.overflow = prevHtml;
    };
  }, []);

  if (!proposta) return null;
  const listaVersoes = Array.isArray(versoes) ? versoes : [];
  const iAtual = listaVersoes.findIndex((v) => v === proposta
    || (v && v.enviadaEm === proposta.enviadaEm && v.versao === proposta.versao));
  const rotuloAtual = iAtual >= 0 ? rotuloDaVersao(listaVersoes, iAtual) : (proposta.versao || "v1");
  const imagens = proposta.imagensPdf || [];
  const temImagens = imagens.length > 0;
  const dataFmt = proposta.enviadaEm
    ? new Date(proposta.enviadaEm).toLocaleString("pt-BR", { dateStyle:"short", timeStyle:"short" })
    : "";

  const arquivoPdf = proposta.pdfArquivo && proposta.pdfArquivo.url ? proposta.pdfArquivo : null;

  // O PDF guardado é mostrado aqui mesmo. O storage entrega o arquivo sem
  // dizer que é PDF (limitação da conta, a mesma das propostas de loja),
  // então ele é buscado e reembalado antes de ir para o quadro — senão o
  // navegador oferece baixar em vez de mostrar.
  const [pdfNaTela, setPdfNaTela] = useState(arquivoPdf ? { estado: "carregando" } : null);
  useEffect(() => {
    if (!arquivoPdf) { setPdfNaTela(null); return; }
    let vivo = true, criada = "";
    setPdfNaTela({ estado: "carregando" });
    (async () => {
      try {
        const r = await buscarPapel(arquivoPdf.url, arquivoPdf.nome);
        if (!r.ok) throw new Error(`O storage respondeu ${r.status}`);
        const bruto = await r.blob();
        if (!vivo) return;
        criada = URL.createObjectURL(new Blob([bruto], { type: "application/pdf" }));
        setPdfNaTela({ estado: "pronto", url: criada });
      } catch (e) {
        if (vivo) setPdfNaTela({ estado: "erro", motivo: (e && e.message) || "não consegui buscar o arquivo" });
      }
    })();
    return () => { vivo = false; if (criada) URL.revokeObjectURL(criada); };
  }, [arquivoPdf && arquivoPdf.url]);

  // Baixa o PDF guardado — o mesmo arquivo que o cliente recebeu. O storage
  // entrega o PDF sem o cabeçalho de PDF (é a mesma limitação da conta que
  // afeta as propostas de loja), então o arquivo é reembalado aqui antes de
  // salvar, senão o navegador baixa um arquivo sem extensão.
  async function baixarArquivoSalvo() {
    setBaixando(true);
    try {
      const r = await buscarPapel(arquivoPdf.url, arquivoPdf.nome);
      if (!r.ok) throw new Error(`O storage respondeu ${r.status}.`);
      const bruto = await r.blob();
      const url = URL.createObjectURL(new Blob([bruto], { type: "application/pdf" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = arquivoPdf.nome || `proposta-${(proposta.clienteNome || "projeto").replace(/\s+/g, "-").toLowerCase()}-${proposta.versao || "v1"}.pdf`;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return true;
    } catch (e) {
      console.warn("[proposta] não deu para baixar o arquivo guardado:", e);
      return false;
    } finally {
      setBaixando(false);
    }
  }

  // Gera PDF a partir das imagens salvas — garante fidelidade visual 100% ao que foi enviado
  async function baixarPdf() {
    // O arquivo guardado vem primeiro: é o original, com texto selecionável.
    // Só se ele não existir (ou o storage falhar) é que o PDF é remontado
    // das imagens, que é o caminho das propostas antigas.
    if (arquivoPdf && await baixarArquivoSalvo()) return;
    if (!temImagens) { dialogo.alertar({ titulo: "Sem o arquivo da proposta", mensagem: arquivoPdf ? "Não consegui buscar o PDF guardado agora. Tente de novo em instantes." : "Esta proposta foi salva antes de o VICKE guardar o PDF, e não tem as páginas em imagem.", tipo: "aviso" }); return; }
    if (!window.jspdf) { dialogo.alertar({ titulo: "Aguarde alguns segundos", mensagem: "A biblioteca de PDF ainda está carregando. Tente novamente em 2 segundos.", tipo: "aviso" }); return; }
    try {
      setBaixando(true);
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF({ unit:"mm", format:"a4", orientation:"portrait" });
      const pageW = doc.internal.pageSize.getWidth();
      const pageH = doc.internal.pageSize.getHeight();

      for (let i = 0; i < imagens.length; i++) {
        const src = imagens[i];
        // Descobre dimensões da imagem pra calcular aspect ratio correto
        const dims = await new Promise((resolve) => {
          const img = new Image();
          img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
          img.onerror = () => resolve({ w: pageW, h: pageH });
          img.src = src;
        });
        // Encaixa na página A4 mantendo proporção
        const ratio = Math.min(pageW / dims.w, pageH / dims.h);
        const w = dims.w * ratio;
        const h = dims.h * ratio;
        const x = (pageW - w) / 2;
        const y = (pageH - h) / 2;
        if (i > 0) doc.addPage();
        doc.addImage(src, "JPEG", x, y, w, h, undefined, "FAST");
      }

      const nome = (proposta.clienteNome || "proposta").replace(/\s+/g, "-").toLowerCase();
      const versao = proposta.versao || "v1";
      doc.save(`proposta-${nome}-${versao}.pdf`);
    } catch(e) {
      console.error(e);
      dialogo.alertar({ titulo: "Erro ao gerar PDF", mensagem: e.message, tipo: "erro" });
    } finally {
      setBaixando(false);
    }
  }

  return (
    <div
      style={{
        position:"fixed", inset:0, background:"rgba(17,24,39,0.85)",
        zIndex:300, display:"flex", flexDirection:"column",
        backdropFilter:"blur(4px)",
      }}
    >
      {/* Header fixo */}
      <div style={{
        background:"rgba(255,255,255,0.05)", borderBottom:"1px solid rgba(255,255,255,0.1)",
        padding:"12px 20px", display:"flex", alignItems:"center", justifyContent:"space-between",
        color:"#fff", flexShrink:0,
      }}>
        <div style={{ display:"flex", alignItems:"center", gap:14 }}>
          <div style={{ fontSize:14, fontWeight:600 }}>📄 Proposta {rotuloAtual}</div>
          {/* Cada versão continua guardada como foi enviada. A v2 não apaga
              a v1: quando há mais de uma, elas ficam aqui, lado a lado, e
              trocar é um clique. */}
          {Array.isArray(versoes) && versoes.length > 1 && (
            <div style={{ display:"flex", alignItems:"center", gap:6 }}>
              {versoes.map((v, i) => {
                const atual = i === iAtual;
                return (
                  <button key={i} type="button" onClick={() => aoTrocarVersao && aoTrocarVersao(i)}
                    title={v.enviadaEm ? `enviada em ${new Date(v.enviadaEm).toLocaleString("pt-BR", { dateStyle:"short", timeStyle:"short" })}` : ""}
                    style={{ background: atual ? "#fff" : "rgba(255,255,255,0.12)",
                      color: atual ? "#111827" : "#fff",
                      border: "1px solid rgba(255,255,255,0.25)", borderRadius: 6,
                      padding: "3px 9px", fontSize: 12, fontWeight: atual ? 700 : 500,
                      cursor: atual ? "default" : "pointer", fontFamily: "inherit" }}>
                    {rotuloDaVersao(listaVersoes, i)}
                  </button>
                );
              })}
            </div>
          )}
          {dataFmt && <div style={{ fontSize:12, color:"rgba(255,255,255,0.6)" }}>enviada em {dataFmt}</div>}
          {proposta.clienteNome && (
            <div style={{ fontSize:12, color:"rgba(255,255,255,0.6)" }}>· {proposta.clienteNome}</div>
          )}
        </div>
        <div style={{ display:"flex", alignItems:"center", gap:8 }}>
          {/* Só com mais de uma versão: apagar a única deixaria o projeto sem
              registro nenhum do que foi enviado — para isso existe excluir o
              projeto inteiro. */}
          {aoExcluirVersao && Array.isArray(versoes) && versoes.length > 1 && (
            <button
              onClick={async () => {
                const ok = await dialogo.confirmar({
                  titulo: `Excluir a proposta ${rotuloAtual}?`,
                  mensagem: "Some o registro do que foi enviado nessa versão, junto com o PDF. Esta ação não pode ser desfeita.",
                  confirmar: "Excluir versão", destrutivo: true,
                });
                if (ok) aoExcluirVersao();
              }}
              style={{ background:"rgba(220,38,38,0.18)", border:"1px solid rgba(248,113,113,0.5)",
                color:"#fecaca", borderRadius:6, padding:"6px 12px", cursor:"pointer", fontSize:13, fontFamily:"inherit" }}>
              Excluir esta versão
            </button>
          )}
          {onEditar && (
            <button
              onClick={() => setConfirmEditar(true)}
              style={{
                background:"rgba(255,255,255,0.12)",
                border:"1px solid rgba(255,255,255,0.2)",
                color:"#fff", borderRadius:6, padding:"6px 12px",
                cursor:"pointer", fontSize:13, fontFamily:"inherit",
              }}
              onMouseEnter={e => { e.currentTarget.style.background = "rgba(255,255,255,0.2)"; }}
              onMouseLeave={e => { e.currentTarget.style.background = "rgba(255,255,255,0.12)"; }}
            >
              ✎ Editar
            </button>
          )}
          {(temImagens || arquivoPdf) && (
            <button
              onClick={baixarPdf}
              disabled={baixando}
              title={arquivoPdf ? "Baixa o PDF original, como foi enviado" : "Remonta o PDF a partir das páginas salvas"}
              style={{
                background: baixando ? "rgba(255,255,255,0.05)" : "rgba(255,255,255,0.12)",
                border:"1px solid rgba(255,255,255,0.2)",
                color:"#fff", borderRadius:6, padding:"6px 12px",
                cursor: baixando ? "not-allowed" : "pointer", fontSize:13, fontFamily:"inherit",
                opacity: baixando ? 0.6 : 1,
              }}
              onMouseEnter={e => { if (!baixando) e.currentTarget.style.background = "rgba(255,255,255,0.2)"; }}
              onMouseLeave={e => { if (!baixando) e.currentTarget.style.background = "rgba(255,255,255,0.12)"; }}
            >
              {baixando ? "Gerando…" : "⬇ Baixar PDF"}
            </button>
          )}
          <button
            onClick={onFechar}
            style={{
              background:"transparent", border:"1px solid rgba(255,255,255,0.2)",
              color:"#fff", borderRadius:6, padding:"6px 12px",
              cursor:"pointer", fontSize:13, fontFamily:"inherit",
            }}
            onMouseEnter={e => { e.currentTarget.style.background = "rgba(255,255,255,0.1)"; }}
            onMouseLeave={e => { e.currentTarget.style.background = "transparent"; }}
          >
            ✕ Fechar
          </button>
        </div>
      </div>

      {/* Área de scroll com páginas */}
      <div style={{
        flex:1, overflowY:"auto", padding:"24px 20px",
        display:"flex", flexDirection:"column", alignItems:"center", gap:16,
      }}>
        {arquivoPdf ? (
          pdfNaTela && pdfNaTela.estado === "pronto" ? (
            <iframe title={`Proposta ${proposta.versao || ""}`} src={pdfNaTela.url}
              style={{ width: "min(900px, 100%)", flex: 1, minHeight: 420, border: "none", borderRadius: 4,
                background: "#fff", boxShadow: "0 8px 32px rgba(0,0,0,0.4)" }} />
          ) : (
            <div style={{ background:"#fff", borderRadius: 14, padding:"32px 28px", maxWidth: 480, textAlign:"center" }}>
              {pdfNaTela && pdfNaTela.estado === "erro" ? (
                <>
                  <div style={{ fontSize: 14, fontWeight: 700, color: "#991b1b", marginBottom: 8 }}>Não consegui abrir o PDF agora</div>
                  <div style={{ fontSize: 12.5, color: "#6b7280", lineHeight: 1.55 }}>
                    {pdfNaTela.motivo}. O arquivo continua guardado — tente de novo em instantes, ou use o "⬇ Baixar PDF" aqui em cima.
                  </div>
                </>
              ) : (
                <div style={{ fontSize: 13, color: "#6b7280" }}>Abrindo a proposta…</div>
              )}
            </div>
          )
        ) : temImagens ? (
          imagens.map((src, i) => (
            <img
              key={i}
              src={src}
              alt={`Página ${i+1}`}
              style={{
                maxWidth:"min(900px, 100%)", width:"100%",
                boxShadow:"0 8px 32px rgba(0,0,0,0.4)",
                borderRadius:4, background:"#fff",
                display:"block",
              }}
            />
          ))
        ) : (
          <div style={{
            background:"#fff", borderRadius: 14, padding:"40px 32px",
            maxWidth:520, textAlign:"center",
            border: proposta.expirouEm ? "1px solid #fecaca" : "none",
          }}>
            {proposta.expirouEm ? (
              <>
                <div style={{ fontSize:32, marginBottom:12 }}>⚠️</div>
                <div style={{ fontSize:16, fontWeight:700, color:"#991b1b", marginBottom:8 }}>
                  Proposta expirada
                </div>
                <div style={{ fontSize:13, color:"#6b7280", lineHeight:1.55, marginBottom:20 }}>
                  As imagens desta proposta foram removidas automaticamente após 30 dias sem fechamento pra liberar espaço. Os dados numéricos e textos foram preservados no histórico.
                </div>
                {arquivoPdf && (
                  <div style={{ fontSize:13, color:"#166534", lineHeight:1.55, marginBottom:20 }}>
                    O PDF que foi enviado ao cliente continua guardado — baixe por "⬇ Baixar PDF", aqui em cima.
                  </div>
                )}
                <div style={{
                  background:"#f9fafb", border:"1px solid #f3f4f6", borderRadius: 12,
                  padding:"14px 18px", textAlign:"left", fontSize:12.5, color:"#374151",
                }}>
                  <div style={{ display:"flex", justifyContent:"space-between", padding:"3px 0" }}>
                    <span style={{ color:"#6b7280" }}>Cliente</span>
                    <strong>{proposta.clienteNome || "—"}</strong>
                  </div>
                  <div style={{ display:"flex", justifyContent:"space-between", padding:"3px 0" }}>
                    <span style={{ color:"#6b7280" }}>Versão</span>
                    <strong>{proposta.versao || "—"}</strong>
                  </div>
                  {proposta.enviadaEm && (
                    <div style={{ display:"flex", justifyContent:"space-between", padding:"3px 0" }}>
                      <span style={{ color:"#6b7280" }}>Enviada em</span>
                      <strong>{new Date(proposta.enviadaEm).toLocaleString("pt-BR", { dateStyle:"short", timeStyle:"short" })}</strong>
                    </div>
                  )}
                  <div style={{ display:"flex", justifyContent:"space-between", padding:"3px 0" }}>
                    <span style={{ color:"#6b7280" }}>Expirou em</span>
                    <strong style={{ color:"#b91c1c" }}>{new Date(proposta.expirouEm).toLocaleDateString("pt-BR")}</strong>
                  </div>
                  {(proposta.arqEdit != null || proposta.engEdit != null) && (
                    <div style={{ display:"flex", justifyContent:"space-between", padding:"3px 0", borderTop:"1px solid #f3f4f6", marginTop:6, paddingTop:8 }}>
                      <span style={{ color:"#6b7280" }}>Valor total</span>
                      <strong>R$ {(((proposta.arqEdit || 0) + (proposta.engEdit || 0))).toLocaleString("pt-BR", { minimumFractionDigits:2, maximumFractionDigits:2 })}</strong>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                <div style={{ fontSize:15, fontWeight:600, color:"#262421", marginBottom:8 }}>
                  Snapshot de imagens não disponível
                </div>
                <div style={{ fontSize:13, color:"#6b7280", lineHeight:1.5 }}>
                  Esta proposta foi salva antes da funcionalidade de snapshot visual. Os dados estão preservados — você pode reimprimir o PDF a partir da edição do orçamento.
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Modal de confirmação ao clicar Editar */}
      {confirmEditar && (
        <div
          style={{
            position:"fixed", inset:0, background:"rgba(0,0,0,0.5)",
            zIndex:400, display:"flex", alignItems:"center", justifyContent:"center",
            padding:20,
          }}>
          <div onClick={e => e.stopPropagation()}
            style={{
              background:"#fff", borderRadius: 16,
              padding:"26px 28px 20px", maxWidth:440, width:"100%",
              boxShadow:"0 8px 32px rgba(0,0,0,0.3)",
            }}>
            <div style={{ fontSize:16, fontWeight:700, color:"#262421", marginBottom:8 }}>
              Editar e criar uma nova versão?
            </div>
            <div style={{ fontSize:13, color:"#6b7280", marginBottom:14, lineHeight:1.5 }}>
              A proposta <strong>{proposta.versao || "v1"}</strong> atual será preservada no histórico. Ao enviar as alterações, uma <strong>nova versão</strong> da proposta será criada.
            </div>
            <div style={{
              display:"flex", alignItems:"flex-start", gap:8,
              background:"#eff6ff", border:"1px solid #bfdbfe",
              borderRadius: 12, padding:"9px 12px", marginBottom:18,
              fontSize:12, color:"#1e3a8a", lineHeight:1.45,
            }}>
              <span style={{ fontSize:14, lineHeight:1 }}>ℹ</span>
              <span>
                O orçamento e o histórico anterior permanecem intactos. Se desistir de editar, nada muda.
              </span>
            </div>
            <div style={{ display:"flex", gap:8, justifyContent:"flex-end", flexWrap:"wrap" }}>
              <button
                onClick={() => setConfirmEditar(false)}
                style={{
                  background:"#fff", color:"#374151",
                  border:"1px solid #d1d5db", borderRadius: 12,
                  padding:"9px 18px", fontSize:13, fontWeight:500,
                  cursor:"pointer", fontFamily:"inherit",
                }}>
                Cancelar
              </button>
              <button
                onClick={() => {
                  setConfirmEditar(false);
                  onEditar && onEditar();
                }}
                style={{
                  background:"#262421", color:"#fff",
                  border:"none", borderRadius: 12,
                  padding:"9px 20px", fontSize:13, fontWeight:600,
                  cursor:"pointer", fontFamily:"inherit",
                }}>
                Continuar editando
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


// ═══════════════════════════════════════════════════════════════
// ETAPA FORMA DE PAGAMENTO (Deploy 2 da refatoração de pagamento)
// ═══════════════════════════════════════════════════════════════
// Tela intermediária entre os cômodos e a PropostaPreview. O usuário
// escolhe quais formas de pagamento oferecer ao cliente (Tela 1) e
// configura os parâmetros de cada uma (Tela 2).
//
// Padrão visual: alinhado com o onboarding (PerguntaBlock-like, fade-in,
// container 720px, paleta neutra preto/branco).
//
// Estado interno: a tela mantém apenas o controle de navegação (sub-tela 1
// vs 2). Os valores configurados (descArq, parcArq, etc.) ficam no
// FormOrcamentoProjetoTeste pai e são manipulados via callbacks `onChange*`
// — assim, ao voltar/avançar entre as telas, nada se perde, e os mesmos
// valores são consumidos pela PropostaPreview no Deploy 3.
//
// Constantes locais usadas nos cálculos do resumo lateral. Os valores
// reais vêm via props (valorArq, valorEng, valorPac).
const FORMAS_PAGAMENTO = [
  { id: 'antecipado', tipo: 'antecipado', label: 'Pagamento antecipado com desconto' },
  { id: 'parcelas',   tipo: 'exclusiva',  label: 'Entrada + parcelas a cada 30 dias' },
  { id: 'final',      tipo: 'exclusiva',  label: 'Entrada + pagamento final na entrega' },
  { id: 'etapa',      tipo: 'exclusiva',  label: 'Pagamento por etapa' },
];

// Helpers de formatação BR — usados só nesse componente
const fmtBRL_FP = v => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
// Patch: 2 casas decimais sempre (consistência entre todos valores que vão pro PDF)
const fmtBRLcurto_FP = v => 'R$ ' + Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const clamp_FP = (v, min, max) => Math.max(min, Math.min(max, parseFloat(v) || 0));

// Helper componente: input numérico com setas de incremento/decremento.
// Resolve dois problemas:
//   1. Permite ajuste com clique sem precisar digitar (botões − / +)
//   2. Aceita string vazia enquanto o usuário digita (não força 0/1).
//      Commita o valor só no blur ou Enter — se ficar vazio, restaura
//      o valor anterior.
function NumStepper({ valor, onChange, min = 0, max = 100, step = 1, width = 56, suffix = '%' }) {
  const [textoLocal, setTextoLocal] = useState(String(valor));

  // Sincroniza state local quando o pai muda o valor (ex: cascata circular)
  useEffect(() => { setTextoLocal(String(valor)); }, [valor]);

  function commit(novoValor) {
    const limpo = Math.max(min, Math.min(max, novoValor));
    onChange(limpo);
    setTextoLocal(String(limpo));
  }

  function handleBlur() {
    if (textoLocal === '' || textoLocal === '-') {
      // Vazio → restaura valor anterior (não força 0)
      setTextoLocal(String(valor));
      return;
    }
    const n = parseFloat(textoLocal);
    if (isNaN(n)) {
      setTextoLocal(String(valor));
      return;
    }
    commit(n);
  }

  function handleKey(e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.target.blur();
    } else if (e.key === 'Escape') {
      setTextoLocal(String(valor));
      e.target.blur();
    }
  }

  return (
    <span style={{ display: 'inline-flex', alignItems: 'stretch', border: '1px solid #d1d5db', borderRadius: 5, overflow: 'hidden' }}>
      <button type="button"
        onClick={e => { e.stopPropagation(); commit(valor - step); }}
        style={{ width: 22, background: '#fff', border: 'none', borderRight: '2px solid #d1d5db', cursor: 'pointer', color: '#6b7280', fontSize: 13, fontFamily: 'inherit', padding: 0, lineHeight: 1 }}
        aria-label="Diminuir"
      >−</button>
      <input type="text" inputMode="decimal"
        value={textoLocal}
        onChange={e => setTextoLocal(e.target.value.replace(/[^\d,.-]/g, '').replace(',', '.'))}
        onBlur={handleBlur}
        onKeyDown={handleKey}
        onClick={e => e.stopPropagation()}
        style={{ width, padding: '4px 6px', fontSize: 13, fontWeight: 500, border: 'none', outline: 'none', fontFamily: 'inherit', textAlign: 'center', background: 'transparent' }}
      />
      <button type="button"
        onClick={e => { e.stopPropagation(); commit(valor + step); }}
        style={{ width: 22, background: '#fff', border: 'none', borderLeft: '2px solid #d1d5db', cursor: 'pointer', color: '#6b7280', fontSize: 13, fontFamily: 'inherit', padding: 0, lineHeight: 1 }}
        aria-label="Aumentar"
      >+</button>
    </span>
  );
}

// ═══════════════════════════════════════════════════════════════
// BlocoFormaPagamentoView — visualização da forma de pagamento
// ═══════════════════════════════════════════════════════════════
// Componente compartilhado entre os 2 templates do Preview (Editorial e
// Direto). Recebe formaPagamento (objeto canônico vindo do Form pai) +
// valores + accent color, e renderiza dinamicamente os 4 cenários:
//   1. Tabela Arq×Pacote — quando há antecipado/parcelas/final marcados
//   2. Seção Por etapa — tabela de etapas + 2 cards de modalidade
//   3. Combinado — tabela Arq×Pacote (só com formas não-etapa) + seção Por etapa
//   4. Só Por etapa — apenas a seção Por etapa
//
// Badge "Recomendado" aparece em:
//   - Célula Pacote × Antecipado (se ambos marcados)
//   - Modalidade 2 do Por etapa (sempre)
//
// Props:
//   formaPagamento: { formas, contratacoes, antecipado, parcelas, final, etapa }
//   valorArq, valorEng: valores líquidos (sem imposto) do orçamento
//   accent: cor accent do template ('#111' Editorial, '#fbbf24' Direto)
//   incluiEng: se Engenharia faz parte do escopo (passado pra cálculo)
//   pixTexto: texto do PIX (string ou null) — exibido embaixo da tabela
function BlocoFormaPagamentoView({ formaPagamento, valorArq, valorEng, incluiArq = true, incluiEng, valorMarc = 0, incluiMarc = false, diversos = [], accent, pixTexto }) {
  if (!formaPagamento) return null;
  // Serviços diversos: [{ id, nome, valor }] com o valor já como o cliente vê
  const listaDiv = typeof txtDiversosParaValores === "function" ? txtDiversosParaValores(diversos) : (diversos || []).filter(d => d && String(d.nome || "").trim());
  const valorDiv = listaDiv.reduce((s, d) => s + (Number(d.valor) || 0), 0);
  const fp = formaPagamento;
  const formas        = fp.formas        || [];
  const contratacoes  = fp.contratacoes  || ['arq','pac'];
  const antecipado    = fp.antecipado    || { descArq: 5, descPac: 10 };
  const parcelas      = fp.parcelas      || { parcArq: 3, parcPac: 4 };
  const final         = fp.final         || { entArq: 50, entPac: 40 };
  const etapaCfg      = fp.etapa         || {};

  // Determina o que entra nas seções
  const ordemFormas = ['antecipado', 'parcelas', 'final'];
  const temPorEtapa = formas.includes('etapa');
  // Patch 2: tabela Arq×Pacote é escondida quando "Por etapa" está marcado.
  // Os blocos novos ("etapa a etapa" + "etapas completas") já cobrem a oferta
  // de Antecipado nesse cenário, evitando duplicidade.
  const formasParaTabela = temPorEtapa ? [] : ordemFormas.filter(f => formas.includes(f));

  // Recomendação: Antecipado na coluna mais "alta" disponível.
  //   - Se há Pacote → recomenda Pacote × Antecipado (oferece desconto + escopo completo)
  //   - Se só há Apenas Arq → recomenda Apenas Arq × Antecipado (única opção com desconto)
  //   - Sem Antecipado → sem recomendação
  // Patch (Toggle Arq/Eng): aplica filtro baseado em incluiArq/incluiEng.
  //   - showArq aparece só quando incluiArq=true E user marcou 'arq'
  //   - showPacote aparece só quando incluiArq=true E incluiEng=true (Pacote = Arq+Eng)
  //     E user marcou 'pac'. Sem um dos dois, "Pacote" vira redundante.
  //   - Caso especial: incluiArq=true e incluiEng=false → mostra só "Apenas Arquitetura"
  //                    incluiArq=false e incluiEng=true → mostra só "Apenas Engenharia"
  // Marcenaria (linha própria, 60% da arq): conta como mais uma parte do
  // pacote; sozinha, a coluna vira "Apenas Marcenaria".
  const qtdPartes  = [incluiArq, incluiEng, incluiMarc].filter(Boolean).length + listaDiv.length;
  const showPacote = contratacoes.includes('pac') && qtdPartes >= 2;
  const showArq    = contratacoes.includes('arq') && qtdPartes >= 1;
  const temAntecipado = formas.includes('antecipado');
  const recPacoteSemAnt = !temAntecipado && showPacote
                       && (formas.includes('parcelas') || formas.includes('final'));

  // Patch (Toggle Arq/Eng): título da coluna "showArq" muda conforme o que
  // está incluído. Se só Eng, vira "Apenas Engenharia". Caso contrário,
  // "Apenas Arquitetura".
  const labelApenas = incluiArq ? 'Apenas Arquitetura'
                    : incluiEng ? 'Apenas Engenharia'
                    : incluiMarc ? 'Apenas Marcenaria'
                    : listaDiv.length ? 'Apenas ' + listaDiv[0].nome
                    : 'Apenas Arquitetura';

  // Coluna que recebe o badge "Recomendado": Pacote tem prioridade,
  // mas se Pacote não foi marcado, vai pra Apenas Arq.
  const colunaRecomendada = temAntecipado
    ? (showPacote ? 'pac' : (showArq ? 'arq' : null))
    : null;

  const valorPac = (incluiArq ? valorArq : 0) + (incluiEng ? valorEng : 0) + (incluiMarc ? valorMarc : 0) + valorDiv;

  // Patch (Toggle Arq/Eng): quando arq está OFF e eng está ON, a coluna
  // "arq" representa "Apenas Engenharia" e seu valor deve ser valorEng.
  const valorApenas = incluiArq ? valorArq : (incluiEng ? valorEng : (incluiMarc ? valorMarc : (listaDiv.length ? (Number(listaDiv[0].valor) || 0) : 0)));

  // Helpers de formatação BR
  const fmtBRL = v => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  // Patch: 2 casas decimais sempre (consistência entre todos valores que vão pro PDF)
  const fmtBRLcurto = v => 'R$ ' + Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  // Acento do "verde recomendado" — independente do accent do template
  // (verde é universal pra "preferência/destaque positivo").
  const VERDE = '#047857';
  const VERDE_BG = '#ecfdf5';
  const VERDE_LIGHT = '#15803d';

  // Cor do título da seção (usa o accent se for amarelo do Direto;
  // senão preto sóbrio do Editorial).
  const tituloCor = accent === '#fbbf24' ? '#92400e' : '#111';
  const tituloBg = accent === '#fbbf24' ? '#fef3c7' : 'transparent';

  // ── Renderiza uma célula da tabela Arq×Pacote ─────────────────
  // Forma "recomendada" pro caso sem antecipado: pega a primeira que estiver
  // visível na tabela (parcelas tem precedência sobre final por causa da
  // ORDER de formasParaTabela). Só uma célula recebe o destaque verde.
  const formaRecPacoteSemAnt = recPacoteSemAnt ? formasParaTabela[0] : null;
  function renderCelula(tipoCard, formaId) {
    const isRec = (formaId === 'antecipado' && tipoCard === colunaRecomendada)
               || (recPacoteSemAnt && tipoCard === 'pac' && formaId === formaRecPacoteSemAnt);
    // Patch (Toggle Arq/Eng): coluna 'arq' usa valorApenas (que adapta
    // pra valorEng quando só Eng está ativo).
    const valorBase = tipoCard === 'arq' ? valorApenas : valorPac;
    const conteudo = (() => {
      if (formaId === 'antecipado') {
        const desc = tipoCard === 'arq' ? antecipado.descArq : antecipado.descPac;
        const v = valorBase * (1 - desc / 100);
        const eco = valorBase - v;
        return (<>
          <div style={{ fontSize: 18, fontWeight: 500, color: '#111', marginBottom: 2 }}>
            {fmtBRL(Math.round(v * 100) / 100)}
          </div>
          <div style={{ fontSize: 11.5, color: isRec ? VERDE_LIGHT : '#9ca3af', fontWeight: isRec ? 500 : 400 }}>
            {desc}% de desconto{desc > 0 ? ' · economia ' + fmtBRLcurto(eco) : ''}
          </div>
        </>);
      }
      if (formaId === 'parcelas') {
        const n = tipoCard === 'arq' ? parcelas.parcArq : parcelas.parcPac;
        const v = valorBase / n;
        return (<>
          <div style={{ fontSize: 16, fontWeight: 500, color: '#111', marginBottom: 2 }}>
            {n}× {fmtBRL(Math.round(v * 100) / 100)}
          </div>
          <div style={{ fontSize: 11.5, color: '#9ca3af' }}>
            Entrada + {n - 1} mensais
          </div>
        </>);
      }
      if (formaId === 'final') {
        const ent = tipoCard === 'arq' ? final.entArq : final.entPac;
        const vEnt = valorBase * (ent / 100);
        const vFin = valorBase - vEnt;
        return (<>
          <div style={{ fontSize: 14, color: '#111' }}>
            <span style={{ fontWeight: 500 }}>{fmtBRL(Math.round(vEnt * 100) / 100)}</span>{' '}
            <span style={{ color: '#9ca3af' }}>({ent}%)</span>
          </div>
          <div style={{ fontSize: 14, color: '#111', marginTop: 2 }}>
            <span style={{ fontWeight: 500 }}>{fmtBRL(Math.round(vFin * 100) / 100)}</span>{' '}
            <span style={{ color: '#9ca3af' }}>({100 - ent}% final)</span>
          </div>
        </>);
      }
      return null;
    })();

    return (
      <div style={isRec ? {
        padding: '18px 16px', border: `1.5px solid ${VERDE}`, borderRadius: 12,
        margin: '4px 0', position: 'relative',
      } : {
        padding: '18px 16px',
      }}>
        {isRec && (
          <div style={{
            position: 'absolute', top: -8, left: 12,
            fontSize: 9, color: '#fff', background: VERDE,
            padding: '3px 8px', borderRadius: 999,
            letterSpacing: '0.05em', fontWeight: 600,
          }}>RECOMENDADO</div>
        )}
        <div style={{ marginTop: isRec ? 4 : 0 }}>{conteudo}</div>
      </div>
    );
  }

  function getLabelLinha(formaId) {
    if (formaId === 'antecipado') return 'Antecipado';
    if (formaId === 'parcelas') return 'Parcelado';
    if (formaId === 'final') return (<>Entrada<br/><span style={{ color: '#9ca3af', fontSize: 11.5 }}>+ pagto final</span></>);
    return '';
  }

  // ── Renderiza tabela Arq×Pacote ───────────────────────────────
  // Patch: renderiza DUAS versões — desktop (grid 3 colunas) e mobile
  // (agrupada por contratação). CSS .vk-bfp-desktop-only e .vk-bfp-mobile-only
  // controlam qual aparece via media query.
  function renderTabelaArqPac() {
    if (formasParaTabela.length === 0) return null;
    const numCols = (showArq ? 1 : 0) + (showPacote ? 1 : 0);
    if (numCols === 0) return null;

    const colsTemplate = showArq && showPacote
      ? '130px 1fr 1fr'
      : '130px 1fr';

    // Helper: renderiza um grupo (Apenas Arq OU Pacote) — usado na versão mobile
    const renderGrupoMobile = (tipoCard, titulo, isRec = false) => (
      <div style={isRec ? {
        marginBottom: 18, padding: '14px 16px',
        border: `1.5px solid ${VERDE}`, borderRadius: 12,
        position: 'relative',
      } : {
        marginBottom: 18, paddingBottom: 14,
        borderBottom: '0.5px solid #e5e7eb',
      }}>
        {isRec && (
          <div style={{
            position: 'absolute', top: -8, left: 10,
            fontSize: 9, color: '#fff', background: VERDE,
            padding: '3px 8px', borderRadius: 999,
            letterSpacing: '0.05em', fontWeight: 600,
          }}>RECOMENDADO</div>
        )}
        <div style={{
          fontSize: 11, color: '#6b7280', textTransform: 'uppercase',
          letterSpacing: '0.05em', fontWeight: 500, marginBottom: 8,
        }}>{titulo}</div>
        {formasParaTabela.map((formaId, idx) => (
          <div key={tipoCard + '-' + formaId} style={{
            display: 'flex', alignItems: 'flex-start', gap: 12,
            padding: '8px 0',
            borderTop: idx > 0 ? '0.5px solid #f3f4f6' : 'none',
          }}>
            <div style={{
              minWidth: 90, fontSize: 12.5, color: '#6b7280',
              lineHeight: 1.3, paddingTop: 2,
            }}>{getLabelLinha(formaId)}</div>
            <div style={{ flex: 1 }}>{renderCelula(tipoCard, formaId)}</div>
          </div>
        ))}
      </div>
    );

    return (
      <>
        {/* DESKTOP — grid 3 colunas (mesmo padrão pra todos os cenários):
            headers de coluna no topo com linha cinza embaixo, células por
            linha abaixo. A célula recomendada ganha borda verde + pill
            (cell-level), via `isRec` no renderCelula. Aplica-se tanto pro
            cenário com antecipado quanto pro cenário recPacoteSemAnt. */}
        <div className="vk-bfp-tabela vk-bfp-desktop-only" style={{ display: 'grid', gridTemplateColumns: colsTemplate, gap: 0, marginBottom: temPorEtapa ? 28 : 0 }}>
          <div></div>
          {showArq && (
            <div className="vk-bfp-header" style={{
              fontSize: 11, color: '#6b7280', textTransform: 'uppercase',
              letterSpacing: '0.05em', padding: '0 16px 12px',
              borderBottom: '0.5px solid #e5e7eb', fontWeight: 500,
            }}>{labelApenas}</div>
          )}
          {showPacote && (
            <div className="vk-bfp-header" style={{
              fontSize: 11, color: '#6b7280', textTransform: 'uppercase',
              letterSpacing: '0.05em', padding: '0 16px 12px',
              borderBottom: '0.5px solid #e5e7eb', fontWeight: 500,
            }}>Pacote completo</div>
          )}

          {formasParaTabela.flatMap((formaId, idx) => {
            const isLast = idx === formasParaTabela.length - 1;
            const cells = [
              <div key={formaId + '-label'} className="vk-bfp-row-label" style={{
                padding: '18px 0',
                borderBottom: isLast ? 'none' : '0.5px solid #f3f4f6',
                fontSize: 13, color: '#6b7280',
                lineHeight: 1.3,
              }}>{getLabelLinha(formaId)}</div>
            ];
            if (showArq) {
              cells.push(
                <div key={formaId + '-arq'} style={{ borderBottom: isLast ? 'none' : '0.5px solid #f3f4f6' }}>
                  {renderCelula('arq', formaId)}
                </div>
              );
            }
            if (showPacote) {
              cells.push(
                <div key={formaId + '-pac'} style={{ borderBottom: isLast ? 'none' : '0.5px solid #f3f4f6' }}>
                  {renderCelula('pac', formaId)}
                </div>
              );
            }
            return cells;
          })}
        </div>

        {/* MOBILE — agrupada por contratação. Mostra um grupo embaixo do outro:
            "APENAS ARQUITETURA" com Antecipado/Parcelas/Final dentro,
            "PACOTE COMPLETO" com Antecipado/Parcelas/Final dentro. */}
        <div className="vk-bfp-mobile-only" style={{ marginBottom: temPorEtapa ? 28 : 0 }}>
          {showArq && renderGrupoMobile('arq', labelApenas)}
          {showPacote && renderGrupoMobile('pac', 'Pacote completo', recPacoteSemAnt)}
        </div>
      </>
    );
  }

  // ── Renderiza seção Por etapa ─────────────────────────────────
  // Patch 1: Lógica nova baseada em quantidade de etapas selecionadas.
  //   - 1 etapa marcada → só "Contratação etapa a etapa"
  //   - 2+ etapas marcadas → "Etapa a etapa" + "Etapas completas"
  // Cruzando com Antecipado:
  //   - Antecipado marcado: cards mostram "À vista N% ou em Mx"
  //   - Antecipado desmarcado: cards mostram só "Em Mx sem desconto"
  function renderSecaoPorEtapa() {
    if (!temPorEtapa) return null;
    // Marcenaria entra como linha fixa no fim da tabela (não é etapa da arq).
    const etapas = [...(etapaCfg.etapas || []).filter(e => !e.marc),
      ...(incluiMarc ? [{ id: 'marc', nome: 'Projeto de Marcenaria', pct: 0, marc: true }] : []),
      ...listaDiv.flatMap(d => {
        const partes = typeof txtEtapasDoDiverso === "function" ? txtEtapasDoDiverso(d) : [];
        if (!partes.length) return [{ id: 'div:' + d.id, nome: d.nome, pct: 0, marc: true, div: true, valorFixo: Number(d.valor) || 0 }];
        const so = !incluiArq && !incluiEng && !incluiMarc && listaDiv.length === 1;
        return partes.map((p, i) => ({ id: 'div:' + d.id + ':' + i, nome: so ? p.nome : `${d.nome} — ${p.nome}`, pct: 0, pctDiv: p.pct, marc: true, div: true, valorFixo: p.valor }));
      })];
    const isoladasArr = etapaCfg.isoladas || [];
    const isoladasSet = new Set(isoladasArr);
    // Patch 1: novos parâmetros (defaults 5/2 etapa a etapa, 10/4 etapas completas)
    const modEtapa = etapaCfg.modalidadeEtapa || { desconto: 5, parcelas: 2 };
    const modCompleto = etapaCfg.modalidade2 || { desconto: 10, parcelas: 4 };

    // Quantas etapas vão aparecer pro cliente (lógica preservada do código antigo)?
    // Se isoladasSet vazio = todas; senão = só as isoladas.
    // Patch (Toggle Arq/Eng): filtra também por incluiArq/incluiEng.
    //   - incluiArq=false: ignora etapas !eng (todas as de arquitetura somem)
    //   - incluiEng=false: ignora etapa eng
    const temIso = isoladasSet.size > 0;
    let valorTotal = 0;
    let pctTotal = 0;
    let qtdEtapasMostradas = 0;
    etapas.forEach(e => {
      if (e.marc) { valorTotal += (e.div ? e.valorFixo : valorMarc); qtdEtapasMostradas++; return; }
      if (e.eng) {
        if (!incluiEng) return; // eng OFF → ignora etapa de eng
        if (!temIso || isoladasSet.has(5)) {
          valorTotal += valorEng;
          qtdEtapasMostradas++;
        }
      } else {
        if (!incluiArq) return; // arq OFF → ignora etapas de arq
        if (!temIso || isoladasSet.has(e.id)) {
          pctTotal += e.pct;
          valorTotal += valorArq * (e.pct / 100);
          qtdEtapasMostradas++;
        }
      }
    });
    if (!temIso) valorTotal = (incluiArq ? valorArq : 0) + (incluiEng ? valorEng : 0) + (incluiMarc ? valorMarc : 0) + valorDiv;

    // Decide quais cards aparecer
    // serviço dividido em etapas de pagamento: paga-se nelas, sem modalidades
    const soEtapasServico = orcSoEtapasDoServico(incluiArq, incluiEng, incluiMarc, listaDiv);
    const mostraEtapaUnica   = qtdEtapasMostradas >= 1 && !soEtapasServico; // etapa a etapa sempre aparece (≥1)
    const mostraEtapasCompletas = qtdEtapasMostradas >= 2 && !soEtapasServico;

    // Detecta se Antecipado está marcado (na lista geral de formas)
    const temAntecipadoMarcado = formas.includes('antecipado');

    // Patch: calcula valor base de cada modalidade pra mostrar economia
    //   - Etapa a etapa: só faz sentido quando há 1 etapa (valor concreto = valorTotal)
    //     Quando há 2+, "etapa a etapa" é variável → não mostra economia.
    //   - Etapas completas: sempre é a soma das etapas mostradas (= valorTotal)
    const valorBaseEtapaUnica = qtdEtapasMostradas === 1 ? valorTotal : null;
    const valorBaseEtapasCompletas = valorTotal;

    // Patch: regra do RECOMENDADO
    //   - Se há 2 cards (etapa a etapa + completas) → recomenda só "Etapas completas"
    //   - Se há só 1 card (1 etapa marcada) → recomenda "Etapa a etapa"
    // Só recomenda quando Antecipado está marcado (sem desconto, sem recomendação).
    const recomendaEtapaUnica       = mostraEtapaUnica && !mostraEtapasCompletas && temAntecipadoMarcado;
    const recomendaEtapasCompletas  = mostraEtapasCompletas;

    return (
      <div style={{ paddingTop: formasParaTabela.length > 0 ? 20 : 0, borderTop: formasParaTabela.length > 0 ? '0.5px solid #e5e7eb' : 'none' }}>
        {formasParaTabela.length > 0 && (
          <div style={{
            fontSize: 11, color: '#6b7280', textTransform: 'uppercase',
            letterSpacing: '0.05em', fontWeight: 500, marginBottom: 14,
          }}>Pagamento por etapa</div>
        )}

        {/* Tabela de etapas */}
        <div style={{ border: '0.5px solid #e5e7eb', borderRadius: 12, overflow: 'hidden', marginBottom: 16 }}>
          <div className="vk-bfp-etapas-grid" style={{
            display: 'grid', gridTemplateColumns: '1fr 60px 110px',
            gap: 12, padding: '10px 14px', background: '#fafbfc',
            fontSize: 10, color: '#6b7280', textTransform: 'uppercase',
            letterSpacing: '0.05em', fontWeight: 500,
          }}>
            <span>Etapa</span>
            <span style={{ textAlign: 'center' }}>%</span>
            <span style={{ textAlign: 'right' }}>Valor</span>
          </div>
          {etapas.filter(et => {
            // Patch 2: filtra só etapas incluídas. Lógica preservada:
            //   isoladasSet vazio = todas incluídas (default)
            //   isoladasSet não-vazio = só os IDs dentro
            // Patch (Toggle Arq/Eng): também filtra por incluiArq/incluiEng.
            if (et.marc) return true;
            if (et.eng && !incluiEng) return false;
            if (!et.eng && !incluiArq) return false;
            return isoladasSet.size === 0 || isoladasSet.has(et.id);
          }).map(et => {
            const valor = et.div ? et.valorFixo : et.marc ? valorMarc : et.eng ? valorEng : valorArq * (et.pct / 100);
            const fixa = et.eng || et.marc;
            return (
              <div key={et.id} className="vk-bfp-etapas-grid" style={{
                display: 'grid', gridTemplateColumns: '1fr 60px 110px',
                gap: 12, padding: '11px 14px',
                borderTop: '0.5px solid #f3f4f6',
                fontSize: 13, color: '#111',
                alignItems: 'center',
                background: fixa ? '#fafbfc' : 'transparent',
              }}>
                <span>
                  {et.nome}
                  {et.eng && <span style={{ fontSize: 10, color: '#9ca3af' }}> · Estrutural · Elétrico · Hidrossanitário</span>}
                  {et.marc && !et.div && <span style={{ fontSize: 10, color: '#9ca3af' }}> · Composição interna · Materiais · Iluminação</span>}
                </span>
                <span style={{ textAlign: 'center', color: fixa && et.pctDiv == null ? '#9ca3af' : '#6b7280' }}>
                  {et.pctDiv != null ? `${String(et.pctDiv).replace('.', ',')}%` : fixa ? '—' : `${et.pct}%`}
                </span>
                <span style={{ textAlign: 'right', fontWeight: 500 }}>
                  {fmtBRL(Math.round(valor * 100) / 100)}
                </span>
              </div>
            );
          })}
          <div className="vk-bfp-etapas-grid" style={{
            display: 'grid', gridTemplateColumns: '1fr 60px 110px',
            gap: 12, padding: '12px 14px',
            borderTop: '1.5px solid #111',
            fontSize: 13, color: '#111', alignItems: 'center',
          }}>
            <span style={{ fontWeight: 500 }}>Total</span>
            <span style={{ textAlign: 'center', fontWeight: 500 }}>{orcPctDoTotal(incluiArq, pctTotal, listaDiv)}</span>
            <span style={{ textAlign: 'right', fontWeight: 500 }}>
              {fmtBRL(Math.round(valorTotal * 100) / 100)}
            </span>
          </div>
        </div>

        {soEtapasServico && (
          <div data-vk-bfp-so-etapas="1" style={{ fontSize: 12.5, color: '#4b5563', marginBottom: 8 }}>
            Pagamento em {qtdEtapasMostradas} {qtdEtapasMostradas === 1 ? 'etapa' : 'etapas'}, conforme a tabela acima.
          </div>
        )}
        {/* Cards de oferta — Patch 1
            Renderiza um helper pra cada card. */}
        {(mostraEtapaUnica || mostraEtapasCompletas) && (
          <div className="vk-bfp-mods" style={{
            display: 'grid',
            gridTemplateColumns: (mostraEtapaUnica && mostraEtapasCompletas) ? '1fr 1fr' : '1fr',
            gap: 12,
          }}>
            {mostraEtapaUnica && renderCardOferta({
              titulo: 'Contratação etapa a etapa',
              temAntecipado: temAntecipadoMarcado,
              desconto: modEtapa.desconto,
              parcelas: modEtapa.parcelas,
              valorBase: valorBaseEtapaUnica, // null quando 2+ etapas (varia)
              isRecomendado: recomendaEtapaUnica,
            })}
            {mostraEtapasCompletas && renderCardOferta({
              titulo: 'Etapas completas',
              temAntecipado: temAntecipadoMarcado,
              desconto: modCompleto.desconto,
              parcelas: modCompleto.parcelas,
              valorBase: valorBaseEtapasCompletas,
              isRecomendado: recomendaEtapasCompletas,
            })}
          </div>
        )}
      </div>
    );
  }

  // Helper: renderiza um card de oferta (etapa a etapa OU etapas completas).
  // Padrão equalizado com os cards Apenas Arq / Pacote:
  //   - Valor R$ em destaque (se calculável)
  //   - "X% de desconto · economia R$ Y" em letra menor
  //   - "ou em N× R$ Z" pra parcela
  // Layout: o badge RECOMENDADO + borda verde envolvem APENAS a linha do
  // "Antecipado" (sub-box interno). A linha "ou em Mx" fica fora do destaque.
  // Args:
  //   titulo: string
  //   temAntecipado: boolean — se Antecipado está marcado
  //   desconto: número (% antecipado)
  //   parcelas: número (qtd de parcelas)
  //   valorBase: número ou null. Se null = valor variável (ex: etapa a etapa
  //              com 2+ etapas). Nesse caso, fallback pra texto "X% de desconto".
  //   isRecomendado: boolean — se esse card é o "recomendado"
  function renderCardOferta({ titulo, temAntecipado, desconto, parcelas, valorBase, isRecomendado }) {
    const valorAntecipado = (valorBase != null && desconto > 0) ? valorBase * (1 - desconto / 100) : null;
    const economia        = (valorBase != null && desconto > 0) ? valorBase - valorAntecipado : null;
    const valorParcela    = (valorBase != null) ? valorBase / parcelas : null;
    return (
      <div style={{
        border: (isRecomendado && !temAntecipado) ? `1.5px solid ${VERDE}` : '0.5px solid #e5e7eb',
        borderRadius: 12, padding: '14px 16px',
        position: 'relative',
      }}>
        {isRecomendado && !temAntecipado && (
          <div style={{
            position: 'absolute', top: -8, left: 10,
            fontSize: 9, color: '#fff', background: VERDE,
            padding: '3px 8px', borderRadius: 999,
            letterSpacing: '0.05em', fontWeight: 600,
          }}>RECOMENDADO</div>
        )}
        <div style={{
          fontSize: 11, color: '#6b7280', textTransform: 'uppercase',
          letterSpacing: '0.05em', fontWeight: 500, marginBottom: 10,
        }}>{titulo}</div>

        {temAntecipado && (
          <>
            {/* Sub-box verde envolve só a linha do antecipado (com valor + economia).
                Quando isRecomendado, ganha borda verde + badge "RECOMENDADO". */}
            <div style={{
              border: isRecomendado ? `1.5px solid ${VERDE}` : 'none',
              borderRadius: 6,
              padding: isRecomendado ? '10px 12px 8px' : 0,
              position: 'relative',
              marginTop: isRecomendado ? 4 : 0,
              marginBottom: 6,
            }}>
              {isRecomendado && (
                <div style={{
                  position: 'absolute', top: -8, left: 10,
                  fontSize: 9, color: '#fff', background: VERDE,
                  padding: '3px 8px', borderRadius: 999,
                  letterSpacing: '0.05em', fontWeight: 600,
                }}>RECOMENDADO</div>
              )}
              {valorAntecipado != null ? (
                // Valor concreto: mostra R$ em destaque + linha menor
                <>
                  <div style={{ fontSize: 18, fontWeight: 500, color: '#111', marginTop: isRecomendado ? 4 : 0 }}>
                    {fmtBRL(Math.round(valorAntecipado * 100) / 100)}
                  </div>
                  <div style={{ fontSize: 11.5, color: isRecomendado ? VERDE_LIGHT : '#9ca3af', marginTop: 2 }}>
                    {desconto}% de desconto · economia {fmtBRLcurto(economia)}
                  </div>
                </>
              ) : (
                // Valor variável (etapa a etapa com 2+ etapas): mostra só texto
                <div style={{ fontSize: 13, color: '#111', marginTop: isRecomendado ? 4 : 0 }}>
                  Antecipado com <strong>{desconto}% de desconto</strong>
                </div>
              )}
            </div>

            {/* Linha de parcelas — fora do destaque verde.
                Padrão: se valorBase concreto, mostra "ou em N× R$ X · Entrada + (N-1) mensais".
                Quando parcelas=1, esconde "Entrada + 0 mensais".
                Senão, mostra "ou em N× sem desconto" (texto). */}
            <div style={{
              fontSize: 11.5, color: '#6b7280',
              paddingTop: isRecomendado ? 8 : 6,
              borderTop: isRecomendado ? 'none' : '0.5px solid #f3f4f6',
              marginTop: isRecomendado ? 0 : 6,
            }}>
              {valorParcela != null ? (
                <>
                  ou em <strong>{parcelas}× {fmtBRL(Math.round(valorParcela * 100) / 100)}</strong>
                  {parcelas > 1 && <span style={{ color: '#9ca3af' }}> · Entrada + {parcelas - 1} {parcelas - 1 === 1 ? 'mensal' : 'mensais'}</span>}
                </>
              ) : (
                <>
                  ou em <strong>{parcelas}× sem desconto</strong>
                  {parcelas > 1 && <span style={{ color: '#9ca3af' }}> · Entrada + {parcelas - 1} {parcelas - 1 === 1 ? 'mensal' : 'mensais'}</span>}
                </>
              )}
            </div>
          </>
        )}

        {/* Cenário sem Antecipado: só mostra a linha de parcelas em destaque */}
        {!temAntecipado && (
          valorParcela != null ? (
            <>
              <div style={{ fontSize: 16, fontWeight: 500, color: '#111', marginBottom: 2 }}>
                {parcelas}× {fmtBRL(Math.round(valorParcela * 100) / 100)}
              </div>
              <div style={{ fontSize: 11.5, color: '#9ca3af' }}>
                sem desconto
                {parcelas > 1 && <> · Entrada + {parcelas - 1} {parcelas - 1 === 1 ? 'mensal' : 'mensais'}</>}
              </div>
            </>
          ) : (
            <div style={{ fontSize: 13, color: '#111' }}>
              Em <strong>{parcelas}× sem desconto</strong>
            </div>
          )
        )}
      </div>
    );
  }

  // ── Render principal ──────────────────────────────────────────
  if (formas.length === 0) return null; // nenhuma forma marcada → nada a mostrar

  return (
    <div>
      {renderTabelaArqPac()}
      {renderSecaoPorEtapa()}
      {pixTexto && (
        <div style={{
          fontSize: 11, color: '#9ca3af',
          paddingTop: 16, marginTop: 16,
          borderTop: '0.5px solid #e5e7eb',
        }}>
          {pixTexto}
        </div>
      )}
    </div>
  );
}

function EtapaFormaPagamento({
  // Valores calculados do orçamento (vindos do Form pai)
  valorArq, valorEng, incluiArq, incluiEng,
  // Marcenaria: linha própria (60% da arquitetura calculada)
  valorMarc = 0, incluiMarc = false,
  // Serviços diversos: [{ id, nome, valor }] — linhas fixas, como a marcenaria
  diversos = [],
  // Estado controlado pelo Form pai (single source of truth)
  formasSelecionadas, setFormasSelecionadas,
  contratacoesSelecionadas, setContratacoesSelecionadas,
  descArq, setDescArq, descPac, setDescPac,
  parcArq, setParcArq, parcPac, setParcPac,
  entArq, setEntArq, entPac, setEntPac,
  etapas, atualizarEtapaPct, atualizarEtapaNome, adicionarEtapa, removerEtapa,
  isoladas, toggleIsolada,
  descCompleto, setDescCompleto, parcCompleto, setParcCompleto,
  // Patch 1: novos props pra "Contratação etapa a etapa" (5%/2x default)
  descEtapa, setDescEtapa, parcEtapa, setParcEtapa,
  modalidadesEtapa, setModalidadesEtapa,
  // Divide um serviço diverso em etapas de pagamento: (id, [{ nome, pct }])
  aoDividirDiverso,
  // Serviço dividido: (id, true/false) oferecer também parcelamento e desconto
  aoModalidadesDiverso,
  resetValoresPagamento, // Callback opcional: chamado quando muda forma exclusiva
  // Callbacks de navegação
  onVoltar, onContinuar,
}) {
  // subTela: 'selecao' (Tela 1, escolhe formas) ou 'config' (Tela 2, configura)
  const [subTela, setSubTela] = useState('selecao');
  const [erroSelecao, setErroSelecao] = useState(false);
  const [erroValidacao, setErroValidacao] = useState('');

  const listaDiv = typeof txtDiversosParaValores === "function" ? txtDiversosParaValores(diversos) : (diversos || []).filter(d => d && String(d.nome || "").trim());
  const valorDiv = listaDiv.reduce((s, d) => s + (Number(d.valor) || 0), 0);
  const valorPac = (incluiArq ? valorArq : 0) + (incluiEng ? valorEng : 0) + (incluiMarc ? valorMarc : 0) + valorDiv;
  // Coluna "Apenas ...": a primeira parte incluída (Arq, senão Eng, senão Marcenaria, senão o 1º diverso)
  const valorApenas = incluiArq ? valorArq : incluiEng ? valorEng : incluiMarc ? valorMarc : (listaDiv.length ? (Number(listaDiv[0].valor) || 0) : 0);
  const qtdPartes = [incluiArq, incluiEng, incluiMarc].filter(Boolean).length + listaDiv.length;
  // etapas de pagamento de cada diverso (dividido = várias linhas)
  const linhasDoDiverso = (d) => Math.max(1, (Array.isArray(d.etapasPgto) ? d.etapasPgto.length : 0));
  const qtdLinhasDiv = listaDiv.reduce((s, d) => s + linhasDoDiverso(d), 0);
  const divisaoErrada = listaDiv.find(d => Array.isArray(d.etapasPgto) && d.etapasPgto.length
    && Math.abs(d.etapasPgto.reduce((s, p) => s + (Number(p.pct) || 0), 0) - 100) > 0.01);
  // Pedido para a IA: "quebra em entrada 20%, 40% na conclusão da documentação…"
  const iaOkFP = typeof useIaDisponivel === "function" ? useIaDisponivel() : false;
  const [pedidoFP, setPedidoFP] = useState("");
  const [iaFP, setIaFP] = useState(null); // { ocupado } | { ok, mensagem, duvida } | { erro }
  async function pedirIAPagamento() {
    const texto = String(pedidoFP || "").trim();
    if (!texto || (iaFP && iaFP.ocupado)) return;
    setIaFP({ ocupado: true });
    try {
      const linhas = [
        ...etapas.filter(e => !e.eng && incluiArq).map(e => ({ id: String(e.id), tipo: "etapa_arquitetura", nome: e.nome, pct: e.pct })),
        ...(incluiEng ? [{ id: "eng", tipo: "fixa", nome: "Engenharia", valor: valorEng }] : []),
        ...(incluiMarc ? [{ id: "marc", tipo: "fixa", nome: "Projeto de Marcenaria", valor: valorMarc }] : []),
        ...listaDiv.map(d => ({ id: "div:" + d.id, tipo: "servico", nome: d.nome, valor: Number(d.valor) || 0, etapas: d.etapasPgto || [],
          ...(d.etapasPgto && d.etapasPgto.length ? { parcelamentoEDesconto: !!d.mostrarModalidades } : {}) })),
      ];
      const r = await api.ia.comandoPagamento({ pedido: texto, linhas });
      const d = (r && r.pagamento) || {};
      (d.etapasArquitetura || []).forEach(x => { const e = etapas.find(et => String(et.id) === String(x.id)); if (e && typeof atualizarEtapaPct === "function") atualizarEtapaPct(e.id, x.pct); });
      (d.divisoes || []).forEach(x => { if (typeof aoDividirDiverso === "function" && /^div:/.test(x.linhaId)) aoDividirDiverso(x.linhaId.slice(4), x.etapas || []); });
      // depois da divisão: oferecer ou não parcelamento e desconto
      (d.modalidades || []).forEach(x => { if (typeof aoModalidadesDiverso === "function" && /^div:/.test(x.linhaId)) aoModalidadesDiverso(x.linhaId.slice(4), !!x.mostrar); });
      setIaFP({ ok: true, mensagem: d.mensagem || "Pronto. Confira os percentuais.", duvida: d.duvida || "" });
      setPedidoFP("");
    } catch (e) { setIaFP({ erro: (e && e.message) || "A IA não conseguiu entender o pedido." }); }
  }

  // ── Tela 1: Seleção de formas ─────────────────────────────────
  function toggleForma(formaId) {
    setErroSelecao(false);
    const forma = FORMAS_PAGAMENTO.find(f => f.id === formaId);
    const idx = formasSelecionadas.indexOf(formaId);

    // Detecta forma exclusiva atual (parcelas/final/etapa) — só pode haver uma
    const exclusivaAtual = formasSelecionadas.find(f => {
      const def = FORMAS_PAGAMENTO.find(x => x.id === f);
      return def && def.tipo === 'exclusiva';
    });

    let novaSelecao;
    if (idx !== -1) {
      // Já selecionada → remove
      novaSelecao = formasSelecionadas.filter(x => x !== formaId);
    } else if (forma.tipo === 'antecipado') {
      // Antecipado é modificador: pode coexistir com qualquer outra
      novaSelecao = [...formasSelecionadas, formaId];
    } else {
      // Demais são mutuamente exclusivas: substitui qualquer outra exclusiva
      novaSelecao = [...formasSelecionadas.filter(x => x === 'antecipado'), formaId];
    }

    // Detecta forma exclusiva nova
    const exclusivaNova = novaSelecao.find(f => {
      const def = FORMAS_PAGAMENTO.find(x => x.id === f);
      return def && def.tipo === 'exclusiva';
    });

    // Reset: dispara quando a forma exclusiva muda (entrou nova, saiu, ou trocou)
    // Antecipado entrar/sair não dispara reset (é modificador, preserva configs).
    if (exclusivaAtual !== exclusivaNova) {
      if (resetValoresPagamento) resetValoresPagamento();
    }

    setFormasSelecionadas(novaSelecao);
  }

  function avancarParaConfig() {
    if (formasSelecionadas.length === 0) {
      setErroSelecao(true);
      return;
    }
    setSubTela('config');
  }

  // ── Tela 2: Configuração ──────────────────────────────────────
  function toggleContratacao(tipo) {
    const idx = contratacoesSelecionadas.indexOf(tipo);
    if (idx !== -1) {
      setContratacoesSelecionadas(contratacoesSelecionadas.filter(x => x !== tipo));
    } else {
      setContratacoesSelecionadas([...contratacoesSelecionadas, tipo]);
    }
  }

  // Patch (Toggle Arq/Eng): auto-ajusta contratacoesSelecionadas quando
  // uma das inclusões está desligada.
  //   - !incluiArq || !incluiEng: remove 'pac' (Pacote precisa dos 2)
  //   - Se ficar vazio depois da remoção, adiciona 'arq' automaticamente
  //     (ainda há a coluna "Apenas Arq/Eng" pra mostrar)
  useEffect(() => {
    const semPacote = qtdPartes < 2;
    if (semPacote && contratacoesSelecionadas.includes('pac')) {
      const novo = contratacoesSelecionadas.filter(x => x !== 'pac');
      // Garante pelo menos 'arq' selecionado pra não ficar vazio
      setContratacoesSelecionadas(novo.length === 0 ? ['arq'] : novo);
    }
  }, [incluiArq, incluiEng, incluiMarc, listaDiv.length]);

  // Estilos compartilhados — alinhados com o onboarding
  // O container usa className 'vk-fp-container' (definido no <style>) para
  // permitir media query mobile sem useState/listener.
  const S = {
    wrap: { background: '#fff', minHeight: '100vh', paddingBottom: 60, fontFamily: "'Inter', system-ui, -apple-system, sans-serif", color: '#111' },
    cabecalhoLabel: { fontSize: 11, fontWeight: 500, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 },
    cabecalhoTitulo: { fontSize: 24, fontWeight: 400, color: '#111', letterSpacing: -0.5, marginBottom: 6 },
    cabecalhoSub: { fontSize: 14, color: '#6b7280', lineHeight: 1.5 },
    perguntaTitulo: { fontSize: 15, fontWeight: 500, color: '#111', marginBottom: 4, lineHeight: 1.5 },
    perguntaSub: { fontSize: 12.5, color: '#9ca3af', marginBottom: 12, lineHeight: 1.5 },
    btnPrimary: { padding: '13px 14px', background: '#111', border: '1px solid #111', borderRadius: 12, cursor: 'pointer', fontFamily: 'inherit', fontSize: 14, color: '#fff', fontWeight: 500 },
    btnSecondary: { padding: '13px 18px', background: '#fff', border: '2px solid #d1d5db', borderRadius: 12, cursor: 'pointer', fontFamily: 'inherit', fontSize: 14, color: '#6b7280', fontWeight: 500 },
    erroBox: { marginTop: 12, padding: '10px 12px', background: '#fef2f2', border: '0.5px solid #fecaca', borderRadius: 6, fontSize: 12, color: '#991b1b' },
    fadeIn: { animation: 'vk-fp-fade-in 0.35s ease-out' },
  };

  // CSS responsivo compartilhado entre as duas telas. Definido como string
  // pra ser inserido em <style> de cada tela. Inclui @media queries pra mobile.
  const SHARED_CSS = `
    @keyframes vk-fp-fade-in {
      from { opacity: 0; transform: translateY(8px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    /* Container responsivo */
    .vk-fp-container {
      max-width: 720px;
      margin: 0 auto;
      padding: 24px 20px;
    }
    @media (max-width: 640px) {
      .vk-fp-container { padding: 16px 12px; }
    }
  `;

  // ── Tela 1 ────────────────────────────────────────────────────
  if (subTela === 'selecao') {
    return (
      <div style={S.wrap}>
        <style>{SHARED_CSS + `
          .vk-fp-opt {
            display: flex; align-items: center; gap: 10px;
            padding: 12px 14px; background: #fff;
            border: 2px solid #d1d5db; border-radius: 8px;
            cursor: pointer; text-align: left;
            font-family: inherit; font-size: 13.5px; color: #111;
            width: 100%; transition: all 0.12s;
          }
          .vk-fp-opt:hover .vk-fp-check { border-color: #9ca3af; }
          .vk-fp-opt.selected {
            background: #fafbfc; border-color: #111 !important;
            border-width: 1.5px !important; font-weight: 500;
            padding: 11.5px 13.5px;
          }
          .vk-fp-opt.selected .vk-fp-check { background: #111; border-color: #111; }
          .vk-fp-opt.selected .vk-fp-check-mark { display: block; }
          .vk-fp-check {
            flex-shrink: 0; width: 18px; height: 18px;
            border-radius: 4px; border: 1.5px solid #d1d5db;
            background: #fff; display: flex; align-items: center; justify-content: center;
          }
          .vk-fp-check-mark { display: none; color: #fff; font-size: 11px; font-weight: 700; line-height: 1; }
        `}</style>
        <div className="vk-fp-container">
          <div style={{ marginBottom: 28 }}>
            <div style={S.cabecalhoLabel}>FORMA DE PAGAMENTO</div>
            <div style={S.cabecalhoTitulo}>Forma de pagamento</div>
            <div style={S.cabecalhoSub}>Quais opções de pagamento você quer oferecer ao seu cliente?</div>
          </div>

          <div style={{ marginTop: 28, ...S.fadeIn }}>
            <div style={S.perguntaTitulo}>Marque uma ou mais formas. O cliente vê todas que você marcar.</div>
            <div style={S.perguntaSub}>
              O <strong style={{ color: '#111' }}>antecipado com desconto</strong> pode ser combinado com qualquer outra. As demais são alternativas entre si — o cliente escolhe uma.
              <div style={{ marginTop: 8, color: '#374151' }}>
                <strong style={{ color: '#111' }}>Sugerimos sempre oferecer o antecipado</strong> — elimina o risco de não receber.
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {FORMAS_PAGAMENTO.map(f => {
                const sel = formasSelecionadas.includes(f.id);
                return (
                  <button
                    key={f.id}
                    type="button"
                    data-tutorial-id={`forma-pagamento-${f.id}`}
                    className={'vk-fp-opt' + (sel ? ' selected' : '')}
                    onClick={() => toggleForma(f.id)}>
                    <span className="vk-fp-check">
                      <span className="vk-fp-check-mark">✓</span>
                    </span>
                    <span style={{ flex: 1 }}>{f.label}</span>
                  </button>
                );
              })}
            </div>

            {erroSelecao && (
              <div style={S.erroBox}>
                Selecione pelo menos uma forma de pagamento para continuar.
              </div>
            )}
          </div>

          <div style={{ display: 'flex', gap: 8, marginTop: 24 }}>
            <button type="button" style={S.btnSecondary} onClick={onVoltar}>← Voltar</button>
            <button
              type="button"
              data-tutorial-id="botao-continuar-pagamento"
              style={{ ...S.btnPrimary, flex: 1, opacity: formasSelecionadas.length > 0 ? 1 : 0.5 }}
              onClick={avancarParaConfig}>
              Continuar →
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── Tela 2: Configuração ──────────────────────────────────────
  // Ordem fixa: Antecipado → Parcelas → Entrada+final → Por etapa
  const ordemFormas = ['antecipado', 'parcelas', 'final', 'etapa'];
  const ativas = ordemFormas.filter(f => formasSelecionadas.includes(f));
  // Patch 2: Cards Apenas Arq/Pacote são escondidos quando "Por etapa" está
  // marcado, porque os blocos novos ("etapa a etapa" + "etapas completas")
  // já cobrem a configuração de Antecipado nesse cenário.
  const temEtapa = ativas.includes('etapa');
  const formasParaCards = temEtapa ? [] : ativas.filter(f => f !== 'etapa');
  const labels = ativas.map(f => FORMAS_PAGAMENTO.find(x => x.id === f).label).join(' + ');

  // ── Helpers de cálculo ────────────────────────────────────────
  function calcAntecipado(valorBase, descPct) {
    const valor = valorBase * (1 - descPct / 100);
    const eco = valorBase - valor;
    return { valor, eco };
  }
  function calcParcelado(valorBase, n) {
    return valorBase / n;
  }
  function calcEntradaFinal(valorBase, entPct) {
    const ent = valorBase * (entPct / 100);
    const fin = valorBase - ent;
    return { ent, fin };
  }

  // ── Renderiza linha de input dentro do card ───────────────────
  function renderLinhaForma(tipo, formaId) {
    if (formaId === 'antecipado') {
      const v = tipo === 'arq' ? descArq : descPac;
      const setter = tipo === 'arq' ? setDescArq : setDescPac;
      return (
        <div className="vk-fp-linha" key="antecipado">
          <span className="vk-fp-linha-label">Antecipado · desc.</span>
          <div className="vk-fp-linha-input">
            <NumStepper valor={v} onChange={setter} min={0} max={100} step={1} width={28} />
            <span style={{ fontSize: 12.5, color: '#6b7280' }}>%</span>
          </div>
        </div>
      );
    }
    if (formaId === 'parcelas') {
      const v = tipo === 'arq' ? parcArq : parcPac;
      const setter = tipo === 'arq' ? setParcArq : setParcPac;
      return (
        <div className="vk-fp-linha" key="parcelas">
          <span className="vk-fp-linha-label">Entrada + parcelas</span>
          <div className="vk-fp-linha-input">
            <NumStepper valor={v} onChange={n => setter(Math.max(1, Math.round(n)))} min={1} max={24} step={1} width={28} />
            <span style={{ fontSize: 12.5, color: '#6b7280' }}>×</span>
          </div>
        </div>
      );
    }
    if (formaId === 'final') {
      const v = tipo === 'arq' ? entArq : entPac;
      const setter = tipo === 'arq' ? setEntArq : setEntPac;
      return (
        <div className="vk-fp-linha" key="final">
          <span className="vk-fp-linha-label">Entrada + final</span>
          <div className="vk-fp-linha-input">
            <NumStepper valor={v} onChange={setter} min={0} max={100} step={1} width={28} />
            <span style={{ fontSize: 12.5, color: '#6b7280' }}>%</span>
            <span style={{ color: '#d1d5db', fontSize: 11, margin: '0 4px' }}>+</span>
            <span style={{ fontSize: 12.5, color: '#6b7280' }}>final</span>
            <span style={{ fontSize: 13, fontWeight: 500, color: '#6b7280', padding: '4px 8px', background: '#f3f4f6', borderRadius: 5 }}>
              {100 - v}%
            </span>
          </div>
        </div>
      );
    }
    return null;
  }

  // ── Renderiza resumo lateral ──────────────────────────────────
  function renderResumo(tipo) {
    const valorBase = tipo === 'arq' ? valorApenas : valorPac;
    const blocos = [];

    if (formasParaCards.includes('antecipado')) {
      const desc = tipo === 'arq' ? descArq : descPac;
      const { valor, eco } = calcAntecipado(valorBase, desc);
      blocos.push(
        <div className="vk-fp-resumo-bloco" key="antecipado">
          <div className="vk-fp-resumo-label">Antecipado</div>
          <div className="vk-fp-resumo-principal">{fmtBRL_FP(Math.round(valor * 100) / 100)}</div>
          {desc > 0 && <div className="vk-fp-resumo-eco">economia {fmtBRLcurto_FP(eco)}</div>}
        </div>
      );
    }
    if (formasParaCards.includes('parcelas')) {
      const parc = tipo === 'arq' ? parcArq : parcPac;
      const v = calcParcelado(valorBase, parc);
      const valorParc = Math.round(v * 100) / 100;
      blocos.push(
        <div className="vk-fp-resumo-bloco" key="parcelas">
          <div className="vk-fp-resumo-label">Entrada + parcelas</div>
          {parc === 1 ? (
            <div className="vk-fp-resumo-principal" style={{ fontSize: 13.5 }}>{fmtBRL_FP(valorParc)} à vista</div>
          ) : (
            <>
              <div className="vk-fp-resumo-sub-label">Entrada</div>
              <div className="vk-fp-resumo-sub-valor">{fmtBRL_FP(valorParc)}</div>
              <div className="vk-fp-resumo-sub-label">+ {parc - 1}× de</div>
              <div className="vk-fp-resumo-sub-valor">{fmtBRL_FP(valorParc)}</div>
            </>
          )}
        </div>
      );
    }
    if (formasParaCards.includes('final')) {
      const ent = tipo === 'arq' ? entArq : entPac;
      const { ent: vEnt, fin: vFin } = calcEntradaFinal(valorBase, ent);
      blocos.push(
        <div className="vk-fp-resumo-bloco" key="final">
          <div className="vk-fp-resumo-label">Entrada + final</div>
          <div className="vk-fp-resumo-sub-label">Entrada</div>
          <div className="vk-fp-resumo-sub-valor">{fmtBRL_FP(Math.round(vEnt * 100) / 100)}</div>
          <div className="vk-fp-resumo-sub-label">Pgto final</div>
          <div className="vk-fp-resumo-sub-valor">{fmtBRL_FP(Math.round(vFin * 100) / 100)}</div>
        </div>
      );
    }

    return (
      <div style={{ width: 200, padding: '18px 20px', background: '#fafbfc', borderLeft: '0.5px solid #e5e7eb', fontSize: 12, color: '#374151' }}>
        <div style={{ fontSize: 11, fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8 }}>Resumo</div>
        <div className="vk-fp-resumo-blocos">{blocos}</div>
      </div>
    );
  }

  // ── Renderiza card de contratação ─────────────────────────────
  function renderCardContratacao(tipo, titulo) {
    const sel = contratacoesSelecionadas.includes(tipo);
    return (
      <div
        key={tipo}
        data-tutorial-id={`card-contratacao-${tipo}`}
        className={'vk-fp-card' + (sel ? ' selected' : '')}>
        {/* Patch: clicar no card NÃO faz toggle (evita desmarcar sem querer
            ao tentar editar inputs internos). Só o radio dispara toggle. */}
        <div style={{ flex: 1, padding: '18px 20px', display: 'flex', alignItems: 'flex-start', gap: 16 }}>
          <button type="button" className="vk-fp-radio" onClick={() => toggleContratacao(tipo)} />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 16, fontWeight: 500, color: '#111', marginBottom: 14 }}>{titulo}</div>
            <div data-tutorial-id={`config-pgto-${tipo}`}>
              {formasParaCards.map(f => renderLinhaForma(tipo, f))}
            </div>
          </div>
        </div>
        {renderResumo(tipo)}
      </div>
    );
  }

  // ── Renderiza seção "Por etapa" ───────────────────────────────
  function renderSecaoEtapa() {
    const temIso = isoladas.size > 0;
    let pctTotal = 0, valorTotal = 0;
    let qtdEtapasMostradas = 0;
    if (temIso) {
      if (incluiMarc) { valorTotal += valorMarc; qtdEtapasMostradas++; }
      valorTotal += valorDiv; qtdEtapasMostradas += qtdLinhasDiv;
      etapas.forEach(e => {
        // Patch (Toggle Arq/Eng): respeita incluiArq/incluiEng também aqui
        if (e.eng && !incluiEng) return;
        if (!e.eng && !incluiArq) return;
        if (e.eng && isoladas.has(5)) {
          valorTotal += valorEng;
          qtdEtapasMostradas++;
        }
        else if (!e.eng && isoladas.has(e.id)) {
          pctTotal += e.pct;
          valorTotal += valorArq * (e.pct / 100);
          qtdEtapasMostradas++;
        }
      });
    } else {
      etapas.forEach(e => {
        // Patch (Toggle Arq/Eng): só conta etapas que vão aparecer pro cliente
        if (e.eng && !incluiEng) return;
        if (!e.eng && !incluiArq) return;
        if (!e.eng) pctTotal += e.pct;
        qtdEtapasMostradas++;
      });
      valorTotal = (incluiArq ? valorArq : 0) + (incluiEng ? valorEng : 0) + (incluiMarc ? valorMarc : 0) + valorDiv;
      if (incluiMarc) qtdEtapasMostradas++;
      qtdEtapasMostradas += qtdLinhasDiv;
    }

    // Patch: decide quais blocos de configuração mostrar baseado na quantidade
    // de etapas que vão aparecer pro cliente. Espelha a lógica do Preview.
    const soEtapasServico        = orcSoEtapasDoServico(incluiArq, incluiEng, incluiMarc, listaDiv);
    const servicoDividido        = orcServicoDividido(incluiArq, incluiEng, incluiMarc, listaDiv);
    const mostraEtapaUnica       = qtdEtapasMostradas >= 1 && !soEtapasServico;
    const mostraEtapasCompletas  = qtdEtapasMostradas >= 2 && !soEtapasServico;
    // Quando só 1 etapa marcada, o "Contratação etapa a etapa" mostra o valor
    // concreto dela. Quando 2+, esconde o resumo (varia por etapa).
    const mostraResumoEtapaUnica = qtdEtapasMostradas === 1;
    const temAntecipadoMod = formasSelecionadas.includes('antecipado');
    const baseEtapaUnica = valorTotal; // = valor da única etapa marcada
    const etapaUnicaAnt = baseEtapaUnica * (1 - descEtapa / 100);
    const etapaUnicaEco = baseEtapaUnica - etapaUnicaAnt;
    const etapaUnicaParcVal = baseEtapaUnica / parcEtapa;

    // Modalidade 2 (contratação completa) usa o valorTotal calculado acima.
    // Quando há etapas isoladas, valorTotal é a soma dessas isoladas (não Arq+Eng).
    // Assim, "contratar tudo" significa contratar todas as etapas que o usuário
    // selecionou como contratáveis.
    const baseCompleto = valorTotal;
    const completoAnt = baseCompleto * (1 - descCompleto / 100);
    const completoEco = baseCompleto - completoAnt;
    const completoParcVal = completoAnt / parcCompleto;

    return (
      <div style={{ marginTop: 40, ...S.fadeIn }}>
        <div style={S.perguntaTitulo}>Pagamento por etapa</div>
        <div style={S.perguntaSub}>
          Defina o percentual de cada etapa do projeto. <strong style={{ color: '#111' }}>Todas aparecem por padrão.</strong> Desmarque pra excluir alguma da proposta.
        </div>

        {iaOkFP && (
          <div data-vk-fp-ia style={{ display: 'grid', gap: 6, background: '#f8fafc', border: '1px solid #e5e7eb', borderRadius: 12, padding: '10px 12px', marginBottom: 14 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
              <textarea data-vk-fp-ia-pedido rows={2} value={pedidoFP} placeholder="Digite como quer dividir o pagamento, a IA ajusta as etapas e os percentuais"
                onChange={e => setPedidoFP(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); pedirIAPagamento(); } }}
                style={{ flex: 1, minWidth: 0, boxSizing: 'border-box', padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13, fontFamily: 'inherit', resize: 'vertical', minHeight: 40, lineHeight: 1.4 }} />
              <button type="button" data-vk-fp-ia-enviar onClick={pedirIAPagamento} disabled={!String(pedidoFP).trim() || !!(iaFP && iaFP.ocupado)}
                style={{ padding: '9px 14px', borderRadius: 10, border: '1px solid #0474f4', background: String(pedidoFP).trim() ? '#0474f4' : '#93c5fd', color: '#fff', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }}>
                {iaFP && iaFP.ocupado ? 'Pensando…' : 'Aplicar'}</button>
            </div>
            {iaFP && iaFP.ok && <div data-vk-fp-ia-msg style={{ fontSize: 12.5, color: '#047857' }}>{iaFP.mensagem}</div>}
            {iaFP && iaFP.ok && iaFP.duvida && <div style={{ fontSize: 12.5, color: '#b45309' }}>{iaFP.duvida}</div>}
            {iaFP && iaFP.erro && <div style={{ fontSize: 12.5, color: '#b91c1c' }}>{iaFP.erro}</div>}
          </div>
        )}

        <div style={{ border: '2px solid #d1d5db', borderRadius: 14, padding: '4px 0', background: '#fff', marginBottom: 16 }}>
          <div className="vk-fp-etapa-header">
            <span></span>
            <span style={{ fontSize: 10, fontWeight: 600, color: '#111', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Etapa</span>
            <span style={{ fontSize: 10, fontWeight: 600, color: '#111', textTransform: 'uppercase', letterSpacing: '0.06em', textAlign: 'center' }}>%</span>
            <span style={{ fontSize: 10, fontWeight: 600, color: '#111', textTransform: 'uppercase', letterSpacing: '0.06em', textAlign: 'right' }}>Valor</span>
            <span></span>
          </div>

          {etapas.filter(et => {
            // Patch (Toggle Arq/Eng): esconde etapa de eng quando incluiEng=false,
            // e etapas de arq quando incluiArq=false.
            if (et.eng && !incluiEng) return false;
            if (!et.eng && !incluiArq) return false;
            return true;
          }).map(et => {
            // Patch 2 — lógica inversa:
            //   isoladas vazio = todas as etapas estão marcadas (default)
            //   isoladas não-vazio = só os IDs dentro dele estão marcados
            const incluida = isoladas.size === 0 || isoladas.has(et.id);
            const valor = et.eng ? valorEng : valorArq * (et.pct / 100);
            const rowCls = 'vk-fp-etapa-row' + (incluida ? ' incluida' : '') + (et.eng ? ' eng' : '');
            return (
              <div key={et.id} className={rowCls}>
                <span className="vk-fp-checkbox" onClick={() => toggleIsolada(et.id)} title={incluida ? 'Desmarcar para excluir essa etapa da proposta' : 'Marcar para incluir essa etapa na proposta'}>
                  <span className="vk-fp-checkbox-inner">{incluida ? '✓' : ''}</span>
                </span>
                <span>
                  <input type="text"
                    className="vk-fp-etapa-nome"
                    value={et.nome}
                    onChange={e => atualizarEtapaNome(et.id, e.target.value)}
                    readOnly={!!et.eng} />
                  {et.eng && <div style={{ fontSize: 10.5, color: '#9ca3af', paddingLeft: 4 }}>Estrutural · Elétrico · Hidrossanitário</div>}
                </span>
                {et.eng ? (
                  <span style={{ textAlign: 'center', color: '#d1d5db' }}>—</span>
                ) : (
                  <span style={{ textAlign: 'center', display: 'flex', justifyContent: 'center' }}>
                    <NumStepper
                      valor={et.pct}
                      onChange={n => atualizarEtapaPct(et.id, n)}
                      min={0} max={100} step={1} width={28}
                    />
                  </span>
                )}
                <span className="vk-fp-etapa-valor">{fmtBRL_FP(Math.round(valor * 100) / 100)}</span>
                {(!et.eng && et.id > 4) ? (
                  <span className="vk-fp-etapa-rm" onClick={() => removerEtapa(et.id)} title="Remover etapa">×</span>
                ) : <span></span>}
              </div>
            );
          })}

          {/* Marcenaria: linha fixa, sempre incluída quando ligada no orçamento */}
          {incluiMarc && (
            <div className="vk-fp-etapa-row incluida eng" data-vk-fp-etapa-marcenaria>
              <span className="vk-fp-checkbox" style={{ opacity: 0.5, cursor: 'default' }} title="Incluída — desligue a Marcenaria no orçamento para tirar">
                <span className="vk-fp-checkbox-inner">✓</span>
              </span>
              <span>
                <input type="text" className="vk-fp-etapa-nome" value="Projeto de Marcenaria" readOnly />
                <div style={{ fontSize: 10.5, color: '#9ca3af', paddingLeft: 4 }}>Composição interna · Materiais · Iluminação</div>
              </span>
              <span style={{ textAlign: 'center', color: '#d1d5db' }}>—</span>
              <span className="vk-fp-etapa-valor">{fmtBRL_FP(Math.round(valorMarc * 100) / 100)}</span>
              <span></span>
            </div>
          )}
          {/* Diversos: uma linha por serviço, ou dividido em etapas de pagamento */}
          {listaDiv.map(d => {
            const partes = Array.isArray(d.etapasPgto) ? d.etapasPgto : [];
            const dividir = (novas) => { if (typeof aoDividirDiverso === 'function') aoDividirDiverso(d.id, novas); };
            if (!partes.length) return (
              <div key={d.id} className="vk-fp-etapa-row incluida eng" data-vk-fp-etapa-diverso={d.id}>
                <span className="vk-fp-checkbox" style={{ opacity: 0.5, cursor: 'default' }} title="Incluído — tire em Diversos no orçamento">
                  <span className="vk-fp-checkbox-inner">✓</span>
                </span>
                <span>
                  <input type="text" className="vk-fp-etapa-nome" value={d.nome} readOnly />
                  {typeof aoDividirDiverso === 'function' && (
                    <button type="button" data-vk-fp-dividir={d.id} onClick={() => dividir([{ nome: 'Entrada', pct: 50 }, { nome: 'Conclusão do serviço', pct: 50 }])}
                      style={{ background: 'none', border: 'none', padding: '0 4px', color: '#0474f4', fontSize: 11.5, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>Dividir em etapas</button>
                  )}
                </span>
                <span style={{ textAlign: 'center', color: '#d1d5db' }}>—</span>
                <span className="vk-fp-etapa-valor">{fmtBRL_FP(Math.round((Number(d.valor) || 0) * 100) / 100)}</span>
                <span></span>
              </div>
            );
            // valor de cada linha pela posição (nome vazio enquanto digita não desalinha)
            const calc = typeof txtEtapasDoDiverso === 'function' ? txtEtapasDoDiverso({ ...d, etapasPgto: partes.map(p => ({ ...p, nome: String(p.nome || '').trim() || '—' })) }) : partes;
            const soma = Math.round(partes.reduce((s, p) => s + (Number(p.pct) || 0), 0) * 100) / 100;
            return (
              <div key={d.id} data-vk-fp-etapa-diverso={d.id} data-vk-fp-dividido="1">
                <div style={{ padding: '8px 14px 2px', fontSize: 11.5, color: '#6b7280', display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <span><b style={{ color: '#111', fontWeight: 600 }}>{d.nome}</b> · {fmtBRL_FP(Math.round((Number(d.valor) || 0) * 100) / 100)} em etapas</span>
                  <button type="button" data-vk-fp-juntar={d.id} onClick={() => dividir([])}
                    style={{ background: 'none', border: 'none', padding: 0, color: '#6b7280', fontSize: 11.5, cursor: 'pointer', fontFamily: 'inherit', textDecoration: 'underline' }}>Não dividir</button>
                </div>
                {partes.map((p, i) => (
                  <div key={i} className="vk-fp-etapa-row incluida" data-vk-fp-parte={i}>
                    <span className="vk-fp-checkbox" style={{ opacity: 0.5, cursor: 'default' }}><span className="vk-fp-checkbox-inner">✓</span></span>
                    <span>
                      <input type="text" className="vk-fp-etapa-nome" value={p.nome} placeholder="Digite o nome da etapa"
                        onChange={e => dividir(partes.map((x, j) => (j === i ? { ...x, nome: e.target.value } : x)))} />
                    </span>
                    <span style={{ textAlign: 'center', display: 'flex', justifyContent: 'center' }}>
                      <NumStepper valor={Number(p.pct) || 0} onChange={n => dividir(partes.map((x, j) => (j === i ? { ...x, pct: n } : x)))} min={0} max={100} step={1} width={28} />
                    </span>
                    <span className="vk-fp-etapa-valor">{fmtBRL_FP((calc[i] && calc[i].valor) || 0)}</span>
                    {partes.length > 1
                      ? <span className="vk-fp-etapa-rm" onClick={() => dividir(partes.filter((_, j) => j !== i))} title="Remover etapa">×</span>
                      : <span></span>}
                  </div>
                ))}
                <div style={{ padding: '4px 14px 8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <button type="button" data-vk-fp-add-parte={d.id} onClick={() => dividir([...partes, { nome: 'Nova etapa', pct: Math.max(0, Math.round((100 - soma) * 100) / 100) }])}
                    style={{ background: 'none', border: 'none', padding: 0, color: '#0474f4', fontSize: 11.5, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>+ Etapa</button>
                  <span style={{ fontSize: 11.5, fontWeight: 600, color: Math.abs(soma - 100) < 0.01 ? '#047857' : '#b45309' }}>{String(soma).replace('.', ',')}%{Math.abs(soma - 100) < 0.01 ? '' : ' — tem de somar 100%'}</span>
                </div>
              </div>
            );
          })}

          {/* Patch (Toggle Arq/Eng): esconde "+ Adicionar etapa" quando arq OFF,
              já que esse botão só cria etapas de arquitetura. */}
          {incluiArq && (
            <div style={{ padding: '8px 14px' }}>
              <button type="button" onClick={adicionarEtapa}
                style={{ width: '100%', fontSize: 11.5, color: '#6b7280', background: 'transparent', border: '1px dashed #d1d5db', borderRadius: 6, padding: 8, cursor: 'pointer', fontFamily: 'inherit' }}>
                + Adicionar etapa
              </button>
            </div>
          )}

          <div className="vk-fp-etapa-total">
            <span></span>
            <span style={{ fontWeight: 600, color: '#111', fontSize: 13 }}>Total</span>
            <span style={{ fontWeight: 600, color: '#111', fontSize: 13, textAlign: 'center' }}>{orcPctDoTotal(incluiArq, pctTotal, listaDiv)}</span>
            <span style={{ fontWeight: 700, color: '#111', fontSize: 14, textAlign: 'right' }}>{fmtBRL_FP(Math.round(valorTotal * 100) / 100)}</span>
            <span></span>
          </div>
        </div>

        {servicoDividido && typeof aoModalidadesDiverso === 'function' && (
          <label data-vk-fp-mostrar-modalidades="1" style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 16, fontSize: 13, color: '#111', cursor: 'pointer' }}>
            <input type="checkbox" checked={!soEtapasServico} onChange={e => aoModalidadesDiverso(listaDiv[0].id, e.target.checked)}
              style={{ width: 16, height: 16, margin: 0, accentColor: '#111827', cursor: 'pointer' }} />
            Oferecer também parcelamento e desconto na proposta
          </label>
        )}
        {soEtapasServico ? (
          <div data-vk-fp-so-etapas="1" style={{ marginTop: 8, marginBottom: 8, fontSize: 13, color: '#4b5563', lineHeight: 1.5 }}>
            O cliente paga nas etapas acima, sem parcelamento nem desconto.
          </div>
        ) : (
        <div style={{ marginTop: 16, marginBottom: 8, fontSize: 13, color: '#6b7280', lineHeight: 1.5 }}>
          Como o cliente pode contratar? <span style={{ color: '#9ca3af' }}>Configure as modalidades. Mostradas conforme a quantidade de etapas selecionadas.</span>
        </div>
        )}

        {/* BLOCO 1: Contratação etapa a etapa (5%/2x default).
            Aparece sempre que há ≥1 etapa marcada. Quando há SÓ 1, mostra
            resumo lateral com valor concreto. Quando há 2+, esconde resumo
            (porque o valor varia conforme qual etapa o cliente escolher). */}
        {mostraEtapaUnica && (
        <div className="vk-fp-card-completo" style={{
          background: '#fff', border: '2px solid #d1d5db',
          borderRadius: 14, overflow: 'hidden',
          display: 'flex',
          marginBottom: 12,
        }}>
          {/* Lado esquerdo: configuração */}
          <div style={{ flex: 1, padding: '14px 16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: '#111' }}>Contratação etapa a etapa</span>
              <span style={{ fontSize: 11, color: '#9ca3af' }}>(quando há 1 etapa)</span>
            </div>
            <div className="vk-fp-mod-grid" style={{ display: 'grid', gridTemplateColumns: temAntecipadoMod ? '1fr 1fr' : '1fr', gap: 16 }}>
              {temAntecipadoMod && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontSize: 12.5, color: '#6b7280', minWidth: 100 }}>Antecipado · desc.</span>
                  <NumStepper valor={descEtapa} onChange={setDescEtapa} min={0} max={100} step={1} width={28} />
                  <span style={{ fontSize: 12, color: '#6b7280' }}>%</span>
                </div>
              )}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 12.5, color: '#6b7280', minWidth: 80 }}>Parcelado</span>
                <NumStepper valor={parcEtapa} onChange={n => setParcEtapa(Math.max(1, Math.round(n)))} min={1} max={24} step={1} width={28} />
                <span style={{ fontSize: 12, color: '#6b7280' }}>×</span>
              </div>
            </div>
          </div>
          {/* Lado direito: resumo SÓ quando há 1 etapa marcada (valor concreto) */}
          {mostraResumoEtapaUnica && (
            <div style={{
              width: 200, padding: '14px 16px',
              background: '#fafbfc', borderLeft: '0.5px solid #e5e7eb',
            }}>
              <div className="vk-fp-resumo-label">Resumo</div>
              {temAntecipadoMod && (
                <div className="vk-fp-resumo-bloco">
                  <div className="vk-fp-resumo-label">Antecipado</div>
                  <div className="vk-fp-resumo-principal">{fmtBRL_FP(Math.round(etapaUnicaAnt * 100) / 100)}</div>
                  {descEtapa > 0 && (
                    <div className="vk-fp-resumo-eco">economia {fmtBRLcurto_FP(etapaUnicaEco)}</div>
                  )}
                </div>
              )}
              <div className="vk-fp-resumo-bloco">
                <div className="vk-fp-resumo-label">Parcelado</div>
                <div className="vk-fp-resumo-sub-valor">{parcEtapa}× {fmtBRL_FP(Math.round(etapaUnicaParcVal * 100) / 100)}</div>
              </div>
            </div>
          )}
        </div>
        )}

        {/* BLOCO 2: Etapas completas (10%/4x default).
            Aparece quando há ≥2 etapas marcadas. Resumo à direita. */}
        {mostraEtapasCompletas && (
        <div className="vk-fp-card-completo" style={{
          background: '#fff', border: '2px solid #d1d5db',
          borderRadius: 14, overflow: 'hidden',
          display: 'flex',
        }}>
          {/* Lado esquerdo: configuração */}
          <div style={{ flex: 1, padding: '14px 16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: '#111' }}>Etapas completas</span>
              <span style={{ fontSize: 11, color: '#9ca3af' }}>(quando há 2+ etapas)</span>
            </div>
            <div className="vk-fp-mod-grid" style={{ display: 'grid', gridTemplateColumns: temAntecipadoMod ? '1fr 1fr' : '1fr', gap: 16 }}>
              {temAntecipadoMod && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontSize: 12.5, color: '#6b7280', minWidth: 100 }}>Antecipado · desc.</span>
                  <NumStepper valor={descCompleto} onChange={setDescCompleto} min={0} max={100} step={1} width={28} />
                  <span style={{ fontSize: 12, color: '#6b7280' }}>%</span>
                </div>
              )}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 12.5, color: '#6b7280', minWidth: 80 }}>Parcelado</span>
                <NumStepper valor={parcCompleto} onChange={n => setParcCompleto(Math.max(1, Math.round(n)))} min={1} max={24} step={1} width={28} />
                <span style={{ fontSize: 12, color: '#6b7280' }}>×</span>
              </div>
            </div>
          </div>
          {/* Lado direito: resumo (igual aos cards Apenas Arq / Pacote) */}
          <div style={{
            width: 200, padding: '14px 16px',
            background: '#fafbfc', borderLeft: '0.5px solid #e5e7eb',
          }}>
            <div className="vk-fp-resumo-label">Resumo</div>
            {temAntecipadoMod && (
              <div className="vk-fp-resumo-bloco">
                <div className="vk-fp-resumo-label">Antecipado</div>
                <div className="vk-fp-resumo-principal">{fmtBRL_FP(Math.round(completoAnt * 100) / 100)}</div>
                {descCompleto > 0 && (
                  <div className="vk-fp-resumo-eco">economia {fmtBRLcurto_FP(completoEco)}</div>
                )}
              </div>
            )}
            <div className="vk-fp-resumo-bloco">
              <div className="vk-fp-resumo-label">Parcelado</div>
              <div className="vk-fp-resumo-sub-valor">{parcCompleto}× {fmtBRL_FP(Math.round((valorTotal / parcCompleto) * 100) / 100)}</div>
            </div>
          </div>
        </div>
        )}
      </div>
    );
  }

  // ── Render Tela 2 ─────────────────────────────────────────────
  return (
    <div style={S.wrap}>
      <style>{SHARED_CSS + `
        .vk-fp-card {
          display: flex; gap: 0; padding: 0;
          background: #fff; border: 2px solid #d1d5db;
          border-radius: 10px; margin-bottom: 12px; overflow: hidden;
          transition: all 0.12s;
        }
        .vk-fp-card.selected {
          border-color: #111 !important; border-width: 1.5px !important;
          background: #fafbfc !important;
        }
        .vk-fp-card.selected .vk-fp-radio { border: 6px solid #111 !important; }
        .vk-fp-radio:hover { border-color: #9ca3af; }
        .vk-fp-radio {
          flex-shrink: 0; width: 22px; height: 22px;
          border-radius: 50%; border: 1.5px solid #d1d5db;
          background: #fff; cursor: pointer; padding: 0;
          transition: all 0.12s; margin-top: 2px;
        }
        .vk-fp-num {
          padding: 4px 6px; font-size: 13px; font-weight: 500;
          border: 1px solid #d1d5db; border-radius: 5px;
          outline: none; font-family: inherit; text-align: center;
        }
        .vk-fp-num:focus { border-color: #111 !important; }
        .vk-fp-num::-webkit-inner-spin-button,
        .vk-fp-num::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
        .vk-fp-linha {
          display: grid; grid-template-columns: 130px 1fr;
          gap: 10px; align-items: center; padding: 6px 0;
        }
        .vk-fp-linha + .vk-fp-linha {
          border-top: 0.5px solid #f3f4f6; padding-top: 10px; margin-top: 4px;
        }
        .vk-fp-linha-label { font-size: 12.5px; color: #6b7280; }
        .vk-fp-linha-input { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
        .vk-fp-resumo-bloco + .vk-fp-resumo-bloco {
          padding-top: 10px; margin-top: 10px; border-top: 0.5px solid #e5e7eb;
        }
        .vk-fp-resumo-label {
          font-size: 11px; font-weight: 600; color: #6b7280;
          text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 4px;
        }
        .vk-fp-resumo-principal { font-size: 14px; font-weight: 600; color: #111; line-height: 1.3; }
        .vk-fp-resumo-eco { font-size: 11px; color: #047857; }
        .vk-fp-resumo-sub-label { font-size: 11.5px; color: #6b7280; margin-bottom: 2px; }
        .vk-fp-resumo-sub-valor { font-size: 13px; font-weight: 500; color: #111; line-height: 1.3; margin-bottom: 4px; }
        .vk-fp-etapa-row {
          display: grid; grid-template-columns: 28px 1fr 100px 110px 22px;
          gap: 8px; padding: 8px 14px;
          border-bottom: 0.5px solid #f3f4f6; align-items: center;
        }
        .vk-fp-etapa-row.eng { background: #fafbfc; }
        /* Patch 2: linha quando a etapa está EXCLUÍDA (não-incluída) — fica
           atenuada pra o usuário entender que ela não vai aparecer pro cliente. */
        .vk-fp-etapa-row:not(.incluida) {
          opacity: 0.45;
        }
        .vk-fp-etapa-row:not(.incluida) .vk-fp-etapa-nome,
        .vk-fp-etapa-row:not(.incluida) .vk-fp-etapa-pct,
        .vk-fp-etapa-row:not(.incluida) .vk-fp-etapa-valor {
          text-decoration: line-through;
          color: #9ca3af;
        }
        /* Patch 2: checkbox quadrado preto com tique branco quando marcado.
           Lógica inversa: default todas marcadas, desmarcar exclui. */
        .vk-fp-checkbox {
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 18px; height: 18px;
          border-radius: 4px;
          border: 1.5px solid #d1d5db;
          background: #fff;
          transition: all 0.12s;
          user-select: none;
          margin: 0 auto;
        }
        .vk-fp-etapa-row.incluida .vk-fp-checkbox {
          background: #111;
          border-color: #111;
        }
        .vk-fp-checkbox-inner {
          color: #fff;
          font-size: 11px;
          font-weight: 700;
          line-height: 1;
        }
        .vk-fp-checkbox:hover {
          border-color: #6b7280;
        }
        .vk-fp-etapa-row.incluida .vk-fp-checkbox:hover {
          background: #1f2937;
          border-color: #1f2937;
        }
        .vk-fp-etapa-nome {
          background: transparent; border: 0; font-size: 13px;
          font-family: inherit; color: #111; padding: 2px 4px;
          border-radius: 3px; width: 100%;
        }
        .vk-fp-etapa-nome:hover { background: #f9fafb; }
        .vk-fp-etapa-nome:focus { background: #fff; outline: 1px solid #111; }
        .vk-fp-etapa-pct {
          width: 50px; padding: 4px; font-size: 13px; font-weight: 500;
          border: 1px solid #d1d5db; border-radius: 4px;
          text-align: center; font-family: inherit; outline: none;
        }
        .vk-fp-etapa-pct:focus { border-color: #111; }
        .vk-fp-etapa-pct::-webkit-inner-spin-button,
        .vk-fp-etapa-pct::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
        .vk-fp-etapa-valor { font-size: 12.5px; text-align: right; color: #374151; }
        .vk-fp-etapa-rm {
          cursor: pointer; text-align: center;
          color: #d1d5db; user-select: none; font-size: 14px;
        }
        .vk-fp-etapa-rm:hover { color: #6b7280; }
        .vk-fp-etapa-header {
          display: grid; grid-template-columns: 28px 1fr 100px 110px 22px;
          gap: 8px; padding: 10px 14px;
          border-bottom: 1.5px solid #111; align-items: center;
        }
        .vk-fp-etapa-total {
          display: grid; grid-template-columns: 28px 1fr 100px 110px 22px;
          gap: 8px; padding: 10px 14px;
          border-top: 1.5px solid #111; align-items: center;
          background: #fafbfc;
        }

        /* ───────────────── MOBILE (≤ 640px) ───────────────── */
        @media (max-width: 640px) {
          /* 1. Cards Apenas Arq / Pacote + Etapas completas: empilhados.
             O .vk-fp-card e .vk-fp-card-completo são flex horizontal. Em mobile
             viram coluna: input em cima, resumo embaixo, com borda superior. */
          .vk-fp-card,
          .vk-fp-card-completo { flex-direction: column; }
          .vk-fp-card > div:first-child,
          .vk-fp-card-completo > div:first-child { padding: 14px 16px !important; }
          .vk-fp-card > div:last-child,
          .vk-fp-card-completo > div:last-child {
            width: 100% !important;
            border-left: none !important;
            border-top: 0.5px solid #e5e7eb !important;
            padding: 14px 16px !important;
          }
          /* Mod-grid: empilha as 2 colunas (Antecipado + Parcelado) em mobile */
          .vk-fp-mod-grid {
            grid-template-columns: 1fr !important;
            gap: 8px !important;
          }
          /* Linha forma label estreita */
          .vk-fp-linha { grid-template-columns: 110px 1fr; }
          .vk-fp-linha-label { font-size: 12px; }
          /* Compactar resumo lateral em mobile (Antecipado, Entrada+parcelas, etc.).
             Em desktop tem 10+10px de gap entre blocos; em mobile reduzo pra 6+6px
             pra evitar muito espaço vazio. */
          .vk-fp-resumo-bloco + .vk-fp-resumo-bloco {
            padding-top: 8px !important;
            margin-top: 8px !important;
          }
          /* Em mobile, blocos do resumo ficam LADO A LADO (grid 2 colunas)
             pra ocupar a largura total e evitar espaço vazio à direita.
             Quando há só 1 bloco, ocupa 100%. Borda separadora vira lateral
             (esquerda) em vez de superior. */
          .vk-fp-resumo-blocos {
            display: grid !important;
            grid-template-columns: 1fr 1fr;
            gap: 12px;
          }
          .vk-fp-resumo-bloco + .vk-fp-resumo-bloco {
            padding-top: 0 !important;
            margin-top: 0 !important;
            padding-left: 12px;
            border-top: none !important;
            border-left: 0.5px solid #e5e7eb;
          }
          /* Quando há só 1 bloco, ocupa toda a largura */
          .vk-fp-resumo-blocos > .vk-fp-resumo-bloco:only-child {
            grid-column: 1 / -1;
          }
          .vk-fp-resumo-label { margin-bottom: 2px !important; }
          .vk-fp-resumo-sub-valor { margin-bottom: 2px !important; line-height: 1.25 !important; }
          .vk-fp-resumo-sub-label { margin-bottom: 1px !important; }

          /* 2. Tabela de etapas: vira lista de cards empilhados.
             Cada linha (.vk-fp-etapa-row) deixa de ser grid horizontal e
             vira um card próprio com layout em 2 linhas:
               - Linha 1: ◉/◎ + nome (lado a lado, com gap)
               - Linha 2: NumStepper de % + valor R$ + ×remover
             Os spans originais (era grid 5 colunas) são reorganizados via
             flex-wrap. O 5º elemento (rm) flutua no canto inferior direito. */
          .vk-fp-etapa-row {
            display: grid !important;
            grid-template-columns: 28px 1fr auto;
            grid-template-rows: auto auto;
            gap: 8px 10px !important;
            padding: 12px 14px !important;
            background: #fff;
            border: 0.5px solid #e5e7eb;
            border-bottom: 0.5px solid #e5e7eb !important;
            border-radius: 8px;
            margin: 6px 0;
            align-items: center;
          }
          .vk-fp-etapa-row.eng { background: #fafbfc; }

          /* Linha 1: checkbox na col 1, nome na col 2-3 */
          .vk-fp-etapa-row > .vk-fp-checkbox {
            grid-column: 1; grid-row: 1;
            justify-self: center;
          }
          .vk-fp-etapa-row > span:nth-child(2) {
            grid-column: 2 / 4; grid-row: 1;
          }
          /* Linha 2: vazio na col 1, NumStepper de % na col 2, valor na col 3 */
          .vk-fp-etapa-row > span:nth-child(3) {
            grid-column: 2; grid-row: 2;
            text-align: left !important;
            justify-self: start;
          }
          .vk-fp-etapa-row > .vk-fp-etapa-valor {
            grid-column: 3; grid-row: 2;
            font-size: 13px;
            font-weight: 600;
          }
          .vk-fp-etapa-row > .vk-fp-etapa-rm {
            grid-column: 1; grid-row: 2;
            font-size: 16px;
            color: #d1d5db;
          }

          /* Header da tabela: oculto em mobile (cards têm seu próprio layout) */
          .vk-fp-etapa-header { display: none !important; }
          /* Total: compacto, só "Total" e valor */
          .vk-fp-etapa-total {
            display: flex !important;
            justify-content: space-between;
            padding: 12px 14px !important;
            margin-top: 10px;
            border-radius: 8px;
            border: none !important;
            border-top: 1.5px solid #111 !important;
          }
          .vk-fp-etapa-total > span:first-child,
          .vk-fp-etapa-total > span:last-child { display: none; }
          .vk-fp-etapa-total > span:nth-child(3) {
            margin-left: auto;
            margin-right: 16px;
          }
        }
      `}</style>
      <div className="vk-fp-container">
        <div style={{ marginBottom: 28 }}>
          <div style={S.cabecalhoLabel}>FORMA DE PAGAMENTO · CONFIGURAR</div>
          <div style={S.cabecalhoTitulo}>Defina os valores</div>
          <div style={S.cabecalhoSub}>
            Configure os percentuais e parcelas de cada forma marcada. Os valores ao lado mostram quanto o cliente vai pagar em cada cenário.
          </div>
          <div style={{ fontSize: 12.5, color: '#6b7280', marginTop: 8 }}>
            Você marcou: <span style={{ color: '#111', fontWeight: 500 }}>{labels}</span>
          </div>
        </div>

        {formasParaCards.length > 0 && (() => {
          // Patch (Toggle Arq/Eng): adapta os cards conforme o que está ativo.
          //   - Pacote só aparece quando AMBOS Arq e Eng estão ativos
          //   - Quando só 1 está ativo, mostra apenas o card único com o
          //     título correto ("Apenas Arquitetura" ou "Apenas Engenharia")
          //   - Esconde a explicação "Os dois cards marcados..." quando só
          //     1 card está disponível (não tem o que comparar)
          const mostraPacote = qtdPartes >= 2;
          const tituloApenas = incluiArq ? 'Apenas Arquitetura'
                             : incluiEng ? 'Apenas Engenharia'
                             : incluiMarc ? 'Apenas Marcenaria'
                             : listaDiv.length ? 'Apenas ' + listaDiv[0].nome
                             : 'Apenas Arquitetura';
          const partesPacote = [incluiArq && 'Arquitetura', incluiEng && 'Engenharia', incluiMarc && 'Marcenaria', ...listaDiv.map(d => d.nome)].filter(Boolean);
          const apenasNome = tituloApenas.replace('Apenas ', '');
          return (
            <div style={{ marginTop: 28, ...S.fadeIn }}>
              <div style={S.perguntaTitulo}>Como o cliente vai poder contratar?</div>
              {mostraPacote && (
                <div style={S.perguntaSub}>
                  <strong style={{ color: '#111' }}>Os dois cards marcados</strong> = cliente escolhe contratar só {apenasNome} ou o pacote completo.
                  <div style={{ marginTop: 4 }}>
                    <strong style={{ color: '#111' }}>Só Pacote marcado</strong> = cliente só pode contratar {partesPacote.join(' + ')} juntos.
                  </div>
                </div>
              )}
              {renderCardContratacao('arq', tituloApenas)}
              {mostraPacote && (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, margin: '8px 0', fontSize: 11, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: '0.1em', fontWeight: 500 }}>
                    <span style={{ flex: 1, height: 0, borderTop: '0.5px solid #e5e7eb' }}></span>
                    <span>ou</span>
                    <span style={{ flex: 1, height: 0, borderTop: '0.5px solid #e5e7eb' }}></span>
                  </div>
                  {renderCardContratacao('pac', 'Pacote ' + [incluiArq && 'Arq', incluiEng && 'Eng', incluiMarc && 'Marcenaria', ...listaDiv.map(d => d.nome)].filter(Boolean).join(' + '))}
                </>
              )}
            </div>
          );
        })()}

        {temEtapa && renderSecaoEtapa()}

        {erroValidacao && (
          <div style={{ marginTop: 16, padding: '10px 12px', background: '#fef2f2', border: '0.5px solid #fecaca', borderRadius: 6, fontSize: 12, color: '#991b1b' }}>
            {erroValidacao}
          </div>
        )}

        <div style={{ display: 'flex', gap: 8, marginTop: 32 }}>
          <button type="button" style={S.btnSecondary} onClick={() => setSubTela('selecao')}>← Voltar</button>
          <button type="button" data-tutorial-id="botao-continuar-proposta" style={{ ...S.btnPrimary, flex: 1 }} onClick={() => {
            // Validação: pelo menos uma forma deve ter contratação selecionada
            if (formasParaCards.length > 0 && contratacoesSelecionadas.length === 0) {
              setErroValidacao('Selecione ao menos uma forma de contratação (Apenas Arquitetura ou Pacote).');
              return;
            }
            if (temEtapa && divisaoErrada) {
              setErroValidacao(`As etapas de ${divisaoErrada.nome} têm de somar 100%.`);
              return;
            }
            // Patch 1: validação de modalidadesEtapa removida — agora as 2
            // modalidades sempre estão configuradas e o Preview decide qual
            // mostrar dinamicamente baseado em quantas etapas selecionadas.
            setErroValidacao('');
            onContinuar();
          }}>
            Continuar para proposta →
          </button>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// ESCOLHA DE MODELO DE ORÇAMENTO — carrossel com preview real
// ═══════════════════════════════════════════════════════════════
// Tela de seleção entre os templates visuais. Cada slide renderiza
// o ModeloComponente REAL com lockEdicao=true, mostrando a proposta
// completa (sem quebra de páginas) num container scrollável.
// Setas laterais navegam entre os modelos. Botão "Usar este modelo"
// confirma a escolha.
function EscolhaModeloOrcamento({ data, escritorio, onVoltar, onSelecionar }) {
  const templates = (typeof TEMPLATES_PROPOSTA !== "undefined" ? TEMPLATES_PROPOSTA : []);
  const [idx, setIdx] = useState(0);
  const tplAtual = templates[idx] || templates[0];
  const ModeloComponente = (typeof getModeloOrcamento !== "undefined")
    ? getModeloOrcamento(escritorio?.modelo_default)
    : null;
  const previewData = { ...data, templateId: tplAtual?.id };

  function ir(delta) {
    setIdx(i => (i + delta + templates.length) % templates.length);
  }

  const setaBtn = (lado) => ({
    position: "absolute", top: "50%", transform: "translateY(-50%)",
    [lado]: 16, zIndex: 5,
    width: 44, height: 44, borderRadius: "50%",
    background: "#fff", border: "2px solid #d1d5db",
    boxShadow: "0 6px 16px rgba(0,0,0,0.12)",
    display: "flex", alignItems: "center", justifyContent: "center",
    cursor: "pointer", fontSize: 18, fontFamily: "inherit", color: "#262421",
  });

  return (
    <div style={{
      background: "#fafaf7", minHeight: "100vh",
      padding: "32px 24px",
      fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
      display: "flex", flexDirection: "column", alignItems: "center",
    }}>
      {/* Header */}
      <div style={{ maxWidth: 1080, width: "100%", marginBottom: 16, textAlign: "center" }}>
        <div style={{
          fontSize: 11, fontWeight: 600, color: "#9ca3af",
          textTransform: "uppercase", letterSpacing: 1.6, marginBottom: 6,
        }}>Modelo de orçamento</div>
        <h1 style={{
          fontSize: 26, fontWeight: 500, letterSpacing: "-0.022em",
          lineHeight: 1.2, margin: 0, color: "#262421",
        }}>Escolha o modelo da proposta</h1>
        <p style={{
          fontSize: 14, color: "#6b7280",
          lineHeight: 1.55, marginTop: 8, marginBottom: 0,
        }}>Use as setas pra ver os modelos disponíveis e clique em "Usar este modelo".</p>
      </div>

      {/* Carrossel: setas + slot com modelo renderizado */}
      <div style={{
        position: "relative", width: "100%", maxWidth: 1080,
        marginTop: 8,
      }}>
        {templates.length > 1 && (
          <button type="button"
            data-tutorial-id="modelo-seta-esquerda"
            onClick={() => ir(-1)}
            aria-label="Anterior"
            style={setaBtn("left")}>‹</button>
        )}
        {templates.length > 1 && (
          <button type="button"
            data-tutorial-id="modelo-seta-direita"
            onClick={() => ir(1)}
            aria-label="Próximo"
            style={setaBtn("right")}>›</button>
        )}

        <div data-tutorial-id="modelo-preview-container" style={{
          background: "#fff",
          border: "2px solid #d1d5db", borderRadius: 16,
          height: "62vh", overflow: "auto",
          boxShadow: "0 18px 40px rgba(0,0,0,0.08)",
        }}>
          {ModeloComponente ? (
            // Wrapper aplica zoom out 50% — modelo renderiza em tamanho real
            // mas é exibido em 50% (transform: scale 0.5). width: 200% pra
            // ocupar a largura visual total do container apesar do scale.
            <div style={{
              transform: "scale(0.5)",
              transformOrigin: "top left",
              width: "200%",
            }}>
              <ModeloComponente
                key={tplAtual?.id}
                data={previewData}
                escritorio={escritorio}
                onVoltar={() => {}}
                onSalvarProposta={() => {}}
                propostaReadOnly={true}
                propostaSnapshot={null}
                lockEdicao={true}
              />
            </div>
          ) : (
            <div style={{ padding: 40, textAlign: "center", color: "#9ca3af" }}>
              Modelo não disponível.
            </div>
          )}
        </div>
      </div>

      {/* Footer: nome do modelo + indicador + botão */}
      <div style={{
        maxWidth: 1080, width: "100%", marginTop: 18,
        display: "flex", alignItems: "center", justifyContent: "space-between",
        gap: 16, flexWrap: "wrap",
      }}>
        <button type="button" onClick={onVoltar} style={{
          background: "transparent", color: "#6b7280",
          border: "2px solid #d1d5db", borderRadius: 12,
          padding: "10px 16px", fontSize: 13, fontWeight: 500,
          cursor: "pointer", fontFamily: "inherit",
        }}>← Voltar</button>

        <div style={{ textAlign: "center", flex: 1 }}>
          <div style={{ fontSize: 16, fontWeight: 600, color: "#262421" }}>{tplAtual?.label}</div>
          <div style={{ fontSize: 12.5, color: "#6b7280", marginTop: 2 }}>{tplAtual?.desc}</div>
          <div style={{ display: "inline-flex", gap: 6, marginTop: 8 }}>
            {templates.map((_, i) => (
              <span key={i} style={{
                width: 7, height: 7, borderRadius: "50%",
                background: i === idx ? "#262421" : "#d1d5db",
                transition: "background 0.15s",
              }} />
            ))}
          </div>
        </div>

        <button type="button"
          data-tutorial-id="modelo-usar"
          onClick={() => onSelecionar(tplAtual.id)}
          style={{
            background: "#262421", color: "#fff",
            border: "1px solid #111", borderRadius: 12,
            padding: "10px 20px", fontSize: 13, fontWeight: 600,
            cursor: "pointer", fontFamily: "inherit",
          }}>Usar este modelo →</button>
      </div>
    </div>
  );
}

// O passo a passo do orçamento, no topo de cada tela: onde se está, o que
// cada etapa tem em aberto. Volta-se a qualquer etapa já feita; para frente
// é pelo botão da própria tela (é ele que confere o que a etapa precisa).
function EtapasDoOrcamento({ atual, checks, aoIr, centro }) {
  const etapas = orcEtapasDaConferencia(checks);
  return (
    <nav aria-label="Etapas do orçamento" data-vk-etapas-orcamento="1" className="no-print"
      style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 8, maxWidth: centro ? 1100 : 1140, margin: centro ? "0 auto 16px" : "0 0 16px" }}>
      {etapas.map((e) => {
        const ativa = e.n === atual;
        const feita = e.n < atual && !e.bloqueios;
        const pode = e.n < atual && !!aoIr;
        const status = e.bloqueios ? (e.bloqueios === 1 ? "falta 1" : `faltam ${e.bloqueios}`)
          : e.n > atual ? "a seguir" : e.avisos ? `ok · ${e.avisos} aviso${e.avisos > 1 ? "s" : ""}` : (ativa ? "em andamento" : "ok");
        const cor = e.bloqueios && e.n <= atual ? "#b45309" : feita ? "#15803d" : "#6b7280";
        return (
          <button key={e.n} type="button" data-vk-etapa-orc={e.n} aria-current={ativa ? "step" : undefined} disabled={!pode && !ativa}
            onClick={() => { if (pode) aoIr(e.n); }}
            style={{ display: "flex", gap: 10, alignItems: "center", padding: "9px 12px", minHeight: 50, borderRadius: 12, fontFamily: "inherit",
              textAlign: "left", cursor: pode ? "pointer" : "default", background: ativa ? "#fff" : "#f8fafc",
              border: ativa ? "2px solid #0474f4" : "1px solid rgba(38,36,33,0.12)", opacity: e.n > atual ? 0.75 : 1 }}>
            <span aria-hidden="true" style={{ flex: "0 0 26px", width: 26, height: 26, borderRadius: 999, display: "inline-flex", alignItems: "center",
              justifyContent: "center", fontSize: 12.5, fontWeight: 700,
              background: feita ? "#15803d" : ativa ? "#0474f4" : "#e5e7eb", color: feita || ativa ? "#fff" : "#374151" }}>{feita ? "✓" : e.n}</span>
            <span style={{ display: "grid", gap: 1, minWidth: 0 }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>{e.nome}</span>
              <span style={{ fontSize: 11.5, color: cor, fontWeight: 500 }}>{status}</span>
            </span>
          </button>
        );
      })}
    </nav>
  );
}
// A conferência: cada item com o que falta e o caminho para resolver.
function ConferenciaDoOrcamento({ checks, atual, aoIr, titulo, so, soPendentes }) {
  const todos = (checks || []).filter((c) => !so || so.indexOf(c.etapa) >= 0);
  // na última etapa, só o que falta: o resto já foi conferido no caminho
  const lista = soPendentes ? todos.filter((c) => !c.ok) : todos;
  const bloq = todos.filter((c) => c.bloqueia && !c.ok).length;
  const avisos = todos.filter((c) => !c.bloqueia && !c.ok).length;
  return (
    <div data-vk-conferencia-orcamento="1" className="no-print"
      style={{ background: "#fff", border: "1px solid rgba(38,36,33,0.12)", borderRadius: 14, padding: 14, display: "grid", gap: 4 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline", marginBottom: 2 }}>
        <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: 0.6, textTransform: "uppercase", color: "#4b5563" }}>{titulo || "Conferência"}</span>
        <span style={{ fontSize: 12, fontWeight: 600, color: bloq ? "#b45309" : "#15803d" }}>
          {bloq ? `${bloq} bloqueio${bloq > 1 ? "s" : ""}${avisos ? ` · ${avisos} aviso${avisos > 1 ? "s" : ""}` : ""}` : avisos ? `pronto · ${avisos} aviso${avisos > 1 ? "s" : ""}` : "tudo certo"}
        </span>
      </div>
      {soPendentes && (
        <div style={{ fontSize: 12, color: "#15803d" }}>✓ {todos.length - lista.length} de {todos.length} itens conferidos</div>
      )}
      {lista.map((c) => (
        <div key={c.id} data-vk-check-orc={c.id} data-vk-ok={c.ok ? "1" : "0"}
          style={{ display: "flex", gap: 9, alignItems: "flex-start", padding: "6px 0", borderTop: "1px solid #f1f3f5" }}>
          <span aria-hidden="true" style={{ flex: "0 0 22px", width: 22, height: 22, borderRadius: 999, display: "inline-flex", alignItems: "center",
            justifyContent: "center", fontSize: 11.5, fontWeight: 700,
            background: c.ok ? "#dcfce7" : c.bloqueia ? "#ffedd5" : "#eef0f3", color: c.ok ? "#166534" : c.bloqueia ? "#9a3412" : "#374151" }}>
            {c.ok ? "✓" : c.bloqueia ? "!" : "·"}</span>
          <span style={{ flex: 1, minWidth: 0, display: "grid", gap: 1 }}>
            <span style={{ fontSize: 13, color: "#111827" }}>{c.texto}</span>
            <span style={{ fontSize: 11, color: "#6b7280" }}>{c.ok ? "ok" : (c.bloqueia ? "bloqueia o PDF" : "aviso") + " · etapa " + c.etapa}</span>
          </span>
          {!c.ok && aoIr && c.etapa < atual && (
            <button type="button" onClick={() => aoIr(c.etapa)}
              style={{ background: "none", border: "none", color: "#0474f4", fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", minHeight: 32 }}>
              Resolver</button>
          )}
        </div>
      ))}
    </div>
  );
}

function FormOrcamentoProjetoTeste({ onSalvar, orcBase, clienteNome, clienteWA, onVoltar, modoVer, modoAbertura, escritorio, usuario, cub }) {
  // Normaliza escritorio (defaults vazios se algo faltar)
  const esc = escritorio || {};
  // Primeiro responsável técnico serve como responsável padrão na proposta.
  // Se o escritório tiver vários, o master/admin ajusta o texto do PDF via
  // edição inline do "responsavelEdit" / "cauEdit" no PropostaPreview.
  const _respPrimeiro = (esc.responsaveis && esc.responsaveis.length > 0) ? esc.responsaveis[0] : null;
  const [referencia,   setReferencia]   = useState(orcBase?.referencia  || "");
  const [tipoObra,     setTipoObra]     = useState(orcBase?.subtipo     || null);
  const [tipoProjeto,  setTipoProjeto]  = useState(orcBase?.tipo        || null);
  const [padrao,       setPadrao]       = useState(orcBase?.padrao      || null);
  const [tipologia,    setTipologia]    = useState(orcBase?.tipologia   || null);
  const [tamanho,      setTamanho]      = useState(orcBase?.tamanho     || null);
  // Etapa que o usuário clicou pra editar (popover inline na trilha)
  const [etapaEditando, setEtapaEditando] = useState(null);
  // Opção que está sendo "escolhida" no momento (anima is-chosen + is-fading)
  const [opcaoEscolhida, setOpcaoEscolhida] = useState(null);
  // Índice da opção destacada via teclado (setas) — null = nenhum
  const [opcaoFocada, setOpcaoFocada] = useState(null);
  // Texto temporário do input de referência (commit no Enter/blur)
  const [referenciaTemp, setReferenciaTemp] = useState(orcBase?.referencia || "");
  // Flag: usuário está editando a referência inline (abaixo do nome do cliente)
  const [editandoRefInline, setEditandoRefInline] = useState(false);
  // Trilha horizontal: { key, top, left } da etapa com dropdown aberto (position fixed)
  const [trilhaHPop, setTrilhaHPop] = useState(null);
  // Índice da opção destacada via teclado no popover da trilha horizontal
  const [trilhaHPopFocada, setTrilhaHPopFocada] = useState(null);
  // Abre preview automaticamente quando:
  // - modoVer é true (legado)
  // - modoAbertura === "ver" ou "verProposta" (novo fluxo) E tem orçamento existente
  const temPropostaSalva = orcBase?.propostas && orcBase.propostas.length > 0;
  const abrirDiretoNoPreview = (modoVer || modoAbertura === "ver" || modoAbertura === "verProposta") && orcBase;
  const propostaReadOnlyForce = modoAbertura === "verProposta";
  const [propostaData,  setPropostaData]  = useState(abrirDiretoNoPreview ? {
    tipoProjeto: orcBase.tipo, tipoObra: orcBase.subtipo, padrao: orcBase.padrao,
    tipologia: orcBase.tipologia, tamanho: orcBase.tamanho,
    clienteNome, referencia: orcBase.referencia || "",
    comodos: orcBase.comodos || [],
    calculo: orcBase.resultado || {},
    tipoPgto: orcBase.tipoPgto || "padrao",
    temImposto: orcBase.temImposto || false,
    aliqImp: orcBase.aliqImp || 16,
    descArq: orcBase.descArq ?? 5, parcArq: orcBase.parcArq || 3,
    descPacote: orcBase.descPacote ?? 10, parcPacote: orcBase.parcPacote || 4,
    descEtCtrt: orcBase.descEtCtrt ?? 5, parcEtCtrt: orcBase.parcEtCtrt || 2,
    descPacCtrt: orcBase.descPacCtrt ?? 15, parcPacCtrt: orcBase.parcPacCtrt || 8,
    etapasPct: orcBase.etapasPct || [],
    totSI: orcBase.totSI || 0, totCI: orcBase.totCI || 0, impostoV: orcBase.impostoV || 0,
    incluiArq: orcBase.incluiArq !== false,
    incluiEng: orcBase.incluiEng !== false,
    incluiMarcenaria: orcBase.incluiMarcenaria || false,
    diversos: Array.isArray(orcBase.diversos) ? orcBase.diversos : [],
    grupoQtds: orcBase.grupoQtds || null,
    resumoDescritivo: orcBase.resumoDescritivo || "",
    escritorio: esc, // Escritório também no modo "ver proposta"
  } : null);
  const [tipoPgto,      setTipoPgto]      = useState(orcBase?.tipoPgto    || "padrao");
  const [temImposto,    setTemImposto]    = useState(orcBase?.temImposto  || false);
  const [aliqImp,       setAliqImp]       = useState(orcBase?.aliqImp     || 16);
  // `??` e não `||` nos descontos e na entrada: 0% é escolha válida e,
  // com `||`, voltava 5/10/15/50% ao reabrir o orçamento.
  const [descArq,       setDescArq]       = useState(orcBase?.descArq     ?? 5);
  const [parcArq,       setParcArq]       = useState(orcBase?.parcArq     || 3);
  const [descPacote,    setDescPacote]    = useState(orcBase?.descPacote  ?? 10);
  const [parcPacote,    setParcPacote]    = useState(orcBase?.parcPacote  || 4);
  // Por etapa — Patch 1: nomenclatura nova (semântica clara).
  //   descEtCtrt/parcEtCtrt = "Contratação etapa a etapa" (cliente contrata 1 de cada vez)
  //   descPacCtrt/parcPacCtrt = "Etapas completas" (cliente contrata todas juntas)
  // Defaults: 5%/2x pra etapa a etapa, 10%/4x pra etapas completas.
  const [descEtCtrt,    setDescEtCtrt]    = useState(orcBase?.descEtCtrt  ?? 5);
  const [parcEtCtrt,    setParcEtCtrt]    = useState(orcBase?.parcEtCtrt  || 2);
  const [descPacCtrt,   setDescPacCtrt]   = useState(orcBase?.descPacCtrt ?? 10);
  const [parcPacCtrt,   setParcPacCtrt]   = useState(orcBase?.parcPacCtrt || 4);
  // Entrada + final (introduzido na Etapa 5 / Deploy 2). entArq/entPac são o
  // % de entrada; o restante (100 - entArq) é pago no final, na entrega.
  const [entArq,        setEntArq]        = useState(orcBase?.entArq      ?? 50);
  const [entPac,        setEntPac]        = useState(orcBase?.entPac      ?? 40);
  const [etapasPct, setEtapasPct] = useState(orcBase?.etapasPct || [
    { id:1, nome:"Estudo de Viabilidade",  pct:10 },
    { id:2, nome:"Estudo Preliminar",      pct:40 },
    { id:3, nome:"Aprovação na Prefeitura",pct:12 },
    { id:4, nome:"Projeto Executivo",      pct:38 },
  ]);
  const [editandoVagas, setEditandoVagas] = useState(false);
  const [qtdRep, setQtdRep] = useState(orcBase?.repeticao ? (orcBase?.nUnidades || 2) : 0);
  // Vagas por unidade — só o empreendimento usa. A garagem dele não é cômodo
  // da unidade: é área própria, que sai daqui.
  const [vagasPorUnidade, setVagasPorUnidade] = useState(orcBase?.vagasPorUnidade || 0);
  // Pavimentos — decide o CUB: até 4 é PP-4, acima é R-8.
  const [qtdPavimentos, setQtdPavimentos] = useState(orcBase?.qtdPavimentos || 0);
  const [editandoPav, setEditandoPav] = useState(false);
  const [editandoRep, setEditandoRep] = useState(false);
  const [editandoAliq, setEditandoAliq] = useState(false);
  const [editandoGrupoQtd, setEditandoGrupoQtd] = useState(null); // guarda o nome do grupo que está com input aberto
  // etapasIsoladas: Set de IDs INCLUÍDAS na proposta. Lógica interna preservada
  // (downstream depende disso). Default: vazio = significava "todas" no código antigo.
  // A UI nova mostra todas marcadas por default e o usuário desmarca pra excluir,
  // mas internamente convertemos pra esse Set "incluídas" mantido pelo código existente.
  const [etapasIsoladas, setEtapasIsoladas] = useState(new Set(orcBase?.etapasIsoladas || []));
  const [incluiArq,        setIncluiArq]        = useState(orcBase?.incluiArq        !== false);
  const [incluiEng,        setIncluiEng]        = useState(orcBase?.incluiEng        !== false);
  const [incluiMarcenaria, setIncluiMarcenaria] = useState(orcBase?.incluiMarcenaria || false);
  // Serviços diversos (botão "Diversos"): [{ id, nome, valor, objetivo, itens, entregaveis, obs, prazo }]
  const [diversos, setDiversos] = useState(Array.isArray(orcBase?.diversos) ? orcBase.diversos : []);
  // Divide um serviço diverso (ou o conjunto de "um valor só") em etapas de
  // pagamento: [{ nome, pct }]. Lista vazia tira a divisão.
  const dividirDiversoPgto = (id, partes) => setDiversos(ds => {
    // o nome fica como digitado (espaços inclusive); quem usa a etapa é que limpa
    const lim = (partes || []).filter(p => p && typeof p === "object").map(p => ({ nome: String(p.nome == null ? "" : p.nome), pct: Math.round((Number(p.pct) || 0) * 100) / 100 }));
    const poe = (x) => { const { etapasPgto, mostrarModalidades, ...r } = x; return lim.length ? { ...r, etapasPgto: lim, ...(mostrarModalidades ? { mostrarModalidades } : {}) } : r; };
    const tira = (x) => { const { etapasPgto, mostrarModalidades, ...r } = x; return r; };
    if (id === "conjunto") { let feito = false; return (ds || []).map(x => { if (!x || !x.valorUnico) return x; if (!feito) { feito = true; return poe(x); } return tira(x); }); }
    return (ds || []).map(x => (x && x.id === id ? poe(x) : x));
  });
  // Serviço dividido em etapas: oferecer também parcelamento e desconto (padrão: não)
  const modalidadesDiversoPgto = (id, mostrar) => setDiversos(ds => {
    const muda = (x) => { const { mostrarModalidades, ...r } = x; return mostrar ? { ...r, mostrarModalidades: true } : r; };
    if (id === "conjunto") { const i = (ds || []).findIndex(x => x && x.valorUnico && Array.isArray(x.etapasPgto) && x.etapasPgto.length); return (ds || []).map((x, j) => (j === i ? muda(x) : x)); }
    return (ds || []).map(x => (x && x.id === id ? muda(x) : x));
  });
  const [modalDiversos, setModalDiversos] = useState(false);
  const diversosValidos = txtDiversosDe({ diversos });

  // ─── Etapa 5: Forma de Pagamento (Deploy 2) ───
  // formasSelecionadas: quais formas o usuário marcou (na Tela 1 da Etapa 5)
  //   Ex: ["antecipado", "parcelas"]
  // contratacoesSelecionadas: cards Apenas Arq/Pacote marcados (na Tela 2)
  //   Ex: ["arq", "pac"]
  // etapaPagamentoConfirmada: flag de navegação. false = mostra EtapaFormaPagamento;
  //   true = mostra PropostaPreview. Reabertura de proposta antiga começa em false
  //   (sempre passa pela Etapa 5, conforme decisão de UX).
  const [formasSelecionadas,      setFormasSelecionadas]      = useState(orcBase?.formaPagamento?.formas        || []);
  const [contratacoesSelecionadas,setContratacoesSelecionadas]= useState(orcBase?.formaPagamento?.contratacoes  || ["arq", "pac"]);
  // Modalidades do "Por etapa" — ambas começam marcadas. Usuário pode desmarcar
  // se quiser oferecer só pacote completo (mod 1 desmarcada) ou só contratação
  // por etapa individual (mod 2 desmarcada).
  const [modalidadesEtapa, setModalidadesEtapa] = useState(orcBase?.formaPagamento?.modalidadesEtapa || ["mod1", "mod2"]);
  const [etapaPagamentoConfirmada, setEtapaPagamentoConfirmada] = useState(false);
  // Template de Edição (Fase 4): tela intermediária entre Forma de Pagamento
  // e Preview, onde o usuário ajusta os textos livres da proposta.
  // Inicializa como TRUE em modo read-only (verProposta) — usuário só está
  // visualizando uma proposta salva, não precisa editar template.
  const [templateEdicaoConfirmada, setTemplateEdicaoConfirmada] = useState(propostaReadOnlyForce);
  // Textos editados no Template de Edição. Persistem no propostaData pra
  // alimentar o modelo escolhido (Fase 5+ vai consumir esses textos no
  // render). Apresentacao/escopo/observacoes começam vazios e são
  // preenchidos com defaults dentro do TemplateEdicao.
  const [templateTextos, setTemplateTextos] = useState(orcBase?.template?.textos || null);
  // Valores do Template de Edição (Fase 6b) — R$ Arq e Eng com recálculo
  // inline. Quando preenchidos, têm prioridade sobre arqEdit/engEdit do
  // modelo (que ficam só como fallback pro fluxo antigo).
  const [templateValores, setTemplateValores] = useState(orcBase?.template?.valores || null);
  // Estrutura editada no Template (Fase 6d.1) — modo, formas, contratacoes,
  // modalidadesEtapa. Quando preenchido, vence sobre data.tipoPgto / data.formaPagamento.
  const [templateFormaPagamento, setTemplateFormaPagamento] = useState(orcBase?.template?.formaPagamento || null);
  // Modelo de orçamento escolhido (Fase 6e) — id do template visual.
  // Persistido em orcBase.templateId (snapshot) ou começa null (mostra tela
  // de escolha). Pulado em modo read-only ou quando já foi escolhido antes.
  const [modeloEscolhido, setModeloEscolhido] = useState(orcBase?.templateId || null);
  // Edição do orçamento completo (textos e valores): só pelo botão Editar
  // da proposta gerada, numa janela por cima dela.
  const [editandoTudo, setEditandoTudo] = useState(false);
  // previewRemountKey: incrementa a cada vez que o usuário sai da Etapa 5 pra
  // o Preview. Isso força o React a remontar o PropostaPreview (e seus
  // useState internos), garantindo que valores stale não persistam quando o
  // usuário muda algo na Etapa 5 e volta pro Preview.
  const [previewRemountKey, setPreviewRemountKey] = useState(0);

  useEffect(() => {
    if (!orcBase) return;
    // Ativa flag para evitar que useEffect de grupoParams sobrescreva durante sincronização
    sincronizandoOrcBase.current = true;
    if (orcBase.referencia  !== undefined) { setReferencia(orcBase.referencia || ""); setReferenciaTemp(orcBase.referencia || ""); }
    if (orcBase.subtipo     !== undefined) setTipoObra(orcBase.subtipo);
    if (orcBase.tipo        !== undefined) setTipoProjeto(orcBase.tipo);
    if (orcBase.padrao      !== undefined) setPadrao(orcBase.padrao);
    if (orcBase.tipologia   !== undefined) setTipologia(orcBase.tipologia);
    if (orcBase.tamanho     !== undefined) setTamanho(orcBase.tamanho);
    if (orcBase.comodos)     setQtds(Object.fromEntries(orcBase.comodos.map(c => [c.nome, c.qtd])));
    if (orcBase.repeticao   !== undefined) setQtdRep(orcBase.repeticao ? (orcBase.nUnidades || 2) : 0);
    if (orcBase.vagasPorUnidade !== undefined) setVagasPorUnidade(orcBase.vagasPorUnidade || 0);
    if (orcBase.qtdPavimentos !== undefined) setQtdPavimentos(orcBase.qtdPavimentos || 0);
    if (orcBase.tipoPgto    !== undefined) setTipoPgto(orcBase.tipoPgto);
    if (orcBase.temImposto  !== undefined) setTemImposto(orcBase.temImposto);
    if (orcBase.aliqImp     !== undefined) setAliqImp(orcBase.aliqImp);
    if (orcBase.etapasPct   !== undefined) setEtapasPct((orcBase.etapasPct || []).filter(e => e.id !== 5));
    if (orcBase.descArq     !== undefined) setDescArq(orcBase.descArq);
    if (orcBase.parcArq     !== undefined) setParcArq(orcBase.parcArq);
    if (orcBase.descPacote  !== undefined) setDescPacote(orcBase.descPacote);
    if (orcBase.parcPacote  !== undefined) setParcPacote(orcBase.parcPacote);
    if (orcBase.descEtCtrt  !== undefined) setDescEtCtrt(orcBase.descEtCtrt);
    if (orcBase.parcEtCtrt  !== undefined) setParcEtCtrt(orcBase.parcEtCtrt);
    if (orcBase.descPacCtrt !== undefined) setDescPacCtrt(orcBase.descPacCtrt);
    if (orcBase.parcPacCtrt !== undefined) setParcPacCtrt(orcBase.parcPacCtrt);
    if (orcBase.grupoQtds   !== undefined) setGrupoQtds(orcBase.grupoQtds || { "Por Loja":0, "Espaço Âncora":0, "Áreas Comuns":0, "Por Apartamento":0, "Galpao":0 });
    if (orcBase.etapasIsoladas !== undefined) setEtapasIsoladas(new Set(orcBase.etapasIsoladas || []));
    if (orcBase.grupoParams  !== undefined && orcBase.grupoParams) setGrupoParams(orcBase.grupoParams);
    // Desativa flag no próximo tick, após todos os estados terem sido setados
    setTimeout(() => { sincronizandoOrcBase.current = false; }, 0);
  }, [orcBase?.id]);

  const GRUPOS_COMERCIAIS = ["Por Loja","Espaço Âncora","Áreas Comuns","Por Apartamento","Galpao"];
  const [grupoParams, setGrupoParams] = useState(() => {
    const init = {};
    const p  = orcBase?.padrao    || "Médio";
    const ti = orcBase?.tipologia || "Térreo";
    const ta = orcBase?.tamanho   || "Médio";
    GRUPOS_COMERCIAIS.forEach(g => { init[g] = { padrao:p, tipologia:ti, tamanho:ta }; });
    return init;
  });
  const [abertoGrupo, setAbertoGrupo] = useState(null);

  // Ref para evitar que a sincronização do orcBase dispare o useEffect de grupoParams
  const sincronizandoOrcBase = useRef(false);
  // Ref para controlar timeout de fechamento do dropdown por hover
  const hoverCloseRef = useRef(null);

  useEffect(() => {
    if (!padrao && !tipologia && !tamanho) return;
    if (sincronizandoOrcBase.current) return; // não sobrescreve durante carregamento do orcBase
    setGrupoParams(prev => {
      const next = {};
      GRUPOS_COMERCIAIS.forEach(g => {
        next[g] = {
          padrao:   padrao   || prev[g]?.padrao   || "Médio",
          tipologia: tipologia || prev[g]?.tipologia || "Térreo",
          tamanho:  tamanho  || prev[g]?.tamanho  || "Médio",
        };
      });
      return next;
    });
  }, [padrao, tipologia, tamanho]);

  function setGrupoParam(grupo, key, val) {
    setGrupoParams(prev => ({ ...prev, [grupo]: { ...prev[grupo], [key]: val } }));
    setAbertoGrupo(null);
  }
  const isComercial = tipoProjeto === "Conj. Comercial" || tipoProjeto === "Galpão";
  const [grupoQtds, setGrupoQtds] = useState(orcBase?.grupoQtds || {
    "Por Loja": 0, "Espaço Âncora": 0, "Áreas Comuns": 0, "Por Apartamento": 0, "Galpao": 0,
  });

  function setGrupoQtd(grupo, delta) {
    setGrupoQtds(prev => ({ ...prev, [grupo]: Math.max(0, (prev[grupo] || 0) + delta) }));
  }

  function tipoParaConfig(tp) {
    if (tp === "Clínica")          return "Clínica";
    if (tp === "Conj. Comercial")  return "Comercial";
    if (tp === "Galpão")           return "Galpao";
    return tp || "Residencial";
  }

  const configAtual = useMemo(() => {
    if (!tipoProjeto) return null;
    return getComodosConfig(tipoParaConfig(tipoProjeto));
  }, [tipoProjeto]);

  const [qtds, setQtds] = useState(() => {
    if (!orcBase?.comodos) return {};
    return Object.fromEntries(orcBase.comodos.map(c => [c.nome, c.qtd]));
  });
  // Cômodos que o usuário já interagiu — mesmo com qty=0, ficam em "escolhidos".
  // Ao zerar via clique no botão "0", o cômodo permanece visível (com qty=0).
  // Só sai dos escolhidos ao clicar no chip ou no ✕.
  const [comodosTocados, setComodosTocados] = useState(() => {
    if (!orcBase?.comodos) return new Set();
    return new Set(orcBase.comodos.filter(c => c.qtd > 0).map(c => c.nome));
  });

  const isEdicao = useRef(!!orcBase?.comodos?.length);
  useEffect(() => {
    if (isEdicao.current) { isEdicao.current = false; return; }
    setQtds({});
    setComodosTocados(new Set());
  }, [tipoProjeto]);

  // Térreo ↔ Sobrado: no preço do projeto, o que separa os dois é a escada —
  // um cômodo com área e índice próprios, que só existe no sobrado (no térreo
  // o grupo "Outros" nem aparece). Trocar a tipologia põe ou tira a escada;
  // antes ficava tudo igual e o preço não mudava. Abrir um orçamento salvo
  // não mexe em nada (a tipologia vem do cadastro, não de uma troca).
  const tipologiaAnterior = useRef(tipologia);
  useEffect(() => {
    const antes = tipologiaAnterior.current;
    tipologiaAnterior.current = tipologia;
    if (antes === tipologia || !tipologia) return;
    if (sincronizandoOrcBase.current) return;
    const grupos = configAtual && configAtual.grupos;
    if (!grupos || !(grupos.Outros || []).includes("Escada")) return;
    const terrea = tipologia === "Térreo" || tipologia === "Térrea";
    if (!terrea) {
      setQtds((p) => ((p.Escada || 0) > 0 ? p : { ...p, Escada: 1 }));
      setComodosTocados((p) => { if (p.has("Escada")) return p; const n = new Set(p); n.add("Escada"); return n; });
    } else {
      setQtds((p) => ((p.Escada || 0) > 0 ? { ...p, Escada: 0 } : p));
      setComodosTocados((p) => { if (!p.has("Escada")) return p; const n = new Set(p); n.delete("Escada"); return n; });
    }
  }, [tipologia]);

  // Tutorial Beta — expõe setters do form via window pra o tutorial
  // injetar cômodos com animação visual (popup abre, número aparece).
  // Setters de useState são estáveis entre renders, dá pra usar com [] deps.
  // setComodoAberto é definido mais abaixo (function declaration hoist).
  useEffect(() => {
    window.__vkOrc = {
      setQtds: (novoMap) => {
        setQtds(novoMap || {});
        setComodosTocados(new Set(Object.entries(novoMap || {}).filter(([,q]) => q > 0).map(([n]) => n)));
      },
      // Adiciona um cômodo individual com qtd; mostra como "tocado" e atualiza estado.
      setQtdAbs: (nome, val) => {
        const v = Math.max(0, parseInt(val) || 0);
        setQtds(prev => {
          const next = { ...prev };
          if (v === 0) delete next[nome]; else next[nome] = v;
          return next;
        });
        setComodosTocados(prev => { const next = new Set(prev); next.add(nome); return next; });
      },
      // Abre/fecha popup de quantidade do cômodo (efeito hover).
      abrirPopup: (nome) => setComodoAberto(nome),
      fecharPopup:        () => setComodoAberto(null),
      // Garante que o card de cômodos esteja expandido (ele pode estar recolhido).
      expandirComodos:    () => setCardComodosRecolhido(false),
      // Recolhe/expande um grupo individual de cômodos (ex: "Áreas Sociais").
      recolherGrupo: (nome) => setGruposAbertos(prev => ({ ...prev, [nome]: false })),
      expandirGrupo: (nome) => setGruposAbertos(prev => ({ ...prev, [nome]: true })),
      // Liga/desliga toggles de Arq e Eng (usado no callout do tutorial).
      setIncluiArq, setIncluiEng,
    };
    return () => { delete window.__vkOrc; };
  }, []);

  // ── Salvar como rascunho ao voltar ─────────────────────────
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  // Após confirmar no modal, este callback é chamado (usado quando o
  // gatilho de troca veio do menu principal — app.jsx precisa trocar a aba
  // depois que o rascunho for salvo ou descartado).
  const pendingNavRef = useRef(null);
  // Regra: orçamento só vira rascunho quando o usuário começa a adicionar
  // quantidades nos cômodos. Antes disso (só tipoObra, tipoProjeto, padrão,
  // tipologia, tamanho ou referência), descarta silenciosamente sem modal.
  function temDadosPreenchidos() {
    return Object.values(qtds).some(q => q > 0);
  }
  function handleVoltar() {
    // Em modo "ver", nunca pergunta — só volta
    if (modoVer) { onVoltar(); return; }
    // Se já tem proposta enviada (consolidado), volta direto sem perguntar.
    // Importante: ter `id` sozinho não basta — "Gerar Orçamento" auto-salva
    // o orçamento com id antes da proposta ser de fato enviada, então o
    // rascunho com id ainda precisa disparar o modal.
    if (orcBase?.id && orcBase?.propostas?.length > 0) { onVoltar(); return; }
    // Novo orçamento ou rascunho com id: pergunta se tem algo preenchido
    if (temDadosPreenchidos()) {
      pendingNavRef.current = null; // voltar normal = usa onVoltar
      setShowSaveDialog(true);
    } else {
      onVoltar();
    }
  }
  async function salvarRascunhoEVoltar() {
    // Mesmo objeto que "Gerar Orçamento" grava (montarOrcParaSalvar): antes
    // era um subconjunto e o rascunho perdia repetição, pavimentos, vagas,
    // grupos do comercial, marcenaria, etapas isoladas, entrada, forma de
    // pagamento e o resultado. Status: ganho/perdido/aberto não viram rascunho.
    const status = orcStatusAoSalvarRascunho(orcBase);
    const orcRascunho = {
      ...montarOrcParaSalvar().orcParaSalvar,
      ...(status === "rascunho" ? { rascunho: true } : {}),
      status,
    };
    setShowSaveDialog(false);
    if (onSalvar) {
      try { await onSalvar(orcRascunho); } catch(e) { console.error("Erro ao salvar rascunho:", e); }
    }
    // Navegação pendente (vinda do menu) ou voltar normal
    if (pendingNavRef.current) { const nav = pendingNavRef.current; pendingNavRef.current = null; nav(); }
    else onVoltar();
  }
  function descartarEVoltar() {
    setShowSaveDialog(false);
    if (pendingNavRef.current) { const nav = pendingNavRef.current; pendingNavRef.current = null; nav(); }
    else onVoltar();
  }

  // Registra um handler global que o app.jsx consulta antes de trocar de aba.
  // Retorna true se "absorveu" a navegação (vai mostrar modal); false caso contrário.
  // O callback navegacaoPendente será executado depois que o usuário decidir.
  useEffect(() => {
    const handler = (navegacaoPendente) => {
      // Modo ver ou orçamento já consolidado (com proposta enviada): deixa trocar direto
      if (modoVer || (orcBase?.id && orcBase?.propostas?.length > 0)) return false;
      if (!temDadosPreenchidos()) return false;
      // Há dados não salvos: mostra modal e guarda a nav pra depois
      pendingNavRef.current = navegacaoPendente;
      setShowSaveDialog(true);
      return true;
    };
    // eslint-disable-next-line no-undef
    if (typeof window !== "undefined") window.__vickeOrcDirtyPrompt = handler;
    return () => {
      // eslint-disable-next-line no-undef
      if (typeof window !== "undefined" && window.__vickeOrcDirtyPrompt === handler) {
        window.__vickeOrcDirtyPrompt = null;
      }
    };
  }, [modoVer, orcBase?.id, orcBase?.propostas?.length, qtds]); // eslint-disable-line react-hooks/exhaustive-deps

  const wrapRef = useRef(null);

  // Controla foco automático do input "Referência": foca uma vez ao montar
  // e nunca mais re-foca em re-renders. Sem isso, qualquer re-render no app
  // (clicar em chip de Imposto, Repetição, etc) rouba o foco de outros inputs
  // pra cá, porque o ref callback executava em todo render.
  // Reseta quando o input desmonta (sai da pergunta de Referência).
  const referenciaInputFocadoRef = useRef(false);

  // Detecta viewport mobile (<768px). Usado pra ajustes de layout e
  // alguns ajustes no JSX. CSS injetado globalmente cobre o resto.
  const [isMobileOrc, setIsMobileOrc] = useState(() => {
    try { return window.innerWidth < 768; } catch { return false; }
  });
  useEffect(() => {
    function onResize() { try { setIsMobileOrc(window.innerWidth < 768); } catch {} }
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    if (!etapaEditando && !abertoGrupo) return;
    const h = e => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setEtapaEditando(null);
        setAbertoGrupo(null);
      }
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [etapaEditando, abertoGrupo]);

  // Trilha horizontal: fecha popover ao clicar fora
  useEffect(() => {
    if (!trilhaHPop) return;
    const h = e => {
      if (e.target.closest(".vk-trilha-h-pop") || e.target.closest(`.vk-trilha-h-node[data-tk="${trilhaHPop.key}"]`)) return;
      setTrilhaHPop(null);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [trilhaHPop]);

  // Trilha horizontal: reposiciona popover ao scroll/resize (position fixed gruda no botão)
  useEffect(() => {
    if (!trilhaHPop) return;
    const reposicionar = () => {
      const btn = document.querySelector(`.vk-trilha-h-node[data-tk="${trilhaHPop.key}"]`);
      if (btn) {
        const r = btn.getBoundingClientRect();
        setTrilhaHPop(prev => prev ? { ...prev, top: r.bottom + 6, left: r.left } : null);
      }
    };
    document.addEventListener("scroll", reposicionar, true);
    window.addEventListener("resize", reposicionar);
    return () => {
      document.removeEventListener("scroll", reposicionar, true);
      window.removeEventListener("resize", reposicionar);
    };
  }, [trilhaHPop?.key]);

  const OPCOES = {
    tipoObra:    ["Construção nova", "Reforma", "Existente"],
    tipoProjeto: ["Residencial", "Clínica", "Conj. Comercial", "Galpão", "Empreendimento"],
    padrao:      ["Alto", "Médio", "Baixo"],
    // Térreo = 1 pavimento, Sobrado = 2. "Multipavimento" é o termo que o
    // meio usa para 3 ou mais — mais claro que "+ de 2 pavimentos", e é o que
    // cabe num prédio de empreendimento.
    tipologia:   ["Térreo", "Sobrado", "Multipavimento"],
    tamanho:     ["Grande", "Médio", "Pequeno", "Compacta"],
  };

  // ── Navegação por teclado no popover da trilha horizontal (Tipo Obra/Padrão/etc) ──
  useEffect(() => {
    if (!trilhaHPop) {
      setTrilhaHPopFocada(null);
      return;
    }
    const opcoes = OPCOES[trilhaHPop.key] || [];
    if (!opcoes.length) return;

    // Foca a opção atualmente selecionada (ou primeira) ao abrir
    const valAtual = trilhaHPop.key === "referencia" ? referencia : ({ tipoObra, tipoProjeto, padrao, tipologia, tamanho }[trilhaHPop.key]);
    const idxAtual = opcoes.indexOf(valAtual);
    setTrilhaHPopFocada(idxAtual >= 0 ? idxAtual : 0);

    const handler = (e) => {
      const tag = (document.activeElement?.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;

      if (e.key === "ArrowDown") {
        e.preventDefault();
        e.stopPropagation();
        setTrilhaHPopFocada(prev => prev === null ? 0 : (prev + 1) % opcoes.length);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        e.stopPropagation();
        setTrilhaHPopFocada(prev => prev === null ? opcoes.length - 1 : (prev - 1 + opcoes.length) % opcoes.length);
      } else if (e.key === "Enter") {
        e.preventDefault();
        e.stopPropagation();
        setTrilhaHPopFocada(idx => {
          if (idx === null) return null;
          const op = opcoes[idx];
          if (op) {
            const SETS_TR = { tipoObra:setTipoObra, tipoProjeto:setTipoProjeto, padrao:setPadrao, tipologia:setTipologia, tamanho:setTamanho };
            if (SETS_TR[trilhaHPop.key]) SETS_TR[trilhaHPop.key](op);
            setTrilhaHPop(null);
          }
          return null;
        });
      } else if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setTrilhaHPop(null);
        setTrilhaHPopFocada(null);
      }
    };
    // capture: true pra rodar antes do handler dos cômodos (que está em window)
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [trilhaHPop, referencia, tipoObra, tipoProjeto, padrao, tipologia, tamanho]);

  // Mapa de display: valor interno → label exibido APENAS após seleção (no fluxo horizontal).
  // Na lista de opções do dropdown, o valor interno é mantido ("Alto", "Médio", "Baixo").
  // Preserva compatibilidade com orçamentos salvos no DB que usam valores internos.
  const DISPLAY_OPCAO = {
    padrao: { "Alto":"Alto Padrão", "Médio":"Médio Padrão", "Baixo":"Baixo Padrão" },
  };
  const displayOpcao = (key, val) => (DISPLAY_OPCAO[key] && DISPLAY_OPCAO[key][val]) || val;

  const VALS   = { tipoObra, tipoProjeto, padrao, tipologia, tamanho };
  const LABELS = { tipoObra:"Tipo Obra", tipoProjeto:"Tipo Projeto", padrao:"Padrão", tipologia:"Tipologia", tamanho:"Tamanho" };
  const SETS   = { tipoObra:setTipoObra, tipoProjeto:setTipoProjeto, padrao:setPadrao, tipologia:setTipologia, tamanho:setTamanho };

  function selecionar(key, val) { SETS[key](val); setEtapaEditando(null); }

  // Confirma a referência (Enter ou blur). Anima is-chosen no input antes de aplicar.
  function confirmarReferencia() {
    const val = referenciaTemp.trim();
    if (!val) return; // referência é obrigatória
    if (val === referencia) {
      // Já estava com esse valor — só fecha edição se aberta
      setEtapaEditando(null);
      return;
    }
    // Anima usando o flag opcaoEscolhida (mesmo que pra opções)
    setOpcaoEscolhida(val);
    setTimeout(() => {
      setReferencia(val);
      setEtapaEditando(null);
      setOpcaoEscolhida(null);
    }, 450);
  }

  // ── Navegação por teclado nas perguntas (setas + Enter) ──
  // Computa qual etapa está ativa (mesma lógica do IIFE de render).
  // Não escuta na etapa "referencia" (input de texto cuida do Enter próprio).
  useEffect(() => {
    const ordem = ["referencia", "tipoObra", "tipoProjeto"];
    if (!isComercial) ordem.push("padrao", "tipologia", "tamanho");

    const VALS_EXT = { referencia, tipoObra, tipoProjeto, padrao, tipologia, tamanho };
    const proximaPendente = ordem.find(k => !VALS_EXT[k]);
    const etapaAtual = etapaEditando || proximaPendente;

    // Sem etapa ativa, etapa de referência (input texto), ou animando: ignora
    if (!etapaAtual || etapaAtual === "referencia" || opcaoEscolhida) return;

    const opcoes = OPCOES[etapaAtual] || [];
    if (!opcoes.length) return;

    const handler = (e) => {
      // Não captura se foco está em input/textarea/etc
      const tag = (document.activeElement?.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;

      if (e.key === "ArrowDown") {
        e.preventDefault();
        setOpcaoFocada(prev => {
          if (prev === null) return 0;
          return (prev + 1) % opcoes.length;
        });
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setOpcaoFocada(prev => {
          if (prev === null) return opcoes.length - 1;
          return (prev - 1 + opcoes.length) % opcoes.length;
        });
      } else if (e.key === "Enter") {
        if (opcaoFocadaRef.current === null) return;
        e.preventDefault();
        const op = opcoes[opcaoFocadaRef.current];
        if (!op) return;
        setOpcaoEscolhida(op);
        setTimeout(() => {
          SETS[etapaAtual](op);
          setEtapaEditando(null);
          setOpcaoEscolhida(null);
          setOpcaoFocada(null);
        }, 450);
      } else if (e.key === "Escape") {
        setOpcaoFocada(null);
      }
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [referencia, tipoObra, tipoProjeto, padrao, tipologia, tamanho, etapaEditando, isComercial, opcaoEscolhida]);

  // Reset opcaoFocada quando muda de etapa
  const opcaoFocadaRef = useRef(null);
  useEffect(() => { opcaoFocadaRef.current = opcaoFocada; }, [opcaoFocada]);
  useEffect(() => {
    setOpcaoFocada(null);
  }, [tipoObra, tipoProjeto, padrao, tipologia, tamanho, etapaEditando]);

  const grupoDeComodo = useMemo(() => {
    const map = {};
    if (configAtual?.grupos) {
      Object.entries(configAtual.grupos).forEach(([grupo, nomes]) => {
        nomes.forEach(nome => { map[nome] = grupo; });
      });
    }
    return map;
  }, [configAtual]);

  const calculo = useMemo(() => {
    if (!configAtual) return null;
    if (!isComercial && (!tamanho || !padrao)) return null;
    const { comodos: COMODOS_USE } = configAtual;
    const tcfg = getTipoConfig(tipoParaConfig(tipoProjeto));
    // Sprint 3: precoBase agora é dinâmico (CUB × pct_efetivo da empresa).
    // Se onboarding incompleto OU sem CUB do estado, cai no fallback fixo
    // (getPrecoBaseDinamico devolve tcfg.precoBase com modo:"fixo").
    // Padrão Médio do projeto = Normal do CUB (NBR 12721).
    const _precoBaseInfo = getPrecoBaseDinamico(tipoProjeto, padrao, usuario, cub, qtdPavimentos);
    const pb = _precoBaseInfo.precoBase;
    console.log(`[FÓRMULA REAL] modo=${_precoBaseInfo.modo} | padrão=${padrao} | cubCategory=${_precoBaseInfo.categoria} | cubPadrão=${_precoBaseInfo.padraoCub} | cubValor=${_precoBaseInfo.cubM2} | pct=${_precoBaseInfo.pct*100}% | pb=${pb}`);

    if (isComercial) {
      const nomesLoja   = Object.keys(COMODOS_GALERIA_LOJA);
      const nomesAncora = Object.keys(COMODOS_GALERIA_ANCORA);
      const nomesComum  = Object.keys(COMODOS_GALERIA_COMUM);
      const nomesApto   = Object.keys(COMODOS_GALERIA_APTO);
      const nomesGalpao = Object.keys(COMODOS_GALPAO);

      const nLojas   = grupoQtds["Por Loja"]        || 0;
      const nAncoras = grupoQtds["Espaço Âncora"]   || 0;
      const nComum   = grupoQtds["Áreas Comuns"]    || 0;
      const nAptos   = grupoQtds["Por Apartamento"] || 0;
      const nGalpoes = grupoQtds["Galpao"]           || 0;

      const gpLoja   = grupoParams["Por Loja"]        || {};
      const gpAnc    = grupoParams["Espaço Âncora"]   || {};
      const gpComum  = grupoParams["Áreas Comuns"]    || {};
      const gpApto   = grupoParams["Por Apartamento"] || {};
      const gpGalpao = grupoParams["Galpao"]           || {};

      const tamLoja   = gpLoja.tamanho   || tamanho;
      const tamAnc    = gpAnc.tamanho    || tamanho;
      const tamComum  = gpComum.tamanho  || tamanho;
      const tamApto   = gpApto.tamanho   || tamanho;
      const tamGalpao = gpGalpao.tamanho || tamanho;

      const ipLoja   = INDICE_PADRAO[gpLoja.padrao   || padrao] || 0;
      const ipAnc    = INDICE_PADRAO[gpAnc.padrao    || padrao] || 0;
      const ipComum  = INDICE_PADRAO[gpComum.padrao  || padrao] || 0;
      const ipApto   = INDICE_PADRAO[gpApto.padrao   || padrao] || 0;
      const ipGalpao = INDICE_PADRAO[gpGalpao.padrao || padrao] || 0;

      // Calcula preço base SEPARADO para cada tipo de bloco (cada um com seu próprio CUB)
      const pbInfoLoja   = getPrecoBaseDinamico("Conj. Comercial", gpLoja.padrao || padrao, usuario, cub);
      const pbInfoAnc    = getPrecoBaseDinamico("Conj. Comercial", gpAnc.padrao || padrao, usuario, cub);
      const pbInfoComum  = getPrecoBaseDinamico("Conj. Comercial", gpComum.padrao || padrao, usuario, cub);
      // Apartamento usa CUB PP-4 (Prédio Popular), NÃO R-1. Calculado localmente
      // porque getPrecoBaseDinamico (shared.jsx) não tem branch para PP-4.
      // Mesma fórmula: pct_calibragem × CUB_PP4[padrão]. Fallback p/ fixo se faltar dado.
      const pbInfoApto = (() => {
        const _padraoSel = gpApto.padrao || padrao;
        const _fixo = { precoBase: getTipoConfig("Residencial").precoBase, modo: "fixo" };
        if (!usuario || !cub) return _fixo;
        const _pct = (usuario.pct_calibrado != null && usuario.pct_calibrado > 0)
          ? usuario.pct_calibrado : usuario.pct_matriz_calculado;
        if (!_pct || _pct <= 0) return _fixo;
        // PP-4 (NBR 12721) tem Baixo e Normal; Médio→Normal, Alto→Normal (não existe Alto).
        let _padraoCub = _padraoSel === "Médio" ? "Normal" : _padraoSel;
        if (_padraoCub === "Alto") _padraoCub = "Normal";
        let _cubObj = cub.PP4 ? cub.PP4[_padraoCub] : null;
        if ((!_cubObj || !_cubObj.valor_m2) && cub.PP4) _cubObj = cub.PP4.Normal; // fallback de padrão
        if (!_cubObj || !_cubObj.valor_m2 || _cubObj.valor_m2 <= 0) return _fixo;
        const _precoBase = Math.round(_pct * _cubObj.valor_m2 * 100) / 100;
        console.log(`[PREÇO BASE] Apartamento ${_padraoSel} → PP-4 ${_padraoCub} | pct=${_pct.toFixed(4)} × CUB=${_cubObj.valor_m2.toFixed(2)} = R$ ${_precoBase.toFixed(2)}/m²`);
        return { precoBase: _precoBase, modo: "dinamico", pct: _pct, cubM2: _cubObj.valor_m2,
          padraoCub: _padraoCub, categoria: "PP-4",
          mesCub: (typeof mesDoCub === "function" ? mesDoCub(_cubObj.mes_referencia) : ""),
          fonteCub: _cubObj.fonte || "", estadoCub: cub.estado || "" };
      })();
      const pbInfoGalpao = getPrecoBaseDinamico("Galpão", gpGalpao.padrao || padrao, usuario, cub);

      const pbLoja   = pbInfoLoja.precoBase;
      const pbAnc    = pbInfoAnc.precoBase;
      const pbComum  = pbInfoComum.precoBase;
      const pbApto   = pbInfoApto.precoBase;
      const pbGalpao = pbInfoGalpao.precoBase;

      const calcBloco = (nomes, tam, ip) => {
        let ab = 0, ic = 0;
        nomes.forEach(nome => {
          const cfg2 = COMODOS_USE[nome]; if (!cfg2) return;
          const qtd2 = qtds[nome] || 0;
          if (qtd2 <= 0) return;
          const [L, W_] = cfg2.medidas[tam] || [0,0];
          ab += L * W_ * qtd2;
          ic += (cfg2.indice || 0) * qtd2;
        });
        return { ab, ic, fator: ic + ip + 1 };
      };

      const bLoja   = calcBloco(nomesLoja,   tamLoja,   ipLoja);
      const bAnc    = calcBloco(nomesAncora,  tamAnc,    ipAnc);
      const bComum  = calcBloco(nomesComum,   tamComum,  ipComum);
      const bApto   = calcBloco(nomesApto,    tamApto,   ipApto);
      const bGalpao = calcBloco(nomesGalpao,  tamGalpao, ipGalpao);

      const atLoja1   = bLoja.ab   * (1 + ACRESCIMO_AREA);
      const atAnc1    = bAnc.ab    * (1 + ACRESCIMO_AREA);
      const atComum   = bComum.ab  * (1 + ACRESCIMO_AREA);
      const atApto1   = bApto.ab   * (1 + ACRESCIMO_AREA);
      const atGalpao1 = bGalpao.ab * (1 + 0.10);

      const calcFaixas = (area, fator, pbBloco, isAnc=false) => {
        const faixasDef = isAnc
          ? [{ate:300,d:0},{ate:500,d:.30},{ate:700,d:.35},{ate:1000,d:.40},{ate:Infinity,d:.45}]
          : [{ate:200,d:0},{ate:300,d:.30},{ate:400,d:.35},{ate:500,d:.40},{ate:600,d:.45},{ate:Infinity,d:.50}];
        let total=0, rest=area, acum=0;
        for (const f of faixasDef) {
          if (rest<=0) break;
          const chunk = Math.min(rest, f.ate-acum);
          total += pbBloco * chunk * fator * (1-f.d);
          rest -= chunk; acum = f.ate;
        }
        return Math.round(total*100)/100;
      };

      const calcRep = (precoUni, area1, n) => {
        let total=precoUni, acum=area1;
        for (let i=2; i<=n; i++) {
          acum += area1;
          const pct2 = acum<1000?0.25:acum<2000?0.20:0.15;
          total += precoUni*pct2;
        }
        return Math.round(total*100)/100;
      };

      console.log(`[FÓRMULA CONJ.COMERCIAL] pbLoja=${pbLoja.toFixed(2)} pbApto=${pbApto.toFixed(2)} pbGalpao=${pbGalpao.toFixed(2)}`);
      const p1Loja   = atLoja1  >0 ? calcFaixas(atLoja1,  bLoja.fator,  pbLoja)   : 0;
      const p1Anc    = atAnc1   >0 ? calcFaixas(atAnc1,   bAnc.fator,   pbAnc, true) : 0;
      const p1Comum  =               calcFaixas(atComum,  bComum.fator, pbComum);
      const p1Apto   = atApto1  >0 ? calcFaixas(atApto1,  bApto.fator,  pbApto)   : 0;
      const p1Galpao = atGalpao1>0 ? calcFaixas(atGalpao1,bGalpao.fator,pbGalpao) : 0;

      const pLojas   = nLojas  >0&&atLoja1  >0 ? calcRep(p1Loja,   atLoja1,   nLojas)   : 0;
      const pAncoras = nAncoras>0&&atAnc1   >0 ? calcRep(p1Anc,    atAnc1,    nAncoras) : 0;
      const pAptos   = nAptos  >0&&atApto1  >0 ? calcRep(p1Apto,   atApto1,   nAptos)   : 0;
      const pGalpoes = nGalpoes>0&&atGalpao1>0 ? calcRep(p1Galpao, atGalpao1, nGalpoes) : 0;

      const precoSemFach = pLojas+pAncoras+p1Comum+pAptos+pGalpoes;
      const precoArq1 = Math.round((precoSemFach*(1+INDICE_FACHADA_GALERIA))*100)/100;
      const areaTot   = atLoja1*nLojas + atAnc1*nAncoras + atComum + atApto1*nAptos + atGalpao1*nGalpoes;
      const engCalc   = calcularEngenharia(areaTot);
      const precoEng1 = Math.round(engCalc.totalEng*100)/100;
      const nRep=1, pctRep=0.25;
      const unidades=[{und:1,arq:precoArq1,eng:precoEng1}];
      const precoFachada = Math.round((pLojas+pAncoras+p1Comum+pAptos+pGalpoes)*INDICE_FACHADA_GALERIA*100)/100;
      const blocosCom = [
        nLojas   >0&&atLoja1  >0 ? {label:"Loja",         n:nLojas,   area1:atLoja1,   precoUni:p1Loja,   precoTot:pLojas}   : null,
        nAncoras >0&&atAnc1   >0 ? {label:"Âncora",       n:nAncoras, area1:atAnc1,    precoUni:p1Anc,    precoTot:pAncoras} : null,
        atComum  >0              ? {label:"Área Comum",    n:1,        area1:atComum,   precoUni:p1Comum,  precoTot:p1Comum}  : null,
        nAptos   >0&&atApto1  >0 ? {label:"Apartamento",  n:nAptos,   area1:atApto1,   precoUni:p1Apto,   precoTot:pAptos}   : null,
        nGalpoes >0&&atGalpao1>0 ? {label:"Galpão",       n:nGalpoes, area1:atGalpao1, precoUni:p1Galpao, precoTot:pGalpoes} : null,
      ].filter(Boolean);

      // ── Diagnóstico de CUB por bloco (Resumo Cálculo) ──────────────
      // Cada bloco usa o SEU CUB: Loja/Âncora/Comum → CSL-8, Apartamento → PP-4,
      // Galpão → GI. Mostra se veio do CUB (dinâmico) ou caiu em fixo, com
      // categoria / padrão CUB / valor do CUB / % calibragem / preço base.
      const _diagBloco = (label, info, padraoSel) => ({
        label,
        modo:      info.modo,                 // "dinamico" | "fixo"
        categoria: info.categoria || null,    // "CSL-8" | "R-1" | "GI"
        padraoSel,                            // padrão escolhido no bloco
        padraoCub: info.padraoCub || null,    // padrão mapeado p/ o CUB
        cubM2:     info.cubM2 || null,        // R$ do CUB/m²
        pct:       info.pct || null,          // fração de calibragem
        precoBase: info.precoBase,            // R$ base/m² resultante
        mesCub:    info.mesCub || "",         // mês de referência do CUB
        fonteCub:  info.fonteCub || "",       // sindicato que divulgou
        estadoCub: info.estadoCub || "",      // UF da tabela
      });
      const cubInfoBlocos = [
        (nLojas>0&&atLoja1>0)     ? _diagBloco("Loja",        pbInfoLoja,   gpLoja.padrao||padrao)   : null,
        (nAncoras>0&&atAnc1>0)    ? _diagBloco("Âncora",      pbInfoAnc,    gpAnc.padrao||padrao)    : null,
        (atComum>0)               ? _diagBloco("Área Comum",  pbInfoComum,  gpComum.padrao||padrao)  : null,
        (nAptos>0&&atApto1>0)     ? _diagBloco("Apartamento", pbInfoApto,   gpApto.padrao||padrao)   : null,
        (nGalpoes>0&&atGalpao1>0) ? _diagBloco("Galpão",      pbInfoGalpao, gpGalpao.padrao||padrao) : null,
      ].filter(Boolean);

      return {
        isComercial: true,
        cubInfoBlocos,
        areaBruta: bLoja.ab*nLojas+bAnc.ab*nAncoras+bComum.ab+bApto.ab*nAptos+bGalpao.ab*nGalpoes,
        areaPiscina:0, areaTotal:areaTot, areaTot,
        precoArq1, precoArq:precoArq1, precoEng1, precoEng:precoEng1,
        precoMarc: orcPrecoMarcenaria(precoArq1),
        precoM2Arq: areaTot>0?Math.round(precoArq1/areaTot*100)/100:0,
        precoM2Eng: areaTot>0?Math.round(precoEng1/areaTot*100)/100:0,
        nRep, pctRep, unidades,
        indiceComodos: bLoja.ic, indicePadrao: ipLoja, fatorMult: bLoja.fator, precoBaseVal: pb, precoM2Ef: Math.round(pb * bLoja.fator * 100) / 100,
        faixasArqDet:[], faixasEng:engCalc.faixas, totalAmbientes:0, acrescimoCirk:ACRESCIMO_AREA,
        blocosCom, precoFachada,
        cubInfo: { categoria: _precoBaseInfo.categoria, modo: _precoBaseInfo.modo, pct: _precoBaseInfo.pct, cubM2: _precoBaseInfo.cubM2, padraoCub: _precoBaseInfo.padraoCub },
      };
    }

    // Três baldes de área no empreendimento: a unidade (multiplica pelas
    // unidades), a garagem (idem) e os espaços comuns (contam UMA vez — o
    // prédio tem uma academia, não uma por apartamento).
    const ehEmpreend = tipoProjeto === "Empreendimento";
    let areaBruta = 0, areaPiscina = 0, areaComuns = 0, ambientesComuns = 0, areaQuadra = 0;
    Object.entries(qtds).forEach(([nome, qtd]) => {
      if (!qtd || qtd <= 0) return;
      const cfg = COMODOS_USE[nome];
      if (!cfg) return;
      const [L, W_] = cfg.medidas[tamanho] || [0, 0];
      const area = L * W_ * qtd;
      if (ehEmpreend && typeof ehComumDoEmpreendimento === "function" && ehComumDoEmpreendimento(nome)) {
        areaComuns += area; ambientesComuns += qtd;
        if (typeof ehQuadraDoEmpreendimento === "function" && ehQuadraDoEmpreendimento(nome)) areaQuadra += area;
        return;
      }
      if (nome === "Piscina") areaPiscina += area;
      else areaBruta += area;
    });

    // A garagem é área de projeto como qualquer outra: entra na metragem que
    // gera as faixas de desconto. Já vem com a manobra embutida (a vaga de
    // 5 × 2,5 leva o mesmo acréscimo de circulação do resto), por isso soma
    // FORA do parênteses — aplicar o acréscimo de novo contaria duas vezes.
    const garagemUnid = (tipoProjeto === "Empreendimento" && vagasPorUnidade > 0)
      ? areaDeGaragem(vagasPorUnidade, 1) : null;
    const areaGaragemUnid = garagemUnid ? garagemUnid.area : 0;
    // Área construída = ambientes + circulação. Área total = essa mais a
    // garagem. As duas precisam viver separadas: quem lê o quadro quer saber
    // quanto é circulação e quanto é garagem, e a linha da circulação deduz a
    // porcentagem de trás para frente — se a garagem entrar no mesmo número,
    // ela aparece como se fosse parede.
    const areaConstruida = Math.round((areaBruta + areaPiscina) * (1 + tcfg.acrescimoCirk) * 100) / 100;
    const areaTotal = Math.round((areaConstruida + areaGaragemUnid) * 100) / 100;
    if (areaTotal === 0) return null;

    const indiceComodos = (() => {
      let idx = 0;
      Object.entries(qtds).forEach(([nome, qtd]) => {
        if (!qtd || qtd <= 0) return;
        const cfg = COMODOS_USE[nome];
        if (cfg) idx += (cfg.indice || 0) * qtd;
      });
      return Math.round(idx * 1000) / 1000;
    })();
    const indicePadrao = INDICE_PADRAO[padrao] || 0;
    const fatorMult    = Math.round((1 + indiceComodos + indicePadrao) * 1000) / 1000;
    const precoBaseVal = pb;
    const precoM2Ef    = pb * fatorMult;

    function calcArqFaixas(area) {
      let acum = 0, total = 0, rest = area;
      for (const f of tcfg.faixasDesconto) {
        const chunk = Math.min(rest, f.ate - acum);
        if (chunk <= 0) break;
        total += chunk * precoM2Ef * (1 - f.desconto);
        rest -= chunk; acum += chunk;
        if (rest <= 0) break;
      }
      return Math.round(total * 100) / 100;
    }
    const faixasArqDet = (() => {
      let acum = 0, rest = areaTotal;
      const det = [];
      for (const f of tcfg.faixasDesconto) {
        const chunk = Math.min(rest, f.ate - acum);
        if (chunk <= 0) break;
        const pm2 = precoM2Ef * (1 - f.desconto);
        det.push({ de: acum, ate: acum + chunk, area: chunk, desconto: f.desconto, precoM2: pm2, preco: Math.round(chunk * pm2 * 100) / 100 });
        rest -= chunk; acum += chunk;
        if (rest <= 0) break;
      }
      return det;
    })();
    const totalAmbientes = Object.entries(qtds).filter(([,q])=>q>0).reduce((s,[,q])=>s+q,0);

    const precoArq1 = calcArqFaixas(areaTotal);
    const engCalc   = calcularEngenharia(areaTotal);
    const precoEng1 = Math.round(engCalc.totalEng * 100) / 100;

    // Os espaços comuns passam pelas faixas com a área deles e entram no
    // total UMA vez. Não repetem com as unidades: a repetição é desconto por
    // redesenhar a mesma planta, e a academia só é desenhada uma vez.
    const comuns = (() => {
      if (!(areaComuns > 0)) return null;
      const construida = Math.round(areaComuns * (1 + tcfg.acrescimoCirk) * 100) / 100;
      const arqBruto = calcArqFaixas(construida);
      const engBruto = Math.round(calcularEngenharia(construida).totalEng * 100) / 100;

      // A quadra passa pelas faixas junto com o resto dos comuns, e depois
      // paga metade: é piso, alambrado e pintura, não piscina. O abatimento
      // sai da parcela dela na taxa média do bloco.
      const areaQuadraC = Math.round(areaQuadra * (1 + tcfg.acrescimoCirk) * 100) / 100;
      const fq = (typeof QUADRA_FATOR_PRECO !== "undefined") ? QUADRA_FATOR_PRECO : 0.5;
      const abateQuadra = (bruto) => (construida > 0 && areaQuadraC > 0)
        ? Math.round(areaQuadraC * (bruto / construida) * (1 - fq) * 100) / 100 : 0;
      const arqQuadra = abateQuadra(arqBruto), engQuadra = abateQuadra(engBruto);
      const arqCheio = Math.round((arqBruto - arqQuadra) * 100) / 100;
      const engCheio = Math.round((engBruto - engQuadra) * 100) / 100;

      // Projeto à parte, mas do mesmo empreendimento: sai pela metade.
      const d = (typeof COMUNS_DESCONTO !== "undefined") ? COMUNS_DESCONTO : 0.5;
      const arq = Math.round(arqCheio * (1 - d) * 100) / 100;
      const eng = Math.round(engCheio * (1 - d) * 100) / 100;
      return { ambientes: ambientesComuns, areaUtil: Math.round(areaComuns * 100) / 100,
        area: construida, areaQuadra: areaQuadraC, fatorQuadra: fq,
        abateQuadra: Math.round((arqQuadra + engQuadra) * 100) / 100,
        arqCheio, engCheio, descontoPct: d, arq, eng,
        desconto: Math.round((arqCheio - arq + engCheio - eng) * 100) / 100 };
    })();

    const nRep   = qtdRep > 1 ? qtdRep : 1;
    // A primeira unidade custa o projeto inteiro; as seguintes custam uma
    // fração, porque o desenho já existe. Nos tipos escalonados essa fração
    // cai conforme a área acumulada — a décima unidade igual dá menos
    // trabalho que a segunda. Nos demais segue 25% fixo, como sempre foi:
    // mudar isso mexeria em orçamento já enviado ao cliente.
    const escalona = !!tcfg.repeticaoEscalonada && typeof tcfg.repeticaoPcts === "function";
    const pctRep = 0.25;
    const unidades = [{ und: 1, arq: precoArq1, eng: precoEng1 }];
    let acumRep = areaTotal;
    for (let i = 2; i <= nRep; i++) {
      acumRep += areaTotal;
      const pct = escalona ? tcfg.repeticaoPcts(acumRep) : pctRep;
      unidades.push({
        und: i,
        pct,
        arq: Math.round(precoArq1 * pct * 100) / 100,
        eng: Math.round(precoEng1 * pct * 100) / 100,
      });
    }
    const precoArqUnid = Math.round((unidades.reduce((s, u) => s + u.arq, 0) + (comuns ? comuns.arq : 0)) * 100) / 100;
    const precoEngUnid = Math.round((unidades.reduce((s, u) => s + u.eng, 0) + (comuns ? comuns.eng : 0)) * 100) / 100;
    const areaTot  = Math.round((areaTotal * nRep + (comuns ? comuns.area : 0)) * 100) / 100;

    // ── Garagem ────────────────────────────────────
    // A área dela já está dentro do preço acima — ela passou pelas faixas junto
    // com o resto. O que falta é o abatimento: sobre a taxa MÉDIA do projeto
    // (preço total ÷ metragem total), a garagem paga 80%. Os 20% que sobram
    // saem do total.
    const garagem = (() => {
      if (!garagemUnid) return null;
      const g = areaDeGaragem(vagasPorUnidade, nRep);
      if (!(g.area > 0)) return null;
      const arq = abatimentoDaGaragem(g.area, precoArqUnid, areaTot);
      const eng = abatimentoDaGaragem(g.area, precoEngUnid, areaTot);
      // A separação entre unidade e garagem fecha por construção: o preço
      // final é o bruto menos o abatimento, e o bruto é (apartamentos a taxa
      // cheia) + (garagem a taxa cheia). Logo apartamentos = final − garagem.
      const areaApt = Math.round((areaConstruida * nRep) * 100) / 100;
      return { ...g, vagasPorUnidade, arq, eng, fator: GARAGEM_FATOR,
        areaUnid: garagemUnid.area, areaApt,
        aptArq: Math.round((precoArqUnid - arq.valorCheio - (comuns ? comuns.arq : 0)) * 100) / 100,
        aptEng: Math.round((precoEngUnid - eng.valorCheio - (comuns ? comuns.eng : 0)) * 100) / 100,
        abatimento: Math.round((arq.abatimento + eng.abatimento) * 100) / 100,
        valor: Math.round((arq.valor + eng.valor) * 100) / 100 };
    })();

    const precoArq = Math.round((precoArqUnid - (garagem ? garagem.arq.abatimento : 0)) * 100) / 100;
    const precoEng = Math.round((precoEngUnid - (garagem ? garagem.eng.abatimento : 0)) * 100) / 100;

    return {
      areaBruta: Math.round(areaBruta * 100) / 100,
      areaPiscina: Math.round(areaPiscina * 100) / 100,
      areaTotal, areaTot, areaConstruida, areaGaragemUnid, comuns,
      precoArq1, precoArq, precoArqUnid,
      precoEng1, precoEng, precoEngUnid,
      precoMarc: orcPrecoMarcenaria(precoArq),
      garagem,
      precoM2Arq: areaTot > 0 ? Math.round(precoArq / areaTot * 100) / 100 : 0,
      precoM2Eng: areaTot > 0 ? Math.round(precoEng / areaTot * 100) / 100 : 0,
      nRep, pctRep, unidades,
      indiceComodos, indicePadrao, fatorMult,
      precoBaseVal, precoM2Ef,
      // Demonstração do CUB para tipos não-comerciais (bloco único):
      // Residencial/Clínica → R-1, Galpão → GI. Mesmo formato do comercial.
      cubInfoBlocos: [{
        label: tipoProjeto || "Projeto",
        modo: _precoBaseInfo.modo,
        categoria: _precoBaseInfo.categoria || null,
        padraoSel: padrao,
        padraoCub: _precoBaseInfo.padraoCub || null,
        cubM2: _precoBaseInfo.cubM2 || null,
        pct: _precoBaseInfo.pct || null,
        precoBase: precoBaseVal,
        mesCub:    _precoBaseInfo.mesCub || "",
        fonteCub:  _precoBaseInfo.fonteCub || "",
        estadoCub: _precoBaseInfo.estadoCub || "",
        cubKey: (tipoProjeto === "Galpão") ? "GI"
              : (tipoProjeto === "Empreendimento") ? (qtdPavimentos > 4 ? "R8" : "PP4") : "R1",
      }],
      faixasArqDet, faixasEng: engCalc.faixas,
      totalAmbientes,
      acrescimoCirk: tcfg.acrescimoCirk,
      labelCirk: tcfg.labelCirk || String(Math.round(tcfg.acrescimoCirk*100)),
      cubInfo: { categoria: _precoBaseInfo.categoria, modo: _precoBaseInfo.modo, pct: _precoBaseInfo.pct, cubM2: _precoBaseInfo.cubM2, padraoCub: _precoBaseInfo.padraoCub },
    };
  }, [qtds, tamanho, padrao, tipoProjeto, configAtual, qtdRep, vagasPorUnidade, qtdPavimentos, grupoQtds, isComercial, grupoParams, grupoDeComodo, usuario, cub]);

  const temComodos = isComercial
    ? Object.entries(grupoQtds).some(([g, gq]) => gq > 0 && Object.keys(qtds).some(nome => grupoDeComodo[nome] === g && (qtds[nome]||0) > 0))
    : Object.values(qtds).some(q => q > 0);

  useEffect(() => {
    if (document.getElementById("slide-up-style")) return;
    const s = document.createElement("style");
    s.id = "slide-up-style";
    s.textContent = `
      @keyframes slideUp { from { opacity:0; transform:translateY(32px); } to { opacity:1; transform:translateY(0); } }
      input.no-spin::-webkit-outer-spin-button,
      input.no-spin::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
      input.no-spin { -moz-appearance: textfield; }
      .comodo-escolhido:hover { color: #dc2626 !important; text-decoration: line-through; text-decoration-color: #dc2626; }
      .comodo-escolhido:hover .comodo-m2 { color: #dc2626 !important; }
      .comodo-escolhido:hover strong { color: #dc2626 !important; }

      /* ===== Fluxo vk-flow2 — perguntas sequenciais ===== */
      @keyframes flow2NodeIn { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: translateY(0); } }
      @keyframes flow2CardIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
      @keyframes flow2OptIn  { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
      @keyframes flow2OptChosen { 0% { transform: scale(1); } 35% { transform: scale(1.02); } 100% { transform: scale(1); } }
      @keyframes flow2DotPulse {
        0%, 100% { box-shadow: 0 0 0 4px #fff, 0 0 0 6px #111; }
        50%      { box-shadow: 0 0 0 4px #fff, 0 0 0 10px rgba(0,0,0,0); }
      }
      @keyframes nodeEditIn { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: translateY(0); } }

      /* ===== TRILHA VERTICAL LATERAL DIREITA ===== */
      .vk-flow-shell { display: grid; grid-template-columns: 540px 240px; gap: 32px; max-width: 880px; }
      .vk-flow-stage { padding: 8px 24px 24px 0; }
      .vk-trilha-rail { background: transparent; border-left: 0; padding: 24px 28px 32px 8px; position: relative; align-self: stretch; }
      .vk-trilha-rail-title { font-size: 9.5px; letter-spacing: 0.18em; text-transform: uppercase; color: #828a98; font-weight: 600; margin-bottom: 20px; }

      /* Trilha horizontal compacta (modo concluído) — sem fundo, sutil */
      .vk-trilha-h { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; padding: 6px 0; margin-bottom: 18px; animation: flow2CardIn .4s cubic-bezier(0.32, 0.72, 0, 1); }
      .vk-trilha-h-node { display: inline-flex; align-items: center; gap: 6px; padding: 5px 11px; border-radius: 999px; cursor: pointer; transition: background .12s, border-color .12s; position: relative; border: 2px solid #d1d5db; background: #fafaf7; font-family: inherit; }
      .vk-trilha-h-node:hover { background: #fafaf7; border-color: #e5e7eb; }
      .vk-trilha-h-node.is-open { background: #fafaf7; border-color: #c8cdd6; }
      .vk-trilha-h-dot { width: 6px; height: 6px; border-radius: 50%; background: #111; flex-shrink: 0; }
      .vk-trilha-h-key { font-size: 10px; letter-spacing: 0.14em; text-transform: uppercase; color: #828a98; font-weight: 600; }
      .vk-trilha-h-val { font-size: 13px; font-weight: 700; color: #111; letter-spacing: -0.005em; }
      .vk-trilha-h-caret { font-size: 8px; color: #828a98; margin-left: 1px; }
      .vk-trilha-h-sep { width: 10px; height: 1px; background: rgba(0,0,0,0.12); }

      /* Dropdown com position fixed (grudado no botão, não desencaixa no scroll) */
      .vk-trilha-h-pop { position: fixed; z-index: 9999; min-width: 200px; background: #fff; border: 1px solid rgba(0,0,0,0.12); border-radius: 8px; overflow: hidden; box-shadow: 0 12px 28px -8px rgba(0,0,0,0.18); animation: nodeEditIn .18s cubic-bezier(0.32, 0.72, 0, 1); }
      .vk-trilha-h-pop-row { display: flex; align-items: center; gap: 9px; width: 100%; padding: 8px 12px; background: transparent; border: 0; border-bottom: 1px solid rgba(0,0,0,0.04); cursor: pointer; text-align: left; font-family: inherit; font-size: 12.5px; color: #111; transition: background .12s ease; }
      .vk-trilha-h-pop-row:last-child { border-bottom: 0; }
      .vk-trilha-h-pop-row:hover { background: #fafaf7; }
      .vk-trilha-h-pop-row.is-focused-kb { background: #fafaf7; }
      .vk-trilha-h-pop-row.is-selected { background: #111; color: #fff; }
      .vk-trilha-h-pop-row.is-selected:hover,
      .vk-trilha-h-pop-row.is-selected.is-focused-kb { background: #111; }
      .vk-trilha-h-pop-bullet { width: 5px; height: 5px; border-radius: 50%; background: rgba(0,0,0,0.20); flex: 0 0 auto; }
      .vk-trilha-h-pop-row.is-selected .vk-trilha-h-pop-bullet { background: #fff; }
      .vk-trilha-list { position: relative; display: flex; flex-direction: column; gap: 22px; }
      .vk-trilha-line { position: absolute; left: 9px; top: 10px; bottom: 10px; width: 1.5px; background: linear-gradient(to bottom, #c8cdd6 0%, #c8cdd6 60%, #e5e7eb 100%); z-index: 0; }

      /* Cada nó */
      .vk-trilha-node { display: grid; grid-template-columns: 22px 1fr; gap: 14px; align-items: flex-start; position: relative; cursor: default; animation: flow2NodeIn .35s cubic-bezier(0.32, 0.72, 0, 1) both; }
      .vk-trilha-node.is-done { cursor: pointer; }
      .vk-trilha-node.is-done:hover .vk-trilha-val { color: #4b5563; }

      /* Bolinha — preenchida pretas (done), anel duplo (active), vazada (future) */
      .vk-trilha-dot { width: 10px; height: 10px; border-radius: 50%; background: #111; margin-top: 4px; margin-left: 5px; position: relative; z-index: 1; box-shadow: 0 0 0 4px #fff; flex-shrink: 0; transition: all .25s ease; }
      .vk-trilha-dot-active { width: 14px; height: 14px; margin-top: 2px; margin-left: 3px; box-shadow: 0 0 0 4px #fff, 0 0 0 6px #111; animation: flow2DotPulse 2.4s infinite ease-in-out; }
      .vk-trilha-dot-future { width: 9px; height: 9px; margin-top: 5px; margin-left: 6px; background: transparent; border: 1.5px solid #c8cdd6; box-shadow: 0 0 0 3px #fff; }

      /* Texto */
      .vk-trilha-text { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
      .vk-trilha-key { font-size: 10px; letter-spacing: 0.16em; text-transform: uppercase; color: #828a98; font-weight: 600; line-height: 1.2; }
      .vk-trilha-val { font-size: 13px; font-weight: 700; color: #111; letter-spacing: -0.005em; line-height: 1.3; word-break: break-word; }
      .vk-trilha-val-pending { color: #828a98; font-weight: 400; font-style: italic; font-size: 12.5px; }
      .vk-trilha-caret { font-size: 8px; color: #828a98; margin-left: 4px; }
      .vk-trilha-node-future .vk-trilha-key { color: rgba(0,0,0,0.30); }

      /* Popover de edição inline (no rail) */
      .vk-trilha-edit { position: absolute; top: 0; right: calc(100% + 8px); z-index: 100; min-width: 240px; background: #fff; border: 1px solid rgba(0,0,0,0.10); border-radius: 8px; overflow: hidden; box-shadow: 0 12px 28px -8px rgba(0,0,0,0.18); animation: nodeEditIn .25s cubic-bezier(0.32, 0.72, 0, 1); }
      .vk-trilha-edit-head { padding: 7px 11px; background: #fafaf7; border-bottom: 1px solid rgba(0,0,0,0.06); font-size: 9px; letter-spacing: 0.16em; text-transform: uppercase; color: #828a98; font-weight: 600; }
      .vk-trilha-edit-row { display: flex; align-items: center; gap: 9px; width: 100%; padding: 9px 12px; background: transparent; border: 0; border-bottom: 1px solid rgba(0,0,0,0.04); cursor: pointer; text-align: left; font-family: inherit; font-size: 12.5px; color: #111; transition: background .12s ease; }
      .vk-trilha-edit-row:last-child { border-bottom: 0; }
      .vk-trilha-edit-row:hover { background: #fafaf7; }
      .vk-trilha-edit-row.is-selected { background: #111; color: #fff; }
      .vk-trilha-edit-row.is-selected:hover { background: #111; }
      .vk-trilha-edit-bullet { width: 5px; height: 5px; border-radius: 50%; background: rgba(0,0,0,0.20); flex: 0 0 auto; }
      .vk-trilha-edit-row.is-selected .vk-trilha-edit-bullet { background: #fff; }
      .vk-trilha-edit-input { width: 100%; padding: 9px 12px; border: 0; border-bottom: 1px solid rgba(0,0,0,0.06); background: transparent; font-family: inherit; font-size: 13px; color: #111; outline: none; }
      .vk-trilha-edit-input:focus { background: #fafaf7; }
      .vk-trilha-edit-actions { display: flex; justify-content: flex-end; padding: 8px 11px; gap: 6px; background: #fafaf7; }
      .vk-trilha-edit-btn { font-size: 11px; padding: 5px 10px; border-radius: 4px; border: 1px solid #d0d4db; background: #fff; cursor: pointer; font-family: inherit; font-weight: 500; color: #6b7280; }
      .vk-trilha-edit-btn-primary { background: #111; color: #fff; border-color: #111; }

      /* Card central da pergunta atual */
      .vk-flow2-card { width: 100%; max-width: 540px; animation: flow2CardIn .4s cubic-bezier(0.32, 0.72, 0, 1); }
      .vk-flow2-progress { margin-bottom: 14px; font-size: 10px; letter-spacing: 0.16em; color: #828a98; font-weight: 500; font-variant-numeric: tabular-nums; text-transform: uppercase; }
      .vk-flow2-title { font-family: inherit; font-size: 26px; font-weight: 500; letter-spacing: -0.022em; line-height: 1.2; margin: 0; color: #111; }
      .vk-flow2-hint { font-size: 13.5px; color: #6b7280; line-height: 1.55; margin-top: 8px; max-width: 460px; }

      /* Input texto pra "Referência" (primeira pergunta) */
      .vk-flow2-input-wrap { margin-top: 24px; animation: flow2OptIn .35s cubic-bezier(0.32, 0.72, 0, 1) both; }
      .vk-flow2-input { width: 100%; max-width: 460px; padding: 14px 18px; border: 1px solid rgba(0,0,0,0.12); border-radius: 10px; background: #fff; font-family: inherit; font-size: 15px; color: #111; outline: none; transition: border-color .15s, box-shadow .15s, background .25s, color .25s; box-shadow: 0 1px 0 rgba(0,0,0,0.02); }
      .vk-flow2-input:focus { border-color: #111; box-shadow: 0 0 0 3px rgba(0,0,0,0.04); }
      .vk-flow2-input.is-chosen { background: #111; color: #fff; border-color: #111; animation: flow2OptChosen .55s cubic-bezier(0.32, 0.72, 0, 1) forwards; }
      .vk-flow2-input::placeholder { color: #828a98; }
      .vk-flow2-input-hint { font-size: 11.5px; color: #828a98; margin-top: 8px; letter-spacing: 0.02em; }

      /* Tabela de opções */
      .vk-flow2-table { margin-top: 20px; border: 1px solid rgba(0,0,0,0.10); border-radius: 10px; overflow: hidden; background: #fff; box-shadow: 0 1px 0 rgba(0,0,0,0.02), 0 12px 28px -16px rgba(0,0,0,0.10); }
      .vk-flow2-table-head { display: flex; align-items: center; justify-content: space-between; padding: 9px 16px; background: #fafaf7; border-bottom: 1px solid rgba(0,0,0,0.06); font-size: 10px; letter-spacing: 0.16em; text-transform: uppercase; color: #828a98; font-weight: 500; }
      /* No desktop, mostra "OPÇÕES" no header da tabela (a pergunta já aparece
         no <h2> acima). A pergunta dentro do header é só pra mobile. */
      .vk-flow2-table-head-question { display: none; }
      .vk-flow2-row { display: grid; grid-template-columns: 32px 1fr 22px; align-items: center; gap: 14px; padding: 13px 16px; background: transparent; border: 0; border-bottom: 1px solid rgba(0,0,0,0.05); cursor: pointer; text-align: left; font-family: inherit; font-size: 14px; color: #111; transition: background .15s ease; animation: flow2OptIn .35s cubic-bezier(0.32, 0.72, 0, 1) both; width: 100%; }
      .vk-flow2-row:last-child { border-bottom: 0; }
      .vk-flow2-row:hover:not(:disabled) { background: #fafaf7; }
      .vk-flow2-row.is-focused:not(:disabled) { background: #fafaf7; }
      .vk-flow2-row:hover:not(:disabled) .vk-flow2-row-arrow,
      .vk-flow2-row.is-focused:not(:disabled) .vk-flow2-row-arrow { opacity: 1; transform: translateX(0); color: #111; }
      .vk-flow2-row:hover:not(:disabled) .vk-flow2-row-idx,
      .vk-flow2-row.is-focused:not(:disabled) .vk-flow2-row-idx { color: #111; }
      .vk-flow2-row:hover:not(:disabled) .vk-flow2-row-text,
      .vk-flow2-row.is-focused:not(:disabled) .vk-flow2-row-text { font-weight: 700; }
      .vk-flow2-row-idx { font-size: 10.5px; letter-spacing: 0.06em; color: #828a98; font-family: ui-monospace, "JetBrains Mono", monospace; font-weight: 500; transition: color .15s; }
      .vk-flow2-row-text { font-weight: 500; letter-spacing: -0.005em; }
      .vk-flow2-row-arrow { color: #828a98; opacity: 0; transform: translateX(-4px); transition: opacity .15s, transform .15s; display: inline-flex; justify-content: flex-end; }
      .vk-flow2-row.is-chosen { background: #111; color: #fff; font-weight: 700; animation: flow2OptChosen .55s cubic-bezier(0.32, 0.72, 0, 1) forwards; }
      .vk-flow2-row.is-chosen .vk-flow2-row-text { font-weight: 700; }
      .vk-flow2-row.is-chosen .vk-flow2-row-idx { color: rgba(255,255,255,0.5); }
      .vk-flow2-row.is-chosen .vk-flow2-row-arrow { color: #fff; opacity: 1; transform: translateX(0); }
      .vk-flow2-row.is-fading { opacity: 0; height: 0; padding-top: 0; padding-bottom: 0; border-bottom-width: 0; overflow: hidden; transition: all .35s cubic-bezier(0.32, 0.72, 0, 1); }

      /* ════════════════════════════════════════════════════════════════ */
      /* MOBILE (< 768px) — orçamento responsivo                          */
      /* ════════════════════════════════════════════════════════════════ */
      @media (max-width: 767px) {
        /* Bloqueia overflow horizontal global e força box-sizing border-box
           em todos os elementos do orçamento (resolve width:100% + padding) */
        html, body { overflow-x: hidden !important; max-width: 100vw !important; }
        [data-vk-orc-wrap] { padding: 12px 14px 60px !important; max-width: 100vw !important; overflow-x: hidden !important; }
        [data-vk-orc-wrap] *,
        [data-vk-orc-wrap] *::before,
        [data-vk-orc-wrap] *::after { box-sizing: border-box !important; }

        /* Anti-tremida ao escolher opção em mobile: remove o stagger (delay
           incremental por item) e a animação de entrada, que combinados com o
           fade-out e mudança de altura geram um efeito visual estranho onde as
           opções "somem uma a uma". No mobile fica tudo síncrono — escolheu,
           todas as outras somem juntas suavemente, depois entra a próxima
           pergunta. */
        .vk-flow2-row { animation: none !important; animation-delay: 0ms !important; }
        .vk-flow2-row.is-fading { transition: opacity .25s ease, height .25s ease, padding .25s ease !important; }
        /* Em mobile, neutraliza :hover (que fica "pegajoso" em touch — o browser
           mantém o estado do último elemento tocado, fazendo a primeira opção
           do próximo card aparecer pré-destacada). Também neutraliza is-focused
           (keyboard nav não faz sentido em mobile). Só is-chosen (opção que o
           usuário tocou de fato) muda visual. */
        .vk-flow2-row:hover:not(:disabled) { background: transparent !important; }
        .vk-flow2-row:hover:not(:disabled) .vk-flow2-row-text { font-weight: 500 !important; }
        .vk-flow2-row:hover:not(:disabled) .vk-flow2-row-arrow { opacity: 0 !important; transform: translateX(-4px) !important; }
        .vk-flow2-row:hover:not(:disabled) .vk-flow2-row-idx { color: #828a98 !important; }
        .vk-flow2-row.is-focused:not(:disabled) { background: transparent !important; }
        .vk-flow2-row.is-focused:not(:disabled) .vk-flow2-row-text { font-weight: 500 !important; }
        .vk-flow2-row.is-focused:not(:disabled) .vk-flow2-row-arrow { opacity: 0 !important; transform: translateX(-4px) !important; }
        .vk-flow2-row.is-focused:not(:disabled) .vk-flow2-row-idx { color: #828a98 !important; }
        /* Remove outline de focus (auto-focus do navegador no primeiro botão
           pode marcar visualmente a primeira opção do novo card). */
        .vk-flow2-row:focus,
        .vk-flow2-row:focus-visible { outline: none !important; }

        /* ── Toolbar (Arq/Eng/Marc/Imposto/Repetição) — chips horizontais (Layout C) ── */
        /* Remove fundo bege, transforma toggles em chips ativo/inativo.
           O switch redondo (primeiro <span> de cada label) é escondido e o label
           inteiro vira um pill: preto+branco quando ativo, branco+borda cinza
           quando inativo. Repetição mantém os botões ± mas sem o border-left. */
        [data-vk-orc-toolbar] {
          background: transparent !important;
          border: 0 !important;
          padding: 0 !important;
          margin-bottom: 10px !important;
          gap: 6px !important;
          flex-wrap: wrap !important;
          align-items: center !important;
          max-width: 100% !important;
        }
        /* Esconde o switch (1º span dentro do label) — sobra só o texto, que vira chip */
        [data-vk-orc-toolbar] > label > span:first-child { display: none !important; }
        /* Label vira chip */
        [data-vk-orc-toolbar] > label {
          gap: 0 !important;
          padding: 5px 11px !important;
          border-radius: 999px !important;
          border: 1px solid #d0d4db !important;
          background: #fff !important;
          font-size: 12px !important;
          line-height: 1.2 !important;
          transition: background .12s, border-color .12s, color .12s !important;
        }
        /* Texto do chip */
        [data-vk-orc-toolbar] > label > span:nth-child(2) {
          font-size: 12px !important;
          font-weight: 500 !important;
          color: #828a98 !important;
        }
        /* Marcador "+" ANTES do texto quando inativo */
        [data-vk-orc-toolbar] > label > span:nth-child(2)::before {
          content: "+ ";
          font-weight: 500;
        }
        /* Estado ATIVO: o <span> do texto tem font-weight 600 quando o toggle está on.
           Detecto via [style*="font-weight: 600"] no span, e estilizo o label pai. */
        [data-vk-orc-toolbar] > label:has(> span:nth-child(2)[style*="font-weight: 600"]) {
          background: #111 !important;
          border-color: #111 !important;
        }
        [data-vk-orc-toolbar] > label:has(> span:nth-child(2)[style*="font-weight: 600"]) > span:nth-child(2) {
          color: #fff !important;
        }
        /* Marcador "✓" no estado ativo (substitui o "+") */
        [data-vk-orc-toolbar] > label:has(> span:nth-child(2)[style*="font-weight: 600"]) > span:nth-child(2)::before {
          content: "✓ ";
          font-weight: 600;
        }
        /* Div da alíquota (aparece quando Imposto ativo) — anula marginLeft:-8 do JSX
           que causa sobreposição com o label do Imposto e bloqueia toques no input.
           position:relative + z-index garante que o input fica acima de qualquer
           elemento próximo e recebe os toques diretamente. */
        [data-vk-orc-toolbar] > div:not([style*="border-left"]) {
          margin-left: 0 !important;
          padding: 0 !important;
          gap: 4px !important;
          position: relative !important;
          z-index: 2 !important;
        }
        /* Input/span da alíquota: aumenta área de toque pra ficar fácil em mobile.
           Default no JSX tem padding minúsculo (1px 4px), no mobile precisa de mais. */
        [data-vk-orc-toolbar] > div:not([style*="border-left"]) input,
        [data-vk-orc-toolbar] > div:not([style*="border-left"]) > span {
          padding: 6px 10px !important;
          font-size: 14px !important;
          min-height: 32px !important;
        }
        /* Bloco de Repetição: remove border-left, vira chip-like inline */
        [data-vk-orc-toolbar] > div[style*="border-left"] {
          border-left: 0 !important;
          padding: 4px 6px !important;
          margin-left: 0 !important;
          gap: 6px !important;
          border: 1px solid #d0d4db !important;
          border-radius: 999px !important;
          background: #fff !important;
        }
        /* Apenas o label "Repetição" fica compacto (1º span direto) */
        [data-vk-orc-toolbar] > div[style*="border-left"] > span:first-child {
          font-size: 11px !important;
          color: #828a98 !important;
        }
        /* Botões − e + (aumenta área de toque) */
        [data-vk-orc-toolbar] > div[style*="border-left"] > button {
          width: 28px !important;
          height: 28px !important;
          font-size: 16px !important;
        }
        /* Número clicável (vira chip de toque) e input quando editando.
           Mais espaço pra digitar valores grandes (ex: 12, 25). */
        [data-vk-orc-toolbar] > div[style*="border-left"] > span:not(:first-child),
        [data-vk-orc-toolbar] > div[style*="border-left"] input {
          font-size: 14px !important;
          min-height: 28px !important;
          min-width: 32px !important;
          padding: 4px 8px !important;
          text-align: center !important;
        }
        [data-vk-orc-toolbar] > div[style*="border-left"] input {
          width: 56px !important;
        }
        /* Botão Diversos no mesmo tamanho dos chips */
        [data-vk-orc-toolbar] > button[data-vk-orc-diversos] {
          font-size: 12px !important;
          padding: 5px 11px !important;
          line-height: 1.2 !important;
          font-weight: 500 !important;
        }
        [data-vk-orc-toolbar] > button[data-vk-orc-diversos][data-ativo="0"] { color: #828a98 !important; }
        [data-vk-orc-toolbar] > button[data-vk-orc-diversos][data-ativo="0"]::before { content: "+ "; }
        [data-vk-orc-toolbar] > button[data-vk-orc-diversos][data-ativo="1"]::before { content: "✓ "; font-weight: 600; }

        /* ── Cabeçalho da identificação ── */
        [data-vk-orc-id-header] { margin-bottom: 12px !important; max-width: 100% !important; }

        /* ── Card de pergunta (área central) ── */
        .vk-flow-shell { grid-template-columns: 1fr !important; gap: 12px !important; max-width: 100% !important; }
        .vk-flow-stage { padding: 4px 0 12px 0 !important; }
        .vk-trilha-rail { display: none !important; }
        .vk-flow2-card { max-width: 100% !important; }
        /* No mobile, esconde o título grande e a descrição abaixo da pergunta —
           a pergunta vai aparecer dentro do header da tabela de opções
           (substituindo o "OPÇÕES"). UI fica mais compacta no celular.
           Aplica APENAS em etapas com tabela de opções (is-options); na etapa de
           Referência, o título/hint continuam visíveis pq não há tabela. */
        .vk-flow2-card.is-options .vk-flow2-title { display: none !important; }
        .vk-flow2-card.is-options .vk-flow2-hint { display: none !important; }
        .vk-flow2-input { box-sizing: border-box; max-width: 100% !important; padding: 12px 14px !important; }
        .vk-flow2-table { margin-top: 14px !important; }
        /* Mobile: header da tabela mostra a pergunta no lugar de "OPÇÕES" */
        .vk-flow2-table-head-label { display: none !important; }
        .vk-flow2-table-head-question {
          display: inline-block !important;
          flex: 1 1 auto !important;
          min-width: 0 !important;
          padding-right: 10px !important;
          font-size: 15px !important;
          letter-spacing: 0 !important;
          text-transform: none !important;
          color: #111 !important;
          font-weight: 600 !important;
          line-height: 1.3 !important;
          white-space: nowrap !important;
          overflow: hidden !important;
          text-overflow: ellipsis !important;
        }
        /* Aumenta o padding do header pra acomodar a pergunta com ar visual.
           Garante que o contador (irmão direito) não seja espremido nem ultrapasse
           a borda direita do card. */
        .vk-flow2-table-head { padding: 12px 14px !important; gap: 8px !important; }
        .vk-flow2-table-head > span:last-child { flex-shrink: 0 !important; }
        .vk-flow2-row { padding: 14px !important; gap: 10px !important; }
        /* Reforça o colapso das opções não-escolhidas: sem isso, em mobile a
           caixa fica com altura "fantasma" depois da escolha (espaço vazio). */
        .vk-flow2-row.is-fading {
          min-height: 0 !important;
          max-height: 0 !important;
          margin: 0 !important;
        }

        /* ── Trilha horizontal (Configuração) — grid 2 colunas, label/valor empilhados (Layout C) ── */
        /* Visual mais clean: vira mini-cards com fundo cinza claro, sem pílula
           arredondada. Label fica em cima (uppercase pequeno), valor embaixo
           (negrito). 2 colunas. Última sozinha estica pra ocupar a linha. */
        .vk-trilha-h {
          display: grid !important;
          grid-template-columns: 1fr 1fr !important;
          gap: 6px !important;
          padding: 0 !important;
          margin-bottom: 14px !important;
        }
        .vk-trilha-h-sep { display: none !important; }
        .vk-trilha-h-node {
          flex-direction: column !important;
          align-items: flex-start !important;
          justify-content: center !important;
          gap: 1px !important;
          padding: 6px 10px !important;
          border-radius: 6px !important;
          border: 0 !important;
          background: #f3f4f6 !important;
          min-width: 0 !important;
          text-align: left !important;
        }
        /* Última sozinha (caso ímpar) ocupa a linha toda */
        .vk-trilha-h-node:last-child:nth-child(odd) {
          grid-column: span 2;
        }
        .vk-trilha-h-dot { display: none !important; }
        .vk-trilha-h-key {
          font-size: 9px !important;
          letter-spacing: 0.08em !important;
          color: #828a98 !important;
          font-weight: 600 !important;
        }
        .vk-trilha-h-val {
          font-size: 13px !important;
          font-weight: 600 !important;
          color: #111 !important;
          overflow: hidden !important;
          text-overflow: ellipsis !important;
          white-space: nowrap !important;
          min-width: 0 !important;
          width: 100% !important;
          text-align: left !important;
        }
        .vk-trilha-h-caret { display: none !important; }

        /* ── Cômodos + Resumo: 1 coluna empilhada ── */
        /* Resumo Cálculo cola logo após os cômodos (gap 0).
           Lista de cômodos termina e o resumo começa imediatamente — sem
           espaço grande no meio. Padding-bottom do wrap reduzido pra
           resumo+botão ficarem perto do fim da página, não enfiados lá embaixo. */
        [data-vk-orc-wrap] { padding-bottom: 16px !important; }
        [data-vk-orc-comodos-shell] {
          grid-template-columns: 1fr !important;
          gap: 0 !important;
          max-width: 100% !important;
        }
        [data-vk-orc-resumo-col] {
          position: static !important; top: auto !important;
          margin-top: 8px !important;
        }
        /* Resumo Arq/Eng: valor + R$/m² quebram em coluna no mobile pra não apertar
           quando o número é grande (ex: R$ 187.307,38 + R$ 27,70/m²). Alinhados à
           direita pra manter a leitura padrão de "valor à direita". */
        [data-vk-orc-resumo-col] [data-vk-resumo-vals] {
          flex-direction: column !important;
          align-items: flex-end !important;
          gap: 2px !important;
        }
        [data-vk-orc-resumo-col] [data-vk-resumo-vals] > span {
          white-space: nowrap !important;
        }
        [data-vk-orc-comodos-card] {
          max-height: none !important;
          overflow-y: visible !important;
          padding: 4px 8px !important;
        }
        /* Header do grupo (Áreas Sociais, Serviço, etc) — em mobile, reduz gap
           e padding pra caber label + Resetar + "X amb · Y m²" + chevron numa linha. */
        [data-vk-grupo-header] {
          gap: 6px !important;
          padding: 5px 8px !important;
        }
        /* Botão Resetar mobile: mais compacto */
        [data-vk-grupo-resetar] {
          padding: 1px 6px !important;
          font-size: 9px !important;
        }
      }
    `;
    document.head.appendChild(s);
  }, []);

  const C = {
    wrap:       { fontFamily:"inherit", color:"#262421", background:"#f5f7fa", padding:"24px 28px", position:"relative", margin:0, minHeight:"100vh", boxSizing:"border-box" },
    fieldBox:   { background:"#f5f5f5", border:"1px solid #333", borderRadius: 14, padding:"12px 16px", fontSize:14, color:"#6b7280" },
    fieldLabel: { fontSize:10, color:"#828a98", textTransform:"uppercase", letterSpacing:1, marginBottom:6, display:"block" },
    input:      { width:"100%", border:"1px solid #333", borderRadius: 14, padding:"12px 16px", fontSize:14, color:"#262421", outline:"none", background:"#fff", boxSizing:"border-box", fontFamily:"inherit" },
    btnDefinir: { width:"100%", maxWidth:380, background:"#262421", border:"1px solid #111", borderRadius: 14, padding:"13px 0", fontSize:14, fontWeight:700, color:"#fff", cursor:"pointer", fontFamily:"inherit", textAlign:"center", display:"block", margin:"0 auto" },
    aviso:      { fontSize:12, color:"#ef4444", textAlign:"center", marginTop:8 },
    comodoGrupoHdr: { fontSize:10, color:"#555e6b", textTransform:"uppercase", letterSpacing:1, marginBottom:8, marginTop:20, background:"#f0f1f4", border:"1px solid #b8bec8", borderRadius:6, padding:"6px 10px", display:"inline-block" },
    comodoRow:  (ativo) => ({ display:"flex", alignItems:"center", gap:4, padding:"3px 0", borderBottom:"1px solid #c8cdd6", opacity: ativo ? 1 : 0.55 }),
    comodoNome: { flex:1, fontSize:14, color:"#374151" },
    comodoM2:   { fontSize:12, color:"#828a98", width:70, textAlign:"right", whiteSpace:"nowrap" },
    qtdWrap:    { display:"flex", alignItems:"center", gap:8 },
    qtdBtn:     { width:26, height:26, borderRadius:6, border:"1px solid #888", background:"#fff", color:"#374151", fontSize:16, cursor:"pointer", fontFamily:"inherit", display:"flex", alignItems:"center", justifyContent:"center", lineHeight:1 },
    qtdNum:     (q) => ({ width:24, textAlign:"center", fontSize:14, fontWeight: q > 0 ? 700 : 400, color: q > 0 ? "#262421" : "#828a98" }),
    qtdM2Tot:   { fontSize:12, color:"#6b7280", width:72, textAlign:"right", whiteSpace:"nowrap" },
    resumoBox:  { background:"#fff", border:"1px solid rgba(38,36,33,0.12)", borderRadius: 14, padding:"16px 18px" },
    resumoHdr:  { fontSize:11, color:"#555e6b", textTransform:"uppercase", letterSpacing:1.2, textAlign:"center", marginBottom:12, paddingBottom:10, borderBottom:"2px solid #d1d5db" },
    resumoSec:  { fontSize:11, color:"#6b7280", textTransform:"uppercase", letterSpacing:1, marginBottom:6, marginTop:14 },
    resumoVal:  { fontSize:19, fontWeight:700, color:"#262421" },
    resumoM2:   { fontSize:13, color:"#828a98", marginTop:2 },
    resumoLinha:{ display:"flex", justifyContent:"space-between", alignItems:"baseline", marginTop:4 },
    resumoArea: { background:"#f0f1f4", border:"1px solid #c0c5cf", borderRadius: 12, padding:"10px 14px", marginBottom:10, fontSize:13, color:"#374151" },
  };


  const GRUPO_DISPLAY = {
    "Por Loja":        "Loja",
    "Espaço Âncora":   "Espaço Âncora",
    "Áreas Comuns":    "Área Comum",
    "Por Apartamento": "Apartamento",
    "Galpao":          "Galpão",
  };

  const [gruposAbertos, setGruposAbertos] = useState({});
  // Recolhe o card inteiro de cômodos (esconde headers e listas) — útil pra
  // dar mais espaço ao resumo enquanto altera variáveis (toggles, configuração).
  const [cardComodosRecolhido, setCardComodosRecolhido] = useState(false);
  // Cômodo com popup visível (via hover OU via click no input)
  const [comodoAberto, setComodoAberto] = useState(null);
  // Abre o primeiro cômodo da lista AUTOMATICAMENTE quando o usuário entra
  // na tela do orçamento (UX desktop: não precisa passar o mouse pra começar
  // a preencher quantidades). Roda só uma vez, em useEffect com timeout de
  // 50ms pra dar tempo do comodosFlatRef.current ser populado pelo
  // primeiro render.
  //
  // RESTRITO AO DESKTOP: mobile tem UX própria (seletor inline em
  // ativoMobile, sem hover/popup), então não deve ser afetado.
  //
  // O abriuPrimeiroRef serve TAMBÉM como flag de "proteção": enquanto for
  // false, o useEffect [qtds] NÃO fecha o cômodo aberto (caso contrário,
  // qualquer mudança em qtds dispara elementFromPoint, que retorna null
  // quando o cursor está fora da lista, e fecharia o cômodo).
  // Quando o usuário move o mouse pela primeira vez sobre algum cômodo,
  // a flag vira true e o hover passa a comandar normalmente.
  const abriuPrimeiroRef = useRef(false);
  useEffect(() => {
    if (abriuPrimeiroRef.current) return;
    if (isMobileOrc) {
      abriuPrimeiroRef.current = true; // mobile: não usa, só marca
      return;
    }
    const t = setTimeout(() => {
      const flat = comodosFlatRef.current || [];
      if (flat.length > 0 && !comodoAberto) {
        setComodoAberto(flat[0]);
      }
    }, 50);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMobileOrc]);
  // MOBILE: cômodo onde o seletor [input] 0 1 2 3 4 está exibido inline.
  // null = comportamento default (primeiro da fila). Setado quando o usuário
  // toca em qualquer outro cômodo da lista de disponíveis pra "pular" pra ele.
  // Quando o cômodo sai de disponíveis (qty > 0), reseta pra null e o seletor
  // volta a ser exibido no primeiro da fila (próximo na sequência natural).
  const [comodoSelecionadoMobile, setComodoSelecionadoMobile] = useState(null);
  // Reseta o cômodo selecionado mobile quando ele sai de disponíveis (qty > 0
  // ou foi tocado/escolhido). O seletor migra automaticamente pro PRÓXIMO cômodo
  // ABAIXO na sequência natural — independente de qual era o ativo, sempre vai
  // pro de baixo. Implementação: como a lista flat preserva a ordem natural e o
  // cômodo selecionado já foi removido dela, o item no mesmo índice antigo na
  // nova lista É exatamente o próximo abaixo. Se o selecionado era o último,
  // pega o último disponível.
  const indiceAnteriorRef = useRef(null);
  useEffect(() => {
    // Captura o índice ANTIGO do cômodo selecionado, ANTES dele sair da lista.
    if (comodoSelecionadoMobile && comodosFlatRef.current) {
      const idx = comodosFlatRef.current.indexOf(comodoSelecionadoMobile);
      if (idx >= 0) indiceAnteriorRef.current = idx;
    }
  }, [comodoSelecionadoMobile]);
  useEffect(() => {
    if (!comodoSelecionadoMobile) return;
    const saiuDeDisponiveis = (qtds[comodoSelecionadoMobile] || 0) > 0
      || comodosTocados.has(comodoSelecionadoMobile);
    if (!saiuDeDisponiveis) return;
    // Saiu de disponíveis. Pega o próximo na sequência (mesmo índice na lista nova).
    const flat = comodosFlatRef.current || [];
    const idx = indiceAnteriorRef.current;
    if (flat.length === 0 || idx === null) {
      setComodoSelecionadoMobile(null);
      return;
    }
    const proximo = flat[idx] || flat[flat.length - 1] || null;
    setComodoSelecionadoMobile(proximo);
    indiceAnteriorRef.current = null;
  }, [qtds, comodosTocados, comodoSelecionadoMobile]);
  // Navegação por teclado: índice da quantidade (0-6) destacada visualmente.
  // Não confirma sozinho — só Enter confirma. Tab também navega mas não confirma.
  const [comodoQtdFocada, setComodoQtdFocada] = useState(null);
  // Ref atualizada a cada render: lista plana de cômodos disponíveis em ordem (todos os grupos)
  const comodosFlatRef = useRef([]);
  // Quando true, o popup está "travado" pelo clique no input:
  // - mouseLeave não fecha
  // - hover em outros cômodos é ignorado
  const [travado, setTravado] = useState(false);
  const comodoCloseRef = useRef(null);
  // Rastreia última posição do mouse para reabrir popup após a lista reorganizar
  const mousePosRef = useRef({ x: 0, y: 0 });
  useEffect(() => {
    const tracker = (e) => { mousePosRef.current = { x: e.clientX, y: e.clientY }; };
    document.addEventListener("mousemove", tracker, { passive: true });
    return () => document.removeEventListener("mousemove", tracker);
  }, []);

  // Hover: passou em cima
  function abrirComodo(nome) {
    if (travado) return; // travado → ignora hover
    if (comodoCloseRef.current) { clearTimeout(comodoCloseRef.current); comodoCloseRef.current = null; }
    setComodoAberto(nome);
    abriuPrimeiroRef.current = true; // usuário interagiu com cômodo
  }
  // Hover: saiu
  function agendarFecharComodo() {
    if (travado) return; // travado → não fecha
    if (comodoCloseRef.current) clearTimeout(comodoCloseRef.current);
    comodoCloseRef.current = setTimeout(() => {
      // Se o usuário ainda não interagiu (ainda tá na abertura inicial),
      // não fecha — mantém o cômodo inicial visível.
      if (abriuPrimeiroRef.current) {
        setComodoAberto(null);
      }
    }, 80);
  }

  // Após qtds mudar (cômodo selecionado → lista reorganiza), o browser não dispara
  // mouseenter/leave porque o cursor não se moveu. Detecta qual cômodo está sob o
  // cursor via elementFromPoint e abre ele. Usa requestAnimationFrame pra rodar
  // após o React commitar o DOM reorganizado.
  //
  // GUARD ABERTURA INICIAL: enquanto abriuPrimeiroRef.current === false (usuário
  // ainda não interagiu com cômodos), NÃO fecha o cômodo via setComodoAberto(null).
  // Isso protege a abertura automática do primeiro cômodo. Quando o cursor passa
  // por cima de qualquer cômodo, marca a flag como true e o controle volta ao
  // hover normal.
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      if (travado) return;
      const { x, y } = mousePosRef.current;
      if (x === 0 && y === 0) return;
      const el = document.elementFromPoint(x, y);
      if (!el) return;
      const wrap = el.closest && el.closest("[data-comodo-wrap]");
      const nome = wrap ? wrap.getAttribute("data-comodo-nome") : null;
      if (nome) {
        if (comodoCloseRef.current) { clearTimeout(comodoCloseRef.current); comodoCloseRef.current = null; }
        setComodoAberto(nome);
        abriuPrimeiroRef.current = true; // usuário interagiu com cômodo
      } else {
        // Não fecha enquanto a abertura inicial ainda não foi "consumida".
        if (abriuPrimeiroRef.current) {
          setComodoAberto(null);
        }
      }
    });
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qtds]);

  // Listener global: mousedown em qualquer lugar enquanto travado
  useEffect(() => {
    if (!travado) return;
    const handler = (e) => {
      // Clique dentro do próprio cômodo travado (input, números, ✕) → deixa o onClick deles decidir
      const wrap = e.target.closest && e.target.closest("[data-comodo-wrap]");
      const nomeClicado = wrap ? wrap.getAttribute("data-comodo-nome") : null;
      if (nomeClicado && nomeClicado === comodoAberto) return;

      // Clicou fora do cômodo travado → aplica valor digitado (se houver) e destrava
      const inputAtivo = document.activeElement;
      if (inputAtivo && inputAtivo.tagName === "INPUT" && comodoAberto) {
        const v = parseInt(inputAtivo.value) || 0;
        const qAtual = qtds[comodoAberto] || 0;
        if (v > 0 && v !== qAtual) setQtdAbs(comodoAberto, v);
      }

      setTravado(false);
      if (nomeClicado) {
        // Se caiu em outro cômodo, abre ele imediatamente
        setComodoAberto(nomeClicado);
      } else {
        setComodoAberto(null);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [travado, comodoAberto, qtds]);

  function toggleGrupo(grupo) {
    setGruposAbertos(prev => ({ ...prev, [grupo]: prev[grupo] === false ? true : false }));
  }
  function isGrupoAberto(grupo) { return gruposAbertos[grupo] !== false; }

  function setQtd(nome, delta) {
    setQtds(prev => ({ ...prev, [nome]: Math.max(0, (prev[nome] || 0) + delta) }));
  }

  // Define quantidade absoluta (não delta) — usado no hover com atalhos 1-6 e input livre
  function setQtdAbs(nome, val) {
    const v = Math.max(0, parseInt(val) || 0);
    setQtds(prev => {
      const next = { ...prev };
      if (v === 0) delete next[nome]; else next[nome] = v;
      return next;
    });
    // Marca como "tocado": permanece em escolhidos mesmo com qty=0
    setComodosTocados(prev => {
      const next = new Set(prev);
      next.add(nome);
      return next;
    });
  }

  // Remove totalmente: zera qty E tira de comodosTocados (volta pra disponíveis)
  function removerComodo(nome) {
    setQtds(prev => {
      const next = { ...prev };
      delete next[nome];
      return next;
    });
    setComodosTocados(prev => {
      const next = new Set(prev);
      next.delete(nome);
      return next;
    });
  }

  // ── Navegação por teclado nos cômodos (setas + Tab + Enter) ──
  // Refs pra ler valores mais recentes nos handlers
  const comodoAbertoRef = useRef(null);
  const comodoQtdFocadaRef = useRef(null);
  const trilhaHPopRef = useRef(null);
  useEffect(() => { comodoAbertoRef.current = comodoAberto; }, [comodoAberto]);
  useEffect(() => { comodoQtdFocadaRef.current = comodoQtdFocada; }, [comodoQtdFocada]);
  useEffect(() => { trilhaHPopRef.current = trilhaHPop; }, [trilhaHPop]);

  // Computa se está na fase de cômodos (perguntas concluídas)
  // Memoizado pra não recriar handler a cada render
  useEffect(() => {
    const ordem = ["referencia", "tipoObra", "tipoProjeto"];
    if (!isComercial) ordem.push("padrao", "tipologia", "tamanho");
    const VALS_EXT = { referencia, tipoObra, tipoProjeto, padrao, tipologia, tamanho };
    const proximaPendente = ordem.find(k => !VALS_EXT[k]);
    const concluido = !proximaPendente && !etapaEditando;
    if (!concluido || !configAtual) return;

    // Sequência de navegação: 0,1,2,3,4,5,6,"input"
    const SEQ = [0, 1, 2, 3, 4, 5, 6, "input"];

    // Helper: scrollar pra que o cômodo fique visível
    const scrollComodoEmFoco = (nome) => {
      setTimeout(() => {
        const el = document.querySelector(`[data-comodo-nome="${nome}"]`);
        if (el && typeof el.scrollIntoView === "function") {
          el.scrollIntoView({ block: "nearest", behavior: "smooth" });
        }
      }, 0);
    };

    const handler = (e) => {
      const tag = (document.activeElement?.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;

      // Não roda se popover da trilha horizontal está aberto (ele tem prioridade)
      if (trilhaHPopRef.current) return;

      const flat = comodosFlatRef.current;
      if (!flat || flat.length === 0) return;

      const aberto = comodoAbertoRef.current;
      const qtdIdx = comodoQtdFocadaRef.current;
      const idxAberto = aberto ? flat.indexOf(aberto) : -1;

      // ── ↓ ──
      if (e.key === "ArrowDown") {
        e.preventDefault();
        if (idxAberto === -1) {
          setComodoAberto(flat[0]);
          setComodoQtdFocada(1);
          scrollComodoEmFoco(flat[0]);
        } else {
          const proximo = flat[Math.min(idxAberto + 1, flat.length - 1)];
          setComodoAberto(proximo);
          setComodoQtdFocada(1);
          scrollComodoEmFoco(proximo);
        }
        return;
      }

      // ── ↑ ──
      if (e.key === "ArrowUp") {
        e.preventDefault();
        if (idxAberto === -1) {
          setComodoAberto(flat[0]);
          setComodoQtdFocada(1);
          scrollComodoEmFoco(flat[0]);
        } else {
          const anterior = flat[Math.max(idxAberto - 1, 0)];
          setComodoAberto(anterior);
          setComodoQtdFocada(1);
          scrollComodoEmFoco(anterior);
        }
        return;
      }

      // Demais: precisam de cômodo aberto
      if (!aberto) return;

      // ── ← / → ── (entre 0,1,2,3,4,5,6,"input" — wrap)
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setComodoQtdFocada(prev => {
          if (prev === null) return SEQ[SEQ.length - 1];
          const i = SEQ.indexOf(prev);
          return SEQ[(i - 1 + SEQ.length) % SEQ.length];
        });
        return;
      }
      if (e.key === "ArrowRight") {
        e.preventDefault();
        setComodoQtdFocada(prev => {
          if (prev === null) return SEQ[0];
          const i = SEQ.indexOf(prev);
          return SEQ[(i + 1) % SEQ.length];
        });
        return;
      }

      // ── Tab ──
      // Navega entre números do mesmo cômodo. Se chega no fim do último cômodo,
      // não faz preventDefault → navegador segue o foco natural pra próxima coisa da página.
      if (e.key === "Tab" && !e.shiftKey) {
        const i = qtdIdx === null ? -1 : SEQ.indexOf(qtdIdx);
        if (i < SEQ.length - 1) {
          // Vai pro próximo da sequência (incluindo "input")
          e.preventDefault();
          setComodoQtdFocada(SEQ[i + 1]);
        } else {
          // Está no "input" do cômodo atual → vai pro "0" do próximo cômodo
          if (idxAberto < flat.length - 1) {
            e.preventDefault();
            setComodoAberto(flat[idxAberto + 1]);
            setComodoQtdFocada(0);
            scrollComodoEmFoco(flat[idxAberto + 1]);
          }
          // Senão (último cômodo + input): NÃO preventDefault → Tab natural sai da página
          else {
            setComodoAberto(null);
            setComodoQtdFocada(null);
          }
        }
        return;
      }
      if (e.key === "Tab" && e.shiftKey) {
        const i = qtdIdx === null ? SEQ.length : SEQ.indexOf(qtdIdx);
        if (i > 0) {
          e.preventDefault();
          setComodoQtdFocada(SEQ[i - 1]);
        } else {
          // Está no "0" do cômodo atual → vai pro "input" do cômodo de cima
          if (idxAberto > 0) {
            e.preventDefault();
            setComodoAberto(flat[idxAberto - 1]);
            setComodoQtdFocada("input");
            scrollComodoEmFoco(flat[idxAberto - 1]);
          }
          // Senão (primeiro cômodo + 0): NÃO preventDefault → Shift+Tab natural sobe
          else {
            setComodoAberto(null);
            setComodoQtdFocada(null);
          }
        }
        return;
      }

      // ── Enter ──
      // No "input": só sai do modo teclado (não confirma nada).
      // Em número: aplica a quantidade focada e foca o "1" do próximo cômodo.
      if (e.key === "Enter") {
        if (qtdIdx === "input" || qtdIdx === null) {
          // Não confirma nada
          return;
        }
        e.preventDefault();
        setQtdAbs(aberto, qtdIdx);
        setTimeout(() => {
          const novaFlat = comodosFlatRef.current;
          if (!novaFlat || novaFlat.length === 0) {
            setComodoAberto(null);
            setComodoQtdFocada(null);
            return;
          }
          // O cômodo aplicado (qtdIdx 0 ou >0) sempre vira "tocado" e sai da lista de disponíveis.
          // Pegamos o próximo da lista atual na mesma posição.
          const novoIdx = Math.min(idxAberto, novaFlat.length - 1);
          const proximo = novaFlat[novoIdx];
          setComodoAberto(proximo);
          setComodoQtdFocada(1);
          scrollComodoEmFoco(proximo);
        }, 0);
        return;
      }

      // ── Esc ──
      if (e.key === "Escape") {
        setComodoAberto(null);
        setComodoQtdFocada(null);
        return;
      }
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [referencia, tipoObra, tipoProjeto, padrao, tipologia, tamanho, etapaEditando, isComercial, configAtual]);


  function getArea(nome) {
    if (!configAtual) return 0;
    const cfg = configAtual.comodos[nome];
    if (!cfg) return 0;
    const grupo = grupoDeComodo[nome];
    const tam = isComercial && grupo && grupoParams[grupo] ? grupoParams[grupo].tamanho : tamanho;
    if (!tam) return 0;
    const [L, W] = cfg.medidas[tam] || [0, 0];
    return L * W;
  }

  const fmtNum = (v) => v.toLocaleString("pt-BR", { minimumFractionDigits:2, maximumFractionDigits:2 });

  const modalTotSI   = calculo ? Math.round(((incluiArq?calculo.precoArq:0) + (incluiEng?calculo.precoEng:0) + (incluiMarcenaria?(calculo.precoMarc||0):0) + orcSomaDiversos(diversosValidos))*100)/100 : 0;
  const modalTotCI   = temImposto && modalTotSI > 0 ? Math.round(modalTotSI/(1-aliqImp/100)*100)/100 : modalTotSI;
  const modalImposto = temImposto ? Math.round((modalTotCI - modalTotSI)*100)/100 : 0;

  // Geração da proposta (antes estava no onClick do modal, agora extraída)
  function gerarProposta() {
    if (!calculo) return;
    const resumoDescritivo = (() => {
      // Só serviços diversos: o serviço e o que ele atende
      // ("Instituição de condomínio para 3 galpões existentes, …").
      const soDiversos = txtDescricaoDosDiversos({
        tipoObra, tipoProjeto, tipologia, calculo, qtdPavimentos,
        grupoQtds: isComercial ? grupoQtds : null,
        incluiArq, incluiEng, incluiMarcenaria, diversos: diversosValidos,
      });
      if (soDiversos) return soDiversos;
      const fmtN2 = v => v.toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2});
      const fmtArea = v => v > 0 ? fmtN2(v)+"m²" : null;
      // Prefixo "Construção nova de" ou "Reforma de"
      const tipoObraLower = (tipoObra || "").toLowerCase();
      const prefixo = txtPrefixoDaObra(tipoObraLower);
      // Helper: minúscula na primeira letra (para encaixar após "de ")
      const toLowerFirst = s => s.length > 0 ? s.charAt(0).toLowerCase() + s.slice(1) : s;
      if (isComercial && calculo?.isComercial) {
        const c = calculo;
        const partes = [];
        const nL = grupoQtds["Por Loja"]||0, nA = grupoQtds["Espaço Âncora"]||0;
        const nAp = grupoQtds["Por Apartamento"]||0, nG = grupoQtds["Galpao"]||0;
        if (nL>0 && c.blocosCom) { const b=c.blocosCom.find(x=>x.label==="Loja"); if(b) partes.push(`${nL} loja${nL!==1?"s":""} (${fmtArea(b.area1*nL)})`); }
        if (nA>0 && c.blocosCom) { const b=c.blocosCom.find(x=>x.label==="Âncora"); if(b) partes.push(`${nA} ${nA===1?"Espaço Âncora":"Espaços Âncoras"} (${fmtArea(b.area1*nA)})`); }
        if (nAp>0 && c.blocosCom) { const b=c.blocosCom.find(x=>x.label==="Apartamento"); if(b) partes.push(`${nAp} apartamento${nAp!==1?"s":""} (${fmtArea(b.area1*nAp)})`); }
        if (nG>0 && c.blocosCom) { const b=c.blocosCom.find(x=>x.label==="Galpão"); if(b) partes.push(`${nG} ${nG!==1?"galpões":"galpão"} (${fmtArea(b.area1*nG)})`); }
        if (c.blocosCom) { const bc=c.blocosCom.find(x=>x.label==="Área Comum"); if(bc) partes.push(`Área Comum (${fmtArea(bc.area1)})`); }
        const lista = partes.length>1 ? partes.slice(0,-1).join(", ")+" e "+partes[partes.length-1] : partes[0]||"";
        return `${prefixo}conjunto comercial, contendo ${lista}, totalizando ${fmtArea(c.areaTot||c.areaTotal)}.`;
      }
      // Empreendimento tem forma própria: prédio, unidades, garagem e comuns
      // são quatro coisas distintas, e a área "por unidade" não pode vir com a
      // garagem por dentro nem com a sauna do condomínio na lista de ambientes.
      if (tipoProjeto === "Empreendimento" && calculo) {
        const ehComum = (n) => (typeof ehComumDoEmpreendimento === "function") && ehComumDoEmpreendimento(n);
        const daUnidade = Object.entries(qtds).filter(([n,q]) => q > 0 && !ehComum(n));
        const dosComuns = Object.entries(qtds).filter(([n,q]) => q > 0 && ehComum(n));
        return txtDescricaoEmpreendimento({ calculo, tipoProjeto }, {
          prefixo,
          pavimentos: qtdPavimentos,
          comunsNomes: dosComuns.map(([n,q]) => formatComodo(n, q)),
          totalAmbientes: daUnidade.reduce((s,[,q]) => s + q, 0),
          ambientesUnidade: txtLista(daUnidade.map(([n,q]) => formatComodo(n, q))),
        });
      }
      const nUnid = calculo?.nRep || 1;
      const areaUni = calculo?.areaTotal || calculo?.areaTot || 0;
      const areaTotR = Math.round(areaUni * nUnid * 100)/100;
      const totalAmb = Object.entries(qtds).filter(([,q])=>q>0).reduce((s,[,q])=>s+q,0);
      // Usa formatComodo top-level (helpers PLURAIS_IRREG, GENERO_AMB, NUM_EXT_*)
      const itensFmt = Object.entries(qtds).filter(([,q])=>q>0).map(([nome,q]) => formatComodo(nome, q));
      const listaStr = itensFmt.length>1 ? itensFmt.slice(0,-1).join(", ")+" e "+itensFmt[itensFmt.length-1] : itensFmt[0]||"";
      const ed = txtEdificacao({ tipoProjeto, tipologia });
      if (nUnid>1) {
        const nExt = txtNumeroExtenso(nUnid, ed.um);
        return `${prefixo}${nExt} ${ed.plural} ${ed.tipPlural} idênticas, com ${fmtN2(areaUni)}m² por unidade, totalizando ${fmtN2(areaTotR)}m² de área construída. Cada unidade ${ed.composta} por ${totalAmb} ambientes: ${listaStr}.`;
      }
      return `${prefixo}${ed.um} ${ed.nome} ${ed.tip}, com ${fmtN2(areaUni)}m² de área construída, ${ed.composta} por ${totalAmb} ambientes: ${listaStr}.`;
    })();
    const { orcParaSalvar, formaPagamentoObj } = montarOrcParaSalvar();
    setPropostaData({
      tipoProjeto, tipoObra, padrao, tipologia, tamanho,
      qtdPavimentos, vagasPorUnidade,
      clienteNome, referencia,
      comodos: Object.entries(qtds).filter(([,q])=>q>0).map(([nome,qtd])=>({nome,qtd})),
      resumoDescritivo,
      grupoQtds: isComercial ? grupoQtds : null,
      calculo,
      incluiArq, incluiEng, incluiMarcenaria,
      diversos: diversosValidos,
      etapasIsoladas: Array.from(etapasIsoladas),
      tipoPgto, temImposto, aliqImp,
      descArq, parcArq, descPacote, parcPacote,
      descEtCtrt, parcEtCtrt, descPacCtrt, parcPacCtrt,
      etapasPct,
      totSI: modalTotSI, totCI: modalTotCI, impostoV: modalImposto,
      escritorio: esc, // Passa o escritório inteiro pra PropostaPreview/PDF lerem dados
      formaPagamento: formaPagamentoObj, // Fase 1 — objeto canônico
    });
    if (onSalvar) onSalvar(orcParaSalvar);
  }

  // O orçamento como o formulário está agora — o que "Gerar Orçamento" grava
  // e também o que "Salvar rascunho" grava (um só lugar para os campos).
  function montarOrcParaSalvar() {
    // ─── Objeto canônico de Forma de Pagamento (Fase 1 do refator) ───
    // Centraliza tudo o que foi configurado na Etapa 5. Lido pelo Preview
    // (BlocoFormaPagamentoView) e futuramente pelo PDF.
    const formaPagamentoObj = {
      formas:       formasSelecionadas,
      contratacoes: contratacoesSelecionadas,
      antecipado:   { descArq, descPac: descPacote },
      parcelas:     { parcArq, parcPac: parcPacote },
      final:        { entArq, entPac },
      etapa: {
        modalidades: modalidadesEtapa,
        etapas: (() => {
          // Garante Engenharia injetada como entry com flag eng:true
          const temEng = etapasPct.some(e => e.id === 5);
          return temEng ? etapasPct : [...etapasPct, { id: 5, nome: 'Engenharia', pct: 0, eng: true }];
        })(),
        isoladas: Array.from(etapasIsoladas),
        modalidadeEtapa: { desconto: descEtCtrt, parcelas: parcEtCtrt }, // Patch 1: etapa a etapa
        modalidade2: { desconto: descPacCtrt, parcelas: parcPacCtrt }, // Patch 1: etapas completas
      },
    };
    const orcParaSalvar = {
      ...(orcBase || {}),
      tipo: tipoProjeto, subtipo: tipoObra, tipologia, tamanho, padrao,
      cliente: clienteNome, referencia,
      comodos: Object.entries(qtds).filter(([,q])=>q>0).map(([nome,qtd])=>({nome,qtd})),
      repeticao: qtdRep > 0, nUnidades: qtdRep > 0 ? qtdRep : 1,
      vagasPorUnidade, qtdPavimentos,
      grupoQtds: isComercial ? grupoQtds : null,
      grupoParams: isComercial ? grupoParams : null,
      incluiArq, incluiEng, incluiMarcenaria,
      diversos: diversosValidos,
      etapasIsoladas: Array.from(etapasIsoladas),
      resultado: { ...calculo, precoArq: calculo?.precoArq || 0, precoEng: calculo?.precoEng || 0, precoMarc: calculo?.precoMarc || 0, areaTotal: calculo?.areaTotal || 0 },
      tipoPgto, temImposto, aliqImp,
      descArq, parcArq, descPacote, parcPacote,
      descEtCtrt, parcEtCtrt, descPacCtrt, parcPacCtrt,
      entArq, entPac, // Fase 1 — persistir Entrada+final
      etapasPct,
      totSI: modalTotSI, totCI: modalTotCI, impostoV: modalImposto,
      formaPagamento: formaPagamentoObj, // Fase 1 — objeto canônico
    };
    return { orcParaSalvar, formaPagamentoObj };
  }

  // ── Passo a passo e conferência (as cinco etapas) ──
  const definicoesOk = !!(tipoObra && tipoProjeto && (isComercial || (padrao && tipologia && tamanho)));
  const conferencia = orcConferencia({
    referencia, incluiArq, incluiEng, incluiMarcenaria, temDiversos: diversosValidos.length > 0, definicoesOk, temComodos, total: modalTotCI,
    formas: formasSelecionadas, descArq, descPac: descPacote,
    cidade: esc.cidade, responsavel: _respPrimeiro && _respPrimeiro.nome, cau: _respPrimeiro && _respPrimeiro.cau,
    logo: esc.logo, whatsapp: clienteWA,
  });
  const passoAtual = !propostaData ? (definicoesOk && referencia ? 2 : 1)
    : !etapaPagamentoConfirmada ? 3
    : 5;
  // Voltar a uma etapa já feita, sem perder o que foi preenchido nas outras.
  const irParaEtapa = (n) => {
    if (n <= 2) { setEtapaPagamentoConfirmada(false); setPropostaData(null); return; }
    if (n === 3) { setEtapaPagamentoConfirmada(false); return; }
    // a proposta (etapa 4) é o próprio documento: sobe para o topo dele
    if (n === 4) { try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch (e) { /* sem janela */ } }
  };
  const mostrarEtapas = !modoVer && !propostaReadOnlyForce && modoAbertura !== "ver";
  const travaAtePagamento = conferencia.some((c) => c.etapa <= 2 && c.bloqueia && !c.ok);
  const etapasEl = mostrarEtapas
    ? <div style={{ padding: "16px 16px 0" }}><EtapasDoOrcamento atual={passoAtual} checks={conferencia} aoIr={irParaEtapa} centro /></div>
    : null;

  if (propostaData) {
    // Fase 1 do refator — reconstrói formaPagamento dinamicamente. O propostaData
    // tem um snapshot antigo (de quando o usuário clicou "Continuar para proposta"),
    // mas se ele voltar pra Etapa 5 e mudar algo, esse snapshot fica desatualizado.
    // O liveData reflete o estado ATUAL do Form pai (single source of truth).
    const formaPagamentoLive = {
      formas:       formasSelecionadas,
      contratacoes: contratacoesSelecionadas,
      antecipado:   { descArq, descPac: descPacote },
      parcelas:     { parcArq, parcPac: parcPacote },
      final:        { entArq, entPac },
      etapa: {
        modalidades: modalidadesEtapa,
        etapas: (() => {
          const temEng = etapasPct.some(e => e.id === 5);
          return temEng ? etapasPct : [...etapasPct, { id: 5, nome: 'Engenharia', pct: 0, eng: true }];
        })(),
        isoladas: Array.from(etapasIsoladas),
        modalidadeEtapa: { desconto: descEtCtrt, parcelas: parcEtCtrt }, // Patch 1: etapa a etapa
        modalidade2: { desconto: descPacCtrt, parcelas: parcPacCtrt }, // Patch 1: etapas completas
      },
    };
    const liveData = {
      ...propostaData,
      tipoPgto, temImposto, aliqImp,
      resumoDescritivo: propostaData.resumoDescritivo || "",
      descArq, parcArq, descPacote, parcPacote,
      descEtCtrt, parcEtCtrt, descPacCtrt, parcPacCtrt,
      etapasPct,
      totSI: modalTotSI, totCI: modalTotCI, impostoV: modalImposto,
      formaPagamento: formaPagamentoLive, // sobrescreve o snapshot antigo
    };
    // Callback: salva snapshot da proposta no orçamento (cria v1, v2, ...)
    async function handleSalvarPropostaSnapshot(snapshot) {
      if (!onSalvar) throw new Error("Função de salvar não disponível");
      // Orçamento base pode ser null se é um novo orçamento — usa propostaData como fallback
      const base = orcBase || propostaData;
      const propostasAtuais = base.propostas || [];
      const nextVersao = proximaVersaoProposta(propostasAtuais);
      const novaProposta = { ...snapshot, versao: nextVersao };
      // Se ainda é rascunho, promove automaticamente pra "aberto" ao enviar primeira proposta
      const novoStatus = (!base.status || base.status === "rascunho") ? "aberto" : base.status;
      // Inicializa probabilidade em 50% quando enviar a primeira proposta (se não já estiver definida)
      const probInicial = base.probabilidade != null && [25, 50, 75].includes(base.probabilidade)
        ? base.probabilidade
        : 50;
      // Salva no orçamento (inclui todos os campos atuais do form + nova proposta)
      const orcAtualizado = {
        ...base,
        propostas: [...propostasAtuais, novaProposta],
        ultimaPropostaEm: snapshot.enviadaEm,
        status: novoStatus,
        probabilidade: probInicial,
      };
      await onSalvar(orcAtualizado);
      return novaProposta;
    }
    // Se já existe proposta salva no orçamento, passa a última pra pre-popular estados
    const ultimaProposta = (orcBase?.propostas && orcBase.propostas.length > 0)
      ? orcBase.propostas[orcBase.propostas.length - 1]
      : null;
    // Se já existe proposta salva da versão aberta, passa info pra read-only
    const propostaAbertaReadOnly = propostaData.propostaReadOnly || (ultimaProposta && modoVer ? {
      versao: ultimaProposta.versao,
      enviadaEm: ultimaProposta.enviadaEm,
    } : null);

    // ─── Etapa 5: Forma de Pagamento (Deploy 2) ───
    // Antes de mostrar o PropostaPreview, o usuário precisa configurar a forma
    // de pagamento. Sempre passa pela Etapa 5 (mesmo reabrindo proposta antiga),
    // conforme decisão de UX. Quando confirmar, etapaPagamentoConfirmada vira
    // true e cai no PropostaPreview normalmente.
    if (!etapaPagamentoConfirmada) {
      // Helpers de manipulação de etapasPct pra Etapa 5 (delegam pros setters
      // existentes, mantendo single source of truth no Form pai).
      const etapasComEng = etapasPct.some(e => e.id === 5)
        ? etapasPct
        : [...etapasPct, { id: 5, nome: "Engenharia", pct: 0, eng: true }];

      const _atualizarEtapaPctFP = (id, novoPct) => {
        // Replica lógica de cascata circular do PropostaPreviewEditorial
        // (paridade total com função atualizarEtapaPct, linha ~4586):
        // - Sem isolamento: edita livre
        // - Com isolamento: ajusta a próxima isolada (cascata circular)
        // - Eng (id=5) e etapas não isoladas: edição simples
        // - Cascata circular: última da lista volta pra primeira
        const clampedInt = Math.round(Math.max(0, Math.min(100, novoPct)));
        const temIso = etapasIsoladas.size > 0;
        if (!temIso || id === 5 || !etapasIsoladas.has(id)) {
          setEtapasPct(prev => prev.map(e => e.id === id ? { ...e, pct: clampedInt } : e));
          return;
        }
        const arqIso = etapasComEng.filter(e => e.id !== 5 && etapasIsoladas.has(e.id));
        if (arqIso.length === 1) {
          setEtapasPct(prev => prev.map(e => e.id === id ? { ...e, pct: clampedInt } : e));
          return;
        }
        const idxEd = arqIso.findIndex(e => e.id === id);
        const alvo = arqIso[(idxEd + 1) % arqIso.length];
        const ed = arqIso[idxEd];
        const pctAntigoEd = Math.round(Number(ed.pct));
        const pctAntigoAlvo = Math.round(Number(alvo.pct));
        const totalPar = pctAntigoEd + pctAntigoAlvo;
        const finalPct = Math.min(clampedInt, totalPar);
        setEtapasPct(prev => prev.map(e => {
          if (e.id === id) return { ...e, pct: finalPct };
          if (e.id === alvo.id) return { ...e, pct: totalPar - finalPct };
          return e;
        }));
      };

      const _atualizarEtapaNomeFP = (id, novoNome) => {
        setEtapasPct(prev => prev.map(e => e.id === id ? { ...e, nome: novoNome } : e));
      };

      const _adicionarEtapaFP = () => {
        setEtapasPct(prev => {
          const maxId = Math.max(0, ...prev.map(e => e.id));
          const novaId = Math.max(maxId, 5) + 1;
          // Insere antes da Engenharia se ela existir, senão no fim
          const idxEng = prev.findIndex(e => e.id === 5);
          const nova = { id: novaId, nome: "Nova etapa", pct: 0 };
          if (idxEng === -1) return [...prev, nova];
          return [...prev.slice(0, idxEng), nova, ...prev.slice(idxEng)];
        });
      };

      const _removerEtapaFP = (id) => {
        if (id <= 4 || id === 5) return; // protege etapas padrão
        setEtapasPct(prev => prev.filter(e => e.id !== id));
        if (etapasIsoladas.has(id)) {
          setEtapasIsoladas(prev => {
            const next = new Set(prev);
            next.delete(id);
            return next;
          });
        }
      };

      const _toggleIsoladaFP = (id) => {
        setEtapasIsoladas(prev => {
          // Patch 2 — lógica inversa: default todas marcadas (Set vazio = todas).
          // Quando o usuário "desmarca" pela primeira vez, preenche o Set com
          // todos os IDs **exceto** o que ele desmarcou. Toggle subsequente:
          //   - ID no Set → remove (desmarcar) → pode resultar em Set vazio
          //     se for a última, mas isso significa "nenhuma marcada"
          //   - ID não no Set → adiciona (marcar de novo)
          //   - Se Set passar a conter TODOS os IDs → zera (volta a "todas")
          const todosIds = etapasPct.map(e => e.id);
          // incluiEng decide se o id 5 entra no "todos"
          const todosIdsValidos = incluiEng ? [...todosIds, 5].filter((v, i, arr) => arr.indexOf(v) === i) : todosIds.filter(x => x !== 5);

          const isMarcado = prev.size === 0 || prev.has(id);
          let next;

          if (prev.size === 0) {
            // Primeiro toggle: usuário desmarcou uma etapa.
            // Preenche o Set com todas as outras (= "todas exceto essa").
            next = new Set(todosIdsValidos.filter(x => x !== id));
          } else {
            next = new Set(prev);
            if (isMarcado) {
              next.delete(id); // desmarcar
            } else {
              next.add(id); // remarcar
            }
            // Se Set agora contém TODOS os IDs válidos, zera (= "todas marcadas")
            if (next.size === todosIdsValidos.length &&
                todosIdsValidos.every(x => next.has(x))) {
              next = new Set();
            }
          }
          return next;
        });
      };

      // Valores base do orçamento — vêm do `calculo` (sem imposto). A Etapa 5
      // mostra os valores líquidos. Imposto continua sendo decidido no Passo 1
      // do Form e aplicado na renderização final do PropostaPreview.
      const _valorArqFP = propostaData.calculo?.precoArq || 0;
      const _valorEngFP = propostaData.calculo?.precoEng || 0;

      return (<>
        {etapasEl}
        <EtapaFormaPagamento
          valorArq={_valorArqFP}
          valorEng={_valorEngFP}
          incluiArq={incluiArq}
          incluiEng={incluiEng}
          valorMarc={propostaData.calculo?.precoMarc != null ? propostaData.calculo.precoMarc : orcPrecoMarcenaria(propostaData.calculo?.precoArq)}
          incluiMarc={!!incluiMarcenaria}
          diversos={(typeof txtDiversosParaValores === "function" ? txtDiversosParaValores(diversosValidos) : diversosValidos).map(d => ({ id: d.id, nome: d.nome, valor: Number(d.valor) || 0, ...(d.etapasPgto ? { etapasPgto: d.etapasPgto } : {}), ...(d.mostrarModalidades ? { mostrarModalidades: true } : {}) }))}
          aoDividirDiverso={dividirDiversoPgto}
          aoModalidadesDiverso={modalidadesDiversoPgto}
          formasSelecionadas={formasSelecionadas}
          setFormasSelecionadas={setFormasSelecionadas}
          contratacoesSelecionadas={contratacoesSelecionadas}
          setContratacoesSelecionadas={setContratacoesSelecionadas}
          descArq={descArq} setDescArq={setDescArq}
          descPac={descPacote} setDescPac={setDescPacote}
          parcArq={parcArq} setParcArq={setParcArq}
          parcPac={parcPacote} setParcPac={setParcPacote}
          entArq={entArq} setEntArq={setEntArq}
          entPac={entPac} setEntPac={setEntPac}
          etapas={etapasComEng}
          atualizarEtapaPct={_atualizarEtapaPctFP}
          atualizarEtapaNome={_atualizarEtapaNomeFP}
          adicionarEtapa={_adicionarEtapaFP}
          removerEtapa={_removerEtapaFP}
          isoladas={etapasIsoladas}
          toggleIsolada={_toggleIsoladaFP}
          descCompleto={descPacCtrt} setDescCompleto={setDescPacCtrt}
          parcCompleto={parcPacCtrt} setParcCompleto={setParcPacCtrt}
          descEtapa={descEtCtrt} setDescEtapa={setDescEtCtrt}
          parcEtapa={parcEtCtrt} setParcEtapa={setParcEtCtrt}
          modalidadesEtapa={modalidadesEtapa}
          setModalidadesEtapa={setModalidadesEtapa}
          resetValoresPagamento={() => {
            // Chamado quando o usuário muda a forma exclusiva na Tela 1.
            // Volta todos os valores configuráveis aos defaults.
            setDescArq(5);
            setDescPacote(10);
            setParcArq(3);
            setParcPacote(4);
            setEntArq(50);
            setEntPac(40);
            // Por etapa (Patch 1): defaults novos
            setDescEtCtrt(5);  // Contratação etapa a etapa: 5% antecipado
            setParcEtCtrt(2);  // Contratação etapa a etapa: 2x
            setDescPacCtrt(10); // Etapas completas: 10% antecipado
            setParcPacCtrt(4);  // Etapas completas: 4x
            setContratacoesSelecionadas(['arq', 'pac']);
            setModalidadesEtapa(['mod1', 'mod2']);
          }}
          onVoltar={() => { setPropostaData(null); }}
          onContinuar={() => {
            // Re-chama gerarProposta() pra refrescar o propostaData snapshot
            // com os values ATUAIS do Form pai. E incrementa previewRemountKey
            // pra forçar o React a remontar o PropostaPreview (resetando seus
            // useStates internos, que ficariam stale com o snapshot anterior).
            gerarProposta();
            setPreviewRemountKey(k => k + 1);
            // sem tela de escolha de modelo: vai direto para a proposta, no
            // modelo já usado (ou o Padrão); a troca fica na barrinha do topo
            setModeloEscolhido((m) => m || "01-editorial");
            setTemplateEdicaoConfirmada(true);
            setEtapaPagamentoConfirmada(true);
            // abre a proposta do topo: barra de modelo e passo a passo à vista
            setTimeout(() => { try { window.scrollTo(0, 0); } catch (e) { /* sem janela */ } }, 0);
          }}
        />
      </>);
    }

    // Escolha do modelo de orçamento (Fase 6e) — tela de seleção visual
    // entre os templates disponíveis. Aparece UMA vez por orçamento (após
    // etapa de pagamento, antes do template de edição). Pulada quando já
    // tem modeloEscolhido (vindo do snapshot) ou em modo read-only.
    // Não há mais tela própria: a escolha fica na barra pequena no topo da
    // proposta. Este bloco só segura algum caminho antigo sem modelo.
    if (false && !modeloEscolhido && !propostaReadOnlyForce) {
      return (<>
        {etapasEl}
        <EscolhaModeloOrcamento
          data={liveData}
          escritorio={esc}
          onVoltar={() => setEtapaPagamentoConfirmada(false)}
          onSelecionar={(id) => {
            setModeloEscolhido(id);
            // Pula a tela de Template de Edição — vai direto pro modelo
            setTemplateEdicaoConfirmada(true);
          }}
        />
      </>);
    }

    // Template de Edição (Fase 4): não é mais etapa do fluxo. Abre só pelo
    // botão "Editar" da proposta gerada, numa janela por cima do documento
    // (Cancelar fecha sem mexer; Salvar refaz a proposta com os textos).
    const liveDataComTemplate = {
      ...liveData,
      template: {
        textos: templateTextos || undefined,
        valores: templateValores || undefined,
        formaPagamento: templateFormaPagamento || undefined,
      },
    };
    const janelaEditarTudo = editandoTudo ? (
      <div role="dialog" aria-modal="true" aria-label="Editar o orçamento" data-vk-janela-editar-orcamento="1"
        style={{ position: "fixed", inset: 0, zIndex: 1000, background: "#f5f7fa", overflowY: "auto" }}>
        <TemplateEdicao
          modoEditar
          data={liveDataComTemplate}
          escritorio={esc}
          onVoltar={() => setEditandoTudo(false)}
          onPular={() => setEditandoTudo(false)}
          onProsseguir={(payload) => {
            setTemplateTextos(payload.textos);
            setTemplateValores(payload.valores);
            if (payload.formaPagamento) setTemplateFormaPagamento(payload.formaPagamento);
            setPreviewRemountKey((k) => k + 1);
            setEditandoTudo(false);
          }}
        />
      </div>
    ) : null;

    // Componente do modelo escolhido pela empresa (esc.modelo_default).
    // Fallback pro Padrão quando não definido. Permite que cada escritório
    // tenha seu modelo visual default sem mexer no backend (campo extra
    // entra no JSONB do escritório automaticamente).
    const ModeloComponente = getModeloOrcamento(esc.modelo_default);

    // Mescla textos + valores + formaPagamento do template em liveData. Quando
    // preenchidos, o modelo usa eles com prioridade sobre os defaults internos.
    // Também passa o templateId escolhido na tela de seleção (Fase 6e).
    const liveDataParaModelo = {
      ...liveData,
      templateId: modeloEscolhido || liveData.templateId || "01-editorial",
      ...(templateTextos || templateValores || templateFormaPagamento
        ? { template: { textos: templateTextos, valores: templateValores, formaPagamento: templateFormaPagamento } }
        : {}),
    };

    // na última etapa o passo a passo mora dentro do documento: é lá que
    // cidade, responsável e CAU se editam, e a conferência acompanha
    return <><ModeloComponente
      key={previewRemountKey}
      data={liveDataParaModelo}
      onVoltar={() => {
        // Volta pra Etapa 5 (Forma de Pagamento), passando pelo Template de
        // Edição no caminho. Reseta as duas flags pra que o fluxo refaça
        // ambas as etapas.
        setEtapaPagamentoConfirmada(false);
        setTemplateEdicaoConfirmada(false);
        setPropostaData(null);
      }}
      onSair={onVoltar}
      onSalvarProposta={handleSalvarPropostaSnapshot}
      propostaReadOnly={propostaAbertaReadOnly}
      propostaSnapshot={ultimaProposta}
      lockEdicao={propostaReadOnlyForce}
      conferenciaBase={mostrarEtapas ? conferencia : null}
      aoIrEtapa={irParaEtapa}
      aoEditarTudo={propostaReadOnlyForce ? null : () => setEditandoTudo(true)}
    />{janelaEditarTudo}</>;
  }

  return (
    <div style={C.wrap} ref={wrapRef} data-vk-orc-wrap>

      {/* ── Botão Voltar ── */}
      <div style={{ marginBottom:16 }}>
        <button onClick={handleVoltar} style={{ background:"none", border:"none", padding:"0", fontSize:13, color:"#828a98", cursor:"pointer", fontFamily:"inherit", display:"flex", alignItems:"center", gap:4 }}>
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M9 11L5 7l4-4" stroke="#828a98" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
          Voltar
        </button>
      </div>

      {mostrarEtapas && <EtapasDoOrcamento atual={passoAtual} checks={conferencia} aoIr={irParaEtapa} />}

      {/* ── Identificação ── */}
      <div style={{ display:"flex", flexDirection:"column", gap:4, marginBottom:18, maxWidth:600 }} data-vk-orc-id-header>
        <div style={{ fontSize:21, fontWeight:700, color:"#262421", padding:"4px 0" }}>{clienteNome || "—"}</div>
        {/* Referência editável inline abaixo do nome — só aparece após preencher na primeira pergunta */}
        {referencia && (
          <div style={{ display:"flex", alignItems:"center", gap:8 }}>
            {editandoRefInline ? (
              <input
                autoFocus
                type="text"
                value={referenciaTemp}
                onChange={e => setReferenciaTemp(e.target.value)}
                onKeyDown={e => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (referenciaTemp.trim()) {
                      setReferencia(referenciaTemp.trim());
                      setEditandoRefInline(false);
                    }
                  } else if (e.key === "Escape") {
                    setReferenciaTemp(referencia);
                    setEditandoRefInline(false);
                  }
                }}
                onBlur={() => {
                  if (referenciaTemp.trim()) {
                    setReferencia(referenciaTemp.trim());
                  } else {
                    setReferenciaTemp(referencia);
                  }
                  setEditandoRefInline(false);
                }}
                style={{
                  fontSize:14.5, fontWeight:500, color:"#262421",
                  border:"1px solid #c8cdd6", borderRadius:6,
                  padding:"4px 10px", outline:"none", fontFamily:"inherit",
                  minWidth:280, background:"#fff",
                }}
              />
            ) : (
              <span
                onClick={() => { setReferenciaTemp(referencia); setEditandoRefInline(true); }}
                style={{
                  fontSize:14.5, fontWeight:500, color:"#374151",
                  cursor:"pointer", padding:"4px 10px", borderRadius:6,
                  border:"1px solid transparent",
                  transition:"background 0.15s, border-color 0.15s",
                }}
                onMouseEnter={e => { e.currentTarget.style.background="#f4f5f7"; e.currentTarget.style.borderColor="#d1d5db"; }}
                onMouseLeave={e => { e.currentTarget.style.background="transparent"; e.currentTarget.style.borderColor="transparent"; }}
                title="Clique para editar">
                {referencia}
              </span>
            )}
          </div>
        )}
      </div>

      <section data-vk-orc-secao="projeto" style={{ background:"#fff", border:"1px solid rgba(38,36,33,0.12)", borderRadius:14, padding:"18px 18px 16px", marginBottom:16, maxWidth:1140, boxSizing:"border-box" }}>
          <div style={{ display:"grid", gap:3, marginBottom:14 }}>
            <div style={{ fontSize:15, fontWeight:700, color:"#111827" }}>1 · O projeto</div>
            <div style={{ fontSize:12.5, color:"#4b5563", lineHeight:1.5 }}>O que vai ser projetado. Estas respostas escolhem os cômodos e o preço por m² da próxima etapa.</div>
          </div>
      {/* ── Barra de toggles (Arq/Eng/Marc + Imposto + Repetição) — sempre visível ── */}
      <div data-vk-orc-toolbar style={{
        display:"flex", gap:16, flexWrap:"wrap", alignItems:"center",
        padding:"12px 16px", marginBottom:16, maxWidth:1100,
        background:"#f8fafc", border:"1px solid rgba(38,36,33,0.10)", borderRadius: 12,
      }}>
        {[
          { key:"incluiArq",        val:incluiArq,        set:setIncluiArq,        label:"Arquitetura"  },
          { key:"incluiEng",        val:incluiEng,        set:setIncluiEng,        label:"Engenharia"   },
          { key:"incluiMarcenaria", val:incluiMarcenaria, set:setIncluiMarcenaria, label:"Marcenaria"   },
        ].map(({ key, val, set, label }) => (
          <label key={key} data-tutorial-id={`toggle-${key}`} onClick={() => set(v => !v)} style={{ display:"flex", alignItems:"center", gap:8, cursor:"pointer", userSelect:"none" }}>
            <span style={{
              position:"relative", display:"inline-block",
              width:36, height:20, borderRadius: 14, flexShrink:0,
              background: val ? "#262421" : "#d1d5db",
              transition:"background 0.2s",
              cursor:"pointer",
            }}>
              <span style={{
                position:"absolute", top:3, left: val ? 19 : 3,
                width:14, height:14, borderRadius:"50%",
                background:"#fff",
                transition:"left 0.2s",
                boxShadow:"0 1px 3px rgba(0,0,0,0.2)",
              }} />
            </span>
            <span style={{ fontSize:14, color: val ? "#262421" : "#828a98", fontWeight: val ? 600 : 400, transition:"color 0.2s" }}>
              {label}
            </span>
          </label>
        ))}

        {/* Diversos: serviços avulsos (Incorporação, Instituição, Regularização,
            Interiores), sozinhos ou junto do projeto. */}
        <button type="button" data-vk-orc-diversos data-ativo={diversosValidos.length ? "1" : "0"} onClick={() => setModalDiversos(true)}
          style={{ display:"flex", alignItems:"center", gap:6, cursor:"pointer", fontFamily:"inherit",
            fontSize:14, fontWeight: diversosValidos.length ? 600 : 400,
            color: diversosValidos.length ? "#fff" : "#262421",
            background: diversosValidos.length ? "#262421" : "#fff",
            border:"1px solid " + (diversosValidos.length ? "#262421" : "#d0d4db"), borderRadius:999, padding:"4px 12px" }}>
          Diversos{diversosValidos.length ? ` · ${diversosValidos.length}` : ""}
        </button>

        {/* Toggle Imposto + input de alíquota (só quando ligado) */}
        <label onClick={() => setTemImposto(v => !v)} style={{ display:"flex", alignItems:"center", gap:8, cursor:"pointer", userSelect:"none" }}>
          <span style={{
            position:"relative", display:"inline-block",
            width:36, height:20, borderRadius: 14, flexShrink:0,
            background: temImposto ? "#262421" : "#d1d5db",
            transition:"background 0.2s",
            cursor:"pointer",
          }}>
            <span style={{
              position:"absolute", top:3, left: temImposto ? 19 : 3,
              width:14, height:14, borderRadius:"50%",
              background:"#fff",
              transition:"left 0.2s",
              boxShadow:"0 1px 3px rgba(0,0,0,0.2)",
            }} />
          </span>
          <span style={{ fontSize:14, color: temImposto ? "#262421" : "#828a98", fontWeight: temImposto ? 600 : 400, transition:"color 0.2s" }}>
            Imposto
          </span>
        </label>
        {temImposto && (
          <div style={{ display:"flex", alignItems:"center", gap:0, marginLeft:-8 }}>
            {editandoAliq ? (
              <input
                ref={el => {
                  if (el) {
                    // Foco explícito: autoFocus no iOS Safari pode falhar quando o
                    // elemento entra condicionalmente no DOM, fazendo o foco "vazar"
                    // pra outros inputs visíveis (ex: input de Referência abaixo).
                    el.focus();
                    try { el.select(); } catch {}
                  }
                }}
                type="number" min="0" max="100" step="0.5"
                defaultValue={aliqImp}
                onBlur={e => { const v = parseFloat(e.target.value)||0; setAliqImp(Math.max(0, Math.min(100, v))); setEditandoAliq(false); }}
                onKeyDown={e => { if(e.key==="Enter"||e.key==="Escape"){ const v=parseFloat(e.target.value)||0; setAliqImp(Math.max(0, Math.min(100, v))); setEditandoAliq(false); } }}
                className="no-spin"
                style={{ width:48, textAlign:"center", fontSize:13, fontWeight:600, border:"1px solid #333", borderRadius:5, padding:"1px 4px", outline:"none", fontFamily:"inherit", MozAppearance:"textfield" }}
              />
            ) : (
              <span
                onClick={() => setEditandoAliq(true)}
                title="Clique para editar"
                style={{
                  fontSize:13, fontWeight:700, color:"#262421",
                  padding:"3px 8px", border:"1px solid #d0d4db", borderRadius:5,
                  background:"#fff", cursor:"text",
                }}>
                {aliqImp}%
              </span>
            )}
          </div>
        )}

        {tipoProjeto !== "Conj. Comercial" && (
          <div style={{ display:"flex", alignItems:"center", gap:6, paddingLeft:12, marginLeft:4, borderLeft:"2px solid #d1d5db" }}>
            <span style={{ fontSize:14, color:"#828a98" }}>Repetição</span>
            <button style={{ width:22, height:22, borderRadius:5, border:"1px solid #d0d4db", background:"#fff", fontSize:14, cursor:"pointer", fontFamily:"inherit", display:"flex", alignItems:"center", justifyContent:"center", lineHeight:1, color:"#374151" }}
              onClick={() => setQtdRep(n => Math.max(0, n - 1))}>−</button>
            {editandoRep ? (
              <input
                ref={el => {
                  if (el) {
                    el.focus();
                    try { el.select(); } catch {}
                  }
                }}
                type="number" min="0"
                defaultValue={qtdRep}
                onBlur={e => { const v = parseInt(e.target.value)||0; setQtdRep(Math.max(0,v)); setEditandoRep(false); }}
                onKeyDown={e => { if(e.key==="Enter"||e.key==="Escape"){ const v=parseInt(e.target.value)||0; setQtdRep(Math.max(0,v)); setEditandoRep(false); } }}
                className="no-spin"
                style={{ width:36, textAlign:"center", fontSize:13, fontWeight:600, border:"1px solid #333", borderRadius:5, padding:"1px 4px", outline:"none", fontFamily:"inherit", MozAppearance:"textfield" }}
              />
            ) : (
              <span
                onClick={() => setEditandoRep(true)}
                title="Clique para digitar"
                style={{ fontSize:13, fontWeight: qtdRep > 0 ? 700 : 400, minWidth:16, textAlign:"center", color: qtdRep > 0 ? "#262421" : "#9ca3af", cursor:"text" }}>
                {qtdRep}
              </span>
            )}
            <button style={{ width:22, height:22, borderRadius:5, border:"1px solid #d0d4db", background:"#fff", fontSize:14, cursor:"pointer", fontFamily:"inherit", display:"flex", alignItems:"center", justifyContent:"center", lineHeight:1, color:"#374151" }}
              onClick={() => setQtdRep(n => n + 1)}>+</button>
          </div>
        )}

        {/* Vagas por unidade — só no empreendimento. A garagem saiu de dentro
            dos cômodos da unidade e passou a ser calculada daqui. */}
        {tipoProjeto === "Empreendimento" && (
          <div style={{ display:"flex", alignItems:"center", gap:6, paddingLeft:12, marginLeft:4, borderLeft:"2px solid #d1d5db" }}>
            <span style={{ fontSize:14, color:"#828a98" }}>Vagas/unid.</span>
            <button style={{ width:22, height:22, borderRadius:5, border:"1px solid #d0d4db", background:"#fff", fontSize:14, cursor:"pointer", fontFamily:"inherit", display:"flex", alignItems:"center", justifyContent:"center", lineHeight:1, color:"#374151" }}
              onClick={() => setVagasPorUnidade(n => Math.max(0, n - 1))}>−</button>
            {editandoVagas ? (
              <input
                ref={el => { if (el) { el.focus(); try { el.select(); } catch {} } }}
                type="number" min="0"
                defaultValue={vagasPorUnidade}
                onBlur={e => { const v = parseInt(e.target.value)||0; setVagasPorUnidade(Math.max(0,v)); setEditandoVagas(false); }}
                onKeyDown={e => { if(e.key==="Enter"||e.key==="Escape"){ const v=parseInt(e.target.value)||0; setVagasPorUnidade(Math.max(0,v)); setEditandoVagas(false); } }}
                className="no-spin"
                style={{ width:36, textAlign:"center", fontSize:13, fontWeight:600, border:"1px solid #333", borderRadius:5, padding:"1px 4px", outline:"none", fontFamily:"inherit", MozAppearance:"textfield" }}
              />
            ) : (
              <span onClick={() => setEditandoVagas(true)} title="Clique para digitar"
                style={{ fontSize:13, fontWeight: vagasPorUnidade > 0 ? 700 : 400, minWidth:16, textAlign:"center", color: vagasPorUnidade > 0 ? "#262421" : "#9ca3af", cursor:"text" }}>
                {vagasPorUnidade}
              </span>
            )}
            <button style={{ width:22, height:22, borderRadius:5, border:"1px solid #d0d4db", background:"#fff", fontSize:14, cursor:"pointer", fontFamily:"inherit", display:"flex", alignItems:"center", justifyContent:"center", lineHeight:1, color:"#374151" }}
              onClick={() => setVagasPorUnidade(n => n + 1)}>+</button>
          </div>
        )}

        {/* Pavimentos — decide qual CUB entra: até 4 é PP-4, acima é R-8. */}
        {tipoProjeto === "Empreendimento" && (
          <div style={{ display:"flex", alignItems:"center", gap:6, paddingLeft:12, marginLeft:4, borderLeft:"2px solid #d1d5db" }}>
            <span style={{ fontSize:14, color:"#828a98" }}>Pavimentos</span>
            <button style={{ width:22, height:22, borderRadius:5, border:"1px solid #d0d4db", background:"#fff", fontSize:14, cursor:"pointer", fontFamily:"inherit", display:"flex", alignItems:"center", justifyContent:"center", lineHeight:1, color:"#374151" }}
              onClick={() => setQtdPavimentos(n => Math.max(0, n - 1))}>−</button>
            {editandoPav ? (
              <input
                ref={el => { if (el) { el.focus(); try { el.select(); } catch {} } }}
                type="number" min="0"
                defaultValue={qtdPavimentos}
                onBlur={e => { const v = parseInt(e.target.value)||0; setQtdPavimentos(Math.max(0,v)); setEditandoPav(false); }}
                onKeyDown={e => { if(e.key==="Enter"||e.key==="Escape"){ const v=parseInt(e.target.value)||0; setQtdPavimentos(Math.max(0,v)); setEditandoPav(false); } }}
                className="no-spin"
                style={{ width:36, textAlign:"center", fontSize:13, fontWeight:600, border:"1px solid #333", borderRadius:5, padding:"1px 4px", outline:"none", fontFamily:"inherit", MozAppearance:"textfield" }}
              />
            ) : (
              <span onClick={() => setEditandoPav(true)} title="Até 4 pavimentos usa o CUB PP-4; acima, o R-8"
                style={{ fontSize:13, fontWeight: qtdPavimentos > 0 ? 700 : 400, minWidth:16, textAlign:"center", color: qtdPavimentos > 0 ? "#262421" : "#9ca3af", cursor:"text" }}>
                {qtdPavimentos}
              </span>
            )}
            <button style={{ width:22, height:22, borderRadius:5, border:"1px solid #d0d4db", background:"#fff", fontSize:14, cursor:"pointer", fontFamily:"inherit", display:"flex", alignItems:"center", justifyContent:"center", lineHeight:1, color:"#374151" }}
              onClick={() => setQtdPavimentos(n => n + 1)}>+</button>
            <span style={{ fontSize:10.5, color:"#9aa1ac" }}>
              {qtdPavimentos > 4 ? "R-8" : "PP-4"}
            </span>
          </div>
        )}
      </div>

      {/* Serviços diversos escolhidos: nome e valor; clique para editar */}
      {diversosValidos.length > 0 && (
        <div data-vk-orc-diversos-lista style={{ display:"flex", flexWrap:"wrap", gap:6, margin:"-6px 0 14px", maxWidth:1100 }}>
          {diversosValidos.map(d => (
            <button key={d.id} type="button" onClick={() => setModalDiversos(true)}
              style={{ fontSize:12, color:"#374151", background:"#f3f4f6", border:"1px solid #e5e7eb", borderRadius:8, padding:"4px 10px", cursor:"pointer", fontFamily:"inherit", textAlign:"left" }}>
              {d.nome} · <strong>{(Number(d.valor) || 0).toLocaleString("pt-BR", { style:"currency", currency:"BRL" })}</strong>
            </button>
          ))}
        </div>
      )}
      {modalDiversos && (
        <ModalServicosDiversos
          inicial={diversos}
          aoCancelar={() => setModalDiversos(false)}
          aoSalvar={(lista) => { setDiversos(lista); setModalDiversos(false); }}
        />
      )}

      {/* ── Fluxo sequencial: shell 2 colunas, card central + trilha lateral direita ── */}
      {(() => {
        // Etapas em ordem. Referência é a 1ª. Tipologia/padrão/tamanho só se !isComercial.
        const ordem = ["referencia", "tipoObra", "tipoProjeto"];
        if (!isComercial) ordem.push("padrao", "tipologia", "tamanho");

        // VALS expandido inclui referência
        const VALS_EXT = { referencia, ...VALS };

        // Etapa atual: a primeira sem valor, OU a etapa que o usuário clicou pra editar
        const proximaPendente = ordem.find(k => !VALS_EXT[k]);
        const etapaAtual = etapaEditando || proximaPendente;
        const concluido = !proximaPendente && !etapaEditando;
        const stepIdx = etapaAtual ? ordem.indexOf(etapaAtual) : ordem.length;

        // Labels e hints
        const LABELS_EXT = { referencia: "Referência", ...LABELS };
        const TITLES = {
          referencia:  "Dê uma referência a esse projeto",
          tipoObra:    "Construção nova, reforma ou existente?",
          tipoProjeto: "Qual o tipo de projeto?",
          padrao:      "Qual o padrão construtivo?",
          tipologia:   "Qual a tipologia?",
          tamanho:     "Qual o tamanho dos ambientes?",
        };
        const HINTS = {
          referencia:  "Ex: nome da casa, endereço ou bairro.",
          tipoObra:    "Define se é construção nova, reforma de algo existente ou uma edificação existente, sem obra.",
          tipoProjeto: "Cada tipo destrava um conjunto diferente de cômodos e variáveis.",
          padrao:      "Define o índice de preço base do projeto.",
          tipologia:   "Térreo (1 pavimento) ou sobrado (2+ pavimentos).",
          tamanho:     "Define as medidas-padrão de cada cômodo.",
        };

        // Se já concluiu todas as etapas, renderiza só a trilha horizontal compacta
        // (referência fica editável só pelo texto inline abaixo do nome do cliente)
        if (concluido) {
          // Remove "referencia" da trilha horizontal
          const ordemH = ordem.filter(k => k !== "referencia");
          return (
            <div className="vk-trilha-h" style={{ maxWidth: 1100 }}>
              {ordemH.flatMap((k, i) => {
                const val = VALS_EXT[k];
                const isOpen = trilhaHPop?.key === k;
                const items = [
                  <button
                    key={k}
                    type="button"
                    className={"vk-trilha-h-node" + (isOpen ? " is-open" : "")}
                    data-tk={k}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isOpen) { setTrilhaHPop(null); return; }
                      const r = e.currentTarget.getBoundingClientRect();
                      setTrilhaHPop({ key: k, top: r.bottom + 6, left: r.left });
                    }}
                    title={`Editar ${LABELS_EXT[k]}`}>
                    <span className="vk-trilha-h-dot"></span>
                    <span className="vk-trilha-h-key">{LABELS_EXT[k]}</span>
                    <span className="vk-trilha-h-val">{displayOpcao(k, val)}</span>
                    <span className="vk-trilha-h-caret">▾</span>
                  </button>
                ];
                if (i < ordemH.length - 1) {
                  items.push(<span key={k + "-sep"} className="vk-trilha-h-sep"></span>);
                }
                return items;
              })}
            </div>
          );
        }

        return (
          <div className="vk-flow-shell">
            {/* ─── ÁREA CENTRAL ─── */}
            <div className="vk-flow-stage">
              {etapaAtual && (
                <div className={"vk-flow2-card" + (etapaAtual !== "referencia" ? " is-options" : "")} key={"card-" + etapaAtual + "-" + opcaoEscolhida}>
                  <div className="vk-flow2-progress">
                    PERGUNTA {String(stepIdx + 1).padStart(2, "0")} / {String(ordem.length).padStart(2, "0")}
                  </div>
                  <h2 className="vk-flow2-title">{TITLES[etapaAtual]}</h2>
                  <p className="vk-flow2-hint">{HINTS[etapaAtual]}</p>

                  {/* Input texto para "referencia" */}
                  {etapaAtual === "referencia" ? (
                    <div className="vk-flow2-input-wrap">
                      <input
                        ref={el => {
                          if (el) {
                            // Foca apenas na primeira vez que o input monta nesta etapa,
                            // E SOMENTE no desktop. No mobile, auto-focus é confuso (teclado
                            // abre sem o usuário pedir) e pior, rouba o foco quando o
                            // usuário toca em outros campos editáveis (alíquota, repetição).
                            // No mobile o usuário simplesmente toca no input pra editar.
                            if (!isMobileOrc && !opcaoEscolhida && !referenciaInputFocadoRef.current) {
                              referenciaInputFocadoRef.current = true;
                              setTimeout(() => { try { el.focus(); } catch {} }, 50);
                            }
                          } else {
                            referenciaInputFocadoRef.current = false;
                          }
                        }}
                        className={"vk-flow2-input" + (opcaoEscolhida ? " is-chosen" : "")}
                        type="text"
                        data-tutorial-id="campo-referencia"
                        placeholder="Digite a referência do projeto"
                        value={referenciaTemp}
                        onChange={e => setReferenciaTemp(e.target.value)}
                        disabled={!!opcaoEscolhida}
                        onKeyDown={e => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            confirmarReferencia();
                          } else if (e.key === "Escape") {
                            setReferenciaTemp(referencia);
                            setEtapaEditando(null);
                          }
                        }}
                        onBlur={() => {
                          // Só confirma no blur se tem conteúdo (referência é obrigatória)
                          if (referenciaTemp.trim() && !opcaoEscolhida) {
                            confirmarReferencia();
                          }
                        }}
                      />
                      <div className="vk-flow2-input-hint">
                        Pressione <strong>Enter</strong> para confirmar ou clique fora do campo.
                      </div>
                    </div>
                  ) : (
                    /* Tabela de opções */
                    <div className="vk-flow2-table">
                      <div className="vk-flow2-table-head">
                        {/* No mobile, mostra a pergunta aqui (substitui o "OPÇÕES")
                            já que o título grande acima é escondido. No desktop,
                            mostra "OPÇÕES" como sempre, e a pergunta fica no h2 acima. */}
                        <span className="vk-flow2-table-head-label">OPÇÕES</span>
                        <span className="vk-flow2-table-head-question">{TITLES[etapaAtual]}</span>
                        <span>{(OPCOES[etapaAtual] || []).length}</span>
                      </div>
                      {(OPCOES[etapaAtual] || []).map((op, i) => {
                        const isChosen = opcaoEscolhida === op;
                        const isFading = !!opcaoEscolhida && !isChosen;
                        const isFocused = opcaoFocada === i && !opcaoEscolhida;
                        let cls = "vk-flow2-row";
                        if (isChosen) cls += " is-chosen";
                        if (isFading) cls += " is-fading";
                        if (isFocused) cls += " is-focused";
                        return (
                          <button
                            key={op}
                            className={cls}
                            data-tutorial-id={`opcao-${etapaAtual}-${tutorialSlug(op)}`}
                            style={{ animationDelay: `${i * 50}ms` }}
                            disabled={!!opcaoEscolhida}
                            onClick={() => {
                              if (opcaoEscolhida) return;
                              setOpcaoEscolhida(op);
                              setTimeout(() => {
                                SETS[etapaAtual](op);
                                setEtapaEditando(null);
                                setOpcaoEscolhida(null);
                              }, 450);
                            }}>
                            <span className="vk-flow2-row-idx">{String(i + 1).padStart(2, "0")}</span>
                            <span className="vk-flow2-row-text">{displayOpcao(etapaAtual, op)}</span>
                            <span className="vk-flow2-row-arrow">→</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* ─── TRILHA VERTICAL LATERAL DIREITA ─── */}
            <aside className="vk-trilha-rail">
              <div className="vk-trilha-rail-title">Definições do projeto</div>
              <div className="vk-trilha-list">
                <div className="vk-trilha-line"></div>
                {ordem.map((k, i) => {
                  const val = VALS_EXT[k];
                  const isActive = etapaAtual === k;
                  const isDone = !!val && !isActive;
                  const isFuture = !val && !isActive;
                  let dotCls = "vk-trilha-dot";
                  if (isActive) dotCls += " vk-trilha-dot-active";
                  else if (isFuture) dotCls += " vk-trilha-dot-future";

                  return (
                    <div
                      key={k}
                      className={"vk-trilha-node" + (isDone ? " is-done" : "") + (isFuture ? " vk-trilha-node-future" : "")}
                      onClick={() => {
                        if (!isDone) return;
                        if (k === "referencia") setReferenciaTemp(referencia);
                        setEtapaEditando(etapaEditando === k ? null : k);
                      }}
                      style={{ animationDelay: `${i * 60}ms` }}>
                      <span className={dotCls}></span>
                      <div className="vk-trilha-text">
                        <span className="vk-trilha-key">{LABELS_EXT[k]}</span>
                        <span className={val ? "vk-trilha-val" : "vk-trilha-val-pending"}>
                          {val ? displayOpcao(k, val) : (isActive ? "aguardando..." : "—")}
                          {isDone && <span className="vk-trilha-caret">▾</span>}
                        </span>
                      </div>

                      {/* Popover de edição inline (lado esquerdo do nó) */}
                      {etapaEditando === k && k !== "referencia" && (
                        <div className="vk-trilha-edit" onClick={e => e.stopPropagation()}>
                          <div className="vk-trilha-edit-head">EDITAR · {LABELS_EXT[k]}</div>
                          {(OPCOES[k] || []).map(op => (
                            <button
                              key={op}
                              className={"vk-trilha-edit-row" + (val === op ? " is-selected" : "")}
                              onClick={() => {
                                SETS[k](op);
                                setEtapaEditando(null);
                              }}>
                              <span className="vk-trilha-edit-bullet"></span>
                              <span style={{ flex:1, fontWeight:500 }}>{displayOpcao(k, op)}</span>
                            </button>
                          ))}
                        </div>
                      )}
                      {/* Popover de edição da Referência (input texto) */}
                      {etapaEditando === k && k === "referencia" && (
                        <div className="vk-trilha-edit" onClick={e => e.stopPropagation()}>
                          <div className="vk-trilha-edit-head">EDITAR · REFERÊNCIA</div>
                          <input
                            className="vk-trilha-edit-input"
                            autoFocus
                            type="text"
                            value={referenciaTemp}
                            onChange={e => setReferenciaTemp(e.target.value)}
                            onKeyDown={e => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                if (referenciaTemp.trim()) {
                                  setReferencia(referenciaTemp.trim());
                                  setEtapaEditando(null);
                                }
                              } else if (e.key === "Escape") {
                                setReferenciaTemp(referencia);
                                setEtapaEditando(null);
                              }
                            }}
                          />
                          <div className="vk-trilha-edit-actions">
                            <button className="vk-trilha-edit-btn" onClick={() => { setReferenciaTemp(referencia); setEtapaEditando(null); }}>Cancelar</button>
                            <button className="vk-trilha-edit-btn vk-trilha-edit-btn-primary"
                              onClick={() => {
                                if (referenciaTemp.trim()) {
                                  setReferencia(referenciaTemp.trim());
                                  setEtapaEditando(null);
                                }
                              }}>Salvar</button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </aside>
          </div>
        );
      })()}


      </section>

      {/* ── Cômodos + Resumo ── */}
      {!!(tamanho || isComercial) && !!configAtual && (
        <section data-vk-orc-secao="comodos" style={{ background:"#fff", border:"1px solid rgba(38,36,33,0.12)", borderRadius:14, padding:"18px 18px 16px", marginBottom:16, maxWidth:1140, boxSizing:"border-box" }}>
          <div style={{ display:"grid", gap:3, marginBottom:14 }}>
            <div style={{ fontSize:15, fontWeight:700, color:"#111827" }}>2 · Cômodos e valor</div>
            <div style={{ fontSize:12.5, color:"#4b5563", lineHeight:1.5 }}>Quantos de cada cômodo. A área e o valor ao lado mudam na hora; a conferência mostra o que ainda falta para a proposta.</div>
          </div>
        <div data-vk-orc-comodos-shell data-tutorial-id="painel-comodos" style={{ display:"grid", gridTemplateColumns:"1.4fr 1fr", gap:20, alignItems:"start",
          animation:"slideUp 0.5s ease forwards",
          marginTop:0,
          maxWidth:1100,
        }}>

          <div data-vk-orc-comodos-card style={{
            background:"#fff",
            border:"1px solid rgba(38,36,33,0.12)",
            borderRadius: 14,
            maxHeight: cardComodosRecolhido ? "none" : 560,
            overflowY: cardComodosRecolhido ? "visible" : "auto",
            padding:"4px 12px",
          }}>
            {/* Header com setinha pra recolher/expandir TODO o card de cômodos.
                Aparece sempre que a seção de cômodos está visível, mesmo sem
                quantidade preenchida. Permite esconder a lista inteira (headers +
                cômodos) e focar nas variáveis e no resumo, sem precisar rolar. */}
            <button
                type="button"
                onClick={() => setCardComodosRecolhido(v => !v)}
                title={cardComodosRecolhido ? "Mostrar cômodos" : "Esconder cômodos"}
                aria-label={cardComodosRecolhido ? "Mostrar cômodos" : "Esconder cômodos"}
                style={{
                  display:"flex", alignItems:"center", justifyContent:"space-between",
                  width:"100%", padding:"8px 4px",
                  background:"transparent", border:"none",
                  cursor:"pointer", fontFamily:"inherit",
                  borderBottom: cardComodosRecolhido ? "none" : "1px solid #f4f5f7",
                  marginBottom: cardComodosRecolhido ? 0 : 4,
                }}>
                <span style={{ fontSize:11, fontWeight:600, color:"#828a98", textTransform:"uppercase", letterSpacing:"0.08em" }}>
                  Cômodos
                </span>
                <svg width="14" height="14" viewBox="0 0 12 12" fill="none"
                  style={{ transform: cardComodosRecolhido ? "rotate(180deg)" : "rotate(0)", transition:"transform 0.2s", flexShrink:0 }}>
                  <path d="M2 8l4-4 4 4" stroke="#828a98" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </button>

            {!cardComodosRecolhido && (<>

            {/* Container 1 coluna */}
            <div>
            {(() => {
              // Popula ref com lista plana de cômodos disponíveis em ordem (pra navegação por teclado)
              const flat = [];
              Object.entries(configAtual.grupos).forEach(([grupo, nomes]) => {
                const isTerrea = tipologia === "Térreo" || tipologia === "Térrea";
                if (isTerrea && grupo === "Outros") return;
                nomes.forEach(n => {
                  if (!comodosTocados.has(n) && (qtds[n] || 0) === 0) flat.push(n);
                });
              });
              comodosFlatRef.current = flat;
              return null;
            })()}
            {Object.entries(configAtual.grupos).filter(([grupo]) => {
                const isTerrea = tipologia === "Térreo" || tipologia === "Térrea";
                if (isTerrea && grupo === "Outros") return false;
                return true;
              }).map(([grupo, nomes]) => {
              // Split: escolhidos vs disponíveis
              // Escolhidos: aparece se já foi tocado (mesmo que qty=0 agora)
              const escolhidos  = nomes.filter(n => comodosTocados.has(n) || (qtds[n] || 0) > 0);
              const disponiveis = nomes.filter(n => !comodosTocados.has(n) && (qtds[n] || 0) === 0);
              const m2Grupo  = escolhidos.reduce((s,n) => s + getArea(n) * (qtds[n]||0), 0);
              const qtdGrupo = escolhidos.reduce((s,n) => s + (qtds[n]||0), 0);

              // Renderiza controles: input + 1-6 + ✕ (se escolhido)
              // Função plana (não componente) pra evitar unmount/remount a cada re-render
              const renderControles = (nome, sempreVisivel) => {
                const q = qtds[nome] || 0;
                const isOpen = comodoAberto === nome;
                // Em mobile, IGNORA isOpen: a UX mobile usa o seletor inline
                // (sempreVisivel) e não o popup hover. Sem isso, o comodoAberto
                // que ficou setado de uma interação anterior aparece como seletor
                // num cômodo errado simultaneamente ao novo (bug "dois selecionados").
                const visivel = sempreVisivel || (!isMobileOrc && isOpen);
                // Só renderiza quando visível — quando fechado, não ocupa espaço no layout
                if (!visivel) return null;
                return (
                  <span key={nome+"-ctrls"}
                    style={{
                      display: "inline-flex", alignItems: "center", gap: 2,
                      transition: "opacity 0.15s ease",
                      flexShrink: 0,
                      whiteSpace: "nowrap",
                      background: "#fff",
                      padding: "3px 5px",
                      borderRadius: 6,
                      border: "2px solid #d1d5db",
                      boxShadow: "0 2px 8px -2px rgba(0,0,0,0.08)",
                      zIndex: 100,
                      position: "relative",
                    }}>
                    {/* Input em primeiro lugar */}
                    <input
                      ref={el => {
                        // Foca automaticamente quando o usuário navega via teclado até esse input
                        if (el && comodoAberto === nome && comodoQtdFocada === "input" && document.activeElement !== el) {
                          setTimeout(() => { try { el.focus(); el.select(); } catch {} }, 0);
                        }
                      }}
                      type="number" min="0"
                      defaultValue={q > 6 ? q : ""}
                      className="no-spin"
                      onMouseDown={e => e.stopPropagation()}
                      onClick={e => e.stopPropagation()}
                      onFocus={e => {
                        setComodoAberto(nome);
                        setComodoQtdFocada("input");
                        setTravado(true);
                        if (comodoCloseRef.current) { clearTimeout(comodoCloseRef.current); comodoCloseRef.current = null; }
                      }}
                      onBlur={e => {
                        // Se o foco saiu do input mas continua na navegação por teclado,
                        // não fechar o popup. Só limpar travado se realmente perdeu foco geral.
                        setTravado(false);
                      }}
                      onKeyDown={e => {
                        if (e.key === "Enter") {
                          e.stopPropagation();
                          const v = parseInt(e.currentTarget.value) || 0;
                          if (v > 0) {
                            setQtdAbs(nome, v);
                            // Após aplicar, foca o "1" do próximo cômodo (mesma lógica do Enter no número)
                            const flat = comodosFlatRef.current;
                            const idx = flat ? flat.indexOf(nome) : -1;
                            setTimeout(() => {
                              const novaFlat = comodosFlatRef.current;
                              if (!novaFlat || novaFlat.length === 0) {
                                setComodoAberto(null);
                                setComodoQtdFocada(null);
                                return;
                              }
                              const novoIdx = Math.min(idx, novaFlat.length - 1);
                              setComodoAberto(novaFlat[novoIdx]);
                              setComodoQtdFocada(1);
                            }, 0);
                          }
                          setTravado(false);
                          e.currentTarget.blur();
                        } else if (e.key === "Escape") {
                          e.stopPropagation();
                          setTravado(false);
                          setComodoAberto(null);
                          setComodoQtdFocada(null);
                          e.currentTarget.blur();
                        } else if (e.key === "Tab") {
                          e.preventDefault();
                          e.stopPropagation();
                          e.currentTarget.blur();
                          const flat = comodosFlatRef.current;
                          const idxAtual = flat ? flat.indexOf(nome) : -1;
                          if (e.shiftKey) {
                            // Shift+Tab no input → vai pro 6 do mesmo cômodo
                            setComodoQtdFocada(6);
                          } else {
                            // Tab no input → próximo cômodo no 0
                            if (idxAtual >= 0 && idxAtual < flat.length - 1) {
                              setComodoAberto(flat[idxAtual + 1]);
                              setComodoQtdFocada(0);
                            } else {
                              // último cômodo: sai
                              setComodoAberto(null);
                              setComodoQtdFocada(null);
                            }
                          }
                        } else if (e.key === "ArrowLeft") {
                          // ←: volta pro 6
                          e.preventDefault();
                          e.stopPropagation();
                          e.currentTarget.blur();
                          setComodoQtdFocada(6);
                        } else if (e.key === "ArrowRight") {
                          // →: vai pro 0 (wrap)
                          e.preventDefault();
                          e.stopPropagation();
                          e.currentTarget.blur();
                          setComodoQtdFocada(0);
                        } else if (e.key === "ArrowDown") {
                          // ↓: próximo cômodo, "1"
                          e.preventDefault();
                          e.stopPropagation();
                          e.currentTarget.blur();
                          const flat = comodosFlatRef.current;
                          const idxAtual = flat ? flat.indexOf(nome) : -1;
                          if (idxAtual >= 0 && idxAtual < flat.length - 1) {
                            setComodoAberto(flat[idxAtual + 1]);
                            setComodoQtdFocada(1);
                          }
                        } else if (e.key === "ArrowUp") {
                          // ↑: cômodo anterior, "1"
                          e.preventDefault();
                          e.stopPropagation();
                          e.currentTarget.blur();
                          const flat = comodosFlatRef.current;
                          const idxAtual = flat ? flat.indexOf(nome) : -1;
                          if (idxAtual > 0) {
                            setComodoAberto(flat[idxAtual - 1]);
                            setComodoQtdFocada(1);
                          }
                        }
                      }}
                      style={{
                        width:32, height:26,
                        border: (comodoAberto === nome && comodoQtdFocada === "input") ? "1px solid #111" : "1px solid #d1d5db",
                        borderRadius:4,
                        background:"#fff", fontSize:12.5, fontWeight:500, color:"#262421",
                        padding:"0 3px", textAlign:"center", outline:"none", fontFamily:"inherit",
                        flexShrink:0, marginRight:3,
                        MozAppearance:"textfield",
                      }}
                    />
                    {(isMobileOrc ? [0,1,2,3,4] : [0,1,2,3,4,5,6]).map(n => {
                      const isSel = n > 0 && q === n;
                      const isKbFoc = comodoAberto === nome && comodoQtdFocada === n;
                      return (
                      <button key={n}
                        data-comodo-btn={`${nome}-${n}`}
                        onClick={e => { e.stopPropagation(); setQtdAbs(nome, n); setTravado(false); setComodoAberto(null); setComodoQtdFocada(null); }}
                        style={{
                          width:26, height:26,
                          border: isKbFoc && !isSel ? "1px solid #111" : "1px solid transparent",
                          borderRadius:4,
                          background: isSel ? "#262421" : "transparent",
                          color: isSel ? "#fff" : "#374151",
                          fontSize:12.5, fontWeight:600, cursor:"pointer", fontFamily:"inherit",
                          display:"inline-flex", alignItems:"center", justifyContent:"center",
                          flexShrink:0, padding:0,
                          transition:"all 0.1s",
                          outline: "none",
                        }}
                        onMouseEnter={e => { if (!isSel && !isKbFoc) { e.currentTarget.style.background = "#262421"; e.currentTarget.style.color = "#fff"; } }}
                        onMouseLeave={e => { if (!isSel && !isKbFoc) { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = "#374151"; } }}>
                        {n}
                      </button>
                      );
                    })}
                    {q > 0 && (
                      <>
                        <span style={{ width:1, height:16, background:"#d1d5db", margin:"0 3px", alignSelf:"center" }} />
                        <button
                          onClick={e => { e.stopPropagation(); removerComodo(nome); setTravado(false); setComodoAberto(null); }}
                          title="Remover"
                          style={{
                            width:26, height:26, border:"1px solid transparent", borderRadius:4,
                            background:"transparent", color:"#dc2626", fontSize:13.5,
                            display:"inline-flex", alignItems:"center", justifyContent:"center",
                            cursor:"pointer", fontFamily:"inherit", flexShrink:0, padding:0,
                          }}>
                          ✕
                        </button>
                      </>
                    )}
                  </span>
                );
              };

              const recolhido = !isGrupoAberto(grupo);

              return (
                <div key={grupo} style={{ marginBottom:14 }}>
                  {/* Header: retângulo cinza com bordas arredondadas */}
                  <div data-vk-grupo-header style={{
                    display:"flex", alignItems:"center", gap:10, flexWrap:"wrap", rowGap:6,
                    background:"#f4f5f7", border:"2px solid #d1d5db", borderRadius:6,
                    padding:"5px 10px",
                    marginBottom: recolhido ? 0 : 8,
                  }}>
                    <span style={{ fontSize:11, color:"#6b7280", textTransform:"uppercase", letterSpacing:1, fontWeight:600, userSelect:"none", flexShrink:0 }}>
                      {isComercial ? (GRUPO_DISPLAY[grupo] || grupo) : grupo}
                    </span>
                    {/* Resetar — só aparece no primeiro grupo, reseta TODOS os cômodos */}
                    {grupo === "Áreas Sociais" && Object.keys(qtds).some(n => qtds[n] > 0) && (
                      <button
                        type="button"
                        data-vk-grupo-resetar
                        onClick={e => {
                          e.stopPropagation();
                          setQtds({});
                          setComodosTocados(new Set());
                          setGruposAbertos({});
                        }}
                        style={{
                          background:"transparent", border:"1px solid #d0d4db",
                          color:"#6b7280", fontSize:10, fontFamily:"inherit",
                          cursor:"pointer", padding:"1px 8px", borderRadius:4,
                          transition:"all 0.15s", fontWeight:500, lineHeight:1.4,
                          flexShrink:0,
                        }}
                        onMouseEnter={e => {
                          e.currentTarget.style.borderColor = "#dc2626";
                          e.currentTarget.style.color = "#dc2626";
                          e.currentTarget.style.background = "#fef2f2";
                        }}
                        onMouseLeave={e => {
                          e.currentTarget.style.borderColor = "#d0d4db";
                          e.currentTarget.style.color = "#6b7280";
                          e.currentTarget.style.background = "transparent";
                        }}>
                        Resetar
                      </button>
                    )}
                    <span style={{ flex:1 }} />

                    {/* Controles específicos de grupos comerciais: Padrão/Tipologia/Tamanho + Quantidade de unidades */}
                    {isComercial && (
                      <>
                        {["padrao","tipologia","tamanho"].map(key => {
                          const labels = { padrao:"Padrão", tipologia:"Tipologia", tamanho:"Tamanho" };
                          const opcoes = { padrao:["Alto","Médio","Baixo"], tipologia:["Térreo","Sobrado"], tamanho:["Grande","Médio","Pequeno","Compacta"] };
                          const gp = grupoParams[grupo] || {};
                          const val = gp[key] || "";
                          const aKey = `${grupo}__${key}`;
                          const open = abertoGrupo?.key === aKey;
                          return (
                            <div key={key} style={{ position:"relative", flexShrink:0 }}
                              onMouseEnter={() => {
                                if (hoverCloseRef.current) { clearTimeout(hoverCloseRef.current); hoverCloseRef.current = null; }
                                setAbertoGrupo({ key: aKey, grupo, param: key });
                              }}
                              onMouseLeave={() => {
                                if (hoverCloseRef.current) clearTimeout(hoverCloseRef.current);
                                hoverCloseRef.current = setTimeout(() => setAbertoGrupo(null), 120);
                              }}>
                              <button
                                onClick={e => { e.stopPropagation(); setAbertoGrupo(open ? null : { key: aKey, grupo, param: key }); }}
                                style={{
                                  display:"flex", alignItems:"center", gap:4,
                                  background: open ? "#eceef2" : (val ? "#fff" : "transparent"),
                                  border: `1px solid ${open ? "#828a98" : (val ? "#d0d4db" : "#d0d4db")}`,
                                  borderRadius:4, padding:"2px 8px",
                                  fontSize:10, fontFamily:"inherit", cursor:"pointer",
                                  color:"#262421", lineHeight:1.4, transition:"all 0.15s",
                                }}>
                                {val
                                  ? <><span style={{ color:"#828a98", fontWeight:400 }}>{labels[key]}:</span><span style={{ fontWeight:600, color:"#262421" }}>{val}</span></>
                                  : <span style={{ color:"#6b7280" }}>{labels[key]}</span>}
                                <svg width="8" height="8" viewBox="0 0 12 12" fill="none" style={{ transform: open ? "rotate(180deg)" : "none", transition:"transform 0.15s" }}>
                                  <path d="M2 4l4 4 4-4" stroke="#828a98" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                                </svg>
                              </button>
                              {open && (
                                <div style={{ position:"absolute", top:"100%", left:0, zIndex:9999,
                                  background:"#fff", border:"1px solid #b0b7c3", borderRadius: 12,
                                  boxShadow:"0 4px 20px rgba(0,0,0,0.12)", minWidth:110, overflow:"hidden", marginTop:4 }}>
                                  {opcoes[key].map(op => {
                                    const selecionado = val === op;
                                    return (
                                      <div key={op}
                                        onClick={e => { e.stopPropagation(); setGrupoParam(grupo, key, op); }}
                                        onMouseEnter={e => { if (!selecionado) e.currentTarget.style.background = "#f4f5f7"; }}
                                        onMouseLeave={e => { if (!selecionado) e.currentTarget.style.background = "#fff"; }}
                                        style={{
                                          padding:"6px 12px", fontSize:12, cursor:"pointer",
                                          background: selecionado ? "#eceef2" : "#fff",
                                          color:"#374151", fontWeight: selecionado ? 600 : 400,
                                        }}>
                                        {op}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}

                        {/* Controle de quantidade de unidades do grupo (− N +) */}
                        <div style={{ display:"flex", alignItems:"center", gap:3, flexShrink:0, paddingLeft:6, borderLeft:"1px solid #d0d4db" }}>
                          <button
                            onClick={() => setGrupoQtd(grupo, -1)}
                            style={{ width:18, height:18, borderRadius:4, border:"1px solid #d0d4db", background:"#fff", fontSize:11, cursor:"pointer", fontFamily:"inherit", display:"flex", alignItems:"center", justifyContent:"center", lineHeight:1, color:"#374151", padding:0 }}>
                            −
                          </button>
                          {editandoGrupoQtd === grupo ? (
                            <input
                              autoFocus
                              type="number" min="0"
                              defaultValue={grupoQtds[grupo]||0}
                              onBlur={e => {
                                const v = Math.max(0, parseInt(e.target.value)||0);
                                setGrupoQtds(prev => ({ ...prev, [grupo]: v }));
                                setEditandoGrupoQtd(null);
                              }}
                              onKeyDown={e => {
                                if (e.key === "Enter" || e.key === "Escape") {
                                  const v = Math.max(0, parseInt(e.target.value)||0);
                                  setGrupoQtds(prev => ({ ...prev, [grupo]: v }));
                                  setEditandoGrupoQtd(null);
                                }
                              }}
                              className="no-spin"
                              style={{ width:36, textAlign:"center", fontSize:11, fontWeight:600, border:"1px solid #333", borderRadius:4, padding:"1px 4px", outline:"none", fontFamily:"inherit", MozAppearance:"textfield" }}
                            />
                          ) : (
                            <span
                              onClick={() => setEditandoGrupoQtd(grupo)}
                              title="Clique para digitar"
                              style={{ fontSize:11, fontWeight: (grupoQtds[grupo]||0) > 0 ? 700 : 400, minWidth:18, textAlign:"center", color: (grupoQtds[grupo]||0) > 0 ? "#262421" : "#9ca3af", cursor:"text" }}>
                              {grupoQtds[grupo]||0}
                            </span>
                          )}
                          <button
                            onClick={() => setGrupoQtd(grupo, +1)}
                            style={{ width:18, height:18, borderRadius:4, border:"1px solid #d0d4db", background:"#fff", fontSize:11, cursor:"pointer", fontFamily:"inherit", display:"flex", alignItems:"center", justifyContent:"center", lineHeight:1, color:"#374151", padding:0 }}>
                            +
                          </button>
                        </div>
                      </>
                    )}

                    {qtdGrupo > 0 && (
                      <span style={{ fontSize:11, color:"#9ca3af", whiteSpace:"nowrap", flexShrink:0 }}>
                        <strong style={{ color:"#262421", fontWeight:600 }}>{qtdGrupo * (isComercial ? (grupoQtds[grupo]||1) : 1)}</strong> amb · <strong style={{ color:"#262421", fontWeight:600 }}>{fmtNum(m2Grupo * (isComercial ? (grupoQtds[grupo]||1) : 1))}</strong> m²
                      </span>
                    )}
                    <button
                      onClick={() => toggleGrupo(grupo)}
                      title={recolhido ? "Expandir" : "Recolher"}
                      style={{
                        width:18, height:18, border:"none", background:"transparent",
                        cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center",
                        padding:0, fontFamily:"inherit", flexShrink:0,
                      }}>
                      <svg width="10" height="10" viewBox="0 0 12 12" fill="none" style={{ transform: recolhido ? "rotate(180deg)" : "rotate(0)", transition:"transform 0.2s" }}>
                        <path d="M2 8l4-4 4 4" stroke="#828a98" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                    </button>
                  </div>

                  {!recolhido && disponiveis.length > 0 && (
                    <>
                      {/* Disponíveis — nome à esquerda, controles flutuantes à direita ao hover */}
                      <div style={{ marginTop:4, maxWidth:380 }}>
                        <div style={{ display:"flex", flexDirection:"column", gap:1 }}>
                          {disponiveis.map(nome => {
                            const isOpen = comodoAberto === nome;
                            // MOBILE: o seletor [input] 0 1 2 3 4 fica VISÍVEL inline.
                            // Por padrão aparece no PRIMEIRO cômodo da fila global
                            // (em ordem de todos os grupos). Mas o usuário pode tocar
                            // em qualquer outro cômodo pra "pular" e selecionar quantidade
                            // direto nele — esse fica em comodoSelecionadoMobile.
                            // Quando a qty é definida e o cômodo sai de disponíveis,
                            // o seletor reseta pra null → volta pro primeiro da fila
                            // (próximo na sequência natural).
                            const primeiroDaFila = (comodosFlatRef.current && comodosFlatRef.current[0]) || null;
                            const ativoMobile = comodoSelecionadoMobile || primeiroDaFila;
                            const mostrarSeletor = isMobileOrc && nome === ativoMobile;
                            return (
                              <div key={nome}
                                data-comodo-wrap
                                data-comodo-nome={nome}
                                onClick={isMobileOrc && !mostrarSeletor ? (e) => {
                                  e.stopPropagation();
                                  setComodoSelecionadoMobile(nome);
                                  // Limpa comodoAberto pra evitar seletor "fantasma" em outro
                                  // cômodo (residual de interações anteriores).
                                  setComodoAberto(null);
                                } : undefined}
                                onMouseEnter={isMobileOrc ? undefined : () => abrirComodo(nome)}
                                onMouseLeave={isMobileOrc ? undefined : agendarFecharComodo}
                                style={{
                                  position:"relative",
                                  display:"flex", alignItems:"center",
                                  padding: isMobileOrc ? "8px 6px" : "6px 10px",
                                  fontSize: isMobileOrc ? 14 : 14.5,
                                  color: isOpen || (isMobileOrc && mostrarSeletor) ? "#262421" : "#6b7280",
                                  background: isOpen ? "#f4f5f7" : "transparent",
                                  borderRadius:6,
                                  userSelect:"none",
                                  transition:"color 0.15s, background 0.15s",
                                  minHeight:34,
                                  gap: isMobileOrc ? 8 : 0,
                                  cursor: isMobileOrc && !mostrarSeletor ? "pointer" : "default",
                                }}>
                                <span style={{
                                  flex:1,
                                  fontWeight: (isMobileOrc && mostrarSeletor) ? 600 : (isOpen ? 500 : 400),
                                  minWidth:0,
                                  overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap",
                                }}>
                                  {nome}
                                  {(nome === "Suíte" || nome === "Dormitório") && (
                                    <span style={{ fontSize:10.5, color:"#9ca3af", marginLeft:5, fontWeight:400 }}>(Sem Closet)</span>
                                  )}
                                </span>
                                <span style={{ flexShrink:0, display:"flex", alignItems:"center" }}>
                                  {renderControles(nome, mostrarSeletor)}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </>
                  )}

                  {/* Escolhidos — quando o grupo está RECOLHIDO, mostra apenas
                      os cômodos com qtd > 0 (chips compactos com a quantidade).
                      Quando ABERTO, mostra todos os escolhidos (incluindo tocados
                      com qtd 0, pra o user ajustar). Assim o recolher serve pra
                      "esconder o que ainda não foi definido" sem perder o
                      panorama do que já foi escolhido. */}
                  {(() => {
                    const escolhidosVisiveis = recolhido
                      ? escolhidos.filter(n => (qtds[n] || 0) > 0)
                      : escolhidos;
                    if (escolhidosVisiveis.length === 0) return null;
                    return (
                    <div style={{
                      display:"flex", flexDirection:"row", flexWrap:"wrap", alignItems:"center",
                      gap:"8px 8px",
                      paddingTop: (!recolhido && disponiveis.length > 0) ? 10 : 0,
                      marginTop:  (!recolhido && disponiveis.length > 0) ? 10 : 4,
                      borderTop:  (!recolhido && disponiveis.length > 0) ? "1px dashed #e5e7eb" : "none",
                      width:"100%",
                    }}>
                      {escolhidosVisiveis.map(nome => {
                        const q = qtds[nome] || 0;
                        const m2Total = getArea(nome) * q;
                        return (
                          <span key={nome}
                            onClick={() => removerComodo(nome)}
                            title="Clique para remover"
                            className="comodo-escolhido"
                            style={{
                              display:"inline-flex", alignItems:"center", gap:6,
                              fontSize:13.5, color:"#262421", fontWeight:500,
                              userSelect:"none",
                              whiteSpace:"nowrap",
                              flex:"0 0 auto",
                              cursor:"pointer",
                              padding:"4px 10px",
                              background:"#f4f5f7",
                              border:"2px solid #d1d5db",
                              borderRadius:6,
                              transition:"all 0.15s",
                            }}
                            onMouseEnter={e => { e.currentTarget.style.background="#fef2f2"; e.currentTarget.style.borderColor="#fecaca"; e.currentTarget.style.color="#dc2626"; }}
                            onMouseLeave={e => { e.currentTarget.style.background="#f4f5f7"; e.currentTarget.style.borderColor="#d1d5db"; e.currentTarget.style.color="#262421"; }}>
                            <strong style={{ fontWeight:700 }}>{q}</strong>
                            <span>{nome}</span>
                            <span className="comodo-m2" style={{ fontSize:11, color:"#9ca3af", fontWeight:400 }}>· {fmtNum(m2Total)} m²</span>
                          </span>
                        );
                      })}
                    </div>
                    );
                  })()}
                </div>
              );
              })}
              {/* Folga no final — compensa a altura que as linhas selecionadas deixam
                  de ocupar na lista de disponíveis. Mantém altura total constante pra
                  que o scroll não seja reajustado ao selecionar (o próximo cômodo
                  sobe exatamente pra posição do cursor). */}
              {(() => {
                // Folga só em desktop. Em mobile não tem cursor/hover,
                // então essa altura compensatória só cria espaço vazio
                // que faz o card de cômodos parecer enorme com poucos itens
                // (e o Resumo fica longe lá embaixo).
                if (isMobileOrc) return null;
                const gruposVisiveis = Object.entries(configAtual.grupos).filter(([g]) => {
                  const isTerrea = tipologia === "Térreo" || tipologia === "Térrea";
                  if (isTerrea && g === "Outros") return false;
                  return isGrupoAberto(g);
                });
                // Conta cômodos selecionados dentro dos grupos visíveis/expandidos
                const selecionadosVisiveis = gruposVisiveis.reduce((acc, [, nomes]) =>
                  acc + nomes.filter(n => (qtds[n]||0) > 0).length, 0);
                // 30px = minHeight 28 + gap 2 (uma linha da lista de disponíveis)
                const folga = selecionadosVisiveis * 30;
                return folga > 0 ? <div style={{ height: folga, flexShrink: 0 }} aria-hidden="true" /> : null;
              })()}
            </div>
            </>)}
          </div>

          {/* Resumo Cálculo — só aparece quando tem cômodos */}
          <div data-vk-orc-resumo-col style={{ position:"sticky", top:24 }}>
            {(temComodos || diversosValidos.length > 0) && calculo && (
              <div>
                <div style={C.resumoBox}>
                  <div style={C.resumoHdr}>Resumo Cálculo</div>
                  <AreaDetalhe calculo={calculo} fmtNum={fmtNum} />
                  <ResumoDetalhes calculo={{
                    ...calculo,
                    precoArq:   incluiArq ? calculo.precoArq : 0,
                    precoEng:   incluiEng ? calculo.precoEng : 0,
                    precoM2Arq: incluiArq ? calculo.precoM2Arq : 0,
                    precoM2Eng: incluiEng ? calculo.precoM2Eng : 0,
                    precoMarc:  incluiMarcenaria ? calculo.precoMarc : 0,
                  }} fmtNum={fmtNum} C={C} temImposto={temImposto} aliqImp={aliqImp} diversos={diversosValidos} />
                </div>
                <button
                  data-tutorial-id="botao-definir-pagamento"
                  style={{ width:"100%", marginTop:10, background:"#0474f4", color:"#fff", border:"1px solid #0474f4", borderRadius: 12, padding:"11px 16px", fontSize:14, opacity: travaAtePagamento ? 0.45 : 1, fontWeight:600, cursor:"pointer", fontFamily:"inherit", letterSpacing:0.2, transition:"background 0.15s, border-color 0.15s" }}
                  onMouseEnter={e => { e.currentTarget.style.background="#0358bd"; }}
                  onMouseLeave={e => { e.currentTarget.style.background="#0474f4"; }}
                  disabled={travaAtePagamento}
                  onClick={() => { if (!travaAtePagamento) gerarProposta(); }}>
                  Próximo: forma de pagamento →
                </button>
                {travaAtePagamento && (
                  <div style={{ fontSize:12, color:"#b45309", marginTop:6 }}>Falta: {conferencia.filter((c) => c.etapa <= 2 && c.bloqueia && !c.ok).map((c) => c.texto).join("; ")}.</div>
                )}
                {mostrarEtapas && (
                  <div style={{ marginTop:12 }}>
                    <ConferenciaDoOrcamento checks={conferencia} atual={passoAtual} aoIr={irParaEtapa} />
                  </div>
                )}
              </div>
            )}
          </div>

        </div>
        </section>
      )}

      {(() => {
        if (calculo) {
          const _arqV = calculo.precoArq;
          const _engV = calculo.precoEng;
          const _totSI = _arqV + _engV;
          const _totCI = temImposto ? Math.round(_totSI/(1-aliqImp/100)*100)/100 : _totSI;
          const _impostoV = temImposto ? Math.round((_totCI-_totSI)*100)/100 : 0;
          window.__obraModalVals = { totSI: _totSI, totCI: _totCI, impostoV: _impostoV };
        }
        return null;
      })()}

      {/* Popover global da trilha horizontal (position fixed, gruda no botão clicado) */}
      {trilhaHPop && (
        <div
          className="vk-trilha-h-pop"
          style={{ top: trilhaHPop.top, left: trilhaHPop.left }}
          onClick={e => e.stopPropagation()}>
          {(OPCOES[trilhaHPop.key] || []).map((op, i) => {
            const sel = VALS[trilhaHPop.key] === op;
            const focada = trilhaHPopFocada === i;
            return (
              <button
                key={op}
                className={"vk-trilha-h-pop-row" + (sel ? " is-selected" : "") + (focada ? " is-focused-kb" : "")}
                onClick={() => {
                  SETS[trilhaHPop.key](op);
                  setTrilhaHPop(null);
                }}>
                <span className="vk-trilha-h-pop-bullet"></span>
                <span style={{ flex:1, fontWeight:500 }}>{displayOpcao(trilhaHPop.key, op)}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Modal "Deseja salvar?" ao voltar com dados preenchidos */}
      {showSaveDialog && (
        <div
          style={{ position:"fixed", inset:0, background:"rgba(0,0,0,0.4)", zIndex:9999, display:"flex", alignItems:"center", justifyContent:"center" }}>
          <div onClick={e => e.stopPropagation()}
            style={{ background:"#fff", borderRadius: 16, padding:"28px 28px 20px", maxWidth:420, width:"90%", boxShadow:"0 8px 32px rgba(0,0,0,0.2)" }}>
            <div style={{ fontSize:16, fontWeight:700, color:"#262421", marginBottom:8 }}>Salvar este orçamento?</div>
            <div style={{ fontSize:13, color:"#6b7280", marginBottom:12, lineHeight:1.5 }}>
              Você iniciou um orçamento mas ainda não finalizou. Deseja salvá-lo como rascunho para continuar depois?
            </div>
            <div style={{
              display:"flex", alignItems:"flex-start", gap:8,
              background:"#fffbeb", border:"1px solid #fde68a",
              borderRadius: 12, padding:"9px 12px", marginBottom:20,
              fontSize:12, color:"#92400e", lineHeight:1.45,
            }}>
              <span style={{ fontSize:14, lineHeight:1 }}>⏱</span>
              <span>
                <strong>Rascunhos expiram em 3 dias.</strong> Se não for editado ou finalizado até lá, será excluído automaticamente.
              </span>
            </div>
            <div style={{ display:"flex", gap:8, justifyContent:"flex-end", flexWrap:"wrap" }}>
              <button
                onClick={() => { setShowSaveDialog(false); pendingNavRef.current = null; }}
                style={{ background:"#fff", color:"#6b7280", border:"1px solid #d1d5db", borderRadius: 12, padding:"9px 16px", fontSize:13, fontWeight:500, cursor:"pointer", fontFamily:"inherit" }}>
                Cancelar
              </button>
              <button
                onClick={descartarEVoltar}
                style={{ background:"#fff", color:"#b91c1c", border:"1px solid #fecaca", borderRadius: 12, padding:"9px 16px", fontSize:13, fontWeight:500, cursor:"pointer", fontFamily:"inherit" }}>
                Descartar
              </button>
              <button
                onClick={salvarRascunhoEVoltar}
                style={{ background:"#262421", color:"#fff", border:"none", borderRadius: 12, padding:"9px 18px", fontSize:13, fontWeight:600, cursor:"pointer", fontFamily:"inherit" }}>
                Salvar rascunho
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

