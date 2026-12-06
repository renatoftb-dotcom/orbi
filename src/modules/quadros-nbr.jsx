// ═══════════════════════════════════════════════════════════════
// QUADROS DA ABNT NBR 12721 (incorporação e instituição de condomínio)
// O VICKE monta os quadros sozinho a partir dos dados da pasta (lidos dos
// documentos e confirmados na conversa): Informações Preliminares e
// Quadros I a VIII, no mesmo formato da planilha do escritório, com todas
// as contas. As tabelas crescem com o número de unidades (e continuam na
// folha seguinte quando não cabem), as folhas são numeradas em sequência e
// só a primeira leva assinaturas.
// Melhorias sobre a planilha: coeficientes somam exatamente 1,00000 (o
// ajuste não cai numa unidade só e unidades iguais ficam iguais), os rateios
// fecham no centavo com o Quadro I, datas e números em pt-BR, sem resíduo de
// outro empreendimento e as colunas 43 a 49 só com unidade sub-rogada.
// ═══════════════════════════════════════════════════════════════

// ── Quadros NBR: parte pura ────────────────────────────────────
const NBR_FATOR = 0.05;        // área descoberta → área equivalente de custo padrão (como na planilha do escritório)
// sem valor na ficha, projetos e impostos saem como % do custo da obra (1º subtotal: custo básico + adicionais)
const NBR_PCT_PADRAO = { custo_projeto_arquitetonico: 1, custo_projeto_estrutural: 0.5, emolumentos_cartoriais: 1 };
const NBR_LINHAS = 18;         // linhas de unidade por folha nas tabelas em paisagem
const nbrR = (x, c) => { const f = Math.pow(10, c); return Math.round((Number(x) || 0) * f + (x >= 0 ? 1e-7 : -1e-7)) / f; };
// Distribui um total inteiro (centavos, ou 100.000 nos coeficientes) pelos pesos,
// com unidades idênticas (k) contando k vezes. Começa no arredondamento normal e
// corrige a diferença onde o erro fica menor, mantendo iguais as unidades iguais.
// → { v: inteiros, sobra } (sobra ≠ 0 só se não houver como fechar)
function nbrDistribuir(raw, k, alvo) {
  const v = raw.map((x) => Math.round(x));
  const kk = k.map((x) => Math.max(1, Math.round(Number(x) || 1)));
  let diff = alvo - v.reduce((s, x, i) => s + x * kk[i], 0);
  // unidades com o mesmo peso andam juntas (ficam com o mesmo valor)
  const grupos = [];
  raw.forEach((r, i) => { const g = grupos.find((x) => Math.abs(raw[x.idx[0]] - r) < 1e-9); if (g) { g.idx.push(i); g.k += kk[i]; } else grupos.push({ idx: [i], k: kk[i] }); });
  const passo = (lista) => {
    const sinal = diff > 0 ? 1 : -1;
    let melhor = null, erro = Infinity;
    lista.forEach((g) => {
      if (g.k > Math.abs(diff)) return;
      const i = g.idx[0];
      const e = Math.abs(raw[i] - (v[i] + sinal));
      if (e < erro - 1e-12) { erro = e; melhor = g; }
    });
    if (!melhor) return false;
    melhor.idx.forEach((i) => { v[i] += sinal; });
    diff -= sinal * melhor.k;
    return true;
  };
  for (let guarda = 0; diff !== 0 && guarda < 1000; guarda++) if (!passo(grupos)) break;
  // não fechou mantendo os grupos: ajusta unidade por unidade
  const soltos = raw.map((r, i) => ({ idx: [i], k: kk[i] }));
  for (let guarda = 0; diff !== 0 && guarda < 1000; guarda++) if (!passo(soltos)) break;
  return { v, sobra: diff };
}
// total (com `casas`) rateado pelos pesos → valores que somam exatamente o total
function nbrRatear(total, pesos, k, casas) {
  const f = Math.pow(10, casas);
  const T = Math.round(nbrR(total, casas) * f);
  const soma = pesos.reduce((s, p, i) => s + p * (k[i] || 1), 0);
  if (!(soma > 0)) return pesos.map(() => 0);
  return nbrDistribuir(pesos.map((p) => (p / soma) * T), k, T).v.map((x) => x / f);
}
const NBR_PADROES = {   // dependências do projeto-padrão (quartos, salas, banheiros, empregada) e pavimentos
  "R1-B": [2, 1, 1, 0, 1], R1B: [2, 1, 1, 0, 1], RP1Q: [1, 1, 1, 0, 1], "PP-4-B": [2, 1, 1, 0, 4], "R8-B": [2, 1, 1, 0, 8],
};
// Todas as contas. d: ver nbrDadosDoMontado
function nbrCalcular(d) {
  const D = d || {};
  const F = Number(D.fator) > 0 ? Number(D.fator) : NBR_FATOR;
  const faltas = [], avisos = [];
  const falta = (rotulo) => { if (!faltas.includes(rotulo)) faltas.push(rotulo); };
  const us = (D.unidades || []).map((u, i) => ({ chave: u.chave, acess: Number(u.acess) || 0, obs: u.obs || "", nome: String(u.nome || `Unidade ${i + 1}`), cob: Number(u.cob) || 0, desc: Number(u.desc) || 0,
    ncCob: Number(u.ncCob) || 0, ncDesc: Number(u.ncDesc) || 0, qtd: Math.max(1, Math.round(Number(u.qtd) || 1)), sub: Math.max(0, Math.round(Number(u.sub) || 0)), semArea: !(Number(u.cob) > 0) }));
  if (!us.length) falta("unidades autônomas e suas áreas (quadro de áreas do projeto)");
  if (us.some((u) => u.semArea)) falta("área coberta de padrão de cada unidade (coluna 20)");
  const k = us.map((u) => u.qtd);
  const sk = (arr) => nbrR(arr.reduce((s, x, i) => s + x * k[i], 0), 2);
  const comumCob = Number(D.comum && D.comum.cob) || 0, comumDesc = Number(D.comum && D.comum.desc) || 0;
  if (D.comum == null || D.comum.total == null) falta("área real de uso comum");
  // ── Quadro I (pavimentos): o que a pasta trouxe por pavimento ou o total numa linha
  const somaCob = sk(us.map((u) => u.cob)), somaDesc = sk(us.map((u) => u.desc));
  const somaNcCob = sk(us.map((u) => u.ncCob)), somaNcDesc = sk(us.map((u) => u.ncDesc));
  let pavs = (D.pavimentos || []).filter((p) => p && (Number(p.cob) > 0 || Number(p.desc) > 0));
  if (pavs.length && Math.abs(nbrR(pavs.reduce((s, p) => s + (Number(p.cob) || 0) * (Number(p.qtd) || 1), 0), 2) - somaCob) > 0.005) {
    avisos.push(`As áreas por pavimento (${nbrN(pavs.reduce((s, p) => s + (Number(p.cob) || 0) * (Number(p.qtd) || 1), 0))} m²) não somam a área coberta das unidades (${nbrN(somaCob)} m²); o Quadro I saiu numa linha só.`);
    pavs = [];
  }
  if (!pavs.length) pavs = [{ nome: D.nomePavimento || ((Number(D.numPavimentos) || 1) > 1 ? "Térreo e superior" : "Térreo"), cob: somaCob, qtd: 1 }];
  const q1 = pavs.map((p, i) => {
    const r = { nome: String(p.nome || ""), qtd: Math.max(1, Math.round(Number(p.qtd) || 1)), c2: nbrR(p.cob, 2), c3: i === 0 ? somaDesc : nbrR(p.desc, 2),
      c7: i === 0 ? somaNcCob : 0, c8: i === 0 ? somaNcDesc : 0, c12: i === 0 ? comumCob : 0, c13: i === 0 ? comumDesc : 0 };
    r.c4 = nbrR(r.c3 * F, 2); r.c5 = nbrR(r.c2 + r.c3, 2); r.c6 = nbrR(r.c2 + r.c4, 2);
    r.c9 = nbrR(r.c8 * F, 2); r.c10 = nbrR(r.c7 + r.c8, 2); r.c11 = nbrR(r.c7 + r.c9, 2);
    r.c14 = nbrR(r.c13 * F, 2); r.c15 = nbrR(r.c12 + r.c13, 2); r.c16 = nbrR(r.c12 + r.c14, 2);
    r.c17 = nbrR(r.c5 + r.c10 + r.c15, 2); r.c18 = nbrR(r.c6 + r.c11 + r.c16, 2);
    return r;
  });
  const T1 = {};
  for (let c = 2; c <= 18; c++) T1["c" + c] = nbrR(q1.reduce((s, r) => s + r["c" + c] * r.qtd, 0), 2);
  // ── Quadro II (unidades): os equivalentes são rateados do total do Quadro I, para fecharem no centavo
  const c22 = nbrRatear(T1.c4, us.map((u) => u.desc), k, 2);
  const c27 = nbrRatear(T1.c9, us.map((u) => u.ncDesc), k, 2);
  const q2 = us.map((u, i) => {
    const r = { chave: u.chave, nome: u.nome, qtd: u.qtd, sub: u.sub, c20: nbrR(u.cob, 2), c21: nbrR(u.desc, 2), c22: c22[i], c25: nbrR(u.ncCob, 2), c26: nbrR(u.ncDesc, 2), c27: c27[i] };
    r.c23 = nbrR(r.c20 + r.c21, 2); r.c24 = nbrR(r.c20 + r.c22, 2);
    r.c28 = nbrR(r.c25 + r.c26, 2); r.c29 = nbrR(r.c25 + r.c27, 2);
    r.c30 = nbrR(r.c24 + r.c29, 2);
    return r;
  });
  // coeficiente (31) em 5 casas, como no pacote registrado do Salaro: arredonda e
  // a sobra para fechar 1,00000 vai para a unidade de maior coeficiente
  const s30 = q2.reduce((s, r, i) => s + r.c30 * k[i], 0);
  let ajustados = [];
  const prop = q2.map((r) => (s30 > 0 ? r.c30 / s30 : 0));
  if (s30 > 0) {
    const v = prop.map((p) => Math.round(p * 1e5));
    const diff = 1e5 - v.reduce((t, x, i) => t + x * k[i], 0);
    if (diff) {
      let iMaior = 0; prop.forEach((p, i) => { if (p > prop[iMaior] + 1e-12) iMaior = i; });
      if (diff % k[iMaior] === 0) { v[iMaior] += diff / k[iMaior]; ajustados.push(`${q2[iMaior].nome} (${diff > 0 ? "+" : "−"}${nbrN(Math.abs(diff) / 1e5, 5)})`); }
      else avisos.push("Os coeficientes não fecham em 1,00000: a unidade de maior coeficiente tem unidades idênticas agrupadas; separe-as.");
    }
    q2.forEach((r, i) => { r.c31 = v[i] / 1e5; });
  } else q2.forEach((r) => { r.c31 = 0; });
  // colunas 32 a 38: a proporção exata × o total do Quadro I (como na planilha da NBR);
  // os totais são os do Quadro I (a soma das células arredondadas pode diferir em centavos)
  const raw = q2.map((r, i) => ({ c32: prop[i] * T1.c12, c33: prop[i] * T1.c13, c34: prop[i] * T1.c14 }));
  q2.forEach((r, i) => {
    const x = raw[i];
    r.c32 = nbrR(x.c32, 2); r.c33 = nbrR(x.c33, 2); r.c34 = nbrR(x.c34, 2);
    x.c35 = x.c32 + x.c33; x.c36 = x.c32 + x.c34; x.c37 = r.c23 + r.c28 + x.c35; x.c38 = r.c30 + x.c36;
    r.c35 = nbrR(x.c35, 2); r.c36 = nbrR(x.c36, 2); r.c37 = nbrR(x.c37, 2); r.c38 = nbrR(x.c38, 2);
  });
  const T2 = { qtd: k.reduce((s, x) => s + x, 0) };
  for (let c = 20; c <= 38; c++) {
    if (c === 31) T2.c31 = nbrR(q2.reduce((s, r, i) => s + r.c31 * k[i], 0), 5);
    else if (c >= 32) T2["c" + c] = nbrR(raw.reduce((s, x, i) => s + x["c" + c] * k[i], 0), 2);
    else T2["c" + c] = sk(q2.map((r) => r["c" + c]));
  }
  const temNaoProp = q2.some((r) => r.c25 || r.c26);
  // ── Quadro III (custos)
  const C = D.custos || {};
  const cub = Number(D.cub && D.cub.valor) || 0;
  const q3 = { cub, sindicato: (D.cub && D.cub.sindicato) || "", mes: (D.cub && D.cub.mes) || "",
    a41: T1.c5, a42: nbrR(T1.c10 + T1.c15, 2), a43: T1.c17, a44: T1.c6, a45: nbrR(T1.c11 + T1.c16, 2), a46: T1.c18 };
  const pct = (x, t) => (t > 0 ? nbrR((x / t) * 100, 2) : 0);
  q3.p41 = pct(q3.a41, q3.a43); q3.p42 = nbrR(100 - q3.p41, 2); q3.p44 = pct(q3.a44, q3.a46); q3.p45 = nbrR(100 - q3.p44, 2);
  const inc = D.modeloId !== "instituicao";
  if (!cub && inc) falta("CUB do mês (valor por m², sindicato e mês)");
  // como a planilha: 4.6 sai impresso com 2 casas, mas a conta usa a área sem arredondar
  const eqExata = q1.reduce((s, r) => s + (r.c2 + r.c3 * F + r.c7 + r.c8 * F + r.c12 + r.c13 * F) * r.qtd, 0);
  q3.basico = nbrR(eqExata * cub, 2);
  q3.pctMat = Number(C.pctMateriais) > 0 ? Number(C.pctMateriais) : 75;
  q3.materiais = nbrR(q3.basico * q3.pctMat / 100, 2); q3.maoDeObra = nbrR(q3.basico - q3.materiais, 2);
  const n = (x) => nbrR(Number(x) || 0, 2);
  q3.ad = { fundacoes: n(C.fundacoes), elevadores: n(C.elevadores), equipamentos: n(C.equipamentos), playground: n(C.playground), urbanizacao: n(C.urbanizacao),
    recreacao: n(C.recreacao), ajardinamento: n(C.ajardinamento), instalacaoCondominio: n(C.instalacaoCondominio), outrasObras: n(C.outrasObras), outrosServicos: n(C.outrosServicos) };
  q3.subtotal1 = nbrR(q3.basico + Object.values(q3.ad).reduce((s, x) => s + x, 0), 2);
  const pctDe = (v, id) => (v != null && v !== "" ? n(v) : nbrR(q3.subtotal1 * NBR_PCT_PADRAO[id] / 100, 2));
  q3.emolumentos = pctDe(C.emolumentos, "emolumentos_cartoriais");
  q3.proj = { arquitetonico: pctDe(C.projArquitetonico, "custo_projeto_arquitetonico"), estrutural: pctDe(C.projEstrutural, "custo_projeto_estrutural"), instalacoes: n(C.projInstalacoes), especiais: n(C.projEspeciais) };
  q3.subtotal2 = nbrR(q3.subtotal1 + q3.emolumentos + Object.values(q3.proj).reduce((s, x) => s + x, 0), 2);
  q3.remConstrutor = n(C.remConstrutor); q3.remIncorporador = n(C.remIncorporador);
  q3.global = nbrR(q3.subtotal2 + q3.remConstrutor + q3.remIncorporador, 2);
  q3.unitario = eqExata > 0 ? nbrR(q3.global / eqExata, 2) : 0;
  // ── Quadro IV A (custo por unidade e rerrateio de sub-rogação)
  const temSub = q2.some((r) => r.sub > 0);
  const c41 = q2.map((r) => nbrR(r.c31 * q3.global, 2));
  const naoSub = q2.map((r) => Math.max(0, r.qtd - Math.min(r.sub, r.qtd)));
  const q4 = q2.map((r, i) => ({ chave: r.chave, nome: r.nome, c40: r.c38, c41: c41[i], c42: r.c31, c50: r.qtd, c51: Math.min(r.sub, r.qtd), c52: naoSub[i] }));
  if (temSub) {
    const pesos = q2.map((r) => r.c38);
    const s = pesos.reduce((t, p, i) => t + p * naoSub[i], 0);
    const kk = naoSub.map((x) => Math.max(1, x));
    const idx = pesos.map((_, i) => i).filter((i) => naoSub[i] > 0);   // só as que suportam o custo
    const { v: vv } = nbrDistribuir(idx.map((i) => (s > 0 ? (pesos[i] / s) * 1e5 : 0)), idx.map((i) => naoSub[i]), 1e5);
    const c44 = pesos.map(() => 0); idx.forEach((i, j) => { c44[i] = vv[j] / 1e5; });
    const sub48 = q2.reduce((t, r, i) => t + r.c37 * q4[i].c51, 0);
    const soSuportam = (total) => { const out = pesos.map(() => 0); const v = nbrRatear(total, idx.map((i) => c44[i]), idx.map((i) => naoSub[i]), 2); idx.forEach((i, j) => { out[i] = v[j]; }); return out; };
    const p45 = soSuportam(T2.c38), p46 = soSuportam(q3.global), p49 = soSuportam(sub48);
    q4.forEach((r, i) => {
      r.c43 = naoSub[i] ? nbrR(q2[i].c31 * naoSub[i] / q2[i].qtd, 5) : 0;
      r.c44 = c44[i]; r.c45 = naoSub[i] ? p45[i] : 0; r.c46 = naoSub[i] ? p46[i] : 0; r.c47 = nbrR(r.c46 - r.c41, 2);
      r.c48 = r.c51 ? q2[i].c37 : null; r.c49 = naoSub[i] ? p49[i] : 0;
    });
  }
  const T4 = { c40: T2.c38, c41: nbrR(q4.reduce((s, r, i) => s + r.c41 * k[i], 0), 2), c42: T2.c31, c50: T2.qtd, c51: q4.reduce((s, r) => s + r.c51, 0), c52: q4.reduce((s, r) => s + r.c52, 0) };
  if (temSub) {
    const sn = (c) => nbrR(q4.reduce((s, r, i) => s + (r[c] || 0) * naoSub[i], 0), c === "c43" || c === "c44" ? 5 : 2);
    ["c43", "c44", "c45", "c46", "c47", "c49"].forEach((c) => { T4[c] = sn(c); });
    T4.c48 = nbrR(q4.reduce((s, r) => s + (r.c48 || 0) * r.c51, 0), 2);
  }
  // ── Quadro IV B (resumo para o registro)
  const q4b = q2.map((r, i) => { const ac = Math.min(nbrR(us[i].acess, 2), r.c23); return { chave: r.chave, nome: r.nome, a: r.nome, b: nbrR(r.c23 - ac, 2), c: ac, d: r.c23, e: nbrR(r.c28 + r.c35, 2), f: r.c37, g: r.c31, qtd: r.qtd, obs: us[i].obs }; });
  // ── conferência
  const conf = [];
  const ok = (texto, bom) => conf.push({ texto, ok: !!bom });
  if (q2.length) ok(`Coeficientes (coluna 31) somam ${nbrN(T2.c31, 5)}${ajustados.length ? ` — ajuste na unidade de maior coeficiente: ${ajustados.join(", ")}` : ""}.`, Math.abs(T2.c31 - 1) < 1e-9);
  const iguais = [["c20", "c2"], ["c21", "c3"], ["c22", "c4"], ["c25", "c7"], ["c26", "c8"], ["c27", "c9"], ["c32", "c12"], ["c33", "c13"], ["c34", "c14"], ["c37", "c17"], ["c38", "c18"]]
    .every(([a, b]) => Math.abs(T2[a] - T1[b]) < 0.005);
  ok(iguais ? "Os totais dos Quadros I e II são iguais." : "Os totais dos Quadros I e II não fecham.", iguais);
  if (Number(D.areaAprovada) > 0) ok(Math.abs(T1.c2 + T1.c7 - D.areaAprovada) < 0.005 ? `A área coberta (${nbrN(T1.c2 + T1.c7)} m²) é a do alvará.` : `A área coberta (${nbrN(T1.c2 + T1.c7)} m²) difere da área aprovada no alvará (${nbrN(D.areaAprovada)} m²).`,
    Math.abs(T1.c2 + T1.c7 - D.areaAprovada) < 0.005);
  else falta("área de aprovação do projeto (alvará)");
  if (Number(D.terreno) > 0) {
    const proj = nbrR(q1[0].c5 + q1[0].c10 + q1[0].c15, 2);
    ok(Math.abs(proj - D.terreno) < 0.005 ? "Térreo + área comum = área do terreno." : `Térreo + área comum dá ${nbrN(proj)} m², e o terreno tem ${nbrN(D.terreno)} m² (confira se todo o terreno foi distribuído).`, Math.abs(proj - D.terreno) < 0.005);
  } else falta("área do terreno");
  if (cub && inc) ok(`Custo global (${nbrN(q3.global)}) = custo básico + adicionais + emolumentos + projetos + remunerações.`,
    Math.abs(q3.global - (q3.subtotal2 + q3.remConstrutor + q3.remIncorporador)) < 0.005 && Math.abs(T4.c41 - q3.global) < 0.1);
  const t = (v, rot) => { if (!String(v || "").trim()) falta(rot); };
  const E = D.emp || {}, I = D.incorporador || {}, RT = D.rt || {}, AS = D.assinatura || {};
  t(E.nome, "nome do empreendimento"); t(E.endereco, "endereço do imóvel"); t(E.alvara, "número do alvará"); t(E.alvaraData, "data de aprovação do projeto");
  t(I.nome, D.modeloId === "instituicao" ? "nome do proprietário" : "nome do incorporador"); t(I.doc, "CPF/CNPJ do titular");
  t(RT.nome, "responsável técnico"); t(RT.registro, "CAU/CREA do responsável técnico"); t(RT.rrt, "número do RRT/ART");
  if (inc) { t(E.projetoPadrao, "projeto-padrão da NBR"); t(E.padrao, "padrão de acabamento"); } t(AS.cidade, "cidade da assinatura"); t(AS.data, "data da assinatura");
  return { fator: F, q1, T1, q2, T2, temNaoProp, q3, q4, T4, temSub, q4b, conf, faltas, avisos };
}
// pt-BR: 1.113.486,57 · coeficiente 0,14106
function nbrN(v, casas) {
  if (v == null || v === "" || !Number.isFinite(Number(v))) return "";
  const c = casas == null ? 2 : casas;
  return Number(v).toLocaleString("pt-BR", { minimumFractionDigits: c, maximumFractionDigits: c });
}
const NBR_MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
// "2026-08-01" · "01/08/2026" · "08/2026" · "ago/26" → "ago/26"
function nbrMes(v) {
  const s = String(v || "").trim();
  let m = /^(\d{4})-(\d{2})/.exec(s); if (m) return `${NBR_MESES[+m[2] - 1]}/${m[1].slice(2)}`;
  m = /^(?:\d{1,2}\/)?(\d{1,2})\/(\d{4})$/.exec(s); if (m) return `${NBR_MESES[+m[1] - 1]}/${m[2].slice(2)}`;
  return s;
}
// "2026-01-28" → "28/01/2026"
function nbrData(v) {
  const s = String(v || "").trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : s;
}
// Os dados dos quadros a partir da ficha montada ({ conj, unidades }: campo → { valor })
function nbrDadosDoMontado(montado, modeloId, ler) {
  const M = montado || {};
  const C = M.conj || {};
  const val = (o, id) => (o && o[id] && o[id].valor != null && o[id].valor !== "" ? o[id].valor : null);
  const num = (o, id) => { const v = val(o, id); if (v == null) return null; if (typeof v === "number") return v; const f = typeof ler === "function" ? ler(v) : Number(String(v).replace(/\./g, "").replace(",", ".")); return Number.isFinite(f) ? f : null; };
  const txt = (id) => { const v = val(C, id); return v == null ? "" : String(v); };
  const unidades = (M.unidades || []).map((u, i) => {
    const U = u.campos || {};
    const q = num(U, "unidade_quantidade_identicas") || 1;
    return { chave: u.chave, nome: String(val(U, "unidade_designacao") || `Unidade ${i + 1}`), cob: num(U, "unidade_area_coberta_padrao"), desc: num(U, "unidade_area_descoberta") || 0,
      qtd: q, sub: val(U, "unidade_sub_rogada") === "sim" ? q : 0, acess: num(U, "unidade_area_acessoria") || 0, obs: String(val(U, "unidade_observacao_nbr") || "") };
  });
  const total = num(C, "area_comum_real");
  const cobComum = num(C, "area_comum_coberta") || 0;
  const terreo = num(C, "area_coberta_terreo"), superior = num(C, "area_coberta_superior");
  const pavimentos = terreo != null && terreo > 0 ? [{ nome: "Térreo", cob: terreo, qtd: 1 }, ...(superior > 0 ? [{ nome: "Superior", cob: superior, qtd: 1 }] : [])] : [];
  const vagasTotal = num(C, "vagas_total"), vagasComum = num(C, "vagas_area_comum");
  return {
    modeloId, fator: num(C, "nbr_fator_descoberta") || NBR_FATOR, unidades, pavimentos, pavimentosDaFicha: pavimentos.length > 0, numPavimentos: num(C, "numero_pavimentos") || 1,
    comum: { total, cob: cobComum, desc: total != null ? Math.max(0, nbrR(total - cobComum, 2)) : 0 },
    terreno: num(C, "area_terreno"), areaAprovada: num(C, "area_aprovada"),
    cub: { valor: num(C, "cub_valor"), sindicato: txt("cub_sindicato"), mes: nbrMes(val(C, "cub_mes")) },
    custos: { pctMateriais: num(C, "cub_pct_materiais"), fundacoes: num(C, "custo_fundacoes"), elevadores: num(C, "custo_elevadores"), outrosServicos: num(C, "custo_outros_servicos"),
      equipamentos: num(C, "custo_equipamentos"), playground: num(C, "custo_playground"), outrasObras: num(C, "custo_obras_complementares"),
      emolumentos: num(C, "emolumentos_cartoriais"), projArquitetonico: num(C, "custo_projeto_arquitetonico"), projEstrutural: num(C, "custo_projeto_estrutural"),
      projInstalacoes: num(C, "custo_projeto_instalacoes"), projEspeciais: num(C, "custo_projetos_especiais"), remConstrutor: num(C, "remuneracao_construtor"), remIncorporador: num(C, "remuneracao_incorporador") },
    emp: { nome: txt("nome_empreendimento"), endereco: txt("endereco_imovel"), cidadeUf: txt("cidade_uf"), cep: txt("cep_imovel"), matricula: txt("matricula_numero"), cartorio: txt("cartorio_ri"),
      alvara: txt("alvara_numero"), alvaraData: nbrData(val(C, "alvara_data")), padrao: txt("padrao_acabamento"), projetoPadrao: txt("projeto_padrao_nbr"), destinacao: txt("destinacao_empreendimento"),
      vagasTotal, vagasComum, vagasAcessorias: num(C, "vagas_acessorias_unidade"), habiteSe: txt("habite_se_numero"),
      docConclusao: txt("tipo_edificacao") === "galpoes" || /comerc|industr|armaz|misto/.test(txt("destinacao_usos") + " " + txt("destinacao_empreendimento")) ? "Certificado de Conclusão de Obra (Ocupe-se)" : "habite-se" },
    incorporador: { nome: txt("pessoa_nome"), doc: txt("pessoa_cpf_cnpj"), endereco: txt("pessoa_endereco") },
    rt: { nome: txt("rt_nome"), registro: txt("rt_registro"), rrt: txt("rt_rrt_art"), endereco: txt("rt_endereco") },
    assinatura: { cidade: txt("cidade_assinatura"), data: nbrData(val(C, "data_assinatura")) },
    textos: { equipamentos: txt("equipamentos_descricao"), equipTipo: txt("equipamentos_tipo"), equipAcab: txt("equipamentos_acabamento"), equipDet: txt("equipamentos_detalhes"),
      pavEspeciais: txt("nbr_pavimentos_especiais"), outrasIndicacoes: txt("nbr_outras_indicacoes"), numeroProjeto: txt("numero_projeto_planta"),
      md: Object.fromEntries(["md_fundacoes", "md_impermeabilizacao", "md_estrutura", "md_fechamento", "md_piso", "md_acabamentos_internos", "md_forro", "md_cobertura", "md_esquadrias",
        "md_eletrica", "md_hidraulica", "md_incendio", "md_pintura", "md_areas_externas"].map((id) => [id, txt(id)])) },
  };
}
// As folhas, na ordem e com a numeração: [{ q, orient, parte, de, linhas: [i, j] }]
// Instituição (obra pronta): só as áreas e as informações gerais; incorporação: todos os quadros
function nbrFolhas(calc, linhasPorFolha, modeloId) {
  const L = linhasPorFolha || NBR_LINHAS;
  const n = Math.max(1, (calc && calc.q2 ? calc.q2.length : 0));
  const partes = Math.max(1, Math.ceil(n / L));
  const tabela = (q) => Array.from({ length: partes }, (_, p) => ({ q, orient: "paisagem", parte: p + 1, de: partes, linhas: [p * L, Math.min(n, (p + 1) * L)] }));
  const fs = modeloId === "instituicao"
    ? [{ q: "ip", orient: "retrato" }, { q: "q1", orient: "paisagem" }, ...tabela("q2"), ...tabela("q4b"), { q: "q5", orient: "paisagem" }]
    : [{ q: "ip", orient: "retrato" }, { q: "q1", orient: "paisagem" }, ...tabela("q2"), { q: "q3", orient: "retrato" }, ...tabela("q4a"), ...tabela("q4b"),
      { q: "q5", orient: "paisagem" }, { q: "q6", orient: "paisagem" }, { q: "q7", orient: "paisagem" }, { q: "q8", orient: "paisagem" }];
  return fs.map((f, i) => ({ ...f, folha: i + 1, total: fs.length }));
}
// O cabeçalho agrupado de uma tabela: cada coluna tem os grupos (niveis) e o
// rótulo; grupos iguais lado a lado viram uma célula larga, e a mesma célula
// em níveis seguidos vira uma alta. → linhas de { i, j, label | rot, rowSpan }
function nbrCabecalhoGrade(cols, N) {
  const ROT = "\u0000";
  const G = cols.map((c) => {
    const a = []; let fim = false;
    const nv = c.niveis || [];
    for (let k = 0; k < N; k++) {
      let x = k < nv.length ? nv[k] : (nv.length && nv[nv.length - 1] != null ? nv[nv.length - 1] : null);
      if (fim || x == null) { fim = true; x = ROT; }
      a.push(x);
    }
    a.push(ROT);
    return a;
  });
  const linhas = [];
  let ativos = [];   // células que cobrem o nível anterior: { i, j, label, rot, rowSpan }
  for (let k = 0; k <= N; k++) {
    const runs = [];
    for (let i = 0; i < cols.length;) {
      const lab = G[i][k];
      let j = i;
      if (lab !== ROT) while (j + 1 < cols.length && G[j + 1].slice(0, k + 1).every((x, q) => x === G[i][q])) j++;
      runs.push({ i, j, label: lab === ROT ? "" : lab, rot: lab === ROT });
      i = j + 1;
    }
    const lin = [], novos = [];
    for (const r of runs) {
      const acima = ativos.find((a) => a.i === r.i && a.j === r.j && a.rot === r.rot && (r.rot || a.label === r.label));
      if (acima) { acima.rowSpan++; novos.push(acima); }
      else { const cel = { ...r, rowSpan: 1 }; lin.push(cel); novos.push(cel); }
    }
    linhas.push(lin);
    ativos = novos;
  }
  return linhas;
}
// ── Quadros NBR: fim da parte pura ─────────────────────────────

