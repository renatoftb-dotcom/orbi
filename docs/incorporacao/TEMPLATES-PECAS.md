# TEMPLATES DAS PEÇAS

Modelos das peças de incorporação imobiliária e de instituição de condomínio.
Sintaxe Mustache. Os identificadores entre chaves são exatamente os `id` dos
campos de `vicke-fluxos-incorporacao-instituicao.json`.

Convenções (trecho ilustrativo — um lint de template deve ignorar desta linha até a régua):

- `{{#campo}}...{{/campo}}` imprime quando o campo é `sim` ou está preenchido
- `{{^campo}}...{{/campo}}` imprime no caso contrário
- `{{#unidades}}` e `{{#proprietarios}}` iteram listas
- `{{> qualificacao_pessoa}}`, `{{> assinaturas}}` e `{{> assinatura_rt}}` são parciais
- campo de formato `lista` é impresso pelo **rótulo legível**, nunca pelo valor
  codificado: `comunhao_parcial` sai como "comunhão parcial de bens"

---

## parcial_qualificacao_pessoa

PECA: parcial_qualificacao_pessoa
NOME: Parcial — qualificação de um titular
TIPOS: incorporacao, instituicao
ASSINA: nao assinada
OBS: usar dentro do laço de proprietários

```
{{#pessoa_pj}}{{pessoa_nome}}, {{pessoa_natureza_juridica}}, inscrita no CNPJ sob o nº {{pessoa_cpf_cnpj}}, com sede em {{pessoa_endereco}}, neste ato representada por {{representante_nome}}, inscrito no CPF/MF sob o nº {{representante_cpf}}, residente e domiciliado em {{representante_residencia}}{{/pessoa_pj}}{{#pessoa_pf}}{{pessoa_nome}}, {{pessoa_nacionalidade}}, {{pessoa_estado_civil}}{{#pessoa_regime_bens}}, sob o regime de {{pessoa_regime_bens}}{{/pessoa_regime_bens}}, {{pessoa_profissao}}, {{#pessoa_feminino}}portadora{{/pessoa_feminino}}{{^pessoa_feminino}}portador{{/pessoa_feminino}} do RG nº {{pessoa_rg}} e {{#pessoa_feminino}}inscrita{{/pessoa_feminino}}{{^pessoa_feminino}}inscrito{{/pessoa_feminino}} no CPF/MF sob o nº {{pessoa_cpf_cnpj}}, {{#pessoa_feminino}}residente e domiciliada{{/pessoa_feminino}}{{^pessoa_feminino}}residente e domiciliado{{/pessoa_feminino}} em {{pessoa_endereco}}{{#conjuge_nome}}, e {{#conjuge_feminino}}sua{{/conjuge_feminino}}{{^conjuge_feminino}}seu{{/conjuge_feminino}} cônjuge {{conjuge_nome}}, {{#conjuge_feminino}}portadora{{/conjuge_feminino}}{{^conjuge_feminino}}portador{{/conjuge_feminino}} do RG nº {{conjuge_rg}} e {{#conjuge_feminino}}inscrita{{/conjuge_feminino}}{{^conjuge_feminino}}inscrito{{/conjuge_feminino}} no CPF/MF sob o nº {{conjuge_cpf}}{{/conjuge_nome}}{{/pessoa_pf}}{{#pessoa_fracao_titularidade}}, titular de {{pessoa_fracao_titularidade}} do domínio{{/pessoa_fracao_titularidade}}
```

---

## parcial_assinaturas

PECA: parcial_assinaturas
NOME: Parcial — bloco de assinaturas dos titulares
TIPOS: incorporacao, instituicao
ASSINA: nao assinada
OBS: o gerador mantém cada bloco inteiro na mesma página

```
{{#proprietarios}}

__________________________________________________
{{pessoa_nome}}
{{#pessoa_pj}}CNPJ {{pessoa_cpf_cnpj}}
{{representante_nome}} — CPF {{representante_cpf}}{{/pessoa_pj}}{{#pessoa_pf}}CPF {{pessoa_cpf_cnpj}}{{/pessoa_pf}}
{{pessoa_papel}}
{{#pessoa_pf}}{{#conjuge_nome}}

__________________________________________________
{{conjuge_nome}}
CPF {{conjuge_cpf}}
Cônjuge{{/conjuge_nome}}{{/pessoa_pf}}
{{/proprietarios}}
```

---

## parcial_assinatura_rt

PECA: parcial_assinatura_rt
NOME: Parcial — assinatura do responsável técnico
TIPOS: incorporacao, instituicao
ASSINA: nao assinada

```

__________________________________________________
{{rt_nome}}
{{rt_registro}} — RRT/ART {{rt_rrt_art}}
Responsável técnico
```

---

## requerimento_registro_incorporacao

PECA: requerimento_registro_incorporacao
NOME: Requerimento de registro de incorporação imobiliária
TIPOS: incorporacao
ASSINA: incorporador

```
REQUERIMENTO PARA REGISTRO DE INCORPORAÇÃO IMOBILIÁRIA

Ao Ilustríssimo Senhor Oficial do {{cartorio_ri}}

{{#proprietarios}}
{{> qualificacao_pessoa}},
{{/proprietarios}}

vem respeitosamente à presença de Vossa Senhoria REQUERER o registro da incorporação imobiliária do condomínio denominado "{{nome_empreendimento}}", nos termos do artigo 32 da Lei nº 4.591, de 16 de dezembro de 1964.

O empreendimento será erguido no imóvel objeto da matrícula nº {{matricula_numero}} deste Registro de Imóveis, situado na {{endereco_imovel}}, {{cidade_uf}}, CEP {{cep_imovel}}, cadastrado na Prefeitura Municipal sob o nº {{cadastro_municipal}}, com área de {{area_terreno}} m², conforme projeto aprovado que deu origem ao Alvará de Licença nº {{alvara_numero}}, deferido em {{alvara_data}}, cuja área aprovada é de {{area_aprovada}} m².

O condomínio será constituído de {{numero_unidades}} unidades autônomas de destinação {{destinacao_empreendimento}}, com {{numero_pavimentos}} pavimentos, e o regime de construção adotado é o de {{regime_construcao}}.

Para tanto, instrui o presente requerimento com os documentos exigidos pelas alíneas "a" a "p" do artigo 32 da Lei nº 4.591/64, relacionados no índice que o acompanha, entre os quais o quadro de áreas da ABNT NBR 12721, com {{total_folhas_nbr}} folhas, assinado pela incorporadora e pelo responsável técnico.

{{#tem_patrimonio_afetacao}}
Requer, ainda, a averbação da submissão do empreendimento ao regime do patrimônio de afetação, nos termos dos artigos 31-A e 31-B da Lei nº 4.591/64, acrescidos pela Lei nº 10.931/2004, conforme requerimento próprio que acompanha esta peça.
{{/tem_patrimonio_afetacao}}

Nestes termos, pede deferimento.

{{cidade_assinatura}}, {{data_assinatura}}.

{{> assinaturas}}
```

---

## requerimento_registro_instituicao

PECA: requerimento_registro_instituicao
NOME: Requerimento de registro da instituição e especificação de condomínio
TIPOS: instituicao
ASSINA: todos os titulares do domínio

