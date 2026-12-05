# SPEC-DIAGNOSTICO-PROJETO

Módulo de incorporação imobiliária e instituição de condomínio — diagnóstico de
adequação do projeto. Habilitado por empresa; previsto inicialmente só para a
Padovan Arquitetos.

Versão 1 · dez/2026 · cartório de referência: RI de Ourinhos/SP

---

## 1. O problema

Um pacote de incorporação ou de instituição é devolvido pelo cartório quando
qualquer coisa não fecha: uma área que diverge do alvará, um coeficiente que não
soma 1,00000, um memorial que descreve a unidade de um jeito que a planta
desmente. Cada devolução custa uma prenotação — 20 dias úteis — e o retrabalho
de reassinar peças com o cliente.

Dois casos reais serviram de base para esta spec:

- **Condomínio Cristiane**, protocolo 166.340 de 28/09/2026 — 5 exigências
- **Residencial Salaro**, protocolo 166.563 de 19/10/2026 — 8 exigências

Das 13 exigências, 9 seriam detectáveis antes do protocolo por verificação
automática. As outras 4 eram documentos que faltavam ou certidões emitidas em
denominação social antiga.

## 2. O que o módulo faz e o que não faz

**Faz:** aponta, antes do protocolo, o que o registrador provavelmente vai
exigir, citando o artigo e indicando a correção.

**Não faz:** dizer que o título vai ser registrado. Qualificação registral tem
margem de interpretação e cada serventia tem prática própria. A saída é sempre
"o que precisa ser corrigido", nunca "aprovado".

**Regra de ouro:** o modelo de IA extrai fatos; as regras dão o veredito. O
modelo nunca decide se algo bloqueia ou não.

## 3. Arquitetura

Três camadas, nesta ordem de implementação.

### Camada 1 — Extrator de projeto

Entrada: PDF do projeto aprovado (prancha A0/A1, normalmente escaneada), mais
alvará, matrícula e habite-se quando houver.

Saída: ficha preenchida com os campos de origem `projeto` e `matricula` do
`vicke-fluxos-incorporacao-instituicao.json`, cada campo acompanhado de:

| chave | conteúdo |
|---|---|
| `valor` | o valor lido, já no formato do campo |
| `confianca` | `alta`, `media` ou `baixa` |
| `pagina` | página do PDF |
| `bbox` | retângulo na página, em coordenadas normalizadas |
| `crop_url` | recorte da imagem que embasa a leitura |
| `observacao` | o que o modelo viu, em uma linha |

`confianca: baixa` nunca entra na ficha sem conferência humana.

**Como perguntar.** O extrator não recebe "leia o projeto". Recebe uma lista de
perguntas fechadas, uma por campo, com o que procurar:

- carimbo → área do terreno, áreas por pavimento, área total, taxa de ocupação,
  área permeável, cadastro municipal, alvará e data, CAU/CREA e RRT/ART,
  nome e CNPJ/CPF do proprietário
- planta de implantação → área comum, vagas com identificação e dimensão,
  posição de cada unidade, confrontações do terreno
- plantas baixas → ambientes de cada unidade, com área e por qual ambiente cada
  porta abre
- cortes → cobertura, pé-direito, laje, se as paredes divisórias sobem até a
  cobertura

**Pré-processamento.** Renderizar a prancha a 200 dpi ou mais, rotacionar para
leitura, recortar por região antes de perguntar. Tentar leitura de texto
embutido no PDF primeiro; só cair para imagem quando não houver camada de texto.

### Camada 2 — Validador

As 51 regras do JSON, mais as que só o projeto responde, aplicadas sobre a ficha
conferida. Cada regra devolve `ok`, `alerta` ou `bloqueia`, com os campos
envolvidos e o texto da correção.

As regras já catalogadas cobrem: soma das frações, áreas que fecham com o
terreno e com o alvará, custo global e custo por unidade, formato brasileiro de
número e data, campo 3.8.3 das vagas, colunas 43 a 47 do Quadro IV-A, total de
folhas da NBR, validade de certidões, coerência entre memorial, convenção e
quadro de áreas.

### Camada 3 — Banco de notas

Toda nota de devolução recebida é cadastrada e cada exigência vira,
idealmente, uma regra nova. É o que faz o sistema melhorar com o uso e o que
constrói o perfil de exigência de cada serventia.

## 4. Modelo de dados

Todas as tabelas com PK composta `(id, empresa_id)`, no padrão do VICKE.

```
empreendimentos
  id, empresa_id, nome, tipo_servico, matricula_numero, cartorio_ri,
  status, criado_em, criado_por

empreendimento_arquivos
  id, empresa_id, empreendimento_id, tipo, nome_arquivo, url,
  paginas, enviado_em
  tipo: projeto | alvara | matricula | habite_se | cnd_obra | certidao |
        contrato_social | rrt | outro

empreendimento_ficha
  id, empresa_id, empreendimento_id, campo_id, nivel, indice,
  valor, origem, confianca, arquivo_id, pagina, bbox, crop_url,
  conferido_por, conferido_em
  nivel: conjunto | unidade | pessoa
  indice: nulo em conjunto; ordem da unidade ou da pessoa nos demais

regras
  id, codigo, tipos, descricao, como_verificar, gravidade,
  origem, nota_id, ativa, versao
  origem: norma | nota_devolucao | pratica_interna

diagnosticos
  id, empresa_id, empreendimento_id, executado_em, executado_por,
  versao_regras, total_bloqueia, total_alerta

diagnostico_achados
  id, empresa_id, diagnostico_id, regra_codigo, gravidade,
  mensagem, campos_envolvidos, crop_url, status, resolvido_em
  status: aberto | corrigido | dispensado
  dispensado exige justificativa escrita

notas_devolucao
  id, empresa_id, empreendimento_id, serventia, protocolo,
  data_nota, prazo, arquivo_id, texto_integral

nota_exigencias
  id, empresa_id, nota_id, item, texto, regra_codigo_gerada,
  ja_coberta_por_regra
```