const NBR_CSS = `
.nbr-doc { font-family: Arial, Helvetica, sans-serif; color: #000; }
.nbr-folha { background: #fff; box-sizing: border-box; margin: 0 auto 14px; box-shadow: 0 1px 6px rgba(0,0,0,0.15); padding: 8mm; position: relative; }
.nbr-folha.paisagem { width: 297mm; min-height: 210mm; }
.nbr-folha.retrato { width: 210mm; min-height: 297mm; }
.nbr-folha table { border-collapse: collapse; width: 100%; table-layout: fixed; }
.nbr-folha td, .nbr-folha th { border: 0.6pt solid #000; padding: 0.6mm 1mm; font-size: 7.4pt; line-height: 1.2; vertical-align: middle; overflow-wrap: anywhere; }
.nbr-folha th { font-weight: 700; text-align: center; background: #fff; }
.nbr-folha .num { text-align: right; white-space: nowrap; }
.nbr-folha .cen { text-align: center; }
.nbr-folha .tot td { font-weight: 700; }
.nbr-folha .sem { border: none; }
.nbr-folha .cinza { background: #ececec; }
.nbr-folha .vert { writing-mode: vertical-rl; transform: rotate(180deg); white-space: nowrap; font-size: 6.8pt; }
.nbr-folha .falta { background: #fef08a; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.nbr-folha .nbr-ed { border-bottom: 1px dashed #3b82f6; background: rgba(59,130,246,0.07); cursor: text; min-width: 6mm; display: inline-block; }
.nbr-folha .nbr-input { width: 100%; min-width: 14mm; box-sizing: border-box; font: inherit; border: 1px solid #2563eb; border-radius: 2px; padding: 0 2px; background: #fff; }
.nbr-folha textarea.nbr-input { resize: vertical; }
.nbr-folha .t1 { font-size: 8.6pt; font-weight: 700; text-align: center; }
.nbr-folha .rod { position: absolute; bottom: 4mm; right: 8mm; font-size: 7pt; color: #333; }
@media print {
  html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; }
  body[data-vk-imprimindo="1"] > *:not([data-vk-nbr-doc="1"]) { display: none !important; }
  body:not([data-vk-imprimindo="1"]) * { visibility: hidden !important; }
  body:not([data-vk-imprimindo="1"]) [data-vk-nbr-doc="1"], body:not([data-vk-imprimindo="1"]) [data-vk-nbr-doc="1"] * { visibility: visible !important; }
  [data-vk-nbr-doc="1"] { zoom: 1 !important; position: static !important; }
  [data-vk-noprint="1"] { display: none !important; }
  .nbr-folha .nbr-ed { border: none; background: none; }
  .nbr-folha .nbr-ed.falta { background: #fef08a; }
  .nbr-folha { box-shadow: none; margin: 0; break-after: page; page-break-after: always; min-height: 0; }
  .nbr-folha:last-child { break-after: auto; page-break-after: auto; }
  .nbr-folha.paisagem { page: nbrPaisagem; width: 280mm; height: 190mm; min-height: 0; overflow: hidden; }
  .nbr-folha.retrato { page: nbrRetrato; width: 193mm; height: 277mm; min-height: 0; overflow: hidden; }
  @page nbrPaisagem { size: A4 landscape; margin: 8mm; }
  @page nbrRetrato { size: A4 portrait; margin: 8mm; }
}
`;