```
REQUERIMENTO PARA REGISTRO DE INSTITUIÇÃO E ESPECIFICAÇÃO DE CONDOMÍNIO

Ao Ilustríssimo Senhor Oficial do {{cartorio_ri}}

{{#proprietarios}}
{{> qualificacao_pessoa}},
{{/proprietarios}}

na qualidade de {{proprietarios_quantidade}} titular(es) do domínio do imóvel objeto da matrícula nº {{matricula_numero}} deste Registro de Imóveis, vem REQUERER o registro da INSTITUIÇÃO E ESPECIFICAÇÃO DE CONDOMÍNIO do empreendimento denominado "{{nome_empreendimento}}", nos termos do artigo 1.332 do Código Civil e do artigo 7º da Lei nº 4.591/64.

O imóvel situa-se na {{endereco_imovel}}, {{cidade_uf}}, CEP {{cep_imovel}}, cadastrado na Prefeitura Municipal sob o nº {{cadastro_municipal}}, com área de terreno de {{area_terreno}} m², sobre o qual foi erguida edificação de {{area_coberta_padrao}} m² em {{numero_pavimentos}} pavimentos, de destinação {{destinacao_empreendimento}}, licenciada pelo Alvará nº {{alvara_numero}}, deferido em {{alvara_data}}, e concluída conforme habite-se {{habite_se_numero}}.

{{^construcao_averbada}}
Requer, preliminarmente, a averbação da construção na referida matrícula, nos termos do artigo 167, II, nº 4, da Lei nº 6.015/73, conforme requerimento próprio que acompanha esta peça, instruído com o habite-se e com a Certidão Negativa de Débitos relativa à obra inscrita no CNO sob o nº {{cno_numero}}.
{{/construcao_averbada}}

A edificação será dividida em {{numero_unidades}} unidades autônomas, individualizadas no instrumento de instituição e especificação lavrado por {{forma_instrumento}}, que acompanha este requerimento, com as respectivas frações ideais sobre o terreno e as partes comuns, acompanhado da convenção de condomínio, dos memoriais descritivos e do quadro de áreas da ABNT NBR 12721, com {{total_folhas_nbr}} folhas.

Requer, ao final, a abertura de matrícula para cada uma das {{numero_unidades}} unidades autônomas.

Nestes termos, pede deferimento.

{{cidade_assinatura}}, {{data_assinatura}}.

{{> assinaturas}}
```

---

## requerimento_averbacao_construcao

PECA: requerimento_averbacao_construcao
NOME: Requerimento de averbação da construção
TIPOS: instituicao, incorporacao
ASSINA: todos os titulares do domínio

```
REQUERIMENTO DE AVERBAÇÃO DA CONSTRUÇÃO
(artigo 167, II, nº 4, da Lei nº 6.015/73)

Ao Ilustríssimo Senhor Oficial do {{cartorio_ri}}

{{#proprietarios}}
{{> qualificacao_pessoa}},
{{/proprietarios}}

titular(es) do domínio do imóvel objeto da matrícula nº {{matricula_numero}} deste Registro de Imóveis, vem REQUERER a AVERBAÇÃO DA CONSTRUÇÃO erguida sobre o referido imóvel, nos termos do artigo 167, inciso II, nº 4, da Lei nº 6.015, de 31 de dezembro de 1973.

1. DO IMÓVEL

O imóvel situa-se na {{endereco_imovel}}, {{cidade_uf}}, CEP {{cep_imovel}}, cadastrado na Prefeitura Municipal sob o nº {{cadastro_municipal}}, com área de terreno de {{area_terreno}} m², assim descrito na matrícula:

"{{descricao_terreno}}"

2. DA CONSTRUÇÃO

Sobre o terreno foi erguida edificação de destinação {{destinacao_empreendimento}}, com {{area_coberta_padrao}} m² de área construída, em {{numero_pavimentos}} pavimentos, licenciada pelo Alvará de Construção nº {{alvara_numero}}, deferido em {{alvara_data}}, cuja área licenciada é de {{area_aprovada}} m², coincidente com a área ora averbada.

A obra foi concluída e recebeu o habite-se {{habite_se_numero}}, expedido pela Prefeitura Municipal.

3. DOS DOCUMENTOS QUE INSTRUEM O PEDIDO

a) habite-se ou certificado de conclusão de obra {{habite_se_numero}};
b) Certidão Negativa de Débitos relativa à obra inscrita no Cadastro Nacional de Obras sob o nº {{cno_numero}}, nos termos do artigo 47 da Lei nº 8.212/91;
c) cópia do projeto aprovado e do alvará de construção nº {{alvara_numero}};
d) ART ou RRT nº {{rt_rrt_art}}, do responsável técnico {{rt_nome}}, {{rt_registro}};
e) certidão negativa de débitos de IPTU e certidão de valor venal do imóvel.

4. DO PEDIDO

Requer, assim, a averbação da construção acima descrita na matrícula nº {{matricula_numero}}, para que dela passe a constar a edificação de {{area_coberta_padrao}} m², ficando o imóvel apto aos atos subsequentes.

Nestes termos, pede deferimento.

{{cidade_assinatura}}, {{data_assinatura}}.

{{> assinaturas}}
```

---

## memorial_incorporacao

PECA: memorial_incorporacao
NOME: Memorial de incorporação
TIPOS: incorporacao
ASSINA: incorporador

