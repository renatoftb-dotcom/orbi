// Testes puros (node, sem framework) do motor de orçamento de obra.
// Cobre as asserções de prestadores e taxaGestaoObra da §9 da spec
// (docs/SPEC-ORCAMENTO-OBRA.md). Roda com: node orcamento-obra.test.mjs
//
// Não dá pra `import` direto de src/modules/orcamento-obra.jsx (não tem
// export — o combine.js concatena tudo num escopo global de propósito).
// Este teste lê o arquivo fonte e faz `new Function` com as declarações
// necessárias, expondo só o que precisa pra testar.

import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import assert from "assert";

const __dirname = dirname(fileURLToPath(import.meta.url));
const srcCompleto = readFileSync(join(__dirname, "src", "modules", "orcamento-obra.jsx"), "utf-8");

// O arquivo tem JSX na parte de UI (§7), que este harness em Node puro (sem
// Babel) não consegue avaliar via `new Function`. O motor de cálculo é 100%
// JS puro e termina antes do marcador abaixo — cortamos ali.
const marcador = "// UI (§7)";
const idx = srcCompleto.indexOf(marcador);
if (idx === -1) throw new Error(`Marcador "${marcador}" não encontrado em orcamento-obra.jsx`);
const srcSeedComposicoes = readFileSync(join(__dirname, "src", "modules", "composicoes-seed.jsx"), "utf-8");
// COMODOS (medidas por tamanho do orçamento de projetos) vem de shared.jsx — só esse trecho.
const srcShared = readFileSync(join(__dirname, "src", "modules", "shared.jsx"), "utf-8");
const mComodos = srcShared.match(/var COMODOS = \{[\s\S]*?\n\};/);
if (!mComodos) throw new Error("var COMODOS não encontrado em shared.jsx");
// projetoVazio() e camposPreenchidos() moram depois do marcador de UI (são
// usadas pelo formulário), mas são JS puro e o botão de limpar depende delas
// — recorta as duas e junta ao motor.
const recorte = (nome) => {
  const i = srcCompleto.indexOf(`function ${nome}(`);
  if (i === -1) throw new Error(`function ${nome} não encontrada em orcamento-obra.jsx`);
  const fim = srcCompleto.indexOf("\n}", i);
  return srcCompleto.slice(i, fim + 2);
};
const mClassificacao = srcCompleto.match(/const CLASSIFICACAO_OBRA = \[[^\]]*\];/);
if (!mClassificacao) throw new Error("const CLASSIFICACAO_OBRA não encontrada");
// O prazo da obra mora no cronograma; a locação de canteiro depende dele.
const srcCrono = readFileSync(join(__dirname, "src", "modules", "cronograma-obra.jsx"), "utf-8");
const idxCrono = srcCrono.indexOf("// UI — bloco");
const srcCronoSeed = readFileSync(join(__dirname, "src", "modules", "cronograma-seed.jsx"), "utf-8");
const src = mComodos[0] + "\n" + srcCronoSeed + "\n" + srcCrono.slice(0, idxCrono > 0 ? idxCrono : srcCrono.length) + "\n" + srcSeedComposicoes + "\n" + srcCompleto.slice(0, idx)
  + "\n" + recorte("projetoVazio") + "\n" + recorte("projetoParaFormulario")
  + "\n" + mClassificacao[0] + "\n" + recorte("camposPreenchidos");

const modulo = new Function(`
  ${src}
  return {
    PERDA, BARRA_FERRO_MTS, PESOS_FERRO, ORD, TAXAS_PRESTADORES,
    taxaGestaoObra, emitir, precoDoInsumo, cobertura,
    paredesTerreo, pintura, prestadores,
    normalizarProjeto, gerarOrcamentoObra, precificarETotalizar,
    locacaoCanteiro, mesesDeObra, prazoParametricoMeses, gerarCronogramaObra, mesesDaEtapaNoCronograma, normalizarProjeto,
    calcularEsquadria, metrosPorRegra, ESQUADRIAS_ACESSORIOS_PRECOS, precoVendaEsquadriaParams, barrasPalhetas, ESQUADRIAS_CATALOGO,
    vidroEsquadria, acessoriosEsquadria, ESQUADRIAS_FAMILIAS, ESQUADRIAS_ACESSORIOS,
    interpretarListaColada, ETAPAS_PROJETO,
    instalacoesPorAmbiente, composicoesAtivas, COMPOSICOES_SEED, AMBIENTES_TIPOS, PONTOS_ELETRICOS,
    camposPreenchidos, projetoVazio, projetoParaFormulario, agruparPorSubEtapa,
    REFORMA_BLOCOS, blocoDaLinhaReforma, blocosDaReforma,
    demolicoesRemocoes, entulhoDaReforma, execucaoNoExistente, SERVICOS_REFORMA, ITENS_EXISTENTE,
    migrarExistente, medidaExistente, taxaServicoReforma, DRYWALL_CONSUMO,
    padroesDoItem, facesDaPintura, PINTURA_PAREDE, cacambasDaReforma, volumeEntulhoReforma,
    PRESTADORES_OBRA, linhasPrestadores, migrarPrestadores, baseAutomaticaPrestador, totalPrestadores,
    vaosAutomaticos, areaImpermeabilizacao,
    itemDoPrestador, numeroDigitadoBR, textoNumeroBR,
    consumoRevestimento, pisosRevestimentos, pisosPorComodo, revestimentoDoAmbiente, rodapeAlturaCm, perdaPecasPct, FORMATOS_PECA, medirBancada, estimarPelosComodos, vaosAutomaticos, autosPisos, padraoObra, PISOS_GENERICOS, nomeItemKit, comodoConfig, calcularComodo, numMem, contaMem, MEM, teto, autosForros, FORRO_TIPOS,
  };
`)();

const {
  PESOS_FERRO, taxaGestaoObra, paredesTerreo, pintura, prestadores, normalizarProjeto,
} = modulo;

let passou = 0;
let falhou = 0;

function teste(nome, fn) {
  try {
    fn();
    passou++;
    console.log(`  ok  ${nome}`);
  } catch (e) {
    falhou++;
    console.log(`FALHOU  ${nome}`);
    console.log(`        ${e.message}`);
  }
}

function centavos(x) {
  return Math.round(x * 100);
}

function acharItem(out, nome) {
  const item = out.find((i) => i.item === nome);
  assert.ok(item, `linha "${nome}" não foi emitida`);
  return item;
}

function totalDe(item) {
  return item.qtd * item.preco;
}

// ── Caso de referência, §9 da spec ──
const projetoReferencia = {
  tipologia: "Sobrado",
  arquitetura: {
    areaConstruida: 330.86,
    m2ParedesInternas: 282,
    m2ParedesExternas: 553,
  },
  terreo: {
    m2Parede20: 452.05,
    vaoPortasJanelas: 49,
  },
  externa: {
    revestimentoInterno: 186,
    pavimentacao: 215,
    muroDivisa: { comprimento: 78, altura: 2 },
  },
};

const cpReferencia = normalizarProjeto(projetoReferencia);

console.log("\n--- taxaGestaoObra (§9) ---");
teste("200 m² → 550", () => assert.strictEqual(taxaGestaoObra(200), 550));
teste("250 m² → 530", () => assert.strictEqual(taxaGestaoObra(250), 530));
teste("300 m² → 510", () => assert.strictEqual(taxaGestaoObra(300), 510));
teste("350 m² → 490", () => assert.strictEqual(taxaGestaoObra(350), 490));
teste("400 m² → 470", () => assert.strictEqual(taxaGestaoObra(400), 470));
teste("450 m² → 450", () => assert.strictEqual(taxaGestaoObra(450), 450));
teste("500 m² → 430", () => assert.strictEqual(taxaGestaoObra(500), 430));

console.log("\n--- prestadores() — caso de referência (bater ao centavo) ---");
const outPrestadores = [];
prestadores(cpReferencia, outPrestadores);

const casosCentavos = [
  ["Empreiteiro - Casa", 330860.00],
  ["Pintor", 33086.00],
  ["Eletricista", 26468.80],
  ["Encanador", 19851.60],
  ["Gestão Obra", 162121.40],
  ["Empreiteiro - Pavimentação externa", 25800.00],
  ["Empreiteiro - Muro de divisa", 20280.00],
];
// serviço de verba (terraplanagem, instalador de aquecedores) só entra quando indicado
teste("formulário em branco não orça nada: sem cômodos de fábrica, sem gabarito, sem verba (obra nova e reforma)", () => {
  assert.deepStrictEqual(modulo.projetoVazio().ambientes, {});
  for (const tipoObra of ["nova", "reforma"]) {
    const r = modulo.gerarOrcamentoObra({ ...modulo.projetoVazio(), tipoObra, canteiroNovo: false }, null);
    assert.strictEqual((r.itens || []).length, 0, tipoObra + ": " + (r.itens || []).map((x) => x.item).join(", "));
  }
});
teste("Terraplanagem e instalador de aquecedores não entram sozinhos", () => {
  assert.ok(!outPrestadores.some((x) => x.item === "Terraplanagem" || x.item === "Instalador Aquecedores"));
});
teste("Terraplanagem indicada (tique) = R$ 8000.00; aquecedor entra com o aquecimento escolhido", () => {
  const out1 = []; prestadores({ ...cpReferencia, prestadores: { ...(cpReferencia.prestadores || {}), terraplanagem: { incluir: true } } }, out1);
  assert.strictEqual(centavos(totalDe(acharItem(out1, "Terraplanagem"))), centavos(8000));
  const out2 = []; prestadores({ ...cpReferencia, instalacoes: { ...(cpReferencia.instalacoes || {}), aquecimento: "solar" } }, out2);
  assert.ok(out2.some((x) => x.item === "Instalador Aquecedores"));
});

for (const [nome, esperado] of casosCentavos) {
  teste(`${nome} = R$ ${esperado.toFixed(2)}`, () => {
    const item = acharItem(outPrestadores, nome);
    assert.strictEqual(centavos(totalDe(item)), centavos(esperado));
  });
}

console.log("\n--- Barras de ferro (§9) ---");
teste("ceil(804/12 × 1.1) = 74 barras de CA50 8mm, peso 355.2kg", () => {
  const cp = normalizarProjeto({
    arquitetura: {},
    terreo: {},
  });
  cp.ca50_8mmColunaTerreo = 804;
  const out = [];
  paredesTerreo(cp, out);
  const item = acharItem(out, "Aço - Barras de CA50 8.0mm 12mts");
  assert.strictEqual(item.qtd, 74);
  assert.ok(Math.abs(item.qtd * PESOS_FERRO.CA50_8MM - 74 * 0.395 * 12) < 0.01);
});

teste("NBR 7480: o que vier como CA50 5.0 (projeto antigo) entra no CA60 5.0", () => {
  const cp = normalizarProjeto({ arquitetura: {}, terreo: { vigaRespaldo: { CA50_5MM: 60, CA60_5MM: 60 } }, engenharia: { colunasTerreo: { ferro: { CA50_5MM: 120 } } } });
  const out = [];
  paredesTerreo(cp, out);
  assert.ok(!out.some((i) => /CA50 5\.0mm/.test(i.item)), "não sai mais CA50 5.0");
  const c60 = out.filter((i) => i.item === "Aço - Barras de CA60 5.0mm 12mts");
  assert.ok(c60.length >= 1 && c60.some((i) => i.qtd === Math.ceil(120 / 12 * 1.1)), JSON.stringify(c60.map((i) => [i.subEtapa, i.qtd])));
});

teste("peso das barras de 12 m pela massa nominal da NBR 7480:2024", () => {
  const nbr = { CA60_4MM: 0.109, CA50_5MM: 0.154, CA50_6MM: 0.245, CA50_8MM: 0.395, CA50_10MM: 0.617, CA50_12MM: 0.963, CA50_16MM: 1.578, CA50_20MM: 2.466, CA50_25MM: 3.853, CA60_5MM: 0.154 };
  for (const [k, kgm] of Object.entries(nbr)) assert.ok(Math.abs(PESOS_FERRO[k] - kgm * 12) < 0.006, k + " " + PESOS_FERRO[k]);
});

teste("CA50 20 e 25 mm (cálculo estrutural): barras, peso e arame das colunas do térreo", () => {
  const cp = normalizarProjeto({ arquitetura: {}, terreo: {}, engenharia: { colunasTerreo: { ferro: { CA50_20MM: 120, CA50_25MM: 30 } } } });
  const out = [];
  paredesTerreo(cp, out);
  const b20 = acharItem(out, "Aço - Barras de CA50 20.0mm 12mts"), b25 = acharItem(out, "Aço - Barras de CA50 25mm 12mts");
  assert.strictEqual(b20.qtd, Math.ceil(120 / 12 * 1.1)); // 11
  assert.strictEqual(b25.qtd, Math.ceil(30 / 12 * 1.1));  // 3
  assert.ok(Math.abs(PESOS_FERRO.CA50_20MM - 2.466 * 12) < 0.01 && Math.abs(PESOS_FERRO.CA50_25MM - 3.853 * 12) < 0.01);
  const arame = acharItem(out, "Aço - Arame Recozido");
  assert.strictEqual(arame.qtd, Math.ceil((11 * PESOS_FERRO.CA50_20MM + 3 * PESOS_FERRO.CA50_25MM) * 0.06 * 1.1));
});
console.log("\n--- paredesTerreo() — caso de referência ---");
const outParedes = [];
paredesTerreo(cpReferencia, outParedes);
teste("nenhuma linha com qtd = 0", () => {
  for (const item of outParedes) assert.notStrictEqual(item.qtd, 0);
});
console.log(`  (paredesTerreo emitiu ${outParedes.length} linhas com os inputs de referência)`);

console.log("\n--- pintura() — caso de referência ---");
const outPintura = [];
pintura(cpReferencia, outPintura);
console.log(`  (pintura emitiu ${outPintura.length} linhas com os inputs de referência)`);

console.log(`\n--- prestadores() — resumo ---`);
console.log(`  (prestadores emitiu ${outPrestadores.length} linhas com os inputs de referência)`);

console.log("\n--- esquadrias() — catálogo GOLD ---");
const { calcularEsquadria, metrosPorRegra, barrasPalhetas, ESQUADRIAS_CATALOGO, gerarOrcamentoObra, precoDoInsumo,
        vidroEsquadria, acessoriosEsquadria, ESQUADRIAS_FAMILIAS, ESQUADRIAS_ACESSORIOS, ESQUADRIAS_ACESSORIOS_PRECOS } = modulo;
const kgDe = (linhas) => linhas.filter((l) => l.unidade === "Kg").reduce((a, l) => a + l.qtd, 0);

teste("regras de metragem da aba viram metros", () => {
  assert.strictEqual(metrosPorRegra("2 LARGURAS", 1.5, 1.2, 2), 3);
  assert.strictEqual(metrosPorRegra("2 ALTURA", 1.5, 1.2, 2), 2.4);
  assert.strictEqual(metrosPorRegra("1 LARGURAS", 1.5, 1.2, 2), 1.5);
  assert.ok(Math.abs(metrosPorRegra("6 ALTURAS", 1.5, 1.2, 4) - 7.2) < 1e-9);
  assert.ok(Math.abs(metrosPorRegra("2 ALTURAS POR FOLHA", 1.5, 1.2, 3) - 7.2) < 1e-9);
  assert.strictEqual(metrosPorRegra("2 ALTURAS + 2 LARGURAS", 1.5, 1.2, 2), 5.4);
  assert.strictEqual(metrosPorRegra("1 LARGURA E 2 ALTURAS", 1.5, 1.2, 2), 3.9);
  assert.ok(Math.abs(metrosPorRegra("2 ALTURAS MENOS 14 CM", 1.5, 1.2, 2) - 2.12) < 1e-9);
  assert.strictEqual(metrosPorRegra("REGRA INVENTADA", 1.5, 1.2, 2), 0);
});

teste("catálogo GOLD tem os 7 tipos da aba + giro, maxim-ar e fixo do catálogo Alcoa", () => {
  const montadas = new Set(["MAXIM_AR|3", "MAXIM_AR|4", "MAXIM_AR|5", "MAXIM_AR|6", "QUADRO_FIXO|2", "QUADRO_FIXO|3", "QUADRO_FIXO|4", "QUADRO_FIXO|5", "QUADRO_FIXO|6"]);
  const chaves = Object.keys(ESQUADRIAS_CATALOGO.GOLD).filter((c) => !ESQUADRIAS_CATALOGO.GOLD[c].composta && !ESQUADRIAS_CATALOGO.GOLD[c].aproximada && !montadas.has(c) && !(/_PERSIANA/.test(c) && c !== "JANELA_PERSIANA|2")).sort();
  assert.deepStrictEqual(chaves, [
    "JANELA_CORRER|2", "JANELA_CORRER|3", "JANELA_CORRER|4", "JANELA_PERSIANA|2",
    "MAXIM_AR|1", "MAXIM_AR|2", "PORTA_CORRER|2", "PORTA_CORRER|3", "PORTA_CORRER|4",
    "PORTA_GIRO|1", "PORTA_GIRO|2", "QUADRO_FIXO|1",
  ]);
  // toda combinação família×folhas oferecida na UI tem lista na Gold
  for (const f of ESQUADRIAS_FAMILIAS) for (const n of f.folhas) assert.ok(ESQUADRIAS_CATALOGO.GOLD[`${f.id}|${n}`], `${f.id}|${n}`);
  // toda família tem lista de acessórios
  for (const f of ESQUADRIAS_FAMILIAS) assert.ok(ESQUADRIAS_ACESSORIOS[f.id].length > 0, f.id);
});

teste("mais de 4 folhas de correr: cada folha tem dois montantes, tudo tem peso e o preço cresce com as folhas", () => {
  const alt = (l, re) => l.filter((p) => re.test(p.perfil)).reduce((t, p) => t + Number(/^(\d+) ALTURA/.exec(p.regra)[1]), 0);
  for (const linha of ["GOLD", "SUPREMA"]) for (const f of ["PORTA_CORRER", "JANELA_CORRER"]) {
    let antes = 0;
    for (const n of [2, 3, 4, 5, 6, 7, 8]) {
      const l = ESQUADRIAS_CATALOGO[linha][`${f}|${n}`]; assert.strictEqual(alt(l, /^montante lateral|m[ãa]o (de )?amig/i), 2 * n, `${linha} ${f} ${n}`); assert.ok(l.every((p) => p.kgPorMetro > 0));
      const avisos = [], kg = calcularEsquadria({ familia: f, linha, folhas: n, qtd: 1, largura: 8, altura: 2.4 }, avisos).filter((c) => c.unidade === "Kg").reduce((t, c) => t + c.qtd, 0);
      assert.ok(!avisos.some((a) => a.tipo === "esquadria_regra"), JSON.stringify(avisos)); assert.strictEqual(avisos.some((a) => a.tipo === "esquadria_composta"), n > 4);
      if (linha === "GOLD" && n !== 6 && n !== 8) { assert.ok(kg > antes, `${linha} ${f} ${n}: ${kg} <= ${antes}`); antes = kg; }
    }
  }
  for (const linha of ["GOLD", "SUPREMA"]) for (const f of ["MAXIM_AR", "QUADRO_FIXO"]) { const kg = (n) => calcularEsquadria({ familia: f, linha, folhas: n, qtd: 1, largura: 3, altura: 1 }, []).filter((c) => c.unidade === "Kg").reduce((t, c) => t + c.qtd, 0); for (let n = 2; n <= 6; n++) assert.ok(kg(n) > kg(n - 1), `${linha} ${f} ${n}`); }
});

teste("venezianas, persianas e janelas novas: tudo tem regra e peso, avisa que é estimativa, e a veneziana custa mais alumínio e menos vidro que a de vidro", () => {
  const calc = (familia, folhas, linha = "GOLD", L = 1.2, H = 1.2) => { const av = [], l = calcularEsquadria({ familia, linha, folhas, qtd: 1, largura: L, altura: H }, av); return { av, l, kg: l.filter((x) => x.unidade === "Kg").reduce((s, x) => s + x.qtd, 0), vidro: (l.find((x) => x.item === "Vidro 8mm") || { qtd: 0 }).qtd }; };
  for (const f of ESQUADRIAS_FAMILIAS.filter((x) => /VENEZ|ABRIR|BASC|PIVO|GUILH|PORTA_PERS/.test(x.id))) for (const n of f.folhas) for (const linha of f.id === "PORTA_PERSIANA" ? ["GOLD"] : ["GOLD", "SUPREMA"]) { const c = calc(f.id, n, linha, 1.6, 2.1); if (f.id === "PORTA_PERSIANA") { assert.ok(c.kg > 3 && !c.av.some((a) => a.tipo === "esquadria_regra" || a.tipo === "esquadria_sem_catalogo" || a.tipo === "esquadria_montagem")); continue; } assert.ok(c.kg > 3, `${f.id} ${n} ${linha}: ${c.kg}`); assert.ok(!c.av.some((a) => a.tipo === "esquadria_regra" || a.tipo === "esquadria_sem_catalogo"), JSON.stringify(c.av)); assert.ok(c.av.some((a) => a.tipo === "esquadria_montagem"), f.id); }
  for (const linha of ["GOLD", "SUPREMA"]) { const v = calc("JANELA_VENEZIANA", 3, linha), g = calc("JANELA_CORRER", 2, linha); assert.ok(v.kg > g.kg && Math.abs(v.vidro - g.vidro / 2) < 0.02, JSON.stringify([v.kg, g.kg, v.vidro, g.vidro])); assert.ok(calc("JANELA_VENEZIANA", 6, linha, 2).kg > calc("JANELA_VENEZIANA", 3, linha, 2).kg); }
  assert.strictEqual(calc("VENEZIANA_FIXA", 1).vidro, 0); assert.ok(calc("PORTA_PERSIANA", 2, "GOLD", 2, 2.1).kg > calc("PORTA_CORRER", 2, "GOLD", 2, 2.1).kg);
});

teste("persiana integrada: janela e porta-balcão têm a mesma montagem; barras, acessórios e rolo crescem com as folhas, e a palheta tem preço", () => {
  const de = (f, n, L = 3, H = 2.1) => calcularEsquadria({ familia: f, linha: "GOLD", folhas: n, qtd: 1, largura: L, altura: H }, []), cod = (l) => new Set(l.map((x) => x.codigo)), q = (l, k) => l.filter((x) => x.codigo === k).reduce((s, x) => s + x.qtd, 0), kg = (l) => l.filter((x) => x.unidade === "Kg").reduce((s, x) => s + x.qtd, 0);
  const j2 = de("JANELA_PERSIANA", 2), p2 = de("PORTA_PERSIANA", 2); for (const k of ["MN015", "GN038", "GN032", "GN039", "VZC122", "VZP04", "MN055", "GN033", "GN035", "MH006", "CM060"]) assert.ok(Math.abs(q(j2, k) - q(p2, k)) < 0.01 && q(j2, k) > 0, k);
  assert.ok(cod(j2).has("GN008") && cod(p2).has("GN012"));   // folha de janela e folha de porta
  for (const f of ["JANELA_PERSIANA", "PORTA_PERSIANA"]) { for (const n of [3, 4, 5, 7]) { const a = de(f, n === 7 ? 5 : n - 1), b = de(f, n); assert.ok(kg(b) > kg(a), `${f} ${n}: ${kg(b)} <= ${kg(a)}`); assert.ok(q(b, "CAL966") > q(a, "CAL966")); } assert.strictEqual(q(de(f, 2), "NYL743"), 1); assert.strictEqual(q(de(f, 4), "NYL743"), 2); assert.strictEqual(q(de(f, 6), "NYL743"), 3); assert.ok(Math.abs(q(de(f, 4), "MH006") - 2 * q(de(f, 2), "MH006")) < 0.02); }
  const un = (f, n) => de(f, n, 2, 1).filter((x) => x.unidade === "Unidades").reduce((s, x) => s + x.qtd, 0); for (const f of ESQUADRIAS_FAMILIAS) f.folhas.forEach((n, i) => { if (i) assert.ok(un(f.id, n) > un(f.id, f.folhas[i - 1]), `${f.id} ${n}`); });
  for (const k of ["VZC122", "VZP04"]) assert.ok(ESQUADRIAS_ACESSORIOS_PRECOS[k].preco > 0);
});