// um valor: vazio (dado que falta) sai em amarelo
function NbrV({ v, casas, txt }) {
  if (txt != null) return String(txt).trim() ? <>{txt}</> : <span className="falta">&nbsp;&nbsp;&nbsp;&nbsp;</span>;
  const s = nbrN(v, casas);
  return s ? <>{s}</> : <span className="falta">&nbsp;&nbsp;&nbsp;&nbsp;</span>;
}

// Campo que fica aberto para digitar (clique, digite, Enter ou sair do campo grava
// na ficha e as contas refazem); sem permissão, só mostra
function NbrEd({ ed, campo, unidade, v, casas, txt, largo }) {
  const [aberto, setAberto] = useState(false);
  const [t, setT] = useState("");
  const mostra = txt != null ? String(txt) : nbrN(v, casas);
  if (!ed || !ed.pode || !campo) return <NbrV v={v} casas={casas} txt={txt} />;
  const id = campo + (unidade ? ":" + unidade : "");
  if (aberto) {
    const fim = (gravar) => { setAberto(false); if (gravar && t.trim() !== mostra.trim()) ed.salvar(campo, unidade, t); };
    const props = { autoFocus: true, value: t, className: "nbr-input", "data-vk-nbr-input": id, placeholder: "Digite o valor",
      onChange: (e) => setT(e.target.value), onBlur: () => fim(true),
      onKeyDown: (e) => { if (e.key === "Escape") { e.preventDefault(); fim(false); } else if (e.key === "Enter" && !(largo && e.shiftKey)) { e.preventDefault(); fim(true); } } };
    return largo ? <textarea rows={3} {...props} /> : <input {...props} />;
  }
  return <span className={`nbr-ed${mostra.trim() ? "" : " falta"}`} data-vk-nbr-ed={id} title="Clique para digitar" onClick={() => { setT(mostra); setAberto(true); }}>{mostra.trim() ? mostra : "\u00a0\u00a0\u00a0\u00a0"}</span>;
}