```
MEMORIAL DE INCORPORAÇÃO
Condomínio "{{nome_empreendimento}}"

1 — DA INCORPORAÇÃO

Trata-se da incorporação imobiliária do condomínio denominado "{{nome_empreendimento}}", a ser erguido na {{endereco_imovel}}, {{cidade_uf}}, CEP {{cep_imovel}}, de conformidade com o projeto aprovado pela Prefeitura Municipal, que deu origem ao Alvará de Licença nº {{alvara_numero}}, sob o cadastro {{cadastro_municipal}}, deferido em {{alvara_data}}.

2 — LOCALIZAÇÃO E DESCRIÇÃO DO TERRENO

O empreendimento será erguido na {{endereco_imovel}}, {{cidade_uf}}, CEP {{cep_imovel}}, objeto da matrícula nº {{matricula_numero}} do {{cartorio_ri}}, com área de {{area_terreno}} m², assim descrito:

"{{descricao_terreno}}"

3 — TITULAR DE DOMÍNIO SOBRE O IMÓVEL

{{#proprietarios}}
É titular de domínio sobre o imóvel onde será erguido o empreendimento {{> qualificacao_pessoa}}.
{{/proprietarios}}

4 — INCORPORADORA DO EMPREENDIMENTO

{{#proprietarios}}
É incorporadora do empreendimento {{> qualificacao_pessoa}}.
{{/proprietarios}}

O regime de construção será o de {{regime_construcao}}.

5 — DESCRIÇÃO DO CONDOMÍNIO "{{nome_empreendimento}}"

O condomínio será constituído de {{numero_unidades}} unidades autônomas de {{numero_pavimentos}} pavimentos, de destinação {{destinacao_empreendimento}}.{{#tem_vagas}} Cada unidade dispõe de vaga de garagem demarcada na área comum e vinculada à respectiva unidade.{{/tem_vagas}} As áreas de uso comum totalizam {{area_comum_real}} m².

6 — DISCRIMINAÇÃO DAS DIVERSAS PARTES DO CONDOMÍNIO

O CONDOMÍNIO será composto de:

a) PARTES COMUNS, que serão, além daquelas definidas no artigo 3º da Lei nº 4.591, de 16 de dezembro de 1964: as partes externas do condomínio, compreendendo todos os acessos às unidades, a área comum de {{area_comum_real}} m²,{{#tem_vagas}} as vagas de estacionamento nela demarcadas — vinculadas e acessórias às respectivas unidades —{{/tem_vagas}} e toda a infraestrutura externa em áreas comuns, como tubulações de esgoto, água e captação de águas pluviais, e ainda tudo o mais que por sua natureza ou destino seja de uso e propriedade comum;

b) {{numero_unidades}} unidades autônomas, assim discriminadas:

{{#unidades}}
{{unidade_indice}}) {{unidade_designacao}}, contendo as seguintes áreas:

{{unidade_indice}}.1 {{unidade_area_coberta_padrao}} m² de área coberta padrão (conforme coluna 20 do quadro de áreas), assim composta: {{unidade_composicao}};

{{unidade_indice}}.2 {{unidade_area_descoberta}} m² de área coberta de padrão diferente ou descoberta (conforme coluna 21 do quadro de áreas);

{{unidade_indice}}.3 Totalizando {{unidade_area_privativa_total}} m² de área privativa de divisão não proporcional (conforme coluna 23 do quadro de áreas), sendo esta a somatória dos itens {{unidade_indice}}.1 e {{unidade_indice}}.2 especificados acima;

{{unidade_indice}}.4 Um coeficiente de proporcionalidade de {{unidade_coeficiente}} (conforme coluna 31 do quadro de áreas), correspondente a {{unidade_fracao_m2}} m² do terreno, o que pelo rateio sobre essa proporcionalidade cabe a esta unidade:

{{unidade_indice}}.4.1 {{unidade_area_comum_coberta_padrao}} m² de área de divisão proporcional coberta padrão, área de uso comum, conforme coluna 32 do quadro de áreas;

{{unidade_indice}}.4.2 {{unidade_area_comum_rateada}} m² de área de divisão proporcional coberta de padrão diferente ou descoberta, área de uso comum{{#unidade_tem_vaga}}, nela incluída a vaga de garagem de uso desta unidade, identificada no projeto como "{{unidade_vaga_identificacao}}", com {{unidade_vaga_largura}} m de largura por {{unidade_vaga_comprimento}} m de comprimento, correspondente a {{unidade_vaga_area}} m²{{/unidade_tem_vaga}}, conforme coluna 33 do quadro de áreas;

{{unidade_indice}}.4.3 Totalizando {{unidade_area_comum_rateada}} m² de área de divisão proporcional de uso comum (conforme coluna 35 do quadro de áreas), sendo esta a somatória dos itens {{unidade_indice}}.4.1 e {{unidade_indice}}.4.2 especificados acima;

{{unidade_indice}}.5 Uma área total de {{unidade_area_total}} m² de área da unidade, conforme coluna 37 da folha do quadro de áreas, sendo essa a somatória dos itens {{unidade_indice}}.4.3 e {{unidade_indice}}.3 apresentados acima;

{{#unidade_tem_vaga}}
{{unidade_indice}}.6 Vagas de garagem: 1 (uma), de uso exclusivo desta unidade, demarcada na área comum do condomínio, medindo {{unidade_vaga_largura}} m de largura por {{unidade_vaga_comprimento}} m de comprimento.
{{/unidade_tem_vaga}}
{{/unidades}}

7 — CONFRONTAÇÕES DAS UNIDADES AUTÔNOMAS

{{#unidades}}
7.{{unidade_indice}} {{unidade_designacao}}: {{unidade_confrontacoes}}
{{/unidades}}

Área comum do condomínio: {{confrontacoes_area_comum}}

8 — VALOR ATRIBUÍDO AO CONDOMÍNIO

Para fins de registro fica atribuído ao empreendimento o valor total de R$ {{custo_global}}, apurado conforme o Quadro III da ABNT NBR 12721, com base no Custo Unitário Básico publicado pelo {{cub_sindicato}} para o mês de {{cub_mes}}, no valor de R$ {{cub_valor}} por m², aplicado sobre a área equivalente em área de custo padrão de {{area_equivalente_global}} m², resultando no custo unitário de R$ {{custo_unitario}} por m².

9 — PRAZO DE CARÊNCIA

{{#prazo_carencia_existe}}
Fica fixado o prazo de carência até {{prazo_carencia}}, dentro do qual a incorporadora poderá desistir do empreendimento, nos termos do artigo 34 da Lei nº 4.591/64.
{{/prazo_carencia_existe}}
{{^prazo_carencia_existe}}
Não há prazo de carência.
{{/prazo_carencia_existe}}

10 — DECLARAÇÃO A RESPEITO DA PARCELA DO PREÇO (artigos 32, "l", e 39, II)

{{#tem_permuta}}
Parte das unidades autônomas foi dada em pagamento do terreno, na forma constante do título aquisitivo, estando o rerrateio do custo demonstrado nas colunas 43 a 47 do Quadro IV-A da ABNT NBR 12721.
{{/tem_permuta}}
{{^tem_permuta}}
Não há permuta na aquisição do terreno objeto da implantação do Condomínio "{{nome_empreendimento}}", sendo o mesmo de propriedade da incorporadora, de modo que todas as unidades suportam integralmente o custo da construção.
{{/tem_permuta}}

{{#tem_vagas}}
11 — DECLARAÇÃO A RESPEITO DAS VAGAS DE GARAGEM

11.1 Localização e identificação: conforme a planta de implantação aprovada, cada vaga está demarcada na área comum do condomínio e identificada pelo número da respectiva unidade.

11.2 Dimensões de cada vaga:
{{#unidades}}
{{#unidade_tem_vaga}}{{unidade_vaga_identificacao}} — {{unidade_vaga_largura}} m de largura por {{unidade_vaga_comprimento}} m de comprimento, correspondente a {{unidade_vaga_area}} m².
{{/unidade_tem_vaga}}
{{/unidades}}

11.3 Tipo: as vagas situam-se em área de uso comum, sendo, contudo, vinculadas e acessórias às respectivas unidades autônomas, de uso exclusivo de cada uma delas.

11.4 Forma de utilização: livres e não rotativas.

11.5 Quantidade total: {{vagas_total}} vagas, das quais {{vagas_area_comum}} em área de uso comum e {{vagas_acessorias_unidade}} em área privativa.
{{/tem_vagas}}

{{cidade_assinatura}}, {{data_assinatura}}.

{{> assinaturas}}
```

---

## instrumento_instituicao

PECA: instrumento_instituicao
NOME: Instrumento de instituição e especificação de condomínio
TIPOS: instituicao, incorporacao
ASSINA: todos os titulares do domínio e o responsável técnico

