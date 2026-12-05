// ═══════════════════════════════════════════════════════════════
// PEÇAS DO CONDOMÍNIO
// Gera as peças da instituição (ou incorporação) a partir da ficha: os
// modelos (PC_MODELOS, redigidos com o agente de incorporação) com os dados
// da ficha — números em pt-BR, listas pelo rótulo (nunca o código), concordância
// de gênero e o que faltar marcado em amarelo. Mostra, imprime em PDF e
// exporta para Word; o bloco de assinaturas fica sempre inteiro.
// Para atualizar um modelo, troque o texto dele em PC_MODELOS.
// ═══════════════════════════════════════════════════════════════

// ── Peças: parte pura ──────────────────────────────────────────
// Modelos das peças (gerado de pecas/*.txt pelo gerar_pecas_js.py)
const PC_MODELOS = {
 "ata_comissao_representantes": {
  "nome": "Ata de constituição da comissão de representantes",
  "tipos": [
   "incorporacao"
  ],
  "assina": "incorporador",
  "texto": "ATA DE CONSTITUIÇÃO DA COMISSÃO DE REPRESENTANTES\nCondomínio \"{{nome_empreendimento}}\"\n(artigo 50 da Lei nº 4.591/64)\n\nAos {{data_assinatura}}, em {{cidade_assinatura}}, para os fins do artigo 50 da Lei nº 4.591, de 16 de dezembro de 1964, {{pessoa_nome}}, {{pessoa_qualificacao}}, inscrita no CNPJ/CPF sob o nº {{pessoa_cpf_cnpj}}, com sede em {{pessoa_endereco}}, neste ato representada por {{representante_nome}}, inscrito no CPF/MF sob o nº {{representante_cpf}}, na qualidade de incorporadora e única titular do domínio do imóvel objeto da matrícula nº {{matricula_numero}} do {{cartorio_ri}}, lavra a presente ata.\n\n1. Na presente data não há adquirentes de unidades autônomas do condomínio \"{{nome_empreendimento}}\", sendo a incorporadora a única titular das {{numero_unidades}} unidades que o compõem, conforme declaração de proprietário único que integra o memorial de incorporação.\n\n2. Por essa razão, e para atender desde logo ao artigo 50 da Lei nº 4.591/64, a comissão de representantes fica constituída em caráter provisório, integrada exclusivamente pela incorporadora, na pessoa da representante acima qualificada.\n\n3. A comissão provisória exercerá as atribuições do artigo 50 e seus parágrafos até que seja alienada a primeira unidade autônoma, momento a partir do qual será substituída, de pleno direito e independentemente de nova deliberação, pela comissão eleita pelos adquirentes, composta de três membros, na forma do mesmo artigo.\n\n4. O regime de construção adotado é o de {{regime_construcao}}, e à comissão de representantes competem as atribuições que a lei lhe confere nesse regime, em especial a fiscalização do andamento da obra e da aplicação dos recursos.\n\n5. Nada mais havendo a tratar, lavrou-se a presente ata, que vai assinada pela incorporadora.\n\n{{cidade_assinatura}}, {{data_assinatura}}.\n\n\n__________________________________________________\n{{pessoa_nome}}\nCNPJ/CPF {{pessoa_cpf_cnpj}}\n{{representante_nome}} — {{pessoa_papel}}"
 },
 "convencao_condominio": {
  "nome": "Convenção de condomínio",
  "tipos": [
   "incorporacao",
   "instituicao"
  ],
  "assina": "todos os titulares do domínio, ou titulares de 2/3 das frações ideais",
  "texto": "CONVENÇÃO DE CONDOMÍNIO\nCondomínio \"{{nome_empreendimento}}\"\n\n{{#proprietarios}}\n{{> qualificacao_pessoa}},\n{{/proprietarios}}\n\nrepresentando a totalidade das frações ideais do condomínio adiante descrito, resolve(m) estabelecer a presente CONVENÇÃO DE CONDOMÍNIO, nos termos dos artigos 1.333 e 1.334 do Código Civil e do artigo 9º da Lei nº 4.591/64.\n\nCAPÍTULO I — DA CONSTITUIÇÃO DO CONDOMÍNIO\n\nArt. 1º. O condomínio denominado \"{{nome_empreendimento}}\", instituído sobre o imóvel objeto da matrícula nº {{matricula_numero}} do {{cartorio_ri}}, situado na {{endereco_imovel}}, {{cidade_uf}}, CEP {{cep_imovel}}, rege-se por esta Convenção, pela Lei nº 4.591, de 16 de dezembro de 1964, e pelos artigos 1.331 a 1.358 do Código Civil.\n\nArt. 2º. O condomínio tem destinação exclusivamente {{destinacao_empreendimento}} e é composto de {{numero_unidades}} unidades autônomas, cada uma com direito a uma fração ideal sobre o terreno e sobre as partes comuns.\n\nCAPÍTULO II — DAS PARTES COMUNS E DA PROPRIEDADE EXCLUSIVA\n\nArt. 3º. Constituem PARTES COMUNS, além daquelas definidas no artigo 3º da Lei nº 4.591/64 e no artigo 1.331, § 2º, do Código Civil: o terreno, as fundações, a estrutura, as paredes mestras, as partes externas do condomínio, compreendendo todos os acessos às unidades, a área comum de {{area_comum_real}} m²,{{#tem_vagas}} as vagas de estacionamento nela demarcadas — vinculadas e acessórias às respectivas unidades —{{/tem_vagas}} e toda a infraestrutura externa em áreas comuns, como tubulações de esgoto, água e captação de águas pluviais, e ainda tudo o mais que por sua natureza ou destino seja de uso e propriedade comum.\n\nParágrafo único. As partes comuns são insuscetíveis de divisão e de alienação destacada da respectiva unidade autônoma.\n\nArt. 4º. Constitui propriedade exclusiva do condômino apenas a sua unidade autônoma.\n\n{{#tem_vagas}}\n§ 1º. As vagas de garagem integram a área de uso comum do condomínio, nela demarcadas, e constituem direito de uso exclusivo e permanente, vinculado e acessório à respectiva unidade autônoma.\n\n§ 2º. O condômino poderá alienar, ceder a qualquer título e gravar livremente a sua unidade autônoma, hipótese em que o direito de uso da vaga de garagem a ela vinculada acompanha obrigatoriamente a unidade.\n\n§ 3º. Por integrar a área de uso comum, a vaga de garagem não pode ser alienada, gravada, cedida ou locada separadamente da unidade autônoma a que está vinculada, nem a pessoa estranha ao condomínio.\n{{/tem_vagas}}\n\nCAPÍTULO III — DO EDIFÍCIO E DE SUAS UNIDADES AUTÔNOMAS\n\nArt. 5º. O condomínio está situado na {{endereco_imovel}}, {{cidade_uf}}, CEP {{cep_imovel}}, tendo sido construído no terreno matriculado sob o nº {{matricula_numero}} no {{cartorio_ri}}, apresentando as seguintes características, dimensões e confrontações:\n\n\"{{descricao_terreno}}\"\n\nArt. 6º. O terreno tem área de {{area_terreno}} m², sobre o qual {{#eh_instituicao}}foi erguida{{/eh_instituicao}}{{#eh_incorporacao}}será erguida{{/eh_incorporacao}} edificação de {{area_coberta_padrao}} m² em {{numero_pavimentos}} pavimentos, licenciada pelo Alvará nº {{alvara_numero}}, deferido em {{alvara_data}}.\n\nArt. 7º. O condomínio é constituído de {{numero_unidades}} unidades autônomas, cada qual com as características identificadas no projeto conforme a seguir:\n\n{{#unidades}}\n{{unidade_indice}}) {{unidade_designacao}}, contendo as seguintes áreas:\n\n{{unidade_indice}}.1 {{unidade_area_coberta_padrao}} m² de área coberta padrão (conforme coluna 20 do quadro de áreas), assim composta: {{unidade_composicao}};\n\n{{unidade_indice}}.2 {{unidade_area_descoberta}} m² de área coberta de padrão diferente ou descoberta (conforme coluna 21 do quadro de áreas);\n\n{{unidade_indice}}.3 Totalizando {{unidade_area_privativa_total}} m² de área privativa de divisão não proporcional (conforme coluna 23 do quadro de áreas), sendo esta a somatória dos itens {{unidade_indice}}.1 e {{unidade_indice}}.2 especificados acima;\n\n{{unidade_indice}}.4 Um coeficiente de proporcionalidade de {{unidade_coeficiente}} (conforme coluna 31 do quadro de áreas), correspondente a {{unidade_fracao_m2}} m² do terreno, o que pelo rateio sobre essa proporcionalidade cabe a esta unidade:\n\n{{unidade_indice}}.4.1 {{unidade_area_comum_coberta_padrao}} m² de área de divisão proporcional coberta padrão, área de uso comum, conforme coluna 32 do quadro de áreas;\n\n{{unidade_indice}}.4.2 {{unidade_area_comum_rateada}} m² de área de divisão proporcional coberta de padrão diferente ou descoberta, área de uso comum{{#unidade_tem_vaga}}, nela incluída a vaga de garagem de uso desta unidade, identificada no projeto como \"{{unidade_vaga_identificacao}}\", com {{unidade_vaga_largura}} m de largura por {{unidade_vaga_comprimento}} m de comprimento, correspondente a {{unidade_vaga_area}} m²{{/unidade_tem_vaga}}, conforme coluna 33 do quadro de áreas;\n\n{{unidade_indice}}.4.3 Totalizando {{unidade_area_comum_rateada}} m² de área de divisão proporcional de uso comum (conforme coluna 35 do quadro de áreas), sendo esta a somatória dos itens {{unidade_indice}}.4.1 e {{unidade_indice}}.4.2 especificados acima;\n\n{{unidade_indice}}.5 Uma área total de {{unidade_area_total}} m² de área da unidade, conforme coluna 37 da folha do quadro de áreas, sendo essa a somatória dos itens {{unidade_indice}}.4.3 e {{unidade_indice}}.3 apresentados acima;\n\n{{#unidade_tem_vaga}}\n{{unidade_indice}}.6 Vagas de garagem: 1 (uma), de uso exclusivo desta unidade, demarcada na área comum do condomínio, medindo {{unidade_vaga_largura}} m de largura por {{unidade_vaga_comprimento}} m de comprimento.\n{{/unidade_tem_vaga}}\n{{/unidades}}\n\nArt. 7º-A. As confrontações das unidades autônomas e da área comum são as seguintes:\n\n{{#unidades}}\n{{unidade_designacao}}: {{unidade_confrontacoes}}\n{{/unidades}}\n\nÁrea comum do condomínio: {{confrontacoes_area_comum}}\n\nCAPÍTULO IV — DOS DIREITOS E DEVERES DOS CONDÔMINOS\n\nArt. 8º. São direitos do condômino:\nI. Usar, gozar e dispor da sua unidade autônoma, observada a destinação do condomínio.\n{{#tem_vagas}}II. Uso exclusivo da vaga correspondente à respectiva unidade.\n{{/tem_vagas}}III. Usar as partes comuns, desde que não prejudique o uso dos demais.\nIV. Votar e ser votado nas assembleias, estando quite com as despesas condominiais.\nV. Examinar, a qualquer tempo, os livros e documentos da administração.\n\nArt. 9º. São deveres do condômino:\nI. Contribuir para as despesas do condomínio na proporção da sua fração ideal.\nII. Não alterar a forma e a cor da fachada, das partes e esquadrias externas.\nIII. Não destinar a unidade a uso diverso do previsto nesta Convenção.\nIV. Não utilizar a unidade nem as partes comuns de maneira prejudicial ao sossego, à salubridade e à segurança dos demais.\nV. Permitir o ingresso em sua unidade, mediante aviso prévio, para reparos indispensáveis às partes comuns.\nVI. Dar ciência desta Convenção a locatários, comodatários e ocupantes a qualquer título.\n\nCAPÍTULO V — DAS DESPESAS E DA QUOTA DE CONTRIBUIÇÃO\n\nArt. 10. As despesas do condomínio serão rateadas entre os condôminos na proporção das respectivas frações ideais, salvo as despesas de uso exclusivo de uma unidade, que correrão por conta dela.\n\nArt. 11. A contribuição vence no dia fixado pela assembleia e, em atraso, sujeita o condômino a juros de 1% ao mês e multa de 2% sobre o débito, nos termos do artigo 1.336, § 1º, do Código Civil.\n\nArt. 12. A assembleia poderá constituir fundo de reserva, mediante contribuição mensal adicional, destinado a obras e despesas extraordinárias.\n\nCAPÍTULO VI — DA ADMINISTRAÇÃO\n\nArt. 13. O condomínio será administrado por síndico, eleito em assembleia geral para mandato de até 2 (dois) anos, permitida a reeleição.\n\nArt. 14. Compete ao síndico representar o condomínio ativa e passivamente, cumprir e fazer cumprir esta Convenção, cobrar as contribuições, prestar contas e contratar os serviços necessários à conservação das partes comuns.\n\nArt. 15. A assembleia geral ordinária reunir-se-á anualmente para aprovar o orçamento, as contas e a contribuição mensal; a extraordinária, sempre que convocada pelo síndico ou por condôminos que representem ao menos 1/4 das frações ideais.\n\nArt. 16. As deliberações serão tomadas por maioria dos votos dos presentes, observados os quóruns qualificados previstos em lei, computando-se os votos na proporção das frações ideais.\n\nCAPÍTULO VII — DAS SANÇÕES\n\nArt. 17. O condômino que descumprir reiteradamente os deveres desta Convenção ficará sujeito à multa prevista no artigo 1.337 do Código Civil, aplicada pelo síndico e confirmada em assembleia.\n\nCAPÍTULO VIII — DISPOSIÇÕES FINAIS\n\nArt. 18. Esta Convenção obriga os titulares de direito sobre as unidades, seus sucessores e ocupantes a qualquer título, e só poderá ser alterada pelo quórum do artigo 1.351 do Código Civil.\n\nArt. 19. Os casos omissos serão resolvidos de acordo com a Lei nº 4.591/64 e o Código Civil.\n\nArt. 20. Esta Convenção entra em vigor na data do seu registro no {{cartorio_ri}}, nos termos do artigo 1.333, parágrafo único, do Código Civil.\n\n{{cidade_assinatura}}, {{data_assinatura}}.\n\n{{> assinaturas}}"
 },
 "declaracao_carencia": {
  "nome": "Declaração expressa de prazo de carência",
  "tipos": [
   "incorporacao"
  ],
  "assina": "incorporador",
  "texto": "DECLARAÇÃO EXPRESSA DE PRAZO DE CARÊNCIA\n(artigos 32, \"n\", e 34 da Lei nº 4.591/64)\n\n{{pessoa_nome}}, {{pessoa_qualificacao}}, inscrita no CNPJ/CPF sob o nº {{pessoa_cpf_cnpj}}, com sede em {{pessoa_endereco}}, neste ato representada por {{representante_nome}}, inscrito no CPF/MF sob o nº {{representante_cpf}}, na qualidade de incorporadora do condomínio denominado \"{{nome_empreendimento}}\", a ser erguido no imóvel objeto da matrícula nº {{matricula_numero}} do {{cartorio_ri}}, licenciado pelo Alvará nº {{alvara_numero}}, deferido em {{alvara_data}}, DECLARA, para os fins do artigo 32, alínea \"n\", e do artigo 34 da Lei nº 4.591, de 16 de dezembro de 1964, que:\n\n{{#prazo_carencia_existe}}\nFica fixado o prazo de carência até {{prazo_carencia}}, dentro do qual a incorporadora poderá desistir do empreendimento, mediante denúncia da incorporação averbada no Registro de Imóveis, nos termos do artigo 34 e seus parágrafos.\n{{/prazo_carencia_existe}}\n{{^prazo_carencia_existe}}\nNÃO HÁ PRAZO DE CARÊNCIA para a presente incorporação, ficando a incorporadora, desde já, vinculada à execução do empreendimento, sem a faculdade de desistência prevista no artigo 34 da Lei nº 4.591/64.\n{{/prazo_carencia_existe}}\n\nPor ser expressão da verdade, firma a presente declaração.\n\n{{cidade_assinatura}}, {{data_assinatura}}.\n\n\n__________________________________________________\n{{pessoa_nome}}\nCNPJ/CPF {{pessoa_cpf_cnpj}}\n{{representante_nome}} — {{pessoa_papel}}"
 },
 "declaracao_parcela_preco_permuta": {
  "nome": "Declaração a respeito da parcela do preço e da permuta do terreno",
  "tipos": [
   "incorporacao"
  ],
  "assina": "incorporador",
  "texto": "DECLARAÇÃO A RESPEITO DA PARCELA DO PREÇO\n(artigos 32, \"l\", e 39, II, da Lei nº 4.591/64)\n\n{{pessoa_nome}}, {{pessoa_qualificacao}}, inscrita no CNPJ/CPF sob o nº {{pessoa_cpf_cnpj}}, com sede em {{pessoa_endereco}}, neste ato representada por {{representante_nome}}, inscrito no CPF/MF sob o nº {{representante_cpf}}, na qualidade de incorporadora do condomínio denominado \"{{nome_empreendimento}}\", DECLARA, para os fins dos artigos 32, alínea \"l\", e 39, inciso II, da Lei nº 4.591/64, que:\n\n{{#tem_permuta}}\nParte das unidades autônomas foi dada em pagamento do terreno objeto da matrícula nº {{matricula_numero}}, na forma e nas condições constantes do título aquisitivo, estando o rerrateio do custo entre as unidades que suportam a construção demonstrado nas colunas 43 a 47 do Quadro IV-A da ABNT NBR 12721 que integra o memorial de incorporação.\n{{/tem_permuta}}\n{{^tem_permuta}}\nNÃO HÁ PERMUTA na aquisição do terreno objeto da implantação do condomínio \"{{nome_empreendimento}}\", sendo o imóvel de propriedade da própria incorporadora, de modo que nenhuma unidade autônoma foi ou será dada em pagamento do terreno e todas as unidades suportam integralmente o custo da construção.\n{{/tem_permuta}}\n\nPor ser expressão da verdade, firma a presente declaração.\n\n{{cidade_assinatura}}, {{data_assinatura}}.\n\n\n__________________________________________________\n{{pessoa_nome}}\nCNPJ/CPF {{pessoa_cpf_cnpj}}\n{{representante_nome}} — {{pessoa_papel}}"
 },
 "declaracao_proprietario_unico": {
  "nome": "Declaração de proprietário único",
  "tipos": [
   "incorporacao"
  ],
  "assina": "incorporador",
  "texto": "DECLARAÇÃO DE PROPRIETÁRIO ÚNICO\n\n{{pessoa_nome}}, {{pessoa_qualificacao}}, inscrita no CNPJ/CPF sob o nº {{pessoa_cpf_cnpj}}, com sede em {{pessoa_endereco}}, neste ato representada por {{representante_nome}}, inscrito no CPF/MF sob o nº {{representante_cpf}}, DECLARA, sob as penas da lei, que é a única e exclusiva titular do domínio do imóvel objeto da matrícula nº {{matricula_numero}} do {{cartorio_ri}}, situado na {{endereco_imovel}}, {{cidade_uf}}, com área de {{area_terreno}} m², onde será erguido o condomínio denominado \"{{nome_empreendimento}}\".\n\nDECLARA, ainda, que sobre o referido imóvel não recai qualquer compromisso de venda e compra, cessão de direitos, promessa de permuta ou ônus que importe em titularidade de terceiros sobre as unidades autônomas a serem incorporadas, e que, até a presente data, não houve alienação de qualquer das {{numero_unidades}} unidades que compõem o empreendimento.\n\nPor ser expressão da verdade, firma a presente declaração.\n\n{{cidade_assinatura}}, {{data_assinatura}}.\n\n\n__________________________________________________\n{{pessoa_nome}}\nCNPJ/CPF {{pessoa_cpf_cnpj}}\n{{representante_nome}} — {{pessoa_papel}}"
 },
 "declaracao_vagas_garagem": {
  "nome": "Declaração a respeito das vagas de garagem",
  "tipos": [
   "incorporacao"
  ],
  "assina": "incorporador",
  "texto": "DECLARAÇÃO A RESPEITO DAS VAGAS DE GARAGEM\n(artigo 32, \"k\", da Lei nº 4.591/64)\n\n{{pessoa_nome}}, {{pessoa_qualificacao}}, inscrita no CNPJ/CPF sob o nº {{pessoa_cpf_cnpj}}, neste ato representada por {{representante_nome}}, inscrito no CPF/MF sob o nº {{representante_cpf}}, na qualidade de incorporadora do condomínio denominado \"{{nome_empreendimento}}\", DECLARA, para os fins do artigo 32, alínea \"k\", da Lei nº 4.591/64:\n\n1. LOCALIZAÇÃO E IDENTIFICAÇÃO. Conforme a planta de implantação aprovada, cada vaga está demarcada na área comum do condomínio e identificada pelo número da respectiva unidade autônoma.\n\n2. DIMENSÕES DE CADA VAGA:\n{{#unidades}}\n{{unidade_vaga_identificacao}}, vinculada à {{unidade_designacao}} — {{unidade_vaga_largura}} m de largura por {{unidade_vaga_comprimento}} m de comprimento, correspondente a {{unidade_vaga_area}} m².\n{{/unidades}}\n\n3. TIPO. As vagas situam-se em área de uso comum, sendo, contudo, vinculadas e acessórias às respectivas unidades autônomas, de uso exclusivo de cada uma delas. Por integrarem a área comum, não podem ser alienadas nem locadas separadamente da unidade a que se vinculam, nem a pessoa estranha ao condomínio.\n\n4. FORMA DE UTILIZAÇÃO. Livres e não rotativas.\n\n5. QUANTIDADE TOTAL. {{vagas_total}} vagas, das quais {{vagas_area_comum}} demarcadas em área de uso comum e {{vagas_acessorias_unidade}} em área privativa, uma para cada unidade autônoma.\n\n{{cidade_assinatura}}, {{data_assinatura}}.\n\n\n__________________________________________________\n{{pessoa_nome}}\nCNPJ/CPF {{pessoa_cpf_cnpj}}\n{{representante_nome}} — {{pessoa_papel}}"
 },
 "historico_vintenario": {
  "nome": "Histórico vintenário dos títulos de domínio",
  "tipos": [
   "incorporacao",
   "instituicao"
  ],
  "assina": "incorporador",
  "texto": "HISTÓRICO VINTENÁRIO DOS TÍTULOS DE DOMÍNIO\nHISTÓRICO DOS TÍTULOS DE PROPRIEDADE\nMatrícula nº {{matricula_numero}}\n\n[Narrativa cronológica dos atos, um parágrafo por ato, no formato:\n\"Em DD.MM.AAAA, através do R.N/{{matricula_numero}} (ou Av.N), pelo título tal, firmado em cidade/UF em DD/MM/AAAA, procedeu-se ao registro/averbação de ..., constando ... Valor venal/ano. Guia nº ... Selo nº ... Protocolo nº ..., de DD/MM/AAAA.\"\nOs atos devem cobrir no mínimo os últimos 20 anos, iniciando pela abertura da matrícula de origem e encerrando no último ato existente.]\n\nVerifica-se, portanto, que o imóvel objeto da matrícula nº {{matricula_numero}}, com área de {{area_terreno}} m², situado na {{endereco_imovel}}, {{cidade_uf}}, cadastrado na Prefeitura Municipal sob nº {{cadastro_municipal}}, pertence atualmente a {{pessoa_nome}}, inscrita no CNPJ/CPF sob nº {{pessoa_cpf_cnpj}}, não constando nenhum ônus real nem alienação parcial ou total em que figurem como devedores ou transmitentes os enumerados na referida matrícula.\n\nA cadeia dominial acima foi conferida ato a ato contra a Certidão de Filiação Vintenária expedida pelo {{cartorio_ri}}, não havendo ato posterior ao último aqui relacionado.\n\n{{cidade_assinatura}}, {{data_assinatura}}.\n\n\n__________________________________________________\n{{pessoa_nome}}\nCNPJ/CPF {{pessoa_cpf_cnpj}}\n{{representante_nome}} — {{pessoa_papel}}"
 },
 "indice_memorial": {
  "nome": "Índice das peças do memorial",
  "tipos": [
   "incorporacao",
   "instituicao"
  ],
  "assina": "nao assinada",
  "texto": "ÍNDICE DAS PEÇAS\nCondomínio \"{{nome_empreendimento}}\"\nMatrícula nº {{matricula_numero}} — {{cartorio_ri}}\n{{tipo_servico}} — protocolo de {{data_assinatura}}\n\n01 Requerimento ao Oficial do Registro de Imóveis\n02 Memorial de incorporação ou instrumento de instituição e especificação\n03 Minuta de convenção de condomínio\n04 Memorial descritivo das especificações da obra\n05 Memoriais descritivos das unidades autônomas ({{numero_unidades}} peças)\n06 Declaração expressa de prazo de carência\n07 Declaração de proprietário único\n08 Declaração a respeito da parcela do preço e da permuta\n09 Declaração a respeito das vagas de garagem\n10 Requerimento de averbação do patrimônio de afetação\n11 Histórico vintenário dos títulos de domínio\n12 Ata de constituição da comissão de representantes\n13 Quadros da ABNT NBR 12721 — {{total_folhas_nbr}} folhas\n14 Certidões e documentos do titular, conforme checklist\n\nObservação: a numeração acima é a que vai impressa no rodapé de cada peça e no nome dos arquivos da pasta ASSINAR. Peças não aplicáveis ao tipo de serviço contratado são suprimidas e a numeração é refeita em sequência, sem lacunas."
 },
 "instrumento_instituicao": {
  "nome": "Instrumento de instituição e especificação de condomínio",
  "tipos": [
   "instituicao",
   "incorporacao"
  ],
  "assina": "todos os titulares do domínio e o responsável técnico",
  "texto": "INSTITUIÇÃO E ESPECIFICAÇÃO DE CONDOMÍNIO\nCondomínio \"{{nome_empreendimento}}\"\n\n{{#proprietarios}}\n{{> qualificacao_pessoa}},\n{{/proprietarios}}\n\ntitular(es) do domínio do imóvel adiante descrito, resolve(m) INSTITUIR E ESPECIFICAR CONDOMÍNIO, nos termos do artigo 1.332 do Código Civil e do artigo 7º da Lei nº 4.591, de 16 de dezembro de 1964, mediante as cláusulas e condições seguintes.\n\nCLÁUSULA PRIMEIRA — DO IMÓVEL\n\nO condomínio é instituído sobre o imóvel objeto da matrícula nº {{matricula_numero}} do {{cartorio_ri}}, situado na {{endereco_imovel}}, {{cidade_uf}}, CEP {{cep_imovel}}, cadastrado na Prefeitura Municipal sob o nº {{cadastro_municipal}}, com área de {{area_terreno}} m², assim descrito:\n\n\"{{descricao_terreno}}\"\n\nCLÁUSULA SEGUNDA — DA EDIFICAÇÃO\n\nSobre o terreno foi erguida edificação com {{area_coberta_padrao}} m² de área construída, em {{numero_pavimentos}} pavimentos, licenciada pelo Alvará nº {{alvara_numero}}, deferido em {{alvara_data}}, cuja área aprovada é de {{area_aprovada}} m², concluída conforme habite-se {{habite_se_numero}}, encontrando-se a construção averbada na matrícula do imóvel.\n\nCLÁUSULA TERCEIRA — DA DESTINAÇÃO\n\nAs unidades autônomas destinam-se exclusivamente a uso {{destinacao_empreendimento}}, vedada destinação diversa sem a prévia alteração desta instituição e da convenção de condomínio, observado o artigo 1.332, III, do Código Civil.\n\nCLÁUSULA QUARTA — DAS PARTES COMUNS\n\nSão partes comuns, de propriedade e uso comum de todos os condôminos, insuscetíveis de divisão ou de alienação destacada da respectiva unidade: o terreno, as fundações, a estrutura, as paredes mestras, os acessos de pedestres e de veículos, a área comum de {{area_comum_real}} m²,{{#tem_vagas}} as vagas de estacionamento nela demarcadas,{{/tem_vagas}} a infraestrutura externa de água, esgoto e captação de águas pluviais, e tudo o mais que por sua natureza ou destino seja de uso comum, além do que definem o artigo 1.331, § 2º, do Código Civil e o artigo 3º da Lei nº 4.591/64.\n\nCLÁUSULA QUINTA — DAS UNIDADES AUTÔNOMAS\n\nO condomínio é composto de {{numero_unidades}} unidades autônomas, de propriedade exclusiva, estremadas umas das outras e das partes comuns, assim individualizadas:\n\n{{#unidades}}\n{{unidade_indice}}) {{unidade_designacao}}, de destinação {{unidade_destinacao}}, com:\n\n{{unidade_indice}}.1 {{unidade_area_coberta_padrao}} m² de área privativa coberta, assim composta: {{unidade_composicao}};\n\n{{unidade_indice}}.2 {{unidade_area_descoberta}} m² de área privativa descoberta;\n\n{{unidade_indice}}.3 {{unidade_area_privativa_total}} m² de área privativa total;\n\n{{unidade_indice}}.4 {{unidade_area_comum_coberta_padrao}} m² de área de uso comum coberta padrão a ela rateada;\n\n{{unidade_indice}}.5 {{unidade_area_comum_rateada}} m² de área de uso comum total a ela rateada{{#unidade_tem_vaga}}, nela incluída a vaga de garagem de uso desta unidade, identificada no projeto como \"{{unidade_vaga_identificacao}}\", com {{unidade_vaga_largura}} m de largura por {{unidade_vaga_comprimento}} m de comprimento, correspondente a {{unidade_vaga_area}} m²{{/unidade_tem_vaga}};\n\n{{unidade_indice}}.6 {{unidade_area_total}} m² de área total;\n\n{{unidade_indice}}.7 fração ideal de {{unidade_coeficiente}} ({{unidade_fracao_percentual}}%) sobre o terreno e sobre as partes comuns, correspondente a {{unidade_fracao_m2}} m² do terreno;\n\n{{unidade_indice}}.8 confrontações: {{unidade_confrontacoes}}\n{{/unidades}}\n\nÁrea comum do condomínio: {{confrontacoes_area_comum}}\n\nCLÁUSULA SEXTA — DAS FRAÇÕES IDEAIS\n\nAs frações ideais atribuídas às unidades autônomas, relativamente ao terreno e às partes comuns, são as constantes da cláusula anterior, somam a unidade (1,00000) e correspondem, somadas, à integralidade dos {{area_terreno}} m² do terreno, conforme a coluna 31 do quadro de áreas da ABNT NBR 12721 que integra este instrumento, com {{total_folhas_nbr}} folhas.\n\n{{#tem_vagas}}\nCLÁUSULA SÉTIMA — DAS VAGAS DE GARAGEM\n\nAs {{vagas_total}} vagas de garagem integram a área de uso comum do condomínio, nela demarcadas, e constituem direito de uso exclusivo e permanente, vinculado e acessório à respectiva unidade autônoma. Por integrarem a área comum, não podem ser alienadas, gravadas, cedidas ou locadas separadamente da unidade a que estão vinculadas, nem a pessoa estranha ao condomínio.\n{{/tem_vagas}}\n\nCLÁUSULA OITAVA — DA CONVENÇÃO\n\nO condomínio reger-se-á pela convenção que acompanha este instrumento, levada a registro em conjunto, nos termos do artigo 1.333, parágrafo único, do Código Civil.\n\nCLÁUSULA NONA — DO REGISTRO\n\nRequer-se o registro desta instituição e especificação na matrícula nº {{matricula_numero}}, nos termos do artigo 167, I, nº 17, da Lei nº 6.015/73, com a abertura de matrícula para cada uma das {{numero_unidades}} unidades autônomas.\n\n{{cidade_assinatura}}, {{data_assinatura}}.\n\n{{> assinaturas}}\n\n{{> assinatura_rt}}"
 },
 "memorial_descritivo_geral": {
  "nome": "Memorial descritivo das especificações da obra",
  "tipos": [
   "incorporacao",
   "instituicao"
  ],
  "assina": "incorporador e responsável técnico",
  "texto": "MEMORIAL DESCRITIVO DAS ESPECIFICAÇÕES DA OBRA\n(artigo 32, \"g\", da Lei nº 4.591/64)\n\nEmpreendimento: {{nome_empreendimento}}\nLocal: {{endereco_imovel}}, {{cidade_uf}}, CEP {{cep_imovel}}\nMatrícula: nº {{matricula_numero}} do {{cartorio_ri}}\nAlvará de construção: nº {{alvara_numero}}, deferido em {{alvara_data}}\nÁrea construída: {{area_coberta_padrao}} m² em {{numero_pavimentos}} pavimentos\nResponsável técnico: {{rt_nome}} — {{rt_registro}} — RRT/ART {{rt_rrt_art}}\n\n1. FUNDAÇÕES\n2. IMPERMEABILIZAÇÃO\n3. ESTRUTURA E PAREDES\n4. LAJE DE PISO\n5. ESCADA\n6. REVESTIMENTO\n7. PISOS\n8. FORRO\n9. COBERTURA\n10. ESQUADRIAS\n11. INSTALAÇÕES ELÉTRICAS\n12. INSTALAÇÕES HIDRÁULICAS\n13. PINTURA\n14. ÁREAS DE USO COMUM EXTERNAS\n\nObservação: o conteúdo de cada item é transcrito das notas e dos cortes do projeto aprovado e deve coincidir, item a item, com o Quadro VII da ABNT NBR 12721 (dependências de uso privativo) e com o Quadro VIII (dependências de uso comum).\n\n{{cidade_assinatura}}, {{data_assinatura}}.\n\n\n__________________________________________________\n{{pessoa_nome}}\nCNPJ/CPF {{pessoa_cpf_cnpj}}\n{{representante_nome}} — {{pessoa_papel}}\n\n\n__________________________________________________\n{{rt_nome}}\n{{rt_registro}} — RRT/ART {{rt_rrt_art}}\nResponsável técnico"
 },
 "memorial_descritivo_geral_galpao": {
  "nome": "Memorial descritivo das especificações da obra — galpão comercial",
  "tipos": [
   "incorporacao",
   "instituicao"
  ],
  "assina": "todos os titulares do domínio e o responsável técnico",
  "texto": "MEMORIAL DESCRITIVO DAS ESPECIFICAÇÕES DA OBRA\nCondomínio \"{{nome_empreendimento}}\"\nLocal: {{endereco_imovel}}, {{cidade_uf}}, CEP {{cep_imovel}}\nMatrícula: nº {{matricula_numero}} do {{cartorio_ri}}\nCadastro municipal: {{cadastro_municipal}}\nAlvará de construção: nº {{alvara_numero}}, deferido em {{alvara_data}}\nÁrea construída: {{area_coberta_padrao}} m² em {{numero_pavimentos}} pavimentos\nUnidades autônomas: {{numero_unidades}}, de destinação {{destinacao_empreendimento}}\nResponsável técnico: {{rt_nome}} — {{rt_registro}} — RRT/ART {{rt_rrt_art}}\n\nO presente memorial descreve as especificações da obra executada conforme o projeto aprovado pela Prefeitura Municipal, que deu origem ao alvará acima, observadas as normas técnicas brasileiras aplicáveis.\n\n1. FUNDAÇÕES\n\nFundações dimensionadas conforme projeto estrutural e sondagem do terreno, executadas em concreto armado: {{md_fundacoes}}. As cargas foram calculadas para a utilização prevista das unidades, incluída a sobrecarga de piso indicada no item 5.\n\n2. IMPERMEABILIZAÇÃO\n\n{{md_impermeabilizacao}}. As vigas baldrame receberam impermeabilização em toda a face de apoio da alvenaria, impedindo a ascensão de umidade por capilaridade, e as áreas molhadas foram impermeabilizadas com produto adequado antes do revestimento.\n\n3. ESTRUTURA\n\n{{md_estrutura}}{{#vao_livre_estrutura}}, com vão livre entre pilares de {{vao_livre_estrutura}} m{{/vao_livre_estrutura}}{{#pe_direito_livre}} e pé-direito livre de {{pe_direito_livre}} m{{/pe_direito_livre}}. Todas as peças estruturais obedecem ao projeto estrutural específico e às normas técnicas aplicáveis ao material empregado.\n\n4. FECHAMENTO E PAREDES\n\n{{md_fechamento}}. As paredes divisórias entre unidades autônomas vão da fundação até a cobertura, sem interrupção, garantindo a separação física e a independência de cada unidade.\n\n5. PISO\n\n{{md_piso}}{{#piso_capacidade_carga}}, dimensionado para sobrecarga de {{piso_capacidade_carga}} t/m²{{/piso_capacidade_carga}}. O piso recebeu juntas de dilatação e de retração conforme projeto, com caimento para os pontos de drenagem.\n\n6. COBERTURA\n\n{{md_cobertura}}. O sistema de captação e condução de águas pluviais foi executado com calhas, condutores e rufos dimensionados conforme projeto hidráulico, com descarga na rede de drenagem do condomínio.\n\n7. ESQUADRIAS E PORTÕES\n\n{{md_esquadrias}}. As esquadrias atendem às dimensões e aos tipos indicados na tabela de esquadrias do projeto aprovado, e os vãos de iluminação e ventilação observam os mínimos exigidos pelo Código de Obras do Município.\n\n8. REVESTIMENTOS E ACABAMENTOS INTERNOS\n\n{{md_acabamentos_internos}}. Os sanitários e demais áreas molhadas receberam revestimento cerâmico até a altura indicada em projeto, sobre base regularizada e impermeabilizada.\n\n{{#tem_forro}}9. FORRO\n\n{{md_forro}}. A área de armazenagem não recebe forro, ficando aparente a estrutura da cobertura. {{/tem_forro}} {{^tem_forro}}9. FORRO\n\nA edificação não possui forro, ficando aparente a estrutura da cobertura em toda a extensão das unidades. {{/tem_forro}}\n\n10. INSTALAÇÕES ELÉTRICAS\n\n{{md_eletrica}}. Cada unidade autônoma dispõe de alimentação e de medição independentes, e as áreas de uso comum têm medição própria, em atendimento às exigências da concessionária local e às normas técnicas vigentes.\n\n11. INSTALAÇÕES HIDRÁULICAS E SANITÁRIAS\n\n{{md_hidraulica}}. Cada unidade autônoma dispõe de ramal e de medição independentes de água, e o esgoto sanitário foi conduzido à rede pública ou ao sistema de tratamento indicado em projeto.\n\n12. PREVENÇÃO E COMBATE A INCÊNDIO\n\n{{md_incendio}}, conforme o projeto de segurança contra incêndio aprovado pelo Corpo de Bombeiros, que deu origem ao respectivo auto de vistoria.\n\n13. PINTURA\n\n{{md_pintura}}. As superfícies receberam preparo e fundo adequados a cada substrato antes da aplicação do acabamento.\n\n14. ÁREAS DE USO COMUM EXTERNAS\n\n{{md_areas_externas}}, compreendendo a área comum de {{area_comum_real}} m²{{#tem_vagas}}, na qual estão demarcadas as {{vagas_total}} vagas de estacionamento vinculadas às unidades autônomas{{/tem_vagas}}. A drenagem superficial e a rede de águas pluviais das áreas comuns foram executadas conforme projeto.\n\n{{#tem_escada}}15. ESCADA\n\nEscada executada conforme projeto arquitetônico e estrutural, com guarda-corpo e corrimão atendendo às normas técnicas de acessibilidade e de segurança. {{/tem_escada}}\n\nDeclara-se que a obra foi executada de acordo com o projeto aprovado e com as especificações acima, que correspondem, item a item, ao Quadro VII (dependências de uso privativo) e ao Quadro VIII (dependências de uso comum) da ABNT NBR 12721 que integram este processo.\n\n{{cidade_assinatura}}, {{data_assinatura}}.\n\n{{> assinaturas}}\n\n{{> assinatura_rt}}"
 },
 "memorial_descritivo_unidade": {
  "nome": "Memorial descritivo da unidade autônoma",
  "tipos": [
   "incorporacao",
   "instituicao"
  ],
  "assina": "todos os titulares do domínio e o responsável técnico",
  "texto": "MEMORIAL DESCRITIVO — {{unidade_designacao}}\nCondomínio \"{{nome_empreendimento}}\"\n\n{{#proprietarios}}\nProprietário: {{pessoa_nome}} — {{#pessoa_pj}}CNPJ {{pessoa_cpf_cnpj}}{{/pessoa_pj}}{{#pessoa_pf}}CPF {{pessoa_cpf_cnpj}}{{/pessoa_pf}}\n{{/proprietarios}}\nLocal: {{endereco_imovel}}, {{cidade_uf}}, CEP {{cep_imovel}}\nMatrícula: nº {{matricula_numero}} do {{cartorio_ri}}\nAlvará de construção: nº {{alvara_numero}}, deferido em {{alvara_data}}\n\n1. DADOS DE ÁREA\n\nÁrea edificada privativa (coluna 20): {{unidade_area_coberta_padrao}} m²\nÁrea descoberta privativa (coluna 21): {{unidade_area_descoberta}} m²\nÁrea privativa total (coluna 23): {{unidade_area_privativa_total}} m²\nÁrea de uso comum coberta padrão (coluna 32): {{unidade_area_comum_coberta_padrao}} m²\nÁrea de uso comum rateada (coluna 35): {{unidade_area_comum_rateada}} m²\nÁrea total da unidade (coluna 37): {{unidade_area_total}} m²\nFração ideal: {{unidade_coeficiente}} ({{unidade_fracao_percentual}}%), correspondente a {{unidade_fracao_m2}} m² do terreno\nDestinação: {{unidade_destinacao}}\n{{#unidade_tem_vaga}}\nVaga de garagem: 1 (uma), identificada no projeto como \"{{unidade_vaga_identificacao}}\", de uso exclusivo desta unidade, demarcada na área comum do condomínio\nDimensões da vaga: {{unidade_vaga_largura}} m de largura por {{unidade_vaga_comprimento}} m de comprimento, correspondente a {{unidade_vaga_area}} m²\n{{/unidade_tem_vaga}}\n\n2. COMPOSIÇÃO\n\n{{unidade_composicao}}\n\n3. CONFRONTAÇÕES\n\n{{unidade_confrontacoes}}\n\nÁrea comum do condomínio: {{confrontacoes_area_comum}}\n\n4. DESCRIÇÃO DOS ITENS CONSTRUTIVOS\n\nConforme o memorial descritivo das especificações da obra que integra este empreendimento, elaborado de acordo com o projeto aprovado pelo Alvará nº {{alvara_numero}}.\n\n{{cidade_assinatura}}, {{data_assinatura}}.\n\n{{> assinaturas}}\n\n{{> assinatura_rt}}"
 },
 "memorial_incorporacao": {
  "nome": "Memorial de incorporação",
  "tipos": [
   "incorporacao"
  ],
  "assina": "incorporador",
  "texto": "MEMORIAL DE INCORPORAÇÃO\nCondomínio \"{{nome_empreendimento}}\"\n\n1 — DA INCORPORAÇÃO\n\nTrata-se da incorporação imobiliária do condomínio denominado \"{{nome_empreendimento}}\", a ser erguido na {{endereco_imovel}}, {{cidade_uf}}, CEP {{cep_imovel}}, de conformidade com o projeto aprovado pela Prefeitura Municipal, que deu origem ao Alvará de Licença nº {{alvara_numero}}, sob o cadastro {{cadastro_municipal}}, deferido em {{alvara_data}}.\n\n2 — LOCALIZAÇÃO E DESCRIÇÃO DO TERRENO\n\nO empreendimento será erguido na {{endereco_imovel}}, {{cidade_uf}}, CEP {{cep_imovel}}, objeto da matrícula nº {{matricula_numero}} do {{cartorio_ri}}:\n\n\"{{descricao_terreno}}\"\n\n3 — TITULAR DE DOMÍNIO SOBRE O IMÓVEL\n\nÉ titular de domínio sobre o imóvel onde será erguido o empreendimento {{pessoa_nome}}, inscrita no CNPJ/CPF sob o nº {{pessoa_cpf_cnpj}}.\n\n4 — INCORPORADORA DO EMPREENDIMENTO\n\nÉ incorporadora do empreendimento {{pessoa_nome}}, {{pessoa_qualificacao}}, inscrita no CNPJ/CPF sob o nº {{pessoa_cpf_cnpj}}, com sede em {{pessoa_endereco}}, neste ato representada por {{representante_nome}}, inscrito no CPF/MF sob o nº {{representante_cpf}}, residente e domiciliado em {{representante_residencia}}. O regime de construção será o de {{regime_construcao}}.\n\n5 — DESCRIÇÃO DO CONDOMÍNIO \"{{nome_empreendimento}}\"\n\nO condomínio será constituído de {{numero_unidades}} unidades autônomas de {{numero_pavimentos}} pavimentos, de destinação {{destinacao_empreendimento}}. Cada unidade dispõe de vaga de garagem demarcada na área comum e vinculada à respectiva unidade. As áreas de uso comum totalizam {{area_comum_real}} m².\n\n6 — DISCRIMINAÇÃO DAS DIVERSAS PARTES DO CONDOMÍNIO\n\nO CONDOMÍNIO será composto de:\n\na) PARTES COMUNS, que serão, além daquelas definidas no artigo 3º da Lei nº 4.591, de 16 de dezembro de 1964: as partes externas do condomínio, compreendendo todos os acessos às unidades, a área comum de {{area_comum_real}} m², as vagas de estacionamento nela demarcadas — vinculadas e acessórias às respectivas unidades — e toda a infraestrutura externa em áreas comuns, como tubulações de esgoto, água e captação de águas pluviais, e ainda tudo o mais que por sua natureza ou destino seja de uso e propriedade comum;\n\nb) {{numero_unidades}} unidades autônomas, assim discriminadas:\n\n{{#unidades}}\n{{unidade_indice}}) {{unidade_designacao}}, contendo as seguintes áreas:\n\n{{unidade_indice}}.1 {{unidade_area_coberta_padrao}} m² de área coberta padrão (conforme coluna 20 do quadro de áreas), assim composta: {{unidade_composicao}};\n\n{{unidade_indice}}.2 {{unidade_area_descoberta}} m² de área coberta de padrão diferente ou descoberta (conforme coluna 21 do quadro de áreas);\n\n{{unidade_indice}}.3 Totalizando {{unidade_area_privativa_total}} m² de área privativa de divisão não proporcional (conforme coluna 23 do quadro de áreas), sendo esta a somatória dos itens {{unidade_indice}}.1 e {{unidade_indice}}.2 especificados acima;\n\n{{unidade_indice}}.4 Um coeficiente de proporcionalidade de {{unidade_coeficiente}} (conforme coluna 31 do quadro de áreas), o que pelo rateio sobre essa proporcionalidade cabe a esta unidade:\n\n{{unidade_indice}}.4.1 0,00 m² de área de divisão proporcional coberta padrão, área de uso comum, conforme coluna 32 do quadro de áreas;\n\n{{unidade_indice}}.4.2 {{unidade_area_comum_rateada}} m² de área de divisão proporcional coberta de padrão diferente ou descoberta, área de uso comum, nela incluída a vaga de garagem de uso desta unidade, identificada no projeto como \"{{unidade_vaga_identificacao}}\", com {{unidade_vaga_largura}} m de largura por {{unidade_vaga_comprimento}} m de comprimento, correspondente a {{unidade_vaga_area}} m², conforme coluna 33 do quadro de áreas;\n\n{{unidade_indice}}.4.3 Totalizando {{unidade_area_comum_rateada}} m² de área de divisão proporcional de uso comum (conforme coluna 35 do quadro de áreas), sendo esta a somatória dos itens {{unidade_indice}}.4.1 e {{unidade_indice}}.4.2 especificados acima;\n\n{{unidade_indice}}.5 Uma área total de {{unidade_area_total}} m² de área da unidade, conforme coluna 37 da folha do quadro de áreas, sendo essa a somatória dos itens {{unidade_indice}}.4.3 e {{unidade_indice}}.3 apresentados acima;\n\n{{unidade_indice}}.6 Vagas de garagem: 1 (uma), de uso exclusivo desta unidade, demarcada na área comum do condomínio, medindo {{unidade_vaga_largura}} m de largura por {{unidade_vaga_comprimento}} m de comprimento.\n{{/unidades}}\n\n7 — CONFRONTAÇÕES DAS UNIDADES AUTÔNOMAS\n\n{{#unidades}}\n7.{{unidade_indice}} {{unidade_designacao}}: {{unidade_confrontacoes}}\n{{/unidades}}\n\nÁrea comum do condomínio: {{confrontacoes_area_comum}}\n\n8 — VALOR ATRIBUÍDO AO CONDOMÍNIO\n\nPara fins de registro fica atribuído ao empreendimento o valor total de R$ {{custo_global}}, apurado conforme o Quadro III da ABNT NBR 12721, com base no Custo Unitário Básico publicado pelo {{cub_sindicato}} para o mês de {{cub_mes}}, no valor de R$ {{cub_valor}} por m², aplicado sobre a área equivalente em área de custo padrão de {{area_equivalente_global}} m².\n\n9 — PRAZO DE CARÊNCIA\n\n{{prazo_carencia}}\n\n10 — DECLARAÇÃO A RESPEITO DA PARCELA DO PREÇO (artigos 32, \"l\", e 39, II)\n\n{{tem_permuta}}\n\n11 — DECLARAÇÃO A RESPEITO DAS VAGAS DE GARAGEM\n\n11.1 Localização e identificação: conforme a planta de implantação aprovada, cada vaga está demarcada na área comum do condomínio e identificada pelo número da respectiva unidade.\n\n11.2 Dimensões de cada vaga:\n{{#unidades}}\n{{unidade_vaga_identificacao}} — {{unidade_vaga_largura}} m de largura por {{unidade_vaga_comprimento}} m de comprimento, correspondente a {{unidade_vaga_area}} m².\n{{/unidades}}\n\n11.3 Tipo: as vagas situam-se em área de uso comum, sendo, contudo, vinculadas e acessórias às respectivas unidades autônomas, de uso exclusivo de cada uma delas.\n\n11.4 Forma de utilização: livres e não rotativas.\n\n11.5 Quantidade total: {{vagas_total}} vagas, uma para cada unidade autônoma.\n\n{{cidade_assinatura}}, {{data_assinatura}}.\n\n\n__________________________________________________\n{{pessoa_nome}}\nCNPJ/CPF {{pessoa_cpf_cnpj}}\n{{representante_nome}} — {{pessoa_papel}}"
 },
 "parcial_assinatura_rt": {
  "nome": "Parcial — assinatura do responsável técnico",
  "tipos": [
   "incorporacao",
   "instituicao"
  ],
  "assina": "nao assinada",
  "texto": "__________________________________________________\n{{rt_nome}}\n{{rt_registro}} — RRT/ART {{rt_rrt_art}}\nResponsável técnico"
 },
 "parcial_assinaturas": {
  "nome": "Parcial — bloco de assinaturas dos titulares",
  "tipos": [
   "incorporacao",
   "instituicao"
  ],
  "assina": "nao assinada",
  "texto": "{{#proprietarios}}\n\n__________________________________________________\n{{pessoa_nome}}\n{{#pessoa_pj}}CNPJ {{pessoa_cpf_cnpj}}\n{{representante_nome}} — CPF {{representante_cpf}}{{/pessoa_pj}}{{#pessoa_pf}}CPF {{pessoa_cpf_cnpj}}{{/pessoa_pf}}\n{{pessoa_papel}}\n{{#pessoa_pf}}{{#conjuge_nome}}\n\n__________________________________________________\n{{conjuge_nome}}\nCPF {{conjuge_cpf}}\nCônjuge{{/conjuge_nome}}{{/pessoa_pf}}\n{{/proprietarios}}"
 },
 "parcial_qualificacao_pessoa": {
  "nome": "Parcial — qualificação de um titular",
  "tipos": [
   "incorporacao",
   "instituicao"
  ],
  "assina": "nao assinada",
  "texto": "{{#pessoa_pj}}{{pessoa_nome}}, {{pessoa_natureza_juridica}}, inscrita no CNPJ sob o nº {{pessoa_cpf_cnpj}}, com sede em {{pessoa_endereco}}, neste ato representada por {{representante_nome}}, inscrito no CPF/MF sob o nº {{representante_cpf}}, residente e domiciliado em {{representante_residencia}}{{/pessoa_pj}}{{#pessoa_pf}}{{pessoa_nome}}, {{pessoa_nacionalidade}}, {{pessoa_estado_civil}}{{#pessoa_regime_bens}}, sob o regime de {{pessoa_regime_bens}}{{/pessoa_regime_bens}}, {{pessoa_profissao}}, {{#pessoa_feminino}}portadora{{/pessoa_feminino}}{{^pessoa_feminino}}portador{{/pessoa_feminino}} do RG nº {{pessoa_rg}} e {{#pessoa_feminino}}inscrita{{/pessoa_feminino}}{{^pessoa_feminino}}inscrito{{/pessoa_feminino}} no CPF/MF sob o nº {{pessoa_cpf_cnpj}}, {{#pessoa_feminino}}residente e domiciliada{{/pessoa_feminino}}{{^pessoa_feminino}}residente e domiciliado{{/pessoa_feminino}} em {{pessoa_endereco}}{{#conjuge_nome}}, e {{#conjuge_feminino}}sua{{/conjuge_feminino}}{{^conjuge_feminino}}seu{{/conjuge_feminino}} cônjuge {{conjuge_nome}}, {{#conjuge_feminino}}portadora{{/conjuge_feminino}}{{^conjuge_feminino}}portador{{/conjuge_feminino}} do RG nº {{conjuge_rg}} e {{#conjuge_feminino}}inscrita{{/conjuge_feminino}}{{^conjuge_feminino}}inscrito{{/conjuge_feminino}} no CPF/MF sob o nº {{conjuge_cpf}}{{/conjuge_nome}}{{/pessoa_pf}}{{#pessoa_fracao_titularidade}}, titular de {{pessoa_fracao_titularidade}} do domínio{{/pessoa_fracao_titularidade}}"
 },
 "requerimento_averbacao_construcao": {
  "nome": "Requerimento de averbação da construção",
  "tipos": [
   "instituicao",
   "incorporacao"
  ],
  "assina": "todos os titulares do domínio",
  "texto": "REQUERIMENTO DE AVERBAÇÃO DA CONSTRUÇÃO\n(artigo 167, II, nº 4, da Lei nº 6.015/73)\n\nAo Ilustríssimo Senhor Oficial do {{cartorio_ri}}\n\n{{#proprietarios}}\n\n{{> qualificacao_pessoa}},\n\n{{/proprietarios}}\n\ntitular(es) do domínio do imóvel objeto da matrícula nº {{matricula_numero}} deste Registro de Imóveis, vem REQUERER a AVERBAÇÃO DA CONSTRUÇÃO erguida sobre o referido imóvel, nos termos do artigo 167, inciso II, nº 4, da Lei nº 6.015, de 31 de dezembro de 1973.\n\n1.\tDO IMÓVEL\n\nO imóvel situa-se na {{endereco_imovel}}, {{cidade_uf}}, CEP {{cep_imovel}}, cadastrado na Prefeitura Municipal sob o nº {{cadastro_municipal}}, com área de terreno de {{area_terreno}} m², assim descrito na matrícula:\n\n\"{{descricao_terreno}}\"\n\n2.\tDA CONSTRUÇÃO\n\nSobre o terreno foi erguida edificação de destinação {{destinacao_empreendimento}}, com {{area_coberta_padrao}} m² de área construída, em {{numero_pavimentos}} pavimentos, licenciada pelo Alvará de Construção nº {{alvara_numero}}, deferido em {{alvara_data}}, cuja área licenciada é de {{area_aprovada}} m², coincidente com a área ora averbada.\n\nA obra foi concluída e recebeu o habite-se {{habite_se_numero}}, expedido pela Prefeitura Municipal.\n\n3.\tDOS DOCUMENTOS QUE INSTRUEM O PEDIDO\n\na) habite-se ou certificado de conclusão de obra {{habite_se_numero}}; b) Certidão Negativa de Débitos relativa à obra inscrita no Cadastro Nacional de Obras sob o nº {{cno_numero}}, nos termos do artigo 47 da Lei nº 8.212/91; c) cópia do projeto aprovado e do alvará de construção nº {{alvara_numero}}; d) ART ou RRT nº {{rt_rrt_art}}, do responsável técnico {{rt_nome}}, {{rt_registro}}; e) certidão negativa de débitos de IPTU e certidão de valor venal do imóvel.\n\n4.\tDO PEDIDO\n\nRequer, assim, a averbação da construção acima descrita na matrícula nº {{matricula_numero}}, para que dela passe a constar a edificação de {{area_coberta_padrao}} m², ficando o imóvel apto aos atos subsequentes.\n\nNestes termos, pede deferimento.\n\n{{cidade_assinatura}}, {{data_assinatura}}.\n\n{{> assinaturas}}"
 },
 "requerimento_patrimonio_afetacao": {
  "nome": "Requerimento de averbação do patrimônio de afetação",
  "tipos": [
   "incorporacao"
  ],
  "assina": "incorporador",
  "texto": "REQUERIMENTO DE AVERBAÇÃO DO PATRIMÔNIO DE AFETAÇÃO\n(artigos 31-A e 31-B da Lei nº 4.591/64, acrescidos pela Lei nº 10.931/2004)\n\nAo Ilustríssimo Senhor Oficial do {{cartorio_ri}}\n\n{{pessoa_nome}}, {{pessoa_qualificacao}}, inscrita no CNPJ/CPF sob o nº {{pessoa_cpf_cnpj}}, com sede em {{pessoa_endereco}}, neste ato representada por {{representante_nome}}, inscrito no CPF/MF sob o nº {{representante_cpf}}, na qualidade de incorporadora do condomínio denominado \"{{nome_empreendimento}}\", objeto do registro de incorporação na matrícula nº {{matricula_numero}}, vem REQUERER a averbação do termo de submissão do empreendimento ao REGIME DO PATRIMÔNIO DE AFETAÇÃO, nos termos dos artigos 31-A e 31-B da Lei nº 4.591/64.\n\nPelo presente termo, a requerente declara que o terreno objeto da matrícula nº {{matricula_numero}}, as acessões nele erguidas e os demais bens e direitos a ele vinculados ficam apartados do seu patrimônio geral e constituem patrimônio de afetação destinado exclusivamente à consecução da incorporação e à entrega das {{numero_unidades}} unidades autônomas aos respectivos adquirentes.\n\nDeclara estar ciente de que o patrimônio de afetação não se comunica com os demais bens, direitos e obrigações do patrimônio geral da incorporadora, respondendo apenas pelas dívidas e obrigações vinculadas à presente incorporação, e de que lhe incumbem os deveres previstos no artigo 31-D da mesma lei, em especial a manutenção de escrituração contábil segregada e a prestação de contas periódica aos adquirentes.\n\nNestes termos, pede deferimento.\n\n{{cidade_assinatura}}, {{data_assinatura}}.\n\n\n__________________________________________________\n{{pessoa_nome}}\nCNPJ/CPF {{pessoa_cpf_cnpj}}\n{{representante_nome}} — {{pessoa_papel}}"
 },
 "requerimento_registro_incorporacao": {
  "nome": "Requerimento de registro de incorporação imobiliária",
  "tipos": [
   "incorporacao"
  ],
  "assina": "incorporador",
  "texto": "REQUERIMENTO PARA REGISTRO DE INCORPORAÇÃO IMOBILIÁRIA\n\nAo Ilustríssimo Senhor Oficial do {{cartorio_ri}}\n\n{{pessoa_nome}}, {{pessoa_qualificacao}}, inscrita no CNPJ/CPF sob o nº {{pessoa_cpf_cnpj}}, com sede em {{pessoa_endereco}}, neste ato representada por {{representante_nome}}, inscrito no CPF/MF sob o nº {{representante_cpf}}, residente e domiciliado em {{representante_residencia}}, vem respeitosamente à presença de Vossa Senhoria REQUERER o registro da incorporação imobiliária do condomínio denominado \"{{nome_empreendimento}}\", nos termos do artigo 32 da Lei nº 4.591, de 16 de dezembro de 1964.\n\nO empreendimento será erguido no imóvel objeto da matrícula nº {{matricula_numero}} deste Registro de Imóveis, situado na {{endereco_imovel}}, {{cidade_uf}}, CEP {{cep_imovel}}, cadastrado na Prefeitura Municipal sob o nº {{cadastro_municipal}}, com área de {{area_terreno}} m², conforme projeto aprovado que deu origem ao Alvará de Licença nº {{alvara_numero}}, deferido em {{alvara_data}}.\n\nO condomínio será constituído de {{numero_unidades}} unidades autônomas de destinação {{destinacao_empreendimento}}, com {{numero_pavimentos}} pavimentos, e o regime de construção adotado é o de {{regime_construcao}}.\n\nPara tanto, instrui o presente requerimento com os documentos exigidos pelas alíneas \"a\" a \"p\" do artigo 32 da Lei nº 4.591/64, relacionados no índice que o acompanha.\n\n{{#tem_patrimonio_afetacao}}\nRequer, ainda, a averbação da submissão do empreendimento ao regime do patrimônio de afetação, nos termos dos artigos 31-A e 31-B da Lei nº 4.591/64, acrescidos pela Lei nº 10.931/2004, conforme requerimento próprio que acompanha esta peça.\n{{/tem_patrimonio_afetacao}}\n\nNestes termos, pede deferimento.\n\n{{cidade_assinatura}}, {{data_assinatura}}.\n\n\n__________________________________________________\n{{pessoa_nome}}\nCNPJ/CPF {{pessoa_cpf_cnpj}}\n{{representante_nome}} — {{pessoa_papel}}"
 },
 "requerimento_registro_instituicao": {
  "nome": "Requerimento de registro da instituição e especificação de condomínio",
  "tipos": [
   "instituicao"
  ],
  "assina": "todos os titulares do domínio",
  "texto": "REQUERIMENTO PARA REGISTRO DE INSTITUIÇÃO E ESPECIFICAÇÃO DE CONDOMÍNIO\n\nAo Ilustríssimo Senhor Oficial do {{cartorio_ri}}\n\n{{#proprietarios}}\n{{> qualificacao_pessoa}},\n{{/proprietarios}}\n\nna qualidade de {{proprietarios_quantidade}} titular(es) do domínio do imóvel objeto da matrícula nº {{matricula_numero}} deste Registro de Imóveis, vem REQUERER o registro da INSTITUIÇÃO E ESPECIFICAÇÃO DE CONDOMÍNIO do empreendimento denominado \"{{nome_empreendimento}}\", nos termos do artigo 1.332 do Código Civil e do artigo 7º da Lei nº 4.591/64.\n\nO imóvel situa-se na {{endereco_imovel}}, {{cidade_uf}}, CEP {{cep_imovel}}, cadastrado na Prefeitura Municipal sob o nº {{cadastro_municipal}}, com área de terreno de {{area_terreno}} m², sobre o qual foi erguida edificação de {{area_coberta_padrao}} m² em {{numero_pavimentos}} pavimentos, de destinação {{destinacao_empreendimento}}, licenciada pelo Alvará nº {{alvara_numero}}, deferido em {{alvara_data}}, e concluída conforme habite-se {{habite_se_numero}}.\n\n{{^construcao_averbada}}\nRequer, preliminarmente, a averbação da construção na referida matrícula, nos termos do artigo 167, II, nº 4, da Lei nº 6.015/73, conforme requerimento próprio que acompanha esta peça, instruído com o habite-se e com a Certidão Negativa de Débitos relativa à obra inscrita no CNO sob o nº {{cno_numero}}.\n{{/construcao_averbada}}\n\nA edificação será dividida em {{numero_unidades}} unidades autônomas, individualizadas no instrumento de instituição e especificação lavrado por {{forma_instrumento}}, que acompanha este requerimento, com as respectivas frações ideais sobre o terreno e as partes comuns, acompanhado da convenção de condomínio, dos memoriais descritivos e do quadro de áreas da ABNT NBR 12721, com {{total_folhas_nbr}} folhas.\n\nRequer, ao final, a abertura de matrícula para cada uma das {{numero_unidades}} unidades autônomas.\n\nNestes termos, pede deferimento.\n\n{{cidade_assinatura}}, {{data_assinatura}}.\n\n{{> assinaturas}}"
 }
};