teste("regra '2 ALTURAS POR FOLHA + 2 LARGURAS' (maxim-ar/baguete)", () => {
  assert.ok(Math.abs(metrosPorRegra("2 ALTURAS POR FOLHA + 2 LARGURAS", 1.5, 1.2, 2) - 7.8) < 1e-9);
});

teste("vidro: correr desconta 14 cm na altura; giro/fixo/maxim-ar usam as cotas de corte do catálogo", () => {
  assert.ok(Math.abs(vidroEsquadria("JANELA_CORRER", 1.5, 1.2, 2).area - 1.5 * 1.06) < 1e-9);
  // porta de giro 1F 0,90×2,10: (0,90−0,205)×(2,10−0,2863)
  assert.ok(Math.abs(vidroEsquadria("PORTA_GIRO", 0.9, 2.1, 1).area - 0.695 * 1.8137) < 1e-9);
  // fixo 1,00×1,00: (1−0,1179)²
  assert.ok(Math.abs(vidroEsquadria("QUADRO_FIXO", 1, 1, 1).area - 0.8821 ** 2) < 1e-9);
  // maxim-ar 2F 1,20×0,60: cada folha (1,20−0,032)/2 − 0,1269, altura 0,60−0,1526
  const mx = vidroEsquadria("MAXIM_AR", 1.2, 0.6, 2);
  assert.ok(Math.abs(mx.area - 2 * ((1.2 - 0.032) / 2 - 0.1269) * (0.6 - 0.1526)) < 1e-9);
});

teste("porta de giro 2 folhas GOLD 1,60×2,10 → alumínio, vidro, 6 dobradiças, 1 fechadura, kit batente central", () => {
  const avisos = [];
  const linhas = calcularEsquadria({ familia: "PORTA_GIRO", linha: "GOLD", folhas: 2, qtd: 1, largura: 1.6, altura: 2.1 }, avisos);
  assert.strictEqual(avisos.length, 0);
  const kg = kgDe(linhas);
  assert.ok(kg > 25 && kg < 35, `kg fora da faixa esperada: ${kg}`);
  assert.ok(linhas.some((l) => l.item.includes("GN053")), "batente central só em 2 folhas");
  assert.strictEqual(linhas.find((l) => l.item.includes("DOB")).qtd, 6);
  assert.strictEqual(linhas.find((l) => l.item.includes("FECH")).qtd, 1);
  assert.strictEqual(linhas.find((l) => l.item.includes("KITGN16")).qtd, 1);
  const vidro = linhas.find((l) => l.item === "Vidro 8mm");
  assert.ok(Math.abs(vidro.qtd - Math.round((1.6 - 0.3735) * (2.1 - 0.2863) * 100) / 100) < 1e-9);
  // 1 folha: sem batente central nem kit
  const uma = calcularEsquadria({ familia: "PORTA_GIRO", linha: "GOLD", folhas: 1, qtd: 1, largura: 0.9, altura: 2.1 }, []);
  assert.ok(!uma.some((l) => l.item.includes("GN053")));
  assert.ok(!uma.some((l) => l.item.includes("KITGN16")));
  assert.strictEqual(uma.find((l) => l.item.includes("DOB")).qtd, 3);
});

teste("maxim-ar 1 folha e quadro fixo GOLD emitem perfis, vidro e acessórios", () => {
  const mx = calcularEsquadria({ familia: "MAXIM_AR", linha: "GOLD", folhas: 1, qtd: 2, largura: 0.8, altura: 0.6 }, []);
  assert.ok(kgDe(mx) > 0);
  assert.strictEqual(mx.find((l) => l.item.includes("BRA832")).qtd, 2);   // 1 par por folha × 2 peças
  assert.strictEqual(mx.find((l) => l.item.includes("FEC1212")).qtd, 2);
  const fx = calcularEsquadria({ familia: "QUADRO_FIXO", linha: "GOLD", folhas: 1, qtd: 1, largura: 1, altura: 1 }, []);
  assert.strictEqual(fx.filter((l) => l.unidade === "Kg").length, 6);
  assert.strictEqual(fx.find((l) => l.item === "Vidro 8mm").qtd, 0.78);
  assert.strictEqual(fx.find((l) => l.item.includes("CHU838")).qtd, 8);  // perímetro 4 m ÷ 0,5
});

teste("acessórios: porta de correr tem fecho com chave 1× e concha nas demais folhas; borracha em metros", () => {
  const a = acessoriosEsquadria("PORTA_CORRER", 2, 2.1, 3);
  assert.strictEqual(a.find((x) => x.codigo === "FEC1208").qtd, 1);
  assert.strictEqual(a.find((x) => x.codigo === "FEC1106").qtd, 2);
  assert.strictEqual(a.find((x) => x.codigo === "KITGN05").qtd, 3);
  const gua = a.find((x) => x.codigo === "GUA006");
  assert.strictEqual(gua.unidade, "Mts");
  assert.ok(gua.qtd > 0);
});

teste("SUPREMA: janela de correr 2 folhas emite com perfis SU-, mais leve que a Gold, e avisa que é aproximada", () => {
  const avisos = [];
  const su = calcularEsquadria({ familia: "JANELA_CORRER", linha: "SUPREMA", folhas: 2, qtd: 1, largura: 1.5, altura: 1.2 }, avisos);
  const au = calcularEsquadria({ familia: "JANELA_CORRER", linha: "GOLD", folhas: 2, qtd: 1, largura: 1.5, altura: 1.2 }, []);
  assert.ok(su.some((l) => l.item.includes("SU-001")));
  assert.ok(kgDe(su) < kgDe(au), `${kgDe(su)} vs ${kgDe(au)}`);
  assert.strictEqual(avisos.filter((a) => a.tipo === "esquadria_linha_aproximada").length, 1);
  // aviso não repete na segunda esquadria da mesma linha
  calcularEsquadria({ familia: "PORTA_CORRER", linha: "SUPREMA", folhas: 2, qtd: 1, largura: 2, altura: 2.1 }, avisos);
  assert.strictEqual(avisos.filter((a) => a.tipo === "esquadria_linha_aproximada").length, 1);
});

teste("janela correr 2 folhas GOLD 1,50×1,20 → ~16,3 kg de alumínio e 1,59 m² de vidro", () => {
  const linhas = calcularEsquadria({ familia: "JANELA_CORRER", linha: "GOLD", folhas: 2, qtd: 1, largura: 1.5, altura: 1.2 }, []);
  const kg = linhas.filter((l) => l.unidade === "Kg").reduce((a, l) => a + l.qtd, 0);
  assert.ok(kg > 16.2 && kg < 16.4, `kg fora da faixa: ${kg}`);
  const vidro = linhas.find((l) => l.item === "Vidro 8mm");
  assert.strictEqual(vidro.qtd, 1.59);
  // RM039: 2 larguras × 0,205 kg/m
  const rm039 = linhas.find((l) => l.item.includes("RM039"));
  assert.strictEqual(rm039.qtd, 0.62);
});

teste("quantidade multiplica tudo", () => {
  const um = calcularEsquadria({ familia: "PORTA_CORRER", linha: "GOLD", folhas: 2, qtd: 1, largura: 2, altura: 2.1 }, []);
  const tres = calcularEsquadria({ familia: "PORTA_CORRER", linha: "GOLD", folhas: 2, qtd: 3, largura: 2, altura: 2.1 }, []);
  const kg1 = um.filter((l) => l.unidade === "Kg").reduce((a, l) => a + l.qtd, 0);
  const kg3 = tres.filter((l) => l.unidade === "Kg").reduce((a, l) => a + l.qtd, 0);
  assert.ok(Math.abs(kg3 - kg1 * 3) < 0.05, `${kg3} vs ${kg1 * 3}`);
});

teste("palhetas da persiana seguem a regra literal da aba", () => {
  // H=1,40 → (1,40−0,14)/0,04 = 31,5 palhetas; L=2 → cega = 31,5×0,2×2/6 = 2,1 barras
  const b = barrasPalhetas(2, 1.4);
  assert.ok(Math.abs(b.cega - 2.1) < 1e-9);
  assert.ok(Math.abs(b.ventilada - (31.5 * 2 / 6 - 2.1)) < 1e-9);
});

teste("tipo sem lista na linha (persiana integrada SUPREMA) não emite e avisa", () => {
  const avisos = [];
  const linhas = calcularEsquadria({ familia: "JANELA_PERSIANA", linha: "SUPREMA", folhas: 2, qtd: 1, largura: 1.5, altura: 1.2 }, avisos);
  assert.strictEqual(linhas.length, 0);
  assert.strictEqual(avisos.length, 1);
  assert.ok(avisos[0].mensagem.includes("SUPREMA"));
});

teste("esquadria sem medida não emite nada", () => {
  assert.strictEqual(calcularEsquadria({ familia: "JANELA_CORRER", linha: "GOLD", folhas: 2, qtd: 1, largura: 0, altura: 1.2 }, []).length, 0);
});

teste("gerarOrcamentoObra emite etapa Esquadrias na ordem 17 e repassa avisos", () => {
  const r = gerarOrcamentoObra({ tipologia: "Térrea", esquadrias: [
    { familia: "JANELA_CORRER", linha: "GOLD", folhas: 2, qtd: 1, largura: 1.5, altura: 1.2 },
    { familia: "JANELA_PERSIANA", linha: "SUPREMA", folhas: 2, qtd: 1, largura: 1.5, altura: 1.2 },
  ] }, { materiais: [] });
  const esq = r.itens.filter((i) => i.etapa === "Esquadrias");
  // uma linha por esquadria; persiana integrada Suprema sem lista → nada
  assert.strictEqual(esq.length, 1);
  assert.ok(esq.every((i) => i.ordem === 17 && i.tipo === "Acabamento" && i.unidade === "Unidades"));
  assert.strictEqual(esq[0].item, "Janela de correr 2 folhas · Gold · 1,50 × 1,20 m");
  // composição guardada no item: 12 perfis + vidro + acessórios
  assert.strictEqual(esq[0].composicao.length, 12 + 1 + ESQUADRIAS_ACESSORIOS.JANELA_CORRER.length);
  assert.ok(r.avisos.some((a) => a.tipo === "esquadria_sem_catalogo"), "aviso do tipo sem lista");
  assert.ok(r.avisos.some((a) => a.tipo === "esquadria_componente_sem_preco"), "sem catálogo de insumos → acessórios sem preço");
});

teste("preço fechado da esquadria = alumínio × R$ 39,80/kg + vidro × R$ 166,63/m² + acessórios, e a quantidade multiplica", () => {
  const um = gerarOrcamentoObra({ tipologia: "Térrea", esquadrias: [
    { familia: "PORTA_GIRO", linha: "GOLD", folhas: 2, qtd: 1, largura: 1.6, altura: 2.1 },
  ] }, { materiais: [] }).itens.find((i) => i.etapa === "Esquadrias");
  // sem catálogo de insumos: alumínio e vidro pela referência do VBA, acessórios pela referência pesquisada (out/2026)
  const ref = modulo.ESQUADRIAS_ACESSORIOS_PRECOS;
  const esperado = um.composicao.reduce((a, c) => a + c.qtd * (c.unidade === "Kg" ? 39.8 : c.item === "Vidro 8mm" ? 166.63 : ref[c.codigo].preco), 0);
  assert.ok(!um.composicao.some((c) => c.fonte === "sem_preco"), "porta de giro: todo acessório tem referência");
  assert.ok(um.composicao.filter((c) => c.codigo && ref[c.codigo]).every((c) => c.fonte === "referencia" && c.ref));
  assert.strictEqual(um.confianca, "modulo");
  // material = soma da composição; o preço da linha é o de venda da serralheria
  assert.ok(Math.abs(um.formacaoPreco.material - esperado) < 0.02, `${um.formacaoPreco.material} vs ${esperado}`);
  assert.ok(um.formacaoPreco.material > 1400 && um.formacaoPreco.material < 2200, `material fora da faixa: ${um.formacaoPreco.material}`);
  assert.strictEqual(um.preco, um.formacaoPreco.preco);
  // sem perda, fabricação, instalação, impostos, despesas e lucro: preço = material
  const zero = { perdaAluminioPct: 0, maoObraKg: 0, instalacaoPct: 0, impostosPct: 0, despesasPct: 0, lucroPct: 0 };
  const so = gerarOrcamentoObra({ tipologia: "Térrea", esquadriasPreco: zero, esquadrias: [{ familia: "PORTA_GIRO", linha: "GOLD", folhas: 2, qtd: 1, largura: 1.6, altura: 2.1 }] }, { materiais: [] }).itens.find((i) => i.etapa === "Esquadrias");
  assert.ok(Math.abs(so.preco - esperado) < 0.02, `${so.preco} vs ${esperado}`);
  // a memória abre cada componente com quantidade × preço e a fonte
  assert.ok(um.memoria.some((x) => x.rotulo && /DOB - Dobradiça/.test(x.rotulo) && /× R\$ 36,85 — referência/.test(x.fonte)));
  // porta de correr: kit de roldana = 2 roldanas por folha (R$ 31,00)
  const pc = gerarOrcamentoObra({ tipologia: "Térrea", esquadrias: [{ familia: "PORTA_CORRER", linha: "GOLD", folhas: 2, qtd: 1, largura: 2, altura: 2.1 }] }, { materiais: [] }).itens.find((i) => i.etapa === "Esquadrias");
  assert.strictEqual(pc.composicao.find((c) => c.codigo === "KITGN05").total, 62);
  const tres = gerarOrcamentoObra({ tipologia: "Térrea", esquadrias: [
    { familia: "PORTA_GIRO", linha: "GOLD", folhas: 2, qtd: 3, largura: 1.6, altura: 2.1 },
  ] }, { materiais: [] }).itens.find((i) => i.etapa === "Esquadrias");
  assert.strictEqual(tres.qtd, 3);
  assert.strictEqual(tres.preco, um.preco);
  assert.ok(Math.abs(tres.total - um.preco * 3) < 0.01);
});

console.log("\n--- precificação pelo catálogo de Insumos ---");
teste("sem catálogo, todo item entra com preço 0, semPreco e aviso; qualidade resume", () => {
  const r = gerarOrcamentoObra(projetoReferencia, { materiais: [] });
  assert.ok(r.itens.length > 20);
  const materiais = r.itens.filter((i) => i.tipo !== "Prestadores de serviços" && i.etapa !== "Esquadrias");
  assert.ok(materiais.every((i) => i.preco === 0 && i.semPreco === true && i.total === 0));
  assert.strictEqual(r.qualidade.semPreco.length, materiais.length);
  assert.ok(r.avisos.some((a) => a.tipo === "sem_preco"));
  // prestadores continuam com a taxa do VBA
  const ped = r.itens.find((i) => i.item === "Empreiteiro - Casa");
  assert.strictEqual(ped.preco, 1000);
  assert.strictEqual(ped.confianca, "modulo");
});

teste("precoDoInsumo devolve null sem catálogo (nunca R$ 1)", () => {
  const r = precoDoInsumo("Cimento CP II 50kg", { materiais: [] });
  assert.strictEqual(r.preco, null);
});

console.log("\n--- itens do projeto de engenharia ---");
const { interpretarListaColada, ETAPAS_PROJETO } = modulo;
teste("colar lista: 'nome ; qtd ; unidade', 'nome<TAB>qtd', '12 x nome' e linha sem número", () => {
  const l = interpretarListaColada("PVC - Esgoto - Tubo 100mm ; 12\nElétrica - Cabo Flex Cobre 2.5mm\t300\tMts\n8 x PVC - Esgoto - Joelho 90° 100mm\nCaixa d'água 1000L\n\n");
  assert.strictEqual(l.length, 4);
  assert.deepStrictEqual(l[0], { nome: "PVC - Esgoto - Tubo 100mm", qtd: 12, unidade: "" });
  assert.deepStrictEqual(l[1], { nome: "Elétrica - Cabo Flex Cobre 2.5mm", qtd: 300, unidade: "Mts" });
  assert.deepStrictEqual(l[2], { nome: "PVC - Esgoto - Joelho 90° 100mm", qtd: 8, unidade: "" });
  assert.deepStrictEqual(l[3], { nome: "Caixa d'água 1000L", qtd: 1, unidade: "" });
});

teste("itens do projeto entram na etapa escolhida; sem catálogo ficam sem preço e avisados", () => {
  const r = gerarOrcamentoObra({ tipologia: "Térrea", itensProjeto: [
    { etapa: "ESGOTO", nome: "PVC - Esgoto - Tubo 100mm", qtd: 12 },
    { etapa: "LOUCAS", nome: "Louça - Bacia com caixa acoplada", qtd: 3, unidade: "Unidades" },
    { etapa: "ESGOTO", nome: "sem quantidade", qtd: 0 },
  ] }, { materiais: [] });
  const esg = r.itens.filter((i) => i.etapa === "Esgoto e pluvial");
  assert.strictEqual(esg.length, 1);
  assert.strictEqual(esg[0].qtd, 12);
  assert.strictEqual(esg[0].tipo, "Bruto");
  assert.strictEqual(esg[0].ordem, ETAPAS_PROJETO.find((e) => e.id === "ESGOTO").ordem);
  assert.ok(esg[0].semPreco);
  const lou = r.itens.find((i) => i.etapa === "Louças e metais");
  assert.strictEqual(lou.tipo, "Acabamento");
  assert.strictEqual(lou.unidade, "Unidades");
  assert.ok(r.qualidade.semPreco.includes("PVC - Esgoto - Tubo 100mm"));
});

console.log("\n--- instalações por ambiente (kits) ---");
const { instalacoesPorAmbiente, composicoesAtivas, COMPOSICOES_SEED, AMBIENTES_TIPOS, PONTOS_ELETRICOS } = modulo;

teste("todo tipo de ambiente aponta para kits que existem; todo ponto elétrico tem kit", () => {
  for (const t of AMBIENTES_TIPOS) for (const disc of Object.keys(t.kits)) for (const id of t.kits[disc]) {
    assert.ok(COMPOSICOES_SEED[id], `${t.id} → ${id}`);
    assert.strictEqual(COMPOSICOES_SEED[id].disciplina, disc, `${id} disciplina`);
  }
  for (const p of PONTOS_ELETRICOS) assert.ok(COMPOSICOES_SEED[p.kit], p.kit);
  for (const [id, k] of Object.entries(COMPOSICOES_SEED)) for (const it of k.itens) assert.ok(it.nome && it.qtd > 0 && it.unidade, `${id}: ${JSON.stringify(it)}`);
});

teste("casa com 2 suítes, 1 lavabo, cozinha, lavanderia e 3 dormitórios gera kits somados por item, portas e circuitos", () => {
  const r = gerarOrcamentoObra({ tipologia: "Térrea", ambientes: { banheiroSuite: 2, lavabo: 1, cozinha: 1, lavanderia: 1, dormitorio: 3, salaEstar: 1 },
    instalacoes: { padrao: "Médio", aquecimento: "nenhum", pressurizador: false } }, { materiais: [] });
  const est = r.itens.filter((i) => i.subEtapa === "Estimativa por ambientes");
  assert.ok(est.length > 40, `poucos itens: ${est.length}`);
  // cada item aparece uma vez por disciplina (somado entre ambientes)
  const chaves = est.map((i) => i.etapa + "|" + i.item);
  assert.strictEqual(new Set(chaves).size, chaves.length);
  // sanitários: 2 suítes + 1 lavabo = 3
  assert.strictEqual(est.find((i) => i.item === "Louças - Sanitário padrão Médio").qtd, 3);
  // registros gaveta: 2 por suíte, lavabo, cozinha e lavanderia = 10
  assert.strictEqual(est.find((i) => i.item === "Metal - Hidráulica - Base Registro Gaveta 3/4").qtd, 10);
  // portas: 2 suítes + lavabo (WC) + 3 dormitórios + lavanderia (interna) = 7 folhas, 21 dobradiças
  assert.strictEqual(est.find((i) => i.item === "Portas Internas Comum").qtd, 7);
  assert.strictEqual(est.find((i) => i.item === "Fechaduras - Dobradiças- STAM").qtd, 21);
  // sem aquecimento → nada de CPVC
  assert.ok(!est.some((i) => /CPVC/.test(i.item)));
  // pontos: tomadas gerais = 2×2 + 1 + 4 + 2 + 3×4 + 5 = 24 → 4 disjuntores 20A + 2 das tomadas específicas… (aqui só o de circuito geral)
  const dj20 = est.find((i) => i.item === "Elétrica - Disjuntor Unipolar 20A - 10kA");
  assert.ok(dj20.qtd >= 4, `disjuntores 20A: ${dj20.qtd}`);
  // NBR 5410: cozinha e lavanderia em circuitos só delas (2); demais 21 tomadas / 4.600 VA → 4;
  // + 9 tomadas específicas (circuito próprio cada) = 15. DR de 30 mA no quadro.
  assert.strictEqual(dj20.qtd, 15, `disjuntores 20A: ${dj20.qtd}`);
  assert.strictEqual(est.find((i) => i.item === "Elétrica - Interruptor DR Tetrapolar 63A 30mA").qtd, 1);
  // NBR 5626: 3 dormitórios → 6 pessoas × 150 L = 900 L → caixa de 1.000 L com boia
  assert.strictEqual(est.find((i) => i.item === "PVC - Hidráulica - Caixa d'agua convencional 1000 L").qtd, 1);
  assert.strictEqual(est.find((i) => i.item === "PVC - Hidráulica - Boia Caixa D'agua").qtd, 1);
  // NBR 8160: ventilação DN 50 por grupo com bacia (2 WCs + lavabo) e caixa de gordura por cozinha
  assert.strictEqual(est.find((i) => i.item === "PVC -  Esgoto - Terminal de ventilação 50mm").qtd, 3);
  assert.strictEqual(est.find((i) => i.item === "PVC - Esgoto - Caixas Gordura 30cm").qtd, 1);
  assert.strictEqual(est.find((i) => i.item === "Elétrica - Disjuntor Bipolar 40A - 10kA").qtd, 2); // 2 chuveiros
  assert.ok(est.every((i) => i.ordem >= 18 && i.ordem <= 24));
  assert.ok(est.some((i) => i.etapa === "Portas internas" && i.tipo === "Acabamento"));
});

teste("NBR 16264: pontos de rede (tubulação seca) e de TV por cômodo, sem banheiro", () => {
  const est = gerarOrcamentoObra({ tipologia: "Térrea", ambientes: { dormitorio: 3, wc: 2, salaTV: 1 }, instalacoes: { padrao: "Médio", aquecimento: "nenhum" } }, { materiais: [] })
    .itens.filter((i) => i.subEtapa === "Estimativa por ambientes");
  const q = (nome) => (est.find((i) => i.item === nome) || { qtd: 0 }).qtd;
  // rede: 3 dormitórios × 2 + sala 2 = 8 placas cegas; TV: 3 + 1 = 4 tomadas TV/SAT; banheiros não entram
  assert.strictEqual(q("Elétrica - Interruptores e placas - Placa cega"), 8);
  assert.strictEqual(q("Elétrica - Interruptores e placas - Tomada TV/SAT 2x4"), 4);
  assert.strictEqual(q("Elétrica - Cabo Coaxial 75OHM"), 40);
});

