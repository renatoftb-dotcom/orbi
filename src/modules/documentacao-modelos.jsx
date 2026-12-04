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
// quem: cliente (envia) · escritorio (produz) · cartorio_orgao (o escritório pede)
const DC_CATALOGO = [
  { id: "matricula_atualizada", nome: "Certidão de matrícula atualizada com negativa de ônus", tipos: ["incorporacao","instituicao"], nivel: "geral", quem: "cartorio_orgao", obrigatorio: true, validadeDias: 30,
    obs: "Título de propriedade, art. 32 'a'. Na instituição é o primeiro documento a pedir: indica se a construção já está averbada. A descrição do terreno usada nas peças deve ser copiada dela caractere a caractere." },
  { id: "titulo_aquisitivo", nome: "Certidão ou traslado digital da escritura de aquisição", tipos: ["incorporacao","instituicao"], nivel: "geral", quem: "cliente", obrigatorio: true, validadeDias: null,
    obs: "Art. 32 'a'. O RI pode exigir o traslado da escritura mesmo com o registro já lançado na matrícula. Pedir sempre, com livro e folhas." },
  { id: "historico_vintenario", nome: "Histórico vintenário dos títulos de domínio", tipos: ["incorporacao","instituicao"], nivel: "geral", quem: "escritorio", obrigatorio: true, validadeDias: null,
    obs: "Art. 32 'b'. Elaborado a partir da certidão de filiação vintenária; deve cobrir no mínimo 20 anos e citar o título de aquisição atual. Fechar com parágrafo declarando a conferência ato a ato e a inexistência de ato posterior." },
  { id: "certidao_filiacao_vintenaria", nome: "Certidão de filiação vintenária do RI", tipos: ["incorporacao","instituicao"], nivel: "geral", quem: "cartorio_orgao", obrigatorio: true, validadeDias: 30,
    obs: "Base do histórico vintenário. É a fonte, não a peça; guardar junto para conferência do registrador." },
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
  { id: "cnd_previdenciaria", nome: "Certidão negativa de débitos previdenciários", tipos: ["incorporacao"], nivel: "geral", quem: "cliente", obrigatorio: true, validadeDias: 180,
    obs: "Art. 32 'f'. Hoje absorvida pela certidão conjunta RFB/PGFN, mas o RI pode pedir em separado." },
  { id: "atestado_idoneidade_financeira", nome: "Atestado de idoneidade financeira", tipos: ["incorporacao"], nivel: "geral", quem: "cliente", obrigatorio: true, validadeDias: 180,
    obs: "Art. 32 'o'. Emitido por instituição financeira em nome do incorporador." },
  { id: "projeto_aprovado", nome: "Projeto aprovado pela Prefeitura, com carimbo de aprovação", tipos: ["incorporacao","instituicao"], nivel: "geral", quem: "cliente", obrigatorio: true, validadeDias: null,
    obs: "Art. 32 'c'. Original, cópia autenticada ou arquivo com assinatura digital. É a fonte de verdade para áreas, composição dos cômodos, vagas e confrontações. Conferir CAU/CREA e CNPJ do carimbo." },
  { id: "alvara_construcao", nome: "Alvará de construção", tipos: ["incorporacao","instituicao"], nivel: "geral", quem: "cliente", obrigatorio: true, validadeDias: null,
    obs: "Número e data de deferimento. A área coberta do Quadro I tem de ser idêntica à área licenciada." },
  { id: "quadros_nbr_12721", nome: "Quadros da ABNT NBR 12721, assinados pelo incorporador e pelo responsável técnico", tipos: ["incorporacao","instituicao"], nivel: "geral", quem: "escritorio", obrigatorio: true, validadeDias: null,
    obs: "Art. 32 'e' e 'h'. Na incorporação, o conjunto completo (Informações Preliminares e Quadros I a VIII). Na instituição, o quadro de áreas (Quadro II e Quadro IV-B), sem avaliação de custo. Sem as assinaturas digitais de ambos a qualificação fica prejudicada e o título volta." },
  { id: "art_rrt", nome: "ART ou RRT do responsável técnico pelos cálculos e memoriais", tipos: ["incorporacao","instituicao"], nivel: "geral", quem: "cliente", obrigatorio: true, validadeDias: null,
    obs: "Conferir número, CAU/CREA, CEP e logradouro da obra contra o carimbo do projeto e contra o SICCAU. Divergências entre RRT, carimbo e planilha são exigência certa." },
  { id: "memorial_incorporacao", nome: "Memorial de incorporação", tipos: ["incorporacao"], nivel: "geral", quem: "escritorio", obrigatorio: true, validadeDias: null,
    obs: "Peça central do art. 32. Reúne descrição do terreno, titularidade, discriminação das partes, áreas e frações por unidade, confrontações, valor global, carência, permuta e vagas." },
  { id: "memorial_descritivo_geral", nome: "Memorial descritivo das especificações da obra", tipos: ["incorporacao","instituicao"], nivel: "geral", quem: "escritorio", obrigatorio: true, validadeDias: null,
    obs: "Art. 32 'g'. Acabamentos, estrutura, cobertura e instalações, conforme os cortes e as notas do projeto. Assinado pelo responsável técnico." },
  { id: "memorial_descritivo_unidade", nome: "Memorial descritivo por unidade autônoma", tipos: ["incorporacao","instituicao"], nivel: "unidade", quem: "escritorio", obrigatorio: true, validadeDias: null,
    obs: "Uma peça por unidade, com dados de área, fração ideal, composição e confrontações. Falta de uma só unidade já gerou devolução." },
  { id: "discriminacao_fracoes_ideais", nome: "Discriminação das frações ideais do terreno por unidade", tipos: ["incorporacao","instituicao"], nivel: "geral", quem: "escritorio", obrigatorio: true, validadeDias: null,
    obs: "Art. 32 'i' e art. 1.332, II, do Código Civil. Sai do Quadro II (coluna 31) e tem de bater com o memorial e a convenção." },
  { id: "minuta_convencao", nome: "Minuta da convenção de condomínio", tipos: ["incorporacao","instituicao"], nivel: "geral", quem: "escritorio", obrigatorio: true, validadeDias: null,
    obs: "Art. 32 'j' e arts. 1.333 e 1.334 do Código Civil. Na instituição, assinada por titulares de no mínimo 2/3 das frações ideais. Vagas em área comum não podem ser declaradas alienáveis em separado." },
  { id: "declaracao_vagas", nome: "Declaração sobre o número de veículos e as vagas de garagem", tipos: ["incorporacao"], nivel: "geral", quem: "escritorio", obrigatorio: true, validadeDias: null,
    obs: "Art. 32 'k'. Localização, identificação, dimensões, tipo, forma de utilização e quantidade total." },
  { id: "declaracao_carencia", nome: "Declaração expressa de prazo de carência", tipos: ["incorporacao"], nivel: "geral", quem: "escritorio", obrigatorio: true, validadeDias: null,
    obs: "Art. 32 'n' e art. 34. Declarar o prazo ou declarar expressamente que não há carência; o silêncio não serve." },
  { id: "declaracao_permuta", nome: "Declaração sobre a parcela do preço e eventual permuta do terreno", tipos: ["incorporacao"], nivel: "geral", quem: "escritorio", obrigatorio: true, validadeDias: null,
    obs: "Art. 32 'l' e art. 39, II. Havendo unidades dadas em pagamento do terreno, as colunas 43 a 47 do Quadro IV A passam a ser preenchidas; não havendo, ficam vazias." },
  { id: "declaracao_proprietario_unico", nome: "Declaração de proprietário único", tipos: ["incorporacao"], nivel: "geral", quem: "escritorio", obrigatorio: false, validadeDias: null,
    obs: "Quando o incorporador é o único titular do domínio. Tem de ser coerente com a ata da comissão de representantes." },
  { id: "contrato_padrao", nome: "Minuta do contrato padrão de venda das unidades", tipos: ["incorporacao"], nivel: "geral", quem: "escritorio", obrigatorio: true, validadeDias: null,
    obs: "Art. 32 'p' e art. 67, com o quadro-resumo da Lei 13.786/2018." },
  { id: "requerimento_registro", nome: "Requerimento de registro da incorporação", tipos: ["incorporacao"], nivel: "geral", quem: "escritorio", obrigatorio: true, validadeDias: null,
    obs: "Dirigido ao Oficial do RI, com a qualificação completa do incorporador e do representante." },
  { id: "requerimento_afetacao", nome: "Requerimento de averbação do patrimônio de afetação", tipos: ["incorporacao"], nivel: "geral", quem: "escritorio", obrigatorio: false, validadeDias: null,
    obs: "Arts. 31-A e 31-B da Lei 4.591/64, incluídos pela Lei 10.931/2004. Opcional, mas se a proposta prevê afetação a averbação é feita junto com o registro." },
  { id: "ata_comissao_representantes", nome: "Ata de constituição da comissão de representantes", tipos: ["incorporacao"], nivel: "geral", quem: "escritorio", obrigatorio: false, validadeDias: null,
    obs: "Art. 50. Sem adquirentes, não afirmar que 'todos os adquirentes se reuniram': declarar a constituição provisória pelo incorporador, com substituição automática na primeira venda. Confirmar com o registrador se aceita a forma provisória." },
  { id: "instrumento_instituicao", nome: "Instrumento de instituição e especificação de condomínio", tipos: ["instituicao"], nivel: "geral", quem: "escritorio", obrigatorio: true, validadeDias: null,
    obs: "Art. 1.332 do Código Civil e art. 7º da Lei 4.591/64. Escritura pública ou instrumento particular com firma reconhecida, assinado por todos os proprietários. Deve conter a individualização das unidades e partes comuns, a fração ideal de cada uma e a destinação. Confirmar a forma aceita pelo RI antes de redigir." },
  { id: "habite_se", nome: "Habite-se ou Certificado de Conclusão de Obra", tipos: ["instituicao"], nivel: "geral", quem: "cliente", obrigatorio: true, validadeDias: null,
    obs: "Pré-requisito da averbação da construção, que por sua vez antecede a instituição." },
  { id: "cnd_obra_rfb", nome: "CND de obra da Receita Federal (CNO e aferição na DCTFWeb)", tipos: ["instituicao"], nivel: "geral", quem: "cliente", obrigatorio: true, validadeDias: 180,
    obs: "Art. 47 da Lei 8.212/91. Costuma ser o item mais demorado: sem CNO aberto e aferido, leva semanas. Pedir no início." },
  { id: "avcb", nome: "AVCB do Corpo de Bombeiros", tipos: ["instituicao"], nivel: "geral", quem: "cliente", obrigatorio: false, validadeDias: null,
    obs: "Exigível quando a Prefeitura condiciona o habite-se a ele. Para galpões, praticamente sempre." },
  { id: "averbacao_construcao", nome: "Averbação da construção na matrícula", tipos: ["instituicao"], nivel: "geral", quem: "cartorio_orgao", obrigatorio: true, validadeDias: null,
    obs: "Art. 167, II, nº 4, da Lei 6.015/73. Tem de estar lançada antes do registro da instituição. Se a matrícula não a trouxer, é a primeira etapa do serviço." },
  { id: "anuencia_credor", nome: "Anuência do credor hipotecário ou fiduciário", tipos: ["incorporacao","instituicao"], nivel: "geral", quem: "cliente", obrigatorio: false, validadeDias: null,
    obs: "Exigida quando a matrícula registra hipoteca, alienação fiduciária ou penhora: o gravame se sub-roga nas unidades." },
  { id: "certidao_valor_venal", nome: "Certidão de valor venal do imóvel", tipos: ["incorporacao","instituicao"], nivel: "geral", quem: "cliente", obrigatorio: true, validadeDias: 180,
    obs: "Base dos emolumentos. Conferir o endereço: a certidão municipal já veio com logradouro diferente do da matrícula." },
  { id: "certidao_iptu", nome: "Certidão negativa de débitos de IPTU", tipos: ["incorporacao","instituicao"], nivel: "geral", quem: "cliente", obrigatorio: true, validadeDias: 180,
    obs: "Mesmo cuidado com o endereço." },
  { id: "certidao_numeracao_predial", nome: "Certidão de numeração predial", tipos: ["incorporacao","instituicao"], nivel: "geral", quem: "cliente", obrigatorio: false, validadeDias: null,
    obs: "Quando a Prefeitura emite e quando a matrícula não traz numeração compatível com o projeto." },
  { id: "docs_titular_pj", nome: "Documentos do titular pessoa jurídica", tipos: ["incorporacao","instituicao"], nivel: "geral", quem: "cliente", obrigatorio: false, validadeDias: null,
    obs: "Contrato social consolidado e alterações, cartão CNPJ emitido na data (razão social atual), ato de eleição dos administradores, RG e CPF dos representantes, comprovante de endereço da sede." },
  { id: "docs_titular_pf", nome: "Documentos do titular pessoa física", tipos: ["incorporacao","instituicao"], nivel: "geral", quem: "cliente", obrigatorio: false, validadeDias: null,
    obs: "RG, CPF, certidão de estado civil atualizada, pacto antenupcial registrado se houver, comprovante de endereço e documentos do cônjuge, que também assina." },
  { id: "procuracao", nome: "Instrumento público de mandato", tipos: ["incorporacao","instituicao"], nivel: "geral", quem: "cliente", obrigatorio: false, validadeDias: null,
    obs: "Art. 32 'l'. Quando quem assina é procurador; juntar certidão do instrumento." },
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
      modeloId: d.id, nome: d.nome, nivel: d.nivel, quem: d.quem === "cliente" ? "cliente" : "escritorio",
      fonte: d.quem === "cartorio_orgao" ? "cartorio" : "", obrigatorio: d.obrigatorio !== false, validadeDias: d.validadeDias || 0, obs: d.obs || "" }));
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
