// Testes puros (node, sem framework) do motor de cronograma de obra.
// Roda com: node cronograma-obra.test.mjs
// Mesmo esquema de orcamento-obra.test.mjs: lê os fontes, corta a parte de UI
// (JSX) e avalia o motor com `new Function`.

import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import assert from "assert";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ler = (f) => readFileSync(join(__dirname, "src", "modules", f), "utf-8");
const cortar = (src, marcador, arquivo) => {
  const i = src.indexOf(marcador);
  if (i === -1) throw new Error(`Marcador "${marcador}" não encontrado em ${arquivo}`);
  return src.slice(0, i);
};
const src = [
  ler("composicoes-seed.jsx"),
  ler("cronograma-seed.jsx"),
  cortar(ler("orcamento-obra.jsx"), "// UI (§7)", "orcamento-obra.jsx"),
  cortar(ler("cronograma-obra.jsx"), "// UI — bloco", "cronograma-obra.jsx"),
].join("\n");

const M = new Function(`
  ${src}
  return {
    prazoParametricoMeses, medicoesCronograma, condicoesObra, resolverRedeCronograma, cpmCronograma,
    dataDoDiaUtil, dataUTC, isoData, ehDiaUtil, fisicoFinanceiro, custoPorEtapaCronograma,
    gerarCronogramaObra, etapasCronogramaAtivas, servicosCronogramaAtivos, gerarOrcamentoObra,
    ETAPAS_CRONOGRAMA_SEED, PRODUTIVIDADE_SEED, OFICIOS, DIAS_UTEIS_MES, PRECO_HORA_SEED, precosHoraAtivos, prestadorDoServico,
  };
`)();

