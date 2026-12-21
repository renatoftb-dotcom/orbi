// ═══════════════════════════════════════════════════════════════
// VICKE — Investidores do empreendimento (mútuo) e o portal deles
// ═══════════════════════════════════════════════════════════════
// O empreendimento capta dinheiro por contrato de mútuo: o investidor
// (pessoa física) empresta, a incorporadora devolve o valor + 15% em 6
// meses (prorrogável uma vez por até 2 meses, sem acréscimo; quitação
// antecipada com a remuneração proporcional aos dias).
//
// Onde mora: no cadastro do empreendimento (o cliente), em
//   investidores               — um registro por mútuo
//   mutuoConfig                — os dados fixos da incorporadora/empreendimento
//   relatoriosInvestidores     — o relatório mensal da Cláusula 2ª
//   prestacoesInvestidores     — os PDFs de prestação de contas publicados
// O escritório cuida disso em InvestidoresDoEmpreendimento; o investidor
// entra com login próprio (perfil "investidor") e vê só o PortalInvestidor,
// que lê GET /api/investidor/portal — o backend filtra o que é dele.
//
// O texto do contrato e da nota é o dos documentos "Contrato de Mútuo —
// Empreendimento Jacarezinho (Módulo 1)" e "Nota Promissória — Mútuo
// Empreendimento Jacarezinho" (nov/2026): mudou lá, muda aqui.

// ── Investidores: parte pura ───────────────────────────────────
const MUTUO_REMUNERACAO = 15;      // % sobre o valor, sem capitalização
const MUTUO_PRAZO_MESES = 6;
const MUTUO_PRORROGACAO_MAX = 2;   // meses, uma única vez
const MUTUO_BASE_DIAS = 180;       // quitação antecipada: 15% para 180 dias

const MUTUO_CONFIG_PADRAO = {
  titulo: "Contrato de Mútuo — Empreendimento Jacarezinho (Módulo 1)",
  mutuariaNome: "LEO PADOVAN PROJETOS E CONSTRUÇÕES",
  mutuariaCnpj: "36.122.417/0001-74",
  sedeEndereco: "",
  administradorNome: "LEONARDO DIBA GONÇALVES PADOVAN",
  administradorRg: "",
  administradorCpf: "",
  // Procurador da mutuária: com nome, é ele quem representa e assina o
  // contrato e a nota (procuração outorgada pelo sócio administrador)
  // quem assina: "administrador" (representante legal) ou "procurador";
  // sem escolha gravada, o procurador se houver nome (como era antes)
  assinaPor: "",
  procuradorNome: "",
  procuradorCpf: "",
  procuradorRg: "",
  descricaoEmpreendimento: "condomínio de 3 (três) casas em construção nos lotes 20 e 21 da Quadra 5, Rua Sri Chinmoy, Jardim Morada do Sol, Jacarezinho/PR (Residências nº 219, 225 e 237)",
  descricaoCurta: "condomínio de 3 casas nos lotes 20 e 21 da Quadra 5, Rua Sri Chinmoy, Jardim Morada do Sol, Jacarezinho/PR",
  matricula: "",
  registroIncorporacao: "",
  averbacaoAfetacao: "",
  cnpjAfetacao: "",
  contaAfetacao: { banco: "", agencia: "", conta: "" },
  contatoMutuaria: "",
  cidade: "Jacarezinho/PR",
  qtdUnidades: 3,
  // só o escritório define (o investidor não edita): o foro, vazio = a cidade
  // do empreendimento; testemunhas "com" (padrão) ou "sem" (assinatura eletrônica)
  foro: "",
  localAssinatura: "",   // vazio = a cidade do empreendimento
  testemunhas: "",
  testemunha1: { nome: "", cpf: "" },
  testemunha2: { nome: "", cpf: "" },
};