```
INSTITUIÇÃO E ESPECIFICAÇÃO DE CONDOMÍNIO
Condomínio "{{nome_empreendimento}}"

{{#proprietarios}}
{{> qualificacao_pessoa}},
{{/proprietarios}}

titular(es) do domínio do imóvel adiante descrito, resolve(m) INSTITUIR E ESPECIFICAR CONDOMÍNIO, nos termos do artigo 1.332 do Código Civil e do artigo 7º da Lei nº 4.591, de 16 de dezembro de 1964, mediante as cláusulas e condições seguintes.

CLÁUSULA PRIMEIRA — DO IMÓVEL

O condomínio é instituído sobre o imóvel objeto da matrícula nº {{matricula_numero}} do {{cartorio_ri}}, situado na {{endereco_imovel}}, {{cidade_uf}}, CEP {{cep_imovel}}, cadastrado na Prefeitura Municipal sob o nº {{cadastro_municipal}}, com área de {{area_terreno}} m², assim descrito:

"{{descricao_terreno}}"

CLÁUSULA SEGUNDA — DA EDIFICAÇÃO

Sobre o terreno foi erguida edificação com {{area_coberta_padrao}} m² de área construída, em {{numero_pavimentos}} pavimentos, licenciada pelo Alvará nº {{alvara_numero}}, deferido em {{alvara_data}}, cuja área aprovada é de {{area_aprovada}} m², concluída conforme habite-se {{habite_se_numero}}, encontrando-se a construção averbada na matrícula do imóvel.

CLÁUSULA TERCEIRA — DA DESTINAÇÃO

As unidades autônomas destinam-se exclusivamente a uso {{destinacao_empreendimento}}, vedada destinação diversa sem a prévia alteração desta instituição e da convenção de condomínio, observado o artigo 1.332, III, do Código Civil.

CLÁUSULA QUARTA — DAS PARTES COMUNS

São partes comuns, de propriedade e uso comum de todos os condôminos, insuscetíveis de divisão ou de alienação destacada da respectiva unidade: o terreno, as fundações, a estrutura, as paredes mestras, os acessos de pedestres e de veículos, a área comum de {{area_comum_real}} m²,{{#tem_vagas}} as vagas de estacionamento nela demarcadas,{{/tem_vagas}} a infraestrutura externa de água, esgoto e captação de águas pluviais, e tudo o mais que por sua natureza ou destino seja de uso comum, além do que definem o artigo 1.331, § 2º, do Código Civil e o artigo 3º da Lei nº 4.591/64.

CLÁUSULA QUINTA — DAS UNIDADES AUTÔNOMAS

O condomínio é composto de {{numero_unidades}} unidades autônomas, de propriedade exclusiva, estremadas umas das outras e das partes comuns, assim individualizadas:

{{#unidades}}
{{unidade_indice}}) {{unidade_designacao}}, de destinação {{unidade_destinacao}}, com:

{{unidade_indice}}.1 {{unidade_area_coberta_padrao}} m² de área privativa coberta, assim composta: {{unidade_composicao}};

{{unidade_indice}}.2 {{unidade_area_descoberta}} m² de área privativa descoberta;

{{unidade_indice}}.3 {{unidade_area_privativa_total}} m² de área privativa total;

{{unidade_indice}}.4 {{unidade_area_comum_coberta_padrao}} m² de área de uso comum coberta padrão a ela rateada;

{{unidade_indice}}.5 {{unidade_area_comum_rateada}} m² de área de uso comum total a ela rateada{{#unidade_tem_vaga}}, nela incluída a vaga de garagem de uso desta unidade, identificada no projeto como "{{unidade_vaga_identificacao}}", com {{unidade_vaga_largura}} m de largura por {{unidade_vaga_comprimento}} m de comprimento, correspondente a {{unidade_vaga_area}} m²{{/unidade_tem_vaga}};

{{unidade_indice}}.6 {{unidade_area_total}} m² de área total;

{{unidade_indice}}.7 fração ideal de {{unidade_coeficiente}} ({{unidade_fracao_percentual}}%) sobre o terreno e sobre as partes comuns, correspondente a {{unidade_fracao_m2}} m² do terreno;

{{unidade_indice}}.8 confrontações: {{unidade_confrontacoes}}
{{/unidades}}

Área comum do condomínio: {{confrontacoes_area_comum}}

CLÁUSULA SEXTA — DAS FRAÇÕES IDEAIS

As frações ideais atribuídas às unidades autônomas, relativamente ao terreno e às partes comuns, são as constantes da cláusula anterior, somam a unidade (1,00000) e correspondem, somadas, à integralidade dos {{area_terreno}} m² do terreno, conforme a coluna 31 do quadro de áreas da ABNT NBR 12721 que integra este instrumento, com {{total_folhas_nbr}} folhas.

{{#tem_vagas}}
CLÁUSULA SÉTIMA — DAS VAGAS DE GARAGEM

As {{vagas_total}} vagas de garagem integram a área de uso comum do condomínio, nela demarcadas, e constituem direito de uso exclusivo e permanente, vinculado e acessório à respectiva unidade autônoma. Por integrarem a área comum, não podem ser alienadas, gravadas, cedidas ou locadas separadamente da unidade a que estão vinculadas, nem a pessoa estranha ao condomínio.
{{/tem_vagas}}

CLÁUSULA OITAVA — DA CONVENÇÃO

O condomínio reger-se-á pela convenção que acompanha este instrumento, levada a registro em conjunto, nos termos do artigo 1.333, parágrafo único, do Código Civil.

CLÁUSULA NONA — DO REGISTRO

Requer-se o registro desta instituição e especificação na matrícula nº {{matricula_numero}}, nos termos do artigo 167, I, nº 17, da Lei nº 6.015/73, com a abertura de matrícula para cada uma das {{numero_unidades}} unidades autônomas.

{{cidade_assinatura}}, {{data_assinatura}}.

{{> assinaturas}}

{{> assinatura_rt}}
```

---

## convencao_condominio

PECA: convencao_condominio
NOME: Convenção de condomínio
TIPOS: incorporacao, instituicao
ASSINA: todos os titulares, ou titulares de 2/3 das frações ideais