// Cabeçalho das folhas (sem campo de assinatura: só a folha 1 é assinada)
function NbrCabecalho({ titulo, f, d, papel }) {
  const P = papel || "INCORPORADOR";
  return (
    <table style={{ marginBottom: "1.5mm" }}>
      <tbody>
        <tr><td colSpan={8} className="t1" style={{ borderBottom: "none" }}>INFORMAÇÕES PARA ARQUIVO NO REGISTRO DE IMÓVEIS</td><td colSpan={2} rowSpan={2} className="cen"><b>FOLHA Nº</b><br /><span style={{ fontSize: "10pt", fontWeight: 700 }}>{f.folha}</span> de {f.total}</td></tr>
        <tr><td colSpan={8} className="cen" style={{ borderTop: "none", fontWeight: 700 }}>(Lei 4.591 - 16/12/64 - Art. 32 e ABNT NBR 12721)</td></tr>
        <tr><td colSpan={10} className="cen" style={{ fontWeight: 700 }}>{titulo}{f.de > 1 ? ` — parte ${f.parte} de ${f.de}` : ""}</td></tr>
        <tr><td colSpan={2}><b>Local do imóvel:</b></td><td colSpan={8}><NbrV txt={[d.emp.endereco, d.emp.cidadeUf].filter(Boolean).join(" — ")} /></td></tr>
        <tr><td colSpan={5} className="cen"><b>{P}</b></td><td colSpan={5} className="cen"><b>PROFISSIONAL RESPONSÁVEL</b></td></tr>
        <tr>
          <td colSpan={5}><b>Nome:</b> <NbrV txt={d.incorporador.nome} /> &nbsp; <b>CPF/CNPJ:</b> <NbrV txt={d.incorporador.doc} /></td>
          <td colSpan={5}><b>Nome:</b> <NbrV txt={d.rt.nome} /> &nbsp; <b>CAU/CREA:</b> <NbrV txt={d.rt.registro} /> &nbsp; <b>RRT/ART:</b> <NbrV txt={d.rt.rrt} /></td>
        </tr>
      </tbody>
    </table>
  );
}

// Tabela com colunas numeradas, cabeçalho agrupado (cols: { n, rotulo, niveis, formula, get, total, casas, txt, larg })
function NbrTabela({ cols, linhas, total, rotuloTotal, nivel, ed }) {
  const rows = nbrCabecalhoGrade(cols, nivel || 3).map((lin, kk) => (
    <tr key={"n" + kk}>{lin.map((cel) => {
      const c = cols[cel.i];
      const st = cel.rot && c.larg && cel.i === cel.j ? { width: c.larg } : null;
      return <th key={cel.i} colSpan={cel.j - cel.i + 1} rowSpan={cel.rowSpan} style={st}>{cel.rot ? (c.vert ? <span className="vert">{c.rotulo}</span> : c.rotulo) : cel.label}</th>;
    })}</tr>
  ));
  if (cols.some((c) => c.formula)) rows.push(<tr key="f">{cols.map((c, i) => <th key={i} style={{ fontWeight: 400, fontSize: "6.6pt" }}>{c.formula || ""}</th>)}</tr>);
  rows.push(<tr key="num">{cols.map((c, i) => <th key={i}>{c.n}</th>)}</tr>);
  return (
    <table>
      <thead>{rows}</thead>
      <tbody>
        {linhas.map((l, r) => <tr key={r}>{cols.map((c, i) => {
          const v = c.get(l);
          const e = ed && c.ed ? c.ed(l, r) : null;
          if (e) return <td key={i} className={c.txt ? "" : "num"}><NbrEd ed={ed} campo={e.campo} unidade={e.unidade} {...(c.txt ? { txt: v == null ? "" : String(v) } : { v, casas: c.casas })} largo={!!c.largo} /></td>;
          return c.txt ? <td key={i}>{v}</td> : <td key={i} className="num">{v == null ? "" : nbrN(v, c.casas)}</td>;
        })}</tr>)}
        {total && <tr className="tot">{cols.map((c, i) => (i === 0 ? <td key={i}>{rotuloTotal || "TOTAIS"}</td> : <td key={i} className="num">{c.total ? nbrN(c.total(total), c.casas) : ""}</td>))}</tr>}
      </tbody>
    </table>
  );
}

