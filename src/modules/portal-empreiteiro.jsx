// ══════════════════════════════════════════════════════════════
// PORTAL DE COTAÇÃO — PRESTADORES DE SERVIÇOS
// ══════════════════════════════════════════════════════════════
// (nasceu como "portal do empreiteiro": os nomes internos — pe*, rota
// /empreiteiro/, obra.portalEmpreiteiro — ficaram, para não quebrar os
// links já mandados nem os dados gravados)
// Um link por prestador do cadastro (empreiteiro, pintor, eletricista,
// serralheiro…). O escritório escolhe, entre todas as obras dos clientes,
// quais cada um pode orçar — e, em cada obra, quais etapas: o pintor vê a
// pintura, o eletricista a elétrica (etapasPorObra no link dele).
//
// Na obra, o escritório publica o que o empreiteiro vê (obra.portalEmpreiteiro):
//   - os dados da obra em tabela (sem endereço nem proprietário);
//   - as etapas com os quantitativos, tirados do Orçamento da obra;
//   - prazo para responder, início previsto, pagamento proposto.
// O empreiteiro dá o preço de cada etapa em duas modalidades — só mão de
// obra e mão de obra + material — ou marca "Não faço". O orçamento dele cai
// em obra.orcamentosEmpreiteiros[fornecedorId], campo que só o portal grava
// (o servidor guarda o do banco quando o escritório grava a obra).
//
// O comparativo põe, em cada etapa, a mão de obra de cada um somada ao
// material calculado pelo VICKE ao lado da empreitada com material, e marca
// a opção mais barata. O custo de material do VICKE não vai para o portal.

const PE_AREA_EXTERNA = ["Contrapisos Externos", "Muro Divisa", "Muro Arrimo", "Piscina"];
// Etapas que não costumam ir para o empreiteiro: ficam desmarcadas, e o
// escritório marca se quiser.
const PE_FORA_POR_PADRAO = ["Locação Equipamentos"];
const PE_GRUPOS = ["Bruto", "Acabamento", "Área externa", "Outros serviços"];

