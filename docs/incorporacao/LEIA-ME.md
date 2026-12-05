# Pacote — módulo de incorporação e instituição de condomínio

Material levantado a partir de pacotes reais registrados no RI de Ourinhos/SP e
de duas notas de devolução recebidas. Destino: módulo no VICKE, habilitado por
empresa, previsto inicialmente só para a Padovan Arquitetos.

## Arquivos

| Arquivo | O que é |
|---|---|
| `SPEC-DIAGNOSTICO-PROJETO.md` | A spec do módulo: escopo, limites, três camadas, modelo de dados, endpoints, telas, protocolo de teste e fases. É por onde começar. |
| `vicke-fluxos-incorporacao-instituicao.json` | O domínio inteiro: 42 itens de checklist documental, 124 campos e 51 regras de validação. É a fonte de verdade do módulo. |
| `TEMPLATES-PECAS.md` | 19 modelos de peça em sintaxe Mustache, usando exatamente os `id` dos campos do JSON. |
| `pecas-metadados.json` | Catálogo das peças: quais se aplicam a cada fluxo, quem assina, ordem no índice e condição de geração. |

## Por onde começar

Ler a spec. Ela já traz a ordem recomendada de implementação e o porquê de cada
decisão. A fase 1 é o extrator de projeto; as demais se apoiam nela.

## O que não refazer

O JSON e os templates estão fechados e validados contra casos reais. Não vale a
pena rederivá-los: eles carregam detalhes que só apareceram porque um cartório
devolveu o título por causa deles. Em particular:

- a numeração `x.4.1` / `x.4.2` / `x.4.3` nas peças é a que o registrador usa
  para citar os itens nas notas de devolução — mudar a numeração dificulta o
  diálogo com a serventia;
- vaga demarcada em área comum entra no campo 3.8.3 da NBR, não no 3.8.2;
- sem unidade dada em pagamento do terreno, as colunas 43 a 47 do Quadro IV-A
  ficam vazias;
- os coeficientes impressos têm de somar exatamente 1,00000, o que exige ajuste
  manual em todas as unidades, nunca em uma só.

## Três coisas que ainda não existem

1. **Mapa célula → campo da planilha NBR 12721.** O preenchimento dos quadros
   hoje vive num script fora do VICKE. É o próximo artefato a produzir.
2. **Ciclo do processo.** Os campos de prenotação existem, mas não há máquina de
   estados: montagem, assinatura, protocolo, nota de devolução, reingresso,
   registrado.
3. **Contrato padrão** do artigo 32, alínea "p", com o quadro-resumo da Lei
   13.786/2018. É o único item obrigatório do checklist sem modelo.

## Limite que precisa aparecer na interface

O módulo aponta o que o cartório provavelmente vai exigir. Não diz que o título
será registrado — qualificação registral tem margem de interpretação e cada
serventia tem prática própria. A saída é sempre "o que corrigir", nunca
"aprovado".
