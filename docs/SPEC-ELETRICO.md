# SPEC — Projeto elétrico no Projetar

Fase Complementares → Elétrico. Código: `src/modules/eletrico.jsx` (cargas, circuitos e a janela) e
`teste-projeto.jsx` (subfase, números na planta, Propriedades). Testes: `node eletrico.test.mjs`.
Normas: resumos em `Claude outputs/Normas NBRs/`.

## Etapas
1. **Cargas e circuitos — feita (30/12/2026).**
2. **Dimensionamento: cabo, disjuntor, DR, DPS, queda de tensão, fases e entrada — feita (30/12/2026),
   tabelas conferidas no texto oficial da NBR 5410.**
3. **Eletrodutos na planta, fios, curto-circuito e lista de material — feita (30/12/2026).**
4. **Pranchas em PDF — feita (30/12/2026).**
5. **Orçamento: a lista do projeto substitui a estimativa por cômodo — feita (30/12/2026).**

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

## Regras da etapa 2
- **Cabo:** cobre, PVC 70 °C, em eletroduto embutido (método B1), 30 °C. Mínimo de 1,5 mm² na luz e 2,5 mm² no resto.
  Corrente ≤ disjuntor ≤ capacidade do cabo já com o agrupamento.
- **Agrupamento:** 3 circuitos no mesmo eletroduto por padrão (ajustável). Circuito acima
  de 25 A vai em eletroduto só dele. *(critérios nossos)*
- **Queda de tensão:** 4 % no circuito e 5 % desde o medidor. Distância pela planta, com subida e descida, mais 10 %.
  Carga sem posição no desenho: 15 m.
- **Disjuntores:** 10 A na luz, 16 A ou mais no resto, curva C.
- **DR:** um geral de 30 mA; carro elétrico com DR próprio tipo A, ligado antes do geral.
- **DPS:** classe II, 275 V, 20 kA, nas fases e no neutro (como nos projetos de referência).
- **Entrada (GED 13 da CPFL, v. 46.0):** categoria da Tabela 1 em 127/220 V, A e B pela carga instalada (kW), C pela
  demanda (kVA). Até 12 kW monofásica (se não houver 220 V), até 25 kW bifásica, acima trifásica. A categoria sobe se o
  disjuntor não cobrir a corrente do projeto ou o maior circuito. O disjuntor da categoria é o geral da casa.
- **Alimentador:** EPR 90 °C enterrado (método D), cobre, mínimo de 10 mm², queda até 1,5 %.
- **Carga instalada (6.17 e 6.18):** tomadas pela Tabela 2 (área dos cômodos fechados e da garagem; acima de 250 m², as
  do projeto), 100 W de luz por cômodo, chuveiro com no mínimo 6.500 W, um ferro de 1.000 W, aparelhos de cozinha e
  serviço, cooktop, ar, motores e carro.
- **Demanda (6.22):** luz e tomadas pela Tabela 3 (a maior entre a carga mínima e a do projeto); chuveiros e ferro pela 4;
  forno, micro-ondas, lava-louças e secadora pela 6; cooktop pela 7; ar e carro 100 %; motores 1 / 0,9 / 0,8 / 0,7 (10).
  Cargas avulsas entram como motores. *(critério nosso)*
- **Avisos da CPFL:** taxa ao pedir mais fases que o necessário, 38 kVA (ART ou RRT e medição indireta), 75 kW (média
  tensão), energia solar em ligação nova (medição indireta).
- Fontes: NBR 5410 (Tabelas 36, 37, 42 e 58; 5.3.4.1; 6.2.7; 6.3.5); queda em V/A·km do guia da Prysmian (Rev. 9);
  projetos VRZ e Massafera.
- **Não verifica:** a coordenação exata entre DR, DPS e disjuntores (depende do fabricante).