function mtCent(n) { return Math.round((Number(n) || 0) * 100) / 100; }
// "1.234,56" ou 1234.56 → 1234.56
function mtValor(v) {
  if (typeof v === "number") return isFinite(v) ? v : 0;
  const s = String(v || "").trim().replace(/[^\d,.-]/g, "");
  if (!s) return 0;
  const n = s.indexOf(",") >= 0 ? Number(s.replace(/\./g, "").replace(",", ".")) : Number(s);
  return isFinite(n) ? n : 0;
}
function mtIso(x) { const d = String(x || "").slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : ""; }
function mtHoje() {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
// O mesmo dia n meses depois (31 em mês de 30 dias vira 30).
function mtSomarMeses(iso, n) {
  const d = mtIso(iso);
  if (!d) return "";
  const [a, m, dia] = d.split("-").map(Number);
  const alvo = new Date(Date.UTC(a, m - 1 + n, 1));
  const ultimo = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate();
  return alvo.getUTCFullYear() + "-" + String(alvo.getUTCMonth() + 1).padStart(2, "0") + "-" + String(Math.min(dia, ultimo)).padStart(2, "0");
}
function mtSomarDias(iso, n) {
  const d = mtIso(iso);
  if (!d) return "";
  const t = new Date(d + "T12:00:00Z");
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}
function mtDias(de, ate) {
  const a = mtIso(de), b = mtIso(ate);
  if (!a || !b) return 0;
  return Math.round((Date.UTC(...b.split("-").map((x, i) => Number(x) - (i === 1 ? 1 : 0))) - Date.UTC(...a.split("-").map((x, i) => Number(x) - (i === 1 ? 1 : 0)))) / 86400000);
}
function mtDataBR(iso) { const d = mtIso(iso); return d ? d.split("-").reverse().join("/") : ""; }
const MT_MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
function dataPorExtenso(iso) {
  const d = mtIso(iso);
  if (!d) return "";
  const [a, m, dia] = d.split("-").map(Number);
  return `${dia} de ${MT_MESES[m - 1]} de ${a}`;
}
function mtMesBR(mes) {
  const x = String(mes || "").match(/^(\d{4})-(\d{2})$/);
  return x ? `${MT_MESES[Number(x[2]) - 1]} de ${x[1]}` : "";
}
function mtMesTitulo(mes) { const t = mtMesBR(mes); return t ? t.charAt(0).toUpperCase() + t.slice(1) : ""; }
function mtBRL(n) {
  return "R$ " + mtCent(n).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function mtPct(n) {
  return (Math.round((Number(n) || 0) * 100) / 100).toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + "%";
}

// Valor por extenso, em reais: 57500 → "cinquenta e sete mil e quinhentos reais"
function valorPorExtenso(valor) {
  const v = mtCent(Math.abs(Number(valor) || 0));
  const reais = Math.floor(v);
  const cents = Math.round((v - reais) * 100);
  const U = ["zero", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze",
    "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
  const D = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
  const C = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];
  const ate999 = (n) => {
    if (n === 0) return "";
    if (n === 100) return "cem";
    const c = Math.floor(n / 100), r = n % 100;
    const partes = [];
    if (c) partes.push(C[c]);
    if (r) partes.push(r < 20 ? U[r] : D[Math.floor(r / 10)] + (r % 10 ? " e " + U[r % 10] : ""));
    return partes.join(" e ");
  };
  const grupos = [];
  let n = reais;
  while (n > 0) { grupos.push(n % 1000); n = Math.floor(n / 1000); }
  const nomes = [["", ""], ["mil", "mil"], ["milhão", "milhões"], ["bilhão", "bilhões"]];
  const pedacos = [];
  for (let i = grupos.length - 1; i >= 0; i--) {
    const g = grupos[i];
    if (!g) continue;
    let t = i === 1 && g === 1 ? "mil" : ate999(g) + (i ? " " + nomes[i][g === 1 ? 0 : 1] : "");
    pedacos.push({ t, g, i });
  }
  // "e" antes do último grupo quando ele é < 100 ou centena redonda
  let txt = "";
  pedacos.forEach((p, k) => {
    if (k === 0) { txt = p.t; return; }
    const ultimo = k === pedacos.length - 1;
    txt += (ultimo && (p.g < 100 || p.g % 100 === 0) ? " e " : " ") + p.t;
  });
  let saida = "";
  if (reais > 0) {
    const milhaoRedondo = reais >= 1000000 && reais % 1000000 === 0;
    saida = txt + (milhaoRedondo ? " de reais" : reais === 1 ? " real" : " reais");
  }
  if (cents > 0) saida += (saida ? " e " : "") + ate999(cents) + (cents === 1 ? " centavo" : " centavos");
  return saida || "zero reais";
}

// ── Aporte parcelado: os depósitos do investidor ──────────────
// Quando o investidor deposita aos poucos, cada depósito entra pelo extrato
// do escritório e fica em `aportes`. Cada um rende do dia em que entrou; o
// prazo de 180 dias conta do primeiro depósito.
function mtAportes(inv) {
  return ((inv && inv.aportes) || []).filter((a) => a && mtIso(a.data) && mtCent(mtValor(a.valor)) > 0)
    .slice().sort((a, b) => String(a.data).localeCompare(String(b.data)));
}
function mtDepositado(inv) { return mtCent(mtAportes(inv).reduce((t, a) => t + mtCent(mtValor(a.valor)), 0)); }

// O dia em que o prazo começa a contar: o do crédito na conta (o contrato
// conta dele); enquanto o crédito não é informado, o dia em que o
// investimento foi lançado no VICKE. Com depósitos, o do primeiro.
function mutuoInicio(inv) {
  const i = inv || {};
  const ap = mtAportes(i);
  if (ap.length) return mtIso(ap[0].data);
  // do crédito; sem ele, da data do contrato; sem as duas, do lançamento
  return mtIso(i.dataCredito) || mtIso(i.dataContrato) || (typeof cpDiaLocal === "function" ? cpDiaLocal(i.criadoEm || i.atualizadoEm || "") : mtIso(i.criadoEm || i.atualizadoEm));
}
// O mútuo de um investidor: datas, valores e situação.
function mutuoVencimento(inv) {
  const i = inv || {};
  const credito = mutuoInicio(i);
  if (!credito) return { original: "", final: "" };
  const prorr = Math.max(0, Math.min(MUTUO_PRORROGACAO_MAX, Math.floor(Number(i.prorrogacaoMeses) || 0)));
  return { original: mtSomarMeses(credito, MUTUO_PRAZO_MESES), final: mtSomarMeses(credito, MUTUO_PRAZO_MESES + prorr) };
}
// Quitando no dia `dataIso`: a remuneração proporcional (15% para 180 dias,
// nunca mais de 15%).
function mutuoQuitacaoEm(inv, dataIso) {
  const i = inv || {};
  const ap = mtAportes(i);
  if (ap.length) {
    // cada depósito rende do dia dele (15% para 180 dias, nunca mais de 15%)
    let remuneracao = 0, valor = 0;
    for (const a of ap) {
      const v = mtCent(mtValor(a.valor));
      const d = mtIso(dataIso) ? Math.max(0, mtDias(a.data, dataIso)) : 0;
      valor += v;
      remuneracao += v * Math.min(MUTUO_REMUNERACAO, MUTUO_REMUNERACAO * d / MUTUO_BASE_DIAS) / 100;
    }
    valor = mtCent(valor); remuneracao = mtCent(remuneracao);
    const dias = mtIso(dataIso) ? Math.max(0, mtDias(ap[0].data, dataIso)) : 0;
    return { dias, pct: valor > 0 ? Math.round((remuneracao / valor * 100) * 10000) / 10000 : 0, remuneracao, total: mtCent(valor + remuneracao) };
  }
  const valor = mtCent(mtValor(i.valor));
  const credito = mutuoInicio(i);
  const dias = credito && mtIso(dataIso) ? Math.max(0, mtDias(credito, dataIso)) : 0;
  const pct = Math.min(MUTUO_REMUNERACAO, MUTUO_REMUNERACAO * dias / MUTUO_BASE_DIAS);
  const remuneracao = mtCent(valor * pct / 100);
  return { dias, pct: Math.round(pct * 10000) / 10000, remuneracao, total: mtCent(valor + remuneracao) };
}
function mutuoResumo(inv, hoje) {
  const i = inv || {};
  const h = mtIso(hoje) || mtHoje();
  const comAportes = mtAportes(i).length > 0;
  const venc = mutuoVencimento(i);
  // com depósitos: o valor é o que entrou; a remuneração, a de cada depósito até o vencimento
  const valor = comAportes ? mtDepositado(i) : mtCent(mtValor(i.valor));
  const remuneracao = comAportes ? mutuoQuitacaoEm(i, venc.original).remuneracao : mtCent(valor * MUTUO_REMUNERACAO / 100);
  const quitado = !!mtIso(i.quitadoEm);
  // contrato assinado com o crédito marcado para depois de hoje: ainda aguarda
  const inicio = mutuoInicio(i);
  // sem valor (o investidor ainda vai informar no portal): aguarda
  const situacao = quitado ? "quitado" : !venc.final || h < inicio || !(valor > 0) ? "aguardando" : h > venc.final ? "vencido" : "ativo";
  return {
    valor, remuneracao, total: mtCent(valor + remuneracao),
    vencimentoOriginal: venc.original, vencimento: venc.final,
    prorrogado: venc.final && venc.final !== venc.original,
    situacao,
    diasDecorridos: venc.final ? Math.max(0, mtDias(inicio, quitado ? i.quitadoEm : h)) : 0,
    inicio, inicioPeloCredito: !!mtIso(i.dataCredito),
    diasRestantes: venc.final && !quitado ? Math.max(0, mtDias(h, venc.final)) : 0,
    quitacaoHoje: situacao === "ativo" ? mutuoQuitacaoEm(i, h) : null,
    valorQuitado: quitado ? mtCent(mtValor(i.valorQuitado)) : 0,
    contratado: mtCent(mtValor(i.valor)), depositado: comAportes ? valor : 0, aportes: mtAportes(i),
    faltaDepositar: comAportes ? Math.max(0, mtCent(mtCent(mtValor(i.valor)) - valor)) : 0,
  };
}
const MUTUO_SITUACAO = { aguardando: "Aguardando o crédito", ativo: "Em andamento", vencido: "Vencido", quitado: "Quitado" };

// Os totais do empreendimento, para o escritório.
function mutuoTotais(investidores, hoje) {
  const lista = (investidores || []).filter(Boolean).map((i) => ({ i, r: mutuoResumo(i, hoje) }));
  const abertos = lista.filter((x) => x.r.situacao === "ativo" || x.r.situacao === "vencido");
  const proximos = abertos.map((x) => x.r.vencimento).filter(Boolean).sort();
  return {
    captado: mtCent(lista.filter((x) => x.r.situacao !== "aguardando").reduce((t, x) => t + x.r.valor, 0)),
    aPagar: mtCent(abertos.reduce((t, x) => t + x.r.total, 0)),
    proximoVencimento: proximos[0] || "",
    investidores: lista.length,
  };
}

// ── O contrato e a nota, preenchidos ───────────────────────────
// Blocos para o PDF: { t: "titulo"|"secao"|"p"|"li"|"assin"|"espaco", ... };
// parágrafo = runs [{ b: negrito, x: texto }]. Campo vazio sai como linha
// em branco, para preencher à mão.
const MT_VAZIO = "____________";
// O que falta sai marcado com o nome do campo: na tela, em amarelo (como nas
// peças do condomínio); no PDF e no Word, linha em branco para preencher à mão
function mtFalta(rot) { return `\u0001${rot}\u0002`; }
function mtCampo(v, vazio, rot) { const s = String(v == null ? "" : v).trim(); return s || (rot ? mtFalta(rot) : (vazio || MT_VAZIO)); }
function mtSemMarcas(t) { return String(t == null ? "" : t).replace(/\u0001[^\u0002]*\u0002/g, MT_VAZIO); }
function mtDocSemMarcas(doc) {
  return { ...doc, titulo: mtSemMarcas(doc.titulo), blocos: (doc.blocos || []).map((b) => ({ ...b,
    ...(b.x != null ? { x: mtSemMarcas(b.x) } : {}),
    ...(b.runs ? { runs: b.runs.map((r) => ({ ...r, x: mtSemMarcas(r.x) })) } : {}),
    ...(b.linhas ? { linhas: b.linhas.map(mtSemMarcas) } : {}) })) };
}
function mtFaltasDoDocumento(doc) {
  const out = [];
  const ver = (t) => { for (const m of String(t || "").matchAll(/\u0001([^\u0002]*)\u0002/g)) { const n = m[1].replace(/ \+ 15%$/, ""); if (!out.includes(n)) out.push(n); } };
  for (const b of (doc && doc.blocos) || []) { ver(b.x); (b.runs || []).forEach((r) => ver(r.x)); (b.linhas || []).forEach(ver); }
  return out;
}
function mtCfg(cfg) {
  const c = { ...MUTUO_CONFIG_PADRAO, ...(cfg || {}) };
  c.contaAfetacao = { ...MUTUO_CONFIG_PADRAO.contaAfetacao, ...((cfg || {}).contaAfetacao || {}) };
  c.testemunha1 = { nome: "", cpf: "", ...((cfg || {}).testemunha1 || {}) };
  c.testemunha2 = { nome: "", cpf: "", ...((cfg || {}).testemunha2 || {}) };
  for (const k of ["titulo", "mutuariaNome", "mutuariaCnpj", "administradorNome", "descricaoEmpreendimento", "descricaoCurta", "cidade"]) {
    if (!String(c[k] || "").trim()) c[k] = MUTUO_CONFIG_PADRAO[k];
  }
  return c;
}
// A conta para o depósito do mútuo é a do escritório (o cadastro do
// escritório): não há conta própria do patrimônio de afetação.
function mtContaDoEscritorio(esc, cfg) {
  const e = esc || {}, t = (v) => String(v == null ? "" : v).trim();
  return { titular: t((cfg || {}).mutuariaNome) || t(e.nome), cnpj: t(e.cnpj) || t((cfg || {}).mutuariaCnpj), banco: t(e.banco), agencia: t(e.agencia),
    conta: t(e.conta), tipoConta: t(e.tipoConta), pixTipo: t(e.pixChave) ? t(e.pixTipo) : "", pixChave: t(e.pixChave) };
}
function mtLocalAssinatura(c) { return String((c && c.localAssinatura) || "").trim() || (c && c.cidade) || MUTUO_CONFIG_PADRAO.cidade; }
function mtForo(c) { return String((c && c.foro) || "").trim() || (c && c.cidade) || MUTUO_CONFIG_PADRAO.cidade; }
function mtComTestemunhas(c) { return !(c && c.testemunhas === "sem"); }
function mtConta(k, de) {
  const x = k || {}, d = de ? " " + de : "";
  return `banco ${mtCampo(x.banco, null, "banco" + d)}, agência ${mtCampo(x.agencia, null, "agência" + d)}, conta ${mtCampo(x.conta, null, "conta" + d)}`;
}
function mtDataLinha(iso, cidade) {
  const d = mtIso(iso);
  return `${cidade}, ${d ? dataPorExtenso(d) : "____ de ______________ de ______"}.`;
}
// Quem representa e assina pela mutuária: o procurador, se houver
function mtAssinaPor(c) {
  const x = c || {};
  if (x.assinaPor === "administrador" || x.assinaPor === "procurador") return x.assinaPor;
  return String(x.procuradorNome || "").trim() ? "procurador" : "administrador";
}
function mtTemProcurador(c) { return mtAssinaPor(c) === "procurador"; }
function mtNomeProcurador(c) { return mtCampo(String((c && c.procuradorNome) || "").trim().toUpperCase(), null, "nome do procurador"); }
function mtRepresentacao(c) {
  if (mtTemProcurador(c)) {
    return `neste ato representada por seu procurador, ${mtNomeProcurador(c)}${String(c.procuradorRg || "").trim() ? `, portador do RG nº ${String(c.procuradorRg).trim()}` : ""} e inscrito no CPF sob o nº ${mtCampo(c.procuradorCpf, null, "CPF do procurador")}, nos termos da procuração outorgada por seu sócio administrador, ${c.administradorNome}`;
  }
  return `neste ato representada por seu sócio administrador, ${c.administradorNome}, portador do RG nº ${mtCampo(c.administradorRg, null, "RG do sócio administrador")} e inscrito no CPF sob o nº ${mtCampo(c.administradorCpf, null, "CPF do sócio administrador")}`;
}
function mtQuemAssina(c) {
  return mtTemProcurador(c)
    ? `${mtNomeProcurador(c)} — Procurador — CPF ${mtCampo(c.procuradorCpf, null, "CPF do procurador")}`
    : `${c.administradorNome} — Sócio Administrador — CPF ${mtCampo(c.administradorCpf, null, "CPF do sócio administrador")}`;
}
function mtRuns(...partes) {
  return partes.map((p) => (typeof p === "string" ? { x: p } : p));
}
function documentoDoContrato(inv, cfg) {
  const i = inv || {};
  const c = mtCfg(cfg);
  const valor = mtCent(mtValor(i.valor));
  const total = mtCent(valor * (1 + MUTUO_REMUNERACAO / 100));
  const temGarantidor = !!String((i.garantidor || {}).nome || "").trim();
  const unidade = String(i.unidadeGarantia || "").trim();
  const B = (x) => ({ b: true, x });
  const blocos = [];
  blocos.push({ t: "titulo", x: c.titulo });
  blocos.push({ t: "secao", x: "Partes" });
  blocos.push({ t: "p", runs: mtRuns("Pelo presente instrumento particular, as partes abaixo qualificadas celebram este Contrato de Mútuo, que se regerá pelos arts. 586 a 592 do Código Civil e pelas cláusulas seguintes.") });
  blocos.push({ t: "p", runs: mtRuns(B("MUTUANTE: "), `${mtCampo(i.nome && String(i.nome).toUpperCase(), null, "nome do investidor")}, ${mtCampo(i.nacionalidade, null, "nacionalidade")}, ${mtCampo(i.estadoCivil, null, "estado civil")}, ${mtCampo(i.profissao, null, "profissão")}, portador(a) do RG nº ${mtCampo(i.rg, null, "RG")} e inscrito(a) no CPF sob o nº ${mtCampo(i.cpf, null, "CPF")}, residente e domiciliado(a) em ${mtCampo(i.endereco, null, "endereço")}.`) });
  blocos.push({ t: "p", runs: mtRuns(B("MUTUÁRIA: "), `${c.mutuariaNome}, pessoa jurídica de direito privado inscrita no CNPJ sob o nº ${c.mutuariaCnpj}, com sede em ${mtCampo(c.sedeEndereco, null, "endereço da sede")}, ${mtRepresentacao(c)}, na qualidade de incorporadora do empreendimento descrito abaixo.`) });
  if (temGarantidor) {
    const g = i.garantidor || {};
    blocos.push({ t: "p", runs: mtRuns(B("INTERVENIENTE GARANTIDOR: "), `${String(g.nome).toUpperCase()}, ${mtCampo(g.qualificacao, null, "qualificação do fiador")}, inscrito(a) no CPF sob o nº ${mtCampo(g.cpf, null, "CPF do fiador")}, que assina este contrato como fiador e principal pagador das obrigações da MUTUÁRIA.`) });
  }
  blocos.push({ t: "p", runs: mtRuns(B("EMPREENDIMENTO: "), `${c.descricaoEmpreendimento}, objeto da matrícula nº ${mtCampo(c.matricula, null, "matrícula")} do Registro de Imóveis de ${c.cidade}, com incorporação registrada sob o R.${mtCampo(c.registroIncorporacao, null, "registro da incorporação")} e patrimônio de afetação averbado sob a AV.${mtCampo(c.averbacaoAfetacao, null, "averbação da afetação")}, inscrito no CNPJ sob o nº ${mtCampo(c.cnpjAfetacao, null, "CNPJ do patrimônio de afetação")} ("Empreendimento").`) });
  blocos.push({ t: "secao", x: "Cláusulas" });
  const cl = (rot, texto) => blocos.push({ t: "p", runs: mtRuns(B(rot + " "), texto) });
  cl("Cláusula 1ª — Objeto.", `O MUTUANTE empresta à MUTUÁRIA a quantia de ${valor > 0 ? `${mtBRL(valor)} (${valorPorExtenso(valor)})` : "R$ " + mtFalta("valor do investimento")}, em dinheiro, por transferência bancária para a conta corrente de titularidade da MUTUÁRIA: ${mtConta(c.contaDeposito || {}, "da MUTUÁRIA")}${String((c.contaDeposito || {}).pixChave || "").trim() ? `, ou por PIX na chave ${String(c.contaDeposito.pixTipo || "").trim() ? c.contaDeposito.pixTipo + " " : ""}${String(c.contaDeposito.pixChave).trim()}` : ""}. O comprovante da transferência vale como recibo.`);
  cl("Cláusula 2ª — Destinação.", "O valor emprestado será aplicado integral e exclusivamente na construção do Empreendimento e passa a integrar o seu patrimônio de afetação (Lei 4.591/64, arts. 31-A a 31-F). A MUTUÁRIA enviará ao MUTUANTE, a cada 30 (trinta) dias, um relatório resumido do andamento da obra e da aplicação dos recursos, e prestará contas sempre que ele pedir por escrito.");
  cl("Cláusula 3ª — Prazo.", "O prazo do mútuo é de 6 (seis) meses, contados da data em que o valor for creditado na conta indicada na Cláusula 1ª.");
  cl("Parágrafo único.", "A MUTUÁRIA poderá prorrogar o prazo uma única vez, por até 2 (dois) meses, totalizando no máximo 8 (oito) meses. Para isso, deve avisar o MUTUANTE por escrito com pelo menos 15 (quinze) dias de antecedência do vencimento original. A prorrogação não gera remuneração adicional.");
  cl("Cláusula 4ª — Remuneração.", "Pelo empréstimo, a MUTUÁRIA pagará ao MUTUANTE remuneração fixa de 15% (quinze por cento) sobre o valor emprestado, sem capitalização. Ela é a mesma no prazo de 6 (seis) meses e no prazo prorrogado de até 8 (oito) meses.");
  cl("Parágrafo único — Pagamento antecipado.", "A MUTUÁRIA pode quitar o mútuo antes do vencimento, a qualquer tempo. Nesse caso, a remuneração será proporcional aos dias decorridos desde o crédito do valor, tomando-se como base 15% (quinze por cento) para 180 (cento e oitenta) dias. Exemplo: quitação em 90 (noventa) dias gera remuneração de 7,5% (sete e meio por cento).");
  cl("Cláusula 5ª — Adequação ao limite legal.", "As partes reconhecem que os juros deste contrato estão sujeitos ao limite do Decreto 22.626/33 (dobro da taxa legal do art. 406 do Código Civil). Se a remuneração da Cláusula 4ª ultrapassar esse limite no período do contrato, ela fica automaticamente reduzida ao máximo legalmente permitido, sem prejuízo das demais cláusulas.");
  cl("Cláusula 6ª — Forma de pagamento.", `O principal e a remuneração serão pagos de uma só vez, no vencimento, por transferência para a conta do MUTUANTE: ${mtConta(i.contaDevolucao, "do investidor")}. O comprovante de transferência vale como quitação.`);
  cl("Cláusula 7ª — Mora.", "Se a MUTUÁRIA atrasar o pagamento, o valor devido será corrigido pelo IPCA e terá juros de mora pela taxa legal (Código Civil, arts. 389 e 406), além de multa de 2% (dois por cento).");
  cl("Cláusula 8ª — Vencimento antecipado.", `O MUTUANTE poderá exigir o pagamento imediato de todo o saldo se a MUTUÁRIA: (a) usar os recursos fora da destinação da Cláusula 2ª; (b) tiver falência ou recuperação judicial requerida ou decretada; (c) paralisar a obra por mais de 60 (sessenta) dias sem motivo justificado; ou (d) receber todo o valor das vendas das ${c.qtdUnidades === 3 ? "3 (três)" : String(c.qtdUnidades)} unidades e não quitar este mútuo em até 15 (quinze) dias.`);
  blocos.push({ t: "p", runs: mtRuns(B("Cláusula 9ª — Garantias. "), "Em garantia deste contrato:") });
  let n = 1;
  blocos.push({ t: "li", n: n++, runs: mtRuns(`a MUTUÁRIA emite, nesta data, nota promissória no valor de ${valor > 0 ? mtBRL(total) : "R$ " + mtFalta("valor do investimento + 15%")} (principal mais remuneração), vinculada a este contrato e com vencimento na data do pagamento, que será devolvida quando o mútuo for quitado;`) });
  if (temGarantidor) blocos.push({ t: "li", n: n++, runs: mtRuns("o INTERVENIENTE GARANTIDOR presta fiança e se obriga como principal pagador, renunciando aos benefícios dos arts. 827 e 835 do Código Civil;") });
  if (unidade) blocos.push({ t: "li", n: n++, runs: mtRuns(`a MUTUÁRIA cede fiduciariamente ao MUTUANTE os recebíveis da venda da unidade ${unidade} do Empreendimento, até o valor devido. Essa garantia é admitida porque o crédito é integralmente destinado à obra (Lei 4.591/64, art. 31-A, § 3º).`) });
  cl("Cláusula 10ª — Tributos.", "Cada parte responde pelos tributos que a lei lhe atribui. Se a lei exigir que a MUTUÁRIA retenha imposto de renda na fonte sobre a remuneração, ela fará a retenção e entregará ao MUTUANTE o comprovante, pagando o valor líquido.");
  const comTestemunhas = mtComTestemunhas(c);
  cl("Cláusula 11ª — Título executivo.", comTestemunhas
    ? "Este contrato, assinado pelas partes e por 2 (duas) testemunhas, é título executivo extrajudicial (CPC, art. 784, III)."
    : "Este contrato, assinado eletronicamente pelas partes com a integridade conferida por provedor de assinatura, é título executivo extrajudicial, dispensada a assinatura de testemunhas (CPC, art. 784, III e § 4º).");
  const contatoInv = [i.email, i.telefone].map((x) => String(x || "").trim()).filter(Boolean).join(", ");
  cl("Cláusula 12ª — Disposições gerais.", `Este contrato obriga as partes e seus sucessores. Nenhuma das partes pode ceder seus direitos sem a concordância escrita da outra. As comunicações entre as partes serão feitas por escrito, inclusive por e-mail ou aplicativo de mensagens, nos contatos: MUTUANTE ${mtCampo(contatoInv, null, "e-mail ou telefone do investidor")}; MUTUÁRIA ${mtCampo(c.contatoMutuaria, null, "contato da mutuária")}. As partes admitem a assinatura eletrônica deste contrato.`);
  cl("Cláusula 13ª — Foro.", `Fica eleito o foro da Comarca de ${mtForo(c)} para resolver qualquer questão deste contrato.`);
  blocos.push({ t: "secao", x: "Assinaturas" });
  blocos.push({ t: "p", runs: mtRuns(comTestemunhas
    ? "E, por estarem de acordo, as partes assinam este contrato em 2 (duas) vias de igual teor, na presença de 2 (duas) testemunhas."
    : "E, por estarem de acordo, as partes assinam este contrato eletronicamente.") });
  blocos.push({ t: "p", runs: mtRuns(mtDataLinha(i.dataContrato, mtLocalAssinatura(c))) });
  blocos.push({ t: "assin", linhas: [`MUTUANTE: ${mtCampo(i.nome && String(i.nome).toUpperCase(), null, "nome do investidor")}`, `CPF ${mtCampo(i.cpf, null, "CPF")}`] });
  blocos.push({ t: "assin", linhas: [`MUTUÁRIA: ${c.mutuariaNome} — CNPJ ${c.mutuariaCnpj}`, mtQuemAssina(c)] });
  if (temGarantidor) blocos.push({ t: "assin", linhas: [`INTERVENIENTE GARANTIDOR: ${String(i.garantidor.nome).toUpperCase()}`, `CPF ${mtCampo(i.garantidor.cpf, null, "CPF do fiador")}`] });
  if (comTestemunhas) {
    blocos.push({ t: "secao", x: "Testemunhas" });
    // com o nome: sai impresso; sem: linha para preencher à mão na assinatura
    [c.testemunha1, c.testemunha2].forEach((t, k) => {
      const nome = String((t && t.nome) || "").trim(), cpf = String((t && t.cpf) || "").trim();
      blocos.push({ t: "assin", linhas: [`${k + 1}. Nome: ${nome ? nome.toUpperCase() : "______________________________"}`, `CPF ${cpf || "____________"}`] });
    });
  }
  return { titulo: c.titulo, arquivo: `Contrato de Mutuo - ${mtCampo(i.nome, "investidor")}.pdf`, blocos };
}
function documentoDaNota(inv, cfg) {
  const i = inv || {};
  const c = mtCfg(cfg);
  const valor = mtCent(mtValor(i.valor));
  const total = mtCent(valor * (1 + MUTUO_REMUNERACAO / 100));
  const venc = mutuoVencimento(i).original;
  const B = (x) => ({ b: true, x });
  const vencTxt = venc ? dataPorExtenso(venc) : "____ de ______________ de ______";
  const blocos = [];
  blocos.push({ t: "titulo", x: "Nota Promissória — Mútuo Empreendimento Jacarezinho" });
  blocos.push({ t: "p", runs: mtRuns(B("Nº " + mtCampo(i.numeroNota, "01/01"))) });
  blocos.push({ t: "p", runs: mtRuns(B("Vencimento: "), vencTxt) });
  blocos.push({ t: "p", runs: mtRuns(B("Valor: "), valor > 0 ? mtBRL(total) : "R$ " + mtFalta("valor do investimento + 15%")) });
  blocos.push({ t: "p", runs: mtRuns(`No dia ${vencTxt}, pagarei por esta única via de `, B("NOTA PROMISSÓRIA"),
    ` a ${mtCampo(i.nome && String(i.nome).toUpperCase(), null, "nome do investidor")}, inscrito(a) no CPF sob o nº ${mtCampo(i.cpf, null, "CPF")}, ou à sua ordem, a quantia de `,
    B(valor > 0 ? `${mtBRL(total)} (${valorPorExtenso(total)})` : "R$ " + mtFalta("valor do investimento + 15%")), ", em moeda corrente nacional.") });
  blocos.push({ t: "p", runs: mtRuns(B("Lugar de pagamento: "), mtLocalAssinatura(c) + ".") });
  blocos.push({ t: "p", runs: mtRuns(`Esta nota promissória é emitida em garantia do Contrato de Mútuo celebrado em ${mtIso(i.dataContrato) ? mtDataBR(i.dataContrato) : MT_VAZIO} entre o beneficiário e a emitente, referente ao ${c.descricaoCurta}. Quitado o contrato, a nota será devolvida à emitente.`) });
  blocos.push({ t: "p", runs: mtRuns(B("Emitente: "), `${c.mutuariaNome} — CNPJ ${c.mutuariaCnpj}`) });
  blocos.push({ t: "p", runs: mtRuns(B("Endereço: "), mtCampo(c.sedeEndereco, null, "endereço da sede")) });
  blocos.push({ t: "p", runs: mtRuns(B("Local e data de emissão: "), mtDataLinha(i.dataContrato, mtLocalAssinatura(c))) });
  blocos.push({ t: "assin", linhas: [c.mutuariaNome, mtQuemAssina(c)] });
  const av = i.avalista || {};
  if (String(av.nome || "").trim()) {
    blocos.push({ t: "secao", x: "Aval" });
    blocos.push({ t: "p", runs: mtRuns("Por aval à emitente.") });
    blocos.push({ t: "assin", linhas: [`Avalista: ${String(av.nome).toUpperCase()} — CPF ${mtCampo(av.cpf, null, "CPF do avalista")}`, `Endereço: ${mtCampo(av.endereco, null, "endereço do avalista")}`] });
    if (String(av.conjugeNome || "").trim()) blocos.push({ t: "assin", linhas: [`Cônjuge do avalista (autorização): ${String(av.conjugeNome).toUpperCase()}`, `CPF ${mtCampo(av.conjugeCpf, null, "CPF do cônjuge do avalista")}`] });
  }
  return { titulo: "Nota Promissória", arquivo: `Nota Promissoria - ${mtCampo(i.nome, "investidor")}.pdf`, blocos };
}

// O que falta preencher para o contrato sair sem linha em branco.
function mutuoPendencias(inv, cfg) {
  const i = inv || {}, c = mtCfg(cfg);
  const f = [];
  const vazio = (v) => !String(v == null ? "" : v).trim();
  if (vazio(i.nome)) f.push("nome do investidor");
  if (vazio(i.nacionalidade)) f.push("nacionalidade do investidor");
  if (vazio(i.estadoCivil)) f.push("estado civil do investidor");
  if (vazio(i.profissao)) f.push("profissão do investidor");
  if (vazio(i.cpf)) f.push("CPF do investidor");
  if (vazio(i.rg)) f.push("RG do investidor");
  if (vazio(i.endereco)) f.push("endereço do investidor");
  if (!(mtValor(i.valor) > 0)) f.push("valor");
  if (vazio((i.contaDevolucao || {}).conta)) f.push("conta do investidor para a devolução");
  if (vazio(c.sedeEndereco)) f.push("endereço da sede");
  if (mtTemProcurador(c)) { if (vazio(c.procuradorNome)) f.push("nome do procurador"); if (vazio(c.procuradorCpf)) f.push("CPF do procurador"); }
  else { if (vazio(c.administradorCpf)) f.push("CPF do sócio administrador"); if (vazio(c.administradorRg)) f.push("RG do sócio administrador"); }
  if (vazio(c.matricula)) f.push("matrícula");
  if (vazio(c.registroIncorporacao)) f.push("registro da incorporação (R.)");
  if (vazio(c.averbacaoAfetacao)) f.push("averbação do patrimônio de afetação (AV.)");
  if (vazio(c.cnpjAfetacao)) f.push("CNPJ do patrimônio de afetação");
  if (vazio((c.contaDeposito || {}).conta)) f.push("conta do escritório para o depósito (cadastro do escritório)");
  return f;
}

// O PDF de um documento (contrato ou nota): A4, Helvetica, negrito em linha.
function pdfDoDocumento(JsPDF, doc0) {
  const doc = mtDocSemMarcas(doc0);
  const pdf = new JsPDF({ unit: "mm", format: "a4" });
  const ML = 22, MR = 22, LARG = 210 - ML - MR, TOPO = 22, FIM = 275;
  let y = TOPO;
  const novaPagina = () => { pdf.addPage(); y = TOPO; };
  const cabe = (h) => { if (y + h > FIM) novaPagina(); };
  // largura sem kerning: o jsPDF escreve sem kerning e mede com ele, e as
  // palavras grudavam (o "AV" de PADOVAN encurtava a conta)
  const largura = (t) => pdf.getStringUnitWidth(t, { kerning: {} }) * pdf.getFontSize() / pdf.internal.scaleFactor;
  const escrever = (runs, x0, larg, tam, entre) => {
    // quebra palavra a palavra, cada uma com o seu negrito
    const palavras = [];
    for (const r of runs) {
      const partes = String(r.x || "").split(/(\s+)/);
      for (const p of partes) if (p) palavras.push({ b: !!r.b, x: p });
    }
    pdf.setFontSize(tam);
    const linhas = [[]];
    let w = 0;
    for (const p of palavras) {
      pdf.setFont("times", p.b ? "bold" : "normal");
      const pw = largura(p.x);
      const branco = /^\s+$/.test(p.x);
      if (!branco && w + pw > larg && linhas[linhas.length - 1].length) {
        // tira o espaço do fim da linha
        const l = linhas[linhas.length - 1];
        while (l.length && /^\s+$/.test(l[l.length - 1].x)) l.pop();
        linhas.push([]); w = 0;
      }
      if (branco && !linhas[linhas.length - 1].length) continue;
      linhas[linhas.length - 1].push({ ...p, w: pw });
      w += pw;
    }
    const alt = tam * 0.3528 * entre;
    for (const l of linhas) {
      cabe(alt);
      // cada palavra na sua posição: um erro de medida não se acumula ao
      // longo da linha (o leitor de PDF pode usar uma fonte um pouco
      // diferente da Helvetica da conta)
      let x = x0;
      for (const p of l) {
        if (!/^\s+$/.test(p.x)) { pdf.setFont("times", p.b ? "bold" : "normal"); pdf.text(p.x, x, y); }
        x += p.w;
      }
      y += alt;
    }
  };
  pdf.setTextColor(17, 24, 39);
  for (const b of doc.blocos || []) {
    if (b.t === "titulo") {
      pdf.setFont("times", "bold"); pdf.setFontSize(14);
      const ls = pdf.splitTextToSize(b.x, LARG);
      for (const l of ls) { cabe(7); pdf.text(l, 105, y, { align: "center" }); y += 7; }
      y += 4;
    } else if (b.t === "secao") {
      cabe(12); y += 3;
      pdf.setFont("times", "bold"); pdf.setFontSize(11.5);
      pdf.text(b.x, ML, y); y += 6.5;
    } else if (b.t === "p") {
      escrever(b.runs, ML, LARG, 10.5, 1.45); y += 2.6;
    } else if (b.t === "li") {
      cabe(6);
      pdf.setFont("times", "normal"); pdf.setFontSize(10.5);
      pdf.text(b.n + ".", ML + 2, y);
      escrever(b.runs, ML + 8, LARG - 8, 10.5, 1.45); y += 1.8;
    } else if (b.t === "assin") {
      cabe(26); y += 12;
      pdf.setDrawColor(80, 80, 80); pdf.line(ML, y, ML + 110, y); y += 4.8;
      (b.linhas || []).forEach((l, k) => {
        pdf.setFont("times", k === 0 ? "bold" : "normal"); pdf.setFontSize(9.5);
        for (const s of pdf.splitTextToSize(l, LARG)) { pdf.text(s, ML, y); y += 4.4; }
      });
      y += 2;
    }
  }
  const n = pdf.getNumberOfPages();
  for (let p = 1; p <= n; p++) {
    pdf.setPage(p);
    pdf.setFont("times", "normal"); pdf.setFontSize(8); pdf.setTextColor(120, 120, 120);
    pdf.text(`${doc.titulo || ""} — página ${p} de ${n}`, 105, 290, { align: "center" });
  }
  return pdf;
}

// O que o portal mostra na "obra em números" — a mesma escolha do backend:
// a última PRESTAÇÃO gerada que cobre o módulo do investidor (a do módulo ou
// a do empreendimento inteiro); enquanto nenhuma foi gerada, os números
// automáticos do módulo (chave "auto:<obra>").
function resumoDaPrestacaoDoInvestidor(cliente, obraId) {
  const r = (cliente && cliente.resumosPrestacao) || {};
  const recentes = (lista) => lista.filter((x) => x && typeof x === "object").sort((a, b) => String(b.geradaEm || "").localeCompare(String(a.geradaEm || "")));
  const ehAuto = (k) => k.indexOf("auto:") === 0 || (r[k] && r[k].origem === "auto");
  const prest = recentes(Object.keys(r).filter((k) => !ehAuto(k) && (!obraId || k === obraId || k === "todos")).map((k) => r[k]));
  const auto = recentes(Object.keys(r).filter((k) => ehAuto(k) && (!obraId || k === "auto:" + obraId || k === obraId)).map((k) => r[k]));
  // o mais recente: a prestação gerada vale até os números automáticos do
  // módulo ficarem mais novos (o escritório lançou depois dela)
  return recentes([prest[0], auto[0]].filter(Boolean))[0] || null;
}
// A curva do saldo do mútuo, para o gráfico: do crédito (o valor investido)
// ao resgate, crescendo em linha reta até 15% em 180 dias e parada depois.
function curvaDoMutuo(inv, hoje) {
  const i = inv || {};
  const credito = mutuoInicio(i);
  const venc = mutuoVencimento(i).final;
  if (!credito || !venc) return null;
  const valor = mtCent(mtValor(i.valor));
  const fimRend = mtSomarDias(credito, MUTUO_BASE_DIAS);
  const pontos = [{ data: credito, saldo: valor }];
  if (fimRend < venc) pontos.push({ data: fimRend, saldo: mutuoQuitacaoEm(i, fimRend).total });
  pontos.push({ data: venc, saldo: mutuoQuitacaoEm(i, venc).total });
  const h = mtIso(hoje) || mtHoje();
  const quitado = mtIso(i.quitadoEm);
  const ref = quitado || (h < credito ? credito : h > venc ? venc : h);
  return { pontos, hoje: { data: ref, saldo: quitado ? mtCent(mtValor(i.valorQuitado)) || mutuoQuitacaoEm(i, quitado).total : mutuoQuitacaoEm(i, ref).total },
    inicio: credito, fim: venc, dias: Math.max(1, mtDias(credito, venc)) };
}

function novoInvestidor(obraId, novoId) {
  return {
    id: novoId ? novoId() : "inv" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    obraId: obraId || "", nome: "", nacionalidade: "brasileiro(a)", estadoCivil: "", profissao: "", rg: "", cpf: "", endereco: "",
    email: "", telefone: "", valor: "", dataContrato: mtHoje(), dataCredito: "", prorrogacaoMeses: 0, numeroNota: "01/01",
    contaDevolucao: { banco: "", agencia: "", conta: "" }, garantidor: { nome: "", qualificacao: "", cpf: "" }, unidadeGarantia: "",
    avalista: { nome: "", cpf: "", endereco: "", conjugeNome: "", conjugeCpf: "" }, documentos: [], quitadoEm: "", valorQuitado: "",
  };
}
function investidoresDoCliente(cliente) {
  return Array.isArray((cliente || {}).investidores) ? cliente.investidores.filter(Boolean) : [];
}
// grava (inclui ou troca) um investidor no cadastro do empreendimento
function clienteComInvestidor(cliente, inv) {
  const lista = investidoresDoCliente(cliente);
  const valor = mtCent(mtValor(inv.valor));
  const limpo = { ...inv, valor, prorrogacaoMeses: Math.max(0, Math.min(MUTUO_PRORROGACAO_MAX, Math.floor(Number(inv.prorrogacaoMeses) || 0))) };
  const existe = lista.some((x) => x.id === inv.id);
  return { ...cliente, investidores: existe ? lista.map((x) => (x.id === inv.id ? limpo : x)) : lista.concat([limpo]) };
}
function clienteSemInvestidor(cliente, id) {
  return { ...cliente, investidores: investidoresDoCliente(cliente).filter((x) => x.id !== id) };
}
// ── Investidores: fim da parte pura ────────────────────────────

const MT_AZUL = typeof AZUL_VK !== "undefined" ? AZUL_VK : "#0474f4";

// Os números e gráficos do módulo como estão agora, com os parâmetros
// padrão da prestação (caixa, datas da obra): o que o portal mostra mesmo
// antes de alguém gerar uma prestação. Usa as contas do contas-pagar.jsx.
function resumoAoVivoDoModulo(obra, cliente) {
  if (!obra || typeof resumoDaPrestacaoParaInvestidor !== "function" || typeof cpParametrosPadrao !== "function") return null;
  const p = cpParametrosPadrao(obra);
  const op = { inicio: p.inicio || "", termino: p.termino || "" };
  const marcos = typeof cpMarcosManuais === "function" ? cpMarcosManuais((cliente || {}).marcosRecebimento, obra.id) : [];
  const dados = {
    ffPC: fisicoFinanceiroDaPrestacao(obra, { ...op, regime: p.despesa }),
    cmPC: custosMensais(obra, { ...op, regime: p.despesa }),
    rmPC: { ...recebimentosMensais(obra, { ...op, regime: p.entrada }), marcos },
    fcPC: fluxoDeCaixaDaObra(obra, { ...op, regime: p.despesa }),
  };
  if (typeof contratosFirmes === "function") dados.ctPC = contratosFirmes(obra);
  if (typeof procuraResumo === "function" && cliente && cliente.procura) dados.prPC = procuraResumo(cliente.procura);
  let cmPortal = null, notasInv = { notas: [], estEtapas: [] };
  try { cmPortal = custosMensais(obra, { ...op, regime: "competencia" }); } catch (e) { cmPortal = null; }
  try { if (typeof cpNotasParaInvestidor === "function") notasInv = cpNotasParaInvestidor([obra]); } catch (e) { /* sem a relação por nota */ }
  return resumoDaPrestacaoParaInvestidor({ ...p, abrangencia: "modulo" }, dados, obra.nome || "", { ffModulos: { [obra.id]: { nome: obra.nome || "", ff: dados.ffPC } },
    cmPortal, notas: notasInv.notas, estEtapas: notasInv.estEtapas });
}
// o resumo guardado mudou? (sem as marcas de quando e de quem)
function mtMesmoResumo(a, b) {
  const limpo = (x) => { if (!x) return ""; const { geradaEm, por, chave, origem, ...r } = x; return JSON.stringify(r); };
  return limpo(a) === limpo(b);
}

async function baixarDocumentoDoMutuo(qual, inv, cfg) {
  const JsPDF = typeof carregarJsPDF === "function" ? await carregarJsPDF() : (window.jspdf && window.jspdf.jsPDF);
  if (!JsPDF) throw new Error("A biblioteca de PDF ainda está carregando. Tente de novo em alguns segundos.");
  const doc = qual === "nota" ? documentoDaNota(inv, cfg) : documentoDoContrato(inv, cfg);
  pdfDoDocumento(JsPDF, doc).save(doc.arquivo);
}

// ── O contrato e a nota na tela (como as peças do condomínio) ──
// O que falta sai em amarelo com o nome do campo; o PDF e o Word saem com a
// linha em branco no lugar, para preencher à mão.
const MT_DOC_S = {
  doc: { background: "#fff", color: "#111827", fontFamily: "'Times New Roman', Georgia, serif", fontSize: 13, lineHeight: 1.6 },
  titulo: { textAlign: "center", fontWeight: 700, fontSize: 14, margin: "0 0 18px" },
  secao: { fontWeight: 700, margin: "16px 0 8px" },
  p: { textAlign: "justify", margin: "0 0 10px" },
};
function MtTexto({ t, limpo }) {
  const partes = String(t == null ? "" : t).split(/(\u0001[^\u0002]*\u0002)/);
  return partes.map((p, k) => (/^\u0001/.test(p)
    ? (limpo ? <Fragment key={k}>{MT_VAZIO}</Fragment> : <mark key={k} data-vk-mt-falta="1" style={{ background: "#fef08a", padding: "0 2px" }}>[{p.slice(1, -1)}]</mark>)
    : <Fragment key={k}>{p}</Fragment>));
}
function MtDocumentoNaTela({ doc, limpo, isMobile }) {
  const S = isMobile ? { ...MT_DOC_S, p: { ...MT_DOC_S.p, textAlign: "left" } } : MT_DOC_S;
  const runs = (rs) => (rs || []).map((r, k) => (r.b ? <b key={k}><MtTexto t={r.x} limpo={limpo} /></b> : <MtTexto key={k} t={r.x} limpo={limpo} />));
  return (
    <div style={S.doc}>
      {(doc.blocos || []).map((b, k) => {
        if (b.t === "titulo") return <p key={k} style={S.titulo}><MtTexto t={b.x} limpo={limpo} /></p>;
        if (b.t === "secao") return <p key={k} style={S.secao}>{b.x}</p>;
        if (b.t === "p") return <p key={k} style={S.p}>{runs(b.runs)}</p>;
        if (b.t === "li") return <p key={k} style={{ ...S.p, paddingLeft: 22 }}>{b.n}. {runs(b.runs)}</p>;
        if (b.t === "assin") return (
          <div key={k} style={{ breakInside: "avoid", pageBreakInside: "avoid", textAlign: "center", margin: "34px auto 0", maxWidth: 380 }}>
            <div style={{ borderTop: "1px solid #111827", margin: "0 auto 4px" }} />
            {(b.linhas || []).map((l, j) => <div key={j} style={{ fontSize: 12.5, lineHeight: 1.4, fontWeight: j === 0 ? 700 : 400 }}><MtTexto t={l} limpo={limpo} /></div>)}
          </div>
        );
        return <div key={k} style={{ height: 10 }} />;
      })}
    </div>
  );
}
// O contrato e a nota de um investidor, com PDF e Word. `inv` pode ser o que
// está sendo digitado: a tela acompanha.
function DocumentosDoMutuo({ inv, cfg, isMobile, altura, aviso }) {
  const [qual, setQual] = useState("contrato");
  const [gerando, setGerando] = useState("");
  const [limpo, setLimpo] = useState(false);
  const ref = useRef(null);
  const doc = qual === "nota" ? documentoDaNota(inv, cfg) : documentoDoContrato(inv, cfg);
  const faltas = mtFaltasDoDocumento(doc);
  const alertar = (titulo, e) => { if (typeof dialogo !== "undefined" && dialogo.alertar) dialogo.alertar({ titulo, mensagem: (e && e.message) || "Tente de novo.", tipo: "aviso" }); };
  const podeGerar = async () => {
    if (!faltas.length) return true;
    const msg = `Ainda falta: ${faltas.join(", ")}. Sai uma linha em branco no lugar, para preencher à mão.`;
    return typeof dialogo !== "undefined" && dialogo.confirmar
      ? dialogo.confirmar({ titulo: "Gerar com campos em branco?", mensagem: msg, confirmar: "Gerar assim mesmo" })
      : window.confirm(msg);
  };
  const pdf = async () => {
    if (gerando || !(await podeGerar())) return;
    setGerando("pdf");
    try { await baixarDocumentoDoMutuo(qual, inv, cfg); } catch (e) { alertar("O PDF não saiu", e); } finally { setGerando(""); }
  };
  const word = async () => {
    if (gerando || !(await podeGerar())) return;
    setGerando("word"); setLimpo(true);
    try {
      await new Promise((r) => setTimeout(r, 60));
      if (typeof gerarWordDaProposta !== "function") throw new Error("O gerador de Word ainda está carregando.");
      await gerarWordDaProposta(ref.current, doc.arquivo.replace(/\.pdf$/i, ""));
    } catch (e) { alertar("O Word não saiu", e); } finally { setLimpo(false); setGerando(""); }
  };
  const btn = { background: "#fff", color: "#111827", border: "1px solid #d1d5db", borderRadius: 8, height: 32, padding: "0 12px", fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "'Inter', system-ui, sans-serif", whiteSpace: "nowrap" };
  const btnP = { ...btn, background: MT_AZUL, color: "#fff", borderColor: MT_AZUL };
  const aba = (k, t) => (
    <button type="button" data-vk-mt-aba={k} onClick={() => setQual(k)}
      style={{ ...btn, height: 30, borderRadius: 999, background: qual === k ? "#eff6ff" : "#fff", color: qual === k ? MT_AZUL : "#374151", borderColor: qual === k ? MT_AZUL : "#d1d5db" }}>{t}</button>
  );
  return (
    <div data-vk-mt-documentos="1" style={{ display: "grid", gap: 8, minWidth: 0 }}>
      <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
        {aba("contrato", "Contrato de mútuo")}
        {aba("nota", "Nota promissória")}
        <span style={{ flex: "1 1 auto" }} />
        <button type="button" data-vk-mt-pdf="1" style={btnP} disabled={!!gerando} onClick={pdf}>{gerando === "pdf" ? "Gerando…" : "PDF"}</button>
        <button type="button" data-vk-mt-word="1" style={btn} disabled={!!gerando} onClick={word}>{gerando === "word" ? "Gerando…" : "Word"}</button>
      </div>
      {faltas.length > 0 && <div data-vk-mt-faltas="1" style={{ fontSize: 12, color: "#b45309", lineHeight: 1.5 }}>Em amarelo, o que ainda falta: {faltas.join(", ")}.</div>}
      {aviso}
      <div style={{ background: "#f3f4f6", borderRadius: 10, padding: isMobile ? 8 : 14, maxHeight: altura || 620, overflowY: "auto", minWidth: 0 }}>
        <div ref={ref} data-vk-mt-papel="1" style={{ background: "#fff", borderRadius: 6, boxShadow: "0 1px 4px rgba(0,0,0,0.08)", padding: isMobile ? "18px 16px" : "30px 34px" }}>
          <MtDocumentoNaTela doc={doc} limpo={limpo} isMobile={isMobile} />
        </div>
      </div>
    </div>
  );
}

// ── Escritório: investidores do empreendimento ─────────────────
function InvestidoresDoEmpreendimento({ cliente: clienteDaTela, obra, podeEditar, podeAdministrar, isMobile, quem, aoGravarCliente, aoVoltar, aoConfirmarCredito, contasBancarias, escritorio, aoRegistrarResgate, aoDesfazerResgate, aoDesfazerCredito, aoExcluirInvestidor }) {
  const S = typeof EF_ESTILO !== "undefined" ? EF_ESTILO : {};
  const hoje = mtHoje();
  // O investidor completa os dados dele no portal a qualquer hora: ao abrir
  // esta tela, o cadastro vem do servidor e o que ele gravou entra aqui —
  // o contrato e a nota já saem com isso, sem recarregar a página.
  const [doServidor, setDoServidor] = useState(null); // id → investidor como está gravado
  useEffect(() => {
    if (!clienteDaTela || !clienteDaTela.id || typeof api === "undefined" || !api.clientes || !api.clientes.get) return;
    let vivo = true;
    Promise.resolve(api.clientes.get(clienteDaTela.id)).then((c) => {
      if (!vivo || !c || !Array.isArray(c.investidores)) return;
      const m = {};
      for (const x of c.investidores) if (x && x.id) m[x.id] = x;
      setDoServidor(m);
    }).catch(() => {});
    return () => { vivo = false; };
  }, [clienteDaTela && clienteDaTela.id]);
  const cliente = useMemo(() => {
    if (!doServidor || !clienteDaTela || !Array.isArray(clienteDaTela.investidores)) return clienteDaTela;
    let mudou = false;
    const invs = clienteDaTela.investidores.map((x) => {
      const y = x && x.id ? mtComAcoesDoPortal(mtComDadosDoPortal(x, doServidor[x.id]), doServidor[x.id]) : x;
      if (y !== x) mudou = true;
      return y;
    });
    return mudou ? { ...clienteDaTela, investidores: invs } : clienteDaTela;
  }, [clienteDaTela, doServidor]);
  const todos = investidoresDoCliente(cliente);
  const daObra = (x) => !x.obraId || !obra || x.obraId === obra.id;
  const lista = todos.filter(daObra);
  const cfg = mtCfg({ ...((cliente && cliente.mutuoConfig) || {}), contaDeposito: mtContaDoEscritorio(escritorio, cliente && cliente.mutuoConfig) });
  const tot = mutuoTotais(lista, hoje);
  const [form, setForm] = useState(null);        // investidor em edição
  const [erro, setErro] = useState("");
  const [cfgForm, setCfgForm] = useState(null);  // dados do mútuo em edição
  const [quitando, setQuitando] = useState(null); // { id, data, valor, erro }
  const [creditando, setCreditando] = useState(null); // { id, data, contaBancariaId, erro } — confirmar o crédito do mútuo
  const [acesso, setAcesso] = useState({});      // id → { carregado, dados, email, senha, erro, ocupado }
  const [relForm, setRelForm] = useState(null);   // { id?, mes, titulo, texto, fotos, enviando, erro }
  const [prestForm, setPrestForm] = useState(null); // { periodo, arquivo, enviando, erro }
  const [docForm, setDocForm] = useState(null);     // { titulo, categoria, escopo, enviando, erro }
  const [vendoPortal, setVendoPortal] = useState(null); // investidor cujo portal está aberto
  const [vendoDocs, setVendoDocs] = useState(null);     // investidor com o contrato e a nota abertos
  const [enviando, setEnviando] = useState("");
  const novoId = () => (typeof uid === "function" ? uid() : "i" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5));
  // o portal mostra os números do módulo como estão: ao abrir esta tela,
  // o resumo é refeito com as contas de agora e guardado se mudou
  useEffect(() => {
    if (!podeEditar || !obra || !cliente) return;
    let novo = null;
    try { novo = resumoAoVivoDoModulo(obra, cliente); } catch (e) { novo = null; }
    if (!novo) return;
    // chave própria ("auto:<obra>"): nunca pisa na prestação gerada, que
    // fica na chave da obra (ou "todos")
    const chave = "auto:" + obra.id;
    const guardados = { ...(cliente.resumosPrestacao || {}) };
    // versão anterior gravava o automático na chave da obra: sai de lá
    const antigoNaChaveDaObra = guardados[obra.id] && guardados[obra.id].origem === "auto";
    if (antigoNaChaveDaObra) delete guardados[obra.id];
    const atual = guardados[chave] || null;
    if (!antigoNaChaveDaObra && atual && mtMesmoResumo(atual, novo)) return;
    guardados[chave] = { ...novo, chave, origem: "auto", geradaEm: new Date().toISOString(), por: quem || "" };
    gravar({ ...cliente, resumosPrestacao: guardados });
  }, [obra && obra.id]);
  const rot = { fontSize: 10.5, textTransform: "uppercase", letterSpacing: .4, color: "#6b7280", fontWeight: 600 };
  const inp = { ...(S.input || {}), width: "100%", boxSizing: "border-box" };
  const btn = { ...(S.btnSec || {}), padding: "5px 12px", fontSize: 12 };
  const btnP = { ...(S.btn || {}), padding: "7px 14px", fontSize: 12.5 };
  const card = { ...(S.card || {}), padding: 14 };
  const grid = (cols) => ({ display: "grid", gap: 10, gridTemplateColumns: isMobile ? "1fr" : cols, alignItems: "end" });
  const campo = (titulo, valor, aoMudar, extra) => (
    <label style={{ display: "grid", gap: 4, minWidth: 0 }}><span style={rot}>{titulo}</span>
      <input style={inp} value={valor == null ? "" : valor} placeholder={(extra && extra.placeholder) || ""} type={(extra && extra.type) || "text"}
        onChange={(e) => aoMudar(e.target.value)} {...((extra && extra.attrs) || {})} /></label>
  );
  const campoDinheiro = (valor, aoMudar, ph) => (typeof CampoValorBR === "function"
    ? <CampoValorBR casas style={inp} valor={valor} placeholder={ph || "0,00"} aoMudar={aoMudar} />
    : <input style={inp} inputMode="decimal" value={valor} placeholder={ph || "0,00"} onChange={(e) => aoMudar(e.target.value)} />);
  const gravar = (novo) => aoGravarCliente(novo);
  const abrirPapel = async (a) => {
    const janela = window.open("", "_blank");
    try {
      const l = typeof linkDoPapel === "function" ? await linkDoPapel(a.url, a.nome) : a.url;
      if (janela) janela.location.href = l; else window.location.href = l;
    } catch (e) {
      if (janela) janela.close();
      dialogo.alertar({ titulo: "Não abriu o papel", mensagem: (e && e.message) || "Tente de novo.", tipo: "aviso" });
    }
  };
  const subir = async (arquivo) => {
    if (typeof enviarAnexo === "function") return enviarAnexo(arquivo, "comprovante_pagamento");
    const r = await api.uploads.send(arquivo, "comprovante_pagamento");
    return { url: r.url, public_id: r.public_id, nome: arquivo.name, bytes: r.bytes, formato: r.formato, resourceType: r.resource_type, enviadoEm: new Date().toISOString() };
  };

  function salvarInvestidor() {
    const f = form;
    if (!String(f.nome || "").trim()) { setErro("Informe o nome do investidor."); return; }
    // sem valor: o investidor informa no portal o quanto vai investir
    if (f.dataCredito && f.dataContrato && f.dataCredito < f.dataContrato) { setErro("O crédito não pode ser antes da data do contrato."); return; }
    const agora = new Date().toISOString();
    gravar(clienteComInvestidor(cliente, { ...f, obraId: f.obraId || (obra && obra.id) || "", criadoEm: f.criadoEm || f.atualizadoEm || agora, atualizadoEm: agora, atualizadoPor: quem || "" }));
    setForm(null); setErro("");
  }
  // abrir o contrato apaga o destaque de "dados novos" (fica gravado quem viu)
  function abrirDocs(inv) {
    setVendoDocs(inv);
    if (podeEditar && mtDadosNovos(inv)) gravar(clienteComInvestidor(cliente, { ...inv, dadosVistosEm: new Date().toISOString() }));
  }
  // Excluir desfaz tudo de uma vez: o resgate e o crédito saem do extrato do
  // escritório e das entradas do módulo, os papéis, a aprovação e o depósito
  // saem com o cadastro, e o login dele é apagado. Mês fechado no escritório
  // não se mexe: aí recusa e diz por quê.
  async function excluirInvestidor(inv) {
    const itens = [];
    if (inv.resgateLancadoEm) itens.push(`o resgate no extrato do escritório (devolução ${mtBRL(inv.resgateDevolucao)} e juros ${mtBRL(inv.resgateJuros)})`);
    if (inv.creditoLancadoEm) itens.push(`o crédito de ${mtDataBR(inv.dataCredito)}: a entrada "Mútuo de investidor" do módulo e o lançamento do extrato do escritório`);
    if ((inv.documentos || []).length) itens.push(`${(inv.documentos || []).length === 1 ? "o papel anexado" : `os ${(inv.documentos || []).length} papéis anexados`}`);
    if (inv.aprovacao || inv.deposito) itens.push("a aprovação e o depósito informado pelo investidor");
    itens.push("o acesso dele ao portal");
    const ok = await dialogo.confirmar({ titulo: "Excluir o investidor e desfazer tudo?", destrutivo: true, confirmar: "Excluir e desfazer",
      mensagem: `${inv.nome} · ${mtBRL(mtValor(inv.valor))}. Sai junto: ${itens.join("; ")}. Isto não tem volta.` });
    if (!ok) return;
    // o financeiro primeiro: se um mês fechado barrar, nada é apagado
    if (typeof aoExcluirInvestidor === "function") {
      const pre = aoExcluirInvestidor(inv, { soConferir: true });
      if (pre && pre.erro) { dialogo.alertar({ titulo: "Não deu para excluir", mensagem: pre.erro, tipo: "aviso" }); return; }
    } else if (inv.resgateLancadoEm || inv.creditoLancadoEm) {
      dialogo.alertar({ titulo: "Desfaça antes de excluir", mensagem: "Desfaça a quitação e o crédito antes.", tipo: "aviso" }); return;
    }
    try { if (podeAdministrar) await api.investidores.acesso.apagar(cliente.id, inv.id); }
    catch (e) { dialogo.alertar({ titulo: "Não consegui apagar o acesso ao portal", mensagem: ((e && e.message) || "") + " O investidor não foi excluído; tente de novo.", tipo: "aviso" }); return; }
    if (typeof aoExcluirInvestidor === "function") {
      const res = aoExcluirInvestidor(inv);
      if (res && res.erro) dialogo.alertar({ titulo: "Não deu para excluir", mensagem: res.erro, tipo: "aviso" });
      return;
    }
    gravar(clienteSemInvestidor(cliente, inv.id));
  }
  // Desfazer o que o investidor fez no portal (para simular e voltar atrás):
  // a marca de quando o escritório desfez impede que a gravação traga de volta
  async function desfazerAprovacao(inv) {
    const ok = await dialogo.confirmar({ titulo: "Desfazer a aprovação?", mensagem: `${inv.nome} volta a ver "Aprovar" e "Não aprovo" no portal.`, confirmar: "Desfazer" });
    if (!ok) return;
    const agora = new Date().toISOString();
    const { aprovacao, ...r } = inv;
    gravar(clienteComInvestidor(cliente, { ...r, aprovacoes: [...(inv.aprovacoes || []), { status: "desfeita", em: agora, por: quem || "" }].slice(-20), aprovacaoDesfeitaEm: agora, atualizadoEm: agora, atualizadoPor: quem || "" }));
  }
  async function desfazerDeposito(inv) {
    const ok = await dialogo.confirmar({ titulo: "Desfazer o depósito informado?", mensagem: `O comprovante enviado por ${inv.nome} sai dos papéis e ele volta a ver o quadro do depósito no portal.`, confirmar: "Desfazer", destrutivo: true });
    if (!ok) return;
    const agora = new Date().toISOString();
    const { deposito, ...r } = inv;
    gravar(clienteComInvestidor(cliente, { ...r, documentos: (inv.documentos || []).filter((a) => a && a.tipo !== "deposito"), depositoDesfeitoEm: agora, atualizadoEm: agora, atualizadoPor: quem || "" }));
  }
  async function desfazerCredito(inv) {
    if (inv.quitadoEm) { dialogo.alertar({ titulo: "Desfaça a quitação antes", mensagem: "O resgate depende do crédito.", tipo: "aviso" }); return; }
    const ok = await dialogo.confirmar({ titulo: "Desfazer o crédito?", mensagem: `Sai a entrada "Mútuo de investidor" do módulo e o lançamento "Mútuo de investidores" do extrato do escritório. ${inv.nome} volta a "aguardando o crédito".`, confirmar: "Desfazer", destrutivo: true });
    if (!ok) return;
    const res = aoDesfazerCredito(inv);
    if (res && res.erro) dialogo.alertar({ titulo: "Não deu para desfazer", mensagem: res.erro, tipo: "aviso" });
  }
  async function apagarAcesso(inv) {
    const ok = await dialogo.confirmar({ titulo: "Apagar o acesso ao portal?", mensagem: "O login do investidor é apagado. Para ele entrar de novo, crie outro acesso.", confirmar: "Apagar", destrutivo: true });
    if (!ok) return;
    mudarAcesso(inv.id, { ocupado: true, erro: "" });
    try { await api.investidores.acesso.apagar(cliente.id, inv.id); mudarAcesso(inv.id, { ocupado: false, carregado: true, dados: null, aviso: "Acesso apagado." }); }
    catch (e) { mudarAcesso(inv.id, { ocupado: false, erro: (e && e.message) || "Não consegui apagar o acesso." }); }
  }
  async function anexar(inv, arquivo, tipo) {
    if (!arquivo) return;
    setEnviando(inv.id);
    try {
      const a = await subir(arquivo);
      gravar(clienteComInvestidor(cliente, { ...inv, documentos: (inv.documentos || []).concat([{ ...a, tipo, enviadoPor: quem || "" }]) }));
    } catch (e) {
      dialogo.alertar({ titulo: "O papel não subiu", mensagem: (e && e.message) || "Tente de novo.", tipo: "aviso" });
    } finally { setEnviando(""); }
  }
  async function tirarPapel(inv, a) {
    const ok = await dialogo.confirmar({ titulo: "Tirar o papel?", mensagem: a.nome || "", confirmar: "Tirar", destrutivo: true });
    if (ok) gravar(clienteComInvestidor(cliente, { ...inv, documentos: (inv.documentos || []).filter((x) => x !== a && x.url !== a.url) }));
  }
  function confirmarQuitacao() {
    const q = quitando;
    const inv = lista.find((x) => x.id === q.id);
    if (!mtIso(q.data)) { setQuitando({ ...q, erro: "Informe o dia do pagamento." }); return; }
    if (!(mtValor(q.valor) > 0)) { setQuitando({ ...q, erro: "Informe o valor pago." }); return; }
    // com o financeiro ligado: a devolução do valor e os juros entram no
    // extrato do escritório na mesma gravação da quitação
    if (typeof aoRegistrarResgate === "function") {
      const res = aoRegistrarResgate(inv, { data: q.data, valor: mtCent(mtValor(q.valor)), contaBancariaId: q.contaBancariaId || "" });
      if (res && res.erro) { setQuitando({ ...q, erro: res.erro }); return; }
      setQuitando(null);
      return;
    }
    gravar(clienteComInvestidor(cliente, { ...inv, quitadoEm: q.data, valorQuitado: mtCent(mtValor(q.valor)) }));
    setQuitando(null);
  }
  async function desfazerQuitacao(inv) {
    const ok = await dialogo.confirmar({ titulo: "Desfazer a quitação?", mensagem: `${inv.nome} volta a ficar em andamento.${inv.resgateLancadoEm ? " A devolução e os juros saem do extrato do escritório." : ""}`, confirmar: "Desfazer" });
    if (!ok) return;
    if (typeof aoDesfazerResgate === "function") {
      const res = aoDesfazerResgate(inv);
      if (res && res.erro) dialogo.alertar({ titulo: "Não deu para desfazer", mensagem: res.erro, tipo: "aviso" });
      return;
    }
    gravar(clienteComInvestidor(cliente, { ...inv, quitadoEm: "", valorQuitado: "" }));
  }
  // acesso ao portal
  const mudarAcesso = (id, patch) => setAcesso((a) => ({ ...a, [id]: { ...(a[id] || {}), ...patch } }));
  async function carregarAcesso(inv) {
    mudarAcesso(inv.id, { aberto: true, ocupado: true, erro: "", email: (acesso[inv.id] && acesso[inv.id].email) || inv.email || "", emTeste: true, senha: "" });
    try {
      const d = await api.investidores.acesso.get(cliente.id, inv.id);
      mudarAcesso(inv.id, { carregado: true, dados: d || null, ocupado: false });
    } catch (e) { mudarAcesso(inv.id, { ocupado: false, erro: (e && e.message) || "Não consegui ver o acesso." }); }
  }
  async function criarAcesso(inv) {
    const a = acesso[inv.id] || {};
    const email = String(a.email || "").trim();
    if (!email.includes("@")) { mudarAcesso(inv.id, { erro: "Informe o e-mail do investidor." }); return; }
    if (String(a.senha || "").length < 8) { mudarAcesso(inv.id, { erro: "A senha provisória precisa de pelo menos 8 caracteres." }); return; }
    mudarAcesso(inv.id, { ocupado: true, erro: "" });
    try {
      const r = await api.investidores.acesso.criar(cliente.id, inv.id, email, a.senha, a.emTeste !== false);
      mudarAcesso(inv.id, { ocupado: false, dados: { ...r, em_teste: a.emTeste !== false }, senha: "", aviso: "Acesso criado com a senha provisória que você digitou." });
    } catch (e) { mudarAcesso(inv.id, { ocupado: false, erro: (e && e.message) || "Não consegui criar o acesso." }); }
  }
  async function trocarSenhaProvisoria(inv) {
    const a = acesso[inv.id] || {};
    if (String(a.senhaNova || "").length < 8) { mudarAcesso(inv.id, { erro: "A senha provisória precisa de pelo menos 8 caracteres." }); return; }
    mudarAcesso(inv.id, { ocupado: true, erro: "" });
    try {
      await api.investidores.acesso.resetar(cliente.id, inv.id, a.senhaNova);
      mudarAcesso(inv.id, { ocupado: false, senhaNova: "", trocando: false, aviso: "Senha provisória trocada." });
    } catch (e) { mudarAcesso(inv.id, { ocupado: false, erro: (e && e.message) || "Não consegui trocar a senha." }); }
  }
  async function mudarTeste(inv, emTeste) {
    const ok = await dialogo.confirmar(emTeste
      ? { titulo: "Voltar o acesso para teste?", mensagem: "Você entra com a senha provisória sem precisar trocar. O investidor não deve usar o acesso enquanto estiver em teste.", confirmar: "Voltar para teste" }
      : { titulo: "Liberar para o investidor?", mensagem: "No primeiro acesso, o investidor entra com a senha provisória e é obrigado a escolher uma senha nova, que só ele sabe. Depois disso você não entra mais com a senha provisória.", confirmar: "Liberar" });
    if (!ok) return;
    mudarAcesso(inv.id, { ocupado: true, erro: "" });
    try {
      await api.investidores.acesso.emTeste(cliente.id, inv.id, emTeste);
      const d = (acesso[inv.id] || {}).dados || {};
      mudarAcesso(inv.id, { ocupado: false, dados: { ...d, em_teste: emTeste }, aviso: emTeste ? "Acesso em teste." : "Acesso liberado: envie o link ao investidor." });
    } catch (e) { mudarAcesso(inv.id, { ocupado: false, erro: (e && e.message) || "Não consegui mudar o status." }); }
  }
  async function copiarLink(inv) {
    const d = (acesso[inv.id] || {}).dados || {};
    const base = typeof window !== "undefined" && window.location ? window.location.origin : "https://vicke.com.br";
    const txt = `Portal do investidor — ${(cliente && cliente.nome) || "empreendimento"}\n${base}\nLogin: ${d.email || ""}\nNo primeiro acesso, entre com a senha provisória que te passei: o portal pede para você escolher uma senha nova.`;
    try { await navigator.clipboard.writeText(txt); mudarAcesso(inv.id, { aviso: "Mensagem com o link copiada. A senha provisória vai à parte." }); }
    catch (e) { dialogo.alertar({ titulo: "Copie a mensagem", mensagem: txt }); }
  }
  async function ligarAcesso(inv, ativo) {
    mudarAcesso(inv.id, { ocupado: true, erro: "" });
    try {
      await api.investidores.acesso.ativar(cliente.id, inv.id, ativo);
      const d = (acesso[inv.id] || {}).dados || {};
      mudarAcesso(inv.id, { ocupado: false, dados: { ...d, ativo } });
    } catch (e) { mudarAcesso(inv.id, { ocupado: false, erro: (e && e.message) || "Não consegui mudar o acesso." }); }
  }
  // relatórios e prestações publicados
  const relatorios = (Array.isArray(cliente && cliente.relatoriosInvestidores) ? cliente.relatoriosInvestidores : []).filter((r) => r && daObra(r))
    .sort((a, b) => String(b.mes).localeCompare(String(a.mes)));
  const prestacoes = (Array.isArray(cliente && cliente.prestacoesInvestidores) ? cliente.prestacoesInvestidores : []).filter((p) => p && daObra(p))
    .sort((a, b) => String(b.publicadoEm).localeCompare(String(a.publicadoEm)));
  async function adicionarFotos(arquivos) {
    const fs = Array.from(arquivos || []);
    if (!fs.length) return;
    setRelForm((r) => ({ ...r, enviando: true, erro: "" }));
    try {
      const novas = [];
      for (const f of fs) novas.push(await subir(f));
      setRelForm((r) => ({ ...r, fotos: (r.fotos || []).concat(novas), enviando: false }));
    } catch (e) { setRelForm((r) => ({ ...r, enviando: false, erro: (e && e.message) || "A foto não subiu." })); }
  }
  function publicarRelatorio() {
    const r = relForm;
    if (!/^\d{4}-\d{2}$/.test(String(r.mes || ""))) { setRelForm({ ...r, erro: "Escolha o mês do relatório." }); return; }
    if (!String(r.texto || "").trim()) { setRelForm({ ...r, erro: "Escreva o andamento da obra e a aplicação dos recursos." }); return; }
    const todosRel = Array.isArray(cliente.relatoriosInvestidores) ? cliente.relatoriosInvestidores : [];
    const novo = { id: r.id || novoId(), obraId: (obra && obra.id) || "", mes: r.mes, titulo: String(r.titulo || "").trim(), texto: String(r.texto).trim(),
      fotos: r.fotos || [], publicado: true, publicadoEm: r.publicadoEm || new Date().toISOString(), por: quem || "" };
    gravar({ ...cliente, relatoriosInvestidores: r.id ? todosRel.map((x) => (x && x.id === r.id ? novo : x)) : todosRel.concat([novo]) });
    setRelForm(null);
  }
  async function tirarRelatorio(r) {
    const ok = await dialogo.confirmar({ titulo: "Tirar o relatório do portal?", mensagem: `Relatório de ${mtMesBR(r.mes)}.`, confirmar: "Tirar", destrutivo: true });
    if (ok) gravar({ ...cliente, relatoriosInvestidores: (cliente.relatoriosInvestidores || []).filter((x) => x && x.id !== r.id) });
  }
  async function publicarPrestacao(arquivo) {
    const p = prestForm;
    if (!String(p.periodo || "").trim()) { setPrestForm({ ...p, erro: "Informe o período (ex.: o mês ou o intervalo)." }); return; }
    if (!arquivo) return;
    setPrestForm({ ...p, enviando: true, erro: "" });
    try {
      const a = await subir(arquivo);
      const lista0 = Array.isArray(cliente.prestacoesInvestidores) ? cliente.prestacoesInvestidores : [];
      gravar({ ...cliente, prestacoesInvestidores: lista0.concat([{ id: novoId(), obraId: (obra && obra.id) || "", periodo: String(p.periodo).trim(),
        arquivo: a, publicadoEm: new Date().toISOString(), por: quem || "" }]) });
      setPrestForm(null);
    } catch (e) { setPrestForm({ ...p, enviando: false, erro: (e && e.message) || "O arquivo não subiu." }); }
  }
  // projetos e documentos para o investidor analisar (PDF)
  const documentosInv = (Array.isArray(cliente && cliente.documentosInvestidores) ? cliente.documentosInvestidores : []).filter((p) => p && daObra(p))
    .sort((a, b) => String(a.categoria || "").localeCompare(String(b.categoria || "")) || String(b.publicadoEm || "").localeCompare(String(a.publicadoEm || "")));
  async function publicarDocumentos(arquivos) {
    const f = docForm;
    const fs = Array.from(arquivos || []);
    if (!fs.length) return;
    const naoPdf = fs.filter((a) => !/pdf$/i.test(a.type || "") && !/\.pdf$/i.test(a.name || ""));
    if (naoPdf.length) { setDocForm({ ...f, erro: "Só PDF: " + naoPdf.map((a) => a.name).join(", ") }); return; }
    const grandes = fs.filter((a) => a.size > 10 * 1024 * 1024);
    if (grandes.length) { setDocForm({ ...f, erro: "Cada PDF pode ter até 10 MB: " + grandes.map((a) => a.name).join(", ") + ". Reduza o arquivo e tente de novo." }); return; }
    setDocForm({ ...f, enviando: true, erro: "" });
    try {
      const novos = [];
      for (const arq of fs) {
        const a = await subir(arq);
        const nomeSemExt = String(arq.name || "Documento").replace(/\.pdf$/i, "");
        const titulo = String(f.titulo || "").trim() ? (fs.length > 1 ? `${String(f.titulo).trim()} — ${nomeSemExt}` : String(f.titulo).trim()) : nomeSemExt;
        novos.push({ id: novoId(), obraId: f.escopo === "modulo" ? ((obra && obra.id) || "") : "", categoria: f.categoria || "Projeto", titulo,
          arquivo: a, publicadoEm: new Date().toISOString(), por: quem || "" });
      }
      const lista0 = Array.isArray(cliente.documentosInvestidores) ? cliente.documentosInvestidores : [];
      gravar({ ...cliente, documentosInvestidores: lista0.concat(novos) });
      setDocForm(null);
    } catch (e) { setDocForm({ ...f, enviando: false, erro: (e && e.message) || "O arquivo não subiu." }); }
  }
  async function tirarDocumento(p) {
    const ok = await dialogo.confirmar({ titulo: "Tirar do portal?", mensagem: p.titulo || "", confirmar: "Tirar", destrutivo: true });
    if (ok) gravar({ ...cliente, documentosInvestidores: (cliente.documentosInvestidores || []).filter((x) => x && x.id !== p.id) });
  }
  async function tirarPrestacao(p) {
    const ok = await dialogo.confirmar({ titulo: "Tirar a prestação do portal?", mensagem: p.periodo || "", confirmar: "Tirar", destrutivo: true });
    if (ok) gravar({ ...cliente, prestacoesInvestidores: (cliente.prestacoesInvestidores || []).filter((x) => x && x.id !== p.id) });
  }
  async function baixar(qual, inv) {
    try { await baixarDocumentoDoMutuo(qual, inv, cfg); }
    catch (e) { dialogo.alertar({ titulo: "O PDF não saiu", mensagem: (e && e.message) || "Tente de novo.", tipo: "aviso" }); }
  }

  const tile = (t, v, s) => (
    <div style={{ ...card, padding: "12px 14px" }}>
      <div style={{ fontSize: 12, color: "#4b5563" }}>{t}</div>
      <div style={{ fontSize: 17, fontWeight: 700, color: "#111827", marginTop: 2 }}>{v}</div>
      {s && <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 2 }}>{s}</div>}
    </div>
  );
  const corSit = { aguardando: "#6b7280", ativo: MT_AZUL, vencido: "#b91c1c", quitado: "#047857" };
  const caixa = { display: "grid", gap: 10, background: "#f8fafc", borderRadius: 10, padding: 12 };
  const pendCfg = mutuoPendencias({ nome: "x", nacionalidade: "x", estadoCivil: "x", profissao: "x", cpf: "x", rg: "x", endereco: "x", valor: 1, contaDevolucao: { conta: "x" } }, cfg);

  return (
    <div data-vk-investidores="1" style={{ display: "grid", gap: 14 }}>
      {/* o portal do investidor, exatamente como ele vê, sem a senha dele */}
      {vendoDocs && (
        <div data-vk-inv-docs="1" style={{ position: "fixed", inset: 0, zIndex: 950, background: "rgba(17,24,39,0.45)", display: "flex", justifyContent: "center", alignItems: isMobile ? "stretch" : "flex-start", padding: isMobile ? 0 : "24px 16px" }}>
          <div style={{ background: "#fff", width: "100%", maxWidth: 900, fontFamily: "'Inter', system-ui, -apple-system, sans-serif", borderRadius: isMobile ? 0 : 14, boxShadow: "0 20px 50px rgba(0,0,0,0.2)", display: "flex", flexDirection: "column", overflow: "hidden", ...(isMobile ? { height: "100%" } : { maxHeight: "calc(100vh - 48px)" }) }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center", padding: isMobile ? "12px 16px" : "14px 20px", borderBottom: "1px solid #e5e7eb" }}>
              <div style={{ flex: "1 1 auto", minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>Contrato e nota promissória</div>
                <div style={{ fontSize: 11.5, color: "#6b7280", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{vendoDocs.nome}</div>
              </div>
              <button type="button" data-vk-inv-docs-fechar="1" style={btn} onClick={() => setVendoDocs(null)}>Fechar</button>
            </div>
            <div style={{ padding: isMobile ? 12 : "16px 20px", overflowY: "auto", minHeight: 0 }}>
              <DocumentosDoMutuo inv={vendoDocs} cfg={cfg} isMobile={isMobile} altura={isMobile ? "calc(100vh - 170px)" : "calc(100vh - 230px)"} />
            </div>
          </div>
        </div>
      )}
      {vendoPortal && (
        <div data-vk-inv-portal-visualizacao="1" style={{ position: "fixed", inset: 0, zIndex: 950, background: "#fafafb", overflowY: "auto" }}>
          <PortalInvestidor usuario={{}} isMobile={isMobile} visualizacao onLogout={() => setVendoPortal(null)}
            carregar={() => api.investidores.portal(cliente.id, vendoPortal.id)} />
        </div>
      )}
      {aoVoltar && <button onClick={aoVoltar} style={{ background: "none", border: "none", padding: 0, color: "#4b5563", cursor: "pointer", fontFamily: "inherit", fontSize: 12, justifySelf: "start" }}>← Voltar</button>}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, flexWrap: "wrap" }}>
        <div style={{ minWidth: 0, flex: "1 1 240px" }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>Investidores</div>
          <div style={{ fontSize: 12.5, color: "#4b5563", marginTop: 2 }}>{(obra && obra.nome) || (cliente && cliente.nome)} — contratos de mútuo, relatórios mensais e o portal do investidor</div>
        </div>
        {podeEditar && !form && <button data-vk-novo-investidor="1" style={S.btn} onClick={() => { setErro(""); setForm(novoInvestidor(obra && obra.id, novoId)); }}>+ Investidor</button>}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "repeat(4, 1fr)", gap: 12 }}>
        {tile("Investidores", String(tot.investidores), lista.length === 1 ? "1 contrato" : `${lista.length} contratos`)}
        {tile("Captado", mtBRL(tot.captado), "já creditado")}
        {tile("A devolver", mtBRL(tot.aPagar), "principal + 15%")}
        {tile("Próximo vencimento", tot.proximoVencimento ? mtDataBR(tot.proximoVencimento) : "—", "")}
      </div>

      {/* dados fixos do contrato */}
      <div style={card} data-vk-mutuo-config="1">
        <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ minWidth: 0, flex: "1 1 220px" }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#111827" }}>Dados do contrato</div>
            <div style={{ fontSize: 12, color: pendCfg.length ? "#b45309" : "#047857", marginTop: 2 }}>
              {pendCfg.length ? `Falta preencher: ${pendCfg.join(", ")}. Sem isso o contrato sai com linha em branco.` : "Incorporadora, matrícula, registro e conta do patrimônio de afetação preenchidos."}
            </div>
            <div data-vk-mutuo-assina="1" style={{ fontSize: 12, color: "#4b5563", marginTop: 2 }}>Assina pela incorporadora: <MtTexto t={mtQuemAssina(cfg)} /></div>
            <div data-vk-mutuo-foro="1" style={{ fontSize: 12, color: "#4b5563", marginTop: 2 }}>Foro: {mtForo(cfg)} · assinatura em {mtLocalAssinatura(cfg)} · {mtComTestemunhas(cfg) ? "com 2 testemunhas" : "sem testemunhas (assinatura eletrônica)"}</div>
          </div>
          {podeEditar && !cfgForm && <button data-vk-mutuo-config-editar="1" style={btn} onClick={() => setCfgForm({ ...cfg })}>Editar</button>}
        </div>
        {cfgForm && (
          <div style={{ ...caixa, marginTop: 10 }}>
            <div style={grid("1fr 2fr")}>
              <label style={{ display: "grid", gap: 4, minWidth: 0 }}><span style={rot}>Quem assina pela incorporadora</span>
                <select data-vk-mutuo-assina-por="1" style={inp} value={mtAssinaPor(cfgForm)} onChange={(e) => setCfgForm({ ...cfgForm, assinaPor: e.target.value })}>
                  <option value="administrador">Representante legal (sócio administrador)</option>
                  <option value="procurador">Procurador</option>
                </select></label>
              {campo("Endereço da sede", cfgForm.sedeEndereco, (v) => setCfgForm({ ...cfgForm, sedeEndereco: v }), { placeholder: "Digite o endereço completo" })}
            </div>
            <div style={grid("2fr 1fr 1fr")}>
              {campo("Representante legal (sócio administrador)", cfgForm.administradorNome, (v) => setCfgForm({ ...cfgForm, administradorNome: v }), { placeholder: "Digite o nome completo" })}
              {campo("RG do representante legal", cfgForm.administradorRg, (v) => setCfgForm({ ...cfgForm, administradorRg: v }), { placeholder: "Digite o RG" })}
              {campo("CPF do representante legal", cfgForm.administradorCpf, (v) => setCfgForm({ ...cfgForm, administradorCpf: v }), { placeholder: "Digite o CPF" })}
            </div>
            {mtTemProcurador(cfgForm) && (
              <div style={grid("2fr 1fr 1fr")}>
                {campo("Procurador", cfgForm.procuradorNome, (v) => setCfgForm({ ...cfgForm, procuradorNome: v }), { placeholder: "Digite o nome completo" })}
                {campo("RG do procurador", cfgForm.procuradorRg, (v) => setCfgForm({ ...cfgForm, procuradorRg: v }), { placeholder: "Digite o RG" })}
                {campo("CPF do procurador", cfgForm.procuradorCpf, (v) => setCfgForm({ ...cfgForm, procuradorCpf: v }), { placeholder: "Digite o CPF" })}
              </div>
            )}
            <div style={grid("1fr 1fr 1fr 1fr")}>
              {campo("Matrícula", cfgForm.matricula, (v) => setCfgForm({ ...cfgForm, matricula: v }), { placeholder: "Digite o número" })}
              {campo("Registro da incorporação (R.)", cfgForm.registroIncorporacao, (v) => setCfgForm({ ...cfgForm, registroIncorporacao: v }), { placeholder: "Digite o número" })}
              {campo("Averbação da afetação (AV.)", cfgForm.averbacaoAfetacao, (v) => setCfgForm({ ...cfgForm, averbacaoAfetacao: v }), { placeholder: "Digite o número" })}
              {campo("CNPJ do patrimônio de afetação", cfgForm.cnpjAfetacao, (v) => setCfgForm({ ...cfgForm, cnpjAfetacao: v }), { placeholder: "Digite o CNPJ" })}
            </div>
            <div style={grid("1fr 1fr 1fr 1.5fr")}>
              {campo("Contato da incorporadora", cfgForm.contatoMutuaria, (v) => setCfgForm({ ...cfgForm, contatoMutuaria: v }), { placeholder: "Digite o e-mail ou telefone" })}
            </div>
            <div data-vk-mutuo-conta-escritorio="1" style={{ fontSize: 12, color: "#374151", lineHeight: 1.5, background: "#f8fafc", border: "1px solid #e5e7eb", borderRadius: 8, padding: "8px 10px" }}>
              <b style={{ fontWeight: 600 }}>Conta para o depósito do investidor:</b> a do escritório (Configuração do escritório) — {cfg.contaDeposito.banco || "banco não informado"}, agência {cfg.contaDeposito.agencia || "—"}, conta {cfg.contaDeposito.conta || "—"}{cfg.contaDeposito.pixChave ? `, PIX ${cfg.contaDeposito.pixTipo ? cfg.contaDeposito.pixTipo + " " : ""}${cfg.contaDeposito.pixChave}` : ", sem chave PIX"}. Ela sai no contrato e, depois que ele aprova, no portal para o depósito.</div>
            <div style={grid("1fr 1fr 1fr")}>
              {campo("Foro (comarca)", cfgForm.foro, (v) => setCfgForm({ ...cfgForm, foro: v }), { placeholder: `Em branco: ${mtCfg(cfgForm).cidade}` })}
              {campo("Local da assinatura", cfgForm.localAssinatura, (v) => setCfgForm({ ...cfgForm, localAssinatura: v }), { placeholder: `Em branco: ${mtCfg(cfgForm).cidade}` })}
              <label style={{ display: "grid", gap: 4, minWidth: 0 }}><span style={rot}>Testemunhas</span>
                <select data-vk-mutuo-testemunhas="1" style={inp} value={mtComTestemunhas(cfgForm) ? "com" : "sem"} onChange={(e) => setCfgForm({ ...cfgForm, testemunhas: e.target.value })}>
                  <option value="com">Com 2 testemunhas</option>
                  <option value="sem">Sem testemunhas (assinatura eletrônica)</option>
                </select></label>
            </div>
            {mtComTestemunhas(cfgForm) && (() => {
              const t1 = { nome: "", cpf: "", ...(cfgForm.testemunha1 || {}) }, t2 = { nome: "", cpf: "", ...(cfgForm.testemunha2 || {}) };
              return (
                <div style={grid("2fr 1fr 2fr 1fr")}>
                  {campo("Testemunha 1", t1.nome, (v) => setCfgForm({ ...cfgForm, testemunha1: { ...t1, nome: v } }), { placeholder: "Em branco: preenche à mão" })}
                  {campo("CPF da testemunha 1", t1.cpf, (v) => setCfgForm({ ...cfgForm, testemunha1: { ...t1, cpf: v } }), { placeholder: "Digite o CPF" })}
                  {campo("Testemunha 2", t2.nome, (v) => setCfgForm({ ...cfgForm, testemunha2: { ...t2, nome: v } }), { placeholder: "Em branco: preenche à mão" })}
                  {campo("CPF da testemunha 2", t2.cpf, (v) => setCfgForm({ ...cfgForm, testemunha2: { ...t2, cpf: v } }), { placeholder: "Digite o CPF" })}
                </div>
              );
            })()}
            {!mtComTestemunhas(cfgForm) && <div style={{ fontSize: 11.5, color: "#4b5563", lineHeight: 1.5 }}>Sem testemunhas, o contrato só vale como título executivo se for assinado eletronicamente por um provedor de assinatura (CPC, art. 784, § 4º). Assinado no papel, use as testemunhas.</div>}
            <label style={{ display: "grid", gap: 4 }}><span style={rot}>Descrição do empreendimento (no contrato)</span>
              <textarea rows={2} style={{ ...inp, resize: "vertical", fontFamily: "inherit" }} value={cfgForm.descricaoEmpreendimento} placeholder="Digite a descrição do empreendimento"
                onChange={(e) => setCfgForm({ ...cfgForm, descricaoEmpreendimento: e.target.value })} /></label>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button data-vk-mutuo-config-salvar="1" style={btnP} onClick={() => { const { contaDeposito, ...semConta } = cfgForm; gravar({ ...cliente, mutuoConfig: { ...semConta, assinaPor: mtAssinaPor(cfgForm) } }); setCfgForm(null); }}>Salvar</button>
              <button style={{ ...btn, padding: "7px 14px" }} onClick={() => setCfgForm(null)}>Cancelar</button>
            </div>
          </div>
        )}
      </div>

      {/* formulário do investidor */}
      {form && (
        <div style={{ ...card, display: "grid", gap: 10 }} data-vk-form-investidor="1">
          <div style={{ fontSize: 13, fontWeight: 700, color: "#111827" }}>{todos.some((x) => x.id === form.id) ? "Editar investidor" : "Novo investidor"}</div>
          <div style={grid("2fr 1fr 1fr")}>
            {campo("Nome completo", form.nome, (v) => setForm({ ...form, nome: v }), { placeholder: "Digite o nome completo", attrs: { "data-vk-inv-nome": "1" } })}
            {campo("Nacionalidade", form.nacionalidade, (v) => setForm({ ...form, nacionalidade: v }), { placeholder: "Digite a nacionalidade" })}
            {campo("Estado civil", form.estadoCivil, (v) => setForm({ ...form, estadoCivil: v }), { placeholder: "Digite o estado civil" })}
          </div>
          <div style={grid("1fr 1fr 1fr")}>
            {campo("Profissão", form.profissao, (v) => setForm({ ...form, profissao: v }), { placeholder: "Digite a profissão" })}
            {campo("RG", form.rg, (v) => setForm({ ...form, rg: v }), { placeholder: "Digite o RG" })}
            {campo("CPF", form.cpf, (v) => setForm({ ...form, cpf: v }), { placeholder: "Digite o CPF" })}
          </div>
          <div style={grid("2fr 1fr 1fr")}>
            {campo("Endereço completo", form.endereco, (v) => setForm({ ...form, endereco: v }), { placeholder: "Digite o endereço completo" })}
            {campo("E-mail", form.email, (v) => setForm({ ...form, email: v }), { placeholder: "Digite o e-mail", type: "email" })}
            {campo("Telefone", form.telefone, (v) => setForm({ ...form, telefone: v }), { placeholder: "Digite o telefone" })}
          </div>
          <div style={grid("1fr 1fr 1fr 1fr 1fr")}>
            <label style={{ display: "grid", gap: 4 }}><span style={rot}>Valor do mútuo</span>{campoDinheiro(form.valor === "" ? "" : (typeof form.valor === "number" ? form.valor.toFixed(2).replace(".", ",") : form.valor), (v) => setForm({ ...form, valor: v }), "Em branco: o investidor informa")}</label>
            {campo("Data do contrato", form.dataContrato, (v) => setForm({ ...form, dataContrato: v }), { type: "date" })}
            {campo("Dia do crédito na conta", form.dataCredito, (v) => setForm({ ...form, dataCredito: v }), { type: "date" })}
            <label style={{ display: "grid", gap: 4 }}><span style={rot}>Prorrogação</span>
              <select style={inp} value={String(form.prorrogacaoMeses || 0)} onChange={(e) => setForm({ ...form, prorrogacaoMeses: Number(e.target.value) })}>
                <option value="0">Sem prorrogação (6 meses)</option>
                <option value="1">+1 mês (7 meses)</option>
                <option value="2">+2 meses (8 meses)</option>
              </select></label>
            {(() => {
              // o resgate: 6 meses (+ prorrogação) do crédito; sem o crédito, da data do contrato
              const v = mutuoVencimento({ ...form, criadoEm: "" }).final;
              return (
                <div style={{ display: "grid", gap: 4 }} data-vk-inv-resgate="1"><span style={rot}>Resgate</span>
                  <div style={{ ...inp, background: "#f3f4f6", color: "#111827", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    <b style={{ fontWeight: 600 }}>{v ? mtDataBR(v) : "—"}</b>
                    <span style={{ fontSize: 11.5, color: "#6b7280" }}>{` · ${MUTUO_PRAZO_MESES + (Number(form.prorrogacaoMeses) || 0)} meses ${mtIso(form.dataCredito) ? "do crédito" : "do contrato"}`}</span></div>
                </div>
              );
            })()}
          </div>
          <div style={grid("1fr 1fr 1fr")}>
            {campo("Banco para a devolução", form.contaDevolucao.banco, (v) => setForm({ ...form, contaDevolucao: { ...form.contaDevolucao, banco: v } }), { placeholder: "Digite o banco" })}
            {campo("Agência", form.contaDevolucao.agencia, (v) => setForm({ ...form, contaDevolucao: { ...form.contaDevolucao, agencia: v } }), { placeholder: "Digite a agência" })}
            {campo("Conta", form.contaDevolucao.conta, (v) => setForm({ ...form, contaDevolucao: { ...form.contaDevolucao, conta: v } }), { placeholder: "Digite a conta" })}
          </div>
          <details>
            <summary style={{ cursor: "pointer", fontSize: 12.5, color: "#374151", fontWeight: 600 }}>Garantias opcionais (fiador, recebíveis de uma unidade, aval da nota)</summary>
            <div style={{ display: "grid", gap: 10, marginTop: 10 }}>
              <div style={grid("1.2fr 2fr 1fr")}>
                {campo("Fiador (interveniente garantidor)", form.garantidor.nome, (v) => setForm({ ...form, garantidor: { ...form.garantidor, nome: v } }), { placeholder: "Digite o nome completo" })}
                {campo("Qualificação do fiador", form.garantidor.qualificacao, (v) => setForm({ ...form, garantidor: { ...form.garantidor, qualificacao: v } }), { placeholder: "Digite nacionalidade, estado civil, profissão e endereço" })}
                {campo("CPF do fiador", form.garantidor.cpf, (v) => setForm({ ...form, garantidor: { ...form.garantidor, cpf: v } }), { placeholder: "Digite o CPF" })}
              </div>
              {campo("Unidade com recebíveis em garantia", form.unidadeGarantia, (v) => setForm({ ...form, unidadeGarantia: v }), { placeholder: "Digite a unidade" })}
              <div style={grid("1.2fr 1fr 2fr")}>
                {campo("Avalista da nota", form.avalista.nome, (v) => setForm({ ...form, avalista: { ...form.avalista, nome: v } }), { placeholder: "Digite o nome completo" })}
                {campo("CPF do avalista", form.avalista.cpf, (v) => setForm({ ...form, avalista: { ...form.avalista, cpf: v } }), { placeholder: "Digite o CPF" })}
                {campo("Endereço do avalista", form.avalista.endereco, (v) => setForm({ ...form, avalista: { ...form.avalista, endereco: v } }), { placeholder: "Digite o endereço completo" })}
              </div>
              <div style={grid("1.2fr 1fr 2fr")}>
                {campo("Cônjuge do avalista", form.avalista.conjugeNome, (v) => setForm({ ...form, avalista: { ...form.avalista, conjugeNome: v } }), { placeholder: "Digite o nome completo" })}
                {campo("CPF do cônjuge", form.avalista.conjugeCpf, (v) => setForm({ ...form, avalista: { ...form.avalista, conjugeCpf: v } }), { placeholder: "Digite o CPF" })}
                <span />
              </div>
            </div>
          </details>
          {erro && <div style={{ fontSize: 12, color: "#b91c1c" }}>{erro}</div>}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button data-vk-inv-salvar="1" style={btnP} onClick={salvarInvestidor}>Salvar</button>
            <button style={{ ...btn, padding: "7px 14px" }} onClick={() => { setForm(null); setErro(""); }}>Cancelar</button>
          </div>
        </div>
      )}

      {!lista.length && !form && (
        <div style={{ ...card, textAlign: "center", color: "#6b7280", fontSize: 13 }}>Nenhum investidor ainda. Cadastre o primeiro em “+ Investidor”.</div>
      )}

      {lista.map((inv) => {
        const r = mutuoResumo(inv, hoje);
        const pend = mutuoPendencias(inv, cfg);
        const ac = acesso[inv.id] || {};
        const q = quitando && quitando.id === inv.id ? quitando : null;
        return (
          <div key={inv.id} data-vk-investidor={inv.id} style={{ ...card, display: "grid", gap: 10 }}>
            <div style={{ display: "flex", gap: 10, justifyContent: "space-between", flexWrap: "wrap", alignItems: "flex-start" }}>
              <div style={{ minWidth: 0, flex: "1 1 240px" }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>{inv.nome}
                  <span style={{ marginLeft: 8, fontSize: 11, fontWeight: 600, color: corSit[r.situacao], background: "#f3f4f6", borderRadius: 999, padding: "2px 8px" }}>{MUTUO_SITUACAO[r.situacao]}</span>
                </div>
                <div style={{ fontSize: 12.5, color: "#374151", marginTop: 3 }}>
                  {r.valor > 0 ? `${mtBRL(r.valor)} · devolve ${mtBRL(r.total)}${inv.valorPeloInvestidorEm ? " (valor informado pelo investidor)" : ""}` : "Valor a definir: o investidor informa no portal"}
                  {r.vencimento ? ` · vence ${mtDataBR(r.vencimento)}${r.prorrogado ? " (prorrogado)" : ""}` : " · aguardando o crédito"}
                  {r.situacao === "quitado" ? ` · quitado em ${mtDataBR(inv.quitadoEm)} (${mtBRL(r.valorQuitado)})` : ""}
                </div>
                {pend.length > 0 && <div style={{ fontSize: 11.5, color: "#b45309", marginTop: 3 }}>Para o contrato sair completo falta: {pend.join(", ")}.
                  {mtDadosQueFaltam(inv).length > 0 && <span style={{ color: "#4b5563" }}> Qualificação, RG, endereço, contato e conta para a devolução o investidor completa no portal, ao entrar.</span>}</div>}
                {mtDadosNovos(inv) && <div data-vk-inv-dados-novos="1" style={{ fontSize: 12, fontWeight: 700, color: MT_AZUL, background: "#eff6ff", border: `1px solid ${MT_AZUL}`, borderRadius: 8, padding: "6px 10px", marginTop: 6, display: "inline-block" }}>
                  Dados novos do investidor em {mtDataBR(inv.dadosDoInvestidorEm)}: gere o contrato e a nota promissória</div>}
                {inv.dadosDoInvestidorEm && !mtDadosNovos(inv) && <div data-vk-inv-dados-portal="1" style={{ fontSize: 11.5, color: "#047857", marginTop: 3 }}>
                  Dados completados pelo investidor no portal em {mtDataBR(inv.dadosDoInvestidorEm)}: o contrato e a nota já saem com eles.</div>}
                {/* o que o investidor fez no portal: aprovou (ou não) e informou o depósito */}
                {inv.aprovacao && inv.aprovacao.status === "aprovado" && <div data-vk-inv-aprovado="1" style={{ fontSize: 12, fontWeight: 600, color: "#047857", marginTop: 4 }}>
                  Contrato e nota aprovados pelo investidor em {mtDataBR(inv.aprovacao.em)}{(inv.documentos || []).some((a) => a && a.tipo === "contrato") ? "." : ": assine e anexe as vias assinadas."}
                  {podeEditar && <button type="button" data-vk-inv-desfazer-aprovacao="1" style={{ ...btn, padding: "2px 8px", fontSize: 11, marginLeft: 6, fontWeight: 500 }} onClick={() => desfazerAprovacao(inv)}>Desfazer</button>}</div>}
                {inv.aprovacao && inv.aprovacao.status === "recusado" && <div data-vk-inv-recusado="1" style={{ fontSize: 12, color: "#92400e", background: "#fffbeb", border: "1px solid #fde68a", borderRadius: 8, padding: "6px 10px", marginTop: 6, lineHeight: 1.5 }}>
                  <b style={{ fontWeight: 700 }}>Não aprovado pelo investidor</b> em {mtDataBR(inv.aprovacao.em)}: “{inv.aprovacao.mensagem}”
                  {podeEditar && <button type="button" data-vk-inv-desfazer-aprovacao="1" style={{ ...btn, padding: "2px 8px", fontSize: 11, marginLeft: 6, fontWeight: 500 }} onClick={() => desfazerAprovacao(inv)}>Limpar</button>}</div>}
                {inv.deposito && !mtIso(inv.dataCredito) && <div data-vk-inv-deposito="1" style={{ fontSize: 12, fontWeight: 600, color: MT_AZUL, marginTop: 4 }}>
                  Depósito informado pelo investidor: {mtBRL(inv.deposito.valor)} em {mtDataBR(inv.deposito.data)} (comprovante nos papéis). Confira na conta e confirme o crédito.
                  {podeEditar && <button type="button" data-vk-inv-desfazer-deposito="1" style={{ ...btn, padding: "2px 8px", fontSize: 11, marginLeft: 6, fontWeight: 500 }} onClick={() => desfazerDeposito(inv)}>Desfazer</button>}</div>}
                {inv.resgateLancadoEm && <div data-vk-inv-resgate-lancado="1" style={{ fontSize: 11.5, color: "#047857", marginTop: 3 }}>
                  {mtAportes(inv).length
                    ? <>Resgate de {mtDataBR(inv.quitadoEm)} no extrato do escritório: {mtBRL(inv.resgateDevolucao)} em Devolução de mútuo e {mtBRL(inv.resgateJuros)} da reserva de juros (guardados mês a mês).</>
                    : <>Resgate de {mtDataBR(inv.quitadoEm)} no extrato do escritório: {mtBRL(inv.resgateDevolucao)} em Devolução de mútuo e {mtBRL(inv.resgateJuros)} em Juros de mútuo.</>}</div>}
                {mtAportes(inv).length > 0 && (
                  <div data-vk-inv-aportes="1" style={{ fontSize: 12, color: "#111827", marginTop: 6, border: "1px solid #e5e7eb", borderRadius: 8, padding: "6px 10px", background: "#f8fafc" }}>
                    <div style={{ fontWeight: 700, marginBottom: 2 }}>Depósitos realizados: {mtBRL(mtDepositado(inv))} de {mtBRL(mtValor(inv.valor))}
                      {mtCent(mtValor(inv.valor)) - mtDepositado(inv) >= 0.01 ? <span style={{ color: "#b45309", fontWeight: 600 }}> · faltam {mtBRL(mtCent(mtValor(inv.valor)) - mtDepositado(inv))}</span>
                        : <span style={{ color: "#047857", fontWeight: 600 }}> · completo</span>}</div>
                    {mtAportes(inv).map((a, k) => (
                      <div key={a.id || k} style={{ display: "flex", flexWrap: "wrap", gap: "0 10px", color: "#374151" }}>
                        <span style={{ minWidth: 78, whiteSpace: "nowrap" }}>{mtDataBR(a.data)}</span><span style={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{mtBRL(a.valor)}</span>
                        <span style={{ color: "#6b7280" }}>· pelo extrato do escritório</span>
                      </div>
                    ))}
                    <div style={{ color: "#6b7280", marginTop: 2 }}>Cada depósito rende do dia em que entrou; o prazo conta do primeiro ({mtDataBR(mtAportes(inv)[0].data)}).</div>
                  </div>
                )}
                {inv.creditoLancadoEm && !mtAportes(inv).length && <div data-vk-inv-credito-lancado="1" style={{ fontSize: 11.5, color: "#047857", marginTop: 3 }}>
                  Crédito de {mtDataBR(inv.dataCredito)} confirmado: entrou no financeiro do empreendimento (Mútuo de investidor) e do escritório (Mútuo de investidores).
                  {podeEditar && typeof aoDesfazerCredito === "function" && !inv.quitadoEm && <button type="button" data-vk-inv-desfazer-credito="1" style={{ ...btn, padding: "2px 8px", fontSize: 11, marginLeft: 6, fontWeight: 500 }} onClick={() => desfazerCredito(inv)}>Desfazer</button>}</div>}
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <button data-vk-inv-contrato="1" style={{ ...btn, color: MT_AZUL, borderColor: MT_AZUL }} onClick={() => abrirDocs(inv)}>Contrato e nota promissória</button>
                {podeAdministrar && <button data-vk-inv-ver-portal="1" style={{ ...btn, color: MT_AZUL, borderColor: MT_AZUL }} onClick={() => setVendoPortal(inv)}>Ver o portal dele</button>}
                {podeEditar && <button style={btn} onClick={() => { setErro(""); setForm({ ...novoInvestidor(inv.obraId), ...inv, dataContrato: mtIso(inv.dataContrato) || mtHoje(), valor: inv.valor ? Number(inv.valor).toFixed(2).replace(".", ",") : "",
                  contaDevolucao: { ...novoInvestidor().contaDevolucao, ...(inv.contaDevolucao || {}) }, garantidor: { ...novoInvestidor().garantidor, ...(inv.garantidor || {}) },
                  avalista: { ...novoInvestidor().avalista, ...(inv.avalista || {}) } }); }}>Editar</button>}
                {podeEditar && <button style={{ ...btn, color: "#b91c1c" }} onClick={() => excluirInvestidor(inv)}>Excluir</button>}
              </div>
            </div>

            {/* papéis assinados */}
            <div style={{ display: "grid", gap: 6 }}>
              <div style={rot}>Papéis assinados e comprovantes</div>
              {(inv.documentos || []).length === 0 && <div style={{ fontSize: 12, color: "#6b7280" }}>Nenhum papel anexado. O investidor vê no portal o que você anexar aqui.</div>}
              {(inv.documentos || []).map((a, k) => (
                <div key={k} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 12.5 }}>
                  <span style={{ flex: "1 1 200px", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>
                    <b style={{ fontWeight: 600 }}>{{ contrato: "Contrato assinado", nota: "Nota promissória assinada", comprovante: "Comprovante", deposito: "Comprovante do depósito (enviado pelo investidor)" }[a.tipo] || "Papel"}</b>
                    <span style={{ color: "#6b7280" }}> · {a.nome}</span></span>
                  <button style={{ ...btn, padding: "3px 10px" }} onClick={() => abrirPapel(a)}>Abrir</button>
                  {podeEditar && <button style={{ ...btn, padding: "3px 10px" }} onClick={() => tirarPapel(inv, a)}>Tirar</button>}
                </div>
              ))}
              {podeEditar && (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                  {[["contrato", "Anexar contrato assinado"], ["nota", "Anexar nota assinada"], ["comprovante", "Anexar comprovante"]].map(([tipo, txt]) => (
                    <label key={tipo} style={{ ...btn, display: "inline-flex", alignItems: "center", cursor: enviando ? "wait" : "pointer" }}>
                      {enviando === inv.id ? "Enviando…" : txt}
                      <input type="file" accept="application/pdf,image/*" style={{ display: "none" }} disabled={!!enviando}
                        onChange={(e) => { const f = e.target.files && e.target.files[0]; e.target.value = ""; anexar(inv, f, tipo); }} />
                    </label>
                  ))}
                </div>
              )}
            </div>

            {/* confirmar o crédito do mútuo: entra no financeiro da obra e do escritório */}
            {podeEditar && typeof aoConfirmarCredito === "function" && !mtIso(inv.dataCredito) && !mtAportes(inv).length && r.valor > 0 && !(creditando && creditando.id === inv.id) && (
              <div><button data-vk-inv-confirmar-credito="1" style={{ ...btn, color: MT_AZUL, borderColor: MT_AZUL }}
                onClick={() => setCreditando({ id: inv.id, data: mtIso(inv.deposito && inv.deposito.data) || hoje, contaBancariaId: ((contasBancarias || [])[0] || {}).id || "", erro: "" })}>Confirmar crédito</button></div>
            )}
            {creditando && creditando.id === inv.id && (
              <div data-vk-inv-credito-form="1" style={{ border: "1px solid #e5e7eb", borderRadius: 10, padding: 10, display: "grid", gap: 8, background: "#f8fafc" }}>
                <div style={{ fontSize: 12.5, color: "#111827", lineHeight: 1.5 }}>
                  Confirme o dia em que {mtBRL((inv.deposito && inv.deposito.valor) || r.valor)} entrou na conta. O mútuo passa a contar desse dia, entra nas entradas do empreendimento (Mútuo de investidor) e no extrato do escritório (Mútuo de investidores){(inv.documentos || []).some((a) => a && a.tipo === "deposito") ? ", com o comprovante do investidor" : ""}.</div>
                <div style={grid("180px 1fr")}>
                  {campo("Dia do crédito na conta", creditando.data, (v) => setCreditando({ ...creditando, data: v, erro: "" }), { type: "date", attrs: { "data-vk-inv-credito-data": "1" } })}
                  {(contasBancarias || []).length > 1 && (
                    <label style={{ display: "grid", gap: 4, minWidth: 0 }}><span style={rot}>Conta em que entrou</span>
                      <select data-vk-inv-credito-conta="1" style={inp} value={creditando.contaBancariaId} onChange={(e) => setCreditando({ ...creditando, contaBancariaId: e.target.value })}>
                        {(contasBancarias || []).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                      </select></label>
                  )}
                </div>
                {creditando.erro && <div style={{ fontSize: 12, color: "#b91c1c" }}>{creditando.erro}</div>}
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button data-vk-inv-credito-ok="1" style={btnP} onClick={() => {
                    if (!mtIso(creditando.data)) { setCreditando({ ...creditando, erro: "Informe o dia do crédito." }); return; }
                    if (mtIso(inv.dataContrato) && creditando.data < mtIso(inv.dataContrato)) { setCreditando({ ...creditando, erro: "O crédito não pode ser antes da data do contrato." }); return; }
                    const res = aoConfirmarCredito(inv, { data: creditando.data, contaBancariaId: creditando.contaBancariaId });
                    if (res && res.erro) { setCreditando({ ...creditando, erro: res.erro }); return; }
                    setCreditando(null);
                  }}>Confirmar crédito</button>
                  <button style={btn} onClick={() => setCreditando(null)}>Cancelar</button>
                </div>
              </div>
            )}

            {/* quitação */}
            {podeEditar && r.situacao !== "aguardando" && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", fontSize: 12.5 }}>
                {r.situacao === "quitado"
                  ? <button style={btn} onClick={() => desfazerQuitacao(inv)}>Desfazer quitação</button>
                  : !q && <button data-vk-inv-quitar="1" style={btn} onClick={() => { const x = mutuoQuitacaoEm(inv, hoje); setQuitando({ id: inv.id, data: hoje, valor: x.total.toFixed(2).replace(".", ","), contaBancariaId: ((contasBancarias || [])[0] || {}).id || "", erro: "" }); }}>Registrar pagamento ao investidor</button>}
                {r.quitacaoHoje && !q && <span style={{ color: "#6b7280" }}>Quitando hoje: {mtPct(r.quitacaoHoje.pct)} · {mtBRL(r.quitacaoHoje.total)}</span>}
              </div>
            )}
            {q && (
              <div style={{ ...caixa, gridTemplateColumns: isMobile ? "1fr" : "auto auto 1fr", alignItems: "end" }}>
                <label style={{ display: "grid", gap: 3 }}><span style={rot}>Dia do pagamento</span>
                  <input type="date" style={{ ...inp, width: 170 }} value={q.data} onChange={(e) => { const x = mutuoQuitacaoEm(inv, e.target.value); setQuitando({ ...q, data: e.target.value, valor: x.total.toFixed(2).replace(".", ","), erro: "" }); }} /></label>
                <label style={{ display: "grid", gap: 3 }}><span style={rot}>Valor pago</span>{campoDinheiro(q.valor, (v) => setQuitando({ ...q, valor: v, erro: "" }))}</label>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button style={btnP} onClick={confirmarQuitacao}>Confirmar</button>
                  <button style={{ ...btn, padding: "7px 14px" }} onClick={() => setQuitando(null)}>Cancelar</button>
                </div>
                {(contasBancarias || []).length > 1 && typeof aoRegistrarResgate === "function" && (
                  <label style={{ display: "grid", gap: 3, gridColumn: "1 / -1", maxWidth: 360 }}><span style={rot}>Conta de onde saiu</span>
                    <select data-vk-inv-resgate-conta="1" style={inp} value={q.contaBancariaId || ""} onChange={(e) => setQuitando({ ...q, contaBancariaId: e.target.value })}>
                      {(contasBancarias || []).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                    </select></label>
                )}
                <div style={{ gridColumn: "1 / -1", fontSize: 11.5, color: "#6b7280" }}>
                  {(() => { const x = mutuoQuitacaoEm(inv, q.data); return `${x.dias} dias desde o crédito · remuneração ${mtPct(x.pct)} = ${mtBRL(x.remuneracao)} (Cláusula 4ª).`; })()}
                </div>
                {typeof aoRegistrarResgate === "function" && (() => {
                  const pago = mtCent(mtValor(q.valor)), principal = mtCent(mtValor(inv.valor));
                  const dev = Math.min(pago, principal), juros = mtCent(Math.max(0, pago - principal));
                  return (
                    <div data-vk-inv-resgate-divisao="1" style={{ gridColumn: "1 / -1", fontSize: 12, color: "#374151", lineHeight: 1.5 }}>
                      No extrato do escritório: <b style={{ fontWeight: 600 }}>{mtBRL(dev)}</b> em Devolução de mútuo (empreendimento, fora do resultado) e <b style={{ fontWeight: 600 }}>{mtBRL(juros)}</b> em Juros de mútuo (despesa do escritório, fora do custo do empreendimento).
                    </div>
                  );
                })()}
                {q.erro && <div style={{ gridColumn: "1 / -1", fontSize: 12, color: "#b91c1c" }}>{q.erro}</div>}
              </div>
            )}

            {/* acesso ao portal */}
            {podeAdministrar && (
              <div style={{ display: "grid", gap: 6 }}>
                {!ac.aberto
                  ? <button data-vk-inv-acesso="1" style={{ ...btn, justifySelf: "start" }} onClick={() => carregarAcesso(inv)}>Acesso ao portal</button>
                  : (
                    <div style={caixa} data-vk-inv-acesso-caixa="1">
                      <div style={rot}>Acesso ao portal do investidor</div>
                      {ac.ocupado && <div style={{ fontSize: 12, color: "#6b7280" }}>Aguarde…</div>}
                      {ac.carregado && !ac.dados && (
                        <div style={{ display: "grid", gap: 8 }}>
                          <div style={grid("1.4fr 1fr")}>
                            <label style={{ display: "grid", gap: 3 }}><span style={rot}>E-mail de login</span>
                              <input style={inp} type="email" value={ac.email || ""} placeholder="Digite o e-mail do investidor" onChange={(e) => mudarAcesso(inv.id, { email: e.target.value, erro: "" })} /></label>
                            <label style={{ display: "grid", gap: 3 }}><span style={rot}>Senha provisória</span>
                              <input data-vk-inv-senha="1" style={inp} type="text" autoComplete="off" value={ac.senha || ""} placeholder="Digite a senha (mín. 8)" onChange={(e) => mudarAcesso(inv.id, { senha: e.target.value, erro: "" })} /></label>
                          </div>
                          <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 12.5, cursor: "pointer" }}>
                            <input type="checkbox" data-vk-inv-em-teste="1" checked={ac.emTeste !== false} onChange={(e) => mudarAcesso(inv.id, { emTeste: e.target.checked })} />
                            Em teste <span style={{ color: "#6b7280" }}>— você entra com a senha provisória sem trocar; libera depois</span>
                          </label>
                          <button style={{ ...btnP, justifySelf: "start" }} disabled={ac.ocupado} onClick={() => criarAcesso(inv)}>Criar acesso</button>
                        </div>
                      )}
                      {ac.dados && (
                        <div style={{ display: "grid", gap: 8 }}>
                          <div style={{ fontSize: 12.5, color: "#374151", display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                            <span style={{ flex: "1 1 220px", minWidth: 0 }}>{ac.dados.email}
                              <span data-vk-inv-status="1" style={{ marginLeft: 8, fontSize: 11, fontWeight: 700, borderRadius: 999, padding: "2px 8px",
                                color: ac.dados.ativo === false ? "#6b7280" : ac.dados.em_teste ? "#b45309" : "#047857", background: ac.dados.ativo === false ? "#f3f4f6" : ac.dados.em_teste ? "#fef3c7" : "#dcfce7" }}>
                                {ac.dados.ativo === false ? "Desativado" : ac.dados.em_teste ? "Em teste" : "Liberado"}</span>
                              <span style={{ color: "#6b7280" }}>{ac.dados.ultimo_login ? ` · último acesso ${mtDataBR(ac.dados.ultimo_login)}` : " · ainda não entrou"}</span>
                            </span>
                          </div>
                          <div style={{ fontSize: 12, color: "#4b5563" }}>
                            {ac.dados.em_teste
                              ? "Em teste: entre em vicke.com.br com este e-mail e a senha provisória para conferir o portal. Quando estiver pronto, libere e envie o link."
                              : "Liberado: no primeiro acesso, o investidor entra com a senha provisória e escolhe uma nova, que só ele sabe."}
                          </div>
                          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                            {ac.dados.em_teste
                              ? <button data-vk-inv-liberar="1" style={btnP} disabled={ac.ocupado} onClick={() => mudarTeste(inv, false)}>Liberar para o investidor</button>
                              : <button style={btn} disabled={ac.ocupado} onClick={() => mudarTeste(inv, true)}>Voltar para teste</button>}
                            <button data-vk-inv-copiar="1" style={btn} onClick={() => copiarLink(inv)}>Copiar link de acesso</button>
                            {!ac.trocando && <button style={btn} disabled={ac.ocupado} onClick={() => mudarAcesso(inv.id, { trocando: true, senhaNova: "", erro: "" })}>Trocar senha provisória</button>}
                            <button style={btn} disabled={ac.ocupado} onClick={() => ligarAcesso(inv, ac.dados.ativo === false)}>{ac.dados.ativo === false ? "Reativar" : "Desativar"}</button>
                            <button data-vk-inv-acesso-apagar="1" style={{ ...btn, color: "#b91c1c" }} disabled={ac.ocupado} onClick={() => apagarAcesso(inv)}>Apagar acesso</button>
                          </div>
                          {ac.trocando && (
                            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
                              <label style={{ display: "grid", gap: 3, flex: "1 1 200px" }}><span style={rot}>Nova senha provisória</span>
                                <input style={inp} type="text" autoComplete="off" value={ac.senhaNova || ""} placeholder="Digite a senha (mín. 8)" onChange={(e) => mudarAcesso(inv.id, { senhaNova: e.target.value, erro: "" })} /></label>
                              <button style={btnP} disabled={ac.ocupado} onClick={() => trocarSenhaProvisoria(inv)}>Salvar</button>
                              <button style={{ ...btn, padding: "7px 14px" }} onClick={() => mudarAcesso(inv.id, { trocando: false, senhaNova: "" })}>Cancelar</button>
                            </div>
                          )}
                        </div>
                      )}
                      {ac.aviso && <div style={{ fontSize: 12, color: "#047857" }}>{ac.aviso}</div>}
                      {ac.erro && <div style={{ fontSize: 12, color: "#b91c1c" }}>{ac.erro}</div>}
                      <button style={{ ...btn, justifySelf: "start" }} onClick={() => mudarAcesso(inv.id, { aberto: false, senha: "", senhaNova: "", aviso: "", trocando: false })}>Fechar</button>
                    </div>
                  )}
              </div>
            )}
          </div>
        );
      })}

      {/* relatórios mensais */}
      <div style={{ ...card, display: "grid", gap: 10 }} data-vk-relatorios-inv="1">
        <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <div style={{ minWidth: 0, flex: "1 1 220px" }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#111827" }}>Relatórios mensais</div>
            <div style={{ fontSize: 12, color: "#4b5563", marginTop: 2 }}>O relatório a cada 30 dias da Cláusula 2ª: andamento da obra e aplicação dos recursos. Publicado, aparece no portal de todos os investidores.</div>
          </div>
          {podeEditar && !relForm && <button data-vk-novo-relatorio="1" style={btn} onClick={() => setRelForm({ mes: hoje.slice(0, 7), titulo: "", texto: "", fotos: [], erro: "" })}>+ Relatório</button>}
        </div>
        {relForm && (
          <div style={caixa}>
            <div style={grid("1fr 2fr")}>
              {campo("Mês", relForm.mes, (v) => setRelForm({ ...relForm, mes: v, erro: "" }), { type: "month" })}
              {campo("Título", relForm.titulo, (v) => setRelForm({ ...relForm, titulo: v }), { placeholder: "Digite um título curto" })}
            </div>
            <label style={{ display: "grid", gap: 4 }}><span style={rot}>Andamento e aplicação dos recursos</span>
              <textarea data-vk-relatorio-texto="1" rows={5} style={{ ...inp, resize: "vertical", fontFamily: "inherit" }} value={relForm.texto} placeholder="Digite o que foi feito no mês, o que vem a seguir e onde o dinheiro foi aplicado"
                onChange={(e) => setRelForm({ ...relForm, texto: e.target.value, erro: "" })} /></label>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <label style={{ ...btn, display: "inline-flex", alignItems: "center", cursor: "pointer" }}>{relForm.enviando ? "Enviando…" : "+ Fotos"}
                <input type="file" accept="image/*" multiple style={{ display: "none" }} disabled={relForm.enviando} onChange={(e) => { const fs = e.target.files; adicionarFotos(fs); e.target.value = ""; }} /></label>
              <span style={{ fontSize: 12, color: "#6b7280" }}>{(relForm.fotos || []).length ? `${relForm.fotos.length} foto(s)` : "Sem fotos"}</span>
              {(relForm.fotos || []).map((f, k) => (
                <button key={k} style={{ ...btn, padding: "3px 10px" }} onClick={() => setRelForm({ ...relForm, fotos: relForm.fotos.filter((_, j) => j !== k) })}>Tirar {k + 1}</button>
              ))}
            </div>
            {relForm.erro && <div style={{ fontSize: 12, color: "#b91c1c" }}>{relForm.erro}</div>}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button data-vk-publicar-relatorio="1" style={btnP} disabled={relForm.enviando} onClick={publicarRelatorio}>Publicar</button>
              <button style={{ ...btn, padding: "7px 14px" }} onClick={() => setRelForm(null)}>Cancelar</button>
            </div>
          </div>
        )}
        {!relatorios.length && !relForm && <div style={{ fontSize: 12, color: "#6b7280" }}>Nenhum relatório publicado.</div>}
        {relatorios.map((r) => (
          <div key={r.id} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 12.5, borderTop: "1px solid #f1f5f9", paddingTop: 8 }}>
            <span style={{ flex: "1 1 220px", minWidth: 0 }}><b style={{ fontWeight: 600 }}>{mtMesTitulo(r.mes)}</b>{r.titulo ? ` · ${r.titulo}` : ""}
              <span style={{ color: "#6b7280" }}> · {(r.fotos || []).length} foto(s) · publicado em {mtDataBR(r.publicadoEm)}</span></span>
            {podeEditar && <button style={{ ...btn, padding: "3px 10px" }} onClick={() => setRelForm({ ...r, erro: "" })}>Editar</button>}
            {podeEditar && <button style={{ ...btn, padding: "3px 10px" }} onClick={() => tirarRelatorio(r)}>Tirar</button>}
          </div>
        ))}
      </div>

      {/* projetos e documentos */}
      <div style={{ ...card, display: "grid", gap: 10 }} data-vk-documentos-inv="1">
        <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <div style={{ minWidth: 0, flex: "1 1 220px" }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#111827" }}>Projetos e documentos</div>
            <div style={{ fontSize: 12, color: "#4b5563", marginTop: 2 }}>PDFs para o investidor analisar no portal: projetos, memoriais, alvará, matrícula. Até 10 MB cada.</div>
          </div>
          {podeEditar && !docForm && <button data-vk-novo-documento="1" style={btn} onClick={() => setDocForm({ titulo: "", categoria: "Projeto", escopo: "todos", erro: "" })}>+ Anexar PDF</button>}
        </div>
        {docForm && (
          <div style={caixa}>
            <div style={grid("2fr 1fr 1.4fr")}>
              {campo("Título", docForm.titulo, (v) => setDocForm({ ...docForm, titulo: v, erro: "" }), { placeholder: "Digite o título (sem título, vale o nome do arquivo)" })}
              <label style={{ display: "grid", gap: 4, minWidth: 0 }}><span style={rot}>Tipo</span>
                <select style={inp} value={docForm.categoria} onChange={(e) => setDocForm({ ...docForm, categoria: e.target.value })}>
                  <option value="Projeto">Projeto</option>
                  <option value="Documento">Documento</option>
                </select></label>
              <label style={{ display: "grid", gap: 4, minWidth: 0 }}><span style={rot}>Quem vê</span>
                <select data-vk-documento-escopo="1" style={inp} value={docForm.escopo} onChange={(e) => setDocForm({ ...docForm, escopo: e.target.value })}>
                  <option value="todos">Investidores de todo o empreendimento</option>
                  <option value="modulo">Só os de {(obra && obra.nome) || "este módulo"}</option>
                </select></label>
            </div>
            {docForm.erro && <div style={{ fontSize: 12, color: "#b91c1c" }}>{docForm.erro}</div>}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <label style={{ ...btnP, display: "inline-flex", alignItems: "center", cursor: docForm.enviando ? "wait" : "pointer" }}>{docForm.enviando ? "Enviando…" : "Escolher PDF e publicar"}
                <input data-vk-documento-arquivo="1" type="file" accept="application/pdf" multiple style={{ display: "none" }} disabled={docForm.enviando}
                  onChange={(e) => { const fs = e.target.files; publicarDocumentos(fs); e.target.value = ""; }} /></label>
              <button style={{ ...btn, padding: "7px 14px" }} disabled={docForm.enviando} onClick={() => setDocForm(null)}>Cancelar</button>
            </div>
          </div>
        )}
        {!documentosInv.length && !docForm && <div style={{ fontSize: 12, color: "#6b7280" }}>Nenhum projeto ou documento publicado.</div>}
        {documentosInv.map((p) => (
          <div key={p.id} data-vk-documento-item={p.id} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 12.5, borderTop: "1px solid #f1f5f9", paddingTop: 8 }}>
            <span style={{ flex: "1 1 220px", minWidth: 0 }}><b style={{ fontWeight: 600 }}>{p.titulo}</b>
              <span style={{ color: "#6b7280" }}> · {p.categoria || "Projeto"} · {p.obraId ? `só ${(obra && obra.id === p.obraId && obra.nome) || "o módulo"}` : "todo o empreendimento"} · publicado em {mtDataBR(p.publicadoEm)}</span></span>
            {p.arquivo && <button style={{ ...btn, padding: "3px 10px" }} onClick={() => abrirPapel(p.arquivo)}>Abrir</button>}
            {podeEditar && <button style={{ ...btn, padding: "3px 10px" }} onClick={() => tirarDocumento(p)}>Tirar</button>}
          </div>
        ))}
      </div>

      {/* prestações de contas */}
      <div style={{ ...card, display: "grid", gap: 10 }} data-vk-prestacoes-inv="1">
        <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <div style={{ minWidth: 0, flex: "1 1 220px" }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#111827" }}>Prestações de contas</div>
            <div style={{ fontSize: 12, color: "#4b5563", marginTop: 2 }}>Gere o PDF em Base de dados → Prestação de contas e publique aqui o arquivo que o investidor deve ver.</div>
            {(() => {
              const u = resumoDaPrestacaoDoInvestidor(cliente, obra && obra.id);
              return (
                <div data-vk-inv-ultima-prestacao="1" style={{ fontSize: 12, color: u ? "#047857" : "#6b7280", marginTop: 4 }}>
                  {u ? (u.origem === "auto"
                    ? `Na tela inicial do portal: números e gráficos do módulo, atualizados em ${mtDataBR(u.geradaEm)}. Ao gerar uma prestação de contas, passa a mostrar a dela.`
                    : `Na tela inicial do portal: números e gráficos da prestação gerada em ${mtDataBR(u.geradaEm)}${u.nome ? ` (${u.nome})` : ""}. Gerar outra atualiza.`)
                    : "Os números e gráficos do módulo aparecem na tela inicial do portal."}
                </div>
              );
            })()}
          </div>
          {podeEditar && !prestForm && <button data-vk-nova-prestacao="1" style={btn} onClick={() => setPrestForm({ periodo: "", erro: "" })}>+ Publicar PDF</button>}
        </div>
        {prestForm && (
          <div style={{ ...caixa, gridTemplateColumns: isMobile ? "1fr" : "2fr auto auto", alignItems: "end" }}>
            {campo("Período", prestForm.periodo, (v) => setPrestForm({ ...prestForm, periodo: v, erro: "" }), { placeholder: "Digite o período" })}
            <label style={{ ...btnP, display: "inline-flex", alignItems: "center", cursor: "pointer", justifyContent: "center" }}>{prestForm.enviando ? "Enviando…" : "Escolher o PDF e publicar"}
              <input type="file" accept="application/pdf" style={{ display: "none" }} disabled={prestForm.enviando} onChange={(e) => { const f = e.target.files && e.target.files[0]; e.target.value = ""; publicarPrestacao(f); }} /></label>
            <button style={{ ...btn, padding: "7px 14px" }} onClick={() => setPrestForm(null)}>Cancelar</button>
            {prestForm.erro && <div style={{ gridColumn: "1 / -1", fontSize: 12, color: "#b91c1c" }}>{prestForm.erro}</div>}
          </div>
        )}
        {!prestacoes.length && !prestForm && <div style={{ fontSize: 12, color: "#6b7280" }}>Nenhuma prestação publicada.</div>}
        {prestacoes.map((p) => (
          <div key={p.id} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 12.5, borderTop: "1px solid #f1f5f9", paddingTop: 8 }}>
            <span style={{ flex: "1 1 220px", minWidth: 0 }}><b style={{ fontWeight: 600 }}>{p.periodo}</b><span style={{ color: "#6b7280" }}> · publicado em {mtDataBR(p.publicadoEm)}</span></span>
            {p.arquivo && <button style={{ ...btn, padding: "3px 10px" }} onClick={() => abrirPapel(p.arquivo)}>Abrir</button>}
            {podeEditar && <button style={{ ...btn, padding: "3px 10px" }} onClick={() => tirarPrestacao(p)}>Tirar</button>}
          </div>
        ))}
      </div>
    </div>
  );
}

// O saldo do mútuo no tempo: do valor investido ao valor do resgate.
// Os meses do eixo: o dia 1 de cada mês entre o crédito e o resgate (de 2
// em 2 quando são muitos, para as letras não se encostarem)
const MT_MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
function mtMesesDoEixo(inicio, fim, maximo) {
  const a = mtIso(inicio), b = mtIso(fim);
  if (!a || !b || b <= a) return [];
  const meses = [];
  let [ano, mes] = a.split("-").map(Number);
  for (let k = 0; k < 120; k++) {
    mes++; if (mes > 12) { mes = 1; ano++; }
    const d = `${ano}-${String(mes).padStart(2, "0")}-01`;
    if (d >= b) break;
    meses.push({ data: d, rotulo: `${MT_MESES_CURTOS[mes - 1]}/${String(ano).slice(2)}` });
  }
  const passo = Math.max(1, Math.ceil(meses.length / Math.max(1, maximo || 8)));
  return meses.filter((_, k) => k % passo === 0);
}
// A data de um ponto do eixo (fração 0..1 entre o crédito e o resgate)
function mtDataNoEixo(c, frac) {
  if (!c) return "";
  const f = Math.max(0, Math.min(1, Number(frac) || 0));
  return mtSomarDias(c.inicio, Math.round(c.dias * f));
}

function GraficoDoMutuo({ inv, hoje, isMobile }) {
  // a data escolhida ao tocar/clicar na linha (null = hoje)
  const [escolhida, setEscolhida] = useState(null);
  const c = curvaDoMutuo(inv, hoje);
  if (!c) return null;
  // no celular o desenho é mais estreito, para as letras saírem legíveis
  const W = isMobile ? 360 : 640, H = isMobile ? 214 : 204, ML = 12, MR = 12, MT = 26, MB = 44;
  const F = isMobile ? 0.95 : 1;
  const v0 = c.pontos[0].saldo, v1 = c.pontos[c.pontos.length - 1].saldo;
  const piso = v0 - (v1 - v0) * 0.35, teto = v1 + (v1 - v0) * 0.25;
  const x = (data) => ML + (W - ML - MR) * Math.max(0, Math.min(1, mtDias(c.inicio, data) / c.dias));
  const y = (v) => MT + (H - MT - MB) * (1 - (v - piso) / Math.max(1, teto - piso));
  const linha = c.pontos.map((p) => `${x(p.data).toFixed(1)},${y(p.saldo).toFixed(1)}`).join(" ");
  const area = `${x(c.inicio).toFixed(1)},${(H - MB).toFixed(1)} ${linha} ${x(c.fim).toFixed(1)},${(H - MB).toFixed(1)}`;
  const hx = x(c.hoje.data), hy = y(c.hoje.saldo);
  const curto = (v) => "R$ " + Math.round(v).toLocaleString("pt-BR");
  const alinhar = (px) => (px < W * 0.25 ? "start" : px > W * 0.75 ? "end" : "middle");
  const meses = mtMesesDoEixo(c.inicio, c.fim, isMobile ? 6 : 10);
  // o ponto escolhido: o saldo atualizado até aquela data
  const sel = escolhida ? { data: escolhida, ...mutuoQuitacaoEm(inv, escolhida) } : null;
  const sx = sel ? x(sel.data) : 0, sy = sel ? y(sel.total) : 0;
  const escolher = (ev) => {
    const r = ev.currentTarget.ownerSVGElement ? ev.currentTarget.ownerSVGElement.getBoundingClientRect() : ev.currentTarget.getBoundingClientRect();
    if (!r.width) return;
    const px = (ev.clientX - r.left) * (W / r.width);
    setEscolhida(mtDataNoEixo(c, (px - ML) / (W - ML - MR)));
  };
  const rotuloTopo = sel
    ? `${mtBRL(sel.total)} em ${mtDataBR(sel.data)}`
    : `${curto(c.hoje.saldo)} em ${mtDataBR(c.hoje.data)}`;
  const topoX = sel ? sx : hx;
  return (
    <div data-vk-grafico-mutuo-caixa="1">
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", display: "block", touchAction: "pan-y" }} role="img"
        aria-label="Saldo do investimento do crédito ao resgate" data-vk-grafico-mutuo="1">
        {meses.map((m) => (
          <g key={m.data} data-vk-mutuo-mes={m.data}>
            <line x1={x(m.data)} x2={x(m.data)} y1={MT} y2={H - MB} stroke="#e5e7eb" strokeWidth="1" />
            <text x={x(m.data)} y={H - MB + 15} textAnchor="middle" fontSize={10.5 * F} fill="#6b7280">{m.rotulo}</text>
          </g>
        ))}
        <polygon points={area} fill={MT_AZUL} opacity="0.08" />
        <polyline points={linha} fill="none" stroke={MT_AZUL} strokeWidth="2.5" />
        <line x1={hx} x2={hx} y1={MT - 6} y2={H - MB} stroke="#111827" strokeDasharray="3 3" strokeWidth="1" />
        <circle cx={hx} cy={hy} r="5" fill="#111827" />
        {sel && <line x1={sx} x2={sx} y1={MT - 6} y2={H - MB} stroke={MT_AZUL} strokeDasharray="3 3" strokeWidth="1" />}
        {sel && <circle data-vk-mutuo-escolhido="1" cx={sx} cy={sy} r="6" fill="#fff" stroke={MT_AZUL} strokeWidth="2.5" />}
        <text x={topoX} y={MT - 10} textAnchor={alinhar(topoX)} fontSize={12 * F} fontWeight="700" fill={sel ? MT_AZUL : "#111827"}>{rotuloTopo}</text>
        <circle cx={x(c.inicio)} cy={y(v0)} r="4" fill={MT_AZUL} />
        <circle cx={x(c.fim)} cy={y(v1)} r="4" fill={MT_AZUL} />
        {Math.abs(topoX - x(c.fim)) > W * 0.2 && <text x={x(c.fim)} y={y(v1) - 9} textAnchor="end" fontSize={11.5 * F} fontWeight="600" fill={MT_AZUL}>{curto(v1)}</text>}
        {Math.abs(topoX - x(c.inicio)) > W * 0.2 && <text x={x(c.inicio) + 6} y={y(v0) - 9} textAnchor="start" fontSize={11.5 * F} fill="#374151">{curto(v0)}</text>}
        <text x={x(c.inicio)} y={H - 8} textAnchor="start" fontSize={11 * F} fill="#6b7280">{mtIso((inv || {}).dataCredito) ? "crédito" : "lançamento"} {mtDataBR(c.inicio)}</text>
        <text x={x(c.fim)} y={H - 8} textAnchor="end" fontSize={11 * F} fill="#6b7280">resgate {mtDataBR(c.fim)}</text>
        {/* área de toque: clicar ou arrastar sobre o gráfico mostra o saldo daquela data */}
        <rect data-vk-mutuo-toque="1" x={ML} y={MT - 6} width={W - ML - MR} height={H - MB - MT + 6} fill="transparent" style={{ cursor: "crosshair" }}
          onPointerDown={escolher} onPointerMove={(ev) => { if (ev.buttons || ev.pointerType === "mouse") escolher(ev); }} />
      </svg>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "center", fontSize: 12, color: "#4b5563", marginTop: 4 }}>
        {sel ? (
          <span data-vk-mutuo-detalhe="1">
            Em <b style={{ color: "#111827" }}>{mtDataBR(sel.data)}</b>: saldo <b style={{ color: MT_AZUL }}>{mtBRL(sel.total)}</b>
            {" "}· rendeu {mtBRL(sel.remuneracao)} em {sel.dias} {sel.dias === 1 ? "dia" : "dias"} ({String(mtCent(sel.pct)).replace(".", ",")}%)
          </span>
        ) : <span>{isMobile ? "Toque" : "Passe o mouse ou clique"} na linha para ver o saldo atualizado de cada data.</span>}
        {sel && <button type="button" data-vk-mutuo-hoje="1" onClick={() => setEscolhida(null)}
          style={{ background: "#fff", border: "1px solid #d1d5db", borderRadius: 8, padding: "4px 10px", fontSize: 12, cursor: "pointer", fontFamily: "inherit", color: "#111827" }}>Voltar para hoje</button>}
      </div>
    </div>
  );
}

