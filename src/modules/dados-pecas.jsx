// ═══════════════════════════════════════════════════════════════
// DADOS PARA AS PEÇAS
// O bloco da pasta do imóvel que pergunta só o que os documentos não trazem:
// as decisões do escritório (regime, afetação, permuta, carência, padrão,
// CUB, custos, data), o que a leitura não achou e o que leu com dúvida, e o
// memorial de acabamentos (com o padrão do escritório). Grava na ficha.
// ═══════════════════════════════════════════════════════════════

// ── Dados para as peças: parte pura ────────────────────────────
const DP_SIM_NAO = [["sim", "Sim"], ["nao", "Não"]];
const DP_DECISOES = {
  incorporacao: [
    { id: "nome_empreendimento", rotulo: "Nome do condomínio", tipo: "texto" },
    { id: "regime_construcao", rotulo: "Regime de construção", opcoes: [["administracao", "Administração"], ["empreitada", "Empreitada"]],
      ajuda: "Administração (preço de custo): os compradores pagam o custo real da obra, dividido entre as unidades, e o construtor recebe uma taxa de administração; o risco do aumento é dos compradores, e a comissão de representantes fiscaliza as contas e aprova as revisões do orçamento (arts. 58 a 62 da Lei 4.591/64).\n\nEmpreitada: a obra é contratada por um preço, fixo ou reajustável por um índice; se custar mais, o risco é do construtor (arts. 55 a 57)." },
    { id: "tem_patrimonio_afetacao", rotulo: "Patrimônio de afetação", opcoes: DP_SIM_NAO,
      ajuda: "O terreno, a obra e os recursos do empreendimento ficam separados do patrimônio do incorporador: se ele quebrar ou tiver dívidas, aquilo não responde por elas, e os compradores ficam protegidos (arts. 31-A a 31-F da Lei 4.591/64).\n\nDá direito ao regime especial de tributação (RET), com alíquota unificada sobre a receita das vendas. Em troca, o incorporador presta contas à comissão de representantes e mantém a contabilidade do empreendimento separada.\n\nCom \"Sim\", o pacote leva o requerimento de averbação do patrimônio de afetação." },
    { id: "tem_permuta", rotulo: "Unidade dada em pagamento do terreno (permuta)", opcoes: DP_SIM_NAO },
    { id: "prazo_carencia", rotulo: "Prazo de carência", tipo: "carencia",
      ajuda: "Prazo em que o incorporador ainda pode desistir do empreendimento (art. 34 da Lei 4.591/64). Não pode passar da validade do registro da incorporação.\n\nSe desistir dentro do prazo, comunica ao cartório e aos compradores e devolve o que recebeu deles (art. 36).\n\n\"Sem carência\" é o mais comum: a incorporação vale desde o registro, sem possibilidade de desistência. O pacote leva a declaração do prazo de carência nos dois casos." },
    { id: "padrao_acabamento", rotulo: "Padrão de acabamento", opcoes: [["Baixo", "Baixo"], ["Normal", "Normal"], ["Alto", "Alto"]],
      ajuda: "O nível de acabamento da obra pela NBR 12721. Baixo: acabamentos simples (piso cerâmico, pintura látex, esquadrias comuns). Normal: intermediário. Alto: materiais superiores.\n\nAo escolher, o VICKE junta o padrão com a tipologia lida no projeto, escolhe o projeto-padrão (ex.: casa térrea + baixo = R1-B) e busca o CUB do mês. O padrão precisa bater com o memorial descritivo: o cartório compara." },
    { id: "projeto_padrao_nbr", rotulo: "Projeto-padrão da NBR 12721", tipo: "projeto_padrao" },
    { id: "cub_valor", rotulo: "CUB do mês (R$/m²)", tipo: "cub" },
    { id: "custo_projeto_arquitetonico", rotulo: "Projeto arquitetônico (R$)", tipo: "moeda", pct: true },
    { id: "custo_projeto_estrutural", rotulo: "Projeto estrutural (R$)", tipo: "moeda", pct: true },
    { id: "emolumentos_cartoriais", rotulo: "Impostos, taxas e emolumentos (R$)", tipo: "moeda", pct: true },
    { id: "cidade_assinatura", rotulo: "Cidade da assinatura", tipo: "texto" },
    { id: "data_assinatura", rotulo: "Data da assinatura", tipo: "data" },
    { id: "ata_hora", rotulo: "Horário da ata da comissão", tipo: "texto", padrao: "14h00" },
  ],
  instituicao: [
    { id: "nome_empreendimento", rotulo: "Nome do condomínio", tipo: "texto" },
    { id: "forma_instrumento", rotulo: "Forma do instrumento", opcoes: [["instrumento_particular", "Instrumento particular"], ["escritura_publica", "Escritura pública"]] },
    { id: "cidade_assinatura", rotulo: "Cidade da assinatura", tipo: "texto" },
    { id: "data_assinatura", rotulo: "Data da assinatura", tipo: "data" },
  ],
};
// o que vem junto com uma decisão (o CUB traz sindicato e mês)
const DP_JUNTO = { cub_valor: ["cub_sindicato", "cub_mes"] };
// memorial de acabamentos: a ordem do memorial descritivo
const DP_MEMORIAL = [["md_fundacoes", "Fundações"], ["md_impermeabilizacao", "Impermeabilização"], ["md_estrutura", "Estrutura e paredes"], ["md_fechamento", "Fechamento"],
  ["md_laje_piso", "Laje de piso"], ["md_escada", "Escada"], ["md_acabamentos_internos", "Revestimento"], ["md_piso", "Pisos"], ["md_forro", "Forro"], ["md_cobertura", "Cobertura"],
  ["md_eletrica", "Instalações elétricas"], ["md_hidraulica", "Instalações hidráulicas"], ["md_incendio", "Prevenção e combate a incêndio"], ["md_esquadrias", "Esquadrias"],
  ["md_pintura", "Pintura"], ["md_areas_externas", "Áreas de uso comum externas"]];
