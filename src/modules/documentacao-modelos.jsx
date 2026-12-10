// ═══════════════════════════════════════════════════════════════
// MODELOS DE CHECKLIST DA DOCUMENTAÇÃO
// Os documentos que cada tipo de serviço pede (instituição de condomínio,
// incorporação imobiliária), com quem fornece, se é obrigatório, a validade
// e a observação para o escritório. O VICKE sugere o modelo pelo serviço
// fechado na proposta; a aba Documentação aplica: os gerais vão para
// "Documentos gerais" e os de unidade para cada item.
// Para mudar um documento, mexa só em DC_CATALOGO.
// ═══════════════════════════════════════════════════════════════

// ── Modelos da documentação: parte pura ────────────────────────
const DC_MODELOS = [
  { id: "instituicao", nome: "Instituição de condomínio", chaves: ["instituicao", "especificacao de condominio", "instituir condominio"] },
  { id: "incorporacao", nome: "Incorporação imobiliária", chaves: ["incorporacao"] },
];
// Serviço que se executa em cada imóvel (item da documentação). Os que têm
// `modelo` já vêm com checklist, ficha e peças; os outros, por enquanto, o
// escritório monta o checklist à mão.
const DC_SERVICOS = [
  { id: "instituicao", nome: "Instituição de condomínio", modelo: "instituicao", chaves: ["instituicao", "especificacao de condominio", "instituir condominio"] },
  { id: "incorporacao", nome: "Incorporação imobiliária", modelo: "incorporacao", chaves: ["incorporacao"] },
  { id: "regularizacao", nome: "Regularização de imóvel", chaves: ["regularizacao"] },
  { id: "averbacao_construcao", nome: "Averbação de construção", chaves: ["averbacao"] },
  { id: "desmembramento", nome: "Desmembramento", chaves: ["desmembramento", "desdobro"] },
  { id: "unificacao", nome: "Unificação de lotes", chaves: ["unificacao", "remembramento"] },
  { id: "retificacao_area", nome: "Retificação de área", chaves: ["retificacao"] },
  { id: "usucapiao", nome: "Usucapião", chaves: ["usucapiao"] },
  { id: "outro", nome: "Outro serviço" },
];
function dcServico(id) { return DC_SERVICOS.find((x) => x.id === id) || null; }
// O serviço do imóvel pela proposta: o primeiro da lista que aparece no texto
// (instituição e incorporação antes de regularização)
function dcServicoSugerido(textos) {
  const t = dcSemAcento((Array.isArray(textos) ? textos : [textos]).filter(Boolean).join(" \n "));
  if (!t) return "";
  if (t.includes("incorporacao")) return "incorporacao";
  const s = DC_SERVICOS.find((x) => (x.chaves || []).some((k) => t.includes(k)));
  return s ? s.id : "";
}
// O modelo (checklist, ficha, peças) de um imóvel: o do serviço escolhido,
// senão o do checklist aplicado nele
function dcModeloDoItem(item) {
  const i = item || {};
  const s = i.servico && dcServico(i.servico.id);
  if (s) return s.modelo || "";
  return (i.modelo && i.modelo.id) || "";
}
// quem: cliente (envia) · escritorio (produz) · cartorio_orgao (o escritório pede)
const DC_CATALOGO = [
  { id: "matricula_atualizada", nome: "Certidão de matrícula atualizada com negativa de ônus", tipos: ["incorporacao","instituicao"], nivel: "geral", quem: "cartorio_orgao", obrigatorio: true, validadeDias: 30,
    obs: "Título de propriedade, art. 32 'a'. Na instituição é o primeiro documento a pedir: indica se a construção já está averbada. A descrição do terreno usada nas peças deve ser copiada dela caractere a caractere." },
  { id: "titulo_aquisitivo", nome: "Certidão ou traslado digital da escritura de aquisição", tipos: ["incorporacao","instituicao"], obrigatorioPorModelo: { instituicao: false }, nivel: "geral", quem: "cliente", obrigatorio: true, validadeDias: null,
    obs: "Na incorporação, art. 32 'a': o RI pode exigir o traslado da escritura mesmo com o registro já lançado na matrícula; pedir com livro e folhas. Na instituição, a matrícula atualizada prova o domínio." },
  // vintenário: só na incorporação (art. 32 'c'); na instituição a lei não pede — o domínio se prova pela matrícula
  { id: "historico_vintenario", nome: "Histórico vintenário dos títulos de domínio", tipos: ["incorporacao"], nivel: "geral", quem: "escritorio", obrigatorio: true, validadeDias: null,
    obs: "Art. 32 'c'. Elaborado a partir da certidão de filiação vintenária; deve cobrir no mínimo 20 anos e citar o título de aquisição atual. Fechar com parágrafo declarando a conferência ato a ato e a inexistência de ato posterior." },
  { id: "certidao_filiacao_vintenaria", nome: "Certidão de filiação vintenária do RI", tipos: ["incorporacao"], nivel: "geral", quem: "cartorio_orgao", obrigatorio: true, validadeDias: 30,
    obs: "Art. 32 'c' (certidão dos respectivos registros). Base do histórico vintenário. É a fonte, não a peça; guardar junto para conferência do registrador." },
  { id: "cnd_tributos_federais", nome: "Certidão negativa de tributos federais (RFB/PGFN)", tipos: ["incorporacao"], nivel: "geral", quem: "cliente", obrigatorio: true, validadeDias: 180,
    obs: "Art. 32 'b'. Em nome do incorporador, na razão social ATUAL. Certidão em denominação anterior é devolvida pelo RI." },
  { id: "cnd_tributos_estaduais", nome: "Certidão negativa de tributos estaduais", tipos: ["incorporacao"], nivel: "geral", quem: "cliente", obrigatorio: true, validadeDias: 180,
    obs: "Art. 32 'b'." },
  { id: "cnd_tributos_municipais", nome: "Certidão negativa de tributos municipais", tipos: ["incorporacao"], nivel: "geral", quem: "cliente", obrigatorio: true, validadeDias: 180,
    obs: "Art. 32 'b'. Conferir se o endereço do imóvel na certidão bate com o da matrícula: divergência de logradouro gerou exigência." },
  { id: "cnd_protesto", nome: "Certidões negativas de protesto de títulos", tipos: ["incorporacao"], nivel: "geral", quem: "cliente", obrigatorio: true, validadeDias: 30,
    obs: "Art. 32 'b'. Exigidas na comarca do imóvel e na da sede do incorporador." },
  { id: "cnd_acoes_civeis_criminais", nome: "Certidões negativas de distribuição cível e criminal (e-SAJ e e-proc)", tipos: ["incorporacao"], nivel: "geral", quem: "cliente", obrigatorio: true, validadeDias: 180,
    obs: "Art. 32 'b'. Estaduais, nos dois sistemas. Emitir na razão social atual." },
  { id: "cnd_onus_reais", nome: "Certidão negativa de ônus reais", tipos: ["incorporacao"], nivel: "geral", quem: "cartorio_orgao", obrigatorio: true, validadeDias: 30,
    obs: "Art. 32 'b'. Prazo curto: é a certidão que vence primeiro e costuma obrigar a reemissão se a prenotação cair." },
  { id: "cnd_acoes_reipersecutorias", nome: "Certidão negativa de ações reais e pessoais reipersecutórias", tipos: ["incorporacao"], nivel: "geral", quem: "cartorio_orgao", obrigatorio: true, validadeDias: 30,
    obs: "Art. 32 'b'. Relativa ao imóvel." },
  { id: "cnd_previdenciaria", nome: "Certidão negativa de débitos previdenciários", tipos: ["incorporacao"], nivel: "geral", quem: "cliente", obrigatorio: false, validadeDias: 180,
    obs: "Art. 32 'f': quando o titular do terreno é responsável pelo recolhimento das contribuições. Hoje a certidão conjunta RFB/PGFN já cobre; só se o RI pedir em separado." },
  // atestado de idoneidade financeira (art. 32 'o'): alínea revogada (MP 1.085/2021, mantida pela Lei 14.382/2022)
  { id: "projeto_aprovado", nome: "Projeto aprovado pela Prefeitura, com carimbo de aprovação", tipos: ["incorporacao","instituicao"], nivel: "geral", quem: "cliente", obrigatorio: true, validadeDias: null,
    obs: "Art. 32 'd'. Original, cópia autenticada ou arquivo com assinatura digital. É a fonte de verdade para áreas, composição dos cômodos, vagas e confrontações. Conferir CAU/CREA e CNPJ do carimbo." },
  { id: "alvara_construcao", nome: "Alvará de construção", tipos: ["incorporacao","instituicao"], nivel: "geral", quem: "cliente", obrigatorio: true, validadeDias: null,
    obs: "Número e data de deferimento. A área coberta do Quadro I tem de ser idêntica à área licenciada." },
  { id: "quadros_nbr_12721", nome: "Quadros da ABNT NBR 12721, assinados pelo incorporador e pelo responsável técnico", nomePorModelo: { instituicao: "Quadros de áreas da ABNT NBR 12721 (Quadros II e IV-B), assinados pelos proprietários e pelo responsável técnico" }, tipos: ["incorporacao","instituicao"], nivel: "geral", quem: "escritorio", obrigatorio: true, validadeDias: null,
    obs: "Art. 32 'e' e 'h'. Na incorporação, o conjunto completo (Informações Preliminares e Quadros I a VIII). Na instituição, o quadro de áreas (Quadro II e Quadro IV-B), sem avaliação de custo. Sem as assinaturas digitais de ambos a qualificação fica prejudicada e o título volta." },
  { id: "art_rrt", nome: "ART ou RRT do responsável técnico pelos cálculos e memoriais", tipos: ["incorporacao","instituicao"], nivel: "geral", quem: "cliente", obrigatorio: true, validadeDias: null,
    obs: "Conferir número, CAU/CREA, CEP e logradouro da obra contra o carimbo do projeto e contra o SICCAU. Divergências entre RRT, carimbo e planilha são exigência certa." },
  { id: "memorial_incorporacao", nome: "Memorial de incorporação", tipos: ["incorporacao"], nivel: "geral", quem: "escritorio", obrigatorio: true, validadeDias: null,
    obs: "Peça central do art. 32. Reúne descrição do terreno, titularidade, discriminação das partes, áreas e frações por unidade, confrontações, valor global, carência, permuta e vagas." },
  { id: "memorial_descritivo_geral", nome: "Memorial descritivo das especificações da obra", tipos: ["incorporacao","instituicao"], nivel: "geral", quem: "escritorio", obrigatorio: true, validadeDias: null,
    obs: "Na incorporação, art. 32 'g' da Lei 4.591/64. Na instituição, descreve a edificação que está sendo instituída (arts. 1.331 e 1.332 do Código Civil e art. 7º da Lei 4.591/64). Acabamentos, estrutura, cobertura e instalações, conforme os cortes e as notas do projeto e, na obra pronta, o memorial aprovado na Prefeitura, se houver. Assinado pelo responsável técnico." },
  { id: "memorial_descritivo_unidade", nome: "Memorial descritivo por unidade autônoma", tipos: ["incorporacao","instituicao"], nivel: "unidade", quem: "escritorio", obrigatorio: true, validadeDias: null,
    obs: "Uma peça por unidade, com dados de área, fração ideal, composição e confrontações. Falta de uma só unidade já gerou devolução." },
  { id: "discriminacao_fracoes_ideais", nome: "Discriminação das frações ideais do terreno por unidade", tipos: ["incorporacao","instituicao"], nivel: "geral", quem: "escritorio", obrigatorio: true, validadeDias: null,
    obs: "Art. 32 'i' e art. 1.332, II, do Código Civil. Sai do Quadro II (coluna 31) e tem de bater com o memorial e a convenção." },
  // na incorporação vai a minuta (art. 32 'j'); na instituição, a convenção
  // definitiva, que se registra assinada por 2/3 das frações (art. 1.333 do CC)
  { id: "minuta_convencao", nome: "Minuta da convenção de condomínio", nomePorModelo: { instituicao: "Convenção de condomínio (definitiva), assinada pelos titulares de no mínimo 2/3 das frações ideais" }, tipos: ["incorporacao","instituicao"], nivel: "geral", quem: "escritorio", obrigatorio: true, validadeDias: null,
    obs: "Art. 32 'j' e arts. 1.333 e 1.334 do Código Civil. Na instituição, assinada por titulares de no mínimo 2/3 das frações ideais. Vagas em área comum não podem ser declaradas alienáveis em separado." },
  { id: "declaracao_vagas", nome: "Declaração sobre o número de veículos e as vagas de garagem", tipos: ["incorporacao"], nivel: "geral", quem: "escritorio", obrigatorio: true, validadeDias: null,
    obs: "Art. 32 'p'. Localização, identificação, dimensões, tipo, forma de utilização e quantidade total." },
  { id: "declaracao_carencia", nome: "Declaração expressa de prazo de carência", tipos: ["incorporacao"], nivel: "geral", quem: "escritorio", obrigatorio: true, validadeDias: null,
    obs: "Art. 32 'n' e art. 34. Declarar o prazo ou declarar expressamente que não há carência; o silêncio não serve." },
  { id: "declaracao_permuta", nome: "Declaração sobre a parcela do preço e eventual permuta do terreno", tipos: ["incorporacao"], nivel: "geral", quem: "escritorio", obrigatorio: true, validadeDias: null,
    obs: "Art. 32 'l' e art. 39, II. Havendo unidades dadas em pagamento do terreno, as colunas 43 a 47 do Quadro IV A passam a ser preenchidas; não havendo, ficam vazias." },
  { id: "declaracao_proprietario_unico", nome: "Declaração de proprietário único", tipos: ["incorporacao"], nivel: "geral", quem: "escritorio", obrigatorio: false, validadeDias: null,
    obs: "Quando o incorporador é o único titular do domínio. Tem de ser coerente com a ata da comissão de representantes." },
  { id: "contrato_padrao", nome: "Minuta do contrato padrão de venda das unidades", tipos: ["incorporacao"], nivel: "geral", quem: "escritorio", obrigatorio: false, validadeDias: null,
    obs: "Art. 67 da Lei 4.591/64: não é documento do art. 32; arquiva-se quando os contratos vão se referir às cláusulas comuns arquivadas no RI. Com o quadro-resumo da Lei 13.786/2018." },
  { id: "requerimento_registro", nome: "Requerimento de registro da incorporação", tipos: ["incorporacao"], nivel: "geral", quem: "escritorio", obrigatorio: true, validadeDias: null,
    obs: "Dirigido ao Oficial do RI, com a qualificação completa do incorporador e do representante." },
  { id: "requerimento_afetacao", nome: "Requerimento de averbação do patrimônio de afetação", tipos: ["incorporacao"], nivel: "geral", quem: "escritorio", obrigatorio: false, validadeDias: null,
    obs: "Arts. 31-A e 31-B da Lei 4.591/64, incluídos pela Lei 10.931/2004. Opcional, mas se a proposta prevê afetação a averbação é feita junto com o registro." },
  { id: "ata_comissao_representantes", nome: "Ata de constituição da comissão de representantes", tipos: ["incorporacao"], nivel: "geral", quem: "escritorio", obrigatorio: false, validadeDias: null,
    obs: "Art. 50. Sem adquirentes, não afirmar que 'todos os adquirentes se reuniram': declarar a constituição provisória pelo incorporador, com substituição automática na primeira venda. Confirmar com o registrador se aceita a forma provisória." },
  { id: "requerimento_averbacao_construcao", nome: "Requerimento de averbação da construção (se ainda não averbada)", tipos: ["instituicao"], nivel: "geral", quem: "escritorio", obrigatorio: false, validadeDias: null,
    obs: "Art. 167, II, 4, da Lei 6.015/73. Acompanha o habite-se, a CND de obra e a ART/RRT; a averbação antecede a instituição." },
  { id: "requerimento_registro_instituicao", nome: "Requerimento de registro da instituição e especificação do condomínio", tipos: ["instituicao"], nivel: "geral", quem: "escritorio", obrigatorio: true, validadeDias: null,
    obs: "Pede o registro da instituição (art. 167, I, 17, da Lei 6.015/73), o registro da convenção no Livro 3 e, se pedido, a abertura das matrículas das unidades." },
  { id: "instrumento_instituicao", nome: "Instrumento de instituição e especificação de condomínio", tipos: ["instituicao"], nivel: "geral", quem: "escritorio", obrigatorio: true, validadeDias: null,
    obs: "Art. 1.332 do Código Civil e art. 7º da Lei 4.591/64. Escritura pública ou instrumento particular com firma reconhecida, assinado por todos os proprietários. Deve conter a individualização das unidades e partes comuns, a fração ideal de cada uma e a destinação. Confirmar a forma aceita pelo RI antes de redigir." },
  { id: "memorial_descritivo_prefeitura", nome: "Memorial descritivo aprovado na Prefeitura", tipos: ["instituicao"], nivel: "geral", quem: "cliente", obrigatorio: false, validadeDias: null,
    obs: "Se houver: o memorial que acompanhou a aprovação do projeto. Serve de fonte para o memorial de especificações da obra pronta (estrutura, cobertura, acabamentos); o que ele disser tem de bater com o projeto aprovado e com o habite-se." },
  { id: "habite_se", nome: "Habite-se ou Certificado de Conclusão de Obra (Ocupe-se)", tipos: ["instituicao"], nivel: "geral", quem: "cliente", obrigatorio: true, validadeDias: null,
    obs: "Pré-requisito da averbação da construção, que por sua vez antecede a instituição." },
  { id: "cnd_obra_rfb", nome: "CND de obra da Receita Federal (CNO e aferição na DCTFWeb)", tipos: ["instituicao"], nivel: "geral", quem: "cliente", obrigatorio: true, validadeDias: 180,
    obs: "Art. 47 da Lei 8.212/91. Costuma ser o item mais demorado: sem CNO aberto e aferido, leva semanas. Pedir no início." },
  { id: "avcb", nome: "AVCB do Corpo de Bombeiros", tipos: ["instituicao"], nivel: "geral", quem: "cliente", obrigatorio: false, validadeDias: null,
    obs: "Exigível quando a Prefeitura condiciona o habite-se a ele. Para galpões, praticamente sempre." },
  // averbação da construção: não é documento a pedir — a matrícula atualizada mostra se já está averbada;
  // se não estiver, o escritório faz o requerimento de averbação (acima)
  { id: "anuencia_credor", nome: "Anuência do credor hipotecário ou fiduciário", tipos: ["incorporacao","instituicao"], nivel: "geral", quem: "cliente", obrigatorio: false, validadeDias: null,
    obs: "Exigida quando a matrícula registra hipoteca, alienação fiduciária ou penhora: o gravame se sub-roga nas unidades." },
  { id: "certidao_valor_venal", nome: "Certidão de valor venal do imóvel", tipos: ["incorporacao","instituicao"], nivel: "geral", quem: "cliente", obrigatorio: true, validadeDias: 180,
    obs: "Base dos emolumentos. Conferir o endereço: a certidão municipal já veio com logradouro diferente do da matrícula." },
  { id: "certidao_iptu", nome: "Certidão negativa de débitos de IPTU", tipos: ["incorporacao","instituicao"], nivel: "geral", quem: "cliente", obrigatorio: true, validadeDias: 180,
    obs: "Mesmo cuidado com o endereço." },
  // lote de loteamento: as restrições convencionais (uso, recuos, proibição de galpão/indústria…)
  // ficam no registro do loteamento, na matrícula de origem; a matrícula do lote só remete a elas
  { id: "matricula_mae_loteamento", nome: "Matrícula-mãe do loteamento, com as restrições (se o imóvel for lote de loteamento)", para: "certidão de inteiro teor no Registro de Imóveis, com o registro do loteamento e as restrições de uso — confirma se o uso pretendido (galpão, comércio) é permitido",
    tipos: ["incorporacao","instituicao"], nivel: "geral", quem: "cartorio_orgao", obrigatorio: false, validadeDias: 30,
    obs: "Lei 6.766/79, arts. 18 e 26: as restrições urbanísticas convencionais do loteamento ficam no registro dele e obrigam todos os lotes, além do zoneamento municipal. A matrícula do lote costuma só remeter ao registro do loteamento (\"conforme restrições do R.x da matrícula nº…\"): pedir a certidão dessa matrícula de origem e conferir se admite o uso pretendido." },
  { id: "certidao_denominacao", nome: "Certidão de inexistência de denominação do condomínio", tipos: ["instituicao"], nivel: "geral", quem: "cartorio_orgao", obrigatorio: false, validadeDias: 30,
    obs: "Exigida pelos Registros de Imóveis do Paraná: nenhum condomínio da comarca com o mesmo nome." },
  { id: "cadastro_imobiliario", nome: "Boletim de cadastro imobiliário (BCI)", tipos: ["instituicao"], nivel: "geral", quem: "cliente", obrigatorio: false, validadeDias: 180,
    obs: "Exigido no Paraná: o cadastro simplificado do imóvel na Prefeitura." },
  { id: "licenca_ambiental", nome: "Licença ambiental", tipos: ["instituicao"], nivel: "geral", quem: "cliente", obrigatorio: false, validadeDias: null,
    obs: "Quando a atividade ou o município exigir (no Paraná, conforme a Resolução SEDEST 50/2022)." },
  { id: "certidao_numeracao_predial", nome: "Certidão de numeração predial", tipos: ["incorporacao","instituicao"], nivel: "geral", quem: "cliente", obrigatorio: false, validadeDias: null,
    obs: "Quando a Prefeitura emite e quando a matrícula não traz numeração compatível com o projeto." },
  { id: "docs_titular_pj", nome: "Documentos do titular pessoa jurídica", tipos: ["incorporacao","instituicao"], nivel: "geral", quem: "cliente", obrigatorio: false, validadeDias: null,
    obs: "Contrato social consolidado e alterações, cartão CNPJ emitido na data (razão social atual), ato de eleição dos administradores, RG e CPF dos representantes, comprovante de endereço da sede." },
  { id: "docs_titular_pf", nome: "Documentos do titular pessoa física", tipos: ["incorporacao","instituicao"], nivel: "geral", quem: "cliente", obrigatorio: false, validadeDias: null,
    obs: "RG, CPF, certidão de estado civil atualizada, pacto antenupcial registrado se houver, comprovante de endereço e documentos do cônjuge, que também assina." },
  { id: "procuracao", nome: "Instrumento público de mandato", tipos: ["incorporacao","instituicao"], nivel: "geral", quem: "cliente", obrigatorio: false, validadeDias: null,
    obs: "Quando quem assina é procurador; juntar certidão do instrumento. Na incorporação, é a alínea 'm' do art. 32 (mandato do art. 31, § 1º)." },
];
// Os dados que as peças usam (ficha do condomínio). formato: texto, lista,
// data, cpf_cnpj, sim_nao, area_m2, numero_br, fracao, fracao_m2, percentual,
// moeda; "valores" = o que a lista aceita (o mesmo que as peças usam)
const DC_CAMPOS = [
  { id: "tipo_servico", rotulo: "Tipo de serviço", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "lista", origem: "escritorio", obrigatorio: true, valores: ["incorporacao", "instituicao"] },
  { id: "nome_empreendimento", rotulo: "Nome do empreendimento", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "texto", origem: "documento_cliente", obrigatorio: true },
  { id: "cartorio_ri", rotulo: "Cartório de Registro de Imóveis", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "texto", origem: "matricula", obrigatorio: true },
  { id: "matricula_numero", rotulo: "Número da matrícula", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "texto", origem: "matricula", obrigatorio: true },
  { id: "matricula_livro", rotulo: "Livro da matrícula", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "texto", origem: "matricula", obrigatorio: false },
  { id: "registro_aquisicao", rotulo: "Registro do título de aquisição do titular atual", tipos: ["incorporacao"], nivel: "conjunto", formato: "texto", origem: "matricula", obrigatorio: true },
  { id: "descricao_terreno", rotulo: "Descrição do terreno conforme a matrícula", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "texto", origem: "matricula", obrigatorio: true },
  { id: "endereco_imovel", rotulo: "Endereço do imóvel", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "texto", origem: "matricula", obrigatorio: true },
  { id: "cep_imovel", rotulo: "CEP do imóvel", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "texto", origem: "matricula", obrigatorio: true },
  { id: "cidade_uf", rotulo: "Cidade / UF", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "texto", origem: "matricula", obrigatorio: true },
  { id: "cadastro_municipal", rotulo: "Cadastro municipal do imóvel", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "texto", origem: "matricula", obrigatorio: true },
  { id: "area_terreno", rotulo: "Área do terreno", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "area_m2", origem: "matricula", obrigatorio: true },
  { id: "confrontacoes_terreno", rotulo: "Confrontações do terreno", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "texto", origem: "matricula", obrigatorio: true },
  { id: "alvara_numero", rotulo: "Número do alvará de construção", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "texto", origem: "documento_cliente", obrigatorio: true },
  { id: "alvara_data", rotulo: "Data de aprovação do projeto", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "data", origem: "documento_cliente", obrigatorio: true },
  { id: "orgao_aprovador", rotulo: "Órgão que aprovou o projeto", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "texto", origem: "documento_cliente", obrigatorio: false },
  { id: "area_aprovada", rotulo: "Área de aprovação do projeto arquitetônico", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "area_m2", origem: "projeto", obrigatorio: true },
  { id: "numero_pavimentos", rotulo: "Número de pavimentos", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "numero_br", origem: "projeto", obrigatorio: true },
  { id: "numero_unidades", rotulo: "Número de unidades autônomas", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "numero_br", origem: "projeto", obrigatorio: true },
  { id: "destinacao_empreendimento", rotulo: "Destinação do empreendimento", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "lista", origem: "projeto", obrigatorio: true, valores: ["residencial", "comercial", "misto", "industrial"] },
  { id: "padrao_acabamento", rotulo: "Padrão de acabamento", tipos: ["incorporacao"], nivel: "conjunto", formato: "lista", origem: "escritorio", obrigatorio: true, valores: ["Baixo", "Normal", "Alto"] },
  { id: "projeto_padrao_nbr", rotulo: "Projeto-padrão da NBR 12721 adotado", tipos: ["incorporacao"], nivel: "conjunto", formato: "lista", origem: "escritorio", obrigatorio: true, valores: ["R1-B", "R1-N", "R1-A", "RP1Q", "PP-4-B", "PP-4-N", "R8-B", "R8-N", "R8-A", "PIS", "R16-N", "R16-A", "CAL-8", "CSL-8", "CSL-16", "GI"] },
  { id: "cub_sindicato", rotulo: "Sindicato que publicou o CUB", tipos: ["incorporacao"], nivel: "conjunto", formato: "texto", origem: "escritorio", obrigatorio: true },
  { id: "cub_mes", rotulo: "Mês de referência do CUB", tipos: ["incorporacao"], nivel: "conjunto", formato: "data", origem: "escritorio", obrigatorio: true },
  { id: "cub_valor", rotulo: "Valor do CUB por m²", tipos: ["incorporacao"], nivel: "conjunto", formato: "moeda", origem: "escritorio", obrigatorio: true },
  { id: "area_coberta_padrao", rotulo: "Área coberta de padrão, global", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "area_m2", origem: "projeto", obrigatorio: true },
  { id: "area_descoberta_privativa", rotulo: "Área descoberta privativa, global", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "area_m2", origem: "projeto", obrigatorio: false },
  { id: "area_comum_real", rotulo: "Área real de uso comum, global", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "area_m2", origem: "projeto", obrigatorio: true },
  { id: "area_comum_coberta", rotulo: "Área de uso comum coberta de padrão, global (coluna 12)", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "area_m2", origem: "projeto", obrigatorio: false },
  { id: "area_coberta_terreo", rotulo: "Área coberta do pavimento térreo, somadas as unidades", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "area_m2", origem: "projeto", obrigatorio: false },
  { id: "area_coberta_superior", rotulo: "Área coberta do pavimento superior, somadas as unidades", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "area_m2", origem: "projeto", obrigatorio: false },
  { id: "area_real_global", rotulo: "Área real global", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "area_m2", origem: "calculado", obrigatorio: true },
  { id: "area_equivalente_global", rotulo: "Área equivalente em área de custo padrão, global", tipos: ["incorporacao"], nivel: "conjunto", formato: "area_m2", origem: "calculado", obrigatorio: true },
  { id: "custo_basico_global", rotulo: "Custo básico global da edificação", tipos: ["incorporacao"], nivel: "conjunto", formato: "moeda", origem: "calculado", obrigatorio: true },
  { id: "emolumentos_cartoriais", rotulo: "Impostos, taxas e emolumentos cartoriais", tipos: ["incorporacao"], nivel: "conjunto", formato: "moeda", origem: "escritorio", obrigatorio: false },
  { id: "custo_projeto_arquitetonico", rotulo: "Custo do projeto arquitetônico", tipos: ["incorporacao"], nivel: "conjunto", formato: "moeda", origem: "escritorio", obrigatorio: false },
  { id: "custo_projeto_estrutural", rotulo: "Custo do projeto estrutural", tipos: ["incorporacao"], nivel: "conjunto", formato: "moeda", origem: "escritorio", obrigatorio: false },
  { id: "custo_projeto_instalacoes", rotulo: "Custo do projeto de instalações", tipos: ["incorporacao"], nivel: "conjunto", formato: "moeda", origem: "escritorio", obrigatorio: false },
  { id: "custo_projetos_especiais", rotulo: "Custo de projetos especiais", tipos: ["incorporacao"], nivel: "conjunto", formato: "moeda", origem: "escritorio", obrigatorio: false },
  { id: "custo_fundacoes", rotulo: "Fundações (parcela adicional ao projeto-padrão)", tipos: ["incorporacao"], nivel: "conjunto", formato: "moeda", origem: "escritorio", obrigatorio: false },
  { id: "custo_elevadores", rotulo: "Elevadores (parcela adicional ao projeto-padrão)", tipos: ["incorporacao"], nivel: "conjunto", formato: "moeda", origem: "escritorio", obrigatorio: false },
  { id: "custo_outros_servicos", rotulo: "Outros serviços (parcela adicional ao projeto-padrão)", tipos: ["incorporacao"], nivel: "conjunto", formato: "moeda", origem: "escritorio", obrigatorio: false },
  { id: "remuneracao_construtor", rotulo: "Remuneração do construtor", tipos: ["incorporacao"], nivel: "conjunto", formato: "moeda", origem: "escritorio", obrigatorio: false },
  { id: "remuneracao_incorporador", rotulo: "Remuneração do incorporador", tipos: ["incorporacao"], nivel: "conjunto", formato: "moeda", origem: "escritorio", obrigatorio: false },
  { id: "cub_pct_materiais", rotulo: "Parcela de materiais e despesas no custo básico (%)", tipos: ["incorporacao"], nivel: "conjunto", formato: "percentual", origem: "escritorio", obrigatorio: false },
  { id: "custo_global", rotulo: "Custo global da construção", tipos: ["incorporacao"], nivel: "conjunto", formato: "moeda", origem: "calculado", obrigatorio: true },
  { id: "custo_unitario", rotulo: "Custo unitário da obra por m²", tipos: ["incorporacao"], nivel: "conjunto", formato: "moeda", origem: "calculado", obrigatorio: true },
  { id: "tipo_edificacao", rotulo: "Tipo de edificação", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "lista", origem: "escritorio", obrigatorio: false, valores: ["casas", "apartamentos", "salas_lojas", "galpoes"] },
  { id: "destinacao_usos", rotulo: "Usos permitidos nas unidades", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "texto", origem: "escritorio", obrigatorio: false },
  { id: "conv_publico", rotulo: "Atendimento ao público nas unidades", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "sim_nao", origem: "escritorio", obrigatorio: false, valores: ["sim", "nao"] },
  { id: "conv_carga", rotulo: "Carga e descarga com caminhões", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "sim_nao", origem: "escritorio", obrigatorio: false, valores: ["sim", "nao"] },
  { id: "conv_perigosos", rotulo: "Produtos inflamáveis ou perigosos", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "lista", origem: "escritorio", obrigatorio: false, valores: ["com_licenca", "proibidos"] },
  { id: "abrir_matriculas", rotulo: "Abrir as matrículas das unidades agora", tipos: ["instituicao"], nivel: "conjunto", formato: "lista", origem: "escritorio", obrigatorio: false, valores: ["sim", "nao"] },
  { id: "conv_comunicacao", rotulo: "Placas e letreiros nas fachadas", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "lista", origem: "escritorio", obrigatorio: false, valores: ["padrao", "livre"] },
  { id: "regime_construcao", rotulo: "Regime de construção", tipos: ["incorporacao"], nivel: "conjunto", formato: "lista", origem: "escritorio", obrigatorio: true, valores: ["administracao", "empreitada"] },
  { id: "prazo_carencia", rotulo: "Prazo de carência", tipos: ["incorporacao"], nivel: "conjunto", formato: "data", origem: "escritorio", obrigatorio: false },
  { id: "tem_permuta", rotulo: "Há unidades dadas em pagamento do terreno", tipos: ["incorporacao"], nivel: "conjunto", formato: "sim_nao", origem: "escritorio", obrigatorio: true, valores: ["sim", "nao"] },
  { id: "tem_patrimonio_afetacao", rotulo: "Submete ao patrimônio de afetação", tipos: ["incorporacao"], nivel: "conjunto", formato: "sim_nao", origem: "escritorio", obrigatorio: true, valores: ["sim", "nao"] },
  { id: "vagas_total", rotulo: "Quantidade total de vagas de estacionamento", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "numero_br", origem: "projeto", obrigatorio: true },
  { id: "vagas_area_comum", rotulo: "Vagas demarcadas em área de uso comum (campo 3.8.3)", tipos: ["incorporacao"], nivel: "conjunto", formato: "numero_br", origem: "projeto", obrigatorio: true },
  { id: "vagas_acessorias_unidade", rotulo: "Vagas acessórias da unidade autônoma (campo 3.8.2)", tipos: ["incorporacao"], nivel: "conjunto", formato: "numero_br", origem: "projeto", obrigatorio: true },
  { id: "total_folhas_nbr", rotulo: "Total de folhas dos quadros da NBR", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "numero_br", origem: "calculado", obrigatorio: true },
  { id: "construcao_averbada", rotulo: "Construção já averbada na matrícula", tipos: ["instituicao"], nivel: "conjunto", formato: "sim_nao", origem: "matricula", obrigatorio: true, valores: ["sim", "nao"] },
  { id: "habite_se_numero", rotulo: "Número e data do habite-se ou do certificado de conclusão (ocupe-se)", tipos: ["instituicao"], nivel: "conjunto", formato: "texto", origem: "documento_cliente", obrigatorio: true },
  { id: "cno_numero", rotulo: "Número do CNO da obra", tipos: ["instituicao"], nivel: "conjunto", formato: "texto", origem: "documento_cliente", obrigatorio: true },
  { id: "forma_instrumento", rotulo: "Forma do instrumento de instituição", tipos: ["instituicao"], nivel: "conjunto", formato: "lista", origem: "escritorio", obrigatorio: true, valores: ["escritura_publica", "instrumento_particular"] },
  { id: "cidade_assinatura", rotulo: "Cidade da assinatura", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "texto", origem: "escritorio", obrigatorio: true },
  { id: "data_assinatura", rotulo: "Data da assinatura das peças", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "data", origem: "escritorio", obrigatorio: true },
  { id: "ata_hora", rotulo: "Horário da ata da comissão de representantes", tipos: ["incorporacao"], nivel: "conjunto", formato: "texto", origem: "escritorio", obrigatorio: false },
  { id: "historico_vintenario_atos", rotulo: "Histórico vintenário: os atos da cadeia dominial", tipos: ["incorporacao"], nivel: "conjunto", formato: "texto", origem: "documento_cliente", obrigatorio: true },
  { id: "certidao_vintenaria_ref", rotulo: "Certidão vintenária: data de expedição, cartório e protocolo", tipos: ["incorporacao"], nivel: "conjunto", formato: "texto", origem: "documento_cliente", obrigatorio: true },
  { id: "prenotacao_data", rotulo: "Data da prenotação", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "data", origem: "cartorio_orgao", obrigatorio: false },
  { id: "prenotacao_prazo", rotulo: "Prazo final para cumprir exigências", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "data", origem: "cartorio_orgao", obrigatorio: false },
  { id: "unidade_indice", rotulo: "Número de ordem da unidade nas peças", tipos: ["incorporacao","instituicao"], nivel: "unidade", formato: "numero_br", origem: "calculado", obrigatorio: true },
  { id: "unidade_designacao", rotulo: "Designação da unidade", tipos: ["incorporacao","instituicao"], nivel: "unidade", formato: "texto", origem: "projeto", obrigatorio: true },
  { id: "unidade_destinacao", rotulo: "Destinação da unidade", tipos: ["incorporacao","instituicao"], nivel: "unidade", formato: "lista", origem: "projeto", obrigatorio: true, valores: ["residencial", "comercial", "misto", "industrial"] },
  { id: "unidade_area_coberta_padrao", rotulo: "Área coberta de padrão (coluna 20)", tipos: ["incorporacao","instituicao"], nivel: "unidade", formato: "area_m2", origem: "projeto", obrigatorio: true },
  { id: "unidade_area_descoberta", rotulo: "Área coberta de padrão diferente ou descoberta (coluna 21)", tipos: ["incorporacao","instituicao"], nivel: "unidade", formato: "area_m2", origem: "projeto", obrigatorio: false },
  { id: "unidade_area_acessoria", rotulo: "Outras áreas privativas acessórias (Quadro IV B, coluna C)", tipos: ["incorporacao","instituicao"], nivel: "unidade", formato: "area_m2", origem: "escritorio", obrigatorio: false },
  { id: "unidade_observacao_nbr", rotulo: "Observação da unidade no Quadro IV B", tipos: ["incorporacao","instituicao"], nivel: "unidade", formato: "texto", origem: "escritorio", obrigatorio: false },
  { id: "unidade_area_privativa_total", rotulo: "Área privativa total (coluna 23)", tipos: ["incorporacao","instituicao"], nivel: "unidade", formato: "area_m2", origem: "calculado", obrigatorio: true },
  { id: "unidade_area_comum_rateada", rotulo: "Área de uso comum rateada (coluna 35)", tipos: ["incorporacao","instituicao"], nivel: "unidade", formato: "area_m2", origem: "calculado", obrigatorio: true },
  { id: "unidade_area_total", rotulo: "Área total da unidade (coluna 37)", tipos: ["incorporacao","instituicao"], nivel: "unidade", formato: "area_m2", origem: "calculado", obrigatorio: true },
  { id: "unidade_area_equivalente", rotulo: "Área equivalente em área de custo padrão (coluna 38)", tipos: ["incorporacao"], nivel: "unidade", formato: "area_m2", origem: "calculado", obrigatorio: true },
  { id: "unidade_coeficiente", rotulo: "Coeficiente de proporcionalidade / fração ideal (coluna 31)", tipos: ["incorporacao","instituicao"], nivel: "unidade", formato: "fracao", origem: "calculado", obrigatorio: true },
  { id: "unidade_fracao_percentual", rotulo: "Fração ideal em percentual", tipos: ["incorporacao","instituicao"], nivel: "unidade", formato: "percentual", origem: "calculado", obrigatorio: false },
  { id: "unidade_custo", rotulo: "Custo de construção da unidade", tipos: ["incorporacao"], nivel: "unidade", formato: "moeda", origem: "calculado", obrigatorio: true },
  { id: "unidade_composicao", rotulo: "Composição da unidade por pavimento", tipos: ["incorporacao","instituicao"], nivel: "unidade", formato: "texto", origem: "projeto", obrigatorio: true },
  { id: "unidade_confrontacoes", rotulo: "Confrontações da unidade", tipos: ["incorporacao","instituicao"], nivel: "unidade", formato: "texto", origem: "projeto", obrigatorio: true },
  { id: "unidade_vaga_identificacao", rotulo: "Identificação da vaga no projeto", tipos: ["incorporacao","instituicao"], nivel: "unidade", formato: "texto", origem: "projeto", obrigatorio: false },
  { id: "unidade_vaga_largura", rotulo: "Largura da vaga", tipos: ["incorporacao","instituicao"], nivel: "unidade", formato: "numero_br", origem: "projeto", obrigatorio: false },
  { id: "unidade_vaga_comprimento", rotulo: "Comprimento da vaga", tipos: ["incorporacao","instituicao"], nivel: "unidade", formato: "numero_br", origem: "projeto", obrigatorio: false },
  { id: "unidade_vaga_area", rotulo: "Área da vaga", tipos: ["incorporacao","instituicao"], nivel: "unidade", formato: "area_m2", origem: "calculado", obrigatorio: false },
  { id: "unidade_quantidade_identicas", rotulo: "Quantidade de unidades idênticas", tipos: ["incorporacao"], nivel: "unidade", formato: "numero_br", origem: "escritorio", obrigatorio: true },
  { id: "unidade_sub_rogada", rotulo: "Unidade dada em pagamento do terreno", tipos: ["incorporacao"], nivel: "unidade", formato: "sim_nao", origem: "escritorio", obrigatorio: true, valores: ["sim", "nao"] },
  { id: "confrontacoes_area_comum", rotulo: "Confrontações da área comum do condomínio", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "texto", origem: "projeto", obrigatorio: true },
  { id: "descricao_condominio", rotulo: "Descrição do condomínio", tipos: ["incorporacao"], nivel: "conjunto", formato: "texto", origem: "projeto", obrigatorio: true },
  { id: "partes_comuns", rotulo: "Partes comuns do condomínio", tipos: ["incorporacao"], nivel: "conjunto", formato: "texto", origem: "projeto", obrigatorio: true },
  { id: "pessoa_papel", rotulo: "Papel da pessoa no processo", tipos: ["incorporacao","instituicao"], nivel: "pessoa", formato: "lista", origem: "documento_cliente", obrigatorio: true, valores: ["proprietario", "incorporador", "procurador"] },
  { id: "pessoa_tipo", rotulo: "Pessoa física ou jurídica", tipos: ["incorporacao","instituicao"], nivel: "pessoa", formato: "lista", origem: "documento_cliente", obrigatorio: true, valores: ["pessoa_juridica", "pessoa_fisica"] },
  { id: "pessoa_nome", rotulo: "Nome ou razão social", tipos: ["incorporacao","instituicao"], nivel: "pessoa", formato: "texto", origem: "documento_cliente", obrigatorio: true },
  { id: "pessoa_cpf_cnpj", rotulo: "CPF ou CNPJ", tipos: ["incorporacao","instituicao"], nivel: "pessoa", formato: "cpf_cnpj", origem: "documento_cliente", obrigatorio: true },
  { id: "pessoa_qualificacao", rotulo: "Qualificação completa para as peças", tipos: ["incorporacao","instituicao"], nivel: "pessoa", formato: "texto", origem: "documento_cliente", obrigatorio: false },
  { id: "pessoa_endereco", rotulo: "Endereço da sede ou residência", tipos: ["incorporacao","instituicao"], nivel: "pessoa", formato: "texto", origem: "documento_cliente", obrigatorio: true },
  { id: "representante_nome", rotulo: "Nome do representante que assina", tipos: ["incorporacao","instituicao"], nivel: "pessoa", formato: "texto", origem: "documento_cliente", obrigatorio: false },
  { id: "representante_cpf", rotulo: "CPF do representante", tipos: ["incorporacao","instituicao"], nivel: "pessoa", formato: "cpf_cnpj", origem: "documento_cliente", obrigatorio: false },
  { id: "representante_residencia", rotulo: "Residência e domicílio do representante", tipos: ["incorporacao","instituicao"], nivel: "pessoa", formato: "texto", origem: "documento_cliente", obrigatorio: false },
  { id: "representante_nacionalidade", rotulo: "Nacionalidade do representante", tipos: ["incorporacao","instituicao"], nivel: "pessoa", formato: "texto", origem: "documento_cliente", obrigatorio: false },
  { id: "representante_cargo", rotulo: "Cargo do representante na empresa", tipos: ["incorporacao","instituicao"], nivel: "pessoa", formato: "texto", origem: "documento_cliente", obrigatorio: false },
  { id: "representante_feminino", rotulo: "Representante do gênero feminino", tipos: ["incorporacao","instituicao"], nivel: "pessoa", formato: "sim_nao", origem: "documento_cliente", obrigatorio: false, valores: ["sim", "nao"] },
  { id: "rt_nome", rotulo: "Responsável técnico", tipos: ["incorporacao","instituicao"], nivel: "pessoa", formato: "texto", origem: "documento_cliente", obrigatorio: true },
  { id: "rt_registro", rotulo: "Registro profissional (CAU ou CREA)", tipos: ["incorporacao","instituicao"], nivel: "pessoa", formato: "texto", origem: "documento_cliente", obrigatorio: true },
  { id: "rt_rrt_art", rotulo: "Número do RRT ou da ART", tipos: ["incorporacao","instituicao"], nivel: "pessoa", formato: "texto", origem: "documento_cliente", obrigatorio: true },
  { id: "rt_endereco", rotulo: "Endereço do responsável técnico", tipos: ["incorporacao","instituicao"], nivel: "pessoa", formato: "texto", origem: "documento_cliente", obrigatorio: false },
  { id: "eh_incorporacao", rotulo: "Fluxo é incorporação", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "sim_nao", origem: "calculado", obrigatorio: true, valores: ["sim", "nao"] },
  { id: "eh_instituicao", rotulo: "Fluxo é instituição", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "sim_nao", origem: "calculado", obrigatorio: true, valores: ["sim", "nao"] },
  { id: "tem_vagas", rotulo: "O empreendimento tem vagas de garagem", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "sim_nao", origem: "calculado", obrigatorio: true, valores: ["sim", "nao"] },
  { id: "proprietarios_quantidade", rotulo: "Quantidade de titulares do domínio", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "numero_br", origem: "documento_cliente", obrigatorio: true },
  { id: "unidade_tem_vaga", rotulo: "A unidade tem vaga vinculada", tipos: ["incorporacao","instituicao"], nivel: "unidade", formato: "sim_nao", origem: "projeto", obrigatorio: true, valores: ["sim", "nao"] },
  { id: "unidade_area_comum_coberta_padrao", rotulo: "Área de divisão proporcional coberta padrão (coluna 32)", tipos: ["incorporacao","instituicao"], nivel: "unidade", formato: "area_m2", origem: "calculado", obrigatorio: true },
  { id: "unidade_fracao_m2", rotulo: "Fração ideal do terreno em m²", tipos: ["incorporacao","instituicao"], nivel: "unidade", formato: "fracao_m2", origem: "calculado", obrigatorio: true },
  { id: "pessoa_pj", rotulo: "Titular é pessoa jurídica", tipos: ["incorporacao","instituicao"], nivel: "pessoa", formato: "sim_nao", origem: "calculado", obrigatorio: true, valores: ["sim", "nao"] },
  { id: "pessoa_pf", rotulo: "Titular é pessoa física", tipos: ["incorporacao","instituicao"], nivel: "pessoa", formato: "sim_nao", origem: "calculado", obrigatorio: true, valores: ["sim", "nao"] },
  { id: "pessoa_feminino", rotulo: "Titular pessoa física do gênero feminino", tipos: ["incorporacao","instituicao"], nivel: "pessoa", formato: "sim_nao", origem: "documento_cliente", obrigatorio: false, valores: ["sim", "nao"] },
  { id: "conjuge_feminino", rotulo: "Cônjuge do gênero feminino", tipos: ["incorporacao","instituicao"], nivel: "pessoa", formato: "sim_nao", origem: "documento_cliente", obrigatorio: false, valores: ["sim", "nao"] },
  { id: "pessoa_natureza_juridica", rotulo: "Natureza jurídica da sociedade", tipos: ["incorporacao","instituicao"], nivel: "pessoa", formato: "texto", origem: "documento_cliente", obrigatorio: false },
  { id: "pessoa_registro_junta", rotulo: "Registro na Junta Comercial (NIRE)", tipos: ["incorporacao","instituicao"], nivel: "pessoa", formato: "texto", origem: "documento_cliente", obrigatorio: false },
  { id: "pessoa_nacionalidade", rotulo: "Nacionalidade", tipos: ["incorporacao","instituicao"], nivel: "pessoa", formato: "texto", origem: "documento_cliente", obrigatorio: false },
  { id: "pessoa_estado_civil", rotulo: "Estado civil", tipos: ["incorporacao","instituicao"], nivel: "pessoa", formato: "lista", origem: "documento_cliente", obrigatorio: false, valores: ["solteiro", "casado", "uniao_estavel", "divorciado", "separado", "viuvo"] },
  { id: "pessoa_regime_bens", rotulo: "Regime de bens", tipos: ["incorporacao","instituicao"], nivel: "pessoa", formato: "lista", origem: "documento_cliente", obrigatorio: false, valores: ["comunhao_parcial", "comunhao_universal", "separacao_convencional", "separacao_obrigatoria", "participacao_aquestos"] },
  { id: "pessoa_profissao", rotulo: "Profissão", tipos: ["incorporacao","instituicao"], nivel: "pessoa", formato: "texto", origem: "documento_cliente", obrigatorio: false },
  { id: "pessoa_rg", rotulo: "RG e órgão expedidor", tipos: ["incorporacao","instituicao"], nivel: "pessoa", formato: "texto", origem: "documento_cliente", obrigatorio: false },
  { id: "pessoa_fracao_titularidade", rotulo: "Fração de titularidade do imóvel", tipos: ["incorporacao","instituicao"], nivel: "pessoa", formato: "fracao", origem: "matricula", obrigatorio: false },
  { id: "conjuge_nome", rotulo: "Nome do cônjuge", tipos: ["incorporacao","instituicao"], nivel: "pessoa", formato: "texto", origem: "documento_cliente", obrigatorio: false },
  { id: "conjuge_cpf", rotulo: "CPF do cônjuge", tipos: ["incorporacao","instituicao"], nivel: "pessoa", formato: "cpf_cnpj", origem: "documento_cliente", obrigatorio: false },
  { id: "conjuge_rg", rotulo: "RG do cônjuge", tipos: ["incorporacao","instituicao"], nivel: "pessoa", formato: "texto", origem: "documento_cliente", obrigatorio: false },
  { id: "prazo_carencia_existe", rotulo: "Há prazo de carência", tipos: ["incorporacao"], nivel: "conjunto", formato: "sim_nao", origem: "calculado", obrigatorio: true, valores: ["sim", "nao"] },
  { id: "tem_forro", rotulo: "A edificação tem forro", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "sim_nao", origem: "projeto", obrigatorio: true, valores: ["sim", "nao"] },
  { id: "tem_escada", rotulo: "A edificação tem escada", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "sim_nao", origem: "projeto", obrigatorio: true, valores: ["sim", "nao"] },
  { id: "pe_direito_livre", rotulo: "Pé-direito livre", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "numero_br", origem: "projeto", obrigatorio: false },
  { id: "vao_livre_estrutura", rotulo: "Vão livre entre pilares", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "numero_br", origem: "projeto", obrigatorio: false },
  { id: "piso_capacidade_carga", rotulo: "Capacidade de carga do piso em t/m²", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "numero_br", origem: "projeto", obrigatorio: false },
  { id: "md_fundacoes", rotulo: "Memorial — fundações", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "texto", origem: "projeto", obrigatorio: true },
  { id: "md_impermeabilizacao", rotulo: "Memorial — impermeabilização", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "texto", origem: "projeto", obrigatorio: true },
  { id: "md_estrutura", rotulo: "Memorial — estrutura", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "texto", origem: "projeto", obrigatorio: true },
  { id: "md_laje_piso", rotulo: "Memorial — laje de piso", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "texto", origem: "projeto", obrigatorio: false },
  { id: "md_escada", rotulo: "Memorial — escada", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "texto", origem: "projeto", obrigatorio: false },
  { id: "md_fechamento", rotulo: "Memorial — fechamento e paredes", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "texto", origem: "projeto", obrigatorio: false },
  { id: "md_piso", rotulo: "Memorial — piso", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "texto", origem: "projeto", obrigatorio: true },
  { id: "md_cobertura", rotulo: "Memorial — cobertura", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "texto", origem: "projeto", obrigatorio: true },
  { id: "md_esquadrias", rotulo: "Memorial — esquadrias e portões", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "texto", origem: "projeto", obrigatorio: true },
  { id: "md_acabamentos_internos", rotulo: "Memorial — revestimentos e acabamentos internos", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "texto", origem: "projeto", obrigatorio: true },
  { id: "md_forro", rotulo: "Memorial — forro", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "texto", origem: "projeto", obrigatorio: false },
  { id: "md_eletrica", rotulo: "Memorial — instalações elétricas", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "texto", origem: "projeto", obrigatorio: true },
  { id: "md_hidraulica", rotulo: "Memorial — instalações hidráulicas e sanitárias", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "texto", origem: "projeto", obrigatorio: true },
  { id: "md_incendio", rotulo: "Memorial — prevenção e combate a incêndio", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "texto", origem: "projeto", obrigatorio: false },
  { id: "md_pintura", rotulo: "Memorial — pintura", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "texto", origem: "projeto", obrigatorio: true },
  { id: "md_areas_externas", rotulo: "Memorial — áreas de uso comum externas", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "texto", origem: "projeto", obrigatorio: true },
  { id: "equipamentos_descricao", rotulo: "Equipamentos da edificação (Quadro VI da NBR)", tipos: ["incorporacao"], nivel: "conjunto", formato: "texto", origem: "projeto", obrigatorio: false },
  { id: "equipamentos_tipo", rotulo: "Equipamentos — tipo ou marca (Quadro VI)", tipos: ["incorporacao"], nivel: "conjunto", formato: "texto", origem: "escritorio", obrigatorio: false },
  { id: "equipamentos_acabamento", rotulo: "Equipamentos — acabamento (Quadro VI)", tipos: ["incorporacao"], nivel: "conjunto", formato: "texto", origem: "escritorio", obrigatorio: false },
  { id: "equipamentos_detalhes", rotulo: "Equipamentos — detalhes gerais (Quadro VI)", tipos: ["incorporacao"], nivel: "conjunto", formato: "texto", origem: "escritorio", obrigatorio: false },
  { id: "nbr_fator_descoberta", rotulo: "Coeficiente da área descoberta na área equivalente (NBR)", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "numero_br", origem: "escritorio", obrigatorio: false },
  { id: "numero_projeto_planta", rotulo: "Número do projeto/planta aprovado (Quadro V)", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "texto", origem: "projeto", obrigatorio: false },
  { id: "nbr_pavimentos_especiais", rotulo: "Pavimentos especiais e garagens (Quadro V, item e)", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "texto", origem: "escritorio", obrigatorio: false },
  { id: "nbr_outras_indicacoes", rotulo: "Outras indicações (Quadro V, item g)", tipos: ["incorporacao","instituicao"], nivel: "conjunto", formato: "texto", origem: "escritorio", obrigatorio: false },
  { id: "custo_equipamentos", rotulo: "Equipamentos e instalações (parcela adicional ao projeto-padrão)", tipos: ["incorporacao"], nivel: "conjunto", formato: "moeda", origem: "escritorio", obrigatorio: false },
  { id: "custo_playground", rotulo: "Playground (parcela adicional ao projeto-padrão)", tipos: ["incorporacao"], nivel: "conjunto", formato: "moeda", origem: "escritorio", obrigatorio: false },
  { id: "custo_obras_complementares", rotulo: "Obras e serviços complementares (parcela adicional ao projeto-padrão)", tipos: ["incorporacao"], nivel: "conjunto", formato: "moeda", origem: "escritorio", obrigatorio: false },
];
const dcSemAcento = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
// O modelo que o serviço fechado sugere, pelo que está escrito no orçamento
// (referência, tipo, serviços, etapas e escopo). Incorporação ganha de
// instituição: a incorporação termina com a instituição.
function dcModeloSugerido(textos) {
  const t = dcSemAcento((Array.isArray(textos) ? textos : [textos]).filter(Boolean).join(" \n "));
  if (!t) return "";
  if (t.includes("incorporacao")) return "incorporacao";
  if (DC_MODELOS[0].chaves.some((k) => t.includes(k))) return "instituicao";
  return "";
}
// Os documentos do modelo, prontos para o servidor: primeiro o que o cliente
// envia, depois o que se pede a cartório/órgão, por último o que o escritório
// produz (na ordem do catálogo dentro de cada grupo)
function dcDocsDoModelo(modeloId) {
  const ordem = { cliente: 0, cartorio_orgao: 1, escritorio: 2 };
  const docs = DC_CATALOGO.filter((d) => d.tipos.includes(modeloId))
    .map((d, i) => ({ d, i })).sort((x, y) => (ordem[x.d.quem] - ordem[y.d.quem]) || (x.i - y.i)).map(({ d }) => ({
      modeloId: d.id, nome: (d.nomePorModelo && d.nomePorModelo[modeloId]) || d.nome, para: d.para || "", nivel: d.nivel, quem: d.quem === "cliente" ? "cliente" : "escritorio",
      fonte: d.quem === "cartorio_orgao" ? "cartorio" : "", obrigatorio: (d.obrigatorioPorModelo && modeloId in d.obrigatorioPorModelo ? d.obrigatorioPorModelo[modeloId] : d.obrigatorio) !== false, validadeDias: d.validadeDias || 0, obs: d.obs || "" }));
  return { gerais: docs.filter((d) => d.nivel !== "unidade"), porUnidade: docs.filter((d) => d.nivel === "unidade") };
}
// Validade de uma certidão: emitida em X, vale N dias → vence em, faltam
function dcValidade(entrada, hojeISO) {
  const e = entrada || {};
  const dias = Number(e.validadeDias) || 0;
  const em = String(e.emitidoEm || "").slice(0, 10);
  if (!dias || !/^\d{4}-\d{2}-\d{2}$/.test(em)) return null;
  const venc = new Date(em + "T12:00:00Z"); venc.setUTCDate(venc.getUTCDate() + dias);
  const hoje = new Date(String(hojeISO || new Date().toISOString()).slice(0, 10) + "T12:00:00Z");
  const faltam = Math.round((venc - hoje) / 86400000);
  return { vence: venc.toISOString().slice(0, 10), faltam, situacao: faltam < 0 ? "vencida" : faltam <= 15 ? "vencendo" : "ok" };
}
// ── Modelos da documentação: fim da parte pura ─────────────────