// O físico-financeiro conta a conta: cada grupo com a barra do realizado e,
// embaixo, as contas (realizado de estimado, a pagar e saldo).
// Realizado no portal = pago + a pagar (o que já foi comprado conta como
// realizado); saldo = estimado − realizado. Linha a linha, bloco a bloco e
// no total.
function mtFFRealizado(ff) {
  if (!ff) return null;
  const r2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
  const real = (x) => r2((Number(x && x.realizado) || 0) + (Number(x && x.aPagar) || 0));
  const comSaldo = (x) => { const rl = real(x); return { estimado: r2(x && x.estimado), realizado: rl, saldo: r2((Number(x && x.estimado) || 0) - rl) }; };
  // O que falta fazer não é estimado − realizado no total: o que uma conta
  // gastou além do previsto (frete, taxas) já foi gasto e não vira folga
  // para outra (o material que ainda vai ser comprado). Falta = a soma do
  // que cada conta ainda tem por gastar; o que passou fica à parte.
  const blocos = (ff.blocos || []).filter((b) => b.noTotal !== false).map((b) => {
    const linhas = (b.linhas || []).map((l) => { const x = comSaldo(l); return { ...(l.contaId ? { contaId: l.contaId } : {}), conta: l.conta, ...x,
      falta: r2(Math.max(0, x.saldo)), acima: r2(Math.max(0, -x.saldo)) }; });
    const soma = (k) => r2(linhas.reduce((t, l) => t + l[k], 0));
    return { titulo: b.titulo, ...comSaldo(b), falta: soma("falta"), acima: soma("acima"), linhas };
  });
  const total = comSaldo(ff.total);
  const falta = r2(blocos.reduce((t, b) => t + b.falta, 0)), acima = r2(blocos.reduce((t, b) => t + b.acima, 0));
  return { regime: ff.regime, total: { ...total, falta, acima, projetado: r2(total.realizado + falta) }, blocos };
}