// O memorial de partida, pelo padrão (o escritório edita e guarda o seu)
const DP_MEMORIAL_PADRAO = {
  Baixo: { md_fundacoes: "Brocas com profundidade definida em projeto estrutural, interligadas por viga baldrame",
    md_impermeabilizacao: "Vigas baldrame e primeiras fiadas impermeabilizadas com argamassa de cimento, areia e aditivo impermeabilizante",
    md_estrutura: "Concreto armado, com paredes de vedação em tijolos cerâmicos furados", md_laje_piso: "Laje de concreto armado entre os pavimentos",
    md_escada: "Estrutura em concreto armado, degraus revestidos em cerâmica", md_acabamentos_internos: "Paredes revestidas interna e externamente com argamassa de cal e areia; banheiro e cozinha azulejados até um metro e meio",
    md_piso: "Cerâmico em todas as dependências", md_forro: "Laje de concreto armado", md_cobertura: "Telhas de fibrocimento sobre estrutura de madeira, com calhas e rufos",
    md_eletrica: "De acordo com as exigências da concessionária local e normas técnicas", md_hidraulica: "De acordo com as exigências da concessionária local e normas técnicas",
    md_esquadrias: "Perfil metálico e vidro, dimensões e tipo conforme tabela do projeto", md_pintura: "Látex nas paredes e esmalte nas esquadrias metálicas",
    md_areas_externas: "Área permeável e circulação conforme projeto" },
  Normal: { md_fundacoes: "Estacas ou brocas com profundidade definida em projeto estrutural, interligadas por vigas baldrame",
    md_impermeabilizacao: "Vigas baldrame impermeabilizadas com manta asfáltica ou argamassa polimérica; áreas molhadas impermeabilizadas",
    md_estrutura: "Concreto armado, com paredes de vedação em blocos cerâmicos", md_laje_piso: "Laje de concreto armado entre os pavimentos",
    md_escada: "Estrutura em concreto armado, degraus revestidos em porcelanato ou granito", md_acabamentos_internos: "Paredes rebocadas e massa corrida; áreas molhadas revestidas em cerâmica até o teto",
    md_piso: "Porcelanato nas áreas sociais e cerâmica nas áreas de serviço", md_forro: "Laje de concreto armado com acabamento em gesso", md_cobertura: "Telhas cerâmicas ou de concreto sobre estrutura de madeira, com calhas e rufos",
    md_eletrica: "De acordo com as exigências da concessionária local e normas técnicas", md_hidraulica: "De acordo com as exigências da concessionária local e normas técnicas",
    md_esquadrias: "Alumínio e vidro, dimensões e tipo conforme tabela do projeto", md_pintura: "Látex acrílico nas paredes e esmalte nas esquadrias metálicas",
    md_areas_externas: "Piso drenante e área permeável conforme projeto" },
  Alto: { md_fundacoes: "Estacas com profundidade definida em projeto estrutural, interligadas por vigas baldrame",
    md_impermeabilizacao: "Vigas baldrame, lajes expostas e áreas molhadas impermeabilizadas com manta asfáltica",
    md_estrutura: "Concreto armado, com paredes de vedação em blocos cerâmicos", md_laje_piso: "Laje de concreto armado entre os pavimentos",
    md_escada: "Estrutura em concreto armado, degraus revestidos em pedra natural", md_acabamentos_internos: "Paredes rebocadas, massa corrida e textura; áreas molhadas revestidas em porcelanato até o teto",
    md_piso: "Porcelanato de grande formato em todas as dependências", md_forro: "Forro de gesso rebaixado com iluminação embutida", md_cobertura: "Telhas cerâmicas ou termoacústicas sobre estrutura metálica ou de madeira, com calhas e rufos",
    md_eletrica: "De acordo com as exigências da concessionária local e normas técnicas", md_hidraulica: "De acordo com as exigências da concessionária local e normas técnicas, com aquecimento",
    md_esquadrias: "Alumínio com pintura eletrostática e vidros temperados, conforme tabela do projeto", md_pintura: "Látex acrílico premium nas paredes e esmalte nas esquadrias",
    md_areas_externas: "Piso drenante, paisagismo e área permeável conforme projeto" },
};
// o que a qualificação nas peças usa, por tipo de pessoa
const DP_TITULAR = {
  pessoa_fisica: ["pessoa_nacionalidade", "pessoa_estado_civil", "pessoa_profissao", "pessoa_rg", "pessoa_endereco"],
  pessoa_juridica: ["pessoa_natureza_juridica", "pessoa_endereco", "representante_nome", "representante_cpf", "representante_nacionalidade", "representante_cargo", "representante_residencia"],
};
const dpNorm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\d+/g, (d) => String(parseInt(d, 10))).replace(/\s+/g, " ").trim();
const dpTem = (v) => v !== undefined && v !== null && String(v).trim() !== "";
const dpValor = (C, id) => (C && C[id] && dpTem(C[id].valor) ? C[id].valor : null);
// o memorial que vale para a pasta: o que tem a obra (escada, laje entre pavimentos, forro)
function dpMemorialIds(C) {
  const pav = Number(String(dpValor(C, "numero_pavimentos") || "").replace(",", ".")) || 1;
  return DP_MEMORIAL.filter(([id]) => {
    if (id === "md_escada") return dpValor(C, "tem_escada") === "sim";
    if (id === "md_laje_piso") return pav > 1;
    if (id === "md_forro") return dpValor(C, "tem_forro") !== "nao";
    if (id === "md_fechamento" || id === "md_incendio") return dpTem(dpValor(C, id));
    return true;
  });
}
// "R1-B" → ["R-1", "Baixo"] (como o coletor de CUB guarda)
function dpCategoriaDoCub(pp) {
  const m = /^(R1|PP-4|R8|R16|RP1Q|PIS|CAL-8|CSL-8|CSL-16|GI)(?:-([BNA]))?$/.exec(String(pp || "").trim());
  if (!m) return null;
  const cat = { R1: "R-1", "PP-4": "PP-4", R8: "R-8", R16: "R-16" }[m[1]] || m[1];
  return [cat, { B: "Baixo", N: "Normal", A: "Alto" }[m[2] || "B"]];
}
// o projeto-padrão que mais se parece: casas (ou poucos pavimentos) → R1; prédios → PP-4, R8, R16
function dpSugerirProjetoPadrao(C, unidades, padrao) {
  const dest = String(dpValor(C, "destinacao_empreendimento") || "residencial");
  if (dest !== "residencial") return "";
  const pav = Number(String(dpValor(C, "numero_pavimentos") || "").replace(",", ".")) || 1;
  const nomes = (unidades || []).map((u) => String((u.campos && u.campos.unidade_designacao && u.campos.unidade_designacao.valor) || u.chave || "")).join(" ");
  const ap = /apart|apto/i.test(nomes);
  const base = !ap && pav <= 2 ? "R1" : pav <= 4 ? "PP-4" : pav <= 8 ? "R8" : "R16";
  const suf = { Baixo: "B", Normal: "N", Alto: "A" }[padrao] || "N";
  const vals = ((typeof DC_CAMPOS !== "undefined" ? DC_CAMPOS : []).find((c) => c.id === "projeto_padrao_nbr") || {}).valores || [];
  const quer = `${base}-${suf}`;
  return vals.includes(quer) ? quer : vals.find((v) => v.startsWith(base + "-")) || "";
}
// o custo da obra (1º subtotal do quadro: custo básico + adicionais), com o CUB digitado se houver
function dpCustoDaObra(montado, modeloId, cubDigitado) {
  if (typeof nbrCalcular !== "function" || typeof nbrDadosDoMontado !== "function") return 0;
  try {
    const m = dpTem(cubDigitado) ? { ...montado, conj: { ...((montado && montado.conj) || {}), cub_valor: { valor: cubDigitado, fonte: "voce" } } } : montado;
    const q = nbrCalcular(nbrDadosDoMontado(m, modeloId, typeof fcLer === "function" ? fcLer : undefined));
    return (q && q.q3 && q.q3.cub > 0 && q.q3.subtotal1) || 0;
  } catch (e) { return 0; }
}
const dpPctDe = (id) => (typeof NBR_PCT_PADRAO !== "undefined" ? NBR_PCT_PADRAO[id] : 0) || 0;
// trocar o padrão mantém a tipologia já escolhida (R8-N → R8-B); sem equivalente, vale a sugestão
function dpProjetoPadraoComPadrao(ppAtual, padrao, sugerido) {
  const suf = { Baixo: "B", Normal: "N", Alto: "A" }[padrao];
  const vals = ((typeof DC_CAMPOS !== "undefined" ? DC_CAMPOS : []).find((c) => c.id === "projeto_padrao_nbr") || {}).valores || [];
  const m = /^(.+)-([BNA])$/.exec(String(ppAtual || ""));
  if (m && suf && vals.includes(`${m[1]}-${suf}`)) return `${m[1]}-${suf}`;
  return sugerido || ppAtual || "";
}
// "2026-08-01" | "08/2026" | "01/08/2026" → "01/08/2026"
function dpMesParaData(m) {
  const s = String(m || "").trim();
  let r = /^(\d{4})-(\d{2})/.exec(s); if (r) return `01/${r[2]}/${r[1]}`;
  r = /^(\d{1,2})\/(\d{4})$/.exec(s); if (r) return `01/${r[1].padStart(2, "0")}/${r[2]}`;
  return s;
}
const dpUf = (cidadeUf) => { const m = /\b([A-Z]{2})\s*$/.exec(String(cidadeUf || "").trim()); return m ? m[1] : ""; };
// os dados lidos com dúvida (confiança baixa), um por campo
function dpDuvidas(leitura) {
  const L = leitura || {}, lista = [];
  const arr = (cs) => (Array.isArray(cs) ? cs : Object.entries(cs || {}).map(([id, v]) => ({ id, ...v })));
  arr(L.campos).forEach((x) => { if (x && x.confianca === "baixa" && dpTem(x.valor)) lista.push({ id: x.id, valor: String(x.valor), obs: x.observacao || "" }); });
  (L.unidades || []).forEach((u) => arr(u.campos).forEach((x) => { if (x && x.confianca === "baixa" && dpTem(x.valor)) lista.push({ id: x.id, unidade: u.designacao, valor: String(x.valor), obs: x.observacao || "" }); }));
  return lista;
}
// O que o bloco pergunta: decisões, o que falta (fora as decisões e o memorial),
// o memorial e as dúvidas — e quantas já estão respondidas
function dpPerguntas({ montado, conf, modeloId, leitura }) {
  const C = (montado && montado.conj) || {};
  const confirmado = (id) => !!(C[id] && C[id].fonte === "voce");
  const custoObra = modeloId === "incorporacao" ? dpCustoDaObra(montado, modeloId) : 0;
  const algumaNaPermuta = ((montado && montado.unidades) || []).some((u) => u.campos && u.campos.unidade_sub_rogada && String(u.campos.unidade_sub_rogada.valor) === "sim");
  const decisoes = (DP_DECISOES[modeloId] || []).map((d) => ({ ...d, ok: d.tipo === "carencia" || d.tipo === "data" || dpTem(d.padrao) || (d.pct && custoObra > 0)
    || (d.id === "nome_empreendimento" ? confirmado(d.id) : d.id === "tem_permuta" ? dpTem(dpValor(C, d.id)) && (dpValor(C, d.id) !== "sim" || algumaNaPermuta) : dpTem(dpValor(C, d.id))) }));
  const deDecisao = new Set((DP_DECISOES[modeloId] || []).flatMap((d) => [d.id, ...(DP_JUNTO[d.id] || [])]));
  const memIds = modeloId === "incorporacao" || modeloId === "instituicao" ? dpMemorialIds(C) : [];
  const deMemorial = new Set(DP_MEMORIAL.map(([id]) => id));
  const duvidas = dpDuvidas(leitura);
  const naDuvida = new Set(duvidas.map((x) => `${dpNorm(x.unidade)}|${x.id}`));
  // o que foi lido com dúvida aparece só uma vez (na lista de dúvidas)
  const calculado = new Set((typeof DC_CAMPOS !== "undefined" ? DC_CAMPOS : []).filter((c) => c.origem === "calculado").map((c) => c.id));
  const rotuloDe = (id) => (((typeof DC_CAMPOS !== "undefined" ? DC_CAMPOS : []).find((c) => c.id === id)) || {}).rotulo || id;
  const titular = (DP_TITULAR[dpValor(C, "pessoa_tipo")] || []).filter((id) => !dpTem(dpValor(C, id))).map((id) => ({ id, rotulo: rotuloDe(id) }));
  const casado = dpValor(C, "pessoa_tipo") === "pessoa_fisica" && /casad|uniao/.test(String(dpValor(C, "pessoa_estado_civil") || ""));
  if (casado) ["pessoa_regime_bens", "conjuge_nome", "conjuge_cpf"].forEach((id) => { if (!dpTem(dpValor(C, id))) titular.push({ id, rotulo: rotuloDe(id) }); });
  const faltam = [...((conf && conf.faltam) || []), ...titular].filter((f, i, a) => a.findIndex((g) => g.id === f.id && g.unidade === f.unidade) === i)
    .filter((f) => !deDecisao.has(f.id) && !deMemorial.has(f.id) && !calculado.has(f.id) && !naDuvida.has(`${dpNorm(f.unidade)}|${f.id}`));
  const memorial = memIds.map(([id, rotulo]) => ({ id, rotulo, ok: dpTem(dpValor(C, id)) }));
  // o contador é das perguntas do escritório; o que falta dos documentos vem à parte
  const total = decisoes.length + (memorial.length ? 1 : 0);
  const prontos = decisoes.filter((d) => d.ok).length + (memorial.length && memorial.every((m) => m.ok) ? 1 : 0);
  return { decisoes, faltam, memorial, duvidas, total, prontos, completo: prontos === total && !faltam.length,
    custoObra, decisoesOk: decisoes.filter((d) => d.ok).length, memorialOk: memorial.filter((m) => m.ok).length };
}
// a chave de cada campo no formulário (unidade:campo para os da unidade)
const dpChave = (id, unidade) => (unidade ? `${unidade}::${id}` : id);
// O que vai para gravarFicha: o digitado no tipo do campo (unidades pela chave da ficha)
function dpParaGravar(vals, montado) {
  const formato = {}; (typeof DC_CAMPOS !== "undefined" ? DC_CAMPOS : []).forEach((c) => { formato[c.id] = c.formato; });
  const lerT = (t, f) => (typeof fcValorDigitado === "function" ? fcValorDigitado(t, f) : String(t || "").trim());
  const chaveDaUnidade = {};
  const ch = (n) => (typeof fcChave === "function" ? fcChave(n) : String(n || "").toLowerCase().trim());
  ((montado && montado.unidades) || []).forEach((u) => { const d = u.campos && u.campos.unidade_designacao && u.campos.unidade_designacao.valor; chaveDaUnidade[u.chave] = u.chave; chaveDaUnidade[ch(u.chave)] = u.chave; if (d) { chaveDaUnidade[d] = u.chave; chaveDaUnidade[ch(d)] = u.chave; } });
  const campos = {}, unidades = {};
  Object.entries(vals || {}).forEach(([k, t]) => {
    if (k.startsWith("__")) return;   // controles da tela, não são campos
    const i = k.indexOf("::");
    if (i < 0) { campos[k] = lerT(t, formato[k]); return; }
    const nome = k.slice(0, i), un = chaveDaUnidade[nome] || chaveDaUnidade[ch(nome)] || ch(nome), id = k.slice(i + 2);
    (unidades[un] = unidades[un] || {})[id] = lerT(t, formato[id]);
  });
  return { campos, unidades };
}
// ── Dados para as peças: fim da parte pura ─────────────────────

