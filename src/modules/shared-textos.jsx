// ═══════════════════════════════════════════════════════════════
// SHARED-TEXTOS — defaults e helpers compartilhados de texto da proposta
// ═══════════════════════════════════════════════════════════════
// Lugar único pros textos padrão que aparecem na proposta (escopo das
// etapas, serviços não inclusos, prazos, termo de aceite) + helpers que
// formatam/parseiam esses textos.
//
// Antes da Fase 5 essas constantes/funções estavam duplicadas em 3
// lugares (modelo-padrao.jsx, resultado-pdf.jsx, template-edicao.jsx).
// Agora o template lê daqui, o modelo-padrao lê daqui (no fallback) e
// cada novo modelo de orçamento lê daqui.
//
// Posicionamento no combine.js: ANTES de modelo-padrao.jsx e
// template-edicao.jsx (consts precisam estar definidas em ordem).
//
// Observação sobre PDF: resultado-pdf.jsx ainda mantém suas próprias
// cópias por enquanto — o backend renderiza PDF via SSR/Puppeteer e
// alterações ali precisam ir junto. Migração desse arquivo fica pra
// uma próxima fase.
// ═══════════════════════════════════════════════════════════════

// ─── Defaults estruturados ───────────────────────────────────

const TXT_DEFAULT_ESCOPO_ETAPAS = [
  {
    titulo: "1. Estudo Preliminar",
    objetivo: "Desenvolver o conceito arquitetônico inicial, organizando os ambientes, a implantação e a linguagem estética do projeto.",
    itens: [
      "Reunião de briefing e entendimento das necessidades do cliente",
      "Definição do programa de necessidades",
      "Estudo de implantação da edificação no terreno",
      "Desenvolvimento da concepção arquitetônica inicial",
      "Definição preliminar de: layout, fluxos, volumetria, setorização e linguagem estética",
      "Compatibilização entre funcionalidade, conforto, estética e viabilidade construtiva",
      "Ajustes conforme alinhamento com o cliente",
    ],
    entregaveis: [
      "Planta baixa preliminar",
      "Estudo volumétrico / fachada conceitual",
      "Implantação inicial",
      "Imagens, croquis ou perspectivas conceituais",
      "Apresentação para validação do conceito arquitetônico",
    ],
    obs: "É nesta etapa que o projeto ganha forma. O estudo preliminar define a essência da proposta e orienta todas as fases seguintes.",
  },
  {
    titulo: "2. Aprovação na Prefeitura",
    objetivo: "Adequar e preparar o projeto arquitetônico para protocolo e aprovação junto aos órgãos públicos competentes.",
    itens: [
      "Adequação do projeto às exigências legais e urbanísticas do município",
      "Elaboração dos desenhos técnicos exigidos para aprovação",
      "Montagem da documentação técnica necessária ao processo",
      "Inserção de informações obrigatórias conforme normas municipais",
      "Preparação de pranchas, quadros de áreas e demais peças gráficas",
      "Apoio técnico durante o processo de aprovação",
      "Atendimento a eventuais comunique-se ou exigências técnicas da prefeitura",
    ],
    entregaveis: [
      "Projeto legal para aprovação",
      "Plantas, cortes, fachadas e implantação conforme exigência municipal",
      "Quadros de áreas",
      "Arquivos e documentação técnica para protocolo",
    ],
    obs: "Não inclusos nesta etapa: taxas municipais, emolumentos, ART/RRT, despesas de deslocamento, levantamentos complementares, certidões e exigências extraordinárias de órgãos externos, salvo se expressamente previsto.",
  },
  {
    titulo: "3. Projeto Executivo",
    objetivo: "Desenvolver o projeto arquitetônico em nível detalhado para execução da obra, fornecendo todas as informações necessárias para construção com precisão.",
    itens: [
      "Desenvolvimento técnico completo do projeto aprovado",
      "Detalhamento arquitetônico para obra",
      "Definição precisa de: dimensões, níveis, cotas, eixos, paginações, esquadrias, acabamentos e elementos construtivos",
      "Elaboração de desenhos técnicos executivos",
      "Compatibilização arquitetônica com premissas de obra",
      "Apoio técnico para leitura e entendimento do projeto pela equipe executora",
    ],
    entregaveis: [
      "Planta baixa executiva",
      "Planta de locação e implantação",
      "Planta de cobertura",
      "Cortes e fachadas executivos",
      "Planta de layout e pontos arquitetônicos",
      "Planta de esquadrias e pisos",
      "Detalhamentos construtivos",
      "Quadro de esquadrias e quadro de áreas final",
    ],
    obs: "É a etapa que transforma a ideia em construção real. Um bom projeto executivo reduz improvisos, retrabalhos e falhas de execução na obra.",
  },
];

const TXT_DEFAULT_NAO_INCLUSOS = [
  "Taxas municipais, emolumentos e registros (CAU/Prefeitura)",
  "Despesas de deslocamento",
  "Impostos",
  "Projetos de climatização",
  "Projeto de prevenção de incêndio",
  "Projeto de automação",
  "Projeto de paisagismo",
  "Projeto de interiores",
  "Projeto de Marcenaria (Móveis internos)",
  "Projeto estrutural de estruturas metálicas",
  "Projeto estrutural para muros de contenção (arrimo) acima de 1 m de altura",
  "Sondagem e Planialtimétrico do terreno",
  "Acompanhamento semanal de obra",
  "Gestão e execução de obra",
  "Vistoria para Caixa Econômica Federal",
  "RRT de Execução de obra",
];