function NbrFolha({ f, c, d, papel, modeloId, ed }) {
  const E = (campo, props) => <NbrEd ed={ed} campo={campo} {...props} />;
  const fecha = f.parte == null || f.parte === f.de;
  const [i0, i1] = f.linhas || [0, 0];
  const P = papel || "INCORPORADOR";
  const rod = <div className="rod">Folha {f.folha} de {f.total}</div>;
  if (f.q === "ip") {
    const linha = (num, rot, v, opts) => (
      <tr><td className="sem" style={{ width: "9mm" }}>{num}</td><td className="sem" colSpan={opts && opts.largo ? 2 : 1}>{rot}</td>{!(opts && opts.largo) && <td className="sem" style={{ borderBottom: "0.6pt solid #000" }}>{v}</td>}{opts && opts.largo && null}</tr>
    );
    const titulo = (num, t) => <tr><td className="sem" style={{ paddingTop: "2.5mm" }}><b>{num}</b></td><td className="sem" colSpan={2} style={{ paddingTop: "2.5mm", borderBottom: "0.8pt solid #000" }}><b>{t}</b></td></tr>;
    const proprietarioEhIncorporador = true;
    const ass = (rotulo, extra) => (
      <div style={{ marginTop: "13mm", width: "95mm" }}>
        <div style={{ borderTop: "0.6pt solid #000", paddingTop: "1mm", fontSize: "7.6pt" }}>{rotulo}</div>
        {extra && <div style={{ fontSize: "7.6pt" }}>{extra}</div>}
      </div>
    );
    return (
      <div className="nbr-folha retrato" data-vk-nbr-folha={f.folha}>
        <table style={{ marginBottom: "3mm" }}><tbody><tr><td className="t1" style={{ fontSize: "10pt", padding: "3mm" }}>NBR 12.721 — INFORMAÇÕES PRELIMINARES</td>
          <td className="cen" style={{ width: "30mm" }}><b>FOLHA Nº</b><br /><span style={{ fontSize: "10pt", fontWeight: 700 }}>{f.folha}</span> de {f.total}</td></tr></tbody></table>
        <table style={{ tableLayout: "auto" }}><tbody>
          {titulo("1.", modeloId === "instituicao" ? "PROPRIETÁRIO" : "INCORPORADOR")}
          {linha("1.1", "Nome:", E("pessoa_nome", { txt: d.incorporador.nome }))}
          {linha("1.2", "CNPJ / CPF:", E("pessoa_cpf_cnpj", { txt: d.incorporador.doc }))}
          {linha("1.3", "Endereço:", E("pessoa_endereco", { txt: d.incorporador.endereco }))}
          {titulo("2.", "RESPONSABILIDADE TÉCNICA PELAS INFORMAÇÕES E CÁLCULOS")}
          {linha("2.1", "Profissional responsável técnico:", E("rt_nome", { txt: d.rt.nome }))}
          {linha("2.2", "Número de registro profissional (CAU/CREA):", E("rt_registro", { txt: d.rt.registro }))}
          {linha("2.3", "Registro/Anotação de Responsabilidade Técnica (RRT/ART):", E("rt_rrt_art", { txt: d.rt.rrt }))}
          {titulo("3.", "DADOS DO PROJETO / IMÓVEL")}
          {linha("3.1", "Nome do empreendimento:", E("nome_empreendimento", { txt: d.emp.nome }))}
          {linha("3.2", "Local da construção:", E("endereco_imovel", { txt: d.emp.endereco }))}
          {linha("3.3", "Cidade / UF:", E("cidade_uf", { txt: d.emp.cidadeUf }))}
          {linha("3.4", "Designação do projeto-padrão da NBR 12.721 mais semelhante ao imóvel:", modeloId === "instituicao" ? (d.emp.projetoPadrao || "—") : E("projeto_padrao_nbr", { txt: d.emp.projetoPadrao }))}
          {linha("3.5", "Quantidade de unidades autônomas:", nbrN(c.T2.qtd, 0))}
          {linha("3.6", "Padrão de acabamento:", modeloId === "instituicao" ? (d.emp.padrao || "—") : E("padrao_acabamento", { txt: d.emp.padrao }))}
          {linha("3.7", "Número de pavimentos:", E("numero_pavimentos", { txt: d.numPavimentos ? String(d.numPavimentos) : "" }))}
          {linha("3.8", "Quantidade de vagas de estacionamento para veículos:", E("vagas_total", { txt: d.emp.vagasTotal != null ? String(d.emp.vagasTotal) : "" }))}
          {linha("", "3.8.1 Vagas de estacionamento (unidade autônoma)", "0")}
          {linha("", "3.8.2 Vagas de estacionamento (acessório de unidade autônoma)", d.emp.vagasTotal != null ? String(Math.max(0, (d.emp.vagasTotal || 0) - (d.emp.vagasComum || 0))) : "")}
          {linha("", "3.8.3 Vagas de estacionamento (áreas de uso comum)", E("vagas_area_comum", { txt: d.emp.vagasComum != null ? String(d.emp.vagasComum) : "" }))}
          {linha("3.9", "Área do lote / terreno:", E("area_terreno", { v: d.terreno }))}
          {linha("3.10", "Número do alvará de aprovação do projeto arquitetônico:", E("alvara_numero", { txt: d.emp.alvara }))}
          {linha("3.11", "Área de aprovação do projeto arquitetônico:", E("area_aprovada", { v: d.areaAprovada }))}
          {titulo("4.", "INFORMAÇÕES PLANILHAS / QUADROS")}
          <tr><td className="sem" /><td className="sem" colSpan={2} style={{ textAlign: "justify" }}>
            Apresentando-se {f.total} folhas, numeradas seguidamente de 1 a {f.total}, assinadas nesta folha conjuntamente pelo profissional responsável técnico e pelo {modeloId === "instituicao" ? "proprietário" : "incorporador"}, para arquivamento e registro junto ao competente Cartório de Registro de Imóveis.</td></tr>
          {titulo("5.", "DATA, LOCAL, ASSINATURAS E CARIMBOS")}
          <tr><td className="sem" /><td className="sem" colSpan={2}>{E("cidade_assinatura", { txt: d.assinatura.cidade })}, {E("data_assinatura", { txt: d.assinatura.data })}</td></tr>
        </tbody></table>
        <div style={{ paddingLeft: "9mm" }}>
          {ass(`${modeloId === "instituicao" ? "Proprietário" : proprietarioEhIncorporador ? "Proprietário e incorporador" : "Incorporador"}: ${d.incorporador.nome || ""}${d.incorporador.doc ? ` — CPF/CNPJ ${d.incorporador.doc}` : ""}`)}
          {ass(`Profissional responsável pelos cálculos: ${d.rt.nome || ""}`, [d.rt.registro && `CAU/CREA ${d.rt.registro}`, d.rt.rrt && `RRT/ART ${d.rt.rrt}`].filter(Boolean).join(" · "))}
        </div>
        {rod}
      </div>
    );
  }
  if (f.q === "q1") {
    const np = c.temNaoProp;
    const P1 = ["ÁREA PRIVATIVA"], NP = ["ÁREAS DE USO COMUM", "DIVISÃO NÃO PROPORCIONAL"], PR = ["ÁREAS DE USO COMUM", "DIVISÃO PROPORCIONAL"];
    const cols = [
      { n: 1, rotulo: "Pavimento", niveis: [null], txt: true, get: (r) => r.nome, larg: "24mm" },
      { n: 2, rotulo: "Coberta padrão", niveis: [...P1, null], get: (r) => r.c2, total: (t) => t.c2, ed: (r, i) => (d.pavimentosDaFicha ? { campo: i === 0 ? "area_coberta_terreo" : "area_coberta_superior" } : null) },
      { n: 3, rotulo: "Real", niveis: [...P1, "Coberta de padrão diferente ou descoberta"], get: (r) => r.c3, total: (t) => t.c3 },
      { n: 4, rotulo: "Equivalente", niveis: [...P1, "Coberta de padrão diferente ou descoberta"], get: (r) => r.c4, total: (t) => t.c4 },
      { n: 5, rotulo: "Real (2+3)", niveis: [...P1, "Totais"], get: (r) => r.c5, total: (t) => t.c5 },
      { n: 6, rotulo: "Equivalente em área de custo padrão (2+4)", niveis: [...P1, "Totais"], get: (r) => r.c6, total: (t) => t.c6 },
      ...(np ? [
        { n: 7, rotulo: "Coberta padrão", niveis: [...NP, null], get: (r) => r.c7, total: (t) => t.c7 },
        { n: 8, rotulo: "Real", niveis: [...NP, "Coberta de padrão diferente ou descoberta"], get: (r) => r.c8, total: (t) => t.c8 },
        { n: 9, rotulo: "Equivalente", niveis: [...NP, "Coberta de padrão diferente ou descoberta"], get: (r) => r.c9, total: (t) => t.c9 },
        { n: 10, rotulo: "Real (7+8)", niveis: [...NP, "Totais"], get: (r) => r.c10, total: (t) => t.c10 },
        { n: 11, rotulo: "Equivalente (7+9)", niveis: [...NP, "Totais"], get: (r) => r.c11, total: (t) => t.c11 }] : []),
      { n: 12, rotulo: "Coberta padrão", niveis: [...PR, null], get: (r) => r.c12, total: (t) => t.c12, ed: (r, i) => (i === 0 ? { campo: "area_comum_coberta" } : null) },
      { n: 13, rotulo: "Real", niveis: [...PR, "Coberta de padrão diferente ou descoberta"], get: (r) => r.c13, total: (t) => t.c13, ed: (r, i) => (i === 0 ? { campo: "__comum_desc" } : null) },
      { n: 14, rotulo: "Equivalente", niveis: [...PR, "Coberta de padrão diferente ou descoberta"], get: (r) => r.c14, total: (t) => t.c14 },
      { n: 15, rotulo: "Real (12+13)", niveis: [...PR, "Totais"], get: (r) => r.c15, total: (t) => t.c15 },
      { n: 16, rotulo: "Equivalente em área de custo padrão (12+14)", niveis: [...PR, "Totais"], get: (r) => r.c16, total: (t) => t.c16 },
      { n: 17, rotulo: `Real (5${np ? "+10" : ""}+15)`, niveis: ["ÁREA DO PAVIMENTO", null], get: (r) => r.c17, total: (t) => t.c17 },
      { n: 18, rotulo: `Equivalente em área de custo padrão (6${np ? "+11" : ""}+16)`, niveis: ["ÁREA DO PAVIMENTO", null], get: (r) => r.c18, total: (t) => t.c18 },
      { n: "", rotulo: "QUANTIDADE (nº de pavimentos idênticos)", niveis: [null], vert: true, get: (r) => r.qtd, casas: 0, larg: "9mm" },
    ];
    return (
      <div className="nbr-folha paisagem" data-vk-nbr-folha={f.folha}>
        <NbrCabecalho titulo={`QUADRO I - Cálculo das Áreas nos Pavimentos e da Área Global - Colunas 1 a 18`} f={f} d={d} papel={P} />
        <NbrTabela cols={cols} linhas={c.q1} total={c.T1} ed={ed} />
        <table style={{ marginTop: "1.5mm" }}><tbody><tr>
          <td><b>ÁREA REAL GLOBAL (total da coluna 17):</b> {nbrN(c.T1.c17)} m²</td>
          <td><b>ÁREA EQUIVALENTE GLOBAL (total da coluna 18):</b> {nbrN(c.T1.c18)} m²</td></tr></tbody></table>
        <table style={{ marginTop: "1.5mm" }}><tbody><tr><td style={{ height: "10mm", verticalAlign: "top" }}><b>OBSERVAÇÕES:</b> Áreas em m². Área descoberta ou de padrão diferente convertida em área equivalente de custo padrão pelo coeficiente {E("nbr_fator_descoberta", { v: c.fator, casas: 2 })}.</td></tr></tbody></table>
        {rod}
      </div>
    );
  }
  if (f.q === "q2") {
    const np = c.temNaoProp;
    const NP = ["ÁREAS DE DIVISÃO NÃO PROPORCIONAL"], PV = [...NP, "ÁREA PRIVATIVA"], CN = [...NP, "ÁREA DE USO COMUM"];
    const PRO = ["ÁREAS DE DIVISÃO PROPORCIONAL", "ÁREAS DE USO COMUM"];
    const cols = [
      { n: 19, rotulo: "Unidade", niveis: [null], txt: true, get: (r) => r.nome, larg: "22mm", ed: (r) => ({ campo: "unidade_designacao", unidade: r.chave }) },
      { n: 20, rotulo: "Coberta padrão", niveis: [...PV, null], get: (r) => r.c20, total: (t) => t.c20, ed: (r) => ({ campo: "unidade_area_coberta_padrao", unidade: r.chave }) },
      { n: 21, rotulo: "Real", niveis: [...PV, "Coberta de padrão diferente ou descoberta"], get: (r) => r.c21, total: (t) => t.c21, ed: (r) => ({ campo: "unidade_area_descoberta", unidade: r.chave }) },
      { n: 22, rotulo: "Equivalente", niveis: [...PV, "Coberta de padrão diferente ou descoberta"], get: (r) => r.c22, total: (t) => t.c22 },
      { n: 23, rotulo: "Real (20+21)", niveis: [...PV, "Totais"], get: (r) => r.c23, total: (t) => t.c23 },
      { n: 24, rotulo: "Equivalente em área de custo padrão (20+22)", niveis: [...PV, "Totais"], get: (r) => r.c24, total: (t) => t.c24 },
      ...(np ? [
        { n: 25, rotulo: "Coberta padrão", niveis: [...CN, null], get: (r) => r.c25, total: (t) => t.c25 },
        { n: 26, rotulo: "Real", niveis: [...CN, "Padrão diferente ou descoberta"], get: (r) => r.c26, total: (t) => t.c26 },
        { n: 27, rotulo: "Equivalente", niveis: [...CN, "Padrão diferente ou descoberta"], get: (r) => r.c27, total: (t) => t.c27 },
        { n: 28, rotulo: "Real (25+26)", niveis: [...CN, "Totais"], get: (r) => r.c28, total: (t) => t.c28 },
        { n: 29, rotulo: "Equivalente (25+27)", niveis: [...CN, "Totais"], get: (r) => r.c29, total: (t) => t.c29 }] : []),
      { n: 30, rotulo: `Área total equivalente em área de custo padrão (24${np ? "+29" : ""})`, niveis: [...NP, null], get: (r) => r.c30, total: (t) => t.c30 },
      { n: 31, rotulo: "Coeficiente de proporcionalidade", niveis: [null], formula: "(30 / Σ30)", get: (r) => r.c31, total: (t) => t.c31, casas: 5 },
      { n: 32, rotulo: "Coberta padrão", niveis: [...PRO, null], formula: "(31 × Σ12)", get: (r) => r.c32, total: (t) => t.c32 },
      { n: 33, rotulo: "Real", niveis: [...PRO, "Coberta de padrão diferente ou descoberta"], formula: "(31 × Σ13)", get: (r) => r.c33, total: (t) => t.c33 },
      { n: 34, rotulo: "Equivalente", niveis: [...PRO, "Coberta de padrão diferente ou descoberta"], formula: "(31 × Σ14)", get: (r) => r.c34, total: (t) => t.c34 },
      { n: 35, rotulo: "Real (32+33)", niveis: [...PRO, "Totais"], get: (r) => r.c35, total: (t) => t.c35 },
      { n: 36, rotulo: "Equivalente em área de custo padrão (32+34)", niveis: [...PRO, "Totais"], get: (r) => r.c36, total: (t) => t.c36 },
      { n: 37, rotulo: `Real (23${np ? "+28" : ""}+35)`, niveis: ["ÁREA DA UNIDADE", null, null], get: (r) => r.c37, total: (t) => t.c37 },
      { n: 38, rotulo: "Equivalente em área de custo padrão (30+36)", niveis: ["ÁREA DA UNIDADE", null, null], get: (r) => r.c38, total: (t) => t.c38 },
      { n: "", rotulo: "QUANTIDADE (nº de unidades idênticas)", niveis: [null], vert: true, get: (r) => r.qtd, total: (t) => t.qtd, casas: 0, larg: "9mm", ed: (r) => ({ campo: "unidade_quantidade_identicas", unidade: r.chave }) },
    ];
    return (
      <div className="nbr-folha paisagem" data-vk-nbr-folha={f.folha}>
        <NbrCabecalho titulo="QUADRO II - Cálculo das Áreas das Unidades Autônomas - Colunas 19 a 38" f={f} d={d} papel={P} />
        <NbrTabela cols={cols} linhas={c.q2.slice(i0, i1)} total={fecha ? c.T2 : null} ed={ed} />
        {fecha && <table style={{ marginTop: "1.5mm" }}><tbody><tr>
          <td><b>ÁREA REAL GLOBAL (total da coluna 37):</b> {nbrN(c.T2.c37)} m²</td>
          <td><b>ÁREA EQUIVALENTE GLOBAL (total da coluna 38):</b> {nbrN(c.T2.c38)} m²</td></tr></tbody></table>}
        {!fecha && <div style={{ fontSize: "7pt", marginTop: "1mm" }}>Continua na folha {f.folha + 1}.</div>}
        {rod}
      </div>
    );
  }
  if (f.q === "q3") {
    const q = c.q3;
    const L = (t, v, opts) => (
      <tr><td className="sem" style={{ paddingLeft: `${(opts && opts.nivel) || 0}mm` }}>{t}</td><td className="sem num" style={{ width: "10mm" }}>{opts && opts.semRs ? "" : "R$"}</td>
        <td className="sem num" style={{ width: "32mm", borderBottom: opts && opts.linha ? "0.6pt solid #000" : "none" }}>{v}</td></tr>
    );
    const A = (t, v, p) => <tr><td className="sem" style={{ paddingLeft: "8mm" }}>{t}</td><td className="sem num">{nbrN(v)} m²</td><td className="sem num">{nbrN(p)} %</td></tr>;
    const dep = NBR_PADROES[String(d.emp.projetoPadrao || "").toUpperCase()] || null;
    const semCub = !q.cub;
    return (
      <div className="nbr-folha retrato" data-vk-nbr-folha={f.folha}>
        <NbrCabecalho titulo="QUADRO III - Avaliação do Custo Global e Unitário da Construção" f={f} d={d} papel={P} />
        <table>
          <thead>
            <tr><th colSpan={4}>1. Projeto-padrão (Lei 4.591, art. 53 § 1º) que mais se assemelha ao da incorporação projetada — CLASSIFICAÇÃO GERAL</th><th colSpan={4}>USO RESIDENCIAL — dependências de uso privativo da unidade autônoma</th></tr>
            <tr><th>Designação</th><th>Padrão de acabamento</th><th>Número de pavimentos</th><th>Área equivalente total</th><th>Quartos</th><th>Salas</th><th>Banheiros ou WC</th><th>Quartos de empregados</th></tr>
          </thead>
          <tbody><tr className="cen">
            <td className="cen">{E("projeto_padrao_nbr", { txt: d.emp.projetoPadrao })}</td><td className="cen">{E("padrao_acabamento", { txt: d.emp.padrao })}</td><td className="cen">{dep ? dep[4] : ""}</td>
            <td className="num">{nbrN(q.a46)}</td><td className="cen">{dep ? dep[0] : ""}</td><td className="cen">{dep ? dep[1] : ""}</td><td className="cen">{dep ? dep[2] : ""}</td><td className="cen">{dep ? dep[3] : ""}</td>
          </tr></tbody>
        </table>
        <table style={{ marginTop: "1.5mm", tableLayout: "auto" }}><tbody>
          <tr><td className="sem">2. Sindicato que forneceu o Custo Unitário Básico:</td><td className="sem" colSpan={2}>{E("cub_sindicato", { txt: q.sindicato })}</td></tr>
          <tr><td className="sem">3. Custo Unitário Básico para o mês de: {E("cub_mes", { txt: q.mes })}</td><td className="sem num">R$/m²</td><td className="sem num">{E("cub_valor", { v: q.cub || null })}</td></tr>
          <tr><td className="sem" colSpan={3}>4. Áreas globais do prédio projetado</td></tr>
          {A("4.1 Área real privativa global (QI, col. 5)", q.a41, q.p41)}
          {A("4.2 Área real de uso comum global (QI, col. 10 + 15)", q.a42, q.p42)}
          {A("4.3 Área real global (QI, col. 17)", q.a43, 100)}
          {A("4.4 Área equivalente* privativa global (QI, col. 6)", q.a44, q.p44)}
          {A("4.5 Área equivalente* de uso comum global (QI, col. 11 + 16)", q.a45, q.p45)}
          {A("4.6 Área equivalente* global (QI, col. 18)", q.a46, 100)}
          <tr><td className="sem" colSpan={3} style={{ fontSize: "6.8pt" }}>* áreas equivalentes em área de custo padrão</td></tr>
        </tbody></table>
        <table style={{ marginTop: "1.5mm" }}><tbody>
          {L("5. Custo básico global da edificação (4.6 × custo unitário básico, item 3)", semCub ? <NbrV v={null} /> : nbrN(q.basico), { linha: true })}
          {L(<>5.1.1 Custo básico de materiais e outros ({E("cub_pct_materiais", { v: q.pctMat })} % do CUB)</>, nbrN(q.materiais), { nivel: 6 })}
          {L(`5.1.2 Custo básico de mão de obra (${nbrN(100 - q.pctMat)} % do CUB)`, nbrN(q.maoDeObra), { nivel: 6 })}
          {L("6. Parcelas adicionais não consideradas no projeto-padrão", "", { semRs: true })}
          {L("6.1 Fundações", E("custo_fundacoes", { v: q.ad.fundacoes }), { nivel: 6 })}
          {L("6.2 Elevador(es)", E("custo_elevadores", { v: q.ad.elevadores }), { nivel: 6 })}
          {L("6.3 Equipamentos e instalações (fogões, aquecedores, bombas, ar condicionado, ventilação etc.)", E("custo_equipamentos", { v: q.ad.equipamentos }), { nivel: 6 })}
          {L("6.4 Playground", E("custo_playground", { v: q.ad.playground }), { nivel: 6 })}
          {L("6.5 Obras e serviços complementares (urbanização, recreação, ajardinamento, instalação do condomínio, outros)", E("custo_obras_complementares", { v: nbrR(q.ad.urbanizacao + q.ad.recreacao + q.ad.ajardinamento + q.ad.instalacaoCondominio + q.ad.outrasObras, 2) }), { nivel: 6 })}
          {L("6.6 Outros serviços", E("custo_outros_servicos", { v: q.ad.outrosServicos }), { nivel: 6 })}
          {L("7. 1º subtotal (5 + 6)", nbrN(q.subtotal1), { linha: true })}
          {L("8. Impostos, taxas e emolumentos cartoriais", E("emolumentos_cartoriais", { v: q.emolumentos }))}
          {L("9. Projetos", "", { semRs: true })}
          {L("9.1 Projetos arquitetônicos", E("custo_projeto_arquitetonico", { v: q.proj.arquitetonico }), { nivel: 6 })}
          {L("9.2 Projeto estrutural", E("custo_projeto_estrutural", { v: q.proj.estrutural }), { nivel: 6 })}
          {L("9.3 Projeto de instalações", E("custo_projeto_instalacoes", { v: q.proj.instalacoes }), { nivel: 6 })}
          {L("9.4 Projetos especiais", E("custo_projetos_especiais", { v: q.proj.especiais }), { nivel: 6 })}
          {L("10. 2º subtotal (7 + 8 + 9)", nbrN(q.subtotal2), { linha: true })}
          {L("11. Remuneração do construtor", E("remuneracao_construtor", { v: q.remConstrutor }))}
          {L("12. Remuneração do incorporador", E("remuneracao_incorporador", { v: q.remIncorporador }))}
          {L("13. Custo global da construção (10 + 11 + 12)", <b>{semCub ? <NbrV v={null} /> : nbrN(q.global)}</b>, { linha: true })}
          {L("14. Custo unitário da obra [custo global / área equivalente global (13 / 4.6)] — por m²", <b>{semCub ? <NbrV v={null} /> : nbrN(q.unitario)}</b>)}
        </tbody></table>
        {rod}
      </div>
    );
  }
  if (f.q === "q4a") {
    const sr = c.temSub;
    const R = ["Rerrateio do custo (quando houver unidade dada em pagamento do terreno)"];
    const cols = [
      { n: 39, rotulo: "Designação da unidade", formula: "(QII-19)", niveis: [null], txt: true, get: (r) => r.nome, larg: "22mm" },
      { n: 40, rotulo: "Área equivalente em área de custo padrão", formula: "(QII-38)", niveis: ["Custo de construção da unidade autônoma"], get: (r) => r.c40, total: (t) => t.c40 },
      { n: 41, rotulo: "Custo", formula: "(42 × item 13 QIII)", niveis: ["Custo de construção da unidade autônoma"], get: (r) => r.c41, total: (t) => t.c41 },
      { n: 42, rotulo: "Coeficiente de proporcionalidade (rateio do custo)", formula: "(QII-31)", niveis: ["Custo de construção da unidade autônoma"], get: (r) => r.c42, total: (t) => t.c42, casas: 5 },
      { n: 43, rotulo: "Coeficiente das unidades que suportam o custo", formula: "(42)", niveis: R, get: (r) => (sr ? r.c43 : null), total: (t) => (sr ? t.c43 : null), casas: 5 },
      { n: 44, rotulo: "Coeficiente de rateio do custo total (rerrateio)", formula: "(43 / Σ43)", niveis: R, get: (r) => (sr ? r.c44 : null), total: (t) => (sr ? t.c44 : null), casas: 5 },
      { n: 45, rotulo: "Área equivalente total (rerrateio)", formula: "(44 × Σ40)", niveis: R, get: (r) => (sr ? r.c45 : null), total: (t) => (sr ? t.c45 : null) },
      { n: 46, rotulo: "Custo de construção total (rerrateio)", formula: "(44 × item 13 QIII)", niveis: R, get: (r) => (sr ? r.c46 : null), total: (t) => (sr ? t.c46 : null) },
      { n: 47, rotulo: "Custo da sub-rogação suportado por cada unidade", formula: "(46 - 41)", niveis: R, get: (r) => (sr ? r.c47 : null), total: (t) => (sr ? t.c47 : null) },
      { n: 48, rotulo: "Área real das unidades sub-rogadas", formula: "(QII-37)", niveis: R, get: (r) => (sr ? r.c48 : null), total: (t) => (sr ? t.c48 : null) },
      { n: 49, rotulo: "Quota da área real dada em pagamento do terreno", formula: "(44 × Σ48)", niveis: R, get: (r) => (sr ? r.c49 : null), total: (t) => (sr ? t.c49 : null) },
      { n: 50, rotulo: "Total (unidades idênticas sub-rogadas ou não)", niveis: ["Quantidade (número de unidades idênticas)"], get: (r) => r.c50, total: (t) => t.c50, casas: 0 },
      { n: 51, rotulo: "Sub-rogadas", niveis: ["Quantidade (número de unidades idênticas)"], get: (r) => r.c51, total: (t) => t.c51, casas: 0, ed: (r) => ({ campo: "unidade_sub_rogada", unidade: r.chave }) },
      { n: 52, rotulo: "Diferença (unidades que suportam o custo)", formula: "(50 - 51)", niveis: ["Quantidade (número de unidades idênticas)"], get: (r) => r.c52, total: (t) => t.c52, casas: 0 },
    ];
    return (
      <div className="nbr-folha paisagem" data-vk-nbr-folha={f.folha}>
        <NbrCabecalho titulo="QUADRO IV A - Avaliação do Custo de Construção de cada Unidade Autônoma e cálculo do rerrateio de sub-rogação - Colunas 39 a 52" f={f} d={d} papel={P} />
        <NbrTabela cols={cols} linhas={c.q4.slice(i0, i1)} total={fecha ? c.T4 : null} nivel={1} ed={ed} />
        {fecha && <table style={{ marginTop: "1.5mm" }}><tbody><tr><td><b>OBSERVAÇÃO — UNIDADES SUB-ROGADAS:</b> {sr ? c.q4.filter((r) => r.c51).map((r) => r.nome).join(", ") : "não há unidade dada em pagamento do terreno; as colunas 43 a 49 ficam em branco."}</td></tr></tbody></table>}
        {rod}
      </div>
    );
  }
  if (f.q === "q4b") {
    const AR = ["ÁREAS REAIS"];
    const cols = [
      { n: "A", rotulo: "Designação da unidade (19)", niveis: [null], txt: true, get: (r) => r.nome, larg: "30mm" },
      { n: "B", rotulo: "Área privativa (principal)", niveis: AR, get: (r) => r.b, total: (t) => t.b },
      { n: "C", rotulo: "Outras áreas privativas (acessórias)", niveis: AR, get: (r) => r.c || null, total: (t) => t.c || null, ed: (r) => ({ campo: "unidade_area_acessoria", unidade: r.chave }) },
      { n: "D", rotulo: "Área privativa total (23) = (B + C)", niveis: AR, get: (r) => r.d, total: (t) => t.d },
      { n: "E", rotulo: `Área de uso comum (${c.temNaoProp ? "28 + " : ""}35)`, niveis: AR, get: (r) => r.e, total: (t) => t.e },
      { n: "F", rotulo: "Área real total (37) = (D + E)", niveis: AR, get: (r) => r.f, total: (t) => t.f },
      { n: "G", rotulo: "Coeficiente de proporcionalidade (31)", niveis: [null], get: (r) => r.g, total: (t) => t.g, casas: 5 },
      { n: "", rotulo: "QUANTIDADE (nº de unidades idênticas)", niveis: [null], vert: true, get: (r) => r.qtd, total: (t) => t.qtd, casas: 0, larg: "10mm" },
      { n: "", rotulo: "OBSERVAÇÕES", niveis: [null], txt: true, get: (r) => r.obs || "", larg: "40mm", ed: (r) => ({ campo: "unidade_observacao_nbr", unidade: r.chave }) },
    ];
    const sk = (k) => c.q4b.reduce((s, r) => s + r[k] * r.qtd, 0);
    const T = { b: nbrR(sk("b"), 2), c: nbrR(sk("c"), 2), d: nbrR(sk("d"), 2), e: nbrR(sk("e"), 2), f: nbrR(sk("f"), 2), g: c.T2.c31, qtd: c.T2.qtd };
    return (
      <div className="nbr-folha paisagem" data-vk-nbr-folha={f.folha}>
        <NbrCabecalho titulo="QUADRO IV B - Resumo das áreas reais para os atos de registro e escrituração - Colunas A a G" f={f} d={d} papel={P} />
        <NbrTabela cols={cols} linhas={c.q4b.slice(i0, i1)} total={fecha ? T : null} nivel={1} ed={ed} />
        {rod}
      </div>
    );
  }
  if (f.q === "q5") {
    const nomes = c.q2.map((r) => r.nome).join("; ");
    const nUn = c.T2.qtd;
    const pav = d.numPavimentos || 1;
    const dest = String(d.emp.destinacao || "").replace(/^./, (x) => x.toUpperCase());
    const tipo = modeloId === "instituicao" ? "instituição e especificação de condomínio" : "incorporação imobiliária";
    const vagas = d.emp.vagasComum > 0 ? `${d.emp.vagasComum} ${d.emp.vagasComum === 1 ? "vaga demarcada" : "vagas demarcadas"} na área de uso comum, ${d.emp.vagasComum === 1 ? "vinculada e acessória à unidade" : "vinculadas e acessórias às unidades autônomas"}`
      : d.emp.vagasTotal > 0 ? `${d.emp.vagasTotal} vagas de estacionamento` : "Não há";
    const it = (rot, v) => <tr><td className="sem" style={{ width: "95mm", verticalAlign: "top", padding: "1.4mm 1mm" }}>{rot}</td><td className="sem cinza" style={{ padding: "1.4mm 2mm" }}>{v}</td></tr>;
    return (
      <div className="nbr-folha paisagem" data-vk-nbr-folha={f.folha}>
        <NbrCabecalho titulo="QUADRO V - Informações Gerais" f={f} d={d} papel={P} />
        <div style={{ fontSize: "7.8pt", margin: "2mm 1mm 2mm", textAlign: "justify" }}>
          Trata-se de {tipo} do empreendimento denominado "<NbrV txt={d.emp.nome} />", situado em <NbrV txt={d.emp.endereco} />, <NbrV txt={d.emp.cidadeUf} />{d.emp.matricula ? `, objeto da matrícula nº ${d.emp.matricula}${d.emp.cartorio ? ` do ${d.emp.cartorio}` : ""}` : ""}, com as seguintes características:</div>
        <table style={{ tableLayout: "auto" }}><tbody>
          {it("a) tipo de edificação (residencial, comercial, misto, garagem etc.);", E("destinacao_empreendimento", { txt: dest }))}
          {it("b) número de pavimentos;", <>{E("numero_pavimentos", { txt: String(pav) })} {pav === 1 ? "pavimento" : "pavimentos"}</>)}
          {it("c) número de unidades autônomas por pavimento;", `${nUn} ${nUn === 1 ? "unidade autônoma" : "unidades autônomas"}${dest ? ` ${dest.toLowerCase()}${nUn === 1 ? "" : "s"}` : ""}${pav > 1 ? `, de ${pav} pavimentos cada` : ", térreas"}`)}
          {it("d) explicitação da numeração das unidades autônomas;", nomes)}
          {it("e) pavimentos especiais (pilotis, transição, garagens, comunitários, outros);", E("nbr_pavimentos_especiais", { txt: d.textos.pavEspeciais || `Garagens: ${vagas}. Não há outros pavimentos especiais.`, largo: true }))}
          {it("f) data da aprovação do projeto e repartição competente;", <>{E("alvara_data", { txt: d.emp.alvaraData })}{d.emp.cidadeUf ? ` — Prefeitura Municipal de ${String(d.emp.cidadeUf).split(/[\/-]/)[0].trim()}` : ""}</>)}
          {it("g) outras indicações.", E("nbr_outras_indicacoes", { txt: d.textos.outrasIndicacoes || `Alvará de construção nº ${d.emp.alvara || ""}${d.emp.habiteSe ? `; ${d.emp.docConclusao || "habite-se"} ${d.emp.habiteSe}` : ""}.`, largo: true }))}
          {it("Total de unidades autônomas e descrição", `${nUn} ${nUn === 1 ? "unidade autônoma" : "unidades autônomas"}, identificadas como ${nomes}.`)}
          {it("Número do alvará", E("alvara_numero", { txt: d.emp.alvara }))}
          {it("Número do projeto/planta", E("numero_projeto_planta", { txt: d.textos.numeroProjeto }))}
          {it("Responsável técnico pelo projeto", <>{d.rt.nome}{d.rt.registro ? ` — CAU/CREA ${d.rt.registro}` : ""}{d.rt.rrt ? ` — RRT/ART ${d.rt.rrt}` : ""}</>)}
        </tbody></table>
        {rod}
      </div>
    );
  }
  if (f.q === "q6") {
    return (
      <div className="nbr-folha paisagem" data-vk-nbr-folha={f.folha}>
        <NbrCabecalho titulo="QUADRO VI - Memorial Descritivo dos Equipamentos" f={f} d={d} papel={P} />
        <table><thead><tr><th style={{ width: "22%" }}>EQUIPAMENTOS</th><th style={{ width: "18%" }}>TIPO (OU MARCA)</th><th style={{ width: "18%" }}>ACABAMENTO</th><th>DETALHES GERAIS</th></tr></thead>
          <tbody><tr><td style={{ height: "18mm", verticalAlign: "top" }}>{E("equipamentos_descricao", { txt: d.textos.equipamentos, largo: true })}</td>
            <td style={{ verticalAlign: "top" }}>{E("equipamentos_tipo", { txt: d.textos.equipTipo, largo: true })}</td><td style={{ verticalAlign: "top" }}>{E("equipamentos_acabamento", { txt: d.textos.equipAcab, largo: true })}</td>
            <td style={{ verticalAlign: "top" }}>{E("equipamentos_detalhes", { txt: d.textos.equipDet, largo: true })}</td></tr></tbody></table>
        {rod}
      </div>
    );
  }
  if (f.q === "q7" || f.q === "q8") {
    const md = d.textos.md || {};
    const priv = [["Fundações", "md_fundacoes"], ["Impermeabilização", "md_impermeabilizacao"], ["Estrutura", "md_estrutura"], ["Paredes e vedações", "md_fechamento"],
      ["Pisos", "md_piso", "pisos"], ["Revestimentos", "md_acabamentos_internos", "paredes"], ["Forro", "md_forro", "tetos"], ["Cobertura", "md_cobertura"], ["Esquadrias", "md_esquadrias"],
      ["Instalações elétricas", "md_eletrica"], ["Instalações hidráulicas e sanitárias", "md_hidraulica"], ["Prevenção e combate a incêndio", "md_incendio"], ["Pintura", "md_pintura", "paredes"]];
    const linhas = f.q === "q7" ? priv.filter(([, id]) => id !== "md_forro" || md[id]) : [["Áreas de uso comum", "md_areas_externas"]];
    const cel = (txt, id) => E(id, { txt, largo: true });
    return (
      <div className="nbr-folha paisagem" data-vk-nbr-folha={f.folha}>
        <NbrCabecalho titulo={f.q === "q7" ? "QUADRO VII - Memorial Descritivo dos Acabamentos (dependências de uso privativo)" : "QUADRO VIII - Memorial Descritivo dos Acabamentos (dependências de uso comum)"} f={f} d={d} papel={P} />
        <table><thead><tr><th style={{ width: "20%" }}>DEPENDÊNCIAS</th><th style={{ width: "17%" }}>PISOS</th><th style={{ width: "17%" }}>PAREDES</th><th style={{ width: "14%" }}>TETOS</th><th>OUTROS</th></tr></thead>
          <tbody>{linhas.map(([rot, id, col]) => (
            <tr key={id}><td>{f.q === "q7" ? `Unidades autônomas — ${rot.toLowerCase()}` : rot}</td>
              <td>{col === "pisos" ? cel(md[id], id) : ""}</td><td>{col === "paredes" ? cel(md[id], id) : ""}</td><td>{col === "tetos" ? cel(md[id], id) : ""}</td><td>{!col ? cel(md[id], id) : ""}</td></tr>
          ))}</tbody></table>
        {rod}
      </div>
    );
  }
  return null;
}