// Rótulos de impressão das listas (o valor guardado é código: comunhao_parcial)
const PC_ROTULOS = {
  destinacao_empreendimento: { residencial: "residencial", comercial: "comercial", misto: "misto", industrial: "industrial" },
  unidade_destinacao: { residencial: "residencial", comercial: "comercial", misto: "misto", industrial: "industrial" },
  forma_instrumento: { escritura_publica: "escritura pública", instrumento_particular: "instrumento particular" },
  regime_construcao: { administracao: "administração", empreitada: "empreitada" },
  pessoa_regime_bens: { comunhao_parcial: "comunhão parcial de bens", comunhao_universal: "comunhão universal de bens", separacao_convencional: "separação convencional de bens",
    separacao_obrigatoria: "separação obrigatória de bens", participacao_aquestos: "participação final nos aquestos" },
  tipo_servico: { incorporacao: "Incorporação imobiliária", instituicao: "Instituição e especificação de condomínio" },
  padrao_acabamento: { Baixo: "baixo", Normal: "normal", Alto: "alto" },
};
// estado civil e papel dependem do gênero (pessoa jurídica: feminino — "a empresa")
const PC_ESTADO_CIVIL = { solteiro: ["solteiro", "solteira"], casado: ["casado", "casada"], uniao_estavel: ["convivente em união estável", "convivente em união estável"],
  divorciado: ["divorciado", "divorciada"], separado: ["separado judicialmente", "separada judicialmente"], viuvo: ["viúvo", "viúva"] };