const TXT_DEFAULT_PRAZO = [
  "Prazo estimado para entrega do Projeto Arquitetônico: 30 dias úteis após contratação.",
  "Prazo estimado para entrega dos Projetos de Engenharia: 30 dias úteis após aprovação na prefeitura.",
];

// ─── Projeto de Marcenaria ───────────────────────────────────
// Entra no escopo quando a marcenaria faz parte da proposta — sozinha ou
// junto da arquitetura/engenharia. Valor: 60% da arquitetura calculada
// (orcPrecoMarcenaria, em orcamento-teste.jsx).
const TXT_DEFAULT_ESCOPO_MARCENARIA = {
  titulo: "Projeto de Marcenaria",
  objetivo: "Desenvolver o projeto dos móveis planejados dos ambientes, definindo composição interna, materiais, cores, acabamentos e iluminação, com o detalhamento executivo necessário para orçamento, fabricação e instalação pela marcenaria.",
  itens: [
    "Levantamento das necessidades de uso e armazenamento de cada ambiente",
    "Definição do layout e da composição interna dos móveis: portas, gavetas, prateleiras, nichos, cabideiros e divisórias",
    "Especificação dos materiais e cores da marcenaria: MDF, laminados, lâminas de madeira, laca, vidros e espelhos",
    "Especificação das ferragens: dobradiças, corrediças, puxadores e sistemas de abertura",
    "Definição do tipo de pedra das bancadas e do revestimento das paredes junto aos móveis",
    "Projeto de iluminação da marcenaria: fitas e perfis de LED, spots e pontos elétricos necessários",
    "Compatibilização com os projetos de arquitetura, elétrico e hidrossanitário",
    "Ajustes conforme alinhamento com o cliente",
  ],
  entregaveis: [
    "Planta de layout da marcenaria por ambiente",
    "Vistas e elevações cotadas de cada móvel",
    "Cortes e detalhes construtivos",
    "Quantitativo por móvel: portas, gavetas, prateleiras e ferragens",
    "Memorial de materiais, cores, acabamentos, pedras e revestimentos",
    "Planta de pontos elétricos e de iluminação da marcenaria",
    "Imagens 3D dos ambientes",
  ],
  obs: "O projeto executivo de marcenaria permite orçar com mais de uma marcenaria sobre a mesma base e reduz erros de fabricação e de instalação. Não inclui a fabricação nem a instalação dos móveis.",
};

const TXT_PRAZO_MARCENARIA = "Prazo estimado para entrega do Projeto de Marcenaria: 30 dias úteis após contratação.";
// Com o arquitetônico na mesma proposta, a marcenaria depende dele aprovado.
const TXT_PRAZO_MARCENARIA_COM_ARQ = "Projeto de Marcenaria: iniciado somente após a aprovação do projeto arquitetônico, com entrega em 30 dias úteis a partir dessa aprovação. Em construção nova, o prazo pode ser definido ao longo da obra, conforme o andamento da construção.";
function txtPrazoMarcenaria(incluiArq) {
  return incluiArq ? TXT_PRAZO_MARCENARIA_COM_ARQ : TXT_PRAZO_MARCENARIA;
}

