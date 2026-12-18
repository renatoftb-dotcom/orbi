// ═══════════════════════════════════════════════════════════════
// CONTRATO DO PROJETO (orçamento ganho)
// Quando o orçamento de projeto vira Ganho, dá para gerar o contrato de
// prestação de serviços com o que já está no sistema: os serviços, o escopo,
// os prazos e o que não está incluído vêm da proposta fechada; o valor e as
// parcelas, do fechamento do ganho; as partes, do cadastro do cliente e do
// cadastro do escritório. O documento é remontado na hora de abrir — corrigir
// o cadastro corrige o contrato. Sai em PDF (impressão) e em Word, para
// ajustar o texto à mão quando precisar.
// ═══════════════════════════════════════════════════════════════

// ── Contrato do projeto: parte pura ────────────────────────────
const CP_SERVICO_ARQ = "Projeto Arquitetônico";
const CP_SERVICO_ENG = "Projetos Complementares de Engenharia (estrutural, elétrico e hidrossanitário)";

const cpTexto = (v) => String(v == null ? "" : v).trim();
const cpMoeda = (v) => (Number(v) || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function cpDataBR(iso) {
  const d = String(iso || "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d.split("-").reverse().join("/") : "";
}
function cpLista(itens) {
  const l = (itens || []).map(cpTexto).filter(Boolean);
  if (l.length <= 1) return l[0] || "";
  return l.slice(0, -1).join(", ") + " e " + l[l.length - 1];
}
// A proposta que foi fechada (no ganho só ela fica) e os dados que a montaram
function cpPropostaFechada(orc) {
  const p = (orc && orc.propostas) || [];
  return p.length ? p[p.length - 1] : null;
}
function cpDadosDoOrcamento(orc) {
  const o = orc || {};
  const snap = cpPropostaFechada(o) || {};
  return { ...o, ...snap, calculo: snap.calculo || o.calculo || o.resultado || {},
    incluiArq: snap.incluiArq != null ? snap.incluiArq : o.incluiArq,
    incluiEng: snap.incluiEng != null ? snap.incluiEng : o.incluiEng,
    incluiMarcenaria: snap.incluiMarcenaria != null ? snap.incluiMarcenaria : o.incluiMarcenaria,
    diversos: Array.isArray(snap.diversos) ? snap.diversos : (o.diversos || []) };
}
// "Taxas…", ou { label, sub } nas propostas antigas
function cpLinhaDeLista(x) {
  if (x && typeof x === "object") return [cpTexto(x.label), cpTexto(x.sub)].filter(Boolean).join(" — ");
  return cpTexto(x);
}
function cpListaDoTemplate(texto) {
  return typeof txtParseListaDeTexto === "function" ? txtParseListaDeTexto(texto)
    : String(texto || "").split("\n").map((l) => l.replace(/^\s*[•\-*]\s*/, "").trim()).filter(Boolean);
}

// Os serviços contratados (nome + valor fechado), na ordem do contrato
function cpServicos(orc) {
  const f = (orc && orc.fechamento) || {};
  const d = cpDadosDoOrcamento(orc);
  const div = typeof txtDiversosDe === "function" ? txtDiversosDe(d) : [];
  const temMarcSo = !!d.incluiMarcenaria;
  const lista = [];
  const arq = Number(f.valorArqFechado) || 0, eng = Number(f.valorEngFechado) || 0, marc = Number(f.valorMarcFechado) || 0;
  if (f.inclArq !== false && arq > 0) {
    const etapas = (f.etapasFechadas || []).filter((e) => e && e.id !== 5 && e.id !== "marc").map((e) => cpTexto(e.nome)).filter(Boolean);
    lista.push({ descricao: etapas.length ? `${CP_SERVICO_ARQ} — ${cpLista(etapas)}` : CP_SERVICO_ARQ, valor: arq, tipo: "arq" });
  }
  if (f.inclEng !== false && eng > 0) lista.push({ descricao: CP_SERVICO_ENG, valor: eng, tipo: "eng" });
  if (f.inclMarc !== false && marc > 0) {
    const nomes = [temMarcSo ? "Projeto de Marcenaria" : "", ...div.map((x) => cpTexto(x.nome))].filter(Boolean);
    lista.push({ descricao: cpLista(nomes) || "Projeto de Marcenaria", valor: marc, tipo: "marc" });
  }
  // fechamento antigo, sem a divisão: uma linha com o total
  const extras = (f.servicosAdicionais || []).filter((x) => x && cpTexto(x.descricao) && (Number(x.valor) || 0) > 0);
  if (!lista.length && !extras.length && (Number(f.valorTotalFechado) || 0) > 0) lista.push({ descricao: "Serviços de projeto", valor: Number(f.valorTotalFechado), tipo: "total" });
  // serviços incluídos depois do Ganho (Revisar fechamento)
  extras.forEach((x) => lista.push({ descricao: cpTexto(x.descricao), valor: Number(x.valor), tipo: "extra", id: x.id }));
  return lista;
}

// Os blocos do escopo (Anexo I): Template > proposta > padrão
function cpEscopo(orc) {
  const f = (orc && orc.fechamento) || {};
  const d = cpDadosDoOrcamento(orc);
  const tpl = ((orc && orc.template) || {}).textos || {};
  const temArq = f.inclArq !== false && (Number(f.valorArqFechado) || 0) > 0;
  const temEng = f.inclEng !== false && (Number(f.valorEngFechado) || 0) > 0;
  const temMarc = f.inclMarc !== false && (Number(f.valorMarcFechado) || 0) > 0;
  const semNumero = (t) => cpTexto(t).replace(/^\d+\.\s*/, "");
  if (cpTexto(tpl.escopo)) {
    const sep = typeof TXT_SEPARADOR_ESCOPO !== "undefined" ? TXT_SEPARADOR_ESCOPO : "\n\n────────\n\n";
    return String(tpl.escopo).split(sep).map((b) => {
      const linhas = String(b).split("\n").map((l) => l.trimEnd());
      while (linhas.length && !linhas[0].trim()) linhas.shift();
      return { titulo: semNumero(linhas[0] || ""), texto: linhas.slice(1).join("\n").trim() };
    }).filter((b) => b.titulo || b.texto);
  }
  const blocoEmTexto = (b) => {
    const partes = [];
    if (cpTexto(b.objetivo)) partes.push(`Objetivo: ${cpTexto(b.objetivo)}`);
    const itens = (b.itens || []).map(cpTexto).filter(Boolean);
    if (itens.length) partes.push("Compreende:\n" + itens.map((x) => `• ${x}`).join("\n"));
    const ent = (b.entregaveis || []).map(cpTexto).filter(Boolean);
    if (ent.length) partes.push("Entregáveis:\n" + ent.map((x) => `• ${x}`).join("\n"));
    if (cpTexto(b.obs)) partes.push(cpTexto(b.obs));
    return { titulo: semNumero(b.titulo), texto: partes.join("\n") };
  };
  const fechadas = new Set((f.etapasFechadas || []).map((e) => e && e.id));
  const porEtapas = fechadas.size > 0;
  const padrao = (d.tipoPgto || d.tipoPagamento || "padrao") !== "etapas";
  let blocos = [];
  if (Array.isArray(d.escopoState) && d.escopoState.length) {
    const arqs = d.escopoState.filter((b) => b && !b.isEng && !b.isMarc && temArq && !(b.etapaId === 1 && padrao)
      && (b.custom || !porEtapas || fechadas.has(b.etapaId)));
    blocos = [...arqs, ...d.escopoState.filter((b) => b && b.isEng && temEng), ...d.escopoState.filter((b) => b && b.isMarc && temMarc && d.incluiMarcenaria)];
  } else if (typeof txtEscopoPadraoDoOrcamento === "function") {
    blocos = txtEscopoPadraoDoOrcamento({ ...d, incluiArq: temArq, incluiMarcenaria: temMarc && d.incluiMarcenaria, diversos: [] });
    if (temEng) blocos = blocos.concat([{ titulo: "Projetos Complementares de Engenharia", itens: ["Estrutural: lançamento, dimensionamento de vigas, pilares, lajes e fundações",
      "Elétrico: dimensionamento de cargas, circuitos, quadros e pontos", "Hidrossanitário: distribuição de pontos de água fria/quente, esgoto e dimensionamento",
      "Compatibilização entre projetos arquitetônico e de engenharia para verificar possíveis interferências"] }]);
  }
  if (temMarc && typeof txtDiversosDe === "function" && typeof txtEscopoDoDiverso === "function") {
    blocos = blocos.concat(txtDiversosDe(d).map((x) => txtEscopoDoDiverso(x)));
  }
  (f.servicosAdicionais || []).filter((x) => x && cpTexto(x.descricao) && (Number(x.valor) || 0) > 0)
    .forEach((x) => blocos.push({ titulo: cpTexto(x.descricao), itens: [], entregaveis: [] }));
  return blocos.map(blocoEmTexto).filter((b) => b.titulo || b.texto);
}

function cpNaoInclusos(orc) {
  const f = (orc && orc.fechamento) || {};
  const d = cpDadosDoOrcamento(orc);
  const tpl = ((orc && orc.template) || {}).textos || {};
  let lista = cpTexto(tpl.naoInclusos) ? cpListaDoTemplate(tpl.naoInclusos)
    : Array.isArray(d.naoInclEdit) && d.naoInclEdit.length ? d.naoInclEdit.map(cpLinhaDeLista)
    : (typeof txtNaoInclusosPadraoDoOrcamento === "function" ? txtNaoInclusosPadraoDoOrcamento(d) : []).map(cpLinhaDeLista);
  lista = lista.filter(Boolean);
  // o que entrou no fechamento não pode sair como "não incluso"
  if (f.incluirImposto) lista = lista.filter((x) => !/^impostos?$/i.test(x));
  if (f.inclEng !== false && (Number(f.valorEngFechado) || 0) > 0) lista = lista.filter((x) => !/^projetos? (complementares )?de engenharia/i.test(x));
  else if (!lista.some((x) => /engenharia/i.test(x)) && (cpServicos(orc).some((s) => s.tipo === "arq"))) lista.push("Projetos complementares de engenharia");
  return lista;
}

function cpPrazos(orc) {
  const d = cpDadosDoOrcamento(orc);
  const tpl = ((orc && orc.template) || {}).textos || {};
  if (cpTexto(tpl.prazo)) return cpListaDoTemplate(tpl.prazo);
  if (Array.isArray(d.prazoEdit) && d.prazoEdit.length) return d.prazoEdit.map(cpLinhaDeLista).filter(Boolean);
  return (typeof txtPrazoPadraoDoOrcamento === "function" ? txtPrazoPadraoDoOrcamento(d) : []).map(cpLinhaDeLista).filter(Boolean);
}

function cpDescricao(orc) {
  const d = cpDadosDoOrcamento(orc);
  const tpl = ((orc && orc.template) || {}).textos || {};
  if (cpTexto(tpl.descricaoProjeto)) return cpTexto(tpl.descricaoProjeto);
  if (cpTexto(d.resumoEdit)) return cpTexto(d.resumoEdit);
  try { return cpTexto(typeof txtComputarDescricaoProjeto === "function" ? txtComputarDescricaoProjeto(d) : ""); } catch (e) { return ""; }
}

// As partes, no formato que qualificarParte (contratos-obra.jsx) escreve
function cpParteDoCliente(cliente) {
  const c = cliente || {};
  return { tipo: c.tipo || "PF", nome: c.nome || "", cnpjCpf: c.cpfCnpj || "", logradouro: c.logradouro, numero: c.numero,
    bairro: c.bairro, cidade: c.cidade, estado: c.estado, cep: c.cep, representanteNome: c.representanteNome || "", representanteCpf: c.representanteCpf || "" };
}
function cpFaltaNoCliente(cliente) {
  const c = cliente || {};
  const f = [];
  if (!cpTexto(c.nome)) f.push("nome");
  if (!cpTexto(c.cpfCnpj)) f.push(c.tipo === "PJ" ? "CNPJ" : "CPF");
  if (!cpTexto(c.logradouro) || !cpTexto(c.cidade)) f.push("endereço");
  if (c.tipo === "PJ" && !cpTexto(c.representanteNome)) f.push("representante legal");
  return f;
}

function cpNumeroDoContrato(orc) {
  const id = cpTexto(orc && orc.id);
  return id ? id.replace(/^ORC-/i, "CTR-") : "";
}

// Condições escritas pelo escritório (e redigidas com a IA) entram no
// contrato: num item novo da cláusula indicada, no lugar de um item que
// substituem, ou numa cláusula nova, antes do foro.
// condicoes: [{ id, clausula, titulo, substitui, texto, remover? }]
// remover: tira do contrato o item `substitui` da cláusula (pedido do cliente)
const cpNorm = (t) => cpTexto(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ");
function cpAplicarCondicoes(cl, condicoes) {
  const lista = cl.map((x) => ({ ...x, itens: [...x.itens] }));
  for (const c of (condicoes || []).filter((x) => x && (cpTexto(x.texto) || (x.remover && cpTexto(x.substitui))))) {
    const texto = cpTexto(c.texto);
    const alvo = cpTexto(c.clausula) ? lista.find((x) => cpNorm(x.nome) === cpNorm(c.clausula)) : null;
    if (c.remover) {
      const onde = alvo ? [alvo] : lista;
      for (const x of onde) { const i = x.itens.findIndex((t) => cpNorm(t) === cpNorm(c.substitui)); if (i >= 0) { x.itens.splice(i, 1); break; } }
      continue;
    }
    if (alvo) {
      const i = cpTexto(c.substitui) ? alvo.itens.findIndex((t) => cpNorm(t) === cpNorm(c.substitui)) : -1;
      if (i >= 0) alvo.itens[i] = texto; else alvo.itens.push(texto);
      continue;
    }
    const nome = (cpTexto(c.titulo) || cpTexto(c.clausula) || "DAS DISPOSIÇÕES ESPECIAIS").toUpperCase();
    const existente = lista.find((x) => cpNorm(x.nome) === cpNorm(nome));
    if (existente) { existente.itens.push(texto); continue; }
    // antes do foro ("DO FORO", ou "DO FECHO E DO FORO" no gerenciamento)
    const foro = lista.findIndex((x) => /\bforo\b/.test(cpNorm(x.nome)));
    lista.splice(foro >= 0 ? foro : lista.length, 0, { nome, itens: [texto] });
  }
  return lista.filter((x) => x.itens.length || x.tabela);
}

// ── Versões do contrato ──
// Depois de gerado e enviado, o cliente pede mudanças: a versão atual fica
// guardada como estava (o documento inteiro, para sair igual em PDF/Word) e
// a nova recebe as alterações. contrato.versao: nº da atual (1 se não tem);
// contrato.versoes: [{ versao, documento, condicoes, data, geradoEm,
// substituidaEm, motivo }] — as anteriores, da mais antiga à mais nova.
const CP_MAX_VERSOES = 12;
function cpNovaVersao(contrato, documento, motivo, agora) {
  const c = contrato || {};
  const v = Number(c.versao) || 1;
  const quando = agora || new Date().toISOString();
  const { faltaCliente, faltaEscritorio, ...doc } = documento || {};
  const guardada = { versao: v, documento: doc, condicoes: c.condicoes || [], data: c.data || "", geradoEm: c.geradoEm || "",
    substituidaEm: quando, motivo: cpTexto(motivo).slice(0, 600) };
  const versoes = [...(Array.isArray(c.versoes) ? c.versoes : []), guardada].slice(-CP_MAX_VERSOES);
  return { ...c, versao: v + 1, versoes, alteradoEm: quando, motivo: cpTexto(motivo).slice(0, 600), pendenteGerar: true };
}
// O que mudou da versão anterior para a atual: condições novas, alteradas e retiradas
function cpMudancasDaVersao(atuais, anteriores) {
  const ant = new Map((anteriores || []).filter(Boolean).map((c) => [c.id, c]));
  const at = new Set((atuais || []).filter(Boolean).map((c) => c.id));
  const marca = {};
  for (const c of (atuais || []).filter(Boolean)) {
    const a = ant.get(c.id);
    if (!a) marca[c.id] = "nova";
    else if (cpNorm(a.texto) !== cpNorm(c.texto) || !!a.remover !== !!c.remover) marca[c.id] = "alterada";
  }
  const retiradas = [...ant.values()].filter((c) => !at.has(c.id));
  return { marca, retiradas };
}
// Inclui as sugestões da IA nas condições: a que substitui o texto de uma
// condição já incluída troca aquela condição (não empilha); a que tira um
// item que veio de uma condição tira a condição.
function cpIncluirPropostas(condicoes, propostas, idBase) {
  let lista = (condicoes || []).filter(Boolean).map((c) => ({ ...c }));
  let n = 0;
  (propostas || []).forEach((p, i) => {
    const texto = cpTexto(p.texto);
    if (!texto && !(p.remover && cpTexto(p.substitui))) return;
    const j = cpTexto(p.substitui) ? lista.findIndex((c) => !c.remover && cpNorm(c.texto) === cpNorm(p.substitui)) : -1;
    if (j >= 0) {
      if (p.remover) lista = lista.filter((_, k) => k !== j); else lista[j] = { ...lista[j], texto };
      n++; return;
    }
    lista.push({ id: `${idBase || "cd"}${i}`, clausula: p.clausula || "", titulo: p.titulo || "", substitui: p.substitui || "", texto: p.remover ? "" : texto, ...(p.remover ? { remover: true } : {}) });
    n++;
  });
  return { condicoes: lista, n };
}

// O documento, no formato que ContratoDocumento (contratos-obra.jsx) desenha
function montarContratoDoProjeto(orc, { cliente, escritorio, dataAssinatura, assinante, testemunhas, condicoes } = {}) {
  const f = (orc && orc.fechamento) || {};
  const qualificar = typeof qualificarParte === "function" ? qualificarParte : (p) => String((p && p.nome) || "").toUpperCase();
  const extensoMoeda = typeof moedaExtensoCtr === "function" ? moedaExtensoCtr : (v) => "R$ " + cpMoeda(v);
  const contratante = cpParteDoCliente(cliente);
  const esc = (typeof prestadorDoEscritorio === "function" ? prestadorDoEscritorio(escritorio, assinante) : null) || { nome: (escritorio && escritorio.nome) || "", tipo: "PJ" };
  const servicos = cpServicos(orc);
  const total = Math.round((Number(f.valorTotalFechado) || servicos.reduce((s, x) => s + x.valor, 0)) * 100) / 100;
  const escopo = cpEscopo(orc);
  const naoIncl = cpNaoInclusos(orc);
  const prazos = cpPrazos(orc);
  const descricao = cpDescricao(orc);
  const parcelas = ((f.condicao || {}).parcelas || []).filter((p) => p && (Number(p.valor) || 0) > 0);
  const e = escritorio || {};
  const cidadeEsc = [cpTexto(e.cidade), cpTexto(e.estado)].filter(Boolean).join("/");
  const nomesServicos = servicos.map((s) => s.descricao);

  const cl = [];
  const objeto = [
    `O presente contrato tem por objeto a prestação, pela CONTRATADA, dos serviços técnicos de ${cpLista(nomesServicos.map((n) => n.split(" (")[0])) || "projeto"}${descricao ? `, referentes a: ${descricao.replace(/\.$/, "")}` : ""}.`,
    escopo.length ? `Os serviços compreendem as etapas descritas no Anexo I — Escopo dos Serviços, que faz parte deste contrato: ${cpLista(escopo.map((b) => b.titulo))}.` : "",
    naoIncl.length ? `Não estão incluídos neste contrato: ${naoIncl.join("; ")}. Se solicitados, esses serviços serão orçados e contratados à parte.` : "",
  ].filter(Boolean);
  cl.push({ nome: "DO OBJETO", itens: objeto });

  const preco = [
    `Pelos serviços objeto deste contrato, o CONTRATANTE pagará à CONTRATADA o valor total de R$ ${cpMoeda(total)} (${extensoMoeda(total)}), assim distribuído:`,
  ];
  if ((Number(f.descontoRs) || 0) > 0.009) preco.push(`O valor acima já considera o desconto de R$ ${cpMoeda(f.descontoRs)} concedido sobre a proposta.`);
  preco.push(f.incluirImposto ? "O valor inclui os tributos incidentes sobre a nota fiscal dos serviços." : "Os tributos que a lei atribuir a cada parte serão por ela suportados.");
  cl.push({ nome: "DO PREÇO", itens: preco, tabela: { colunas: [{ t: "Item", largura: 44 }, { t: "Serviço" }, { t: "Valor (R$)", direita: true }],
    linhas: servicos.map((s, i) => [String(i + 1), s.descricao, cpMoeda(s.valor)]), total: ["", "VALOR TOTAL", cpMoeda(total)] }, tabelaApos: 0 });

  const contaEsc = [cpTexto(e.pixChave) ? `PIX (chave ${cpTexto(e.pixChave)})` : "",
    cpTexto(e.banco) && cpTexto(e.conta) ? `transferência para o banco ${cpTexto(e.banco)}${cpTexto(e.agencia) ? `, agência ${cpTexto(e.agencia)}` : ""}, conta ${cpTexto(e.conta)}` : ""].filter(Boolean);
  const pag = [];
  // Parcela paga em permuta: o que o escritório recebe, o valor que as
  // partes dão a isso e a entrega — sem dinheiro. As cláusulas do PIX e do
  // atraso valem só para as parcelas em dinheiro.
  const emPermuta = (p) => !!(p && p.permuta && (p.permuta.destino === "obra" || p.permuta.destino === "escritorio"));
  const oQue = (p) => cpTexto(p.permuta.descricao) || "material ou serviço";
  const entrega = (p) => (p.permuta.contaObraId && !p.permuta.criadaNoGanho ? ", já entregue" : (p.data ? `, com entrega prevista até ${cpDataBR(p.data)}` : ""));
  const emDinheiro = parcelas.filter((p) => !emPermuta(p));
  if (parcelas.length === 1 && emPermuta(parcelas[0])) pag.push(`O pagamento será feito em permuta: o CONTRATANTE entregará à CONTRATADA ${oQue(parcelas[0])}, a que as partes atribuem o valor de R$ ${cpMoeda(parcelas[0].valor)} (${extensoMoeda(Number(parcelas[0].valor) || 0)})${entrega(parcelas[0])}. A entrega quita o pagamento, sem desembolso em dinheiro.`);
  else if (parcelas.length === 1) pag.push(`O pagamento será feito em parcela única de R$ ${cpMoeda(parcelas[0].valor)}${parcelas[0].data ? `, com vencimento em ${cpDataBR(parcelas[0].data)}` : cpTexto(parcelas[0].quando) ? `, ${cpTexto(parcelas[0].quando)}` : ""}${parcelas[0].recebida ? ", já recebida pela CONTRATADA" : ""}.`);
  else if (parcelas.length > 1) pag.push(`O pagamento será feito em ${parcelas.length} (${typeof porExtensoCtr === "function" ? porExtensoCtr(parcelas.length) : parcelas.length}) parcelas, conforme o quadro abaixo:`);
  else pag.push("O pagamento será feito na forma acordada entre as partes.");
  if (parcelas.length > 1) parcelas.forEach((p, i) => {
    if (emPermuta(p)) pag.push(`A ${i + 1}ª parcela será quitada em permuta, mediante a entrega, pelo CONTRATANTE, de ${oQue(p)}, a que as partes atribuem o valor de R$ ${cpMoeda(p.valor)} (${extensoMoeda(Number(p.valor) || 0)})${entrega(p)}, sem desembolso em dinheiro.`);
  });
  if (emDinheiro.length) {
    pag.push(`Os pagamentos ${parcelas.length > emDinheiro.length ? "em dinheiro " : ""}serão feitos em favor da CONTRATADA${contaEsc.length ? `, por ${contaEsc.join(" ou ")}` : ""}, valendo o comprovante como recibo.`);
    pag.push("O atraso no pagamento sujeita o valor devido a multa de 2% (dois por cento), juros de mora de 1% (um por cento) ao mês, calculados dia a dia, e correção monetária pelo IPCA.");
    pag.push("O atraso superior a 30 (trinta) dias faculta à CONTRATADA suspender os serviços até a regularização, prorrogando-se os prazos pelo mesmo período.");
  } else {
    pag.push("O atraso na entrega superior a 30 (trinta) dias faculta à CONTRATADA suspender os serviços até a regularização, prorrogando-se os prazos pelo mesmo período.");
  }
  cl.push({ nome: "DA FORMA DE PAGAMENTO", itens: pag, ...(parcelas.length > 1 ? { tabela: { colunas: [{ t: "Parcela", largura: 56 }, { t: "Referente a" }, { t: "Vencimento", largura: 90 }, { t: "Valor (R$)", direita: true }],
    linhas: parcelas.map((p, i) => [`${i + 1}ª`, emPermuta(p) ? `Permuta — ${oQue(p)}` : (cpTexto(p.nome) || "—"),
      emPermuta(p) ? (p.permuta.contaObraId && !p.permuta.criadaNoGanho ? "entregue" : (cpDataBR(p.data) ? `entrega ${cpDataBR(p.data)}` : "na entrega")) : (p.recebida ? "recebida" : (cpDataBR(p.data) || cpTexto(p.quando) || "—")), cpMoeda(p.valor)]),
    total: ["", "TOTAL", "", cpMoeda(parcelas.reduce((s, p) => s + (Number(p.valor) || 0), 0))] }, tabelaApos: 0 } : {}) });

  cl.push({ nome: "DOS PRAZOS", itens: [
    ...(prazos.length ? prazos : ["Os prazos de cada etapa serão combinados entre as partes."]),
    "Os prazos contam a partir da assinatura deste contrato e do recebimento das informações e documentos necessários, e ficam suspensos enquanto a CONTRATADA aguardar definições, aprovações ou documentos do CONTRATANTE, ou a análise de órgãos públicos.",
  ] });
  cl.push({ nome: "DAS OBRIGAÇÕES DA CONTRATADA", itens: [
    "Executar os serviços com zelo e técnica, observando as normas da ABNT e a legislação aplicável.",
    "Apresentar ao CONTRATANTE o resultado de cada etapa para validação antes de seguir para a seguinte.",
    "Emitir o Registro de Responsabilidade Técnica (RRT) junto ao Conselho de Arquitetura e Urbanismo (CAU) referente aos projetos de sua autoria.",
    "Manter sigilo sobre as informações e documentos recebidos do CONTRATANTE.",
  ] });
  cl.push({ nome: "DAS OBRIGAÇÕES DO CONTRATANTE", itens: [
    "Fornecer o programa de necessidades e as informações e documentos necessários ao projeto, como matrícula do imóvel, levantamento topográfico e sondagem, quando exigidos.",
    "Validar cada etapa por escrito, inclusive por e-mail ou aplicativo de mensagens; validada, a etapa é considerada concluída.",
    "Efetuar os pagamentos nas datas acordadas.",
    "Arcar com taxas, emolumentos, RRT de execução e demais custos de aprovação junto a órgãos públicos e cartórios, e com as despesas de deslocamento.",
  ] });
  cl.push({ nome: "DAS ALTERAÇÕES", itens: [
    "Estão incluídas as revisões necessárias dentro de cada etapa até a sua validação pelo CONTRATANTE.",
    "Alterações solicitadas depois da validação de uma etapa, ou mudanças no programa de necessidades, serão orçadas e cobradas à parte.",
  ] });
  cl.push({ nome: "DOS DIREITOS AUTORAIS", itens: [
    "Os direitos autorais dos projetos pertencem à CONTRATADA, nos termos da Lei nº 9.610/1998 e da Lei nº 12.378/2010. O CONTRATANTE fica autorizado a utilizá-los exclusivamente na execução da obra objeto deste contrato.",
    "Alterações nos projetos feitas por terceiros dependem de autorização da CONTRATADA, que não responde por modificações que não autorizou.",
  ] });
  cl.push({ nome: "DA RESCISÃO", itens: [
    "Qualquer das partes pode rescindir este contrato mediante aviso por escrito com 15 (quinze) dias de antecedência.",
    "Na rescisão, o CONTRATANTE paga os serviços executados até a data, proporcionalmente às etapas concluídas e em andamento, e a CONTRATADA entrega o que foi produzido até então.",
    "O descumprimento de qualquer cláusula permite à parte prejudicada rescindir o contrato de imediato, sem prejuízo das perdas e danos.",
  ] });
  cl.push({ nome: "DO FORO", itens: [
    `Fica eleito o foro da Comarca de ${cidadeEsc || "______________________"} para dirimir as questões deste contrato, com renúncia a qualquer outro.`,
  ] });

  const ORD = typeof CTR_ORDINAIS !== "undefined" ? CTR_ORDINAIS : [];
  const clFinal = cpAplicarCondicoes(cl, condicoes !== undefined ? condicoes : ((orc && orc.contrato && orc.contrato.condicoes) || []));
  const clausulas = clFinal.map((x, i) => ({
    nome: x.nome,
    titulo: `CLÁUSULA ${ORD[i] || `${i + 1}ª`} — ${x.nome}`,
    subtitulo: "",
    itens: x.itens.map((t, j) => `${i + 1}.${j + 1}. ${t}`),
    tabela: x.tabela || null,
    tabelaApos: x.tabela ? x.tabelaApos : null,
  }));

  const dataAss = cpTexto(dataAssinatura);
  return {
    titulo: "CONTRATO DE PRESTAÇÃO DE SERVIÇOS DE PROJETO",
    nomeDoContrato: "Contrato de Prestação de Serviços de Projeto",
    subtitulo: cpLista(nomesServicos.map((n) => n.split(" (")[0])) || "Serviços de projeto",
    mostrarSubtitulo: true, mostrarFecho: true,
    numeroContrato: cpNumeroDoContrato(orc),
    total, servicos, parcelas,
    preambulo: [
      `CONTRATANTE: ${qualificar(contratante)}.`,
      `CONTRATADA: ${qualificar(esc)}.`,
      "As partes acima identificadas têm, entre si, justo e acertado o presente Contrato de Prestação de Serviços de Projeto, que se regerá pelas cláusulas a seguir e pelo escopo descrito no Anexo I.",
    ],
    clausulas, tabelaItens: [], tabelaParcelas: [], tabelaEquip: [],
    anexo: escopo,
    cidadeAssinatura: cidadeEsc,
    dataAssinaturaExtenso: dataAss && typeof dataExtensoCtr === "function" ? dataExtensoCtr(dataAss) : "",
    assinaturas: [
      { nome: contratante.nome, papel: "CONTRATANTE", representante: contratante.tipo === "PJ" ? contratante.representanteNome : "", cpf: contratante.tipo === "PJ" ? contratante.representanteCpf : contratante.cnpjCpf },
      { nome: esc.nome, papel: "CONTRATADA", representante: esc.representanteNome ? (esc.representanteProcurador ? `${esc.representanteNome} (procurador)` : esc.representanteNome) : "", cpf: esc.representanteCpf || "" },
    ],
    assinanteId: esc.assinanteId || "",
    // false = sem as 2 testemunhas (o fecho do contrato não as cita)
    testemunhas: testemunhas !== false,
    faltaCliente: cpFaltaNoCliente(cliente),
    faltaEscritorio: typeof faltaNoEscritorio === "function" ? faltaNoEscritorio(escritorio) : [],
  };
}
// ── Contrato do projeto: fim da parte pura ─────────────────────

function cpHojeIso() {
  const d = new Date(Date.now() - new Date().getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 10);
}

// Janela do contrato: documento + PDF + Word. `aoGuardar(orc)` grava a data
// do contrato no orçamento (para reabrir igual); sem ele, só mostra.
// montar/titulo/opcoesExtras: o mesmo painel (condições com a IA, versões,
// PDF e Word) serve a outros contratos — o de gestão de obra, por exemplo
function ModalContratoDoProjeto({ orc, data, onClose, aoGuardar, isMobile, iniciarAlteracao, montar, titulo, opcoesExtras, avisos, abrirAjustes, somenteLeitura }) {
  const cliente = ((data && data.clientes) || []).find((c) => c && c.id === (orc && orc.clienteId)) || null;
  const escritorio = (data && data.escritorio) || {};
  const [dataAss, setDataAss] = useState(() => cpTexto(orc && orc.contrato && orc.contrato.data) || cpHojeIso());
  // quem assina pelo escritório: representante legal ou um dos procuradores
  const assinantes = typeof assinantesDoEscritorio === "function" ? assinantesDoEscritorio(escritorio) : [];
  const [assinante, setAssinante] = useState(() => cpTexto(orc && orc.contrato && orc.contrato.assinante));
  const [testemunhas, setTestemunhas] = useState(() => !(orc && orc.contrato && orc.contrato.testemunhas === false));
  const [gerandoWord, setGerandoWord] = useState(false);
  const docRef = useRef(null);
  // condições do escritório (redigidas com a IA): ficam em orc.contrato.condicoes
  const [condicoes, setCondicoes] = useState(() => ((orc && orc.contrato && orc.contrato.condicoes) || []).filter(Boolean));
  const ctAtual = (orc && orc.contrato) || {};
  const versaoAtual = Number(ctAtual.versao) || 1;
  const versoes = Array.isArray(ctAtual.versoes) ? ctAtual.versoes : [];
  // alteração pedida pelo cliente depois de gerado: a 1ª mudança abre a versão nova
  const podeAlterar = typeof aoGuardar === "function" && !!ctAtual.geradoEm;
  const [alterando, setAlterando] = useState(() => !!iniciarAlteracao && typeof aoGuardar === "function" && !!(orc && orc.contrato && orc.contrato.geradoEm));
  const versionadoRef = useRef(false);
  // só leitura (o cliente): vê a versão que recebeu — com a atual ainda em
  // alteração no escritório, é a anterior, a que foi gerada
  const [verVersao, setVerVersao] = useState(() => (somenteLeitura && ctAtual.pendenteGerar && versoes.length ? versoes[versoes.length - 1].versao : 0));   // 0 = a atual
  const [editando, setEditando] = useState(null);  // { id, texto }
  const [painel, setPainel] = useState(() => !somenteLeitura && (!!iniciarAlteracao || !!abrirAjustes));
  // conversa com a IA: [{ autor: "voce", texto } | { autor: "ia", mensagem, observacoes, propostas } | { autor: "ia", erro }]
  const [conversa, setConversa] = useState([]);
  const [entrada, setEntrada] = useState("");
  const [pensando, setPensando] = useState(false);
  const fimRef = useRef(null);
  const iaOk = typeof useIaDisponivel === "function" ? useIaDisponivel() : false;
  const dBase = (montar || montarContratoDoProjeto)(orc, { cliente, escritorio, dataAssinatura: dataAss, assinante, testemunhas, condicoes });
  const d = versaoAtual > 1 && dBase.numeroContrato ? { ...dBase, numeroContrato: `${dBase.numeroContrato} — versão ${versaoAtual}` } : dBase;
  const antiga = verVersao ? versoes.find((v) => v.versao === verVersao) || null : null;
  const dMostra = antiga && antiga.documento ? { ...antiga.documento, faltaCliente: [], faltaEscritorio: [] } : d;
  const anterior = versoes.length ? versoes[versoes.length - 1] : null;
  const mud = versaoAtual > 1 && anterior ? cpMudancasDaVersao(condicoes, anterior.condicoes) : { marca: {}, retiradas: [] };
  const motivoDaAlteracao = () => { const m = conversa.find((x) => x.autor === "voce"); return m ? m.texto : "Alteração feita à mão"; };
  const gravarCondicoes = (novas) => {
    setCondicoes(novas);
    if (typeof aoGuardar !== "function" || !orc) return;
    let ct = orc.contrato || {};
    if (alterando && !versionadoRef.current) { ct = cpNovaVersao(ct, d, motivoDaAlteracao()); versionadoRef.current = true; }
    aoGuardar({ ...orc, contrato: { ...ct, condicoes: novas } });
  };
  const paraIA = () => ({
    clausulas: d.clausulas.map((c) => ({ nome: c.nome || String(c.titulo || "").split(" — ").slice(1).join(" — "), itens: c.itens.map((t) => String(t).replace(/^\d+\.\d+\.?\s+/, "")) })),
    contexto: { contratante: (cliente && cliente.tipo) || "", servicos: (d.servicos || []).map((s) => s.descricao).join("; "), total: d.total },
  });
  // a última resposta da IA com sugestões: é ela que se edita e inclui
  const iUltima = (() => { for (let i = conversa.length - 1; i >= 0; i--) if (conversa[i].autor === "ia" && conversa[i].propostas) return conversa[i].incluidas ? -1 : i; return -1; })();
  const ultima = iUltima >= 0 ? conversa[iUltima] : null;
  const mudaProposta = (chave, x) => setConversa((cv) => cv.map((m, i) => (i === iUltima ? { ...m, propostas: m.propostas.map((p) => (p.chave === chave ? { ...p, ...x } : p)) } : m)));
  const enviar = async () => {
    const texto = cpTexto(entrada);
    if (!texto || pensando) return;
    const historico = conversa.filter((m) => m.autor === "voce").map((m) => m.texto);
    // com sugestões na mesa, a mensagem é um ajuste delas (com as edições feitas à mão)
    const rascunho = ultima ? ultima.propostas.filter((p) => p.incluir && (cpTexto(p.texto) || p.remover)).map(({ clausula, titulo, substitui, texto: t, remover }) => ({ clausula, titulo, substitui, texto: t, remover: !!remover })) : [];
    setConversa((cv) => [...cv, { autor: "voce", texto }]);
    setEntrada(""); setPensando(true);
    try {
      const r = await api.ia.comandoContrato({ pedido: texto, ...paraIA(), ...(rascunho.length ? { rascunho, historico } : {}), ...(alterando ? { alteracao: true } : {}) });
      const c = (r && r.contrato) || {};
      const rodada = conversa.length;
      setConversa((cv) => [...cv, { autor: "ia", mensagem: c.mensagem || "", observacoes: c.observacoes || "",
        propostas: (c.condicoes || []).map((x, i) => ({ ...x, chave: `p${rodada}_${i}`, incluir: true })) }]);
    } catch (e) { setConversa((cv) => [...cv, { autor: "ia", erro: (e && e.message) || "A IA não conseguiu responder." }]); }
    finally { setPensando(false); }
  };
  useEffect(() => { if (fimRef.current && fimRef.current.scrollIntoView) fimRef.current.scrollIntoView({ block: "nearest" }); }, [conversa.length, pensando]);
  const incluir = () => {
    const r = cpIncluirPropostas(condicoes, ((ultima && ultima.propostas) || []).filter((p) => p.incluir), "cd" + Date.now().toString(36));
    if (!r.n) return;
    const novaVersao = alterando && !versionadoRef.current;
    gravarCondicoes(r.condicoes);
    setConversa((cv) => [...cv.map((m, i) => (i === iUltima ? { ...m, incluidas: true } : m)),
      { autor: "ia", mensagem: `${r.n === 1 ? "1 mudança aplicada" : `${r.n} mudanças aplicadas`} no contrato${novaVersao ? ` — agora é a versão ${versaoAtual + 1}; a versão ${versaoAtual} ficou guardada` : ""}.`, incluido: true }]);
  };

  // Assina, Data e Testemunhas gravam assim que mudam — sem marcar o
  // contrato como gerado (isso continua sendo o PDF ou o Word)
  const orcRef = useRef(orc); orcRef.current = orc;
  const escolhasRef = useRef(null);
  useEffect(() => {
    const atual = { data: dataAss, assinante: cpTexto(assinante), testemunhas };
    const antes = escolhasRef.current;
    escolhasRef.current = atual;
    if (!antes || somenteLeitura || typeof aoGuardar !== "function" || !orcRef.current) return;
    if (antes.data === atual.data && antes.assinante === atual.assinante && antes.testemunhas === atual.testemunhas) return;
    const o = orcRef.current;
    aoGuardar({ ...o, contrato: { ...(o.contrato || {}), data: atual.data, assinante: atual.assinante || (o.contrato && o.contrato.assinante) || "", testemunhas: atual.testemunhas } });
  }, [dataAss, assinante, testemunhas]);
  // Fechar com sugestões da IA que ainda não entraram: pergunta antes
  const fechar = async () => {
    const pendentes = ultima ? ultima.propostas.filter((p) => p.incluir && (cpTexto(p.texto) || p.remover)) : [];
    if (pendentes.length && typeof dialogo !== "undefined" && dialogo.confirmar) {
      const sim = await dialogo.confirmar({ titulo: "Incluir os ajustes antes de fechar?",
        mensagem: `A IA sugeriu ${pendentes.length === 1 ? "1 ajuste que ainda não entrou" : `${pendentes.length} ajustes que ainda não entraram`} no contrato.`,
        confirmar: "Incluir e fechar", cancelar: "Fechar sem incluir" });
      if (sim) incluir();
    }
    onClose();
  };
  // trava a rolagem da página de trás
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);
  // a data escolhida fica no orçamento (e a primeira geração também)
  const guardar = (extra) => {
    if (somenteLeitura || typeof aoGuardar !== "function" || !orc) return;
    const atual = orc.contrato || {};
    // gerado de novo depois de revisar o fechamento: deixa de estar desatualizado
    const novo = { ...atual, numero: dBase.numeroContrato, data: dataAss, assinante: d.assinanteId || "", testemunhas,
      geradoEm: (!atual.desatualizado && !atual.pendenteGerar && atual.geradoEm) || new Date().toISOString(), ...(extra || {}) };
    delete novo.desatualizado; delete novo.pendenteGerar;
    if (!atual.desatualizado && !atual.pendenteGerar && atual.data === novo.data && atual.numero === novo.numero && (atual.assinante || "") === novo.assinante
      && (atual.testemunhas !== false) === testemunhas && atual.geradoEm) return;
    aoGuardar({ ...orc, contrato: novo });
  };
  const gerarPdf = () => { if (!antiga) guardar(); try { window.print(); } catch (e) { /* sem impressão */ } };
  const gerarWord = async () => {
    if (gerandoWord) return;
    if (!antiga) guardar();
    setGerandoWord(true);
    try {
      await new Promise((r) => setTimeout(r, 30));
      const raiz = docRef.current && docRef.current.querySelector("[data-vk-contrato]");
      const nome = `contrato-${String(dMostra.numeroContrato || "projeto").replace(/\s*—\s*/g, "-").replace(/\s+/g, "")}-${String((cliente && cliente.nome) || "cliente").replace(/[^a-zA-Z0-9]+/g, "_")}`;
      await gerarWordDaProposta(raiz, nome);
    } catch (e) {
      if (typeof dialogo !== "undefined" && dialogo.alertar) dialogo.alertar({ titulo: "Não foi possível gerar o Word", mensagem: String((e && e.message) || e), tipo: "erro" });
    } finally { setGerandoWord(false); }
  };
  const btn = { background: "#fff", color: "#111827", border: "1px solid rgba(38,36,33,0.18)", borderRadius: 8, height: 32, padding: "0 12px",
    fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "'Inter', system-ui, sans-serif", whiteSpace: "nowrap" };
  const btnP = { ...btn, background: "#111827", color: "#fff", border: "none" };
  const LINK_CT = { background: "none", border: "none", padding: 0, color: "#0474f4", fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" };
  const faltas = [
    d.faltaCliente.length ? `Cadastro do cliente: ${d.faltaCliente.join(", ")}` : "",
    d.faltaEscritorio.length ? `Cadastro do escritório: ${d.faltaEscritorio.join(", ")}` : "",
  ].filter(Boolean);
  return (
    <div data-vk-contrato-projeto="1" style={{ position: "fixed", inset: 0, zIndex: 9999, background: "rgba(17,24,39,0.45)", display: "flex",
      alignItems: isMobile ? "stretch" : "flex-start", justifyContent: "center", padding: isMobile ? 0 : "24px 16px", overflowY: "auto" }}>
      <div style={{ background: "#fff", width: "100%", maxWidth: 880, borderRadius: isMobile ? 0 : 14, boxShadow: "0 20px 50px rgba(0,0,0,0.2)",
        fontFamily: "'Inter', system-ui, sans-serif", minHeight: isMobile ? "100%" : "auto" }}>
        <div data-vk-noprint="1" style={{ position: "sticky", top: 0, zIndex: 2, background: "#fff", borderBottom: "1px solid #e5e7eb",
          padding: isMobile ? "12px 16px" : "14px 20px", borderRadius: isMobile ? 0 : "14px 14px 0 0" }}>
          {/* Linha 1: título e ações. Linha 2: as escolhas do contrato, enxutas. */}
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <div style={{ flex: isMobile ? "1 1 100%" : "1 1 200px", minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>{titulo || "Contrato do projeto"}</div>
              <div style={{ fontSize: 11.5, color: "#6b7280", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {[orc && orc.id, cliente && cliente.nome].filter(Boolean).join(" · ")}</div>
            </div>
            <button type="button" data-vk-contrato-pdf="1" style={btnP} onClick={gerarPdf}>{somenteLeitura ? "PDF / Imprimir" : "Gerar PDF"}</button>
            <button type="button" data-vk-contrato-word="1" style={btn} disabled={gerandoWord} onClick={gerarWord}>{gerandoWord ? "Gerando…" : "Word"}</button>
            <button type="button" data-vk-contrato-fechar="1" style={btn} onClick={fechar}>Fechar</button>
          </div>
          {!somenteLeitura && <div data-vk-contrato-opcoes="1" style={{ display: "flex", alignItems: "center", gap: isMobile ? 10 : 16, flexWrap: "wrap", marginTop: 8, fontSize: 12, color: "#4b5563" }}>
            {assinantes.length > 0 && (
              <label style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0, maxWidth: "100%" }}>
                <span style={{ whiteSpace: "nowrap" }}>Assina</span>
                <span data-vk-contrato-assinante="1" style={{ display: "inline-block", minWidth: 0, maxWidth: isMobile ? "calc(100vw - 90px)" : 300 }}>
                <Selecao value={d.assinanteId} onChange={(e) => setAssinante(e.target.value)}
                  style={{ height: 30, maxWidth: "100%", border: "1px solid rgba(38,36,33,0.18)", borderRadius: 7, padding: "0 8px", fontFamily: "inherit", fontSize: 12.5, background: "#fff" }}>
                  {assinantes.map((a) => (
                    <option key={a.id} value={a.id}>{`${a.nome} — ${a.tipo === "procurador" ? "procurador" : "representante legal"}`}</option>
                  ))}
                </Selecao>
                </span>
              </label>
            )}
            <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span>Data</span>
              <input type="date" data-vk-contrato-data="1" value={dataAss} onChange={(e) => setDataAss(e.target.value)}
                style={{ height: 30, border: "1px solid rgba(38,36,33,0.18)", borderRadius: 7, padding: "0 6px", fontFamily: "inherit", fontSize: 12.5 }} />
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
              <input type="checkbox" data-vk-contrato-testemunhas="1" checked={testemunhas} onChange={(e) => setTestemunhas(e.target.checked)}
                style={{ width: 15, height: 15, margin: 0, accentColor: "#111827", cursor: "pointer" }} />
              <span>Testemunhas</span>
            </label>
            {opcoesExtras}
            {versoes.length > 0 && (
              <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span>Versão</span>
                <span data-vk-contrato-versao="1" style={{ display: "inline-block", minWidth: 0 }}>
                <Selecao value={String(verVersao)} onChange={(e) => { setVerVersao(Number(e.target.value) || 0); setEditando(null); }}
                  style={{ height: 30, border: "1px solid rgba(38,36,33,0.18)", borderRadius: 7, padding: "0 8px", fontFamily: "inherit", fontSize: 12.5, background: "#fff" }}>
                  <option value="0">{`${versaoAtual} (atual)`}</option>
                  {[...versoes].reverse().map((v) => <option key={v.versao} value={String(v.versao)}>{`${v.versao} · até ${cpDataBR(String(v.substituidaEm || "").slice(0, 10))}`}</option>)}
                </Selecao>
                </span>
              </label>
            )}
            {!antiga && podeAlterar && !alterando && (
              <button type="button" data-vk-contrato-alterar="1" onClick={() => { setAlterando(true); versionadoRef.current = false; setPainel(true); setConversa([]); setEntrada(""); }}
                style={LINK_CT}>Alterar contrato</button>
            )}
            {!antiga && (iaOk || condicoes.length > 0) && (
              <button type="button" data-vk-contrato-condicoes-abrir="1" onClick={() => setPainel((x) => !x)}
                style={{ background: "none", border: "none", padding: 0, color: "#0474f4", fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>
                {painel ? "Fechar ajustes" : `Ajustar com a IA${condicoes.length ? ` (${condicoes.length})` : ""}`}</button>
            )}
          </div>}
          {antiga && !somenteLeitura && (
            <div data-vk-contrato-vendo-versao="1" style={{ fontSize: 12, color: "#1e40af", background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: 8, padding: "7px 10px", marginTop: 10, lineHeight: 1.5 }}>
              Você está vendo a versão {antiga.versao}, como foi gerada{antiga.geradoEm ? ` em ${cpDataBR(String(antiga.geradoEm).slice(0, 10))}` : ""}. Foi substituída em {cpDataBR(String(antiga.substituidaEm || "").slice(0, 10))}{antiga.motivo ? ` — pedido: “${antiga.motivo}”` : ""}.{" "}
              <button type="button" onClick={() => setVerVersao(0)} style={{ ...LINK_CT, fontSize: 12 }}>Voltar para a atual</button>
            </div>
          )}
          {!antiga && !somenteLeitura && ctAtual.pendenteGerar && (
            <div data-vk-contrato-pendente="1" style={{ fontSize: 12, color: "#4b5563", marginTop: 8 }}>
              Versão {versaoAtual} alterada — gere o PDF ou o Word para enviar ao cliente.</div>
          )}
          {!antiga && !somenteLeitura && avisos}
          {!antiga && !somenteLeitura && faltas.length > 0 && (
            <div data-vk-contrato-faltas="1" style={{ fontSize: 12, color: "#b45309", marginTop: 10, lineHeight: 1.5 }}>
              Para o contrato sair completo, falta preencher — {faltas.join(" · ")}. Os espaços ficam em branco no documento.
            </div>
          )}
        </div>
        {painel && !antiga && !somenteLeitura && (
          <div data-vk-noprint="1" data-vk-contrato-condicoes="1" style={{ margin: isMobile ? "12px 16px 0" : "16px 20px 0", border: "1px solid #e5e7eb", borderRadius: 12, padding: 12, background: "#f8fafc", display: "grid", gap: 10 }}>
            {alterando && (
              <div data-vk-contrato-alteracao="1" style={{ display: "flex", gap: 10, alignItems: "flex-start", flexWrap: "wrap", fontSize: 12.5, color: "#1e3a8a", background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: 8, padding: "8px 10px", lineHeight: 1.5 }}>
                <div style={{ flex: "1 1 240px", minWidth: 0 }}>
                  {versionadoRef.current
                    ? <>Versão {versaoAtual} em alteração. A versão {versaoAtual - 1} está guardada em <b>Versão</b>, lá em cima.</>
                    : <>Alteração a pedido do cliente: escreva o que ele pediu. A primeira mudança cria a versão {versaoAtual + 1}; a versão {versaoAtual}, que ele recebeu, fica guardada.</>}
                </div>
                <button type="button" data-vk-contrato-concluir="1" onClick={() => { setAlterando(false); versionadoRef.current = false; setConversa([]); setEditando(null); }}
                  style={{ ...btn, height: 28 }}>Concluir alteração</button>
              </div>
            )}
            {(condicoes.length > 0 || mud.retiradas.length > 0) && (
              <div style={{ display: "grid", gap: 6 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: "#111827" }}>No contrato{versaoAtual > 1 ? <span style={{ fontWeight: 400, color: "#6b7280" }}> · o que mudou da versão {versaoAtual - 1} está marcado</span> : null}</div>
                {condicoes.map((c) => (
                  <div key={c.id} data-vk-contrato-condicao={c.id} style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 12.5, color: "#111827", background: "#fff", border: "1px solid #e5e7eb", borderRadius: 8, padding: "6px 8px" }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 11, color: "#6b7280", display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                        <span>{c.remover ? `${c.clausula || "Contrato"} · item tirado` : c.clausula ? `${c.clausula}${c.substitui ? " · substitui um item" : ""}` : `Cláusula nova · ${c.titulo}`}</span>
                        {mud.marca[c.id] && <span data-vk-contrato-marca={mud.marca[c.id]} style={{ fontSize: 10.5, fontWeight: 700, color: "#1d4ed8", background: "#dbeafe", borderRadius: 4, padding: "0 5px" }}>{c.remover ? `tirado na versão ${versaoAtual}` : mud.marca[c.id] === "nova" ? `nova na versão ${versaoAtual}` : `alterada na versão ${versaoAtual}`}</span>}
                      </div>
                      {editando && editando.id === c.id ? (
                        <div style={{ display: "grid", gap: 6, marginTop: 4 }}>
                          <textarea data-vk-contrato-editar-texto="1" rows={3} value={editando.texto} onChange={(e) => setEditando({ id: c.id, texto: e.target.value })}
                            style={{ width: "100%", boxSizing: "border-box", border: "1px solid #d1d5db", borderRadius: 6, padding: "6px 8px", fontSize: 12.5, fontFamily: "inherit", resize: "vertical", lineHeight: 1.45 }} />
                          <div style={{ display: "flex", gap: 6 }}>
                            <button type="button" data-vk-contrato-editar-gravar="1" style={{ ...btnP, height: 28 }} disabled={!cpTexto(editando.texto)}
                              onClick={() => { gravarCondicoes(condicoes.map((x) => (x.id === c.id ? { ...x, texto: cpTexto(editando.texto) } : x))); setEditando(null); }}>Gravar</button>
                            <button type="button" style={{ ...btn, height: 28 }} onClick={() => setEditando(null)}>Cancelar</button>
                          </div>
                        </div>
                      ) : c.remover
                        ? <div style={{ lineHeight: 1.45, color: "#9ca3af", textDecoration: "line-through" }}>{c.substitui}</div>
                        : <div style={{ lineHeight: 1.45 }}>{c.texto}</div>}
                    </div>
                    {typeof aoGuardar === "function" && !c.remover && !(editando && editando.id === c.id) && (
                      <button type="button" data-vk-contrato-editar={c.id} onClick={() => setEditando({ id: c.id, texto: c.texto })} style={{ ...LINK_CT, fontSize: 11.5, fontWeight: 500, padding: "0 2px" }}>editar</button>
                    )}
                    {typeof aoGuardar === "function" && <button type="button" aria-label={c.remover ? "Devolver o item ao contrato" : "Tirar condição"} title={c.remover ? "Devolver o item ao contrato" : "Tirar condição"} onClick={() => gravarCondicoes(condicoes.filter((x) => x.id !== c.id))}
                      style={{ border: "none", background: "none", color: "#9ca3af", cursor: "pointer", fontSize: 16, padding: "0 4px" }}>×</button>}
                  </div>
                ))}
                {mud.retiradas.map((c) => (
                  <div key={"r" + c.id} data-vk-contrato-retirada={c.id} style={{ fontSize: 12, color: "#6b7280", background: "#fff", border: "1px dashed #e5e7eb", borderRadius: 8, padding: "6px 8px" }}>
                    <span style={{ fontSize: 10.5, fontWeight: 700, color: "#b45309", marginRight: 6 }}>{`saiu na versão ${versaoAtual}`}</span>
                    <span style={{ textDecoration: "line-through" }}>{c.remover ? c.substitui : c.texto}</span>
                  </div>
                ))}
              </div>
            )}
            {iaOk && (
              <div data-vk-contrato-conversa="1" style={{ display: "grid", gap: 8 }}>
                {conversa.length === 0 && <div style={{ fontSize: 12.5, color: "#6b7280" }}>{alterando
                  ? "Escreva a alteração que o cliente pediu: mudar, acrescentar ou tirar. A IA mexe só no que foi pedido e você confere antes de aplicar."
                  : "Escreva as condições que quer no contrato. A IA redige, põe na cláusula certa e você pode pedir ajustes na conversa."}</div>}
                <div style={{ display: "grid", gap: 8, maxHeight: isMobile ? 420 : 520, overflowY: "auto", paddingRight: 2 }}>
                  {conversa.map((m, i) => (m.autor === "voce" ? (
                    <div key={i} data-vk-contrato-msg="voce" style={{ justifySelf: "end", maxWidth: "88%", background: "#111827", color: "#fff", borderRadius: "12px 12px 4px 12px", padding: "8px 11px", fontSize: 13, lineHeight: 1.45, whiteSpace: "pre-wrap" }}>{m.texto}</div>
                  ) : (
                    <div key={i} data-vk-contrato-msg="ia" style={{ justifySelf: "start", width: "100%", maxWidth: "100%", boxSizing: "border-box", background: "#fff", border: "1px solid #e5e7eb", borderRadius: "12px 12px 12px 4px", padding: "8px 11px", display: "grid", gap: 6 }}>
                      {m.erro && <div style={{ fontSize: 12.5, color: "#b91c1c" }}>{m.erro}</div>}
                      {m.mensagem && <div style={{ fontSize: 13, color: m.incluido ? "#047857" : "#111827", lineHeight: 1.45 }}>{m.mensagem}</div>}
                      {m.observacoes && <div data-vk-contrato-observacoes="1" style={{ fontSize: 12.5, color: "#b45309", lineHeight: 1.5 }}>{m.observacoes}</div>}
                      {m.propostas && i !== iUltima && <div style={{ fontSize: 11.5, color: "#9ca3af" }}>{m.propostas.length} {m.propostas.length === 1 ? "sugestão" : "sugestões"} · {m.incluidas ? "incluídas no contrato" : "versão anterior"}</div>}
                      {m.propostas && i === iUltima && m.propostas.length === 0 && <div style={{ fontSize: 12.5, color: "#6b7280" }}>Nada para incluir.</div>}
                      {m.propostas && i === iUltima && m.propostas.map((p) => (
                        <div key={p.chave} data-vk-contrato-proposta={p.chave} style={{ border: "1px solid #e5e7eb", borderRadius: 8, padding: 8, display: "grid", gap: 6, background: "#fafafb" }}>
                          <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 11.5, color: "#4b5563", cursor: "pointer" }}>
                            <input type="checkbox" checked={p.incluir} onChange={(e) => mudaProposta(p.chave, { incluir: e.target.checked })} style={{ width: 15, height: 15, margin: 0, accentColor: "#111827" }} />
                            {p.remover ? `Tirar do contrato${p.clausula ? ` (cláusula ${p.clausula})` : ""}` : p.clausula ? `Na cláusula ${p.clausula}${p.substitui ? " — no lugar do item atual" : ""}` : `Cláusula nova — ${p.titulo}`}
                          </label>
                          {p.substitui && <div style={{ fontSize: 11.5, color: "#9ca3af", textDecoration: "line-through", lineHeight: 1.4 }}>{p.substitui}</div>}
                          {!p.remover && <textarea value={p.texto} rows={3} onChange={(e) => mudaProposta(p.chave, { texto: e.target.value })}
                            style={{ width: "100%", boxSizing: "border-box", border: "1px solid #d1d5db", borderRadius: 6, padding: "6px 8px", fontSize: 12.5, fontFamily: "inherit", resize: "vertical", lineHeight: 1.45, background: "#fff" }} />}
                        </div>
                      ))}
                      {m.propostas && i === iUltima && m.propostas.length > 0 && (
                        <div><button type="button" data-vk-contrato-incluir="1" style={btnP} disabled={!m.propostas.some((p) => p.incluir && (cpTexto(p.texto) || p.remover))} onClick={incluir}>{alterando ? "Aplicar no contrato" : "Incluir no contrato"}</button></div>
                      )}
                    </div>
                  )))}
                  {pensando && <div data-vk-contrato-pensando="1" style={{ justifySelf: "start", fontSize: 12.5, color: "#6b7280", padding: "4px 2px" }}>A IA está redigindo…</div>}
                  <div ref={fimRef} />
                </div>
                <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
                  <textarea data-vk-contrato-entrada="1" rows={2} value={entrada} onChange={(e) => setEntrada(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enviar(); } }}
                    placeholder={ultima ? "Digite o que quer mudar nas sugestões" : alterando ? "Digite a alteração que o cliente pediu" : "Digite as condições que quer no contrato"}
                    style={{ flex: 1, minWidth: 0, boxSizing: "border-box", border: "1px solid #d1d5db", borderRadius: 10, padding: "8px 10px", fontSize: 13, fontFamily: "inherit", resize: "vertical", lineHeight: 1.45, background: "#fff" }} />
                  <button type="button" data-vk-contrato-enviar="1" style={{ ...btnP, height: 38, background: cpTexto(entrada) && !pensando ? "#0474f4" : "#93c5fd" }} disabled={!cpTexto(entrada) || pensando} onClick={enviar}>Enviar</button>
                </div>
                {conversa.length > 0 && <button type="button" data-vk-contrato-nova="1" onClick={() => { setConversa([]); setEntrada(""); }}
                  style={{ justifySelf: "start", background: "none", border: "none", padding: 0, color: "#6b7280", fontSize: 12, cursor: "pointer", fontFamily: "inherit", textDecoration: "underline" }}>Nova conversa</button>}
              </div>
            )}
            <div style={{ fontSize: 11, color: "#9ca3af" }}>A redação é uma sugestão: confira antes de assinar e, em caso de dúvida, consulte um advogado.</div>
          </div>
        )}
        <div ref={docRef} style={{ padding: isMobile ? "18px 16px 28px" : "26px 34px 36px" }}>
          <ContratoDocumento documento={dMostra} />
        </div>
      </div>
    </div>
  );
}

// ── Contrato de gestão de obra ──────────────────────────────────
// Um botão na obra: as partes vêm do cadastro do cliente e do escritório, o
// endereço e a referência, da obra; o texto é o do modelo de gerenciamento
// (contratos-obra.jsx). Condições, alterações com a IA, versões, PDF e Word
// são os mesmos do contrato do projeto. O contrato fica em obra.contratos,
// como os gerados pelo gerador (e alimenta as contas da obra do mesmo jeito).
function cgRegistro(ct) {
  const c = ct || {};
  return { condicoes: c.condicoes || [], versoes: c.versoes, versao: c.versao, geradoEm: c.geradoEm, data: c.dataAssinatura, assinante: c.assinanteId,
    testemunhas: c.testemunhas, numero: c.numeroContrato, pendenteGerar: c.pendenteGerar, alteradoEm: c.alteradoEm, motivo: c.motivo };
}
function cgDoRegistro(ct, r) {
  const x = r || {};
  return { ...ct, condicoes: x.condicoes || [], versoes: x.versoes, versao: x.versao, geradoEm: x.geradoEm || ct.geradoEm,
    dataAssinatura: x.data || ct.dataAssinatura, assinanteId: x.assinante || "", testemunhas: x.testemunhas !== false,
    pendenteGerar: !!x.pendenteGerar, alteradoEm: x.alteradoEm, motivo: x.motivo };
}
function ModalContratoDeGestao({ contrato, obra, data, aoGravarContrato, onClose, isMobile, somenteLeitura }) {
  const [ct, setCt] = useState(contrato);
  const [valor, setValor] = useState(() => (Number(contrato.valor) > 0 ? cpMoeda(contrato.valor) : ""));
  const [parcelas, setParcelas] = useState(() => String(contrato.parcelas || ""));
  const [dia, setDia] = useState(() => String(contrato.diaVencimento || ""));
  const ctRef = useRef(ct); ctRef.current = ct;
  // só leitura (o cliente): nada grava
  const gravar = (novo) => { if (somenteLeitura) return novo; const salvo = aoGravarContrato(novo) || novo; setCt(salvo); return salvo; };
  // mudou o calendário: as datas ajustadas à mão nas parcelas deste contrato saem
  const semAjustes = (c) => {
    const aj = { ...(c.ajustesVencimento || {}) };
    for (const k of Object.keys(aj)) if (k.startsWith(`${c.id}:`)) delete aj[k];
    return { ...c, ajustesVencimento: Object.keys(aj).length ? aj : undefined };
  };
  const num = (t) => { const n = Number(String(t || "").replace(/\./g, "").replace(",", ".")); return Number.isFinite(n) ? n : 0; };
  // forcar: grava mesmo sem mudança (o botão "Atualizar parcelas" refaz as contas)
  const fecharValores = (forcar) => {
    const v = Math.round(num(valor) * 100) / 100, p = Math.max(0, Math.floor(num(parcelas))), d = Math.min(31, Math.max(0, Math.floor(num(dia))));
    const c = ctRef.current;
    setValor(v ? cpMoeda(v) : "");
    if (v === (Number(c.valor) || 0) && p === (Number(c.parcelas) || 0) && d === (Number(c.diaVencimento) || 0)) { if (forcar === true) gravar(c); return; }
    const novo = { ...c, valor: v || "", parcelas: p || "", diaVencimento: d || "" };
    gravar(d === (Number(c.diaVencimento) || 0) ? novo : semAjustes(novo));
  };
  const [atualizadoAs, setAtualizadoAs] = useState("");
  const atualizarParcelas = () => { fecharValores(true); setAtualizadoAs(new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })); };
  const parcelasHoje = typeof contasDoContrato === "function" && Number(ct.valor) > 0 ? contasDoContrato({ ...ct, obraId: (obra && obra.id) || ct.obraId }) : [];
  const dataBr = (iso) => String(iso || "").slice(0, 10).split("-").reverse().join("/");
  const primeiraData = typeof primeiraParcelaDoContrato === "function" ? primeiraParcelaDoContrato(ct) : (ct.primeiraParcelaEm || "");
  const orc = { id: ct.numeroContrato ? `Contrato ${ct.numeroContrato}` : "", clienteId: ct.clienteId, contrato: cgRegistro(ct) };
  const montar = (_o, { cliente, escritorio, dataAssinatura, assinante, testemunhas, condicoes }) => {
    const prest = typeof prestadorDoEscritorio === "function" ? prestadorDoEscritorio(escritorio, assinante) : null;
    const doc = montarContrato({ ...ct, dataAssinatura }, { cliente, obra, prestador: prest, condicoes });
    return { ...doc, servicos: [{ descricao: "Gerenciamento de obra" }], assinanteId: prest ? prest.assinanteId : "", testemunhas: testemunhas !== false,
      numeroContrato: ct.numeroContrato || "", faltaCliente: cpFaltaNoCliente(cliente), faltaEscritorio: typeof faltaNoEscritorio === "function" ? faltaNoEscritorio(escritorio) : [] };
  };
  const campo = { height: 30, border: "1px solid rgba(38,36,33,0.18)", borderRadius: 7, padding: "0 8px", fontFamily: "inherit", fontSize: 12.5, boxSizing: "border-box" };
  const opcoes = (
    <>
      <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <span>Valor R$</span>
        <input data-vk-gestao-valor="1" inputMode="decimal" value={valor} placeholder="0,00" onChange={(e) => setValor(e.target.value.replace(/[^\d.,]/g, ""))} onBlur={() => fecharValores()}
          onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} style={{ ...campo, width: 110 }} />
      </label>
      <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <span>Parcelas</span>
        <input data-vk-gestao-parcelas="1" inputMode="numeric" value={parcelas} placeholder="0" onChange={(e) => setParcelas(e.target.value.replace(/\D/g, "").slice(0, 3))} onBlur={() => fecharValores()}
          onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} style={{ ...campo, width: 56 }} />
      </label>
      <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <span>1ª parcela</span>
        <span data-vk-gestao-primeira="1" style={{ display: "inline-block", minWidth: 0 }}>
        <Selecao value={ct.meioPrimeiraParcela === "pix" ? "pix" : "boleto"}
          onChange={(e) => { const c = ctRef.current; gravar({ ...c, meioPrimeiraParcela: e.target.value === "pix" ? "pix" : "" }); }}
          style={{ ...campo, background: "#fff" }}>
          <option value="pix">PIX</option>
          <option value="boleto">Boleto</option>
        </Selecao>
        </span>
      </label>
      <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <span>Vence em</span>
        <input type="date" data-vk-gestao-primeira-data="1" value={primeiraData}
          onChange={(e) => { const v = e.target.value, c = ctRef.current; gravar(semAjustes({ ...c, primeiraParcelaEm: v || "", primeiraNaAssinatura: false })); }}
          style={{ ...campo, width: 140 }} />
      </label>
      <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <span>Demais</span>
        <span data-vk-gestao-demais="1" style={{ display: "inline-block", minWidth: 0 }}>
        <Selecao value={ct.demaisVencem === "30dias" ? "30dias" : "dia"}
          onChange={(e) => { const c = ctRef.current; gravar(semAjustes({ ...c, demaisVencem: e.target.value === "30dias" ? "30dias" : "" })); }}
          style={{ ...campo, background: "#fff" }}>
          <option value="dia">todo dia</option>
          <option value="30dias">a cada 30 dias</option>
        </Selecao>
        </span>
        {ct.demaisVencem !== "30dias" && (
          <input data-vk-gestao-dia="1" inputMode="numeric" value={dia} placeholder="5" aria-label="Dia do vencimento das demais" onChange={(e) => setDia(e.target.value.replace(/\D/g, "").slice(0, 2))} onBlur={() => fecharValores()}
            onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} style={{ ...campo, width: 48 }} />
        )}
      </label>
      <div data-vk-gestao-parcelas-resumo="1" style={{ flexBasis: "100%", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 12, color: "#4b5563" }}>
        <button type="button" data-vk-gestao-atualizar="1" onClick={atualizarParcelas}
          style={{ ...campo, background: "#fff", cursor: "pointer", fontWeight: 600, color: "#111827" }}>Atualizar parcelas</button>
        {parcelasHoje.length > 0 && (
          <span style={{ minWidth: 0 }}>{parcelasHoje.map((x) => `${dataBr(x.vencimento) || "sem data"} ${x.meio === "pix" ? "PIX" : x.meio === "boleto" ? "boleto" : ""}`.trim()).join(" · ")}</span>
        )}
        {atualizadoAs && <span data-vk-gestao-atualizado="1" style={{ color: "#047857" }}>Contas a pagar atualizadas às {atualizadoAs}</span>}
      </div>
    </>
  );
  const avisos = !(Number(ct.valor) > 0) ? (
    <div data-vk-gestao-sem-valor="1" style={{ fontSize: 12, color: "#b45309", marginTop: 8 }}>Informe o valor da gestão e o número de parcelas: o contrato sai com eles na cláusula de pagamento.</div>
  ) : null;
  return (
    <ModalContratoDoProjeto orc={orc} data={data} isMobile={isMobile} onClose={onClose} titulo="Contrato de gestão de obra" abrirAjustes={!somenteLeitura && !(contrato.condicoes || []).length}
      montar={montar} opcoesExtras={somenteLeitura ? null : opcoes} avisos={somenteLeitura ? null : avisos} somenteLeitura={!!somenteLeitura}
      aoGuardar={somenteLeitura ? undefined : (o) => gravar(cgDoRegistro(ctRef.current, o && o.contrato))} />
  );
}
