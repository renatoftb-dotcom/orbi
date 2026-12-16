// ═══════════════════════════════════════════════════════════════
// DADOS PARA AS PEÇAS
// O bloco da pasta do imóvel que pergunta só o que os documentos não trazem:
// as decisões do escritório (regime, afetação, permuta, carência, padrão,
// CUB, custos, data), o que a leitura não achou e o que leu com dúvida, e o
// memorial de acabamentos (com o padrão do escritório). Grava na ficha.
// ═══════════════════════════════════════════════════════════════

// ── Dados para as peças: parte pura ────────────────────────────
const DP_SIM_NAO = [["sim", "Sim"], ["nao", "Não"]];
// tipo de edificação (NBR, CUB e memorial) e usos (convenção): os filtros que mudam as peças
const DP_TIPO_EDIF = [["casas", "Casas"], ["apartamentos", "Apartamentos"], ["salas_lojas", "Salas e lojas"], ["galpoes", "Galpões"]];
const DP_USOS = [["residencial", "Residencial"], ["comercial", "Comercial e serviços"], ["armazenagem", "Armazenagem e logística"], ["industrial", "Industrial"]];
const DP_USOS_DO_TIPO = { casas: "residencial", apartamentos: "residencial", salas_lojas: "comercial", galpoes: "comercial,armazenagem" };
const DP_FILTROS_CONVENCAO = (sim) => [
  { id: "tipo_edificacao", rotulo: "Tipo de edificação", tipo: "tipo_edificacao",
    ajuda: "Define o projeto-padrão da NBR 12721 e o CUB (casas: R1; prédios: R8 ou R16; salas e lojas: CSL; galpões: GI, seja qual for o uso) e as opções do memorial descritivo." },
  { id: "destinacao_usos", rotulo: "Usos permitidos nas unidades", tipo: "usos",
    ajuda: "A destinação vai para a convenção e só pode mudar depois com aprovação unânime dos condôminos: prefira o uso mais amplo.\n\nNos usos não residenciais, a convenção já diz que a atividade de cada unidade deve estar de acordo com a lei de zoneamento e a categoria de uso do projeto aprovado, e que o proprietário, comprador ou locatário tira o seu alvará de funcionamento e as demais licenças (Bombeiros, sanitária, ambiental)." },
  { id: "conv_publico", rotulo: "Atendimento ao público nas unidades", opcoes: sim, padrao: "sim", soNaoResidencial: true,
    ajuda: "Lojas, mercados e serviços recebem clientes: a convenção diz que eles usam as vagas e acessos indicados e que cada unidade responde por eles." },
  { id: "conv_carga", rotulo: "Carga e descarga com caminhões", opcoes: sim, padrao: "sim", soNaoResidencial: true,
    ajuda: "Com Sim, a convenção regula a carga e descarga nas áreas do projeto, a manobra e o tempo de permanência dos caminhões. Com Não, proíbe a permanência de veículos de carga, salvo entregas eventuais." },
  { id: "conv_perigosos", rotulo: "Produtos inflamáveis ou perigosos", opcoes: [["com_licenca", "Só com licença"], ["proibidos", "Proibidos"]], padrao: "com_licenca", soNaoResidencial: true,
    ajuda: "\"Só com licença\" é o mais amplo: permite estoque de produtos perigosos com o AVCB/CLCB e as licenças que os autorizem. \"Proibidos\" limita à quantidade de limpeza e manutenção." },
  { id: "conv_comunicacao", rotulo: "Placas e letreiros nas fachadas", opcoes: [["padrao", "Padrão da assembleia"], ["livre", "Livres (lei municipal)"]], padrao: "padrao", soNaoResidencial: true },
];
const DP_DECISOES = {
  incorporacao: [
    { id: "nome_empreendimento", rotulo: "Nome do condomínio", tipo: "texto" },
    ...DP_FILTROS_CONVENCAO(DP_SIM_NAO),
    { id: "regime_construcao", rotulo: "Regime de construção", opcoes: [["administracao", "Administração"], ["empreitada", "Empreitada"]],
      ajuda: "Administração (preço de custo): os compradores pagam o custo real da obra, dividido entre as unidades, e o construtor recebe uma taxa de administração; o risco do aumento é dos compradores, e a comissão de representantes fiscaliza as contas e aprova as revisões do orçamento (arts. 58 a 62 da Lei 4.591/64).\n\nEmpreitada: a obra é contratada por um preço, fixo ou reajustável por um índice; se custar mais, o risco é do construtor (arts. 55 a 57)." },
    { id: "tem_patrimonio_afetacao", rotulo: "Patrimônio de afetação", opcoes: DP_SIM_NAO,
      ajuda: "O terreno, a obra e os recursos do empreendimento ficam separados do patrimônio do incorporador: se ele quebrar ou tiver dívidas, aquilo não responde por elas, e os compradores ficam protegidos (arts. 31-A a 31-F da Lei 4.591/64).\n\nDá direito ao regime especial de tributação (RET), com alíquota unificada sobre a receita das vendas. Em troca, o incorporador presta contas à comissão de representantes e mantém a contabilidade do empreendimento separada.\n\nCom \"Sim\", o pacote leva o requerimento de averbação do patrimônio de afetação." },
    { id: "tem_permuta", rotulo: "Unidade dada em pagamento do terreno (permuta)", opcoes: DP_SIM_NAO },
    { id: "prazo_carencia", rotulo: "Prazo de carência", tipo: "carencia",
      ajuda: "Prazo em que o incorporador ainda pode desistir do empreendimento (art. 34 da Lei 4.591/64). Não pode passar da validade do registro da incorporação.\n\nSe desistir dentro do prazo, comunica ao cartório e aos compradores e devolve o que recebeu deles (art. 36).\n\n\"Sem carência\" é o mais comum: a incorporação vale desde o registro, sem possibilidade de desistência. O pacote leva a declaração do prazo de carência nos dois casos." },
    { id: "padrao_acabamento", rotulo: "Padrão de acabamento", opcoes: [["Baixo", "Baixo"], ["Normal", "Normal"], ["Alto", "Alto"]], soNaoGalpao: true,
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
    ...DP_FILTROS_CONVENCAO(DP_SIM_NAO),
    { id: "forma_instrumento", rotulo: "Forma do instrumento", opcoes: [["instrumento_particular", "Instrumento particular"], ["escritura_publica", "Escritura pública"]],
      ajuda: "Instrumento particular com as firmas reconhecidas de todos os proprietários, ou escritura pública (Código Civil, art. 1.332; Lei 6.015/73, art. 221)." },
    { id: "abrir_matriculas", rotulo: "Abrir as matrículas das unidades agora", opcoes: [["sim", "Sim"], ["nao", "Não, no primeiro ato de cada unidade"]], padrao: "sim",
      ajuda: "A abertura das matrículas das unidades é facultativa (Lei 6.015/73, art. 237-A, §§ 4º e 5º). Pedida no requerimento, o cartório cobra os emolumentos de cada matrícula agora, e cada unidade já fica pronta para vender, locar, financiar e separar o IPTU.\n\nSem o pedido, a matrícula de cada unidade é aberta no primeiro ato sobre ela (uma venda, por exemplo), e o custo fica para esse momento." },
    // o quadro da NBR com o custo global também vai na instituição: em SP, os emolumentos da especificação são sobre o terreno + custo global da obra
    { id: "padrao_acabamento", rotulo: "Padrão de acabamento", opcoes: [["Baixo", "Baixo"], ["Normal", "Normal"], ["Alto", "Alto"]], soNaoGalpao: true },
    { id: "projeto_padrao_nbr", rotulo: "Projeto-padrão da NBR 12721", tipo: "projeto_padrao" },
    { id: "cub_valor", rotulo: "CUB do mês (R$/m²)", tipo: "cub",
      ajuda: "Na instituição, o CUB entra no quadro da NBR 12721 para dar o custo global da obra. Em São Paulo, os emolumentos do registro da especificação são calculados sobre o valor do terreno mais esse custo global." },
    { id: "custo_projeto_arquitetonico", rotulo: "Projeto arquitetônico (R$)", tipo: "moeda", pct: true },
    { id: "custo_projeto_estrutural", rotulo: "Projeto estrutural (R$)", tipo: "moeda", pct: true },
    { id: "emolumentos_cartoriais", rotulo: "Impostos, taxas e emolumentos (R$)", tipo: "moeda", pct: true },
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
  pessoa_fisica: ["pessoa_cpf_cnpj", "pessoa_feminino", "pessoa_nacionalidade", "pessoa_estado_civil", "pessoa_profissao", "pessoa_rg", "pessoa_endereco"],
  pessoa_juridica: ["pessoa_cpf_cnpj", "pessoa_natureza_juridica", "pessoa_endereco", "representante_nome", "representante_cpf", "representante_nacionalidade", "representante_cargo", "representante_residencia"],
};
const DP_ESTADO_CIVIL = [["solteiro", "Solteiro(a)"], ["casado", "Casado(a)"], ["uniao_estavel", "União estável"], ["divorciado", "Divorciado(a)"], ["separado", "Separado(a)"], ["viuvo", "Viúvo(a)"]];
const DP_REGIME_BENS = [["comunhao_parcial", "Comunhão parcial"], ["comunhao_universal", "Comunhão universal"], ["separacao_convencional", "Separação convencional"],
  ["separacao_obrigatoria", "Separação obrigatória"], ["participacao_aquestos", "Participação final nos aquestos"]];
// endereço em partes: lê o texto (da matrícula, do documento ou digitado) e monta sempre no mesmo formato
function dpEnderecoPartes(texto) {
  const p = { logradouro: "", numero: "", bairro: "", cidade: "", cep: "" };
  let s = String(texto || "").replace(/\s+/g, " ").trim().replace(/[.;]+$/, "");
  if (!s) return p;
  const cep = /CEP\s*:?\s*(\d{2}\.?\d{3}-?\d{3})|\b(\d{2}\.\d{3}-\d{3}|\d{5}-\d{3})\b/i.exec(s);
  if (cep) { p.cep = cep[1] || cep[2]; s = s.replace(cep[0], ""); }
  const segs = s.split(",").map((x) => x.trim().replace(/^(residente e domiciliad[oa]\s+|com sede\s+|na |no |em )/i, "").trim()).filter(Boolean);
  const resto = [];
  segs.forEach((g) => {
    let m;
    if (!p.numero && (m = /^(?:n[º°o.]|número)\s*:?\s*(.+)$/i.exec(g))) { p.numero = m[1].trim(); return; }
    if (!p.numero && p.logradouro && /^\d+[A-Za-z]?$/.test(g)) { p.numero = g; return; }
    if (!p.cidade && (m = /^(.+?)\s*(?:\/|-|\s)\s*([A-Z]{2})$/.exec(g)) && !/^(rua|r\.|avenida|av\.?|alameda|travessa|estrada|rodovia|praça)\b/i.test(g)) { p.cidade = `${m[1].trim()}/${m[2]}`; return; }
    if (!p.logradouro && /^(rua|r\.|avenida|av\.?|alameda|al\.|travessa|tv\.|estrada|rodovia|rod\.|praça|largo|via)\b/i.test(g)) {
      const n = /^(.+?)[,\s]+(?:n[º°o.]\s*)?(\d+[A-Za-z]?)$/.exec(g);
      if (n && !p.numero && (/n[º°o.]/i.test(g) || n[1].trim().split(" ").length >= 3)) { p.logradouro = n[1].trim(); p.numero = n[2]; } else p.logradouro = g;
      return;
    }
    resto.push(g);
  });
  if (!p.logradouro && resto.length) p.logradouro = resto.shift();
  p.bairro = resto.join(", ");
  return p;
}
function dpEnderecoTexto(p) {
  const x = p || {};
  return [x.logradouro, dpTem(x.numero) && `nº ${String(x.numero).trim()}`, x.bairro, x.cidade, dpTem(x.cep) && `CEP ${String(x.cep).trim()}`].filter((v) => v && dpTem(v)).map((v) => String(v).trim()).join(", ");
}
// o estado civil lido em texto ("solteira", "casada") → o código da ficha
function dpCodigoEstadoCivil(v) {
  const t = String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (/solteir/.test(t)) return "solteiro"; if (/uniao|convivente/.test(t)) return "uniao_estavel"; if (/casad/.test(t)) return "casado";
  if (/divorc/.test(t)) return "divorciado"; if (/separad/.test(t)) return "separado"; if (/viuv/.test(t)) return "viuvo";
  return t;
}
const dpNorm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\d+/g, (d) => String(parseInt(d, 10))).replace(/\s+/g, " ").trim();
const dpTem = (v) => v !== undefined && v !== null && String(v).trim() !== "";
const dpValor = (C, id) => (C && C[id] && dpTem(C[id].valor) ? C[id].valor : null);
// o memorial que vale para a pasta: o que tem a obra (escada, laje entre pavimentos, forro)
function dpMemorialIds(C, tipo) {
  const pav = Number(String(dpValor(C, "numero_pavimentos") || "").replace(",", ".")) || 1;
  // galpão: estrutura e fechamento separados e prevenção de incêndio; mezanino e escada só se houver
  if (tipo === "galpoes") return DP_MEMORIAL.filter(([id]) => !["md_laje_piso", "md_escada"].includes(id) || dpTem(dpValor(C, id)));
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
  if (!m[2]) return [cat, { GI: "Único", RP1Q: "Único", PIS: "Baixo", "CAL-8": "Normal", "CSL-8": "Normal", "CSL-16": "Normal" }[m[1]] || "Baixo"];
  return [cat, { B: "Baixo", N: "Normal", A: "Alto" }[m[2]]];
}
// o tipo de edificação pelo que a leitura trouxe (nomes das unidades e destinação)
function dpSugerirTipo(C, unidades) {
  const nomes = dpNorm((unidades || []).map((u) => String((u.campos && u.campos.unidade_designacao && u.campos.unidade_designacao.valor) || u.chave || "")).join(" "));
  if (/galp/.test(nomes)) return "galpoes";
  if (/apart|apto/.test(nomes)) return "apartamentos";
  if (/\b(sala|loja)/.test(nomes)) return "salas_lojas";
  const dest = String(dpValor(C, "destinacao_empreendimento") || "");
  if (/casa|resid/.test(nomes) || dest === "residencial") return Number(String(dpValor(C, "numero_pavimentos") || "1").replace(",", ".")) > 2 ? "apartamentos" : "casas";
  if (dest === "industrial" || dest === "comercial") return "galpoes";
  return "";
}
// os usos permitidos: o escolhido; sem escolha, os do tipo; sem tipo, a destinação lida
function dpUsos(get, C, unidades) {
  const u = get("destinacao_usos");
  if (dpTem(u)) return String(u).split(/[,;\s]+/).filter(Boolean);
  const tipo = get("tipo_edificacao") || dpSugerirTipo(C, unidades);
  if (DP_USOS_DO_TIPO[tipo]) return DP_USOS_DO_TIPO[tipo].split(",");
  const d = get("destinacao_empreendimento");
  return d === "misto" ? ["residencial", "comercial"] : d ? [String(d)] : ["residencial"];
}
const dpSoResidencial = (usos) => (usos || []).every((u) => u === "residencial");
// a destinação lida no alvará ou no projeto aprovado bate com os usos da convenção? (o cartório compara)
function dpConflitoUso(destLida, usos) {
  const d = dpNorm(destLida);
  if (!d) return false;
  if (/resid/.test(d) && !/comerc|industr|misto/.test(d)) return !dpSoResidencial(usos);
  if (/comerc|industr|servi|armaz|galp/.test(d) && !/resid|misto/.test(d)) return dpSoResidencial(usos) || ((usos || []).includes("industrial") && !/industr/.test(d));
  return false;
}
// a destinação da ficha (uma só) a partir dos usos
const dpDestinacaoDosUsos = (usos) => { const n = (usos || []).filter((u) => u !== "residencial"); return !n.length ? "residencial" : n.length < usos.length ? "misto" : n.every((u) => u === "industrial") ? "industrial" : "comercial"; };
// o projeto-padrão que mais se parece: casas (ou poucos pavimentos) → R1; prédios → PP-4, R8, R16; salas e lojas → CSL; galpões → GI
function dpSugerirProjetoPadrao(C, unidades, padrao, tipo) {
  const pavT = Number(String(dpValor(C, "numero_pavimentos") || "").replace(",", ".")) || 1;
  if (tipo === "galpoes") return "GI";
  if (tipo === "salas_lojas") return pavT <= 8 ? "CSL-8" : "CSL-16";
  const dest = String(dpValor(C, "destinacao_empreendimento") || "residencial");
  if (dest !== "residencial" && tipo !== "casas" && tipo !== "apartamentos") return "";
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
// o que muda com o tempo: vindo da matrícula ou da escritura (situação na data da compra), precisa ser confirmado;
// profissão e estado civil quase nunca estão em documento atual: pedem confirmação sempre (até alguém gravar)
const DP_MUDA = ["pessoa_estado_civil", "pessoa_profissao", "pessoa_endereco", "pessoa_regime_bens", "conjuge_nome", "conjuge_cpf"];
const DP_SEMPRE_CONFIRMA = ["pessoa_estado_civil", "pessoa_profissao"];
const DP_DOC_ANTIGO = ["matricula", "escritura", "vintenaria"];
const DP_ORIGEM = { matricula: "da matrícula", escritura: "da escritura", vintenaria: "da certidão vintenária", titular: "dos documentos do titular", projeto: "do projeto", alvara: "do alvará", rrt: "do RRT" };
// de onde veio cada dado da qualificação e se ainda precisa ser confirmado
function dpOrigemQual(C, leitura, id) {
  const c = C && C[id];
  if (!c || !dpTem(c.valor)) return { origem: "", confirmar: false };
  if (c.fonte === "voce") return { origem: "confirmado", confirmar: false };
  if (c.fonte === "cadastro") return { origem: "do cadastro do cliente", confirmar: DP_SEMPRE_CONFIRMA.includes(id) };
  const L = leitura && leitura.campos, x = L ? (Array.isArray(L) ? L.find((y) => y && y.id === id) : L[id]) : null;
  const doc = (x && x.fonte) || "";
  return { origem: DP_ORIGEM[doc] || "lido nos documentos", doc, confirmar: DP_SEMPRE_CONFIRMA.includes(id) || (DP_MUDA.includes(id) && DP_DOC_ANTIGO.includes(doc)) };
}
// textos longos lidos do projeto/matrícula que vão para as peças: conferir antes de gerar
const DP_TEXTOS = ["descricao_condominio", "partes_comuns", "descricao_terreno", "confrontacoes_terreno", "confrontacoes_area_comum", "historico_vintenario_atos"];
const DP_TEXTOS_UNIDADE = ["unidade_composicao", "unidade_confrontacoes"];
const DP_PACOTE = {
  incorporacao: ["requerimento_registro_incorporacao", "memorial_incorporacao", "convencao_condominio", "memorial_descritivo_geral", "memorial_descritivo_unidade",
    "declaracao_carencia", "declaracao_proprietario_unico", "requerimento_patrimonio_afetacao", "historico_vintenario", "ata_comissao_representantes"],
  instituicao: ["requerimento_averbacao_construcao", "requerimento_registro_instituicao", "instrumento_instituicao", "convencao_instituicao", "memorial_descritivo_geral_instituicao",
    "memorial_descritivo_unidade_instituicao"],
};
const DP_NOME_PECA = { memorial_descritivo_unidade: "Memoriais das unidades", memorial_descritivo_unidade_instituicao: "Memoriais das unidades" };
// em quais peças do pacote o campo aparece (direto ou por uma parcial)
function dpPecasQueUsam(id, modeloId) {
  const M = typeof PC_MODELOS !== "undefined" ? PC_MODELOS : null;
  if (!M) return [];
  const re = new RegExp(`\\{\\{[#^]?${id}\\}\\}`);
  const usa = (k, vis) => {
    const m = M[k]; if (!m || vis.has(k)) return false; vis.add(k);
    const t = String(m.texto || "");
    return re.test(t) || [...t.matchAll(/\{\{>\s*([a-z_]+)\s*\}\}/g)].some((x) => usa(`parcial_${x[1]}`, vis));
  };
  return (DP_PACOTE[modeloId] || []).filter((k) => usa(k, new Set())).map((k) => DP_NOME_PECA[k] || (M[k] && M[k].nome) || k);
}
// os textos lidos para conferir: { id, unidade?, rotulo, ok (confirmado), pecas }
function dpTextosLidos(montado, modeloId, naDuvida) {
  const C = (montado && montado.conj) || {}, lista = [];
  const rot = (id) => (((typeof DC_CAMPOS !== "undefined" ? DC_CAMPOS : []).find((c) => c.id === id)) || {}).rotulo || id;
  DP_TEXTOS.forEach((id) => {
    const c = C[id]; if (!c || !dpTem(c.valor) || (naDuvida && naDuvida.has(`|${id}`))) return;
    const pecas = dpPecasQueUsam(id, modeloId); if (typeof PC_MODELOS !== "undefined" && !pecas.length) return;
    lista.push({ id, rotulo: rot(id), ok: c.fonte === "voce", fonte: c.fonte, pecas });
  });
  ((montado && montado.unidades) || []).forEach((u) => DP_TEXTOS_UNIDADE.forEach((id) => {
    const c = u.campos && u.campos[id]; const nome = (u.campos && u.campos.unidade_designacao && u.campos.unidade_designacao.valor) || u.chave;
    if (!c || !dpTem(c.valor) || (naDuvida && naDuvida.has(`${dpNorm(nome)}|${id}`))) return;
    lista.push({ id, unidade: nome, rotulo: rot(id), ok: c.fonte === "voce", fonte: c.fonte, pecas: dpPecasQueUsam(id, modeloId) });
  }));
  return lista;
}
// a qualificação do titular pelo tipo de pessoa (casado/união estável: regime e cônjuge)
function dpQualificacaoIds(C, estadoCivil) {
  const tipo = dpValor(C, "pessoa_tipo");
  const ids = [...(DP_TITULAR[tipo] || [])];
  const ec = estadoCivil != null ? estadoCivil : dpValor(C, "pessoa_estado_civil");
  if (tipo === "pessoa_fisica" && /casad|uniao/.test(String(ec || ""))) ids.push("pessoa_regime_bens", "conjuge_nome", "conjuge_cpf");
  return ids;
}
// O que o bloco pergunta: decisões, o que falta (fora as decisões e o memorial),
// o memorial e as dúvidas — e quantas já estão respondidas
function dpPerguntas({ montado, conf, modeloId, leitura }) {
  const C = (montado && montado.conj) || {};
  const confirmado = (id) => !!(C[id] && C[id].fonte === "voce");
  const custoObra = (modeloId === "incorporacao" || modeloId === "instituicao") ? dpCustoDaObra(montado, modeloId) : 0;
  const algumaNaPermuta = ((montado && montado.unidades) || []).some((u) => u.campos && u.campos.unidade_sub_rogada && String(u.campos.unidade_sub_rogada.valor) === "sim");
  const usosSalvos = dpUsos((id) => dpValor(C, id), C, montado && montado.unidades), tipoSug = dpSugerirTipo(C, montado && montado.unidades);
  const tipoSalvo = dpValor(C, "tipo_edificacao") || tipoSug;
  const decisoes = (DP_DECISOES[modeloId] || []).filter((d) => (!d.soNaoResidencial || !dpSoResidencial(usosSalvos)) && !(d.soNaoGalpao && tipoSalvo === "galpoes")).map((d) => ({ ...d, ok: d.tipo === "carencia" || d.tipo === "data" || dpTem(d.padrao) || (d.pct && custoObra > 0)
    || (d.id === "tipo_edificacao" && dpTem(tipoSug)) || (d.id === "destinacao_usos" && (dpTem(dpValor(C, "tipo_edificacao")) || dpTem(tipoSug)))
    || (d.id === "nome_empreendimento" ? confirmado(d.id) : d.id === "tem_permuta" ? dpTem(dpValor(C, d.id)) && (dpValor(C, d.id) !== "sim" || algumaNaPermuta) : dpTem(dpValor(C, d.id))) }));
  const deDecisao = new Set((DP_DECISOES[modeloId] || []).flatMap((d) => [d.id, ...(DP_JUNTO[d.id] || [])]));
  const tipoMem = dpValor(C, "tipo_edificacao") || dpSugerirTipo(C, montado && montado.unidades);
  const memIds = modeloId === "incorporacao" || modeloId === "instituicao" ? dpMemorialIds(C, tipoMem) : [];
  const deMemorial = new Set(DP_MEMORIAL.map(([id]) => id));
  const duvidas = dpDuvidas(leitura);
  const naDuvida = new Set(duvidas.map((x) => `${dpNorm(x.unidade)}|${x.id}`));
  // o que foi lido com dúvida aparece só uma vez (na lista de dúvidas)
  const calculado = new Set((typeof DC_CAMPOS !== "undefined" ? DC_CAMPOS : []).filter((c) => c.origem === "calculado").map((c) => c.id));
  const rotuloDe = (id) => (((typeof DC_CAMPOS !== "undefined" ? DC_CAMPOS : []).find((c) => c.id === id)) || {}).rotulo || id;
  const qualIds = dpQualificacaoIds(C);
  const qualificacao = qualIds.map((id) => { const o = dpOrigemQual(C, leitura, id);
    return { id, rotulo: rotuloDe(id), ok: dpTem(dpValor(C, id)) && !o.confirmar, confirmar: o.confirmar, origem: o.origem, duvida: naDuvida.has(`|${id}`) }; });
  const deQualificacao = new Set([...Object.values(DP_TITULAR).flat(), "pessoa_regime_bens", "conjuge_nome", "conjuge_cpf"]);
  const faltam = ((conf && conf.faltam) || []).filter((f, i, a) => a.findIndex((g) => g.id === f.id && g.unidade === f.unidade) === i)
    .filter((f) => !deDecisao.has(f.id) && !deMemorial.has(f.id) && !calculado.has(f.id) && !deQualificacao.has(f.id) && !naDuvida.has(`${dpNorm(f.unidade)}|${f.id}`));
  const memorial = memIds.map(([id, rotulo]) => ({ id, rotulo, ok: dpTem(dpValor(C, id)) }));
  // o contador é das perguntas do escritório; o que falta dos documentos vem à parte
  const total = decisoes.length + (memorial.length ? 1 : 0);
  const prontos = decisoes.filter((d) => d.ok).length + (memorial.length && memorial.every((m) => m.ok) ? 1 : 0);
  const qualFaltam = qualificacao.filter((q) => !q.ok).length;
  const textos = dpTextosLidos(montado, modeloId, naDuvida), textosFaltam = textos.filter((x) => !x.ok).length;
  return { decisoes, faltam, memorial, qualificacao, qualFaltam, textos, textosFaltam, duvidas: duvidas.filter((x) => x.unidade || !deQualificacao.has(x.id)), total, prontos,
    completo: prontos === total && !faltam.length && !qualFaltam && !textosFaltam,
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
// ── Memorial por escolhas: cada item tem grupos de opções; o VICKE monta o texto ──
// textos genéricos: medidas, capacidades e tipos ficam "conforme o projeto"
// [valor, rótulo, rara?] — as raras ficam em "mais opções"
const DP_LAJE = [["trelicada", "Treliçada"], ["macica", "Maciça"], ["protendida", "Protendida", true]];
const DP_MEM = [
  { k: "fundacoes", rotulo: "Fundações", ids: ["md_fundacoes"], grupos: [
    { k: "sistema", op: [["baldrame", "Vigas baldrame"], ["radier", "Radier"]] },
    { k: "elementos", rotulo: "Apoiadas em", varios: true, quando: (e) => e.sistema === "baldrame", op: [["brocas", "Brocas"], ["sapatas", "Sapatas"], ["estacas", "Estacas", true]] }] },
  { k: "impermeabilizacao", rotulo: "Impermeabilização", ids: ["md_impermeabilizacao"], grupos: [
    { k: "baldrame", rotulo: "Base das paredes", op: [["argamassa", "Argamassa com aditivo"], ["betuminosa", "Tinta betuminosa"], ["manta", "Manta asfáltica"]] },
    { k: "extras", rotulo: "Também", varios: true, op: [["molhadas", "Áreas molhadas"], ["lajes", "Lajes expostas"]] }] },
  { k: "estrutura", rotulo: "Estrutura", ids: ["md_estrutura", "md_fechamento"], grupos: [
    { k: "sistema", op: [["concreto", "Concreto armado convencional"], ["bloco_ceramico", "Bloco estrutural cerâmico"], ["bloco_concreto", "Bloco estrutural de concreto"], ["paredes_concreto", "Paredes de concreto", true]] },
    { k: "vedacao", rotulo: "Vedação", quando: (e) => e.sistema === "concreto", op: [["ceramico", "Bloco cerâmico"], ["concreto", "Bloco de concreto"], ["drywall", "Drywall nas paredes internas"]] }] },
  { k: "lajes", rotulo: "Laje de piso e escada", ids: ["md_laje_piso", "md_escada"], quando: (c) => c.pav > 1 || c.escada, grupos: [
    { k: "piso", rotulo: "Laje de piso", quando: (e, c) => c.pav > 1, op: DP_LAJE },
    { k: "escada", rotulo: "Escada", quando: (e, c) => c.pav > 1 || c.escada, op: [["concreto", "Concreto armado"], ["metalica", "Metálica"], ["madeira", "Madeira"]] }] },
  { k: "revestimento", rotulo: "Revestimento de paredes", ids: ["md_acabamentos_internos"], grupos: [
    { k: "externo", rotulo: "Externo", op: [["reboco", "Reboco tradicional"], ["textura", "Massa niveladora ou textura"]] },
    { k: "interno", rotulo: "Interno", op: [["reboco", "Reboco tradicional"], ["massa", "Massa niveladora"], ["gesso", "Gesso nas áreas secas"]] },
    { k: "azulejo", rotulo: "Azulejo", op: [["ceramica", "Cerâmica"], ["porcelanato", "Porcelanato"]] },
    { k: "onde", rotulo: "Onde", varios: true, quando: (e) => !!e.azulejo, op: [["banheiros", "Banheiros"], ["cozinha", "Cozinha"], ["servico", "Área de serviço"]] },
    { k: "altura", rotulo: "Altura", quando: (e) => !!e.azulejo, op: [["projeto", "Indicada no projeto"], ["teto", "Até o teto"], ["box", "Só no box"]] }] },
  { k: "pisos", rotulo: "Pisos", ids: ["md_piso"], grupos: [
    { k: "interno", rotulo: "Interno", op: [["ceramico", "Cerâmico"], ["porcelanato", "Porcelanato"], ["vinilico", "Vinílico"], ["laminado", "Laminado"], ["concreto", "Concreto polido"]] },
    { k: "excecao", rotulo: "Exceto em", tipo: "excecao", quando: (e) => !!e.interno, op: [["ceramico", "Cerâmico"], ["porcelanato", "Porcelanato"], ["vinilico", "Vinílico"], ["laminado", "Laminado"], ["concreto", "Concreto polido"]] },
    { k: "externo", rotulo: "Externo", varios: true, op: [["cimentado", "Cimentado"], ["ceramico", "Cerâmico"], ["porcelanato", "Porcelanato"], ["pedra", "Pedra"], ["intertravado", "Intertravado"], ["grama", "Grama"]] }] },
  { k: "forro", rotulo: "Forro", ids: ["md_forro"], grupos: [
    { k: "laje", rotulo: "Laje de forro", op: [["sim", "Com laje"], ["nao", "Sem laje"]] },
    { k: "tipoLaje", rotulo: "Tipo de laje", quando: (e) => e.laje === "sim", op: DP_LAJE },
    { k: "acabamento", rotulo: "Forro", op: [["gesso", "Gesso"], ["pvc", "PVC"], ["madeira", "Madeira"], ["nenhum", "Nenhum (aparente)"]] }] },
  { k: "cobertura", rotulo: "Cobertura", ids: ["md_cobertura"], grupos: [
    { k: "estrutura", rotulo: "Estrutura", varios: true, op: [["madeira", "Madeira"], ["metalica", "Metálica"]] },
    { k: "telha", rotulo: "Telhas", varios: true, op: [["fibrocimento", "Fibrocimento"], ["ceramica", "Cerâmica"], ["metalica", "Metálica/termoacústica"], ["concreto", "Concreto"]] },
    { k: "extras", rotulo: "Também", varios: true, op: [["calhas", "Calhas e rufos"], ["laje", "Trechos em laje impermeabilizada"]] }] },
  { k: "eletrica", rotulo: "Instalações elétricas", ids: ["md_eletrica"], base: true, grupos: [
    { k: "extras", rotulo: "Inclui", varios: true, op: [["chuveiro", "Circuito de chuveiro"], ["ar", "Infra de ar-condicionado"], ["dados", "Telefone, internet e TV"], ["spda", "Para-raios (SPDA)", true]] }] },
  { k: "hidraulica", rotulo: "Instalações hidrossanitárias", ids: ["md_hidraulica"], base: true, grupos: [
    { k: "esgoto", rotulo: "Esgoto", op: [["rede", "Rede pública"], ["fossa", "Fossa e sumidouro"]] },
    { k: "extras", rotulo: "Inclui", varios: true, op: [["solar", "Aquecimento solar"], ["gas_aquecedor", "Aquecedor a gás"], ["gas", "Instalação de gás"]] }] },
  { k: "esquadrias", rotulo: "Esquadrias", ids: ["md_esquadrias"], grupos: [
    { k: "material", rotulo: "Material", op: [["aluminio", "Alumínio"], ["aco", "Aço"], ["madeira", "Madeira"], ["pvc", "PVC"]] },
    { k: "vidro", rotulo: "Vidro", op: [["comum", "Comum"], ["temperado", "Temperado"]] }] },
  { k: "pintura", rotulo: "Pintura", ids: ["md_pintura"], grupos: [
    { k: "interna", rotulo: "Interna", op: [["pva", "Látex PVA"], ["acrilica", "Látex acrílico"]] },
    { k: "externa", rotulo: "Externa", op: [["acrilica", "Látex acrílico"], ["textura", "Textura na cor"]] }] },
  { k: "areas", rotulo: "Áreas comuns externas", ids: ["md_areas_externas"], grupos: [
    { k: "infra", op: [["nao", "Não incluídas na incorporação"], ["sim", "Incluídas"]] },
    { k: "itens", rotulo: "Quais", varios: true, quando: (e) => e.infra === "sim", op: [["muro", "Muro de divisa"], ["portao", "Portão"], ["calcada", "Calçada"], ["pavimentacao", "Pavimentação"], ["paisagismo", "Paisagismo"]] }] },
];
const dpMaiusc = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : "");
const dpLista = (l) => (l.length <= 1 ? l.join("") : `${l.slice(0, -1).join(", ")} e ${l[l.length - 1]}`);
const dpFrases = (l) => dpMaiusc(l.filter(Boolean).join("; "));
const DP_LAJE_TXT = { trelicada: "treliçada pré-moldada", macica: "maciça de concreto armado", protendida: "protendida" };
// o texto de cada campo md_* a partir das escolhas (E: { item: { grupo: valor | [valores] } })
function dpMontarMemorial(E, ctx) {
  if (ctx && ctx.tipo === "galpoes") return dpMontarMemorialGalpao(E, ctx);
  const c = ctx || {}, e = (k) => (E && E[k]) || {}, arr = (v) => (Array.isArray(v) ? v : v ? [v] : []);
  const out = {};
  // escolhas antigas ({ tipo: [...] }) viram o sistema novo
  const f0 = e("fundacoes"), f = f0.sistema || !f0.tipo ? f0 : arr(f0.tipo).includes("radier") ? { sistema: "radier" } : { sistema: "baldrame", elementos: arr(f0.tipo) };
  if (f.sistema === "radier") out.md_fundacoes = "Fundação em radier de concreto armado, com dimensões e armaduras conforme o projeto estrutural";
  if (f.sistema === "baldrame") {
    const el = ["brocas", "sapatas", "estacas"].filter((x) => arr(f.elementos).includes(x));
    out.md_fundacoes = el.length
      ? `Fundação em ${dpLista(el)} de concreto armado, com dimensões e profundidade conforme o projeto estrutural${el.includes("estacas") ? ", com blocos de coroamento sobre as estacas" : ""}, interligadas por vigas baldrame`
      : "Fundação em vigas baldrame de concreto armado, com elementos de apoio, dimensões e profundidade conforme o projeto estrutural";
  }
  const im = e("impermeabilizacao");
  if (im.baldrame || arr(im.extras).length) out.md_impermeabilizacao = dpFrases([
    im.baldrame && `${f.sistema === "radier" ? "radier e primeiras fiadas impermeabilizados" : "vigas baldrame e primeiras fiadas impermeabilizadas"} com ${{ argamassa: "argamassa de cimento e areia com aditivo impermeabilizante", betuminosa: "tinta betuminosa", manta: "manta asfáltica" }[im.baldrame]}`,
    arr(im.extras).includes("molhadas") && "áreas molhadas impermeabilizadas antes do assentamento do piso",
    arr(im.extras).includes("lajes") && "lajes expostas às intempéries impermeabilizadas com sistema adequado"]);
  const es = e("estrutura");
  if (es.sistema) {
    out.md_estrutura = dpMaiusc({ concreto: "estrutura em concreto armado, com pilares, vigas, vergas e contravergas conforme o projeto estrutural",
      bloco_ceramico: "estrutura em alvenaria estrutural de blocos cerâmicos, com cintas, vergas e contravergas conforme o projeto estrutural",
      bloco_concreto: "estrutura em alvenaria estrutural de blocos de concreto, com cintas, vergas e contravergas conforme o projeto estrutural",
      paredes_concreto: "estrutura em paredes de concreto armado moldadas no local, conforme o projeto estrutural" }[es.sistema]);
    out.md_fechamento = es.sistema === "concreto" && es.vedacao ? { ceramico: "Vedação em alvenaria de blocos cerâmicos, assentados com argamassa",
      concreto: "Vedação em alvenaria de blocos de concreto, assentados com argamassa",
      drywall: "Vedação em alvenaria de blocos cerâmicos nas paredes externas e em painéis de drywall nas paredes internas" }[es.vedacao] : "";
  }
  const la = e("lajes");
  if (c.pav > 1 && la.piso) out.md_laje_piso = `Laje de piso ${DP_LAJE_TXT[la.piso]} entre os pavimentos, conforme o projeto estrutural`;
  if ((c.pav > 1 || c.escada) && la.escada) out.md_escada = `Escada em ${{ concreto: "concreto armado", metalica: "estrutura metálica", madeira: "madeira" }[la.escada]}, conforme os projetos arquitetônico e estrutural`;
  const rv = e("revestimento");
  const REB = { reboco: "chapisco, emboço e reboco", textura: "massa niveladora ou textura aplicada ou projetada", massa: "massa niveladora", gesso: "gesso liso nas áreas secas e reboco nas áreas molhadas" };
  if (rv.externo || rv.interno || rv.azulejo) {
    const onde = arr(rv.onde).map((o) => ({ banheiros: "banheiros", cozinha: "cozinha", servico: "área de serviço" })[o]);
    out.md_acabamentos_internos = dpFrases([
      rv.externo && rv.externo === rv.interno ? `paredes revestidas, interna e externamente, com ${REB[rv.externo]}` : rv.externo && `paredes externas revestidas com ${REB[rv.externo]}`,
      rv.interno && rv.interno !== rv.externo && `paredes internas revestidas com ${REB[rv.interno]}`,
      rv.azulejo && `paredes ${onde.length ? `de ${dpLista(onde)}` : "das áreas molhadas"} revestidas com ${rv.azulejo === "porcelanato" ? "porcelanato" : "cerâmica"} até ${{ teto: "o teto", box: "a altura do box" }[rv.altura] || "a altura indicada no projeto"}`]);
  }
  const pi = e("pisos"), PISO = { ceramico: "piso cerâmico", porcelanato: "porcelanato", vinilico: "piso vinílico", laminado: "piso laminado", concreto: "concreto polido" };
  const EXT = { cimentado: "piso cimentado sobre contrapiso de concreto", ceramico: "piso cerâmico", porcelanato: "porcelanato", pedra: "pedra", intertravado: "piso intertravado", grama: "grama" };
  if (pi.interno || arr(pi.externo).length) out.md_piso = dpFrases([
    pi.interno && `${PISO[pi.interno]} em todos os ambientes internos${pi.excecao && dpTem(pi.excecao.ambientes) && pi.excecao.material ? `, exceto ${String(pi.excecao.ambientes).trim()}, em ${PISO[pi.excecao.material]}` : ""}`,
    arr(pi.externo).length && `áreas externas em ${dpLista(Object.keys(EXT).filter((x) => arr(pi.externo).includes(x)).map((x) => EXT[x]))}, conforme o projeto arquitetônico`]);
  // escolhas antigas ({ tipo: "laje" | "gesso" | …, laje: "trelicada" }) viram laje + acabamento
  const fo0 = e("forro"), fo = fo0.tipo && !["sim", "nao"].includes(fo0.laje)
    ? { laje: ["laje", "nenhum"].includes(fo0.tipo) ? "sim" : "", tipoLaje: fo0.laje, acabamento: fo0.tipo === "laje" ? "" : fo0.tipo } : fo0;
  const FORRO = { gesso: "forro de gesso", pvc: "forro de PVC", madeira: "forro de madeira" };
  if (fo.laje === "sim") {
    const laje = `laje de forro ${DP_LAJE_TXT[fo.tipoLaje] || "de concreto"}`;
    out.md_forro = dpMaiusc(FORRO[fo.acabamento] ? `${laje} conforme o projeto estrutural, com ${FORRO[fo.acabamento]} nos ambientes internos, conforme o projeto arquitetônico`
      : fo.acabamento === "nenhum" ? `${laje} aparente, com acabamento em pintura, conforme o projeto estrutural` : `${laje} nos ambientes internos, conforme o projeto estrutural`);
  } else if (fo.acabamento) {
    out.md_forro = FORRO[fo.acabamento] ? dpMaiusc(`${FORRO[fo.acabamento]} nos ambientes internos, fixado na estrutura da cobertura, conforme o projeto arquitetônico`)
      : "Ambientes sem forro, com a estrutura da cobertura aparente";
  }
  // mais de uma estrutura ou telha: "parte em … e parte em …", nas áreas indicadas no projeto
  const co = e("cobertura"), TEL = { fibrocimento: "telhas de fibrocimento", ceramica: "telhas cerâmicas", metalica: "telhas metálicas termoacústicas", concreto: "telhas de concreto" };
  const telhas = ["fibrocimento", "ceramica", "metalica", "concreto"].filter((t) => arr(co.telha).includes(t));
  const estr = ["madeira", "metalica"].filter((t) => arr(co.estrutura).includes(t)), EST = { madeira: "de madeira", metalica: "metálica" };
  const partes = (l) => (l.length > 1 ? dpLista(l.map((x) => `parte ${x}`)) : l.join(""));
  if (telhas.length || estr.length) out.md_cobertura = dpFrases([
    `cobertura ${telhas.length ? partes(telhas.map((t) => `em ${TEL[t]}`)) : "em telhas conforme o projeto"}${estr.length ? ` sobre estrutura ${partes(estr.map((x) => EST[x]))}` : ""}`
      + `${telhas.length > 1 || estr.length > 1 ? ", nas áreas e com a inclinação indicadas no projeto arquitetônico" : ", com inclinação conforme o projeto arquitetônico"}${arr(co.extras).includes("calhas") ? ", com calhas, rufos e condutores" : ""}`,
    arr(co.extras).includes("laje") && "trechos em laje impermeabilizada, conforme o projeto"]);
  const el = e("eletrica");
  if (E && E.eletrica) out.md_eletrica = "Instalações elétricas conforme o projeto elétrico, a NBR 5410 e as exigências da concessionária de energia local, com medição individual por unidade, quadro de distribuição com disjuntores e dispositivo DR, circuitos independentes e quantidade de pontos conforme o projeto, condutores de cobre em eletrodutos embutidos e sistema de aterramento"
    + (arr(el.extras).length ? `; inclui ${dpLista(arr(el.extras).map((x) => ({ chuveiro: "circuito exclusivo para chuveiro elétrico", ar: "infraestrutura para ar-condicionado conforme a NBR 16655-1 (circuito exclusivo com disjuntor próprio e dreno de 20 mm com sifão e caimento mínimo de 1%)", dados: "tubulação seca para telefonia, internet e TV", spda: "sistema de proteção contra descargas atmosféricas conforme a NBR 5419" })[x]))}` : "");
  const hi = e("hidraulica");
  if (E && E.hidraulica) out.md_hidraulica = "Instalações hidrossanitárias conforme o projeto hidrossanitário e as exigências da concessionária de água e esgoto local: água fria conforme a NBR 5626, com hidrômetro individual por unidade e reservatório com capacidade conforme o projeto; esgoto sanitário conforme a NBR 8160, com caixas de inspeção e de gordura, "
    + (hi.esgoto === "fossa" ? "com tanque séptico (fossa) e sumidouro conforme a NBR 17076, dimensionados pelo número de moradores e pelo teste de percolação do solo" : "ligado à rede pública") + "; águas pluviais conforme a NBR 10844"
    + arr(hi.extras).map((x) => ({ solar: "; aquecimento de água por sistema solar conforme a NBR 15569", gas_aquecedor: "; aquecedor a gás em ambiente ventilado e com chaminé conforme a NBR 13103, e rede de água quente", gas: "; rede interna de gás conforme a NBR 15526, com válvula de bloqueio em cada ponto e ensaio de estanqueidade antes da ligação" })[x]).join("");
  const eq = e("esquadrias");
  if (eq.material) out.md_esquadrias = `Janelas e portas externas em ${{ aluminio: "alumínio", aco: "aço", madeira: "madeira", pvc: "PVC" }[eq.material]}${eq.vidro ? ` com vidro ${eq.vidro === "temperado" ? "temperado" : "comum"}` : ""}, e portas internas de madeira, com tipos e dimensões conforme a tabela de esquadrias do projeto arquitetônico`;
  const pt = e("pintura");
  if (pt.interna || pt.externa) out.md_pintura = dpFrases([
    pt.interna && `paredes internas com tinta látex ${pt.interna === "pva" ? "PVA" : "acrílica"}`,
    pt.externa && (pt.externa === "textura" ? "paredes externas com textura já na cor" : "paredes externas com tinta látex acrílica"),
    eq.material === "aco" && "esmalte nas esquadrias metálicas", eq.material === "madeira" && "verniz ou esmalte nas esquadrias de madeira",
    arr(co.estrutura).includes("madeira") && "verniz no madeiramento"]);
  const ar = e("areas"), AR = { muro: "muro de divisa", portao: "portão", calcada: "calçada", pavimentacao: "pavimentação", paisagismo: "paisagismo" };
  if (ar.infra === "nao") out.md_areas_externas = "As obras de infraestrutura externa (muros, portões, pavimentação, paisagismo e iluminação das áreas comuns) não integram a presente incorporação";
  if (ar.infra === "sim") out.md_areas_externas = arr(ar.itens).length ? `Áreas comuns com ${dpLista(arr(ar.itens).map((x) => AR[x]))}, conforme o projeto arquitetônico` : "Áreas comuns conforme o projeto arquitetônico";
  return out;
}
// as escolhas típicas de cada padrão (pré-marcação; o escritório pode guardar as suas)
const DP_MEM_PADRAO = {
  Baixo: { fundacoes: { sistema: "baldrame", elementos: ["brocas"] }, impermeabilizacao: { baldrame: "argamassa" }, estrutura: { sistema: "concreto", vedacao: "ceramico" }, lajes: { piso: "trelicada", escada: "concreto" },
    revestimento: { externo: "reboco", interno: "reboco", azulejo: "ceramica", onde: ["banheiros", "cozinha"], altura: "projeto" }, pisos: { interno: "ceramico", externo: ["cimentado"] },
    forro: { laje: "sim", tipoLaje: "trelicada" }, cobertura: { estrutura: ["madeira"], telha: ["fibrocimento"], extras: ["calhas"] }, eletrica: { extras: ["chuveiro"] }, hidraulica: { esgoto: "rede" },
    esquadrias: { material: "aco", vidro: "comum" }, pintura: { interna: "pva", externa: "acrilica" }, areas: { infra: "nao" } },
  Normal: { fundacoes: { sistema: "baldrame", elementos: ["brocas"] }, impermeabilizacao: { baldrame: "argamassa", extras: ["molhadas"] }, estrutura: { sistema: "concreto", vedacao: "ceramico" }, lajes: { piso: "trelicada", escada: "concreto" },
    revestimento: { externo: "reboco", interno: "reboco", azulejo: "ceramica", onde: ["banheiros", "cozinha", "servico"], altura: "teto" }, pisos: { interno: "porcelanato", externo: ["cimentado"] },
    forro: { laje: "sim", tipoLaje: "trelicada", acabamento: "gesso" }, cobertura: { estrutura: ["madeira"], telha: ["ceramica"], extras: ["calhas"] }, eletrica: { extras: ["chuveiro", "dados"] }, hidraulica: { esgoto: "rede" },
    esquadrias: { material: "aluminio", vidro: "comum" }, pintura: { interna: "acrilica", externa: "acrilica" }, areas: { infra: "nao" } },
  Alto: { fundacoes: { sistema: "baldrame", elementos: ["sapatas"] }, impermeabilizacao: { baldrame: "manta", extras: ["molhadas", "lajes"] }, estrutura: { sistema: "concreto", vedacao: "ceramico" }, lajes: { piso: "trelicada", escada: "concreto" },
    revestimento: { externo: "textura", interno: "gesso", azulejo: "porcelanato", onde: ["banheiros", "cozinha", "servico"], altura: "teto" }, pisos: { interno: "porcelanato", externo: ["porcelanato", "grama"] },
    forro: { laje: "sim", tipoLaje: "trelicada", acabamento: "gesso" }, cobertura: { estrutura: ["madeira"], telha: ["ceramica"], extras: ["calhas"] }, eletrica: { extras: ["chuveiro", "ar", "dados"] }, hidraulica: { esgoto: "rede", extras: ["solar"] },
    esquadrias: { material: "aluminio", vidro: "temperado" }, pintura: { interna: "acrilica", externa: "textura" }, areas: { infra: "nao" } },
};
// esquadrias: o texto lido do projeto (com as medidas) fica; muda só o material dos caixilhos e o vidro escolhidos
function dpTrocarMaterialEsquadria(lido, e) {
  const MAT = { aluminio: "alumínio", aco: "aço", madeira: "madeira", pvc: "PVC" };
  let t = String(lido || "").trim().replace(/[\s.;,]+$/, ""), trocou = false;
  const m = e && MAT[e.material];
  if (m) {
    const n = t.replace(/(?<![\p{L}])(ferro|aço|alum[ií]nio|pvc)(?![\p{L}])/giu, () => { trocou = true; return m; });
    t = n;
    if (!trocou) t = `${t}; caixilhos em ${m}`;
  }
  if (e && (e.vidro === "comum" || e.vidro === "temperado")) {
    let achou = false;
    t = t.replace(/vidros?\s+(comum|comuns|temperados?|liso|lisos|incolor|incolores)/giu, (x) => { achou = true; return /^vidros/i.test(x) ? `vidros ${e.vidro === "comum" ? "comuns" : "temperados"}` : `vidro ${e.vidro}`; });
    if (!achou) t = `${t}, com vidro ${e.vidro}`;
  }
  return t;
}
const dpLerEscolhas = (s) => { try { const o = typeof s === "string" ? JSON.parse(s) : s; return o && typeof o === "object" && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } };
// ── Memorial de galpões: as mesmas peças, outras opções (estrutura pré-moldada ou metálica, piso industrial, portões…) ──
// fundações, impermeabilização, instalações e áreas externas são as mesmas escolhas das casas
const DP_MEM_GALPAO = [
  { k: "fundacoes", rotulo: "Fundações", ids: ["md_fundacoes"], grupos: [
    { k: "sistema", op: [["baldrame", "Vigas baldrame"], ["radier", "Radier"]] },
    { k: "elementos", rotulo: "Apoiadas em", varios: true, quando: (e) => e.sistema === "baldrame", op: [["estacas", "Estacas"], ["sapatas", "Sapatas"], ["brocas", "Brocas"]] }] },
  { k: "impermeabilizacao", rotulo: "Impermeabilização", ids: ["md_impermeabilizacao"], grupos: [
    { k: "baldrame", rotulo: "Base das paredes", op: [["argamassa", "Argamassa com aditivo"], ["betuminosa", "Tinta betuminosa"], ["manta", "Manta asfáltica"]] },
    { k: "extras", rotulo: "Também", varios: true, op: [["molhadas", "Áreas molhadas"], ["lajes", "Lajes expostas"]] }] },
  { k: "g_estrutura", rotulo: "Estrutura e fechamento", ids: ["md_estrutura", "md_fechamento"], grupos: [
    { k: "sistema", rotulo: "Estrutura", op: [["premoldado", "Pré-moldada de concreto"], ["metalica", "Metálica"], ["concreto", "Concreto moldado no local"]] },
    { k: "fechamento", rotulo: "Fechamento", varios: true, op: [["bloco_concreto", "Bloco de concreto"], ["bloco_ceramico", "Bloco cerâmico"], ["painel", "Painel pré-moldado"], ["telha", "Telha metálica"]] }] },
  { k: "g_mezanino", rotulo: "Mezanino", ids: ["md_laje_piso"], grupos: [
    { k: "tipo", op: [["nao", "Não há"], ["laje", "Laje pré-moldada"], ["metalico", "Estrutura metálica"]] }] },
  { k: "g_revestimento", rotulo: "Revestimento de paredes", ids: ["md_acabamentos_internos"], grupos: [
    { k: "galpao", rotulo: "Galpão", op: [["bloco_aparente", "Bloco aparente pintado"], ["reboco", "Reboco"]] },
    { k: "molhadas", rotulo: "Sanitários", op: [["ceramica", "Cerâmica"], ["porcelanato", "Porcelanato"]] }] },
  { k: "g_pisos", rotulo: "Pisos", ids: ["md_piso"], grupos: [
    { k: "galpao", rotulo: "Galpão", op: [["industrial", "Piso industrial de concreto"]] },
    { k: "acabamento", rotulo: "Acabamento", quando: (e) => e.galpao === "industrial", op: [["polido", "Polido"], ["endurecedor", "Com endurecedor"], ["epoxi", "Epóxi"]] },
    { k: "escritorio", rotulo: "Escritório", op: [["ceramico", "Cerâmico"], ["porcelanato", "Porcelanato"], ["vinilico", "Vinílico"]] },
    { k: "externo", rotulo: "Pátio", varios: true, op: [["concreto", "Concreto"], ["intertravado", "Intertravado"], ["asfalto", "Asfalto"], ["grama", "Grama"]] }] },
  { k: "g_forro", rotulo: "Forro", ids: ["md_forro"], grupos: [
    { k: "galpao", rotulo: "Galpão", op: [["aparente", "Sem forro (estrutura aparente)"], ["forro", "Com forro"]] },
    { k: "escritorio", rotulo: "Escritório", op: [["gesso", "Gesso"], ["pvc", "PVC"], ["laje", "Laje"]] }] },
  { k: "g_cobertura", rotulo: "Cobertura", ids: ["md_cobertura"], grupos: [
    { k: "estrutura", rotulo: "Estrutura", varios: true, op: [["metalica", "Metálica"], ["premoldado", "Pré-moldada"], ["madeira", "Madeira"]] },
    { k: "telha", rotulo: "Telhas", varios: true, op: [["termoacustica", "Termoacústica"], ["metalica", "Metálica simples"], ["fibrocimento", "Fibrocimento"]] },
    { k: "extras", rotulo: "Também", varios: true, op: [["zenital", "Iluminação zenital"], ["ventilacao", "Ventilação natural"], ["calhas", "Calhas e rufos"]] }] },
  { k: "eletrica", rotulo: "Instalações elétricas", ids: ["md_eletrica"], base: true, grupos: [
    { k: "extras", rotulo: "Inclui", varios: true, op: [["trifasica", "Entrada trifásica"], ["iluminacao", "Iluminação industrial"], ["spda", "Para-raios (SPDA)"], ["dados", "Telefone, internet e TV"], ["ar", "Infra de ar-condicionado"]] }] },
  { k: "hidraulica", rotulo: "Instalações hidrossanitárias", ids: ["md_hidraulica"], base: true, grupos: [
    { k: "esgoto", rotulo: "Esgoto", op: [["rede", "Rede pública"], ["fossa", "Fossa e sumidouro"]] },
    { k: "extras", rotulo: "Inclui", varios: true, op: [["solar", "Aquecimento solar"], ["gas", "Instalação de gás"]] }] },
  { k: "g_incendio", rotulo: "Prevenção de incêndio", ids: ["md_incendio"], grupos: [
    { k: "itens", varios: true, op: [["extintores", "Extintores"], ["sinalizacao", "Sinalização e iluminação de emergência"], ["hidrantes", "Hidrantes"], ["sprinklers", "Chuveiros automáticos"], ["alarme", "Alarme e detecção"]] }] },
  { k: "g_esquadrias", rotulo: "Portões e esquadrias", ids: ["md_esquadrias"], grupos: [
    { k: "portoes", rotulo: "Portões", varios: true, op: [["enrolar", "De enrolar"], ["seccionados", "Seccionados"], ["basculantes", "Basculantes"], ["deslizantes", "Deslizantes"]] },
    { k: "janelas", rotulo: "Janelas", op: [["aco", "Aço"], ["aluminio", "Alumínio"]] },
    { k: "vidro", rotulo: "Vidro", op: [["comum", "Comum"], ["temperado", "Temperado"]] }] },
  { k: "g_pintura", rotulo: "Pintura", ids: ["md_pintura"], grupos: [
    { k: "paredes", rotulo: "Paredes", op: [["acrilica", "Látex acrílico"], ["textura", "Textura na cor"]] }] },
  { k: "areas", rotulo: "Áreas comuns externas", ids: ["md_areas_externas"], grupos: [
    { k: "infra", op: [["nao", "Não incluídas na incorporação"], ["sim", "Incluídas"]] },
    { k: "itens", rotulo: "Quais", varios: true, quando: (e) => e.infra === "sim", op: [["muro", "Muro de divisa"], ["portao", "Portão"], ["calcada", "Calçada"], ["pavimentacao", "Pavimentação"], ["paisagismo", "Paisagismo"]] }] },
];
const DP_MEM_PADRAO_GALPAO = { fundacoes: { sistema: "baldrame", elementos: ["estacas"] }, impermeabilizacao: { baldrame: "argamassa" },
  g_estrutura: { sistema: "premoldado", fechamento: ["bloco_concreto", "telha"] }, g_mezanino: { tipo: "nao" }, g_revestimento: { galpao: "bloco_aparente", molhadas: "ceramica" },
  g_pisos: { galpao: "industrial", acabamento: "polido", escritorio: "ceramico", externo: ["concreto"] }, g_forro: { galpao: "aparente", escritorio: "pvc" },
  g_cobertura: { estrutura: ["metalica"], telha: ["termoacustica"], extras: ["zenital", "calhas"] }, eletrica: { extras: ["trifasica", "iluminacao", "spda"] }, hidraulica: { esgoto: "rede" },
  g_incendio: { itens: ["extintores", "sinalizacao"] }, g_esquadrias: { portoes: ["enrolar"], janelas: "aco", vidro: "comum" }, g_pintura: { paredes: "acrilica" }, areas: { infra: "nao" } };
function dpMontarMemorialGalpao(E, ctx) {
  const e = (k) => (E && E[k]) || {}, arr = (v) => (Array.isArray(v) ? v : v ? [v] : []);
  const ordem = (lista, v) => lista.filter((x) => arr(v).includes(x));
  // o que é igual às casas
  const comum = {}; ["fundacoes", "impermeabilizacao", "eletrica", "hidraulica", "areas"].forEach((k) => { if (E && E[k]) comum[k] = E[k]; });
  const out = dpMontarMemorial(comum, { ...(ctx || {}), tipo: "" });
  if (E && E.eletrica) {
    const ex = ordem(["trifasica", "iluminacao", "spda", "dados", "ar", "chuveiro"], e("eletrica").extras);
    out.md_eletrica = "Instalações elétricas conforme o projeto elétrico, a NBR 5410 e as exigências da concessionária de energia local, com medição individual por unidade, quadro de distribuição com disjuntores e dispositivo DR, circuitos independentes e quantidade de pontos conforme o projeto, condutores de cobre em eletrodutos e sistema de aterramento"
      + (ex.length ? `; inclui ${dpLista(ex.map((x) => ({ trifasica: "entrada de energia trifásica", iluminacao: "iluminação do galpão com luminárias industriais", spda: "sistema de proteção contra descargas atmosféricas conforme a NBR 5419", dados: "tubulação seca para telefonia, internet e TV", ar: "infraestrutura para ar-condicionado", chuveiro: "circuito exclusivo para chuveiro elétrico" })[x]))}` : "");
  }
  const es = e("g_estrutura");
  if (es.sistema) out.md_estrutura = { premoldado: "Estrutura em pilares e vigas pré-moldados de concreto armado, conforme o projeto estrutural",
    metalica: "Estrutura metálica em perfis de aço, com pilares, vigas e contraventamentos conforme o projeto estrutural",
    concreto: "Estrutura em concreto armado moldado no local, com pilares e vigas conforme o projeto estrutural" }[es.sistema];
  const fe = ordem(["bloco_concreto", "bloco_ceramico", "painel", "telha"], es.fechamento);
  if (fe.length || es.sistema) {
    const FE = { bloco_concreto: "alvenaria de blocos de concreto", bloco_ceramico: "alvenaria de blocos cerâmicos", painel: "painéis pré-moldados de concreto", telha: "telhas metálicas" };
    const alv = fe.filter((x) => x !== "telha");
    out.md_fechamento = !fe.length ? "" : fe.includes("telha") && alv.length
      ? `Fechamento em ${dpLista(alv.map((x) => FE[x]))} até a altura indicada no projeto, complementado com telhas metálicas até a cobertura`
      : `Fechamento em ${dpLista(fe.map((x) => FE[x]))}, conforme o projeto arquitetônico`;
  }
  const mz = e("g_mezanino");
  if (mz.tipo) out.md_laje_piso = mz.tipo === "nao" ? "" : mz.tipo === "laje" ? "Mezanino em laje pré-moldada, com escada de acesso, conforme o projeto estrutural" : "Mezanino em estrutura metálica, com escada de acesso, conforme o projeto estrutural";
  const rv = e("g_revestimento");
  if (rv.galpao || rv.molhadas) out.md_acabamentos_internos = dpFrases([
    rv.galpao && (rv.galpao === "reboco" ? "paredes do galpão revestidas com chapisco, emboço e reboco" : "paredes do galpão em blocos aparentes, com pintura"),
    rv.molhadas && `escritório e sanitários com paredes rebocadas e revestimento ${rv.molhadas === "porcelanato" ? "em porcelanato" : "cerâmico"} nas áreas molhadas até a altura indicada no projeto`]);
  const pi = e("g_pisos"), EXT = { concreto: "concreto", intertravado: "piso intertravado", asfalto: "pavimentação asfáltica", grama: "grama" };
  if (pi.galpao || pi.escritorio || arr(pi.externo).length) out.md_piso = dpFrases([
    pi.galpao && `piso do galpão industrial de concreto, com espessura, armação e resistência conforme o projeto estrutural${{ polido: ", com acabamento polido", endurecedor: ", com endurecedor de superfície", epoxi: ", com revestimento epóxi" }[pi.acabamento] || ""}`,
    pi.escritorio && `escritório e sanitários com piso ${{ ceramico: "cerâmico", porcelanato: "em porcelanato", vinilico: "vinílico" }[pi.escritorio]}`,
    arr(pi.externo).length && `pátio e áreas externas em ${dpLista(ordem(Object.keys(EXT), pi.externo).map((x) => EXT[x]))}, conforme o projeto arquitetônico`]);
  const fo = e("g_forro");
  if (fo.galpao || fo.escritorio) out.md_forro = dpFrases([
    fo.galpao && (fo.galpao === "forro" ? "galpão com forro conforme o projeto arquitetônico" : "galpão sem forro, com a estrutura da cobertura aparente"),
    fo.escritorio && `escritório e sanitários com ${{ gesso: "forro de gesso", pvc: "forro de PVC", laje: "laje de forro" }[fo.escritorio]}`]);
  const co = e("g_cobertura"), TEL = { termoacustica: "telhas metálicas termoacústicas", metalica: "telhas metálicas", fibrocimento: "telhas de fibrocimento" }, EST = { metalica: "metálica", premoldado: "pré-moldada de concreto", madeira: "de madeira" };
  const tl = ordem(Object.keys(TEL), co.telha), et = ordem(Object.keys(EST), co.estrutura);
  const partes = (l) => (l.length > 1 ? dpLista(l.map((x) => `parte ${x}`)) : l.join(""));
  if (tl.length || et.length) out.md_cobertura = dpFrases([
    `cobertura ${tl.length ? partes(tl.map((t) => `em ${TEL[t]}`)) : "em telhas conforme o projeto"}${et.length ? ` sobre estrutura ${partes(et.map((x) => EST[x]))}` : ""}`
      + `${tl.length > 1 || et.length > 1 ? ", nas áreas e com a inclinação indicadas no projeto arquitetônico" : ", com inclinação conforme o projeto arquitetônico"}${arr(co.extras).includes("calhas") ? ", com calhas, rufos e condutores" : ""}`,
    arr(co.extras).includes("zenital") && "iluminação zenital com telhas translúcidas, conforme o projeto",
    arr(co.extras).includes("ventilacao") && "ventilação natural por lanternim ou exaustores, conforme o projeto"]);
  const inc = ordem(["extintores", "sinalizacao", "hidrantes", "sprinklers", "alarme"], e("g_incendio").itens);
  if (inc.length) out.md_incendio = `Prevenção e combate a incêndio nas áreas comuns, instalados conforme as normas técnicas aplicáveis: ${dpLista(inc.flatMap((x) => ({ extintores: ["extintores"], sinalizacao: ["sinalização de emergência", "iluminação de emergência"], hidrantes: ["rede de hidrantes"], sprinklers: ["chuveiros automáticos"], alarme: ["alarme e detecção de incêndio"] })[x]))}`;
  const eq = e("g_esquadrias"), pt = ordem(["enrolar", "seccionados", "basculantes", "deslizantes"], eq.portoes);
  if (pt.length || eq.janelas) out.md_esquadrias = dpFrases([
    pt.length && `acesso ao galpão por portões ${dpLista(pt.map((x) => ({ enrolar: "de enrolar", seccionados: "seccionados", basculantes: "basculantes", deslizantes: "deslizantes" })[x]))}, com dimensões conforme o projeto`,
    eq.janelas && `janelas em ${eq.janelas === "aluminio" ? "alumínio" : "aço"}${eq.vidro ? ` com vidro ${eq.vidro}` : ""} e portas internas de madeira, com tipos e dimensões conforme a tabela de esquadrias do projeto arquitetônico`]);
  const pn = e("g_pintura");
  if (pn.paredes || es.sistema || pt.length) out.md_pintura = dpFrases([
    pn.paredes && (pn.paredes === "textura" ? "paredes com textura já na cor" : "paredes com tinta látex acrílica"),
    (es.sistema === "metalica" || et.includes("metalica")) && "estrutura metálica com pintura anticorrosiva",
    (pt.length || eq.janelas === "aco") && "esmalte nos portões e esquadrias metálicas"]);
  return out;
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
  const chaveRascunho = `vk-dp-rascunho-${(orc && orc.id) || ""}-${item.id}`;
  const [vals, setVals] = useState(() => { try { const r = JSON.parse(window.localStorage.getItem(chaveRascunho) || "null"); return r && typeof r === "object" ? r : {}; } catch (e) { return {}; } });
  const [recuperado, setRecuperado] = useState(() => { try { return !!window.localStorage.getItem(chaveRascunho); } catch (e) { return false; } });
  useEffect(() => {
    try { if (Object.keys(vals).some((k) => k !== "__carencia")) window.localStorage.setItem(chaveRascunho, JSON.stringify(vals)); else window.localStorage.removeItem(chaveRascunho); } catch (e) { /* sem armazenamento: segue sem rascunho */ }
  }, [vals, chaveRascunho]);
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
  // entra recolhido; abre quando você clicar
  const fechado = aberto != null ? !aberto : true;
  const padraoAtual = valorDe("padrao_acabamento", "padrao_acabamento");
  // tipo de edificação e usos na tela (o que está marcado agora, ou a sugestão)
  const vivo = (id) => (Object.prototype.hasOwnProperty.call(vals, id) ? vals[id] : dpValor(C, id));
  const tipoSugerido = dpSugerirTipo(C, montado.unidades);
  const tipoAtual = vivo("tipo_edificacao") || tipoSugerido;
  const usosVivos = dpUsos(vivo, C, montado.unidades);
  const decisoesVivas = (DP_DECISOES[modeloId] || []).filter((d) => (!d.soNaoResidencial || !dpSoResidencial(usosVivos)) && !(d.soNaoGalpao && tipoAtual === "galpoes"))
    .map((d) => P.decisoes.find((x) => x.id === d.id) || { ...d, ok: dpTem(d.padrao) });
  const ppSugerido = dpSugerirProjetoPadrao(C, montado.unidades, padraoAtual, tipoAtual);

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
  // ── memorial por escolhas: as escolhas ficam na ficha (memorial_escolhas) e cada uma reescreve o texto do item
  const escSalvas = dpLerEscolhas(((((doc.fichas || {})[item.id]) || {}).campos || {}).memorial_escolhas);
  const esc = Object.prototype.hasOwnProperty.call(vals, "memorial_escolhas") ? dpLerEscolhas(vals.memorial_escolhas) : escSalvas;
  const ctxMem = { pav: Number(String(dpValor(C, "numero_pavimentos") || "").replace(",", ".")) || 1, escada: dpValor(C, "tem_escada") === "sim", tipo: tipoAtual };
  // galpões têm o seu catálogo de opções (as escolhas ficam guardadas por item, sem misturar)
  const galpao = tipoAtual === "galpoes", CATALOGO = galpao ? DP_MEM_GALPAO : DP_MEM;
  // textos que dependem de outro item: a impermeabilização segue a fundação; a pintura, as esquadrias e a cobertura
  const DEPENDE = { fundacoes: ["impermeabilizacao"], esquadrias: ["pintura"], cobertura: ["pintura"], g_estrutura: ["g_pintura"], g_cobertura: ["g_pintura"], g_esquadrias: ["g_pintura"] };
  const lidoDe = (id) => {
    const c = leitura && leitura.campos; if (!c) return "";
    const x = Array.isArray(c) ? c.find((y) => y && y.id === id) : c[id];
    return x && dpTem(x.valor) ? String(x.valor).trim().replace(/[\s.;,]+$/, "") : "";
  };
  const aplicarEscolhas = (novo, itens0) => {
    const itens = [...new Set([...itens0, ...itens0.flatMap((k) => (DEPENDE[k] || []).filter((d) => novo[d]))])];
    const txt = dpMontarMemorial(novo, ctxMem);
    // esquadrias: com o texto lido do projeto (medidas da tabela), muda só o material e o vidro
    if (!galpao && lidoDe("md_esquadrias") && novo.esquadrias && (novo.esquadrias.material || novo.esquadrias.vidro)) txt.md_esquadrias = dpTrocarMaterialEsquadria(lidoDe("md_esquadrias"), novo.esquadrias);
    setVals((x) => {
      const n = { ...x, memorial_escolhas: JSON.stringify(novo) };
      CATALOGO.filter((it) => itens.includes(it.k)).forEach((it) => it.ids.forEach((id) => { if (id in txt) n[id] = txt[id]; }));
      // a escada e o forro só saem nas peças com tem_escada / tem_forro
      if (itens.includes("lajes") && txt.md_escada) n.tem_escada = "sim";
      if ((itens.includes("forro") || itens.includes("g_forro")) && txt.md_forro) n.tem_forro = "sim";
      if (itens.includes("g_mezanino")) n.tem_escada = txt.md_laje_piso ? "sim" : "nao";
      return n;
    });
    setAviso("");
  };
  const escolher = (itemK, grupo, v, varios) => {
    const atual = esc[itemK] || {};
    const l = Array.isArray(atual[grupo]) ? atual[grupo] : atual[grupo] ? [atual[grupo]] : [];   // uma escolha antiga única vira lista
    const nv = varios ? (l.includes(v) ? l.filter((x) => x !== v) : [...l, v]) : (atual[grupo] === v ? "" : v);
    aplicarEscolhas({ ...esc, [itemK]: { ...atual, [grupo]: nv } }, [itemK]);
  };
  const mudarExcecao = (itemK, campo, v) => {
    const atual = esc[itemK] || {}, ex = { ...(atual.excecao || {}) };
    ex[campo] = campo === "material" && ex.material === v ? "" : v;
    aplicarEscolhas({ ...esc, [itemK]: { ...atual, excecao: ex } }, [itemK]);
  };
  const chavePadrao = galpao ? "md_escolhas_galpoes" : `md_escolhas_${String(padraoAtual || "Baixo").toLowerCase()}`;
  const padraoDoEscritorio = memPadrao && memPadrao[chavePadrao] ? dpLerEscolhas(memPadrao[chavePadrao]) : null;
  const preMarcar = () => aplicarEscolhas({ ...esc, ...JSON.parse(JSON.stringify(padraoDoEscritorio || (galpao ? DP_MEM_PADRAO_GALPAO : DP_MEM_PADRAO[padraoAtual] || DP_MEM_PADRAO.Baixo))) }, CATALOGO.map((i) => i.k));
  const [maisOpcoes, setMaisOpcoes] = useState({});
  const guardarPadrao = async () => {
    // guarda as escolhas para o padrão de acabamento atual, mantendo as dos outros padrões
    const m = {}; Object.entries(memPadrao || {}).forEach(([k, v]) => { if (/^md_/.test(k) && typeof v === "string") m[k] = v; });
    m[chavePadrao] = JSON.stringify(esc);
    try { const r = await api.escritorio.memorialPadrao(m); setMemPadrao((r && (r.data || r).memorialPadrao) || m); setAviso(`Escolhas guardadas como padrão do escritório (${padraoAtual || "Baixo"}).`); }
    catch (e) { setErro((e && e.message) || "Não consegui guardar o padrão."); }
  };
  const gravar = async () => {
    // tudo o que o formulário mostra vai junto (os padrões e as sugestões também)
    const tudo = {};
    decisoesVivas.forEach((d) => {
      if (d.id === "tipo_edificacao") { tudo[d.id] = tipoAtual; return; }
      if (d.id === "destinacao_usos") { tudo[d.id] = usosVivos.join(","); tudo.destinacao_empreendimento = dpDestinacaoDosUsos(usosVivos); if (tipoAtual === "galpoes") tudo.padrao_acabamento = "Normal"; return; }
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
      setVals({}); setRecuperado(false); setAviso("Dados gravados.");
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
  const custoVivo = (modeloId === "incorporacao" || modeloId === "instituicao") ? dpCustoDaObra(montado, modeloId, cubNaTela) : 0;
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
      const pp = dpProjetoPadraoComPadrao(valorDe("projeto_padrao_nbr", "projeto_padrao_nbr", null, ppSugerido), v, dpSugerirProjetoPadrao(C, montado.unidades, v, tipoAtual));
      setVals((x) => ({ ...x, padrao_acabamento: v, ...(pp ? { projeto_padrao_nbr: pp } : {}) })); setAviso("");
      if (pp) buscarCub(pp);
    });
    if (d.id === "tipo_edificacao") return (
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        {opcoes(k, DP_TIPO_EDIF, tipoAtual, (v) => {
          // trocar o tipo troca o projeto-padrão e já busca o CUB (galpão: GI, padrão único)
          const pp = dpSugerirProjetoPadrao(C, montado.unidades, padraoAtual, v);
          setVals((x) => ({ ...x, [k]: v, ...(pp ? { projeto_padrao_nbr: pp } : {}) })); setAviso("");
          if (pp) buscarCub(pp);
        })}
        {!dpTem(vivo(k)) && tipoSugerido && <span style={{ fontSize: 11.5, color: cinza }}>sugerido pelo projeto</span>}
      </div>
    );
    if (d.tipo === "usos") {
      const texto = (() => { const TX = { residencial: ["residencial"], comercial: ["comercial", "de prestação de serviços"], armazenagem: ["de armazenagem", "de logística"], industrial: ["industrial"] };
        const l = usosVivos.flatMap((u) => TX[u] || [u]); return l.length > 1 ? `${l.slice(0, -1).join(", ")} e ${l[l.length - 1]}` : l.join(""); })();
      return (
        <div style={{ display: "grid", gap: 4 }}>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {DP_USOS.map(([v, r]) => { const on = usosVivos.includes(v);
              return <button key={v} type="button" data-vk-dp-uso={v} aria-pressed={on} disabled={!pode || (on && usosVivos.length === 1)}
                onClick={() => muda(k, DP_USOS.map(([x]) => x).filter((x) => (x === v ? !on : usosVivos.includes(x))).join(","))}
                style={{ ...btn, height: 30, fontWeight: on ? 700 : 500, background: on ? "#0474f4" : "#fff", borderColor: on ? "#0474f4" : "rgba(38,36,33,0.18)", color: on ? "#fff" : "#111827" }}>{r}</button>; })}
          </div>
          {(() => {
            const L = leitura && leitura.campos, x = L ? (Array.isArray(L) ? L.find((y) => y && y.id === "destinacao_empreendimento") : L.destinacao_empreendimento) : null;
            if (!x || !dpTem(x.valor) || !dpConflitoUso(x.valor, usosVivos)) return null;
            const onde = { alvara: "O alvará", projeto: "O projeto aprovado" }[x.fonte] || "Os documentos";
            return <span data-vk-dp-uso-conflito="1" style={{ fontSize: 11.5, color: "#b91c1c" }}>! {onde} indica uso {String(x.valor).toLowerCase()}: a convenção precisa da mesma categoria de uso aprovada, senão o cartório pode exigir. Confira com a prefeitura antes de gerar.</span>;
          })()}
          <span data-vk-dp-uso-texto="1" style={{ fontSize: 11.5, color: cinza }}>Na convenção: finalidade {dpSoResidencial(usosVivos) ? "exclusivamente residencial" : texto}{dpSoResidencial(usosVivos) ? "" : "; cada unidade tira as suas licenças, conforme o zoneamento"}</span>
        </div>
      );
    }
    if (d.opcoes) return opcoes(k, d.opcoes, valorDe(k, k, null, d.padrao));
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
    ? <textarea data-vk-dp-campo={k} rows={Math.min(9, Math.max(2, Math.ceil(String(valorDe(k, id, unidade) || "").length / (isMobile ? 34 : 105))))} style={{ ...inp, height: "auto", padding: "6px 10px", lineHeight: 1.45, resize: "vertical" }} placeholder="Digite" value={valorDe(k, id, unidade)} disabled={!pode} onChange={(e) => muda(k, e.target.value)} />
    : <input data-vk-dp-campo={k} style={inp} placeholder="Digite" value={valorDe(k, id, unidade)} disabled={!pode} onChange={(e) => muda(k, e.target.value)} />;
  const secao = (titulo, sub) => <div style={{ fontSize: 12, fontWeight: 700, color: "#374151", marginTop: 10, textTransform: "uppercase", letterSpacing: 0.3 }}>{titulo}{sub ? <span style={{ fontWeight: 400, textTransform: "none", color: cinza }}> · {sub}</span> : null}</div>;
  const mudou = Object.keys(vals).some((k) => k !== "__carencia");

  return (
    <div data-vk-dp={item.id} style={{ border: "1px solid #d6e4fb", background: "#eef5ff", borderRadius: 10, padding: "8px 12px" }}>
      <button type="button" data-vk-dp-abrir="1" onClick={() => setAberto(fechado)}
        style={{ background: "none", border: "none", padding: 0, width: "100%", display: "flex", justifyContent: "space-between", gap: 8, cursor: "pointer", fontFamily: "inherit", textAlign: "left" }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: "#111827", whiteSpace: "nowrap" }}>Dados para as peças</span>
        <span data-vk-dp-contagem="1" style={{ fontSize: 12, color: P.completo ? "#047857" : "#6b7280", textAlign: "right" }}>{P.completo ? "Completo" : [`Decisões ${P.decisoesOk} de ${P.decisoes.length}`, P.memorial.length ? `Memorial ${P.memorialOk} de ${P.memorial.length}` : "",
          P.qualificacao.length ? `Qualificação ${P.qualificacao.length - P.qualFaltam} de ${P.qualificacao.length}` : "",
          P.textos.length ? `Textos ${P.textos.length - P.textosFaltam} de ${P.textos.length}` : "",
          P.faltam.length ? `${P.faltam.length} ${P.faltam.length === 1 ? "dado" : "dados"} a completar` : "", P.duvidas.length ? `${P.duvidas.length} ${P.duvidas.length === 1 ? "dúvida" : "dúvidas"}` : ""].filter(Boolean).join(" · ")} {fechado ? "▸" : "▾"}</span>
      </button>
      {!fechado && (
        <div style={{ marginTop: 4 }}>
          {!leitura && <div style={{ fontSize: 12, color: cinza, margin: "4px 0" }}>Depois da leitura dos documentos aparecem aqui também os dados que eles não trazem.</div>}
          {secao("Decisões do escritório")}
          {decisoesVivas.map((d) => (
            <div key={d.id} data-vk-dp-decisao={d.id} style={linha}>
              {rotulo(d.rotulo, okNaTela(d), ajudaDe(d.id, d.ajuda))}
              {ajudaNoCelular(d.id, d.ajuda)}
              {campoDecisao(d)}
            </div>
          ))}
          {P.qualificacao.length > 0 && (() => {
            // qualificação do incorporador: vem da matrícula e dos documentos pessoais, para conferir e completar
            const tipo = dpValor(C, "pessoa_tipo"), pj = tipo === "pessoa_juridica";
            const cru = (id) => (Object.prototype.hasOwnProperty.call(vals, id) ? vals[id] : dpValor(C, id));
            const ec = dpCodigoEstadoCivil(cru("pessoa_estado_civil"));
            const ids = dpQualificacaoIds(C, ec);
            // confirmado: digitado/confirmado agora ou já gravado; o que veio de documento antigo espera o "Confirmar"
            const qDe = (id) => P.qualificacao.find((x) => x.id === id) || dpOrigemQual(C, leitura, id);
            const okQ = (id) => dpTem(cru(id)) && (Object.prototype.hasOwnProperty.call(vals, id) || !qDe(id).confirmar);
            const pend = ids.filter((id) => !okQ(id)).length;
            const dataCompra = (() => { const m = /,\s*de\s+(.+)$/.exec(String(dpValor(C, "registro_aquisicao") || "")); return m ? m[1] : ""; })();
            const rotQ = { pessoa_cpf_cnpj: pj ? "CNPJ" : "CPF", pessoa_feminino: "Gênero (concordância nas peças)", pessoa_endereco: pj ? "Endereço da sede" : "Endereço residencial", pessoa_rg: "RG e órgão expedidor" };
            const endereco = () => {
              const k = "pessoa_endereco", p = vals.__end || dpEnderecoPartes(valorDe(k, k));
              const poe = (c, v) => { const np = { ...p, [c]: v }; setVals((x) => ({ ...x, __end: np, [k]: dpEnderecoTexto(np) })); setAviso(""); };
              return (
                <div data-vk-dp-endereco="1" style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr 84px" : "2fr 70px 1.2fr 1.7fr 112px", gap: 6 }}>
                  {[["logradouro", "Rua / avenida"], ["numero", "Nº"], ["bairro", "Bairro"], ["cidade", "Cidade/UF"], ["cep", "CEP"]].map(([c, ph]) => (
                    <input key={c} data-vk-dp-end={c} style={{ ...inp, ...(isMobile && c === "bairro" ? { gridColumn: "1 / -1" } : {}) }} placeholder={ph} value={p[c] || ""} disabled={!pode} onChange={(e) => poe(c, e.target.value)} />
                  ))}
                </div>
              );
            };
            const campo = (id) => {
              if (id === "pessoa_feminino") return opcoes(id, [["sim", "Feminino"], ["nao", "Masculino"]], cru(id) === true ? "sim" : String(cru(id) || ""));
              if (id === "pessoa_estado_civil") return opcoes(id, DP_ESTADO_CIVIL, ec);
              if (id === "pessoa_regime_bens") return opcoes(id, DP_REGIME_BENS, String(cru(id) || ""));
              if (id === "pessoa_endereco") return endereco();
              return campoLivre(id, id);
            };
            return (
              <>
                {secao(pj ? "Qualificação da incorporadora" : "Qualificação do incorporador", pend ? `faltam ${pend}` : "completa")}
                <div style={{ fontSize: 12.5, color: "#111827", margin: "4px 0 0" }}><b>{dpValor(C, "pessoa_nome") || "Titular"}</b> · {pj ? "pessoa jurídica" : "pessoa física"}</div>
                <div style={{ fontSize: 11.5, color: cinza, margin: "2px 0 4px" }}>Vem da matrícula (como estava na data da aquisição) e dos documentos {pj ? "da empresa" : "pessoais"}: confira se {pj ? "a sede e o representante" : "o endereço, o estado civil e a profissão"} ainda valem.</div>
                {ids.map((id) => {
                  const q = qDe(id), tocado = Object.prototype.hasOwnProperty.call(vals, id);
                  const origem = tocado ? "" : q.origem === "da matrícula" && dataCompra ? `da matrícula (situação em ${dataCompra})` : q.origem;
                  const pedeConfirmar = pode && !tocado && dpTem(cru(id)) && q.confirmar;
                  const nota = [origem && origem !== "confirmado" ? origem : "", q && q.duvida ? "li com dúvida" : "", pedeConfirmar ? "confirme se ainda vale" : ""].filter(Boolean).join(" · ");
                  return (
                    <div key={id} data-vk-dp-qual={id} style={linha}>
                      <span>{rotulo(rotQ[id] || rot[id] || id, okQ(id))}
                        {nota && <span data-vk-dp-qual-origem={id} style={{ display: "block", fontSize: 11, color: cinza, paddingLeft: 18 }}>{nota}</span>}
                      </span>
                      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: isMobile ? "wrap" : "nowrap", minWidth: 0 }}>
                        <div style={{ flex: 1, minWidth: 0 }}>{campo(id)}</div>
                        {pedeConfirmar && <button type="button" data-vk-dp-confirmar={id} style={{ ...btn, height: 30, color: "#0474f4", borderColor: "#0474f4" }}
                          onClick={() => muda(id, id === "pessoa_estado_civil" ? ec : cru(id))}>Confirmar</button>}
                      </div>
                    </div>
                  );
                })}
              </>
            );
          })()}
          {P.textos.length > 0 && (() => {
            // textos longos lidos: conferir, corrigir aqui (vale para todas as peças) e confirmar
            const lidoDoTexto = (id, unidade) => {
              const L = leitura || {};
              if (!unidade) { const c = L.campos; const x = c ? (Array.isArray(c) ? c.find((y) => y && y.id === id) : c[id]) : null; return x && dpTem(x.valor) ? String(x.valor) : ""; }
              const ch = (n) => (typeof fcChave === "function" ? fcChave(n) : dpNorm(n));
              const u = (L.unidades || []).find((y) => ch(y.designacao) === ch(unidade)); const cs = u && u.campos;
              const x = cs ? (Array.isArray(cs) ? cs.find((y) => y && y.id === id) : cs[id]) : null; return x && dpTem(x.valor) ? String(x.valor) : "";
            };
            const pend = P.textos.filter((t) => !t.ok && !Object.prototype.hasOwnProperty.call(vals, dpChave(t.id, t.unidade))).length;
            return (
              <>
                {secao("Textos lidos dos documentos", pend ? `confira · faltam ${pend}` : "conferidos")}
                <div style={{ fontSize: 11.5, color: cinza, margin: "2px 0 4px" }}>A correção feita aqui vale para todas as peças onde o texto aparece.</div>
                {P.textos.map((t) => {
                  const k = dpChave(t.id, t.unidade), tocado = Object.prototype.hasOwnProperty.call(vals, k), lido = lidoDoTexto(t.id, t.unidade);
                  const atual = String(valorDe(k, t.id, t.unidade) || "");
                  const docLido = !t.unidade && leitura && leitura.campos ? ((Array.isArray(leitura.campos) ? leitura.campos.find((y) => y && y.id === t.id) : leitura.campos[t.id]) || {}).fonte : (t.unidade ? "projeto" : "");
                  const nota = [t.ok && !tocado ? "conferido" : DP_ORIGEM[docLido] || (t.fonte === "lido" || t.fonte === "lido_media" ? "lido dos documentos" : ""), t.pecas.length ? `usado em: ${t.pecas.join(", ")}` : ""].filter(Boolean).join(" · ");
                  return (
                    <div key={k} data-vk-dp-texto={k} style={{ ...linha, alignItems: "start" }}>
                      <span style={{ paddingTop: 4 }}>{rotulo(`${t.unidade ? `${t.unidade} — ` : ""}${t.rotulo}`, t.ok || tocado)}
                        {nota && <span style={{ display: "block", fontSize: 11, color: cinza, paddingLeft: 18 }}>{nota}</span>}</span>
                      <div style={{ display: "grid", gap: 4, minWidth: 0 }}>
                        {campoLivre(k, t.id, t.unidade)}
                        {pode && (
                          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                            {!t.ok && !tocado && <button type="button" data-vk-dp-texto-confirmar={k} style={{ ...btn, height: 28, color: "#0474f4", borderColor: "#0474f4" }} onClick={() => muda(k, atual)}>Confirmar</button>}
                            {lido && tocado && atual.trim() !== lido.trim() && <button type="button" data-vk-dp-texto-original={k} onClick={() => muda(k, lido)}
                              style={{ background: "none", border: "none", padding: 0, color: "#0474f4", fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>voltar ao texto lido</button>}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </>
            );
          })()}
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
              <div style={{ fontSize: 12, color: cinza, margin: "2px 0 4px" }}>Escolha as opções de cada item; o VICKE escreve o texto, que você ainda pode ajustar.</div>
              {pode && (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "4px 0" }}>
                  <button type="button" data-vk-dp-memorial-padrao="1" style={btn} onClick={preMarcar}>{padraoDoEscritorio ? `Marcar o padrão do escritório (${galpao ? "galpões" : padraoAtual || "Baixo"})` : galpao ? "Marcar o típico de galpão" : `Marcar o típico do padrão ${padraoAtual || "Baixo"}`}</button>
                  <button type="button" data-vk-dp-memorial-guardar="1" style={btn} onClick={guardarPadrao}>Guardar como padrão do escritório</button>
                </div>
              )}
              {(() => {
                const ids = new Set(P.memorial.map((m) => m.id));
                const itens = CATALOGO.filter((it) => (!it.quando || it.quando(ctxMem)) && (galpao || it.ids.some((id) => ids.has(id) || id === "md_fechamento")));
                const cobertos = new Set(itens.flatMap((it) => it.ids));
                const chip = (on, onClick, txt, key, extra) => <button key={key} type="button" {...extra} aria-pressed={on} disabled={!pode} onClick={onClick}
                  style={{ ...btn, height: 28, padding: "0 10px", fontSize: 12, fontWeight: on ? 700 : 500, background: on ? "#0474f4" : "#fff", borderColor: on ? "#0474f4" : "rgba(38,36,33,0.18)", color: on ? "#fff" : "#111827" }}>{txt}</button>;
                const nomeTexto = { md_fechamento: "Fechamento e paredes", md_laje_piso: galpao ? "Mezanino" : "Laje de piso", md_escada: "Escada", md_estrutura: "Estrutura" };
                return (
                  <>
                    {itens.map((it) => {
                      const e = esc[it.k] || {};
                      const visiveis = galpao ? it.ids.filter((id) => id !== "md_laje_piso" || (e.tipo && e.tipo !== "nao") || dpTem(valorDe(id, id)))
                        : it.ids.filter((id) => ids.has(id) || (id === "md_fechamento" && (e.sistema === "concreto" || dpTem(valorDe(id, id)))));
                      const ok = visiveis.every((id) => dpTem(valorDe(id, id)));
                      const temRara = it.grupos.some((g) => g.op.some((o) => o[2]));
                      return (
                        <div key={it.k} data-vk-dp-mem={it.k} style={{ ...linha, alignItems: "start", borderTop: "1px solid rgba(4,116,244,0.12)", padding: "8px 0" }}>
                          <div style={{ paddingTop: 4 }}>{rotulo(it.rotulo, ok)}
                            {temRara && <button type="button" data-vk-dp-mem-mais={it.k} onClick={() => setMaisOpcoes((x) => ({ ...x, [it.k]: !x[it.k] }))}
                              style={{ display: "block", background: "none", border: "none", padding: "2px 0 0 18px", color: "#0474f4", fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>{maisOpcoes[it.k] ? "menos opções" : "mais opções"}</button>}
                          </div>
                          <div style={{ display: "grid", gap: 6, minWidth: 0 }}>
                            {it.grupos.filter((g) => !g.quando || g.quando(e, ctxMem)).map((g) => {
                              const ops = g.op.filter((o) => !o[2] || maisOpcoes[it.k] || (g.varios ? [].concat(e[g.k] || []).includes(o[0]) : e[g.k] === o[0] || (g.tipo === "excecao" && (e.excecao || {}).material === o[0])));
                              return (
                                <div key={g.k} data-vk-dp-mem-grupo={`${it.k}.${g.k}`} style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                                  {g.rotulo && <span style={{ fontSize: 12, color: cinza, minWidth: isMobile ? "100%" : 78 }}>{g.rotulo}</span>}
                                  {g.tipo === "excecao" ? (
                                    <>
                                      <input data-vk-dp-mem-excecao={it.k} style={{ ...inp, height: 28, width: isMobile ? "100%" : 200 }} placeholder="Digite os ambientes" value={(e.excecao || {}).ambientes || ""} disabled={!pode}
                                        onChange={(ev) => mudarExcecao(it.k, "ambientes", ev.target.value)} />
                                      {ops.map(([v, r]) => chip((e.excecao || {}).material === v, () => mudarExcecao(it.k, "material", v), r, v, { "data-vk-dp-mem-op": `${it.k}.${g.k}=${v}` }))}
                                    </>
                                  ) : ops.map(([v, r]) => chip(g.varios ? [].concat(e[g.k] || []).includes(v) : e[g.k] === v, () => escolher(it.k, g.k, v, g.varios), r, v, { "data-vk-dp-mem-op": `${it.k}.${g.k}=${v}` }))}
                                </div>
                              );
                            })}
                            {visiveis.map((id) => (
                              <div key={id} data-vk-dp-memorial={id}>
                                {visiveis.length > 1 && <div style={{ fontSize: 11.5, color: cinza, margin: "2px 0" }}>{nomeTexto[id] || id}</div>}
                                {campoLivre(id, id)}
                                {pode && lidoDe(id) && String(valorDe(id, id) || "").trim().replace(/[\s.;,]+$/, "") !== lidoDe(id) && (
                                  <button type="button" data-vk-dp-mem-original={id} onClick={() => muda(id, lidoDe(id))}
                                    style={{ background: "none", border: "none", padding: "3px 0 0", color: "#0474f4", fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>voltar à descrição do projeto</button>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                    {P.memorial.filter((m) => !cobertos.has(m.id)).map((m) => (
                      <div key={m.id} data-vk-dp-memorial={m.id} style={linha}>
                        {rotulo(m.rotulo, m.ok || dpTem(vals[m.id]))}
                        {campoLivre(m.id, m.id)}
                      </div>
                    ))}
                  </>
                );
              })()}
            </>
          )}
          {erro && <div style={{ fontSize: 12, color: "#b91c1c", marginTop: 6 }}>{erro}</div>}
          {aviso && <div style={{ fontSize: 12, color: "#047857", marginTop: 6 }}>{aviso}</div>}
          {pode && (
            // fica preso no rodapé da tela enquanto houver alteração: dá para gravar no meio do preenchimento
            <div data-vk-dp-rodape="1" style={{ position: mudou ? "sticky" : "static", bottom: 0, zIndex: 5, display: "flex", gap: 8, justifyContent: "flex-end", alignItems: "center", flexWrap: "wrap", marginTop: 10,
              ...(mudou ? { background: "#eef5ff", borderTop: "1px solid #d6e4fb", padding: "8px 0", boxShadow: "0 -6px 12px -10px rgba(17,24,39,0.25)" } : {}) }}>
              {mudou && <span data-vk-dp-pendente="1" style={{ fontSize: 12, color: cinza, marginRight: "auto" }}>{recuperado ? "Preenchimento recuperado, ainda não gravado" : "Alterações ainda não gravadas"}</span>}
              <button type="button" data-vk-dp-cancelar="1" style={btn} disabled={salvando || !mudou} onClick={() => { setVals({}); setRecuperado(false); setErro(""); setAviso(""); }}>{recuperado ? "Descartar" : "Cancelar"}</button>
              <button type="button" data-vk-dp-gravar="1" style={btnP} disabled={salvando} onClick={gravar}>{salvando ? "Gravando…" : mudou ? "Gravar o que já preenchi" : "Gravar dados"}</button>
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