// ─── Serviços diversos (botão "Diversos" do orçamento) ──────
// Serviços avulsos que entram na proposta sozinhos ou junto do projeto.
// Valor digitado na hora (sem imposto); o descritivo abaixo é o padrão e
// pode ser ajustado no orçamento. `frase` é como o serviço entra na frase
// de abertura do escopo; `prazo`, a linha dele em "Prazos".
const TXT_SERVICOS_DIVERSOS = [
  {
    id: "incorporacao",
    nome: "Incorporação de Condomínio",
    frase: "a incorporação imobiliária do condomínio",
    objetivo: "Preparar e registrar a incorporação imobiliária do empreendimento no Registro de Imóveis (art. 32 da Lei 4.591/64), permitindo a comercialização das unidades autônomas ainda durante a construção.",
    itens: [
      "Análise da documentação do terreno, do incorporador e do projeto aprovado",
      "Cálculo das áreas e das frações ideais conforme a ABNT NBR 12721 (Quadros I a VIII)",
      "Avaliação do custo global da obra e do custo de cada unidade, com base no CUB",
      "Elaboração do memorial descritivo das unidades autônomas e das áreas comuns",
      "Minuta da convenção de condomínio",
      "Montagem do processo com os documentos e certidões exigidos pela Lei 4.591/64",
      "Protocolo no Registro de Imóveis e acompanhamento até o registro",
      "Atendimento às exigências (notas devolutivas) do cartório",
    ],
    entregaveis: [
      "Quadros de áreas da NBR 12721 com responsabilidade técnica",
      "Memorial descritivo de incorporação",
      "Minuta da convenção de condomínio",
      "Processo completo protocolado no Registro de Imóveis",
      "Incorporação registrada na matrícula do imóvel",
    ],
    obs: "Não inclui emolumentos e taxas do Registro de Imóveis, custas de certidões nem honorários advocatícios, quando necessários.",
    prazo: "Incorporação de Condomínio: protocolo no Registro de Imóveis em até 30 dias úteis após o recebimento de toda a documentação; o registro segue o prazo do cartório.",
  },
  {
    id: "instituicao",
    nome: "Instituição de Condomínio",
    frase: "a instituição do condomínio",
    objetivo: "Registrar a instituição e a especificação do condomínio da edificação concluída, com a abertura de uma matrícula para cada unidade autônoma.",
    itens: [
      "Análise da matrícula, do habite-se e do projeto aprovado",
      "Conferência das áreas construídas com o que foi executado",
      "Cálculo das áreas privativas, das áreas comuns e das frações ideais conforme a ABNT NBR 12721",
      "Elaboração do memorial de instituição e especificação do condomínio",
      "Convenção de condomínio definitiva, para assinatura dos titulares de no mínimo 2/3 das frações ideais",
      "Montagem do processo e protocolo no Registro de Imóveis",
      "Atendimento às exigências do cartório até a abertura das matrículas",
    ],
    entregaveis: [
      "Quadros de áreas da NBR 12721 com responsabilidade técnica",
      "Memorial de instituição e especificação do condomínio",
      "Convenção de condomínio",
      "Processo protocolado e matrículas individuais das unidades abertas",
    ],
    obs: "Pressupõe a obra concluída, com habite-se. Não inclui emolumentos e taxas do Registro de Imóveis nem custas de certidões.",
    prazo: "Instituição de Condomínio: protocolo no Registro de Imóveis em até 30 dias úteis após o recebimento de toda documentação regularizada; o registro segue o prazo do cartório.",
  },
  {
    id: "regularizacao",
    nome: "Regularização de Imóvel",
    frase: "a regularização do imóvel",
    objetivo: "Regularizar a edificação existente junto à Prefeitura e ao Registro de Imóveis, adequando a documentação ao que foi efetivamente construído.",
    itens: [
      "Vistoria e levantamento métrico da edificação existente",
      "Análise da matrícula, do cadastro municipal e da legislação urbanística aplicável",
      "Elaboração do projeto de regularização (como construído) conforme exigência municipal",
      "Montagem da documentação e protocolo na Prefeitura",
      "Acompanhamento do processo e atendimento a comunique-se",
      "Apoio na obtenção do habite-se e na averbação da construção na matrícula",
    ],
    entregaveis: [
      "Levantamento cadastral da edificação",
      "Projeto de regularização com plantas, cortes, fachadas e quadro de áreas",
      "Documentação técnica com responsabilidade técnica",
      "Processo protocolado e acompanhado até a aprovação",
    ],
    obs: "Não inclui taxas municipais, multas, emolumentos de cartório, CND da obra nem obras de adequação que a Prefeitura venha a exigir.",
    prazo: "Regularização de Imóvel: protocolo na Prefeitura em até 30 dias úteis após o levantamento; a aprovação segue o prazo do órgão.",
  },
  {
    id: "interiores",
    nome: "Projeto de Interiores",
    frase: "o projeto de interiores",
    objetivo: "Desenvolver o projeto dos ambientes internos, definindo layout, materiais, revestimentos, iluminação e mobiliário, com o detalhamento necessário para orçamento e execução.",
    itens: [
      "Briefing e levantamento das necessidades de uso de cada ambiente",
      "Levantamento métrico e fotográfico dos ambientes, quando existentes",
      "Estudo de layout e de circulação",
      "Conceito estético: paleta de cores, materiais e referências",
      "Especificação de revestimentos de piso e parede, forros e pinturas",
      "Projeto de iluminação e de pontos elétricos dos ambientes",
      "Especificação de mobiliário, louças, metais e objetos de decoração",
      "Ajustes conforme alinhamento com o cliente",
    ],
    entregaveis: [
      "Planta de layout e de mobiliário",
      "Planta de forro e de iluminação",
      "Planta de pontos elétricos e hidráulicos dos ambientes",
      "Paginação de pisos e revestimentos",
      "Vistas e elevações dos ambientes",
      "Imagens 3D dos ambientes",
      "Memorial de especificações com lista de compras",
    ],
    obs: "Não inclui o projeto de marcenaria (móveis planejados), salvo se contratado em conjunto, nem a execução ou o acompanhamento da obra.",
    prazo: "Projeto de Interiores: 30 dias úteis após a contratação.",
  },
];
function txtServicoDiverso(id) {
  return TXT_SERVICOS_DIVERSOS.find(s => s.id === id) || null;
}
// Os serviços diversos de um orçamento/proposta, só os que têm nome.
function txtDiversosDe(d) {
  const l = (d && Array.isArray(d.diversos)) ? d.diversos : [];
  return l.filter(x => x && String(x.nome || "").trim());
}
// Os diversos como aparecem nos VALORES (cartões de honorários, forma de
// pagamento, pacote): com "um valor só para os serviços marcados", viram uma
// linha só — "Incorporação de Condomínio e Regularização de Imóvel", com o
// total. O escopo continua um bloco por serviço (txtDiversosDe).
function txtDiversosParaValores(lista) {
  const l = txtDiversosDe({ diversos: lista });
  const juntos = l.filter((x) => x.valorUnico);
  if (!juntos.length) return l;
  const soma = Math.round(juntos.reduce((s, x) => s + (Number(x.valor) || 0), 0) * 100) / 100;
  const nomes = juntos.map((x) => String(x.nome).trim());
  const comEtapas = juntos.find((x) => Array.isArray(x.etapasPgto) && x.etapasPgto.length);
  return [{ id: "conjunto", nome: txtLista(nomes), valor: soma, valorUnico: true, partes: nomes,
    ...(comEtapas ? { etapasPgto: comEtapas.etapasPgto, ...(comEtapas.mostrarModalidades ? { mostrarModalidades: true } : {}) } : {}) },
    ...l.filter((x) => !x.valorUnico)];
}
// Um serviço diverso dividido em etapas de pagamento ("Entrada 20%, conclusão
// da documentação 40%…"): cada etapa com o seu valor; a última fecha os
// centavos. Sem divisão, volta vazio.
function txtEtapasDoDiverso(d) {
  const ps = (d && Array.isArray(d.etapasPgto) ? d.etapasPgto : []).filter((p) => p && String(p.nome || "").trim());
  if (!ps.length) return [];
  const v = Math.round((Number(d.valor) || 0) * 100) / 100;
  const out = ps.map((p) => ({ nome: String(p.nome).trim(), pct: Number(p.pct) || 0, valor: Math.round(v * (Number(p.pct) || 0)) / 100 }));
  const somaPct = Math.round(out.reduce((s, p) => s + p.pct, 0) * 100) / 100;
  if (Math.abs(somaPct - 100) < 0.011) {
    const antes = out.slice(0, -1).reduce((s, p) => s + p.valor, 0);
    out[out.length - 1].valor = Math.round((v - antes) * 100) / 100;
  }
  return out;
}
// Bloco de escopo de um serviço diverso, no formato dos blocos das etapas.
function txtEscopoDoDiverso(x, numero) {
  const nome = String(x.nome || "").trim();
  return {
    titulo: numero ? `${numero}. ${nome}` : nome,
    objetivo: x.objetivo || "",
    itens: Array.isArray(x.itens) ? x.itens.filter(Boolean) : [],
    entregaveis: Array.isArray(x.entregaveis) ? x.entregaveis.filter(Boolean) : [],
    obs: x.obs || "",
  };
}

