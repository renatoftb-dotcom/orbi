# As 13 exigências reais × o que o VICKE pega hoje

Base do protocolo de teste da SPEC (item 7). "Hoje" = estado do código em 08/12/2026 (revisado depois de os quadros da NBR passarem a sair do próprio VICKE, `quadros-nbr.jsx`, e das regras novas no `fcConferir`).
Legenda: **construção** = o gerador de peças já não deixa o erro acontecer;
**regra** = conferência que aponta; **falta** = nada pega ainda.

## Condomínio Cristiane — protocolo 166.340 (28/09/2026)

| # | Exigência | Regra do JSON | Hoje | O que falta / de onde vem o dado |
|---|---|---|---|---|
| 1 | Vaga não identificada dentro da área comum (memorial 1.4.2/2.4.2) | vaga_identificada_na_area_comum | **construção** — o modelo põe a vaga no x.4.2, dentro da área comum | — |
| 2 | Confrontação da frente tem de passar pela área comum | confrontacao_pela_area_comum | **regra** (alerta) — `fcConferir` aponta a unidade cuja confrontação cita a via e não a área comum | — |
| 3 | Vagas no 3.8.2 em vez do 3.8.3 | vagas_no_campo_correto | **construção** + **regra** — os quadros saem do VICKE com `vagas_area_comum` no 3.8.3; sem esse número, o `fcConferir` alerta | — |
| 4 | Colunas 43–47 preenchidas sem unidade sub-rogada | colunas_43_47_vazias | **construção** — `quadros-nbr.jsx` só preenche 43 a 49 com unidade sub-rogada | — |
| 5 | Data em formato americano (Quadro V, f) | formato_data_brasileiro | **construção** — os quadros saem com datas em pt-BR; a ficha tem a regra | — |

## Residencial Salaro — protocolo 166.563 (19/10/2026)

| # | Exigência | Regra do JSON | Hoje | O que falta / de onde vem o dado |
|---|---|---|---|---|
| 1 | Título de propriedade (escritura) | documento_obrigatorio | **regra** (bloqueia no protocolo) — sem o arquivo, "Antes de protocolar, junte…" e achado que bloqueia no diagnóstico | — |
| 2 | Histórico vintenário | documento_obrigatorio | **regra** (bloqueia no protocolo) — idem | — |
| 3 | Composição diverge do projeto (suítes) | composicao_confere_projeto | **falta** | **fase 1**: ler plantas baixas por unidade (por onde abre a porta do banheiro) |
| 4 | Quadro NBR sem assinatura digital dos dois | assinatura_digital_de_ambos | **falta** | ler as assinaturas do PDF do quadro |
| 5 | Faltou o memorial da Residência 7 | (gerador) | **construção** — um memorial por unidade | — |
| 6 | Certidões na denominação antiga (Eireli) | razao_social_atual | **falta** | ler as certidões anexadas e comparar com a razão social atual |
| 7 | Certidões municipais com endereço divergente | endereco_certidoes_municipais | **falta** | ler as certidões e comparar com a matrícula |
| 8 | Convenção: vaga alienável em separado | vaga_nao_alienavel_em_separado | **construção** — art. 4º § 3º do modelo | — |

## Placar

- Hoje: **9 de 13** — 6 por construção (Cri 1, 3, 4, 5; Sal 5, 8) e 3 por regra (Cri 2; Sal 1, 2).
- Com a leitura de certidões (Sal 6 e 7): **11 de 13**.
- Com a leitura da composição nas plantas (Sal 3) e das assinaturas (Sal 4): **13 de 13**.

A partir de agora, toda nota de devolução nova entra pelo chat do imóvel: o VICKE lê as exigências, grava a nota na pasta (com o prazo da prenotação na ficha) e corrige o que dá pelos dados. Cada exigência que nenhuma regra pegou vira candidata a regra nova.

## Material disponível para testar (pasta `incorporacoes`)

| Caso | Projeto (PDF) | Alvará | Matrícula | Nota | Gabarito |
|---|---|---|---|---|---|
| Salaro | sim — prancha A0, imagem 200 dpi, sem texto | sim | sim | PDF | `salaro.gabarito.json` (composição corrigida pela nota) |
| Cristiane | sim — `CRISTIANE/documentos/projeto-autenticado.pdf` | sim | sim | resumida no PENDENCIAS.md | `cristiane.gabarito.json` (pacote corrigido) |
| Alice | sim — `alice/documentos/projeto-autenticado.pdf`, imagem 200 dpi | sim | sim | registrado sem nota | `alice.gabarito.json` (composição a conferir) |