// doc + alvo: os campos abertos gravam na ficha da pasta e tudo se refaz;
// só montado: só para ver
function ModalQuadrosNBR({ orc, montado, doc, alvo, cliente, escritorio, modeloId, nomePasta, isMobile, onClose, aoGravar }) {
  const ler = typeof fcLer === "function" ? fcLer : undefined;
  const [docV, setDocV] = useState(doc || null);
  const [gravando, setGravando] = useState(false);
  const [erroEd, setErroEd] = useState("");
  const M = docV && alvo && typeof fcMontar === "function"
    ? fcMontar({ ficha: ((docV.fichas || {})[alvo]) || {}, sugestoes: fcSugestoes({ doc: docV, alvo, modeloId, cliente: cliente || {}, escritorio: escritorio || {} }), modeloId })
    : montado;
  const salvar = async (campo, unidade, texto) => {
    const fmt = ((typeof DC_CAMPOS !== "undefined" ? DC_CAMPOS : []).find((x) => x.id === campo) || {}).formato || "texto";
    const t = String(texto == null ? "" : texto).trim();
    let id = campo, valor = typeof fcValorDigitado === "function" ? fcValorDigitado(t, fmt) : t;
    if (campo === "__comum_desc") {   // a área comum descoberta: grava o total (coberta + descoberta)
      const cob = Number(d.comum && d.comum.cob) || 0, n = ler ? ler(t) : Number(t);
      id = "area_comum_real"; valor = t ? nbrR(cob + (Number(n) || 0), 2) : "";
    }
    if (campo === "unidade_sub_rogada") valor = !t ? "" : (/^(1|s|sim)/i.test(t) ? "sim" : "nao");
    const acao = unidade ? { acao: "gravarFicha", alvo, campos: {}, unidades: { [unidade]: { [id]: valor } } } : { acao: "gravarFicha", alvo, campos: { [id]: valor }, unidades: {} };
    setGravando(true); setErroEd("");
    try {
      const r = await api.orcamentos.documentacao(orc.id, acao);
      const novo = (r && r.documentacao) || docV;
      setDocV(novo);
      if (typeof aoGravar === "function") aoGravar(novo);
    } catch (e) { setErroEd((e && e.message) || "Não consegui gravar."); }
    finally { setGravando(false); }
  };
  const ed = { pode: !!(docV && alvo && orc && orc.id), salvar };
  const d = nbrDadosDoMontado(M, modeloId, ler);
  const c = nbrCalcular(d);
  const folhas = nbrFolhas(c, undefined, modeloId);
  const papel = modeloId === "instituicao" ? "PROPRIETÁRIO" : "INCORPORADOR";
  const docRef = useRef(null);
  const areaRef = useRef(null);
  const [zoom, setZoom] = useState(1);
  const [gerandoPdf, setGerandoPdf] = useState(false);
  useEffect(() => {
    const tag = document.createElement("style");
    tag.setAttribute("data-vk-nbr-css", "1");
    tag.textContent = NBR_CSS;
    document.head.appendChild(tag);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { try { document.head.removeChild(tag); } catch (e) { /* já removido */ } document.body.style.overflow = prev; };
  }, []);
  // a folha em paisagem (297 mm ≈ 1123 px) cabe na largura da tela
  useEffect(() => {
    const medir = () => { const w = areaRef.current ? areaRef.current.clientWidth : 0; if (w) setZoom(Math.min(1, (w - 8) / 1123)); };
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, []);
  // na impressão, o documento sobe para o body (como nas peças)
  useEffect(() => {
    const el = docRef.current;
    if (!el || !window.addEventListener) return;
    const pai = el.parentNode, proximo = el.nextSibling;
    let movido = false;
    const antes = () => { if (movido) return; try { document.body.appendChild(el); document.body.setAttribute("data-vk-imprimindo", "1"); movido = true; } catch (e) { /* fica */ } };
    const depois = () => { if (!movido) return; try { if (pai) pai.insertBefore(el, proximo); } catch (e) { /* fora */ } try { document.body.removeAttribute("data-vk-imprimindo"); } catch (e) { /* */ } movido = false; };
    window.addEventListener("beforeprint", antes);
    window.addEventListener("afterprint", depois);
    return () => { window.removeEventListener("beforeprint", antes); window.removeEventListener("afterprint", depois); depois(); };
  }, []);
  const pdf = async () => {
    if (c.faltas.length) {
      const ok = typeof dialogo !== "undefined" && dialogo.confirmar
        ? await dialogo.confirmar({ titulo: "Gerar com dados faltando?", mensagem: `Faltam: ${c.faltas.join("; ")}. Os campos saem em amarelo.`, confirmar: "Gerar assim mesmo" })
        : window.confirm("Gerar com dados faltando?");
      if (!ok) return;
    }
    const nome = `${orc && orc.id ? orc.id + " - " : ""}Quadros NBR 12721${nomePasta ? " - " + nomePasta : ""}`;
    const H2C = typeof window !== "undefined" ? window.html2canvas : null;
    let JsPDF = null;
    try { JsPDF = typeof carregarJsPDF === "function" ? await carregarJsPDF() : (window.jspdf && window.jspdf.jsPDF); } catch (e) { JsPDF = null; }
    if (!H2C || !JsPDF || !docRef.current) {
      const antes = document.title;
      try { document.title = nome; window.print(); } catch (e) { /* sem impressão */ }
      finally { setTimeout(() => { document.title = antes; }, 500); }
      return;
    }
    setGerandoPdf(true);
    try {
      await new Promise((r) => setTimeout(r, 30));
      const els = [...docRef.current.querySelectorAll("[data-vk-nbr-folha]")];
      let pdf = null;
      for (const el of els) {
        const pais = el.classList.contains("paisagem");
        const canvas = await H2C(el, { scale: 2.5, backgroundColor: "#ffffff", useCORS: true, logging: false,
          onclone: (d) => {
            // no clone: tamanho real (sem o zoom da tela), sem sombra e sem as marcas de edição
            const doc = d.querySelector("[data-vk-nbr-doc]"); if (doc) { doc.style.zoom = "1"; d.body.appendChild(doc); }
            const ov = d.querySelector("[data-vk-nbr]"); if (ov) ov.style.display = "none";
            const st = d.createElement("style");
            st.textContent = ".nbr-folha{box-shadow:none!important;margin:0!important}.nbr-folha .nbr-ed{border:none!important;background:none!important}.nbr-folha .nbr-ed.falta{background:#fef08a!important}";
            d.head.appendChild(st);
            // texto em pé (writing-mode) não sai na captura: vira um SVG com o texto girado, do mesmo tamanho
            d.querySelectorAll(".vert").forEach((v) => {
              const r = v.getBoundingClientRect(), cs = d.defaultView.getComputedStyle(v);
              const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height)), fs = parseFloat(cs.fontSize) || 9;
              const txt = String(v.textContent || "").replace(/[&<>]/g, (x) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[x]);
              const peso = cs.fontWeight && Number(cs.fontWeight) >= 600 ? "bold" : "normal";
              v.style.writingMode = "horizontal-tb"; v.style.transform = "none"; v.style.display = "inline-block"; v.style.width = `${w}px`; v.style.height = `${h}px`;
              v.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><text x="0" y="0" transform="translate(${Math.round(w / 2 + fs * 0.35)},${h}) rotate(-90)" font-family="Arial, Helvetica, sans-serif" font-size="${fs}" font-weight="${peso}" fill="#000">${txt}</text></svg>`;
            });
          } });
        const W = pais ? 297 : 210, Hp = pais ? 210 : 297;
        if (!pdf) pdf = new JsPDF({ unit: "mm", format: "a4", orientation: pais ? "landscape" : "portrait", compress: true });
        else pdf.addPage("a4", pais ? "landscape" : "portrait");
        // a folha ocupa a página; se o conteúdo passar da altura, reduz para caber
        let w = W, h = (canvas.height / canvas.width) * W;
        if (h > Hp) { w = (canvas.width / canvas.height) * Hp; h = Hp; }
        pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", (W - w) / 2, 0, w, h, undefined, "FAST");
      }
      if (pdf) pdf.save(`${nome}.pdf`);
    } catch (e) {
      if (typeof dialogo !== "undefined" && dialogo.alertar) dialogo.alertar({ titulo: "Não foi possível gerar o PDF", mensagem: String((e && e.message) || e), tipo: "erro" });
    } finally { setGerandoPdf(false); }
  };
  const btn = { background: "#fff", color: "#111827", border: "1px solid rgba(38,36,33,0.18)", borderRadius: 8, height: 32, padding: "0 12px", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "'Inter', system-ui, sans-serif", whiteSpace: "nowrap" };
  const btnP = { ...btn, background: "#111827", color: "#fff", border: "none" };
  const ruins = c.conf.filter((x) => !x.ok);
  return (
    <div data-vk-nbr="1" style={{ position: "fixed", inset: 0, zIndex: 9999, background: "rgba(17,24,39,0.45)", display: "flex", alignItems: isMobile ? "stretch" : "flex-start", justifyContent: "center", padding: isMobile ? 0 : "20px 16px", overflow: "hidden" }}>
      <div style={{ background: "#f3f4f6", width: "100%", maxWidth: 1180, borderRadius: isMobile ? 0 : 14, boxShadow: "0 20px 50px rgba(0,0,0,0.2)", fontFamily: "'Inter', system-ui, sans-serif",
        display: "flex", flexDirection: "column", overflow: "hidden", ...(isMobile ? { height: "100%" } : { maxHeight: "calc(100vh - 40px)" }) }}>
        <div data-vk-noprint="1" data-vk-nbr-topo="1" style={{ flex: "none", background: "#fff", borderBottom: "1px solid #e5e7eb", padding: isMobile ? "12px 16px" : "14px 20px", display: "grid", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <div style={{ flex: isMobile ? "1 1 100%" : "1 1 200px", minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>Quadros da NBR 12721</div>
              <div style={{ fontSize: 11.5, color: "#6b7280" }}>{folhas.length} folhas numeradas · {c.T2.qtd} {c.T2.qtd === 1 ? "unidade" : "unidades"} · assinatura só na folha 1{ed.pode ? " · clique nos campos azuis para digitar" : ""}</div>
              {(gravando || erroEd) && <div data-vk-nbr-gravando="1" style={{ fontSize: 11.5, color: erroEd ? "#b91c1c" : "#1d4ed8" }}>{erroEd || "Gravando e refazendo as contas…"}</div>}
            </div>
            <button type="button" data-vk-nbr-pdf="1" style={btnP} disabled={gerandoPdf} onClick={pdf}>{gerandoPdf ? "Gerando PDF…" : "Gerar PDF"}</button>
            <button type="button" data-vk-nbr-fechar="1" style={btn} onClick={onClose}>Fechar</button>
          </div>
          <div data-vk-nbr-conferencia="1" style={{ fontSize: 12, lineHeight: 1.5, display: "grid", gap: 2 }}>
            {c.conf.map((x, i) => <div key={i} style={{ color: x.ok ? "#047857" : "#b45309" }}>{x.ok ? "✓" : "!"} {x.texto}</div>)}
            {c.avisos.map((x, i) => <div key={"a" + i} style={{ color: "#b45309" }}>! {x}</div>)}
            {c.faltas.length > 0 && <div data-vk-nbr-faltas="1" style={{ color: "#b91c1c" }}>Faltam (em amarelo): {c.faltas.join("; ")}. Responda na conversa da pasta que eu preencho.</div>}
            {!ruins.length && !c.faltas.length && <div style={{ color: "#047857" }}>Pronto para assinar e protocolar.</div>}
          </div>
        </div>
        <div ref={areaRef} data-vk-nbr-rolagem="1" style={{ flex: "1 1 auto", minHeight: 0, overflowY: "auto", overflowX: "hidden", padding: isMobile ? "12px 4px 24px" : "18px 16px 28px" }}>
          <div ref={docRef} data-vk-nbr-doc="1" className="nbr-doc" style={{ zoom }}>
            {folhas.map((f) => <NbrFolha key={f.folha} f={f} c={c} d={d} papel={papel} modeloId={modeloId} ed={ed} />)}
          </div>
        </div>
      </div>
    </div>
  );
}