teste("NBR 9575: banheiros com chuveiro impermeabilizados no piso e 20 cm de subida", () => {
  const r = gerarOrcamentoObra({ tipologia: "Térrea", ambientes: { wc: 2, lavabo: 1 }, instalacoes: { padrao: "Médio", aquecimento: "nenhum" } }, { materiais: [] });
  const it = r.itens.find((i) => i.etapa === "Impermeabilização de áreas molhadas");
  assert.ok(it && it.item === "Impermeabilizantes - Vedatop 18KG" && it.qtd >= 2, JSON.stringify(it && [it.item, it.qtd]));
  // lavabo (sem chuveiro) não entra; a área vai também para o impermeabilizador
  assert.ok(modulo.areaImpermeabilizacao({ ambientes: { wc: 2, lavabo: 1 } }).banheiros > 10);
});
teste("NBR 15575-3: área de serviço é área molhada e entra na impermeabilização; cozinha (molhável) não", () => {
  const so = (amb) => modulo.areaImpermeabilizacao({ ambientes: amb }).banheiros;
  assert.ok(so({ lavanderia: 1 }) > 0);
  assert.strictEqual(so({ cozinha: 1, lavabo: 1 }), 0);
});

teste("NBR 15569: aquecimento solar dimensionado pelos moradores, o conjunto vale como mínimo", () => {
  const solar = (dorm) => gerarOrcamentoObra({ tipologia: "Térrea", ambientes: { dormitorio: dorm, wc: 1, cozinha: 1 }, instalacoes: { padrao: "Médio", aquecimento: "solar" } }, { materiais: [] })
    .itens.filter((i) => i.subEtapa === "Estimativa por ambientes");
  const q = (est, nome) => (est.find((i) => i.item === nome) || { qtd: 0 }).qtd;
  // 2 dormitórios = 4 pessoas: 408 L/dia, 306 L de reservatório, ~4,7 m² → o conjunto (3 coletores, 1 boiler) basta
  let est = solar(2);
  assert.strictEqual(q(est, "Aquecedor - Coletor Solares Casa"), 3);
  assert.strictEqual(q(est, "Equipamentos e Sistemas - Boiler Baixa Pressão 500 L"), 1);
  // 4 dormitórios = 8 pessoas: 816 L/dia, 612 L → 2 boilers; ~9,4 m² → 5 coletores
  est = solar(4);
  assert.strictEqual(q(est, "Aquecedor - Coletor Solares Casa"), 5);
  assert.strictEqual(q(est, "Equipamentos e Sistemas - Boiler Baixa Pressão 500 L"), 2);
});

teste("padrão Alto troca os kits _ALTO; aquecimento solar e pressurizador entram por obra", () => {
  const r = gerarOrcamentoObra({ tipologia: "Térrea", ambientes: { banheiroSuite: 1 },
    instalacoes: { padrao: "Alto", aquecimento: "solar", pressurizador: true } }, { materiais: [] });
  const est = r.itens.filter((i) => i.subEtapa === "Estimativa por ambientes");
  assert.ok(est.some((i) => i.item === "Metal - Sifão Metálico"));
  assert.ok(!est.some((i) => i.item === "Metal - Sifão Flexível"));
  assert.ok(est.some((i) => i.item === "Portas Internas Sincol Sólida"));
  assert.ok(est.some((i) => i.item === "Equipamentos e Sistemas - Boiler Pressurizado 500 L"));
  assert.ok(est.some((i) => i.item === "Equipamentos e Sistemas - Pressurizador Casa"));
  assert.ok(est.some((i) => /CPVC -Tubo 22mm/.test(i.item)), "água quente do banheiro com aquecimento");
});

teste("disciplina marcada 'do projeto' sai da estimativa por kits; sem ambientes não emite nada", () => {
  const r = gerarOrcamentoObra({ tipologia: "Térrea", ambientes: { banheiroSuite: 1, cozinha: 1 },
    instalacoes: { padrao: "Médio", aquecimento: "nenhum", doProjeto: { HIDRAULICA: true, ELETRICA: true } } }, { materiais: [] });
  const est = r.itens.filter((i) => i.subEtapa === "Estimativa por ambientes");
  assert.ok(!est.some((i) => i.etapa === "Hidráulica (água fria e quente)"));
  assert.ok(!est.some((i) => i.etapa === "Elétrica e iluminação"));
  assert.ok(est.some((i) => i.etapa === "Esgoto e pluvial"));
  assert.ok(est.some((i) => i.etapa === "Louças e metais"));
  const vazio = gerarOrcamentoObra({ tipologia: "Térrea", ambientes: {}, instalacoes: { aquecimento: "solar" } }, { materiais: [] });
  assert.strictEqual(vazio.itens.filter((i) => i.subEtapa === "Estimativa por ambientes").length, 0);
});

teste("kit editado pelo escritório (data.escritorio.composicoes) vence a semente", () => {
  const data = { materiais: [], escritorio: { composicoes: { kits: { LOUCAS_LAVABO: { itens: [{ nome: "Louças - Sanitário", qtd: 1, unidade: "Unidades" }, { nome: "Item do escritório", qtd: 2, unidade: "Unidades" }] } },
    ambientes: { lavabo: { pontos: { tomadaGeral: 3 } } } } } };
  const kits = composicoesAtivas(data);
  assert.strictEqual(kits.LOUCAS_LAVABO.itens.length, 2);
  assert.ok(kits.LOUCAS_LAVABO.editado);
  assert.ok(!kits.LOUCAS_BANHEIRO.editado);
  const r = gerarOrcamentoObra({ tipologia: "Térrea", ambientes: { lavabo: 2 }, instalacoes: { padrao: "Médio", aquecimento: "nenhum" } }, data);
  const est = r.itens.filter((i) => i.subEtapa === "Estimativa por ambientes");
  assert.strictEqual(est.find((i) => i.item === "Item do escritório").qtd, 4);
  // 3 tomadas gerais por lavabo × 2 = 6 → 6 tomadas 10A
  assert.strictEqual(est.find((i) => /Tomada hexagonal.*10A/.test(i.item)).qtd, 6);
});

teste("águas pluviais pela NBR 10844: condutores DN 100 e calha mínima na memória", () => {
  const cp = normalizarProjeto({ tipologia: "Térrea", cobertura: [{ tipo: "Telha Barro Portuguesa", comprimento: 10, largura: 8, aguas: 2, inclinacao: 0.30 }] });
  const out = [];
  modulo.cobertura(cp, out);
  // 10 × 8 × (1 + 0,30/2) = 92 m²; 150 × 92 / 60 = 230 L/min → 2 condutores (um por água), 115 L/min por saída → calha de 100 mm
  const tubo = out.find((i) => i.subEtapa === "Calha" && i.item === "PVC -  Esgoto – Tubo 100mm");
  assert.ok(tubo && Math.abs(tubo.qtd - 6.6) < 1e-9, JSON.stringify(tubo && tubo.qtd));
  assert.strictEqual(out.find((i) => i.subEtapa === "Calha" && /Curva 45° Longa 100mm/.test(i.item)).qtd, 2);
  const calha = out.find((i) => i.item === "Telhado - Calha");
  assert.ok(JSON.stringify(calha.memoria).includes("no mínimo 100 mm"), JSON.stringify(calha.memoria).slice(0, 300));
});

teste("inclinação do telhado: 0,35 e 35 (digitado como %) dão o mesmo resultado", () => {
  const a = normalizarProjeto({ tipologia: "Térrea", cobertura: [{ tipo: "Telha Barro Portuguesa", comprimento: 10, largura: 8, aguas: 2, inclinacao: 0.35 }] });
  const b = normalizarProjeto({ tipologia: "Térrea", cobertura: [{ tipo: "Telha Barro Portuguesa", comprimento: 10, largura: 8, aguas: 2, inclinacao: 35 }] });
  assert.strictEqual(a.coberturas[0].inclinacao, 0.35);
  assert.strictEqual(b.coberturas[0].inclinacao, 0.35);
});


console.log("\n--- bloco Geral: tipo de obra, padrão e piscina ---");
teste("padrão Altíssimo/Alto → kits Alto; MCMV/Baixo/Médio → Médio; reforma registrada", () => {
  assert.strictEqual(normalizarProjeto({ padrao: "Altíssimo" }).instalacoes.padrao, "Alto");
  assert.strictEqual(normalizarProjeto({ padrao: "Alto" }).instalacoes.padrao, "Alto");
  assert.strictEqual(normalizarProjeto({ padrao: "MCMV" }).instalacoes.padrao, "Médio");
  assert.strictEqual(normalizarProjeto({ padrao: "Baixo" }).padrao, "Baixo");
  assert.strictEqual(normalizarProjeto({ tipoObra: "reforma" }).tipoObra, "reforma");
  assert.strictEqual(normalizarProjeto({}).tipoObra, "nova");
  // projeto antigo: instalacoes.padrao Alto vira padrão Alto
  assert.strictEqual(normalizarProjeto({ instalacoes: { padrao: "Alto" } }).padrao, "Alto");
});
teste("sem piscina: dados da piscina são ignorados e os prestadores da piscina não entram", () => {
  const base = { ...projetoReferencia, piscina: { areaConstruida: 32, profundidade: 1.4, paredesM2Total: 40, concreto: { contrapiso: 5 } } };
  const com = gerarOrcamentoObra({ ...base, temPiscina: true }, { materiais: [] });
  const sem = gerarOrcamentoObra({ ...base, temPiscina: false }, { materiais: [] });
  assert.ok(com.itens.some((i) => i.item === "Empreiteiro - Piscina"));
  assert.ok(com.itens.some((i) => i.item === "Instalador Equip. Piscina"));
  assert.ok(com.itens.some((i) => i.etapa === "Piscina"));
  assert.ok(!sem.itens.some((i) => i.item === "Empreiteiro - Piscina" || i.item === "Instalador Equip. Piscina" || i.etapa === "Piscina"));
  // projeto antigo sem o campo: tem piscina se havia área digitada
  assert.strictEqual(normalizarProjeto(base).temPiscina, true);
  assert.strictEqual(normalizarProjeto(projetoReferencia).temPiscina, false);
});


console.log("\n--- pisos e revestimentos ---");
teste("consumos por formato (fabricantes): argamassa pela peça e colagem, rejunte (C+L)/(C×L)×J×E×1,58, clip a cada 30 cm de junta", () => {
  const g = modulo.consumoRevestimento("60x60", false, 0);
  // 60x60: dupla colagem, dentes 8 mm, 8 kg/m²; rejunte 3,333 m/m² × 2 mm × 10 mm × 1,58 = 0,105; clips 3,333 ÷ 0,30 = 11,1/m²
  assert.strictEqual(g.argamassa, "AC3"); assert.strictEqual(g.argamassaKg, 8); assert.strictEqual(g.colagem, "dupla"); assert.strictEqual(g.juntaMm, 2);
  assert.ok(Math.abs(g.rejunteKg - 0.105) < 0.001); assert.ok(Math.abs(g.clipsM2 - 11.111) < 0.01); assert.strictEqual(g.cruzetasM2, 0);
  const a = modulo.consumoRevestimento("10x20", false, 0);
  // azulejo 10x20: colagem simples, dentes 6 mm, 4 kg/m²; rejunte 15 m/m² × 2 mm × 8 mm × 1,58 = 0,379; cruzeta por peça (50/m²)
  assert.strictEqual(a.argamassa, "AC2"); assert.strictEqual(a.argamassaKg, 4); assert.strictEqual(a.colagem, "simples");
  assert.ok(Math.abs(a.rejunteKg - 0.379) < 0.001); assert.ok(Math.abs(a.cruzetasM2 - 50) < 0.01); assert.strictEqual(a.clipsM2, 0);
  assert.strictEqual(modulo.consumoRevestimento("30x60", false, 0).argamassaKg, 8);    // 1.800 cm² > 900: dupla colagem
  assert.strictEqual(modulo.consumoRevestimento("20x20", false, 0).argamassaKg, 4);
  assert.strictEqual(modulo.consumoRevestimento("45x45", true, 0).argamassaKg, 8);     // externo: dupla
  const g12 = modulo.consumoRevestimento("120x120", false, 0);
  assert.strictEqual(g12.argamassaKg, 10); assert.ok(Math.abs(g12.clipsM2 - 5.556) < 0.01); // 1,667 m/m² ÷ 0,30
  assert.ok(modulo.consumoRevestimento("45x90", false, 0).nivelador, "lado de 90 cm leva nivelador");
  assert.strictEqual(modulo.consumoRevestimento("45x45", true, 0).argamassa, "AC3"); // externo sempre AC-III
  assert.strictEqual(modulo.consumoRevestimento("30x60", false, 4).juntaMm, 4);
});
teste("módulo: genérico pelo padrão, produto do projeto vence, consumíveis somados", () => {
  const proj = { tipologia: "Térrea", padrao: "Alto", arquitetura: { areaConstruida: 150 }, pisos: { pisoInterno: { m2: 100 }, revestimentoInterno: { m2: 50, formato: "10x20", produto: "Pisos e revestimentos - REVESTIMENTO BRANCO 10X20" }, rodapeM: 48, soleirasM: 10 } };
  const r = gerarOrcamentoObra(proj, { materiais: [] });
  const it = r.itens.filter((i) => i.etapa === "Pisos e revestimentos");
  const achar = (nome) => it.find((i) => i.item === nome);
  assert.strictEqual(achar("Piso - Porcelanato padrão Alto").qtd, 120.52);           // (100 + rodapé 48 × 0,10) × 1,15 (perda de peças)
  assert.strictEqual(achar("Pisos e revestimentos - REVESTIMENTO BRANCO 10X20").qtd, 57.5); // 50 × 1,15
  assert.ok(!achar("Revestimento - Porcelanato parede padrão Alto"));
  // AC3: piso 104,8 m² (90x90, dupla colagem 10 kg) + soleiras 1,5 m² × 8 = 1.060 kg → /20 × 1,1 = 58,3 → 59
  assert.strictEqual(achar("Argamassa AC 3 GF - 20kg").qtd, 59);
  // AC2: azulejo 50 × 4 (colagem simples, dentes 6 mm) = 200 kg → 11
  assert.strictEqual(achar("Argamassa AC 2 - 20kg").qtd, 11);
  assert.ok(!achar("RODAPE POLIESTIRENO 15CM"));                                      // rodapé é recorte do piso
  assert.strictEqual(achar("Soleira padrão Alto").qtd, 1.65);                        // 10 × 0,15 × 1,1 — pedra pelo padrão da obra
  assert.ok(achar("Rejunte - 5kg").qtd >= 6);
  assert.ok(achar("Pisos e revestimentos - Espaçador").qtd > 0 && achar("Pisos e revestimentos - Cunha Niveladora").qtd > 0);
  assert.ok(achar("Pisos e revestimentos - Espaçador Cruzeta").qtd > 0);
  assert.strictEqual(achar("Salva Piso 1,00m x 25mts").qtd, 5);                      // 104,8/25 × 1,1 = 4,6 → 5
  assert.ok(achar("Disco Porcelanato").qtd >= 1);
  // revestimento interno desconta da pintura (mesmo campo de antes)
  assert.strictEqual(normalizarProjeto(proj).revestimentoInterno, 50);
});
teste("padrão Baixo usa cerâmica; rodapé soma no m² do piso; sem m² nada é emitido", () => {
  const r = gerarOrcamentoObra({ tipologia: "Térrea", padrao: "Baixo", arquitetura: { areaConstruida: 60 }, pisos: { pisoInterno: { m2: 50, produto: "" }, rodapeM: 30 } }, { materiais: [] });
  const it = r.itens.filter((i) => i.etapa === "Pisos e revestimentos");
  const ceram = it.filter((i) => i.item === "Piso - Cerâmica padrão Baixo");
  assert.strictEqual(ceram.length, 1);
  assert.strictEqual(ceram[0].qtd, 60.95); // (50 + 30 × 0,10) × 1,15
  assert.ok(!it.some((i) => i.item === "RODAPE POLIESTIRENO 15CM"));
  // área construída preenche o piso interno sozinha; sem área nem cômodos, nada
  const auto = gerarOrcamentoObra({ tipologia: "Térrea", arquitetura: { areaConstruida: 60 } }, { materiais: [] });
  assert.strictEqual(auto.itens.find((i) => i.subEtapa === "Piso interno").qtd, 69); // 60 × 1,15
  const vazio = gerarOrcamentoObra({ tipologia: "Térrea", arquitetura: {} }, { materiais: [] });
  assert.ok(!vazio.itens.some((i) => i.etapa === "Pisos e revestimentos"));
});

teste("bancada: tampo + saia + fundo + sapatas em m² de pedra; uma linha por bancada, com a medição na composição", () => {
  const m = modulo.medirBancada({ comprimento: 3, profundidade: 0.6, saiaCm: 5, fundoCm: 10, sapatas: 2, sapataCm: 10 });
  assert.deepStrictEqual(m, { tampo: 1.8, saia: 0.15, fundo: 0.3, sapatas: 0.12, total: 2.37 });
  const r = gerarOrcamentoObra({ tipologia: "Térrea", arquitetura: { areaConstruida: 100 }, pisos: { bancadasM2: 9, bancadas: [
    { nome: "Cozinha", comprimento: 3, profundidade: 0.6, saiaCm: 5, fundoCm: 10, sapatas: 2, sapataCm: 10 },
    { nome: "Banheiro", comprimento: 1.2, profundidade: 0.5, saiaCm: 5, fundoCm: 10, sapatas: 0, sapataCm: 10, produto: "Soleiras Preto São Gabriel" },
    { nome: "vazia", comprimento: 0, profundidade: 0.6, saiaCm: 5, fundoCm: 10, sapatas: 2, sapataCm: 10 },
  ] } }, { materiais: [] });
  const b = r.itens.filter((i) => i.etapa === "Pisos e revestimentos" && i.subEtapa === "Bancadas");
  assert.strictEqual(b.length, 2); // uma linha por pedra
  assert.strictEqual(b[0].item, "Granito padrão Médio"); assert.strictEqual(b[0].qtd, 2.37);
  assert.strictEqual(b[0].composicao[0].bancada, "Cozinha"); assert.strictEqual(b[0].composicao[0].sapatas, 0.12);
  assert.strictEqual(b[1].item, "Soleiras Preto São Gabriel"); assert.strictEqual(b[1].qtd, 0.78); // 0,6 + 0,06 + 0,12
  // duas bancadas na mesma pedra somam numa linha só
  const r2 = gerarOrcamentoObra({ tipologia: "Térrea", arquitetura: { areaConstruida: 100 }, pisos: { bancadas: [{ nome: "A", comprimento: 2, profundidade: 0.6, saiaCm: 5, fundoCm: 10, sapatas: 2, sapataCm: 10 }, { nome: "B", comprimento: 1, profundidade: 0.5, saiaCm: 5, fundoCm: 10, sapatas: 2, sapataCm: 10 }] } }, { materiais: [] });
  const g = r2.itens.filter((i) => i.subEtapa === "Bancadas");
  assert.strictEqual(g.length, 1); assert.strictEqual(g[0].composicao.length, 2); assert.strictEqual(g[0].qtd, 1.62 + 0.75);
});

teste("estimativa pelos cômodos (tamanho Médio): piso, revestimento, rodapé, soleiras e bancadas", () => {
  const est = modulo.estimarPelosComodos({ tamanhoComodos: "Médio", ambientes: { banheiroSuite: 2, cozinha: 1, dormitorio: 3 }, esquadrias: [{ familia: "JANELA_CORRER", qtd: 4, largura: 1.5 }] });
  // WC Médio 3×1,4 (×2), Cozinha 4×3, Dormitório 3×4 (×3)
  assert.strictEqual(est.pisoInterno, 56.4);
  assert.strictEqual(est.revestimentoInterno, 83.4);   // pé-direito 2,80: 2×(8,8×2,8−1,68) + (14×2,8−1,68)
  assert.strictEqual(est.rodapeM, 39.6);               // 3×(14−0,8)
  assert.strictEqual(est.soleirasM, 10.8);             // 6 portas × 0,8 + 4 janelas × 1,5
  assert.strictEqual(est.bancadas.length, 3);
  // bancada = fração da parede mais comprida: cozinha 100% de 4 m → 4; WC 50% de 3 m → 1,5
  assert.deepStrictEqual(est.bancadas.map((b) => [b.nome, b.comprimento, b.profundidade]), [["Cozinha", 4, 0.6], ["WC 1", 1.5, 0.5], ["WC 2", 1.5, 0.5]]);
  // cômodo editado: banheiro 4 × 2, meia parede, bancada 100% × 0,6
  const ed = modulo.estimarPelosComodos({ tamanhoComodos: "Médio", ambientes: { banheiroSocial: 1 }, comodosCfg: { banheiroSocial: { L: 4, W: 2, revestir: "meia", bancadaFracao: 1, bancadaProfundidade: 0.6 } } });
  assert.strictEqual(ed.pisoInterno, 8); assert.strictEqual(ed.revestimentoInterno, 18); // 12 × 1,5
  assert.deepStrictEqual(ed.bancadas.map((b) => [b.comprimento, b.profundidade]), [[4, 0.6]]);
  // saia, fundo e sapatas entram na bancada automática e são editáveis por cômodo
  const r0 = gerarOrcamentoObra({ tipologia: "Térrea", arquitetura: { areaConstruida: 80 }, tamanhoComodos: "Médio", ambientes: { cozinha: 1 } }, { materiais: [] });
  const g0 = r0.itens.find((i) => i.subEtapa === "Bancadas");
  assert.deepStrictEqual([g0.composicao[0].tampo, g0.composicao[0].saia, g0.composicao[0].fundo, g0.composicao[0].sapatas], [2.4, 0.2, 0.4, 0.12]);
  assert.strictEqual(g0.qtd, 3.12);
  const r1 = gerarOrcamentoObra({ tipologia: "Térrea", arquitetura: { areaConstruida: 80 }, tamanhoComodos: "Médio", ambientes: { cozinha: 1 }, comodosCfg: { cozinha: { saiaCm: 10, fundoCm: 15, sapatas: 3, sapataCm: 12 } } }, { materiais: [] });
  const g1 = r1.itens.find((i) => i.subEtapa === "Bancadas");
  assert.deepStrictEqual([g1.composicao[0].saia, g1.composicao[0].fundo, g1.composicao[0].sapatas], [0.4, 0.6, 0.22]); // 4×0,10; 4×0,15; 3×0,6×0,12
  // sem nada digitado, revestimento e bancadas do orçamento vêm dos cômodos
  const cp = normalizarProjeto({ tamanhoComodos: "Médio", ambientes: { cozinha: 1 } });
  assert.strictEqual(cp.revestimentoInterno, 37.5);
  // ids antigos migram (banheiroSuite/banheiroSocial → wc, salaEstar → salaTV)
  const mig = normalizarProjeto({ ambientes: { banheiroSuite: 2, banheiroSocial: 1, salaEstar: 1 } }).ambientes;
  assert.strictEqual(mig.wc, 3); assert.strictEqual(mig.salaTV, 1); assert.ok(!("banheiroSuite" in mig));
  assert.strictEqual(cp.pisos.bancadas.length, 1); assert.strictEqual(cp.pisos.bancadas[0].comprimento, 4);
  const r = gerarOrcamentoObra({ tipologia: "Térrea", arquitetura: { areaConstruida: 80 }, tamanhoComodos: "Médio", ambientes: { cozinha: 1 } }, { materiais: [] });
  assert.ok(r.itens.some((i) => i.subEtapa === "Bancadas" && i.item === "Granito padrão Médio" && i.qtd > 0));
  assert.ok(r.itens.some((i) => i.subEtapa === "Revestimento interno"));
  const g = modulo.estimarPelosComodos({ tamanhoComodos: "Grande", ambientes: { cozinha: 1 } });
  assert.strictEqual(g.pisoInterno, 24); // 6×4
  assert.strictEqual(modulo.estimarPelosComodos({}).detalhes.length, 0);
  // WC Suítes usa as medidas do WC; WC Suíte Master um tamanho acima (Médio → Grande 3,5 × 2)
  const wcs = modulo.estimarPelosComodos({ tamanhoComodos: "Médio", ambientes: { wcSuite: 1, wcSuiteMaster: 1 } });
  assert.deepStrictEqual(wcs.detalhes.map((d) => [d.nome, d.L, d.W]), [["WC Suíte Master", 3.5, 2], ["WC Suítes", 3, 1.4]]);
  assert.strictEqual(normalizarProjeto({ tamanhoComodos: "Compacta" }).tamanhoComodos, "Compacta");
  assert.strictEqual(normalizarProjeto({}).tamanhoComodos, "Médio");
});

