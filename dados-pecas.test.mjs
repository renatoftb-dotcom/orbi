// Testes do bloco "Dados para as peças" (src/modules/dados-pecas.jsx)
//   node dados-pecas.test.mjs
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import assert from "assert";

const raiz = dirname(fileURLToPath(import.meta.url));
const pedaco = (arq, ini, fim) => { const s = readFileSync(join(raiz, "src", "modules", arq), "utf8"); return s.slice(s.indexOf(ini), s.indexOf(fim)); };
const F = new Function(
  pedaco("documentacao-modelos.jsx", "// ── Modelos da documentação: parte pura", "// ── Modelos da documentação: fim da parte pura")
  + pedaco("ficha-condominio.jsx", "// ── Ficha: parte pura", "// ── Ficha: fim da parte pura")
  + pedaco("quadros-nbr.jsx", "// ── Quadros NBR: parte pura", "// ── Quadros NBR: fim da parte pura")
  + pedaco("dados-pecas.jsx", "// ── Dados para as peças: parte pura", "// ── Dados para as peças: fim da parte pura")
  + "\nreturn { fcMontar, fcConferir, dpPerguntas, dpParaGravar, dpCategoriaDoCub, dpSugerirProjetoPadrao, dpMesParaData, dpMemorialIds, dpDuvidas, dpUf, DP_MEMORIAL_PADRAO, dpProjetoPadraoComPadrao, dpMontarMemorial, DP_MEM, DP_MEM_PADRAO, dpLerEscolhas, dpTrocarMaterialEsquadria, dpEnderecoPartes, dpEnderecoTexto, dpCodigoEstadoCivil, dpOrigemQual, dpTextosLidos, dpSugerirTipo, dpUsos, dpDestinacaoDosUsos, dpConflitoUso, dpMontarMemorialGalpao, DP_MEM_PADRAO_GALPAO, DP_MEM_GALPAO, dpCategoriaDoCub, dpMemorialIds };")();

const testes = []; let falhas = 0;
const teste = (n, fn) => testes.push([n, fn]);
const v = (valor) => ({ valor, fonte: "lido" });
// a Cristiane depois da leitura: 2 casas, sem as decisões do escritório
const cristiane = (extra) => {
  const conj = { area_terreno: v(250), area_comum_real: v(52.79), area_coberta_terreo: v(137.23), numero_pavimentos: v(1), destinacao_empreendimento: v("residencial"),
    cidade_uf: v("Ourinhos/SP"), pessoa_tipo: v("pessoa_fisica"), pessoa_nome: v("TITULAR EXEMPLO"), tem_forro: v("sim"), tem_escada: v("nao"), ...(extra || {}) };
  const unidades = [["Casa 01", 68.4], ["Casa 02", 68.83]].map(([n, a]) => ({ chave: n.toLowerCase().replace("01", "1").replace("02", "2"),
    campos: { unidade_designacao: v(n), unidade_area_coberta_padrao: v(a), unidade_area_descoberta: v(29.99) } }));
  return F.fcMontar({ ficha: {}, sugestoes: { conj, unidades }, modeloId: "incorporacao" });
};

teste("pergunta só as decisões, o que falta dos documentos e o memorial; conta o que já está pronto", () => {
  const m = cristiane();
  const P = F.dpPerguntas({ montado: m, conf: F.fcConferir(m, "incorporacao"), modeloId: "incorporacao", leitura: null });
  assert.deepStrictEqual(P.decisoes.map((d) => d.id), ["nome_empreendimento", "tipo_edificacao", "destinacao_usos", "regime_construcao", "tem_patrimonio_afetacao", "tem_permuta", "prazo_carencia", "padrao_acabamento",
    "projeto_padrao_nbr", "cub_valor", "custo_projeto_arquitetonico", "custo_projeto_estrutural", "emolumentos_cartoriais", "cidade_assinatura", "data_assinatura", "ata_hora"]);
  // sem resposta: nome, regime, afetação, permuta, padrão, projeto-padrão, CUB, projetos e impostos (sem CUB não dá para calcular), cidade
  assert.deepStrictEqual(P.decisoes.filter((d) => !d.ok).map((d) => d.id), ["nome_empreendimento", "regime_construcao", "tem_patrimonio_afetacao", "tem_permuta", "padrao_acabamento",
    "projeto_padrao_nbr", "cub_valor", "custo_projeto_arquitetonico", "custo_projeto_estrutural", "emolumentos_cartoriais", "cidade_assinatura"]);   // a data vem sugerida (hoje); projetos e impostos esperam o CUB
  // o que falta dos documentos não repete decisão nem memorial
  assert.ok(!P.faltam.some((f) => /^(cub_|md_|regime|padrao_acabamento|projeto_padrao)/.test(f.id)), P.faltam.map((f) => f.id).join(","));
  // a qualificação do titular tem a sua lista (não aparece em "não encontrei")
  assert.ok(P.qualificacao.some((q) => q.id === "pessoa_estado_civil" && !q.ok), P.qualificacao.map((q) => q.id).join(","));
  assert.ok(!P.faltam.some((f) => /^pessoa_(?!papel)|^conjuge_/.test(f.id)), P.faltam.map((f) => f.id).join(","));
  // térrea sem escada: o memorial não pergunta escada nem laje entre pavimentos
  assert.ok(!P.memorial.some((x) => x.id === "md_escada" || x.id === "md_laje_piso") && P.memorial.some((x) => x.id === "md_forro"));
  assert.strictEqual(P.completo, false);
});