```
CONVENÇÃO DE CONDOMÍNIO
Condomínio "{{nome_empreendimento}}"

{{#proprietarios}}
{{> qualificacao_pessoa}},
{{/proprietarios}}

representando a totalidade das frações ideais do condomínio adiante descrito, resolve(m) estabelecer a presente CONVENÇÃO DE CONDOMÍNIO, nos termos dos artigos 1.333 e 1.334 do Código Civil e do artigo 9º da Lei nº 4.591/64.

CAPÍTULO I — DA CONSTITUIÇÃO DO CONDOMÍNIO

Art. 1º. O condomínio denominado "{{nome_empreendimento}}", instituído sobre o imóvel objeto da matrícula nº {{matricula_numero}} do {{cartorio_ri}}, situado na {{endereco_imovel}}, {{cidade_uf}}, CEP {{cep_imovel}}, rege-se por esta Convenção, pela Lei nº 4.591, de 16 de dezembro de 1964, e pelos artigos 1.331 a 1.358 do Código Civil.

Art. 2º. O condomínio tem destinação exclusivamente {{destinacao_empreendimento}} e é composto de {{numero_unidades}} unidades autônomas, cada uma com direito a uma fração ideal sobre o terreno e sobre as partes comuns.

CAPÍTULO II — DAS PARTES COMUNS E DA PROPRIEDADE EXCLUSIVA

Art. 3º. Constituem PARTES COMUNS, além daquelas definidas no artigo 3º da Lei nº 4.591/64 e no artigo 1.331, § 2º, do Código Civil: o terreno, as fundações, a estrutura, as paredes mestras, as partes externas do condomínio, compreendendo todos os acessos às unidades, a área comum de {{area_comum_real}} m²,{{#tem_vagas}} as vagas de estacionamento nela demarcadas — vinculadas e acessórias às respectivas unidades —{{/tem_vagas}} e toda a infraestrutura externa em áreas comuns, como tubulações de esgoto, água e captação de águas pluviais, e ainda tudo o mais que por sua natureza ou destino seja de uso e propriedade comum.

Parágrafo único. As partes comuns são insuscetíveis de divisão e de alienação destacada da respectiva unidade autônoma.

Art. 4º. Constitui propriedade exclusiva do condômino apenas a sua unidade autônoma.

{{#tem_vagas}}
§ 1º. As vagas de garagem integram a área de uso comum do condomínio, nela demarcadas, e constituem direito de uso exclusivo e permanente, vinculado e acessório à respectiva unidade autônoma.

§ 2º. O condômino poderá alienar, ceder a qualquer título e gravar livremente a sua unidade autônoma, hipótese em que o direito de uso da vaga de garagem a ela vinculada acompanha obrigatoriamente a unidade.

§ 3º. Por integrar a área de uso comum, a vaga de garagem não pode ser alienada, gravada, cedida ou locada separadamente da unidade autônoma a que está vinculada, nem a pessoa estranha ao condomínio.
{{/tem_vagas}}

CAPÍTULO III — DO EDIFÍCIO E DE SUAS UNIDADES AUTÔNOMAS

Art. 5º. O condomínio está situado na {{endereco_imovel}}, {{cidade_uf}}, CEP {{cep_imovel}}, tendo sido construído no terreno matriculado sob o nº {{matricula_numero}} no {{cartorio_ri}}, apresentando as seguintes características, dimensões e confrontações:

"{{descricao_terreno}}"

Art. 6º. O terreno tem área de {{area_terreno}} m², sobre o qual {{#eh_instituicao}}foi erguida{{/eh_instituicao}}{{#eh_incorporacao}}será erguida{{/eh_incorporacao}} edificação de {{area_coberta_padrao}} m² em {{numero_pavimentos}} pavimentos, licenciada pelo Alvará nº {{alvara_numero}}, deferido em {{alvara_data}}.

Art. 7º. O condomínio é constituído de {{numero_unidades}} unidades autônomas, cada qual com as características identificadas no projeto conforme a seguir:

{{#unidades}}
{{unidade_indice}}) {{unidade_designacao}}, contendo as seguintes áreas:

{{unidade_indice}}.1 {{unidade_area_coberta_padrao}} m² de área coberta padrão (conforme coluna 20 do quadro de áreas), assim composta: {{unidade_composicao}};

{{unidade_indice}}.2 {{unidade_area_descoberta}} m² de área coberta de padrão diferente ou descoberta (conforme coluna 21 do quadro de áreas);

{{unidade_indice}}.3 Totalizando {{unidade_area_privativa_total}} m² de área privativa de divisão não proporcional (conforme coluna 23 do quadro de áreas), sendo esta a somatória dos itens {{unidade_indice}}.1 e {{unidade_indice}}.2 especificados acima;

{{unidade_indice}}.4 Um coeficiente de proporcionalidade de {{unidade_coeficiente}} (conforme coluna 31 do quadro de áreas), correspondente a {{unidade_fracao_m2}} m² do terreno, o que pelo rateio sobre essa proporcionalidade cabe a esta unidade:

{{unidade_indice}}.4.1 {{unidade_area_comum_coberta_padrao}} m² de área de divisão proporcional coberta padrão, área de uso comum, conforme coluna 32 do quadro de áreas;

{{unidade_indice}}.4.2 {{unidade_area_comum_rateada}} m² de área de divisão proporcional coberta de padrão diferente ou descoberta, área de uso comum{{#unidade_tem_vaga}}, nela incluída a vaga de garagem de uso desta unidade, identificada no projeto como "{{unidade_vaga_identificacao}}", com {{unidade_vaga_largura}} m de largura por {{unidade_vaga_comprimento}} m de comprimento, correspondente a {{unidade_vaga_area}} m²{{/unidade_tem_vaga}}, conforme coluna 33 do quadro de áreas;

{{unidade_indice}}.4.3 Totalizando {{unidade_area_comum_rateada}} m² de área de divisão proporcional de uso comum (conforme coluna 35 do quadro de áreas), sendo esta a somatória dos itens {{unidade_indice}}.4.1 e {{unidade_indice}}.4.2 especificados acima;

{{unidade_indice}}.5 Uma área total de {{unidade_area_total}} m² de área da unidade, conforme coluna 37 da folha do quadro de áreas, sendo essa a somatória dos itens {{unidade_indice}}.4.3 e {{unidade_indice}}.3 apresentados acima;

{{#unidade_tem_vaga}}
{{unidade_indice}}.6 Vagas de garagem: 1 (uma), de uso exclusivo desta unidade, demarcada na área comum do condomínio, medindo {{unidade_vaga_largura}} m de largura por {{unidade_vaga_comprimento}} m de comprimento.
{{/unidade_tem_vaga}}
{{/unidades}}

Art. 7º-A. As confrontações das unidades autônomas e da área comum são as seguintes:

{{#unidades}}
{{unidade_designacao}}: {{unidade_confrontacoes}}
{{/unidades}}

Área comum do condomínio: {{confrontacoes_area_comum}}

CAPÍTULO IV — DOS DIREITOS E DEVERES DOS CONDÔMINOS

Art. 8º. São direitos do condômino:
I. Usar, gozar e dispor da sua unidade autônoma, observada a destinação do condomínio.
{{#tem_vagas}}II. Uso exclusivo da vaga correspondente à respectiva unidade.
{{/tem_vagas}}III. Usar as partes comuns, desde que não prejudique o uso dos demais.
IV. Votar e ser votado nas assembleias, estando quite com as despesas condominiais.
V. Examinar, a qualquer tempo, os livros e documentos da administração.

Art. 9º. São deveres do condômino:
I. Contribuir para as despesas do condomínio na proporção da sua fração ideal.
II. Não alterar a forma e a cor da fachada, das partes e esquadrias externas.
III. Não destinar a unidade a uso diverso do previsto nesta Convenção.
IV. Não utilizar a unidade nem as partes comuns de maneira prejudicial ao sossego, à salubridade e à segurança dos demais.
V. Permitir o ingresso em sua unidade, mediante aviso prévio, para reparos indispensáveis às partes comuns.
VI. Dar ciência desta Convenção a locatários, comodatários e ocupantes a qualquer título.

CAPÍTULO V — DAS DESPESAS E DA QUOTA DE CONTRIBUIÇÃO

Art. 10. As despesas do condomínio serão rateadas entre os condôminos na proporção das respectivas frações ideais, salvo as despesas de uso exclusivo de uma unidade, que correrão por conta dela.

Art. 11. A contribuição vence no dia fixado pela assembleia e, em atraso, sujeita o condômino a juros de 1% ao mês e multa de 2% sobre o débito, nos termos do artigo 1.336, § 1º, do Código Civil.

Art. 12. A assembleia poderá constituir fundo de reserva, mediante contribuição mensal adicional, destinado a obras e despesas extraordinárias.

CAPÍTULO VI — DA ADMINISTRAÇÃO

Art. 13. O condomínio será administrado por síndico, eleito em assembleia geral para mandato de até 2 (dois) anos, permitida a reeleição.

Art. 14. Compete ao síndico representar o condomínio ativa e passivamente, cumprir e fazer cumprir esta Convenção, cobrar as contribuições, prestar contas e contratar os serviços necessários à conservação das partes comuns.

Art. 15. A assembleia geral ordinária reunir-se-á anualmente para aprovar o orçamento, as contas e a contribuição mensal; a extraordinária, sempre que convocada pelo síndico ou por condôminos que representem ao menos 1/4 das frações ideais.

Art. 16. As deliberações serão tomadas por maioria dos votos dos presentes, observados os quóruns qualificados previstos em lei, computando-se os votos na proporção das frações ideais.

CAPÍTULO VII — DAS SANÇÕES

Art. 17. O condômino que descumprir reiteradamente os deveres desta Convenção ficará sujeito à multa prevista no artigo 1.337 do Código Civil, aplicada pelo síndico e confirmada em assembleia.

CAPÍTULO VIII — DISPOSIÇÕES FINAIS

Art. 18. Esta Convenção obriga os titulares de direito sobre as unidades, seus sucessores e ocupantes a qualquer título, e só poderá ser alterada pelo quórum do artigo 1.351 do Código Civil.

Art. 19. Os casos omissos serão resolvidos de acordo com a Lei nº 4.591/64 e o Código Civil.

Art. 20. Esta Convenção entra em vigor na data do seu registro no {{cartorio_ri}}, nos termos do artigo 1.333, parágrafo único, do Código Civil.

{{cidade_assinatura}}, {{data_assinatura}}.

{{> assinaturas}}
```

---

## memorial_descritivo_geral

PECA: memorial_descritivo_geral
NOME: Memorial descritivo das especificações da obra
TIPOS: incorporacao, instituicao
ASSINA: todos os titulares do domínio e o responsável técnico