// Separador entre blocos do escopo em texto (o mesmo que o modelo divide).
const TXT_SEPARADOR_ESCOPO = "\n\n────────\n\n";

// Textos padrão do Template conforme o que entrou na proposta. Sem
// marcenaria, o resultado é exatamente o de antes.
function txtEscopoPadraoDoOrcamento(d) {
  const x = d || {};
  const div = txtDiversosDe(x);
  if (!x.incluiMarcenaria && !div.length) return TXT_DEFAULT_ESCOPO_ETAPAS;
  const lista = x.incluiArq !== false ? [...TXT_DEFAULT_ESCOPO_ETAPAS] : [];
  if (x.incluiMarcenaria) lista.push({ ...TXT_DEFAULT_ESCOPO_MARCENARIA, titulo: `${lista.length + 1}. ${TXT_DEFAULT_ESCOPO_MARCENARIA.titulo}` });
  div.forEach(s => lista.push(txtEscopoDoDiverso(s, lista.length + 1)));
  return lista;
}
// Interiores contratado não pode sair também em "não inclusos".
function txtTiraDosNaoInclusos(lista, d) {
  const div = txtDiversosDe(d);
  const temInteriores = div.some(s => s.id === "interiores" || /interiores/i.test(s.nome));
  return lista.filter(s => !((d && d.incluiMarcenaria) && /marcenaria/i.test(s)) && !(temInteriores && /interiores/i.test(s)));
}
function txtNaoInclusosPadraoDoOrcamento(d) {
  if (!(d && d.incluiMarcenaria) && !txtDiversosDe(d).length) return TXT_DEFAULT_NAO_INCLUSOS;
  return txtTiraDosNaoInclusos(TXT_DEFAULT_NAO_INCLUSOS, d);
}
function txtPrazoPadraoDoOrcamento(d) {
  const div = txtDiversosDe(d);
  if (!(d && d.incluiMarcenaria) && !div.length) return TXT_DEFAULT_PRAZO;
  let lista = d.incluiArq !== false ? [...TXT_DEFAULT_PRAZO] : TXT_DEFAULT_PRAZO.filter(p => !/arquitet/i.test(p));
  if (d.incluiEng === false) lista = lista.filter(p => !/engenharia/i.test(p));
  if (d.incluiMarcenaria) lista.push(txtPrazoMarcenaria(d.incluiArq !== false));
  div.forEach(s => { const t = s.prazo || (txtServicoDiverso(s.id) || {}).prazo; if (t) lista.push(t); });
  return lista;
}

