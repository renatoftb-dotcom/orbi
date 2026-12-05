# As 13 exigências reais × o que o VICKE pega hoje

Base do protocolo de teste da SPEC (item 7). "Hoje" = estado do código em dez/2026.
Legenda: **construção** = o gerador de peças já não deixa o erro acontecer;
**regra** = conferência que aponta; **falta** = nada pega ainda.

## Condomínio Cristiane — protocolo 166.340 (28/09/2026)

| # | Exigência | Regra do JSON | Hoje | O que falta / de onde vem o dado |
|---|---|---|---|---|
| 1 | Vaga não identificada dentro da área comum (memorial 1.4.2/2.4.2) | vaga_identificada_na_area_comum | **construção** — o modelo põe a vaga no x.4.2, dentro da área comum | — |
| 2 | Confrontação da frente tem de passar pela área comum | confrontacao_pela_area_comum | **falta** | regra de texto sobre `unidade_confrontacoes` (alerta) |
| 3 | Vagas no 3.8.2 em vez do 3.8.3 | vagas_no_campo_correto | **falta** | só existe na planilha NBR → ler a planilha (mapa célula → campo) |
| 4 | Colunas 43–47 preenchidas sem unidade sub-rogada | colunas_43_47_vazias | **falta** | planilha NBR |
| 5 | Data em formato americano (Quadro V, f) | formato_data_brasileiro | **regra** na ficha; **falta** na planilha | planilha NBR |

## Residencial Salaro — protocolo 166.563 (19/10/2026)

| # | Exigência | Regra do JSON | Hoje | O que falta / de onde vem o dado |
|---|---|---|---|---|
| 1 | Título de propriedade (escritura) | (checklist `titulo_aquisitivo`) | **parcial** — está no checklist, mas não bloqueia | regra: documento obrigatório sem arquivo |
| 2 | Histórico vintenário | (checklist `historico_vintenario`) | **parcial** — idem | idem |
| 3 | Composição diverge do projeto (suítes) | composicao_confere_projeto | **falta** | **fase 1**: ler plantas baixas por unidade (por onde abre a porta do banheiro) |
| 4 | Quadro NBR sem assinatura digital dos dois | assinatura_digital_de_ambos | **falta** | ler as assinaturas do PDF do quadro |
| 5 | Faltou o memorial da Residência 7 | (gerador) | **construção** — um memorial por unidade | — |
| 6 | Certidões na denominação antiga (Eireli) | razao_social_atual | **falta** | ler as certidões anexadas e comparar com a razão social atual |
| 7 | Certidões municipais com endereço divergente | endereco_certidoes_municipais | **falta** | ler as certidões e comparar com a matrícula |
| 8 | Convenção: vaga alienável em separado | vaga_nao_alienavel_em_separado | **construção** — art. 4º § 3º do modelo | — |

## Placar

- Hoje: **3 de 13 por construção** (Cri 1, Sal 5, Sal 8) + 2 parciais pelo checklist (Sal 1 e 2).
- Com a regra "documento obrigatório sem arquivo bloqueia": **5 de 13**.
- Com a leitura de certidões (Sal 6 e 7) e a regra de confrontação (Cri 2): **8 de 13**.
- Com a planilha NBR lida (Cri 3, 4, 5): **11 de 13**.
- Com a leitura da composição nas plantas (Sal 3) e das assinaturas (Sal 4): **13 de 13**.

## Material disponível para testar (pasta `incorporacoes`)

| Caso | Projeto (PDF) | Alvará | Matrícula | Nota | Gabarito |
|---|---|---|---|---|---|
| Salaro | sim — prancha A0, imagem 200 dpi, sem texto | sim | sim | PDF | `salaro.gabarito.json` (composição corrigida pela nota) |
| Cristiane | sim — `CRISTIANE/documentos/projeto-autenticado.pdf` | sim | sim | resumida no PENDENCIAS.md | `cristiane.gabarito.json` (pacote corrigido) |
| Alice | sim — `alice/documentos/projeto-autenticado.pdf`, imagem 200 dpi | sim | sim | registrado sem nota | `alice.gabarito.json` (composição a conferir) |