teste("vãos automáticos: portas internas 0,80 (1 verga) + esquadrias (janela 2 vergas, porta externa 1); rodapé pelo perímetro; soleiras pelo vão das esquadrias", () => {
  const proj = { tipologia: "Térrea", arquitetura: { areaConstruida: 120 }, terreo: { perimetroParedes: 90, m2Parede20: 300 },
    ambientes: { dormitorio: 3, wc: 2, cozinha: 1 }, // 3 + 2 portas (cozinha sem porta)
    esquadrias: [{ familia: "JANELA_CORRER", qtd: 4, largura: 1.5 }, { familia: "PORTA_CORRER", qtd: 1, largura: 2.4 }] };
  const v = modulo.vaosAutomaticos(proj);
  assert.strictEqual(v.portasInternas, 5);
  assert.strictEqual(v.metrosVergas, 5 * 0.8 + 2.4 + 2 * 6); // 18,4
  assert.strictEqual(v.vaoEquivalente, 9.2);
  const cp = normalizarProjeto(proj);
  assert.strictEqual(cp.vaoPortasJanelasTerreo, 9.2);
  const au = modulo.autosPisos(proj);
  // com cômodos: piso = áreas internas (3 dorm. 3×4 + 2 WC 3×1,4 + cozinha 4×3); rodapé só nos dormitórios: 3 × (14 − 0,8)
  assert.strictEqual(au.pisoInterno, 56.4);
  assert.strictEqual(au.rodapeM, 39.6);
  assert.strictEqual(au.soleirasM, 10);    // esquadrias 6 + 2,4 + soleira só nas portas dos 2 WCs (2 × 0,80)
  assert.deepStrictEqual([au.soleirasPartes.esquadrias, au.soleirasPartes.wc], [8.4, 1.6]);
  assert.strictEqual(cp.pisos.rodapeM, 39.6); assert.strictEqual(cp.pisos.soleirasM, 10); assert.strictEqual(cp.pisos.pisoInterno.m2, 56.4);
  // sem cômodos: área construída e perímetro das paredes menos as portas
  const semComodos = { ...proj, ambientes: {}, portasDesenho: { interna: 5, banheiro: 0 } };
  assert.strictEqual(modulo.autosPisos(semComodos).pisoInterno, 120);
  assert.strictEqual(modulo.autosPisos(semComodos).rodapeM, 86);      // 90 − 5 × 0,8
  // digitado vence o automático; projeto antigo sem cômodos/esquadrias mantém o vão digitado
  assert.strictEqual(normalizarProjeto({ ...proj, pisos: { rodapeM: 50 } }).pisos.rodapeM, 50);
  assert.strictEqual(normalizarProjeto({ tipologia: "Térrea", terreo: { vaoPortasJanelas: 49 } }).vaoPortasJanelasTerreo, 49);
  // sobrado reparte pelo m² de parede
  const sob = normalizarProjeto({ ...proj, tipologia: "Sobrado", pav1: { m2Parede20: 100, perimetroParedes: 30 } });
  assert.strictEqual(sob.vaoPortasJanelasTerreo, 6.9); assert.strictEqual(sob.pav1.vaoPortasJanelas, 2.3);
  assert.strictEqual(modulo.autosPisos({ ...semComodos, tipologia: "Sobrado", pav1: { perimetroParedes: 30 } }).rodapeM, 116);
  // piso externo em branco = área da pavimentação externa; digitado vence
  assert.strictEqual(modulo.autosPisos({ ...proj, externa: { pavimentacao: 45.5 } }).pisoExterno, 45.5);
  assert.strictEqual(normalizarProjeto({ ...proj, externa: { pavimentacao: 45.5 } }).pisos.pisoExterno.m2, 45.5);
  assert.strictEqual(normalizarProjeto({ ...proj, externa: { pavimentacao: 45.5 }, pisos: { pisoExterno: { m2: 30 } } }).pisos.pisoExterno.m2, 30);
  assert.strictEqual(au.pisoExterno, 0);
});

teste("padrão da obra: tela e motor usam a mesma regra; genérico do padrão Médio nunca é porcelanato Alto", () => {
  assert.strictEqual(modulo.padraoObra({}), "Médio");
  assert.strictEqual(modulo.padraoObra({ instalacoes: { padrao: "Alto" } }), "Alto");
  assert.strictEqual(modulo.padraoObra({ padrao: "Médio", instalacoes: { padrao: "Alto" } }), "Médio");
  assert.strictEqual(normalizarProjeto({ padrao: "Médio", instalacoes: { padrao: "Alto" } }).padrao, "Médio");
  for (const sup of Object.keys(modulo.PISOS_GENERICOS)) assert.ok(!/Alto|Altíssimo/.test(modulo.PISOS_GENERICOS[sup]["Médio"]), sup);
  const cp = normalizarProjeto({ padrao: "Médio", arquitetura: { areaConstruida: 100 }, pisos: { revestimentoExterno: { m2: 40 } } });
  const out = []; modulo.pisosRevestimentos(cp, out);
  assert.ok(out.some((l) => l.item === "Piso - Porcelanato padrão Médio"));
  assert.ok(out.some((l) => l.item === "Revestimento - Porcelanato parede padrão Médio"));
  assert.ok(!out.some((l) => /padrão Alt/.test(l.item)));
  // granito e soleira acompanham o padrão da obra; produto digitado vence
  const alt = normalizarProjeto({ padrao: "Altíssimo", arquitetura: { areaConstruida: 100 }, pisos: { soleirasM: 10, bancadas: [{ nome: "Cozinha", comprimento: 2, profundidade: 0.6, saiaCm: 5, fundoCm: 10, sapatas: 2, sapataCm: 10 }] } });
  const o2 = []; modulo.pisosRevestimentos(alt, o2);
  assert.ok(o2.some((l) => l.subEtapa === "Bancadas" && l.item === "Granito padrão Altíssimo"));
  assert.ok(o2.some((l) => l.subEtapa === "Soleiras e peitoris" && l.item === "Soleira padrão Altíssimo"));
  const dig = normalizarProjeto({ padrao: "MCMV", arquitetura: { areaConstruida: 100 }, pisos: { soleirasM: 10, soleirasProduto: "Minha pedra" } });
  const o3 = []; modulo.pisosRevestimentos(dig, o3);
  assert.ok(o3.some((l) => l.subEtapa === "Soleiras e peitoris" && l.item === "Minha pedra"));
});

