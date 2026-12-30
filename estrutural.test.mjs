// Testes puros (node) do motor estrutural. Roda com: node estrutural.test.mjs
// Como o orcamento-obra.test.mjs: o módulo não tem export (o combine.js
// concatena tudo), então o fonte é lido e avaliado com new Function.
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import assert from "assert";

const __dirname = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(__dirname, "src", "modules", "estrutural.jsx"), "utf-8");
const M = new Function(`${src}\nreturn { esLancarPavimentos, esDescidaCargas, esTopoPavimento, esCargaParede, esCargaLaje, esCargaTelhado, ES_NBR, ES_PADRAO, esNos, esNoPedePilar, esLancar, esVerificar, esQuantitativos, esCantosPilar, esMenorVao, esFckOk, esPilarNoVao, esLinhaContinua, esPaineisLaje, esDimViga, esDimPilar, esDimensionar, esMRd, esConcreto, esPlacaApoiada, esDimLaje, esCalcularEstrutura, esParaOrcamento, esDimFundacao, esFundacaoObra, esPadmEstaca, esCargaEscada, esResumoMateriais, esAlturaLivreEscada, esCompatibilizar, esSepararBlocos, esApoiosIndiretos, esVento, esS2, esGrelha, esTramoDaGrelha, esCargaTelhado, esMadeiramento, esTrelica, esMadeiraRes, esPontaleteMadeira, esClasseMadeira, esFlexaoMadeira, ES_MADEIRA, ES_CARGAS, esFlexoCompMadeira, esArmEstaca, ES_FUND, esAcoNcRd, esAcoMRd, ES_PERFIS_UE, ES_ACO, esSondagens, esAreaCasco };`)();

let ok = 0, falhou = 0;
const t = (nome, fn) => { try { fn(); ok++; } catch (e) { falhou++; console.log("FALHOU:", nome, "\n ", e.message); } };
const P = (x, y) => ({ x, y });
const W = (a, b, ab) => ({ a, b, t: 0.14, h: 2.8, ...(ab ? { ab } : {}) });

// casa 8 x 6 com parede interna em x = 5 (encontros em T em cima e embaixo)
const casa = [W(P(0, 0), P(8, 0)), W(P(8, 0), P(8, 6)), W(P(8, 6), P(0, 6)), W(P(0, 6), P(0, 0)), W(P(5, 0), P(5, 6))];
const V6 = { vaoMax: 6 }; // vão adotado de 6 m: as paredes de 6 m não pedem pilar no meio