// O físico-financeiro por etapa: o estimado de cada etapa (dos módulos da
// escolha) e o realizado = a soma das notas da etapa (pago + a pagar).
function mtFFPorEtapa(estEtapas, notas, obraIds) {
  const r2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
  const dos = (x) => !obraIds || obraIds.indexOf(x.obraId) >= 0;
  const por = {};
  for (const e of (estEtapas || []).filter(dos)) {
    const k = e.etapaId || "";
    por[k] = por[k] || { etapaId: k, nome: e.nome || "Sem etapa", estimado: 0, realizado: 0 };
    por[k].estimado = r2(por[k].estimado + (Number(e.estimado) || 0));
  }
  for (const n of (notas || []).filter(dos)) {
    const k = n.etapaId || "";
    por[k] = por[k] || { etapaId: k, nome: n.etapa || "Sem etapa", estimado: 0, realizado: 0 };
    por[k].realizado = r2(por[k].realizado + (Number(n.valor) || 0));
  }
  const lista = typeof ETAPAS_OBRA !== "undefined" ? ETAPAS_OBRA : [];
  const ordem = (id) => { if (id === "prestadores") return 997; const i = lista.findIndex((e) => e && e.id === id); return id ? (i < 0 ? 996 : i) : 999; };
  const linhas = Object.values(por).filter((l) => l.estimado || l.realizado).map((l) => ({ ...l, saldo: r2(l.estimado - l.realizado) }))
    .sort((a, b) => ordem(a.etapaId) - ordem(b.etapaId));
  const soma = (k) => r2(linhas.reduce((t, l) => t + l[k], 0));
  return { linhas, total: { estimado: soma("estimado"), realizado: soma("realizado"), saldo: soma("saldo") } };
}