teste("louças e metais pelo padrão da obra: abaixo de Alto é misturador, Alto/Altíssimo monocomando", () => {
  const itens = (padrao) => gerarOrcamentoObra({ tipologia: "Térrea", padrao, arquitetura: { areaConstruida: 100 }, ambientes: { wc: 1, cozinha: 1 } }, { materiais: [] }).itens.filter((i) => i.subEtapa === "Estimativa por ambientes").map((i) => i.item);
  const mcmv = itens("MCMV"), alt = itens("Altíssimo"), medio = itens("Médio");
  assert.ok(mcmv.includes("Louças - Sanitário padrão MCMV") && mcmv.includes("Metal - Torneira Lavatório padrão MCMV") && mcmv.includes("Metal - Torneira Cozinha e Lazer padrão MCMV"));
  assert.ok(mcmv.includes("Metal - Hidráulica - Base Misturador Chuveiro 3/4") && mcmv.includes("Metal - Acabamento Misturador Chuveiro padrão MCMV"));
  assert.ok(!mcmv.some((n) => /Monocomando/.test(n)));
  assert.ok(medio.includes("Metal - Acabamento Misturador Chuveiro padrão Médio") && !medio.some((n) => /Monocomando/.test(n)));
  assert.ok(alt.includes("Louças - Sanitário padrão Altíssimo") && alt.includes("Metal - Acabamento Monocomando Chuveiro padrão Altíssimo") && alt.includes("Metal - Hidráulica - Base Registro Monocomando Chuveiro 3/4"));
  assert.ok(!alt.some((n) => /Misturador/.test(n)));
  assert.ok(!alt.some((n) => /\{padr/.test(n)) && !mcmv.some((n) => /\{padr/.test(n)));
  assert.strictEqual(modulo.nomeItemKit("Louças - Cuba padrão {padrão}", "Alto"), "Louças - Cuba padrão Alto");
});

teste("memória de cálculo: instalações pré obra e fundação, com o último passo batendo com a quantidade", () => {
  // substituição automática dos números na fórmula (nomes maiores primeiro)
  assert.strictEqual(modulo.contaMem("perímetro × 2 ÷ 3", [["perímetro", 48]]), "48 × 2 ÷ 3");
  assert.strictEqual(modulo.contaMem("gabarito ÷ 3 × 1,20", [["gabarito", 42.5]]), "42,5 ÷ 3 × 1,20");
  assert.strictEqual(modulo.numMem(1234.5678), "1.234,568");

  const proj = {
    tipologia: "Térrea", arquitetura: { areaConstruida: 120, gabarito: 60 },
    terreo: { perimetroParedes: 48, m2Parede20: 100 },
    engenharia: { fundacao: { qtdEstacas: 20, profEstacas: 4, resistenciaConcreto: "Concreto - FCK25",
      ferro: { baldrames: { CA50_8MM: 600, CA50_5MM: 300 }, estacas: { CA50_8MM: 240 } },
      concreto: { estacas: 3, baldrames: 5 } } },
  };
  const r = gerarOrcamentoObra(proj, { materiais: [] });
  const etapas = ["Instalações pré obra e projetos", "Marcação obra", "Fundação"];
  const itens = r.itens.filter((i) => etapas.includes(i.etapa));
  assert.ok(itens.length > 20, `poucos itens: ${itens.length}`);
  // toda linha dessas duas etapas tem memória
  const sem = itens.filter((i) => !i.memoria || !i.memoria.length).map((i) => i.item);
  assert.deepStrictEqual(sem, []);
  // e o último passo com número é exatamente a quantidade que foi para a tabela
  for (const i of itens) {
    const passos = i.memoria.filter((x) => x.tipo !== "nota");
    if (!passos.length) continue; // item de canteiro: só a explicação
    assert.strictEqual(passos[passos.length - 1].valor, modulo.numMem(i.qtd), `${i.item}: memória termina em ${passos[passos.length - 1].valor}, tabela diz ${modulo.numMem(i.qtd)}`);
  }
  const achar = (nome, etapa) => itens.find((i) => i.item === nome && (!etapa || i.etapa === etapa));
  // gabarito 60 m → tábuas ceil(60 ÷ 3 × 1,2) = 24
  const tab = achar("Madeira Caixaria - Tábuas de 10cm x 3mts");
  assert.strictEqual(tab.qtd, 24);
  assert.strictEqual(tab.memoria.find((x) => x.tipo === "dado").valor, "60");
  assert.ok(tab.memoria.some((x) => x.conta === "60 ÷ 3 × 1,20"));
  // ferro 8 mm: 600 (baldrames) + 240 (estacas) = 840 m → 840 ÷ 12 × 1,1 = 77 barras
  const aco = achar("Aço - Barras de CA50 8.0mm 12mts");
  assert.strictEqual(aco.qtd, 77);
  assert.ok(aco.memoria.some((x) => x.formula === "estacas + baldrames" && x.conta === "240 + 600" && x.valor === "840"));
  // concreto: (3 + 5) × 1,1 = 8,8 → 9 m³, com a resistência escolhida no nome
  const conc = achar("Concreto - FCK25");
  assert.strictEqual(conc.qtd, 9);
  assert.ok(conc.memoria.some((x) => x.tipo === "teto" && x.conta === "8,8 → 9"));
  // perfuração usa 1,15 e não arredonda
  assert.strictEqual(achar("Maquinário - Perfuração").qtd, 92); // 20 × 4 × 1,15
  // item de canteiro tem só a explicação, sem conta
  const poste = achar("Elétrica - Poste Padrão - Trifásica C3");
  // o poste ganhou o motivo de estar ali (canteiro novo) e termina na qtd
  assert.deepStrictEqual(poste.memoria.map((x) => x.tipo), ["nota", "nota", "conta"]);
  assert.ok(poste.memoria.some((x) => /canteiro novo/i.test(x.texto || "")));
  // a memória não é gravada com o orçamento: quem grava tira o campo
  assert.ok(!("memoria" in JSON.parse(JSON.stringify({ ...poste, memoria: undefined }))));
});

teste("forros: um por pavimento com a área da laje, tipos diferentes e material de fixação somado", () => {
  const sobrado = { tipologia: "Sobrado", arquitetura: { areaConstruida: 260, m2ParedesTotal: 400, perimetroParedes: 100 },
    terreo: { areaLoje: 130 }, pav1: { areaLoje: 120 }, ambientes: { cozinha: 1, wc: 2, dormitorio: 3, salaTV: 1 } };
  // automático: dois forros, cada um com a área da sua laje
  assert.deepStrictEqual(modulo.autosForros(sobrado).map((f) => [f.pavimento, f.area]), [["Térreo", 130], ["Pav. 1", 120]]);
  assert.deepStrictEqual(modulo.autosForros({ tipologia: "Térrea", terreo: { areaLoje: 90 } }).map((f) => [f.pavimento, f.area]), [["Forro da casa", 90]]);
  assert.deepStrictEqual(modulo.autosForros({ tipologia: "Térrea", terreo: {} }), []); // sem laje, sem forro

  const r = gerarOrcamentoObra(sobrado, { materiais: [] });
  const f = r.itens.filter((i) => i.etapa === "Forros");
  assert.strictEqual(f.find((i) => i.subEtapa === "Térreo").qtd, 143); // 130 × 1,1
  assert.strictEqual(f.find((i) => i.subEtapa === "Pav. 1").qtd, 132); // 120 × 1,1
  assert.ok(f.every((i) => i.ordem === 26));
  // consumíveis somados entre os dois trechos, numa linha só por material
  const perfil = f.find((i) => i.item === "Gesso - PERFIL F530 X 3,00m");
  assert.strictEqual(perfil.subEtapa, "Fixação e acabamento");
  assert.strictEqual(perfil.qtd, modulo.teto(250 * (2.2 / 3) * 1.1));
  assert.ok(f.some((i) => i.item === "Gesso - Tabica 3mts")); // borda pelo perímetro dos cômodos

  // tipos diferentes por trecho: gesso embaixo, madeira em cima
  const misto = gerarOrcamentoObra({ ...sobrado, forros: [
    { pavimento: "Térreo", tipo: "gessoAcartonado", area: 130 },
    { pavimento: "Pav. 1", tipo: "madeira", area: 120 },
  ] }, { materiais: [] }).itens.filter((i) => i.etapa === "Forros");
  assert.ok(misto.some((i) => i.subEtapa === "Térreo" && i.item === "Gesso - Drywall"));
  assert.ok(misto.some((i) => i.subEtapa === "Pav. 1" && i.item === "Forro - Forro Pinus 3mts"));
  assert.ok(misto.some((i) => i.item === "Forro - Sarrafo 5cm Cedrinho")); // barroteamento da madeira
  assert.ok(misto.some((i) => i.item === "Forro - Meia Cana Pinus"));      // borda da madeira
  assert.ok(misto.some((i) => i.item === "Gesso - Tabica 3mts"));          // borda do gesso
  // PVC e os quatro tipos disponíveis
  assert.deepStrictEqual(modulo.FORRO_TIPOS.map((t) => t.id), ["gessoAcartonado", "gessoPlaca", "madeira", "pvc"]);
  const pvc = gerarOrcamentoObra({ ...sobrado, forros: [{ pavimento: "Térreo", tipo: "pvc", area: 100 }] }, { materiais: [] });
  assert.strictEqual(pvc.itens.find((i) => i.etapa === "Forros" && i.subEtapa === "Térreo").item, "Forro - PVC");
  // sem laje lançada, nenhuma linha de forro
  assert.ok(!gerarOrcamentoObra({ tipologia: "Térrea", arquitetura: { areaConstruida: 100 } }, { materiais: [] }).itens.some((i) => i.etapa === "Forros"));
});

teste("ponto de ar condicionado por cômodo e prestador Instalador AR", () => {
  const r = gerarOrcamentoObra({ tipologia: "Térrea", arquitetura: { areaConstruida: 200 },
    ambientes: { dormitorio: 2, suite: 1, suiteMaster: 1, living: 1, salaTV: 1, areaLazer: 1, cozinha: 1, wc: 1 },
    prestadores: { instaladorAr: 6000 } }, { materiais: [] });
  // 1 ponto em cada: 2 dormitórios + suíte + suíte master + living + sala TV + área de lazer = 7
  const ponto = r.itens.find((i) => i.item === "Elétrica - Ponto de ar condicionado (infra + instalação)");
  assert.strictEqual(ponto.qtd, 7);
  assert.strictEqual(ponto.etapa, "Elétrica e iluminação");
  // cozinha e WC não levam ponto de ar
  const so = gerarOrcamentoObra({ tipologia: "Térrea", arquitetura: { areaConstruida: 60 }, ambientes: { cozinha: 1, wc: 2 } }, { materiais: [] });
  assert.ok(!so.itens.some((i) => /ar condicionado/i.test(i.item)));
  // o Instalador AR, que o VBA nunca emitia, entra no quadro de prestadores
  // como verba fechada (é o que o cadastro diz: baseCalculo "fixo"). O valor
  // do formato antigo vira o preço da verba, preservando o total.
  const inst = r.itens.find((i) => i.item === "Instalador AR");
  assert.strictEqual(inst.total, 6000);
  assert.strictEqual(inst.qtd, 1);
  assert.strictEqual(inst.unidade, "Unidades");
});

teste("correções das heranças do VBA: pav. 1 (área, paredes 50%, tábuas de 30, CA60 4,2), rótulo da telha e pedra do contrapiso externo", () => {
  // rateio 50/50 entre pavimentos a partir do bloco Geral
  const base = { tipologia: "Sobrado", arquitetura: { areaConstruida: 260, m2ParedesTotal: 400, perimetroParedes: 100 }, terreo: { areaLoje: 130 } };
  const cp = normalizarProjeto(base);
  assert.strictEqual(cp.m2Paredes20Terreo, 200);
  assert.strictEqual(cp.pav1.m2Parede20, 200);
  assert.strictEqual(cp.perimetroParedesTerreo, 50);
  assert.strictEqual(cp.pav1.perimetroParedes, 50);
  assert.strictEqual(cp.pav1.area, 130); // área construída do pav. 1 = laje do térreo
  // digitado vence o rateio
  const dig = normalizarProjeto({ ...base, pav1: { m2Parede20: 150, perimetroParedes: 60, area: 110 } });
  assert.strictEqual(dig.pav1.m2Parede20, 150);
  assert.strictEqual(dig.pav1.perimetroParedes, 60);
  assert.strictEqual(dig.pav1.area, 110);
  // térrea não é rateada: o pavimento recebe o total do Geral
  const terrea = normalizarProjeto({ tipologia: "Térrea", arquitetura: { m2ParedesTotal: 300, perimetroParedes: 48 } });
  assert.strictEqual(terrea.m2Paredes20Terreo, 300);
  assert.strictEqual(terrea.perimetroParedesTerreo, 48);

  // massiamento do pav. 1 usa a área do pav. 1 (o VBA usava a do térreo)
  const massi = gerarOrcamentoObra({ ...base, pav1: { area: 100, areaLoje: 100 } }, { materiais: [] })
    .itens.find((i) => i.etapa === "Contrapiso Interno Pav 1" && i.item === "Sacos de cimento 50kg");
  assert.strictEqual(massi.qtd, 33); // 100 × 0,05 × 0,25 × 1200 ÷ 50 × 1,1 = 33

  // colunas de 30 cm do pav. 1 deixam de ficar sem fôrma; ferro de 4,2 mm deixa de sumir
  const eng = gerarOrcamentoObra({ ...base, engenharia: { colunasPav1: { "25": 4, "30": 3, ferro: { CA60_4MM: 240 } } } }, { materiais: [] })
    .itens.filter((i) => i.subEtapa === "Supra estrutura Pav 1");
  assert.strictEqual(eng.find((i) => i.item === "Madeira Caixaria - Tábuas de 30cm x 3mts").qtd, 15); // (4+3) colunas
  assert.strictEqual(eng.find((i) => i.item === "Aço - Barras de CA60 4.2mm 12mts").qtd, 22); // 240 ÷ 12 × 1,1
  assert.ok(eng.length > 0); // e a sub-etapa deixou de se chamar "Pav. Térreo"

  // telha: cada linha com o nome da sua própria telha (o VBA trocava o rótulo do 1º slot)
  const telhas = gerarOrcamentoObra({ tipologia: "Térrea", arquitetura: { areaConstruida: 120 },
    cobertura: [{ tipo: "Telha Fibrocimento 6mm", comprimento: 6, largura: 4, aguas: 2, inclinacao: 0.15 },
                { tipo: "Telha Barro Portuguesa", comprimento: 12, largura: 10, aguas: 4, inclinacao: 0.3 }] }, { materiais: [] })
    .itens.filter((i) => i.etapa === "Cobertura" && i.subEtapa === "Telhas");
  assert.ok(telhas.some((i) => i.item === "Telha Barro Portuguesa" && i.qtd > 1000));
  assert.ok(telhas.some((i) => i.item === "Telha Fibrocimento 6mm"));
  assert.ok(!telhas.some((i) => i.item === "Cumeeira Telha Fibrocimento 6mm" && i.qtd > 100));

  // pedra do contrapiso externo passa a arredondar como todas as outras
  const ext = gerarOrcamentoObra({ tipologia: "Térrea", arquitetura: { areaConstruida: 120 }, externa: { pavimentacao: 80, perimetroPavimentacao: 40 } }, { materiais: [] })
    .itens.find((i) => i.etapa === "Contrapisos Externos" && i.item === "Pedra");
  assert.strictEqual(ext.qtd, 9); // 80 × 0,10 × 1,10 = 8,8 → 9
});

teste("arredondamento ignora o ruído de ponto flutuante (150 × 40 × 1,10 = 6.600 tijolos, não 6.601)", () => {
  const r = gerarOrcamentoObra({ tipologia: "Térrea", arquitetura: { areaConstruida: 120, areaTerreo: 120 }, terreo: { m2Parede20: 150, perimetroParedes: 48 } }, { materiais: [] });
  const tijolo = r.itens.find((i) => i.item === "Cerâmicas - Tijolo - Bloco  6 Furos");
  assert.strictEqual(tijolo.qtd, 6600); // em JS, 150 * 40 * 1.1 = 6600.000000000001
  // o cimento do contrapiso caía no mesmo ruído (pedra × 6 × 1,1)
  const r2 = gerarOrcamentoObra({ tipologia: "Térrea", arquitetura: { areaConstruida: 120 }, terreo: { area: 120 } }, { materiais: [] });
  assert.strictEqual(r2.itens.find((i) => i.item === "Pedra" && i.etapa === "Contrapiso Interno").qtd, 14); // 120 × 0,1 × 1,1 = 13,2
  assert.strictEqual(r2.itens.find((i) => i.item === "Sacos de cimento 50kg" && i.etapa === "Contrapiso Interno" && i.subEtapa === "Contrapiso Interno Pav. Térreo").qtd, 93); // 14 × 6 × 1,1 = 92,4
  // e o teto continua arredondando de verdade quando há fração
  assert.strictEqual(modulo.teto(6600.4), 6601);
  assert.strictEqual(modulo.teto(6600.000000001), 6600);
});

teste("memória de cálculo: toda linha do orçamento tem os passos, e o último bate com a quantidade", () => {
  // Projeto que aciona todas as 21 etapas do motor de uma vez.
  const completo = {
    tipologia: "Sobrado", padrao: "Alto", tamanhoComodos: "Médio", temPiscina: true,
    arquitetura: { areaConstruida: 260, areaTerreo: 130, gabarito: 60, m2ParedesTotal: 420, m2ParedesInternas: 260, m2ParedesExternas: 160 },
    terreo: { perimetroParedes: 48, perimetroLoje: 50, m2Parede20: 180, m2Parede15: 20, area: 130, vaoPortasJanelas: 12, peDireito: 2.8, m2Laje: 130 },
    pav1: { perimetroParedes: 44, perimetroLoje: 46, m2Parede20: 160, area: 130, m2Laje: 130 },
    ambientes: { cozinha: 1, lavanderia: 1, wc: 2, wcSuite: 1, lavabo: 1, dormitorio: 3, suite: 1, salaTV: 1, areaLazer: 1, garagem: 1 },
    esquadrias: [{ familia: "JANELA_CORRER", linha: "GOLD", folhas: 2, qtd: 4, largura: 1.5, altura: 1.2 }],
    cobertura: [{ tipo: "Telha Barro Portuguesa", comprimento: 12, largura: 10, aguas: 4, inclinacao: 0.3 },
                { tipo: "Telha Fibrocimento 6mm", comprimento: 6, largura: 4, aguas: 2, inclinacao: 0.15 }],
    pisos: { pisoInterno: { m2: 130 }, revestimentoInterno: { m2: 60 }, soleirasM: 10, deckM2: 20 },
    externa: { pavimentacao: 80, perimetroPavimentacao: 40, muroDivisa: { comprimento: 40, altura: 2.5 } },
    arrimo: { comprimento: 20, altura: 2, numeroVigas: 2, qtdEstacas: 8, profEstacas: 3, areaFormaColunaMaior25cm: 10,
      resistenciaConcreto: "Concreto - FCK25", colunas: { "15": 4, "20": 4, "30": 2 },
      ferro: { estacas: { CA50_10MM: 200 }, colunas: { CA50_8MM: 120 }, vigas: { CA50_10MM: 90 } },
      concreto: { estacas: 2, colunas: 3, vigas: 3 } },
    engenharia: {
      fundacao: { qtdEstacas: 20, profEstacas: 4, resistenciaConcreto: "Concreto - FCK25", ferro: { baldrames: { CA50_8MM: 600 }, estacas: { CA50_8MM: 240 } }, concreto: { estacas: 3, baldrames: 5 } },
      colunasTerreo: { qtd: 20, ferro: { CA50_10MM: 400 }, concreto: 6 },
      colunasPav1: { qtd: 18, ferro: { CA50_10MM: 360 }, concreto: 5 },
    },
    piscina: { areaConstruida: 32, comprimento: 8, largura: 4, profundidade: 1.5, paredesM2Total: 60, perimetroParedes: 24, gabaritoObra: 30, m2Parede20: 60, ferro: { CA50_8MM: 200 }, concreto: 10 },
    prestadores: { pedreirosObra: 90000, terraplanagem: 8000, impermeabilizador: 5000, marceneiroPortas: 12000, serralheiro: 9000 },
    instalacoes: { aquecimento: "boiler", pressurizador: true, doProjeto: {} },
    itensProjeto: [{ etapa: "HIDRAULICA", nome: "PVC -  Alimentação - Marrom - Tubo 25mm", qtd: 60, unidade: "Barras 6mts" }],
  };
  const r = gerarOrcamentoObra(completo, { materiais: [] });
  assert.ok(r.itens.length > 250, `orçamento pequeno demais para o teste: ${r.itens.length} itens`);
  const etapas = [...new Set(r.itens.map((i) => i.etapa))];
  assert.ok(etapas.length >= 20, `poucas etapas acionadas: ${etapas.length}`);

  // 1) toda linha tem memória
  const sem = [...new Set(r.itens.filter((i) => !i.memoria || !i.memoria.length).map((i) => `${i.etapa}/${i.item}`))];
  assert.deepStrictEqual(sem, [], `itens sem memória: ${sem.slice(0, 5).join(" · ")}`);

  // 2) o último passo com número é exatamente a quantidade da tabela
  for (const i of r.itens) {
    const passos = i.memoria.filter((x) => x.tipo !== "nota");
    if (!passos.length) continue; // item de canteiro: só a explicação
    assert.strictEqual(passos[passos.length - 1].valor, modulo.numMem(i.qtd),
      `${i.etapa}/${i.item}: memória termina em ${passos[passos.length - 1].valor}, tabela diz ${modulo.numMem(i.qtd)}`);
  }

  // 3) nada de marcador cru ou passo malformado na memória
  for (const i of r.itens) {
    for (const passo of i.memoria) {
      if (passo.tipo === "nota") { assert.ok(passo.texto && passo.texto.length > 10, `${i.item}: nota vazia`); continue; }
      assert.ok(passo.rotulo, `${i.item}: passo sem rótulo`);
      assert.ok(passo.valor !== undefined && passo.valor !== "", `${i.item}/${passo.rotulo}: passo sem valor`);
      if (passo.tipo === "conta") {
        assert.ok(passo.formula && passo.conta, `${i.item}/${passo.rotulo}: conta sem fórmula`);
        assert.ok(!/undefined|NaN|\{padr/.test(passo.conta + passo.formula), `${i.item}/${passo.rotulo}: conta suja — ${passo.conta}`);
      }
    }
  }
});

teste("ilha (cozinha e área de lazer): 1 m menor que a parede maior, laterais de granito, só onde é permitida", () => {
  // Cozinha Médio 4 × 3: bancada 100% da parede maior = 4 m; ilha 4 − 1 = 3 m
  const semIlha = modulo.calcularComodo(modulo.comodoConfig({ tamanhoComodos: "Médio" }, "cozinha"));
  assert.strictEqual(semIlha.bancada.comprimento, 4);
  assert.strictEqual(semIlha.ilha, null);
  const cfg = modulo.comodoConfig({ tamanhoComodos: "Médio", comodosCfg: { cozinha: { temIlha: true } } }, "cozinha");
  assert.ok(cfg.permiteIlha && cfg.temIlha);
  const c = modulo.calcularComodo(cfg);
  assert.strictEqual(c.ilha.comprimento, 3);
  assert.strictEqual(c.ilha.profundidade, 0.6);
  // tampo 3 × 0,6 = 1,8; laterais 2 × (3 + 0,6) × 0,05 = 0,36
  assert.deepStrictEqual(c.ilhaPartes, { tampo: 1.8, laterais: 0.36, total: 2.16 });
  assert.strictEqual(c.bancadaM2, 5.28); // bancada 3,12 + ilha 2,16
  // vira uma bancada própria na lista, com a marca de ilha preservada
  const est = modulo.estimarPelosComodos({ tamanhoComodos: "Médio", ambientes: { cozinha: 1 }, comodosCfg: { cozinha: { temIlha: true } } });
  assert.deepStrictEqual(est.bancadas.map((b) => [b.nome, b.comprimento, !!b.ilha]), [["Cozinha", 4, false], ["Cozinha — ilha", 3, true]]);
  const cp = normalizarProjeto({ tamanhoComodos: "Médio", ambientes: { cozinha: 1 }, comodosCfg: { cozinha: { temIlha: true } } });
  assert.strictEqual(cp.pisos.bancadas[1].ilha, true);
  const r = gerarOrcamentoObra({ tipologia: "Térrea", arquitetura: { areaConstruida: 80 }, tamanhoComodos: "Médio", ambientes: { cozinha: 1 }, comodosCfg: { cozinha: { temIlha: true } } }, { materiais: [] });
  const g = r.itens.find((i) => i.subEtapa === "Bancadas");
  assert.strictEqual(g.qtd, 5.28);
  assert.strictEqual(g.composicao[1].bancada, "Cozinha — ilha");
  // área de lazer também oferece; WC e lavabo não
  assert.ok(modulo.comodoConfig({}, "areaLazer").permiteIlha);
  assert.ok(!modulo.comodoConfig({}, "wc").permiteIlha);
  assert.ok(!modulo.calcularComodo(modulo.comodoConfig({ comodosCfg: { wc: { temIlha: true } } }, "wc")).ilha);
});


// ── Reforma: construção existente ───────────────────────────────
const projetoReforma = (existente) =>
  modulo.normalizarProjeto({ tipoObra: "reforma", padrao: "Médio", tipologia: "Térrea", existente });
const par = (id, remover, executar) => ({ [id]: { remover, executar } });

teste("obra nova não emite nada de reforma", () => {
  const r = modulo.gerarOrcamentoObra({ tipoObra: "nova", tipologia: "Térrea", padrao: "Médio",
    arquitetura: { areaConstruida: 100 }, terreo: { area: 100 },
    existente: { alvenaria: { remover: 50 }, piso: { executar: 40 } } }, { materiais: [] });
  const daReforma = r.itens.filter(i => /Demolições|Entulho|Construção existente/.test(i.etapa));
  assert.strictEqual(daReforma.length, 0, "obra nova não pode puxar o bloco da reforma");
});

teste("a matriz tem os itens da tela, cada um com os lados certos", () => {
  const ids = modulo.ITENS_EXISTENTE.map(i => i.id);
  for (const id of ["contrapiso", "alvenaria", "drywall", "forro", "piso", "revestimento", "calcada"]) {
    assert.ok(ids.includes(id), `faltou ${id} na matriz`);
  }
  const reboco = modulo.ITENS_EXISTENTE.find(i => i.id === "reboco");
  assert.ok(!reboco.remover, "reboco não tem coluna de demolir — sai junto com a parede");
  assert.ok(reboco.executar);
  const pintura = modulo.ITENS_EXISTENTE.find(i => i.id === "pintura");
  assert.ok(!pintura.remover);
});

teste("o formato antigo (um campo por serviço) continua sendo lido", () => {
  const ex = modulo.migrarExistente({ paredeDemolir: 40, pisoAssentar: 30, loucaMetalInstalar: 2, rebocoNovo: 12 });
  assert.strictEqual(modulo.medidaExistente(ex, "alvenaria", "remover"), 40);
  assert.strictEqual(modulo.medidaExistente(ex, "piso", "executar"), 30);
  assert.strictEqual(modulo.medidaExistente(ex, "banheiro", "executar"), 2);
  assert.strictEqual(modulo.medidaExistente(ex, "reboco", "executar"), 12);
});

teste("o formato novo vence o antigo quando os dois estão presentes", () => {
  const ex = modulo.migrarExistente({ alvenaria: { remover: 99 }, paredeDemolir: 40 });
  assert.strictEqual(modulo.medidaExistente(ex, "alvenaria", "remover"), 99);
});

teste("cada demolição medida vira um serviço, e só as medidas entram", () => {
  const out = [];
  modulo.demolicoesRemocoes(projetoReforma({ ...par("alvenaria", 40), ...par("piso", 25) }), out, { materiais: [] });
  assert.deepStrictEqual(out.map(i => i.item), ["Demolição de alvenaria", "Remoção de piso"]);
  assert.strictEqual(out[0].qtd, 40);
  assert.strictEqual(out[0].preco, 35);
  assert.strictEqual(out[0].tipo, "Prestadores de serviços");
  assert.ok(out[0].ordem < 0, "demolição vem antes de tudo");
});

teste("drywall e calçada têm os dois lados", () => {
  const demolir = [];
  modulo.demolicoesRemocoes(projetoReforma({ ...par("drywall", 20), ...par("calcada", 15) }), demolir, { materiais: [] });
  assert.deepStrictEqual(demolir.map(i => i.item), ["Demolição de parede de drywall", "Demolição de calçada"]);
  const construir = [];
  modulo.execucaoNoExistente(projetoReforma({ drywall: { executar: 20 }, calcada: { executar: 15 } }), construir, { materiais: [] });
  assert.ok(construir.some(i => i.subEtapa === "Parede de drywall" && i.item === "Gesso - Drywall"));
  assert.ok(construir.some(i => i.subEtapa === "Calçada" && i.item === "Pedra"));
});

teste("drywall: uma placa por face, montante e guia em barras de 3 m", () => {
  const out = [];
  modulo.execucaoNoExistente(projetoReforma({ drywall: { executar: 20 } }), out, { materiais: [] });
  const placa = out.find(i => i.item === "Gesso - Drywall");
  assert.strictEqual(placa.qtd, 44); // 20 × 2 × 1,10
  const montante = out.find(i => /Montante/.test(i.item));
  assert.strictEqual(montante.qtd, Math.ceil(20 * (1.67 / 3) * 1.1 - 1e-9));
  assert.ok(out.some(i => /Massa para juntas/.test(i.item)));
});

teste("o preço do catálogo de Insumos vence a referência do módulo", () => {
  const semCatalogo = modulo.taxaServicoReforma("alvenaria:remover", { materiais: [] });
  assert.strictEqual(semCatalogo.valor, 35);
  assert.strictEqual(semCatalogo.fonte, "referencia");
});

teste("entulho sai do que foi demolido, em caçambas inteiras", () => {
  const out = [];
  // 40 m² de parede × 0,25 = 10 m³; × 1,4 = 14 m³; ÷ 5 = 2,8 → 3
  modulo.entulhoDaReforma(projetoReforma(par("alvenaria", 40)), out, { materiais: [] });
  assert.strictEqual(out.length, 1);
  assert.strictEqual(out[0].item, "Caçamba de entulho 5m³");
  assert.strictEqual(out[0].qtd, 3);
});

teste("banheiro desmontado e calçada demolida também geram entulho", () => {
  const out = [];
  // 2 banheiros × 0,3 + 10 m² de calçada × 0,12 = 1,8 m³; × 1,4 = 2,52; ÷ 5 → 1
  modulo.entulhoDaReforma(projetoReforma({ ...par("banheiro", 2), ...par("calcada", 10) }), out, { materiais: [] });
  assert.strictEqual(out[0].qtd, 1);
});

teste("sem demolição não há caçamba", () => {
  const out = [];
  modulo.entulhoDaReforma(projetoReforma({ piso: { executar: 100 } }), out, { materiais: [] });
  assert.strictEqual(out.length, 0);
});

teste("parede a construir usa os mesmos 40 tijolos por m² da obra nova", () => {
  const out = [];
  modulo.execucaoNoExistente(projetoReforma({ alvenaria: { executar: 10 } }), out, { materiais: [] });
  const tij = out.find(i => /Bloco {1,2}6 Furos/.test(i.item));
  assert.strictEqual(tij.qtd, Math.ceil(10 * 40 * 1.1 - 1e-9)); // 440
  assert.strictEqual(tij.etapa, "Construção existente");
});

teste("chapisco e reboco herdam a parede de alvenaria quando não informados", () => {
  const semCampo = [];
  modulo.execucaoNoExistente(projetoReforma({ alvenaria: { executar: 10 } }), semCampo, { materiais: [] });
  const comCampo = [];
  modulo.execucaoNoExistente(projetoReforma({ alvenaria: { executar: 10 }, reboco: { executar: 10 } }), comCampo, { materiais: [] });
  const areia = (l) => l.filter(i => i.subEtapa === "Chapisco e reboco" && i.item === "Areia Fina")[0];
  assert.ok(areia(semCampo), "sem o campo, o reboco sai pela parede construída");
  assert.strictEqual(areia(semCampo).qtd, areia(comCampo).qtd);
});

teste("reboco sozinho, sem parede nova, também entra", () => {
  const out = [];
  modulo.execucaoNoExistente(projetoReforma({ reboco: { executar: 30 } }), out, { materiais: [] });
  assert.ok(out.some(i => i.subEtapa === "Chapisco e reboco"));
  assert.ok(!out.some(i => /Bloco {1,2}6 Furos/.test(i.item)), "não inventa parede que não existe");
});

teste("piso a assentar traz peças, argamassa e rejunte", () => {
  const out = [];
  modulo.execucaoNoExistente(projetoReforma({ piso: { executar: 50 } }), out, { materiais: [] });
  const sub = out.filter(i => i.subEtapa === "Piso");
  assert.strictEqual(sub.length, 3);
  assert.strictEqual(sub.find(i => /Porcelanato|Cerâmica/.test(i.item)).qtd, 57.5); // 50 × 1,15
  assert.ok(sub.some(i => /Argamassa AC 3/.test(i.item)), "60x60 é porcelanato, pede AC-III");
  assert.ok(sub.some(i => i.item === "Rejunte - 5kg"), "rejunte vem em embalagem de 5 kg, como no bloco de pisos");
});

teste("forro a instalar traz a placa e os consumíveis do tipo escolhido", () => {
  const out = [];
  modulo.execucaoNoExistente(projetoReforma({ forro: { executar: 40, tipo: "pvc" } }), out, { materiais: [] });
  const doForro = out.filter(i => i.subEtapa === "Forro");
  assert.ok(doForro.some(i => i.item === "Forro - PVC"), "a placa é a do tipo escolhido");
  assert.ok(doForro.some(i => /Sarrafo/.test(i.item)), "barroteamento do PVC");
  assert.ok(!doForro.some(i => /PERFIL F530/.test(i.item)), "perfil F530 é do gesso acartonado, não do PVC");
});

teste("pintura sai com as quatro linhas de tinta", () => {
  const out = [];
  modulo.execucaoNoExistente(projetoReforma({ pintura: { executar: 80 } }), out, { materiais: [] });
  const itens = out.filter(i => i.subEtapa === "Pintura").map(i => i.item);
  assert.strictEqual(itens.length, 4);
  assert.ok(itens.some(i => /Selador/.test(i)));
  assert.ok(itens.some(i => /Tintas - Tintas 18L/.test(i)));
});

teste("banheiro e esquadria são mão de obra, contados por unidade", () => {
  const out = [];
  modulo.execucaoNoExistente(projetoReforma({ banheiro: { executar: 2 }, esquadria: { executar: 5 } }), out, { materiais: [] });
  const b = out.find(i => /^Montagem de banheiro/.test(i.item));
  assert.strictEqual(b.qtd, 2);
  assert.strictEqual(b.preco, 600);
  assert.strictEqual(b.tipo, "Prestadores de serviços");
  const e = out.find(i => i.item === "Instalação de esquadria");
  assert.strictEqual(e.qtd, 5);
  assert.strictEqual(e.preco, 90);
});

teste("bloco vazio não emite linha nenhuma", () => {
  const out = [];
  modulo.demolicoesRemocoes(projetoReforma({}), out, { materiais: [] });
  modulo.entulhoDaReforma(projetoReforma({}), out, { materiais: [] });
  modulo.execucaoNoExistente(projetoReforma({}), out, { materiais: [] });
  assert.strictEqual(out.length, 0);
});

teste("a reforma inteira entra no orçamento, ordenada e somada", () => {
  const r = modulo.gerarOrcamentoObra({
    tipoObra: "reforma", tipologia: "Térrea", padrao: "Médio",
    arquitetura: { areaConstruida: 0 }, terreo: {},
    existente: {
      alvenaria: { remover: 40, executar: 12 }, piso: { remover: 30, executar: 30 },
      drywall: { executar: 20 }, calcada: { remover: 10, executar: 10 },
      forro: { remover: 25, executar: 25 }, banheiro: { remover: 2, executar: 2 },
    },
  }, { materiais: [] });
  const etapas = [...new Set(r.itens.map(i => i.etapa))];
  assert.ok(etapas.includes("Demolições e remoções"));
  assert.ok(etapas.includes("Entulho"));
  assert.ok(etapas.includes("Construção existente"));
  assert.strictEqual(r.itens.find(i => i.item === "Demolição de alvenaria").total, 40 * 35);
  assert.ok(r.totais.geral > 0);
  // toda linha da reforma tem memória com o último passo batendo com a qtd
  for (const i of r.itens.filter(x => /Demolições|Entulho|Construção existente/.test(x.etapa))) {
    assert.ok(Array.isArray(i.memoria) && i.memoria.length, `${i.item} sem memória de cálculo`);
  }
});

teste("orçamento da reforma por elemento: demolição primeiro, paredes novas com todas as etapas e a metragem no título", () => {
  const p = { ...projetoReferencia, tipoObra: "reforma", padrao: "Médio",
    existente: { alvenaria: { remover: 40 }, piso: { remover: 30, executar: 30 } } };
  const cp = modulo.normalizarProjeto(p);
  const r = modulo.gerarOrcamentoObra(p, { materiais: [] });
  const blocos = modulo.blocosDaReforma(r.itens, cp);
  assert.strictEqual(blocos[0].id, "demolicao", "demolição vem primeiro: " + blocos.map((b) => b.id).join(","));
  const ids = blocos.map((b) => b.id);
  assert.ok(ids.indexOf("existente") > ids.indexOf("paredes") || !ids.includes("existente"));
  const par = blocos.find((b) => b.id === "paredes");
  assert.ok(par, "bloco paredes novas existe");
  const etapasPar = new Set(par.itens.map((i) => i.etapa));
  for (const e of ["Supra estrutura e paredes", "Pintura"]) assert.ok(etapasPar.has(e), e + " dentro de Paredes novas: " + [...etapasPar].join(" | "));
  const O = modulo.ORD;
  for (const k of ["marcacao", "fundacao", "esgotoPluvial", "paredesTerreo", "paredesPav1", "reboco", "pintura"])
    assert.strictEqual(modulo.blocoDaLinhaReforma({ ordem: O[k], etapa: "x" }), "paredes", k + " vai para Paredes novas");
  assert.ok(/m²/.test(par.medida || ""), "metragem no título: " + par.medida);
  // nada some: a soma dos blocos bate com a soma das linhas
  const soma = blocos.reduce((s, b) => s + b.total, 0);
  const tot = r.itens.reduce((s, i) => s + (Number(i.total) || 0), 0);
  assert.ok(Math.abs(soma - tot) < 0.01, soma + " vs " + tot);
  assert.strictEqual(blocos.reduce((s, b) => s + b.itens.length, 0), r.itens.length);
  assert.strictEqual(modulo.blocoDaLinhaReforma({ ordem: -1, etapa: "Entulho" }), "demolicao");
  assert.strictEqual(modulo.blocoDaLinhaReforma({ ordem: 27, etapa: "Construção existente" }), "existente");
});

// ── Botão de limpar o formulário ────────────────────────────────
teste("formulário em branco não tem nada preenchido", () => {
  assert.strictEqual(modulo.camposPreenchidos(modulo.projetoVazio()), 0);
});

teste("a classificação da obra não conta como campo preenchido", () => {
  const p = { ...modulo.projetoVazio(), tipoObra: "reforma", tipologia: "Térrea", padrao: "Alto", tamanhoComodos: "Grande", temPiscina: true };
  assert.strictEqual(modulo.camposPreenchidos(p), 0, "trocar o tipo de obra não é preencher medida");
});

teste("zero, vazio e nulo não contam", () => {
  const p = modulo.projetoVazio();
  p.arquitetura = { areaConstruida: 0, m2ParedesInternas: "", gabarito: null };
  assert.strictEqual(modulo.camposPreenchidos(p), 0);
});

teste("conta medida digitada, item de lista e campo aninhado", () => {
  const p = modulo.projetoVazio();
  p.arquitetura = { areaConstruida: 180, gabarito: 2.8 };
  p.existente = { paredeDemolir: 40 };
  p.esquadrias = [{ id: "e1" }, { id: "e2" }];
  p.cobertura = [{ tipo: "x" }];
  assert.strictEqual(modulo.camposPreenchidos(p), 6); // 2 + 1 + 2 + 1
});

teste("limpar devolve o formulário ao estado em branco", () => {
  const cheio = modulo.projetoVazio();
  cheio.arquitetura = { areaConstruida: 200, m2ParedesInternas: 300 };
  cheio.esquadrias = [{ id: "e1" }];
  assert.ok(modulo.camposPreenchidos(cheio) > 0);
  assert.strictEqual(modulo.camposPreenchidos(modulo.projetoVazio()), 0);
});


// ── Nada sai com valor negativo ─────────────────────────────────
const semNegativos = (r, contexto) => {
  const ruins = r.itens.filter(i => !(i.qtd > 0) || i.total < 0 || i.preco < 0);
  assert.deepStrictEqual(
    ruins.map(i => `${i.etapa} / ${i.item}: qtd ${i.qtd}, total ${i.total}`), [],
    `${contexto}: saiu linha com quantidade, preço ou total negativo`);
};

teste("revestimento maior que a parede interna não faz a pintura ficar negativa", () => {
  // 20 m² de parede interna e 60 m² de revestimento: a subtração dava −40,
  // e a pintura inteira (fundo, selador, massa, tinta) saía negativa
  const r = modulo.gerarOrcamentoObra({
    tipoObra: "nova", tipologia: "Térrea", padrao: "Médio",
    arquitetura: { areaConstruida: 100, m2ParedesInternas: 20, m2ParedesExternas: 30, m2ParedesTotal: 50 },
    terreo: { area: 100 },
    pisos: { revestimentoInterno: { m2: 60 } },
  }, { materiais: [] });
  semNegativos(r, "revestimento > parede interna");
  const pintura = r.itens.filter(i => i.etapa === "Pintura");
  assert.ok(pintura.length > 0, "a fachada ainda se pinta, então a etapa não some");
  for (const i of pintura) assert.ok(i.qtd > 0, `${i.item} com qtd ${i.qtd}`);
});

teste("parede interna em branco com cômodos revestidos também não vira negativo", () => {
  const r = modulo.gerarOrcamentoObra({
    tipoObra: "reforma", tipologia: "Térrea", padrao: "Médio",
    arquitetura: { areaConstruida: 90 }, terreo: { area: 90 },
    ambientes: { cozinha: 1, banhoSocial: 2, lavanderia: 1 },
    existente: { piso: { remover: 30, executar: 30 }, pintura: { executar: 60 } },
  }, { materiais: [] });
  semNegativos(r, "reforma sem parede interna digitada");
});

teste("telhado mais largo que comprido não gera cumeeira negativa", () => {
  const r = modulo.gerarOrcamentoObra({
    tipoObra: "nova", tipologia: "Térrea", padrao: "Médio",
    arquitetura: { areaConstruida: 100 }, terreo: { area: 100 },
    cobertura: [{ tipo: "Telha Barro Portuguesa", largura: 20, comprimento: 6, aguas: 4, inclinacao: 30 }],
  }, { materiais: [] });
  semNegativos(r, "telhado 20 × 6 com 4 águas");
});

teste("a linha negativa é suprimida e vira aviso, não desconto no total", () => {
  const out = [];
  modulo.emitir(out, { ordem: 1, item: "Coisa impossível", tipo: "Bruto", etapa: "X", unidade: "m2", qtd: -5 });
  modulo.emitir(out, { ordem: 1, item: "Coisa normal", tipo: "Bruto", etapa: "X", unidade: "m2", qtd: 5 });
  assert.strictEqual(out.length, 1, "só a linha positiva entra");
  assert.strictEqual(out.negativos.length, 1);
  assert.strictEqual(out.negativos[0].item, "Coisa impossível");
  const r = modulo.precificarETotalizar(out, { materiais: [] });
  assert.ok(r.avisos.some(a => a.tipo === "quantidade_negativa"), "o caso tem que aparecer como aviso");
  assert.ok(r.totais.geral >= 0);
});

teste("nenhum projeto de teste produz linha negativa", () => {
  const casos = [
    ["obra nova cheia", { tipoObra: "nova", tipologia: "Sobrado", padrao: "Alto",
      arquitetura: { areaConstruida: 320, m2ParedesInternas: 400, m2ParedesExternas: 260, m2ParedesTotal: 660, gabarito: 2.8, perimetroParedes: 90 },
      terreo: { area: 160 }, pav1: { area: 160 }, temPiscina: true, piscina: { areaConstruida: 32 } }],
    ["reforma cheia", { tipoObra: "reforma", tipologia: "Térrea", padrao: "Médio",
      arquitetura: { areaConstruida: 120 }, terreo: { area: 120 },
      existente: { contrapiso: { remover: 30, executar: 30 }, alvenaria: { remover: 40, executar: 12 },
        drywall: { remover: 8, executar: 20 }, forro: { remover: 25, executar: 25 },
        piso: { remover: 30, executar: 30 }, revestimento: { remover: 18, executar: 18 },
        calcada: { remover: 10, executar: 10 }, banheiro: { remover: 2, executar: 2 },
        esquadria: { remover: 4, executar: 4 }, pintura: { executar: 90 } } }],
    ["tudo zerado", { tipoObra: "reforma", tipologia: "Térrea", padrao: "Médio", arquitetura: {}, terreo: {} }],
  ];
  for (const [nome, projeto] of casos) semNegativos(modulo.gerarOrcamentoObra(projeto, { materiais: [] }), nome);
});


// ── Formulário e motor leem a mesma coisa ───────────────────────
teste("o que a tela mostra é o que o motor calcula (projeto salvo antes da matriz)", () => {
  // Projeto gravado no formato antigo: o formulário lia existente.alvenaria
  // (inexistente) e mostrava campo em branco, enquanto o motor lia
  // existente.paredeDemolir e calculava 40 m² de demolição.
  const salvo = { tipoObra: "reforma", tipologia: "Térrea", padrao: "Médio",
    arquitetura: { areaConstruida: 0 }, terreo: {},
    existente: { paredeDemolir: 40, pisoRemover: 30, paredeConstruir: 12 } };

  const naTela = modulo.projetoParaFormulario(salvo);
  assert.strictEqual(modulo.medidaExistente(naTela.existente, "alvenaria", "remover"), 40,
    "a tela tem que mostrar o valor que o motor usa");
  assert.strictEqual(modulo.medidaExistente(naTela.existente, "piso", "remover"), 30);
  assert.strictEqual(modulo.medidaExistente(naTela.existente, "alvenaria", "executar"), 12);
  assert.strictEqual(naTela.existente.paredeDemolir, undefined,
    "o campo antigo sai do projeto, senão volta a divergir no próximo save");

  // e o motor, lendo o projeto já migrado, chega no mesmo orçamento
  const a = modulo.gerarOrcamentoObra(salvo, { materiais: [] });
  const b = modulo.gerarOrcamentoObra(naTela, { materiais: [] });
  const resumo = (r) => r.itens.filter(i => /Demolições|Entulho|Construção existente/.test(i.etapa))
    .map(i => `${i.item}:${i.qtd}`).sort();
  assert.deepStrictEqual(resumo(b), resumo(a));
});

teste("formulário em branco continua em branco, e nada é calculado", () => {
  const naTela = modulo.projetoParaFormulario({ tipoObra: "reforma", tipologia: "Térrea", padrao: "Médio", arquitetura: {}, terreo: {} });
  assert.strictEqual(modulo.camposPreenchidos(naTela), 0, "matriz vazia não pode contar como campo preenchido");
  const r = modulo.gerarOrcamentoObra(naTela, { materiais: [] });
  assert.strictEqual(r.itens.filter(i => /Demolições|Entulho|Construção existente/.test(i.etapa)).length, 0);
});

teste("o contador do botão de limpar enxerga a matriz", () => {
  const naTela = modulo.projetoParaFormulario({ tipoObra: "reforma", tipologia: "Térrea", padrao: "Médio",
    arquitetura: {}, terreo: {}, existente: { alvenaria: { remover: 40, executar: 12 } } });
  assert.strictEqual(modulo.camposPreenchidos(naTela), 2);
});


// ── Agrupamento por serviço na tabela do resultado ──────────────
teste("as linhas se agrupam pelo serviço que as gerou, na ordem em que saíram", () => {
  const itens = [
    { subEtapa: "Contrapiso", item: "Areia Grossa", total: 100 },
    { subEtapa: "Contrapiso", item: "Pedra", total: 200 },
    { subEtapa: "Calçada", item: "Areia Grossa", total: 50 },
    { subEtapa: "Contrapiso", item: "Sacos de cimento 50kg", total: 300 },
  ];
  const g = modulo.agruparPorSubEtapa(itens);
  assert.deepStrictEqual(g.map(x => x.subEtapa), ["Contrapiso", "Calçada"]);
  assert.strictEqual(g[0].itens.length, 3, "a linha que voltou ao Contrapiso entra no mesmo grupo");
  assert.strictEqual(g[0].subtotal, 600);
  assert.strictEqual(g[1].subtotal, 50);
  assert.ok(g[0].mostrarTitulo && g[1].mostrarTitulo);
});

teste("com um serviço só, o título não se repete", () => {
  const g = modulo.agruparPorSubEtapa([
    { subEtapa: "Construção existente", item: "Caçamba", total: 320 },
  ]);
  assert.strictEqual(g.length, 1);
  assert.strictEqual(g[0].mostrarTitulo, false, "o título da etapa já diz isso");
});

teste("linha sem sub-etapa não ganha título vazio", () => {
  const g = modulo.agruparPorSubEtapa([
    { subEtapa: "", item: "A", total: 1 },
    { subEtapa: "Piso", item: "B", total: 2 },
  ]);
  assert.strictEqual(g[0].mostrarTitulo, false);
  assert.strictEqual(g[1].mostrarTitulo, true);
});

teste("o agrupamento não perde nem duplica nenhuma linha do orçamento", () => {
  const r = modulo.gerarOrcamentoObra({
    tipoObra: "reforma", tipologia: "Térrea", padrao: "Médio",
    arquitetura: { areaConstruida: 120, m2ParedesInternas: 150, m2ParedesExternas: 90, m2ParedesTotal: 240 },
    terreo: { area: 120 },
    existente: { contrapiso: { executar: 30 }, calcada: { executar: 20 }, alvenaria: { executar: 12 },
      piso: { executar: 30 }, banheiro: { executar: 3 } },
  }, { materiais: [] });
  for (const etapa of [...new Set(r.itens.map(i => i.etapa))]) {
    const daEtapa = r.itens.filter(i => i.etapa === etapa);
    const grupos = modulo.agruparPorSubEtapa(daEtapa);
    const somadas = grupos.reduce((n, g) => n + g.itens.length, 0);
    assert.strictEqual(somadas, daEtapa.length, `${etapa}: agrupamento perdeu ou duplicou linha`);
    const soma = grupos.reduce((n, g) => n + g.subtotal, 0);
    const esperado = daEtapa.reduce((n, i) => n + i.total, 0);
    assert.ok(Math.abs(soma - esperado) < 0.005, `${etapa}: subtotais não fecham com a etapa`);
  }
  // e o caso que motivou tudo: contrapiso e calçada usam os mesmos materiais
  const existente = modulo.agruparPorSubEtapa(r.itens.filter(i => i.etapa === "Construção existente"));
  const nomes = existente.map(g => g.subEtapa);
  assert.ok(nomes.includes("Contrapiso") && nomes.includes("Calçada"),
    "contrapiso e calçada têm que aparecer separados, não como areia e cimento repetidos");
});


// ── Banheiros: peças com padrão por banheiro ────────────────────
const comKits = { materiais: [], composicoes: undefined };

teste("cada banheiro leva o padrão dele, e o padrão da obra preenche o resto", () => {
  const ex = { banheiro: { executar: 3, padroes: ["Alto"] } };
  assert.deepStrictEqual(modulo.padroesDoItem(ex, "banheiro", 3, "Médio"), ["Alto", "Médio", "Médio"]);
  // padrão salvo que não existe mais cai no da obra
  assert.deepStrictEqual(modulo.padroesDoItem({ banheiro: { padroes: ["Inventado"] } }, "banheiro", 1, "Baixo"), ["Baixo"]);
  // lista maior que a quantidade é cortada
  assert.deepStrictEqual(modulo.padroesDoItem({ banheiro: { padroes: ["Alto", "Alto", "Alto"] } }, "banheiro", 2, "Médio"), ["Alto", "Alto"]);
});

teste("o banheiro montado traz as peças, e o padrão Alto muda o kit", () => {
  const p = (padroes) => modulo.normalizarProjeto({ tipoObra: "reforma", tipologia: "Térrea", padrao: "Médio",
    existente: { banheiro: { executar: padroes.length, padroes } } });
  const medio = [];
  modulo.execucaoNoExistente(p(["Médio"]), medio, comKits);
  const pecas = medio.filter(i => /louças e metais/i.test(i.subEtapa || ""));
  assert.ok(pecas.length > 5, `esperava o conjunto de louças e metais, vieram ${pecas.length} linhas`);
  assert.ok(pecas.some(i => /Sanitário padrão Médio/.test(i.item)), "o padrão entra no nome do produto");
  assert.ok(pecas.some(i => /Misturador Chuveiro/.test(i.item)), "padrão Médio usa misturador");

  const alto = [];
  modulo.execucaoNoExistente(p(["Alto"]), alto, comKits);
  const pecasAlto = alto.filter(i => /louças e metais/i.test(i.subEtapa || ""));
  assert.ok(pecasAlto.some(i => /Monocomando Chuveiro/.test(i.item)), "padrão Alto usa monocomando");
  assert.ok(pecasAlto.some(i => /Sanitário padrão Alto/.test(i.item)));
});

teste("banheiros de padrões diferentes geram linhas diferentes", () => {
  const out = [];
  modulo.execucaoNoExistente(modulo.normalizarProjeto({ tipoObra: "reforma", tipologia: "Térrea", padrao: "Médio",
    existente: { banheiro: { executar: 3, padroes: ["Alto", "Médio", "Médio"] } } }), out, comKits);
  const sanitarios = out.filter(i => /Sanitário padrão/.test(i.item));
  const porItem = Object.fromEntries(sanitarios.map(i => [i.item, i.qtd]));
  assert.strictEqual(porItem["Louças - Sanitário padrão Alto"], 1);
  assert.strictEqual(porItem["Louças - Sanitário padrão Médio"], 2);
});

teste("a mão de obra de montar continua separada das peças", () => {
  const out = [];
  modulo.execucaoNoExistente(modulo.normalizarProjeto({ tipoObra: "reforma", tipologia: "Térrea", padrao: "Médio",
    existente: { banheiro: { executar: 2 } } }), out, comKits);
  const mo = out.find(i => /^Montagem de banheiro/.test(i.item));
  assert.strictEqual(mo.qtd, 2);
  assert.strictEqual(mo.tipo, "Prestadores de serviços");
  assert.ok(out.some(i => /louças e metais/i.test(i.subEtapa || "")), "e as peças vêm junto");
});

// ── Pintura da parede nova ──────────────────────────────────────
teste("o escopo da pintura decide quantas faces entram", () => {
  assert.strictEqual(modulo.facesDaPintura(""), 0);
  assert.strictEqual(modulo.facesDaPintura("interna"), 1);
  assert.strictEqual(modulo.facesDaPintura("externa"), 1);
  assert.strictEqual(modulo.facesDaPintura("ambas"), 2);
  assert.strictEqual(modulo.facesDaPintura("qualquer coisa"), 0);
});

teste("parede nova sem o tique não pinta nada", () => {
  const out = [];
  modulo.execucaoNoExistente(modulo.normalizarProjeto({ tipoObra: "reforma", tipologia: "Térrea", padrao: "Médio",
    existente: { alvenaria: { executar: 30 } } }), out, { materiais: [] });
  assert.strictEqual(out.filter(i => i.subEtapa === "Pintura").length, 0);
});

teste("com o tique, a área pintada segue as faces escolhidas", () => {
  const tinta = (pintar) => {
    const out = [];
    modulo.execucaoNoExistente(modulo.normalizarProjeto({ tipoObra: "reforma", tipologia: "Térrea", padrao: "Médio",
      existente: { alvenaria: { executar: 30, pintar } } }), out, { materiais: [] });
    const t = out.find(i => i.subEtapa === "Pintura" && /Selador/.test(i.item));
    return t ? t.qtd : 0;
  };
  const umaFace = tinta("interna");
  const duasFaces = tinta("ambas");
  assert.ok(umaFace > 0, "uma face tem que gerar pintura");
  assert.ok(duasFaces > umaFace, `duas faces têm que pedir mais material (${umaFace} → ${duasFaces})`);
  assert.strictEqual(tinta("externa"), umaFace, "interna e externa são uma face cada");
});

teste("a pintura da parede soma com a área digitada na linha de pintura", () => {
  const out = [];
  modulo.execucaoNoExistente(modulo.normalizarProjeto({ tipoObra: "reforma", tipologia: "Térrea", padrao: "Médio",
    existente: { alvenaria: { executar: 20, pintar: "ambas" }, pintura: { executar: 60 } } }), out, { materiais: [] });
  const so60 = [];
  modulo.execucaoNoExistente(modulo.normalizarProjeto({ tipoObra: "reforma", tipologia: "Térrea", padrao: "Médio",
    existente: { pintura: { executar: 100 } } }), so60, { materiais: [] });
  const q = (l) => l.find(i => i.subEtapa === "Pintura" && /Selador/.test(i.item)).qtd;
  assert.strictEqual(q(out), q(so60), "60 + 20×2 tem que dar o mesmo que 100 m² digitados");
});

// ── Entulho: uma conta só ───────────────────────────────────────
teste("o volume e as caçambas do entulho são funções puras, reusáveis", () => {
  const ex = { alvenaria: { remover: 40 } };
  assert.strictEqual(modulo.volumeEntulhoReforma(ex), 10);   // 40 × 0,25
  assert.strictEqual(modulo.cacambasDaReforma(ex), 3);       // 10 × 1,4 ÷ 5 → 2,8 → 3
  assert.strictEqual(modulo.cacambasDaReforma({}), 0);
});


// ── Item de canteiro só quando a atividade acontece ─────────────
const bombas = (projeto) => modulo.gerarOrcamentoObra(projeto, { materiais: [] })
  .itens.filter(i => i.item === "Concreto - Bomba");

teste("sem m² de laje não entra bomba de concreto", () => {
  // térrea com telhado direto sobre a parede: paredes e contrapiso sim, laje não
  const semLaje = bombas({ tipoObra: "nova", tipologia: "Térrea", padrao: "Médio",
    arquitetura: { areaConstruida: 120, m2ParedesTotal: 240, m2ParedesInternas: 140, m2ParedesExternas: 100 },
    terreo: { area: 120, m2Parede20: 240 } });
  assert.deepStrictEqual(semLaje.map(i => i.subEtapa), [],
    "sem laje e sem concreto de fundação a bomba não pode aparecer");
});

teste("com m² de laje a bomba volta", () => {
  const comLaje = bombas({ tipoObra: "nova", tipologia: "Térrea", padrao: "Médio",
    arquitetura: { areaConstruida: 120, m2ParedesTotal: 240, m2ParedesInternas: 140, m2ParedesExternas: 100 },
    terreo: { area: 120, m2Parede20: 240, areaLoje: 110 } });
  assert.ok(comLaje.some(i => i.subEtapa === "Laje Térreo"), "laje de 110 m² pede bombeada");
  assert.ok(comLaje.every(i => i.qtd === 1));
});

teste("laje maciça sozinha também pede bomba", () => {
  const so = bombas({ tipoObra: "nova", tipologia: "Térrea", padrao: "Médio",
    arquitetura: { areaConstruida: 100 }, terreo: { area: 100, areaLojeMacica: 40 } });
  assert.ok(so.some(i => i.subEtapa === "Laje Térreo"));
});

teste("a bomba da fundação segue o concreto da fundação", () => {
  const sem = bombas({ tipoObra: "nova", tipologia: "Térrea", padrao: "Médio",
    arquitetura: { areaConstruida: 100 }, terreo: { area: 100 }, engenharia: { fundacao: {} } });
  assert.ok(!sem.some(i => i.etapa === "Fundação"));
  const com = bombas({ tipoObra: "nova", tipologia: "Térrea", padrao: "Médio",
    arquitetura: { areaConstruida: 100 }, terreo: { area: 100 },
    engenharia: { fundacao: { concreto: { sapatas: 6 } } } });
  assert.ok(com.some(i => i.etapa === "Fundação"), "com concreto de fundação a bomba entra");
});

teste("compactador só onde há contrapiso a apiloar", () => {
  const r = modulo.gerarOrcamentoObra({ tipoObra: "reforma", tipologia: "Térrea", padrao: "Médio",
    arquitetura: {}, terreo: {}, existente: { alvenaria: { executar: 20 } } }, { materiais: [] });
  assert.deepStrictEqual(r.itens.filter(i => /Compactador/.test(i.item)).map(i => i.etapa), [],
    "reforma sem contrapiso do térreo não aluga compactador");
});

teste("reforma pura não carrega bomba nem compactador da obra nova", () => {
  const r = modulo.gerarOrcamentoObra({ tipoObra: "reforma", tipologia: "Térrea", padrao: "Médio",
    arquitetura: {}, terreo: {},
    existente: { alvenaria: { remover: 40, executar: 12 }, piso: { remover: 30, executar: 30 },
      contrapiso: { remover: 30, executar: 30 } } }, { materiais: [] });
  const canteiro = r.itens.filter(i => /Concreto - Bomba|Compactador/.test(i.item));
  assert.deepStrictEqual(canteiro.map(i => `${i.etapa}/${i.item}`), [],
    "nenhum item de canteiro da obra nova pode entrar numa reforma sem laje nem contrapiso do térreo");
});


// ── Canteiro novo: poste e ferramentas ──────────────────────────
const canteiro = (projeto) => modulo.gerarOrcamentoObra(projeto, { materiais: [] })
  // "Locação Ferramentas" é aluguel de equipamento de uma atividade
  // (compactador do contrapiso) — não faz parte do enxoval do canteiro.
  .itens.filter(i => /Poste Padrão|Disco Serra|Torneira Jardim|^Ferramentas - /.test(i.item)).map(i => i.item);

teste("obra nova continua montando o canteiro inteiro", () => {
  const itens = canteiro({ tipoObra: "nova", tipologia: "Térrea", padrao: "Médio",
    arquitetura: { areaConstruida: 120, gabarito: 60 }, terreo: { area: 120 } });
  assert.ok(itens.includes("Elétrica - Poste Padrão - Trifásica C3"), "obra nova precisa do padrão de entrada");
  assert.ok(itens.length > 10, `esperava o enxoval de ferramentas, vieram ${itens.length}`);
});

teste("reforma não compra poste nem enxoval de ferramentas", () => {
  const itens = canteiro({ tipoObra: "reforma", tipologia: "Térrea", padrao: "Médio",
    arquitetura: {}, terreo: {}, existente: { alvenaria: { remover: 40, executar: 12 } } });
  assert.deepStrictEqual(itens, [],
    "o imóvel da reforma já tem poste, água e ferramenta — nada disso entra sozinho");
});

teste("o tique manda nos dois sentidos", () => {
  const reformaComCanteiro = canteiro({ tipoObra: "reforma", tipologia: "Térrea", padrao: "Médio",
    canteiroNovo: true, arquitetura: { gabarito: 40 }, terreo: {}, existente: { alvenaria: { executar: 20 } } });
  assert.ok(reformaComCanteiro.includes("Elétrica - Poste Padrão - Trifásica C3"),
    "reforma que precisa de padrão de entrada novo pode ligar o canteiro");
  const novaSemCanteiro = canteiro({ tipoObra: "nova", tipologia: "Térrea", padrao: "Médio",
    canteiroNovo: false, arquitetura: { areaConstruida: 120, gabarito: 60 }, terreo: { area: 120 } });
  assert.deepStrictEqual(novaSemCanteiro, [], "obra nova em terreno que já tem canteiro pode desligar");
});

teste("o gabarito não depende do canteiro — quem manda é a medida", () => {
  const r = modulo.gerarOrcamentoObra({ tipoObra: "reforma", tipologia: "Térrea", padrao: "Médio",
    arquitetura: { gabarito: 40 }, terreo: {}, existente: { alvenaria: { executar: 20 } } }, { materiais: [] });
  assert.ok(r.itens.some(i => /Tábuas de 10cm/.test(i.item)), "com gabarito medido, a marcação sai mesmo sem canteiro novo");
});

teste("a mão de obra do banheiro diz que é mão de obra", () => {
  const out = [];
  modulo.execucaoNoExistente(modulo.normalizarProjeto({ tipoObra: "reforma", tipologia: "Térrea", padrao: "Médio",
    existente: { banheiro: { executar: 1 } } }), out, { materiais: [] });
  const mo = out.find(i => /Montagem de banheiro/.test(i.item));
  assert.strictEqual(mo.item, "Montagem de banheiro (mão de obra)");
  assert.strictEqual(mo.tipo, "Prestadores de serviços");
});


// ── Quadro dos prestadores ──────────────────────────────────────
const obraP = (extra) => modulo.normalizarProjeto({
  tipoObra: "nova", tipologia: "Térrea", padrao: "Médio",
  arquitetura: { areaConstruida: 200, m2ParedesTotal: 300, m2ParedesInternas: 180, m2ParedesExternas: 120 },
  terreo: { area: 200, m2Parede20: 300 },
  ...extra,
});
const linha = (cp, chave, data) => modulo.linhasPrestadores(cp, data || { materiais: [] }).find(l => l.chave === chave);

teste("o impermeabilizador mede a área de impermeabilização, não a casa inteira", () => {
  const cp = obraP({ terreo: { area: 200, m2Parede20: 300, perimetroParedes: 60 },
                     ambientes: { banheiro: 2, suite: 1, cozinha: 1, lavanderia: 1, dormitorio: 3 } });
  const a = modulo.areaImpermeabilizacao(cp);
  // é a célula "Área de impermeabilização" do modelo (FUNDAÇÃO!I2):
  // 0,30 × perímetro × 2 + 0,15 × perímetro
  assert.strictEqual(a.terreo, 45, "60 m de perímetro × 0,75");
  assert.strictEqual(a.pav1, 0, "casa térrea não tem parcela de pav 1");
  assert.strictEqual(a.piscina, 0, "sem piscina não há parcela de piscina");
  assert.ok(a.banheiros > 0, "a área de serviço (área molhada, NBR 15575-3) também entra");
  assert.strictEqual(a.total, Math.round((45 + a.banheiros) * 10) / 10);

  const l = linha(cp, "impermeabilizador");
  assert.strictEqual(l.base, "areaImpermeabilizacao");
  assert.strictEqual(l.auto, a.total);
  assert.notStrictEqual(l.auto, 200, "não é mais a área construída");
  assert.strictEqual(l.unidade, "m2");

  // com piscina, a superfície molhada entra
  const comPiscina = obraP({ terreo: { area: 200, m2Parede20: 300, perimetroParedes: 60 },
                             ambientes: { banheiro: 1 }, temPiscina: true,
                             piscina: { comprimento: 8, largura: 4, profundidade: 1.5, areaConstruida: 32 } });
  const b2 = modulo.areaImpermeabilizacao(comPiscina);
  // a mesma conta do CALC_VEDATOP_TOTAL_PISCINA: baldrames + paredes + fundo
  const pi = comPiscina.piscina;
  assert.strictEqual(b2.piscina,
    Math.round((pi.perimetroParedes * 0.75 + pi.paredesM2Total + pi.areaConstruida) * 10) / 10);
  assert.ok(b2.piscina > 0, "com piscina a parcela entra");
});

// ── Canteiro e locações (aba SERVIÇOS do modelo novo) ──────────
teste("container, betoneira e caçamba saem por mês de obra", () => {
  const cp = obraP({ tipologia: "Sobrado",
    arquitetura: { areaConstruida: 125, m2ParedesTotal: 500, m2ParedesInternas: 300, m2ParedesExternas: 200 },
    terreo: { area: 125, m2Parede20: 500, perimetroParedes: 137 } });
  const meses = modulo.mesesDeObra(cp);
  assert.ok(meses > 0, "sem prazo não há locação a cobrar");
  const out = [];
  modulo.locacaoCanteiro(cp, out);
  const acha = (re) => out.find((i) => re.test(i.item));
  assert.strictEqual(acha(/Container/).qtd, meses, "um container por mês");
  assert.strictEqual(acha(/Caçamba/).qtd, meses, "uma caçamba por mês");
  // acima de 100 m² são duas betoneiras ao mesmo tempo
  assert.strictEqual(acha(/Betoneira/).qtd, meses * 2);
  for (const i of out) assert.strictEqual(i.etapa, "Locação Equipamentos");
});

teste("abaixo de 100 m² a obra usa uma betoneira só", () => {
  const cp = obraP({ arquitetura: { areaConstruida: 80, m2ParedesTotal: 200, m2ParedesInternas: 120, m2ParedesExternas: 80 },
                     terreo: { area: 80, m2Parede20: 200, perimetroParedes: 40 } });
  const out = [];
  modulo.locacaoCanteiro(cp, out);
  const bet = out.find((i) => /Betoneira/.test(i.item));
  assert.strictEqual(bet.qtd, modulo.mesesDeObra(cp));
});

teste("sem área construída não há canteiro a locar", () => {
  const out = [];
  modulo.locacaoCanteiro(modulo.normalizarProjeto({ tipoObra: "nova", tipologia: "Térrea" }), out);
  assert.strictEqual(out.length, 0);
});

teste("o marceneiro conta portas internas, não metro de casa", () => {
  // três dormitórios, dois banheiros e a suíte: cada ambiente com kit de
  // porta conta uma porta interna
  const cp = obraP({ ambientes: { dormitorio: 3, banheiro: 2, suite: 1, cozinha: 1, lavanderia: 1 } });
  const l = linha(cp, "marceneiroPortas");
  assert.strictEqual(l.unidade, "Unidades", "porta não se mede em m²");
  assert.strictEqual(l.base, "portasInternas");
  assert.strictEqual(l.auto, modulo.vaosAutomaticos(cp).portasInternas);
  assert.ok(l.auto > 0 && l.auto < 30, `quantidade de portas fora do razoável: ${l.auto}`);
  assert.notStrictEqual(l.auto, 200, "não pode ser a área construída");
  // sem ambiente nenhum não há porta a instalar
  assert.strictEqual(linha(obraP(), "marceneiroPortas").auto, 0);
});

teste("a linha vem com a metragem do projeto e o preço de referência", () => {
  const l = linha(obraP(), "equipePedreiros");
  assert.strictEqual(l.qtd, 200, "a quantidade padrão é a área construída");
  assert.strictEqual(l.auto, 200);
  assert.strictEqual(l.preco, 1000);
  assert.strictEqual(l.total, 200000);
  assert.strictEqual(l.unidade, "m2");
  assert.strictEqual(l.incluir, true, "com metragem e preço, entra por padrão");
  assert.strictEqual(l.qtdDigitada, null, "nada digitado ainda");
});

teste("cada base puxa a medida certa do projeto", () => {
  const cp = obraP({ externa: { pavimentacao: 60, muroDivisa: { comprimento: 30, altura: 2 } },
    arrimo: { comprimento: 10, altura: 3 }, temPiscina: true, piscina: { areaConstruida: 32 } });
  assert.strictEqual(linha(cp, "pavimentacaoExterna").qtd, 60);
  assert.strictEqual(linha(cp, "muroDivisa").qtd, 60);      // 30 × 2
  assert.strictEqual(linha(cp, "muroArrimo").qtd, 30);      // 10 × 3
  assert.strictEqual(linha(cp, "pedreirosPiscina").qtd, 32);
  assert.strictEqual(linha(cp, "terraplanagem").qtd, 1, "serviço fechado é quantidade 1");
  assert.strictEqual(linha(cp, "terraplanagem").unidade, "Unidades");
});

teste("quantidade e preço digitados vencem o sugerido, um sem o outro", () => {
  const soQtd = linha(obraP({ prestadores: { pintor: { qtd: 150 } } }), "pintor");
  assert.strictEqual(soQtd.qtd, 150);
  assert.strictEqual(soQtd.preco, 100, "preço continua o de referência");
  assert.strictEqual(soQtd.total, 15000);

  const soPreco = linha(obraP({ prestadores: { pintor: { preco: 130 } } }), "pintor");
  assert.strictEqual(soPreco.qtd, 200, "quantidade continua a do projeto");
  assert.strictEqual(soPreco.preco, 130);
  assert.strictEqual(soPreco.total, 26000);
});

teste("zero digitado é zero, não é 'em branco'", () => {
  const l = linha(obraP({ prestadores: { pintor: { qtd: 0 } } }), "pintor");
  assert.strictEqual(l.qtd, 0);
  assert.strictEqual(l.total, 0);
  const emBranco = linha(obraP({ prestadores: { pintor: { qtd: "" } } }), "pintor");
  assert.strictEqual(emBranco.qtd, 200, "string vazia volta para o sugerido");
});

teste("desmarcar tira o prestador do orçamento", () => {
  const cp = obraP({ prestadores: { equipePedreiros: { incluir: false } } });
  assert.strictEqual(linha(cp, "equipePedreiros").incluir, false);
  const out = [];
  modulo.prestadores(cp, out, { materiais: [] });
  assert.ok(!out.some(i => i.item === "Empreiteiro - Casa"), "desmarcado não pode ser emitido");
  assert.ok(out.some(i => i.item === "Eletricista"), "os outros continuam");
});

teste("a piscina só aparece no quadro quando a obra tem piscina", () => {
  const sem = modulo.linhasPrestadores(obraP(), { materiais: [] }).map(l => l.chave);
  assert.ok(!sem.includes("pedreirosPiscina"));
  assert.ok(!sem.includes("instaladorEquipPiscina"));
  const com = modulo.linhasPrestadores(obraP({ temPiscina: true, piscina: { areaConstruida: 32 } }), { materiais: [] }).map(l => l.chave);
  assert.ok(com.includes("pedreirosPiscina") && com.includes("instaladorEquipPiscina"));
});

teste("a gestão de obra usa a escada regressiva, e o digitado a substitui", () => {
  assert.strictEqual(linha(obraP(), "gestaoObra").preco, 550, "200 m² cai na primeira faixa da escada");
  const grande = obraP({ arquitetura: { areaConstruida: 500 }, terreo: { area: 500 } });
  assert.strictEqual(linha(grande, "gestaoObra").preco, 430, "acima de 450 m² a taxa cai para 430");
  const digitado = linha(obraP({ prestadores: { gestaoObra: { preco: 600 } } }), "gestaoObra");
  assert.strictEqual(digitado.preco, 600);
  assert.strictEqual(digitado.total, 120000);
});

// (o preço vindo do catálogo é testado em precos-quantitativo.test.mjs,
//  que é o harness que carrega o módulo de Insumos)

teste("o formato antigo (valor fechado) migra preservando o total", () => {
  const cp = obraP({ prestadores: { pintor: 26000, terraplanagem: 9500 } });
  const pintor = linha(cp, "pintor");
  assert.strictEqual(pintor.total, 26000, "o total tem que sobreviver à migração");
  assert.strictEqual(pintor.qtd, 200);
  assert.strictEqual(pintor.preco, 130);   // 26.000 ÷ 200 m²
  const terra = linha(cp, "terraplanagem");
  assert.strictEqual(terra.total, 9500, "serviço fechado vira quantidade 1 com o valor no preço");
  assert.strictEqual(terra.qtd, 1);
});

teste("o total do quadro soma só o que está marcado", () => {
  const todos = modulo.totalPrestadores(obraP(), { materiais: [] });
  const semPedreiros = modulo.totalPrestadores(obraP({ prestadores: { equipePedreiros: { incluir: false } } }), { materiais: [] });
  assert.strictEqual(Math.round(todos - semPedreiros), 200000, "tirar os pedreiros tem que tirar 200 × 1.000");
});

teste("linha sem medida e sem nada digitado não ocupa o quadro", () => {
  const l = modulo.linhasPrestadores(obraP(), { materiais: [] }).find(x => x.chave === "carpinteiro");
  assert.strictEqual(l.auto, 0, "sem telhado lançado não há área de cobertura");
  assert.strictEqual(l.disponivel, false, "e a linha não aparece no quadro");
  const comQtd = linha(obraP({ prestadores: { carpinteiro: { qtd: 90 } } }), "carpinteiro");
  assert.strictEqual(comQtd.disponivel, true, "digitando a metragem, a linha volta");
});

teste("o orçamento emitido bate com o quadro, linha por linha", () => {
  const cp = obraP({ prestadores: { pintor: { preco: 130 }, eletricista: { incluir: false } },
    externa: { pavimentacao: 60 } });
  const out = [];
  modulo.prestadores(cp, out, { materiais: [] });
  const doQuadro = modulo.linhasPrestadores(cp, { materiais: [] }).filter(l => l.incluir && l.qtd > 0 && l.preco > 0);
  assert.deepStrictEqual(out.map(i => i.item).sort(), doQuadro.map(l => l.item).sort());
  for (const i of out) {
    const l = doQuadro.find(x => x.item === i.item);
    assert.strictEqual(i.qtd, l.qtd, `${i.item}: quantidade`);
    assert.strictEqual(i.preco, l.preco, `${i.item}: preço`);
  }
  assert.ok(!out.some(i => i.item === "Eletricista"));
  assert.strictEqual(out.find(i => i.item === "Pintor").preco, 130);
});

teste("as frentes do empreiteiro vêm agrupadas, cada uma com sua metragem", () => {
  const cp = obraP({ externa: { pavimentacao: 60, muroDivisa: { comprimento: 30, altura: 2 } },
    arrimo: { comprimento: 10, altura: 3 }, temPiscina: true, piscina: { areaConstruida: 32 } });
  const linhas = modulo.linhasPrestadores(cp, { materiais: [] }).filter((l) => l.disponivel);
  const doGrupo = linhas.filter((l) => l.grupo === "Empreiteiro");
  assert.deepStrictEqual(doGrupo.map((l) => l.sub),
    ["Casa", "Pavimentação externa", "Muro de divisa", "Muro de arrimo", "Piscina"]);
  const m = (sub) => doGrupo.find((l) => l.sub === sub).qtd;
  assert.strictEqual(m("Casa"), 200);
  assert.strictEqual(m("Pavimentação externa"), 60);
  assert.strictEqual(m("Muro de divisa"), 60);
  assert.strictEqual(m("Muro de arrimo"), 30);
  assert.strictEqual(m("Piscina"), 32);
  // vêm em sequência, para o quadro desenhar um bloco só com subtotal
  const pos = doGrupo.map((l) => linhas.indexOf(l));
  assert.strictEqual(pos[pos.length - 1] - pos[0], pos.length - 1, "o grupo não pode vir partido");
  // fora do grupo, cada ofício continua sozinho
  assert.strictEqual(linhas.find((l) => l.chave === "pintor").grupo, null);
});

teste("o nome do empreiteiro é o mesmo no quadro, no orçamento e no cronograma", () => {
  assert.strictEqual(modulo.itemDoPrestador("equipePedreiros"), "Empreiteiro - Casa");
  assert.strictEqual(modulo.itemDoPrestador("muroArrimo"), "Empreiteiro - Muro de arrimo");
  assert.strictEqual(modulo.itemDoPrestador("pintor"), "Pintor");
  assert.strictEqual(modulo.itemDoPrestador("nao_existe"), null);
});

console.log("\n--- número digitado em pt-BR ---");
teste("ponto é milhar quando há vírgula; sem vírgula, é decimal", () => {
  assert.strictEqual(modulo.numeroDigitadoBR("1.250,50"), 1250.5);
  assert.strictEqual(modulo.numeroDigitadoBR("1250,5"), 1250.5);
  assert.strictEqual(modulo.numeroDigitadoBR("1250.5"), 1250.5);
  assert.strictEqual(modulo.numeroDigitadoBR("1000"), 1000);
  assert.strictEqual(modulo.numeroDigitadoBR("0"), 0);
  assert.strictEqual(modulo.numeroDigitadoBR(""), "");
  assert.strictEqual(modulo.numeroDigitadoBR("   "), "");
  assert.strictEqual(modulo.numeroDigitadoBR("abc"), "");
});

teste("o número volta formatado, sem casas quando é redondo", () => {
  assert.strictEqual(modulo.textoNumeroBR(1250.5), "1.250,5");
  assert.strictEqual(modulo.textoNumeroBR(1000), "1.000");
  // o preço pede duas casas; a metragem, nenhuma
  assert.strictEqual(modulo.textoNumeroBR(1250.5, 2), "1.250,50");
  assert.strictEqual(modulo.textoNumeroBR(1000, 2), "1.000,00");
  assert.strictEqual(modulo.textoNumeroBR(200, 0), "200");
  assert.strictEqual(modulo.textoNumeroBR(0), "0");
  assert.strictEqual(modulo.textoNumeroBR(""), "");
  assert.strictEqual(modulo.textoNumeroBR(null), "");
});

teste("digitar 1.250,50 no preço dá o mesmo total que 1250.5", () => {
  const cp = obraP({ prestadores: { equipePedreiros: { preco: modulo.numeroDigitadoBR("1.250,50") } } });
  const l = linha(cp, "equipePedreiros");
  assert.strictEqual(l.preco, 1250.5);
  assert.strictEqual(l.total, 250100);
});

// ── Aluguel pelo tempo da etapa: andaimes e escoras ─────────────
teste("andaimes: 5 peças por 100 m² de parede × meses do chapisco e reboco no cronograma", () => {
  const proj = { tipologia: "Sobrado", arquitetura: { areaConstruida: 260, m2ParedesTotal: 420 },
    terreo: { area: 130, areaLoje: 120, tipoLoje: "Treliça", perimetroLoje: 50, perimetroParedes: 48 },
    pav1: { area: 130, areaLoje: 120, tipoLoje: "Treliça", perimetroLoje: 46, perimetroParedes: 44 } };
  const r = modulo.gerarOrcamentoObra(proj, { materiais: [] });
  const cp = modulo.normalizarProjeto(proj);
  cp._cronograma = modulo.gerarCronogramaObra(proj, null, { materiais: [] }, {});
  const meses = modulo.mesesDaEtapaNoCronograma(cp, "REBOCO");
  assert.ok(meses >= 2 && meses <= 6, "meses de reboco: " + meses);
  const and = r.itens.find((i) => i.item === "Locação Ferramentas - Andaimes" && i.subEtapa === "Chapisco e Reboco");
  assert.ok(and, "a linha de andaimes existe");
  assert.strictEqual(and.qtd, Math.ceil(420 * 0.05 * meses - 1e-9));
  assert.strictEqual(and.etapa, "Chapisco e Reboco");
  assert.ok(and.memoria.some((m) => JSON.stringify(m).includes("cronograma")), "a memória diz de onde vieram os meses");
  // escoras da laje do térreo no sobrado: meses das paredes do andar de cima ÷ 2
  const mesesEsc = modulo.mesesDaEtapaNoCronograma(cp, "PAREDES_PAV1") / 2;
  const esc = r.itens.find((i) => i.item === "Locação Ferramentas - Escoras" && i.subEtapa === "Laje Térreo");
  assert.strictEqual(esc.qtd, Math.ceil(120 * mesesEsc * 1.1 - 1e-9));
});

teste("andaime da alvenaria por pavimento: metade do prazo das paredes de cada pavimento", () => {
  const proj = { tipologia: "Sobrado", arquitetura: { areaConstruida: 260, m2ParedesTotal: 420 },
    terreo: { area: 130, m2Parede20: 180, m2Parede15: 20, m2Parede25: 10, perimetroParedes: 48 },
    pav1: { area: 130, m2Parede20: 160, m2Parede15: 15, m2Parede25: 8, perimetroParedes: 44 } };
  const r = modulo.gerarOrcamentoObra(proj, { materiais: [] });
  const cp = modulo.normalizarProjeto(proj);
  cp._cronograma = modulo.gerarCronogramaObra(proj, null, { materiais: [] }, {});
  const t = r.itens.find((i) => i.item === "Locação Ferramentas - Andaimes" && i.subEtapa === "Paredes Pav. Térreo");
  const p = r.itens.find((i) => i.item === "Locação Ferramentas - Andaimes" && i.subEtapa === "Paredes Pav 1");
  assert.ok(t && p, "um andaime por pavimento");
  assert.strictEqual(t.qtd, Math.ceil(210 * 0.05 * modulo.mesesDaEtapaNoCronograma(cp, "PAREDES_TERREO") / 2 - 1e-9));
  assert.strictEqual(p.qtd, Math.ceil(183 * 0.05 * modulo.mesesDaEtapaNoCronograma(cp, "PAREDES_PAV1") / 2 - 1e-9));
  assert.strictEqual(t.etapa, "Supra estrutura e paredes");
  // térrea: só o do térreo
  const r2 = modulo.gerarOrcamentoObra({ ...proj, tipologia: "Térrea" }, { materiais: [] });
  assert.strictEqual(r2.itens.filter((i) => i.item === "Locação Ferramentas - Andaimes" && /Paredes/.test(i.subEtapa)).length, 1);
});

teste("sem parede não há andaime; mês começado conta inteiro", () => {
  const r = modulo.gerarOrcamentoObra({ tipologia: "Térrea", arquitetura: { areaConstruida: 100 } }, { materiais: [] });
  assert.ok(!r.itens.some((i) => i.item === "Locação Ferramentas - Andaimes"));
  const cp = { _cronograma: { ativo: { etapas: [{ id: "X", inicio: 20, fim: 23 }] } } };
  assert.strictEqual(modulo.mesesDaEtapaNoCronograma(cp, "X"), 2, "dia 20 a 23 cruza a virada do mês (21 dias úteis)");
  assert.strictEqual(modulo.mesesDaEtapaNoCronograma(cp, "Y"), 0);
});

teste("moldura de concreto da janela vira areia, pedra, cimento, fôrma e aço; sem moldura, nada", () => {
  const g = (molduras) => modulo.gerarOrcamentoObra({ tipologia: "Térrea", arquitetura: { areaConstruida: 100 }, ...(molduras ? { molduras } : {}) }, { materiais: [] }).itens.filter((i) => i.subEtapa === "Molduras de concreto");
  const l = g([{ larg: 3, alt: 1, esp: 0.1, prof: 0.22, concreto: 0.185, formaM2: 4.53, acoKg: 14.8 }]), q = (re) => l.find((i) => re.test(i.item)).qtd;
  assert.strictEqual(l.length, 5); assert.ok(q(/Areia/) === 0.2 && q(/^Pedra/) === 0.3 && q(/cimento/) === 2 && q(/Madeirite/) === 3 && q(/6\.3mm/) === 6, JSON.stringify(l.map((i) => [i.item, i.qtd])));
  assert.strictEqual(g(null).length, 0);
});

teste("escada desenhada no Projetar vira concreto, fôrma, aço e escoras; caracol não", () => {
  const esc = { forma: "reta", degraus: 16, concreto: 1.234, formaM2: 9.5, fundoM2: 4.2, acoKg: 99 };
  const r = modulo.gerarOrcamentoObra({ tipologia: "Sobrado", arquitetura: { areaConstruida: 150 }, escadas: [esc] }, { materiais: [] });
  const da = (nome) => r.itens.filter((i) => i.subEtapa === "Escada" && i.item === nome);
  assert.strictEqual(da("Concreto - FCK25")[0].qtd, 2, "1,234 m³ × 1,10 = 1,36 → 2 m³");
  assert.strictEqual(da("Madeira Caixaria - Madeirite Plastif. Preto 2,10x1,10mts 18mm")[0].qtd, 5, "9,5 ÷ 2,42 × 1,10 = 4,32 → 5");
  assert.strictEqual(da("Aço - Barras de CA50 8.0mm 12mts")[0].qtd, 23, "99 × 1,10 ÷ 4,80 = 22,7 → 23");
  assert.strictEqual(da("Locação Ferramentas - Escoras")[0].qtd, 5, "4,2 × 1,10 = 4,62 → 5");
  const c = modulo.gerarOrcamentoObra({ tipologia: "Sobrado", arquitetura: { areaConstruida: 150 }, escadas: [{ forma: "caracol", degraus: 14, concreto: 0 }] }, { materiais: [] });
  assert.ok(!c.itens.some((i) => i.subEtapa === "Escada"), "caracol não emite concreto");
  const sem = modulo.gerarOrcamentoObra({ tipologia: "Sobrado", arquitetura: { areaConstruida: 150 } }, { materiais: [] });
  assert.ok(!sem.itens.some((i) => i.subEtapa === "Escada"), "sem escada, nada muda");
});

teste("gabarito vindo do desenho: tábuas, sarrafos e pregos saem dele, e a memória diz de onde veio", () => {
  // casa em U pelo desenho: contorno das paredes externas 54,6 m + 8 m de cantos = 62,6 m
  const proj = { tipologia: "Térrea", arquitetura: { areaConstruida: 105, gabarito: 62.6 }, origemDesenho: { gabarito: true } };
  const r = modulo.gerarOrcamentoObra(proj, { materiais: [] });
  const achar = (nome) => r.itens.find((i) => i.item === nome && i.etapa === "Marcação obra");
  const tab = achar("Madeira Caixaria - Tábuas de 10cm x 3mts");
  assert.strictEqual(tab.qtd, 26, "62,6 ÷ 3 × 1,20 = 25,04 → 26");
  assert.ok(tab.memoria.some((x) => x.tipo === "dado" && /Projetar/.test(x.fonte)), "a memória cita o desenho");
  assert.strictEqual(achar("Madeira Caixaria - Sarrafos de 05cm x 3mts").qtd, 32, "62,6 × 1,20 ÷ 1,30 × 0,60 ÷ 3 + 20 = 31,56 → 32");
  assert.strictEqual(achar("Aço - Pregos 18x27").qtd, 1);
  // digitado à mão: a fonte continua sendo o bloco Geral
  const r2 = modulo.gerarOrcamentoObra({ ...proj, origemDesenho: null }, { materiais: [] });
  assert.ok(r2.itens.find((i) => i.item === "Madeira Caixaria - Tábuas de 10cm x 3mts").memoria.some((x) => x.fonte === "bloco Geral"));
});

teste("piso e rodapé por cômodo: desenho do Projetar, altura do rodapé 10/15/20, perda editável e cômodo sem rodapé", () => {
  const proj = { tipologia: "Térrea", padrao: "Médio", arquitetura: { areaConstruida: 70 },
    ambientesDesenho: [
      { nome: "Sala", comodo: "salaTV", area: 20, perimetro: 18, portas: 1.6 },
      { nome: "Quarto 1", comodo: "dormitorio", area: 12, perimetro: 14, portas: 0.8 },
      { nome: "WC", comodo: "wc", area: 4.2, perimetro: 8.8, portas: 0.7 },
      { nome: "Circulação", comodo: "", area: 5, perimetro: 12, portas: 2.4 },
    ] };
  const linhas = modulo.pisosPorComodo(proj);
  assert.deepStrictEqual(linhas.map((l) => [l.nome, l.rodape, l.rodapeM]), [["Sala", true, 16.4], ["Quarto 1", true, 13.2], ["WC", false, 0], ["Circulação", true, 9.6]]);
  const au = modulo.autosPisos(proj);
  assert.strictEqual(au.pisoInterno, 41.2);   // 20 + 12 + 4,2 + 5 (área interna, sem as paredes)
  assert.strictEqual(au.rodapeM, 39.2);       // 16,4 + 13,2 + 9,6
  // rodapé de 15 cm, perda de 12% e a circulação desligada do rodapé
  const r = gerarOrcamentoObra({ ...proj, pisos: { rodapeAlturaCm: 15, pisoInterno: { perdaPct: 12 }, rodapeComodos: { "d::Circulação": false } } }, { materiais: [] });
  const piso = r.itens.find((i) => i.subEtapa === "Piso interno");
  // (41,2 + (16,4 + 13,2) × 0,15) × 1,12 = (41,2 + 4,44) × 1,12 = 51,1168 → 51,12
  assert.strictEqual(piso.qtd, 51.12);
  assert.ok(piso.memoria.some((x) => x.tipo === "dado" && x.rotulo === "Quarto 1" && x.valor === "12"), "a memória lista cada cômodo");
  assert.ok(piso.memoria.some((x) => /12% de perda/.test(x.rotulo)));
  assert.ok(piso.memoria.some((x) => /15 cm/.test(x.rotulo)));
  assert.strictEqual(modulo.rodapeAlturaCm(20), 20); assert.strictEqual(modulo.rodapeAlturaCm(12), 10);
  assert.strictEqual(modulo.perdaPecasPct(""), 15); assert.strictEqual(modulo.perdaPecasPct(0), 0);
  // digitado vence: piso informado à mão não lista cômodos
  const r2 = gerarOrcamentoObra({ ...proj, pisos: { pisoInterno: { m2: 50 } } }, { materiais: [] });
  assert.ok(!r2.itens.find((i) => i.subEtapa === "Piso interno").memoria.some((x) => x.tipo === "dado" && x.rotulo === "Quarto 1"));
});

teste("rodapé: o lado sem parede (separador de ambiente) sai do perímetro, como as portas", () => {
  const linhas = modulo.pisosPorComodo({ ambientesDesenho: [{ nome: "Sala", comodo: "living", area: 33, perimetro: 23.24, portas: 0.9, semParede: 4.85 }] });
  assert.strictEqual(linhas[0].portas, 5.75);
  assert.strictEqual(linhas[0].rodapeM, 17.49); // 23,24 − 0,90 − 4,85
});

teste("desenho: revestimento só onde há parede (separador não), na altura das paredes, menos as aberturas reais; verga pela largura real das portas", () => {
  const proj = { tamanhoComodos: "Médio", ambientes: { cozinha: 1, wc: 1 },
    ambientesDesenho: [
      { nome: "Cozinha", comodo: "cozinha", area: 28.74, perimetro: 21.55, portas: 0.7, semParede: 4.85, paredeM: 16.7, maiorParede: 5.93, peDireito: 2.8, aberturasM2: 3.27, aberturasMeiaM2: 1.8 },
      { nome: "WC", comodo: "wc", area: 6.93, perimetro: 10.6, portas: 0.7, semParede: 0, paredeM: 10.6, maiorParede: 3.3, peDireito: 2.6, aberturasM2: 1.47, aberturasMeiaM2: 1.05 } ],
    portasDesenho: { interna: 0, banheiro: 1, metros: 0.7 } };
  const est = modulo.estimarPelosComodos(proj);
  // cozinha: 16,7 × 2,8 − 3,27 = 43,49; WC: 10,6 × 2,6 − 1,47 = 26,09 → 69,58
  assert.strictEqual(est.revestimentoInterno, 69.6);
  assert.strictEqual(modulo.revestimentoDoAmbiente(proj.ambientesDesenho[0], { revestir: "meia" }), 16.7 * 1.5 - 1.8);
  assert.strictEqual(modulo.revestimentoDoAmbiente(proj.ambientesDesenho[0], { revestir: "maior" }), 5.93 * 2.8);
  assert.strictEqual(modulo.vaosAutomaticos(proj).metrosPortasInternas, 0.7);   // não 0,80
  // soleira só na porta do WC desenhado, pela largura real
  assert.strictEqual(modulo.autosPisos({ ...proj, portasDesenho: { ...proj.portasDesenho, metrosBanheiro: 0.7 } }).soleirasPartes.wc, 0.7);
  // bancada pela maior parede do ambiente: cozinha 100% de 5,93; WC 50% de 3,30
  assert.deepStrictEqual(est.bancadas.map((b) => [b.nome, b.comprimento]), [["Cozinha", 5.93], ["WC", 1.65]]);
});

teste("esquadria: preço de venda = (material + perda 6% do alumínio + R$ 15/kg + instalação 20%) ÷ (1 − 8% − 10% − 15%)", () => {
  const it = gerarOrcamentoObra({ tipologia: "Térrea", esquadrias: [{ familia: "PORTA_CORRER", linha: "GOLD", folhas: 3, qtd: 1, largura: 3.7, altura: 2.1 }] }, { materiais: [] }).itens.find((i) => i.etapa === "Esquadrias");
  const f = it.formacaoPreco;
  assert.strictEqual(f.material, 3611.56);
  assert.strictEqual(f.kg, 53.24);
  assert.strictEqual(f.perda, 127.14);       // 2.118,96 × 6%
  assert.strictEqual(f.fabricacao, 798.6);   // 53,24 kg × 15
  assert.strictEqual(f.instalacao, 747.74);  // (3.611,56 + 127,14) × 20%
  assert.strictEqual(f.custo, 5285.04);
  assert.strictEqual(it.preco, 7888.11);     // ÷ 0,67
  assert.ok(it.memoria.some((x) => /Preço de venda/.test(x.rotulo || "") && x.valor === "7.888,11"));
  // editável por obra; impostos + despesas + lucro nunca passam de 90%
  const lucro25 = gerarOrcamentoObra({ tipologia: "Térrea", esquadriasPreco: { lucroPct: 25 }, esquadrias: [{ familia: "PORTA_CORRER", linha: "GOLD", folhas: 3, qtd: 1, largura: 3.7, altura: 2.1 }] }, { materiais: [] }).itens.find((i) => i.etapa === "Esquadrias");
  assert.ok(Math.abs(lucro25.preco - 5285.04 / 0.57) < 0.02, String(lucro25.preco));
  assert.strictEqual(modulo.precoVendaEsquadriaParams({ impostosPct: 50, despesasPct: 50, lucroPct: 50 }).lucroPct, 30);
});

teste("Suprema: todas as tipologias (menos persiana) têm lista, e cada uma pesa menos que a mesma Gold", () => {
  const casos = [["JANELA_CORRER", 2, 1.5, 1.2], ["JANELA_CORRER", 3, 2.4, 1.2], ["JANELA_CORRER", 4, 3, 1.2], ["PORTA_CORRER", 2, 2, 2.1], ["PORTA_CORRER", 3, 3.7, 2.1], ["PORTA_CORRER", 4, 4, 2.1],
    ["PORTA_GIRO", 1, 0.9, 2.1], ["PORTA_GIRO", 2, 1.6, 2.1], ["MAXIM_AR", 1, 0.6, 0.6], ["MAXIM_AR", 2, 1.2, 0.6], ["QUADRO_FIXO", 1, 1, 1]];
  const kg = (linha, f, n, L, H) => calcularEsquadria({ familia: f, linha, folhas: n, qtd: 1, largura: L, altura: H }, []).filter((c) => c.unidade === "Kg").reduce((t, c) => t + c.qtd, 0);
  for (const [f, n, L, H] of casos) {
    const su = kg("SUPREMA", f, n, L, H), go = kg("GOLD", f, n, L, H);
    assert.ok(su > 0, `${f} ${n}: sem perfis Suprema`);
    assert.ok(su < go, `${f} ${n}: Suprema ${su} kg não é mais leve que Gold ${go} kg`);
  }
});


// ── Correções da revisão (área obra) ─────────────────────────────
teste("o quadro de prestadores já enxerga a área do telhado (Carpinteiro)", () => {
  const cp = obraP({ cobertura: [{ tipo: "Telha Barro Portuguesa", comprimento: 12, largura: 10, aguas: 2, inclinacao: 0.35 }] });
  const area = 12 * 10 * Math.sqrt(1 + 0.35 ** 2);
  assert.ok(Math.abs(cp.areaCoberturaTotal - area) < 1e-9, cp.areaCoberturaTotal);
  const data = { materiais: [{ nome: "Carpinteiro", preco: 45, codigo: "PRE-005" }] };
  const l = linha(cp, "carpinteiro", data);
  assert.strictEqual(l.disponivel, true);
  // a metragem do quadro é a mesma que o orçamento cobra (área inclinada)
  assert.ok(Math.abs(l.qtd - area) < 1e-9, l.qtd);
});

teste("pingadeira é por telhado: barro não leva, nem desconta do metálico", () => {
  const p = { tipologia: "Térrea", arquitetura: { areaConstruida: 100 },
    cobertura: [{ tipo: "Telha Barro Portuguesa", comprimento: 10, largura: 8, aguas: 2, inclinacao: 0.35 }] };
  const so = modulo.gerarOrcamentoObra(p, {});
  assert.ok(!so.itens.some((i) => i.item === "Telhado - Pingadeira" && i.qtd < 0));
  assert.ok(!(so.avisos || []).some((a) => a.tipo === "quantidade_negativa"), JSON.stringify(so.avisos));
  p.cobertura.push({ tipo: "Telha Metálica Simples", comprimento: 10, largura: 8, aguas: 1, inclinacao: 0.1 });
  const misto = modulo.gerarOrcamentoObra(p, {});
  const ping = misto.itens.find((i) => i.item === "Telhado - Pingadeira");
  // metálico sozinho: perímetro 39,6 (com perda) − calha 10 = 29,6
  assert.ok(ping && Math.abs(ping.qtd - 29.6) < 1e-9, ping && ping.qtd);
});

teste("portões: m² do vão pelo modelo + motor; vidro: m² inclinado sem madeiramento", () => {
  const p = { tipologia: "Térrea", arquitetura: { areaConstruida: 100 },
    portoes: [{ codigo: "PT1", tipo: "CORRER", modelo: "barras", qtd: 2, largura: 3, altura: 2, motor: true }, { tipo: "BASCULANTE", modelo: "fechado", qtd: 1, largura: 2.5, altura: 2.2 }],
    cobertura: [{ tipo: "Cobertura de Vidro", comprimento: 5, largura: 4, aguas: 1, inclinacao: 0.05 }] };
  const r = modulo.gerarOrcamentoObra(p, {});
  const pts = r.itens.filter((i) => i.subEtapa === "Portões");
  assert.strictEqual(pts.length, 2);
  const c = pts.find((i) => /correr/.test(i.item));
  assert.strictEqual(c.qtd, 2); assert.ok(Math.abs(c.preco - (6 * 366.92 + 1150)) < 0.01, c.preco); assert.ok(/PT1/.test(c.item) && /automatizado/.test(c.item));
  const b = pts.find((i) => /basculante/.test(i.item));
  assert.ok(Math.abs(b.preco - 5.5 * 651.31) < 0.01, b.preco);
  const v = r.itens.find((i) => i.subEtapa === "Cobertura de vidro");
  assert.ok(v && Math.abs(v.qtd - Math.round(20 * Math.sqrt(1.0025) * 100) / 100) < 1e-9 && v.preco === 450, JSON.stringify(v));
  // vidro não gera madeiramento nem telha
  assert.ok(!r.itens.some((i) => i.etapa === "Cobertura" && i.subEtapa === "Madeiramento" && i.qtd > 0), "madeiramento no vidro");
});

teste("portões por material, 2 folhas de correr = 2 motores, grade fixa sem motor, madeira sem referência avisa", () => {
  const p = { tipologia: "Térrea", arquitetura: { areaConstruida: 100 }, portoes: [
    { tipo: "CORRER", folhas: 2, modelo: "barras", material: "aluminio", qtd: 1, largura: 4, altura: 2, motor: true },
    { codigo: "GR1", tipo: "GRADE", modelo: "barras", material: "aco", qtd: 3, largura: 2, altura: 1.5, motor: true },
    { tipo: "GIRO", folhas: 2, modelo: "fechado", material: "madeira", qtd: 1, largura: 3, altura: 2 }] };
  const r = modulo.gerarOrcamentoObra(p, {});
  const pts = r.itens.filter((i) => i.subEtapa === "Portões");
  const c = pts.find((i) => /correr/.test(i.item)); assert.ok(Math.abs(c.preco - (8 * 665.95 + 2 * 1150)) < 0.01, c.preco); assert.ok(/alumínio/.test(c.item) && /2 folhas/.test(c.item));
  const g = pts.find((i) => /Grade fixa/.test(i.item)); assert.ok(Math.abs(g.preco - 3 * 366.92) < 0.01, g.preco); assert.ok(!/automatizado/.test(g.item)); assert.strictEqual(g.qtd, 3);
  const m = pts.find((i) => /madeira/.test(i.item)); assert.strictEqual(m.preco, 0);
  assert.ok((r.avisos || []).some((a) => a.tipo === "portao_sem_preco"), "aviso de madeira sem preço");
});

teste("madeiramento lançado no Projetar substitui a estimativa por área (metros + 10%)", () => {
  const base = { tipologia: "Térrea", arquitetura: { areaConstruida: 80 }, cobertura: [{ tipo: "Telha Barro Portuguesa", comprimento: 10, largura: 8, aguas: 2, inclinacao: 0.3 }] };
  const sem = modulo.gerarOrcamentoObra(base, {}).itens.filter((i) => i.subEtapa === "Madeiramento" && /Eucalipto/.test(i.item));
  assert.ok(sem.some((i) => /Vigas 5x20/.test(i.item)), "sem lançamento: estimativa por área");
  const com = modulo.gerarOrcamentoObra({ ...base, madeiramentoDesenho: { itens: { "Telhado - Estrutura - Eucalipto S/ Tratar - Caibros 5x5": 206.7, "Telhado - Estrutura - Eucalipto S/ Tratar - Vigas 5x11": 22 } } }, {}).itens.filter((i) => i.subEtapa === "Madeiramento" && /Eucalipto/.test(i.item));
  assert.deepStrictEqual(com.map((i) => [i.item.replace("Telhado - Estrutura - Eucalipto S/ Tratar - ", ""), i.qtd]), [["Caibros 5x5", 228], ["Vigas 5x11", 25]]);
});

teste("estrutura do telhado com unidades: perfis em kg, chumbadores em unidade (sem perda), pintura em m²", () => {
  const base = { tipologia: "Térrea", arquitetura: { areaConstruida: 80 }, cobertura: [{ tipo: "Telha Metálica Simples", comprimento: 10, largura: 8, aguas: 2, inclinacao: 0.1 }] };
  const itens = { "Telhado - Estrutura metálica - Perfil Ue 100x40x17x2,00": 312.4, "Telhado - Ancoragem - Chumbador da estrutura metálica": 23, "Telhado - Estrutura metálica - Pintura anticorrosiva": 40.2 };
  const unidades = { "Telhado - Estrutura metálica - Perfil Ue 100x40x17x2,00": "kg", "Telhado - Ancoragem - Chumbador da estrutura metálica": "un", "Telhado - Estrutura metálica - Pintura anticorrosiva": "m2" };
  const r = modulo.gerarOrcamentoObra({ ...base, madeiramentoDesenho: { itens, unidades } }, {}).itens.filter((i) => i.subEtapa === "Madeiramento");
  const ach = (re) => r.find((i) => re.test(i.item));
  assert.deepStrictEqual([ach(/Perfil Ue/).unidade, ach(/Perfil Ue/).qtd], ["KG", 344]);
  assert.deepStrictEqual([ach(/Chumbador/).unidade, ach(/Chumbador/).qtd], ["Unidades", 23]);
  assert.deepStrictEqual([ach(/Pintura/).unidade, ach(/Pintura/).qtd], ["m2", 45]);
  assert.ok(!r.some((i) => /Eucalipto/.test(i.item)), "não soma a estimativa por área");
});

teste("oitão sobre laje: conta inteiro na alvenaria e só a face de fora no reboco e na pintura", () => {
  const p = (m2, forro) => { const cp = normalizarProjeto({ ...projetoReferencia, arquitetura: { ...projetoReferencia.arquitetura, m2ParedesInternas: 60, m2ParedesExternas: m2, m2ParedesTotal: 60 + m2, ...(forro ? { m2OitoesForro: forro } : {}) } }); const o = []; pintura(cp, o); return { cp, area: o[0].memoria.find((x) => /Área total a pintar/.test(x.rotulo || x.nome || JSON.stringify(x))) }; };
  const a = p(80, 0), b = p(100, 20), c = p(100, 0); assert.strictEqual(b.cp.m2OitoesForro, 20); assert.strictEqual(p(10, 20).cp.m2OitoesForro, 10);
  const v = (x) => +(x.area.resultado != null ? x.area.resultado : x.area.valor); assert.ok(Math.abs(v(b) - v(a) - 20 * 1.1) < 1e-6, `${v(a)} ${v(b)}`); assert.ok(Math.abs(v(c) - v(a) - 40 * 1.1) < 1e-6);
});

teste("listas do Projetar: a elétrica do projeto substitui os kits, e a lista digitada e marcada continua mandando", () => {
  const it = [{ nome: "Elétrica - Cabo Flex Cobre 2.5mm", unidade: "Mts", qtd: 321, de: [["Cabo 750 V 2,5 mm², fase", 200], ["terra", 121]] }], p = { ...projetoReferencia, ambientes: { cozinha: 1, wc: 1, dormitorio: 2 }, listasDesenho: { ELETRICA: { itens: it } } };
  const el = (x) => modulo.gerarOrcamentoObra(x, {}).itens.filter((i) => i.etapa === "Elétrica e iluminação"), a = el(p); assert.deepStrictEqual(a.map((i) => [i.item, i.qtd, i.subEtapa]), [[it[0].nome, 321, "Projeto do Projetar"]]);
  assert.ok(el({ ...p, listasDesenho: null }).length > 5); assert.ok(modulo.gerarOrcamentoObra(p, {}).itens.some((i) => /Hidráulica/.test(i.etapa)), "só a elétrica sai da estimativa");
  const d = el({ ...p, instalacoes: { doProjeto: { ELETRICA: true } }, itensProjeto: [{ etapa: "ELETRICA", nome: "Quadro", qtd: 1 }] }); assert.deepStrictEqual(d.map((i) => i.item), ["Quadro"]);
  assert.strictEqual(el({ ...p, instalacoes: { doProjeto: { ELETRICA: true } } }).length, 1);
});
teste("laje do projeto estrutural: área por tipo, concreto real, aço da laje e da escada; sem projeto, tudo como antes", () => {
  const b = { ...projetoReferencia, terreo: { ...projetoReferencia.terreo, areaLoje: 100, tipoLoje: "Treliça", concretoVigaRespaldo: 0 }, escadas: [{ degraus: 16, concreto: 1.5, formaM2: 10, fundoM2: 6, acoKg: 120 }] }, g = (x) => modulo.gerarOrcamentoObra(x, {}).itens, q = (l, sub, re) => l.filter((i) => i.subEtapa === sub && re.test(i.item)).reduce((s, i) => s + i.qtd, 0);
  const a = g(b), c = g({ ...b, terreo: { ...b.terreo, lajeProjeto: { areaPre: 80, concretoPre: 5.6, areaMacica: 20, concretoMacica: 2.4, tipo: "Treliça", ferro: { CA50_8MM: 120 } } }, escadaFerro: { CA50_10MM: 60 } });
  assert.strictEqual(q(a, "Laje Térreo", /Concreto - FCK/), 11); assert.strictEqual(q(c, "Laje Térreo", /Concreto - FCK/), Math.ceil(5.6 * 1.1)); assert.strictEqual(q(c, "Laje Maciça Térreo", /Concreto - FCK/), 3); assert.strictEqual(q(c, "Laje Térreo", /Pré Moldada/), 88);
  assert.strictEqual(q(a, "Laje Térreo", /Barras/), 0); assert.strictEqual(q(c, "Laje Térreo", /8\.0mm/), 11); assert.ok(q(a, "Escada", /8\.0mm/) > 0 && q(c, "Escada", /8\.0mm/) === 0); assert.strictEqual(q(c, "Escada", /10\.0mm/), 6);
});
console.log(`\n${passou} passou, ${falhou} falhou`);
if (falhou > 0) process.exit(1);