teste("o que foi lido com dúvida aparece uma vez, na lista de dúvidas", () => {
  const m = cristiane();
  const leitura = { campos: { pessoa_estado_civil: { valor: "solteiro", confianca: "baixa", observacao: "RG" } }, unidades: [{ designacao: "CASA 01", campos: { unidade_composicao: { valor: "sala", confianca: "baixa" } } }] };
  const P = F.dpPerguntas({ montado: m, conf: F.fcConferir(m, "incorporacao"), modeloId: "incorporacao", leitura });
  // a dúvida do titular fica na qualificação (marcada), a da unidade na lista de dúvidas
  assert.deepStrictEqual(P.duvidas.map((x) => `${x.unidade || ""}|${x.id}`), ["CASA 01|unidade_composicao"]);
  assert.strictEqual(P.qualificacao.find((q) => q.id === "pessoa_estado_civil").duvida, true);
  assert.ok(!P.faltam.some((f) => f.id === "pessoa_estado_civil"));
  assert.ok(!P.faltam.some((f) => f.id === "unidade_composicao" && /01/.test(f.unidade)));
});

teste("o digitado vai para a ficha no tipo do campo, as unidades pela chave da ficha", () => {
  const m = cristiane();
  const g = F.dpParaGravar({ cub_valor: "2.123,23", regime_construcao: "administracao", __carencia: "nao", prazo_carencia: "", "Casa 01::unidade_composicao": "sala e cozinha", "CASA 02::unidade_sub_rogada": "nao" }, m);
  assert.deepStrictEqual(g.campos, { cub_valor: 2123.23, regime_construcao: "administracao", prazo_carencia: "" });
  assert.deepStrictEqual(Object.keys(g.unidades), ["casa 1", "casa 2"]);
  assert.strictEqual(g.unidades["casa 1"].unidade_composicao, "sala e cozinha");
});

teste("projeto-padrão sugerido, CUB pela categoria do coletor, mês e UF", () => {
  const m = cristiane();
  assert.strictEqual(F.dpSugerirProjetoPadrao(m.conj, m.unidades, "Baixo"), "R1-B");
  assert.strictEqual(F.dpSugerirProjetoPadrao(m.conj, m.unidades, "Alto"), "R1-A");
  const predio = cristiane({ numero_pavimentos: v(4) });
  assert.strictEqual(F.dpSugerirProjetoPadrao(predio.conj, [{ chave: "apto 11", campos: {} }], "Normal"), "PP-4-N");
  assert.deepStrictEqual(F.dpCategoriaDoCub("R1-B"), ["R-1", "Baixo"]);
  assert.deepStrictEqual(F.dpCategoriaDoCub("PP-4-N"), ["PP-4", "Normal"]);
  assert.deepStrictEqual(F.dpCategoriaDoCub("R16-A"), ["R-16", "Alto"]);
  assert.strictEqual(F.dpCategoriaDoCub("xx"), null);
  // trocar o padrão mantém a tipologia escolhida
  assert.strictEqual(F.dpProjetoPadraoComPadrao("R8-N", "Baixo", "R1-B"), "R8-B");
  assert.strictEqual(F.dpProjetoPadraoComPadrao("R16-N", "Baixo", "R1-B"), "R1-B");   // não há R16-B
  assert.strictEqual(F.dpProjetoPadraoComPadrao("", "Alto", "R1-A"), "R1-A");
  assert.strictEqual(F.dpMesParaData("2026-08-01"), "01/08/2026"); assert.strictEqual(F.dpMesParaData("8/2026"), "01/08/2026");
  assert.strictEqual(F.dpUf("Ourinhos/SP"), "SP"); assert.strictEqual(F.dpUf("Ourinhos SP"), "SP");
});