function peNum(v) {
  if (typeof v === "string") {
    let t = v.replace(/[^\d,.-]/g, "");
    if (t.indexOf(",") >= 0) t = t.replace(/\./g, "").replace(",", ".");
    else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
    v = t;
  }
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}
const peR2 = (n) => Math.round(peNum(n) * 100) / 100;
function peMoeda(v) {
  return "R$ " + peNum(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function peQtd(v) {
  return peNum(v).toLocaleString("pt-BR", { maximumFractionDigits: 2 });
}
// Número digitado (pt-BR) → número, ou null quando vazio
function peNumeroDigitado(v) {
  if (v === "" || v == null) return null;
  const t = String(v).trim();
  if (!t) return null;
  const n = peNum(t);
  return n >= 0 ? peR2(n) : null;
}
function peIdDaEtapa(nome) {
  return String(nome || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "etapa";
}
function peGrupoDaLinha(linha) {
  if (PE_AREA_EXTERNA.includes(linha.etapa)) return "Área externa";
  return linha.tipo === "Acabamento" ? "Acabamento" : "Bruto";
}

// Etapas do Orçamento da obra, com os materiais e quantidades de cada uma.
// Os prestadores (mão de obra estimada) ficam de fora: é isso que se cota.
function peEtapasDoOrcamento(orcamento) {
  const itens = orcamento && Array.isArray(orcamento.itens) ? orcamento.itens : [];
  const mapa = new Map();
  for (const i of itens) {
    if (!i || !i.etapa || i.tipo === "Prestadores de serviços") continue;
    if (!(peNum(i.qtd) > 0)) continue;
    const id = peIdDaEtapa(i.etapa);
    let e = mapa.get(id);
    if (!e) {
      e = { id, nome: i.etapa, grupo: peGrupoDaLinha(i), ordem: peNum(i.ordem), itens: [], materialVicke: 0,
        incluir: !PE_FORA_POR_PADRAO.includes(i.etapa) };
      mapa.set(id, e);
    }
    e.ordem = Math.min(e.ordem, peNum(i.ordem));
    const chave = (i.item || "") + "|" + (i.unidade || "");
    const ja = e.itens.find((x) => x._k === chave);
    if (ja) ja.qtd += peNum(i.qtd);
    else e.itens.push({ _k: chave, nome: i.item || "", unidade: i.unidade || "", qtd: peNum(i.qtd) });
    e.materialVicke += peNum(i.total);
  }
  return [...mapa.values()]
    .sort((a, b) => (PE_GRUPOS.indexOf(a.grupo) - PE_GRUPOS.indexOf(b.grupo)) || (a.ordem - b.ordem))
    .map((e) => ({ id: e.id, nome: e.nome, grupo: e.grupo, incluir: e.incluir, materialVicke: peR2(e.materialVicke),
      itens: e.itens.map((x) => ({ nome: x.nome, unidade: x.unidade, qtd: peR2(x.qtd) })) }));
}

// ── Ficha da reforma ──
// O que o prestador precisa saber de uma reforma: o imóvel, os cômodos em que
// se mexe (só eles), os acabamentos novos e as condições de trabalho. Tudo
// vai em linhas [rótulo, valor] dentro de "dados"; o rótulo diz em que bloco
// a linha aparece. Portões, muro, paredes, telhado e esquadrias não entram:
// já estão nas tabelas Demolição e Construção nova.
const PE_COMODO = "Cômodo · ";
// escolhas do escritório (em branco, não aparecem para o prestador)
const PE_ESCOLHAS_REFORMA = [
  { rotulo: "Pintura", bloco: "acab", opcoes: ["Só o que é novo", "Os cômodos reformados", "A casa toda", "Não entra"] },
  { rotulo: "Elétrica", bloco: "acab", opcoes: ["Não mexe", "Parcial: pontos novos e mudanças", "Refazer toda"] },
  { rotulo: "Hidráulica e esgoto", bloco: "acab", opcoes: ["Não mexe", "Parcial: pontos novos e mudanças", "Refazer toda"] },
  { rotulo: "Imóvel durante a obra", bloco: "cond", opcoes: ["Vazio", "Ocupado", "Ocupado em parte"] },
  { rotulo: "Dias e horários", bloco: "cond", opcoes: ["Dias úteis, horário comercial", "Dias úteis e sábado de manhã", "Sem restrição"] },
  { rotulo: "Acesso e caçamba", bloco: "cond", opcoes: ["Acesso fácil, caçamba no terreno", "Acesso fácil, caçamba na rua", "Acesso difícil, sem lugar para caçamba"] },
  { rotulo: "Água e energia no local", bloco: "cond", opcoes: ["Água e energia", "Só água", "Só energia", "Não tem"] },
  { rotulo: "Retirada do entulho", bloco: "cond", opcoes: ["Por conta do prestador", "Por conta do proprietário"] },
  { rotulo: "Visita antes de orçar", bloco: "cond", opcoes: ["Obrigatória", "Recomendada", "Não precisa"] },
];
const PE_ACABAMENTOS_REFORMA = ["Piso novo", "Revestimento de parede novo", "Bancadas novas", "Forro novo", "Soleiras e peitoris"];
function peBlocoDaLinha(rotulo) {
  const r = String(rotulo || "");
  if (r.indexOf(PE_COMODO) === 0) return "comodos";
  if (PE_ACABAMENTOS_REFORMA.includes(r)) return "acab";
  const e = PE_ESCOLHAS_REFORMA.find((x) => x.rotulo === r);
  return e ? e.bloco : "obra";
}
// As linhas separadas nos blocos da tela (obra nova só tem o primeiro)
function peBlocosDosDados(linhas) {
  const b = { obra: [], comodos: [], acab: [], cond: [] };
  for (const l of linhas || []) if (l && l[0]) { const k = peBlocoDaLinha(l[0]); b[k].push(k === "comodos" ? [String(l[0]).slice(PE_COMODO.length), l[1]] : l); }
  return b;
}
function peOrdenarDados(linhas) {
  const ordem = ["obra", "comodos", "acab", "cond"], pos = (r) => { const i = PE_ACABAMENTOS_REFORMA.indexOf(r); return i >= 0 ? i : 100 + PE_ESCOLHAS_REFORMA.findIndex((x) => x.rotulo === r); };
  return (linhas || []).map((l, i) => ({ l, i, b: ordem.indexOf(peBlocoDaLinha(l && l[0])) }))
    .sort((x, y) => x.b - y.b || (x.b >= 2 ? pos(x.l[0]) - pos(y.l[0]) : 0) || x.i - y.i).map((x) => x.l);
}
function peLinhaDoComodo(c) {
  const sv = (c.servicos || []).join(" · ");
  return [PE_COMODO + String(c.nome || "Ambiente").slice(0, 45), [`${peQtd(c.area)} m²`, sv].filter(Boolean).join(" · ").slice(0, 158)];
}
// Piso e rodapé dos cômodos marcados: o rodapé é do piso novo, vai na mesma linha
function peLinhaDoPiso(comodos, produto) {
  const com = (comodos || []).filter((c) => peNum(c.pisoM2) > 0);
  const m2 = com.reduce((t, c) => t + peNum(c.pisoM2), 0); if (!(m2 > 0)) return null;
  const leva = (c) => (typeof rodapePadraoDoComodo === "function" ? rodapePadraoDoComodo(c.comodo, c.nome) : true);
  const rod = com.filter(leva).reduce((t, c) => t + peNum(c.rodapeM), 0);
  return ["Piso novo", [`${peQtd(m2)} m²`, produto, rod > 0 ? `mais ${peQtd(rod)} m de rodapé` : ""].filter(Boolean).join(" · ").slice(0, 158)];
}
// Marca ou desmarca um cômodo na ficha; o piso acompanha os marcados
function peDadosComComodo(dados, comodos, nome, sim, produto) {
  const rot = (c) => peLinhaDoComodo(c)[0], marc = new Set((dados || []).filter((l) => peBlocoDaLinha(l[0]) === "comodos").map((l) => l[0]));
  const alvo = (comodos || []).find((c) => c.nome === nome); if (!alvo) return dados || [];
  if (sim) marc.add(rot(alvo)); else marc.delete(rot(alvo));
  const antes = new Map((dados || []).map((l) => [l[0], l])), escolhidos = (comodos || []).filter((c) => marc.has(rot(c)));
  const piso = peLinhaDoPiso(escolhidos, produto);
  return peOrdenarDados([...(dados || []).filter((l) => peBlocoDaLinha(l[0]) !== "comodos" && l[0] !== "Piso novo"),
    ...escolhidos.map((c) => antes.get(rot(c)) || peLinhaDoComodo(c)), ...(piso ? [piso] : [])]);
}
// Escolha do escritório (pintura, imóvel ocupado…): em branco, a linha sai
function peDadosComEscolha(dados, rotulo, valor) {
  const resto = (dados || []).filter((l) => l[0] !== rotulo);
  return peOrdenarDados(valor ? [...resto, [rotulo, valor]] : resto);
}
// "Refazer pelo projeto": os números vêm do projeto; as escolhas e os cômodos
// que o escritório marcou à mão ficam
function peDadosRefeitos(dados, obra, cliente) {
  const novos = peDadosDaObra(obra, cliente);
  if (!(obra && obra.projeto && obra.projeto.tipoObra === "reforma")) return novos;
  const comodos = (peMemorialDaObra(obra) || {}).comodos || [], produto = peProdutoDoPiso(obra), tinha = new Set((dados || []).map((l) => l && l[0]));
  let r = novos;
  for (const c of comodos) if (!c.reforma && tinha.has(peLinhaDoComodo(c)[0])) r = peDadosComComodo(r, comodos, c.nome, true, produto);
  return peOrdenarDados([...r, ...(dados || []).filter((l) => l && l[1] && PE_ESCOLHAS_REFORMA.some((x) => x.rotulo === l[0]))]);
}
function peProdutoDoPiso(obra) {
  let cp = null;
  try { if (typeof normalizarProjeto === "function") cp = normalizarProjeto(obra.projeto); } catch (e) { cp = null; }
  const s = ((cp || (obra && obra.projeto) || {}).pisos || {}).pisoInterno || {};
  return s.produto || s.formato || "";
}

// Dados da obra em tabela, lidos do projeto do Orçamento — um resumo que se
// lê de relance: onde é, o que é, o que se faz (com as metragens) e com que
// materiais (telha, forro, piso, esquadrias, aquecimento…). Lê o projeto já
// normalizado (normalizarProjeto, orcamento-obra.jsx), que inclui o que veio
// do desenho do Projetar; fora do app (portal público) cai na leitura direta.
function peDadosDaObra(obra, cliente) {
  const pr = obra && obra.projeto;
  const cidade = peCidadeDaObra(obra, cliente);
  if (!pr) return cidade ? [["Cidade", cidade]] : [];
  let cp = null;
  try { if (typeof normalizarProjeto === "function") cp = normalizarProjeto(pr); } catch (e) { cp = null; }
  if (!cp) {
    const ex = pr.externa || {}, mu = ex.muroDivisa || {}, ar = pr.arrimo || {}, pi = pr.piscina || {};
    cp = {
      tipoObra: pr.tipoObra === "reforma" ? "reforma" : "nova", tipologia: pr.tipologia === "Sobrado" ? "Sobrado" : "Térrea",
      padrao: typeof padraoObra === "function" ? padraoObra(pr) : pr.padrao,
      areaConstruida: peNum((pr.arquitetura || {}).areaConstruida), pavimentacaoExterna: peNum(ex.pavimentacao),
      comprimentoMuroDivisa: peNum(mu.comprimento), alturaMuroDivisa: peNum(mu.altura),
      comprimentoArrimo: peNum(ar.comprimento), alturaArrimo: peNum(ar.altura),
      temPiscina: pr.temPiscina == null ? peNum(pi.areaConstruida) > 0 : !!pr.temPiscina, areaConstruidaPiscina: peNum(pi.areaConstruida),
      ambientes: pr.ambientes || {},
    };
  }
  const m2 = (v) => (peNum(v) > 0 ? `${peQtd(v)} m²` : "");
  const m = (v) => (peNum(v) > 0 ? `${peQtd(v)} m` : "");
  const plural = (n, um, varios) => `${peQtd(n)} ${n > 1 ? varios : um}`;
  const junta = (l) => l.filter(Boolean).join(" · ");
  const linhas = [];
  const add = (rot, val) => { if (val) linhas.push([rot, String(val)]); };
  const reforma = cp.tipoObra === "reforma";

  // ── A obra ──
  add("Cidade", cidade);
  add("Tipo", reforma ? "Reforma" : cp.tipologia === "Sobrado" ? "Construção nova · sobrado" : "Construção nova · casa térrea");
  const memo = reforma ? peMemorialDaObra(obra) : null, res = memo && memo.resumo;
  if (reforma && res) {
    add("Área construída existente (que fica)", m2(res.areaExistente));
    add("Área nova (ampliação)", m2(res.areaNova));
    add("Área coberta demolida", m2(res.areaDemolida));
  } else add(reforma ? "Área nova (ampliação)" : "Área construída", m2(cp.areaConstruida));
  if (!reforma) add("Pavimentos", cp.tipologia === "Sobrado" ? "2" : "1");
  if (reforma && memo && memo.casa) {
    add("Pavimentos", String(memo.casa.pavimentos || 1));
    if (memo.casa.peDireito > 0) add("Pé-direito", `${peNum(memo.casa.peDireito).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m`);
  }
  add("Padrão", cp.padrao);
  // reforma com desenho: só os cômodos em que se mexe e os acabamentos novos
  if (reforma && memo && memo.doDesenho) {
    const pi = cp.pisos || {}, com = (memo.comodos || []).filter((c) => c.reforma);
    for (const c of com) linhas.push(peLinhaDoComodo(c));
    const piso = peLinhaDoPiso(com, peProdutoDoPiso(obra)); if (piso) linhas.push(piso);
    const rev = pi.revestimentoInterno; if (rev && peNum(rev.m2) > 0) add("Revestimento de parede novo", junta([m2(rev.m2), rev.produto || rev.formato]));
    const banc = (Array.isArray(pi.bancadas) ? pi.bancadas : []).filter((b) => peNum(b.comprimento) > 0);
    if (banc.length) add("Bancadas novas", `${banc.length} · ${m(banc.reduce((s, b) => s + peNum(b.comprimento), 0))}`);
    const forro = (Array.isArray(cp.forros) ? cp.forros : []).reduce((s, f) => s + peNum(f && f.area), 0);
    add("Forro novo", m2(forro));
    return peOrdenarDados(linhas);
  }
  const amb = cp.ambientes || pr.ambientes || {};
  const n = (k) => Math.max(0, Math.round(peNum(amb[k])));
  const suites = n("suite") + n("suiteMaster");
  const dorm = n("dormitorio") + suites;
  const banh = n("wc") + n("wcSuite") + n("wcSuiteMaster") + n("lavabo") + n("lavaboLazer");
  const partes = [];
  if (dorm) partes.push(`${dorm} dormitório${dorm > 1 ? "s" : ""}${suites ? ` (${suites} suíte${suites > 1 ? "s" : ""})` : ""}`);
  if (banh) partes.push(`${banh} banheiro${banh > 1 ? "s" : ""}`);
  add("Cômodos", junta(partes));
  if (cp.tamanhoComodos && cp.tamanhoComodos !== "Médio") add("Tamanho dos cômodos", cp.tamanhoComodos);

  // ── O que se faz ──
  if (reforma && memo) {
    // o que se demole e o que se constrói estão nas tabelas Demolição e Construção nova
  } else if (reforma && cp.existente && typeof ITENS_EXISTENTE !== "undefined") {
    for (const it of ITENS_EXISTENTE) {
      const l = cp.existente[it.id] || {};
      const un = (v) => (it.unidade === "un" ? (peNum(v) > 0 ? `${peQtd(v)} un` : "") : m2(v));
      const tipo = it.id === "forro" && l.tipo && typeof FORRO_TIPOS !== "undefined" ? ((FORRO_TIPOS.find((f) => f.id === l.tipo) || {}).nome || "") : "";
      const v = junta([
        it.remover && un(l.remover) ? `demolir/retirar ${un(l.remover)}` : "",
        it.executar && un(l.executar) ? `${it.id === "pintura" ? "pintar" : "executar"} ${un(l.executar)}` : "",
      ]);
      if (v) add(it.nome, junta([v, tipo]));
    }
  } else if (!reforma) {
    add("Paredes de alvenaria", m2(cp.m2ParedesTotal));
    const esc = Array.isArray(cp.escadas) ? cp.escadas.length : 0;
    if (esc) add("Escadas", String(esc));
  }

  // ── Cobertura ──
  const tel = (Array.isArray(cp.coberturas) ? cp.coberturas : []).filter((t) => t && (t.tipo || (t.comprimento > 0 && t.largura > 0)));
  tel.forEach((t, k) => {
    const area = peNum(t.comprimento) * peNum(t.largura);
    add(tel.length > 1 ? `Telhado ${k + 1}` : "Telhado", junta([
      t.tipo,
      peNum(t.aguas) > 0 ? plural(peNum(t.aguas), "água", "águas") : "",
      peNum(t.inclinacao) > 0 ? `inclinação ${peQtd(peNum(t.inclinacao) * 100)}%` : "",
      area > 0 ? `${m2(area)} em planta` : "",
    ]));
  });

  // ── Acabamentos ──
  const forros = (Array.isArray(cp.forros) ? cp.forros : []).filter((f) => peNum(f.area) > 0);
  if (forros.length) {
    const porTipo = new Map();
    for (const f of forros) {
      const nome = (typeof FORRO_TIPOS !== "undefined" && (FORRO_TIPOS.find((x) => x.id === f.tipo) || {}).nome) || f.tipo || "Forro";
      porTipo.set(nome, (porTipo.get(nome) || 0) + peNum(f.area));
    }
    add("Forro", junta([...porTipo].map(([t, a]) => `${t} ${m2(a)}`)));
  }
  const pi = cp.pisos || {};
  const sup = (s) => (s && peNum(s.m2) > 0 ? junta([m2(s.m2), s.produto || s.formato]) : "");
  add("Piso interno", sup(pi.pisoInterno));
  add("Piso externo", sup(pi.pisoExterno));
  add("Revestimento de parede interno", sup(pi.revestimentoInterno));
  add("Revestimento de parede externo", sup(pi.revestimentoExterno));
  add("Rodapé", m(pi.rodapeM));
  add("Soleiras e peitoris", m(pi.soleirasM));
  const banc = (Array.isArray(pi.bancadas) ? pi.bancadas : []).filter((b) => peNum(b.comprimento) > 0);
  if (banc.length) add("Bancadas", `${banc.length} · ${m(banc.reduce((s, b) => s + peNum(b.comprimento), 0))}`);
  add("Deck", m2(pi.deckM2));
  const esq = (Array.isArray(cp.esquadrias) ? cp.esquadrias : []).filter((e) => peNum(e.qtd) > 0);
  if (esq.length) {
    const fam = (id) => (typeof ESQUADRIAS_FAMILIAS !== "undefined" && (ESQUADRIAS_FAMILIAS.find((x) => x.id === id) || {}).nome) || "";
    const porFam = new Map();
    for (const e of esq) { const k = fam(e.familia) || "Esquadria"; porFam.set(k, (porFam.get(k) || 0) + peNum(e.qtd)); }
    const linhasEsq = [...new Set(esq.map((e) => e.linha).filter(Boolean))].map((l) => `linha ${String(l).charAt(0) + String(l).slice(1).toLowerCase()}`);
    add("Esquadrias de alumínio", junta([...[...porFam].map(([k, q]) => `${peQtd(q)} ${q > 1 ? k.toLowerCase().replace(/^(\S*[aeo])\b/, "$1s") : k.toLowerCase()}`), ...linhasEsq]));
  }
  const pts = (Array.isArray(cp.portoes) ? cp.portoes : []).filter((p) => peNum(p.qtd) > 0 && peNum(p.largura) > 0);
  if (pts.length) {
    const nomeT = (id) => ((typeof PORTOES_TIPOS !== "undefined" && (PORTOES_TIPOS.find((x) => x.id === id) || {}).nome) || "Portão").toLowerCase();
    const f2 = (v) => peNum(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    add("Portões", junta(pts.map((p) => `${peQtd(peNum(p.qtd))} ${nomeT(p.tipo)} ${f2(p.largura)} × ${f2(p.altura)} m${p.modelo === "fechado" ? " fechado" : " de barras"}${p.motor ? " automatizado" : ""}`)));
  }
  const pd = cp.portasDesenho;
  if (pd && (pd.interna || pd.banheiro)) add("Portas internas", junta([pd.interna ? plural(pd.interna, "porta", "portas") : "", pd.banheiro ? `${pd.banheiro} de banheiro` : ""]));

  // ── Instalações ──
  const ins = cp.instalacoes || {};
  if (ins.aquecimento && ins.aquecimento !== "nenhum") {
    const nome = (typeof SISTEMAS_AQUECIMENTO !== "undefined" && (SISTEMAS_AQUECIMENTO.find((x) => x.id === ins.aquecimento) || {}).nome) || ins.aquecimento;
    add("Aquecimento de água", nome);
  }
  if (ins.pressurizador) add("Pressurizador", "Sim");

  // ── Área externa ──
  add("Pavimentação externa", m2(cp.pavimentacaoExterna));
  const muro = (c, a) => (peNum(c) > 0 && peNum(a) > 0 ? `${peQtd(c)} m × ${peQtd(a)} m · ${m2(peNum(c) * peNum(a))}` : "");
  add("Muro de divisa", muro(cp.comprimentoMuroDivisa, cp.alturaMuroDivisa));
  add("Muro de arrimo", muro(cp.comprimentoArrimo, cp.alturaArrimo));
  if (cp.temPiscina) add("Piscina", m2(cp.areaConstruidaPiscina) || "Sim");
  return linhas;
}
// Reforma: o memorial de execução com os quantitativos, em duas tabelas —
// Demolição e Construção nova. Vem do desenho do Projetar (pelas fases); sem
// desenho, da Construção existente do Orçamento. Linha: { servico, memorial, qtd, un }.
function peMemorialDaObra(obra) {
  const pr = obra && obra.projeto; if (!pr || pr.tipoObra !== "reforma") return null;
  const lin = (l) => ({ servico: String(l.servico || ""), memorial: String(l.memorial || ""), qtd: peR2(peNum(l.qtd)), un: String(l.un || "") });
  const m = pr.memorialReforma;
  if (m && (Array.isArray(m.demolicao) || Array.isArray(m.construcao))) {
    return { demolicao: (m.demolicao || []).map(lin).filter((l) => l.servico && l.qtd > 0), construcao: (m.construcao || []).map(lin).filter((l) => l.servico && l.qtd > 0), resumo: m.resumo || null, casa: m.casa || null, comodos: Array.isArray(m.comodos) ? m.comodos : null, doDesenho: true };
  }
  const ex = pr.existente || {}, dem = [], con = [];
  if (typeof ITENS_EXISTENTE !== "undefined") for (const it of ITENS_EXISTENTE) {
    const l = ex[it.id] || {}, un = it.unidade === "un" ? "un" : "m²";
    if (it.remover && peNum(l.remover) > 0) dem.push({ servico: (it.remover.item || `Retirada: ${it.nome}`), memorial: it.nome, qtd: peR2(peNum(l.remover)), un });
    if (it.executar && peNum(l.executar) > 0) con.push({ servico: (it.executar && it.executar.item) || it.nome, memorial: it.nome, qtd: peR2(peNum(l.executar)), un });
  }
  return dem.length || con.length ? { demolicao: dem, construcao: con, resumo: null, doDesenho: false } : null;
}
// Cidade da obra; sem endereço próprio, a do cliente
function peCidadeDaObra(obra, cliente) {
  const c = String((obra && obra.cidade) || (cliente && cliente.cidade) || "").trim();
  const uf = String((obra && obra.cidade ? obra.estado : cliente && cliente.estado) || "").trim();
  return c ? (uf ? `${c}/${uf}` : c) : "";
}
function peTituloPadrao(obra) {
  const d = peDadosDaObra(obra);
  const tipo = (d.find((l) => l[0] === "Tipo") || [])[1] || "Obra";
  const area = (d.find((l) => l[0] === "Área construída") || [])[1];
  return area ? `${tipo} · ${area}` : tipo;
}

// Rascunho da publicação: o que já foi publicado, ou um novo a partir da obra
function pePublicacaoInicial(obra, cliente) {
  const ant = obra && obra.portalEmpreiteiro;
  if (ant && Array.isArray(ant.etapas)) return { ...ant, dados: Array.isArray(ant.dados) ? ant.dados : [] };
  return {
    titulo: peTituloPadrao(obra), cidade: peCidadeDaObra(obra, cliente),
    dados: peDadosDaObra(obra, cliente), memorial: peMemorialDaObra(obra), prazoResposta: "", inicioPrevisto: "", pagamentoProposto: "Medição quinzenal", observacao: "",
    etapas: peEtapasDoOrcamento(obra && obra.orcamento), publicadoEm: "",
  };
}
// Refaz as etapas pelo Orçamento atual, mantendo o que o escritório desmarcou
// e os serviços avulsos (que não saem do Orçamento)
function peEtapasAtualizadas(pub, orcamento) {
  const antes = new Map(((pub && pub.etapas) || []).map((e) => [e.id, e]));
  const avulsas = ((pub && pub.etapas) || []).filter((e) => e && e.avulsa);
  return peEtapasDoOrcamento(orcamento).map((e) => (antes.has(e.id) ? { ...e, incluir: antes.get(e.id).incluir !== false } : e)).concat(avulsas);
}
// Serviço avulso: o que o Orçamento da obra não calcula (portão do
// serralheiro, ar-condicionado, marcenaria). O escritório escreve os itens.
function peEtapaAvulsa(nome) {
  return { id: "av-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), nome: nome || "", grupo: "Outros serviços",
    incluir: true, avulsa: true, materialVicke: 0, itens: [{ nome: "", unidade: "un", qtd: 1 }] };
}

// ── Ofício do prestador ──────────────────────────────────────────
// Pela categoria do cadastro: que etapas ele costuma orçar e em que conta do
// plano o serviço cai quando vira cotação. Categoria sem ofício conhecido
// (empreiteiro, pedreiro, construtora…) recebe todas as etapas.
const PE_OFICIOS = [
  { re: /pintor/i, conta: "pintor", etapas: /pintura/i },
  { re: /eletric/i, conta: "eletricista", etapas: /el[eé]tric|ilumina/i },
  { re: /encanad|hidr[aá]ul/i, conta: "encanador", etapas: /hidr[aá]ul|esgoto|pluvial|lou[çc]a|aquecimento|pressuriza/i },
  { re: /gesseir/i, conta: "gesseiro", etapas: /forro|gesso/i },
  { re: /carpint/i, conta: "carpinteiro", etapas: /cobertura|madeiram/i },
  { re: /serralh/i, conta: "serralheiro", etapas: /serralh|port[aã]o|grade|gradil|corrim/i },
  { re: /esquadria/i, conta: "serralheiro", etapas: /esquadria/i },
  { re: /impermeab/i, conta: "impermeabilizacao", etapas: /impermeab/i },
  { re: /marcen/i, conta: "marceneiro", etapas: /portas internas|marcen|m[oó]veis/i },
  { re: /ar condicionado/i, conta: "instalador_ar", etapas: /ar.condicionado|climatiza/i },
  { re: /piso|assentador/i, conta: "assentador_pisos", etapas: /piso|revestiment/i },
];
function peOficio(f) {
  const cat = String((f && f.categoria) || "");
  return PE_OFICIOS.find((o) => o.re.test(cat)) || null;
}
// As etapas que o prestador recebe quando é liberado na obra
function peEtapasSugeridas(f, etapas) {
  const lista = (etapas || []).filter((e) => e && e.incluir !== false);
  const of = peOficio(f);
  if (!of) return lista.map((e) => e.id);
  return lista.filter((e) => of.etapas.test(e.nome)).map((e) => e.id);
}
function peContaDoPrestador(f) {
  const of = peOficio(f);
  return of ? of.conta : "empreiteiro";
}
// O que um prestador vê da publicação: só as etapas dele, sem o custo de
// material do VICKE (o mesmo corte que o servidor faz no portal)
function pePublicacaoParaPrestador(pub, ids) {
  const p = pub || {};
  const so = Array.isArray(ids) ? new Set(ids) : null;
  return {
    titulo: p.titulo || "", cidade: p.cidade || "", dados: (p.dados || []).filter((l) => l && l[0] && l[1]),
    memorial: p.memorial && (Array.isArray(p.memorial.demolicao) || Array.isArray(p.memorial.construcao))
      ? { demolicao: (p.memorial.demolicao || []).filter((l) => l && l.servico), construcao: (p.memorial.construcao || []).filter((l) => l && l.servico) } : null,
    prazoResposta: p.prazoResposta || "", inicioPrevisto: p.inicioPrevisto || "", pagamentoProposto: p.pagamentoProposto || "", observacao: p.observacao || "",
    etapas: (p.etapas || []).filter((e) => e && e.incluir !== false && (!so || so.has(e.id)))
      .map((e) => ({ id: e.id, nome: e.nome, grupo: e.grupo, itens: (e.itens || []).filter((i) => i && i.nome).map((i) => ({ nome: i.nome, unidade: i.unidade || "", qtd: i.qtd })) })),
    arquivos: (p.arquivos || []).map((a) => ({ id: a.id, nome: a.nome, tipo: a.tipo, formato: a.formato, url: a.url })),
  };
}
function pePublicar(pub, agoraIso, quem) {
  return { ...pub, publicadoEm: agoraIso, publicadoPor: quem || "" };
}

// Totais de um orçamento sobre as etapas publicadas
function peTotais(orc, etapas) {
  const t = { mo: 0, mm: 0, comPreco: 0, naoFaz: 0, semResposta: 0 };
  for (const e of (etapas || []).filter((x) => x.incluir !== false)) {
    const r = orc && orc.etapas ? orc.etapas[e.id] : null;
    if (r && r.naoFaco) { t.naoFaz++; continue; }
    const mo = r ? peNumeroDigitado(r.mo) : null, mm = r ? peNumeroDigitado(r.mm) : null;
    if (mo == null && mm == null) { t.semResposta++; continue; }
    t.comPreco++;
    t.mo += mo || 0; t.mm += mm || 0;
  }
  t.mo = peR2(t.mo); t.mm = peR2(t.mm);
  return t;
}

// Orçamentos enviados, do mais antigo ao mais novo
function peOrcamentosEnviados(orcamentos) {
  return Object.values(orcamentos || {}).filter((o) => o && o.status === "enviado" && o.fornecedorId)
    .sort((a, b) => String(a.enviadoEm || "").localeCompare(String(b.enviadoEm || "")));
}

// Comparativo por etapa. Em cada etapa, as opções são: mão de obra de cada
// empreiteiro + o material do VICKE, e a empreitada com material de cada um.
function peComparativo(pub, orcamentos) {
  const enviados = peOrcamentosEnviados(orcamentos);
  const etapas = ((pub && pub.etapas) || []).filter((e) => e.incluir !== false);
  let totalMelhor = 0;
  const linhas = etapas.map((e) => {
    const material = peNum(e.materialVicke);
    const opcoes = [];
    const celulas = enviados.map((o) => {
      const r = (o.etapas || {})[e.id] || null;
      const c = { fornecedorId: o.fornecedorId, naoFaco: !!(r && r.naoFaco), mo: null, mm: null };
      if (r && !r.naoFaco) {
        c.mo = peNumeroDigitado(r.mo); c.mm = peNumeroDigitado(r.mm);
        if (c.mo != null) opcoes.push({ fornecedorId: o.fornecedorId, modalidade: "mo", valor: peR2(c.mo + material) });
        if (c.mm != null) opcoes.push({ fornecedorId: o.fornecedorId, modalidade: "mm", valor: c.mm });
      }
      return c;
    });
    const melhor = opcoes.length ? opcoes.reduce((a, b) => (b.valor < a.valor ? b : a)) : null;
    if (melhor) totalMelhor += melhor.valor;
    return { etapa: e, material, celulas, melhor };
  });
  const totais = enviados.map((o) => ({ fornecedorId: o.fornecedorId, ...peTotais(o, etapas) }));
  return { enviados, linhas, totais, totalMelhor: peR2(totalMelhor), materialTotal: peR2(etapas.reduce((s, e) => s + peNum(e.materialVicke), 0)) };
}

// ── Fechar: a escolha de cada etapa vira cotação ─────────────────
// Sugestão inicial: a opção mais barata de cada etapa.
function peEscolhasPadrao(cmp) {
  const e = {};
  for (const l of (cmp && cmp.linhas) || []) if (l.melhor) e[l.etapa.id] = { fornecedorId: l.melhor.fornecedorId, modalidade: l.melhor.modalidade };
  return e;
}
// As escolhas agrupadas: um empreiteiro numa modalidade = uma cotação
function peGruposDaEscolha(escolhas, pub, orcamentos) {
  const etapas = ((pub && pub.etapas) || []).filter((e) => e.incluir !== false);
  const grupos = new Map();
  for (const e of etapas) {
    const esc = (escolhas || {})[e.id];
    if (!esc || !esc.fornecedorId) continue;
    const o = (orcamentos || {})[esc.fornecedorId];
    const r = o && o.etapas ? o.etapas[e.id] : null;
    const valor = r && !r.naoFaco ? peNumeroDigitado(esc.modalidade === "mm" ? r.mm : r.mo) : null;
    if (valor == null) continue;
    const k = esc.fornecedorId + "|" + esc.modalidade;
    if (!grupos.has(k)) grupos.set(k, { fornecedorId: esc.fornecedorId, modalidade: esc.modalidade === "mm" ? "mm" : "mo", etapas: [], total: 0 });
    const g = grupos.get(k);
    g.etapas.push({ id: e.id, nome: e.nome, valor });
    g.total = peR2(g.total + valor);
  }
  return [...grupos.values()];
}
function peSomaDias(iso, dias) {
  const n = parseInt(dias, 10);
  if (!iso || !(n > 0)) return "";
  const d = new Date(String(iso).slice(0, 10) + "T12:00:00Z");
  if (isNaN(d)) return "";
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
// Uma cotação por grupo, com a proposta de cada empreiteiro que orçou as
// mesmas etapas na mesma modalidade — a do escolhido já vem escolhida. O
// resto segue o fluxo das Cotações: aval do cliente, contrato, contas a pagar.
function peCotacoesDoFechamento(grupos, orcamentos, opcoes) {
  const op = opcoes || {};
  const nomeDe = op.nomeDe || ((id) => id);
  const vazia = typeof cotacaoVazia === "function" ? cotacaoVazia : (obraId) => ({ id: String(Date.now()) + Math.random().toString(36).slice(2, 7), obraId, propostas: [] });
  const propVazia = typeof propostaVazia === "function" ? propostaVazia : () => ({ id: String(Date.now()) + Math.random().toString(36).slice(2, 7) });
  return (grupos || []).map((g) => {
    const rotulo = g.modalidade === "mm" ? "Empreitada com material" : "Mão de obra";
    const nomes = g.etapas.map((e) => e.nome);
    const titulo = `${rotulo} — ${nomes.length > 3 ? nomes.slice(0, 3).join(", ") + ` e mais ${nomes.length - 3}` : nomes.join(", ")}`;
    const propostas = [];
    let escolhidaId = "";
    for (const o of peOrcamentosEnviados(orcamentos)) {
      let total = 0, completo = true;
      const linhas = [];
      for (const e of g.etapas) {
        const r = (o.etapas || {})[e.id];
        const v = r && !r.naoFaco ? peNumeroDigitado(g.modalidade === "mm" ? r.mm : r.mo) : null;
        if (v == null) { completo = false; break; }
        total += v; linhas.push(`${e.nome}: ${peMoeda(v)}`);
      }
      if (!completo) continue;
      const p = { ...propVazia(), fornecedorId: o.fornecedorId, favorecido: nomeDe(o.fornecedorId), valor: peR2(total),
        prazoDias: o.prazoDias === "" || o.prazoDias == null ? "" : String(o.prazoDias), condicaoPagamento: o.condicaoPagamento || "",
        validade: peSomaDias(o.enviadoEm, o.validadeDias), observacao: [linhas.join("\n"), o.observacao || ""].filter(Boolean).join("\n\n"),
        anexo: o.anexo && o.anexo.url ? o.anexo : null, recebidaEm: String(o.enviadoEm || "").slice(0, 10), origem: "portal_empreiteiro" };
      propostas.push(p);
      if (o.fornecedorId === g.fornecedorId) escolhidaId = p.id;
    }
    return { ...vazia(op.obraId), titulo, contaId: (op.contaDe && op.contaDe(g.fornecedorId)) || "empreiteiro", destino: "contrato", quantidade: "1", unidade: "vb",
      escopo: `${rotulo} das etapas: ${nomes.join(", ")}. Orçado pelo portal de cotação${g.modalidade === "mo" ? "; o material é comprado pela obra" : ""}.`,
      propostas, escolhidaId, escolhidoPor: op.quem || "", escolhidoEm: op.agora || "", criadaEm: op.agora || "",
      origemPortal: { modalidade: g.modalidade, etapas: g.etapas.map((e) => e.id), fornecedorId: g.fornecedorId } };
  });
}

// Prazo para responder: quantos dias faltam (negativo = venceu)
function peDiasParaOPrazo(prazo, hojeIso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(prazo || ""))) return null;
  const hoje = hojeIso || new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  return Math.round((new Date(prazo + "T12:00:00Z") - new Date(hoje + "T12:00:00Z")) / 86400000);
}
// Mensagem de cobrança pelo WhatsApp (o escritório manda, do celular dele)
function peMensagemLembrete(nome, titulo, prazo, link, hojeIso) {
  const d = peDiasParaOPrazo(prazo, hojeIso);
  const quando = d == null ? "" : d < 0 ? ` O prazo venceu em ${prazo.split("-").reverse().join("/")}, mas ainda dá para mandar.`
    : d === 0 ? " O prazo termina hoje." : ` O prazo termina em ${prazo.split("-").reverse().join("/")}.`;
  return `Olá${nome ? ", " + String(nome).split(" ")[0] : ""}! Lembrete do orçamento da obra ${titulo || ""}.${quando} É só abrir o seu link: ${link}`;
}
// Ofícios que o prestador escolhe no convite (sem loja nem concreteira)
const PE_CATEGORIAS_CONVITE = ["Empreiteiro", "Pedreiro", "Pintor", "Eletricista", "Encanador", "Gesseiro", "Carpinteiro", "Serralheiro",
  "Esquadria de Alumínio", "Impermeabilizador", "Marceneiro", "Instalador de Ar Condicionado", "Instalador de Aquecedores",
  "Instalador de Equipamentos de Piscina", "Terraplanagem", "Outro"];
// Situação de uma parcela para o prestador
function peSituacaoParcela(p, hojeIso) {
  if (p && p.pago) return "paga";
  const d = peDiasParaOPrazo(p && p.vencimento, hojeIso);
  return d == null ? "a_vencer" : d < 0 ? "atrasada" : "a_vencer";
}
function peLinkDoConvite(token) {
  const base = typeof window !== "undefined" ? window.location.origin : "https://www.vicke.com.br";
  return `${base}/convite-prestador/${token}`;
}
// previa: o escritório abre o portal como o prestador, só para ver (não
// grava, não conta como acesso dele)
function peLinkDoPortal(token, previa) {
  const base = typeof window !== "undefined" ? window.location.origin : "https://www.vicke.com.br";
  return `${base}/empreiteiro/${token}${previa ? "?previa=1" : ""}`;
}
function peTelefoneWhats(f) {
  const fone = String((f && (f.telefone || f.celular)) || "").replace(/\D/g, "");
  return fone ? (fone.length <= 11 ? "55" + fone : fone) : "";
}
// Prestadores de serviço vêm antes das lojas na escolha
function peEhEmpreiteiro(f) {
  return /empreiteir|pedreir|constru/i.test(String((f && f.categoria) || ""));
}
function pePrestadorDeServico(f) {
  return !/loja|com[eé]rcio|concreteira/i.test(String((f && f.categoria) || ""));
}
function peOrdemPrestadores(a, b) {
  return (pePrestadorDeServico(b) - pePrestadorDeServico(a)) || (peEhEmpreiteiro(b) - peEhEmpreiteiro(a)) || String(a.nome || "").localeCompare(String(b.nome || ""));
}

// ── Rede do portal (sem login) ───────────────────────────────────
async function pePublico(method, caminho, body) {
  const res = await fetch(`${_API_URL}/api/empreiteiro-publico/${caminho}`, {
    method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try { json = await res.json(); } catch (e) { throw new Error("Sem conexão com o servidor"); }
  if (!json.ok) { const e = new Error(json.error || "Erro"); e.status = res.status; throw e; }
  return json.data;
}

// UI — daqui para baixo é tela (JSX). Os testes cortam neste marcador.
const PE_AZUL = "#0474f4";
const peS = {
  card: { background: "#fff", border: "1px solid rgba(38,36,33,0.14)", borderRadius: 14, padding: 14, minWidth: 0 },
  h2: { fontSize: 14, fontWeight: 700, margin: "0 0 8px", color: "#111827" },
  rot: { fontSize: 11, fontWeight: 600, color: "#6b7280", textTransform: "uppercase", letterSpacing: 0.3 },
  mut: { fontSize: 12.5, color: "#4b5563", lineHeight: 1.5 },
  nota: { fontSize: 11.5, color: "#6b7280" },
  input: { width: "100%", boxSizing: "border-box", padding: "9px 10px", border: "1px solid #d1d5db", borderRadius: 10, fontFamily: "inherit", fontSize: 14, background: "#fff", color: "#111827" },
  btn: { padding: "8px 12px", borderRadius: 9, border: "1.5px solid #d1d5db", background: "#fff", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", color: "#111827", textDecoration: "none", display: "inline-block" },
  linha: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" },
};
peS.btnAzul = { ...peS.btn, background: PE_AZUL, borderColor: PE_AZUL, color: "#fff" };
const PE_SITUACAO = {
  aguardando: { t: "Aguardando seu orçamento", c: PE_AZUL, bg: "#eff6ff" },
  rascunho: { t: "Rascunho salvo", c: "#92400e", bg: "#fef3c7" },
  enviado: { t: "Orçamento enviado", c: "#047857", bg: "#ecfdf5" },
  escolhido: { t: "Você foi escolhido", c: "#fff", bg: "#047857" },
  encerrado: { t: "Encerrada", c: "#6b7280", bg: "#f3f4f6" },
};
// No escritório o mesmo selo fala de quem recebe
const PE_SITUACAO_ESCRITORIO = { aguardando: "Aguardando orçamento", rascunho: "Preenchendo", enviado: "Orçamento recebido" };
function PeSelo({ s, escritorio }) {
  const st = PE_SITUACAO[s] || PE_SITUACAO.aguardando;
  const t = escritorio ? PE_SITUACAO_ESCRITORIO[s] || st.t : st.t;
  return <span data-pe-situacao={s} style={{ fontSize: 11, fontWeight: 700, borderRadius: 999, padding: "2px 9px", color: st.c, background: st.bg, whiteSpace: "nowrap" }}>{t}</span>;
}
function peData(iso) {
  if (!iso) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) { const [a, m, d] = iso.split("-"); return `${d}/${m}/${a}`; }
  const d = new Date(iso);
  return isNaN(d) ? "" : d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}
// ── 3D do projeto (as malhas que o Projetar mandou) ─────────────
function peDecodificar(b64) {
  const bin = atob(b64 || "");
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return new Int32Array(u8.buffer, 0, Math.floor(u8.length / 4));
}
let _peThree = null;
function peCarregarThree() {
  if (typeof tpCarregarThree === "function") return tpCarregarThree();
  if (typeof window !== "undefined" && window.THREE) return Promise.resolve(window.THREE);
  if (_peThree) return _peThree;
  _peThree = new Promise((ok, erro) => {
    const s = document.createElement("script");
    s.src = "https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js";
    s.onload = () => ok(window.THREE);
    s.onerror = () => { _peThree = null; erro(new Error("Não foi possível carregar o 3D.")); };
    document.head.appendChild(s);
  });
  return _peThree;
}
const PE_VISTAS_3D = [["3D", -0.7, 1.0], ["Frente", Math.PI / 2, 1.45], ["Lateral", 0, 1.45], ["Topo", Math.PI / 2, 0.02]];
function Pe3D({ obter, altura }) {
  const cv = useRef(null), T = useRef(null), toques = useRef(new Map()), arraste = useRef(null);
  const [estado, setEstado] = useState("carregando");
  const [vista, setVista] = useState("3D");
  const desenhar = () => {
    const t = T.current, c = cv.current; if (!t || !c) return;
    const w = c.clientWidth || 300, h = c.clientHeight || 240;
    t.renderer.setSize(w, h, false);
    t.camera.aspect = w / h; t.camera.updateProjectionMatrix();
    const a = t.centro;
    t.camera.position.set(a.x + t.dist * Math.sin(t.phi) * Math.cos(t.theta), a.y + t.dist * Math.cos(t.phi), a.z + t.dist * Math.sin(t.phi) * Math.sin(t.theta));
    t.camera.lookAt(a.x, a.y, a.z);
    t.renderer.render(t.scene, t.camera);
  };
  useEffect(() => {
    let vivo = true;
    Promise.all([peCarregarThree(), obter()]).then(([THREE, m]) => {
      if (!vivo || !cv.current) return;
      if (!m || !(m.malhas || []).length) { setEstado("vazio"); return; }
      const renderer = new THREE.WebGLRenderer({ canvas: cv.current, antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      const scene = new THREE.Scene(); scene.background = new THREE.Color(0xf3f5f8);
      const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 2000);
      scene.add(new THREE.HemisphereLight(0xffffff, 0x888877, 0.9));
      const sol = new THREE.DirectionalLight(0xffffff, 0.6); sol.position.set(6, 12, 4); scene.add(sol);
      const caixa = new THREE.Box3();
      const geometria = (b64) => {
        const n = peDecodificar(b64), f = new Float32Array(n.length);
        for (let i = 0; i < n.length; i++) f[i] = n[i] / 1000;
        const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(f, 3)); g.computeBoundingBox();
        if (g.boundingBox) caixa.union(g.boundingBox);
        return g;
      };
      for (const x of m.malhas || []) {
        const g = geometria(x.p); g.computeVertexNormals();
        scene.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: x.c, side: THREE.DoubleSide, transparent: x.o < 1, opacity: x.o == null ? 1 : x.o })));
      }
      for (const x of m.linhas || []) scene.add(new THREE.LineSegments(geometria(x.p), new THREE.LineBasicMaterial({ color: x.c })));
      const centro = caixa.getCenter(new THREE.Vector3()), tam = caixa.getSize(new THREE.Vector3());
      const dist = Math.max(8, Math.max(tam.x, tam.z, tam.y) * 1.9);
      T.current = { renderer, scene, camera, centro, theta: -0.7, phi: 1.0, dist, distBase: dist };
      setEstado("pronto");
      desenhar();
    }).catch((e) => vivo && setEstado(e.message || "Não foi possível abrir o 3D."));
    const redimensionar = () => desenhar();
    window.addEventListener("resize", redimensionar);
    return () => { vivo = false; window.removeEventListener("resize", redimensionar); if (T.current) { T.current.renderer.dispose(); T.current = null; } };
  }, []);
  const irPara = (nome) => { const v = PE_VISTAS_3D.find((x) => x[0] === nome); const t = T.current; if (!v || !t) return; t.theta = v[1]; t.phi = v[2]; t.dist = t.distBase; setVista(nome); desenhar(); };
  const zoom = (fator) => { const t = T.current; if (!t) return; t.dist = Math.min(t.distBase * 4, Math.max(t.distBase * 0.15, t.dist * fator)); desenhar(); };
  const aoTocar = (e) => {
    toques.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (er) {}
    const t = T.current; if (!t) return;
    arraste.current = { x: e.clientX, y: e.clientY, theta: t.theta, phi: t.phi, pinca: toques.current.size === 2 ? null : undefined };
  };
  const aoMover = (e) => {
    const t = T.current; if (!t || !toques.current.has(e.pointerId)) return;
    toques.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (toques.current.size === 2) {
      const [a, b] = [...toques.current.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (arraste.current && arraste.current.pinca) zoom(arraste.current.pinca / d);
      if (arraste.current) arraste.current.pinca = d;
      return;
    }
    const r = arraste.current; if (!r) return;
    t.theta = r.theta + (e.clientX - r.x) * 0.008;
    t.phi = Math.min(1.55, Math.max(0.02, r.phi - (e.clientY - r.y) * 0.008));
    setVista(""); desenhar();
  };
  const aoSoltar = (e) => { toques.current.delete(e.pointerId); if (!toques.current.size) arraste.current = null; };
  const bt = { border: "1px solid rgba(38,36,33,0.14)", background: "#fff", borderRadius: 8, padding: "4px 9px", fontFamily: "inherit", fontSize: 12, cursor: "pointer", color: "#111827" };
  return (
    <div data-pe-3d>
      <div style={{ position: "relative", height: altura || 300, borderRadius: 12, overflow: "hidden", background: "#f3f5f8", touchAction: "none" }}>
        <canvas ref={cv} style={{ width: "100%", height: "100%", display: "block", cursor: "grab" }}
          onPointerDown={aoTocar} onPointerMove={aoMover} onPointerUp={aoSoltar} onPointerCancel={aoSoltar}
          onWheel={(e) => { e.preventDefault && e.preventDefault(); zoom(e.deltaY > 0 ? 1.1 : 0.9); }} />
        {estado !== "pronto" && <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", fontSize: 12.5, color: "#6b7280", padding: 12, textAlign: "center" }}>
          {estado === "carregando" ? "Carregando o 3D…" : estado === "vazio" ? "O 3D ainda não foi mandado." : estado}</div>}
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8, alignItems: "center" }}>
        {PE_VISTAS_3D.map(([n]) => <button key={n} style={{ ...bt, ...(vista === n ? { borderColor: PE_AZUL, color: PE_AZUL, fontWeight: 700 } : {}) }} onClick={() => irPara(n)}>{n}</button>)}
        <span style={{ flex: 1 }} />
        <button style={bt} aria-label="Aproximar" onClick={() => zoom(0.8)}>+</button>
        <button style={bt} aria-label="Afastar" onClick={() => zoom(1.25)}>−</button>
      </div>
      <div style={{ ...peS.nota, marginTop: 4 }}>Arraste para girar; dois dedos ou a rodinha do mouse para aproximar.</div>
    </div>
  );
}

