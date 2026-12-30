# SPEC — Projeto elétrico no Projetar

Fase Executivo → Elétrico. Código: `src/modules/eletrico.jsx` (cargas, circuitos e a janela) e
`teste-projeto.jsx` (subfase, números na planta, Propriedades). Testes: `node eletrico.test.mjs`.
Normas: resumos em `Claude outputs/Normas NBRs/`.

## Etapas
1. **Cargas e circuitos — feita (30/12/2026).**
2. Dimensionamento: cabo, disjuntor, DR, DPS, queda de tensão, equilíbrio das fases.
3. Eletrodutos na planta: teto e piso em plantas separadas, com os fios de cada trecho.
4. Prancha: quadro de cargas, unifilar, padrão de entrada, legenda.
5. Orçamento: a lista do projeto substitui a estimativa por cômodo.

## Regras da etapa 1
- **Luz:** por cômodo, o maior entre a soma das luminárias e o mínimo da NBR 5410 (100 VA até 6 m², mais 60 VA
  a cada 4 m² inteiros). Até 1.200 VA por circuito; área externa e garagem separadas da casa. *(1.200 VA é critério nosso.)*
- **Tomadas:** um ponto por caixa e por tensão. 600 VA nos três primeiros pontos de cozinha, lavanderia, área gourmet
  e banheiro; 100 VA nos demais. Até 2.000 VA e 10 pontos por circuito em 127 V. *(10 pontos é critério nosso.)*
- **Cozinha, lavanderia e gourmet:** circuitos só de tomadas delas, um por cômodo em 127 V.
- **Circuito próprio:** aparelho acima de 10 A (norma); chuveiro, ar, forno, cooktop, lava e seca, motor do portão,
  carro elétrico e cargas avulsas (prática dos projetos de referência).
- **DR:** marcado onde o resumo da norma exige (banho, cozinha, serviço, garagem, externas).
- **Reserva no quadro:** Tabela 59.
- **Chuveiro:** 7.500 W por padrão, ajustável por obra. Acima de 32 A: eletroduto só dele com 6 mm², ou 10 mm² se dividir.
- **Potência dos aparelhos:** valor usual de catálogo, não da norma; ajusta-se no ponto.

## Dados gravados
`projeto.eletrico` guarda só o que muda do padrão: `chuveiro` ("central"), `chuveiroW`, `carro`, `solar`, `avulsas`,
`circ` (carga → circuito escolhido ou "proprio") e `pot` (carga → VA). Entra no desfazer.

## A conferir no texto oficial antes da etapa 2
NBR 5410: Tabelas 36, 37, 40, 42 e 58; itens 5.3.4, 6.2.7, 6.2.11.1, 6.3.5 e 6.4. CPFL: GED 13.