teste("memorial padrão para cada padrão de acabamento cobre os itens do memorial", () => {
  for (const p of ["Baixo", "Normal", "Alto"]) {
    const M = F.DP_MEMORIAL_PADRAO[p];
    for (const id of ["md_fundacoes", "md_impermeabilizacao", "md_estrutura", "md_acabamentos_internos", "md_piso", "md_forro", "md_cobertura", "md_eletrica", "md_hidraulica", "md_esquadrias", "md_pintura", "md_areas_externas"])
      assert.ok(M[id] && !/[;.]$/.test(M[id]), `${p} ${id}`);
  }
});

teste("com tudo respondido o bloco fica completo", () => {
  const extra = { nome_empreendimento: { valor: "Cristiane", fonte: "voce" }, regime_construcao: v("administracao"), tem_patrimonio_afetacao: v("sim"), tem_permuta: v("nao"), padrao_acabamento: v("Baixo"),
    projeto_padrao_nbr: v("R1-B"), cub_valor: v(2123.23), cub_sindicato: v("Sinduscon-SP"), cub_mes: v("01/08/2026"), cidade_assinatura: v("Ourinhos/SP"), data_assinatura: v("17/09/2026"),
    pessoa_estado_civil: v("solteiro"), pessoa_endereco: v("Rua Exemplo, 1"), pessoa_nacionalidade: v("brasileira"), pessoa_profissao: v("comerciante"), pessoa_rg: v("1"), pessoa_cpf_cnpj: v("000.000.000-00"), pessoa_feminino: v("sim") };
  Object.entries(F.DP_MEMORIAL_PADRAO.Baixo).forEach(([k, t]) => { extra[k] = v(t); });
  const m = cristiane(extra);
  const P = F.dpPerguntas({ montado: m, conf: F.fcConferir(m, "incorporacao"), modeloId: "incorporacao", leitura: null });
  assert.strictEqual(P.prontos, P.decisoes.length + 1);
  assert.ok(P.memorial.every((x) => x.ok));
});

teste("o nome lido dos documentos ainda precisa ser confirmado (pode ser o loteamento)", () => {
  const m = cristiane({ nome_empreendimento: v("Residencial Exemplo II") });
  const P = F.dpPerguntas({ montado: m, conf: F.fcConferir(m, "incorporacao"), modeloId: "incorporacao", leitura: null });
  assert.strictEqual(P.decisoes.find((d) => d.id === "nome_empreendimento").ok, false);
  const m2 = cristiane({ nome_empreendimento: { valor: "Condomínio Exemplo", fonte: "voce" } });
  assert.strictEqual(F.dpPerguntas({ montado: m2, conf: F.fcConferir(m2, "incorporacao"), modeloId: "incorporacao", leitura: null }).decisoes.find((d) => d.id === "nome_empreendimento").ok, true);
});