O campo `ja_coberta_por_regra` é o indicador mais importante do módulo: mede
quantas exigências o sistema teria pego antes do protocolo.

## 5. Endpoints

```
POST   /incorporacao/empreendimentos
POST   /incorporacao/empreendimentos/:id/arquivos
POST   /incorporacao/empreendimentos/:id/extrair
GET    /incorporacao/empreendimentos/:id/ficha
PATCH  /incorporacao/empreendimentos/:id/ficha
POST   /incorporacao/empreendimentos/:id/diagnostico
GET    /incorporacao/empreendimentos/:id/diagnostico/:execucao
POST   /incorporacao/empreendimentos/:id/pecas
POST   /incorporacao/notas
GET    /incorporacao/regras
```

Middleware: `editorOrAdmin`. Módulo liberado por flag de empresa.

## 6. Telas

**Ficha** — campos agrupados por nível, cada um com o selo de confiança e o
recorte ao lado. Campo de confiança baixa fica destacado até ser conferido.
Botão para reprocessar um campo isolado.

**Diagnóstico** — lista de achados ordenada por gravidade. Cada achado mostra a
regra, o artigo, os campos envolvidos, o recorte quando houver e o que fazer.
Contador de bloqueios no topo; enquanto houver bloqueio, o botão de gerar peças
fica desabilitado, com opção de dispensar mediante justificativa.

**Notas** — cadastro da nota recebida, com cada exigência lançada em separado e
marcada como coberta ou não por regra existente.

## 7. Protocolo de teste

Sem conjunto de teste não há como saber se funciona. Já existem três pacotes com
gabarito:

| Empreendimento | Unidades | Notas recebidas | Serve para testar |
|---|---|---|---|
| Residencial Salaro | 7 | 2 | extração de prancha A0 escaneada, composição por unidade, divergência de CAU e CNPJ no carimbo |
| Condomínio Cristiane | 2 | 1 | vagas em área comum, colunas 43 a 47, formato de data |
| Condomínio Alice | — | registrado | caso de controle, sem exigência |

**Métrica de extração:** por campo, percentual de acerto contra o valor
conferido à mão. Alvo inicial: 90% nos campos de carimbo, 75% nos de planta
baixa.

**Métrica de diagnóstico:** das exigências já recebidas, quantas o validador
aponta. Hoje o catálogo cobriria 9 das 13.

**Falso positivo é pior que falso negativo.** Um bloqueio errado faz o usuário
parar de confiar no módulo. Na dúvida, `alerta`.

## 8. Fases

**Fase 1 — extrator.** PDF entra, ficha sai com confiança e recorte. Tela de
conferência. Rodar nos três empreendimentos e medir.

**Fase 2 — validador.** Regras sobre a ficha conferida, tela de diagnóstico,
bloqueio da geração de peças.

**Fase 3 — notas.** Cadastro, derivação de regra, indicador de cobertura.

**Fase 4 — gerador de peças.** Templates e metadados já prontos, em
`TEMPLATES-PECAS.md`. Depende só da ficha conferida.

## 9. Exigências que originaram as regras

Material de referência para quem for implementar; cada item já tem regra
correspondente no JSON.

**Cristiane — protocolo 166.340, 28/09/2026**

1. Memorial, itens 1.4.2 e 2.4.2: a vaga de garagem não estava identificada
   dentro da área de uso comum.
2. Memorial, item 7: confrontações precisavam descrever a frente da unidade como
   integralmente confrontante com a área comum, que por sua vez confronta com a
   via.
3. Planilha, campo 3.8: vagas lançadas no 3.8.2 quando deveriam estar no 3.8.3,
   por estarem demarcadas em área de uso comum.
4. Quadro IV-A, colunas 43 a 47: preenchidas sem haver unidade sub-rogada.
5. Quadro V, item f: data de aprovação impressa em formato americano.

**Salaro — protocolo 166.563, 19/10/2026**

1. Apresentar o título de propriedade (escritura).
2. Apresentar o histórico vintenário dos últimos 20 anos.
3. Composição das unidades divergente do projeto: as unidades 1 a 6 têm dois
   dormitórios em suíte, a unidade 7 não tem suíte.
4. Quadro de áreas da NBR sem assinatura digital do incorporador e do
   profissional técnico.
5. Faltou o memorial descritivo de uma das unidades.
6. Certidões emitidas na denominação social anterior da empresa.
7. Certidões municipais com endereço do imóvel divergente da matrícula.
8. Convenção, art. 4º: vagas de garagem declaradas como alienáveis em separado,
   sendo área comum.

Defeitos adicionais encontrados na revisão preventiva da planilha do Salaro, que
o cartório não chegou a analisar: nome de outro empreendimento no Quadro V, soma
dos coeficientes impressos em 1,00002, total da coluna 41 divergindo do Quadro
III em dois centavos, coeficientes impressos com três casas decimais, endereço do
incorporador preenchido com o endereço da obra, e o Quadro IV B.1 impresso com o
mesmo número de folha do IV B.

## 10. Decisões de produto

- IA roda pelo plano Claude do próprio escritório na Padovan; outras empresas
  ficariam com API cobrada à parte ou sem a camada de extração.
- Nenhuma tela fecha ao clicar fora; todas têm botão Cancelar ou Fechar.
- Números em pt-BR, com vírgula decimal, em toda a interface.
- Azul #0474f4 como cor do módulo.
- O parecer é exportável em PDF, no padrão de relatório já usado na prestação
  de contas.