## Regras da etapa 3: eletrodutos e curto-circuito
- **Caminho** (`elRotas`): quadro → luz mais central de cada cômodo (ou uma caixa de passagem) → outras luzes → uma descida
  por posição de parede. Acima de 25 A e portão: direto do quadro. Pavimento de cima: prumada sobre o quadro. Teto a
  2,80 m e 10 % de sobra. Automático, sem edição à mão. *(critérios nossos)*
- **Fios:** fase e neutro por circuito, um terra por tubo (o maior), um retorno por comando, mais dois entre paralelos.
- **Tubo:** Ø20, 25 ou 32 com ocupação de 53 / 31 / 40 % (6.2.11.1), diâmetros de catálogo (cabo 750 V e corrugado).
  Até o agrupamento escolhido em cada tubo. Trecho acima de 15 m, menos 3 m por curva: um tamanho a mais a cada 6 m;
  acabando os tamanhos, avisa para pôr caixa de passagem.
- **Curto máximo no quadro:** da corrente no medidor (`icc`, 10 kA por padrão, a mesma do disjuntor da GED 13) menos o
  cabo de entrada. Escolhe 3, 4,5, 6 ou 10 kA.
- **Curto mínimo na ponta:** 0,8 da tensão, cabo quente (×1,25). Curva C se passar de 10 vezes o disjuntor, B se passar
  de 5; abaixo disso avisa.
- **I²t:** limite do cabo k²·S² com k = 115 (PVC). Se o curto por 10 ms passar dele, mostra o limite a conferir no catálogo.

## Pranchas (`eletrico-prancha.jsx`)
PDF em A1, A2 ou A3: planta de cada pavimento (a da tela, na maior escala que couber), trechos numerados com tubo e fios,
legenda, quadro de cargas, unifilar, entrada, material e notas. Folhas, carimbo e janela são os do estrutural (`epFolhas`,
`EpJanelaPdf`). Antes de desenhar, passa por todos os pavimentos, porque abrir um deles aplica as regras de lançamento.

## Lista de material e orçamento
`elListaMaterial` é uma lista só, para a prancha e para o orçamento: eletrodutos, cabos, caixas, tomadas, interruptores,
placas, luminárias, dados, ar, entrada do medidor ao quadro e proteções, cada item com o nome técnico e o do catálogo de
Insumos. O Projetar grava em `obra.projeto.listasDesenho.ELETRICA` (`elParaOrcamento`), e o orçamento usa no lugar dos kits.
- `elResumoMaterial`: a mesma lista consolidada (cabo por bitola, sem separar fase, neutro, terra e retorno), no
  Quantitativo do Elétrico e na prancha.
- Só vale com quadro, e com luz e tomada em todos os pavimentos (`elFaltaLancar`); senão fica a estimativa e o Projetar
  diz o que falta. Reforma segue pela estimativa. Lista digitada no orçamento e marcada continua mandando.
- *(critérios nossos)* dados e interfone: 8 m de tubulação seca por ponto; fita de 7,2 W/m com fonte de 96 W a 80 %.
- Fora da lista: poste, caixa e aterramento do padrão CPFL, barramento e fitas ou conectores. Mão de obra: quadro de prestadores.

## Dados gravados
`projeto.eletrico` guarda só o que muda do padrão: `chuveiro` ("central"), `chuveiroW`, `carro`, `solar`, `avulsas`,
`circ` (carga → circuito escolhido ou "proprio"), `pot` (carga → VA), `agrup`, `distMed`, `entrada` e `icc`. Entra no desfazer.

## A conferir no texto oficial
GED 13 conferida em 30/12/2026 (exemplos 1 a 4 da norma nos testes). Fora: Lins e Piratininga (380/220 V) e duas unidades
no mesmo terreno. NBR 5410 conferida em 30/12/2026; na etapa 3, 6.2.11.1:
ocupação de 40 % (3 ou mais condutores), 15 m entre caixas menos 3 m por curva, até 3 curvas de 90°.
Falta ler no texto oficial: 5.3.5 (curto-circuito); as fórmulas vieram de material de aula e catálogos.