// A relação de custo por nota de uma conta ou etapa: data, fornecedor, o
// que foi, valor (marca o que está a pagar) e os papéis para ver e baixar.
function NotasDoPortal({ notas, isMobile }) {
  const lista = notas || [];
  if (!lista.length) return <div style={{ fontSize: 12, color: "#6b7280", padding: "6px 12px 10px 30px" }}>Nenhuma nota lançada.</div>;
  const dia = (iso) => { const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1].slice(2)}` : "—"; };
  const lk = { fontSize: 11.5, color: MT_AZUL, textDecoration: "none", fontWeight: 600, whiteSpace: "nowrap" };
  return (
    <div data-vk-portal-notas="1" style={{ background: "#fcfcfd", padding: isMobile ? "4px 10px 8px 16px" : "4px 12px 8px 30px", display: "grid", gap: 0 }}>
      {lista.map((n, k) => (
        <div key={n.id || k} style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0,1fr) auto" : "64px minmax(0,1.3fr) minmax(0,1.6fr) 120px minmax(90px,auto)",
          gap: isMobile ? "2px 10px" : 10, alignItems: "center", padding: "6px 0", borderTop: k ? "1px solid rgba(38,36,33,0.06)" : "none", fontSize: 12 }}>
          {isMobile ? (
            <>
              <span style={{ color: "#111827", minWidth: 0 }}><b style={{ fontWeight: 600 }}>{n.fornecedor || "—"}</b>
                <span style={{ color: "#6b7280" }}> · {dia(n.data)}{n.descricao ? ` · ${n.descricao}` : ""}{n.doc ? ` · nº ${n.doc}` : ""}{n.parcela ? ` · ${n.parcela}` : ""}</span></span>
              <span style={{ textAlign: "right", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{mtBRL(n.valor)}{!n.pago && <div style={{ fontSize: 10.5, color: MT_AZUL }}>a pagar</div>}</span>
            </>
          ) : (
            <>
              <span style={{ color: "#6b7280", fontVariantNumeric: "tabular-nums" }}>{dia(n.data)}</span>
              <span style={{ color: "#111827", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={n.fornecedor}>{n.fornecedor || "—"}</span>
              <span style={{ color: "#4b5563", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={n.descricao}>
                {n.descricao || "—"}{n.doc ? ` · nº ${n.doc}` : ""}{n.parcela ? ` · ${n.parcela}` : ""}</span>
              <span style={{ textAlign: "right", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", color: "#111827" }}>
                {mtBRL(n.valor)}{!n.pago && <span style={{ fontSize: 10.5, color: MT_AZUL, marginLeft: 4 }}>a pagar</span>}</span>
            </>
          )}
          <span style={{ display: "flex", gap: 10, justifyContent: isMobile ? "flex-start" : "flex-end", flexWrap: "wrap", gridColumn: isMobile ? "1 / -1" : "auto" }}>
            {(n.papeis || []).length === 0 && <span style={{ fontSize: 11, color: "#9ca3af" }}>sem papel</span>}
            {(n.papeis || []).map((p, j) => (
              <span key={j} style={{ display: "inline-flex", gap: 8 }}>
                <a style={lk} href={p.url} target="_blank" rel="noopener noreferrer">{(n.papeis.length > 1 ? `Nota ${j + 1}` : "Ver nota")}</a>
                <a style={lk} href={mtLinkParaBaixar(p.url)} target="_blank" rel="noopener noreferrer" download data-vk-portal-baixar-nota="1">Baixar</a>
              </span>
            ))}
          </span>
        </div>
      ))}
    </div>
  );
}

// O físico-financeiro no portal, como o da tela do módulo: o cartão do
// custo total com o anel do percentual realizado e o quadro por conta ou
// por etapa (estimado, realizado, saldo). Clicar numa linha abre a relação
// de custo por nota, com os papéis para baixar.
function FisicoFinanceiroDoPortal({ ff, isMobile, notas, estEtapas, obraIds }) {
  const [visao, setVisao] = useState("conta");
  const [aberta, setAberta] = useState("");
  const f = mtFFRealizado(ff);
  if (!f) return null;
  const dos = (n) => !obraIds || obraIds.indexOf(n.obraId) >= 0;
  const minhasNotas = (notas || []).filter(dos);
  const temNotas = minhasNotas.length > 0;
  const porEtapa = (estEtapas || []).length || temNotas ? mtFFPorEtapa(estEtapas, notas, obraIds) : null;
  const vendoEtapa = visao === "etapa" && porEtapa && porEtapa.linhas.length > 0;
  const prog = typeof progressoCusto === "function" ? progressoCusto(f.total)
    : { medivel: f.total.estimado > 0, pct: f.total.estimado > 0 ? Math.round(f.total.realizado / f.total.estimado * 100) : 0, arco: 0, acima: f.total.realizado > f.total.estimado, resta: f.total.saldo };
  const num = (v) => (Math.abs(v) < 0.005 ? "—" : mtBRL(v));
  const grade = { display: "grid", gridTemplateColumns: isMobile ? "minmax(0,1fr) 92px 92px" : "minmax(180px, 1fr) 150px 150px 150px", gap: 8, alignItems: "center" };
  const celula = { fontSize: 12.5, textAlign: "right", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" };
  const cab = { fontSize: 10, color: "#6b7280", textTransform: "uppercase", letterSpacing: 0.4, fontWeight: 600 };
  const botao = (ativo) => ({ fontFamily: "inherit", fontSize: 12, padding: "5px 12px", borderRadius: 8, cursor: "pointer",
    border: `1px solid ${ativo ? MT_AZUL : "rgba(38,36,33,0.16)"}`, background: ativo ? "#eef5ff" : "#fff", color: ativo ? MT_AZUL : "#4b5563", fontWeight: ativo ? 600 : 500 });
  const notasDaConta = (l) => minhasNotas.filter((n) => (l.contaId ? n.contaId === l.contaId : n.conta === l.conta));
  const notasDaEtapa = (l) => minhasNotas.filter((n) => (n.etapaId || "") === (l.etapaId || ""));
  const seta = (abre) => <span style={{ display: "inline-block", width: 12, color: "#9ca3af", fontSize: 9, transform: abre ? "rotate(90deg)" : "none", transition: "transform .15s" }}>▶</span>;
  const linha = (chave, nome, l, lista) => {
    const abrivel = lista.length > 0;
    const abre = aberta === chave;
    return (
      <div key={chave}>
        <div data-vk-portal-ff-linha={chave} onClick={() => abrivel && setAberta(abre ? "" : chave)}
          style={{ ...grade, padding: "6px 12px", borderTop: "1px solid rgba(38,36,33,0.06)", cursor: abrivel ? "pointer" : "default" }}>
          <span style={{ fontSize: 12.5, color: "#4b5563", minWidth: 0 }}>{abrivel && seta(abre)}{nome}
            {abrivel && <span style={{ fontSize: 10.5, color: "#9ca3af" }}> · {lista.length} {lista.length === 1 ? "nota" : "notas"}</span>}</span>
          <span style={{ ...celula, color: "#6b7280" }}>{num(l.estimado)}</span>
          <span style={{ ...celula, color: "#111827" }}>{num(l.realizado)}</span>
          {!isMobile && <span style={{ ...celula, color: l.saldo < -0.005 ? "#dc2626" : "#6b7280" }}>{num(l.saldo)}</span>}
        </div>
        {abre && <NotasDoPortal notas={lista} isMobile={isMobile} />}
      </div>
    );
  };
  return (
    <div style={{ display: "grid", gap: 14 }} data-vk-portal-ff="1">
      <div style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 14, padding: isMobile ? 14 : "16px 18px", display: "flex", alignItems: "center", gap: 18, flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: 190 }}>
          <div style={{ fontSize: 13.5, fontWeight: 700, color: "#111827", marginBottom: 8 }}>Custo total realizado</div>
          <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "4px 14px", alignItems: "baseline" }}>
            <span style={{ fontSize: 12, color: "#4b5563" }}>Estimado</span>
            <span style={{ fontSize: 14, fontWeight: 600, color: "#111827", fontVariantNumeric: "tabular-nums" }}>{num(f.total.estimado)}</span>
            <span style={{ fontSize: 12, color: "#4b5563" }}>Realizado</span>
            <span style={{ fontSize: 14, fontWeight: 600, color: "#111827", fontVariantNumeric: "tabular-nums" }}>{num(f.total.realizado)}</span>
            {prog.medivel && (
              <>
                <span style={{ fontSize: 12, color: "#4b5563" }}>Falta</span>
                <span data-vk-portal-ff-falta="1" style={{ fontSize: 14, fontWeight: 600, color: "#111827", fontVariantNumeric: "tabular-nums" }}>{num(f.total.falta)}</span>
                <span style={{ fontSize: 12, color: "#4b5563" }}>Projetado</span>
                <span data-vk-portal-ff-projetado="1" style={{ fontSize: 14, fontWeight: 600, color: f.total.projetado > f.total.estimado + 0.005 ? "#dc2626" : "#111827", fontVariantNumeric: "tabular-nums" }}>
                  {num(f.total.projetado)}
                  {f.total.projetado > f.total.estimado + 0.005 && <span style={{ fontSize: 11.5, fontWeight: 500 }}> · {mtBRL(f.total.projetado - f.total.estimado)} acima do estimado</span>}
                </span>
              </>
            )}
          </div>
          <div style={{ fontSize: 11, color: "#6b7280", marginTop: 6, lineHeight: 1.4 }}>
            Falta = o que cada conta ainda tem por gastar. O que uma conta já gastou além do previsto não abate o que falta nas outras.
          </div>
        </div>
        {typeof AnelCusto === "function" && <AnelCusto progresso={prog} tamanho={isMobile ? 92 : 112} />}
      </div>

      <div style={{ border: "1px solid rgba(38,36,33,0.12)", borderRadius: 12, overflow: "hidden" }}>
        <div style={{ display: "flex", gap: 6, padding: "10px 12px 0", flexWrap: "wrap", alignItems: "center" }}>
          <button type="button" data-vk-portal-ff-visao="conta" style={botao(!vendoEtapa)} onClick={() => { setVisao("conta"); setAberta(""); }}>Por conta</button>
          {porEtapa && porEtapa.linhas.length > 0 && <button type="button" data-vk-portal-ff-visao="etapa" style={botao(vendoEtapa)} onClick={() => { setVisao("etapa"); setAberta(""); }}>Por etapa</button>}
          {temNotas && <span style={{ fontSize: 11.5, color: "#6b7280", marginLeft: "auto" }}>Clique numa linha para ver as notas</span>}
        </div>
        <div style={{ ...grade, padding: "8px 12px", borderBottom: "1px solid rgba(38,36,33,0.10)" }}>
          <span style={cab}>{vendoEtapa ? "Etapa" : "Conta"}</span>
          <span style={{ ...cab, textAlign: "right" }}>Estimado</span>
          <span style={{ ...cab, textAlign: "right" }}>Realizado</span>
          {!isMobile && <span style={{ ...cab, textAlign: "right" }}>Saldo</span>}
        </div>
        {vendoEtapa ? porEtapa.linhas.map((l) => linha("e:" + (l.etapaId || "sem"), l.nome, l, notasDaEtapa(l))) : f.blocos.map((b) => (
          <div key={b.titulo}>
            <div style={{ ...grade, padding: "7px 12px", background: "#fafafa", borderTop: "1px solid rgba(38,36,33,0.10)" }}>
              <span style={{ fontSize: 11.5, fontWeight: 700, color: "#111827" }}>{b.titulo}</span>
              <span style={{ ...celula, fontWeight: 700 }}>{num(b.estimado)}</span>
              <span style={{ ...celula, fontWeight: 700 }}>{num(b.realizado)}</span>
              {!isMobile && <span style={{ ...celula, fontWeight: 700, color: b.saldo < -0.005 ? "#dc2626" : "#4b5563" }}>{num(b.saldo)}</span>}
            </div>
            {b.linhas.map((l) => linha("c:" + (l.contaId || l.conta), l.conta, l, notasDaConta(l)))}
          </div>
        ))}
        {(() => { const t = vendoEtapa ? porEtapa.total : f.total; return (
          <div style={{ ...grade, padding: "8px 12px", background: "#fafafa", borderTop: "1px solid rgba(38,36,33,0.10)" }}>
            <span style={{ fontSize: 11.5, fontWeight: 700, color: "#111827" }}>TOTAL DA OBRA</span>
            <span style={{ ...celula, fontWeight: 700 }}>{num(t.estimado)}</span>
            <span style={{ ...celula, fontWeight: 700 }}>{num(t.realizado)}</span>
            {!isMobile && <span style={{ ...celula, fontWeight: 700, color: t.saldo < -0.005 ? "#dc2626" : "#4b5563" }}>{num(t.saldo)}</span>}
          </div>); })()}
      </div>
    </div>
  );
}

// Módulos futuros: o que não é um "Módulo N" (Lotes Alvará, Infraestrutura)
// vira um botão só; os Módulos 1, 2, 3 e 4 ficam cada um com o seu. O
// módulo do investidor nunca entra na soma.
function mtModulosFuturos(resumo, obraId) {
  return ((resumo || {}).modulos || []).filter((m) => m && m.id !== obraId && !/m[oó]dulo\s*\d/i.test(String(m.nome || "")));
}
// Soma de vários módulos: físico-financeiro conta a conta, séries mês a mês
// (o acumulado do fluxo de caixa é refeito) e os contratos juntos.
function mtSomarVistas(vistas, nome) {
  const r2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
  const somaCampos = (alvo, x, campos) => { for (const c of campos) alvo[c] = r2((alvo[c] || 0) + (Number(x && x[c]) || 0)); };
  const ordem = (a, b) => { const pa = /^\d{4}-\d{2}/.test(a) ? 1 : 0, pb = /^\d{4}-\d{2}/.test(b) ? 1 : 0; return pa - pb || String(a).localeCompare(String(b)); };
  const CF = ["estimado", "realizado", "aPagar", "saldo"];
  const ffs = vistas.map((v) => v.ff).filter(Boolean);
  let ff = null;
  if (ffs.length) {
    ff = { regime: ffs[0].regime, total: {}, blocos: [] };
    for (const f of ffs) {
      somaCampos(ff.total, f.total, CF);
      for (const b of f.blocos || []) {
        let bb = ff.blocos.find((x) => x.titulo === b.titulo);
        if (!bb) { bb = { titulo: b.titulo, noTotal: b.noTotal, linhas: [] }; ff.blocos.push(bb); }
        somaCampos(bb, b, CF);
        for (const l of b.linhas || []) {
          let ll = bb.linhas.find((x) => x.conta === l.conta);
          if (!ll) { ll = { conta: l.conta }; bb.linhas.push(ll); }
          somaCampos(ll, l, CF);
        }
      }
    }
  }
  const somaMeses = (listas, campos) => {
    const por = {}, rot = {};
    for (const lista of listas) for (const m of lista || []) { por[m.chave] = por[m.chave] || {}; rot[m.chave] = m.rotulo; somaCampos(por[m.chave], m, campos); }
    return Object.keys(por).sort(ordem).map((k) => ({ chave: k, rotulo: rot[k], ...por[k] }));
  };
  const cms = vistas.map((v) => v.cm).filter(Boolean), rms = vistas.map((v) => v.rm).filter(Boolean), fcs = vistas.map((v) => v.fc).filter(Boolean);
  const cm = cms.length ? { regime: cms[0].regime, series: cms[0].series, meses: somaMeses(cms.map((c) => c.meses), ["pago", "vencido", "aberto", "custo"]) } : null;
  const rm = rms.length ? { meses: somaMeses(rms.map((c) => c.meses), ["recebido", "firme", "assinado", "assinar", "estimativa"]),
    total: { recebido: r2(rms.reduce((t, c) => t + (Number((c.total || {}).recebido) || 0), 0)) }, marcos: [] } : null;
  let fc = null;
  if (fcs.length) {
    const CL = ["custoRealizado", "custoARealizar", "recebido", "recebimentoPrevisto", "resultado"];
    let acum = 0;
    const linhas = somaMeses(fcs.map((c) => c.linhas), CL).map((l) => { acum = r2(acum + (l.resultado || 0)); return { ...l, acumulado: acum }; });
    const total = {};
    for (const c of fcs) somaCampos(total, c.total, CL);
    fc = { mesHoje: fcs[0].mesHoje, linhas, total };
  }
  return { ff, cm, rm, fc, contratos: [].concat(...vistas.map((v) => v.contratos || [])), nome: nome || "Módulos Futuros",
    todos: false, completo: vistas.every((v) => v.completo), futuros: true };
}
function mtVistaDoPainel(resumo, sel, obraId, hoje) {
  const r = resumo || {};
  const mods = r.modulos || [];
  if (sel === "futuros") {
    const fut = mtModulosFuturos(r, obraId, hoje);
    const v = mtSomarVistas(fut.map((m) => mtVistaDoPainel(r, m.id)), "Módulos Futuros");
    const soma = (k) => fut.reduce((t, m) => t + (Number(m[k]) || 0), 0);
    return { ...v, linha: { id: "futuros", nome: "Módulos Futuros", estimado: soma("estimado"), realizado: soma("realizado"), aPagar: soma("aPagar"),
      vendasEstimadas: soma("vendasEstimadas"), recebido: soma("recebido"), aReceber: soma("aReceber") }, modulosFuturos: fut };
  }
  if (!sel || sel === "todos") {
    return { ff: r.ff || null, cm: r.cm || null, rm: r.rm || null, fc: r.fc || null, contratos: r.contratos || [], nome: r.nome || "", todos: true, completo: true };
  }
  const pm = (r.porModulo || {})[sel] || null;
  const fm = (r.ffModulos || {})[sel] || null;
  const linha = mods.find((m) => m.id === sel) || null;
  // sem nada do módulo além da linha do quadro "Por módulo": os totais dela
  const ffDaLinha = linha ? { regime: (r.ff || {}).regime || "caixa", blocos: [], total: { estimado: Number(linha.estimado) || 0, realizado: Number(linha.realizado) || 0,
    aPagar: Number(linha.aPagar) || 0, saldo: linha.saldo != null ? Number(linha.saldo) || 0 : (Number(linha.estimado) || 0) - (Number(linha.realizado) || 0) } } : null;
  return { ff: (pm && pm.ff) || (fm && fm.ff) || ffDaLinha, cm: pm ? pm.cm || null : null, rm: pm ? pm.rm || null : null, fc: pm ? pm.fc || null : null,
    contratos: pm ? pm.contratos || [] : [], nome: (pm && pm.nome) || (fm && fm.nome) || (linha && linha.nome) || "Módulo",
    todos: false, completo: !!pm, linha, atualizadoEm: (pm && pm.atualizadoEm) || "" };
}
// A escolha que abre: o módulo do investidor, quando há números dele
function mtEscolhaInicial(resumo, obraId) {
  const r = resumo || {};
  const varios = (r.modulos || []).length > 1;
  if (!varios || !obraId) return "todos";
  return ((r.porModulo || {})[obraId] || (r.ffModulos || {})[obraId] || (r.modulos || []).some((m) => m && m.id === obraId)) ? obraId : "todos";
}

// Os números e gráficos da última prestação de contas, só para ler. Com
// vários módulos, o investidor escolhe: o empreendimento inteiro ou um
// módulo, e tudo (números, físico-financeiro, gráficos, fluxo de caixa e
// contratos) passa a ser daquele módulo. Abre no módulo dele.
function PainelDaPrestacao({ resumo, isMobile, obraId }) {
  const r = resumo || {};
  const mods = r.modulos || [];
  const varios = mods.length > 1;
  const [sel, setSel] = useState(() => mtEscolhaInicial(r, obraId));
  const futuros = varios ? mtModulosFuturos(r, obraId) : [];
  const idsFuturos = new Set(futuros.map((m) => m.id));
  const vista = mtVistaDoPainel(r, varios ? sel : "todos", obraId);
  const ff = vista.ff, cm = vista.cm;
  // recebimentos e fluxo de caixa: sempre o fluxo completo do empreendimento
  // (todos os módulos), com as linhas de chamada
  const rm = varios ? (r.rm || vista.rm) : vista.rm, fc = varios ? (r.fc || vista.fc) : vista.fc;
  const doEmpreendimento = varios && !vista.todos && !!(r.rm || r.fc);
  const marcos = (rm && rm.marcos) || [];
  const obraIdsDaVista = !varios || vista.todos ? null : (vista.futuros ? futuros.map((m) => m.id) : [sel]);
  const comp = cm && cm.regime === "competencia";
  const hoje = mtHoje();
  const ehDele = varios ? sel === obraId : !!obraId;
  const ffDestaque = ff;
  const nomeModulo = varios ? vista.nome : ((mods.find((m) => m.id === obraId) || {}).nome || r.nome || "");
  const escolher = (id) => setSel(id);
  // todo módulo do quadro pode ser escolhido (no mínimo, com os totais da linha dele)
  // realizado = pago + a pagar (o já comprado conta como realizado)
  const realDe = (m) => (Number(m && m.realizado) || 0) + (Number(m && m.aPagar) || 0);
  const temNumeros = (id) => !!((r.porModulo || {})[id] || (r.ffModulos || {})[id] || mods.some((m) => m.id === id));
  const caixa = { border: "1px solid rgba(38,36,33,0.10)", borderRadius: 12, padding: isMobile ? "12px" : "14px 16px", background: "#fff", minWidth: 0 };
  const sub = { fontSize: 13.5, fontWeight: 700, color: "#111827", marginBottom: 8 };
  const nota = { fontSize: 11.5, color: "#6b7280", marginTop: -4, marginBottom: 8, lineHeight: 1.45 };
  const pctDe = (a, b) => (b > 0.004 ? Math.round(a / b * 1000) / 10 : null);
  const legenda = (faixas, meses) => (
    <div style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: 11.5, color: "#374151", marginTop: 6 }}>
      {faixas.filter((f) => (meses || []).some((m) => Number(m[f[0]]) > 0)).map((f) => (
        <span key={f[0]}><span style={{ display: "inline-block", width: 10, height: 10, background: f[1], borderRadius: 2, marginRight: 5 }} />{f[2]}</span>
      ))}
    </div>
  );
  const num = (t, v, s, cor) => (
    <div style={{ ...caixa, padding: "10px 12px" }}>
      <div style={{ fontSize: 11.5, color: "#6b7280" }}>{t}</div>
      <div style={{ fontSize: isMobile ? 15 : 16.5, fontWeight: 700, color: cor || "#111827", marginTop: 2 }}>{v}</div>
      {s && <div style={{ fontSize: 11, color: "#6b7280", marginTop: 1 }}>{s}</div>}
    </div>
  );
  const th = { padding: "6px 8px", fontWeight: 600, color: "#fff", background: "#1e3a5f", whiteSpace: "nowrap", fontSize: 11.5 };
  const td = { padding: "5px 8px", whiteSpace: "nowrap", fontSize: 11.5, borderBottom: "1px solid #f1f5f9" };
  const fxCusto = comp ? [["custo", MT_AZUL, "Custo (competência)"]] : (typeof CP_FAIXAS !== "undefined" ? CP_FAIXAS : []);
  const fxReceb = typeof CP_FAIXAS_RECEB !== "undefined" ? CP_FAIXAS_RECEB : [];
  const reg = (x) => (x === "competencia" ? "competência" : "caixa");
  // os números do topo são da escolha (o módulo, a soma ou o empreendimento)
  const recebido = vista.rm ? (vista.rm.total || {}).recebido : (vista.linha ? vista.linha.recebido : 0);
  // o quadro "Por módulo" (no empreendimento, logo depois do físico-financeiro;
  // num módulo, embaixo, com o resto das informações do empreendimento)
  const quadroPorModulo = () => (
        <div style={caixa} data-vk-portal-modulos="1">
          <div style={sub}>Por módulo</div>
          <div style={nota}>Toque num módulo para ver todos os números dele.</div>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", minWidth: 720, borderCollapse: "collapse" }}>
              <thead><tr>{["Módulo", "% realizado", "Custo estimado", "Custo realizado", "Vendas estimadas", "Vendas recebidas", "Vendas a receber"].map((t, j) =>
                <th key={t} style={{ ...th, textAlign: j > 1 ? "right" : "left" }}>{t}</th>)}</tr></thead>
              <tbody>
                {[...mods.filter((m) => !idsFuturos.has(m.id)), ...(futuros.length ? [mtVistaDoPainel(r, "futuros", obraId).linha] : [])].map((m) => (
                  <tr key={m.id} onClick={() => { if (m.id === "futuros" || temNumeros(m.id)) escolher(m.id); }}
                    style={{ ...(m.id === obraId ? { background: "#eef5ff" } : {}), cursor: (m.id === "futuros" || temNumeros(m.id)) ? "pointer" : "default" }}>
                    <td style={{ ...td, fontWeight: m.id === obraId ? 700 : 400 }}>{m.nome}</td>
                    <td style={td}>{pctDe(realDe(m), m.estimado) != null ? mtPct(pctDe(realDe(m), m.estimado)) : "—"}</td>
                    {[m.estimado, realDe(m), m.vendasEstimadas, m.recebido, m.aReceber].map((v, j) => <td key={j} style={{ ...td, textAlign: "right" }}>{mtBRL(v)}</td>)}
                  </tr>
                ))}
                <tr style={{ background: "#f6f8fb" }}>
                  <td style={{ ...td, fontWeight: 700 }}>Empreendimento</td>
                  <td style={{ ...td, fontWeight: 700 }}>{(() => { const e = mods.reduce((t, m) => t + m.estimado, 0), q = mods.reduce((t, m) => t + realDe(m), 0); return pctDe(q, e) != null ? mtPct(pctDe(q, e)) : "—"; })()}</td>
                  {["estimado", "realizado", "vendasEstimadas", "recebido", "aReceber"].map((k) => <td key={k} style={{ ...td, textAlign: "right", fontWeight: 700 }}>{mtBRL(mods.reduce((t, m) => t + (k === "realizado" ? realDe(m) : (Number(m[k]) || 0)), 0))}</td>)}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
  );
  const chip = (ativo) => ({ border: `1px solid ${ativo ? MT_AZUL : "#d1d5db"}`, background: ativo ? MT_AZUL : "#fff", color: ativo ? "#fff" : "#111827",
    borderRadius: 999, padding: "6px 14px", fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" });
  return (
    <div style={{ display: "grid", gap: 12 }} data-vk-painel-prestacao="1">
      {varios && (
        <div data-vk-portal-escolha="1" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <span style={{ fontSize: 12.5, color: "#4b5563", marginRight: 2 }}>Ver os números de</span>
          <button type="button" data-vk-portal-ver="todos" style={chip(sel === "todos")} onClick={() => escolher("todos")}>Empreendimento</button>
          {mods.filter((m) => temNumeros(m.id) && !idsFuturos.has(m.id)).map((m) => (
            <button key={m.id} type="button" data-vk-portal-ver={m.id} style={chip(sel === m.id)} onClick={() => escolher(m.id)}>
              {m.nome}
            </button>
          ))}
          {futuros.length > 0 && (
            <button type="button" data-vk-portal-ver="futuros" style={chip(sel === "futuros")} onClick={() => escolher("futuros")}
              title={futuros.map((m) => m.nome).join(", ")}>Módulos Futuros</button>
          )}
        </div>
      )}
      {varios && vista.futuros && (
        <div style={{ fontSize: 12, color: "#4b5563" }}>Somados: {futuros.map((m) => m.nome).join(", ")}.</div>
      )}
      {varios && !vista.todos && !vista.completo && (
        <div style={{ fontSize: 12, color: "#92400e", background: "#fffbeb", border: "1px solid #fde68a", borderRadius: 10, padding: "8px 12px" }}>
          Desta prestação de contas há, {vista.futuros ? "desses módulos" : "do módulo"}, só o resumo{(r.ffModulos || {})[sel] ? " e o físico-financeiro" : ""}. Os gráficos e o fluxo de caixa {vista.futuros ? "deles" : "do módulo"} aparecem a partir da próxima prestação gerada.
        </div>
      )}
      {varios && !vista.todos && vista.atualizadoEm && (
        <div style={{ fontSize: 12, color: "#4b5563" }}>Números deste módulo atualizados em {mtDataBR(vista.atualizadoEm)}.</div>
      )}
      {ff && (
        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "repeat(4, minmax(0, 1fr))", gap: 10 }}>
          {num(varios ? (vista.todos ? "Custo estimado (empreendimento)" : `Custo estimado (${nomeModulo})`) : "Custo estimado da obra", mtBRL(ff.total.estimado))}
          {(() => { const rl = (Number(ff.total.realizado) || 0) + (Number(ff.total.aPagar) || 0);
            return num("Custo realizado", mtBRL(rl), pctDe(rl, ff.total.estimado) != null ? `${mtPct(pctDe(rl, ff.total.estimado))} do estimado` : ""); })()}
          {(vista.rm || vista.linha) && num("Vendas recebidas", mtBRL(recebido))}
          {vista.fc && vista.fc.total && num("Resultado projetado", mtBRL(vista.fc.total.resultado), "", vista.fc.total.resultado < 0 ? "#b91c1c" : "#166534")}
        </div>
      )}

      {ffDestaque && (
        <div style={{ ...caixa, border: `1.5px solid ${MT_AZUL}` }} data-vk-portal-ff-modulo="1">
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 4 }}>
            <span style={{ ...sub, marginBottom: 0 }}>Físico-financeiro{nomeModulo ? ` — ${nomeModulo}` : ""}</span>
            {ehDele && <span style={{ fontSize: 11, fontWeight: 700, color: MT_AZUL, background: "#eef5ff", borderRadius: 999, padding: "2px 8px" }}>onde está o seu investimento</span>}
          </div>
          <div style={nota}>Quanto do custo estimado já foi realizado, conta a conta. Realizado = pago + a pagar (o que já foi comprado).</div>
          <FisicoFinanceiroDoPortal key={String(sel)} ff={ffDestaque} isMobile={isMobile} notas={r.notas || []} estEtapas={r.estEtapas || []} obraIds={obraIdsDaVista} />
        </div>
      )}

      {varios && vista.todos && quadroPorModulo()}

      {cm && typeof GraficoFluxoMensal === "function" && (
        <div style={caixa}>
          <div style={sub}>{comp ? "Custos mês a mês (competência)" : "Custos mês a mês"}</div>
          {comp && <div style={nota}>Cada custo no mês em que a compra foi feita.</div>}
          <GraficoFluxoMensal fluxo={{ meses: cm.meses }} hojeIso={hoje} series={cm.series} faixas={fxCusto} uid={"inv-cm-" + String(sel).replace(/[^a-z0-9]/gi, "")} />
          {legenda(fxCusto, cm.meses)}
        </div>
      )}
      {rm && typeof GraficoFluxoMensal === "function" && (
        <div style={caixa}>
          <div style={sub}>Recebimentos mês a mês{doEmpreendimento ? " — empreendimento (todos os módulos)" : ""}</div>
          <div style={nota}>Contratos realizados e vendas estimadas, baseadas na procura e nos novos cadastros de clientes.</div>
          <GraficoFluxoMensal fluxo={{ meses: rm.meses }} hojeIso={hoje} faixas={fxReceb} marcos={marcos} uid="inv-rm" />
          {legenda(fxReceb, rm.meses)}
        </div>
      )}
      {fc && typeof GraficoSaldoAcumulado === "function" && (
        <div style={caixa}>
          <div style={sub}>Fluxo de caixa livre{doEmpreendimento ? " — empreendimento (todos os módulos)" : ""}</div>
          <div style={nota}>Barras: o resultado de cada mês. Linha: o saldo acumulado {varios || vista.todos ? "do empreendimento" : "da obra"} — a dinâmica entre os períodos de investimento e de vendas.</div>
          <div style={{ overflowX: "auto" }}><GraficoSaldoAcumulado linhas={fc.linhas} mesHoje={fc.mesHoje} marcos={marcos} /></div>
          <details style={{ marginTop: 10 }}>
            <summary style={{ cursor: "pointer", fontSize: 12.5, fontWeight: 600, color: "#374151" }}>Ver mês a mês</summary>
            <div style={{ overflowX: "auto", marginTop: 8 }}>
              <table style={{ width: "100%", minWidth: 760, borderCollapse: "collapse" }}>
                <thead><tr>{["Mês", "Custo realizado", "Custo a realizar", "Recebido", "A receber previsto", "Resultado do mês", "Acumulado"].map((t, j) =>
                  <th key={t} style={{ ...th, textAlign: j ? "right" : "left" }}>{t}</th>)}</tr></thead>
                <tbody>
                  {fc.linhas.map((l) => (
                    <tr key={l.chave}>
                      <td style={{ ...td, fontWeight: l.chave === fc.mesHoje ? 700 : 400 }}>{l.rotulo}</td>
                      {[l.custoRealizado, l.custoARealizar, l.recebido, l.recebimentoPrevisto].map((v, j) => <td key={j} style={{ ...td, textAlign: "right" }}>{Math.abs(v) > 0.004 ? mtBRL(v) : "—"}</td>)}
                      <td style={{ ...td, textAlign: "right", color: l.resultado < 0 ? "#b91c1c" : "#111827" }}>{l.resultado < 0 ? "-" : ""}{mtBRL(Math.abs(l.resultado))}</td>
                      <td style={{ ...td, textAlign: "right", fontWeight: 600, color: l.acumulado < 0 ? "#b91c1c" : "#166534" }}>{l.acumulado < 0 ? "-" : ""}{mtBRL(Math.abs(l.acumulado))}</td>
                    </tr>
                  ))}
                  {fc.total && fc.total.custoRealizado != null && (
                    <tr style={{ background: "#f6f8fb" }}>
                      <td style={{ ...td, fontWeight: 700 }}>Total</td>
                      {[fc.total.custoRealizado, fc.total.custoARealizar, fc.total.recebido, fc.total.recebimentoPrevisto].map((v, j) => <td key={j} style={{ ...td, textAlign: "right", fontWeight: 700 }}>{mtBRL(v)}</td>)}
                      <td style={{ ...td, textAlign: "right", fontWeight: 700 }}>{fc.total.resultado < 0 ? "-" : ""}{mtBRL(Math.abs(fc.total.resultado))}</td>
                      <td style={td}></td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </details>
        </div>
      )}

      {(vista.contratos || []).length > 0 && (
        <div style={caixa} data-vk-portal-contratos="1">
          <div style={sub}>Vendas com contrato</div>
          <div style={nota}>Unidades vendidas, com o comprador pagando. Valor do contrato = venda − desconto + juros + documentação.</div>
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(2, minmax(0, 1fr))", gap: 10 }}>
            {vista.contratos.map((c, k) => {
              const f = c.total > 0 ? Math.max(0, Math.min(1, c.recebido / c.total)) : 0;
              return (
                <div key={k} style={{ border: "1px solid #e5e7eb", borderRadius: 10, padding: "10px 12px", display: "grid", gap: 6 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                    <span style={{ fontWeight: 700, fontSize: 13.5 }}>{c.unidade || "Unidade"}{c.pendente ? <span style={{ fontSize: 11, fontWeight: 600, color: "#b45309", marginLeft: 6 }}>contrato a assinar</span> : null}</span>
                    <span style={{ fontWeight: 700, fontSize: 13.5 }}>{mtBRL(c.total)}</span>
                  </div>
                  <div style={{ height: 8, background: "#eef2f7", borderRadius: 99, overflow: "hidden" }}><div style={{ width: `${(f * 100).toFixed(1)}%`, height: "100%", background: MT_AZUL }} /></div>
                  <div style={{ fontSize: 12, color: "#4b5563" }}>recebido {mtBRL(c.recebido)} · a receber {mtBRL(c.aReceber)}{c.financiamento > 0.004 ? ` · financiamento ${mtBRL(c.financiamento)}${c.financiamentoEm ? ` previsto para ${mtDataBR(c.financiamentoEm).slice(3)}` : ""}` : ""}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {varios && !vista.todos && (
        <div style={{ fontSize: 14, fontWeight: 700, color: "#111827", marginTop: 8, paddingTop: 12, borderTop: "1px solid #e5e7eb" }} data-vk-portal-do-empreendimento="1">
          {String(r.nome || "Empreendimento").replace(/\s+—\s+todos os módulos$/i, "")}
        </div>
      )}
      {varios && !vista.todos && quadroPorModulo()}
      {r.procura && r.procura.total > 0 && (
        <div style={caixa} data-vk-portal-procura="1">
          <div style={sub}>Procura</div>
          <div style={nota}>Cadastros de interessados pelo site{r.procura.de ? `, de ${mtDataBR(r.procura.de)} a ${mtDataBR(r.procura.ate)}` : ""}.</div>
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "repeat(4, minmax(0, 1fr))", gap: 10 }}>
            {num("Cadastros", String(r.procura.total))}
            {num("Últimos 7 dias", String(r.procura.ultimos7))}
            {(r.procura.porStatus || []).filter((x) => x.n > 0).slice(0, 2).map((x) => <div key={x.status} style={{ display: "grid" }}>{num(x.status, String(x.n))}</div>)}
          </div>
          {(r.procura.serie || []).length > 0 && typeof GraficoProcura === "function" && (
            <div style={{ marginTop: 12 }}><GraficoProcura resumo={r.procura} /></div>
          )}
        </div>
      )}
      <div style={{ fontSize: 11.5, color: "#6b7280" }}>Despesas no regime de {reg((r.param || {}).despesa)}, entradas no regime de {reg((r.param || {}).entrada)}. {(r.notas || []).length ? "Clique numa conta ou etapa do físico-financeiro para ver as notas e baixar os papéis." : "A lista das notas e os comprovantes estão no PDF da prestação de contas."}</div>
    </div>
  );
}

// Os dados do contrato que o próprio investidor completa no portal
// (tudo o que o contrato e a nota pedem dele: com isto preenchido, os dois
// saem sem linha em branco da parte do MUTUANTE)
// CPF com os dígitos conferidos; a máscara vai sendo posta enquanto digita
function mtCpfValido(v) {
  const d = String(v || "").replace(/\D/g, "");
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const dv = (n) => { let t = 0; for (let k = 0; k < n; k++) t += Number(d[k]) * (n + 1 - k); const r = (t * 10) % 11; return r === 10 ? 0 : r; };
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10]);
}
function mtMascaraCpf(v) {
  const d = String(v || "").replace(/\D/g, "").slice(0, 11);
  return d.length > 9 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : d.length > 6 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}` : d.length > 3 ? `${d.slice(0, 3)}.${d.slice(3)}` : d;
}
function mtMascaraTelefone(v) {
  const d = String(v || "").replace(/\D/g, "").slice(0, 11);
  if (!d) return "";
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}
function mtMascaraCep(v) {
  const d = String(v || "").replace(/\D/g, "").slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}