// Escopo em texto (Template) x serviços diversos escolhidos depois de o
// texto ter sido salvo: acrescenta no fim o bloco de cada serviço que falta
// e tira o bloco de um serviço do catálogo que saiu da proposta.
function txtEscopoAjustarDiversos(texto, diversos) {
  if (!texto || typeof texto !== "string") return texto;
  const lista = (diversos || []).filter(x => x && String(x.nome || "").trim());
  const tituloDe = (b) => String(txtTrimBlocoEscopo(b.trim()).split("\n")[0] || "").replace(/^\d+\.\s*/, "").trim().toLowerCase();
  let blocos = texto.split(/\n+─{4,}\n+/g);
  const nomesEscolhidos = new Set(lista.map(x => String(x.nome).trim().toLowerCase()));
  const nomesCatalogo = TXT_SERVICOS_DIVERSOS.map(s => s.nome.toLowerCase());
  const antes = blocos.length;
  blocos = blocos.filter(b => { const t = tituloDe(b); return !(nomesCatalogo.includes(t) && !nomesEscolhidos.has(t)); });
  let mudou = blocos.length !== antes;
  const presentes = new Set(blocos.map(tituloDe));
  let out = blocos.join(TXT_SEPARADOR_ESCOPO);
  lista.forEach(x => {
    if (presentes.has(String(x.nome).trim().toLowerCase())) return;
    const n = out.split(/\n+─{4,}\n+/g).filter(b => txtTrimBlocoEscopo(b.trim())).length + 1;
    out = out.replace(/\s+$/, "") + TXT_SEPARADOR_ESCOPO + txtFormatarEscopoComoTexto([txtEscopoDoDiverso(x, n)]);
    mudou = true;
  });
  return mudou ? out : texto;
}

// Escopo em texto (Template) x marcenaria ligada/desligada depois de o
// texto ter sido salvo: com a marcenaria e sem bloco dela, acrescenta o
// bloco padrão numerado em seguida; sem a marcenaria, tira o bloco dela.
// Sem nada a mudar, devolve o texto como veio.
function txtEscopoAjustarMarcenaria(texto, incluiMarc) {
  if (!texto || typeof texto !== "string") return texto;
  const blocos = texto.split(/\n+─{4,}\n+/g);
  const ehMarc = (b) => /marcenaria/i.test(String(txtTrimBlocoEscopo(b.trim()).split("\n")[0] || ""));
  const tem = blocos.some(ehMarc);
  if (incluiMarc && !tem) {
    const n = blocos.filter(b => txtTrimBlocoEscopo(b.trim())).length + 1;
    const bloco = txtFormatarEscopoComoTexto([{ ...TXT_DEFAULT_ESCOPO_MARCENARIA, titulo: `${n}. ${TXT_DEFAULT_ESCOPO_MARCENARIA.titulo}` }]);
    return texto.replace(/\s+$/, "") + TXT_SEPARADOR_ESCOPO + bloco;
  }
  if (!incluiMarc && tem) return blocos.filter(b => !ehMarc(b)).join(TXT_SEPARADOR_ESCOPO);
  return texto;
}

// "o projeto arquitetônico, engenharia complementar (...) e o projeto de
// marcenaria" — a frase de abertura do escopo com o que entrou.
function txtFraseDoEscopo(incluiArq, incluiEng, incluiMarc, diversos) {
  return txtLista([
    incluiArq ? "o projeto arquitetônico" : "",
    incluiEng ? "engenharia complementar (estrutural, elétrico e hidrossanitário)" : "",
    incluiMarc ? "o projeto de marcenaria (móveis planejados)" : "",
    ...(diversos || []).filter(x => x && String(x.nome || "").trim()).map(x => {
      const cat = txtServicoDiverso(x.id);
      return (cat && cat.nome === x.nome) ? cat.frase : String(x.nome).trim();
    }),
  ]);
}
// Abertura da seção de escopo: "O projeto compreenderá" com projeto na
// proposta; só serviços diversos, "Os serviços compreendem".
function txtAberturaDoEscopo(temProjeto, diversos) {
  const n = (diversos || []).filter(x => x && String(x.nome || "").trim()).length;
  if (temProjeto) return "O projeto compreenderá";
  return n > 1 ? "Os serviços compreendem" : "O serviço compreende";
}

const TXT_DEFAULT_ACEITE =
  "Aceitando esta proposta, o cliente concorda com os termos, valores, escopo e prazos descritos. A formalização se dá pela assinatura abaixo, ou pelo aceite digital encaminhado por e-mail.";

// ─── Formatadores: estrutura → texto editável ────────────────

// Formata o array de etapas como bloco de texto contínuo, com cada etapa
// separada por uma linha de divisão. Usado pra pré-popular a textarea
// "Escopo dos serviços" do template.
function txtFormatarEscopoComoTexto(etapas) {
  return etapas.map(et => {
    const linhas = [];
    linhas.push(et.titulo);
    linhas.push("");
    linhas.push("Objetivo: " + et.objetivo);
    linhas.push("");
    linhas.push("Inclui:");
    et.itens.forEach(i => linhas.push("• " + i));
    linhas.push("");
    linhas.push("Entregáveis:");
    et.entregaveis.forEach(e => linhas.push("• " + e));
    if (et.obs) {
      linhas.push("");
      linhas.push(et.obs);
    }
    return linhas.join("\n");
  }).join("\n\n────────\n\n");
}

// Formata array de strings como lista com bullet por linha.
function txtFormatarListaComoTexto(lista) {
  return lista.map(item => "• " + item).join("\n");
}

// ─── Parser: texto → array (caminho reverso) ─────────────────

// Pega texto livre digitado pelo usuário no template e quebra em itens
// (uma linha = um item). Strip leading bullets ("• ", "- ", "* ") e
// linhas vazias. Usado quando o modelo precisa reusar a lista
// estruturada (ex: renderizar não inclusos como bullets visuais).
function txtParseListaDeTexto(texto) {
  if (!texto || typeof texto !== "string") return [];
  return texto.split("\n")
    .map(l => l.trim().replace(/^[•\-*]\s*/, "").trim())
    .filter(l => l.length > 0);
}

