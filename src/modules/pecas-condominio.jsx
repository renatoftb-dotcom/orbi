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
  "texto": "ATA DE CONSTITUIÇÃO DA COMISSÃO DE REPRESENTANTES\nCONDOMÍNIO “{{nome_maiusculo}}”\n\n{{data_ata_extenso}}, às {{ata_hora}}, {{no_local_imovel}}, local da incorporação, {{#proprietarios}}{{#pessoa_pj}}reuniu-se {{pessoa_nome}}, {{pessoa_natureza_juridica}}, com sede {{pessoa_sede}}, inscrita no CNPJ/MF sob o nº {{pessoa_cpf_cnpj}}{{#pessoa_registro_junta}}, registrada na {{pessoa_registro_junta}}{{/pessoa_registro_junta}}, neste ato representada por {{#representante_feminino}}sua{{/representante_feminino}}{{^representante_feminino}}seu{{/representante_feminino}} {{representante_cargo}} {{representante_nome_maiusculo}}, {{representante_nacionalidade}}, {{#representante_feminino}}inscrita{{/representante_feminino}}{{^representante_feminino}}inscrito{{/representante_feminino}} no CPF/MF sob o nº {{representante_cpf}}, {{#representante_feminino}}residente e domiciliada{{/representante_feminino}}{{^representante_feminino}}residente e domiciliado{{/representante_feminino}} {{representante_no_endereco}}{{/pessoa_pj}}{{#pessoa_pf}}reuniu-se {{> qualificacao_pessoa}}{{/pessoa_pf}}{{_sep}}{{/proprietarios}}, na qualidade de {{#fem}}incorporadora e única titular{{/fem}}{{^fem}}incorporador e único titular{{/fem}} das {{numero_unidades_extenso}} unidades autônomas que integrarão o Condomínio “{{nome_maiusculo}}”, a ser instituído sobre o imóvel objeto da matrícula nº {{matricula_numero}} do Registro de Imóveis desta Comarca, para deliberar sobre a constituição da Comissão de Representantes de que trata o artigo 50 da Lei nº 4.591, de 16 de dezembro de 1964.\n\n1. DA INEXISTÊNCIA DE ADQUIRENTES NESTA DATA\n\nDeclara {{#fem}}a incorporadora{{/fem}}{{^fem}}o incorporador{{/fem}} que, até a presente data, nenhuma das unidades autônomas foi alienada, permanecendo {{#fem}}ela como única titular{{/fem}}{{^fem}}ele como único titular{{/fem}} da totalidade das frações ideais do terreno e das acessões, razão pela qual não há adquirentes a quem caiba, neste momento, a escolha dos membros da Comissão de Representantes.\n\n2. DA CONSTITUIÇÃO PROVISÓRIA\n\nNos termos do artigo 50 da Lei nº 4.591/64, e enquanto não houver adquirentes em número suficiente para a eleição, fica desde já constituída a Comissão de Representantes do Condomínio “{{nome_maiusculo}}”, integrada, em caráter provisório, {{#fem}}pela própria incorporadora{{/fem}}{{^fem}}pelo próprio incorporador{{/fem}}, {{#proprietarios}}{{pessoa_nome}}{{#pessoa_pj}}, neste ato representada por {{#representante_feminino}}sua{{/representante_feminino}}{{^representante_feminino}}seu{{/representante_feminino}} {{representante_cargo}} {{representante_nome}}{{/pessoa_pj}}{{_sep}}{{/proprietarios}}, {{#fem}}à qual{{/fem}}{{^fem}}ao qual{{/fem}} competem as atribuições previstas no referido artigo e no plano de incorporação.\n\n3. DA SUBSTITUIÇÃO PELOS ADQUIRENTES\n\nA presente constituição é provisória e cessará automaticamente tão logo alienada a primeira unidade autônoma, ocasião em que {{#fem}}a incorporadora{{/fem}}{{^fem}}o incorporador{{/fem}} convocará assembleia geral dos adquirentes, no prazo de 30 (trinta) dias, para a eleição dos membros definitivos da Comissão de Representantes, na forma do artigo 50 da Lei nº 4.591/64 e da Convenção de Condomínio. Os adquirentes poderão, a qualquer tempo, substituir os membros ora designados, independentemente de justificativa.\n\n4. DAS ATRIBUIÇÕES\n\nCompete à Comissão de Representantes, entre outras atribuições legais e convencionais, fiscalizar a execução da obra e a aplicação dos recursos{{#tem_patrimonio_afetacao}} afetados nos termos dos artigos 31-A e seguintes da Lei nº 4.591/64{{/tem_patrimonio_afetacao}}, examinar os balancetes e a prestação de contas da construção, que se realiza pelo regime de {{regime_construcao_ata}}, e representar os adquirentes perante {{#fem}}a incorporadora{{/fem}}{{^fem}}o incorporador{{/fem}}, o construtor e terceiros, em tudo quanto disser respeito à incorporação.\n\n5. DO ENCERRAMENTO\n\nNada mais havendo a tratar, foi lavrada a presente ata, que vai assinada {{#fem}}pela incorporadora{{/fem}}{{^fem}}pelo incorporador{{/fem}}, para arquivamento junto ao competente Registro de Imóveis, integrando a documentação do plano de incorporação.\n\n{{cidade_assinatura}}, {{data_assinatura_extenso}}.\n\n{{#proprietarios}}\n\n__________________________________________________\n{{pessoa_nome}}\n{{#pessoa_pj}}CNPJ {{pessoa_cpf_cnpj}}\n{{representante_nome}} — CPF {{representante_cpf}}\n{{representante_cargo_inicial}} — Incorporadora{{/pessoa_pj}}{{#pessoa_pf}}CPF {{pessoa_cpf_cnpj}}\n{{#fem}}Incorporadora{{/fem}}{{^fem}}Incorporador{{/fem}}{{/pessoa_pf}}\n{{/proprietarios}}"
 },
 "convencao_condominio": {
  "nome": "Minuta de convenção de condomínio",
  "tipos": [
   "incorporacao"
  ],
  "assina": "incorporador",
  "texto": "MINUTA DE CONVENÇÃO DO CONDOMÍNIO \"{{nome_maiusculo}}\"\n\nTÍTULO I — DO OBJETO E DA DISCRIMINAÇÃO DAS UNIDADES\n\nCAPÍTULO I — DO OBJETO\n\nArt. 1º. Por meio desta minuta da convenção de condomínio se dará a futura constituição do Condomínio \"{{nome_empreendimento}}\", doravante denominado Condomínio, e se regularão as relações entre os seus condôminos.\n\nArt. 2º. Este Condomínio edilício será regulado pelos dispositivos de Direito brasileiro vigentes em relação a esta matéria, notadamente a Lei Federal nº 4.591, de 16 de dezembro de 1964, e o art. 1.331 e seguintes do Código Civil (Lei Federal nº 10.406, de 10 de janeiro de 2002).\n\nCAPÍTULO II — DAS PROPRIEDADES COMUNS E EXCLUSIVAS\n\nArt. 3º. PARTES COMUNS, que serão, além daquelas definidas no artigo 3º da Lei nº 4.591, de 16 de dezembro de 1964: {{partes_comuns}}\n\n{{#vagas_na_area_comum}}Art. 4º. Constitui propriedade exclusiva do condômino apenas a sua unidade autônoma. As vagas de garagem integram a área de uso comum do condomínio, nela demarcadas, e constituem direito de uso exclusivo e permanente, vinculado e acessório à respectiva unidade autônoma.\n\n§ 1º. O condômino poderá alienar, ceder a qualquer título e gravar livremente a sua unidade autônoma, hipótese em que o direito de uso da vaga de garagem a ela vinculada acompanha obrigatoriamente a unidade.\n\n§ 2º. Por integrar a área de uso comum, a vaga de garagem não pode ser alienada, gravada, cedida ou locada separadamente da unidade autônoma a que está vinculada, nem a pessoa estranha ao condomínio.{{/vagas_na_area_comum}}{{^vagas_na_area_comum}}{{#tem_vagas}}Art. 4º. Constitui propriedade exclusiva do condômino a unidade autônoma e a respectiva vaga de garagem.\n\n§ 1º. O condômino poderá alienar, ceder a qualquer título e gravar livremente todos os bens que estiverem sob a sua propriedade exclusiva, inclusive a vaga de garagem.\n\n§ 2º. Os demais condôminos terão direito de preferência, em condições iguais, para a aquisição e para a locação das vagas de garagem em relação a terceiros estranhos ao Condomínio. Entre os condôminos, terão preferência os possuidores.{{/tem_vagas}}{{^tem_vagas}}Art. 4º. Constitui propriedade exclusiva do condômino a sua unidade autônoma.\n\nParágrafo único. O condômino poderá alienar, ceder a qualquer título e gravar livremente a sua unidade autônoma.{{/tem_vagas}}{{/vagas_na_area_comum}}\n\nCAPÍTULO III — DO EDIFÍCIO E DE SUAS UNIDADES AUTÔNOMAS\n\nArt. 5º. O Condomínio, com finalidade {{#uso_residencial}}exclusivamente residencial{{/uso_residencial}}{{^uso_residencial}}{{destinacao_texto}}{{/uso_residencial}}, está situado no seguinte endereço:\n\n{{local_imovel}}\n\ntendo sido construído no terreno matriculado sob o nº {{matricula_numero}} do Livro {{matricula_livro}}, no seguinte cartório: {{cartorio_ri}}, apresentando as seguintes características, dimensões e confrontações:\n\n\"{{descricao_terreno}}\"\n\nArt. 6º. {{#uso_residencial}}As unidades autônomas poderão ser utilizadas exclusivamente para os fins designados nesta Convenção.{{/uso_residencial}}{{^uso_residencial}}As unidades autônomas destinam-se ao uso {{destinacao_texto}}, podendo nelas ser exercida, pelo proprietário ou por locatário, comodatário ou ocupante a qualquer título, qualquer atividade compatível com essa destinação e permitida pela legislação municipal de uso e ocupação do solo.\n\n§ 1º A atividade exercida em cada unidade deverá estar de acordo com a lei de zoneamento e de uso e ocupação do solo do Município e com a categoria de uso do projeto aprovado, cabendo ao proprietário, adquirente, locatário ou ocupante obter e manter, às suas expensas, o alvará de funcionamento e as demais licenças exigidas para a sua atividade — licença do Corpo de Bombeiros (AVCB ou CLCB), licença sanitária e licença ambiental, quando cabíveis —, respondendo exclusivamente pelas consequências de sua falta, sem qualquer responsabilidade do Condomínio ou dos demais condôminos.\n\n§ 2º Os contratos de venda, locação ou cessão das unidades deverão mencionar as obrigações deste artigo.{{/uso_residencial}}\n\nArt. 7º. O Condomínio é constituído de {{numero_unidades_extenso}} unidades autônomas, cada qual com as características e identificadas no projeto conforme a seguir:\n\n{{> areas_unidades}}\n\nArt. 7º-A. {{#unidades_isoladas}}Cada unidade autônoma confronta-se, por todos os lados — frente, fundos e ambas as laterais —, com a área comum do condomínio. {{/unidades_isoladas}}{{confrontacoes_area_comum}}\n\nTÍTULO II — DAS CONTRIBUIÇÕES PARA DESPESAS E ENCARGOS DO CONDOMÍNIO\n\nCAPÍTULO I — DAS DESPESAS E DOS ENCARGOS\n\nArt. 8º. Entendem-se como despesas e encargos comuns:\n\nI. os gastos com manutenção, conservação, modernização e reparação das instalações e equipamentos hidráulicos, elétricos, mecânicos e de segurança de uso comum, inclusive porteiro eletrônico, antenas coletivas, câmeras e encanamentos;\n\nII. os gastos com limpeza, conservação e pintura das instalações e dependências de uso comum;\n\nIII. os salários, encargos trabalhistas, contribuições previdenciárias e sociais dos empregados do Condomínio, tais como porteiros, faxineiros, jardineiros, técnicos e outros cujos serviços se tornem necessários;\n\nIV. a aquisição de equipamentos, uniformes, máquinas e demais materiais necessários à execução dos serviços mencionados neste artigo;\n\nV. as contas de consumo de água e esgoto, telefonia e telecomunicações, gás, luz e força das áreas de uso comum;\n\nVI. os impostos, taxas e demais tributos que incidam sobre as áreas comuns;\n\nVII. os prêmios de seguro referentes aos empregados do Condomínio e à edificação, contra incêndio e demais sinistros;\n\nVIII. outros gastos, desde que devidamente aprovados pela Assembleia Geral.\n\nCAPÍTULO II — DO PROCEDIMENTO DE RATEIO\n\nArt. 9º. O exercício financeiro coincidirá com o ano civil, iniciando-se em janeiro e terminando em dezembro, com duração de 12 (doze) meses.\n\nArt. 10. Ao final do exercício financeiro, o Síndico deverá preparar o orçamento referente ao próximo ano, fixando as despesas e os encargos previstos.\n\n§ 1º. O orçamento anual será apresentado e aprovado em Assembleia Geral, que deverá ser convocada a se reunir com no mínimo 15 (quinze) e no máximo 30 (trinta) dias de antecedência em relação ao início do próximo exercício financeiro.\n\n§ 2º. Poderão ser posteriormente acrescentadas ao orçamento anual outras despesas, de caráter extraordinário, mediante aprovação da Assembleia Geral, que deverá, igualmente, fixar o prazo e as condições de pagamento destes novos custos pelos condôminos, em caso de não se utilizar o fundo de reserva.\n\nArt. 11. Os condôminos concorrerão para o custeio dos encargos e das despesas, sejam ordinárias ou extraordinárias, com valor rateado proporcionalmente às suas frações ideais de terreno.\n\n§ 1º. A quota-parte devida por cada condômino será parcelada em prestações mensais, com vencimento no dia 10 (dez) de cada mês.\n\n§ 2º. A mora no pagamento da prestação mensal ensejará a cobrança de multa de 2% (dois por cento) e de juros de 1% (um por cento), por mês, calculados sobre o valor devido.\n\nArt. 12. Ficarão a cargo exclusivo do condômino as despesas decorrentes de atos lesivos por ele praticados.\n\n§ 1º. Correrão, igualmente, a cargo exclusivo do condômino os prejuízos por ele ocasionados às partes comuns por omissão ou por retardamento na execução de trabalhos ou de reparações em sua unidade autônoma.\n\n§ 2º. Em caso de aumento de despesas comuns, de qualquer natureza, ocasionado por unidade autônoma, o pagamento do excesso deverá ser suportado pelo condômino titular da respectiva unidade.\n\nArt. 13. O saldo disponível das contas do Condomínio permanecerá em caderneta de poupança ou outra modalidade de conta remunerada, desde que permita o saque para o pagamento das despesas.\n\nArt. 14. O saldo remanescente no orçamento de um exercício financeiro será remanejado para o próximo ano, salvo se outra for a deliberação da Assembleia Geral.\n\nParágrafo único. Em caso de déficit nas contas anuais, o valor será rateado entre os condôminos, segundo as suas frações ideais de terreno, e será arrecadado no prazo definido pela Assembleia Geral.\n\nCAPÍTULO III — DO FUNDO DE RESERVA\n\nArt. 15. A Assembleia Geral poderá deliberar pela constituição de um fundo de reserva, que servirá ao pagamento de eventuais despesas imprevistas e urgentes, para as quais o orçamento anual não seja suficiente.\n\nArt. 16. O fundo de reserva será constituído:\n\nI. pela taxa adicional de 5% (cinco por cento) sobre as parcelas mensais dos condôminos;\n\nII. pelos valores recolhidos a título de sanção pelas infrações a esta Convenção e demais normas internas do Condomínio.\n\nArt. 17. O saldo do fundo de reserva será aplicado em fundo de investimento, caderneta de poupança ou outra conta remunerada.\n\n§ 1º. Os rendimentos destas aplicações serão revertidos em benefício do fundo de reserva.\n\n§ 2º. Mediante aprovação da Assembleia Geral, o saldo do fundo de reserva poderá ser aplicado em outras modalidades de investimento, além daquelas mencionadas neste artigo.\n\nArt. 18. A Assembleia Geral determinará um teto para o fundo de reserva, cujo valor poderá ser atualizado anualmente.\n\nParágrafo único. Uma vez atingido o teto fixado, poderá ser suspensa a cobrança da taxa adicional dos condôminos, devendo, entretanto, ser esta retomada tão logo sofra o fundo de reserva alguma diminuição.\n\nArt. 19. A utilização do fundo de reserva dependerá da aprovação da Assembleia Geral.\n\nCAPÍTULO IV — DO SEGURO E DO RESSARCIMENTO DE DANOS\n\nArt. 20. A edificação poderá ser segurada contra incêndio e outros riscos que a possam afetar ou destruir, no todo ou em parte, em empresa seguradora de reconhecida qualidade e idoneidade, escolhida pelo Síndico, com aprovação do Conselho Consultivo.\n\nParágrafo único. Os condôminos poderão, a seu critério, aumentar os prêmios de seguro referentes às suas unidades autônomas, bem como segurar as benfeitorias e os melhoramentos nelas introduzidos.\n\nArt. 21. Ocorrendo sinistro que ocasione a destruição total ou considerável da edificação ou, ainda, que ameace ruir, a Assembleia Geral se reunirá, no prazo de 15 (quinze) dias, para compor uma comissão formada de 3 (três) condôminos, que terão plenos poderes para:\n\nI. receber a indenização e depositá-la em nome do Condomínio, em estabelecimento bancário designado pela Assembleia Geral;\n\nII. abrir concorrência para a reconstrução da edificação ou das partes destruídas, comunicando o resultado à Assembleia Geral, para a devida deliberação;\n\nIII. acompanhar os trabalhos de reconstrução até o final, representando os condôminos frente aos construtores, engenheiros, fornecedores e repartições públicas.\n\nParágrafo único. Caso a importância paga pela seguradora não seja suficiente para atender às despesas de reconstrução, os condôminos ficarão responsáveis pelo pagamento da reparação na medida de suas frações ideais, salvo a minoria que, recusando-se a fazê-lo, cede à maioria os seus direitos, na forma da Lei.\n\nArt. 22. Mediante voto favorável da maioria das frações ideais, poderá ser deliberada a não reconstrução da edificação, caso em que será autorizada a venda do terreno, com posterior rateio do preço e do valor do seguro entre os condôminos, na proporção das respectivas frações ideais.\n\nArt. 23. Em caso de incêndio ou outros sinistros parciais, será recolhido o seguro e, após, proceder-se-á à reparação ou reconstrução das partes afetadas.\n\nTÍTULO III — DA ASSEMBLEIA GERAL\n\nArt. 24. A Assembleia Geral é o órgão máximo de deliberação do Condomínio e poderão dela participar todos os condôminos, desde que em dia com suas obrigações condominiais.\n\nArt. 25. As Assembleias Gerais serão convocadas pelo Síndico ou pelos condôminos que representem, no mínimo, 1/4 (um quarto) das frações ideais do Condomínio.\n\n§ 1º. Deverá ser afixado edital de convocação em local próprio, de circulação comum, no Condomínio.\n\n§ 2º. As convocações poderão ser igualmente enviadas por mensagem eletrônica, por e-mail ou disponibilizadas em site próprio do Condomínio, caso exista.\n\n§ 3º. A Assembleia Geral não poderá deliberar se todos os condôminos não tiverem sido devidamente convocados.\n\nArt. 26. Ressalvadas as exceções legais ou aquelas contidas nesta Convenção, a Assembleia Geral será instaurada, em primeira chamada, com a presença de pelo menos um condômino que represente uma fração ideal do Condomínio e, em segunda chamada, a ser realizada 30 (trinta) minutos após o horário marcado para o início, com qualquer número.\n\nArt. 27. A Assembleia Geral será presidida por um condômino, especialmente aclamado, o qual designará, entre os presentes, o Secretário que lavrará, em livro próprio, a Ata dos trabalhos.\n\n§ 1º. Será mantido um Livro de Atas, que será aberto, rubricado e encerrado pelo Síndico.\n\n§ 2º. As Atas serão assinadas pelo Presidente, pelo Secretário e por todos os condôminos presentes na Assembleia Geral.\n\nArt. 28. Nas deliberações da Assembleia Geral, os votos serão proporcionais às frações ideais no solo e nas outras partes comuns pertencentes a cada condômino.\n\nParágrafo único. Se uma mesma unidade autônoma for possuída por diversos proprietários, estes deverão eleger o condômino responsável por sua representação, constituindo-o através de procuração, por escrito.\n\nArt. 29. Salvo disposição em contrário, as decisões serão tomadas pela maioria de votos dos condôminos presentes, conforme assinaturas constantes da Lista de Presença.\n\nArt. 29-A. Os quóruns de deliberação observarão os artigos 1.334, III, e 1.351 do Código Civil, da seguinte forma:\n\nI. alterações nesta Convenção dependerão da aprovação de 2/3 (dois terços) dos condôminos;\n\nII. alterações na destinação do condomínio ou das unidades dependerão da aprovação unânime dos condôminos;\n\nIII. obras voluptuárias dependerão da aprovação de 2/3 (dois terços) dos condôminos;\n\nIV. obras úteis dependerão da aprovação da maioria dos condôminos presentes na assembleia regularmente convocada;\n\nV. obras necessárias poderão ser realizadas independentemente de aprovação prévia, cabendo posterior ciência em assembleia.\n\nParágrafo único. Em se tratando de assunto pessoal ou familiar, as votações poderão ser secretas.\n\nArt. 29-B. As sanções a que estão sujeitos os condôminos, conforme art. 1.334, IV, do Código Civil, incluem advertência, multa e, em casos extremos, restrições temporárias ao uso de áreas comuns não essenciais, sempre observados o contraditório e a ampla defesa.\n\nArt. 30. Os condôminos poderão se fazer representar na Assembleia Geral por procurador, condômino ou não, devidamente constituído através de procuração com poderes especiais e com a firma reconhecida em cartório.\n\n§ 1º. Não poderão ser nomeados procuradores de condômino para a Assembleia Geral o Síndico ou quaisquer membros dos órgãos da Administração.\n\n§ 2º. O procurador constituído não poderá representar mais de um condômino ao mesmo tempo.\n\nArt. 31. Em até 8 (oito) dias após a realização da Assembleia Geral, as deliberações por ela tomadas serão comunicadas a todos os condôminos, por meio de carta registrada ou protocolada e de nota afixada em local próprio, de circulação comum, no Condomínio.\n\nArt. 32. A Assembleia Geral Ordinária ocorrerá, no mínimo, uma vez ao ano, em no máximo 4 (quatro) meses após a finalização do exercício fiscal, para:\n\nI. discutir e votar as contas da administração relativas ao ano findo;\n\nII. discutir e votar o orçamento para o ano corrente e instituir o fundo de reserva, se necessário;\n\nIII. quando for o caso, eleger o Síndico e os membros do Conselho Consultivo e do Conselho Fiscal e fixar as respectivas remunerações, se previstas nesta Convenção;\n\nIV. discutir e votar as demais questões contidas na pauta do dia.\n\nArt. 33. A Assembleia Geral Extraordinária será convocada sempre que existirem matérias de interesse geral do Condomínio ou dos condôminos a serem tratadas, inclusive para:\n\nI. examinar as questões que lhe sejam propostas por qualquer dos condôminos;\n\nII. decidir, em grau de recurso, as decisões proferidas pelo Síndico que venham a ser questionadas pelo interessado;\n\nIII. destituir o Síndico, a qualquer tempo e sem indenização, quando este praticar quaisquer irregularidades, não prestar contas ou não administrar convenientemente o Condomínio;\n\nIV. apreciar demais questões contidas na pauta do dia.\n\nArt. 34. As despesas com a Assembleia Geral correrão a cargo do Condomínio, exceto quando o motivo exclusivo de sua convocação for a apreciação de recurso de condômino, ocasião em que, se o recurso restar improvido, este deverá arcar com as despesas realizadas.\n\nTÍTULO IV — DA ADMINISTRAÇÃO\n\nCAPÍTULO I — DO SÍNDICO\n\nArt. 35. A administração do Condomínio caberá a um Síndico, condômino ou não, eleito para um mandato de 1 (um) ano, com possibilidade de reeleição.\n\nParágrafo único. Poderão se candidatar à função de Síndico e aos demais cargos de Administração previstos nesta Convenção todos os condôminos que estejam em dia com suas obrigações condominiais.\n\nArt. 36. Caberá ao Síndico, dentre outras tarefas que lhe forem imputadas pela Assembleia Geral:\n\nI. gerir a administração do Condomínio;\n\nII. diligenciar a conservação e a guarda das partes comuns e zelar pela prestação dos serviços que interessem aos condôminos e aos possuidores;\n\nIII. convocar a Assembleia Geral Ordinária, nas épocas previstas, bem como as Extraordinárias;\n\nIV. representar, ativa e passivamente, o Condomínio, praticando, em juízo ou fora dele, os atos necessários à defesa dos interesses comuns;\n\nV. dar imediato conhecimento à Assembleia Geral da existência de procedimento judicial ou administrativo de interesse do Condomínio e comunicar o recebimento de quaisquer citações, notificações ou intimações;\n\nVI. cumprir e fazer cumprir esta Convenção, o Regimento Interno, as determinações da Assembleia Geral e demais normas internas do Condomínio;\n\nVII. elaborar e apresentar à Assembleia Geral o orçamento da receita e da despesa relativa a cada ano;\n\nVIII. executar fielmente as disposições orçamentárias aprovadas pela Assembleia Geral;\n\nIX. cobrar dos condôminos, inclusive judicialmente, as suas contribuições em relação às despesas ordinárias e extraordinárias, bem como impor e cobrar as multas aplicadas por infrações a esta Convenção, ao Regimento Interno, às determinações da Assembleia Geral e às demais normas internas do Condomínio;\n\nX. encaminhar aos condôminos, juntamente às cobranças, os balancetes mensais, com as respectivas receitas e despesas do condomínio no período anterior ao da cobrança;\n\nXI. prestar contas à Assembleia Geral, anualmente e quando exigidas;\n\nXII. prestar, a qualquer tempo, esclarecimentos sobre os atos da Administração;\n\nXIII. realizar o seguro da edificação;\n\nXIV. admitir e demitir empregados, bem como fixar a respectiva remuneração, dentro das verbas previstas no orçamento;\n\nXV. manter e escriturar o Livro Caixa, devidamente aberto, encerrado e rubricado pelos membros do Conselho Consultivo;\n\nXVI. ordenar reparos urgentes ou adquirir o que seja necessário à segurança e à conservação do Condomínio, desde que não represente gasto significativo, caso em que dependerá da aprovação prévia da Assembleia Geral;\n\nXVII. buscar dirimir, por meios pacíficos e razoáveis, os conflitos existentes entre os condôminos;\n\nXVIII. entregar ao seu sucessor todos os livros, documentos, registros e demais pertences da Administração que estiverem sob seu poder.\n\nArt. 37. Pela execução das tarefas descritas nesta Convenção e das demais que lhe sejam designadas pela Assembleia Geral, o Síndico não perceberá qualquer remuneração.\n\nArt. 38. O Síndico não é pessoalmente responsável pelas obrigações contraídas em nome do Condomínio, desde que tenha agido no exercício regular de suas atribuições.\n\nParágrafo único. O Síndico responderá, entretanto, pelo excesso de representação e pelos prejuízos a que der causa, por dolo ou por culpa.\n\nArt. 39. Sob sua exclusiva responsabilidade, o Síndico poderá delegar suas funções administrativas a terceiros de sua confiança.\n\nArt. 40. A critério da Assembleia Geral, poderá ser contratada, para auxílio à administração do Condomínio, empresa especializada, com qualificação técnico-jurídica para atuar na área.\n\nArt. 41. O Síndico poderá ser destituído se praticar irregularidades, não prestar contas ou não administrar convenientemente o Condomínio.\n\n§ 1º. A destituição dependerá do voto favorável da maioria absoluta dos condôminos.\n\n§ 2º. Na mesma Assembleia Geral que aprovar a destituição, será designada a data para a realização da nova eleição, ficando o Presidente do Conselho Consultivo responsável pela representação e pela administração do Condomínio até que se tenha um novo Síndico.\n\nCAPÍTULO II — DO CONSELHO CONSULTIVO\n\nArt. 42. Juntamente à eleição do Síndico, a Assembleia Geral elegerá um Conselho Consultivo, formado por 3 (três) membros, para um mandato de 1 (um) ano, com possibilidade de reeleição.\n\nParágrafo único. Os membros do Conselho Consultivo não serão remunerados pelo exercício desta função.\n\nArt. 43. Caberá ao Conselho Consultivo:\n\nI. assessorar o Síndico na solução de problemas do Condomínio;\n\nII. fiscalizar as atividades do Síndico e examinar suas contas e registros;\n\nIII. opinar sobre as diretrizes da Administração, inclusive sobre a aquisição de bens, a contratação de serviços e os eventuais trabalhos de conservação, manutenção e modernização do Condomínio;\n\nIV. dar parecer sobre as propostas orçamentárias, bem como sobre eventuais despesas extraordinárias;\n\nV. eleger, dentre os seus membros, o Presidente, que ficará responsável pela substituição do Síndico quando este estiver impedido de exercer sua função;\n\nVI. fiscalizar o cumprimento, pelo Síndico, desta Convenção, do Regimento Interno, das deliberações da Assembleia Geral e demais normas internas do Condomínio;\n\nVII. abrir, rubricar e encerrar o Livro Caixa.\n\nCAPÍTULO III — DO CONSELHO FISCAL\n\nArt. 44. Se a Assembleia Geral julgar conveniente, poderá eleger um Conselho Fiscal, composto por 3 (três) membros, para um mandato de 1 (um) ano, com possibilidade de reeleição.\n\nParágrafo único. Os membros do Conselho Fiscal não serão remunerados pelo exercício desta função.\n\nArt. 45. Caberá ao Conselho Fiscal:\n\nI. fiscalizar as atividades dos órgãos de Administração do Condomínio;\n\nII. examinar regularmente as contas, os relatórios e demais registros financeiros e contábeis do Condomínio;\n\nIII. emitir parecer sobre as contas do Síndico;\n\nIV. comunicar aos condôminos, por carta registrada ou protocolada, as irregularidades percebidas na Administração do Condomínio.\n\nTÍTULO V — DO REGIMENTO INTERNO\n\nArt. 46. Disposições Gerais\n\nI. O presente Regimento Interno tem por objetivo estabelecer regras de convivência, uso das áreas comuns e comportamento dos condôminos, visitantes e prestadores de serviço.\n\nII. Este título é uma complementação aos demais capítulos apresentados nesta Convenção de Condomínio.\n\n{{#uso_residencial}}Art. 47. Uso das Áreas Comuns\n\nI. As áreas comuns destinam-se ao uso coletivo.\n\nII. É proibido danificar instalações.\n\nIII. Crianças menores devem estar acompanhadas.\n\nIV. Agendamento prévio para uso de áreas de convívio, quando houver.\n\nArt. 48. Normas de Convivência\n\nI. Ruídos proibidos entre 22h e 8h.\n\nII. Lixo apenas nos locais apropriados.\n\nIII. Animais permitidos, desde que sob controle de seus responsáveis.\n\nIV. Proibidas atitudes agressivas.\n\nArt. 49. Reformas e Obras\n\nI. Obras devem seguir a NBR 16.280.\n\nII. Permitidas apenas em horário comercial.\n\nIII. Proibida alteração estrutural sem aprovação.\n\nArt. 50. Estacionamento e Garagens\n\n{{#tem_vagas}}I. Uso exclusivo da vaga correspondente à respectiva unidade.{{/tem_vagas}}{{^tem_vagas}}I. Proibido estacionar veículos fora dos locais autorizados.{{/tem_vagas}}\n\nII. Proibido bloquear acessos.\n\nIII. Proibido lavar veículos ou armazenar inflamáveis.\n\nArt. 51. Segurança\n\nI. Manter portões fechados.\n\nII. Visitantes precisam ser autorizados.\n\nIII. Proibido fornecer chaves ou controles de acesso a terceiros.\n\n{{/uso_residencial}}{{^uso_residencial}}Art. 47. Uso das Áreas Comuns\n\nI. As áreas comuns destinam-se ao acesso, à circulação, à manobra e ao estacionamento, conforme o projeto aprovado.\n\nII. É proibido depositar mercadorias, materiais, paletes, embalagens, resíduos ou equipamentos nas áreas comuns, salvo durante as operações de carga e descarga.\n\nIII. É proibido danificar instalações.\n\nArt. 48. Atividades e Convivência\n\nI. As atividades exercidas nas unidades não poderão comprometer a segurança, a salubridade e o sossego das demais, observados os limites legais de ruído, vibração, odores e emissões.\n\nII. Os resíduos serão acondicionados e removidos às expensas de cada unidade, conforme a legislação; os resíduos perigosos, somente por empresa licenciada.\n\nIII. {{#conv_perigosos_proibidos}}É proibido manter nas unidades produtos inflamáveis, explosivos, tóxicos ou corrosivos em quantidade superior à necessária para limpeza e manutenção.{{/conv_perigosos_proibidos}}{{^conv_perigosos_proibidos}}Produtos inflamáveis, explosivos, tóxicos ou corrosivos somente poderão ser mantidos nas unidades com as licenças e o AVCB ou CLCB que os autorizem, nas quantidades e condições neles previstas.{{/conv_perigosos_proibidos}}\n\nIV. O horário de funcionamento das unidades é livre, observada a legislação municipal; a Assembleia Geral poderá regulamentar os horários de carga e descarga e de acesso às áreas comuns.\n\nV. {{#conv_comunicacao_livre}}Placas, letreiros e comunicação visual nas fachadas das unidades são livres, desde que não obstruam acessos e observem a legislação municipal.{{/conv_comunicacao_livre}}{{^conv_comunicacao_livre}}Placas, letreiros e comunicação visual nas fachadas seguirão o padrão aprovado pela Assembleia Geral e a legislação municipal.{{/conv_comunicacao_livre}}{{#uso_misto}}\n\nVI. Nas unidades residenciais, são proibidos ruídos entre 22h e 8h.{{/uso_misto}}\n\nArt. 49. Reformas, Obras e Adequações\n\nI. Obras devem seguir a NBR 16.280.\n\nII. Adequações internas — mezaninos, divisórias, instalações e equipamentos — dependem de projeto e ART ou RRT de profissional habilitado, comunicados previamente ao Síndico.\n\nIII. É proibida, sem aprovação da Assembleia Geral, alteração estrutural ou de fachada, ou que sobrecarregue a estrutura e o piso além da capacidade indicada no projeto.\n\nArt. 50. Estacionamento, Carga e Descarga\n\n{{#tem_vagas}}I. Uso exclusivo da vaga correspondente à respectiva unidade.{{/tem_vagas}}{{^tem_vagas}}I. Proibido estacionar veículos fora dos locais autorizados.{{/tem_vagas}}\n\nII. Proibido bloquear acessos e a circulação.\n\nIII. {{#conv_carga_sim}}A carga e a descarga serão feitas nas áreas indicadas no projeto, sem impedir a circulação; os veículos de carga não poderão permanecer nas áreas comuns além do tempo da operação, e as manobras são de responsabilidade do condutor e da unidade a que se destinam.{{/conv_carga_sim}}{{^conv_carga_sim}}Não é permitida a permanência de veículos de carga nas áreas comuns, salvo para entregas eventuais.{{/conv_carga_sim}}\n\nIV. Cada unidade responde pelos atos de seus empregados, fornecedores e prestadores de serviço{{#conv_publico_sim}}, bem como de seus clientes e visitantes, que deverão utilizar as vagas e os acessos indicados{{/conv_publico_sim}}.\n\nArt. 51. Segurança\n\nI. Manter os portões fechados fora do horário de funcionamento.\n\nII. Cada unidade manterá os equipamentos de prevenção e combate a incêndio exigidos para a sua atividade e o seguro de seu conteúdo e estoque.\n\nIII. Proibido fornecer chaves ou controles de acesso a terceiros não autorizados.\n\n{{/uso_residencial}}Art. 52. Penalidades (art. 1.334, V, do Código Civil)\n\nI. O descumprimento sujeita o infrator a sanções.\n\nII. Penalidades: advertência e multa.\n\nIII. Aplicação pelo Síndico.\n\nIV. Reincidência: multa em dobro.\n\nV. Infrações graves geram penalidade imediata.\n\nArt. 53. Disposições Finais\n\nI. Os casos omissos seguirão esta Convenção e a legislação aplicável.\n\nII. Entra em vigor após aprovação em assembleia e respectivo registro.\n\n{{cidade_assinatura}}, {{data_assinatura}}.\n\n{{> assinatura_incorporadora}}"
 },
 "convencao_instituicao": {
  "nome": "Convenção de condomínio",
  "tipos": [
   "instituicao"
  ],
  "assina": "todos os titulares do domínio, ou titulares de 2/3 das frações ideais",
  "texto": "CONVENÇÃO DE CONDOMÍNIO\nCondomínio \"{{nome_empreendimento}}\"\n\n{{#proprietarios}}\n{{> qualificacao_pessoa}},\n{{/proprietarios}}\n\nrepresentando a totalidade das frações ideais do condomínio adiante descrito, resolve(m) estabelecer a presente CONVENÇÃO DE CONDOMÍNIO, nos termos dos artigos 1.333 e 1.334 do Código Civil e do artigo 9º da Lei nº 4.591/64.\n\nCAPÍTULO I — DA CONSTITUIÇÃO DO CONDOMÍNIO\n\nArt. 1º. O condomínio denominado \"{{nome_empreendimento}}\", instituído sobre o imóvel objeto da matrícula nº {{matricula_numero}} do {{cartorio_ri}}, situado na {{endereco_imovel}}, {{cidade_uf}}, CEP {{cep_imovel}}, rege-se por esta Convenção, pela Lei nº 4.591, de 16 de dezembro de 1964, e pelos artigos 1.331 a 1.358 do Código Civil.\n\nArt. 2º. O condomínio tem destinação {{#uso_residencial}}exclusivamente residencial{{/uso_residencial}}{{^uso_residencial}}{{destinacao_texto}}{{/uso_residencial}} e é composto de {{numero_unidades}} unidades autônomas, cada uma com direito a uma fração ideal sobre o terreno e sobre as partes comuns.{{^uso_residencial}}\n\n§ 1º Nas unidades pode ser exercida, pelo proprietário ou por locatário, comodatário ou ocupante a qualquer título, qualquer atividade compatível com essa destinação, desde que de acordo com a lei de zoneamento e de uso e ocupação do solo do Município e com a categoria de uso do projeto aprovado, cabendo ao proprietário, adquirente, locatário ou ocupante obter e manter, às suas expensas, o alvará de funcionamento e as demais licenças exigidas para a sua atividade — licença do Corpo de Bombeiros (AVCB ou CLCB), licença sanitária e licença ambiental, quando cabíveis —, sem qualquer responsabilidade do condomínio.\n\n§ 2º Os contratos de venda, locação ou cessão das unidades deverão mencionar as obrigações deste artigo.{{/uso_residencial}}\n\nCAPÍTULO II — DAS PARTES COMUNS E DA PROPRIEDADE EXCLUSIVA\n\nArt. 3º. Constituem PARTES COMUNS, além daquelas definidas no artigo 3º da Lei nº 4.591/64 e no artigo 1.331, § 2º, do Código Civil: o terreno, as fundações, a estrutura, as paredes mestras, as partes externas do condomínio, compreendendo todos os acessos às unidades, a área comum de {{area_comum_real}} m²,{{#tem_vagas}} as vagas de estacionamento nela demarcadas — vinculadas e acessórias às respectivas unidades —{{/tem_vagas}} e toda a infraestrutura externa em áreas comuns, como tubulações de esgoto, água e captação de águas pluviais, e ainda tudo o mais que por sua natureza ou destino seja de uso e propriedade comum.\n\nParágrafo único. As partes comuns são insuscetíveis de divisão e de alienação destacada da respectiva unidade autônoma.\n\nArt. 4º. Constitui propriedade exclusiva do condômino apenas a sua unidade autônoma.\n\n{{#tem_vagas}}\n§ 1º. As vagas de garagem integram a área de uso comum do condomínio, nela demarcadas, e constituem direito de uso exclusivo e permanente, vinculado e acessório à respectiva unidade autônoma.\n\n§ 2º. O condômino poderá alienar, ceder a qualquer título e gravar livremente a sua unidade autônoma, hipótese em que o direito de uso da vaga de garagem a ela vinculada acompanha obrigatoriamente a unidade.\n\n§ 3º. Por integrar a área de uso comum, a vaga de garagem não pode ser alienada, gravada, cedida ou locada separadamente da unidade autônoma a que está vinculada, nem a pessoa estranha ao condomínio.\n{{/tem_vagas}}\n\nCAPÍTULO III — DO EDIFÍCIO E DE SUAS UNIDADES AUTÔNOMAS\n\nArt. 5º. O condomínio está situado na {{endereco_imovel}}, {{cidade_uf}}, CEP {{cep_imovel}}, tendo sido construído no terreno matriculado sob o nº {{matricula_numero}} no {{cartorio_ri}}, apresentando as seguintes características, dimensões e confrontações:\n\n\"{{descricao_terreno}}\"\n\nArt. 6º. O terreno tem área de {{area_terreno}} m², sobre o qual {{#eh_instituicao}}foi erguida{{/eh_instituicao}}{{#eh_incorporacao}}será erguida{{/eh_incorporacao}} edificação de {{area_coberta_padrao}} m² em {{numero_pavimentos}} pavimentos, licenciada pelo Alvará nº {{alvara_numero}}, deferido em {{alvara_data}}.\n\nArt. 7º. O condomínio é constituído de {{numero_unidades}} unidades autônomas, cada qual com as características identificadas no projeto conforme a seguir:\n\n{{#unidades}}\n{{unidade_indice}}) {{unidade_designacao}}, contendo as seguintes áreas:\n\n{{unidade_indice}}.1 {{unidade_area_coberta_padrao}} m² de área coberta padrão (conforme coluna 20 do quadro de áreas), assim composta: {{unidade_composicao}};\n\n{{unidade_indice}}.2 {{unidade_area_descoberta}} m² de área coberta de padrão diferente ou descoberta (conforme coluna 21 do quadro de áreas);\n\n{{unidade_indice}}.3 Totalizando {{unidade_area_privativa_total}} m² de área privativa de divisão não proporcional (conforme coluna 23 do quadro de áreas), sendo esta a somatória dos itens {{unidade_indice}}.1 e {{unidade_indice}}.2 especificados acima;\n\n{{unidade_indice}}.4 Um coeficiente de proporcionalidade de {{unidade_coeficiente}} (conforme coluna 31 do quadro de áreas), correspondente a {{unidade_fracao_m2}} m² do terreno, o que pelo rateio sobre essa proporcionalidade cabe a esta unidade:\n\n{{unidade_indice}}.4.1 {{unidade_area_comum_coberta_padrao}} m² de área de divisão proporcional coberta padrão, área de uso comum, conforme coluna 32 do quadro de áreas;\n\n{{unidade_indice}}.4.2 {{unidade_area_comum_rateada}} m² de área de divisão proporcional coberta de padrão diferente ou descoberta, área de uso comum{{#unidade_tem_vaga}}, nela incluída a vaga de garagem de uso desta unidade, identificada no projeto como \"{{unidade_vaga_identificacao}}\", com {{unidade_vaga_largura}} m de largura por {{unidade_vaga_comprimento}} m de comprimento, correspondente a {{unidade_vaga_area}} m²{{/unidade_tem_vaga}}, conforme coluna 33 do quadro de áreas;\n\n{{unidade_indice}}.4.3 Totalizando {{unidade_area_comum_rateada}} m² de área de divisão proporcional de uso comum (conforme coluna 35 do quadro de áreas), sendo esta a somatória dos itens {{unidade_indice}}.4.1 e {{unidade_indice}}.4.2 especificados acima;\n\n{{unidade_indice}}.5 Uma área total de {{unidade_area_total}} m² de área da unidade, conforme coluna 37 da folha do quadro de áreas, sendo essa a somatória dos itens {{unidade_indice}}.4.3 e {{unidade_indice}}.3 apresentados acima;\n\n{{#unidade_tem_vaga}}\n{{unidade_indice}}.6 Vagas de garagem: 1 (uma), de uso exclusivo desta unidade, demarcada na área comum do condomínio, medindo {{unidade_vaga_largura}} m de largura por {{unidade_vaga_comprimento}} m de comprimento.\n{{/unidade_tem_vaga}}\n{{/unidades}}\n\nArt. 7º-A. As confrontações das unidades autônomas e da área comum são as seguintes:\n\n{{#unidades}}\n{{unidade_designacao}}: {{unidade_confrontacoes}}\n{{/unidades}}\n\nÁrea comum do condomínio: {{confrontacoes_area_comum}}\n\nCAPÍTULO IV — DOS DIREITOS E DEVERES DOS CONDÔMINOS\n\nArt. 8º. São direitos do condômino:\nI. Usar, gozar e dispor da sua unidade autônoma, observada a destinação do condomínio.\n{{#tem_vagas}}II. Uso exclusivo da vaga correspondente à respectiva unidade.\n{{/tem_vagas}}III. Usar as partes comuns, desde que não prejudique o uso dos demais.\nIV. Votar e ser votado nas assembleias, estando quite com as despesas condominiais.\nV. Examinar, a qualquer tempo, os livros e documentos da administração.\n\nArt. 9º. São deveres do condômino:\nI. Contribuir para as despesas do condomínio na proporção da sua fração ideal.\nII. Não alterar a forma e a cor da fachada, das partes e esquadrias externas.\nIII. Não destinar a unidade a uso diverso do previsto nesta Convenção.\nIV. Não utilizar a unidade nem as partes comuns de maneira prejudicial ao sossego, à salubridade e à segurança dos demais.\nV. Permitir o ingresso em sua unidade, mediante aviso prévio, para reparos indispensáveis às partes comuns.\nVI. Dar ciência desta Convenção a locatários, comodatários e ocupantes a qualquer título.{{^uso_residencial}}\n\nArt. 9º-A. Do uso das unidades e das áreas comuns:\nI. As áreas comuns destinam-se ao acesso, à circulação, à manobra e ao estacionamento, conforme o projeto aprovado, sendo proibido nelas depositar mercadorias, materiais, paletes, embalagens, resíduos ou equipamentos, salvo durante as operações de carga e descarga.\nII. As atividades exercidas nas unidades não poderão comprometer a segurança, a salubridade e o sossego das demais, observados os limites legais de ruído, vibração, odores e emissões; os resíduos serão removidos às expensas de cada unidade, conforme a legislação, e os perigosos somente por empresa licenciada.\nIII. {{#conv_perigosos_proibidos}}É proibido manter nas unidades produtos inflamáveis, explosivos, tóxicos ou corrosivos em quantidade superior à necessária para limpeza e manutenção.{{/conv_perigosos_proibidos}}{{^conv_perigosos_proibidos}}Produtos inflamáveis, explosivos, tóxicos ou corrosivos somente poderão ser mantidos nas unidades com as licenças e o AVCB ou CLCB que os autorizem, nas quantidades e condições neles previstas.{{/conv_perigosos_proibidos}}\nIV. O horário de funcionamento das unidades é livre, observada a legislação municipal; a assembleia poderá regulamentar os horários de carga e descarga e de acesso às áreas comuns.\nV. {{#conv_carga_sim}}A carga e a descarga serão feitas nas áreas indicadas no projeto, sem impedir a circulação; os veículos de carga não poderão permanecer nas áreas comuns além do tempo da operação, e as manobras são de responsabilidade do condutor e da unidade a que se destinam.{{/conv_carga_sim}}{{^conv_carga_sim}}Não é permitida a permanência de veículos de carga nas áreas comuns, salvo para entregas eventuais.{{/conv_carga_sim}}\nVI. Cada unidade responde pelos atos de seus empregados, fornecedores e prestadores de serviço{{#conv_publico_sim}}, bem como de seus clientes e visitantes, que deverão utilizar as vagas e os acessos indicados{{/conv_publico_sim}}.\nVII. {{#conv_comunicacao_livre}}Placas, letreiros e comunicação visual nas fachadas das unidades são livres, desde que não obstruam acessos e observem a legislação municipal.{{/conv_comunicacao_livre}}{{^conv_comunicacao_livre}}Placas, letreiros e comunicação visual nas fachadas seguirão o padrão aprovado pela assembleia e a legislação municipal.{{/conv_comunicacao_livre}}\nVIII. Adequações internas — mezaninos, divisórias, instalações e equipamentos — dependem de projeto e ART ou RRT de profissional habilitado, comunicados previamente ao síndico, sendo proibido sobrecarregar a estrutura e o piso além da capacidade indicada no projeto.\nIX. Cada unidade manterá os equipamentos de prevenção e combate a incêndio exigidos para a sua atividade e o seguro de seu conteúdo e estoque.{{#uso_misto}}\nX. Nas unidades residenciais, são proibidos ruídos entre 22h e 8h.{{/uso_misto}}{{/uso_residencial}}\n\nCAPÍTULO V — DAS DESPESAS E DA QUOTA DE CONTRIBUIÇÃO\n\nArt. 10. As despesas do condomínio serão rateadas entre os condôminos na proporção das respectivas frações ideais, salvo as despesas de uso exclusivo de uma unidade, que correrão por conta dela.\n\nArt. 11. A contribuição vence no dia fixado pela assembleia e, em atraso, sujeita o condômino a juros de 1% ao mês e multa de 2% sobre o débito, nos termos do artigo 1.336, § 1º, do Código Civil.\n\nArt. 12. A assembleia poderá constituir fundo de reserva, mediante contribuição mensal adicional, destinado a obras e despesas extraordinárias.\n\nCAPÍTULO VI — DA ADMINISTRAÇÃO\n\nArt. 13. O condomínio será administrado por síndico, eleito em assembleia geral para mandato de até 2 (dois) anos, permitida a reeleição.\n\nArt. 14. Compete ao síndico representar o condomínio ativa e passivamente, cumprir e fazer cumprir esta Convenção, cobrar as contribuições, prestar contas e contratar os serviços necessários à conservação das partes comuns.\n\nArt. 15. A assembleia geral ordinária reunir-se-á anualmente para aprovar o orçamento, as contas e a contribuição mensal; a extraordinária, sempre que convocada pelo síndico ou por condôminos que representem ao menos 1/4 das frações ideais.\n\nArt. 16. As deliberações serão tomadas por maioria dos votos dos presentes, observados os quóruns qualificados previstos em lei, computando-se os votos na proporção das frações ideais.\n\nCAPÍTULO VII — DAS SANÇÕES\n\nArt. 17. O condômino que descumprir reiteradamente os deveres desta Convenção ficará sujeito à multa prevista no artigo 1.337 do Código Civil, aplicada pelo síndico e confirmada em assembleia.\n\nCAPÍTULO VIII — DISPOSIÇÕES FINAIS\n\nArt. 18. Esta Convenção obriga os titulares de direito sobre as unidades, seus sucessores e ocupantes a qualquer título, e só poderá ser alterada pelo quórum do artigo 1.351 do Código Civil.\n\nArt. 19. Os casos omissos serão resolvidos de acordo com a Lei nº 4.591/64 e o Código Civil.\n\nArt. 20. Esta Convenção entra em vigor na data do seu registro no {{cartorio_ri}}, nos termos do artigo 1.333, parágrafo único, do Código Civil.\n\n{{cidade_assinatura}}, {{data_assinatura}}.\n\n{{> assinaturas}}"
 },
 "declaracao_carencia": {
  "nome": "Declaração expressa de prazo de carência",
  "tipos": [
   "incorporacao"
  ],
  "assina": "incorporador",
  "texto": "DECLARAÇÃO EXPRESSA DE PRAZO DE CARÊNCIA\n\n1. OBJETO DA INCORPORAÇÃO\n\n{{> objeto_incorporacao}}\n\n2. LOCALIZAÇÃO E DESCRIÇÃO DO TERRENO\n\n\"{{descricao_terreno}}\"\n\n3. DECLARAÇÃO DE PRAZO\n\n{{#prazo_carencia}}{{#fem}}A Incorporadora{{/fem}}{{^fem}}O Incorporador{{/fem}} declara que o empreendimento estará sujeito ao prazo de carência de até {{prazo_carencia}}, nos termos do artigo 34 da Lei nº 4.591/64.{{/prazo_carencia}}{{^prazo_carencia}}{{#fem}}A Incorporadora{{/fem}}{{^fem}}O Incorporador{{/fem}} declara que o empreendimento NÃO estará sujeito ao regime de carência de que trata o artigo 34 da Lei nº 4.591/64.{{/prazo_carencia}}\n\n{{cidade_assinatura}}, {{data_assinatura}}.\n\n{{> assinatura_incorporadora}}"
 },
 "declaracao_parcela_preco_permuta": {
  "nome": "Declaração a respeito da parcela do preço e da permuta do terreno",
  "tipos": [
   "incorporacao"
  ],
  "assina": "incorporador",
  "texto": "DECLARAÇÃO A RESPEITO DA PARCELA DO PREÇO\n(artigos 32, \"l\", e 39, II, da Lei nº 4.591/64)\n\n{{#proprietarios}}\n{{> qualificacao_pessoa}},\n{{/proprietarios}}\n\nna qualidade de incorporadora do condomínio denominado \"{{nome_empreendimento}}\", DECLARA, para os fins dos artigos 32, alínea \"l\", e 39, inciso II, da Lei nº 4.591/64, que:\n\n{{#tem_permuta}}\nParte das unidades autônomas foi dada em pagamento do terreno objeto da matrícula nº {{matricula_numero}}, na forma e nas condições constantes do título aquisitivo, estando o rerrateio do custo entre as unidades que suportam a construção demonstrado nas colunas 43 a 47 do Quadro IV-A da ABNT NBR 12721 que integra o memorial de incorporação.\n\nRelação das unidades dadas em pagamento do terreno:\n{{#unidades}}\n{{#unidade_sub_rogada}}{{unidade_designacao}} — fração ideal de {{unidade_coeficiente}}.\n{{/unidade_sub_rogada}}\n{{/unidades}}\n{{/tem_permuta}}\n{{^tem_permuta}}\nNÃO HÁ PERMUTA na aquisição do terreno objeto da implantação do condomínio \"{{nome_empreendimento}}\", sendo o imóvel de propriedade da própria incorporadora, de modo que nenhuma unidade autônoma foi ou será dada em pagamento do terreno e todas as unidades suportam integralmente o custo da construção. Por essa razão, as colunas 43 a 47 do Quadro IV-A da ABNT NBR 12721 não são preenchidas.\n{{/tem_permuta}}\n\nPor ser expressão da verdade, firma a presente declaração.\n\n{{cidade_assinatura}}, {{data_assinatura}}.\n\n{{> assinaturas}}"
 },
 "declaracao_proprietario_unico": {
  "nome": "Declaração sobre assembleia geral e convenção do condomínio",
  "tipos": [
   "incorporacao"
  ],
  "assina": "incorporador",
  "texto": "DECLARAÇÃO SOBRE ASSEMBLEIA GERAL E CONVENÇÃO DO CONDOMÍNIO \"{{nome_maiusculo}}\"\n\n{{#proprietarios}}{{> qualificacao_pessoa}}{{_sep}}{{/proprietarios}}, na condição de {{#fem}}INCORPORADORA{{/fem}}{{^fem}}INCORPORADOR{{/fem}}, declara ser {{#fem}}a única proprietária legítima{{/fem}}{{^fem}}o único proprietário legítimo{{/fem}} de todas as unidades do Condomínio \"{{nome_empreendimento}}\", sendo, portanto, {{#fem}}a única representante{{/fem}}{{^fem}}o único representante{{/fem}} para aprovar assembleias, regulamentos e a convenção de condomínio até esta data, dispensando a realização de atas e afins.\n\n{{cidade_assinatura}}, {{data_assinatura}}.\n\n{{> assinatura_incorporadora}}"
 },
 "declaracao_vagas_garagem": {
  "nome": "Declaração a respeito das vagas de garagem",
  "tipos": [
   "incorporacao"
  ],
  "assina": "incorporador",
  "texto": "DECLARAÇÃO A RESPEITO DAS VAGAS DE GARAGEM\n(artigo 32, \"k\", da Lei nº 4.591/64)\n\n{{#proprietarios}}\n{{> qualificacao_pessoa}},\n{{/proprietarios}}\n\nna qualidade de incorporadora do condomínio denominado \"{{nome_empreendimento}}\", DECLARA, para os fins do artigo 32, alínea \"k\", da Lei nº 4.591/64:\n\n{{#tem_vagas}}\n1. LOCALIZAÇÃO E IDENTIFICAÇÃO. Conforme a planta de implantação aprovada, cada vaga está demarcada na área comum do condomínio e identificada pelo número da respectiva unidade autônoma.\n\n2. DIMENSÕES DE CADA VAGA:\n{{#unidades}}\n{{#unidade_tem_vaga}}{{unidade_vaga_identificacao}}, vinculada à {{unidade_designacao}} — {{unidade_vaga_largura}} m de largura por {{unidade_vaga_comprimento}} m de comprimento, correspondente a {{unidade_vaga_area}} m².\n{{/unidade_tem_vaga}}\n{{/unidades}}\n\n3. TIPO. As vagas situam-se em área de uso comum, sendo, contudo, vinculadas e acessórias às respectivas unidades autônomas, de uso exclusivo de cada uma delas. Por integrarem a área comum, não podem ser alienadas nem locadas separadamente da unidade a que se vinculam, nem a pessoa estranha ao condomínio.\n\n4. FORMA DE UTILIZAÇÃO. Livres e não rotativas.\n\n5. QUANTIDADE TOTAL. {{vagas_total}} vagas, das quais {{vagas_area_comum}} demarcadas em área de uso comum e {{vagas_acessorias_unidade}} em área privativa.\n{{/tem_vagas}}\n{{^tem_vagas}}\nO empreendimento não prevê vagas de garagem, não havendo, por consequência, área destinada a estacionamento de veículos a ser declarada nos termos do artigo 32, alínea \"k\", da Lei nº 4.591/64.\n{{/tem_vagas}}\n\n{{cidade_assinatura}}, {{data_assinatura}}.\n\n{{> assinaturas}}"
 },
 "historico_vintenario": {
  "nome": "Histórico vintenário dos títulos de domínio",
  "tipos": [
   "incorporacao",
   "instituicao"
  ],
  "assina": "todos os titulares do domínio",
  "texto": "HISTÓRICO VINTENÁRIO DOS TÍTULOS DE DOMÍNIO\nHISTÓRICO DOS TÍTULOS DE PROPRIEDADE\nMatrícula {{matricula_numero}}\n\n{{historico_vintenario_atos}}\n\nVerifica-se, portanto, que o imóvel objeto da matrícula nº {{matricula_numero}}, com área de {{area_terreno}} m², situado {{no_local_imovel}}{{#cadastro_municipal}}, cadastrado na Prefeitura Municipal sob nº {{cadastro_municipal}}{{/cadastro_municipal}}, pertence atualmente a {{#proprietarios}}{{pessoa_nome}}, {{#pessoa_pj}}inscrita no CNPJ{{/pessoa_pj}}{{#pessoa_pf}}{{#pessoa_feminino}}inscrita{{/pessoa_feminino}}{{^pessoa_feminino}}inscrito{{/pessoa_feminino}} no CPF/MF{{/pessoa_pf}} sob nº {{pessoa_cpf_cnpj}}{{#pessoa_fracao_titularidade}}, titular de {{pessoa_fracao_titularidade}} do domínio{{/pessoa_fracao_titularidade}}{{_sep}}{{/proprietarios}}, não constando nenhum ônus real nem alienação parcial ou total em que figurem como devedores ou transmitentes os enumerados na referida matrícula, conforme Certidão de Filiação Vintenária expedida em {{certidao_vintenaria_ref}}.\n\n{{cidade_assinatura}}, {{data_assinatura_extenso}}.\n\n{{> assinatura_incorporadora}}"
 },
 "indice_memorial": {
  "nome": "Índice das peças do memorial",
  "tipos": [
   "incorporacao",
   "instituicao"
  ],
  "assina": "nao assinada",
  "texto": "ÍNDICE DAS PEÇAS\nCondomínio \"{{nome_empreendimento}}\"\nMatrícula nº {{matricula_numero}} — {{cartorio_ri}}\n{{tipo_servico}} — peças firmadas em {{data_assinatura}}\n\n{{#eh_incorporacao}}\n01 Requerimento de registro de incorporação imobiliária\n02 Memorial de incorporação\n03 Minuta de convenção de condomínio\n04 Memorial descritivo das especificações da obra\n05 Memoriais descritivos das unidades autônomas ({{numero_unidades}} peças)\n06 Declaração expressa de prazo de carência\n07 Declaração de proprietário único\n08 Declaração a respeito da parcela do preço e da permuta\n{{#tem_vagas}}09 Declaração a respeito das vagas de garagem\n{{/tem_vagas}}{{#tem_patrimonio_afetacao}}10 Requerimento de averbação do patrimônio de afetação\n{{/tem_patrimonio_afetacao}}11 Histórico vintenário dos títulos de domínio\n12 Ata de constituição da comissão de representantes\n13 Quadros da ABNT NBR 12721 — {{total_folhas_nbr}} folhas\n14 Certidões e documentos do titular, conforme checklist\n{{/eh_incorporacao}}\n{{#eh_instituicao}}\n{{^construcao_averbada}}01 Requerimento de averbação da construção\n{{/construcao_averbada}}02 Requerimento de registro da instituição e especificação de condomínio\n03 Instrumento de instituição e especificação de condomínio\n04 Convenção de condomínio\n05 Memorial descritivo das especificações da obra\n06 Memoriais descritivos das unidades autônomas ({{numero_unidades}} peças)\n07 Histórico vintenário dos títulos de domínio\n08 Quadros da ABNT NBR 12721 — {{total_folhas_nbr}} folhas\n09 Certidões e documentos do titular, conforme checklist\n{{/eh_instituicao}}\n\nObservação: a numeração acima é a que vai no rodapé de cada peça e no nome dos arquivos da pasta ASSINAR. Peças não aplicáveis são suprimidas e a numeração é refeita em sequência, sem lacunas."
 },
 "instrumento_instituicao": {
  "nome": "Instrumento de instituição e especificação de condomínio",
  "tipos": [
   "instituicao",
   "incorporacao"
  ],
  "assina": "todos os titulares do domínio e o responsável técnico",
  "texto": "INSTITUIÇÃO E ESPECIFICAÇÃO DE CONDOMÍNIO\nCondomínio \"{{nome_empreendimento}}\"\n\n{{#proprietarios}}\n{{> qualificacao_pessoa}},\n{{/proprietarios}}\n\ntitular(es) do domínio do imóvel adiante descrito, resolve(m) INSTITUIR E ESPECIFICAR CONDOMÍNIO, nos termos do artigo 1.332 do Código Civil e do artigo 7º da Lei nº 4.591, de 16 de dezembro de 1964, mediante as cláusulas e condições seguintes.\n\nCLÁUSULA PRIMEIRA — DO IMÓVEL\n\nO condomínio é instituído sobre o imóvel objeto da matrícula nº {{matricula_numero}} do {{cartorio_ri}}, situado na {{endereco_imovel}}, {{cidade_uf}}, CEP {{cep_imovel}}, cadastrado na Prefeitura Municipal sob o nº {{cadastro_municipal}}, com área de {{area_terreno}} m², assim descrito:\n\n\"{{descricao_terreno}}\"\n\nCLÁUSULA SEGUNDA — DA EDIFICAÇÃO\n\nSobre o terreno foi erguida edificação com {{area_coberta_padrao}} m² de área construída, em {{numero_pavimentos}} pavimentos, licenciada pelo Alvará nº {{alvara_numero}}, deferido em {{alvara_data}}, cuja área aprovada é de {{area_aprovada}} m², concluída conforme {{doc_conclusao}} {{habite_se_numero}}, encontrando-se a construção averbada na matrícula do imóvel.\n\nCLÁUSULA TERCEIRA — DA DESTINAÇÃO\n\n{{#uso_residencial}}As unidades autônomas destinam-se exclusivamente a uso residencial{{/uso_residencial}}{{^uso_residencial}}As unidades autônomas destinam-se a uso {{destinacao_texto}}, nelas podendo ser exercida, pelo proprietário ou por locatário, comodatário ou ocupante a qualquer título, qualquer atividade compatível com essa destinação, desde que de acordo com a lei de zoneamento e de uso e ocupação do solo do Município e com a categoria de uso do projeto aprovado, cabendo a cada unidade obter o seu alvará de funcionamento e as demais licenças exigidas para a sua atividade{{/uso_residencial}}, vedada destinação diversa sem a prévia alteração desta instituição e da convenção de condomínio, observado o artigo 1.332, III, do Código Civil.\n\nCLÁUSULA QUARTA — DAS PARTES COMUNS\n\nSão partes comuns, de propriedade e uso comum de todos os condôminos, insuscetíveis de divisão ou de alienação destacada da respectiva unidade: o terreno, as fundações, a estrutura, as paredes mestras, os acessos de pedestres e de veículos, a área comum de {{area_comum_real}} m²,{{#tem_vagas}} as vagas de estacionamento nela demarcadas,{{/tem_vagas}} a infraestrutura externa de água, esgoto e captação de águas pluviais, e tudo o mais que por sua natureza ou destino seja de uso comum, além do que definem o artigo 1.331, § 2º, do Código Civil e o artigo 3º da Lei nº 4.591/64.\n\nCLÁUSULA QUINTA — DAS UNIDADES AUTÔNOMAS\n\nO condomínio é composto de {{numero_unidades}} unidades autônomas, de propriedade exclusiva, estremadas umas das outras e das partes comuns, assim individualizadas:\n\n{{#unidades}}\n{{unidade_indice}}) {{unidade_designacao}}, de destinação {{unidade_destinacao}}, com:\n\n{{unidade_indice}}.1 {{unidade_area_coberta_padrao}} m² de área privativa coberta, assim composta: {{unidade_composicao}};\n\n{{unidade_indice}}.2 {{unidade_area_descoberta}} m² de área privativa descoberta;\n\n{{unidade_indice}}.3 {{unidade_area_privativa_total}} m² de área privativa total;\n\n{{unidade_indice}}.4 {{unidade_area_comum_coberta_padrao}} m² de área de uso comum coberta padrão a ela rateada;\n\n{{unidade_indice}}.5 {{unidade_area_comum_rateada}} m² de área de uso comum total a ela rateada{{#unidade_tem_vaga}}, nela incluída a vaga de garagem de uso desta unidade, identificada no projeto como \"{{unidade_vaga_identificacao}}\", com {{unidade_vaga_largura}} m de largura por {{unidade_vaga_comprimento}} m de comprimento, correspondente a {{unidade_vaga_area}} m²{{/unidade_tem_vaga}};\n\n{{unidade_indice}}.6 {{unidade_area_total}} m² de área total;\n\n{{unidade_indice}}.7 fração ideal de {{unidade_coeficiente}} ({{unidade_fracao_percentual}}%) sobre o terreno e sobre as partes comuns, correspondente a {{unidade_fracao_m2}} m² do terreno;\n\n{{unidade_indice}}.8 confrontações: {{unidade_confrontacoes}}\n{{/unidades}}\n\nÁrea comum do condomínio: {{confrontacoes_area_comum}}\n\nCLÁUSULA SEXTA — DAS FRAÇÕES IDEAIS\n\nAs frações ideais atribuídas às unidades autônomas, relativamente ao terreno e às partes comuns, são as constantes da cláusula anterior, somam a unidade (1,00000) e correspondem, somadas, à integralidade dos {{area_terreno}} m² do terreno, conforme a coluna 31 do quadro de áreas da ABNT NBR 12721 que integra este instrumento, com {{total_folhas_nbr}} folhas.\n\n{{#tem_vagas}}\nCLÁUSULA SÉTIMA — DAS VAGAS DE GARAGEM\n\nAs {{vagas_total}} vagas de garagem integram a área de uso comum do condomínio, nela demarcadas, e constituem direito de uso exclusivo e permanente, vinculado e acessório à respectiva unidade autônoma. Por integrarem a área comum, não podem ser alienadas, gravadas, cedidas ou locadas separadamente da unidade a que estão vinculadas, nem a pessoa estranha ao condomínio.\n{{/tem_vagas}}\n\nCLÁUSULA OITAVA — DA CONVENÇÃO\n\nO condomínio reger-se-á pela convenção que acompanha este instrumento, levada a registro em conjunto, nos termos do artigo 1.333, parágrafo único, do Código Civil.\n\nCLÁUSULA NONA — DO REGISTRO\n\nRequer-se o registro desta instituição e especificação na matrícula nº {{matricula_numero}}, nos termos do artigo 167, I, nº 17, da Lei nº 6.015/73{{#abrir_matriculas}}, com a abertura de matrícula para cada uma das {{numero_unidades}} unidades autônomas{{/abrir_matriculas}}, e o registro da convenção de condomínio no Livro nº 3 — Registro Auxiliar.\n\n{{cidade_assinatura}}, {{data_assinatura}}.\n\n{{> assinaturas}}\n\n{{> assinatura_rt}}"
 },
 "memorial_descritivo_geral": {
  "nome": "Memorial descritivo geral",
  "tipos": [
   "incorporacao"
  ],
  "assina": "incorporador",
  "texto": "MEMORIAL DESCRITIVO\n\n{{#proprietarios}}{{#fem}}Proprietária{{/fem}}{{^fem}}Proprietário{{/fem}}: {{pessoa_nome}} — {{#pessoa_pj}}CNPJ{{/pessoa_pj}}{{#pessoa_pf}}CPF{{/pessoa_pf}} {{pessoa_cpf_cnpj}}\n{{/proprietarios}}Local: {{local_imovel}}\nÁrea total do terreno: {{area_terreno}} m²\nÁrea total a construir: {{area_aprovada}} m²\nNúmero de unidades: {{numero_unidades}}\n\nESPECIFICAÇÕES DA OBRA\n\n{{> itens_construtivos}}\n\n{{cidade_assinatura}}, {{data_assinatura}}.\n\n{{> assinatura_incorporadora}}"
 },
 "memorial_descritivo_geral_instituicao": {
  "nome": "Memorial descritivo das especificações da obra",
  "tipos": [
   "instituicao"
  ],
  "assina": "todos os titulares do domínio e o responsável técnico",
  "texto": "MEMORIAL DESCRITIVO DAS ESPECIFICAÇÕES DA OBRA\nCondomínio \"{{nome_empreendimento}}\"\n\nLocal: {{endereco_imovel}}, {{cidade_uf}}, CEP {{cep_imovel}}\nMatrícula: nº {{matricula_numero}} do {{cartorio_ri}}\nCadastro municipal: {{cadastro_municipal}}\nAlvará de construção: nº {{alvara_numero}}, deferido em {{alvara_data}}\nÁrea construída: {{area_coberta_padrao}} m² em {{numero_pavimentos}} pavimentos\nUnidades autônomas: {{numero_unidades}}, de destinação {{destinacao_empreendimento}}\nResponsável técnico: {{rt_nome}} — {{rt_registro}} — RRT/ART {{rt_rrt_art}}\n\nO presente memorial descreve as especificações da obra conforme o projeto aprovado pela Prefeitura Municipal, que deu origem ao alvará acima, observadas as normas técnicas brasileiras aplicáveis.\n\n1. FUNDAÇÕES\n\nFundações dimensionadas conforme projeto estrutural e sondagem do terreno: {{md_fundacoes}}.\n\n2. IMPERMEABILIZAÇÃO\n\n{{md_impermeabilizacao}}. As vigas baldrame recebem impermeabilização em toda a face de apoio da alvenaria, impedindo a ascensão de umidade por capilaridade, e as áreas molhadas são impermeabilizadas antes do revestimento.\n\n3. ESTRUTURA\n\n{{md_estrutura}}{{#vao_livre_estrutura}}, com vão livre entre pilares de {{vao_livre_estrutura}} m{{/vao_livre_estrutura}}{{#pe_direito_livre}} e pé-direito livre de {{pe_direito_livre}} m{{/pe_direito_livre}}. Todas as peças estruturais obedecem ao projeto estrutural específico e às normas técnicas aplicáveis ao material empregado.\n\n4. FECHAMENTO E PAREDES\n\n{{md_fechamento}}. As paredes divisórias entre unidades autônomas vão da fundação até a cobertura, sem interrupção, garantindo a separação física e a independência de cada unidade.\n\n5. PISO\n\n{{md_piso}}{{#piso_capacidade_carga}}, dimensionado para sobrecarga de {{piso_capacidade_carga}} t/m²{{/piso_capacidade_carga}}.\n\n6. COBERTURA\n\n{{md_cobertura}}. O sistema de captação e condução de águas pluviais é executado com calhas, condutores e rufos dimensionados conforme projeto, com descarga na rede de drenagem do condomínio.\n\n7. ESQUADRIAS E PORTÕES\n\n{{md_esquadrias}}. As esquadrias atendem às dimensões e aos tipos indicados na tabela do projeto aprovado, e os vãos de iluminação e ventilação observam os mínimos exigidos pelo Código de Obras do Município.\n\n8. REVESTIMENTOS E ACABAMENTOS INTERNOS\n\n{{md_acabamentos_internos}}. Os sanitários e demais áreas molhadas recebem revestimento cerâmico até a altura indicada em projeto, sobre base regularizada e impermeabilizada.\n\n{{#tem_forro}}\n9. FORRO\n\n{{md_forro}}.\n{{/tem_forro}}\n{{^tem_forro}}\n9. FORRO\n\nA edificação não possui forro, ficando aparente a estrutura da cobertura.\n{{/tem_forro}}\n\n10. INSTALAÇÕES ELÉTRICAS\n\n{{md_eletrica}}. Cada unidade autônoma dispõe de alimentação e de medição independentes, e as áreas de uso comum têm medição própria, em atendimento às exigências da concessionária local e às normas técnicas vigentes.\n\n11. INSTALAÇÕES HIDRÁULICAS E SANITÁRIAS\n\n{{md_hidraulica}}. Cada unidade autônoma dispõe de ramal e de medição independentes de água, e o esgoto sanitário é conduzido à rede pública ou ao sistema de tratamento indicado em projeto.\n\n12. PREVENÇÃO E COMBATE A INCÊNDIO\n\n{{md_incendio_completo}}.\n\n13. PINTURA\n\n{{md_pintura}}. As superfícies recebem preparo e fundo adequados a cada substrato antes da aplicação do acabamento.\n\n14. ÁREAS DE USO COMUM EXTERNAS\n\n{{md_areas_externas}}, compreendendo a área comum de {{area_comum_real}} m²{{#tem_vagas}}, na qual estão demarcadas as {{vagas_total}} vagas de estacionamento vinculadas às unidades autônomas{{/tem_vagas}}. A drenagem superficial e a rede de águas pluviais das áreas comuns são executadas conforme projeto.\n\n{{#tem_escada}}\n15. ESCADA\n\nEscada executada conforme projeto arquitetônico e estrutural, com guarda-corpo e corrimão atendendo às normas técnicas de acessibilidade e de segurança.\n{{/tem_escada}}\n\nAs especificações acima correspondem, item a item, ao Quadro VII (dependências de uso privativo) e ao Quadro VIII (dependências de uso comum) da ABNT NBR 12721 que integram este processo.\n\n{{cidade_assinatura}}, {{data_assinatura}}.\n\n{{> assinaturas}}\n\n{{> assinatura_rt}}"
 },
 "memorial_descritivo_unidade": {
  "nome": "Memorial descritivo",
  "tipos": [
   "incorporacao"
  ],
  "assina": "incorporador",
  "texto": "MEMORIAL DESCRITIVO — {{unidade_designacao_maiuscula}}\n\n{{#proprietarios}}{{#fem}}Proprietária{{/fem}}{{^fem}}Proprietário{{/fem}}: {{pessoa_nome}} — {{#pessoa_pj}}CNPJ{{/pessoa_pj}}{{#pessoa_pf}}CPF{{/pessoa_pf}} {{pessoa_cpf_cnpj}}\n{{/proprietarios}}Local: {{local_imovel}}\n\n1. DADOS DE ÁREA\n\nÁrea edificada privativa (coluna 20): {{unidade_area_coberta_padrao}} m²\nÁrea descoberta privativa (coluna 21): {{unidade_area_descoberta}} m²\nÁrea privativa total (coluna 23): {{unidade_area_privativa_total}} m²\nÁrea de uso comum rateada (coluna 35): {{unidade_area_comum_rateada}} m²\nÁrea total da unidade (coluna 37): {{unidade_area_total}} m²\nFração ideal: {{unidade_coeficiente}} ({{unidade_fracao_pct}}%)\nVagas de garagem: {{#unidade_tem_vaga}}1{{/unidade_tem_vaga}}{{^unidade_tem_vaga}}0{{/unidade_tem_vaga}}{{#unidade_tem_vaga}}\nDimensões da vaga: {{unidade_vaga_largura}} m de largura por {{unidade_vaga_comprimento}} m de comprimento{{/unidade_tem_vaga}}\n\n2. COMPOSIÇÃO\n\n{{unidade_composicao}}\n\n3. CONFRONTAÇÕES\n\n{{unidade_confrontacoes}}\n\n4. DESCRIÇÃO DOS ITENS CONSTRUTIVOS\n\n{{> itens_construtivos}}\n\n{{cidade_assinatura}}, {{data_assinatura}}.\n\n{{> assinatura_incorporadora}}"
 },
 "memorial_descritivo_unidade_instituicao": {
  "nome": "Memorial descritivo da unidade autônoma",
  "tipos": [
   "instituicao"
  ],
  "assina": "todos os titulares do domínio e o responsável técnico",
  "texto": "MEMORIAL DESCRITIVO — {{unidade_designacao}}\nCondomínio \"{{nome_empreendimento}}\"\n\n{{#proprietarios}}\nProprietário: {{pessoa_nome}} — {{#pessoa_pj}}CNPJ {{pessoa_cpf_cnpj}}{{/pessoa_pj}}{{#pessoa_pf}}CPF {{pessoa_cpf_cnpj}}{{/pessoa_pf}}\n{{/proprietarios}}\nLocal: {{endereco_imovel}}, {{cidade_uf}}, CEP {{cep_imovel}}\nMatrícula: nº {{matricula_numero}} do {{cartorio_ri}}\nAlvará de construção: nº {{alvara_numero}}, deferido em {{alvara_data}}\n\n1. DADOS DE ÁREA\n\nÁrea edificada privativa (coluna 20): {{unidade_area_coberta_padrao}} m²\nÁrea descoberta privativa (coluna 21): {{unidade_area_descoberta}} m²\nÁrea privativa total (coluna 23): {{unidade_area_privativa_total}} m²\nÁrea de uso comum coberta padrão (coluna 32): {{unidade_area_comum_coberta_padrao}} m²\nÁrea de uso comum rateada (coluna 35): {{unidade_area_comum_rateada}} m²\nÁrea total da unidade (coluna 37): {{unidade_area_total}} m²\nFração ideal: {{unidade_coeficiente}} ({{unidade_fracao_percentual}}%), correspondente a {{unidade_fracao_m2}} m² do terreno\nDestinação: {{unidade_destinacao}}\n{{#unidade_tem_vaga}}\nVaga de garagem: 1 (uma), identificada no projeto como \"{{unidade_vaga_identificacao}}\", de uso exclusivo desta unidade, demarcada na área comum do condomínio\nDimensões da vaga: {{unidade_vaga_largura}} m de largura por {{unidade_vaga_comprimento}} m de comprimento, correspondente a {{unidade_vaga_area}} m²\n{{/unidade_tem_vaga}}\n\n2. COMPOSIÇÃO\n\n{{unidade_composicao}}\n\n3. CONFRONTAÇÕES\n\n{{unidade_confrontacoes}}\n\nÁrea comum do condomínio: {{confrontacoes_area_comum}}\n\n4. DESCRIÇÃO DOS ITENS CONSTRUTIVOS\n\nConforme o memorial descritivo das especificações da obra que integra este empreendimento, elaborado de acordo com o projeto aprovado pelo Alvará nº {{alvara_numero}}.\n\n{{cidade_assinatura}}, {{data_assinatura}}.\n\n{{> assinaturas}}\n\n{{> assinatura_rt}}"
 },
 "memorial_incorporacao": {
  "nome": "Memorial da incorporação",
  "tipos": [
   "incorporacao"
  ],
  "assina": "incorporador",
  "texto": "MEMORIAL DA INCORPORAÇÃO IMOBILIÁRIA DO CONDOMÍNIO DENOMINADO \"{{nome_maiusculo}}\"\n\n1. OBJETO DA INCORPORAÇÃO\n\n{{> objeto_incorporacao}}\n\n2. LOCALIZAÇÃO E DESCRIÇÃO DO TERRENO\n\nO empreendimento será erguido {{no_local_imovel}}, objeto da matrícula nº {{matricula_numero}} do {{cartorio_ri}}:\n\n\"{{descricao_terreno}}\"\n\n3. TITULAR DE DOMÍNIO SOBRE O IMÓVEL\n\nÉ titular de domínio sobre o imóvel onde será erguido o empreendimento {{#proprietarios}}{{pessoa_nome}}, {{#pessoa_pj}}inscrita no CNPJ{{/pessoa_pj}}{{#pessoa_pf}}{{#pessoa_feminino}}inscrita{{/pessoa_feminino}}{{^pessoa_feminino}}inscrito{{/pessoa_feminino}} no CPF/MF{{/pessoa_pf}} sob o nº {{pessoa_cpf_cnpj}}{{#pessoa_fracao_titularidade}}, titular de {{pessoa_fracao_titularidade}} do domínio{{/pessoa_fracao_titularidade}}{{_sep}}{{/proprietarios}}, conforme {{registro_aquisicao}}.\n\n4. INCORPORADORA DO EMPREENDIMENTO\n\nÉ {{#fem}}incorporadora{{/fem}}{{^fem}}incorporador{{/fem}} do empreendimento {{#proprietarios}}{{> qualificacao_pessoa}}{{_sep}}{{/proprietarios}}. O regime de construção será o de {{regime_construcao_texto}}.\n\n5. DESCRIÇÃO DO CONDOMÍNIO \"{{nome_empreendimento}}\"\n\n{{descricao_condominio}}\n\n6. DISCRIMINAÇÃO DAS DIVERSAS PARTES DO CONDOMÍNIO\n\nO CONDOMÍNIO \"{{nome_empreendimento}}\" será composto de partes comuns e de partes de propriedade exclusiva, a saber:\n\na) PARTES COMUNS, que serão, além daquelas definidas no artigo 3º da Lei nº 4.591, de 16 de dezembro de 1964: {{partes_comuns}}\n\nb) PARTES EXCLUSIVAS, que serão as unidades autônomas, constituídas das {{numero_unidades_extenso}} unidades {{destinacao_plural}}.\n\nÁREAS E FRAÇÕES IDEAIS\n\n{{> areas_unidades}}\n\n7. CONFRONTAÇÕES DAS UNIDADES AUTÔNOMAS\n\n{{#unidades}}\n7.{{unidade_indice}} {{unidade_designacao}}\n\n{{unidade_confrontacoes}}\n\n{{/unidades}}\n7.{{indice_area_comum}} Área comum do condomínio\n\n{{confrontacoes_area_comum}}\n\n8. VALOR ATRIBUÍDO AO CONDOMÍNIO\n\nPara fins de registro fica atribuído ao empreendimento o valor total de {{custo_global_extenso}}.\n\n9. PRAZO DE CARÊNCIA\n\n{{#prazo_carencia}}O prazo de carência é de até {{prazo_carencia}}, nos termos do artigo 34 da Lei nº 4.591/64.{{/prazo_carencia}}{{^prazo_carencia}}Não há prazo de carência.{{/prazo_carencia}}\n\n10. DECLARAÇÃO A RESPEITO DA PARCELA DO PREÇO (art. 32, \"l\", e art. 39, II)\n\n{{#tem_permuta}}Parte das unidades autônomas foi dada em pagamento do terreno, na forma e nas condições constantes do título aquisitivo, a saber: {{unidades_sub_rogadas}}, estando o rerrateio do custo entre as unidades que suportam a construção demonstrado nas colunas 43 a 47 do Quadro IV-A da ABNT NBR 12721.{{/tem_permuta}}{{^tem_permuta}}Não há permuta na aquisição do terreno objeto da implantação do Condomínio, sendo o mesmo de propriedade da {{#fem}}incorporadora{{/fem}}{{^fem}}incorporador{{/fem}}.{{/tem_permuta}}\n\n11. DECLARAÇÃO A RESPEITO DAS VAGAS DE GARAGEM\n\n{{#tem_vagas}}{{#vagas_na_area_comum}}11.1 Localização e identificação: conforme a planta de implantação aprovada, cada vaga está demarcada na área comum do condomínio e identificada pelo número da respectiva unidade. 11.2 Dimensões de cada vaga: {{vagas_dimensoes}}. 11.3 Tipo: as vagas situam-se em área de uso comum, sendo, contudo, vinculadas e acessórias às respectivas unidades autônomas, de uso exclusivo de cada uma delas.{{/vagas_na_area_comum}}{{^vagas_na_area_comum}}11.1 Localização e identificação: conforme a planta de implantação aprovada, cada vaga está situada na área privativa da respectiva unidade e identificada pelo número dela. 11.2 Dimensões de cada vaga: {{vagas_dimensoes}}. 11.3 Tipo: as vagas são privativas, integrantes da área de cada unidade autônoma.{{/vagas_na_area_comum}} 11.4 Forma de utilização: livres e não rotativas. 11.5 Quantidade total: {{vagas_quantidade_texto}}.{{/tem_vagas}}{{^tem_vagas}}O empreendimento não prevê vagas de garagem.{{/tem_vagas}}\n\n12. DOCUMENTAÇÃO JUNTADA\n\nEm atendimento ao disposto no art. 32 da Lei nº 4.591/64, no art. 1º do Decreto nº 55.815/66 e no parágrafo único do art. 10 da Lei nº 4.864/65, foram apresentados o memorial descritivo de incorporação e os demais documentos exigidos por lei e aplicáveis ao plano de incorporação, que ficarão arquivados em Cartório.\n\n13. DISPOSIÇÕES FINAIS\n\nFica o Ilmo. Sr. Oficial de Registro de Imóveis autorizado a proceder a todos os atos de registro e averbação pertinentes e necessários à perfeita regularidade da presente incorporação.\n\n{{cidade_assinatura}}, {{data_assinatura}}.\n\n{{> assinatura_incorporadora}}"
 },
 "parcial_areas_unidades": {
  "nome": "Parcial — áreas e frações de cada unidade",
  "tipos": [
   "incorporacao"
  ],
  "assina": "nao assinada",
  "texto": "{{#unidades}}\n{{unidade_indice}}) {{unidade_designacao}}, contendo as seguintes áreas:\n\n{{unidade_indice}}.1 {{unidade_area_coberta_padrao}} m² de área coberta padrão (conforme coluna 20 do quadro de áreas){{#unidade_composicao}}, assim composta: {{unidade_composicao}}{{/unidade_composicao}};\n\n{{unidade_indice}}.2 {{unidade_area_descoberta}} m² de área coberta de padrão diferente ou descoberta (conforme coluna 21 do quadro de áreas){{#tem_descoberta}}, tal área é composta pela área privativa descoberta{{/tem_descoberta}};\n\n{{unidade_indice}}.3 Totalizando {{unidade_area_privativa_total}} m² de área privativa de divisão não proporcional (conforme coluna 23 do quadro de áreas), sendo esta a somatória dos itens {{unidade_indice}}.1 e {{unidade_indice}}.2 especificados acima;\n\n{{unidade_indice}}.4 Um coeficiente de proporcionalidade de {{unidade_coeficiente}} (conforme coluna 31 do quadro de áreas), o que pelo rateio sobre essa proporcionalidade cabe a esta unidade:\n\n{{unidade_indice}}.4.1 {{unidade_area_comum_coberta_padrao}} m² de área de divisão proporcional coberta padrão, área de uso comum, conforme coluna 32 do quadro de áreas;\n\n{{unidade_indice}}.4.2 {{unidade_area_comum_descoberta}} m² de área de divisão proporcional coberta de padrão diferente ou descoberta, área de uso comum{{#vaga_na_comum}}, nela incluída a vaga de garagem de uso desta unidade, identificada no projeto como “{{unidade_vaga_identificacao}}”, com {{unidade_vaga_largura}} m de largura por {{unidade_vaga_comprimento}} m de comprimento, correspondente a {{unidade_vaga_area}} m²{{/vaga_na_comum}}, conforme coluna 33 do quadro de áreas;\n\n{{unidade_indice}}.4.3 Totalizando {{unidade_area_comum_rateada}} m² de área de divisão proporcional de uso comum (conforme coluna 35 do quadro de áreas), sendo esta a somatória dos itens {{unidade_indice}}.4.1 e {{unidade_indice}}.4.2 especificados acima;\n\n{{unidade_indice}}.5 Uma área total de {{unidade_area_total}} m² de área da unidade, conforme coluna 37 do quadro de áreas, sendo essa a somatória dos itens {{unidade_indice}}.4.3 e {{unidade_indice}}.3 apresentados acima;\n\n{{unidade_indice}}.6 Vagas de garagem: {{#unidade_tem_vaga}}1 (uma), de uso exclusivo desta unidade, {{#vaga_na_comum}}demarcada na área comum do condomínio{{/vaga_na_comum}}{{^vaga_na_comum}}situada na área privativa da unidade{{/vaga_na_comum}}, medindo {{unidade_vaga_largura}} m de largura por {{unidade_vaga_comprimento}} m de comprimento.{{/unidade_tem_vaga}}{{^unidade_tem_vaga}}não possui.{{/unidade_tem_vaga}}\n\n{{/unidades}}"
 },
 "parcial_assinatura_incorporadora": {
  "nome": "Parcial — assinatura da incorporadora",
  "tipos": [
   "incorporacao"
  ],
  "assina": "nao assinada",
  "texto": "{{#proprietarios}}\n\n____________________________________________________\n{{pessoa_nome}}\n{{#pessoa_pj}}CNPJ {{pessoa_cpf_cnpj}}\npor {{representante_nome}} — {{representante_qualificacao}}{{/pessoa_pj}}{{#pessoa_pf}}CPF {{pessoa_cpf_cnpj}}{{/pessoa_pf}}\n{{#pessoa_pf}}{{#conjuge_nome}}\n\n____________________________________________________\n{{conjuge_nome}}\nCPF {{conjuge_cpf}}{{/conjuge_nome}}{{/pessoa_pf}}\n{{/proprietarios}}"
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
 "parcial_itens_construtivos": {
  "nome": "Parcial — itens construtivos do memorial descritivo",
  "tipos": [
   "incorporacao",
   "instituicao"
  ],
  "assina": "nao assinada",
  "texto": "FUNDAÇÕES: {{md_fundacoes}};\n\nIMPERMEABILIZAÇÃO: {{md_impermeabilizacao}};\n\n{{#md_fechamento}}ESTRUTURA: {{md_estrutura}};\n\nFECHAMENTO E PAREDES: {{md_fechamento}};{{/md_fechamento}}{{^md_fechamento}}ESTRUTURA E PAREDES: {{md_estrutura}};{{/md_fechamento}}\n\n{{#md_laje_piso}}LAJE DE PISO: {{md_laje_piso}};{{/md_laje_piso}}\n\n{{#tem_escada}}{{#md_escada}}ESCADA: {{md_escada}};{{/md_escada}}{{/tem_escada}}\n\nREVESTIMENTO: {{md_acabamentos_internos}};\n\nPISOS: {{md_piso}};\n\n{{#tem_forro}}FORRO: {{md_forro}};{{/tem_forro}}\n\nCOBERTURA: {{md_cobertura}};\n\nINSTALAÇÕES ELÉTRICAS: {{md_eletrica}};\n\nINSTALAÇÕES HIDRÁULICAS: {{md_hidraulica}};\n\n{{#md_incendio}}PREVENÇÃO E COMBATE A INCÊNDIO: {{md_incendio}};{{/md_incendio}}\n\nESQUADRIAS: {{md_esquadrias}};\n\nPINTURA: {{md_pintura}};\n\n{{#md_areas_externas}}ÁREAS DE USO COMUM EXTERNAS DESCOBERTAS: {{md_areas_externas}};{{/md_areas_externas}}"
 },
 "parcial_objeto_incorporacao": {
  "nome": "Parcial — objeto da incorporação",
  "tipos": [
   "incorporacao"
  ],
  "assina": "nao assinada",
  "texto": "O objeto da incorporação, a ser realizada pelo sistema da Lei nº 4.591, de 16/12/1964 e posteriores alterações, é o Condomínio denominado \"{{nome_empreendimento}}\", que compreenderá {{numero_unidades_extenso}} unidades edificadas. A construção, de características {{destinacao_plural}}, será sobre a totalidade do terreno objeto da matrícula nº {{matricula_numero}} do {{cartorio_ri}}, de conformidade com o projeto aprovado pela {{orgao_aprovador}}, que deu origem ao Alvará de Licença nº {{alvara_numero}}{{#cadastro_municipal}}, sob o cadastro {{cadastro_municipal}}{{/cadastro_municipal}}, deferido em {{alvara_data}}."
 },
 "parcial_qualificacao_pessoa": {
  "nome": "Parcial — qualificação de um titular",
  "tipos": [
   "incorporacao",
   "instituicao"
  ],
  "assina": "nao assinada",
  "texto": "{{#pessoa_pj}}{{pessoa_nome}}, {{pessoa_natureza_juridica}}, inscrita no CNPJ sob o nº {{pessoa_cpf_cnpj}}, com sede {{pessoa_sede}}, neste ato representada por {{representante_nome}}, {{representante_qualificacao}}, {{#representante_feminino}}inscrita{{/representante_feminino}}{{^representante_feminino}}inscrito{{/representante_feminino}} no CPF/MF sob o nº {{representante_cpf}}, {{#representante_feminino}}residente e domiciliada{{/representante_feminino}}{{^representante_feminino}}residente e domiciliado{{/representante_feminino}} {{representante_no_endereco}}{{/pessoa_pj}}{{#pessoa_pf}}{{pessoa_nome}}, {{pessoa_nacionalidade}}, {{pessoa_estado_civil}}{{#pessoa_regime_bens}}, sob o regime de {{pessoa_regime_bens}}{{/pessoa_regime_bens}}, {{pessoa_profissao}}, {{#pessoa_feminino}}portadora{{/pessoa_feminino}}{{^pessoa_feminino}}portador{{/pessoa_feminino}} do RG nº {{pessoa_rg}} e {{#pessoa_feminino}}inscrita{{/pessoa_feminino}}{{^pessoa_feminino}}inscrito{{/pessoa_feminino}} no CPF/MF sob o nº {{pessoa_cpf_cnpj}}, {{#pessoa_feminino}}residente e domiciliada{{/pessoa_feminino}}{{^pessoa_feminino}}residente e domiciliado{{/pessoa_feminino}} {{pessoa_sede}}{{#conjuge_nome}}, e {{#conjuge_feminino}}sua{{/conjuge_feminino}}{{^conjuge_feminino}}seu{{/conjuge_feminino}} cônjuge {{conjuge_nome}}, {{#conjuge_feminino}}portadora{{/conjuge_feminino}}{{^conjuge_feminino}}portador{{/conjuge_feminino}} do RG nº {{conjuge_rg}} e {{#conjuge_feminino}}inscrita{{/conjuge_feminino}}{{^conjuge_feminino}}inscrito{{/conjuge_feminino}} no CPF/MF sob o nº {{conjuge_cpf}}{{/conjuge_nome}}{{/pessoa_pf}}{{^pessoa_pj}}{{^pessoa_pf}}{{pessoa_nome}}, {{pessoa_tipo}}{{/pessoa_pf}}{{/pessoa_pj}}{{#pessoa_fracao_titularidade}}, titular de {{pessoa_fracao_titularidade}} do domínio{{/pessoa_fracao_titularidade}}"
 },
 "requerimento_averbacao_construcao": {
  "nome": "Requerimento de averbação da construção",
  "tipos": [
   "instituicao",
   "incorporacao"
  ],
  "assina": "todos os titulares do domínio",
  "texto": "REQUERIMENTO DE AVERBAÇÃO DA CONSTRUÇÃO\n(artigo 167, II, nº 4, da Lei nº 6.015/73)\n\nAo Ilustríssimo Senhor Oficial do {{cartorio_ri}}\n\n{{#proprietarios}}\n{{> qualificacao_pessoa}},\n{{/proprietarios}}\n\ntitular(es) do domínio do imóvel objeto da matrícula nº {{matricula_numero}} deste Registro de Imóveis, vem REQUERER a AVERBAÇÃO DA CONSTRUÇÃO erguida sobre o referido imóvel, nos termos do artigo 167, inciso II, nº 4, da Lei nº 6.015, de 31 de dezembro de 1973.\n\n1. DO IMÓVEL\n\nO imóvel situa-se na {{endereco_imovel}}, {{cidade_uf}}, CEP {{cep_imovel}}, cadastrado na Prefeitura Municipal sob o nº {{cadastro_municipal}}, com área de terreno de {{area_terreno}} m², assim descrito na matrícula:\n\n\"{{descricao_terreno}}\"\n\n2. DA CONSTRUÇÃO\n\nSobre o terreno foi erguida edificação de destinação {{destinacao_empreendimento}}, com {{area_coberta_padrao}} m² de área construída, em {{numero_pavimentos}} pavimentos, licenciada pelo Alvará de Construção nº {{alvara_numero}}, deferido em {{alvara_data}}, cuja área licenciada é de {{area_aprovada}} m², coincidente com a área ora averbada.\n\nA obra foi concluída e recebeu o {{doc_conclusao}} {{habite_se_numero}}, expedido pela Prefeitura Municipal.\n\n3. DOS DOCUMENTOS QUE INSTRUEM O PEDIDO\n\na) {{doc_conclusao}} {{habite_se_numero}};\nb) Certidão Negativa de Débitos relativa à obra inscrita no Cadastro Nacional de Obras sob o nº {{cno_numero}}, nos termos do artigo 47 da Lei nº 8.212/91;\nc) cópia do projeto aprovado e do alvará de construção nº {{alvara_numero}};\nd) ART ou RRT nº {{rt_rrt_art}}, do responsável técnico {{rt_nome}}, {{rt_registro}};\ne) certidão negativa de débitos de IPTU e certidão de valor venal do imóvel.\n\n4. DO PEDIDO\n\nRequer, assim, a averbação da construção acima descrita na matrícula nº {{matricula_numero}}, para que dela passe a constar a edificação de {{area_coberta_padrao}} m², ficando o imóvel apto aos atos subsequentes.\n\nNestes termos, pede deferimento.\n\n{{cidade_assinatura}}, {{data_assinatura}}.\n\n{{> assinaturas}}"
 },
 "requerimento_patrimonio_afetacao": {
  "nome": "Requerimento de averbação de patrimônio de afetação",
  "tipos": [
   "incorporacao"
  ],
  "assina": "incorporador",
  "texto": "REQUERIMENTO DE AVERBAÇÃO DE PATRIMÔNIO DE AFETAÇÃO\n\nPelo presente instrumento particular, {{#proprietarios}}{{> qualificacao_pessoa}}{{_sep}}{{/proprietarios}}, na qualidade de {{#fem}}incorporadora{{/fem}}{{^fem}}incorporador{{/fem}} do Condomínio \"{{nome_empreendimento}}\", a ser construído no imóvel situado {{no_local_imovel}}, objeto da matrícula nº {{matricula_numero}} do {{cartorio_ri}}, para garantia do integral cumprimento das obrigações decorrentes da incorporação, submete a incorporação do empreendimento ao regime da afetação, conforme previsto nos arts. 31-A e seguintes da Lei nº 4.591, de 16 de dezembro de 1964, com as alterações introduzidas pela Lei nº 10.931, de 2 de agosto de 2004.\n\n{{#fem}}A incorporadora{{/fem}}{{^fem}}O incorporador{{/fem}} declara, sob as penas da lei, que o imóvel objeto da incorporação imobiliária está livre de ônus reais, fiscais, judiciais e extrajudiciais, inexistindo em relação ao mesmo ações reais e/ou pessoais reipersecutórias.\n\nEm decorrência do presente, constituem-se em patrimônio de afetação o terreno, as acessões e os demais bens e direitos vinculados à incorporação, que se destinam única e exclusivamente à consecução da incorporação e à entrega das unidades imobiliárias aos futuros adquirentes, mantendo-se apartados e incomunicáveis em relação aos demais bens, direitos e obrigações do patrimônio geral {{#fem}}da incorporadora{{/fem}}{{^fem}}do incorporador{{/fem}}.\n\nCompromete-se {{#fem}}a incorporadora{{/fem}}{{^fem}}o incorporador{{/fem}} à vinculação de receitas, mediante a qual as prestações pagas pelos adquirentes, até o limite do orçamento da obra, ficam afetadas à construção, vedado o desvio para outras obras, com o controle financeiro atribuído à comissão de representantes dos adquirentes.\n\nA presente constituição do patrimônio de afetação será averbada junto à matrícula nº {{matricula_numero}} do {{cartorio_ri}}. O presente instrumento é celebrado em caráter irrevogável e irretratável, obrigando as partes e seus sucessores a qualquer título.\n\n{{cidade_assinatura}}, {{data_assinatura}}.\n\n{{> assinatura_incorporadora}}"
 },
 "requerimento_registro_incorporacao": {
  "nome": "Requerimento para instituição de condomínio e registro de incorporação imobiliária",
  "tipos": [
   "incorporacao"
  ],
  "assina": "incorporador",
  "texto": "REQUERIMENTO PARA INSTITUIÇÃO DE CONDOMÍNIO E REGISTRO DE INCORPORAÇÃO IMOBILIÁRIA\n\n{{sr_oficial}}\n\n{{#proprietarios}}{{> qualificacao_pessoa}}{{_sep}}{{/proprietarios}}, na qualidade de {{#fem}}incorporadora{{/fem}}{{^fem}}incorporador{{/fem}}, pelo presente vem requerer que seja INSTITUÍDO o condomínio denominado \"{{nome_empreendimento}}\" e registrada na Matrícula nº {{matricula_numero}} do Livro {{matricula_livro}} a INCORPORAÇÃO IMOBILIÁRIA do empreendimento, juntando para tanto os documentos exigidos pelo art. 32 da Lei nº 4.591/64 e pelas normas de serviço da Corregedoria Geral da Justiça.\n\nI – TERRENO OBJETO DA INCORPORAÇÃO\n\nImóvel com {{area_terreno}} m², situado {{no_local_imovel}}, matriculado sob o nº {{matricula_numero}} do Livro {{matricula_livro}} do {{cartorio_ri}}.\n\nII – CARACTERÍSTICAS DO EMPREENDIMENTO\n\nDenominação do condomínio: \"{{nome_empreendimento}}\"\nNúmero de pavimentos: {{numero_pavimentos}}\nAlvará de licença: nº {{alvara_numero}}, de {{alvara_data}}\nNúmero de unidades autônomas: {{numero_unidades}}\nDestinação: {{destinacao_titulo}}\nÁrea real total construída: {{area_aprovada}} m²\nÁrea do terreno: {{area_terreno}} m²\n\nNestes Termos, Pede Deferimento.\n\n{{cidade_assinatura}}, {{data_assinatura}}.\n\n{{> assinatura_incorporadora}}"
 },
 "requerimento_registro_instituicao": {
  "nome": "Requerimento de registro da instituição e especificação de condomínio",
  "tipos": [
   "instituicao"
  ],
  "assina": "todos os titulares do domínio",
  "texto": "REQUERIMENTO PARA REGISTRO DE INSTITUIÇÃO E ESPECIFICAÇÃO DE CONDOMÍNIO\n\nAo Ilustríssimo Senhor Oficial do {{cartorio_ri}}\n\n{{#proprietarios}}\n{{> qualificacao_pessoa}},\n{{/proprietarios}}\n\nna qualidade de {{proprietarios_quantidade}} titular(es) do domínio do imóvel objeto da matrícula nº {{matricula_numero}} deste Registro de Imóveis, vem REQUERER o registro da INSTITUIÇÃO E ESPECIFICAÇÃO DE CONDOMÍNIO do empreendimento denominado \"{{nome_empreendimento}}\", nos termos do artigo 1.332 do Código Civil e do artigo 7º da Lei nº 4.591/64.\n\nO imóvel situa-se na {{endereco_imovel}}, {{cidade_uf}}, CEP {{cep_imovel}}, cadastrado na Prefeitura Municipal sob o nº {{cadastro_municipal}}, com área de terreno de {{area_terreno}} m², sobre o qual foi erguida edificação de {{area_coberta_padrao}} m² em {{numero_pavimentos}} pavimentos, de destinação {{destinacao_empreendimento}}, licenciada pelo Alvará nº {{alvara_numero}}, deferido em {{alvara_data}}, e concluída conforme {{doc_conclusao}} {{habite_se_numero}}.\n\n{{^construcao_averbada}}\nRequer, preliminarmente, a averbação da construção na referida matrícula, nos termos do artigo 167, II, nº 4, da Lei nº 6.015/73, conforme requerimento próprio que acompanha esta peça, instruído com o {{doc_conclusao}} e com a Certidão Negativa de Débitos relativa à obra inscrita no CNO sob o nº {{cno_numero}}.\n{{/construcao_averbada}}\n\nA edificação será dividida em {{numero_unidades}} unidades autônomas, individualizadas no instrumento de instituição e especificação lavrado por {{forma_instrumento}}, que acompanha este requerimento, com as respectivas frações ideais sobre o terreno e as partes comuns, acompanhado da convenção de condomínio, dos memoriais descritivos e do quadro de áreas da ABNT NBR 12721, com {{total_folhas_nbr}} folhas.\n\nRequer, ainda, o registro da convenção de condomínio no Livro nº 3 — Registro Auxiliar, nos termos do artigo 1.333, parágrafo único, do Código Civil e do artigo 178, III, da Lei nº 6.015/73.\n\n{{#abrir_matriculas}}Requer, ao final, a abertura de matrícula para cada uma das {{numero_unidades}} unidades autônomas, nos termos do artigo 237-A, § 4º, da Lei nº 6.015/73.\n\n{{/abrir_matriculas}}Nestes termos, pede deferimento.\n\n{{cidade_assinatura}}, {{data_assinatura}}.\n\n{{> assinaturas}}"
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
const PC_PARCIAIS = { qualificacao_pessoa: "parcial_qualificacao_pessoa", assinaturas: "parcial_assinaturas", assinatura_rt: "parcial_assinatura_rt",
  assinatura_incorporadora: "parcial_assinatura_incorporadora", objeto_incorporacao: "parcial_objeto_incorporacao", areas_unidades: "parcial_areas_unidades",
  itens_construtivos: "parcial_itens_construtivos" };
// campos montados para as peças: o rótulo do que falta vem do campo de origem
const PC_ORIGEM_DERIVADO = { sr_oficial: "cartorio_ri", representante_no_endereco: "representante_residencia", pessoa_sede: "pessoa_endereco", representante_qualificacao: "representante_cargo", representante_nome_maiusculo: "representante_nome",
  representante_cargo_inicial: "representante_cargo", local_imovel: "endereco_imovel", no_local_imovel: "endereco_imovel", nome_maiusculo: "nome_empreendimento",
  numero_unidades_extenso: "numero_unidades", destinacao_plural: "destinacao_empreendimento", destinacao_titulo: "destinacao_empreendimento",
  regime_construcao_texto: "regime_construcao", regime_construcao_ata: "regime_construcao", custo_global_extenso: "custo_global",
  data_assinatura_extenso: "data_assinatura", data_ata_extenso: "data_assinatura", unidade_designacao_maiuscula: "unidade_designacao",
  unidade_area_comum_descoberta: "unidade_area_comum_rateada", unidade_fracao_pct: "unidade_coeficiente", vagas_dimensoes: "unidade_vaga_largura" };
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
  // medidas da vaga sempre com duas casas (3,00 m por 4,50 m)
  if (/^unidade_vaga_(largura|comprimento)$/.test(nome) && !isNaN(Number(v))) return Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const c = pcCampo(nome);
  const f = c ? c.formato : "";
  if (typeof v === "number" || (["area_m2", "fracao", "fracao_m2", "percentual", "moeda", "numero_br"].includes(f) && !isNaN(Number(v)))) {
    const n = Number(v);
    const casas = { area_m2: [2, 4], fracao: [5, 5], fracao_m2: [2, 5], percentual: [2, 5], moeda: [2, 2] }[f] || (Number.isInteger(n) ? [0, 0] : [0, 4]);
    return n.toLocaleString("pt-BR", { minimumFractionDigits: casas[0], maximumFractionDigits: casas[1] });
  }
  return String(v);
}
function pcRotuloDoCampo(nome) { const c = pcCampo(PC_ORIGEM_DERIVADO[nome] || nome); return (c && c.rotulo) || nome.replace(/_/g, " "); }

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
    else if (n.t === "var" && n.n.charAt(0) === "_") { const v = pcBusca(n.n, pilha); out += v == null ? "" : String(v); }   // separadores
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
  const t = String(texto).replace(/\{\{cidade_assinatura\}\}, \{\{(data_assinatura(?:_extenso)?)\}\}\./, (_, d) => `${PC_FECHO}{{cidade_assinatura}}, {{${d}}}.`);
  let s = pcRenderNos(pcCompilar(t), Array.isArray(ctx) ? ctx : [ctx], parciais);
  s = s.replace(/\b1 pavimentos\b/g, "1 (um) pavimento").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  return s;
}
// Números e datas por extenso, preposição do endereço
const PC_UNID = ["zero", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
const PC_DEZ = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const PC_CEM = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];
const PC_MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const pcFem = (w, fem) => (fem ? (w === "um" ? "uma" : w === "dois" ? "duas" : w) : w);
function pcExtenso999(n, fem) {
  if (n === 100) return "cem";
  const c = Math.floor(n / 100), r = n % 100, p = [];
  if (c) p.push(fem && c > 1 ? PC_CEM[c].replace(/os$/, "as") : PC_CEM[c]);
  if (r) {
    if (r < 20) p.push(pcFem(PC_UNID[r], fem));
    else { const d = Math.floor(r / 10), u = r % 10; p.push(PC_DEZ[d] + (u ? " e " + pcFem(PC_UNID[u], fem) : "")); }
  }
  return p.join(" e ");
}
function pcExtenso(valor, fem) {
  const n = Math.floor(Math.abs(Number(valor) || 0));
  if (!n) return "zero";
  const partes = []; let resto = n;
  for (const [v, s, pl] of [[1e9, "bilhão", "bilhões"], [1e6, "milhão", "milhões"], [1e3, "mil", "mil"]]) {
    const q = Math.floor(resto / v); resto %= v;
    if (!q) continue;
    partes.push(v === 1e3 ? (q === 1 ? "mil" : pcExtenso999(q, fem) + " mil") : pcExtenso999(q, false) + " " + (q === 1 ? s : pl));
  }
  if (resto) partes.push(pcExtenso999(resto, fem));
  if (partes.length > 1 && resto && (resto < 100 || resto % 100 === 0)) return partes.slice(0, -1).join(", ") + " e " + partes[partes.length - 1];
  return partes.join(", ");
}
function pcReaisPorExtenso(v) {
  const n = Number(v); if (!isFinite(n) || n <= 0) return null;
  const cent = Math.round(n * 100), inteiro = Math.floor(cent / 100), cts = cent % 100;
  const reais = inteiro ? pcExtenso(inteiro) + (inteiro === 1 ? " real" : inteiro % 1e6 === 0 ? " de reais" : " reais") : "";
  const centavos = cts ? pcExtenso(cts) + (cts === 1 ? " centavo" : " centavos") : "";
  const num = n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `R$ ${num} (${[reais, centavos].filter(Boolean).join(" e ")})`;
}
const pcQtd = (n, fem) => (Number(n) > 0 ? `${Number(n)} (${pcExtenso(n, fem)})` : null);
function pcDataPartes(d) {
  const m = String(d || "").match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/) || String(d || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const [dia, mes, ano] = m[1].length === 4 ? [+m[3], +m[2], m[1]] : [+m[1], +m[2], m[3]];
  if (!(mes >= 1 && mes <= 12)) return null;
  return { dia, mes: PC_MESES[mes - 1], ano, dd: String(dia).padStart(2, "0") };
}
const pcSemAcento = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
// "na Rua…", "no Largo…", "em Cidade/UF"
function pcNoEndereco(end) {
  const s = String(end || "").trim(); if (!s) return null;
  const w = pcSemAcento(s.split(/[\s,]/)[0]).replace(/\.$/, "");
  if (/^(rua|r|avenida|av|alameda|al|travessa|tv|estrada|rodovia|rod|praca|via|viela|quadra|chacara|fazenda|area|servidao)$/.test(w)) return "na " + s;
  if (/^(largo|beco|parque|loteamento|sitio|condominio|conjunto|jardim|residencial|lote|km|setor|nucleo)$/.test(w)) return "no " + s;
  return "em " + s;
}
const pcR2 = (x) => Math.round((Number(x) || 0) * 100) / 100;
const pcMaiusculo = (s) => (pcTem(s) ? String(s).toLocaleUpperCase("pt-BR") : null);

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
  // gênero da qualificação (pessoa jurídica: "a incorporadora"), endereço com a preposição, quem assina
  pessoa.fem = pessoa.pessoa_pj === "sim" || pessoa.pessoa_feminino === "sim" ? "sim" : "nao";
  pessoa.pessoa_sede = pcNoEndereco(pessoa.pessoa_endereco);
  pessoa.representante_qualificacao = [pessoa.representante_nacionalidade, pessoa.representante_cargo].filter(pcTem).join(", ") || null;
  pessoa.representante_nome_maiusculo = pcMaiusculo(pessoa.representante_nome);
  pessoa.representante_no_endereco = pcNoEndereco(pessoa.representante_residencia);
  pessoa.representante_cargo_inicial = pcTem(pessoa.representante_cargo) ? String(pessoa.representante_cargo).charAt(0).toLocaleUpperCase("pt-BR") + String(pessoa.representante_cargo).slice(1) : null;
  pessoa._sep = "";
  raiz.pessoa_fracao_titularidade = pessoa.pessoa_fracao_titularidade;
  raiz.pessoa_pj = pessoa.pessoa_pj; raiz.pessoa_pf = pessoa.pessoa_pf; raiz.fem = pessoa.fem;
  raiz.proprietarios = [pessoa];
  raiz.unidades = ((montado && montado.unidades) || []).map((u) => {
    const o = {};
    Object.keys(u.campos || {}).forEach((k) => { o[k] = u.campos[k] && pcTem(u.campos[k].valor) ? u.campos[k].valor : null; });
    if (o.unidade_area_descoberta == null) o.unidade_area_descoberta = 0;
    if (o.unidade_area_comum_coberta_padrao == null) o.unidade_area_comum_coberta_padrao = 0;
    return o;
  });
  pcContextoDasPecas(raiz);
  return raiz;
}
// O que as peças da incorporação escrevem montado dos dados: extensos, endereço completo, vagas
function pcContextoDasPecas(raiz) {
  const U = raiz.unidades || [];
  const t = (k) => (pcTem(raiz[k]) ? String(raiz[k]).trim() : "");
  if (typeof raiz.nome_empreendimento === "string") raiz.nome_maiusculo = pcMaiusculo(raiz.nome_empreendimento);
  // alvará só de dígitos ganha o ponto de milhar (47184 → 47.184)
  if (/^\d{4,}$/.test(t("alvara_numero"))) raiz.alvara_numero = Number(t("alvara_numero")).toLocaleString("pt-BR");
  if (!pcTem(raiz.numero_unidades) && U.length) raiz.numero_unidades = U.length;
  raiz.numero_unidades_extenso = pcQtd(raiz.numero_unidades, true);
  if (!pcTem(raiz.matricula_livro)) raiz.matricula_livro = "2";
  else { const lv = t("matricula_livro").match(/^(?:livro\s*(?:n[º°o.]*)?\s*)?(\d+)\b/i); if (lv) raiz.matricula_livro = lv[1]; }
  // "SR. OFICIAL DO Cartório de Registro…" ou, quando o nome já é do oficial, "SR. OFICIAL DE REGISTRO…"
  if (t("cartorio_ri")) raiz.sr_oficial = /^oficial\b/i.test(t("cartorio_ri")) ? `SR. ${pcMaiusculo(t("cartorio_ri"))}` : `SR. OFICIAL DO ${t("cartorio_ri")}`;
  const cidade = t("cidade_uf").split("/")[0].trim();
  if (!pcTem(raiz.orgao_aprovador) && cidade) raiz.orgao_aprovador = `Prefeitura Municipal de ${cidade}`;
  const end = t("endereco_imovel");
  if (end) {
    const partes = [end];
    if (cidade && !pcSemAcento(end).includes(pcSemAcento(cidade))) partes.push(t("cidade_uf"));
    if (t("cep_imovel") && !/cep/i.test(end)) partes.push(`CEP ${t("cep_imovel")}`);
    raiz.local_imovel = partes.join(", ");
    raiz.no_local_imovel = pcNoEndereco(raiz.local_imovel);
  }
  const dest = t("destinacao_empreendimento");
  if (dest) {
    raiz.destinacao_plural = { residencial: "residenciais", comercial: "comerciais", misto: "mistas", industrial: "industriais" }[dest] || dest;
    raiz.destinacao_titulo = dest.charAt(0).toUpperCase() + dest.slice(1);
  }
  // usos das unidades (filtros da convenção): o mais amplo possível; cada unidade providencia as suas licenças
  const usosTxt = t("destinacao_usos");
  const usos = usosTxt ? usosTxt.split(/[,;\s]+/).filter(Boolean) : dest === "misto" ? ["residencial", "comercial"] : dest ? [dest] : [];
  if (usos.length) {
    const naoRes = usos.filter((u) => u !== "residencial");
    raiz.uso_residencial = naoRes.length ? null : true;
    raiz.uso_nao_residencial = naoRes.length ? true : null;
    raiz.uso_misto = naoRes.length && usos.includes("residencial") ? true : null;
    const TX = { residencial: ["residencial"], comercial: ["comercial", "de prestação de serviços"], armazenagem: ["de armazenagem", "de logística"], industrial: ["industrial"] };
    const l = usos.flatMap((u) => TX[u] || [u]);
    raiz.destinacao_texto = l.length > 1 ? `${l.slice(0, -1).join(", ")} e ${l[l.length - 1]}` : l.join("");
    if (!dest) raiz.destinacao_plural = naoRes.length ? (usos.includes("residencial") ? "mistas" : naoRes.every((u) => u === "industrial") ? "industriais" : "comerciais") : "residenciais";
  }
  // casas: habite-se; galpões, comércio e armazenagem: certificado de conclusão de obra (ocupe-se)
  const naoRes = t("tipo_edificacao") === "galpoes" || (usos.length ? usos.some((u) => u !== "residencial") : /comerc|industr|misto/.test(dest || ""));
  raiz.doc_conclusao = naoRes ? "Certificado de Conclusão de Obra (Ocupe-se)" : "habite-se";
  const inc = t("md_incendio");
  // não citar Corpo de Bombeiros por conta própria: só o que veio do AVCB/CLCB inserido; sem nada, a frase neutra
  raiz.md_incendio_completo = inc ? inc.replace(/[\s.;,]+$/, "")
    : "As medidas de prevenção e combate a incêndio de cada unidade autônoma serão providenciadas pelo respectivo proprietário ou ocupante, conforme a atividade nela exercida e as normas aplicáveis";
  raiz.conv_publico_sim = t("conv_publico") === "nao" ? null : true;     // sem resposta: o mais amplo
  raiz.conv_carga_sim = t("conv_carga") === "nao" ? null : true;
  raiz.conv_perigosos_proibidos = t("conv_perigosos") === "proibidos" ? true : null;
  raiz.conv_comunicacao_livre = t("conv_comunicacao") === "livre" ? true : null;
  raiz.abrir_matriculas = t("abrir_matriculas") === "nao" ? null : true;   // sem resposta: pede a abertura
  const reg = t("regime_construcao");
  if (reg) {
    const art = reg === "empreitada" ? "55" : "48", nome = reg === "empreitada" ? "empreitada" : "administração";
    raiz.regime_construcao_texto = `${nome}, nos termos do artigo ${art} da Lei nº 4.591/64`;
    raiz.regime_construcao_ata = `${nome} previsto no artigo ${art} da mesma lei`;
  }
  raiz.custo_global_extenso = pcReaisPorExtenso(raiz.custo_global);
  const d = pcDataPartes(raiz.data_assinatura);
  if (d) {
    raiz.data_assinatura_extenso = `${d.dd} de ${d.mes} de ${d.ano}`;
    raiz.data_ata_extenso = d.dia === 1 ? `Ao 1º (primeiro) dia do mês de ${d.mes} de ${d.ano}` : `Aos ${d.dd} (${pcExtenso(d.dia)}) dias do mês de ${d.mes} de ${d.ano}`;
  }
  // memorial descritivo: os itens terminam em ";" no modelo
  Object.keys(raiz).filter((k) => /^md_/.test(k) && typeof raiz[k] === "string").forEach((k) => { raiz[k] = raiz[k].trim().replace(/[\s.;,]+$/, "") || null; });
  // unidades: área comum descoberta (coluna 33), fração em %, vaga na área comum ou privativa
  const vagasComum = Number(raiz.vagas_area_comum) > 0 || !(Number(raiz.vagas_acessorias_unidade) > 0);
  const comVaga = [];
  U.forEach((o) => {
    o.unidade_designacao_maiuscula = pcMaiusculo(o.unidade_designacao);
    if (pcTem(o.unidade_area_comum_rateada)) o.unidade_area_comum_descoberta = pcR2(Number(o.unidade_area_comum_rateada) - (Number(o.unidade_area_comum_coberta_padrao) || 0));
    if (pcTem(o.unidade_coeficiente)) o.unidade_fracao_pct = (Number(o.unidade_coeficiente) * 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    o.tem_descoberta = Number(o.unidade_area_descoberta) > 0 ? "sim" : "nao";
    const tem = o.unidade_tem_vaga === "sim" || (o.unidade_tem_vaga == null && (pcTem(o.unidade_vaga_largura) || pcTem(o.unidade_vaga_identificacao)));
    o.unidade_tem_vaga = tem ? "sim" : "nao";
    o.vaga_na_comum = tem && vagasComum ? "sim" : "nao";
    if (tem) comVaga.push(o);
  });
  raiz.vagas_na_area_comum = comVaga.length && vagasComum ? "sim" : "nao";
  if (comVaga.length) {
    raiz.tem_vagas = "sim";
    const f = (o, k) => pcFormatar(k, o[k], [o]);
    const faltou = comVaga.some((o) => !pcTem(o.unidade_vaga_largura) || !pcTem(o.unidade_vaga_comprimento));
    raiz.vagas_dimensoes = faltou ? null : comVaga.map((o) => `${o.unidade_vaga_identificacao || o.unidade_designacao} — ${f(o, "unidade_vaga_largura")} m de largura por ${f(o, "unidade_vaga_comprimento")} m de comprimento`).join("; ");
    raiz.vagas_quantidade_texto = `${pcQtd(comVaga.length, true)} ${comVaga.length === 1 ? "vaga" : "vagas"}` + (comVaga.length === U.length ? (U.length === 1 ? ", da unidade autônoma" : ", uma para cada unidade autônoma") : "");
  }
  raiz.unidades_isoladas = U.length && U.every((o) => /exclusivamente com a área comum|por todos os lados[^.;]*área comum/i.test(String(o.unidade_confrontacoes || ""))) ? "sim" : "nao";
  raiz.indice_area_comum = U.length + 1;
  const sub = U.filter((o) => o.unidade_sub_rogada === "sim").map((o) => o.unidade_designacao);
  raiz.unidades_sub_rogadas = sub.length ? sub.join(", ") : null;
  return raiz;
}
// O pacote: as peças do tipo de serviço, na ordem do protocolo (incorporação
// como o pacote registrado: 01 a 04, 05.1… memoriais das unidades, 06 a 09,
// 10 os quadros da NBR — que saem do Quadro de áreas — e 11 a ata)
function pcPacote(modeloId, ctx) {
  const c = ctx || {};
  const sim = (k) => c[k] === "sim";
  const inc = modeloId === "incorporacao";
  const ids = inc
    ? ["requerimento_registro_incorporacao", "memorial_incorporacao", "convencao_condominio", "memorial_descritivo_geral", "unidades",
      "declaracao_carencia", ...((Number(c.proprietarios_quantidade) || 1) === 1 ? ["declaracao_proprietario_unico"] : []),
      ...(sim("tem_patrimonio_afetacao") ? ["requerimento_patrimonio_afetacao"] : []), "historico_vintenario", "quadros_nbr", "ata_comissao_representantes"]
    : [...(sim("construcao_averbada") ? [] : ["requerimento_averbacao_construcao"]), "requerimento_registro_instituicao", "instrumento_instituicao",
      "convencao_instituicao", "memorial_descritivo_geral_instituicao", "unidades", "quadros_nbr"];
  const M = typeof PC_MODELOS !== "undefined" ? PC_MODELOS : {};
  const pecas = [];
  let n = 0;
  const num = () => String(++n).padStart(2, "0");
  for (const id of ids) {
    if (id === "unidades") {
      const m = M[inc ? "memorial_descritivo_unidade" : "memorial_descritivo_unidade_instituicao"]; if (!m) continue;
      const base = num();
      (c.unidades || []).forEach((u, i) => {
        pecas.push({ id: `memorial_descritivo_unidade:${i}`, nome: `${m.nome} — ${u.unidade_designacao || `unidade ${i + 1}`}`, assina: m.assina,
          texto: pcRender(m.texto, [c, u]), numero: inc ? `${base}.${i + 1}` : base });
      });
      continue;
    }
    if (id === "quadros_nbr") {
      const folhas = Number(c.total_folhas_nbr) || 0;
      pecas.push({ id, nome: `Quadros de áreas da ABNT NBR 12721${folhas ? ` (${folhas} folhas)` : ""}`, externo: true, texto: "", numero: num() });
      continue;
    }
    const m = M[id]; if (!m) continue;
    pecas.push({ id, nome: m.nome, assina: m.assina, texto: pcRender(m.texto, c), numero: num() });
  }
  if (!inc) return pecas.map((p, i) => ({ ...p, numero: String(i + 1).padStart(2, "0") }));
  return pecas;
}
// O que ficou para preencher e código de lista que escapou para o papel
function pcPendencias(pecas) {
  const faltas = new Set(), codigos = new Set();
  (pecas || []).filter((p) => !p.externo).forEach((p) => {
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
  const pacote = pcPacote(modeloId, ctx);
  const pecas = pacote.filter((p) => !p.externo);   // os quadros da NBR saem do Quadro de áreas
  const indice = { id: "indice", numero: "", nome: "Índice das peças", texto: pcIndice(pacote, ctx) };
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
      justifyContent: "center", padding: isMobile ? 0 : "24px 16px", overflow: "hidden" }}>
      <div style={{ background: "#fff", width: "100%", maxWidth: 880, borderRadius: isMobile ? 0 : 14, boxShadow: "0 20px 50px rgba(0,0,0,0.2)", fontFamily: "'Inter', system-ui, sans-serif",
        display: "flex", flexDirection: "column", overflow: "hidden", ...(isMobile ? { height: "100%" } : { maxHeight: "calc(100vh - 48px)" }) }}>
        <div data-vk-noprint="1" data-vk-pecas-topo="1" style={{ flex: "none", background: "#fff", borderBottom: "1px solid #e5e7eb", padding: isMobile ? "12px 16px" : "14px 20px", display: "grid", gap: 8 }}>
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
        <div data-vk-pecas-rolagem="1" style={{ flex: "1 1 auto", minHeight: 0, overflowY: "auto", padding: isMobile ? "18px 16px 28px" : "26px 34px 36px" }}>
          <div ref={docRef} data-vk-pecas-doc="1" style={PC_S.doc}>
            {mostradas.map((p, i) => <PcPeca key={p.id} peca={p} primeira={i === 0} />)}
          </div>
        </div>
      </div>
    </div>
  );
}