// RG no formato 00.000.000-0 (o dígito pode ser X); o órgão emissor vai à parte
function mtMascaraRg(v) {
  const t = String(v || "").toUpperCase().replace(/[^0-9X]/g, "");
  const d = t.replace(/X(?=.)/g, "").slice(0, 9);
  if (d.length <= 2) return d;
  if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`;
  if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}-${d.slice(8)}`;
}
function mtPartesDoRg(rg) {
  const m = /^\s*([\dXx.\-]+)\s*(.*)$/.exec(String(rg || ""));
  return m ? { numero: mtMascaraRg(m[1]), orgao: m[2].trim() } : { numero: "", orgao: String(rg || "").trim() };
}
function mtRgDasPartes(numero, orgao) { return [String(numero || "").trim(), String(orgao || "").trim()].filter(Boolean).join(" "); }
// O endereço do contrato, montado das partes (o CEP puxa rua, bairro, cidade e UF)
function mtEnderecoDasPartes(p) {
  const x = p || {}, t = (v) => String(v || "").trim();
  const rua = [t(x.rua), t(x.numero)].filter(Boolean).join(", ");
  const cidade = [t(x.cidade), t(x.uf)].filter(Boolean).join("/");
  return [rua, t(x.complemento), t(x.bairro), cidade, t(x.cep) ? `CEP ${t(x.cep)}` : ""].filter(Boolean).join(", ");
}
const MT_DADOS_DO_INVESTIDOR = [["nome", "nome completo"], ["cpf", "CPF"], ["nacionalidade", "nacionalidade"], ["estadoCivil", "estado civil"], ["profissao", "profissão"],
  ["rg", "RG"], ["endereco", "endereço"], ["telefone", "telefone"], ["email", "e-mail"],
  ["contaDevolucao.banco", "banco"], ["contaDevolucao.agencia", "agência"], ["contaDevolucao.conta", "conta"]];