// Remove linhas-separador residuais (traços que não bateram com o regex de
// split do escopo, ex: "──" com 2-3 chars, "----", "____") e linhas vazias
// no início/fim de cada bloco de etapa. Garante que o render do modelo não
// mostre tracinhos órfãos quando o usuário editar o texto.
function txtTrimBlocoEscopo(texto) {
  if (!texto || typeof texto !== "string") return "";
  let linhas = texto.split("\n");
  // Trim leading
  while (linhas.length > 0) {
    const t = linhas[0].trim();
    if (t === "" || /^[─\-_=*]+$/.test(t)) linhas.shift();
    else break;
  }
  // Trim trailing
  while (linhas.length > 0) {
    const t = linhas[linhas.length - 1].trim();
    if (t === "" || /^[─\-_=*]+$/.test(t)) linhas.pop();
    else break;
  }
  return linhas.join("\n");
}

// ─── Que edificação é esta ──────────────────────────────────
// A frase descritiva dizia "uma residência" para qualquer projeto — uma
// clínica saía como residência na proposta do cliente. O tipo do projeto é
// quem manda: ele dá o nome, o gênero ("térrea"/"térreo", "composta"/
// "composto") e o plural.
function txtEdificacao(data) {
  const tp = (typeof normalizarTexto === "function"
    ? normalizarTexto(data && data.tipoProjeto)
    : String((data && data.tipoProjeto) || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""));
  const sobrado = String((data && data.tipologia) || "").toLowerCase().includes("sobrado");
  const masc = (nome, plural) => ({ um: "um", nome, plural, composta: "composto",
    tip: sobrado ? "com dois pavimentos" : "térreo", tipPlural: sobrado ? "com dois pavimentos" : "térreos" });
  const fem = (nome, plural) => ({ um: "uma", nome, plural, composta: "composta",
    tip: sobrado ? "com dois pavimentos" : "térrea", tipPlural: sobrado ? "com dois pavimentos" : "térreas" });
  if (tp.indexOf("clinic") >= 0) return fem("clínica", "clínicas");
  if (tp.indexOf("galpao") >= 0) return masc("galpão", "galpões");
  if (tp.indexOf("empreendimento") >= 0) return masc("empreendimento", "empreendimentos");
  if (tp.indexOf("comercial") >= 0) return masc("conjunto comercial", "conjuntos comerciais");
  return fem("residência", "residências");
}

// ── Descrição do empreendimento ─────────────────────────
// O caminho residencial dizia "40 empreendimentos térreos idênticas" — são 40
// unidades de UM empreendimento, e térreo ele não é. Além disso a área "por
// unidade" vinha com a garagem por dentro, e sauna e academia apareciam como
// ambientes do apartamento. São quatro coisas distintas para contar: o
// prédio, a unidade, a garagem e o que é do condomínio.
function txtDescricaoEmpreendimento(data, ctx) {
  const c = (data && data.calculo) || {};
  const x = ctx || {};
  const n2 = (v) => Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const m2 = (v) => n2(v) + "m²";
  const ext = (n) => {
    const l = ["", "Uma", "Duas", "Três", "Quatro", "Cinco", "Seis", "Sete", "Oito", "Nove", "Dez"];
    return (n >= 1 && n <= 10) ? l[n] : String(n);
  };
  const nUnid = c.nRep || 1;
  const areaUnid = c.areaConstruida != null ? c.areaConstruida : (c.areaTotal || 0);
  const pav = Number(x.pavimentos || (data && data.qtdPavimentos) || 0);

  // 1ª frase — o prédio: pavimentos, unidades, área de cada uma e o total.
  const cabeca = ["empreendimento"];
  if (pav > 0) cabeca.push(`com ${pav} pavimento${pav !== 1 ? "s" : ""}`);
  let frase = `${x.prefixo || ""}${cabeca.join(" ")}, `
    + `${nUnid} unidade${nUnid !== 1 ? "s" : ""}`
    + `${nUnid !== 1 ? " cada uma" : ""} com ${m2(areaUnid)}, `
    + `totalizando ${m2(c.areaTot || 0)} de área construída.`;

  // 2ª frase — a unidade por dentro.
  if (x.ambientesUnidade) {
    frase += ` Cada unidade composta por ${x.totalAmbientes} ambiente`
      + `${x.totalAmbientes !== 1 ? "s" : ""}: ${x.ambientesUnidade}.`;
  }

  // 3ª frase — o que é do condomínio: garagem e área comum.
  const terceira = [];
  const g = c.garagem;
  if (g && g.vagasPorUnidade > 0) {
    terceira.push(`${ext(g.vagasPorUnidade)} vaga${g.vagasPorUnidade !== 1 ? "s" : ""} de garagem por unidade`);
  }
  const nomes = (x.comunsNomes || []).filter(Boolean);
  if (nomes.length) terceira.push(`uma área comum contendo ${txtLista(nomes)}`);
  else if (c.comuns && c.comuns.area > 0) terceira.push(`uma área comum de ${m2(c.comuns.area)}`);
  if (terceira.length) {
    const t = terceira.join(", ");
    frase += " " + t.charAt(0).toUpperCase() + t.slice(1) + ".";
  }
  return frase;
}