```
MEMORIAL DESCRITIVO DAS ESPECIFICAÇÕES DA OBRA
Condomínio "{{nome_empreendimento}}"

Local: {{endereco_imovel}}, {{cidade_uf}}, CEP {{cep_imovel}}
Matrícula: nº {{matricula_numero}} do {{cartorio_ri}}
Cadastro municipal: {{cadastro_municipal}}
Alvará de construção: nº {{alvara_numero}}, deferido em {{alvara_data}}
Área construída: {{area_coberta_padrao}} m² em {{numero_pavimentos}} pavimentos
Unidades autônomas: {{numero_unidades}}, de destinação {{destinacao_empreendimento}}
Responsável técnico: {{rt_nome}} — {{rt_registro}} — RRT/ART {{rt_rrt_art}}

O presente memorial descreve as especificações da obra conforme o projeto aprovado pela Prefeitura Municipal, que deu origem ao alvará acima, observadas as normas técnicas brasileiras aplicáveis.

1. FUNDAÇÕES
Fundações dimensionadas conforme projeto estrutural e sondagem do terreno: {{md_fundacoes}}.

2. IMPERMEABILIZAÇÃO
{{md_impermeabilizacao}}. As vigas baldrame recebem impermeabilização em toda a face de apoio da alvenaria, impedindo a ascensão de umidade por capilaridade, e as áreas molhadas são impermeabilizadas antes do revestimento.

3. ESTRUTURA
{{md_estrutura}}{{#vao_livre_estrutura}}, com vão livre entre pilares de {{vao_livre_estrutura}} m{{/vao_livre_estrutura}}{{#pe_direito_livre}} e pé-direito livre de {{pe_direito_livre}} m{{/pe_direito_livre}}. Todas as peças estruturais obedecem ao projeto estrutural específico e às normas técnicas aplicáveis ao material empregado.

4. FECHAMENTO E PAREDES
{{md_fechamento}}. As paredes divisórias entre unidades autônomas vão da fundação até a cobertura, sem interrupção, garantindo a separação física e a independência de cada unidade.

5. PISO
{{md_piso}}{{#piso_capacidade_carga}}, dimensionado para sobrecarga de {{piso_capacidade_carga}} t/m²{{/piso_capacidade_carga}}.

6. COBERTURA
{{md_cobertura}}. O sistema de captação e condução de águas pluviais é executado com calhas, condutores e rufos dimensionados conforme projeto, com descarga na rede de drenagem do condomínio.

7. ESQUADRIAS E PORTÕES
{{md_esquadrias}}. As esquadrias atendem às dimensões e aos tipos indicados na tabela do projeto aprovado, e os vãos de iluminação e ventilação observam os mínimos exigidos pelo Código de Obras do Município.

8. REVESTIMENTOS E ACABAMENTOS INTERNOS
{{md_acabamentos_internos}}. Os sanitários e demais áreas molhadas recebem revestimento cerâmico até a altura indicada em projeto, sobre base regularizada e impermeabilizada.

{{#tem_forro}}
9. FORRO
{{md_forro}}.
{{/tem_forro}}
{{^tem_forro}}
9. FORRO
A edificação não possui forro, ficando aparente a estrutura da cobertura.
{{/tem_forro}}

10. INSTALAÇÕES ELÉTRICAS
{{md_eletrica}}. Cada unidade autônoma dispõe de alimentação e de medição independentes, e as áreas de uso comum têm medição própria, em atendimento às exigências da concessionária local e às normas técnicas vigentes.

11. INSTALAÇÕES HIDRÁULICAS E SANITÁRIAS
{{md_hidraulica}}. Cada unidade autônoma dispõe de ramal e de medição independentes de água, e o esgoto sanitário é conduzido à rede pública ou ao sistema de tratamento indicado em projeto.

12. PREVENÇÃO E COMBATE A INCÊNDIO
{{md_incendio}}, conforme o projeto de segurança contra incêndio aprovado pelo Corpo de Bombeiros.

13. PINTURA
{{md_pintura}}. As superfícies recebem preparo e fundo adequados a cada substrato antes da aplicação do acabamento.

14. ÁREAS DE USO COMUM EXTERNAS
{{md_areas_externas}}, compreendendo a área comum de {{area_comum_real}} m²{{#tem_vagas}}, na qual estão demarcadas as {{vagas_total}} vagas de estacionamento vinculadas às unidades autônomas{{/tem_vagas}}. A drenagem superficial e a rede de águas pluviais das áreas comuns são executadas conforme projeto.

{{#tem_escada}}
15. ESCADA
Escada executada conforme projeto arquitetônico e estrutural, com guarda-corpo e corrimão atendendo às normas técnicas de acessibilidade e de segurança.
{{/tem_escada}}

As especificações acima correspondem, item a item, ao Quadro VII (dependências de uso privativo) e ao Quadro VIII (dependências de uso comum) da ABNT NBR 12721 que integram este processo.

{{cidade_assinatura}}, {{data_assinatura}}.

{{> assinaturas}}

{{> assinatura_rt}}
```

---

## memorial_descritivo_unidade

PECA: memorial_descritivo_unidade
NOME: Memorial descritivo da unidade autônoma
TIPOS: incorporacao, instituicao
ASSINA: todos os titulares do domínio e o responsável técnico
OBS: gerar um arquivo por unidade; o laço de unidades fica fora do corpo

```
MEMORIAL DESCRITIVO — {{unidade_designacao}}
Condomínio "{{nome_empreendimento}}"

{{#proprietarios}}
Proprietário: {{pessoa_nome}} — {{#pessoa_pj}}CNPJ {{pessoa_cpf_cnpj}}{{/pessoa_pj}}{{#pessoa_pf}}CPF {{pessoa_cpf_cnpj}}{{/pessoa_pf}}
{{/proprietarios}}
Local: {{endereco_imovel}}, {{cidade_uf}}, CEP {{cep_imovel}}
Matrícula: nº {{matricula_numero}} do {{cartorio_ri}}
Alvará de construção: nº {{alvara_numero}}, deferido em {{alvara_data}}

1. DADOS DE ÁREA

Área edificada privativa (coluna 20): {{unidade_area_coberta_padrao}} m²
Área descoberta privativa (coluna 21): {{unidade_area_descoberta}} m²
Área privativa total (coluna 23): {{unidade_area_privativa_total}} m²
Área de uso comum coberta padrão (coluna 32): {{unidade_area_comum_coberta_padrao}} m²
Área de uso comum rateada (coluna 35): {{unidade_area_comum_rateada}} m²
Área total da unidade (coluna 37): {{unidade_area_total}} m²
Fração ideal: {{unidade_coeficiente}} ({{unidade_fracao_percentual}}%), correspondente a {{unidade_fracao_m2}} m² do terreno
Destinação: {{unidade_destinacao}}
{{#unidade_tem_vaga}}
Vaga de garagem: 1 (uma), identificada no projeto como "{{unidade_vaga_identificacao}}", de uso exclusivo desta unidade, demarcada na área comum do condomínio
Dimensões da vaga: {{unidade_vaga_largura}} m de largura por {{unidade_vaga_comprimento}} m de comprimento, correspondente a {{unidade_vaga_area}} m²
{{/unidade_tem_vaga}}

2. COMPOSIÇÃO

{{unidade_composicao}}

3. CONFRONTAÇÕES

{{unidade_confrontacoes}}

Área comum do condomínio: {{confrontacoes_area_comum}}

4. DESCRIÇÃO DOS ITENS CONSTRUTIVOS

Conforme o memorial descritivo das especificações da obra que integra este empreendimento, elaborado de acordo com o projeto aprovado pelo Alvará nº {{alvara_numero}}.

{{cidade_assinatura}}, {{data_assinatura}}.

{{> assinaturas}}

{{> assinatura_rt}}
```

---

## declaracao_carencia