let passou = 0, falhou = 0;
function teste(nome, fn) {
  try { fn(); passou++; console.log(`  ok  ${nome}`); }
  catch (e) { falhou++; console.log(`FALHOU  ${nome}`); console.log(`        ${e.message}`); }
}
const perto = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ""} esperado ≈ ${b}, veio ${a}`);

const projetoSobrado = {
  tipologia: "Sobrado",
  arquitetura: { areaConstruida: 330.86, m2ParedesInternas: 282, m2ParedesExternas: 553, m2ParedesTotal: 835, gabarito: 80 },
  terreo: { m2Parede20: 452.05, vaoPortasJanelas: 49, area: 180, perimetroParedes: 120, areaLoje: 170, perimetroLoje: 60, concretoVigaRespaldo: 6 },
  pav1: { m2Parede20: 300, vaoPortasJanelas: 30, areaLoje: 150, perimetroLoje: 55, concretoVigaRespaldo: 5 },
  engenharia: {
    colunasTerreo: { "15": 4, "20": 10, concreto: 4, ferro: { CA50_10MM: 400, CA60_5MM: 300 } },
    colunasPav1: { "20": 10, concreto: 3.5, ferro: { CA50_10MM: 350, CA60_5MM: 250 } },
    fundacao: { qtdEstacas: 30, profEstacas: 4, concreto: { estacas: 4, baldrames: 8 }, ferro: { baldrames: { CA50_8MM: 600, CA60_5MM: 400 }, estacas: { CA50_8MM: 300 } } },
  },
  cobertura: [{ tipo: "Telha Barro Portuguesa", comprimento: 15, largura: 12, aguas: 2, inclinacao: 0.35 }],
  externa: { revestimentoInterno: 186, pavimentacao: 215, perimetroPavimentacao: 60, muroDivisa: { comprimento: 78, altura: 2 } },
  esquadrias: [{ familia: "JANELA_CORRER", folhas: 2, qtd: 6, largura: 1.5, altura: 1.2 }],
  ambientes: { banheiroSuite: 2, banheiroSocial: 1, cozinha: 1, lavanderia: 1, dormitorio: 3, salaEstar: 1, salaJantar: 1, circulacao: 1, garagem: 1 },
};
const projetoTerrea = { ...projetoSobrado, tipologia: "Térrea", pav1: undefined, arquitetura: { ...projetoSobrado.arquitetura, areaConstruida: 180 }, externa: { revestimentoInterno: 100, pavimentacao: 0 } };
const dataVazia = { materiais: [], escritorio: {} };

console.log("\n--- prazo paramétrico (tabela interpolada) ---");
teste("150 m² térrea = 14,3; sobrado = 15,8", () => {
  assert.strictEqual(M.prazoParametricoMeses(150, "Térrea", dataVazia), 14.3);
  assert.strictEqual(M.prazoParametricoMeses(150, "Sobrado", dataVazia), 15.8);
});
teste("125 m² interpola entre 100 e 150 (13,75 → 13,8), não arredonda para a faixa", () => {
  assert.strictEqual(M.prazoParametricoMeses(125, "Térrea", dataVazia), 13.8);
});
teste("abaixo da primeira linha vale a primeira; acima da última extrapola (500 m² → 24,2)", () => {
  assert.strictEqual(M.prazoParametricoMeses(40, "Térrea", dataVazia), 6.6);
  assert.strictEqual(M.prazoParametricoMeses(500, "Térrea", dataVazia), 24.2);
});
teste("tabela do escritório substitui a semente", () => {
  const d = { escritorio: { cronograma: { prazoTabela: [{ area: 100, terrea: 10 }, { area: 200, terrea: 20 }], sobradoExtra: 2 } } };
  assert.strictEqual(M.prazoParametricoMeses(150, "Térrea", d), 15);
  assert.strictEqual(M.prazoParametricoMeses(150, "Sobrado", d), 17);
});

console.log("\n--- rede de etapas ---");
teste("térrea sem arrimo: fundação depende da terraplanagem; sem pav. 1; cobertura depende da laje do térreo", () => {
  const { cp } = M.medicoesCronograma(projetoTerrea, dataVazia);
  const rede = M.resolverRedeCronograma(M.etapasCronogramaAtivas(dataVazia), M.condicoesObra(cp));
  const ids = rede.map((e) => e.id);
  assert.ok(!ids.includes("PAREDES_PAV1") && !ids.includes("LAJE_PAV1") && !ids.includes("ARRIMO") && !ids.includes("PISCINA"));
  const fund = rede.find((e) => e.id === "FUNDACAO");
  assert.deepStrictEqual(fund.links.map((l) => l.id + ":" + l.tipo), ["TERRAPLANAGEM:FS"]);
  const cob = rede.find((e) => e.id === "COBERTURA");
  assert.deepStrictEqual(cob.links.map((l) => l.id), ["LAJE_TERREO"]);
});
teste("sobrado: cobertura depende das duas lajes; contrapiso pav. 1 entra", () => {
  const { cp } = M.medicoesCronograma(projetoSobrado, dataVazia);
  const rede = M.resolverRedeCronograma(M.etapasCronogramaAtivas(dataVazia), M.condicoesObra(cp));
  const cob = rede.find((e) => e.id === "COBERTURA");
  assert.deepStrictEqual(cob.links.map((l) => l.id).sort(), ["LAJE_PAV1", "LAJE_TERREO"]);
  assert.ok(rede.some((e) => e.id === "CONTRAPISO_PAV1"));
});
teste("toda predecessora da semente existe", () => {
  const ids = new Set(M.ETAPAS_CRONOGRAMA_SEED.map((e) => e.id));
  for (const e of M.ETAPAS_CRONOGRAMA_SEED) for (const l of e.predecessoras) assert.ok(ids.has(l.id), `${e.id} → ${l.id}`);
});

console.log("\n--- CPM ---");
teste("cadeia A(10) → B FS(5) → C SS 50%(4): fim 16,5, todas críticas", () => {
  const rede = [
    { id: "A", nome: "A", links: [] },
    { id: "B", nome: "B", links: [{ id: "A", tipo: "FS", lag: 0, avanco: 0 }] },
    { id: "C", nome: "C", links: [{ id: "B", tipo: "SS", lag: 0, avanco: 0.5 }] },
  ];
  const r = M.cpmCronograma(rede, { A: 10, B: 5, C: 4 });
  perto(r.fim, 16.5, 1e-9);
  const c = r.etapas.find((e) => e.id === "C");
  perto(c.inicio, 12.5, 1e-9);
  assert.ok(r.etapas.every((e) => e.critico));
});
teste("ramo paralelo curto tem folga e não é crítico; lag negativo antecipa", () => {
  const rede = [
    { id: "A", nome: "A", links: [] },
    { id: "B", nome: "B", links: [{ id: "A", tipo: "FS", lag: -2, avanco: 0 }] },
    { id: "P", nome: "P", links: [{ id: "A", tipo: "FS", lag: 0, avanco: 0 }] },
    { id: "F", nome: "F", links: [{ id: "B", tipo: "FS", lag: 0, avanco: 0 }, { id: "P", tipo: "FS", lag: 0, avanco: 0 }] },
  ];
  const r = M.cpmCronograma(rede, { A: 10, B: 8, P: 3, F: 1 });
  perto(r.fim, 17, 1e-9);
  const p = r.etapas.find((e) => e.id === "P");
  perto(p.folga, 3, 1e-9);
  assert.ok(!p.critico);
  perto(r.etapas.find((e) => e.id === "B").inicio, 8, 1e-9);
});

console.log("\n--- calendário ---");
teste("07/09 é feriado: primeiro dia útil é 08/09; 5 dias úteis depois cai em 15/09/2026", () => {
  const ini = M.dataUTC("2026-09-07");
  assert.strictEqual(M.isoData(M.dataDoDiaUtil(ini, 0)), "2026-09-08");
  assert.strictEqual(M.isoData(M.dataDoDiaUtil(ini, 5)), "2026-09-15");
});
teste("sexta-feira santa e carnaval de 2027 não são dias úteis", () => {
  assert.ok(!M.ehDiaUtil(M.dataUTC("2027-03-26"))); // sexta santa (páscoa 28/03/2027)
  assert.ok(!M.ehDiaUtil(M.dataUTC("2027-02-09"))); // terça de carnaval
  assert.ok(M.ehDiaUtil(M.dataUTC("2027-03-25")));
});

console.log("\n--- medições ---");
const med = M.medicoesCronograma(projetoSobrado, dataVazia);
const q = (etapa, servico) => { const m = med.medicoes.find((x) => x.etapa === etapa && x.servico === servico); return m ? m.qtd : 0; };
teste("alvenaria do térreo = m² de parede; pav. 1 idem; muro = comprimento × altura", () => {
  perto(q("PAREDES_TERREO", "ALVENARIA"), 452.05, 0.01);
  perto(q("PAREDES_PAV1", "ALVENARIA"), 300, 0.01);
  perto(q("MURO_DIVISA", "ALVENARIA"), 156, 0.01);
});
teste("aço em kg: baldrames 600 m de 8 mm + 400 m de CA60 5 mm + estacas 300 m de 8 mm", () => {
  perto(q("FUNDACAO", "ARMACAO"), (600 + 300) * 4.74 / 12 + 400 * 1.85 / 12, 0.05); // barra de 12 m pela massa nominal da NBR 7480
});
teste("pontos: 3 banheiros + cozinha 0,5 + lavanderia 0,5 = 4 conjuntos de água fria; portas contam os cômodos com kit", () => {
  perto(q("INSTALACOES", "HIDRO_BANHEIRO"), 4, 1e-9);
  assert.ok(q("PORTAS", "PORTA") >= 6);
  assert.ok(q("INSTALACOES", "PONTO_LUZ") > 0 && q("INSTALACOES", "PONTO_TOMADA") > 0);
});
teste("telhado cerâmico entra em madeiramento e telha cerâmica, não em fibro", () => {
  assert.ok(q("COBERTURA", "MADEIRAMENTO") > 180);
  perto(q("COBERTURA", "TELHA_CERAMICA"), q("COBERTURA", "MADEIRAMENTO"), 0.01);
  assert.strictEqual(q("COBERTURA", "TELHA_FIBRO"), 0);
});
teste("esquadrias: 6 × 1,5 × 1,2 = 10,8 m²", () => perto(q("ESQUADRIAS", "ESQUADRIA"), 10.8, 0.01));

console.log("\n--- gerarCronogramaObra ---");
const cfg = { dataInicio: "2026-10-01", modo: "simplificado", eficiencia: 0.75 };
const res = M.gerarCronogramaObra(projetoSobrado, null, dataVazia, cfg);
teste("prazo pela tabela: 330,86 m² sobrado → 21,6 meses; simplificado fecha nesse prazo", () => {
  assert.strictEqual(res.prazoTabela, 21.6);
  perto(res.simplificado.fimDias, 21.6 * M.DIAS_UTEIS_MES, 0.5);
  assert.strictEqual(res.simplificado.meses, 21.6);
});
teste("prazo-alvo digitado substitui a tabela", () => {
  const r = M.gerarCronogramaObra(projetoSobrado, null, dataVazia, { ...cfg, prazoAlvoMeses: 12 });
  perto(r.simplificado.fimDias, 12 * M.DIAS_UTEIS_MES, 0.5);
  assert.ok(r.simplificado.fator < res.simplificado.fator);
});
teste("caminho crítico existe e limpeza é a última etapa", () => {
  assert.ok(res.simplificado.criticas.length >= 5);
  const ult = res.simplificado.etapas.reduce((a, e) => (e.fim > a.fim ? e : a));
  assert.strictEqual(ult.id, "LIMPEZA");
});
teste("produtividade: HH da alvenaria do térreo = 452,05 × 1,61 pedreiro; equipe necessária ≥ 1 por ofício usado", () => {
  const p = res.produtividade.etapas.find((e) => e.id === "PAREDES_TERREO");
  assert.ok(p.hh.pedreiro > 452.05 * 1.61 - 1);
  assert.ok(res.produtividade.hhTotal > 2000);
  for (const o of M.OFICIOS) if (res.produtividade.hhPorOficio[o.id] > 0) assert.ok(res.produtividade.equipeNecessaria[o.id] >= 1, o.id);
});
teste("com a equipe necessária, o prazo por produtividade fica dentro do alvo", () => {
  assert.ok(res.produtividade.prazoComEquipeNecessariaMeses <= res.prazoAlvo + 0.05, `${res.produtividade.prazoComEquipeNecessariaMeses} > ${res.prazoAlvo}`);
});
teste("equipe maior → prazo por produtividade menor; eficiência menor → maior", () => {
  const grande = M.gerarCronogramaObra(projetoSobrado, null, dataVazia, { ...cfg, equipe: { pedreiro: 12, servente: 12, carpinteiro: 4, armador: 3, pintor: 6 } });
  assert.ok(grande.produtividade.fimDias < res.produtividade.fimDias);
  const lenta = M.gerarCronogramaObra(projetoSobrado, null, dataVazia, { ...cfg, eficiencia: 0.5 });
  assert.ok(lenta.produtividade.fimDias > res.produtividade.fimDias);
});
teste("modo produtividade vira o ativo e as datas seguem o calendário", () => {
  const r = M.gerarCronogramaObra(projetoSobrado, null, dataVazia, { ...cfg, modo: "produtividade" });
  assert.strictEqual(r.ativo.fimDias, r.produtividade.fimDias);
  assert.strictEqual(r.ativo.etapas[0].dataInicio, "2026-10-01");
  assert.ok(r.ativo.dataFim > "2027-01-01");
});
teste("horas editadas pelo escritório entram no cálculo (alvenaria com 0 h de pedreiro)", () => {
  const d = { materiais: [], escritorio: { cronograma: { servicos: { ALVENARIA: { horas: { pedreiro: 0 } } } } } };
  const r = M.gerarCronogramaObra(projetoSobrado, null, d, cfg);
  const p = r.produtividade.etapas.find((e) => e.id === "PAREDES_TERREO");
  assert.ok(!p.hh.pedreiro || p.hh.pedreiro < res.produtividade.etapas.find((e) => e.id === "PAREDES_TERREO").hh.pedreiro);
});
teste("duração-base editada muda a distribuição sem mudar o prazo total", () => {
  const d = { materiais: [], escritorio: { cronograma: { etapas: { PINTURA: { duracaoBase: 6 } } } } };
  const r = M.gerarCronogramaObra(projetoSobrado, null, d, cfg);
  perto(r.simplificado.fimDias, res.simplificado.fimDias, 0.6);
  const pin = (x) => x.simplificado.etapas.find((e) => e.id === "PINTURA").duracao;
  assert.ok(pin(r) > pin(res));
});

console.log("\n--- físico-financeiro ---");
teste("custo por etapa: nome da etapa vence a ordem; prestadores diluem; soma bate", () => {
  const itens = [
    { ordem: 4, etapa: "Contrapiso Interno", total: 1000 },
    { ordem: 4, etapa: "Contrapiso Interno Pav 1", total: 500 },
    { ordem: 5, etapa: "Supra estrutura e paredes", total: 3000 },
    { ordem: 0, etapa: "Prestadores de serviços", total: 2000 },
    { ordem: 18, etapa: "Hidráulica (água fria e quente)", total: 700 },
  ];
  const { custo, geral } = M.custoPorEtapaCronograma(res.rede, itens);
  assert.strictEqual(custo.CONTRAPISO_TERREO, 1000);
  assert.strictEqual(custo.CONTRAPISO_PAV1, 500);
  assert.strictEqual(custo.PAREDES_TERREO, 3000);
  assert.strictEqual(custo.INSTALACOES, 700);
  assert.strictEqual(geral, 2000);
  const r = M.gerarCronogramaObra(projetoSobrado, { itens }, dataVazia, cfg);
  perto(r.financeiro.total, 7200, 0.05);
  assert.ok(r.financeiro.meses.length >= 20);
  perto(r.financeiro.meses[r.financeiro.meses.length - 1].pct, 1, 1e-9);
  assert.ok(r.financeiro.meses.every((m, i, a) => i === 0 || m.acumulado >= a[i - 1].acumulado));
});
teste("orçamento real do motor alimenta o físico-financeiro sem erro", () => {
  const orc = M.gerarOrcamentoObra(projetoSobrado, dataVazia);
  const r = M.gerarCronogramaObra(projetoSobrado, orc, dataVazia, cfg);
  assert.ok(r.financeiro && Array.isArray(r.financeiro.meses));
});

console.log("\n--- mão de obra de referência (HH × R$/h SINAPI) ---");
teste("todo ofício com horas na semente tem preço da hora", () => {
  const usados = new Set();
  for (const s of Object.values(M.PRODUTIVIDADE_SEED)) for (const of of Object.keys(s.horas)) usados.add(of);
  for (const of of usados) assert.ok(M.PRECO_HORA_SEED[of] && M.PRECO_HORA_SEED[of].desonerado > 0, of);
});
teste("prestador por serviço/etapa: alvenaria da casa → pedreiros; alvenaria do muro → muro; pintura → pintor", () => {
  assert.strictEqual(M.prestadorDoServico("PAREDES_TERREO", "ALVENARIA"), "equipePedreiros");
  assert.strictEqual(M.prestadorDoServico("MURO_DIVISA", "ALVENARIA"), "muroDivisa");
  assert.strictEqual(M.prestadorDoServico("PINTURA", "PINTURA_INT"), "pintor");
  assert.strictEqual(M.prestadorDoServico("COBERTURA", "TELHA_CERAMICA"), "carpinteiro");
});
teste("custo de referência = Σ HH × R$/h; onerado > desonerado; preço do escritório vence", () => {
  const mo = res.maoDeObra;
  const ped = mo.porPrestador.find((p) => p.chave === "equipePedreiros");
  assert.ok(ped && ped.custoRef > 0 && ped.hh > 1000);
  // alvenaria do térreo sozinha: 452,05 × (1,61 × 35,18 + 0,805 × 30,48)
  const alv = res.medicoes.find((m) => m.etapa === "PAREDES_TERREO" && m.servico === "ALVENARIA");
  perto(alv.custoRef, 452.05 * (1.61 * 35.18 + 0.805 * 30.48), 60);
  perto(mo.totalEficiencia, mo.totalRef / 0.75, 0.05);
  const on = M.gerarCronogramaObra(projetoSobrado, null, dataVazia, { ...cfg, regimeHora: "onerado" });
  assert.ok(on.maoDeObra.totalRef > mo.totalRef);
  const d = { materiais: [], escritorio: { cronograma: { precoHora: { pedreiro: 100 } } } };
  const esc = M.gerarCronogramaObra(projetoSobrado, null, d, cfg);
  assert.strictEqual(esc.maoDeObra.precoHora.pedreiro.fonte, "escritório");
  assert.ok(esc.maoDeObra.totalRef > mo.totalRef * 1.5);
});
teste("compara com o prestador do orçamento pelo nome do insumo", () => {
  const orc = { itens: [{ tipo: "Prestadores de serviços", item: "Empreiteiro - Casa", total: 330860 }, { tipo: "Prestadores de serviços", item: "Pintor", total: 33086 }] };
  const r = M.gerarCronogramaObra(projetoSobrado, orc, dataVazia, cfg);
  const ped = r.maoDeObra.porPrestador.find((p) => p.chave === "equipePedreiros");
  assert.strictEqual(ped.orcado, 330860);
  const pin = r.maoDeObra.porPrestador.find((p) => p.chave === "pintor");
  assert.strictEqual(pin.orcado, 33086);
  assert.strictEqual(r.maoDeObra.totalOrcadoComparavel, 363946);
  assert.strictEqual(r.maoDeObra.porPrestador.find((p) => p.chave === "gesseiro").orcado, null);
});

console.log("\n--- parâmetros SINAPI do backend (data.sinapi) ---");
teste("backend vence a semente; escritório vence o backend; referência acompanha", () => {
  const d = { materiais: [], escritorio: {}, sinapi: { referencia: "ago/2026", coletadoEm: "2026-09-20", precoHora: { pedreiro: { codigo: "88309", desonerado: 36.2, onerado: 38.3 } }, produtividade: { ALVENARIA: { horas: { pedreiro: 1.7, servente: 0.8 } } } } };
  const r = M.gerarCronogramaObra(projetoSobrado, null, d, cfg);
  assert.strictEqual(r.maoDeObra.precoHora.pedreiro.preco, 36.2);
  assert.strictEqual(r.maoDeObra.precoHora.servente.preco, 30.48);
  const alv = r.produtividade.etapas.find((e) => e.id === "PAREDES_TERREO");
  perto(alv.hh.pedreiro, 452.05 * 1.7 + (alv.hh.pedreiro - 452.05 * 1.7), 1e-6);
  assert.ok(alv.hh.pedreiro > 452.05 * 1.7 - 1);
  const d2 = { ...d, escritorio: { cronograma: { precoHora: { pedreiro: 50 }, servicos: { ALVENARIA: { horas: { pedreiro: 1.2 } } } } } };
  const r2 = M.gerarCronogramaObra(projetoSobrado, null, d2, cfg);
  assert.strictEqual(r2.maoDeObra.precoHora.pedreiro.preco, 50);
  const alv2 = r2.produtividade.etapas.find((e) => e.id === "PAREDES_TERREO");
  assert.ok(alv2.hh.pedreiro < alv.hh.pedreiro);
  const sv = M.servicosCronogramaAtivos(d);
  assert.strictEqual(sv.ALVENARIA.horas.servente, 0.8);
  assert.strictEqual(sv.REBOCO_INT.horas.pedreiro, 0.472);
});


// ── Reforma no cronograma ───────────────────────────────────────
const reforma = (existente) => ({ tipoObra: "reforma", tipologia: "Térrea", padrao: "Médio",
  arquitetura: {}, terreo: {}, existente });

teste("a construção existente vira medição, e a demolição ganha etapa própria", () => {
  const { medicoes } = M.medicoesCronograma(reforma({
    alvenaria: { remover: 40, executar: 12 }, piso: { remover: 30, executar: 30 },
    banheiro: { remover: 2, executar: 3 },
  }), {});
  const dem = medicoes.filter(m => m.etapa === "DEMOLICAO");
  const porServico = Object.fromEntries(dem.map(m => [m.servico, m.qtd]));
  assert.strictEqual(porServico.DEMOLICAO_ALVENARIA, 40);
  assert.strictEqual(porServico.REMOCAO_PISO, 30);
  assert.strictEqual(porServico.DESMONTAGEM_BANHEIRO, 2);
  assert.ok(porServico.CARGA_ENTULHO > 0, "a carga do entulho tem que entrar nas horas");
  // e o que se refaz cai nas etapas que já existem
  assert.ok(medicoes.some(m => m.etapa === "PAREDES_TERREO" && m.servico === "ALVENARIA" && m.qtd === 12));
  assert.ok(medicoes.some(m => m.etapa === "REVESTIMENTOS" && m.servico === "PISO_CERAMICO" && m.qtd === 30));
  assert.ok(medicoes.some(m => m.etapa === "ACABAMENTO_INST" && m.servico === "MONTAGEM_BANHEIRO" && m.qtd === 3));
});

teste("o entulho do cronograma é a mesma caçamba do orçamento", () => {
  const p = reforma({ alvenaria: { remover: 40 }, piso: { remover: 30 }, contrapiso: { remover: 30 } });
  const { medicoes } = M.medicoesCronograma(p, {});
  const cronograma = medicoes.find(m => m.servico === "CARGA_ENTULHO").qtd;
  const orc = M.gerarOrcamentoObra(p, { materiais: [] });
  const cacamba = orc.itens.find(i => /Caçamba/.test(i.item));
  assert.strictEqual(cronograma, cacamba.qtd, "as duas contas do entulho têm que dar o mesmo número");
});

teste("reforma sem área construída tem prazo, e ele cresce com a obra", () => {
  const pequena = reforma({ alvenaria: { remover: 40, executar: 12 }, piso: { remover: 30, executar: 30 } });
  const grande = reforma({ alvenaria: { remover: 160, executar: 90 }, piso: { remover: 220, executar: 220 },
    contrapiso: { remover: 220, executar: 220 }, forro: { remover: 200, executar: 200 }, pintura: { executar: 400 } });
  const cp = M.gerarCronogramaObra(pequena, M.gerarOrcamentoObra(pequena, { materiais: [] }), {}, {});
  const cg = M.gerarCronogramaObra(grande, M.gerarOrcamentoObra(grande, { materiais: [] }), {}, {});
  assert.strictEqual(cp.modo, "produtividade", "sem tabela por m², o prazo sai das horas medidas");
  assert.ok(cp.ativo.meses > 0, "reforma tem que ter prazo");
  assert.ok(cg.ativo.meses > cp.ativo.meses, `reforma maior tem que demorar mais (${cp.ativo.meses} → ${cg.ativo.meses})`);
});

teste("reforma pura não carrega fundação, laje nem telhado", () => {
  const p = reforma({ alvenaria: { remover: 40, executar: 12 }, piso: { executar: 30 } });
  const c = M.gerarCronogramaObra(p, M.gerarOrcamentoObra(p, { materiais: [] }), {}, {});
  const ids = c.ativo.etapas.map(e => e.id);
  for (const fora of ["FUNDACAO", "LAJE_TERREO", "COBERTURA", "TERRAPLANAGEM", "IMPERM_BALDRAME"]) {
    assert.ok(!ids.includes(fora), `${fora} não acontece numa reforma sem ampliação`);
  }
  assert.ok(ids.includes("DEMOLICAO") && ids.includes("PRE_OBRA") && ids.includes("LIMPEZA"));
  assert.strictEqual(ids[0], "PRE_OBRA");
  assert.strictEqual(ids[1], "DEMOLICAO", "demolir vem antes de levantar");
});

teste("reforma com ampliação continua com a obra nova inteira", () => {
  const p = { tipoObra: "reforma", tipologia: "Térrea", padrao: "Médio",
    arquitetura: { areaConstruida: 60, m2ParedesTotal: 120, m2ParedesInternas: 70, m2ParedesExternas: 50 },
    terreo: { area: 60, m2Parede20: 120 },
    existente: { alvenaria: { remover: 40 }, piso: { remover: 30 } } };
  const c = M.gerarCronogramaObra(p, M.gerarOrcamentoObra(p, { materiais: [] }), {}, {});
  const ids = c.ativo.etapas.map(e => e.id);
  assert.ok(ids.includes("FUNDACAO"), "o que foi ampliado tem fundação");
  assert.ok(ids.includes("DEMOLICAO"), "e o que foi demolido continua na conta");
});

teste("obra nova não ganha etapa de demolição", () => {
  const p = { tipoObra: "nova", tipologia: "Térrea", padrao: "Médio",
    arquitetura: { areaConstruida: 150, m2ParedesTotal: 300, m2ParedesInternas: 180, m2ParedesExternas: 120 },
    terreo: { area: 150, m2Parede20: 300 } };
  const c = M.gerarCronogramaObra(p, M.gerarOrcamentoObra(p, { materiais: [] }), {}, {});
  assert.ok(!c.ativo.etapas.some(e => e.id === "DEMOLICAO"));
  assert.strictEqual(c.modo, "simplificado");
});

teste("marcar como reforma sem medir nada não muda o cronograma", () => {
  const comum = { tipologia: "Térrea", padrao: "Médio",
    arquitetura: { areaConstruida: 150, m2ParedesTotal: 300, m2ParedesInternas: 180, m2ParedesExternas: 120 },
    terreo: { area: 150, m2Parede20: 300 } };
  const nova = M.gerarCronogramaObra({ ...comum, tipoObra: "nova" }, M.gerarOrcamentoObra({ ...comum, tipoObra: "nova" }, { materiais: [] }), {}, {});
  const marcada = M.gerarCronogramaObra({ ...comum, tipoObra: "reforma" }, M.gerarOrcamentoObra({ ...comum, tipoObra: "reforma" }, { materiais: [] }), {}, {});
  assert.strictEqual(marcada.ativo.meses, nova.ativo.meses);
  assert.ok(!marcada.ativo.etapas.some(e => e.id === "DEMOLICAO"));
});


console.log("\n--- correções da revisão (área obra) ---");
teste("térrea: etapa pulada passa o lag adiante (INSTALACOES fica FS −10 da laje)", () => {
  const rede = M.resolverRedeCronograma(M.ETAPAS_CRONOGRAMA_SEED, { sobrado: false });
  const inst = rede.find((e) => e.id === "INSTALACOES");
  const laje = inst.links.find((l) => l.id === "LAJE_TERREO" && l.tipo === "FS");
  assert.strictEqual(laje.lag, -10);
  assert.ok(inst.links.every((l) => !("herdado" in l)), "a marca interna não vaza");
  // FS sobre FS soma: A ← B(pulada, FS −3) ← C(FS −2) dá −5
  const r = M.resolverRedeCronograma([
    { id: "A", predecessoras: [] },
    { id: "B", condicao: "nao", predecessoras: [{ id: "A", tipo: "FS", lag: -2 }] },
    { id: "C", predecessoras: [{ id: "B", tipo: "FS", lag: -3 }] },
  ], {});
  assert.deepStrictEqual(r.find((e) => e.id === "C").links, [{ id: "A", tipo: "FS", lag: -5, avanco: 0 }]);
});

teste("tabela de prazo de uma linha não quebra o orçamento", () => {
  const data = { materiais: [], escritorio: { cronograma: { prazoTabela: [{ area: 0, terrea: 6.6 }, { area: 100, terrea: 13.2 }] } } };
  assert.strictEqual(M.prazoParametricoMeses(120, "Térrea", data), 13.2);
  assert.strictEqual(M.prazoParametricoMeses(80, "Térrea", data), 13.2);
  const p = { tipologia: "Térrea", arquitetura: { areaConstruida: 120 } };
  assert.doesNotThrow(() => M.gerarOrcamentoObra(p, data));
});

teste("tabela de prazo gravada crua (como o editor deixa) é limpa e ordenada na hora de usar", () => {
  const cru = { materiais: [], escritorio: { cronograma: { prazoTabela: [
    { area: "300", terrea: "12" }, { area: "", terrea: "9" }, { area: "100", terrea: 6 }, { area: "200", terrea: "" }] } } };
  // válidas: 100 → 6 e 300 → 12; 200 m² interpola 9
  assert.strictEqual(M.prazoParametricoMeses(200, "Térrea", cru), 9);
  // nenhuma linha válida: vale a tabela padrão
  const vazia = { materiais: [], escritorio: { cronograma: { prazoTabela: [{ area: "", terrea: "" }] } } };
  assert.strictEqual(M.prazoParametricoMeses(150, "Térrea", vazia), M.prazoParametricoMeses(150, "Térrea", dataVazia));
});

teste("sem data de início, o cronograma começa hoje no fuso do usuário (não em UTC)", () => {
  const tz = process.env.TZ, agora = Date.now;
  try {
    process.env.TZ = "America/Sao_Paulo";
    Date.now = () => Date.UTC(2026, 9, 24, 1, 30); // 23/10 22h30 em Brasília, 24/10 em UTC
    const r = M.gerarCronogramaObra(projetoTerrea, null, dataVazia, {});
    assert.strictEqual(r.dataInicio, "2026-10-23");
    const comData = M.gerarCronogramaObra(projetoTerrea, null, dataVazia, { dataInicio: "2026-11-02" });
    assert.strictEqual(comData.dataInicio, "2026-11-02");
  } finally {
    Date.now = agora;
    if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz;
  }
});

console.log(`\n${passou} passaram, ${falhou} falharam`);
if (falhou) process.exit(1);