teste("memorial por escolhas: o texto sai das opções, genérico e sem ponto final", () => {
  const t = F.dpMontarMemorial(F.DP_MEM_PADRAO.Baixo, { pav: 1 });
  for (const id of ["md_fundacoes", "md_impermeabilizacao", "md_estrutura", "md_acabamentos_internos", "md_piso", "md_forro", "md_cobertura", "md_eletrica", "md_hidraulica", "md_esquadrias", "md_pintura", "md_areas_externas"])
    assert.ok(t[id] && !/[;.,]$/.test(t[id]) && /^[A-ZÁÉ]/.test(t[id]), id);
  assert.ok(!("md_laje_piso" in t) && !("md_escada" in t));                       // térrea: sem laje de piso nem escada
  assert.strictEqual(t.md_fundacoes, "Fundação em brocas de concreto armado, com dimensões e profundidade conforme o projeto estrutural, interligadas por vigas baldrame");
  // radier é outro sistema: sem baldrame, e a impermeabilização fala do radier
  const r = F.dpMontarMemorial({ fundacoes: { sistema: "radier", elementos: ["brocas"] }, impermeabilizacao: { baldrame: "argamassa" } }, { pav: 1 });
  assert.ok(/^Fundação em radier/.test(r.md_fundacoes) && !/baldrame|brocas/.test(r.md_fundacoes) && /^Radier e primeiras fiadas/.test(r.md_impermeabilizacao));
  assert.ok(/brocas e sapatas de concreto armado/.test(F.dpMontarMemorial({ fundacoes: { sistema: "baldrame", elementos: ["brocas", "sapatas"] } }, { pav: 1 }).md_fundacoes));
  assert.ok(/^Fundação em radier/.test(F.dpMontarMemorial({ fundacoes: { tipo: ["brocas", "radier"] } }, { pav: 1 }).md_fundacoes));   // escolha antiga
  assert.ok(/Vedação em alvenaria de blocos cerâmicos/.test(t.md_fechamento));
  assert.ok(/capacidade conforme o projeto/.test(t.md_hidraulica) && /ligado à rede pública/.test(t.md_hidraulica));
  assert.ok(/esmalte nas esquadrias metálicas/.test(t.md_pintura) && /verniz no madeiramento/.test(t.md_pintura));
  // sobrado: laje de piso e escada; alvenaria estrutural não tem vedação; fossa no lugar da rede
  const s = F.dpMontarMemorial({ ...F.DP_MEM_PADRAO.Baixo, estrutura: { sistema: "bloco_ceramico" }, hidraulica: { esgoto: "fossa" } }, { pav: 2 });
  assert.ok(/treliçada/.test(s.md_laje_piso) && /Escada em concreto armado/.test(s.md_escada));
  assert.strictEqual(s.md_fechamento, "");
  assert.ok(/tanque séptico \(fossa\) e sumidouro conforme a NBR 17076/.test(s.md_hidraulica) && !/rede pública/.test(s.md_hidraulica));
  // infra de ar-condicionado (NBR 16655-1, 4.2.3 e 4.5.4): circuito próprio e dreno de 20 mm com sifão e caimento de 1%
  const ar = F.dpMontarMemorial({ eletrica: { extras: ["ar"] } }, { pav: 1 }).md_eletrica;
  assert.ok(/NBR 16655-1 \(circuito exclusivo com disjuntor próprio e dreno de 20 mm com sifão e caimento mínimo de 1%\)/.test(ar), ar);
  // forro: laje e acabamento juntos (laje + gesso), ou só um deles
  const fr = (o) => F.dpMontarMemorial({ forro: o }, { pav: 1 }).md_forro;
  assert.strictEqual(fr({ laje: "sim", tipoLaje: "trelicada", acabamento: "gesso" }), "Laje de forro treliçada pré-moldada conforme o projeto estrutural, com forro de gesso nos ambientes internos, conforme o projeto arquitetônico");
  assert.strictEqual(fr({ laje: "sim", tipoLaje: "trelicada" }), "Laje de forro treliçada pré-moldada nos ambientes internos, conforme o projeto estrutural");
  assert.ok(/^Forro de PVC .* estrutura da cobertura/.test(fr({ laje: "nao", acabamento: "pvc" })));
  assert.ok(/aparente, com acabamento em pintura/.test(fr({ laje: "sim", tipoLaje: "macica", acabamento: "nenhum" })));
  assert.strictEqual(fr({ tipo: "laje", laje: "trelicada" }), fr({ laje: "sim", tipoLaje: "trelicada" }));   // escolha antiga
  // cobertura com mais de uma estrutura e telha: "parte em … e parte em …", na ordem das opções
  const cb = F.dpMontarMemorial({ cobertura: { estrutura: ["metalica", "madeira"], telha: ["metalica", "fibrocimento"], extras: ["calhas"] } }, { pav: 1 }).md_cobertura;
  assert.strictEqual(cb, "Cobertura parte em telhas de fibrocimento e parte em telhas metálicas termoacústicas sobre estrutura parte de madeira e parte metálica, nas áreas e com a inclinação indicadas no projeto arquitetônico, com calhas, rufos e condutores");
  assert.strictEqual(F.dpMontarMemorial({ cobertura: { estrutura: "madeira", telha: ["fibrocimento"] } }, { pav: 1 }).md_cobertura,
    "Cobertura em telhas de fibrocimento sobre estrutura de madeira, com inclinação conforme o projeto arquitetônico");   // escolha antiga (texto)
  // esquadrias: o texto lido (com medidas) fica; troca só o material e o vidro
  const lido = "Esquadrias conforme Tabela: janelas de correr em vidro temperado (1,50 × 1,00 m) e em ferro e vidro (1,20 × 1,00 m); portas em madeira (0,80 × 2,10 m).";
  const al = F.dpTrocarMaterialEsquadria(lido, { material: "aluminio" });
  assert.strictEqual(al, "Esquadrias conforme Tabela: janelas de correr em vidro temperado (1,50 × 1,00 m) e em alumínio e vidro (1,20 × 1,00 m); portas em madeira (0,80 × 2,10 m)");
  assert.ok(/em PVC e vidro/.test(F.dpTrocarMaterialEsquadria(lido, { material: "pvc" })) && /vidro comum \(1,50/.test(F.dpTrocarMaterialEsquadria(lido, { vidro: "comum" })));
  assert.ok(/; caixilhos em alumínio$/.test(F.dpTrocarMaterialEsquadria("Conforme a tabela do projeto", { material: "aluminio" })));
  // piso com exceção por ambiente
  const p = F.dpMontarMemorial({ pisos: { interno: "ceramico", excecao: { ambientes: "dormitórios", material: "laminado" } } }, { pav: 1 });
  assert.strictEqual(p.md_piso, "Piso cerâmico em todos os ambientes internos, exceto dormitórios, em piso laminado");
  // cada padrão cobre todos os itens e as escolhas guardadas voltam
  for (const k of ["Baixo", "Normal", "Alto"]) assert.deepStrictEqual(F.DP_MEM.map((i) => i.k).filter((i) => !F.DP_MEM_PADRAO[k][i]), []);
  assert.deepStrictEqual(F.dpLerEscolhas(JSON.stringify({ a: { b: 1 } })), { a: { b: 1 } }); assert.deepStrictEqual(F.dpLerEscolhas("lixo"), {});
});

teste("permuta com Sim só fica respondida com ao menos uma unidade escolhida", () => {
  const ok = (m) => F.dpPerguntas({ montado: m, conf: F.fcConferir(m, "incorporacao"), modeloId: "incorporacao", leitura: null }).decisoes.find((d) => d.id === "tem_permuta").ok;
  assert.strictEqual(ok(cristiane({ tem_permuta: v("nao") })), true);
  const m = cristiane({ tem_permuta: v("sim") });
  assert.strictEqual(ok(m), false);
  m.unidades[1].campos.unidade_sub_rogada = v("sim");
  assert.strictEqual(ok(m), true);
});

teste("a qualificação do titular é pedida pelo tipo de pessoa", () => {
  const ids = (extra) => { const m = cristiane(extra); return F.dpPerguntas({ montado: m, conf: F.fcConferir(m, "incorporacao"), modeloId: "incorporacao", leitura: null }).qualificacao.map((f) => f.id); };
  const pf = ids({ pessoa_estado_civil: v("casado") });
  assert.ok(pf.includes("pessoa_feminino") && pf.includes("pessoa_estado_civil"));
  for (const id of ["pessoa_nacionalidade", "pessoa_profissao", "pessoa_rg", "pessoa_regime_bens", "conjuge_nome", "conjuge_cpf"]) assert.ok(pf.includes(id), id);
  assert.ok(!ids({ pessoa_estado_civil: v("solteiro") }).includes("conjuge_nome"));
  const pj = ids({ pessoa_tipo: v("pessoa_juridica") });
  for (const id of ["pessoa_natureza_juridica", "representante_nome", "representante_cpf", "representante_cargo", "representante_residencia"]) assert.ok(pj.includes(id), id);
  assert.ok(!pj.includes("pessoa_rg"));
  assert.strictEqual(pf.filter((id) => id === "pessoa_endereco").length, 1);
});

teste("qualificação: o que veio da matrícula espera confirmação; o gravado e o documento atual valem", () => {
  const lido = (valor, fonte) => ({ valor, confianca: "alta", fonte });
  const leitura = { campos: { pessoa_endereco: lido("Rua A, 1", "matricula"), pessoa_profissao: lido("empresária", "matricula"), pessoa_rg: lido("1", "matricula"), pessoa_nacionalidade: lido("brasileira", "titular") } };
  const m = cristiane({ pessoa_endereco: { valor: "Rua A, 1", fonte: "lido" }, pessoa_profissao: { valor: "empresária", fonte: "lido" }, pessoa_rg: { valor: "1", fonte: "lido" },
    pessoa_nacionalidade: { valor: "brasileira", fonte: "lido" }, pessoa_estado_civil: { valor: "solteiro", fonte: "voce" } });
  const P = F.dpPerguntas({ montado: m, conf: F.fcConferir(m, "incorporacao"), modeloId: "incorporacao", leitura });
  const q = Object.fromEntries(P.qualificacao.map((x) => [x.id, x]));
  assert.deepStrictEqual([q.pessoa_endereco.ok, q.pessoa_endereco.confirmar, q.pessoa_endereco.origem], [false, true, "da matrícula"]);
  assert.strictEqual(q.pessoa_profissao.ok, false);                                   // profissão sempre confirma
  assert.deepStrictEqual([q.pessoa_rg.ok, q.pessoa_nacionalidade.ok, q.pessoa_estado_civil.ok], [true, true, true]);   // RG não muda; o gravado vale
  // endereço de documento atual (comprovante, nos documentos do titular) não precisa confirmar
  assert.strictEqual(F.dpOrigemQual({ pessoa_endereco: { valor: "Rua B", fonte: "lido" } }, { campos: { pessoa_endereco: lido("Rua B", "titular") } }, "pessoa_endereco").confirmar, false);
});

teste("textos lidos do projeto: aparecem para conferir; o gravado conta como conferido", () => {
  const m = cristiane({ partes_comuns: v("o acesso de pedestres e veículos"), descricao_condominio: { valor: "Condomínio de 2 casas", fonte: "voce" } });
  m.unidades[0].campos.unidade_composicao = v("sala, cozinha");
  const P = F.dpPerguntas({ montado: m, conf: F.fcConferir(m, "incorporacao"), modeloId: "incorporacao", leitura: null });
  const t = Object.fromEntries(P.textos.map((x) => [`${x.unidade || ""}|${x.id}`, x.ok]));
  assert.deepStrictEqual(t, { "|descricao_condominio": true, "|partes_comuns": false, "Casa 01|unidade_composicao": false });
  assert.strictEqual(P.textosFaltam, 2);
  assert.ok(!P.faltam.some((f) => f.id === "partes_comuns"));
});

teste("tipo de edificação e usos: galpões sugerem comércio e armazenagem, projeto-padrão GI e os filtros da convenção", () => {
  const galp = F.fcMontar({ ficha: {}, sugestoes: { conj: { destinacao_empreendimento: v("comercial"), numero_pavimentos: v(1) }, unidades: [1, 2].map((i) => ({ chave: `galpao ${i}`, campos: { unidade_designacao: v(`Galpão 0${i}`) } })) }, modeloId: "incorporacao" });
  assert.strictEqual(F.dpSugerirTipo(galp.conj, galp.unidades), "galpoes");
  assert.strictEqual(F.dpSugerirTipo(cristiane().conj, cristiane().unidades), "casas");
  assert.deepStrictEqual(F.dpUsos((id) => (galp.conj[id] || {}).valor, galp.conj, galp.unidades), ["comercial", "armazenagem"]);
  assert.strictEqual(F.dpSugerirProjetoPadrao(galp.conj, galp.unidades, "Normal", "galpoes"), "GI");
  const P = F.dpPerguntas({ montado: galp, conf: F.fcConferir(galp, "incorporacao"), modeloId: "incorporacao", leitura: null });
  assert.ok(["conv_publico", "conv_carga", "conv_perigosos", "conv_comunicacao"].every((id) => P.decisoes.some((d) => d.id === id && d.ok)));
  assert.ok(!P.decisoes.some((d) => d.id === "padrao_acabamento"));               // galpão: padrão único (sai Normal no quadro)
  const Pc = F.dpPerguntas({ montado: cristiane(), conf: F.fcConferir(cristiane(), "incorporacao"), modeloId: "incorporacao", leitura: null });
  assert.ok(!Pc.decisoes.some((d) => /^conv_/.test(d.id)));                       // casas: sem os filtros da convenção
  assert.deepStrictEqual([["residencial"], ["comercial", "armazenagem"], ["residencial", "comercial"], ["industrial"]].map(F.dpDestinacaoDosUsos), ["residencial", "comercial", "misto", "industrial"]);
});

teste("galpões: memorial próprio, CUB GI de padrão único, aviso quando o uso não bate com o alvará", () => {
  const t = F.dpMontarMemorial(F.DP_MEM_PADRAO_GALPAO, { pav: 1, tipo: "galpoes" });
  for (const id of ["md_fundacoes", "md_impermeabilizacao", "md_estrutura", "md_fechamento", "md_acabamentos_internos", "md_piso", "md_forro", "md_cobertura", "md_eletrica", "md_hidraulica", "md_incendio", "md_esquadrias", "md_pintura", "md_areas_externas"])
    assert.ok(t[id] && !/[;.,]$/.test(t[id]) && /^[A-ZÁÉ]/.test(t[id]), id);
  assert.strictEqual(t.md_laje_piso, "");                                          // sem mezanino
  assert.ok(/pilares e vigas pré-moldados/.test(t.md_estrutura) && /blocos de concreto até a altura indicada no projeto, complementado com telhas metálicas/.test(t.md_fechamento));
  assert.ok(/piso do galpão industrial de concreto/i.test(t.md_piso) && /portões de enrolar/.test(t.md_esquadrias) && /normas técnicas/.test(t.md_incendio) && !/Bombeiros/.test(t.md_incendio) && /trifásica/.test(t.md_eletrica));
  const m = F.dpMontarMemorial({ g_estrutura: { sistema: "metalica" }, g_mezanino: { tipo: "metalico" } }, { tipo: "galpoes" });
  assert.ok(/anticorrosiva/.test(m.md_pintura) && /Mezanino em estrutura metálica/.test(m.md_laje_piso));
  // as casas continuam com o memorial delas
  assert.ok(/brocas/.test(F.dpMontarMemorial(F.DP_MEM_PADRAO.Baixo, { pav: 1, tipo: "casas" }).md_fundacoes));
  assert.deepStrictEqual(F.dpCategoriaDoCub("GI"), ["GI", "Único"]); assert.deepStrictEqual(F.dpCategoriaDoCub("CSL-8"), ["CSL-8", "Normal"]);
  assert.ok(F.dpMemorialIds({}, "galpoes").some(([id]) => id === "md_incendio"));
  assert.strictEqual(F.dpConflitoUso("residencial", ["comercial", "armazenagem"]), true);
  assert.strictEqual(F.dpConflitoUso("comercial", ["comercial", "armazenagem"]), false);
  assert.strictEqual(F.dpConflitoUso("comercial", ["comercial", "industrial"]), true);
  assert.strictEqual(F.dpConflitoUso("Comercial", ["residencial"]), true);
});

teste("endereço em partes: lê da matrícula ou do documento e monta sempre igual", () => {
  const m = F.dpEnderecoPartes("Santo Antonio da Platina/PR, na Rua 1007, nº 101, Aparecidinho 2");
  assert.deepStrictEqual(m, { logradouro: "Rua 1007", numero: "101", bairro: "Aparecidinho 2", cidade: "Santo Antonio da Platina/PR", cep: "" });
  assert.strictEqual(F.dpEnderecoTexto(m), "Rua 1007, nº 101, Aparecidinho 2, Santo Antonio da Platina/PR");
  const o = F.dpEnderecoPartes("Rua Sidney Benedito de Oliveira 149, Jardim Estoril, Ourinhos SP, CEP 19.903-176");
  assert.deepStrictEqual(o, { logradouro: "Rua Sidney Benedito de Oliveira", numero: "149", bairro: "Jardim Estoril", cidade: "Ourinhos/SP", cep: "19.903-176" });
  // ida e volta não muda
  const t = F.dpEnderecoTexto(o); assert.strictEqual(F.dpEnderecoTexto(F.dpEnderecoPartes(t)), t);
  assert.strictEqual(t, "Rua Sidney Benedito de Oliveira, nº 149, Jardim Estoril, Ourinhos/SP, CEP 19.903-176");
  assert.strictEqual(F.dpEnderecoPartes("Avenida Brasil, 500, Centro, Ourinhos/SP").logradouro, "Avenida Brasil");
  assert.deepStrictEqual(["solteira", "Casada", "convivente em união estável", "viúva"].map(F.dpCodigoEstadoCivil), ["solteiro", "casado", "uniao_estavel", "viuvo"]);
});

for (const [n, fn] of testes) { try { await fn(); console.log("  ok   " + n); } catch (e) { falhas++; console.log("  FALHOU " + n + "\n         " + e.message); } }
console.log(`\n${testes.length - falhas}/${testes.length} passaram`);
process.exit(falhas ? 1 : 0);
