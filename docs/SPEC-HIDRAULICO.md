# Hidráulico do Projetar

Etapa Complementares, subfase Hidráulico. Código em `src/modules/hidraulico.jsx`, testes em `hidraulico.test.mjs`.

## O que é
- A rede sai sozinha das louças e dos aparelhos do desenho. Nada é desenhado à mão, e a arquitetura não se edita nessa tela.
- `projeto.hidraulico` guarda só o que mudou do padrão (`HI_PADRAO`). `ativo` liga quando a pessoa abre o Hidráulico pela primeira vez; `orc: false` desliga a lista no orçamento.
- Aquecimento, pressurizador e padrão são as variáveis do orçamento. A janela Cálculo muda essas variáveis; não há cópia delas.

## Água (NBR 5626)
- Caixa → barrilete sobre a laje → coluna de cada cômodo → registro → ramal a 30 cm do piso → ponto.
- Vazão provável: 0,3 × raiz da soma dos pesos. Os pesos são os da edição de 1998 (Tabela A.1); a de 2020 deixa o método livre. Conferir na norma.
- Limites: 3 m/s e 8 kPa por 10 m para escolher o tubo; 10 kPa no ponto; 15 kPa na válvula de descarga (valor da edição de 1998); 400 kPa parada.
- Perda pela fórmula de Fair-Whipple-Hsiao para tubo liso, com comprimento equivalente das conexões.
- Se falta pressão, o cálculo aumenta o tubo que mais perde no caminho do pior ponto. Se ainda faltar, avisa e diz a altura da caixa que resolve.
- Vaso com válvula tem rede própria de 50 mm (SN), com saída só dela na caixa e uma válvula acionada por vez. Com caixa acoplada, entra na rede comum.
- Reservatório: 2 pessoas por dormitório × 150 L (200 L no padrão Alto), no mínimo um dia. O volume pode ser escolhido.

## Esgoto (NBR 8160)
- Ramais pela soma de UHC; caixa sifonada por cômodo; vaso em DN100; ventilação DN50 em banheiro, pia e lavanderia, subindo à cobertura.
- Caixa de gordura por cozinha. Caixas de inspeção em volta da casa, a até 25 m uma da outra, cada uma indo à rua pelo lado mais curto. A rua é o lado do portão.
- Caimento: 2% até DN75 e 1% a partir de DN100.

## Lista e orçamento
- `hiListaMaterial` dá a lista resumida, com os nomes do cadastro de insumos. Metros com 10% de sobra.
- `hiParaOrcamento` escreve `listasDesenho.HIDRAULICA` e `.ESGOTO`. Tubo vai em metros. O preço do cadastro é por barra, e o orçamento divide por 6 (CPVC, por 3): `precoDoTuboNaUnidade`, em `insumos.jsx`. Vale para toda linha de tubo: em metros usa o preço do metro; em unidades, o da barra. O marrom de 20 e o de 50 mm já estão cadastrados por metro.
- Em reforma, ou se falta louça em cômodo molhado, fica a estimativa por cômodo.
- Registros dos cômodos, válvulas, louças e metais continuam na etapa de louças.

## Referências do escritório
Três projetos feitos para o escritório (2023, 2025 e 2026) deram: rede de 50 mm só para válvulas, água quente no lavatório, alturas (válvula 1,10; lavatório e pia 0,60; ducha 0,50; tanque 1,00; máquina 0,80), base da caixa a 70 cm da laje, cores, seta e caimento nos tubos, ventilação na pia, respiro na saída da caixa.

## Pranchas e 3D
- `hidraulico-prancha.jsx` segue o padrão gráfico dos projetos 237 e 307: arquitetura clara, balão dividido (nome e diâmetro) em cada coluna, azul, vermelho, marrom e laranja por rede, número e escala embaixo de cada desenho, faixa azul nas tabelas.
- Folhas: água (plantas e vista 3D), cortes de água com o detalhe da caixa e o material, esgoto (plantas e vista 3D), cortes de esgoto, dimensionamento e notas.
- Um corte por parede com pontos (`hiVistas`), com alturas e distâncias cotadas em vermelho. O número do corte aparece na planta.
- Ramal corre pela parede sem cruzar porta (`hiCaminho`); se não dá, desce ao piso.
- Tubo sai no diâmetro real, com contorno e brilho, e as conexões em branco com a bolsa marcada: `hiNos` acha joelho, tê, luva e ponta, e `hiMalha` desenha em qualquer projeção (planta, corte, vista 3D). O barrilete tem planta própria. Desvio de esgoto a 45° (`hiRota45`).
- `hiTubos` dá os tubos em 3D. A vista 3D do editor mostra a casa transparente com eles, e os botões Água e Esgoto valem ali também.

## Fica para depois
Água pluvial e drenagem, piscina, retorno de água quente, ajuste do caminho à mão.