const PC_PAPEL = { proprietario: ["Proprietário", "Proprietária"], incorporador: ["Incorporador", "Incorporadora"], procurador: ["Procurador", "Procuradora"] };
const PC_PARCIAIS = { qualificacao_pessoa: "parcial_qualificacao_pessoa", assinaturas: "parcial_assinaturas", assinatura_rt: "parcial_assinatura_rt" };
const PC_FALTA_INI = "\u0001", PC_FALTA_FIM = "\u0002", PC_FECHO = "\u0003";

const pcTem = (v) => v !== undefined && v !== null && v !== "";
function pcVerdade(v) {
  if (Array.isArray(v)) return v.length > 0;
  if (v === "nao" || v === false || v === 0) return false;
  return pcTem(v);
}
function pcCampo(id) { return (typeof DC_CAMPOS !== "undefined" ? DC_CAMPOS : []).find((c) => c.id === id) || null; }
function pcBusca(nome, pilha) {
  for (let i = pilha.length - 1; i >= 0; i--) {
    const o = pilha[i];
    if (o && typeof o === "object" && Object.prototype.hasOwnProperty.call(o, nome)) return o[nome];
  }
  return undefined;
}
// valor → texto da peça
function pcFormatar(nome, v, pilha) {
  if (!pcTem(v)) return null;
  const fem = (campo) => pcBusca(campo, pilha) === "sim";
  if (nome === "pessoa_estado_civil") { const r = PC_ESTADO_CIVIL[v]; return r ? r[fem("pessoa_feminino") ? 1 : 0] : String(v); }
  if (nome === "pessoa_papel") { const r = PC_PAPEL[v]; return r ? r[pcBusca("pessoa_pj", pilha) === "sim" || fem("pessoa_feminino") ? 1 : 0] : String(v); }
  if (PC_ROTULOS[nome]) return PC_ROTULOS[nome][v] || String(v).replace(/_/g, " ");
  const c = pcCampo(nome);
  const f = c ? c.formato : "";
  if (typeof v === "number" || (["area_m2", "fracao", "fracao_m2", "percentual", "moeda", "numero_br"].includes(f) && !isNaN(Number(v)))) {
    const n = Number(v);
    const casas = { area_m2: [2, 4], fracao: [5, 5], fracao_m2: [2, 5], percentual: [2, 5], moeda: [2, 2] }[f] || (Number.isInteger(n) ? [0, 0] : [0, 4]);
    return n.toLocaleString("pt-BR", { minimumFractionDigits: casas[0], maximumFractionDigits: casas[1] });
  }
  return String(v);
}
function pcRotuloDoCampo(nome) { const c = pcCampo(nome); return (c && c.rotulo) || nome.replace(/_/g, " "); }