// Os campos que o investidor completa, no cadastro (o escritório traz do
// servidor os que ele gravou depois que a tela abriu)
const MT_CAMPOS_DO_PORTAL = ["nome", "cpf", "enderecoPartes", "nacionalidade", "estadoCivil", "profissao", "rg", "endereco", "telefone", "email", "contaDevolucao", "valor", "valorPeloInvestidorEm", "dadosDoInvestidorEm"];
function mtComDadosDoPortal(local, doServidor) {
  const l = local || {}, srv = doServidor || {};
  if (!srv.dadosDoInvestidorEm || String(srv.dadosDoInvestidorEm) <= String(l.dadosDoInvestidorEm || "")) return l;
  const r = { ...l };
  for (const k of MT_CAMPOS_DO_PORTAL) if (srv[k] !== undefined) r[k] = k === "contaDevolucao" ? { ...(l.contaDevolucao || {}), ...srv[k] } : srv[k];
  // mudou os dados depois de aprovar: a aprovação saiu no servidor
  if (!srv.aprovacao) delete r.aprovacao;
  return r;
}
// A aprovação (ou a recusa) do contrato e o depósito informado, gravados
// pelo investidor no portal: o mais novo do servidor entra na tela.
function mtComAcoesDoPortal(local, doServidor) {
  const l = local || {}, srv = doServidor || {};
  const novo = (x, y) => String(x || "") > String(y || "");
  let r = l;
  const c = () => (r === l ? (r = { ...l }) : r);
  // o que o escritório desfez depois (Desfazer aprovação / depósito) não volta
  const maior = (...v) => v.map((x) => String(x || "")).sort().pop();
  if (novo(srv.aprovacao && srv.aprovacao.em, maior(l.aprovacao && l.aprovacao.em, l.aprovacaoDesfeitaEm))) { c(); r.aprovacao = srv.aprovacao; r.aprovacoes = srv.aprovacoes; }
  if (novo(srv.deposito && srv.deposito.informadoEm, maior(l.deposito && l.deposito.informadoEm, l.depositoDesfeitoEm))) {
    c(); r.deposito = srv.deposito;
    r.documentos = (l.documentos || []).filter((x) => x && x.tipo !== "deposito").concat((srv.documentos || []).filter((x) => x && x.tipo === "deposito"));
  }
  return r;
}
// o investidor gravou dados no portal depois da última vez que o escritório abriu o contrato
function mtDadosNovos(inv) {
  const i = inv || {};
  return !!i.dadosDoInvestidorEm && String(i.dadosDoInvestidorEm) > String(i.dadosVistosEm || "");
}
function mtDadosQueFaltam(inv) {
  const i = inv || {};
  const val = (k) => k.split(".").reduce((o, p) => (o && o[p] != null ? o[p] : ""), i);
  return MT_DADOS_DO_INVESTIDOR.filter(([k]) => !String(val(k)).trim()).map(([, nome]) => nome);
}

// O link curto do papel ("…/api/arquivos/abrir?t=…") baixa com "&baixar=1"
function mtLinkParaBaixar(url) {
  const u = String(url || "");
  return /\/api\/arquivos\/abrir\?/.test(u) ? u + "&baixar=1" : u;
}