// Abertura da descrição do projeto conforme o tipo de obra:
// "Construção nova de uma residência…", "Reforma de uma residência…",
// "Edificação existente: uma residência…".
function txtPrefixoDaObra(tipoObra) {
  const t = String(tipoObra || "").toLowerCase();
  if (t.includes("reforma")) return "Reforma de ";
  if (t.includes("existente")) return "Edificação existente: ";
  return "Construção nova de ";
}

// "a, b e c" — a vírgula separa, o "e" fecha.
function txtLista(itens) {
  const l = (itens || []).filter(Boolean);
  if (!l.length) return "";
  if (l.length === 1) return l[0];
  return l.slice(0, -1).join(", ") + " e " + l[l.length - 1];
}

// Número por extenso no gênero da edificação: "duas clínicas", "dois galpões".
function txtNumeroExtenso(n, genero) {
  const fem = ["", "uma", "duas", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez"];
  const masc = ["", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez"];
  const lista = genero === "um" ? masc : fem;
  return n >= 1 && n <= 10 ? lista[n] : String(n);
}

// ─── Descrição quando a proposta é só de serviços diversos ───
// Sem arquitetura, engenharia e marcenaria, a referência descreve o serviço
// e o que ele atende, não uma obra a projetar:
//   "Instituição de condomínio para 3 galpões existentes, totalizando 660,00m²."
// O tipo de obra dá o qualificador: existente(s), a construir, a reformar.
// Devolve null quando a proposta tem projeto (aí vale a descrição da obra).
function txtDescricaoDosDiversos(data) {
  const d = data || {};
  const div = txtDiversosDe(d);
  if (!div.length || d.incluiArq !== false || d.incluiEng || d.incluiMarcenaria) return null;
  const minuscula = (s) => String(s || "").trim().split(/\s+/).map((w, i) => (i === 0 ? w : (/^[A-ZÀ-Ú0-9]{2,}$/.test(w) ? w : w.toLowerCase()))).join(" ");
  const nomes = div.map((x, i) => { const t = minuscula(x.nome); return i === 0 ? t : t.charAt(0).toLowerCase() + t.slice(1); });
  const serv = txtLista(nomes);
  const t = String(d.tipoObra || "").toLowerCase();
  const qual = t.includes("existente") ? ["existente", "existentes"]
    : t.includes("reforma") ? ["a reformar", "a reformar"]
    : ["a construir", "a construir"];
  const n2 = (v) => Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const m2 = (v) => n2(v) + "m²";
  const c = d.calculo || {};
  const total = Number(c.areaTot || c.areaTotal || 0);
  let obj;
  if (d.grupoQtds && c.blocosCom) {
    // Conjunto comercial: lojas, âncoras, apartamentos e galpões
    const tipos = [["Por Loja", "Loja", "loja", "lojas"], ["Espaço Âncora", "Âncora", "espaço âncora", "espaços âncora"],
      ["Por Apartamento", "Apartamento", "apartamento", "apartamentos"], ["Galpao", "Galpão", "galpão", "galpões"]];
    const ativos = tipos.map(([k, lb, sg, pl]) => {
      const n = Number(d.grupoQtds[k]) || 0; const b = c.blocosCom.find((x) => x.label === lb);
      return (n > 0 && b) ? { n, nome: n !== 1 ? pl : sg, area: (Number(b.area1) || 0) * n } : null;
    }).filter(Boolean);
    if (ativos.length === 1) {
      const a = ativos[0];
      obj = `${a.n} ${a.nome} ${qual[a.n !== 1 ? 1 : 0]}`;
    } else if (ativos.length > 1) {
      obj = `conjunto comercial ${qual[0]} com ${txtLista(ativos.map((a) => `${a.n} ${a.nome} (${m2(a.area)})`))}`;
    } else {
      obj = `conjunto comercial ${qual[0]}`;
    }
    if (total > 0) obj += `, totalizando ${m2(total)}`;
  } else if (String(d.tipoProjeto || "").toLowerCase().indexOf("empreendimento") >= 0) {
    const nU = c.nRep || 1, pav = Number(d.qtdPavimentos || 0);
    obj = `empreendimento ${qual[0]}`
      + (pav > 0 ? ` com ${pav} pavimento${pav !== 1 ? "s" : ""}` : "")
      + (nU > 1 ? `, ${nU} unidades` : "")
      + (total > 0 ? `, totalizando ${m2(total)} de área construída` : "");
  } else {
    const ed = txtEdificacao(d);
    const nU = c.nRep || 1;
    const areaU = Number(c.areaTotal || c.areaTot || 0);
    if (nU > 1) {
      obj = `${txtNumeroExtenso(nU, ed.um)} ${ed.plural} ${ed.tipPlural} ${qual[1]}`
        + (areaU > 0 ? `, com ${m2(areaU)} por unidade, totalizando ${m2(Math.round(areaU * nU * 100) / 100)} de área construída` : "");
    } else {
      obj = `${ed.um} ${ed.nome} ${ed.tip} ${qual[0]}` + (areaU > 0 ? `, com ${m2(areaU)} de área construída` : "");
    }
  }
  return `${serv} para ${obj}.`;
}

// ─── Helper de descrição dinâmica do projeto ─────────────────

// Gera uma frase descritiva dinâmica do projeto (ex: "Construção nova de
// uma residência térrea, com 224m² de área construída, composta por 9
// ambientes: ..."). Usada como pré-preenchimento da textarea
// "Descrição do projeto" no template e como fallback no modelo quando
// o usuário não personaliza esse campo.
//
// Depende de `formatComodo` (declarada em orcamento-teste.jsx) — usa
// fallback simples se ainda não estiver disponível no escopo global.
function txtComputarDescricaoProjeto(data) {
  if (!data) return "";
  const fmtN2 = v => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtArea = v => v > 0 ? fmtN2(v) + "m²" : null;
  const tipoObraLower = (data.tipoObra || "").toLowerCase();
  const prefixo = txtPrefixoDaObra(tipoObraLower);
  const calc = data.calculo || {};

  // Só serviços diversos: o serviço e o que ele atende.
  const soDiversos = txtDescricaoDosDiversos(data);
  if (soDiversos) return soDiversos;

  // Caso comercial (conjunto comercial com grupoQtds)
  if (data.grupoQtds && calc.blocosCom) {
    const partes = [];
    const nL = data.grupoQtds["Por Loja"] || 0;
    const nA = data.grupoQtds["Espaço Âncora"] || 0;
    const nAp = data.grupoQtds["Por Apartamento"] || 0;
    const nG = data.grupoQtds["Galpao"] || 0;
    if (nL > 0) { const b = calc.blocosCom.find(x => x.label === "Loja"); if (b) partes.push(`${nL} loja${nL !== 1 ? "s" : ""} (${fmtArea(b.area1 * nL)})`); }
    if (nA > 0) { const b = calc.blocosCom.find(x => x.label === "Âncora"); if (b) partes.push(`${nA} ${nA === 1 ? "Espaço Âncora" : "Espaços Âncoras"} (${fmtArea(b.area1 * nA)})`); }
    if (nAp > 0) { const b = calc.blocosCom.find(x => x.label === "Apartamento"); if (b) partes.push(`${nAp} apartamento${nAp !== 1 ? "s" : ""} (${fmtArea(b.area1 * nAp)})`); }
    if (nG > 0) { const b = calc.blocosCom.find(x => x.label === "Galpão"); if (b) partes.push(`${nG} ${nG !== 1 ? "galpões" : "galpão"} (${fmtArea(b.area1 * nG)})`); }
    const bc = calc.blocosCom.find(x => x.label === "Área Comum"); if (bc) partes.push(`Área Comum (${fmtArea(bc.area1)})`);
    const lista = partes.length > 1 ? partes.slice(0, -1).join(", ") + " e " + partes[partes.length - 1] : partes[0] || "";
    return `${prefixo}conjunto comercial, contendo ${lista}, totalizando ${fmtArea(calc.areaTot || calc.areaTotal)}.`;
  }

  // Empreendimento tem forma própria — prédio, unidades, garagem e comuns.
  if (String((data && data.tipoProjeto) || "").toLowerCase().indexOf("empreendimento") >= 0) {
    const comodos0 = data.comodos || [];
    const ehComum = (n) => (typeof ehComumDoEmpreendimento === "function") && ehComumDoEmpreendimento(n);
    const daUnidade = comodos0.filter(c => (c.qtd || 0) > 0 && !ehComum(c.nome));
    const fc0 = (typeof formatComodo === "function") ? formatComodo : (n, q) => `${q} ${n}`;
    return txtDescricaoEmpreendimento(data, {
      prefixo,
      pavimentos: data.qtdPavimentos,
      comunsNomes: comodos0.filter(c => (c.qtd || 0) > 0 && ehComum(c.nome)).map(c => fc0(c.nome, c.qtd)),
      totalAmbientes: daUnidade.reduce((s, c) => s + (c.qtd || 0), 0),
      ambientesUnidade: txtLista(daUnidade.map(c => fc0(c.nome, c.qtd))),
    });
  }

  // Caso residencial
  const nUnid = calc.nRep || 1;
  const areaUni = calc.areaTotal || calc.areaTot || 0;
  const areaTotR = Math.round(areaUni * nUnid * 100) / 100;
  const comodos = data.comodos || [];
  const totalAmb = comodos.reduce((s, c) => s + (c.qtd || 0), 0);
  const fc = (typeof formatComodo === "function") ? formatComodo : (n, q) => `${q} ${n}`;
  const itensFmt = comodos.filter(c => (c.qtd || 0) > 0).map(c => fc(c.nome, c.qtd));
  const listaStr = itensFmt.length > 1
    ? itensFmt.slice(0, -1).join(", ") + " e " + itensFmt[itensFmt.length - 1]
    : itensFmt[0] || "";
  const ed = txtEdificacao(data);
  if (nUnid > 1) {
    const nExt = txtNumeroExtenso(nUnid, ed.um);
    return `${prefixo}${nExt} ${ed.plural} ${ed.tipPlural} idênticas, com ${fmtN2(areaUni)}m² por unidade, totalizando ${fmtN2(areaTotR)}m² de área construída. Cada unidade ${ed.composta} por ${totalAmb} ambientes: ${listaStr}.`;
  }
  return `${prefixo}${ed.um} ${ed.nome} ${ed.tip}, com ${fmtN2(areaUni)}m² de área construída, ${ed.composta} por ${totalAmb} ambientes: ${listaStr}.`;
}