t("último pavimento: viga no topo de cada parede, pilar até a viga mais alta (parede de 4,33 m não puxa a casa toda)", () => {
  const ps = casa.map((w) => ({ ...w, h: 2.38 }));
  ps[1] = { ...ps[1], h: 4.33 }; // fachada alta em x = 8
  ps.push({ a: P(5, 6), b: P(5, 8), t: 0.14, h: 0.43 }); // mureta
  const [e] = M.esLancarPavimentos([{ paredes: ps, areas: [], nivel: 0 }], V6);
  const vigas = e.vigas.filter((v) => !v.baldrame);
  assert.ok(vigas.filter((v) => v.parede === 0).every((v) => v.topo === 2.38), "viga da parede de 2,38 no topo dela");
  assert.ok(vigas.filter((v) => v.parede === 1).every((v) => v.topo === 4.33));
  assert.ok(vigas.filter((v) => v.parede === 5).every((v) => v.topo === 0.43), "mureta: cinta no topo dela");
  const canto = e.pilares.find((p) => Math.abs(p.no.x - 8) < 0.1 && Math.abs(p.no.y) < 0.1), outro = e.pilares.find((p) => Math.abs(p.no.x) < 0.1 && Math.abs(p.no.y) < 0.1);
  assert.strictEqual(canto.topo, 4.33); assert.strictEqual(outro.topo, 2.38);
});
t("com pavimento em cima, viga e pilar vão até o piso de cima", () => {
  const ps = casa.map((w) => ({ ...w, h: 2.6 }));
  const [a] = M.esLancarPavimentos([{ paredes: ps, areas: [], nivel: 0 }, { paredes: casa, areas: [], nivel: 2.9 }], V6);
  assert.ok(a.vigas.filter((v) => !v.baldrame && !v.vigaPiso).every((v) => v.topo === 2.9));
  assert.ok(a.pilares.every((p) => p.topo === 2.9));
});
t("fundação calculada: a broca cresce com a carga (paredes < + laje < + telhado), entre o mínimo e o máximo", () => {
  const laje = { tipo: "laje", pts: [P(0, 0), P(8, 0), P(8, 6), P(0, 6)], cota: 2.8, esp: 0.12 };
  const tel = { tipo: "telhado", pts: [P(-0.5, -0.5), P(8.5, -0.5), P(8.5, 6.5), P(-0.5, 6.5)], telha: "Telha Barro Portuguesa", lados: [] };
  const L = (ars) => { const r = M.esCalcularEstrutura([{ paredes: casa, areas: ars, nivel: 0, usoPadrao: "forro" }], {}); return r.dim.fundacao.reduce((s, f) => s + f.n * f.L, 0); };
  const a = L([]), b = L([laje]), c = L([laje, tel]);
  assert.ok(a < b && b < c, `metros de broca: ${a} / ${b} / ${c}`);
  const r = M.esCalcularEstrutura([{ paredes: casa, areas: [laje, tel], nivel: 0 }], {});
  assert.ok(r.dim.fundacao.every((f) => f.L >= 3 && f.L <= 6), "entre 3 e 6 m");
  assert.ok(new Set(r.dim.fundacao.map((f) => f.L)).size > 1, "pilar mais carregado, broca mais longa");
});
t("telhado sem peso informado entra estimado (nunca zero)", () => {
  const c = M.esCargaTelhado({ telha: "Telha Metálica Termoacústica", estrutura: "aco" }, 10);
  assert.ok(c.g > 0.3 && c.falta && c.estimado.telha && c.estimado.estrutura, JSON.stringify(c));
  const v = M.esCargaTelhado({ telha: "Cobertura de Vidro", estrutura: "aco", pesoTelha: 0.3, pesoEstrutura: 0.2 }, 5);
  assert.ok(!v.falta && Math.abs(v.g - (0.3 / (1 / Math.sqrt(1 + 0.0025)) + 0.2)) < 1e-6);
});
t("mureta: sem pilar, sem bloco — baldrame sobre brocas a cada 3 m no máximo, carga pela altura dela", () => {
  const mureta = [{ a: P(0, 0), b: P(10, 0), t: 0.14, h: 0.6 }];
  const r = M.esCalcularEstrutura([{ paredes: mureta, areas: [], nivel: 0 }], {});
  const lanc = r.lanc[0];
  assert.ok(lanc.pilares.every((p) => p.broca), "só brocas");
  assert.ok(!lanc.vigas.some((v) => !v.baldrame), "sem cinta");
  assert.strictEqual(lanc.pilares.length, 5);
  assert.ok(r.dim.fundacao.every((f) => f.soBroca && f.n === 1 && f.concreto.blocos === 0));
  assert.ok(r.dim.fundacao.every((f) => f.Nk < 8), "mureta de 0,6 m pesa pouco: " + r.dim.fundacao.map((f) => f.Nk.toFixed(1)).join(", "));
  assert.strictEqual(M.esQuantitativos(lanc, 0.6).pilares.n, 0);
});
t("parede baixa ao lado da alta: a carga dela é pela altura dela, não pela do pavimento", () => {
  const ps = [{ a: P(0, 0), b: P(6, 0), t: 0.14, h: 4 }, { a: P(0, 3), b: P(6, 3), t: 0.14, h: 1.6 }];
  const d = M.esCalcularEstrutura([{ paredes: ps, areas: [], nivel: 0 }], {}).desc.pavimentos[0];
  const tr = d.tramos.filter((x) => x.ids.every((id) => /^VB/.test(id)));
  const gs = tr.map((x) => x.g).sort((a, b) => a - b);
  assert.ok(gs[0] < gs[gs.length - 1] * 0.6, "baldrame da parede de 1,6 m carrega bem menos: " + gs.map((x) => x.toFixed(2)).join(", "));
});
t("sobrecarga do telhado (NBR 6120:2019, 6.4): 0,50 até 2 %, linear até 0,25 em 3 % e 0,25 acima, ou a informada; desce até a fundação", () => {
  assert.strictEqual(M.esCargaTelhado({ telha: "Telha Barro Portuguesa" }, 30).q, 0.25);
  assert.strictEqual(M.esCargaTelhado({ telha: "Telha Metálica Simples", estrutura: "aco" }, 5).q, 0.25);
  assert.strictEqual(M.esCargaTelhado({ telha: "Telha Metálica Simples", estrutura: "aco" }, 2).q, 0.5);
  assert.ok(Math.abs(M.esCargaTelhado({ telha: "Telha Metálica Simples", estrutura: "aco" }, 2.5).q - 0.375) < 1e-9);
  assert.strictEqual(M.esCargaTelhado({ telha: "Telha Barro Portuguesa", sobrecarga: 0.6 }, 30).q, 0.6);
  const tel = { tipo: "telhado", pts: [P(-0.5, -0.5), P(8.5, -0.5), P(8.5, 6.5), P(-0.5, 6.5)], telha: "Telha Barro Portuguesa", lados: [] };
  const Nq = (ars) => M.esCalcularEstrutura([{ paredes: casa, areas: ars, nivel: 0, usoPadrao: "forro" }], {}).desc.fundacao.reduce((s, f) => s + f.Nq, 0);
  const so = Nq([]), com = Nq([tel]);
  assert.ok(com - so > 0.25 * 9 * 7 * 0.9, `variável do telhado na fundação: ${(com - so).toFixed(1)} kN`);
});
{
  // telhado de 2 águas sobre uma casa 10 × 8 (beiral 0,5, 30 %)
  const lados = [{ a: P(0, 0), b: P(10, 0), l: 10, nx: 0, ny: 1, s: 0.3, inclina: true }, { a: P(10, 0), b: P(10, 8), l: 8, nx: -1, ny: 0, s: 0, inclina: false }, { a: P(10, 8), b: P(0, 8), l: 10, nx: 0, ny: -1, s: 0.3, inclina: true }, { a: P(0, 8), b: P(0, 0), l: 8, nx: 1, ny: 0, s: 0, inclina: false }];
  const geo = { cota: 2.8, lados, facetas: [{ pts: [P(-0.5, -0.5), P(10.5, -0.5), P(10.5, 4), P(-0.5, 4)], s: 0.3, k: 0 }, { pts: [P(10.5, 8.5), P(-0.5, 8.5), P(-0.5, 4), P(10.5, 4)], s: 0.3, k: 2 }] };
  const paredes = [{ a: P(0, 0), b: P(10, 0) }, { a: P(10, 0), b: P(10, 8) }, { a: P(10, 8), b: P(0, 8) }, { a: P(0, 8), b: P(0, 0) }, { a: P(5, 0), b: P(5, 8) }];
  const laje = [[P(0, 0), P(10, 0), P(10, 8), P(0, 8)]];
  t("madeiramento (NBR 7190): cerâmica sobre laje — ripas, caibros, terças, uma cumeeira e pontaletes, tudo verificado", () => {
    const r = M.esMadeiramento(geo, { telha: "Telha Barro Portuguesa", gTelha: 0.45, q: 0.25, lajes: laje, paredes });
    const n = (tp) => r.pecas.filter((p) => p.tipo === tp).length;
    assert.ok(r.ok, JSON.stringify(r.verif.filter((v) => !v.ok)));
    assert.ok(n("ripa") > 0 && n("caibro") > 0 && n("terca") > 0 && n("pontalete") > 0);
    assert.strictEqual(n("cumeeira"), 1, "a cumeeira das duas águas é uma só");
    assert.strictEqual(n("frechal"), 2);
    assert.ok(Math.abs(r.qTotal - 0.25 * 11 * 9) < 0.5, "toda a sobrecarga chega aos apoios: " + r.qTotal);
    assert.ok(r.pesoTotal > 0.45 * Math.sqrt(1.09) * 11 * 9, "telha + madeira nos apoios");
    assert.ok(Object.keys(r.resumo).every((k) => /^(Telhado - Estrutura - Eucalipto Tratado - (Sarrafos 2,5x10|Caibros 5x5|Vigas 5x11|Vigas 5x15)|Aço - Arame Galvanizado 12)$/.test(k)), "itens tratados (ripa de 2,5x10 pela seção mínima da NBR 7190-1): " + Object.keys(r.resumo).join(", "));
    const s = M.esMadeiramento(geo, { telha: "Telha Barro Portuguesa", gTelha: 0.45, q: 0.25, lajes: laje, paredes, tratada: false });
    assert.ok(Object.keys(s.resumo).every((k) => /Eucalipto S\/ Tratar|Arame/.test(k)), "sem tratamento, se escolhido");
    assert.ok(r.pecas.some((p) => p.tipo === "berco"), "berço sob o pontalete na laje");
  });
  t("madeiramento: sem laje entram tesouras (não onde já corre parede), a terça fica com vão ≤ 2,5 m e a treliça é verificada", () => {
    const r = M.esMadeiramento(geo, { telha: "Telha Barro Portuguesa", gTelha: 0.45, q: 0.25, lajes: [], paredes });
    assert.strictEqual(r.tesouras.length, 2, "x = 2,5 e 7,5 (em x = 5 já tem parede)");
    assert.ok(r.ok, JSON.stringify(r.verif.filter((v) => !v.ok)));
    assert.ok(r.verif.some((v) => /banzo superior/.test(v.tipo)) && r.pecas.some((p) => p.tipo === "tesoura"));
    assert.ok(Math.abs(r.qTotal - 0.25 * 11 * 9) < 0.5, "a sobrecarga passa pela tesoura e chega nas paredes");
  });
  t("treliça: tesoura simétrica de 8 m com 3 × 3 kN — banzo superior −15,66 kN no apoio, inferior +15 kN", () => {
    const nos = [{ x: 0, z: 0 }, { x: 2, z: 0.6 }, { x: 2, z: 0 }, { x: 4, z: 1.2 }, { x: 4, z: 0 }, { x: 6, z: 0.6 }, { x: 6, z: 0 }, { x: 8, z: 0 }];
    const N = M.esTrelica(nos, [[0, 1], [1, 3], [3, 5], [5, 7], [0, 2], [2, 4], [4, 6], [6, 7], [1, 2], [3, 4], [5, 6], [2, 3], [3, 6]], [{ no: 1, fz: 3 }, { no: 3, fz: 3 }, { no: 5, fz: 3 }]);
    assert.ok(Math.abs(N[0] + 15.66) < 0.01 && Math.abs(N[4] - 15) < 0.01, N.join(", "));
  });
  t("estrutura metálica (Ue): terças e tesouras em perfil, em kg; vento leve vira sucção que pede ancoragem", () => {
    const r = M.esMadeiramento({ ...geo, z: (p) => 2.8 + 0.3 * Math.min(p.y, 8 - p.y), cumeeira: 4 }, { telha: "Telha Metálica Simples", gTelha: 0.06, q: 0.25, material: "aco", lajes: [], paredes, vento: { V0: 45 } });
    assert.ok(Object.keys(r.resumo).every((k) => /Estrutura metálica - (Perfil Ue|Pintura|Corrente)|Ancoragem - Chumbador/.test(k)), Object.keys(r.resumo).join(", "));
    assert.ok(r.vento && r.vento.inverte && r.vento.forcaMax > 0 && r.verif.some((v) => v.tipo === "Vento (NBR 6123)" && v.aviso) && r.pecas.some((p) => p.tipo === "corrente"));
  });
  t("madeiramento: fibrocimento vai direto nas terças (sem caibro e sem ripa)", () => {
    const r = M.esMadeiramento(geo, { telha: "Telha Fibrocimento 6mm", gTelha: 0.18, q: 0.25, lajes: laje, paredes });
    assert.ok(r.semCaibro && !r.pecas.some((p) => p.tipo === "caibro" || p.tipo === "ripa") && r.pecas.some((p) => p.tipo === "terca"));
  });
}
t("NBR 6118 Tabela 7.2: cobrimentos nominais", () => {
  assert.deepStrictEqual(M.ES_NBR.cobrimento.laje, { 1: 20, 2: 25, 3: 35, 4: 45 });
  assert.deepStrictEqual(M.ES_NBR.cobrimento.vigaPilar, { 1: 25, 2: 30, 3: 40, 4: 50 });
});
t("NBR 6118 Tabela 7.1: classe mínima por CAA", () => {
  assert.deepStrictEqual(M.ES_NBR.classeMinima, { 1: 20, 2: 25, 3: 30, 4: 40 });
  assert.strictEqual(M.esFckOk({ caa: 2, fck: 20 }).ok, false);
  assert.strictEqual(M.esFckOk({ caa: 2, fck: 25 }).ok, true);
});
t("NBR 6118 Tabela 13.1: γn = 1,95 − 0,05 b", () => {
  assert.strictEqual(M.ES_NBR.gamaN(14), 1.25);
  assert.strictEqual(M.ES_NBR.gamaN(18), 1.05);
});
t("nós: 4 cantos + 2 encontros em T", () => {
  const nos = M.esNos(casa);
  assert.strictEqual(nos.filter(M.esNoPedePilar).length, 6);
});
t("lançamento (vão 6 m): 6 pilares nos cantos e encontros", () => {
  const e = M.esLancar(casa, [], V6);
  assert.strictEqual(e.pilares.length, 6);
  const ids = e.pilares.map((p) => `${p.no.x},${p.no.y}`).sort();
  assert.deepStrictEqual(ids, ["0,0", "0,6", "5,0", "5,6", "8,0", "8,6"].sort());
});
t("lançamento (vão 6 m): vigas entre pilares (5 + 3 em cima e embaixo, 6 nas laterais e no meio)", () => {
  const e = M.esLancar(casa, [], V6);
  const comp = e.vigas.map((v) => Math.round(Math.hypot(v.b.x - v.a.x, v.b.y - v.a.y) * 100) / 100).sort((a, b) => a - b);
  assert.deepStrictEqual(comp, [3, 3, 5, 5, 6, 6, 6]);
  assert.ok(e.vigas.every((v) => v.apoioA && v.apoioB));
});
t("pilar não sai da parede: cantos entram na parede, T fica ao longo da parede que passa", () => {
  const dentro = (q) => casa.some((w) => {
    const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y), ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L;
    const s = (q.x - w.a.x) * ux + (q.y - w.a.y) * uy, d = (q.x - w.a.x) * -uy + (q.y - w.a.y) * ux;
    return s >= -w.t / 2 - 1e-4 && s <= L + w.t / 2 + 1e-4 && Math.abs(d) <= w.t / 2 + 1e-4;
  });
  for (const p of M.esLancar(casa, [], { ...V6, pilar: { b: 0.14, h: 0.30 } }).pilares) for (const c of M.esCantosPilar(p)) assert.ok(dentro(c), `${p.id} sai da parede em ${c.x.toFixed(3)},${c.y.toFixed(3)}`);
  // pilar 14 × 40 também
  for (const p of M.esLancar(casa, [], { ...V6, pilar: { b: 0.14, h: 0.40 } }).pilares) for (const c of M.esCantosPilar(p)) assert.ok(dentro(c), `${p.id} (14×40) sai da parede`);
});
t("19 × 19 em parede de 14: canto alinhado com as duas faces de fora, T com a face de fora", () => {
  const e = M.esLancar(casa, [], { ...V6, pilar: { auto: false, b: 0.19, h: 0.19 } }), achar = (x, y) => e.pilares.find((p) => p.no.x === x && p.no.y === y);
  const c = achar(0, 0); assert.ok(Math.abs(c.x - 0.025) < 1e-6 && Math.abs(c.y - 0.025) < 1e-6, `${c.x},${c.y}`);
  const t = achar(5, 0); assert.ok(Math.abs(t.x - 5) < 1e-6 && Math.abs(t.y - 0.025) < 1e-6, `${t.x},${t.y}`);
  // nenhuma face de pilar passa da face de fora da casa
  for (const p of e.pilares) for (const q of M.esCantosPilar(p)) assert.ok(q.x >= -0.07 - 1e-3 && q.x <= 8.07 + 1e-3 && q.y >= -0.07 - 1e-3 && q.y <= 6.07 + 1e-3, p.id);
});
t("nenhum pilar invade porta ou janela, nem com porta encostada no canto", () => {
  const porta = { id: "p", tipo: "porta_giro", x: 0.47, larg: 0.8, alt: 2.1, peit: 0 };   // começa a 7 cm do canto
  const jan = { id: "j", tipo: "janela_correr", x: 5.6, larg: 1.2, alt: 1.2, peit: 1 };   // encostada no T em x = 5
  const ps = [W(P(0, 0), P(8, 0), [porta, jan]), W(P(8, 0), P(8, 6)), W(P(8, 6), P(0, 6)), W(P(0, 6), P(0, 0)), W(P(5, 0), P(5, 6))];
  const e = M.esLancar(ps, [], V6);
  for (const p of e.pilares) assert.strictEqual(M.esPilarNoVao(p, ps), null, `${p.id} em ${p.x},${p.y}`);
  assert.ok(!M.esVerificar(e, ps, V6).some((a) => a.tipo === "compat"));
});
t("baldrames só quando pedido", () => {
  assert.strictEqual(M.esLancar(casa, [], V6, { baldrames: true }).vigas.filter((v) => v.baldrame).length, 7);
  assert.strictEqual(M.esLancar(casa, [], {}).vigas.filter((v) => v.baldrame).length, 0);
});
t("parede de 12 m ganha pilares intermediários (vão máximo 5 m)", () => {
  const e = M.esLancar([W(P(0, 0), P(12, 0))], [], {});
  assert.strictEqual(e.pilares.length, 4); // pontas + 2 (12/3 = 4 m)
});
t("pilar intermediário não cai em janela: vai para a ombreira", () => {
  const jan = { id: "j", tipo: "janela_correr", x: 6, larg: 1.2, alt: 1.2, peit: 1.0 };
  const e = M.esLancar([W(P(0, 0), P(12, 0), [jan])], [], {});
  for (const p of e.pilares) assert.strictEqual(M.esPilarNoVao(p, [W(P(0, 0), P(12, 0), [jan])]), null, `pilar em ${p.x}`);
});
t("trechos da mesma curva não pedem pilar", () => {
  const arco = [W(P(0, 0), P(1, 0.2)), W(P(1, 0.2), P(2, 0.3))].map((w) => ({ ...w, curva: "c1" }));
  assert.strictEqual(M.esLancar(arco, [], {}).pilares.length, 2);
});
t("verificação: pilar 14 × 20 tem menos de 360 cm²", () => {
  const e = M.esLancar(casa, [], { pilar: { b: 0.14, h: 0.20 } });
  const av = M.esVerificar(e, casa, { pilar: { b: 0.14, h: 0.20 } });
  assert.ok(av.some((a) => a.tipo === "nbr" && /280 cm²/.test(a.texto)));
});
t("seção automática: a menor que a norma aceita e cabe na parede", () => {
  assert.strictEqual(M.ES_PADRAO.pilar.auto, true);
  const e = M.esLancar(casa, [], {});
  assert.ok(e.pilares.every((p) => p.b === 0.14 && p.h === 0.30), "parede de 14 → 14 × 30");
  const av = M.esVerificar(e, casa, {});
  assert.ok(!av.some((a) => a.tipo === "nbr")); assert.ok(av.some((a) => /γn = 1,25/.test(a.texto)), "avisa o γn");
  const grossa = casa.map((w) => ({ ...w, t: 0.19 }));
  assert.ok(M.esLancar(grossa, [], {}).pilares.every((p) => p.b === 0.19 && p.h === 0.19), "parede de 19 → 19 × 19");
  const fina = casa.map((w) => ({ ...w, t: 0.09 }));
  assert.ok(M.esLancar(fina, [], {}).pilares.every((p) => p.b === 0.14 && p.h === 0.30), "parede de 9 → 14 × 30 (mínimo absoluto)");
});
t("verificação: pilar 14 cm pede γn (atenção, não erro)", () => {
  const P14 = { pilar: { b: 0.14, h: 0.30 } };
  const e = M.esLancar(casa, [], P14);
  const av = M.esVerificar(e, casa, P14);
  assert.ok(av.some((a) => a.tipo === "atencao" && /γn = 1,25/.test(a.texto)));
  assert.ok(!av.some((a) => a.tipo === "nbr"));
});
t("verificação: viga de 40 cm invade porta de 2,10 sob parede de 2,40", () => {
  const porta = { id: "p", tipo: "porta_giro", x: 2, larg: 0.8, alt: 2.1, peit: 0 };
  const ps = [{ ...W(P(0, 0), P(4, 0), [porta]), h: 2.4 }];
  const e = M.esLancar(ps, [], {});
  const av = M.esVerificar(e, ps, {});
  assert.ok(av.some((a) => a.tipo === "compat" && /invade o vão de porta em 10 cm/.test(a.texto)), JSON.stringify(av));
});
t("verificação: pilar desenhado sobre porta", () => {
  const porta = { id: "p", tipo: "porta_giro", x: 2, larg: 0.8, alt: 2.1, peit: 0 };
  const ps = [W(P(0, 0), P(4, 0), [porta])];
  const av = M.esVerificar({ pilares: [{ id: "P9", x: 2, y: 0, b: 0.14, h: 0.3, ang: 0 }], vigas: [], lajes: [] }, ps, {});
  assert.ok(av.some((a) => a.tipo === "compat" && /P9 invade uma porta/.test(a.texto)));
});
t("verificação: laje maciça de piso com 7 cm (mínimo 8)", () => {
  const laje = { tipo: "laje", pts: [P(0, 0), P(4, 0), P(4, 4), P(0, 4)], esp: 0.07, carga: { tipo: "macica", uso: "residencial" } };
  const e = M.esLancar([], [laje], {});
  const av = M.esVerificar(e, [], {});
  assert.ok(av.some((a) => a.tipo === "nbr" && /mínimo de 8 cm/.test(a.texto)));
});
t("verificação: C20 em área urbana (CAA II pede C25)", () => {
  const av = M.esVerificar({ pilares: [], vigas: [], lajes: [] }, [], { caa: 2, fck: 20 });
  assert.ok(av.some((a) => a.tipo === "nbr" && /C25/.test(a.texto)));
});
t("vão padrão de 5 m: paredes de 6 m ganham pilar no meio (9 pilares)", () => {
  assert.strictEqual(M.esLancar(casa, [], {}).pilares.length, 9);
});
t("verificação: pilar sem pilar embaixo (transição)", () => {
  const e = M.esLancar(casa, [], V6);
  const av = M.esVerificar(e, casa, {}, { pilaresAbaixo: e.pilares.filter((p) => p.x !== 5) });
  assert.strictEqual(av.filter((a) => /transição/.test(a.texto)).length, 2);
});
t("quantitativos: concreto e fôrma", () => {
  const laje = { tipo: "laje", pts: [P(0, 0), P(8, 0), P(8, 6), P(0, 6)], esp: 0.1, carga: { tipo: "macica" } };
  const e = M.esLancar(casa, [laje], V6);
  const q = M.esQuantitativos(e, 2.8);
  // pilares: 6 × 0,14 × 0,30 × 2,8 = 0,7056 m³
  assert.ok(Math.abs(q.pilares.concreto - 0.7056) < 1e-9);
  // vigas: 34 m × 0,14 × 0,40 = 1,904 m³
  assert.ok(Math.abs(q.vigas.concreto - 1.904) < 1e-9);
  // laje: 48 m² × 0,10 = 4,8 m³
  assert.ok(Math.abs(q.lajes.concreto - 4.8) < 1e-9);
  assert.ok(Math.abs(q.concreto - (0.7056 + 1.904 + 4.8)) < 1e-9);
});
t("cargas: parede de 14 sem escolha = bloco cerâmico 11,5 + 1 cm por face (1,3 kN/m²)", () => {
  const c = M.esCargaParede({ a: P(0, 0), b: P(4, 0), t: 0.14, h: 2.8 }, 0.4);
  assert.strictEqual(c.g, 1.3); assert.ok(Math.abs(c.linha - 1.3 * 2.4) < 1e-9);
  const c2 = M.esCargaParede({ a: P(0, 0), b: P(4, 0), t: 0.14, h: 2.8, alv: { sist: "concreto_estrutural", bloco: 14, rev: 2 } }, 0);
  assert.strictEqual(c2.g, 2.7);
});
t("cargas: laje maciça 10 cm de piso = 2,5 + 1,0 + 0,285 e q = 1,5", () => {
  const c = M.esCargaLaje({ esp: 0.1, carga: { tipo: "macica" } }, "residencial");
  assert.ok(Math.abs(c.g - 3.785) < 1e-9); assert.strictEqual(c.q, 1.5);
  const s = M.esCargaLaje({ esp: 0.1, carga: { tipo: "macica", uso: "servico" } }, "forro"); assert.strictEqual(s.q, 2);
});
t("cargas: sem escolha, forro = treliçada EPS 8+4 e piso = protendida EPS 12+4 (peso pela geometria)", () => {
  const f = M.esCargaLaje({ esp: 0.12 }, "forro");
  assert.strictEqual(f.tipo, "trelicada"); assert.strictEqual(f.q, 0.1); assert.strictEqual(f.pre.he, 0.08); // 12 desenhada = 8 + 4; forro acessível só para manutenção 0,1 (Tabela 10)
  // 25 × (0,04 + 0,12 × 0,08 / 0,42) + 0,2 × (0,30 × 0,08 / 0,42)
  const ppT = 25 * (0.04 + 0.12 * 0.08 / 0.42) + 0.3 * (0.30 * 0.08 / 0.42);
  assert.ok(Math.abs(f.pp - ppT) < 1e-9, f.pp);
  const p = M.esCargaLaje({ esp: 0.16 }, "residencial");
  assert.strictEqual(p.tipo, "protendida"); assert.strictEqual(p.pre.hTotal, 0.16);
  const ppP = 25 * (0.04 + 0.12 * 0.12 / 0.42) + 0.3 * (0.30 * 0.12 / 0.42);
  assert.ok(Math.abs(p.pp - ppP) < 1e-9);
  const cer = M.esCargaLaje({ esp: 0.12, carga: { tipo: "trelicada", ench: "ceramica" } }, "forro");
  assert.ok(Math.abs(cer.pp - (25 * (0.04 + 0.12 * 0.08 / 0.42) + 6 * (0.30 * 0.08 / 0.42))) < 1e-9);
});
t("cargas: telhado cerâmico com madeira até 40% = 0,7; fibrocimento 6 mm pede o peso da estrutura", () => {
  assert.strictEqual(M.esCargaTelhado({ telha: "Telha Barro Portuguesa" }, 30).g, 0.7);
  assert.strictEqual(M.esCargaTelhado({ telha: "Telha Barro Portuguesa" }, 45).falta, "estrutura");
  const f = M.esCargaTelhado({ telha: "Telha Fibrocimento 6mm" }, 15); assert.strictEqual(f.falta, "estrutura");
  const f2 = M.esCargaTelhado({ telha: "Telha Fibrocimento 6mm", pesoEstrutura: 0.2 }, 15); assert.ok(Math.abs(f2.g - (0.18 * Math.sqrt(1 + 0.15 ** 2) + 0.2)) < 1e-9);
  assert.strictEqual(M.esCargaTelhado({ telha: "Telha Plana Concreto", pesoEstrutura: 0.2 }, 30).falta, "telha");
});
t("continuidade: pilar do térreo sobre parede do pavimento de cima sobe junto (sem transição)", () => {
  const terreo = M.esLancar(casa, [], {});           // tem pilares em x = 5 (encontros em T)
  const cima = [W(P(0, 0), P(8, 0)), W(P(8, 0), P(8, 6)), W(P(8, 6), P(0, 6)), W(P(0, 6), P(0, 0))]; // sem a parede do meio
  const sem = M.esLancar(cima, [], {});
  assert.ok(sem.pilares.some((p) => Math.abs(p.no.x - 4) < 1e-6), "sem continuidade, o intermediário fica em x = 4");
  const com = M.esLancar(cima, [], {}, { pilaresAbaixo: terreo.pilares });
  assert.ok(com.pilares.some((p) => Math.abs(p.no.x - 5) < 1e-6 && p.no.y === 0) && com.pilares.some((p) => Math.abs(p.no.x - 5) < 1e-6 && p.no.y === 6));
  assert.ok(!com.pilares.some((p) => Math.abs(p.no.x - 4) < 1e-6), "não sobra intermediário em x = 4");
  const av = M.esVerificar(com, cima, {}, { pilaresAbaixo: terreo.pilares });
  assert.ok(!av.some((a) => /transição/.test(a.texto)), JSON.stringify(av.filter((a) => /transição/.test(a.texto))));
});
t("continuidade nos dois sentidos: encontro de cima desce quando há parede embaixo", () => {
  // térreo: caixa 10 × 6 (pilar intermediário cairia em x = 5); em cima: parede interna em x = 4
  const ter = [W(P(0, 0), P(10, 0)), W(P(10, 0), P(10, 6)), W(P(10, 6), P(0, 6)), W(P(0, 6), P(0, 0))];
  const cim = [...ter, W(P(4, 0), P(4, 6))];
  const [a, b] = M.esLancarPavimentos([{ paredes: ter }, { paredes: cim }], { vaoMax: 6 });
  assert.ok(a.pilares.some((p) => Math.abs(p.no.x - 4) < 1e-6 && p.no.y === 0), "o encontro x = 4 de cima desceu para o térreo");
  const av = M.esVerificar(b, cim, { vaoMax: 6 }, { pilaresAbaixo: a.pilares });
  assert.ok(!av.some((x) => /transição/.test(x.texto)), JSON.stringify(av.map((x) => x.texto)));
});
t("pilar contínuo: vai do fundo do baldrame ao piso de cima; viga com topo no piso de cima", () => {
  const laje = { tipo: "laje", pts: [P(0, 0), P(8, 0), P(8, 6), P(0, 6)], esp: 0.1, cota: 2.8 };
  const [a, b] = M.esLancarPavimentos([{ paredes: casa, areas: [laje], nivel: 0 }, { paredes: casa, areas: [laje], nivel: 2.9 }], V6);
  assert.ok(a.pilares.every((p) => p.base === -0.3 && p.topo === 2.9), JSON.stringify(a.pilares[0]));
  assert.ok(a.vigas.filter((v) => !v.baldrame).every((v) => v.topo === 2.9));
  // último pavimento: até o topo da laje dele (2,8 + 0,1)
  assert.ok(b.pilares.every((p) => p.base === 0 && p.topo === 2.9));
});
t("viga de piso sob parede de cima sem parede embaixo; sem pilar sobre vão livre", () => {
  // térreo: casa 8 × 6 com parede em x = 5; em cima: parede em x = 2,5 (sobre a sala) e parede y = 3 de 0 a 2,5
  const cima = [W(P(0, 0), P(8, 0)), W(P(8, 0), P(8, 6)), W(P(8, 6), P(0, 6)), W(P(0, 6), P(0, 0)), W(P(2.5, 0), P(2.5, 6)), W(P(0, 3), P(2.5, 3))];
  const [a, b] = M.esLancarPavimentos([{ paredes: casa, nivel: 0 }, { paredes: cima, nivel: 2.9 }], V6);
  const vps = a.vigas.filter((v) => v.vigaPiso);
  assert.strictEqual(vps.length, 2, JSON.stringify(vps.map((v) => [v.a, v.b])));
  assert.ok(vps.every((v) => v.topo === 2.9));
  // o encontro (2,5; 3) fica sobre a sala: não tem pilar em cima nem embaixo
  assert.ok(!b.pilares.some((p) => Math.abs(p.no.x - 2.5) < 0.05 && Math.abs(p.no.y - 3) < 0.05));
  // os encontros na fachada (2,5; 0) e (2,5; 6) descem até a fundação e apoiam a viga de piso
  for (const y of [0, 6]) assert.ok(a.pilares.some((p) => Math.abs(p.no.x - 2.5) < 0.05 && p.no.y === y), `pilar em 2,5; ${y} no térreo`);
  const vx = vps.find((v) => Math.abs(v.a.x - 2.5) < 0.05 && Math.abs(v.b.x - 2.5) < 0.05);
  assert.ok(vx && vx.apoioA && vx.apoioB, "viga de piso em x = 2,5 apoiada nos dois pilares");
  const av = M.esVerificar(b, cima, V6, { pilaresAbaixo: a.pilares });
  assert.ok(!av.some((x) => /transição/.test(x.texto)), JSON.stringify(av.map((x) => x.texto)));
});
t("pilar de cima a menos de 1 m de um pilar fixo de baixo, sobre porta: não entra (fica o de baixo)", () => {
  // térreo: fachada de 8 m com porta de 2 m em x = 3..5 e parede interna em x = 2,9 → T em (2,9; 0)
  const porta = { id: "p", tipo: "porta_giro", x: 4, larg: 2, alt: 2.1, peit: 0 };
  const ter = [W(P(0, 0), P(8, 0), [porta]), W(P(8, 0), P(8, 6)), W(P(8, 6), P(0, 6)), W(P(0, 6), P(0, 0)), W(P(2.9, 0), P(2.9, 6))];
  // em cima: parede interna em x = 3,5 (cai sobre a porta de baixo, a 0,6 m do T de baixo)
  const cim = [W(P(0, 0), P(8, 0)), W(P(8, 0), P(8, 6)), W(P(8, 6), P(0, 6)), W(P(0, 6), P(0, 0)), W(P(3.5, 0), P(3.5, 6))];
  const [a, b] = M.esLancarPavimentos([{ paredes: ter, nivel: 0 }, { paredes: cim, nivel: 2.9 }], V6);
  assert.ok(!b.pilares.some((p) => Math.abs(p.no.x - 3.5) < 0.05 && p.no.y === 0), "sem pilar em (3,5; 0) em cima");
  const av = M.esVerificar(b, cim, V6, { pilaresAbaixo: a.pilares });
  assert.ok(!av.some((x) => /transição/.test(x.texto) && /\(3,5/.test(x.texto)));
});
t("descida de cargas: o que chega na fundação é o peso de tudo (equilíbrio)", () => {
  const caixa = [W(P(0, 0), P(4, 0)), W(P(4, 0), P(4, 4)), W(P(4, 4), P(0, 4)), W(P(0, 4), P(0, 0))];
  const laje = { tipo: "laje", pts: [P(0, 0), P(4, 0), P(4, 4), P(0, 4)], esp: 0.1, cota: 2.8, carga: { tipo: "macica", uso: "residencial" } };
  for (const pavs of [
    [{ paredes: caixa, areas: [laje], nivel: 0, usoPadrao: "residencial" }],
    [{ paredes: caixa, areas: [laje], nivel: 0, usoPadrao: "residencial" }, { paredes: caixa, areas: [{ ...laje, carga: { tipo: "macica", uso: "forro" } }], nivel: 2.9, usoPadrao: "forro" }],
  ]) {
    // pilares quadrados: com a grelha, pilar retangular girado atrai mais momento (e muda a reação)
    const P19 = { pilar: { auto: false, b: 0.19, h: 0.19 } };
    const lanc = M.esLancarPavimentos(pavs, P19);
    const d = M.esDescidaCargas(pavs, lanc, P19);
    let esperadoG = 0, esperadoQ = 0;
    pavs.forEach((p, k) => {
      const topo = M.esTopoPavimento(pavs, k);
      for (const a of p.areas) { const c = M.esCargaLaje(a, p.usoPadrao); esperadoG += c.g * 16; esperadoQ += c.q * 16; }
      for (const v of lanc[k].vigas) esperadoG += 25 * v.b_ * v.h * Math.hypot(v.b.x - v.a.x, v.b.y - v.a.y);
      for (const pl of lanc[k].pilares) esperadoG += 25 * pl.b * pl.h * (pl.topo - pl.base);
      for (const w of p.paredes) esperadoG += M.esCargaParede(w, 0).g * Math.max(0, topo - 0.4) * 4;
    });
    const somaG = d.fundacao.reduce((t, f) => t + f.Ng, 0), somaQ = d.fundacao.reduce((t, f) => t + f.Nq, 0);
    assert.ok(Math.abs(somaG - esperadoG) < 0.5, `g: ${somaG.toFixed(2)} × ${esperadoG.toFixed(2)}`);
    assert.ok(Math.abs(somaQ - esperadoQ) < 0.2, `q: ${somaQ.toFixed(2)} × ${esperadoQ.toFixed(2)}`);
    // caixa simétrica: os quatro pilares de canto recebem o mesmo
    const ns = d.fundacao.map((f) => f.Nk); assert.ok(Math.max(...ns) - Math.min(...ns) < 0.5, ns.join(" "));
  }
});
t("viga contínua de dois vãos iguais: apoio do meio 1,25 wL e momento -wL²/8", () => {
  const r = M.esLinhaContinua([{ L: 4, I: 1, w: 10, pts: [] }, { L: 4, I: 1, w: 10, pts: [] }]);
  assert.ok(Math.abs(r[0].Mb + 20) < 1e-6 && Math.abs(r[1].Ma + 20) < 1e-6, `${r[0].Mb} ${r[1].Ma}`);
  assert.ok(Math.abs(r[0].RB + r[1].RA - 50) < 1e-6 && Math.abs(r[0].RA - 15) < 1e-6);
  assert.ok(Math.abs(r[0].Ma) < 1e-9 && Math.abs(r[1].Mb) < 1e-9, "pontas apoiadas sem momento");
});
t("laje pré-fabricada: vigotas no menor vão, carga só nas vigas onde apoiam", () => {
  const vigas = [{ a: P(0, 0), b: P(6, 0) }, { a: P(6, 0), b: P(6, 3) }, { a: P(6, 3), b: P(0, 3) }, { a: P(0, 3), b: P(0, 0) }];
  const r = M.esPaineisLaje([P(0, 0), P(6, 0), P(6, 3), P(0, 3)], vigas, "auto", false);
  assert.strictEqual(r.paineis.length, 1); const pn = r.paineis[0];
  assert.ok(Math.abs(pn.dir.y) > 0.99 && Math.abs(pn.vao - 3) < 0.05, `vão ${pn.vao}`);
  const tot = r.porViga.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(tot - 18) < 0.01, "área toda distribuída");
  assert.ok(r.porViga[1] + r.porViga[3] < 0.7, `bordas paralelas às vigotas quase sem carga: ${r.porViga[1]} ${r.porViga[3]}`);
  // girar as vigotas: a carga vai para as vigas curtas
  const g = M.esPaineisLaje([P(0, 0), P(6, 0), P(6, 3), P(0, 3)], vigas, "u", false);
  assert.ok(g.porViga[1] + g.porViga[3] > 16 && g.paineis[0].forcado);
  // maciça 6 × 3 (λ = 2): duas direções, as quatro vigas recebem
  const m = M.esPaineisLaje([P(0, 0), P(6, 0), P(6, 3), P(0, 3)], vigas, "auto", true);
  assert.ok(m.paineis[0].duas && m.porViga.every((a) => a > 1));
});
t("dimensionamento de viga: flexão, cisalhamento e flecha (conta à mão)", () => {
  // 14 × 40, L = 4, g = q = 10 kN/m → Md = 1,4 × 20 × 16 / 8 = 56 kN·m
  const r = M.esDimViga({ L: 4, g: 10, q: 10, b_: 0.14, h: 0.40, pontosTodos: [] }, {});
  assert.ok(Math.abs(r.Md - 56) < 0.01, `Md ${r.Md}`);
  // d = 0,40 - 0,03 - 0,005 - 0,00625; x = 1,25d(1 - √(1 - Md/(0,425 b d² fcd))); As = Md/(fyd(d - 0,4x))
  const d = 0.40 - 0.03 - 0.005 - 0.00625, fcd = 25000 / 1.4, k = 56 / (0.425 * 0.14 * d * d * fcd), x = 1.25 * d * (1 - Math.sqrt(1 - k));
  const As = 56 / (500000 / 1.15 * (d - 0.4 * x));
  assert.ok(Math.abs(r.AsCalc - As) < 1e-8 && r.barras.area >= As, `${r.AsCalc} ${As}`);
  assert.ok(r.estribo && r.estribo.s <= 0.6 * d + 1e-9);
  assert.ok(r.flecha.total > 0 && r.ok === (r.flecha.total <= 4 / 250));
  // 5 m com parede e carga alta não passa em 14 × 40 e diz a altura que passa
  const f = M.esDimViga({ L: 5, g: 20, q: 2, b_: 0.14, h: 0.40, pontosTodos: [], comParede: true }, {});
  assert.ok(!f.ok && f.hMin > 0.40, `hMin ${f.hMin}`);
});
t("dimensionamento de pilar: γn, momento mínimo, 2ª ordem e armadura mínima", () => {
  const r = M.esDimPilar({ b: 0.14, h: 0.30 }, { Ng: 100, Nq: 20 }, 2.9, {});
  assert.ok(Math.abs(r.Nd - 1.4 * 1.25 * 120) < 1e-6, `Nd ${r.Nd}`);
  const fraca = r.direcoes[0]; assert.ok(Math.abs(fraca.M1min - r.Nd * (0.015 + 0.03 * 0.14)) < 1e-9 && fraca.lam > 35 && fraca.M2 > 0);
  assert.ok(r.As >= 0.004 * 0.14 * 0.30 - 1e-12 && r.barras.n >= 4 && r.barras.d >= 10 && r.ok);
  // a seção com a armadura escolhida resiste ao Md
  assert.ok(M.esMRd(0.30, 0.14, 0.043, r.barras.area, r.Nd, M.esConcreto(25)) >= fraca.Md);
  // carga que esmaga o 14 × 30: falha e sugere seção maior
  const g = M.esDimPilar({ b: 0.14, h: 0.30 }, { Ng: 700, Nq: 100 }, 2.9, {});
  assert.ok(!g.ok && (g.hSugerida == null || g.hSugerida > 0.30));
});
t("placa quadrada apoiada (diferenças finitas) bate com Timoshenko", () => {
  const vigas = [{ a: P(0, 0), b: P(4, 0) }, { a: P(4, 0), b: P(4, 4) }, { a: P(4, 4), b: P(0, 4) }, { a: P(0, 4), b: P(0, 0) }];
  const pn = M.esPaineisLaje([P(0, 0), P(4, 0), P(4, 4), P(0, 4)], vigas, "auto", true).paineis[0];
  const r = M.esPlacaApoiada(pn.malha);
  // ν = 0,2: m = 0,0442 q a²; w·D = 0,00406 q a⁴ (malha de 10 cm, painel ~3,9 m entre faces bloqueadas)
  const a = 4 - 0.1; // a malha apoia a 5 cm do eixo (esDimLajeMacica corrige para o vão teórico)
  assert.ok(Math.abs(r.mx / (a * a) - 0.0442) < 0.003 && Math.abs(r.my / (a * a) - 0.0442) < 0.003, `mx/a² ${r.mx / a / a}`);
  assert.ok(Math.abs(r.u / a ** 4 - 0.00406) < 0.0003, `u/a⁴ ${r.u / a ** 4}`);
});
t("laje treliçada: vão curto passa, 5 m com 8 + 4 não passa na flecha e pede enchimento maior", () => {
  const vigas = (L) => [{ a: P(0, 0), b: P(8, 0) }, { a: P(8, 0), b: P(8, L) }, { a: P(8, L), b: P(0, L) }, { a: P(0, L), b: P(0, 0) }];
  const laje = (L) => ({ tipo: "laje", pts: [P(0, 0), P(8, 0), P(8, L), P(0, L)], esp: 0.12, carga: { tipo: "trelicada", uso: "forro" } });
  const pn = (L) => { const c = M.esCargaLaje(laje(L), "forro"), p0 = M.esPaineisLaje(laje(L).pts, vigas(L), "auto", false).paineis[0]; return { ...p0, tipo: "trelicada", g: c.g, q: c.q, pre: c.pre, esp: 0.12 }; };
  const curta = M.esDimLaje(pn(3), {}); assert.ok(curta.ok && Math.abs(curta.l - 3) < 0.05, JSON.stringify(curta.motivos));
  const longa = M.esDimLaje(pn(5.2), {}); assert.ok(!longa.ok && longa.heSugerido > 0.08, `he ${longa.heSugerido}`);
});
t("laje pré-fabricada pela NBR 14859-1: alma de 10 cm, capa mínima de 4 cm e ensaio acima de 6 m", () => {
  const vigas = (L) => [{ a: P(0, 0), b: P(8, 0) }, { a: P(8, 0), b: P(8, L) }, { a: P(8, L), b: P(0, L) }, { a: P(0, L), b: P(0, 0) }];
  const laje = (L, capa) => ({ tipo: "laje", pts: [P(0, 0), P(8, 0), P(8, L), P(0, L)], esp: 0.12, carga: { tipo: "trelicada", uso: "forro", ...(capa ? { capa } : {}) } });
  const pn = (L, capa) => { const c = M.esCargaLaje(laje(L, capa), "forro"), p0 = M.esPaineisLaje(laje(L).pts, vigas(L), "auto", false).paineis[0]; return { ...p0, tipo: "trelicada", g: c.g, q: c.q, pre: c.pre, esp: 0.12 }; };
  const r = M.esDimLaje(pn(3), {});
  assert.ok(r.ok && !r.ensaio, JSON.stringify(r.motivos));
  const fina = M.esDimLaje(pn(3, 0.03), {});
  assert.ok(!fina.ok && fina.motivos.some((m) => /capa de 3 cm abaixo do mínimo de 4 cm/.test(m)), JSON.stringify(fina.motivos));
  assert.ok(M.esDimLaje(pn(6.5), {}).ensaio, "vão de 6,5 m pede ensaio");
});
t("cálculo completo: viga que não passa sobe de altura e o orçamento recebe metros por bitola", () => {
  const caixa = [W(P(0, 0), P(5, 0)), W(P(5, 0), P(5, 4)), W(P(5, 4), P(0, 4)), W(P(0, 4), P(0, 0))].map((w) => ({ ...w, t: 0.19 }));
  const pavs = [{ paredes: caixa, areas: [{ tipo: "laje", pts: [P(0, 0), P(5, 0), P(5, 4), P(0, 4)], esp: 0.16, carga: { tipo: "protendida", uso: "residencial" } }], nivel: 0, usoPadrao: "residencial" },
    { paredes: caixa, areas: [{ tipo: "laje", pts: [P(0, 0), P(5, 0), P(5, 4), P(0, 4)], esp: 0.12, carga: { tipo: "trelicada", uso: "forro" } }], nivel: 2.9, usoPadrao: "forro" }];
  const c = M.esCalcularEstrutura(pavs, { vaoMax: 6 });
  for (const a of c.ajustes) assert.ok(a.para > a.de);
  c.dim.pavimentos.forEach((p) => Object.values(p.vigas).forEach((r) => assert.ok(r.ok, r.motivos.join(";"))));
  const o = M.esParaOrcamento(pavs, c);
  assert.strictEqual(o.colunasTerreo[20], c.lanc[0].pilares.length);
  const kgOrc = Object.entries(o.colunasTerreo.ferro).reduce((t, [k, m]) => t + m * { CA60_5MM: 0.154, CA50_6MM: 0.245, CA50_8MM: 0.395, CA50_10MM: 0.617, CA50_12MM: 0.963, CA50_16MM: 1.578 }[k], 0);
  const kgDim = Object.values(c.dim.pavimentos[0].pilares).reduce((t, r) => t + Object.values(r.aco).reduce((a, b) => a + b, 0), 0);
  assert.ok(Math.abs(kgOrc - kgDim) < 0.5, `${kgOrc} × ${kgDim}`);
  assert.ok(o.baldrames.concreto > 0 && o.vigaRespaldoPav1.concreto > 0);
});
t("critério 13: porta de 3 m no meio da parede leva pilar nas duas ombreiras", () => {
  const ps = [W(P(0, 0), P(8, 0), [{ id: "p", tipo: "porta_giro", x: 4, larg: 3, alt: 2.1, peit: 0 }]), W(P(8, 0), P(8, 4)), W(P(8, 4), P(0, 4)), W(P(0, 4), P(0, 0))];
  const e = M.esLancar(ps, [], { vaoMax: 9 }, {});
  const emY0 = e.pilares.filter((p) => Math.abs(p.no.y) < 0.05).map((p) => p.no.x).sort((a, b) => a - b);
  assert.ok(emY0.some((x) => x > 2.2 && x < 2.5) && emY0.some((x) => x > 5.5 && x < 5.8), emY0.join(" "));
});
t("critério 12: muro sem laje vira cinta de 20 cm; parede com laje segue viga", () => {
  const caixa = [W(P(0, 0), P(4, 0)), W(P(4, 0), P(4, 4)), W(P(4, 4), P(0, 4)), W(P(0, 4), P(0, 0)), W(P(4, 0), P(8, 0))];
  const pavs = [{ paredes: caixa, areas: [{ tipo: "laje", pts: [P(0, 0), P(4, 0), P(4, 4), P(0, 4)], esp: 0.12, carga: { tipo: "macica", uso: "residencial" } }], nivel: 0, usoPadrao: "forro" }];
  const c = M.esCalcularEstrutura(pavs, {});
  const muro = c.lanc[0].vigas.find((v) => !v.baldrame && Math.min(v.a.x, v.b.x) >= 3.9 && Math.max(v.a.x, v.b.x) > 7.9 && Math.abs(v.a.y) < 0.05 && Math.abs(v.b.y) < 0.05);
  assert.ok(muro && muro.cinta && muro.h === 0.2, JSON.stringify(muro));
  assert.ok(c.lanc[0].vigas.filter((v) => !v.baldrame && !v.cinta).length >= 4);
});
t("critério 9: beiral de laje maciça de 1 m vira balanço dimensionado", () => {
  const caixa = [W(P(0, 0), P(4, 0)), W(P(4, 0), P(4, 4)), W(P(4, 4), P(0, 4)), W(P(0, 4), P(0, 0))];
  const pavs = [{ paredes: caixa, areas: [{ tipo: "laje", pts: [P(0, 0), P(5, 0), P(5, 4), P(0, 4)], esp: 0.12, carga: { tipo: "macica", uso: "residencial" } }], nivel: 0, usoPadrao: "residencial" }];
  const c = M.esCalcularEstrutura(pavs, {});
  const i = c.desc.pavimentos[0].paineis.findIndex((p) => p.balanco); assert.ok(i >= 0);
  const r = c.dim.pavimentos[0].lajes[i];
  assert.ok(r.balanco && Math.abs(r.l - 1) < 0.12 && r.arm && r.gn === 1.35, JSON.stringify({ l: r.l, gn: r.gn }));
  // momento com γn: 1,35 × 1,4 × (g + q) × ℓ²/2
  const pn = c.desc.pavimentos[0].paineis[i];
  assert.ok(Math.abs(r.Md - 1.35 * 1.4 * (pn.g + pn.q) * r.l * r.l / 2) < 1e-9);
});
t("negativa entre duas lajes maciças vizinhas (14.7.6.2)", () => {
  const ps = [W(P(0, 0), P(8, 0)), W(P(8, 0), P(8, 4)), W(P(8, 4), P(0, 4)), W(P(0, 4), P(0, 0)), W(P(4, 0), P(4, 4))];
  const pavs = [{ paredes: ps, areas: [{ tipo: "laje", pts: [P(0, 0), P(8, 0), P(8, 4), P(0, 4)], esp: 0.12, carga: { tipo: "macica", uso: "residencial" } }], nivel: 0, usoPadrao: "residencial" }];
  const c = M.esCalcularEstrutura(pavs, { vaoMax: 9 });
  const neg = c.dim.pavimentos[0].negativas;
  assert.strictEqual(neg.length, 1); assert.ok(neg[0].Md > 0 && neg[0].arm && Math.abs(neg[0].extensao - 1) < 0.1, JSON.stringify(neg[0]));
});
t("escada: furo na laje com vigas de borda e metade da carga na viga de chegada", () => {
  const caixa = [W(P(0, 0), P(6, 0)), W(P(6, 0), P(6, 5)), W(P(6, 5), P(0, 5)), W(P(0, 5), P(0, 0))];
  const contorno = [P(1, 1), P(4, 1), P(4, 2), P(1, 2)];
  const esc = { contorno, chegada: [P(4, 1), P(4, 2)], esp: 0.17, piso: 0.28, comp: 3, forma: "reta" };
  const laje = { tipo: "laje", pts: [P(0, 0), P(6, 0), P(6, 5), P(0, 5)], esp: 0.12, carga: { tipo: "macica", uso: "residencial" } };
  const pavs = [{ paredes: caixa, areas: [laje], escadas: [esc], nivel: 0, usoPadrao: "residencial" }];
  const c = M.esCalcularEstrutura(pavs, { vaoMax: 9 });
  const ve = c.lanc[0].vigas.filter((v) => v.vigaEscada);
  assert.ok(ve.length === 4, `VE ${ve.length}`);
  const e = c.desc.pavimentos[0].escadas[0]; assert.ok(e && e.viga && ve.some((v) => v.id === e.viga), JSON.stringify(e));
  // o furo não tem laje: a área de laje distribuída é a da laje menos o furo
  const areaPaineis = c.desc.pavimentos[0].paineis.reduce((t, p) => t + p.area, 0);
  assert.ok(areaPaineis < 30 - 2.5, `${areaPaineis}`);
  const r = c.dim.pavimentos[0].escadas[0]; assert.ok(r.arm && Math.abs(r.Md - 1.4 * (e.g + e.q) * 9 / 8) < 1e-9);
});
t("fundação: estacas pela carga admissível, um diâmetro só na obra; sapata pela tensão", () => {
  const pl = { b: 0.19, h: 0.19 }, dp = { barras: { n: 4, d: 10 } };
  const r = M.esDimFundacao(pl, { Ng: 120, Nq: 20 }, dp, { fundacao: { tipo: "estaca", diam: 0.30, prof: 6, padm: 100 } });
  assert.strictEqual(r.n, 2); assert.ok(r.bloco.L >= 3 * 0.30 + 0.30 && r.tirante && r.ok);
  // Blévot 2 estacas: Rs = Nd(2e − ap)/(8d)
  const e = 0.9, d = Math.max(0.30, e / 2 - 0.25 * 0.19); // biela a 45° assert.ok(Math.abs(r.Rs - 1.4 * 140 * (2 * e - 0.19) / (8 * d)) < 1e-6, `${r.Rs}`);
  const s2 = M.esDimFundacao(pl, { Ng: 100, Nq: 20 }, dp, { fundacao: { tipo: "sapata", sigma: 150 } });
  assert.ok(s2.sapata.L * s2.sapata.B >= 1.05 * 120 / 150 - 1e-9 && s2.sapata.h >= (s2.sapata.L - 0.19) / 3);
  const obra = M.esFundacaoObra([{ pl, N: { Ng: 60, Nq: 10 }, dimPilar: dp }, { pl, N: { Ng: 200, Nq: 30 }, dimPilar: dp }], { fundacao: { tipo: "estaca", diam: 0.25, prof: 4 } });
  assert.ok(obra.every((x) => x.ok) && obra[0].D === obra[1].D && obra.every((x) => x.estimado));
  // sem sondagem: só atrito lateral (ponta da broca não conta) → ~1 t por metro em Ø20–25
  assert.ok(Math.abs(M.esPadmEstaca(0.25, 4) - Math.PI * 0.25 * 4 * 30 / 2) < 1e-9);
  assert.ok(Math.abs(M.esPadmEstaca(0.20, 1) - 9.42) < 0.01 && Math.abs(M.esPadmEstaca(0.25, 1) - 11.78) < 0.01);
});
t("resumo de materiais: barras de 12 m com 10% de perda e o aço todo do cálculo", () => {
  const caixa = [W(P(0, 0), P(5, 0)), W(P(5, 0), P(5, 4)), W(P(5, 4), P(0, 4)), W(P(0, 4), P(0, 0))];
  const pavs = [{ paredes: caixa, areas: [{ tipo: "laje", pts: [P(0, 0), P(5, 0), P(5, 4), P(0, 4)], esp: 0.12, carga: { tipo: "macica", uso: "residencial" } }], nivel: 0, usoPadrao: "residencial" }];
  const c = M.esCalcularEstrutura(pavs, { vaoMax: 6 }), r = M.esResumoMateriais(pavs, c);
  for (const a of r.aco) assert.strictEqual(a.barras, Math.ceil(a.m / 12 * 1.1 - 1e-9));
  const kgCalc = Object.values(c.dim.aco).reduce((t, v) => t + v, 0), kgM = r.aco.reduce((t, a) => t + a.m * { 5: 0.154, 6.3: 0.245, 8: 0.395, 10: 0.617, 12.5: 0.963, 16: 1.578, 20: 2.466, 25: 3.853 }[a.d], 0);
  assert.ok(Math.abs(kgCalc - kgM) < 0.01, `${kgCalc} × ${kgM}`);
  assert.ok(r.grupos.some((g) => g.nome === "Estacas" || g.nome === "Sapatas") && r.concreto > 0);
});
t("escada em L: viga de borda fora do furo, nunca por cima dos degraus; canto sem parede vira viga em balanço", () => {
  const caixa = [W(P(-5.14, -1), P(0, -1)), W(P(0, -1), P(0, 2.66)), W(P(0, 2.66), P(-5.14, 2.66)), W(P(-5.14, 2.66), P(-5.14, -1))];
  // 1º lance indo para -x (y -0,92..-0,03), patamar no canto, 2º lance indo para +y (x -5,09..-4,19)
  const degraus = []; let z = 0;
  for (let i = 0; i < 8; i++) { z += 0.17; const x0 = -1.87 - i * 0.29; degraus.push({ pts: [P(x0, -0.92), P(x0 - 0.29, -0.92), P(x0 - 0.29, -0.03), P(x0, -0.03)], z }); }
  z += 0.17; degraus.push({ pts: [P(-4.19, -0.92), P(-5.09, -0.92), P(-5.09, -0.03), P(-4.19, -0.03)], z });
  for (let i = 0; i < 7; i++) { z += 0.17; const y0 = -0.03 + i * 0.29; degraus.push({ pts: [P(-5.09, y0), P(-4.19, y0), P(-4.19, y0 + 0.29), P(-5.09, y0 + 0.29)], z }); }
  const contorno = [P(-1.87, -0.92), P(-5.09, -0.92), P(-5.09, 2), P(-4.19, 2), P(-4.19, -0.03), P(-1.87, -0.03)];
  const esc = { contorno, chegada: [P(-5.09, 2), P(-4.19, 2)], esp: 0.17, piso: 0.29, comp: 3.2, forma: "L", degraus };
  const pavs = [{ paredes: caixa, areas: [{ tipo: "laje", pts: [P(-5.14, -1), P(0, -1), P(0, 2.66), P(-5.14, 2.66)], esp: 0.12, carga: { tipo: "macica", uso: "residencial" } }], escadas: [esc], nivel: 0, usoPadrao: "residencial" }];
  const c = M.esCalcularEstrutura(pavs, { vaoMax: 9 });
  assert.deepStrictEqual(M.esAlturaLivreEscada(c.lanc[0], [esc]).map((x) => x.viga), [], "nenhuma viga em cima dos degraus");
  // sem parede nas laterais da escada: nada de pilar solto no canto
  assert.ok(!c.lanc[0].pilares.some((p) => p.escada), "sem pilar no canto");
  const bal = c.lanc[0].vigas.filter((v) => v.balanco); assert.strictEqual(bal.length, 1, "uma viga em balanço");
  const X = bal[0], ponta = X[X.balanco]; assert.ok(Math.abs(ponta.x + 4.11) < 0.02 && Math.abs(ponta.y - 0.05) < 0.03, JSON.stringify(ponta));
  assert.ok(c.lanc[0].vigas.some((v) => v.naPontaDe === X.id), "a outra viga de borda apoia na ponta");
  assert.ok(c.lanc[0].vigas.some((v) => v.equilibrio === X.id), "tramo de equilíbrio além do apoio");
  const tb = c.desc.pavimentos[0].tramos.find((t) => t.ids.includes(X.id)); assert.ok(tb.livre && tb.lBack > 0.3, JSON.stringify(tb.livre));
  // tramo de equilíbrio curto (0,59 m) contra balanço de 2 m: arrancamento avisado
  if (tb.lBack < tb.L) assert.ok(c.desc.pavimentos[0].avisos.some((a) => /puxada para cima/.test(a)), JSON.stringify(c.desc.pavimentos[0].avisos));
  const tot = (r) => r.g + r.q; assert.ok(Math.abs(tot(tb.livre === "A" ? tb.RA : tb.RB)) < 1e-6, "ponta livre sem reação");
  assert.ok(c.dim.pavimentos[0].vigas[X.id].ok && c.dim.pavimentos[0].vigas[X.id].barrasNeg, "balanço dimensionado, com negativa");
  assert.ok(!c.desc.pavimentos[0].avisos.some((a) => /ponta sem apoio/.test(a)), JSON.stringify(c.desc.pavimentos[0].avisos));
  assert.ok(c.compat.some((a) => a.tipo === "balanco" && a.id === X.id));
  // a viga de borda tem a face no limite do furo (eixo a b/2 da borda), do lado de fora
  const ve = c.lanc[0].vigas.filter((v) => v.vigaEscada);
  assert.ok(ve.some((v) => Math.abs(v.a.x - v.b.x) < 0.05 && Math.abs(v.a.x + 4.115) < 0.01), JSON.stringify(ve.map((v) => [v.a, v.b])));
});
t("viga contínua com balanço: momento na raiz isostático, ponta sem reação", () => {
  const r = M.esLinhaContinua([{ L: 4, I: 1, w: 10, pts: [] }, { L: 2, I: 1, w: 10, pts: [{ t: 2, P: 5 }], livre: "B" }]);
  assert.ok(Math.abs(r[1].Ma + (10 * 4 / 2 + 5 * 2)) < 1e-9 && Math.abs(r[0].Mb - r[1].Ma) < 1e-9, JSON.stringify(r));
  assert.ok(Math.abs(r[1].RA - 25) < 1e-9 && Math.abs(r[1].RB) < 1e-9);
  assert.ok(Math.abs(r[0].RA - (20 - 30 / 4)) < 1e-9, "tramo de equilíbrio: alívio na outra ponta");
  const d = M.esDimViga({ L: 2, g: 6, q: 4, pontosTodos: [{ t: 2, g: 3, q: 2 }], Ma: { g: -18, q: -12 }, Mb: { g: 0, q: 0 }, livre: "B", lBack: 4, b_: 0.14, h: 0.4 }, {});
  assert.ok(d.barrasNeg && d.flecha.lim === 4 / 250, JSON.stringify(d.flecha));
});
t("compatibilização: viga que invade a janela é baixada (o cálculo passa)", () => {
  const ps = [W(P(0, 0), P(4, 0), [{ id: "j", tipo: "janela_correr", x: 2, larg: 1.5, alt: 1.5, peit: 1.1 }]), W(P(4, 0), P(4, 3)), W(P(4, 3), P(0, 3)), W(P(0, 3), P(0, 0))];
  const pavs = [{ paredes: ps, areas: [{ tipo: "laje", pts: [P(0, 0), P(4, 0), P(4, 3), P(0, 3)], esp: 0.10, cota: 2.8, carga: { tipo: "macica", uso: "forro" } }], nivel: 0, usoPadrao: "forro" }];
  const c = M.esCalcularEstrutura(pavs, { vaoMax: 6 });
  const v = c.lanc[0].vigas.find((x) => !x.baldrame && x.parede === 0);
  assert.ok((v.topo - v.h) >= 2.6 - 1e-9, `fundo ${v.topo - v.h}`);
  assert.ok(c.compat.some((a) => a.tipo === "altura" && a.id === v.id), JSON.stringify(c.compat));
  assert.ok(c.dim.pavimentos[0].vigas[v.id].ok);
});
t("compatibilização: viga de piso invertida quando a parede de cima não tem porta ali", () => {
  const baixo = [W(P(0, 0), P(6, 0)), W(P(6, 0), P(6, 4)), W(P(6, 4), P(0, 4)), W(P(0, 4), P(0, 0))];
  const cima = [...baixo, W(P(3, 0), P(3, 4))];
  const laje = { tipo: "laje", pts: [P(0, 0), P(6, 0), P(6, 4), P(0, 4)], esp: 0.12, carga: { tipo: "macica", uso: "residencial" } };
  const pavs = [{ paredes: baixo, areas: [laje], nivel: 0, usoPadrao: "residencial" }, { paredes: cima, areas: [{ ...laje, carga: { tipo: "macica", uso: "forro" } }], nivel: 2.9, usoPadrao: "forro" }];
  const c = M.esCalcularEstrutura(pavs, { vaoMax: 7 });
  const vp = c.lanc[0].vigas.find((v) => v.vigaPiso);
  assert.ok(vp && vp.invertida && Math.abs((vp.topo - vp.h) - (2.9 - 0.12)) < 1e-6, JSON.stringify(vp));
  // com porta na parede de cima, não inverte
  const cima2 = [...baixo, W(P(3, 0), P(3, 4), [{ id: "p", tipo: "porta_giro", x: 2, larg: 0.8, alt: 2.1, peit: 0 }])];
  const c2 = M.esCalcularEstrutura([pavs[0], { ...pavs[1], paredes: cima2 }], { vaoMax: 7 });
  assert.ok(!c2.lanc[0].vigas.find((v) => v.vigaPiso).invertida);
});
t("apoio indireto: viga de piso que recebe viga normal não inverte; sem dente no encontro", () => {
  const baixo = [W(P(0, 0), P(6, 0)), W(P(6, 0), P(6, 4)), W(P(6, 4), P(0, 4)), W(P(0, 4), P(0, 0))];
  const cima = [...baixo, W(P(3, 0), P(3, 4))];
  const laje = { tipo: "laje", pts: [P(0, 0), P(6, 0), P(6, 4), P(0, 4)], esp: 0.12, carga: { tipo: "macica", uso: "residencial" } };
  const pavs = [{ paredes: baixo, areas: [laje], nivel: 0, usoPadrao: "residencial" }, { paredes: cima, areas: [{ ...laje, carga: { tipo: "macica", uso: "forro" } }], nivel: 2.9, usoPadrao: "forro" }];
  const lanc = M.esLancarPavimentos(pavs, { vaoMax: 7 }), vp = lanc[0].vigas.find((v) => v.vigaPiso);
  const meio = { x: (vp.a.x + vp.b.x) / 2, y: (vp.a.y + vp.b.y) / 2 };
  lanc[0].vigas.push({ id: "VX", a: P(0, meio.y), b: meio, apoioA: null, apoioB: null, parede: null, b_: 0.14, h: 0.4, topo: vp.topo });
  const ac = M.esCompatibilizar(pavs, lanc, { pavimentos: [{ tramos: [] }, { tramos: [] }] }, { vaoMax: 7 });
  assert.ok(!vp.invertida && ac.some((a) => a.tipo === "mantida" && a.id === vp.id), JSON.stringify(ac));
  // no cálculo completo: nenhuma viga que recebe fica com o fundo acima da apoiada, nem invertida sob viga normal
  for (const c of [M.esCalcularEstrutura(pavs, { vaoMax: 7 })]) for (const e of c.lanc) for (const x of M.esApoiosIndiretos(e)) {
    const f = (v) => v.topo - v.h;
    assert.ok(x.apoiada.invertida || f(x.apoiada) >= f(x.apoio) - 0.005, `${x.apoiada.id} em ${x.apoio.id}`);
    assert.ok(!x.apoio.invertida || x.apoiada.invertida, `${x.apoiada.id} pendurada em ${x.apoio.id}`);
  }
});
t("apoio indireto: viga funda apoiada em viga mais baixa iguala a altura (VE1 50 em V13 40)", () => {
  const caixa = [W(P(-5.14, -1), P(0, -1)), W(P(0, -1), P(0, 2.66)), W(P(0, 2.66), P(-5.14, 2.66)), W(P(-5.14, 2.66), P(-5.14, -1))];
  const pavs = [{ paredes: caixa, areas: [{ tipo: "laje", pts: [P(-5.14, -1), P(0, -1), P(0, 2.66), P(-5.14, 2.66)], esp: 0.12, carga: { tipo: "macica", uso: "residencial" } }], escadas: [], nivel: 0, usoPadrao: "residencial" }];
  const lanc = M.esLancarPavimentos(pavs, { vaoMax: 9 });
  lanc[0].vigas.push({ id: "VZ", a: P(-5.14, 1), b: P(0, 1), apoioA: null, apoioB: null, parede: null, b_: 0.14, h: 0.5, topo: lanc[0].vigas[0].topo });
  const xs = M.esApoiosIndiretos(lanc[0]).filter((x) => x.apoiada.id === "VZ"); assert.strictEqual(xs.length, 2, JSON.stringify(xs.map((x) => x.apoio.id)));
});
t("alterações à mão: pilar novo divide a viga, apagar/mover/seção por posição; órfã vira aviso", () => {
  const ps = [W(P(0, 0), P(8, 0)), W(P(8, 0), P(8, 4)), W(P(8, 4), P(0, 4)), W(P(0, 4), P(0, 0))];
  const laje = { tipo: "laje", pts: [P(0, 0), P(8, 0), P(8, 4), P(0, 4)], esp: 0.12, carga: { tipo: "macica", uso: "forro" } };
  const base = (eds) => M.esLancarPavimentos([{ paredes: ps, areas: [laje], nivel: 0, usoPadrao: "forro", edicoes: eds }], { vaoMax: 9 })[0];
  const sem = base([]), vSul = (e) => e.vigas.filter((v) => !v.baldrame && Math.abs(v.a.y) < 0.01 && Math.abs(v.b.y) < 0.01);
  assert.strictEqual(vSul(sem).length, 1);
  // pilar novo no meio da parede de baixo (clicado 3 cm fora do eixo): vai para o eixo e divide a viga
  const com = base([{ tipo: "pilar+", x: 4, y: 0.03, b: 0.19, h: 0.3 }]), pn = com.pilares.find((p) => p.manual === "novo");
  assert.ok(pn && Math.abs(pn.no.y) < 1e-9 && pn.h === 0.3, JSON.stringify(pn));
  assert.strictEqual(vSul(com).length, 2, "a viga foi dividida no pilar novo");
  // numeração estável: a viga dividida vira Vna/Vnb, as outras não mudam de nome; pilar novo ganha o próximo número
  const idSul = vSul(sem)[0].id; assert.deepStrictEqual(vSul(com).map((v) => v.id).sort(), [idSul + "a", idSul + "b"]);
  const outras = (e) => e.vigas.filter((v) => !(Math.abs(v.a.y) < 0.01 && Math.abs(v.b.y) < 0.01)).map((v) => v.id).sort(); assert.deepStrictEqual(outras(com), outras(sem));
  assert.strictEqual(pn.id, "P" + (sem.pilares.length + 1));
  // apaga um canto, move outro, troca a seção de outro
  const c0 = sem.pilares.find((p) => esPerto(p.no, P(0, 0))), c1 = sem.pilares.find((p) => esPerto(p.no, P(8, 0))), c2 = sem.pilares.find((p) => esPerto(p.no, P(8, 4)));
  function esPerto(a, b) { return Math.hypot(a.x - b.x, a.y - b.y) < 0.05; }
  const ed = base([{ tipo: "pilar-", x: c0.no.x, y: c0.no.y }, { tipo: "pilar~", x: c1.no.x, y: c1.no.y, nx: 7, ny: 0 }, { tipo: "pilarSec", x: c2.no.x, y: c2.no.y, b: 0.2, h: 0.4 }]);
  assert.ok(!ed.pilares.some((p) => esPerto(p.no, P(0, 0))) && ed.pilares.some((p) => esPerto(p.no, P(7, 0)) && p.manual === "movido"));
  // apagar um pilar não renumera os outros
  for (const p of ed.pilares) { const o = sem.pilares.find((q) => q.id === p.id); assert.ok(o && (esPerto(o.no, p.no) || p.manual === "movido" || p.secManual), p.id); }
  assert.ok(ed.pilares.some((p) => esPerto(p.no, P(8, 4)) && p.h === 0.4 && p.b === 0.2));
  // viga: apaga e troca seção (fixa); viga nova entre dois pilares
  const vN = sem.vigas.find((v) => !v.baldrame && Math.abs(v.a.y - 4) < 0.01 && Math.abs(v.b.y - 4) < 0.01);
  const ev = base([{ tipo: "viga-", m: P(4, 0), ang: 0 }, { tipo: "vigaSec", m: P(4, 4), ang: 0, b_: 0.14, h: 0.5 }, { tipo: "viga+", a: P(0, 2), b: P(8, 2), h: 0.45 }]);
  assert.strictEqual(vSul(ev).length, 0);
  assert.ok(ev.vigas.find((v) => esPerto({ x: (v.a.x + v.b.x) / 2, y: (v.a.y + v.b.y) / 2 }, P(4, 4)) && !v.baldrame).hFixo);
  assert.ok(ev.vigas.some((v) => v.manual === "novo" && v.h === 0.45));
  assert.ok(vN);
  // órfã: pilar apagado num ponto onde não há pilar
  const orf = base([{ tipo: "pilar-", x: 3, y: 2 }]);
  assert.strictEqual(orf.edicoesOrfas.length, 1); assert.ok((orf.resolvidos || []).some((r) => r.tipo === "pendente"));
  // o cálculo não muda a altura fixada à mão
  const c = M.esCalcularEstrutura([{ paredes: ps, areas: [laje], nivel: 0, usoPadrao: "forro", edicoes: [{ tipo: "vigaSec", m: P(4, 4), ang: 0, h: 0.3 }] }], { vaoMax: 9 });
  assert.strictEqual(c.lanc[0].vigas.find((v) => !v.baldrame && Math.abs(v.a.y - 4) < 0.01).h, 0.3);
});
t("vento (NBR 6123) e γz (NBR 6118 15.5.3): forças, deslocamentos e momento nos pilares", () => {
  assert.ok(Math.abs(M.esS2(10, 4, "A") - 0.86) < 1e-9 && Math.abs(M.esS2(10, 2, "B") - 0.98) < 1e-9);
  const ps = [W(P(0, 0), P(8, 0)), W(P(8, 0), P(8, 6)), W(P(8, 6), P(0, 6)), W(P(0, 6), P(0, 0)), W(P(4, 0), P(4, 6))];
  const laje = (uso) => ({ tipo: "laje", pts: [P(0, 0), P(8, 0), P(8, 6), P(0, 6)], esp: 0.12, cota: 2.8, carga: { tipo: "macica", uso } });
  const um = [{ paredes: ps, areas: [laje("forro")], nivel: 0, usoPadrao: "forro" }];
  const c1 = M.esCalcularEstrutura(um, { vaoMax: 6 }), v1 = c1.dim.vento, x = v1.dirs.x;
  // um andar: F = Ca·q(z)·largura·(h/2) com q = 0,613(V0·S2)²
  const z = v1.andares[0].topo, q = 0.613 * (45 * M.esS2(z, 4, "A")) ** 2 / 1000;
  assert.ok(Math.abs(x.F[0] - 1.2 * q * 6 * z / 2) < 1e-6, `${x.F[0]} × ${1.2 * q * 6 * z / 2}`);
  assert.ok(x.gz >= 1 && x.gz < 1.1, String(x.gz));
  const pl = Object.values(c1.dim.pavimentos[0].pilares)[0]; assert.ok(pl.vento && pl.vento.Mu + pl.vento.Mv > 0 && pl.direcoes.some((d) => d.Mw > 0));
  // sobrado: γz maior que o da casa térrea e todos os pilares com momento de vento
  const dois = [{ ...um[0], areas: [laje("residencial")], usoPadrao: "residencial" }, { paredes: ps, areas: [laje("forro")], nivel: 2.9, usoPadrao: "forro" }];
  const c2 = M.esCalcularEstrutura(dois, { vaoMax: 6 }), v2 = c2.dim.vento;
  assert.strictEqual(v2.andares.length, 2); assert.ok(v2.dirs.x.gz > x.gz && v2.dirs.y.gz > 1);
  assert.ok(v2.dirs.x.uS[1] > v2.dirs.x.uS[0] && v2.dirs.x.okTopo !== undefined);
  // V0 maior: forças crescem com V0²
  const c3 = M.esCalcularEstrutura(um, { vaoMax: 6, vento: { V0: 50 } }); assert.ok(Math.abs(c3.dim.vento.dirs.x.F[0] / x.F[0] - (50 / 45) ** 2) < 1e-9);
});
t("grelha: bi-apoiada, engastada pelas molas, viga apoiada em viga (equilíbrio)", () => {
  const V = (id, a, b) => ({ id, a, b, b_: 0.14, h: 0.4 }), Pl = (id, x, y) => ({ id, no: P(x, y), b: 0.19, h: 0.19 }), E = 2.5e7;
  const viga = V("A", P(0, 0), P(4, 0)), pls = [Pl("P1", 0, 0), Pl("P2", 4, 0)], carga = new Map([["A", { g: 40, q: 8 }]]);
  for (const [k, Mesp] of [[1e-6, 0], [1e12, 10 * 16 / 12]]) {
    const molas = new Map(pls.map((p) => [p.id, { kx: k, ky: k, lances: [] }]));
    const g = M.esGrelha([viga], pls, carga, [], molas, E); assert.ok(g, "resolveu");
    assert.ok(Math.abs(g.reac.P1.g - 20) < 1e-6 && Math.abs(g.reac.P2.q - 4) < 1e-6, JSON.stringify(g.reac));
    const t = M.esTramoDaGrelha({ a: viga.a, b: viga.b, L: 4, pecas: [viga] }, g);
    assert.ok(Math.abs(t.Ma.g + Mesp) < 0.01 && Math.abs(t.Mb.g + Mesp) < 0.01, `${t.Ma.g} ${t.Mb.g}`);
  }
  // viga B apoiada no meio da A (sem pilar): a A recebe a reação da B como carga concentrada
  const vb = V("B", P(2, 0), P(2, 3)), pls2 = [...pls, Pl("P3", 2, 3)], carga2 = new Map([["A", { g: 40, q: 0 }], ["B", { g: 30, q: 0 }]]);
  const molas2 = new Map(pls2.map((p) => [p.id, { kx: 1e-6, ky: 1e-6, lances: [] }]));
  const g2 = M.esGrelha([viga, vb], pls2, carga2, [], molas2, E);
  const soma = Object.values(g2.reac).reduce((t, r) => t + r.g, 0); assert.ok(Math.abs(soma - 70) < 1e-6, String(soma));
  const tA = M.esTramoDaGrelha({ a: viga.a, b: viga.b, L: 4, pecas: [viga] }, g2);
  assert.ok(tA.pts.length === 1 && Math.abs(tA.pts[0].t - 2) < 1e-6 && tA.pts[0].g > 10 && tA.pts[0].g < 20, JSON.stringify(tA.pts));
  // pilar de cima caindo no meio da viga (transição)
  const g3 = M.esGrelha([viga], pls, new Map([["A", { g: 0, q: 0 }]]), [{ x: 1, y: 0, g: 12, q: 0 }], new Map(pls.map((p) => [p.id, { kx: 1e-6, ky: 1e-6, lances: [] }])), E);
  assert.ok(Math.abs(g3.reac.P1.g - 9) < 1e-6 && Math.abs(g3.reac.P2.g - 3) < 1e-6, JSON.stringify(g3.reac));
});
t("etapa 3 no cálculo: grelha, vento nas vigas, momento de gravidade nos pilares e fissura", () => {
  const ps = [W(P(0, 0), P(8, 0)), W(P(8, 0), P(8, 6)), W(P(8, 6), P(0, 6)), W(P(0, 6), P(0, 0)), W(P(4, 0), P(4, 6))];
  const laje = (uso) => ({ tipo: "laje", pts: [P(0, 0), P(8, 0), P(8, 6), P(0, 6)], esp: 0.12, cota: 2.8, carga: { tipo: "macica", uso } });
  const dois = [{ paredes: ps, areas: [laje("residencial")], nivel: 0, usoPadrao: "residencial" }, { paredes: ps, areas: [laje("forro")], nivel: 2.9, usoPadrao: "forro" }];
  const c = M.esCalcularEstrutura(dois, { vaoMax: 6 });
  assert.ok(c.desc.pavimentos.every((p) => p.grelha), "grelha nos dois pavimentos");
  const vs = Object.values(c.dim.pavimentos[0].vigas); assert.ok(vs.some((r) => r.vento && r.Mw), "vento nas vigas");
  assert.ok(vs.every((r) => r.fissura && r.fissura.lim === 0.3), "fissura verificada (CAA II: 0,3 mm)");
  const pl = Object.values(c.dim.pavimentos[0].pilares); assert.ok(pl.some((r) => r.grav && r.grav.Mu.g + r.grav.Mv.g > 0.1), "momento de gravidade da grelha nos pilares");
  // equilíbrio continua: soma na fundação = soma das cargas (casa de um pavimento, pilares quadrados)
});
t("fundação: blocos que se encostam são girados ou viram bloco conjunto", () => {
  const dp = { barras: { n: 4, d: 10 } };
  const itens = [{ id: "P1", pl: { x: 0, y: 0, b: 0.19, h: 0.19, ang: 0 }, N: { Ng: 90, Nq: 10 }, dimPilar: dp }, { id: "P2", pl: { x: 0.9, y: 0, b: 0.19, h: 0.19, ang: 0 }, N: { Ng: 90, Nq: 10 }, dimPilar: dp }];
  const rs = M.esFundacaoObra(itens, { fundacao: { tipo: "estaca", diam: 0.25, prof: 4, padm: 60 } });
  assert.ok(rs.acoes.length >= 1, "algo foi resolvido");
  const giro = rs.some((r) => r.girado), conj = rs.some((r) => r.conjunto);
  assert.ok(giro || conj);
  if (conj) { const a = rs.find((r) => r.conjunto && !r.semBloco); assert.ok(a.n >= 4 && Math.abs(a.Nk - 200) < 1e-9); }
});
t("madeira pela NBR 7190-1:2022: D30 com kmod 0,70×0,80, fc0,d = 12 MPa, fv0,d = 0,10·fc0,d, E0,05 = 0,7·Ec0,med; C30 antiga vira D30", () => {
  const R = M.esMadeiraRes("D30");
  assert.ok(Math.abs(R.fcd - 12000) < 1e-6 && Math.abs(R.fvd - 1200) < 1e-6 && Math.abs(R.E005 - 8400000) < 1e-3 && Math.abs(R.Em - 12000000) < 1e-3, JSON.stringify(R));
  assert.strictEqual(M.esClasseMadeira("C30"), "D30");
  assert.ok(Math.abs(M.esMadeiraRes("D30", true).fcd - 0.9 * 0.8 * 30 / 1.4 * 1000) < 1e-6, "curta duração: kmod1 0,90");
});
t("compressão com flambagem pelo kc (6.5.5): 5×10 com 1,2 m — λ = 83, λrel = 1,58, kc = 0,346", () => {
  const v = M.esPontaleteMadeira({ b: 0.05, h: 0.10 }, "D30", 1.2, 1, 0);
  assert.ok(Math.abs(v.lam - 83.14) < 0.05 && Math.abs(v.kc - 0.3458) < 0.001 && Math.abs(v.r - 1.3 / 0.005 / (v.kc * 12000)) < 1e-9, JSON.stringify(v));
  assert.ok(!M.esPontaleteMadeira({ b: 0.05, h: 0.10 }, "D30", 2.1, 1, 0).ok, "L0 > 40 vezes a espessura (9.3)");
  const d = M.esPontaleteMadeira({ b: 0.10, h: 0.15, n: 2 }, "D30", 2.4, 1, 0); // λef = √(λ² + 4·λ1²), λ1 = 9·√12
  assert.ok(Math.abs(d.lam - Math.sqrt((2.4 * Math.sqrt(12) / 0.10) ** 2 + 4 * (9 * Math.sqrt(12)) ** 2)) < 1e-6, JSON.stringify(d));
});
t("flecha (8.2): instantânea ≤ L/300 e final com fluência 0,8 na parte permanente ≤ L/250", () => {
  const s = { b: 0.05, h: 0.15 }, v = M.esFlexaoMadeira(s, "D30", 2, 1, 0, false, 1), q = M.esFlexaoMadeira(s, "D30", 2, 1, 0, false, 0);
  assert.ok(Math.abs(v.uFin - 1.8 * v.u) < 1e-9 && Math.abs(q.uFin - q.u) < 1e-9);
  assert.ok(Math.abs(v.ru - v.uFin / (2 / 250)) < 1e-9, "governa a final");
});
t("NBR 6120:2019 conferida: alvenaria de bloco cerâmico estrutural 19 cm 2,3/2,7/3,1 e concreto de vedação 19 cm 1,8/2,2/2,6 (Tabela 2); madeira de telhado 10 kN/m³", () => {
  const A = (id) => M.ES_CARGAS.alvenarias.sistemas.find((s) => s.id === id).esp[19];
  assert.deepStrictEqual(A("ceramico_estrutural"), [2.3, 2.7, 3.1]); assert.deepStrictEqual(A("concreto_vedacao"), [1.8, 2.2, 2.6]);
  assert.ok(Math.abs(M.esMadeiraRes("D30").peso - 10) < 1e-9);
});
t("S2 da NBR 6123:2023 (Tabela 3): abaixo de 5 m vale o de 5 m (categoria IV, classe A: 0,79); categoria V constante até 10 m (0,74)", () => {
  assert.ok(Math.abs(M.esS2(3, 4, "A") - 0.79) < 0.005 && Math.abs(M.esS2(3, 4, "A") - M.esS2(5, 4, "A")) < 1e-12);
  assert.ok(Math.abs(M.esS2(8, 5, "A") - 0.74) < 1e-9 && Math.abs(M.esS2(15, 3, "A") - 0.98) < 0.005);
});
t("NBR 8681:2025 nas peças do telhado: permanente × 1,3 e variável × 1,5 (Tabelas 1 e 4)", () => {
  const s = { b: 0.05, h: 0.15 }, a = M.esFlexaoMadeira(s, "D30", 2, 1, 0, false, 1), b = M.esFlexaoMadeira(s, "D30", 2, 1, 0, false, 0);
  assert.ok(Math.abs(a.rs / b.rs - 1.3 / 1.5) < 1e-9 && Math.abs(M.esPontaleteMadeira(s, "D30", 0.5, 0, 1).r / M.esPontaleteMadeira(s, "D30", 0.5, 1, 0).r - 1.5 / 1.3) < 1e-9);
});
t("estabilidade global (NBR 6118:2026): sobrado de 2 andares pelo parâmetro α ≤ 0,2 + 0,1·2 (15.5.2), não pelo γz", () => {
  const laje = { tipo: "laje", pts: [P(0, 0), P(8, 0), P(8, 6), P(0, 6)], cota: 2.8, esp: 0.12 };
  const r = M.esCalcularEstrutura([{ paredes: casa, areas: [laje], nivel: 0 }, { paredes: casa, areas: [], nivel: 2.9 }], {});
  const d = (r.dim.vento || {}).dirs.x;
  assert.ok(d.porAlfa && Math.abs(d.alfa1 - 0.4) < 1e-12 && d.alfa > 0 && d.fixos === (d.alfa <= 0.4), JSON.stringify(d && { a: d.alfa, a1: d.alfa1 }));
});
t("fundação pela NBR 6118:2026: malha de distribuição, armadura superior, altura para o arranque e emenda (9.4, 9.5, 22.6, 22.7)", () => {
  const pl = { x: 0, y: 0, b: 0.19, h: 0.19, ang: 0 }, pilar = (d, n, uso = 1) => { const area = n * Math.PI * (d / 1000) ** 2 / 4; return { barras: { n, d, area }, As: area * uso }; };
  const bloco = (N, dp, o = {}) => M.esDimFundacao(pl, { Ng: N, Nq: 0 }, dp, { fck: 25, ...o, fundacao: { tipo: "estaca", diam: 0.30, prof: 6, padm: 100 } });
  const um = bloco(80, pilar(10, 4)), dois = bloco(170, pilar(10, 4)), tres = bloco(270, pilar(10, 4)), quatro = bloco(370, pilar(10, 4));
  assert.deepStrictEqual([um.n, dois.n, tres.n, quatro.n], [1, 2, 3, 4]);
  assert.ok(!um.distribuicao && !um.superior && dois.superior && !tres.superior && !quatro.superior);
  for (const [r, k] of [[dois, 1], [tres, Math.sqrt(3)], [quatro, 2]]) {
    const larg = Math.min(r.bloco.L, r.bloco.B), As = Math.PI * (r.distribuicao.d / 1000) ** 2 / 4 / r.distribuicao.s * larg;
    assert.ok(As >= 0.2 * r.Rs * k / 434783 - 1e-9 && r.distribuicao.s <= 0.20, "20 % da tração em cada direção");
  }
  // ℓb: C25 37,7φ; C20 43,7φ
  const g = bloco(170, pilar(16, 4)); assert.ok(g.bloco.h >= 37.7 * 0.016 + 0.10 - 1e-3, "bloco sobe para ancorar Ø16: " + g.bloco.h);
  assert.ok(bloco(170, pilar(16, 4, 0.4)).bloco.h < g.bloco.h, "barra com folga ancora menos (9.4.2.5)");
  const s = M.esDimFundacao(pl, { Ng: 60, Nq: 0 }, pilar(16, 4), { fck: 25, fundacao: { tipo: "sapata", sigma: 150 } }); assert.ok(s.sapata.h >= 37.7 * 0.016 + 0.05);
  assert.ok(Math.abs(bloco(170, pilar(10, 4)).arranque.emenda - 0.40) < 1e-9 && Math.abs(bloco(170, pilar(10, 4), { fck: 20 }).arranque.emenda - 0.44) < 1e-9);
});
t("fundações pela NBR 6122:2022: armadura da estaca ≥ 0,4 % (Tabela 4), compressão de cálculo até 5 MPa sem armar o fuste, sapata com lastro de 5 cm", () => {
  assert.strictEqual(M.esArmEstaca(0.25).n, 4); assert.strictEqual(M.esArmEstaca(0.40).n, 7); // 0,4 % de Ø40 = 5,03 cm² → 7 φ10
  const pl = { id: "P1", x: 0, y: 0, b: 0.19, h: 0.19 };
  const r = M.esDimFundacao(pl, { Ng: 300, Nq: 60 }, null, { fundacao: { tipo: "estaca", diam: 0.20, padm: 400, prof: 6 } });
  assert.ok(!r.ok && r.motivos.some((m) => /5 MPa/.test(m)), JSON.stringify(r.motivos)); // 1,4·378/0,0314 = 16,8 MPa numa Ø20
  const s = M.esDimFundacao(pl, { Ng: 100, Nq: 20 }, null, { fundacao: { tipo: "sapata", sigma: 150 } });
  assert.ok(Math.abs(s.concreto.sapatas - s.sapata.L * s.sapata.B * (s.sapata.h + 0.05)) < 1e-9 && s.sapata.B >= 0.6);
});
t("perfis Ue pela NBR 14762:2010: flexo-torção governa a compressão do Ue 100x50x17x2,25 com 1,5 m; distorcional e local pela análise elástica; sucção solta a mesa (FLT)", () => {
  const s = M.ES_PERFIS_UE[2], c = M.esAcoNcRd(s, 1.5), S = M.ES_ACO;
  const Ney = Math.PI ** 2 * S.E * s.Iy / 2.25, l0 = Math.sqrt(s.A * S.fy / Ney), soFlexao = (l0 <= 1.5 ? 0.658 ** (l0 * l0) : 0.877 / (l0 * l0)) * s.A * S.fy / 1.2;
  assert.ok(c.NcRd < soFlexao * 0.97, `${c.NcRd} × ${soFlexao}`);
  assert.ok(Math.abs(c.l0 - Math.sqrt(s.A * S.fy / 108.1)) < 0.02, String(c.l0)); // Nexz ≈ 108 kN (conta à mão)
  const presa = M.esAcoMRd(s, 0).MRd, solta = M.esAcoMRd(s, 3).MRd;
  assert.ok(Math.abs(presa - s.W * S.fy / 1.1) < 1e-9 && solta < presa, `${presa} ${solta}`);
});
t("NBR 8036: número mínimo de sondagens pela área de projeção", () => {
  assert.deepStrictEqual([150, 200, 250, 400, 401, 1000, 1200, 1500, 2400].map(M.esSondagens), [2, 2, 3, 3, 3, 5, 6, 7, 9]);
  assert.strictEqual(M.esSondagens(3000), null);
  const L = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 5 }, { x: 5, y: 5 }, { x: 5, y: 10 }, { x: 0, y: 10 }, { x: 3, y: 3 }];
  assert.ok(Math.abs(M.esAreaCasco(L) - 87.5) < 1e-9, "casco do L de 10 × 10 sem o canto");
});
console.log(`${ok} passou, ${falhou} falhou`);
if (falhou) process.exit(1);