PECA: declaracao_carencia
NOME: Declaração expressa de prazo de carência
TIPOS: incorporacao
ASSINA: incorporador

```
DECLARAÇÃO EXPRESSA DE PRAZO DE CARÊNCIA
(artigos 32, "n", e 34 da Lei nº 4.591/64)

{{#proprietarios}}
{{> qualificacao_pessoa}},
{{/proprietarios}}

na qualidade de incorporadora do condomínio denominado "{{nome_empreendimento}}", a ser erguido no imóvel objeto da matrícula nº {{matricula_numero}} do {{cartorio_ri}}, licenciado pelo Alvará nº {{alvara_numero}}, deferido em {{alvara_data}}, DECLARA, para os fins do artigo 32, alínea "n", e do artigo 34 da Lei nº 4.591, de 16 de dezembro de 1964, que:

{{#prazo_carencia_existe}}
Fica fixado o prazo de carência até {{prazo_carencia}}, dentro do qual a incorporadora poderá desistir do empreendimento, mediante denúncia da incorporação averbada no Registro de Imóveis, nos termos do artigo 34 e seus parágrafos.
{{/prazo_carencia_existe}}
{{^prazo_carencia_existe}}
NÃO HÁ PRAZO DE CARÊNCIA para a presente incorporação, ficando a incorporadora, desde já, vinculada à execução do empreendimento, sem a faculdade de desistência prevista no artigo 34 da Lei nº 4.591/64.
{{/prazo_carencia_existe}}

Por ser expressão da verdade, firma a presente declaração.

{{cidade_assinatura}}, {{data_assinatura}}.

{{> assinaturas}}
```

---

## declaracao_proprietario_unico

PECA: declaracao_proprietario_unico
NOME: Declaração de proprietário único
TIPOS: incorporacao
ASSINA: incorporador

```
DECLARAÇÃO DE PROPRIETÁRIO ÚNICO

{{#proprietarios}}
{{> qualificacao_pessoa}},
{{/proprietarios}}

DECLARA, sob as penas da lei, que é a única e exclusiva titular do domínio do imóvel objeto da matrícula nº {{matricula_numero}} do {{cartorio_ri}}, situado na {{endereco_imovel}}, {{cidade_uf}}, com área de {{area_terreno}} m², onde será erguido o condomínio denominado "{{nome_empreendimento}}".

DECLARA, ainda, que sobre o referido imóvel não recai qualquer compromisso de venda e compra, cessão de direitos, promessa de permuta ou ônus que importe em titularidade de terceiros sobre as unidades autônomas a serem incorporadas, e que, até a presente data, não houve alienação de qualquer das {{numero_unidades}} unidades que compõem o empreendimento.

Por ser expressão da verdade, firma a presente declaração.

{{cidade_assinatura}}, {{data_assinatura}}.

{{> assinaturas}}
```

---

## declaracao_parcela_preco_permuta

PECA: declaracao_parcela_preco_permuta
NOME: Declaração a respeito da parcela do preço e da permuta do terreno
TIPOS: incorporacao
ASSINA: incorporador

```
DECLARAÇÃO A RESPEITO DA PARCELA DO PREÇO
(artigos 32, "l", e 39, II, da Lei nº 4.591/64)

{{#proprietarios}}
{{> qualificacao_pessoa}},
{{/proprietarios}}

na qualidade de incorporadora do condomínio denominado "{{nome_empreendimento}}", DECLARA, para os fins dos artigos 32, alínea "l", e 39, inciso II, da Lei nº 4.591/64, que:

{{#tem_permuta}}
Parte das unidades autônomas foi dada em pagamento do terreno objeto da matrícula nº {{matricula_numero}}, na forma e nas condições constantes do título aquisitivo, estando o rerrateio do custo entre as unidades que suportam a construção demonstrado nas colunas 43 a 47 do Quadro IV-A da ABNT NBR 12721 que integra o memorial de incorporação.

Relação das unidades dadas em pagamento do terreno:
{{#unidades}}
{{#unidade_sub_rogada}}{{unidade_designacao}} — fração ideal de {{unidade_coeficiente}}.
{{/unidade_sub_rogada}}
{{/unidades}}
{{/tem_permuta}}
{{^tem_permuta}}
NÃO HÁ PERMUTA na aquisição do terreno objeto da implantação do condomínio "{{nome_empreendimento}}", sendo o imóvel de propriedade da própria incorporadora, de modo que nenhuma unidade autônoma foi ou será dada em pagamento do terreno e todas as unidades suportam integralmente o custo da construção. Por essa razão, as colunas 43 a 47 do Quadro IV-A da ABNT NBR 12721 não são preenchidas.
{{/tem_permuta}}

Por ser expressão da verdade, firma a presente declaração.

{{cidade_assinatura}}, {{data_assinatura}}.

{{> assinaturas}}
```

---

## declaracao_vagas_garagem

PECA: declaracao_vagas_garagem
NOME: Declaração a respeito das vagas de garagem
TIPOS: incorporacao
ASSINA: incorporador

```
DECLARAÇÃO A RESPEITO DAS VAGAS DE GARAGEM
(artigo 32, "k", da Lei nº 4.591/64)

{{#proprietarios}}
{{> qualificacao_pessoa}},
{{/proprietarios}}

na qualidade de incorporadora do condomínio denominado "{{nome_empreendimento}}", DECLARA, para os fins do artigo 32, alínea "k", da Lei nº 4.591/64:

{{#tem_vagas}}
1. LOCALIZAÇÃO E IDENTIFICAÇÃO. Conforme a planta de implantação aprovada, cada vaga está demarcada na área comum do condomínio e identificada pelo número da respectiva unidade autônoma.

2. DIMENSÕES DE CADA VAGA:
{{#unidades}}
{{#unidade_tem_vaga}}{{unidade_vaga_identificacao}}, vinculada à {{unidade_designacao}} — {{unidade_vaga_largura}} m de largura por {{unidade_vaga_comprimento}} m de comprimento, correspondente a {{unidade_vaga_area}} m².
{{/unidade_tem_vaga}}
{{/unidades}}

3. TIPO. As vagas situam-se em área de uso comum, sendo, contudo, vinculadas e acessórias às respectivas unidades autônomas, de uso exclusivo de cada uma delas. Por integrarem a área comum, não podem ser alienadas nem locadas separadamente da unidade a que se vinculam, nem a pessoa estranha ao condomínio.

4. FORMA DE UTILIZAÇÃO. Livres e não rotativas.

5. QUANTIDADE TOTAL. {{vagas_total}} vagas, das quais {{vagas_area_comum}} demarcadas em área de uso comum e {{vagas_acessorias_unidade}} em área privativa.
{{/tem_vagas}}
{{^tem_vagas}}
O empreendimento não prevê vagas de garagem, não havendo, por consequência, área destinada a estacionamento de veículos a ser declarada nos termos do artigo 32, alínea "k", da Lei nº 4.591/64.
{{/tem_vagas}}

{{cidade_assinatura}}, {{data_assinatura}}.

{{> assinaturas}}
```

---

## requerimento_patrimonio_afetacao

PECA: requerimento_patrimonio_afetacao
NOME: Requerimento de averbação do patrimônio de afetação
TIPOS: incorporacao
ASSINA: incorporador