function DadosParaPecas({ orc, item, doc, modeloId, cliente, escritorio, pode, isMobile, agir, aoPronto }) {
  const montado = (() => {
    try { return fcMontar({ ficha: ((doc.fichas || {})[item.id]) || {}, sugestoes: fcSugestoes({ doc, alvo: item.id, modeloId, cliente: cliente || {}, escritorio: escritorio || {} }), modeloId }); }
    catch (e) { return { conj: {}, unidades: [] }; }
  })();
  const conf = (() => { try { return fcConferir(montado, modeloId); } catch (e) { return { faltam: [] }; } })();
  const leitura = (doc.leituras || {})[item.id] || null;
  const P = dpPerguntas({ montado, conf, modeloId, leitura });
  const C = montado.conj || {};
  const [aberto, setAberto] = useState(null);
  const [vals, setVals] = useState({});
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState("");
  const [erro, setErro] = useState("");
  const [buscandoCub, setBuscandoCub] = useState(false);
  const pedidoCub = useRef(0);   // só vale a resposta do último pedido de CUB
  const [ajudaAberta, setAjudaAberta] = useState("");   // a explicação (?) aberta
  const [memPadrao, setMemPadrao] = useState((escritorio && escritorio.memorialPadrao) || null);
  const fmt = {}; (typeof DC_CAMPOS !== "undefined" ? DC_CAMPOS : []).forEach((c) => { fmt[c.id] = c.formato; });
  const rot = {}; (typeof DC_CAMPOS !== "undefined" ? DC_CAMPOS : []).forEach((c) => { rot[c.id] = c.rotulo; });
  const mostrar = (id, unidade) => {
    if (unidade) { const cu = typeof fcChave === "function" ? fcChave(unidade) : unidade;
      const u = (montado.unidades || []).find((x) => x.chave === unidade || x.chave === cu || (x.campos.unidade_designacao && (x.campos.unidade_designacao.valor === unidade || (typeof fcChave === "function" && fcChave(x.campos.unidade_designacao.valor) === cu)))); const v = u && u.campos[id] && u.campos[id].valor; return dpTem(v) ? (typeof fcFormatar === "function" ? fcFormatar(v, fmt[id]) : String(v)) : ""; }
    const v = dpValor(C, id); return dpTem(v) ? (typeof fcFormatar === "function" ? fcFormatar(v, fmt[id]) : String(v)) : "";
  };
  const hoje = () => { const d = new Date(); return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`; };
  const valorDe = (k, id, unidade, padrao) => (Object.prototype.hasOwnProperty.call(vals, k) ? vals[k] : (mostrar(id, unidade) || padrao || ""));
  const muda = (k, v) => { setVals((x) => ({ ...x, [k]: v })); setAviso(""); };
  const fechado = aberto != null ? !aberto : P.completo;
  const padraoAtual = valorDe("padrao_acabamento", "padrao_acabamento");
  const ppSugerido = dpSugerirProjetoPadrao(C, montado.unidades, padraoAtual);

  // escolher o padrão ou o projeto-padrão já busca o CUB (o botão fica para buscar de novo)
  const buscarCub = async (ppEscolhido) => {
    const pp = ppEscolhido || valorDe("projeto_padrao_nbr", "projeto_padrao_nbr", null, ppSugerido);
    const n = ++pedidoCub.current;
    const cat = dpCategoriaDoCub(pp), uf = dpUf(valorDe("cidade_assinatura", "cidade_assinatura")) || dpUf(dpValor(C, "cidade_uf"));
    if (!cat || !uf) { setErro("Escolha o projeto-padrão e confira a cidade (com a UF) para buscar o CUB."); return; }
    setBuscandoCub(true); setErro("");
    try {
      const r = await api.cub.atual(uf, cat[0], cat[1]);
      if (n !== pedidoCub.current) return;
      const d = (r && r.data) || r || {};
      if (!d.valor_m2) throw new Error("O CUB desse projeto-padrão ainda não foi coletado.");
      setVals((x) => ({ ...x, projeto_padrao_nbr: pp, cub_valor: Number(d.valor_m2).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
        cub_sindicato: `Sinduscon-${uf}`, cub_mes: dpMesParaData(d.mes_referencia) }));
    } catch (e) { if (n === pedidoCub.current) setErro((e && e.message) || "Não consegui buscar o CUB."); }
    finally { if (n === pedidoCub.current) setBuscandoCub(false); }
  };
  const usarMemorialPadrao = () => {
    const base = memPadrao || DP_MEMORIAL_PADRAO[padraoAtual] || DP_MEMORIAL_PADRAO.Baixo;
    setVals((x) => { const n = { ...x }; P.memorial.forEach((m) => { if (!dpTem(valorDe(m.id, m.id)) && base[m.id]) n[m.id] = base[m.id]; }); return n; });
  };
  const guardarPadrao = async () => {
    const m = {}; P.memorial.forEach((x) => { const v = valorDe(x.id, x.id); if (dpTem(v)) m[x.id] = v; });
    try { const r = await api.escritorio.memorialPadrao(m); setMemPadrao((r && (r.data || r).memorialPadrao) || m); setAviso("Memorial guardado como padrão do escritório."); }
    catch (e) { setErro((e && e.message) || "Não consegui guardar o padrão."); }
  };
  const gravar = async () => {
    // tudo o que o formulário mostra vai junto (os padrões e as sugestões também)
    const tudo = {};
    P.decisoes.forEach((d) => {
      if (d.tipo === "carencia") { if (Object.prototype.hasOwnProperty.call(vals, d.id)) tudo[d.id] = vals[d.id]; return; }
      if (d.id === "nome_empreendimento" && !d.ok && !Object.prototype.hasOwnProperty.call(vals, d.id)) return;
      const calc = d.pct ? calcDe(d.id) : null;
      const pad = d.id === "data_assinatura" ? hoje() : d.id === "projeto_padrao_nbr" ? ppSugerido : d.pct ? (calc != null ? reais(calc) : "") : d.padrao;
      tudo[d.id] = valorDe(d.id, d.id, null, pad);
      (DP_JUNTO[d.id] || []).forEach((j) => { if (Object.prototype.hasOwnProperty.call(vals, j)) tudo[j] = vals[j]; });
    });
    Object.entries(vals).forEach(([k, v]) => { if (!(k in tudo)) tudo[k] = v; });
    P.duvidas.forEach((x) => { const k = dpChave(x.id, x.unidade); if (!(k in tudo)) tudo[k] = x.valor; });
    const { campos, unidades } = dpParaGravar(tudo, montado);
    setSalvando(true); setErro(""); setAviso("");
    try {
      await agir({ acao: "gravarFicha", alvo: item.id, campos, unidades });
      setVals({}); setAviso("Dados gravados.");
    } catch (e) { setErro((e && e.message) || "Não consegui gravar. Tente de novo."); }
    finally { setSalvando(false); }
  };

  const cinza = "#6b7280";
  const inp = { height: 34, border: "1px solid rgba(38,36,33,0.18)", borderRadius: 8, padding: "0 10px", fontSize: 13, fontFamily: "inherit", width: "100%", boxSizing: "border-box", background: "#fff", color: "#111827" };
  const btn = { background: "#fff", color: "#111827", border: "1px solid rgba(38,36,33,0.18)", borderRadius: 8, height: 32, padding: "0 12px", fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" };
  const btnP = { ...btn, background: "#111827", color: "#fff", border: "none" };
  const linha = { display: "grid", gridTemplateColumns: isMobile ? "1fr" : "220px 1fr", gap: isMobile ? 4 : 10, alignItems: "center", padding: "5px 0" };
  // o "?" ao lado do título: no computador abre ao passar o mouse; no celular, ao tocar
  const ajudaDe = (id, texto) => texto ? (
    <span style={{ position: "relative", display: "inline-block", marginLeft: 6, verticalAlign: "middle" }}
      onMouseEnter={isMobile ? undefined : () => setAjudaAberta(id)} onMouseLeave={isMobile ? undefined : () => setAjudaAberta((x) => (x === id ? "" : x))}>
      <button type="button" data-vk-dp-ajuda={id} aria-label="O que é" aria-expanded={ajudaAberta === id} onClick={() => setAjudaAberta((x) => (x === id ? "" : id))}
        style={{ width: 16, height: 16, borderRadius: 999, border: "1px solid #0474f4", background: "#fff", color: "#0474f4", fontSize: 10.5, fontWeight: 700, lineHeight: "14px", padding: 0, cursor: "pointer", fontFamily: "inherit" }}>?</button>
      {ajudaAberta === id && !isMobile && (
        <span data-vk-dp-ajuda-texto={id} role="tooltip" style={{ position: "absolute", left: 0, top: 22, zIndex: 20, width: 340, background: "#fff", border: "1px solid #e5e7eb", borderRadius: 8,
          boxShadow: "0 6px 20px rgba(17,24,39,0.12)", padding: "10px 12px", fontSize: 12, lineHeight: 1.5, color: "#374151", whiteSpace: "pre-line", fontWeight: 400 }}>{texto}</span>
      )}
    </span>
  ) : null;
  const ajudaNoCelular = (id, texto) => texto && isMobile && ajudaAberta === id
    ? <div data-vk-dp-ajuda-texto={id} style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 8, padding: "8px 10px", fontSize: 12, lineHeight: 1.5, color: "#374151", whiteSpace: "pre-line" }}>{texto}</div> : null;
  const rotulo = (txt, ok, ajuda) => <span style={{ fontSize: 12.5, color: "#111827" }}><span style={{ color: ok ? "#047857" : "#9ca3af", fontWeight: 700, marginRight: 6 }}>{ok ? "✓" : "○"}</span>{txt}{ajuda || null}</span>;
  const opcoes = (k, lista, atual, aoEscolher) => (
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
      {lista.map(([v, r]) => {
        const on = String(atual) === v;
        return <button key={v} type="button" data-vk-dp-opcao={`${k}=${v}`} disabled={!pode} onClick={() => (aoEscolher ? aoEscolher(v) : muda(k, v))}
          style={{ ...btn, height: 30, fontWeight: on ? 700 : 500, background: on ? "#0474f4" : "#fff", borderColor: on ? "#0474f4" : "rgba(38,36,33,0.18)", color: on ? "#fff" : "#111827" }}>{r}</button>;
      })}
    </div>
  );
  // projetos e impostos: % do custo da obra, recalculado com o CUB que estiver na tela
  const cubNaTela = Object.prototype.hasOwnProperty.call(vals, "cub_valor") ? vals.cub_valor : null;
  const custoVivo = modeloId === "incorporacao" ? dpCustoDaObra(montado, modeloId, cubNaTela) : 0;
  const reais = (v) => Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const calcDe = (id) => (custoVivo > 0 && dpPctDe(id) ? Math.round(custoVivo * dpPctDe(id)) / 100 : null);
  const okNaTela = (d) => (d.id === "tem_permuta" ? permutaOk() : d.ok || dpTem(vals[d.id]) || (!!d.pct && calcDe(d.id) != null));
  const marcadaNaPermuta = (u) => valorDe(dpChave("unidade_sub_rogada", u.chave), "unidade_sub_rogada", u.chave) === "sim";
  const permutaOk = () => { const v = valorDe("tem_permuta", "tem_permuta"); return dpTem(v) && (v !== "sim" || (montado.unidades || []).some(marcadaNaPermuta)); };
  const unidadesDaPermuta = () => {
    const us = montado.unidades || [];
    if (!us.length) return <span style={{ fontSize: 11.5, color: cinza }}>as unidades aparecem depois da leitura do projeto</span>;
    return (
      <div data-vk-dp-permuta-unidades="1" style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", maxWidth: "100%", minWidth: 0, background: "#fff", border: "1px solid #e5e7eb", borderRadius: 8, padding: "5px 8px" }}>
        <span style={{ fontSize: 12, color: cinza }}>{us.some(marcadaNaPermuta) ? "Quais unidades:" : "Escolha as unidades:"}</span>
        {us.map((u) => {
          const nome = (u.campos.unidade_designacao && u.campos.unidade_designacao.valor) || u.chave, k = dpChave("unidade_sub_rogada", u.chave);
          const on = valorDe(k, "unidade_sub_rogada", u.chave) === "sim";
          return <button key={u.chave} type="button" data-vk-dp-permuta-unidade={u.chave} aria-pressed={on} disabled={!pode} onClick={() => muda(k, on ? "nao" : "sim")}
            style={{ ...btn, height: 26, padding: "0 10px", fontSize: 12, fontWeight: on ? 700 : 500, background: on ? "#0474f4" : "#fff", borderColor: on ? "#0474f4" : "rgba(38,36,33,0.18)", color: on ? "#fff" : "#111827" }}>{nome}</button>;
        })}
      </div>
    );
  };
  const campoDecisao = (d) => {
    const k = d.id;
    if (d.id === "tem_permuta") return (
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", minWidth: 0 }}>
        {opcoes(k, d.opcoes, valorDe(k, k))}
        {valorDe(k, k) === "sim" && unidadesDaPermuta()}
      </div>
    );
    if (d.id === "padrao_acabamento") return opcoes(k, d.opcoes, valorDe(k, k), (v) => {
      const pp = dpProjetoPadraoComPadrao(valorDe("projeto_padrao_nbr", "projeto_padrao_nbr", null, ppSugerido), v, dpSugerirProjetoPadrao(C, montado.unidades, v));
      setVals((x) => ({ ...x, padrao_acabamento: v, ...(pp ? { projeto_padrao_nbr: pp } : {}) })); setAviso("");
      if (pp) buscarCub(pp);
    });
    if (d.opcoes) return opcoes(k, d.opcoes, valorDe(k, k));
    if (d.tipo === "carencia") {
      const v = valorDe(k, k), tem = dpTem(v) && v !== "nao";
      return (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          {[["nao", "Sem carência"], ["sim", "Até a data"]].map(([o, r]) => {
            const on = (vals.__carencia || (tem ? "sim" : "nao")) === o;
            return <button key={o} type="button" data-vk-dp-opcao={`carencia=${o}`} disabled={!pode} onClick={() => { setAviso(""); setVals((x) => ({ ...x, __carencia: o, ...(o === "nao" ? { [k]: "" } : {}) })); }}
              style={{ ...btn, height: 30, fontWeight: on ? 700 : 500, background: on ? "#0474f4" : "#fff", borderColor: on ? "#0474f4" : "rgba(38,36,33,0.18)", color: on ? "#fff" : "#111827" }}>{r}</button>;
          })}
          {(vals.__carencia || (tem ? "sim" : "nao")) === "sim" && <input data-vk-dp-campo={k} style={{ ...inp, width: 140 }} placeholder="dd/mm/aaaa" value={v === "nao" ? "" : v} disabled={!pode} onChange={(e) => muda(k, e.target.value)} />}
        </div>
      );
    }
    if (d.tipo === "projeto_padrao") {
      const vals2 = ((typeof DC_CAMPOS !== "undefined" ? DC_CAMPOS : []).find((c) => c.id === "projeto_padrao_nbr") || {}).valores || [];
      return (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <select data-vk-dp-campo={k} style={{ ...inp, width: 140 }} value={valorDe(k, k, null, ppSugerido)} disabled={!pode} onChange={(e) => { muda(k, e.target.value); if (e.target.value) buscarCub(e.target.value); }}>
            <option value="">Escolha</option>
            {vals2.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
          {ppSugerido && !dpTem(dpValor(C, k)) && !vals[k] && <span style={{ fontSize: 11.5, color: cinza }}>sugerido pela tipologia do projeto e pelo padrão</span>}
        </div>
      );
    }
    if (d.tipo === "cub") {
      const s = valorDe("cub_sindicato", "cub_sindicato"), m = valorDe("cub_mes", "cub_mes");
      return (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <input data-vk-dp-campo={k} style={{ ...inp, width: 130 }} placeholder="Digite o valor" value={valorDe(k, k)} disabled={!pode} onChange={(e) => muda(k, e.target.value)} />
          <button type="button" data-vk-dp-cub="1" style={btn} disabled={!pode || buscandoCub} onClick={buscarCub}>{buscandoCub ? "Buscando o CUB…" : "Buscar o CUB do mês"}</button>
          {(s || m) && <span style={{ fontSize: 11.5, color: cinza }}>{[s, m && `ref. ${m}`].filter(Boolean).join(" · ")}</span>}
        </div>
      );
    }
    if (d.id === "nome_empreendimento" && !d.ok) {
      const lido = mostrar(k);
      return (
        <div style={{ display: "grid", gap: 4 }}>
          <input data-vk-dp-campo={k} style={inp} placeholder="Digite o nome do condomínio" value={vals[k] || ""} disabled={!pode} onChange={(e) => muda(k, e.target.value)} />
          {lido && !vals[k] && <span data-vk-dp-nome-lido="1" style={{ fontSize: 11.5, color: cinza }}>lido nos documentos: {lido}{pode && <> · <button type="button" data-vk-dp-usar-nome="1"
            style={{ background: "none", border: "none", padding: 0, color: "#0474f4", fontWeight: 600, fontSize: 11.5, cursor: "pointer", fontFamily: "inherit" }} onClick={() => muda(k, lido)}>usar este</button></>}</span>}
        </div>
      );
    }
    if (d.pct) {
      const calc = calcDe(k), calcTxt = calc != null ? reais(calc) : "", pctTxt = String(dpPctDe(k)).replace(".", ",");
      const atual = valorDe(k, k, null, calcTxt);
      const lido = dpTem(atual) ? (typeof fcLer === "function" ? fcLer(atual) : Number(atual)) : null;
      const difere = calc != null && lido != null && Math.abs(lido - calc) > 0.004;
      return (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <input data-vk-dp-campo={k} style={{ ...inp, maxWidth: 180 }} placeholder="0,00" value={atual} disabled={!pode} onChange={(e) => muda(k, e.target.value)} />
          <span data-vk-dp-pct={k} style={{ fontSize: 11.5, color: cinza }}>
            {calc != null ? `${pctTxt}% do custo da obra (R$ ${reais(custoVivo)})` : `${pctTxt}% do custo da obra — calculado quando houver o CUB`}
            {difere && pode && <> · <button type="button" data-vk-dp-pct-usar={k} onClick={() => muda(k, calcTxt)}
              style={{ background: "none", border: "none", padding: 0, color: "#0474f4", fontWeight: 600, fontSize: 11.5, cursor: "pointer", fontFamily: "inherit" }}>usar R$ {calcTxt}</button></>}
          </span>
        </div>
      );
    }
    if (d.tipo === "data" && !dpTem(dpValor(C, k)) && !Object.prototype.hasOwnProperty.call(vals, k)) {
      return (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <input data-vk-dp-campo={k} style={{ ...inp, maxWidth: 180 }} placeholder="dd/mm/aaaa" value={hoje()} disabled={!pode} onChange={(e) => muda(k, e.target.value)} />
          <span style={{ fontSize: 11.5, color: cinza }}>sugerida: hoje — ajuste para o dia da assinatura</span>
        </div>
      );
    }
    const pad = d.id === "data_assinatura" ? hoje() : d.padrao;
    return <input data-vk-dp-campo={k} style={{ ...inp, maxWidth: d.tipo === "texto" ? "100%" : 180 }} placeholder={d.tipo === "data" ? "dd/mm/aaaa" : d.tipo === "moeda" ? "0,00" : "Digite"}
      value={valorDe(k, k, null, pad)} disabled={!pode} onChange={(e) => muda(k, e.target.value)} />;
  };
  const longo = (id) => /^(md_|descricao|partes_comuns|confrontacoes|historico|unidade_composicao|unidade_confrontacoes)/.test(id);
  const campoLivre = (k, id, unidade) => longo(id)
    ? <textarea data-vk-dp-campo={k} rows={2} style={{ ...inp, height: "auto", padding: "6px 10px", lineHeight: 1.45, resize: "vertical" }} placeholder="Digite" value={valorDe(k, id, unidade)} disabled={!pode} onChange={(e) => muda(k, e.target.value)} />
    : <input data-vk-dp-campo={k} style={inp} placeholder="Digite" value={valorDe(k, id, unidade)} disabled={!pode} onChange={(e) => muda(k, e.target.value)} />;
  const secao = (titulo, sub) => <div style={{ fontSize: 12, fontWeight: 700, color: "#374151", marginTop: 10, textTransform: "uppercase", letterSpacing: 0.3 }}>{titulo}{sub ? <span style={{ fontWeight: 400, textTransform: "none", color: cinza }}> · {sub}</span> : null}</div>;
  const mudou = Object.keys(vals).some((k) => k !== "__carencia");

  return (
    <div data-vk-dp={item.id} style={{ border: "1px solid #d6e4fb", background: "#eef5ff", borderRadius: 10, padding: "8px 12px" }}>
      <button type="button" data-vk-dp-abrir="1" onClick={() => setAberto(fechado)}
        style={{ background: "none", border: "none", padding: 0, width: "100%", display: "flex", justifyContent: "space-between", gap: 8, cursor: "pointer", fontFamily: "inherit", textAlign: "left" }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: "#111827", whiteSpace: "nowrap" }}>Dados para as peças</span>
        <span data-vk-dp-contagem="1" style={{ fontSize: 12, color: P.completo ? "#047857" : "#6b7280", textAlign: "right" }}>{P.completo ? "Completo" : [`Decisões ${P.decisoesOk} de ${P.decisoes.length}`, P.memorial.length ? `Memorial ${P.memorialOk} de ${P.memorial.length}` : "",
          P.faltam.length ? `${P.faltam.length} ${P.faltam.length === 1 ? "dado" : "dados"} a completar` : "", P.duvidas.length ? `${P.duvidas.length} ${P.duvidas.length === 1 ? "dúvida" : "dúvidas"}` : ""].filter(Boolean).join(" · ")} {fechado ? "▸" : "▾"}</span>
      </button>
      {!fechado && (
        <div style={{ marginTop: 4 }}>
          {!leitura && <div style={{ fontSize: 12, color: cinza, margin: "4px 0" }}>Depois da leitura dos documentos aparecem aqui também os dados que eles não trazem.</div>}
          {secao("Decisões do escritório")}
          {P.decisoes.map((d) => (
            <div key={d.id} data-vk-dp-decisao={d.id} style={linha}>
              {rotulo(d.rotulo, okNaTela(d), ajudaDe(d.id, d.ajuda))}
              {ajudaNoCelular(d.id, d.ajuda)}
              {campoDecisao(d)}
            </div>
          ))}
          {P.faltam.length > 0 && secao("Não encontrei nos documentos", "digite ou envie o documento que traz")}
          {P.faltam.map((f) => { const k = dpChave(f.id, f.unidade); return (
            <div key={k} data-vk-dp-falta={k} style={linha}>
              {rotulo(`${f.unidade ? `${f.unidade} — ` : ""}${f.rotulo}`, dpTem(vals[k]))}
              {campoLivre(k, f.id, f.unidade)}
            </div>
          ); })}
          {P.duvidas.length > 0 && secao("Li com dúvida", "confira; ao gravar, vale o que estiver aqui")}
          {P.duvidas.map((x) => { const k = dpChave(x.id, x.unidade); return (
            <div key={k} data-vk-dp-duvida={k} style={linha}>
              <span style={{ fontSize: 12.5, color: "#111827" }}>{`${x.unidade ? `${x.unidade} — ` : ""}${rot[x.id] || x.id}`}{x.obs ? <span style={{ display: "block", fontSize: 11, color: cinza }}>{x.obs.slice(0, 140)}</span> : null}</span>
              {longo(x.id)
                ? <textarea data-vk-dp-campo={k} rows={2} style={{ ...inp, height: "auto", padding: "6px 10px", lineHeight: 1.45, resize: "vertical" }} value={valorDe(k, x.id, x.unidade, x.valor)} disabled={!pode} onChange={(e) => muda(k, e.target.value)} />
                : <input data-vk-dp-campo={k} style={inp} value={valorDe(k, x.id, x.unidade, x.valor)} disabled={!pode} onChange={(e) => muda(k, e.target.value)} />}
            </div>
          ); })}
          {P.memorial.length > 0 && (
            <>
              {secao("Memorial descritivo de acabamentos", P.memorial.every((m) => m.ok) ? "completo" : `faltam ${P.memorial.filter((m) => !m.ok).length}`)}
              {pode && (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "4px 0" }}>
                  <button type="button" data-vk-dp-memorial-padrao="1" style={btn} onClick={usarMemorialPadrao}>{memPadrao ? "Usar o memorial padrão do escritório" : `Usar o memorial padrão (${padraoAtual || "Baixo"})`}</button>
                  <button type="button" data-vk-dp-memorial-guardar="1" style={btn} onClick={guardarPadrao}>Guardar como padrão do escritório</button>
                </div>
              )}
              {P.memorial.map((m) => (
                <div key={m.id} data-vk-dp-memorial={m.id} style={linha}>
                  {rotulo(m.rotulo, m.ok || dpTem(vals[m.id]))}
                  {campoLivre(m.id, m.id)}
                </div>
              ))}
            </>
          )}
          {erro && <div style={{ fontSize: 12, color: "#b91c1c", marginTop: 6 }}>{erro}</div>}
          {aviso && <div style={{ fontSize: 12, color: "#047857", marginTop: 6 }}>{aviso}</div>}
          {pode && (
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap", marginTop: 10 }}>
              <button type="button" data-vk-dp-cancelar="1" style={btn} disabled={salvando || !mudou} onClick={() => { setVals({}); setErro(""); setAviso(""); }}>Cancelar</button>
              <button type="button" data-vk-dp-gravar="1" style={btnP} disabled={salvando} onClick={gravar}>{salvando ? "Gravando…" : "Gravar dados"}</button>
            </div>
          )}
        </div>
      )}
      {P.completo && typeof aoPronto === "function" && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
          <span style={{ fontSize: 12.5, color: "#047857", fontWeight: 600, alignSelf: "center" }}>Pronto para gerar.</span>
          <button type="button" data-vk-dp-quadros="1" style={btn} onClick={() => aoPronto("quadros")}>Quadro de áreas</button>
          <button type="button" data-vk-dp-pecas="1" style={btnP} onClick={() => aoPronto("pecas")}>Gerar peças</button>
        </div>
      )}
    </div>
  );
}