function PeTabelaDados({ linhas }) {
  return (
    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
      <tbody>
        {linhas.map(([a, b], i) => (
          <tr key={i} style={{ borderBottom: "1px dashed #eceef1" }}>
            <td style={{ padding: "5px 8px 5px 0", color: "#6b7280", width: "42%", verticalAlign: "top" }}>{a}</td>
            <td style={{ padding: "5px 0", fontWeight: 600, color: "#111827", textAlign: "right" }}>{b}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
// A ficha da obra em blocos (na obra nova, um só)
function PeFicha({ linhas }) {
  const b = peBlocosDosDados(linhas);
  const bloco = (t, l) => l.length > 0 && <div data-pe-bloco={t}><div style={{ ...peS.rot, marginTop: 12, marginBottom: 2 }}>{t}</div><PeTabelaDados linhas={l} /></div>;
  return <>
    <PeTabelaDados linhas={b.obra} />
    {bloco("Cômodos reformados", b.comodos)}
    {bloco("Acabamentos e instalações", b.acab)}
    {bloco("Condições da obra", b.cond)}
  </>;
}
// tela larga (computador): o portal usa a largura do site; no celular, uma coluna
function peUseLargo() {
  const [w, setW] = useState(typeof window !== "undefined" ? window.innerWidth : 1200);
  useEffect(() => { const f = () => setW(window.innerWidth); window.addEventListener("resize", f); return () => window.removeEventListener("resize", f); }, []);
  return w >= 1000;
}
// Memorial de execução: serviço (com o memorial embaixo) e a quantidade; na
// tela larga, o memorial vai numa coluna ao lado
function PeTabelaMemorial({ linhas, vazio, largo }) {
  if (!linhas || !linhas.length) return <div style={{ fontSize: 12.5, color: "#6b7280" }}>{vazio || "Nada nesta fase."}</div>;
  const th = { textAlign: "left", padding: "4px 8px 4px 0", fontSize: 11, color: "#6b7280", fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.3 };
  if (largo) return (
    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
      <thead><tr style={{ borderBottom: "1px solid #e5e7eb" }}>
        <th style={{ ...th, width: "34%" }}>Serviço</th><th style={th}>Memorial de execução</th><th style={{ ...th, textAlign: "right", paddingRight: 0, whiteSpace: "nowrap" }}>Quantidade</th>
      </tr></thead>
      <tbody>
        {linhas.map((l, i) => (
          <tr key={i} data-pe-memorial-linha style={{ borderBottom: "1px dashed #eceef1" }}>
            <td style={{ padding: "7px 12px 7px 0", verticalAlign: "top", fontWeight: 600, color: "#111827" }}>{l.servico}</td>
            <td style={{ padding: "7px 12px 7px 0", verticalAlign: "top", fontSize: 12.5, color: "#4b5563", lineHeight: 1.45 }}>{l.memorial}</td>
            <td style={{ padding: "7px 0", textAlign: "right", fontWeight: 600, color: "#111827", whiteSpace: "nowrap", verticalAlign: "top" }}>{peQtd(l.qtd)} {l.un}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
  return (
    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
      <thead><tr style={{ borderBottom: "1px solid #e5e7eb" }}>
        <th style={{ textAlign: "left", padding: "4px 8px 4px 0", fontSize: 11, color: "#6b7280", fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.3 }}>Serviço e memorial de execução</th>
        <th style={{ textAlign: "right", padding: "4px 0", fontSize: 11, color: "#6b7280", fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.3, whiteSpace: "nowrap" }}>Quantidade</th>
      </tr></thead>
      <tbody>
        {linhas.map((l, i) => (
          <tr key={i} data-pe-memorial-linha style={{ borderBottom: "1px dashed #eceef1" }}>
            <td style={{ padding: "6px 8px 6px 0", verticalAlign: "top" }}>
              <div style={{ fontWeight: 600, color: "#111827" }}>{l.servico}</div>
              {l.memorial && <div style={{ fontSize: 12, color: "#6b7280", lineHeight: 1.4, marginTop: 1 }}>{l.memorial}</div>}
            </td>
            <td style={{ padding: "6px 0", textAlign: "right", fontWeight: 600, color: "#111827", whiteSpace: "nowrap", verticalAlign: "top" }}>{peQtd(l.qtd)} {l.un}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
function PeItensDaEtapa({ itens }) {
  return (
    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, marginTop: 6 }}>
      <tbody>
        {(itens || []).map((i, k) => (
          <tr key={k} style={{ borderBottom: "1px dashed #eee" }}>
            <td style={{ padding: "3px 8px 3px 0" }}>{i.nome}</td>
            <td style={{ padding: "3px 0", textAlign: "right", color: "#4b5563", whiteSpace: "nowrap" }}>{peQtd(i.qtd)} {i.unidade}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// ── Prévia: o portal como o prestador vê ────────────────────────
// Monta a mesma tela do portal com a publicação que está na mão (mesmo a
// que ainda não foi publicada), cortada nas etapas do prestador escolhido.
// Nada é gravado.
function PePrevia({ obra, pub, portais, fornecedores, modelo3d, aoFechar, isMobile }) {
  const liberados = (portais || []).filter((p) => (p.obras || []).includes(obra.id));
  const [fid, setFid] = useState(liberados[0] ? liberados[0].fornecedorId : "");
  const [links, setLinks] = useState(null);
  const urls = ((pub && pub.arquivos) || []).map((a) => a.url).filter(Boolean);
  useEffect(() => {
    let vivo = true;
    if (!urls.length || typeof linksDosPapeis !== "function") { setLinks({}); return undefined; }
    linksDosPapeis(urls).then((m) => vivo && setLinks(m || {})).catch(() => vivo && setLinks({}));
    return () => { vivo = false; };
  }, [urls.join("|")]);
  const p = liberados.find((x) => x.fornecedorId === fid);
  const ids = p && p.etapasPorObra && Array.isArray(p.etapasPorObra[obra.id]) ? p.etapasPorObra[obra.id] : null;
  const f = (fornecedores || []).find((x) => x.id === fid) || {};
  const ob = pePublicacaoParaPrestador(pub, ids);
  const dados = links && {
    obra: { ...ob, arquivos: ob.arquivos.map((a) => ({ ...a, url: links[a.url] || "" })).filter((a) => a.url) },
    orcamento: null, decisao: null, leituraIA: false, tem3d: !!(modelo3d && modelo3d.modelo && pub.mostrar3d !== false),
    contatoCadastro: { documento: f.cnpjCpf || "", telefone: f.telefone || "", pix: f.pixChave || "" },
  };
  return (
    <div onClick={aoFechar} style={{ position: "fixed", inset: 0, background: "rgba(17,24,39,0.55)", zIndex: 300, display: "flex", alignItems: "flex-start", justifyContent: "center", padding: isMobile ? 0 : "20px 12px", overflowY: "auto" }}>
      <div onClick={(e) => e.stopPropagation()} data-pe-previa style={{ background: "#f6f7f9", width: "100%", maxWidth: isMobile ? 640 : 1400, borderRadius: isMobile ? 0 : 16, overflow: "hidden", boxShadow: "0 10px 40px rgba(0,0,0,0.25)" }}>
        <div style={{ background: "#111827", color: "#fff", padding: "10px 14px", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <b style={{ fontSize: 13, flex: "1 1 160px" }}>Como o prestador vê</b>
          <select value={fid} onChange={(e) => setFid(e.target.value)} data-pe-previa-prestador
            style={{ ...peS.input, width: "auto", flex: "1 1 200px", minWidth: 0, maxWidth: "100%", padding: "6px 8px", fontSize: 13 }}>
            <option value="">Todas as etapas publicadas</option>
            {liberados.map((x) => <option key={x.fornecedorId} value={x.fornecedorId}>{((fornecedores || []).find((y) => y.id === x.fornecedorId) || {}).nome || "Prestador"}</option>)}
          </select>
          <button onClick={aoFechar} style={{ ...peS.btn, padding: "5px 10px" }}>Fechar</button>
        </div>
        <div style={{ background: "#fff", borderBottom: "1px solid #e5e7eb", padding: "12px 16px" }}>
          <div style={{ fontWeight: 700, fontSize: 15 }}>Portal de cotação</div>
          <div style={{ fontSize: 12, color: "#4b5563" }}>{f.nome || "Prestador"}</div>
        </div>
        {dados ? <EmpreiteiroObraPublica key={fid} previa dadosPrevia={dados} modelo3dPrevia={modelo3d && modelo3d.modelo} aoVoltar={aoFechar} />
          : <div style={{ padding: 16, ...peS.nota }}>Carregando…</div>}
      </div>
    </div>
  );
}

// Liberar (ou não) uma obra para um prestador. Ao liberar, ele recebe as
// etapas do ofício dele (pintor → pintura); sem ofício, todas.
async function peLiberarObra(p, obra, sim, fornecedor) {
  const obras = sim ? [...new Set([...(p.obras || []), obra.id])] : (p.obras || []).filter((x) => x !== obra.id);
  const etapasPorObra = { ...(p.etapasPorObra || {}) };
  if (sim) {
    const pub = obra.portalEmpreiteiro || pePublicacaoInicial(obra);
    etapasPorObra[obra.id] = peEtapasSugeridas(fornecedor, pub.etapas);
  } else delete etapasPorObra[obra.id];
  return api.portalEmpreiteiros.obras(p.token, obras, etapasPorObra);
}

// ── Escritório: a central do portal ──────────────────────────────
function PortalEmpreiteirosTela({ data, save, isMobile, onVoltar, onAbrirObra }) {
  const [aba, setAba] = useState("obras");
  const [busca, setBusca] = useState("");
  const [portais, setPortais] = useState(null);
  const [resumo, setResumo] = useState(null);
  const [erro, setErro] = useState("");
  const [novo, setNovo] = useState("");
  const [ocupado, setOcupado] = useState("");
  const [aviso, setAviso] = useState("");
  const [previa, setPrevia] = useState(null);
  const [convite, setConvite] = useState(undefined);
  const [doServidor, setDoServidor] = useState(null);   // o cadastro de prestadores atual (os do convite chegam por lá)
  const fornecedores = (() => {
    const loc = data.fornecedores || [];
    if (!doServidor) return loc;
    const ids = new Set(loc.map((f) => f.id));
    return loc.map((f) => doServidor.find((x) => x.id === f.id) || f).concat(doServidor.filter((f) => !ids.has(f.id)));
  })();
  const clientes = data.clientes || [];
  const obras = (data.obras || []).filter((o) => o && o.status !== "concluida" && clientes.some((c) => c.id === o.clienteId))
    .sort((a, b) => (!!(b.portalEmpreiteiro && b.portalEmpreiteiro.publicadoEm) - !!(a.portalEmpreiteiro && a.portalEmpreiteiro.publicadoEm)));
  useEffect(() => {
    api.portalEmpreiteiros.list().then(setPortais).catch((e) => setErro(e.message || "Não foi possível carregar."));
    (api.portalEmpreiteiros.resumo ? api.portalEmpreiteiros.resumo() : Promise.resolve({})).then(setResumo).catch(() => setResumo({}));
    if (api.prestadorConvites) api.prestadorConvites.atual().then(setConvite).catch(() => setConvite(null));
    api.fornecedores.list().then(setDoServidor).catch(() => setDoServidor(null));
  }, []);
  const aAprovar = fornecedores.filter((f) => f && f.pendenteAprovacao && f.ativo !== false);
  async function gerarConvite() {
    if (convite) {
      const ok = await dialogo.confirmar({ titulo: "Trocar o link de convite?", mensagem: "O link atual deixa de funcionar. Quem já se cadastrou continua com o seu link do portal.", confirmar: "Trocar o link" });
      if (!ok) return;
    }
    try { setConvite(await api.prestadorConvites.gerar()); } catch (e) { setErro(e.message || "Não foi possível gerar o convite."); }
  }
  async function desligarConvite() {
    try { await api.prestadorConvites.desligar(); setConvite(null); } catch (e) { setErro(e.message || "Não foi possível desligar o convite."); }
  }
  async function decidirCadastro(f, aprovar) {
    if (!aprovar) {
      const ok = await dialogo.confirmar({ titulo: `Recusar ${f.nome}?`, mensagem: "O cadastro fica inativo e o link dele do portal deixa de funcionar.", confirmar: "Recusar", destrutivo: true });
      if (!ok) return;
    }
    const agora = new Date().toISOString();
    const novo = aprovar ? { ...f, pendenteAprovacao: false, aprovadoEm: agora } : { ...f, pendenteAprovacao: false, ativo: false, recusadoEm: agora };
    try {
      await api.fornecedores.update(f.id, novo);
      if (!aprovar) { const p = (portais || []).find((x) => x.fornecedorId === f.id); if (p) { await api.portalEmpreiteiros.revogar(p.token); setPortais((l) => l.filter((x) => x.token !== p.token)); } }
      setDoServidor((l) => (l || []).map((x) => (x.id === f.id ? novo : x)));
      if (save) { const loc = data.fornecedores || []; save({ ...data, fornecedores: loc.some((x) => x.id === f.id) ? loc.map((x) => (x.id === f.id ? novo : x)) : [...loc, novo] }); }
      setAviso(aprovar ? `${f.nome} aprovado. Libere as obras para ele na aba abaixo.` : `${f.nome} recusado.`);
    } catch (e) { setErro(e.message || "Não foi possível gravar."); }
  }
  const fornDe = (id) => fornecedores.find((f) => f.id === id) || null;
  const nomeForn = (id) => (fornDe(id) || {}).nome || "Prestador removido";
  const nomeObra = (o) => {
    const cli = (clientes.find((c) => c.id === o.clienteId) || {}).nome || "";
    const nome = o.nome || o.referencia || "Obra";
    return cli && cli.trim().toLowerCase() !== String(nome).trim().toLowerCase() ? `${cli} · ${nome}` : nome;
  };
  const semPortal = fornecedores.filter((f) => f && f.ativo !== false && !(portais || []).some((p) => p.fornecedorId === f.id)).sort(peOrdemPrestadores);

  async function criar() {
    if (!novo) return;
    setOcupado("criar"); setErro("");
    try { const p = await api.portalEmpreiteiros.criar(novo); setPortais((l) => [...(l || []).filter((x) => x.token !== p.token), p]); setNovo(""); setBusca(""); setAba("prestadores"); }
    catch (e) { setErro(e.message || "Não foi possível criar o link."); }
    setOcupado("");
  }
  async function marcar(p, obra, sim) {
    try { const n = await peLiberarObra(p, obra, sim, fornDe(p.fornecedorId)); setPortais((l) => l.map((x) => (x.token === p.token ? n : x))); }
    catch (e) { setErro(e.message || "Não foi possível gravar."); }
  }
  async function revogar(p) {
    const ok = await dialogo.confirmar({ titulo: "Revogar o link?", mensagem: `O link de ${nomeForn(p.fornecedorId)} deixa de funcionar. Os orçamentos que ele já mandou continuam nas obras. Para liberar de novo, gera-se um link novo.`, confirmar: "Revogar", destrutivo: true });
    if (!ok) return;
    try { await api.portalEmpreiteiros.revogar(p.token); setPortais((l) => l.filter((x) => x.token !== p.token)); }
    catch (e) { setErro(e.message || "Não foi possível revogar."); }
  }
  async function copiar(p) {
    const link = peLinkDoPortal(p.token);
    try { await navigator.clipboard.writeText(link); setAviso(`Link de ${nomeForn(p.fornecedorId)} copiado.`); } catch (e) { setAviso(link); }
  }
  async function verAnexo(a) {
    try { const l = typeof linkDoPapel === "function" ? await linkDoPapel(a.url, a.nome) : a.url; window.open(l, "_blank", "noopener"); }
    catch (e) { setErro("Não consegui abrir o anexo."); }
  }
  async function abrirPrevia(o) {
    let modelo = null;
    try { modelo = api.portalEmpreiteiros.modelo3d ? await api.portalEmpreiteiros.modelo3d(o.id) : null; } catch (e) { modelo = null; }
    setPrevia({ obra: o, modelo });
  }
  // A barra de procurar vale para a aba aberta: obras (nome, cliente, cidade
  // e prestadores liberados) ou prestadores (nome, categoria e obras dele).
  const achar = (lista, item) => { const ids = new Set(filtrarListaDeSelecao(lista.map(item), busca).map((x) => x.id)); return lista.filter((x) => ids.has(item(x).id)); };
  const obrasVistas = achar(obras, (o) => ({ id: o.id, titulo: nomeObra(o), subtitulo: (o.portalEmpreiteiro || {}).titulo,
    busca: [o.referencia, o.cidade, ...(portais || []).filter((p) => (p.obras || []).includes(o.id)).map((p) => nomeForn(p.fornecedorId))].filter(Boolean).join(" ") }));
  const portaisVistos = achar(portais || [], (p) => ({ id: p.token, titulo: nomeForn(p.fornecedorId), subtitulo: (fornDe(p.fornecedorId) || {}).categoria,
    busca: obras.filter((o) => (p.obras || []).includes(o.id)).map(nomeObra).join(" ") }));
  const aprovarVistos = achar(aAprovar, (f) => ({ id: f.id, titulo: f.nome, subtitulo: f.categoria, busca: [f.cidade, f.estado].filter(Boolean).join(" ") }));
  const procurando = !!buscaNormal(busca);
  const [vistos, total, nomeItem] = aba === "obras" ? [obrasVistas.length, obras.length, obras.length === 1 ? "obra" : "obras"]
    : [portaisVistos.length, (portais || []).length, (portais || []).length === 1 ? "prestador" : "prestadores"];
  const nadaAchado = <div data-pe-nada style={{ padding: "40px 20px", textAlign: "center", border: "1px dashed rgba(38,36,33,0.18)", borderRadius: 14, background: "#fafafa", color: "#4b5563", fontSize: 13 }}>Nada encontrado para “{busca.trim()}”.</div>;
  const aba_ = (k, t) => (
    <button onClick={() => { if (aba !== k) setBusca(""); setAba(k); }} data-pe-aba={k} style={{ padding: "6px 14px", borderRadius: 7, fontSize: 12.5, fontFamily: "inherit", cursor: "pointer", background: "#fff",
      border: "1.5px solid " + (aba === k ? PE_AZUL : "rgba(38,36,33,0.16)"), color: aba === k ? PE_AZUL : "#4b5563", fontWeight: aba === k ? 600 : 400 }}>{t}</button>
  );

  return (
    <div data-pe-tela style={{ display: "grid", gap: 12 }}>
      {onVoltar && <button onClick={onVoltar} style={{ background: "none", border: "none", padding: 0, fontSize: 13, color: "#4b5563", cursor: "pointer", fontFamily: "inherit", justifySelf: "start" }}>← Obras</button>}
      <div>
        <h2 style={{ color: "#111827", fontWeight: 700, fontSize: 22, margin: 0, letterSpacing: -0.5 }}>Portal de cotação</h2>
        <div style={{ ...peS.mut, marginTop: 4 }}>Prestadores de serviços — empreiteiros, pintores, eletricistas, serralheiros e os demais do cadastro. Cada um recebe um link só dele, com as obras e as etapas que você liberar. Endereço e dados do proprietário nunca aparecem.</div>
      </div>
      <div>
        <BarraProcurar valor={busca} aoMudar={setBusca} isMobile={isMobile}
          placeholder={aba === "obras" ? (isMobile ? "Procurar obra ou cliente…" : "Procurar obra pelo nome, cliente, cidade ou prestador…")
            : (isMobile ? "Procurar prestador…" : "Procurar prestador pelo nome, categoria ou obra…")} />
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{aba_("obras", "Obras no portal")}{aba_("prestadores", "Prestadores e links")}</div>
          {portais && <div data-vk-lista-contagem style={{ fontSize: 12, color: "#6b7280" }}>{procurando ? `${vistos} de ${total}` : total} {nomeItem}</div>}
        </div>
      </div>
      {erro && <div style={{ ...peS.card, color: "#b91c1c", fontSize: 13 }}>{erro}</div>}
      {aviso && <div style={{ ...peS.card, fontSize: 13, overflowWrap: "anywhere" }}>{aviso}</div>}
      {(portais == null || resumo == null) && !erro && <div style={peS.nota}>Carregando…</div>}

      {aba === "obras" && portais && resumo && (
        <div style={{ display: "grid", gap: 12 }} data-pe-obras-portal>
          {!obras.length && <div style={{ ...peS.card, ...peS.mut }}>Nenhuma obra em andamento.</div>}
          {obras.length > 0 && !obrasVistas.length && nadaAchado}
          {obrasVistas.map((o) => {
            const pub = o.portalEmpreiteiro || null;
            const publicada = !!(pub && pub.publicadoEm);
            const fechada = !!(o.decisoesEmpreiteiros && o.decisoesEmpreiteiros.fechadoEm);
            const orcs = resumo[o.id] || {};
            const liberados = portais.filter((p) => (p.obras || []).includes(o.id));
            const nEtapas = pub ? (pub.etapas || []).filter((e) => e.incluir !== false).length : 0;
            return (
              <div key={o.id} data-pe-obra-central={o.id} style={{ ...peS.card, display: "grid", gap: 8 }}>
                <div style={peS.linha}>
                  <div style={{ minWidth: 0 }}>
                    <b style={{ fontSize: 14 }}>{nomeObra(o)}</b>
                    {pub && pub.titulo && <div style={peS.nota}>No portal: {pub.titulo}{pub.cidade ? ` · ${pub.cidade}` : ""}</div>}
                  </div>
                  <span style={{ fontSize: 11, fontWeight: 700, borderRadius: 999, padding: "2px 9px", whiteSpace: "nowrap",
                    color: fechada ? "#374151" : publicada ? "#047857" : "#92400e", background: fechada ? "#f3f4f6" : publicada ? "#ecfdf5" : "#fef3c7" }}>
                    {fechada ? "Fechada" : publicada ? `Publicada ${peData(pub.publicadoEm).slice(0, 10)}` : "Não publicada"}</span>
                </div>
                {publicada && (() => {
                  const d = peDiasParaOPrazo(pub.prazoResposta);
                  const faltam = liberados.some((p) => !(orcs[p.fornecedorId] && orcs[p.fornecedorId].status === "enviado"));
                  return <div style={peS.nota}>{nEtapas} etapa{nEtapas !== 1 ? "s" : ""} para orçar · {(pub.arquivos || []).length} arquivo(s) do projeto{pub.prazoResposta ? ` · responder até ${peData(pub.prazoResposta)}` : ""}
                    {d != null && !fechada && faltam && <b data-pe-prazo-obra={o.id} style={{ color: d < 0 ? "#b91c1c" : d <= 2 ? "#92400e" : "#4b5563" }}>{d < 0 ? " · prazo vencido" : d === 0 ? " · vence hoje" : ` · faltam ${d} dia${d > 1 ? "s" : ""}`}</b>}</div>;
                })()}
                <div style={peS.rot}>Prestadores</div>
                {!liberados.length && <div style={peS.nota}>Nenhum prestador liberado nesta obra.</div>}
                {liberados.map((p) => {
                  const orc = orcs[p.fornecedorId];
                  const ids = p.etapasPorObra && Array.isArray(p.etapasPorObra[o.id]) ? p.etapasPorObra[o.id] : null;
                  const nomesEt = pub ? (pub.etapas || []).filter((e) => e.incluir !== false && (!ids || ids.includes(e.id))).map((e) => e.nome) : [];
                  const tot = orc && pub ? peTotais(orc, (pub.etapas || []).filter((e) => !ids || ids.includes(e.id))) : null;
                  const dec = o.decisoesEmpreiteiros && o.decisoesEmpreiteiros.fechadoEm ? Object.values(o.decisoesEmpreiteiros.escolhas || {}).some((e) => e && e.fornecedorId === p.fornecedorId) : null;
                  return (
                    <div key={p.token} style={{ borderTop: "1px solid #f1f2f4", paddingTop: 6, display: "grid", gap: 4, fontSize: 13 }}>
                      <div style={peS.linha}>
                        <span><b>{nomeForn(p.fornecedorId)}</b> <span style={peS.nota}>{(fornDe(p.fornecedorId) || {}).categoria || ""}</span></span>
                        {dec != null ? <PeSelo escritorio s={dec ? "escolhido" : "encerrado"} /> : <PeSelo escritorio s={orc ? (orc.status === "enviado" ? "enviado" : "rascunho") : "aguardando"} />}
                      </div>
                      <div style={peS.nota}>Etapas: {ids && !ids.length ? <span style={{ color: "#b91c1c" }}>nenhuma — escolha na obra</span> : nomesEt.length ? nomesEt.join(", ") : "todas"}</div>
                      {orc && tot && (tot.mo > 0 || tot.mm > 0) && <div style={peS.nota}>{orc.status === "enviado" ? "Enviou" : "Preenchendo"}: {[tot.mo > 0 ? `mão de obra ${peMoeda(tot.mo)}` : "", tot.mm > 0 ? `com material ${peMoeda(tot.mm)}` : ""].filter(Boolean).join(" · ")}{orc.enviadoEm ? ` · ${peData(orc.enviadoEm)}` : ""}</div>}
                      {(orc && orc.anexo && orc.anexo.url) || (publicada && !fechada && !(orc && orc.status === "enviado")) ? (
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          {orc && orc.anexo && orc.anexo.url && <button style={{ ...peS.btn, padding: "4px 9px", fontSize: 12 }} onClick={() => verAnexo(orc.anexo)}>Ver o orçamento anexado</button>}
                          {publicada && !fechada && !(orc && orc.status === "enviado") && (
                            <a style={{ ...peS.btn, padding: "4px 9px", fontSize: 12 }} target="_blank" rel="noreferrer" data-pe-lembrar-central={p.fornecedorId}
                              href={`https://wa.me/${peTelefoneWhats(fornDe(p.fornecedorId))}?text=${encodeURIComponent(peMensagemLembrete(nomeForn(p.fornecedorId), pub.titulo, pub.prazoResposta, peLinkDoPortal(p.token)))}`}>Lembrar pelo WhatsApp</a>
                          )}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 4 }}>
                  {onAbrirObra && <button style={peS.btnAzul} onClick={() => onAbrirObra(o.id)} data-pe-abrir-obra={o.id}>{publicada ? "Editar e ver os orçamentos" : "Publicar esta obra"}</button>}
                  {(publicada || (o.orcamento && (o.orcamento.itens || []).length)) && <button style={peS.btn} onClick={() => abrirPrevia(o)} data-pe-ver-como={o.id}>Ver como o prestador vê</button>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {aba === "prestadores" && portais && (
        <>
          <div style={{ ...peS.card, display: "grid", gap: 8 }} data-pe-convite-escritorio>
            <div style={peS.linha}><b style={{ fontSize: 14 }}>Convite para novos prestadores</b>
              {convite && <span style={peS.nota}>{convite.cadastros || 0} cadastro(s) por este link</span>}</div>
            <div style={peS.mut}>Mande este link para quem você quer conhecer. O prestador se cadastra sozinho, recebe o link dele do portal e aparece aqui para você aprovar.</div>
            {convite === undefined ? <div style={peS.nota}>Carregando…</div> : convite ? (
              <>
                <div data-pe-link-convite style={{ fontSize: 13, fontFamily: "ui-monospace, monospace", background: "#f3f4f6", borderRadius: 8, padding: "8px 10px", overflowWrap: "anywhere" }}>{peLinkDoConvite(convite.token)}</div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <button style={peS.btn} onClick={async () => { try { await navigator.clipboard.writeText(peLinkDoConvite(convite.token)); setAviso("Link de convite copiado."); } catch (e) { setAviso(peLinkDoConvite(convite.token)); } }}>Copiar link</button>
                  <a style={peS.btn} target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent("Olá! Cadastre-se no nosso portal de cotação para receber as obras para orçar: " + peLinkDoConvite(convite.token))}`}>WhatsApp</a>
                  <button style={peS.btn} onClick={gerarConvite}>Trocar o link</button>
                  <button style={{ ...peS.btn, color: "#b91c1c", marginLeft: "auto" }} onClick={desligarConvite}>Desligar</button>
                </div>
              </>
            ) : <div><button style={peS.btnAzul} onClick={gerarConvite} data-pe-gerar-convite>Gerar link de convite</button></div>}
          </div>
          {aprovarVistos.length > 0 && (
            <div style={{ ...peS.card, display: "grid", gap: 8, borderColor: "#fde68a", background: "#fffbeb" }} data-pe-a-aprovar-escritorio>
              <b style={{ fontSize: 14 }}>Cadastros pelo convite para aprovar ({aprovarVistos.length})</b>
              {aprovarVistos.map((f) => (
                <div key={f.id} style={{ borderTop: "1px solid #fde68a", paddingTop: 6, display: "grid", gap: 4, fontSize: 13 }} data-pe-cadastro={f.id}>
                  <div style={peS.linha}><span><b>{f.nome}</b> <span style={peS.nota}>{f.categoria}</span></span><span style={peS.nota}>{peData(f.cadastradoEm)}</span></div>
                  <div style={peS.nota}>{[f.cnpjCpf, f.telefone, f.email, [f.cidade, f.estado].filter(Boolean).join("/")].filter(Boolean).join(" · ")}{f.pixChave ? ` · PIX ${f.pixChave}` : ""}</div>
                  {f.observacoes && <div style={peS.nota}>{f.observacoes}</div>}
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <button style={peS.btnAzul} onClick={() => decidirCadastro(f, true)} data-pe-aprovar={f.id}>Aprovar</button>
                    <button style={{ ...peS.btn, color: "#b91c1c" }} onClick={() => decidirCadastro(f, false)} data-pe-recusar={f.id}>Recusar</button>
                    {peTelefoneWhats(f) && <a style={peS.btn} target="_blank" rel="noreferrer" href={`https://wa.me/${peTelefoneWhats(f)}`}>WhatsApp</a>}
                  </div>
                </div>
              ))}
            </div>
          )}
          <div style={{ ...peS.card, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <select data-pe-novo value={novo} onChange={(e) => setNovo(e.target.value)} style={{ ...peS.input, flex: "1 1 220px", width: "auto", minWidth: 0, maxWidth: "100%" }}>
              <option value="">Escolha o prestador no cadastro</option>
              {semPortal.map((f) => <option key={f.id} value={f.id}>{f.nome}{f.categoria ? ` — ${f.categoria}` : ""}</option>)}
            </select>
            <button style={peS.btnAzul} disabled={!novo || !!ocupado} onClick={criar} data-pe-criar>{ocupado ? "Gerando…" : "Gerar link"}</button>
          </div>
          {!portais.length && <div style={{ ...peS.card, ...peS.mut }}>Nenhum prestador com link ainda. Escolha um acima.</div>}
          {procurando && portais.length > 0 && !portaisVistos.length && !aprovarVistos.length && nadaAchado}
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0,1fr)" : "repeat(auto-fill, minmax(360px, 1fr))", gap: 12 }}>
            {portaisVistos.map((p) => {
              const f = fornDe(p.fornecedorId) || {};
              const fone = peTelefoneWhats(f);
              const msg = `Olá${f.nome ? ", " + String(f.nome).split(" ")[0] : ""}! Este é o seu link do nosso portal de cotação: nele você vê as obras que liberamos e manda seus orçamentos. ${peLinkDoPortal(p.token)}`;
              return (
                <div key={p.token} data-pe-portal={p.fornecedorId} style={{ ...peS.card, display: "grid", gap: 8, alignContent: "start" }}>
                  <div style={peS.linha}><span><b style={{ fontSize: 14 }}>{nomeForn(p.fornecedorId)}</b> <span style={peS.nota}>{f.categoria || ""}</span>{f.pendenteAprovacao && <span style={{ ...peS.nota, color: "#92400e", fontWeight: 600 }}> · a aprovar</span>}</span>
                    <span style={peS.nota}>{p.ultimoAcessoEm ? `último acesso ${peData(p.ultimoAcessoEm)}` : "ainda não abriu"}</span></div>
                  <div style={peS.rot}>Obras liberadas para ele</div>
                  {!obras.length && <div style={peS.nota}>Nenhuma obra em andamento.</div>}
                  {obras.map((o) => {
                    const sim = (p.obras || []).includes(o.id);
                    const pub = !!(o.portalEmpreiteiro && o.portalEmpreiteiro.publicadoEm);
                    return (
                      <label key={o.id} style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13, padding: "4px 0", borderBottom: "1px solid #f1f2f4", cursor: "pointer" }}>
                        <input type="checkbox" checked={sim} onChange={(e) => marcar(p, o, e.target.checked)} data-pe-obra={o.id} />
                        <span style={{ flex: 1, minWidth: 0 }}>{nomeObra(o)}</span>
                        {!pub && <span style={{ ...peS.nota, color: "#92400e" }}>não publicada</span>}
                      </label>
                    );
                  })}
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 4 }}>
                    <button style={peS.btn} onClick={() => copiar(p)}>Copiar link</button>
                    <a style={peS.btn} target="_blank" rel="noreferrer" href={`https://wa.me/${fone}?text=${encodeURIComponent(msg)}`}>WhatsApp</a>
                    <a style={peS.btn} target="_blank" rel="noreferrer" href={peLinkDoPortal(p.token, true)} data-pe-abrir-como={p.fornecedorId}>Ver como ele vê</a>
                    <button style={{ ...peS.btn, color: "#b91c1c", marginLeft: "auto" }} onClick={() => revogar(p)}>Revogar</button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
      {previa && <PePrevia obra={previa.obra} pub={previa.obra.portalEmpreiteiro || pePublicacaoInicial(previa.obra)} portais={portais} fornecedores={fornecedores}
        modelo3d={previa.modelo} isMobile={isMobile} aoFechar={() => setPrevia(null)} />}
    </div>
  );
}

// Reforma: os cômodos em que se mexe (o desenho já marca) e o que só o
// escritório sabe — instalações, pintura e as condições de trabalho.
function PeFichaReforma({ pub, memo, produto, isMobile, aoMudar }) {
  const dados = pub.dados || [], comodos = (memo && memo.comodos) || null;
  const marcados = new Set(dados.filter((l) => peBlocoDaLinha(l[0]) === "comodos").map((l) => l[0]));
  const grade = { display: "grid", gridTemplateColumns: isMobile ? "minmax(0,1fr)" : "repeat(3, minmax(0,1fr))", gap: 8 };
  const campo = (e) => {
    const v = (dados.find((l) => l[0] === e.rotulo) || [])[1] || "";
    return (
      <label key={e.rotulo} style={{ display: "grid", gap: 4 }}><span style={peS.rot}>{e.rotulo}</span>
        <select data-pe-escolha={e.rotulo} style={{ ...peS.input, width: "100%", minWidth: 0 }} value={v} onChange={(ev) => aoMudar(peDadosComEscolha(dados, e.rotulo, ev.target.value))}>
          <option value="">Não informar</option>
          {(v && !e.opcoes.includes(v) ? [v, ...e.opcoes] : e.opcoes).map((o) => <option key={o} value={o}>{o}</option>)}
        </select></label>
    );
  };
  return (
    <div data-pe-ficha-reforma style={{ display: "grid", gap: 12 }}>
      <div>
        <div style={{ ...peS.rot, marginBottom: 4 }}>Cômodos reformados</div>
        {!comodos ? <div style={peS.nota}>Abra o desenho desta obra no Projetar uma vez e use "Refazer pelo projeto": os cômodos aparecem aqui.</div>
          : !comodos.length ? <div style={peS.nota}>O desenho não tem ambientes. Marque os ambientes no Projetar para listar os cômodos.</div> : (
          <>
            <div style={{ ...peS.nota, marginBottom: 4 }}>Já vêm marcados os cômodos em que o desenho muda alguma coisa. Marque também os que só trocam louça, revestimento ou pintura.</div>
            {comodos.map((c) => {
              const [rot, val] = peLinhaDoComodo(c), sim = marcados.has(rot);
              return (
                <label key={c.nome} style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 13, padding: "5px 0", borderBottom: "1px solid #f1f2f4", cursor: "pointer" }}>
                  <input type="checkbox" checked={sim} data-pe-comodo={c.nome} onChange={(e) => aoMudar(peDadosComComodo(dados, comodos, c.nome, e.target.checked, produto))} style={{ marginTop: 2 }} />
                  <span style={{ flex: 1, minWidth: 0 }}><b style={{ fontWeight: 600 }}>{c.nome}</b> <span style={peS.nota}>{val}</span></span>
                </label>
              );
            })}
          </>
        )}
      </div>
      <div><div style={{ ...peS.rot, marginBottom: 6 }}>Pintura e instalações</div><div style={grade}>{PE_ESCOLHAS_REFORMA.filter((e) => e.bloco === "acab").map(campo)}</div></div>
      <div><div style={{ ...peS.rot, marginBottom: 6 }}>Condições da obra</div><div style={grade}>{PE_ESCOLHAS_REFORMA.filter((e) => e.bloco === "cond").map(campo)}</div></div>
    </div>
  );
}

// ── Escritório: o portal dentro da obra ─────────────────────────
// Janela "Liberar para prestador": primeiro a categoria (empreiteiro,
// pintor, eletricista…), depois os prestadores dela. Não fecha ao clicar
// fora — só em Cancelar ou depois de liberar.
function PeEscolherPrestador({ prestadores, isMobile, aoCancelar, aoLiberar }) {
  const [cat, setCat] = useState("");
  const [marcados, setMarcados] = useState([]);
  const [gravando, setGravando] = useState(false);
  const chave = (s) => String(s || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const catDe = (f) => (String((f && f.categoria) || "").trim() || "Outro");
  const cats = typeof categoriasDePrestador === "function" ? categoriasDePrestador(prestadores) : [...new Set(prestadores.map(catDe))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const daCat = (c) => prestadores.filter((f) => chave(catDe(f)) === chave(c));
  const lista = cat ? daCat(cat) : [];
  const trocar = (id, sim) => setMarcados((m) => (sim ? [...new Set([...m, id])] : m.filter((x) => x !== id)));
  async function liberar() {
    if (!marcados.length) return;
    setGravando(true);
    try { await aoLiberar(marcados); } finally { setGravando(false); }
  }
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(17,24,39,0.55)", zIndex: 300, display: "flex", alignItems: isMobile ? "stretch" : "flex-start", justifyContent: "center", padding: isMobile ? 0 : "40px 12px", overflowY: "auto" }}>
      <div data-pe-escolher-prestador style={{ background: "#fff", width: "100%", maxWidth: 620, borderRadius: isMobile ? 0 : 16, boxShadow: "0 10px 40px rgba(0,0,0,0.25)", display: "flex", flexDirection: "column", maxHeight: isMobile ? "100%" : "calc(100vh - 80px)", minWidth: 0 }}>
        <div style={{ padding: "14px 16px", borderBottom: "1px solid #eef0f3" }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: "#111827" }}>{cat ? cat : "Liberar para prestador"}</div>
          <div style={peS.nota}>{cat ? "Marque quem vai receber o link desta obra." : "Escolha a categoria de prestador de serviço."}</div>
        </div>
        <div style={{ padding: 16, overflowY: "auto", flex: "1 1 auto", minHeight: 0 }}>
          {!cat && (
            <div style={{ display: "grid", gridTemplateColumns: isMobile ? "repeat(2, minmax(0,1fr))" : "repeat(3, minmax(0,1fr))", gap: 8 }}>
              {cats.map((c) => {
                const n = daCat(c).length;
                return (
                  <button key={c} type="button" disabled={!n} onClick={() => setCat(c)} data-pe-categoria={c}
                    style={{ ...peS.btn, textAlign: "left", padding: "10px 12px", borderRadius: 12, background: n ? "#fff" : "#f9fafb", color: n ? "#111827" : "#9ca3af", cursor: n ? "pointer" : "default", minWidth: 0, overflowWrap: "anywhere" }}>
                    <div style={{ fontSize: 13.5 }}>{c}</div>
                    <div style={{ fontSize: 11.5, fontWeight: 500, color: n ? PE_AZUL : "#9ca3af", marginTop: 2 }}>{n ? `${n} prestador${n > 1 ? "es" : ""}` : "Nenhum no cadastro"}</div>
                  </button>
                );
              })}
            </div>
          )}
          {cat && (
            <div style={{ display: "grid", gap: 2 }}>
              <button type="button" onClick={() => { setCat(""); setMarcados([]); }} style={{ background: "none", border: 0, padding: "0 0 8px", color: PE_AZUL, fontSize: 13, fontWeight: 600, cursor: "pointer", textAlign: "left", fontFamily: "inherit" }}>← Categorias</button>
              {lista.map((f) => (
                <label key={f.id} data-pe-escolher={f.id} style={{ display: "flex", gap: 10, alignItems: "center", padding: "10px 4px", borderBottom: "1px solid #f1f2f4", fontSize: 14, cursor: "pointer", minWidth: 0 }}>
                  <input type="checkbox" checked={marcados.includes(f.id)} onChange={(e) => trocar(f.id, e.target.checked)} />
                  <span style={{ overflowWrap: "anywhere" }}>{f.nome}</span>
                </label>
              ))}
            </div>
          )}
        </div>
        <div style={{ padding: "12px 16px", borderTop: "1px solid #eef0f3", display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
          <button type="button" style={peS.btn} onClick={aoCancelar} disabled={gravando}>Cancelar</button>
          {cat && <button type="button" style={{ ...peS.btnAzul, opacity: marcados.length && !gravando ? 1 : 0.5 }} disabled={!marcados.length || gravando} onClick={liberar} data-pe-escolher-liberar>
            {gravando ? "Liberando…" : `Gerar link e liberar${marcados.length ? ` (${marcados.length})` : ""}`}</button>}
        </div>
      </div>
    </div>
  );
}

function PortalEmpreiteiroDaObra({ obra, obras, data, save, onObraAtualizada, isMobile, onVoltar, quem }) {
  const clienteDaObra = (data.clientes || []).find((c) => c && c.id === obra.clienteId) || null;
  const [pub, setPub] = useState(() => pePublicacaoInicial(obra, clienteDaObra));
  const [portais, setPortais] = useState(null);
  const [orcamentos, setOrcamentos] = useState(null);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [aberta, setAberta] = useState("");
  const [novo, setNovo] = useState("");
  const [escolhas, setEscolhas] = useState(null);
  const [subindo, setSubindo] = useState(false);
  const [modelo3d, setModelo3d] = useState(undefined);
  const [ver3d, setVer3d] = useState(false);
  const [previa, setPrevia] = useState(false);
  const [etapasDe, setEtapasDe] = useState("");   // prestador com a lista de etapas aberta
  const [escolhendo, setEscolhendo] = useState(false); // janela de categorias de prestador
  const fornecedores = data.fornecedores || [];
  const fornDe = (id) => fornecedores.find((f) => f.id === id) || null;
  const decisao = obra.decisoesEmpreiteiros && obra.decisoesEmpreiteiros.fechadoEm ? obra.decisoesEmpreiteiros : null;
  const temOrcamento = !!(obra.orcamento && Array.isArray(obra.orcamento.itens) && obra.orcamento.itens.length);
  const publicada = !!(obra.portalEmpreiteiro && obra.portalEmpreiteiro.publicadoEm);
  const mudou = JSON.stringify({ ...pub, publicadoEm: 0, publicadoPor: 0 }) !== JSON.stringify({ ...(obra.portalEmpreiteiro || pePublicacaoInicial({ ...obra, portalEmpreiteiro: null }, clienteDaObra)), publicadoEm: 0, publicadoPor: 0 });

  useEffect(() => {
    api.portalEmpreiteiros.list().then(setPortais).catch(() => setPortais([]));
    api.portalEmpreiteiros.orcamentosDaObra(obra.id).then(setOrcamentos).catch(() => setOrcamentos({}));
    if (api.portalEmpreiteiros.modelo3d) api.portalEmpreiteiros.modelo3d(obra.id).then(setModelo3d).catch(() => setModelo3d(null));
  }, [obra.id]);

  function gravar(obraNova) {
    const fatia = (obras || []).map((o) => (o.id === obra.id ? obraNova : o));
    const todas = typeof mesclarPorCliente === "function"
      ? mesclarPorCliente(data.obras, obra.clienteId, fatia)
      : (data.obras || []).map((o) => (o.id === obra.id ? obraNova : o));
    save({ ...data, obras: todas });
    if (onObraAtualizada) onObraAtualizada(obraNova);
  }
  function publicar() {
    if (!pub.etapas.some((e) => e.incluir !== false)) { setErro("Marque pelo menos uma etapa para orçar."); return; }
    if (pub.etapas.some((e) => e.avulsa && e.incluir !== false && !String(e.nome || "").trim())) { setErro("Dê um nome a cada serviço avulso."); return; }
    setErro("");
    const nova = pePublicar(pub, new Date().toISOString(), quem);
    setPub(nova);
    gravar({ ...obra, portalEmpreiteiro: nova });
    setAviso(publicada ? "Publicação atualizada. Os prestadores já veem a versão nova." : "Obra publicada. Agora libere para os prestadores acima.");
  }
  function tirarDoPortal() {
    const { portalEmpreiteiro, ...resto } = obra;
    gravar(resto);
    setPub(pePublicacaoInicial(resto, clienteDaObra));
    setAviso("A obra saiu do portal. Os orçamentos já recebidos continuam aqui.");
  }
  const setCampo = (k, v) => setPub((p) => ({ ...p, [k]: v }));
  const ehReforma = !!(obra.projeto && obra.projeto.tipoObra === "reforma");
  const setLinha = (i, j, v) => setPub((p) => ({ ...p, dados: p.dados.map((l, k) => (k === i ? (j === 0 ? [v, l[1]] : [l[0], v]) : l)) }));
  const obraComPub = { ...obra, portalEmpreiteiro: obra.portalEmpreiteiro || pub };
  async function liberar(p, sim) {
    try { const n = await peLiberarObra(p, obraComPub, sim, fornDe(p.fornecedorId)); setPortais((l) => l.map((x) => (x.token === p.token ? n : x))); }
    catch (e) { setErro(e.message || "Não foi possível gravar."); }
  }
  async function trocarEtapa(p, etapaId, sim) {
    const atuais = p.etapasPorObra && Array.isArray(p.etapasPorObra[obra.id]) ? p.etapasPorObra[obra.id]
      : pub.etapas.filter((e) => e.incluir !== false).map((e) => e.id);
    const novas = sim ? [...new Set([...atuais, etapaId])] : atuais.filter((x) => x !== etapaId);
    const etapasPorObra = { ...(p.etapasPorObra || {}), [obra.id]: novas };
    setPortais((l) => l.map((x) => (x.token === p.token ? { ...x, etapasPorObra } : x)));
    try { const n = await api.portalEmpreiteiros.obras(p.token, p.obras || [], etapasPorObra); setPortais((l) => l.map((x) => (x.token === p.token ? n : x))); }
    catch (e) { setErro(e.message || "Não foi possível gravar."); }
  }
  async function criarELiberar() {
    if (!novo) return;
    try { const p = await api.portalEmpreiteiros.criar(novo); const n = await peLiberarObra(p, obraComPub, true, fornDe(novo)); setPortais((l) => [...(l || []).filter((x) => x.token !== n.token), n]); setNovo(""); }
    catch (e) { setErro(e.message || "Não foi possível criar o link."); }
  }
  async function liberarVarios(ids) {
    for (const id of ids) {
      try { const p = await api.portalEmpreiteiros.criar(id); const n = await peLiberarObra(p, obraComPub, true, fornDe(id)); setPortais((l) => [...(l || []).filter((x) => x.token !== n.token), n]); }
      catch (e) { setErro(e.message || "Não foi possível criar o link."); return; }
    }
    setEscolhendo(false);
    setAviso(ids.length > 1 ? `${ids.length} prestadores liberados.` : "Prestador liberado.");
  }
  async function copiar(p) {
    const link = peLinkDoPortal(p.token);
    try { await navigator.clipboard.writeText(link); setAviso("Link copiado."); } catch (e) { setAviso(link); }
  }
  const nomeForn = (id) => (fornecedores.find((f) => f.id === id) || {}).nome || "Prestador";
  const cmp = orcamentos ? peComparativo(obra.portalEmpreiteiro || pub, orcamentos) : null;
  const esc = escolhas || (cmp ? peEscolhasPadrao(cmp) : {});
  const gruposFechar = cmp ? peGruposDaEscolha(esc, obra.portalEmpreiteiro || pub, orcamentos) : [];
  async function fechar() {
    if (!gruposFechar.length) { setErro("Escolha pelo menos uma etapa para fechar."); return; }
    const resumo = gruposFechar.map((g) => `• ${nomeForn(g.fornecedorId)} — ${g.modalidade === "mm" ? "com material" : "mão de obra"}: ${g.etapas.map((e) => e.nome).join(", ")} (${peMoeda(g.total)})`).join("\n");
    const ok = await dialogo.confirmar({ titulo: "Fechar e levar para Cotações?",
      mensagem: `Vão ser criadas ${gruposFechar.length} cotação(ões), já com a proposta escolhida:\n${resumo}\n\nEm Cotações segue o fluxo de sempre: aval do cliente, contrato e contas a pagar. Os prestadores veem que a obra foi fechada e não mudam mais o orçamento.`,
      confirmar: "Fechar e criar as cotações" });
    if (!ok) return;
    const agora = new Date().toISOString();
    const novas = peCotacoesDoFechamento(gruposFechar, orcamentos, { obraId: obra.id, quem, agora, nomeDe: nomeForn, contaDe: (id) => peContaDoPrestador(fornDe(id)) });
    const escolhasFinais = {};
    for (const g of gruposFechar) for (const e of g.etapas) escolhasFinais[e.id] = { fornecedorId: g.fornecedorId, modalidade: g.modalidade };
    gravar({ ...obra, cotacoes: [...(obra.cotacoes || []), ...novas],
      decisoesEmpreiteiros: { fechadoEm: agora, fechadoPor: quem || "", escolhas: escolhasFinais, cotacoes: novas.map((c) => c.id) } });
    setAviso(`Fechado. ${novas.length} cotação(ões) criada(s) em Cotações, com a proposta escolhida.`);
  }
  async function reabrir() {
    const ok = await dialogo.confirmar({ titulo: "Reabrir o portal desta obra?",
      mensagem: "Os prestadores voltam a poder mudar o orçamento. As cotações já criadas continuam em Cotações — apague por lá as que não valerem mais.", confirmar: "Reabrir" });
    if (!ok) return;
    const { decisoesEmpreiteiros, ...resto } = obra;
    gravar(resto);
    setAviso("Portal reaberto para esta obra.");
  }
  async function verAnexo(a) {
    try {
      if (a.partes && a.partes.length > 1 && typeof poBaixarPartes === "function") { await poBaixarPartes(a.partes.map((p) => p.url), a.nomeZip || "projeto.zip", (u) => linkDoPapel(u)); return; }
      const l = typeof linkDoPapel === "function" ? await linkDoPapel(a.url, a.nome) : a.url; window.open(l, "_blank", "noopener");
    }
    catch (e) { setErro("Não consegui abrir o anexo."); }
  }
  async function subirArquivos(lista) {
    const arqs = [...(lista || [])].slice(0, 20);
    if (!arqs.length) return;
    setSubindo(true); setErro("");
    const novos = [];
    for (const a of arqs) {
      try {
        const r = await api.uploads.send(a, "projeto_obra");
        novos.push({ id: r.public_id, url: r.url, public_id: r.public_id, nome: String(a.name || "arquivo").replace(/\.[a-z0-9]{2,5}$/i, ""),
          formato: r.formato || (a.type === "application/pdf" ? "pdf" : ""), tipo: a.type === "application/pdf" ? "pdf" : "imagem", bytes: r.bytes || a.size });
      } catch (e) { setErro(`${a.name}: ${e.message || "não subiu"}`); }
    }
    setPub((p) => ({ ...p, arquivos: [...(p.arquivos || []), ...novos] }));
    setSubindo(false);
  }
  const rascunhos = Object.values(orcamentos || {}).filter((o) => o && o.status !== "enviado");
  const grupos = PE_GRUPOS.filter((g) => pub.etapas.some((e) => e.grupo === g));
  const semPortal = fornecedores.filter((f) => f && f.ativo !== false && !(portais || []).some((p) => p.fornecedorId === f.id)).sort(peOrdemPrestadores);
  const setEtapa = (id, muda) => setCampo("etapas", pub.etapas.map((x) => (x.id === id ? muda(x) : x)));

  return (
    <div data-pe-obra-painel style={{ display: "grid", gap: 12 }}>
      <div style={peS.linha}>
        <button onClick={onVoltar} style={{ background: "none", border: "none", padding: 0, fontSize: 13, color: "#4b5563", cursor: "pointer", fontFamily: "inherit" }}>← Voltar</button>
        {publicada ? <span style={{ ...peS.nota, color: "#047857", fontWeight: 600 }}>Publicada em {peData(obra.portalEmpreiteiro.publicadoEm)}</span> : <span style={{ ...peS.nota, color: "#92400e", fontWeight: 600 }}>Ainda não publicada</span>}
      </div>
      <div>
        <div style={peS.linha}>
          <div style={{ fontSize: 16, fontWeight: 700, color: "#111827" }}>Portal de cotação</div>
          <button style={{ ...peS.btn, padding: "5px 10px", fontSize: 12.5 }} onClick={() => setPrevia(true)} data-pe-ver-como-obra>Ver como o prestador vê</button>
        </div>
        <div style={peS.mut}>O que os prestadores veem desta obra, para quem ela está liberada e os orçamentos que chegaram.</div>
      </div>
      {erro && <div style={{ ...peS.card, color: "#b91c1c", fontSize: 13 }}>{erro}</div>}
      {aviso && <div style={{ ...peS.card, fontSize: 13, overflowWrap: "anywhere" }}>{aviso}</div>}

      {/* 1. Orçamentos recebidos */}
      <div style={peS.card} data-pe-recebidos>
        <h2 style={peS.h2}>Orçamentos recebidos</h2>
        {orcamentos == null && <div style={peS.nota}>Carregando…</div>}
        {cmp && !cmp.enviados.length && <div style={peS.mut}>Nenhum orçamento enviado ainda.{rascunhos.length ? ` ${rascunhos.length} prestador(es) começaram a preencher.` : ""}</div>}
        {cmp && cmp.enviados.length > 0 && (
          <>
            <div style={{ ...peS.mut, marginBottom: 8 }}>"Material VICKE" é o custo do material da etapa no Orçamento da obra. Em verde, a opção mais barata da etapa: a mão de obra do prestador + o material comprado por você, ou a empreitada com material.</div>
            {isMobile ? (
              <div data-pe-cmp-cel style={{ display: "grid", gap: 8 }}>
                {cmp.linhas.map((l) => (
                  <div key={l.etapa.id} style={{ border: "1px solid #eef0f3", borderRadius: 10, padding: "8px 10px", fontSize: 12.5 }}>
                    <div style={peS.linha}><b>{l.etapa.nome}</b><span style={peS.nota}>material VICKE {peMoeda(l.material)}</span></div>
                    {l.celulas.map((c) => {
                      const verde = (mod) => l.melhor && l.melhor.fornecedorId === c.fornecedorId && l.melhor.modalidade === mod;
                      const cor = (mod) => (verde(mod) ? { color: "#047857", fontWeight: 700 } : {});
                      return (
                        <div key={c.fornecedorId} style={{ padding: "5px 0", borderTop: "1px dashed #eee" }}>
                          <div style={peS.linha}><span style={{ color: "#374151", fontWeight: 600 }}>{nomeForn(c.fornecedorId)}</span>
                            {c.naoFaco ? <span style={{ color: "#9ca3af" }}>não faz</span> : c.mo == null && c.mm == null ? <span style={{ color: "#9ca3af" }}>sem preço</span> : null}</div>
                          {!c.naoFaco && (c.mo != null || c.mm != null) && (
                            <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 8, marginTop: 2 }}>
                              <div><div style={peS.nota}>Só MO</div><div style={cor("mo")}>{c.mo == null ? "—" : peMoeda(c.mo)}</div>
                                {c.mo != null && <div style={{ fontSize: 10.5, color: "#6b7280" }}>+ material = {peMoeda(c.mo + l.material)}</div>}</div>
                              <div style={{ textAlign: "right" }}><div style={peS.nota}>Com material</div><div style={cor("mm")}>{c.mm == null ? "—" : peMoeda(c.mm)}</div></div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                    <div style={{ ...peS.linha, borderTop: "1px solid #eef0f3", paddingTop: 5, marginTop: 2 }}>
                      <span style={peS.nota}>Mais barato</span>
                      {l.melhor ? <span style={{ textAlign: "right" }}><b style={{ color: "#047857" }}>{peMoeda(l.melhor.valor)}</b> <span style={peS.nota}>{nomeForn(l.melhor.fornecedorId)} · {l.melhor.modalidade === "mo" ? "MO + material" : "com material"}</span></span> : <span style={peS.nota}>ninguém orçou</span>}
                    </div>
                  </div>
                ))}
                <div style={{ ...peS.linha, fontWeight: 700, fontSize: 13, padding: "4px 2px" }}><span>Escolhendo o mais barato de cada etapa</span><span style={{ color: "#047857" }}>{peMoeda(cmp.totalMelhor)}</span></div>
                {cmp.totais.map((t) => (
                  <div key={t.fornecedorId} style={{ ...peS.linha, fontSize: 12.5, padding: "0 2px" }}><span>{nomeForn(t.fornecedorId)}</span><span>MO {peMoeda(t.mo)} · com material {peMoeda(t.mm)}</span></div>
                ))}
              </div>
            ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: "left", padding: "6px", fontSize: 11, color: "#6b7280" }}>Etapa</th>
                    <th style={{ textAlign: "right", padding: "6px", fontSize: 11, color: "#6b7280" }}>Material VICKE</th>
                    {cmp.enviados.map((o) => (
                      <th key={o.fornecedorId} colSpan={2} style={{ textAlign: "center", padding: "6px", fontSize: 11, color: "#111827", borderLeft: "1px solid #eef0f3" }}>{nomeForn(o.fornecedorId)}<div style={{ fontWeight: 400, color: "#6b7280" }}>MO · MO+mat</div></th>
                    ))}
                    <th style={{ textAlign: "right", padding: "6px", fontSize: 11, color: "#6b7280" }}>Mais barato</th>
                  </tr>
                </thead>
                <tbody>
                  {cmp.linhas.map((l) => (
                    <tr key={l.etapa.id} style={{ borderTop: "1px solid #eef0f3" }}>
                      <td style={{ padding: "6px", fontWeight: 600 }}>{l.etapa.nome}</td>
                      <td style={{ padding: "6px", textAlign: "right", whiteSpace: "nowrap" }}>{peMoeda(l.material)}</td>
                      {l.celulas.map((c) => {
                        const verde = (mod) => l.melhor && l.melhor.fornecedorId === c.fornecedorId && l.melhor.modalidade === mod;
                        if (c.naoFaco) return <td key={c.fornecedorId} colSpan={2} style={{ padding: "6px", textAlign: "center", color: "#9ca3af", borderLeft: "1px solid #eef0f3" }}>não faz</td>;
                        return [
                          <td key={c.fornecedorId + "mo"} style={{ padding: "6px", textAlign: "right", whiteSpace: "nowrap", borderLeft: "1px solid #eef0f3", color: verde("mo") ? "#047857" : undefined, fontWeight: verde("mo") ? 700 : 400 }}>
                            {c.mo == null ? "—" : peMoeda(c.mo)}{c.mo != null && <div style={{ fontSize: 10.5, color: "#6b7280", fontWeight: 400 }}>+ mat. {peMoeda(c.mo + l.material)}</div>}</td>,
                          <td key={c.fornecedorId + "mm"} style={{ padding: "6px", textAlign: "right", whiteSpace: "nowrap", color: verde("mm") ? "#047857" : undefined, fontWeight: verde("mm") ? 700 : 400 }}>{c.mm == null ? "—" : peMoeda(c.mm)}</td>,
                        ];
                      })}
                      <td style={{ padding: "6px", textAlign: "right", whiteSpace: "nowrap" }}>{l.melhor ? <><b style={{ color: "#047857" }}>{peMoeda(l.melhor.valor)}</b><div style={peS.nota}>{nomeForn(l.melhor.fornecedorId)} · {l.melhor.modalidade === "mo" ? "MO + material" : "com material"}</div></> : <span style={peS.nota}>ninguém orçou</span>}</td>
                    </tr>
                  ))}
                  <tr style={{ borderTop: "2px solid #e5e7eb", fontWeight: 700 }}>
                    <td style={{ padding: "6px" }}>Total</td>
                    <td style={{ padding: "6px", textAlign: "right", whiteSpace: "nowrap" }}>{peMoeda(cmp.materialTotal)}</td>
                    {cmp.totais.map((t) => [
                      <td key={t.fornecedorId + "mo"} style={{ padding: "6px", textAlign: "right", whiteSpace: "nowrap", borderLeft: "1px solid #eef0f3" }}>{peMoeda(t.mo)}</td>,
                      <td key={t.fornecedorId + "mm"} style={{ padding: "6px", textAlign: "right", whiteSpace: "nowrap" }}>{peMoeda(t.mm)}</td>,
                    ])}
                    <td style={{ padding: "6px", textAlign: "right", whiteSpace: "nowrap", color: "#047857" }}>{peMoeda(cmp.totalMelhor)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            )}
            <div style={{ display: "grid", gap: 8, marginTop: 12 }}>
              {cmp.enviados.map((o) => (
                <div key={o.fornecedorId} style={{ border: "1px solid #eef0f3", borderRadius: 10, padding: 10, fontSize: 12.5 }}>
                  <div style={peS.linha}><b>{nomeForn(o.fornecedorId)}</b><span style={peS.nota}>enviado em {peData(o.enviadoEm)}</span></div>
                  {o.anexo && o.anexo.url && <button style={{ ...peS.btn, padding: "4px 9px", fontSize: 12, margin: "4px 0" }} onClick={() => verAnexo(o.anexo)} data-pe-ver-anexo={o.fornecedorId}>Ver o orçamento anexado</button>}
                  <PeTabelaDados linhas={[
                    ["Prazo de execução", o.prazoDias !== "" && o.prazoDias != null ? `${o.prazoDias} dias` : "—"],
                    ["Validade", o.validadeDias !== "" && o.validadeDias != null ? `${o.validadeDias} dias` : "—"],
                    ["Pagamento", o.condicaoPagamento || "—"],
                    ["Telefone", (o.contato && o.contato.telefone) || "—"],
                    ["CPF/CNPJ", (o.contato && o.contato.documento) || "—"],
                    ["Chave PIX", (o.contato && o.contato.pix) || "—"],
                    ...(o.observacao ? [["Observações", o.observacao]] : []),
                  ]} />
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Fechar: a escolha de cada etapa vira cotação */}
      {cmp && cmp.enviados.length > 0 && (
        <div style={{ ...peS.card, display: "grid", gap: 8 }} data-pe-fechar>
          <h2 style={{ ...peS.h2, margin: 0 }}>{decisao ? "Fechado" : "Fechar com os prestadores"}</h2>
          {decisao ? (
            <>
              <div style={peS.mut}>Fechado em {peData(decisao.fechadoEm)}{decisao.fechadoPor ? ` por ${decisao.fechadoPor}` : ""}. As cotações estão em Cotações, já com a proposta escolhida — lá seguem o aval do cliente, o contrato e as contas a pagar.</div>
              <PeTabelaDados linhas={Object.entries(decisao.escolhas || {}).map(([id, e]) => [((obra.portalEmpreiteiro && obra.portalEmpreiteiro.etapas) || []).find((x) => x.id === id)?.nome || id, `${nomeForn(e.fornecedorId)} · ${e.modalidade === "mm" ? "com material" : "mão de obra"}`])} />
              <div><button style={peS.btn} onClick={reabrir}>Reabrir o portal desta obra</button></div>
            </>
          ) : (
            <>
              <div style={peS.mut}>Escolha com quem fechar cada etapa. Já vem marcada a opção mais barata. As etapas com o mesmo prestador e a mesma modalidade viram uma cotação só.</div>
              {cmp.linhas.map((l) => {
                const ops = [];
                for (const c of l.celulas) {
                  if (c.naoFaco) continue;
                  if (c.mo != null) ops.push({ v: c.fornecedorId + "|mo", t: `${nomeForn(c.fornecedorId)} · mão de obra ${peMoeda(c.mo)} (+ material = ${peMoeda(c.mo + l.material)})`,
                    r: `Mão de obra ${peMoeda(c.mo)} + material VICKE ${peMoeda(l.material)} = ${peMoeda(c.mo + l.material)}` });
                  if (c.mm != null) ops.push({ v: c.fornecedorId + "|mm", t: `${nomeForn(c.fornecedorId)} · com material ${peMoeda(c.mm)}`, r: `Com material ${peMoeda(c.mm)}` });
                }
                if (!ops.length) return null;
                const atual = esc[l.etapa.id] ? esc[l.etapa.id].fornecedorId + "|" + esc[l.etapa.id].modalidade : "";
                const op = ops.find((o) => o.v === atual);
                return (
                  <label key={l.etapa.id} style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0,1fr)" : "minmax(0,220px) minmax(0,1fr)", gap: 6, alignItems: "center", fontSize: 13 }}>
                    <b>{l.etapa.nome}</b>
                    <select style={{ ...peS.input, padding: "7px 9px", fontSize: 13, minWidth: 0 }} value={atual} data-pe-escolha={l.etapa.id}
                      onChange={(e) => { const [fid, mod] = e.target.value.split("|"); setEscolhas({ ...esc, [l.etapa.id]: fid ? { fornecedorId: fid, modalidade: mod } : null }); }}>
                      <option value="">Não fechar agora</option>
                      {ops.map((o) => <option key={o.v} value={o.v}>{o.t}</option>)}
                    </select>
                    {op && <span style={{ ...peS.nota, gridColumn: isMobile ? undefined : "2" }}>{op.r}{l.melhor && atual === l.melhor.fornecedorId + "|" + l.melhor.modalidade ? " · a mais barata" : ""}</span>}
                  </label>
                );
              })}
              <div style={{ ...peS.linha, marginTop: 4 }}>
                <span style={peS.nota}>{gruposFechar.length} cotação(ões) · {peMoeda(gruposFechar.reduce((s, g) => s + g.total, 0))}{gruposFechar.some((g) => g.modalidade === "mo") ? " + o material das etapas de mão de obra" : ""}</span>
                <button style={peS.btnAzul} onClick={fechar} disabled={!gruposFechar.length} data-pe-fechar-btn>Fechar e levar para Cotações</button>
              </div>
            </>
          )}
        </div>
      )}

      {/* 2. Liberada para */}
      <div style={peS.card} data-pe-liberada>
        <h2 style={peS.h2}>Liberada para</h2>
        {!publicada && <div style={{ ...peS.nota, color: "#92400e", marginBottom: 6 }}>O prestador só vê a obra depois que ela for publicada (abaixo).</div>}
        <div style={{ ...peS.nota, marginBottom: 4 }}>Cada prestador vê só as etapas dele. Ao liberar, já vêm as do ofício (pintor → pintura, eletricista → elétrica); ajuste em "Etapas".</div>
        {portais == null && <div style={peS.nota}>Carregando…</div>}
        {(portais || []).map((p) => {
          const sim = (p.obras || []).includes(obra.id);
          const o = (orcamentos || {})[p.fornecedorId];
          const ids = p.etapasPorObra && Array.isArray(p.etapasPorObra[obra.id]) ? p.etapasPorObra[obra.id] : null;
          const ofertadas = pub.etapas.filter((e) => e.incluir !== false);
          const minhas = ofertadas.filter((e) => !ids || ids.includes(e.id));
          return (
            <div key={p.token} data-pe-liberado={p.fornecedorId} style={{ fontSize: 13, padding: "6px 0", borderBottom: "1px solid #f1f2f4" }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <label style={{ display: "flex", gap: 8, alignItems: "center", flex: "1 1 180px", cursor: "pointer" }}>
                  <input type="checkbox" checked={sim} onChange={(e) => liberar(p, e.target.checked)} data-pe-liberar={p.fornecedorId} />
                  <span>{nomeForn(p.fornecedorId)} <span style={peS.nota}>{(fornDe(p.fornecedorId) || {}).categoria || ""}</span></span>
                </label>
                {o ? <PeSelo escritorio s={o.status === "enviado" ? "enviado" : "rascunho"} /> : sim ? <PeSelo escritorio s="aguardando" /> : null}
                {sim && <button style={{ ...peS.btn, padding: "5px 9px", fontSize: 12 }} onClick={() => setEtapasDe(etapasDe === p.token ? "" : p.token)} data-pe-etapas-de={p.fornecedorId}>Etapas ({minhas.length})</button>}
                {sim && publicada && !(o && o.status === "enviado") && !decisao && (
                  <a style={{ ...peS.btn, padding: "5px 9px", fontSize: 12 }} target="_blank" rel="noreferrer" data-pe-lembrar={p.fornecedorId}
                    href={`https://wa.me/${peTelefoneWhats(fornDe(p.fornecedorId))}?text=${encodeURIComponent(peMensagemLembrete(nomeForn(p.fornecedorId), (obra.portalEmpreiteiro || {}).titulo, (obra.portalEmpreiteiro || {}).prazoResposta, peLinkDoPortal(p.token)))}`}>Lembrar pelo WhatsApp</a>
                )}
                <button style={{ ...peS.btn, padding: "5px 9px", fontSize: 12 }} onClick={() => copiar(p)}>Copiar link</button>
              </div>
              {sim && <div style={{ ...peS.nota, marginTop: 2, marginLeft: 26 }}>{minhas.length ? minhas.map((e) => e.nome).join(", ") : <span style={{ color: "#b91c1c" }}>Nenhuma etapa: ele não vê esta obra. Escolha em "Etapas".</span>}</div>}
              {sim && publicada && !(o && o.status === "enviado") && !decisao && (peDiasParaOPrazo((obra.portalEmpreiteiro || {}).prazoResposta) ?? 1) < 0 && (
                <div data-pe-prazo-vencido={p.fornecedorId} style={{ ...peS.nota, marginLeft: 26, color: "#b91c1c", fontWeight: 600 }}>Prazo vencido sem orçamento</div>
              )}
              {sim && etapasDe === p.token && (
                <div style={{ marginLeft: 26, marginTop: 6, display: "grid", gap: 2 }}>
                  {ofertadas.map((e) => (
                    <label key={e.id} style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 12.5, cursor: "pointer" }}>
                      <input type="checkbox" checked={!ids || ids.includes(e.id)} onChange={(ev) => trocarEtapa(p, e.id, ev.target.checked)} data-pe-etapa-prestador={e.id} />{e.nome}
                    </label>
                  ))}
                </div>
              )}
            </div>
          );
        })}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
          <button style={peS.btn} disabled={!semPortal.length} onClick={() => setEscolhendo(true)} data-pe-abrir-categorias>+ Liberar para outro prestador do cadastro</button>
        </div>
        {escolhendo && <PeEscolherPrestador prestadores={semPortal} isMobile={isMobile} aoCancelar={() => setEscolhendo(false)} aoLiberar={liberarVarios} />}
      </div>

      {/* 3. O que vai para o portal */}
      <div style={{ ...peS.card, display: "grid", gap: 10 }} data-pe-publicacao>
        <h2 style={{ ...peS.h2, margin: 0 }}>O que o prestador vê</h2>
        {!temOrcamento && <div style={{ ...peS.mut, color: "#92400e" }}>Gere o Orçamento da obra primeiro: as etapas e os quantitativos saem dele.</div>}
        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0,1fr)" : "minmax(0,2fr) minmax(0,1fr)", gap: 8 }}>
          <label style={{ display: "grid", gap: 4 }}><span style={peS.rot}>Nome da obra no portal</span><input style={peS.input} value={pub.titulo || ""} onChange={(e) => setCampo("titulo", e.target.value)} placeholder="Digite um nome sem o nome do cliente" data-pe-titulo /></label>
          <label style={{ display: "grid", gap: 4 }}><span style={peS.rot}>Cidade</span><input style={peS.input} value={pub.cidade || ""} onChange={(e) => setCampo("cidade", e.target.value)} placeholder="Digite a cidade" /></label>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0,1fr) minmax(0,1fr)" : "repeat(3, minmax(0,1fr))", gap: 8 }}>
          <label style={{ display: "grid", gap: 4 }}><span style={peS.rot}>Responder até</span><input type="date" style={peS.input} value={pub.prazoResposta || ""} onChange={(e) => setCampo("prazoResposta", e.target.value)} data-pe-prazo /></label>
          <label style={{ display: "grid", gap: 4 }}><span style={peS.rot}>Início previsto</span><input style={peS.input} value={pub.inicioPrevisto || ""} onChange={(e) => setCampo("inicioPrevisto", e.target.value)} placeholder="Digite o mês" /></label>
          <label style={{ display: "grid", gap: 4, gridColumn: isMobile ? "1 / -1" : undefined }}><span style={peS.rot}>Pagamento proposto</span><input style={peS.input} value={pub.pagamentoProposto || ""} onChange={(e) => setCampo("pagamentoProposto", e.target.value)} placeholder="Digite a forma de pagamento" /></label>
        </div>
        {pub.prazoResposta && <div style={peS.nota}>Quem tem e-mail no cadastro recebe um lembrete 2 dias antes do prazo. No dia seguinte ao prazo, o escritório recebe por e-mail quem não mandou. Cada orçamento enviado também chega por e-mail.</div>}
        <div>
          <div style={{ ...peS.linha, marginBottom: 4 }}><span style={peS.rot}>Dados da obra</span>
            <span style={{ display: "flex", gap: 6 }}>
              <button style={{ ...peS.btn, padding: "4px 9px", fontSize: 12 }} onClick={() => { setCampo("dados", peDadosRefeitos(pub.dados, obra, clienteDaObra)); setCampo("memorial", peMemorialDaObra(obra)); }}>Refazer pelo projeto</button>
              <button style={{ ...peS.btn, padding: "4px 9px", fontSize: 12 }} onClick={() => setCampo("dados", [...(pub.dados || []), ["", ""]])}>+ Linha</button>
            </span></div>
          {(pub.dados || []).map((l, i) => (ehReforma && (peBlocoDaLinha(l[0]) === "comodos" || PE_ESCOLHAS_REFORMA.some((x) => x.rotulo === l[0])) ? null :
            <div key={i} data-pe-dado={i} style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0,1fr) auto" : "minmax(0,1fr) minmax(0,1.6fr) auto", gap: 6, marginBottom: isMobile ? 10 : 6, alignItems: "start" }}>
              <input style={{ ...peS.input, padding: "7px 9px", fontSize: 13, fontWeight: isMobile ? 600 : 400 }} value={l[0]} onChange={(e) => setLinha(i, 0, e.target.value)} placeholder="Digite o item" />
              {/* valor longo (telhado, piso, serviços da reforma) quebra em linhas em vez de sumir no campo */}
              <textarea style={{ ...peS.input, padding: "7px 9px", fontSize: 13, resize: "vertical", lineHeight: 1.35, gridColumn: isMobile ? "1 / -1" : undefined, gridRow: isMobile ? 2 : undefined }}
                rows={Math.max(1, Math.ceil(String(l[1] || "").length / (isMobile ? 40 : 75)))} value={l[1]} onChange={(e) => setLinha(i, 1, e.target.value)} placeholder="Digite o valor" />
              <button aria-label="Tirar linha" style={{ ...peS.btn, padding: "4px 9px" }} onClick={() => setCampo("dados", pub.dados.filter((_, k) => k !== i))}>×</button>
            </div>
          ))}
        </div>
        {ehReforma && <PeFichaReforma pub={pub} memo={peMemorialDaObra(obra)} produto={peProdutoDoPiso(obra)} isMobile={isMobile} aoMudar={(d) => setCampo("dados", d)} />}
        {(pub.memorial || peMemorialDaObra(obra)) && (
          <div data-pe-memorial-escritorio style={{ display: "grid", gap: 10 }}>
            <div style={{ ...peS.linha, marginBottom: 0 }}><span style={peS.rot}>Reforma: memorial de execução</span>
              <button style={{ ...peS.btn, padding: "4px 9px", fontSize: 12 }} onClick={() => { setCampo("memorial", peMemorialDaObra(obra)); setCampo("dados", peDadosRefeitos(pub.dados, obra, clienteDaObra)); }}>Refazer pelo projeto</button></div>
            {!pub.memorial && <div style={{ ...peS.mut, color: "#92400e" }}>Esta publicação ainda não tem o memorial: use "Refazer pelo projeto".</div>}
            {pub.memorial && <>
              <div><div style={{ fontSize: 13, fontWeight: 700, margin: "2px 0 4px" }}>Demolição</div><PeTabelaMemorial linhas={pub.memorial.demolicao} vazio="Nada a demolir." /></div>
              <div><div style={{ fontSize: 13, fontWeight: 700, margin: "2px 0 4px" }}>Construção nova</div><PeTabelaMemorial linhas={pub.memorial.construcao} vazio="Nada a construir." /></div>
              <div style={peS.nota}>{pub.memorial.doDesenho === false ? "Sem desenho no Projetar: as linhas vêm da Construção existente do Orçamento." : "Pelas fases do desenho do Projetar (paredes, esquadrias, pisos, lajes e telhados)."}</div>
            </>}
          </div>
        )}
        <div data-pe-3d-escritorio>
          <div style={{ ...peS.linha, marginBottom: 4 }}><span style={peS.rot}>3D do projeto</span>
            {modelo3d && <span style={{ display: "flex", gap: 6 }}>
              <button style={{ ...peS.btn, padding: "4px 9px", fontSize: 12 }} onClick={() => setVer3d(!ver3d)}>{ver3d ? "Esconder" : "Ver"}</button>
              <button style={{ ...peS.btn, padding: "4px 9px", fontSize: 12, color: "#b91c1c" }} onClick={async () => {
                const ok = await dialogo.confirmar({ titulo: "Tirar o 3D do portal?", mensagem: "Os prestadores deixam de ver o 3D desta obra. Para voltar, mande de novo pelo Projetar.", confirmar: "Tirar o 3D", destrutivo: true });
                if (!ok) return;
                try { await api.portalEmpreiteiros.apagarModelo3d(obra.id); setModelo3d(null); setVer3d(false); } catch (e) { setErro(e.message || "Não foi possível tirar o 3D."); }
              }}>Tirar</button></span>}</div>
          {modelo3d === undefined ? <div style={peS.nota}>Carregando…</div> : modelo3d ? (
            <>
              <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
                <input type="checkbox" checked={pub.mostrar3d !== false} onChange={(e) => setCampo("mostrar3d", e.target.checked)} data-pe-mostrar3d />
                Mostrar o 3D no portal <span style={peS.nota}>· mandado do Projetar em {peData(modelo3d.enviadoEm)}{modelo3d.enviadoPor ? ` por ${modelo3d.enviadoPor}` : ""}</span></label>
              {ver3d && <div style={{ marginTop: 8 }}><Pe3D obter={() => Promise.resolve(modelo3d.modelo)} altura={isMobile ? 260 : 360} /></div>}
            </>
          ) : <div style={peS.nota}>Abra o desenho desta obra no Projetar e use "Mandar o 3D para o portal de cotação", no quadro da obra.</div>}
        </div>
        <div data-pe-arquivos>
          <div style={{ ...peS.linha, marginBottom: 4 }}><span style={peS.rot}>Projeto: pranchas e vistas do 3D</span>
            <label style={{ ...peS.btn, padding: "4px 9px", fontSize: 12, cursor: subindo ? "wait" : "pointer" }}>{subindo ? "Enviando…" : "+ Anexar"}
              <input type="file" multiple accept="application/pdf,image/png,image/jpeg,image/webp" style={{ display: "none" }} disabled={subindo}
                onChange={(e) => { subirArquivos(e.target.files); e.target.value = ""; }} data-pe-subir /></label></div>
          {!(pub.arquivos || []).length && <div style={peS.nota}>PDF das pranchas e imagens do 3D. O prestador abre pelo portal. Para gerar as pranchas pelo desenho, abra a obra no Projetar e use "Gerar as pranchas (PDF) para o portal".</div>}
          {(pub.arquivos || []).map((a, i) => (
            <div key={a.id || i} style={{ display: "grid", gridTemplateColumns: "auto minmax(0,1fr) auto auto", gap: 6, alignItems: "center", marginBottom: 6 }} data-pe-arquivo={a.geradaPeloVicke ? "vicke" : "anexo"}>
              <span style={{ fontSize: 11, fontWeight: 700, color: "#6b7280", width: 34 }}>{a.tipo === "pdf" ? "PDF" : a.tipo === "ifc" ? "IFC" : "IMG"}</span>
              <span style={{ display: "grid", gap: 2, minWidth: 0 }}>
                <input style={{ ...peS.input, padding: "6px 9px", fontSize: 13 }} value={a.nome || ""} placeholder="Digite o nome do arquivo"
                  onChange={(e) => setPub((p) => ({ ...p, arquivos: p.arquivos.map((x, k) => (k === i ? { ...x, nome: e.target.value } : x)) }))} />
                {a.geradaPeloVicke && <span style={peS.nota}>Gerado pelo Projetar em {peData(a.geradaEm)}</span>}
              </span>
              <button style={{ ...peS.btn, padding: "4px 9px", fontSize: 12 }} onClick={() => verAnexo(a)}>Abrir</button>
              <button aria-label="Tirar arquivo" style={{ ...peS.btn, padding: "4px 9px" }} onClick={() => setPub((p) => ({ ...p, arquivos: p.arquivos.filter((_, k) => k !== i) }))}>×</button>
            </div>
          ))}
        </div>
        <label style={{ display: "grid", gap: 4 }}><span style={peS.rot}>Observações para os prestadores</span><textarea rows={2} style={peS.input} value={pub.observacao || ""} onChange={(e) => setCampo("observacao", e.target.value)} placeholder="Digite o que ele precisa saber" /></label>
        <div>
          <div style={{ ...peS.linha, marginBottom: 4 }}><span style={peS.rot}>Etapas para orçar</span>
            <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {temOrcamento && <button style={{ ...peS.btn, padding: "4px 9px", fontSize: 12 }} onClick={() => setCampo("etapas", peEtapasAtualizadas(pub, obra.orcamento))}>Atualizar pelo Orçamento</button>}
              <button style={{ ...peS.btn, padding: "4px 9px", fontSize: 12 }} onClick={() => { const nova = peEtapaAvulsa(""); setCampo("etapas", [...pub.etapas, nova]); setAberta(nova.id); }} data-pe-avulsa>+ Serviço avulso</button>
            </span></div>
          {grupos.map((g) => (
            <div key={g}>
              <div style={{ ...peS.nota, fontWeight: 700, marginTop: 6 }}>{g}</div>
              {pub.etapas.filter((e) => e.grupo === g).map((e) => (
                <div key={e.id} style={{ borderBottom: "1px solid #f1f2f4", padding: "5px 0" }}>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
                    <input type="checkbox" checked={e.incluir !== false} data-pe-etapa={e.id}
                      onChange={(ev) => setEtapa(e.id, (x) => ({ ...x, incluir: ev.target.checked }))} />
                    {e.avulsa
                      ? <input style={{ ...peS.input, padding: "5px 8px", fontSize: 13, flex: 1, minWidth: 0 }} value={e.nome} placeholder="Digite o nome do serviço" data-pe-avulsa-nome={e.id}
                          onChange={(ev) => setEtapa(e.id, (x) => ({ ...x, nome: ev.target.value }))} />
                      : <span style={{ flex: 1, minWidth: 0, color: e.incluir === false ? "#9ca3af" : "#111827" }}>{e.nome}</span>}
                    <button style={{ background: "none", border: "none", color: PE_AZUL, cursor: "pointer", fontSize: 12, fontFamily: "inherit" }} onClick={() => setAberta(aberta === e.id ? "" : e.id)}>{e.itens.length} {e.itens.length === 1 ? "item" : "itens"}</button>
                    {e.avulsa ? <button aria-label="Tirar serviço" style={{ ...peS.btn, padding: "2px 8px" }} onClick={() => setCampo("etapas", pub.etapas.filter((x) => x.id !== e.id))}>×</button>
                      : <span style={{ ...peS.nota, whiteSpace: "nowrap" }}>{peMoeda(e.materialVicke)}</span>}
                  </div>
                  {aberta === e.id && !e.avulsa && <PeItensDaEtapa itens={e.itens} />}
                  {aberta === e.id && e.avulsa && (
                    <div style={{ display: "grid", gap: 4, marginTop: 6, marginLeft: 22 }}>
                      {e.itens.map((it, k) => (
                        <div key={k} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 70px 64px auto", gap: 4 }}>
                          <input style={{ ...peS.input, padding: "5px 8px", fontSize: 12.5 }} value={it.nome} placeholder="Digite o item" data-pe-avulsa-item={e.id}
                            onChange={(ev) => setEtapa(e.id, (x) => ({ ...x, itens: x.itens.map((y, j) => (j === k ? { ...y, nome: ev.target.value } : y)) }))} />
                          <input style={{ ...peS.input, padding: "5px 8px", fontSize: 12.5 }} value={it.qtd == null ? "" : String(it.qtd).replace(".", ",")} placeholder="Qtd." inputMode="decimal"
                            onChange={(ev) => setEtapa(e.id, (x) => ({ ...x, itens: x.itens.map((y, j) => (j === k ? { ...y, qtd: peNumeroDigitado(ev.target.value) } : y)) }))} />
                          <input style={{ ...peS.input, padding: "5px 8px", fontSize: 12.5 }} value={it.unidade || ""} placeholder="Un."
                            onChange={(ev) => setEtapa(e.id, (x) => ({ ...x, itens: x.itens.map((y, j) => (j === k ? { ...y, unidade: ev.target.value } : y)) }))} />
                          <button aria-label="Tirar item" style={{ ...peS.btn, padding: "2px 8px" }} onClick={() => setEtapa(e.id, (x) => ({ ...x, itens: x.itens.filter((_, j) => j !== k) }))}>×</button>
                        </div>
                      ))}
                      <div><button style={{ ...peS.btn, padding: "3px 9px", fontSize: 12 }} onClick={() => setEtapa(e.id, (x) => ({ ...x, itens: [...x.itens, { nome: "", unidade: "un", qtd: 1 }] }))}>+ Item</button></div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ))}
          <div style={{ ...peS.nota, marginTop: 6 }}>O valor ao lado é o material pelo VICKE — fica só com o escritório, não vai para o portal.</div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button style={peS.btnAzul} disabled={!temOrcamento && !pub.etapas.length} onClick={publicar} data-pe-publicar>{publicada ? (mudou ? "Publicar as mudanças" : "Publicar de novo") : "Publicar no portal"}</button>
          <button style={peS.btn} onClick={() => setPrevia(true)}>Ver como o prestador vê</button>
          {publicada && <button style={{ ...peS.btn, color: "#b91c1c" }} onClick={tirarDoPortal}>Tirar do portal</button>}
        </div>
        {publicada && mudou && <div style={{ ...peS.nota, color: "#92400e" }}>Há mudanças ainda não publicadas: a prévia já mostra como vai ficar.</div>}
      </div>
      {previa && <PePrevia obra={obra} pub={pub} portais={portais} fornecedores={fornecedores} modelo3d={modelo3d || null} isMobile={isMobile} aoFechar={() => setPrevia(false)} />}
    </div>
  );
}

// ── Página do prestador (/empreiteiro/{token}) ──────────────────
// ?previa=1: o escritório olhando como o prestador vê — não grava nada e
// não conta como acesso dele.
const PE_PREVIA_AVISO = "Prévia do escritório: é assim que o prestador vê. Nada aqui é gravado.";
function EmpreiteiroPublico({ token: tokenProp }) {
  const token = tokenProp || (typeof window !== "undefined" ? decodeURIComponent((window.location.pathname.split("/empreiteiro/")[1] || "").split("/")[0]) : "");
  const previa = typeof window !== "undefined" && /[?&]previa=1/.test(window.location.search || "");
  const [lista, setLista] = useState(null);
  const [erro, setErro] = useState("");
  const [obraId, setObraId] = useState("");
  const [servicos, setServicos] = useState([]);
  const [servAberto, setServAberto] = useState("");
  const largoL = peUseLargo();
  const carregar = () => pePublico("GET", encodeURIComponent(token) + (previa ? "?previa=1" : "")).then((d) => { setLista(d); setErro(""); }).catch((e) => setErro(e.message || "Não foi possível abrir o link."));
  useEffect(() => { carregar(); pePublico("GET", encodeURIComponent(token) + "/servicos").then((x) => setServicos(Array.isArray(x) ? x : [])).catch(() => setServicos([])); }, [token]);
  const pagina = { minHeight: "100vh", background: "#f6f7f9", fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif", color: "#1f2937" };
  const caixa = { maxWidth: 640, margin: "0 auto", padding: "0 0 40px" };
  if (erro && !lista) return <div style={pagina}><div style={{ ...caixa, padding: 24 }}><div style={peS.card}>{erro}</div></div></div>;
  if (!lista) return <div style={pagina}><div style={{ ...caixa, padding: 24, ...peS.nota }}>Carregando…</div></div>;
  const topo = (
    <div style={{ background: "#fff", borderBottom: "1px solid #e5e7eb", padding: "12px 16px", display: "flex", gap: 10, alignItems: "center" }}>
      {lista.logo && <img src={lista.logo} alt="" style={{ height: 32, maxWidth: 90, objectFit: "contain" }} />}
      <div style={{ minWidth: 0 }}>
        <div style={{ fontWeight: 700, fontSize: 15 }}>Portal de cotação</div>
        <div style={{ fontSize: 12, color: "#4b5563" }}>{lista.escritorio}{lista.empreiteiro ? ` · ${lista.empreiteiro}` : ""}</div>
      </div>
    </div>
  );
  const faixa = previa ? <div data-pe-faixa-previa style={{ background: "#111827", color: "#fff", fontSize: 12.5, padding: "8px 16px" }}>{PE_PREVIA_AVISO}</div> : null;
  if (obraId) return <div style={pagina}><div style={{ ...caixa, maxWidth: largoL ? 1400 : 640 }}>{faixa}{topo}<EmpreiteiroObraPublica token={token} obraId={obraId} previa={previa} aoVoltar={() => { setObraId(""); carregar(); }} /></div></div>;
  return (
    <div style={pagina} data-pe-publico>
      <div style={caixa}>
        {faixa}
        {topo}
        <div style={{ padding: "14px 16px", display: "grid", gap: 12 }}>
          {lista.cadastroAAprovar && <div data-pe-a-aprovar style={{ ...peS.card, background: "#fffbeb", borderColor: "#fde68a", ...peS.mut }}>Seu cadastro chegou ao escritório e está sendo conferido. Guarde este link: as obras para orçar aparecem aqui.</div>}
          {servicos.length > 0 && (
            <div style={{ display: "grid", gap: 8 }} data-pe-servicos>
              <div style={peS.rot}>Meus serviços</div>
              {servicos.map((sv) => {
                const aberto = servAberto === sv.obraId;
                const prox = sv.parcelas.find((x) => !x.pago);
                const atrasadas = sv.parcelas.filter((x) => peSituacaoParcela(x) === "atrasada").length;
                return (
                  <div key={sv.obraId} style={{ ...peS.card, display: "grid", gap: 6 }} data-pe-servico={sv.obraId}>
                    <div style={peS.linha}><b style={{ fontSize: 14 }}>{sv.titulo}</b><span style={{ fontSize: 11, fontWeight: 700, borderRadius: 999, padding: "2px 9px", color: "#fff", background: "#047857" }}>Contratado</span></div>
                    {sv.contratos.map((c) => (
                      <div key={c.id} style={peS.mut}>{c.numero ? `Contrato ${c.numero} · ` : ""}{c.objeto || "Serviço contratado"}{c.endereco ? <><br />Endereço da obra: {c.endereco}</> : null}</div>
                    ))}
                    <PeTabelaDados linhas={[
                      ["Total das parcelas", peMoeda(sv.totais.contratado)],
                      ["Já recebido", peMoeda(sv.totais.pago)],
                      ...(prox ? [["Próximo pagamento", `${peMoeda(prox.valor)}${prox.vencimento ? " em " + peData(prox.vencimento) : ""}`]] : []),
                    ]} />
                    {atrasadas > 0 && <div style={{ ...peS.nota, color: "#b91c1c", fontWeight: 600 }}>{atrasadas} pagamento(s) com o vencimento passado: fale com o escritório.</div>}
                    <button onClick={() => setServAberto(aberto ? "" : sv.obraId)} style={{ background: "none", border: "none", padding: 0, textAlign: "left", color: PE_AZUL, fontSize: 12.5, cursor: "pointer", fontFamily: "inherit" }} data-pe-ver-parcelas={sv.obraId}>
                      {aberto ? "Esconder" : "Ver"} os pagamentos ({sv.parcelas.length})</button>
                    {aberto && (
                      <div style={{ display: "grid", gap: 4 }}>
                        {sv.parcelas.map((x) => {
                          const st = peSituacaoParcela(x);
                          return (
                            <div key={x.id} style={{ borderTop: "1px dashed #eceef1", paddingTop: 4, fontSize: 12.5, display: "grid", gap: 2 }}>
                              <div style={peS.linha}><span>{x.descricao || (x.parcela ? `Parcela ${x.parcela}${x.totalParcelas ? "/" + x.totalParcelas : ""}` : "Pagamento")}</span><b>{peMoeda(x.pago ? x.valorPago : x.valor)}</b></div>
                              <div style={peS.linha}>
                                <span style={{ ...peS.nota, color: st === "paga" ? "#047857" : st === "atrasada" ? "#b91c1c" : "#6b7280", fontWeight: st === "a_vencer" ? 400 : 600 }}>
                                  {st === "paga" ? `Pago${x.pagoEm ? " em " + peData(x.pagoEm) : ""}` : `${st === "atrasada" ? "Venceu" : "Vence"}${x.vencimento ? " em " + peData(x.vencimento) : ""}`}</span>
                                {x.comprovante && <a href={x.comprovante} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: PE_AZUL }}>Comprovante</a>}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
              <div style={peS.rot}>Obras para orçar</div>
            </div>
          )}
          <div style={peS.mut}>Estas são as obras que o escritório liberou para você orçar. Abra uma obra para ver os dados, os quantitativos de cada etapa e mandar o seu orçamento.</div>
          {!lista.obras.length && <div style={{ ...peS.card, ...peS.mut }}>Nenhuma obra liberada no momento.</div>}
          {lista.obras.map((o) => (
            <button key={o.id} data-pe-abrir={o.id} onClick={() => setObraId(o.id)} style={{ ...peS.card, textAlign: "left", cursor: "pointer", fontFamily: "inherit", display: "grid", gap: 4 }}>
              <div style={peS.linha}><b style={{ fontSize: 14, color: "#111827" }}>{o.titulo}</b><PeSelo s={o.situacao} /></div>
              <div style={peS.mut}>{[o.resumo, o.cidade].filter(Boolean).join(" · ")}</div>
              <div style={peS.nota}>{o.etapas} etapa{o.etapas !== 1 ? "s" : ""} para orçar{o.prazoResposta ? ` · responder até ${peData(o.prazoResposta)}` : ""}{o.enviadoEm ? ` · enviado em ${peData(o.enviadoEm)}` : ""}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// dadosPrevia: a prévia montada no escritório (nada vem do servidor)
function EmpreiteiroObraPublica({ token, obraId, aoVoltar, previa, dadosPrevia, modelo3dPrevia }) {
  const largo = peUseLargo(), cheia = largo ? { gridColumn: "1 / -1" } : {};
  const [d, setD] = useState(null);
  const [erro, setErro] = useState("");
  const [f, setF] = useState(null);
  const [aberta, setAberta] = useState("");
  const [salvando, setSalvando] = useState("");
  const [aviso, setAviso] = useState("");
  const [lendo, setLendo] = useState(false);
  const [soltas, setSoltas] = useState([]);
  const caminho = `${encodeURIComponent(token || "")}/obras/${encodeURIComponent(obraId || "")}`;
  useEffect(() => {
    (dadosPrevia ? Promise.resolve(dadosPrevia) : pePublico("GET", caminho)).then((r) => {
      setD(r);
      const o = r.orcamento || {};
      const c = o.contato || {}, cad = r.contatoCadastro || {};
      const txt = (v) => (v == null || v === "" ? "" : typeof v === "number" ? v.toLocaleString("pt-BR", { maximumFractionDigits: 2 }) : String(v));
      const etapas = {};
      for (const [k, v] of Object.entries(o.etapas || {})) etapas[k] = { naoFaco: !!v.naoFaco, mo: txt(v.mo), mm: txt(v.mm) };
      setF({ etapas, prazoDias: txt(o.prazoDias), validadeDias: txt(o.validadeDias) || "30", condicaoPagamento: o.condicaoPagamento || "",
        observacao: o.observacao || "", contato: { documento: c.documento || cad.documento || "", telefone: c.telefone || cad.telefone || "", pix: c.pix || cad.pix || "" } });
    }).catch((e) => setErro(e.message || "Não foi possível abrir a obra."));
  }, [caminho]);
  if (erro) return <div style={{ padding: 16 }}><button onClick={aoVoltar} style={{ ...peS.btn, marginBottom: 10 }}>← Minhas obras</button><div style={peS.card}>{erro}</div></div>;
  if (!d || !f) return <div style={{ padding: 16, ...peS.nota }}>Carregando…</div>;
  const ob = d.obra;
  const etapa = (id) => f.etapas[id] || { naoFaco: false, mo: "", mm: "" };
  const setEtapa = (id, k, v) => setF((x) => ({ ...x, etapas: { ...x.etapas, [id]: { ...etapa(id), [k]: v } } }));
  const tot = peTotais({ etapas: f.etapas }, ob.etapas);
  const grupos = PE_GRUPOS.filter((g) => ob.etapas.some((e) => e.grupo === g)).concat(ob.etapas.some((e) => !PE_GRUPOS.includes(e.grupo)) ? [""] : []);
  const enviado = d.orcamento && d.orcamento.status === "enviado";
  const fechado = !!d.decisao;
  async function anexar(arquivo) {
    if (!arquivo) return;
    setLendo(true); setAviso(""); setSoltas([]);
    try {
      const fd = new FormData();
      fd.append("arquivo", arquivo);
      if (d.leituraIA) fd.append("ler", "1");
      const res = await fetch(`${_API_URL}/api/empreiteiro-publico/${caminho}/anexo`, { method: "POST", body: fd });
      let json = null;
      try { json = await res.json(); } catch (e) { throw new Error("Sem conexão com o servidor"); }
      if (!json.ok) throw new Error(json.error || "Não foi possível anexar.");
      const r = json.data;
      setD((x) => ({ ...x, orcamento: { ...(x.orcamento || { status: "rascunho" }), anexo: r.anexo } }));
      const l = r.leitura;
      if (l) {
        const fmt = (v) => (v > 0 ? v.toLocaleString("pt-BR", { maximumFractionDigits: 2 }) : "");
        setF((x) => {
          const etapas = { ...x.etapas };
          for (const [id, v] of Object.entries(l.etapas || {})) etapas[id] = { naoFaco: false, mo: fmt(v.mo) || (etapas[id] || {}).mo || "", mm: fmt(v.mm) || (etapas[id] || {}).mm || "" };
          return { ...x, etapas, prazoDias: l.prazoDias ? String(l.prazoDias) : x.prazoDias, validadeDias: l.validadeDias ? String(l.validadeDias) : x.validadeDias,
            condicaoPagamento: l.condicao || x.condicaoPagamento, observacao: x.observacao || l.observacao || "" };
        });
        setSoltas(l.soltas || []);
        const n = Object.keys(l.etapas || {}).length;
        setAviso(n ? `O VICKE leu o seu orçamento e preencheu ${n} etapa(s). Confira os valores e envie.` : "Anexado. Não consegui ligar os valores às etapas — preencha à mão.");
      } else setAviso(r.avisoIA || "Orçamento anexado. Preencha os valores das etapas e envie.");
    } catch (e) { setAviso(e.message || "Não foi possível anexar."); }
    setLendo(false);
  }
  async function gravar(enviar) {
    setSalvando(enviar ? "enviar" : "salvar"); setAviso("");
    const etapas = {};
    for (const [k, v] of Object.entries(f.etapas)) etapas[k] = { naoFaco: !!v.naoFaco, mo: peNumeroDigitado(v.mo), mm: peNumeroDigitado(v.mm) };
    try {
      const r = await pePublico("PUT", caminho, { ...f, etapas, enviar });
      setD((x) => ({ ...x, orcamento: r }));
      setAviso(enviar ? "Orçamento enviado. O escritório já recebeu. Você pode corrigir e reenviar até eles decidirem." : "Rascunho salvo. Você pode continuar depois pelo mesmo link.");
    } catch (e) { setAviso(e.message || "Não foi possível gravar."); }
    setSalvando("");
  }
  const campo = (rot, k, ph, extra) => (
    <label style={{ display: "grid", gap: 4 }}><span style={peS.rot}>{rot}</span>
      <input style={peS.input} value={f[k]} placeholder={ph} onChange={(e) => setF((x) => ({ ...x, [k]: e.target.value }))} {...(extra || {})} /></label>
  );
  const contato = (rot, k, ph) => (
    <label style={{ display: "grid", gap: 4 }}><span style={peS.rot}>{rot}</span>
      <input style={peS.input} value={f.contato[k]} placeholder={ph} onChange={(e) => setF((x) => ({ ...x, contato: { ...x.contato, [k]: e.target.value } }))} /></label>
  );
  return (
    <div data-pe-obra-publica>
      <div style={{ background: "#fff", borderBottom: "1px solid #e5e7eb", padding: "10px 16px" }}>
        <button onClick={aoVoltar} style={{ background: "none", border: "none", padding: 0, color: PE_AZUL, fontSize: 13, cursor: "pointer", fontFamily: "inherit" }}>{dadosPrevia ? "← Fechar a prévia" : "← Minhas obras"}</button>
        <div style={{ fontWeight: 700, fontSize: 15, marginTop: 4 }}>{ob.titulo || "Obra"}</div>
        <div style={{ fontSize: 12, color: "#4b5563" }}>{[ob.cidade, ob.prazoResposta ? `responder até ${peData(ob.prazoResposta)}` : ""].filter(Boolean).join(" · ")}</div>
        {d.orcamento && <div style={{ marginTop: 6 }}><PeSelo s={fechado ? (d.decisao.escolhido ? "escolhido" : "encerrado") : enviado ? "enviado" : "rascunho"} /></div>}
      </div>
      <div style={{ padding: largo ? "18px 24px" : "14px 16px", display: "grid", gap: 12, gridTemplateColumns: largo ? "minmax(0,1fr) minmax(0,1fr)" : "minmax(0,1fr)", alignItems: "start" }}>
        {fechado && (
          <div data-pe-decisao style={{ ...peS.card, ...cheia, background: d.decisao.escolhido ? "#ecfdf5" : "#f6f7f9", borderColor: d.decisao.escolhido ? "#a7f3d0" : undefined }}>
            {d.decisao.escolhido ? (
              <>
                <b style={{ color: "#047857" }}>Você foi escolhido para esta obra.</b>
                <div style={{ ...peS.mut, marginTop: 4 }}>Etapas: {d.decisao.etapas.map((x) => `${(ob.etapas.find((e) => e.id === x.etapaId) || {}).nome || x.etapaId} (${x.modalidade === "mm" ? "com material" : "mão de obra"})`).join(", ")}. O escritório vai entrar em contato para o contrato.</div>
              </>
            ) : <div style={peS.mut}>O escritório já fechou esta obra com outro orçamento. Obrigado por orçar — novas obras aparecem neste mesmo link.</div>}
          </div>
        )}
        {d.tem3d && (
          <div style={peS.card}>
            <h2 style={peS.h2}>Projeto em 3D</h2>
            <Pe3D obter={() => (modelo3dPrevia ? Promise.resolve(modelo3dPrevia) : pePublico("GET", caminho + "/modelo3d"))} />
          </div>
        )}
        {(ob.arquivos || []).length > 0 && (
          <div style={{ ...peS.card, ...cheia }} data-pe-projeto>
            <h2 style={peS.h2}>Projeto</h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: 8 }}>
              {ob.arquivos.filter((a) => a.tipo === "imagem").map((a) => (
                <a key={a.id} href={a.url} target="_blank" rel="noreferrer" style={{ display: "grid", gap: 4, textDecoration: "none", color: "#111827", fontSize: 12 }}>
                  <img src={a.url} alt={a.nome} style={{ width: "100%", aspectRatio: "4 / 3", objectFit: "cover", borderRadius: 8, border: "1px solid #e5e7eb", background: "#f3f4f6" }} />
                  {a.nome}</a>
              ))}
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
              {ob.arquivos.filter((a) => a.tipo !== "imagem").map((a) => (a.partes && a.partes.length > 1 ? (
                <button key={a.id} style={{ ...peS.btn, fontSize: 12.5, padding: "6px 10px" }} data-pe-baixar-partes={a.id}
                  onClick={async () => {
                    // na prévia do escritório as partes vêm sem link pronto
                    const urls = a.partes.map((p) => (typeof p === "string" ? p : p.url));
                    const linkDe = previa && typeof linkDoPapel === "function" ? (u) => linkDoPapel(u) : null;
                    setAviso("Juntando as partes do arquivo…");
                    try { await poBaixarPartes(urls, a.nomeZip || "projeto.zip", linkDe); setAviso(""); }
                    catch (e) { setAviso("Não consegui baixar o arquivo. Abra a obra de novo e tente outra vez."); }
                  }}>
                  📐 {a.nome} <span style={{ color: "#9ca3af", fontWeight: 400 }}>IFC (zip)</span></button>
              ) : (
                <a key={a.id} href={a.url + (a.tipo === "ifc" ? (a.url.indexOf("?") >= 0 ? "&" : "?") + "baixar=1" : "")} target="_blank" rel="noreferrer" style={{ ...peS.btn, fontSize: 12.5, padding: "6px 10px" }}>📐 {a.nome} <span style={{ color: "#9ca3af", fontWeight: 400 }}>{a.tipo === "ifc" ? "IFC (zip)" : "PDF"}</span></a>
              )))}
            </div>
            <div style={{ ...peS.nota, marginTop: 6 }}>Os links valem por 15 minutos; se vencer, volte a abrir a obra.</div>
          </div>
        )}
        <div style={{ ...peS.card, ...(d.tem3d ? {} : cheia), ...(largo && d.tem3d ? { gridColumn: 2, gridRow: fechado ? 2 : 1 } : {}) }}>
          <h2 style={peS.h2}>Dados da obra</h2>
          <PeFicha linhas={ob.dados} />
          {(ob.inicioPrevisto || ob.pagamentoProposto || ob.prazoResposta) && <>
            <div style={{ ...peS.rot, marginTop: 12, marginBottom: 2 }}>Prazos e pagamento</div>
            <PeTabelaDados linhas={[
              ...(ob.prazoResposta ? [["Responder até", peData(ob.prazoResposta)]] : []),
              ...(ob.inicioPrevisto ? [["Início previsto", ob.inicioPrevisto]] : []),
              ...(ob.pagamentoProposto ? [["Pagamento proposto", ob.pagamentoProposto]] : []),
            ]} />
          </>}
          {ob.observacao && <div style={{ ...peS.mut, marginTop: 10, whiteSpace: "pre-wrap" }}>{ob.observacao}</div>}
        </div>
        {ob.memorial && <>
          <div style={{ ...peS.card, ...cheia }} data-pe-memorial="demolicao">
            <h2 style={peS.h2}>Demolição</h2>
            <PeTabelaMemorial linhas={ob.memorial.demolicao} vazio="Nada a demolir." largo={largo} />
          </div>
          <div style={{ ...peS.card, ...cheia }} data-pe-memorial="construcao">
            <h2 style={peS.h2}>Construção nova</h2>
            <PeTabelaMemorial linhas={ob.memorial.construcao} vazio="Nada a construir." largo={largo} />
          </div>
        </>}

        <div style={{ ...peS.card, ...cheia, display: "grid", gap: 8 }}>
          <h2 style={{ ...peS.h2, margin: 0 }}>Seu orçamento, por etapa</h2>
          <div style={peS.mut}>Em cada etapa, dê o valor total <b>só da mão de obra</b> e o de <b>mão de obra + material</b>. Se fizer só uma modalidade, deixe a outra em branco. Se não faz a etapa, marque <b>Não faço</b>.</div>
          {grupos.map((g) => (
            <div key={g || "outras"} style={{ display: "grid", gap: 8, gridTemplateColumns: largo ? "minmax(0,1fr) minmax(0,1fr)" : "minmax(0,1fr)", alignItems: "start" }}>
              {g && <div style={{ ...peS.rot, marginTop: 4, gridColumn: "1 / -1" }}>{g}</div>}
              {ob.etapas.filter((e) => (g ? e.grupo === g : !PE_GRUPOS.includes(e.grupo))).map((e) => {
                const r = etapa(e.id);
                return (
                  <div key={e.id} data-pe-etapa-publica={e.id} style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 12, padding: "10px 12px", background: r.naoFaco ? "#f6f7f9" : "#fff", display: "grid", gap: 8 }}>
                    <div style={peS.linha}>
                      <b style={{ fontSize: 13.5 }}>{e.nome}</b>
                      <label style={{ fontSize: 12, color: "#6b7280", display: "inline-flex", gap: 5, alignItems: "center", cursor: "pointer" }}>
                        <input type="checkbox" checked={r.naoFaco} onChange={(ev) => setEtapa(e.id, "naoFaco", ev.target.checked)} data-pe-naofaco={e.id} /> Não faço</label>
                    </div>
                    <button onClick={() => setAberta(aberta === e.id ? "" : e.id)} style={{ background: "none", border: "none", padding: 0, textAlign: "left", color: PE_AZUL, fontSize: 12, cursor: "pointer", fontFamily: "inherit" }}>
                      {aberta === e.id ? "Esconder" : "Ver"} os quantitativos ({e.itens.length})</button>
                    {aberta === e.id && <PeItensDaEtapa itens={e.itens} />}
                    {!r.naoFaco && (
                      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 8 }}>
                        <label style={{ display: "grid", gap: 4 }}><span style={peS.rot}>Só mão de obra</span>
                          <input style={peS.input} inputMode="decimal" value={r.mo} placeholder="Digite o valor" onChange={(ev) => setEtapa(e.id, "mo", ev.target.value)} data-pe-mo={e.id} /></label>
                        <label style={{ display: "grid", gap: 4 }}><span style={peS.rot}>MO + material</span>
                          <input style={peS.input} inputMode="decimal" value={r.mm} placeholder="Digite o valor" onChange={(ev) => setEtapa(e.id, "mm", ev.target.value)} data-pe-mm={e.id} /></label>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        <div style={{ ...peS.card, display: "grid", gap: 10 }}>
          <h2 style={{ ...peS.h2, margin: 0 }}>Condições</h2>
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 8 }}>
            {campo("Prazo de execução (dias)", "prazoDias", "Digite em dias", { inputMode: "numeric" })}
            {campo("Validade (dias)", "validadeDias", "Digite em dias", { inputMode: "numeric" })}
          </div>
          {campo("Forma de pagamento", "condicaoPagamento", "Digite como prefere receber")}
          <label style={{ display: "grid", gap: 4 }}><span style={peS.rot}>Observações</span>
            <textarea rows={3} style={peS.input} value={f.observacao} placeholder="Digite o que está incluso ou não" onChange={(e) => setF((x) => ({ ...x, observacao: e.target.value }))} /></label>
        </div>
        <div style={{ ...peS.card, display: "grid", gap: 8 }}>
          <h2 style={{ ...peS.h2, margin: 0 }}>Seus dados</h2>
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 8 }}>
            {contato("CPF ou CNPJ", "documento", "Digite o CPF ou CNPJ")}
            {contato("Telefone", "telefone", "Digite o telefone com DDD")}
          </div>
          {contato("Chave PIX", "pix", "Digite a chave PIX")}
        </div>
        {previa && <div data-pe-aviso-previa style={{ ...peS.card, ...cheia, background: "#111827", color: "#fff", fontSize: 12.5 }}>{PE_PREVIA_AVISO}</div>}
        {!fechado && (
          <div style={{ ...peS.card, ...cheia, display: "grid", gap: 6 }} data-pe-anexo>
            <h2 style={{ ...peS.h2, margin: 0 }}>Seu orçamento em papel ou PDF</h2>
            <div style={peS.mut}>{d.leituraIA ? "Anexe o seu orçamento: o VICKE lê e preenche as etapas para você conferir." : "Se tiver o orçamento em papel ou PDF, anexe aqui para o escritório ver junto."}</div>
            {d.orcamento && d.orcamento.anexo && <div style={peS.nota}>Anexado: {d.orcamento.anexo.nome}{d.orcamento.anexo.enviadoEm ? ` · ${peData(d.orcamento.anexo.enviadoEm)}` : ""}</div>}
            <label style={{ ...peS.btn, textAlign: "center", cursor: lendo ? "wait" : "pointer" }}>{lendo ? (d.leituraIA ? "Lendo o orçamento… pode levar 1 a 2 minutos" : "Enviando…") : d.orcamento && d.orcamento.anexo ? "Trocar o anexo" : "Anexar orçamento (PDF ou foto)"}
              <input type="file" accept="application/pdf,image/png,image/jpeg,image/webp" style={{ display: "none" }} disabled={lendo || previa}
                onChange={(e) => { anexar(e.target.files && e.target.files[0]); e.target.value = ""; }} data-pe-anexar /></label>
            {soltas.length > 0 && (
              <div style={peS.nota}>Linhas do seu orçamento que não liguei a nenhuma etapa: {soltas.map((x) => `${x.d} (${peMoeda(x.mo || x.mm)})`).join("; ")}. Some nas etapas certas, se for o caso.</div>
            )}
          </div>
        )}
        {aviso && <div data-pe-aviso style={{ ...peS.card, ...cheia, fontSize: 13 }}>{aviso}</div>}
      </div>
      <div style={{ position: "sticky", bottom: 0, background: "#fff", borderTop: "1px solid #e5e7eb", padding: "10px 16px", display: "grid", gap: 6 }}>
        <div style={peS.linha}><span style={peS.rot}>Só mão de obra</span><b data-pe-total-mo>{peMoeda(tot.mo)}</b></div>
        <div style={peS.linha}><span style={peS.rot}>Mão de obra + material</span><b data-pe-total-mm>{peMoeda(tot.mm)}</b></div>
        <div style={peS.nota}>{tot.comPreco} etapa(s) com preço · {tot.naoFaz} que você não faz · {tot.semResposta} sem resposta</div>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,2fr)", gap: 8 }}>
          <button style={{ ...peS.btn, opacity: previa ? 0.5 : 1 }} disabled={!!salvando || fechado || previa} onClick={() => gravar(false)} data-pe-salvar>{salvando === "salvar" ? "Salvando…" : "Salvar"}</button>
          <button style={{ ...peS.btnAzul, opacity: fechado || previa ? 0.5 : 1 }} disabled={!!salvando || fechado || previa} onClick={() => gravar(true)} data-pe-enviar>{salvando === "enviar" ? "Enviando…" : enviado ? "Reenviar orçamento" : "Enviar orçamento"}</button>
        </div>
      </div>
    </div>
  );
}

// ── Convite: o prestador se cadastra (/convite-prestador/{token}) ──
function PrestadorConvite({ token: tokenProp }) {
  const token = tokenProp || (typeof window !== "undefined" ? decodeURIComponent((window.location.pathname.split("/convite-prestador/")[1] || "").split("/")[0]) : "");
  const [ctx, setCtx] = useState(null);
  const [erro, setErro] = useState("");
  const [f, setF] = useState({ nome: "", categoria: "", cnpjCpf: "", telefone: "", email: "", cidade: "", estado: "", pixTipo: "", pixChave: "", observacoes: "" });
  const [enviando, setEnviando] = useState(false);
  const [feito, setFeito] = useState(null);
  const [aviso, setAviso] = useState("");
  useEffect(() => {
    fetch(`${_API_URL}/api/prestador-convite/${encodeURIComponent(token)}`).then((r) => r.json())
      .then((j) => (j.ok ? setCtx(j.data) : setErro(j.error || "Convite não encontrado."))).catch(() => setErro("Sem conexão com o servidor"));
  }, [token]);
  const pagina = { minHeight: "100vh", background: "#f6f7f9", fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif", color: "#1f2937" };
  const caixa = { maxWidth: 560, margin: "0 auto", padding: "0 0 40px" };
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const fone = (v) => { const d = String(v || "").replace(/\D/g, "").slice(0, 11); return d.length <= 2 ? d : d.length <= 6 ? `(${d.slice(0, 2)}) ${d.slice(2)}` : d.length <= 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`; };
  const doc = (v) => {
    const d = String(v || "").replace(/\D/g, "").slice(0, 14);
    if (d.length <= 11) return d.replace(/^(\d{3})(\d)/, "$1.$2").replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3").replace(/\.(\d{3})(\d)/, ".$1-$2");
    return d.replace(/^(\d{2})(\d)/, "$1.$2").replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3").replace(/\.(\d{3})(\d)/, ".$1/$2").replace(/(\d{4})(\d)/, "$1-$2");
  };
  async function enviar() {
    setEnviando(true); setAviso("");
    try {
      const r = await fetch(`${_API_URL}/api/prestador-convite/${encodeURIComponent(token)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) });
      const j = await r.json().catch(() => null);
      if (!j) throw new Error("Sem conexão com o servidor");
      if (!j.ok) throw new Error(j.error || "Não foi possível enviar.");
      setFeito(j.data);
    } catch (e) { setAviso(e.message || "Não foi possível enviar."); }
    setEnviando(false);
  }
  async function copiar() { try { await navigator.clipboard.writeText(feito.link); setAviso("Link copiado."); } catch (e) { setAviso(feito.link); } }
  if (erro) return <div style={pagina}><div style={{ ...caixa, padding: 24 }}><div style={peS.card}>{erro}</div></div></div>;
  if (!ctx) return <div style={pagina}><div style={{ ...caixa, padding: 24, ...peS.nota }}>Carregando…</div></div>;
  const campo = (rot, k, ph, extra) => (
    <label style={{ display: "grid", gap: 4 }}><span style={peS.rot}>{rot}</span><input style={peS.input} value={f[k]} placeholder={ph} onChange={set(k)} {...(extra || {})} /></label>
  );
  return (
    <div style={pagina} data-pe-convite>
      <div style={caixa}>
        <div style={{ background: "#fff", borderBottom: "1px solid #e5e7eb", padding: "12px 16px", display: "flex", gap: 10, alignItems: "center" }}>
          {ctx.logo && <img src={ctx.logo} alt="" style={{ height: 32, maxWidth: 90, objectFit: "contain" }} />}
          <div><div style={{ fontWeight: 700, fontSize: 15 }}>Portal de cotação</div><div style={{ fontSize: 12, color: "#4b5563" }}>{ctx.escritorio}</div></div>
        </div>
        <div style={{ padding: "14px 16px", display: "grid", gap: 12 }}>
          {feito ? (
            <div style={{ ...peS.card, display: "grid", gap: 8 }} data-pe-convite-feito>
              <b style={{ color: "#047857" }}>Cadastro enviado, {String(feito.nome || "").split(" ")[0]}!</b>
              <div style={peS.mut}>Este é o seu link do portal de cotação. Guarde-o: as obras que o escritório liberar para você orçar aparecem nele.</div>
              <div style={{ fontSize: 13, fontFamily: "ui-monospace, monospace", background: "#f3f4f6", borderRadius: 8, padding: "8px 10px", overflowWrap: "anywhere" }}>{feito.link}</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button style={peS.btn} onClick={copiar}>Copiar o link</button>
                <a style={peS.btnAzul} href={feito.link}>Abrir o portal</a>
              </div>
              {aviso && <div style={peS.nota}>{aviso}</div>}
            </div>
          ) : (
            <>
              <div style={peS.mut}>Cadastre-se para receber as obras de {ctx.escritorio || "o escritório"} para orçar. Leva dois minutos.</div>
              <div style={{ ...peS.card, display: "grid", gap: 10 }}>
                {campo("Nome ou empresa", "nome", "Digite o seu nome ou o da empresa")}
                <label style={{ display: "grid", gap: 4 }}><span style={peS.rot}>Ofício</span>
                  <select style={peS.input} value={f.categoria} onChange={set("categoria")} data-pe-convite-oficio>
                    <option value="">Escolha o que você faz</option>
                    {PE_CATEGORIAS_CONVITE.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select></label>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 8 }}>
                  <label style={{ display: "grid", gap: 4 }}><span style={peS.rot}>CPF ou CNPJ</span><input style={peS.input} inputMode="numeric" value={f.cnpjCpf} placeholder="Digite o CPF ou CNPJ" onChange={(e) => setF((x) => ({ ...x, cnpjCpf: doc(e.target.value) }))} /></label>
                  <label style={{ display: "grid", gap: 4 }}><span style={peS.rot}>Telefone (WhatsApp)</span><input style={peS.input} inputMode="tel" value={f.telefone} placeholder="Digite o telefone com DDD" onChange={(e) => setF((x) => ({ ...x, telefone: fone(e.target.value) }))} /></label>
                </div>
                {campo("E-mail", "email", "Digite o seu e-mail", { inputMode: "email" })}
                <div style={{ display: "grid", gridTemplateColumns: "minmax(0,3fr) minmax(0,1fr)", gap: 8 }}>
                  {campo("Cidade", "cidade", "Digite a cidade")}
                  <label style={{ display: "grid", gap: 4 }}><span style={peS.rot}>UF</span><input style={peS.input} maxLength={2} value={f.estado} placeholder="UF" onChange={(e) => setF((x) => ({ ...x, estado: e.target.value.replace(/[^a-z]/gi, "").toUpperCase() }))} /></label>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,2fr)", gap: 8 }}>
                  <label style={{ display: "grid", gap: 4 }}><span style={peS.rot}>Tipo da chave PIX</span>
                    <select style={peS.input} value={f.pixTipo} onChange={set("pixTipo")}>
                      <option value="">Escolha</option><option value="cpf">CPF</option><option value="cnpj">CNPJ</option><option value="telefone">Telefone</option><option value="email">E-mail</option><option value="aleatoria">Aleatória</option>
                    </select></label>
                  {campo("Chave PIX", "pixChave", "Digite a chave PIX")}
                </div>
                <label style={{ display: "grid", gap: 4 }}><span style={peS.rot}>Sobre o seu trabalho</span>
                  <textarea rows={3} style={peS.input} value={f.observacoes} placeholder="Digite a região que atende, equipe, o que faz" onChange={set("observacoes")} /></label>
              </div>
              {aviso && <div data-pe-convite-aviso style={{ ...peS.card, fontSize: 13, color: "#b91c1c" }}>{aviso}</div>}
              <button style={peS.btnAzul} disabled={enviando} onClick={enviar} data-pe-convite-enviar>{enviando ? "Enviando…" : "Enviar cadastro"}</button>
              <div style={peS.nota}>Seus dados ficam só com {ctx.escritorio || "o escritório"}, para contato e pagamento dos serviços.</div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

if (typeof window !== "undefined") {
  window.EmpreiteiroPublico = EmpreiteiroPublico;
  window.PrestadorConvite = PrestadorConvite;
}