```
REQUERIMENTO DE AVERBAÇÃO DO PATRIMÔNIO DE AFETAÇÃO
(artigos 31-A e 31-B da Lei nº 4.591/64, acrescidos pela Lei nº 10.931/2004)

Ao Ilustríssimo Senhor Oficial do {{cartorio_ri}}

{{#proprietarios}}
{{> qualificacao_pessoa}},
{{/proprietarios}}

na qualidade de incorporadora do condomínio denominado "{{nome_empreendimento}}", objeto do registro de incorporação na matrícula nº {{matricula_numero}}, vem REQUERER a averbação do termo de submissão do empreendimento ao REGIME DO PATRIMÔNIO DE AFETAÇÃO, nos termos dos artigos 31-A e 31-B da Lei nº 4.591/64.

Pelo presente termo, a requerente declara que o terreno objeto da matrícula nº {{matricula_numero}}, com área de {{area_terreno}} m², as acessões nele erguidas e os demais bens e direitos a ele vinculados ficam apartados do seu patrimônio geral e constituem patrimônio de afetação destinado exclusivamente à consecução da incorporação e à entrega das {{numero_unidades}} unidades autônomas aos respectivos adquirentes.

Declara estar ciente de que o patrimônio de afetação não se comunica com os demais bens, direitos e obrigações do patrimônio geral da incorporadora, respondendo apenas pelas dívidas e obrigações vinculadas à presente incorporação, e de que lhe incumbem os deveres previstos no artigo 31-D da mesma lei, em especial a manutenção de escrituração contábil segregada e a prestação de contas periódica aos adquirentes.

Nestes termos, pede deferimento.

{{cidade_assinatura}}, {{data_assinatura}}.

{{> assinaturas}}
```

---

## ata_comissao_representantes

PECA: ata_comissao_representantes
NOME: Ata de constituição da comissão de representantes
TIPOS: incorporacao
ASSINA: incorporador

```
ATA DE CONSTITUIÇÃO DA COMISSÃO DE REPRESENTANTES
Condomínio "{{nome_empreendimento}}"
(artigo 50 da Lei nº 4.591/64)

Aos {{data_assinatura}}, em {{cidade_assinatura}}, para os fins do artigo 50 da Lei nº 4.591, de 16 de dezembro de 1964,

{{#proprietarios}}
{{> qualificacao_pessoa}},
{{/proprietarios}}

na qualidade de incorporadora e única titular do domínio do imóvel objeto da matrícula nº {{matricula_numero}} do {{cartorio_ri}}, lavra a presente ata.

1. Na presente data não há adquirentes de unidades autônomas do condomínio "{{nome_empreendimento}}", sendo a incorporadora a única titular das {{numero_unidades}} unidades que o compõem, conforme declaração de proprietário único que integra o memorial de incorporação.

2. Por essa razão, e para atender desde logo ao artigo 50 da Lei nº 4.591/64, a comissão de representantes fica constituída em caráter provisório, integrada exclusivamente pela incorporadora, na pessoa da representante acima qualificada.

3. A comissão provisória exercerá as atribuições do artigo 50 e seus parágrafos até que seja alienada a primeira unidade autônoma, momento a partir do qual será substituída, de pleno direito e independentemente de nova deliberação, pela comissão eleita pelos adquirentes, composta de três membros, na forma do mesmo artigo.

4. O regime de construção adotado é o de {{regime_construcao}}, e à comissão de representantes competem as atribuições que a lei lhe confere nesse regime, em especial a fiscalização do andamento da obra e da aplicação dos recursos.

5. Nada mais havendo a tratar, lavrou-se a presente ata, que vai assinada pela incorporadora.

{{cidade_assinatura}}, {{data_assinatura}}.

{{> assinaturas}}
```

---

## historico_vintenario

PECA: historico_vintenario
NOME: Histórico vintenário dos títulos de domínio
TIPOS: incorporacao, instituicao
ASSINA: todos os titulares do domínio

```
HISTÓRICO VINTENÁRIO DOS TÍTULOS DE DOMÍNIO
HISTÓRICO DOS TÍTULOS DE PROPRIEDADE
Matrícula nº {{matricula_numero}}

[Narrativa cronológica dos atos, um parágrafo por ato, no formato:
"Em DD.MM.AAAA, através do R.N/{{matricula_numero}} (ou Av.N), pelo título tal, firmado em cidade/UF em DD/MM/AAAA, procedeu-se ao registro/averbação de ..., constando ... Valor venal/ano. Guia nº ... Selo nº ... Protocolo nº ..., de DD/MM/AAAA."
Os atos devem cobrir no mínimo os últimos 20 anos, iniciando pela abertura da matrícula de origem e encerrando no último ato existente.]

Verifica-se, portanto, que o imóvel objeto da matrícula nº {{matricula_numero}}, com área de {{area_terreno}} m², situado na {{endereco_imovel}}, {{cidade_uf}}, cadastrado na Prefeitura Municipal sob nº {{cadastro_municipal}}, pertence atualmente a
{{#proprietarios}}
{{pessoa_nome}}, {{#pessoa_pj}}inscrita no CNPJ sob nº {{pessoa_cpf_cnpj}}{{/pessoa_pj}}{{#pessoa_pf}}{{#pessoa_feminino}}inscrita{{/pessoa_feminino}}{{^pessoa_feminino}}inscrito{{/pessoa_feminino}} no CPF/MF sob nº {{pessoa_cpf_cnpj}}{{/pessoa_pf}}{{#pessoa_fracao_titularidade}}, titular de {{pessoa_fracao_titularidade}} do domínio{{/pessoa_fracao_titularidade}};
{{/proprietarios}}
não constando nenhum ônus real nem alienação parcial ou total em que figurem como devedores ou transmitentes os enumerados na referida matrícula.

A cadeia dominial acima foi conferida ato a ato contra a Certidão de Filiação Vintenária expedida pelo {{cartorio_ri}}, não havendo ato posterior ao último aqui relacionado.

{{cidade_assinatura}}, {{data_assinatura}}.

{{> assinaturas}}
```

---

## indice_memorial

PECA: indice_memorial
NOME: Índice das peças do memorial
TIPOS: incorporacao, instituicao
ASSINA: nao assinada

```
ÍNDICE DAS PEÇAS
Condomínio "{{nome_empreendimento}}"
Matrícula nº {{matricula_numero}} — {{cartorio_ri}}
{{tipo_servico}} — peças firmadas em {{data_assinatura}}

{{#eh_incorporacao}}
01 Requerimento de registro de incorporação imobiliária
02 Memorial de incorporação
03 Minuta de convenção de condomínio
04 Memorial descritivo das especificações da obra
05 Memoriais descritivos das unidades autônomas ({{numero_unidades}} peças)
06 Declaração expressa de prazo de carência
07 Declaração de proprietário único
08 Declaração a respeito da parcela do preço e da permuta
{{#tem_vagas}}09 Declaração a respeito das vagas de garagem
{{/tem_vagas}}{{#tem_patrimonio_afetacao}}10 Requerimento de averbação do patrimônio de afetação
{{/tem_patrimonio_afetacao}}11 Histórico vintenário dos títulos de domínio
12 Ata de constituição da comissão de representantes
13 Quadros da ABNT NBR 12721 — {{total_folhas_nbr}} folhas
14 Certidões e documentos do titular, conforme checklist
{{/eh_incorporacao}}
{{#eh_instituicao}}
{{^construcao_averbada}}01 Requerimento de averbação da construção
{{/construcao_averbada}}02 Requerimento de registro da instituição e especificação de condomínio
03 Instrumento de instituição e especificação de condomínio
04 Convenção de condomínio
05 Memorial descritivo das especificações da obra
06 Memoriais descritivos das unidades autônomas ({{numero_unidades}} peças)
07 Histórico vintenário dos títulos de domínio
08 Quadros da ABNT NBR 12721 — {{total_folhas_nbr}} folhas
09 Certidões e documentos do titular, conforme checklist
{{/eh_instituicao}}

Observação: a numeração acima é a que vai no rodapé de cada peça e no nome dos arquivos da pasta ASSINAR. Peças não aplicáveis são suprimidas e a numeração é refeita em sequência, sem lacunas.
```