// Mustache enxuto: {{x}}, {{#x}}…{{/x}} (lista repete, sim/valor mostra),
// {{^x}}…{{/x}} (o contrário) e {{> parcial}}. Linha só com a marca de seção some.
function pcCompilar(tpl) {
  const t = String(tpl || "").replace(/^[ \t]*(\{\{\s*[#^/][^}]*\}\})[ \t]*\r?\n/gm, "$1");
  const re = /\{\{\s*([#^/>]?)\s*([A-Za-z0-9_]+)\s*\}\}/g;
  const raiz = { filhos: [] }, pilha = [raiz];
  let ult = 0, m;
  while ((m = re.exec(t))) {
    const topo = pilha[pilha.length - 1];
    if (m.index > ult) topo.filhos.push({ t: "txt", v: t.slice(ult, m.index) });
    ult = re.lastIndex;
    const [, tipo, nome] = m;
    if (tipo === "#" || tipo === "^") { const n = { t: "sec", n: nome, inv: tipo === "^", filhos: [] }; topo.filhos.push(n); pilha.push(n); }
    else if (tipo === "/") { if (pilha.length > 1) pilha.pop(); }
    else if (tipo === ">") topo.filhos.push({ t: "par", n: nome });
    else topo.filhos.push({ t: "var", n: nome });
  }
  if (ult < t.length) pilha[pilha.length - 1].filhos.push({ t: "txt", v: t.slice(ult) });
  return raiz.filhos;
}
function pcRenderNos(nos, pilha, parciais) {
  let out = "";
  for (const n of nos) {
    if (n.t === "txt") out += n.v;
    else if (n.t === "var") {
      const s = pcFormatar(n.n, pcBusca(n.n, pilha), pilha);
      out += s == null ? `${PC_FALTA_INI}${pcRotuloDoCampo(n.n)}${PC_FALTA_FIM}` : s;
    } else if (n.t === "par") {
      const p = parciais && parciais(n.n);
      out += p ? pcRenderNos(pcCompilar(p), pilha, parciais) : "";
    } else if (n.t === "sec") {
      const v = pcBusca(n.n, pilha);
      if (n.inv) { if (!pcVerdade(v)) out += pcRenderNos(n.filhos, pilha, parciais); continue; }
      if (!pcVerdade(v)) continue;
      if (Array.isArray(v)) v.forEach((item) => { out += pcRenderNos(n.filhos, [...pilha, item], parciais); });
      else out += pcRenderNos(n.filhos, typeof v === "object" ? [...pilha, v] : pilha, parciais);
    }
  }
  return out;
}
// O texto do modelo, sem o cabeçalho (PECA/NOME/TIPOS/ASSINA/OBS)
function pcCorpoDoModelo(id) {
  const m = (typeof PC_MODELOS !== "undefined" ? PC_MODELOS : {})[id];
  return m ? String(m.texto || "") : "";
}
function pcRender(texto, ctx) {
  const parciais = (nome) => pcCorpoDoModelo(PC_PARCIAIS[nome] || nome);
  // o fecho (cidade, data e assinaturas) é marcado para ficar inteiro na mesma folha
  const t = String(texto).replace(/\{\{cidade_assinatura\}\}, \{\{data_assinatura\}\}\./, `${PC_FECHO}{{cidade_assinatura}}, {{data_assinatura}}.`);
  let s = pcRenderNos(pcCompilar(t), Array.isArray(ctx) ? ctx : [ctx], parciais);
  s = s.replace(/\b1 pavimentos\b/g, "1 (um) pavimento").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  return s;
}
// Os dados da ficha como as peças leem: a raiz, os titulares e as unidades
function pcContexto(montado, modeloId) {
  const C = (montado && montado.conj) || {};
  const raiz = {};
  Object.keys(C).forEach((k) => { raiz[k] = C[k] && pcTem(C[k].valor) ? C[k].valor : null; });
  raiz.tipo_servico = modeloId;
  // os modelos já escrevem Condomínio "…": tira o prefixo se o usuário digitou
  if (typeof raiz.nome_empreendimento === "string") {
    const nm = raiz.nome_empreendimento.trim().replace(/^condom[ií]nio\s+/i, "").replace(/^["“]|["”]$/g, "").trim();
    raiz.nome_empreendimento = nm || null;
  }
  raiz.eh_instituicao = modeloId === "instituicao" ? "sim" : "nao";
  raiz.eh_incorporacao = modeloId === "incorporacao" ? "sim" : "nao";
  const qt = Number(raiz.proprietarios_quantidade) || 1;
  const pessoa = {};
  Object.keys(raiz).filter((k) => /^(pessoa_|representante_|conjuge_)/.test(k)).forEach((k) => { pessoa[k] = raiz[k]; });
  pessoa.pessoa_pj = raiz.pessoa_tipo === "pessoa_juridica" ? "sim" : "nao";
  pessoa.pessoa_pf = raiz.pessoa_tipo === "pessoa_fisica" ? "sim" : "nao";
  pessoa.pessoa_fracao_titularidade = qt > 1 ? raiz.pessoa_fracao_titularidade : null;
  if (pessoa.pessoa_pf !== "sim") ["conjuge_nome"].forEach((k) => { pessoa[k] = null; });
  raiz.pessoa_fracao_titularidade = pessoa.pessoa_fracao_titularidade;
  raiz.pessoa_pj = pessoa.pessoa_pj; raiz.pessoa_pf = pessoa.pessoa_pf;
  raiz.proprietarios = [pessoa];
  raiz.unidades = ((montado && montado.unidades) || []).map((u) => {
    const o = {};
    Object.keys(u.campos || {}).forEach((k) => { o[k] = u.campos[k] && pcTem(u.campos[k].valor) ? u.campos[k].valor : null; });
    if (o.unidade_area_descoberta == null) o.unidade_area_descoberta = 0;
    if (o.unidade_area_comum_coberta_padrao == null) o.unidade_area_comum_coberta_padrao = 0;
    return o;
  });
  return raiz;
}
// O pacote: as peças do tipo de serviço, na ordem do protocolo
function pcPacote(modeloId, ctx) {
  const c = ctx || {};
  const sim = (k) => c[k] === "sim";
  const ids = modeloId === "incorporacao"
    ? ["requerimento_registro_incorporacao", "memorial_incorporacao", "convencao_condominio", "memorial_descritivo_geral", "unidades",
      "declaracao_carencia", ...((Number(c.proprietarios_quantidade) || 1) === 1 ? ["declaracao_proprietario_unico"] : []), "declaracao_parcela_preco_permuta",
      ...(sim("tem_vagas") ? ["declaracao_vagas_garagem"] : []), ...(sim("tem_patrimonio_afetacao") ? ["requerimento_patrimonio_afetacao"] : []), "ata_comissao_representantes"]
    : [...(sim("construcao_averbada") ? [] : ["requerimento_averbacao_construcao"]), "requerimento_registro_instituicao", "instrumento_instituicao",
      "convencao_condominio", "memorial_descritivo_geral_galpao", "unidades"];
  const M = typeof PC_MODELOS !== "undefined" ? PC_MODELOS : {};
  const pecas = [];
  for (const id of ids) {
    if (id === "unidades") {
      (c.unidades || []).forEach((u, i) => {
        const m = M.memorial_descritivo_unidade; if (!m) return;
        pecas.push({ id: `memorial_descritivo_unidade:${i}`, nome: `${m.nome} — ${u.unidade_designacao || `unidade ${i + 1}`}`, assina: m.assina,
          texto: pcRender(m.texto, [c, u]) });
      });
      continue;
    }
    const m = M[id]; if (!m) continue;
    pecas.push({ id, nome: m.nome, assina: m.assina, texto: pcRender(m.texto, c) });
  }
  return pecas.map((p, i) => ({ ...p, numero: String(i + 1).padStart(2, "0") }));
}
// O que ficou para preencher e código de lista que escapou para o papel
function pcPendencias(pecas) {
  const faltas = new Set(), codigos = new Set();
  (pecas || []).forEach((p) => {
    String(p.texto).replace(/\u0001([^\u0002]*)\u0002/g, (_, r) => { faltas.add(r); return ""; });
    const limpo = String(p.texto).replace(/\u0001[^\u0002]*\u0002/g, "");
    (limpo.match(/\b[a-z]+_[a-z_]+\b/g) || []).forEach((x) => codigos.add(x));
  });
  return { faltas: [...faltas], codigos: [...codigos] };
}
// Texto da peça → blocos para desenhar: título, parágrafos, fecho com assinaturas
function pcBlocos(texto) {
  const [corpo, fecho] = String(texto).split(PC_FECHO);
  const paras = (corpo || "").split(/\n{2,}/).map((p) => p.replace(/^\n+|\n+$/g, "")).filter((p) => p.trim());
  const ehTitulo = (p) => { const l = p.replace(/\u0001[^\u0002]*\u0002/g, "").replace(/"[^"]*"/g, ""); const letras = l.replace(/[^A-Za-zÀ-ú]/g, ""); return letras.length > 3 && l.length < 160 && letras === letras.toUpperCase(); };
  const blocos = paras.map((p, i) => ({ tipo: i === 0 ? "titulo" : ehTitulo(p) ? "secao" : "p", texto: p }));
  let assinaturas = null;
  if (fecho != null) {
    const partes = fecho.split(/\n{2,}/).map((p) => p.replace(/^\n+|\n+$/g, "")).filter((p) => p.trim());
    assinaturas = { data: partes[0] || "", blocos: partes.slice(1).map((p) => p.split("\n").filter((l) => !/^_{5,}$/.test(l.trim()))) };
  }
  return { blocos, assinaturas };
}
// Índice das peças (não assinado): a numeração que vai no nome dos arquivos
function pcIndice(pecas, ctx) {
  const c = ctx || {};
  const f = (k) => pcFormatar(k, c[k], [c]) || "";
  const linha2 = [f("matricula_numero") && `Matrícula nº ${f("matricula_numero")}`, f("cartorio_ri")].filter(Boolean).join(" — ");
  return [`ÍNDICE DAS PEÇAS\nCondomínio "${f("nome_empreendimento")}"` + (linha2 ? `\n${linha2}` : ""),
    ...pecas.map((p) => `${p.numero} ${p.nome}`)].join("\n\n");
}
// ── Peças: fim da parte pura ───────────────────────────────────

const PC_PRINT_CSS = `
@media print {
  html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; overflow: visible !important; }
  body[data-vk-imprimindo="1"] > *:not([data-vk-pecas-doc="1"]) { display: none !important; }
  body[data-vk-imprimindo="1"] [data-vk-pecas-doc="1"] { position: static !important; width: auto !important; max-width: none !important; margin: 0 !important; padding: 0 !important; }
  body:not([data-vk-imprimindo="1"]) * { visibility: hidden !important; }
  body:not([data-vk-imprimindo="1"]) [data-vk-pecas-doc="1"], body:not([data-vk-imprimindo="1"]) [data-vk-pecas-doc="1"] * { visibility: visible !important; }
  body:not([data-vk-imprimindo="1"]) [data-vk-pecas-doc="1"] { position: absolute; left: 0; top: 0; width: 100%; }
  [data-vk-noprint="1"] { display: none !important; }
  [data-vk-pc-fecho="1"] { break-inside: avoid; page-break-inside: avoid; }
  [data-vk-pc-falta="1"] { background: #fef08a !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  @page { size: A4; margin: 20mm 18mm; }
}
`;
const PC_S = {
  doc: { background: "#fff", color: "#111827", fontFamily: "'Times New Roman', Georgia, serif", fontSize: 13, lineHeight: 1.6, maxWidth: 760, margin: "0 auto" },
  titulo: { textAlign: "center", fontWeight: 700, fontSize: 14, margin: "0 0 18px", whiteSpace: "pre-line" },
  secao: { fontWeight: 700, margin: "16px 0 8px", whiteSpace: "pre-line" },
  p: { textAlign: "justify", margin: "0 0 10px", whiteSpace: "pre-line" },
  numero: { textAlign: "right", fontSize: 10.5, color: "#6b7280", fontFamily: "'Inter', system-ui, sans-serif", marginBottom: 6 },
};

// Texto com as marcas do que falta → elementos (o que falta sai em amarelo)
function PcTexto({ texto }) {
  const partes = String(texto).split(/(\u0001[^\u0002]*\u0002)/);
  return partes.map((p, i) => (/^\u0001/.test(p)
    ? <mark key={i} data-vk-pc-falta="1" style={{ background: "#fef08a", padding: "0 2px" }}>[{p.slice(1, -1)}]</mark>
    : <Fragment key={i}>{p}</Fragment>));
}
function PcPeca({ peca, primeira }) {
  const { blocos, assinaturas } = pcBlocos(peca.texto);
  return (
    <section data-vk-pc-peca={peca.id} style={{ breakBefore: primeira ? "auto" : "page", pageBreakBefore: primeira ? "auto" : "always", paddingTop: primeira ? 0 : 8 }}>
      {peca.numero && <div style={PC_S.numero}>{peca.numero}</div>}
      {blocos.map((b, i) => (
        <p key={i} style={b.tipo === "titulo" ? PC_S.titulo : b.tipo === "secao" ? PC_S.secao : PC_S.p}><PcTexto texto={b.texto} /></p>
      ))}
      {assinaturas && (
        <div data-vk-pc-fecho="1" style={{ breakInside: "avoid", pageBreakInside: "avoid", marginTop: 18 }}>
          <p style={{ ...PC_S.p, textAlign: "right" }}><PcTexto texto={assinaturas.data} /></p>
          {assinaturas.blocos.map((linhas, i) => (
            <div key={i} style={{ breakInside: "avoid", pageBreakInside: "avoid", textAlign: "center", margin: "34px auto 0", maxWidth: 360 }}>
              <div style={{ borderTop: "1px solid #111827", margin: "0 auto 4px" }} />
              {linhas.map((l, j) => <div key={j} style={{ fontSize: 12.5, lineHeight: 1.4 }}><PcTexto texto={l} /></div>)}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function ModalPecasCondominio({ orc, montado, conf, modeloId, isMobile, onClose }) {
  const ctx = pcContexto(montado, modeloId);
  const pecas = pcPacote(modeloId, ctx);
  const indice = { id: "indice", numero: "", nome: "Índice das peças", texto: pcIndice(pecas, ctx) };
  const pend = pcPendencias(pecas);
  const [sel, setSel] = useState("todas");
  const [gerandoWord, setGerandoWord] = useState(false);
  const docRef = useRef(null);
  const mostradas = sel === "todas" ? [indice, ...pecas] : sel === "indice" ? [indice] : pecas.filter((p) => p.id === sel);
  const bloqueios = ((conf && conf.regras) || []).filter((r) => r.ok === false && r.gravidade === "bloqueia");
  useEffect(() => {
    const tag = document.createElement("style");
    tag.setAttribute("data-vk-pecas-print", "1");
    tag.textContent = PC_PRINT_CSS;
    document.head.appendChild(tag);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { try { document.head.removeChild(tag); } catch (e) { /* já removido */ } document.body.style.overflow = prev; };
  }, []);
  // na impressão, o documento sobe para o body (como no contrato)
  useEffect(() => {
    const el = docRef.current;
    if (!el || typeof window === "undefined" || !window.addEventListener) return;
    const pai = el.parentNode, proximo = el.nextSibling;
    let movido = false;
    const antes = () => { if (movido) return; try { document.body.appendChild(el); document.body.setAttribute("data-vk-imprimindo", "1"); movido = true; } catch (e) { /* fica */ } };
    const depois = () => { if (!movido) return; try { if (pai) pai.insertBefore(el, proximo); } catch (e) { /* fora */ } try { document.body.removeAttribute("data-vk-imprimindo"); } catch (e) { /* ignora */ } movido = false; };
    window.addEventListener("beforeprint", antes);
    window.addEventListener("afterprint", depois);
    return () => { window.removeEventListener("beforeprint", antes); window.removeEventListener("afterprint", depois); depois(); };
  }, []);
  const podeSair = async () => {
    if (!pend.faltas.length && !bloqueios.length && !pend.codigos.length) return true;
    const msg = [pend.faltas.length ? `${pend.faltas.length} ${pend.faltas.length === 1 ? "dado falta" : "dados faltam"} (marcados em amarelo)` : "",
      bloqueios.length ? `${bloqueios.length} ${bloqueios.length === 1 ? "regra da conferência não fecha" : "regras da conferência não fecham"}` : ""].filter(Boolean).join(" e ");
    return typeof dialogo !== "undefined" && dialogo.confirmar
      ? dialogo.confirmar({ titulo: "Gerar com pendências?", mensagem: `${msg}. As peças saem como rascunho.`, confirmar: "Gerar assim mesmo" })
      : window.confirm(`${msg}. Gerar assim mesmo?`);
  };
  const nomeArquivo = () => {
    const base = sel === "todas" ? "pecas" : sel === "indice" ? "00-indice" : `${(pecas.find((p) => p.id === sel) || {}).numero || ""}-${sel.split(":")[0].replace(/_/g, "-")}`;
    return `${orc && orc.id ? orc.id + "-" : ""}${base}`;
  };
  const pdf = async () => { if (await podeSair()) { try { window.print(); } catch (e) { /* sem impressão */ } } };
  const word = async () => {
    if (gerandoWord || !(await podeSair())) return;
    setGerandoWord(true);
    try { await new Promise((r) => setTimeout(r, 30)); await gerarWordDaProposta(docRef.current, nomeArquivo()); }
    catch (e) { if (typeof dialogo !== "undefined" && dialogo.alertar) dialogo.alertar({ titulo: "Não foi possível gerar o Word", mensagem: String((e && e.message) || e), tipo: "erro" }); }
    finally { setGerandoWord(false); }
  };
  const btn = { background: "#fff", color: "#111827", border: "1px solid rgba(38,36,33,0.18)", borderRadius: 8, height: 32, padding: "0 12px", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "'Inter', system-ui, sans-serif", whiteSpace: "nowrap" };
  const btnP = { ...btn, background: "#111827", color: "#fff", border: "none" };
  return (
    <div data-vk-pecas="1" style={{ position: "fixed", inset: 0, zIndex: 9999, background: "rgba(17,24,39,0.45)", display: "flex", alignItems: isMobile ? "stretch" : "flex-start",
      justifyContent: "center", padding: isMobile ? 0 : "24px 16px", overflowY: "auto" }}>
      <div style={{ background: "#fff", width: "100%", maxWidth: 880, borderRadius: isMobile ? 0 : 14, boxShadow: "0 20px 50px rgba(0,0,0,0.2)", fontFamily: "'Inter', system-ui, sans-serif", minHeight: isMobile ? "100%" : "auto" }}>
        <div data-vk-noprint="1" style={{ position: "sticky", top: 0, zIndex: 2, background: "#fff", borderBottom: "1px solid #e5e7eb", padding: isMobile ? "12px 16px" : "14px 20px", borderRadius: isMobile ? 0 : "14px 14px 0 0", display: "grid", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <div style={{ flex: isMobile ? "1 1 100%" : "1 1 200px", minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>Peças do condomínio</div>
              <div style={{ fontSize: 11.5, color: "#6b7280" }}>{pecas.length} {pecas.length === 1 ? "peça" : "peças"} · {modeloId === "incorporacao" ? "incorporação" : "instituição"}</div>
            </div>
            <button type="button" data-vk-pecas-pdf="1" style={btnP} onClick={pdf}>Gerar PDF</button>
            <button type="button" data-vk-pecas-word="1" style={btn} disabled={gerandoWord} onClick={word}>{gerandoWord ? "Gerando…" : "Word"}</button>
            <button type="button" data-vk-pecas-fechar="1" style={btn} onClick={onClose}>Fechar</button>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 12, color: "#4b5563" }}>
            <span>Peça</span>
            <span style={{ minWidth: 0, flex: isMobile ? "1 1 auto" : "0 1 420px", display: "inline-block" }}>
              <Selecao value={sel} onChange={(e) => setSel(e.target.value)} style={{ height: 30, width: "100%", border: "1px solid rgba(38,36,33,0.18)", borderRadius: 7, padding: "0 8px", fontFamily: "inherit", fontSize: 12.5, background: "#fff" }}>
                <option value="todas">Todas (pacote completo)</option>
                <option value="indice">Índice das peças</option>
                {pecas.map((p) => <option key={p.id} value={p.id}>{`${p.numero} · ${p.nome}`}</option>)}
              </Selecao>
            </span>
          </div>
          {(pend.faltas.length > 0 || bloqueios.length > 0 || pend.codigos.length > 0) && (
            <div data-vk-pecas-pendencias="1" style={{ fontSize: 12, color: "#b45309", lineHeight: 1.5 }}>
              {pend.faltas.length > 0 && <div>Faltam {pend.faltas.length} {pend.faltas.length === 1 ? "dado" : "dados"} na ficha (em amarelo): {pend.faltas.slice(0, 12).join(", ")}{pend.faltas.length > 12 ? "…" : ""}.</div>}
              {bloqueios.length > 0 && <div style={{ color: "#b91c1c" }}>Conferência: {bloqueios.map((r) => r.texto).join(" ")}</div>}
              {pend.codigos.length > 0 && <div style={{ color: "#b91c1c" }}>Saiu código no lugar do texto: {pend.codigos.join(", ")}.</div>}
            </div>
          )}
        </div>
        <div style={{ padding: isMobile ? "18px 16px 28px" : "26px 34px 36px" }}>
          <div ref={docRef} data-vk-pecas-doc="1" style={PC_S.doc}>
            {mostradas.map((p, i) => <PcPeca key={p.id} peca={p} primeira={i === 0} />)}
          </div>
        </div>
      </div>
    </div>
  );
}