// ── O portal do investidor (login perfil "investidor") ─────────
function PortalInvestidor({ usuario, onLogout, isMobile, carregar, visualizacao }) {
  const [estado, setEstado] = useState({ carregando: true, erro: "", dados: null });
  const [meusDados, setMeusDados] = useState(null); // { nacionalidade, …, banco, agencia, conta, gravando, erro }
  const [dadosSalvos, setDadosSalvos] = useState(false); // acabou de completar: avisa que o contrato já sai com eles
  const [corrigindo, setCorrigindo] = useState(false);   // aprovou e quer mudar os dados (desfaz a aprovação ao salvar)
  const [recusa, setRecusa] = useState(null);            // { texto, enviando, erro } — "Não aprovo"
  const [aprovando, setAprovando] = useState(false);
  const [erroAprovar, setErroAprovar] = useState("");
  const [deposito, setDeposito] = useState(null);        // { data, arquivo, enviando, erro }
  const [copiado, setCopiado] = useState("");
  const [cepBusca, setCepBusca] = useState(""); // "" | "buscando" | "nao" — o CEP puxando o endereço
  const [fotoAberta, setFotoAberta] = useState(null);
  const [pdfAberto, setPdfAberto] = useState(null); // { titulo, url }
  const ler = () => {
    setEstado({ carregando: true, erro: "", dados: null });
    const busca = carregar ? carregar() : api.investidor.portal();
    Promise.resolve(busca).then((d) => setEstado({ carregando: false, erro: "", dados: d }))
      .catch((e) => setEstado({ carregando: false, erro: (e && e.message) || "Não consegui carregar o portal.", dados: null }));
  };
  useEffect(() => { ler(); }, []);
  // depois de enviar algo: relê sem apagar a tela (os papéis vêm com o link novo)
  const releQuieto = () => Promise.resolve(carregar ? carregar() : api.investidor.portal())
    .then((n) => setEstado((e) => ({ ...e, dados: n }))).catch(() => {});
  const hoje = mtHoje();
  const d = estado.dados;
  const inv = d ? d.investidor || {} : {};
  const r = d ? mutuoResumo(inv, hoje) : null;
  // o contrato sai com a conta do escritório para o depósito
  const cfgPortal = d ? { ...(d.mutuoConfig || {}), ...(d.contaDeposito ? { contaDeposito: d.contaDeposito } : {}) } : null;
  const base = { minHeight: "100vh", background: "#fafafb", fontFamily: "'Inter', system-ui, -apple-system, sans-serif", color: "#111827" };
  const pad = isMobile ? "16px" : "24px 28px";
  const card = { background: "#fff", border: "1px solid rgba(38,36,33,0.12)", borderRadius: 14, padding: isMobile ? 14 : 18 };
  const h2 = { fontSize: 14, fontWeight: 700, margin: "0 0 10px" };
  const btn = { background: "#fff", color: "#111827", border: "1px solid #d1d5db", borderRadius: 10, padding: "7px 14px", fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", textDecoration: "none", display: "inline-flex", alignItems: "center" };
  const btnP = { ...btn, background: MT_AZUL, color: "#fff", borderColor: MT_AZUL };
  const tile = (t, v, s, destaque) => (
    <div style={{ ...card, padding: "12px 14px" }}>
      <div style={{ fontSize: 12, color: "#4b5563" }}>{t}</div>
      <div style={{ fontSize: isMobile ? 16 : 18, fontWeight: 700, color: destaque || "#111827", marginTop: 2 }}>{v}</div>
      {s && <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 2 }}>{s}</div>}
    </div>
  );
  const baixar = async (qual) => {
    try { await baixarDocumentoDoMutuo(qual, inv, cfgPortal); }
    catch (e) { if (typeof dialogo !== "undefined") dialogo.alertar({ titulo: "O PDF não saiu", mensagem: (e && e.message) || "Tente de novo.", tipo: "aviso" }); }
  };
  const nomeDoc = { contrato: "Contrato assinado", nota: "Nota promissória assinada", comprovante: "Comprovante", deposito: "Comprovante do seu depósito" };

  // Os dados dele, o contrato e a nota lado a lado: o que ele digita já sai
  // no contrato e na nota (como as peças do condomínio). Com o contrato
  // assinado anexado, fica só a leitura; o valor, até o crédito entrar.
  const secaoContrato = () => {
    const travado = (d.documentos || []).some((a) => a && a.tipo === "contrato");
    const valorAberto = !travado && !mtIso(inv.dataCredito);
    const cd = inv.contaDevolucao || {};
    const f = meusDados || { valor: mtValor(inv.valor) > 0 ? mtValor(inv.valor).toFixed(2).replace(".", ",") : "",
      nome: inv.nome || "", cpf: mtMascaraCpf(inv.cpf || ""),
      rgNum: mtPartesDoRg(inv.rg).numero, rgOrgao: mtPartesDoRg(inv.rg).orgao,
      // sem as partes gravadas (cadastro antigo), o endereço inteiro fica na rua até ele buscar o CEP
      // as partes só valem se ainda montam o endereço gravado (o escritório pode ter mudado o texto no Editar)
      ...(inv.enderecoPartes && mtEnderecoDasPartes(inv.enderecoPartes) === String(inv.endereco || "") ? { cep: inv.enderecoPartes.cep || "", rua: inv.enderecoPartes.rua || "", numero: inv.enderecoPartes.numero || "",
        complemento: inv.enderecoPartes.complemento || "", bairro: inv.enderecoPartes.bairro || "", cidade: inv.enderecoPartes.cidade || "", uf: inv.enderecoPartes.uf || "" }
        : { cep: "", rua: inv.endereco || "", numero: "", complemento: "", bairro: "", cidade: "", uf: "" }),
      nacionalidade: inv.nacionalidade || "", estadoCivil: inv.estadoCivil || "", profissao: inv.profissao || "",
      rg: inv.rg || "", endereco: inv.endereco || "", telefone: mtMascaraTelefone(inv.telefone || ""), email: inv.email || (usuario && usuario.email) || "",
      banco: cd.banco || "", agencia: cd.agencia || "", conta: cd.conta || "", erro: "" };
    const enderecoF = mtEnderecoDasPartes(f);
    const previa = travado ? inv : { ...inv, nome: f.nome || inv.nome, cpf: f.cpf, nacionalidade: f.nacionalidade, estadoCivil: f.estadoCivil, profissao: f.profissao, rg: mtRgDasPartes(f.rgNum, f.rgOrgao),
      endereco: enderecoF, telefone: f.telefone, email: f.email, valor: valorAberto ? f.valor : inv.valor,
      contaDevolucao: { ...cd, banco: f.banco, agencia: f.agencia, conta: f.conta } };
    const MASCARA = { cpf: mtMascaraCpf, telefone: mtMascaraTelefone, cep: mtMascaraCep, rgNum: mtMascaraRg,
      uf: (v) => String(v || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 2),
      agencia: (v) => String(v || "").replace(/[^\dXx-]/g, "").slice(0, 8), conta: (v) => String(v || "").replace(/[^\dXx-]/g, "").slice(0, 16) };
    const muda = (k) => (e) => {
      const v0 = e && e.target ? e.target.value : e;
      const v = MASCARA[k] ? MASCARA[k](v0) : v0;
      const novo = { ...f, [k]: v, erro: "" };
      setMeusDados(novo); setDadosSalvos(false);
      // CEP completo: puxa rua, bairro, cidade e UF
      if (k === "cep" && v.replace(/\D/g, "").length === 8 && v !== f.cep) {
        setCepBusca("buscando");
        fetch(`https://viacep.com.br/ws/${v.replace(/\D/g, "")}/json/`).then((r) => r.json()).then((j) => {
          if (!j || j.erro) { setCepBusca("nao"); return; }
          setCepBusca("");
          setMeusDados((cur) => { const c = cur || novo; return { ...c, rua: j.logradouro || (c.rua === (inv.endereco || "") ? "" : c.rua), bairro: j.bairro || c.bairro, cidade: j.localidade || c.cidade, uf: j.uf || c.uf }; });
        }).catch(() => setCepBusca("nao"));
      } else if (k === "cep") setCepBusca("");
    };
    const rot = { fontSize: 11, fontWeight: 600, color: "#4b5563", textTransform: "uppercase", letterSpacing: 0.4 };
    const inp = { width: "100%", boxSizing: "border-box", padding: "9px 11px", borderRadius: 10, border: "1px solid #d1d5db", fontSize: 13.5, fontFamily: "inherit", background: "#fff" };
    const campo = (k, titulo, ph) => (
      <label style={{ display: "grid", gap: 4, minWidth: 0 }}><span style={rot}>{titulo}</span>
        <input data-vk-meus-dados={k} style={inp} value={f[k]} placeholder={ph} onChange={muda(k)} disabled={f.gravando || fechadoPorAprovar}
          inputMode={["cpf", "cep"].includes(k) ? "numeric" : k === "telefone" ? "tel" : k === "email" ? "email" : undefined}
          autoComplete={{ nome: "name", cep: "postal-code", telefone: "tel", email: "email" }[k]} /></label>
    );
    const valorNum = mtCent(mtValor(f.valor));
    // aprovado: os dados ficam como foram aprovados; "Corrigir meus dados" reabre
    const aprovado = !!(inv.aprovacao && inv.aprovacao.status === "aprovado");
    const fechadoPorAprovar = aprovado && !corrigindo;
    // dados gravados e completos, sem mudança por salvar: pode aprovar
    const cdG = inv.contaDevolucao || {};
    const gravadoCompleto = !meusDados && ["cpf", "rg", "endereco", "telefone"].every((k) => String(inv[k] || "").trim())
      && ["banco", "agencia", "conta"].every((k) => String(cdG[k] || "").trim()) && mtValor(inv.valor) > 0;
    const aprovar = async (sim, mensagem) => {
      if (visualizacao) return;
      setErroAprovar("");
      if (sim) setAprovando(true); else setRecusa((x) => x && ({ ...x, enviando: true, erro: "" }));
      try {
        const res = await api.investidor.aprovacao(sim ? { aprovado: true } : { aprovado: false, mensagem });
        setEstado((e) => ({ ...e, dados: { ...e.dados, investidor: { ...(e.dados.investidor || {}), ...((res && res.investidor) || {}) } } }));
        setRecusa(null);
      } catch (e) {
        if (sim) setErroAprovar((e && e.message) || "Não consegui registrar. Tente de novo.");
        else setRecusa((x) => x && ({ ...x, enviando: false, erro: (e && e.message) || "Não consegui enviar. Tente de novo." }));
      } finally { setAprovando(false); }
    };
    const salvar = async () => {
      if (visualizacao) return;
      const comoGrava = { ...f, rg: mtRgDasPartes(f.rgNum, f.rgOrgao), endereco: enderecoF };
      const faltou = MT_DADOS_DO_INVESTIDOR.filter(([k]) => k !== "rg" && k !== "endereco").map(([k, n]) => [k.replace("contaDevolucao.", ""), n])
        .filter(([k]) => !String(comoGrava[k] || "").trim()).map(([, n]) => n);
      if (!String(f.rgNum || "").trim()) faltou.push("RG");
      if (!String(f.rgOrgao || "").trim()) faltou.push("órgão emissor do RG");
      for (const [k, n] of [["cep", "CEP"], ["rua", "rua"], ["numero", "número"], ["bairro", "bairro"], ["cidade", "cidade"], ["uf", "UF"]]) if (!String(f[k] || "").trim()) faltou.push(n);
      if (valorAberto && !(valorNum > 0)) faltou.unshift("valor do investimento");
      if (faltou.length) { setMeusDados({ ...f, erro: "Preencha: " + faltou.join(", ") + "." }); return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(f.email).trim())) { setMeusDados({ ...f, erro: "Confira o e-mail." }); return; }
      if (String(f.nome || "").trim().split(/\s+/).length < 2) { setMeusDados({ ...f, erro: "Digite o nome completo." }); return; }
      if (!mtCpfValido(f.cpf)) { setMeusDados({ ...f, erro: "CPF inválido. Confira os números." }); return; }
      if (String(f.cep).replace(/\D/g, "").length !== 8) { setMeusDados({ ...f, erro: "Confira o CEP." }); return; }
      if (String(f.telefone).replace(/\D/g, "").length < 10) { setMeusDados({ ...f, erro: "Confira o telefone com DDD." }); return; }
      setMeusDados({ ...f, gravando: true, erro: "" });
      try {
        const res = await api.investidor.dados({ nome: String(f.nome || "").trim(), cpf: f.cpf, nacionalidade: f.nacionalidade, estadoCivil: f.estadoCivil, profissao: f.profissao,
          rg: mtRgDasPartes(f.rgNum, f.rgOrgao), endereco: enderecoF, telefone: f.telefone,
          enderecoPartes: { cep: f.cep, rua: f.rua, numero: f.numero, complemento: f.complemento, bairro: f.bairro, cidade: f.cidade, uf: f.uf }, email: f.email, contaDevolucao: { banco: f.banco, agencia: f.agencia, conta: f.conta },
          ...(valorAberto ? { valor: valorNum } : {}) });
        setEstado((e) => ({ ...e, dados: { ...e.dados, investidor: { ...(e.dados.investidor || {}), ...((res && res.investidor) || {}) } } }));
        setMeusDados(null);
        setDadosSalvos(true);
        setCorrigindo(false);
      } catch (e) { setMeusDados({ ...f, gravando: false, erro: (e && e.message) || "Não consegui salvar. Tente de novo." }); }
    };
    return (
      <div style={{ ...card, ...(travado ? {} : { border: `1.5px solid ${MT_AZUL}` }) }} data-vk-portal-contrato-secao="1">
        <h2 style={{ ...h2, marginBottom: 4 }}>{travado ? "Contrato e nota promissória" : "Seus dados, o contrato e a nota promissória"}</h2>
        <div style={{ fontSize: 12.5, color: "#4b5563", marginBottom: 12, lineHeight: 1.5 }}>
          {travado ? "O contrato e a nota com os seus dados. A via que vale é a assinada, abaixo."
            : "Preencha os seus dados: o contrato e a nota promissória mudam enquanto você digita. O que ainda falta aparece em amarelo. Depois, baixe em PDF ou Word."}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: isMobile || travado ? "1fr" : "minmax(250px, 300px) minmax(0, 1fr)", gap: 16, alignItems: "start" }}>
          {!travado && (
            <div data-vk-portal-meus-dados="1" style={{ display: "grid", gap: 10, minWidth: 0 }}>
              {valorAberto && (
                <label style={{ display: "grid", gap: 4, minWidth: 0 }}><span style={rot}>Valor que vou investir (R$)</span>
                  {typeof CampoValorBR === "function"
                    ? <CampoValorBR casas data-vk-meus-dados="valor" style={inp} valor={f.valor} placeholder="Digite o valor" aoMudar={(v) => muda("valor")(v)} disabled={f.gravando || fechadoPorAprovar} />
                    : <input data-vk-meus-dados="valor" style={inp} inputMode="decimal" value={f.valor} placeholder="Digite o valor" onChange={muda("valor")} disabled={f.gravando || fechadoPorAprovar} />}
                  <span style={{ fontSize: 11.5, color: "#6b7280" }}>{valorNum > 0 ? `No resgate: ${mtBRL(mtCent(valorNum * (1 + MUTUO_REMUNERACAO / 100)))} (o valor + 15%)` : "No resgate você recebe o valor + 15%."}</span>
                </label>
              )}
              {campo("nome", "Nome completo", "Digite o nome completo")}
              {campo("cpf", "CPF", "Digite o CPF")}
              {campo("nacionalidade", "Nacionalidade", "Digite a nacionalidade")}
              {campo("estadoCivil", "Estado civil", "Digite o estado civil")}
              {campo("profissao", "Profissão", "Digite a profissão")}
              <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: 10 }}>
                {campo("rgNum", "RG", "Digite o RG")}
                {campo("rgOrgao", "Órgão emissor", "Digite o órgão/UF")}
              </div>
              {campo("telefone", "Telefone", "Digite o telefone com DDD")}
              {campo("email", "E-mail", "Digite o e-mail")}
              <div style={{ fontSize: 12, fontWeight: 700, color: "#111827", marginTop: 4 }}>Endereço</div>
              <div style={{ display: "grid", gap: 4 }}>
                {campo("cep", "CEP", "Digite o CEP")}
                {cepBusca === "buscando" && <span style={{ fontSize: 11.5, color: "#6b7280" }}>Buscando o endereço…</span>}
                {cepBusca === "nao" && <span style={{ fontSize: 11.5, color: "#b45309" }}>CEP não encontrado: preencha o endereço abaixo.</span>}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 96px", gap: 10 }}>
                {campo("rua", "Rua", "Digite a rua")}
                {campo("numero", "Número", "Nº")}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                {campo("complemento", "Complemento", "Opcional")}
                {campo("bairro", "Bairro", "Digite o bairro")}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 64px", gap: 10 }}>
                {campo("cidade", "Cidade", "Digite a cidade")}
                {campo("uf", "UF", "UF")}
              </div>
              <div style={{ fontSize: 12, fontWeight: 700, color: "#111827", marginTop: 4 }}>Conta para receber o resgate</div>
              {campo("banco", "Banco", "Digite o nome do banco")}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                {campo("agencia", "Agência", "Digite a agência")}
                {campo("conta", "Conta", "Digite a conta")}
              </div>
              {f.erro && <div style={{ fontSize: 12.5, color: "#b91c1c" }}>{f.erro}</div>}
              {dadosSalvos && !aprovado && <div data-vk-portal-dados-salvos="1" style={{ fontSize: 12.5, color: "#047857" }}>Dados salvos: o contrato e a nota promissória já saem com eles.</div>}
              {!fechadoPorAprovar && (
                <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                  <button type="button" data-vk-meus-dados-salvar="1" style={{ ...btnP, opacity: visualizacao || f.gravando ? 0.6 : 1, cursor: visualizacao ? "not-allowed" : "pointer" }}
                    disabled={visualizacao || f.gravando} onClick={salvar}>{f.gravando ? "Salvando…" : "Salvar meus dados"}</button>
                  {corrigindo && <button type="button" style={btn} onClick={() => { setCorrigindo(false); setMeusDados(null); }}>Cancelar</button>}
                </div>
              )}
              {corrigindo && <div style={{ fontSize: 12, color: "#92400e", lineHeight: 1.5 }}>Ao salvar uma mudança, o contrato muda e você aprova de novo.</div>}
              {visualizacao && <span data-vk-portal-teste="1" style={{ fontSize: 12, color: "#92400e" }}>Visualização do escritório: pode digitar para testar o contrato e a nota — nada é salvo; só o investidor salva e aprova por aqui.</span>}
              {/* o passo seguinte: ler e aprovar (ou dizer o que não aprova) */}
              {(gravadoCompleto || aprovado) && !corrigindo && (
                <div data-vk-portal-aprovacao="1" style={{ border: `1px solid ${aprovado ? "#a7f3d0" : MT_AZUL}`, background: aprovado ? "#ecfdf5" : "#eff6ff", borderRadius: 10, padding: 12, display: "grid", gap: 8, marginTop: 4 }}>
                  {aprovado ? (
                    <>
                      <div style={{ fontSize: 13, fontWeight: 700, color: "#047857" }}>Você aprovou o contrato e a nota em {mtDataBR(inv.aprovacao.em)}</div>
                      <div style={{ fontSize: 12.5, color: "#374151", lineHeight: 1.5 }}>O escritório vai assinar e anexar a cópia assinada aqui no portal. Agora faça o depósito: os dados da conta e o PIX estão logo abaixo.</div>
                      <button type="button" data-vk-portal-corrigir="1" style={{ ...btn, justifySelf: "start" }} disabled={visualizacao} onClick={() => setCorrigindo(true)}>Corrigir meus dados</button>
                    </>
                  ) : (
                    <>
                      <div style={{ fontSize: 13, fontWeight: 700, color: "#111827" }}>Próximo passo: leia e aprove</div>
                      <div style={{ fontSize: 12.5, color: "#374151", lineHeight: 1.5 }}>Leia o contrato de mútuo e a nota promissória ao lado (use as abas). Estando tudo certo, clique em <b>Aprovar</b>. Se algo não estiver certo, clique em <b>Não aprovo</b> e escreva o que precisa mudar: a mensagem vai para o escritório.</div>
                      {inv.aprovacao && inv.aprovacao.status === "recusado" && (
                        <div data-vk-portal-recusa-enviada="1" style={{ fontSize: 12, color: "#92400e", lineHeight: 1.5 }}>Sua mensagem foi enviada ao escritório em {mtDataBR(inv.aprovacao.em)}: “{inv.aprovacao.mensagem}”. Quando estiver ajustado, é só aprovar.</div>
                      )}
                      {erroAprovar && <div style={{ fontSize: 12, color: "#b91c1c" }}>{erroAprovar}</div>}
                      {!recusa && (
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                          <button type="button" data-vk-portal-aprovar="1" style={{ ...btnP, opacity: visualizacao || aprovando ? 0.6 : 1 }} disabled={visualizacao || aprovando} onClick={() => aprovar(true)}>{aprovando ? "Registrando…" : "Aprovar"}</button>
                          <button type="button" data-vk-portal-nao-aprovo="1" style={btn} disabled={visualizacao} onClick={() => setRecusa({ texto: "", enviando: false, erro: "" })}>Não aprovo</button>
                        </div>
                      )}
                      {recusa && (
                        <div data-vk-portal-recusa="1" style={{ display: "grid", gap: 6 }}>
                          <label style={{ display: "grid", gap: 4 }}><span style={rot}>O que você não aprova</span>
                            <textarea data-vk-portal-recusa-texto="1" rows={4} value={recusa.texto} placeholder="Escreva o que precisa mudar no contrato ou na nota"
                              onChange={(e) => setRecusa({ ...recusa, texto: e.target.value, erro: "" })}
                              style={{ ...inp, resize: "vertical", lineHeight: 1.45 }} /></label>
                          {recusa.erro && <div style={{ fontSize: 12, color: "#b91c1c" }}>{recusa.erro}</div>}
                          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                            <button type="button" data-vk-portal-recusa-enviar="1" style={{ ...btnP, opacity: recusa.enviando ? 0.6 : 1 }} disabled={recusa.enviando}
                              onClick={() => { const t = String(recusa.texto || "").trim(); if (!t) { setRecusa({ ...recusa, erro: "Escreva o que precisa mudar." }); return; } aprovar(false, t); }}>{recusa.enviando ? "Enviando…" : "Enviar ao escritório"}</button>
                            <button type="button" style={btn} onClick={() => setRecusa(null)}>Cancelar</button>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          )}
          <DocumentosDoMutuo inv={previa} cfg={cfgPortal} isMobile={isMobile} altura={isMobile ? "70vh" : 680} />
        </div>
        <div style={{ display: "grid", gap: 6, marginTop: 14 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "#111827" }}>Vias assinadas e comprovantes</div>
          {!(d.documentos || []).some((a) => a && (a.tipo === "contrato" || a.tipo === "nota")) && <div style={{ fontSize: 12.5, color: "#6b7280" }}>As vias assinadas aparecem aqui assim que o escritório anexar.</div>}
          {(d.documentos || []).map((a, k) => (
            <div key={k} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 12.5 }}>
              <span style={{ flex: "1 1 200px", minWidth: 0 }}><b style={{ fontWeight: 600 }}>{nomeDoc[a.tipo] || "Documento"}</b>
                <span style={{ color: "#6b7280" }}> · {a.nome}{a.enviadoEm ? ` · ${mtDataBR(a.enviadoEm)}` : ""}</span></span>
              <a style={btn} href={a.url} target="_blank" rel="noopener noreferrer">Abrir</a>
            </div>
          ))}
        </div>
      </div>
    );
  };
  // Depois de aprovar: a "fatura" do depósito — valor, a conta do
  // empreendimento e o PIX para copiar; feita a transferência, ele anexa o
  // comprovante. O crédito quem confirma é o escritório.
  const secaoDeposito = () => {
    const cfg = d.mutuoConfig || {};
    const ca = d.contaDeposito || {};
    const pix = { tipo: ca.pixTipo || "", chave: ca.pixChave || "" };
    const valor = mtValor(inv.valor);
    const dep = inv.deposito || null;
    const titular = String(ca.titular || cfg.mutuariaNome || MUTUO_CONFIG_PADRAO.mutuariaNome || "").trim();
    const cnpj = String(ca.cnpj || cfg.mutuariaCnpj || "").trim();
    const temConta = !!(String(ca.banco || "").trim() && String(ca.conta || "").trim());
    const copiar = (chave, texto) => {
      try { navigator.clipboard.writeText(String(texto)).then(() => { setCopiado(chave); setTimeout(() => setCopiado(""), 2000); }); } catch (e) { /* sem área de transferência */ }
    };
    const linha = (rotulo, valorTxt, chave) => (
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 13, minWidth: 0 }}>
        <span style={{ color: "#6b7280", minWidth: isMobile ? 0 : 92 }}>{rotulo}</span>
        <b style={{ fontWeight: 600, minWidth: 0, wordBreak: "break-all" }}>{valorTxt}</b>
        {chave && <button type="button" style={{ ...btn, padding: "3px 10px", fontSize: 12 }} onClick={() => copiar(chave, valorTxt)}>{copiado === chave ? "Copiado" : "Copiar"}</button>}
      </div>
    );
    const f = deposito || { data: mtHoje(), arquivo: null, enviando: false, erro: "" };
    const enviar = async () => {
      if (visualizacao) return;
      if (!f.arquivo) { setDeposito({ ...f, erro: "Anexe o comprovante da transferência." }); return; }
      setDeposito({ ...f, enviando: true, erro: "" });
      try {
        const res = await api.investidor.deposito({ arquivo: f.arquivo, data: f.data, valor });
        if (res && res.investidor) setEstado((e) => (e.dados ? { ...e, dados: { ...e.dados, investidor: { ...(e.dados.investidor || {}), ...res.investidor } } } : e));
        setDeposito(null);
        releQuieto();
      } catch (e) { setDeposito({ ...f, enviando: false, erro: (e && e.message) || "Não consegui enviar o comprovante. Tente de novo." }); }
    };
    const inp = { width: "100%", boxSizing: "border-box", padding: "9px 11px", borderRadius: 10, border: "1px solid #d1d5db", fontSize: 13.5, fontFamily: "inherit", background: "#fff" };
    return (
      <div style={{ ...card, border: `1.5px solid ${dep ? "#a7f3d0" : MT_AZUL}` }} data-vk-portal-deposito="1">
        <h2 style={{ ...h2, marginBottom: 4 }}>Depósito do investimento</h2>
        <div style={{ fontSize: 12.5, color: "#4b5563", marginBottom: 12, lineHeight: 1.5 }}>
          Transfira <b style={{ color: "#111827" }}>{mtBRL(valor)}</b> para a conta de {titular} (por transferência ou PIX). Depois, anexe aqui o comprovante.</div>
        <div style={{ display: "grid", gap: 8, marginBottom: 12 }} data-vk-portal-deposito-conta="1">
          {linha("Valor", mtBRL(valor), "valor")}
          {linha("Favorecido", titular)}
          {cnpj && linha("CNPJ", cnpj, "cnpj")}
          {temConta ? (
            <>
              {linha("Banco", ca.banco)}
              {String(ca.agencia || "").trim() && linha("Agência", ca.agencia, "agencia")}
              {linha(ca.tipoConta ? `Conta ${String(ca.tipoConta).toLowerCase()}` : "Conta", ca.conta, "conta")}
            </>
          ) : <div style={{ fontSize: 12.5, color: "#92400e" }}>O escritório ainda vai informar a conta para o depósito.</div>}
          {String(pix.chave || "").trim() && linha(`PIX${pix.tipo ? ` · ${pix.tipo}` : ""}`, String(pix.chave).trim(), "pix")}
        </div>
        {dep ? (
          <div data-vk-portal-deposito-enviado="1" style={{ fontSize: 12.5, color: "#047857", lineHeight: 1.5 }}>
            Comprovante enviado em {mtDataBR(dep.informadoEm)} ({dep.nome}) — transferência de {mtBRL(dep.valor)} em {mtDataBR(dep.data)}. O escritório confere o crédito na conta e confirma aqui.
            {!deposito && <div style={{ marginTop: 6 }}><button type="button" style={btn} disabled={visualizacao} onClick={() => setDeposito({ data: mtIso(dep.data) || mtHoje(), arquivo: null, enviando: false, erro: "" })}>Trocar comprovante</button></div>}
          </div>
        ) : null}
        {(!dep || deposito) && (
          <div style={{ display: "grid", gap: 8, gridTemplateColumns: isMobile ? "1fr" : "170px minmax(0, 1fr)", alignItems: "end", marginTop: dep ? 10 : 0 }}>
            <label style={{ display: "grid", gap: 4, minWidth: 0 }}><span style={{ fontSize: 11, fontWeight: 600, color: "#4b5563", textTransform: "uppercase", letterSpacing: 0.4 }}>Dia da transferência</span>
              <input type="date" data-vk-portal-deposito-data="1" style={inp} value={f.data} onChange={(e) => setDeposito({ ...f, data: e.target.value, erro: "" })} /></label>
            <label style={{ ...btn, justifyContent: "center", cursor: "pointer", minHeight: 38, boxSizing: "border-box" }}>
              {f.arquivo ? `Comprovante: ${f.arquivo.name}` : "Anexar o comprovante (PDF ou foto)"}
              <input type="file" data-vk-portal-deposito-arquivo="1" accept="application/pdf,image/*" style={{ display: "none" }}
                onChange={(e) => { const a = e.target.files && e.target.files[0]; e.target.value = ""; if (a) setDeposito({ ...f, arquivo: a, erro: "" }); }} />
            </label>
            {f.erro && <div style={{ fontSize: 12, color: "#b91c1c", gridColumn: "1 / -1" }}>{f.erro}</div>}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", gridColumn: "1 / -1" }}>
              <button type="button" data-vk-portal-deposito-enviar="1" style={{ ...btnP, opacity: visualizacao || f.enviando ? 0.6 : 1 }} disabled={visualizacao || f.enviando} onClick={enviar}>{f.enviando ? "Enviando…" : "Enviar comprovante"}</button>
              {dep && <button type="button" style={btn} onClick={() => setDeposito(null)}>Cancelar</button>}
            </div>
          </div>
        )}
      </div>
    );
  };
  const depositoAberto = !!(d && inv.aprovacao && inv.aprovacao.status === "aprovado" && !mtIso(inv.dataCredito));
  // até o contrato assinado ser anexado, os dados e o contrato ficam no alto
  const contratoPendente = !!(d && !(d.documentos || []).some((a) => a && a.tipo === "contrato"));


  return (
    <div data-vk-ui="1" data-vk-portal-investidor="1" style={base}>
      <div style={{ background: "#fff", borderBottom: "1px solid #e5e7eb", padding: isMobile ? "12px 16px" : "14px 28px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 700 }}>Portal do investidor</div>
          <div style={{ fontSize: 12, color: "#4b5563", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {d ? [d.empreendimento, d.modulo].filter(Boolean).join(" · ") : (usuario && usuario.empresa_nome) || ""}</div>
        </div>
        <button onClick={onLogout} style={btn}>{visualizacao ? "Fechar" : "Sair"}</button>
      </div>
      {visualizacao && (
        <div data-vk-portal-aviso-escritorio="1" style={{ background: "#fffbeb", borderBottom: "1px solid #fde68a", color: "#92400e", fontSize: 12.5, padding: isMobile ? "8px 16px" : "8px 28px" }}>
          Visualização do escritório: é exatamente o que {inv && inv.nome ? String(inv.nome).split(" ")[0] : "o investidor"} vê no portal, com os dados gravados agora.
        </div>
      )}
      <div style={{ maxWidth: 980, margin: "0 auto", padding: pad, display: "grid", gap: 16 }}>
        {estado.carregando && <div style={{ ...card, color: "#4b5563", fontSize: 13 }}>Carregando…</div>}
        {estado.erro && (
          <div style={{ ...card, fontSize: 13 }}>
            <div style={{ fontWeight: 600, marginBottom: 6 }}>Não consegui abrir o portal</div>
            <div style={{ color: "#4b5563", marginBottom: 12 }}>{estado.erro}</div>
            <button style={btnP} onClick={ler}>Tentar de novo</button>
          </div>
        )}
        {d && r && (
          <>
            <div>
              <div style={{ fontSize: isMobile ? 17 : 20, fontWeight: 700 }}>Olá, {String(inv.nome || "").split(" ")[0]}</div>
              <div style={{ fontSize: 13, color: "#4b5563", marginTop: 2 }}>Aqui estão o seu mútuo com {d.empresa || "a incorporadora"}, os números da obra e os projetos e documentos.</div>
            </div>

            {contratoPendente && secaoContrato()}
            {depositoAberto && secaoDeposito()}
            {d && mtAportes(inv).length > 0 && (
              <div data-vk-portal-aportes="1" style={{ ...card, fontSize: 12.5 }}>
                <h2 style={h2}>Meus depósitos</h2>
                <div style={{ marginBottom: 6 }}>{mtBRL(mtDepositado(inv))} depositados de {mtBRL(mtValor(inv.valor))}{mtCent(mtValor(inv.valor)) - mtDepositado(inv) >= 0.01 ? ` · faltam ${mtBRL(mtCent(mtValor(inv.valor)) - mtDepositado(inv))}` : " · completo"}</div>
                {mtAportes(inv).map((a, k) => (
                  <div key={a.id || k} style={{ display: "flex", gap: 12, color: "#374151" }}><span style={{ minWidth: 84 }}>{mtDataBR(a.data)}</span><span>{mtBRL(a.valor)}</span></div>
                ))}
                <div style={{ color: "#6b7280", marginTop: 6 }}>Cada depósito rende a partir do dia em que entrou; o prazo de 180 dias conta do primeiro depósito.</div>
              </div>
            )}
            {d && inv.creditoLancadoEm && mtIso(inv.dataCredito) && inv.deposito && !mtAportes(inv).length && (
              <div data-vk-portal-credito-ok="1" style={{ ...card, fontSize: 12.5, color: "#047857" }}>Depósito recebido: o escritório confirmou o crédito de {mtBRL(inv.valor)} em {mtDataBR(inv.dataCredito)}. O seu mútuo conta a partir desse dia.</div>
            )}

            <div style={card} data-vk-portal-investimento="1">
              <h2 style={h2}>Meu investimento</h2>
              {(() => {
                const hojeSaldo = r.situacao === "quitado" ? r.valorQuitado : r.situacao === "aguardando" ? r.valor : (mutuoQuitacaoEm(inv, r.situacao === "vencido" ? r.vencimento : hoje)).total;
                const rendido = mtCent(hojeSaldo - r.valor);
                const semValor = !(r.valor > 0);   // o investidor ainda vai informar o valor
                return (
                  <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "repeat(4, 1fr)", gap: 10 }}>
                    {tile("Valor investido", semValor ? "A definir" : mtBRL(r.valor), semValor ? "informe o valor no contrato" : r.inicio ? `saldo inicial em ${mtDataBR(r.inicio)}` : "aguardando o crédito")}
                    {tile(r.situacao === "quitado" ? "Valor recebido" : "Saldo até hoje", semValor ? "—" : mtBRL(hojeSaldo), semValor ? "rende a partir do crédito" : r.situacao === "quitado" ? `pago em ${mtDataBR(inv.quitadoEm)}` : r.situacao === "aguardando" ? "rende a partir do crédito" : `+ ${mtBRL(rendido)} em ${r.diasDecorridos} dias`, MT_AZUL)}
                    {tile("No resgate", semValor ? "—" : mtBRL(r.total), semValor ? "o valor + 15%" : `inclui ${mtBRL(r.remuneracao)} (15%)`)}
                    {tile("Data do resgate", r.vencimento ? mtDataBR(r.vencimento) : "—", r.situacao === "ativo" ? `faltam ${r.diasRestantes} dias` : MUTUO_SITUACAO[r.situacao], { quitado: "#047857", vencido: "#b91c1c" }[r.situacao])}
                  </div>
                );
              })()}
              {r.vencimento && r.valor > 0 && <div style={{ marginTop: 12 }}><GraficoDoMutuo inv={inv} hoje={hoje} isMobile={isMobile} /></div>}
              <div style={{ fontSize: 12.5, color: "#374151", marginTop: 10, lineHeight: 1.55 }}>
                Remuneração fixa de 15% sobre o valor, sem juros sobre juros, paga junto com o principal no resgate: 6 meses contados do crédito,
                prorrogáveis uma única vez por até 2 meses, sem acréscimo{r.prorrogado ? ` (este mútuo foi prorrogado: o resgate original era ${mtDataBR(r.vencimentoOriginal)})` : ""}.
                {r.inicio && !r.inicioPeloCredito ? ` Enquanto o crédito não é confirmado, o prazo conta ${mtIso(inv.dataContrato) ? "da data do contrato" : "do lançamento do investimento"}, em ${mtDataBR(r.inicio)}.` : ""}{" "}
                O saldo até hoje é o que você receberia se a incorporadora quitasse hoje: a remuneração proporcional aos dias, 15% em 180 dias.
              </div>
            </div>

            {d.prestacaoResumo && (
              <div style={card} data-vk-portal-obra="1">
                <h2 style={{ ...h2, marginBottom: 2 }}>A obra em números</h2>
                <div style={{ fontSize: 12, color: "#6b7280", marginBottom: 12 }}>
                  {d.prestacaoResumo.origem === "auto" ? "Números do empreendimento" : "Da última prestação de contas"}{d.prestacaoResumo.nome ? ` (${d.prestacaoResumo.nome})` : ""}, {d.prestacaoResumo.origem === "auto" ? "atualizados" : "gerada"} em {mtDataBR(d.prestacaoResumo.geradaEm)}.
                </div>
                <PainelDaPrestacao resumo={d.prestacaoResumo} isMobile={isMobile} obraId={inv.obraId || ""} />
              </div>
            )}

            {!contratoPendente && secaoContrato()}

            <div style={card} data-vk-portal-projetos="1">
              <h2 style={h2}>Projetos e documentos</h2>
              {(d.projetos || []).length === 0 && <div style={{ fontSize: 12.5, color: "#6b7280" }}>Os projetos e documentos do empreendimento aparecem aqui assim que o escritório publicar.</div>}
              {["Projeto", "Documento"].concat([...new Set((d.projetos || []).map((p) => p.categoria || "Projeto"))].filter((c) => c !== "Projeto" && c !== "Documento")).map((cat) => {
                const doTipo = (d.projetos || []).filter((p) => (p.categoria || "Projeto") === cat);
                if (!doTipo.length) return null;
                return (
                  <div key={cat} style={{ marginTop: 6 }}>
                    <div style={{ fontSize: 11.5, fontWeight: 700, color: "#6b7280", textTransform: "uppercase", letterSpacing: 0.4, margin: "6px 0" }}>{cat === "Projeto" ? "Projetos" : cat === "Documento" ? "Documentos" : cat}</div>
                    <div style={{ display: "grid", gap: 6 }}>
                      {doTipo.map((p) => (
                        <div key={p.id} data-vk-portal-projeto={p.id} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 12.5, borderTop: "1px solid #f1f5f9", paddingTop: 6 }}>
                          <span style={{ flex: "1 1 200px", minWidth: 0 }}><b style={{ fontWeight: 600 }}>{p.titulo || p.arquivo.nome}</b>
                            <span style={{ color: "#6b7280" }}>{p.publicadoEm ? ` · ${mtDataBR(p.publicadoEm)}` : ""}</span></span>
                          <span style={{ display: "flex", gap: 8 }}>
                            <button type="button" style={btnP} data-vk-portal-ver-pdf={p.id}
                              onClick={() => { if (isMobile) window.open(p.arquivo.url, "_blank", "noopener"); else setPdfAberto({ titulo: p.titulo || p.arquivo.nome, url: p.arquivo.url }); }}>Ver</button>
                            <a style={btn} href={mtLinkParaBaixar(p.arquivo.url)} target="_blank" rel="noopener noreferrer" download>Baixar</a>
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* só aparece com relatório publicado (vazio, não diz nada ao investidor) */}
            {(d.relatorios || []).length > 0 && (
            <div style={card} data-vk-portal-relatorios="1">
              <h2 style={h2}>Relatórios mensais da obra</h2>
              <div style={{ display: "grid", gap: 14 }}>
                {[...(d.relatorios || [])].sort((a, b) => String(b.mes).localeCompare(String(a.mes))).map((rel) => (
                  <div key={rel.id} style={{ borderTop: "1px solid #f1f5f9", paddingTop: 12 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 700 }}>{mtMesTitulo(rel.mes)}{rel.titulo ? ` · ${rel.titulo}` : ""}</div>
                    <div style={{ fontSize: 13, color: "#374151", whiteSpace: "pre-wrap", marginTop: 6, lineHeight: 1.55 }}>{rel.texto}</div>
                    {(rel.fotos || []).length > 0 && (
                      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "repeat(2, 1fr)" : "repeat(4, 1fr)", gap: 8, marginTop: 10 }}>
                        {rel.fotos.map((f, k) => (
                          <button key={k} onClick={() => setFotoAberta(f)} style={{ padding: 0, border: "1px solid #e5e7eb", borderRadius: 10, overflow: "hidden", background: "#f3f4f6", cursor: "zoom-in", aspectRatio: "4 / 3" }}>
                            <img src={f.url} alt={f.nome || "Foto da obra"} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
            )}

            {(d.prestacoes || []).length > 0 && (
            <div style={card} data-vk-portal-prestacoes="1">
              <h2 style={h2}>Prestações de contas</h2>
              <div style={{ display: "grid", gap: 6 }}>
                {(d.prestacoes || []).map((p) => (
                  <div key={p.id} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 12.5 }}>
                    <span style={{ flex: "1 1 200px", minWidth: 0 }}><b style={{ fontWeight: 600 }}>{p.periodo}</b><span style={{ color: "#6b7280" }}> · publicada em {mtDataBR(p.publicadoEm)}</span></span>
                    <a style={btn} href={p.arquivo.url} target="_blank" rel="noopener noreferrer">Abrir PDF</a>
                  </div>
                ))}
              </div>
            </div>
            )}
            <div style={{ fontSize: 11.5, color: "#9ca3af", textAlign: "center" }}>Os links dos papéis valem 15 minutos; se um vencer, recarregue a página.</div>
          </>
        )}
      </div>
      {pdfAberto && (
        <div data-vk-portal-visor="1" style={{ position: "fixed", inset: 0, background: "rgba(17,24,39,0.82)", display: "flex", flexDirection: "column", padding: 16, gap: 10, zIndex: 1000 }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
            <div style={{ color: "#fff", fontSize: 14, fontWeight: 700, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: "1 1 200px" }}>{pdfAberto.titulo}</div>
            <a style={btn} href={pdfAberto.url} target="_blank" rel="noopener noreferrer">Abrir em outra aba</a>
            <a style={btn} href={mtLinkParaBaixar(pdfAberto.url)} target="_blank" rel="noopener noreferrer" download>Baixar</a>
            <button style={btnP} onClick={() => setPdfAberto(null)}>Fechar</button>
          </div>
          <iframe title={pdfAberto.titulo} src={pdfAberto.url} style={{ flex: 1, width: "100%", border: 0, borderRadius: 10, background: "#fff" }} />
        </div>
      )}
      {fotoAberta && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(17,24,39,0.82)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 16, zIndex: 1000 }}>
          <img src={fotoAberta.url} alt={fotoAberta.nome || "Foto da obra"} style={{ maxWidth: "100%", maxHeight: "80vh", borderRadius: 10 }} />
          <button onClick={() => setFotoAberta(null)} style={{ ...btn, marginTop: 12 }}>Fechar</button>
        </div>
      )}
    </div>
  );
}
