// ═══════════════════════════════════════════════════════════════
// FICHA DO CONDOMÍNIO
// Os dados que as peças da instituição/incorporação usam, num lugar só.
// O VICKE sugere o que já sabe (projeto lido, cadastro do cliente, do
// escritório e as contas da NBR 12721) e o escritório confere, corrige e
// grava. Antes de gerar as peças, a conferência mostra o que falta e as
// regras que não fecham (frações somando 1, áreas batendo com o alvará…).
// Fica em orc.documentacao.fichas[alvo]: alvo é o item que recebeu o
// projeto (um condomínio por item) ou "servico" (o serviço inteiro).
// ═══════════════════════════════════════════════════════════════

// ── Ficha: parte pura ──────────────────────────────────────────
const FC_SIM_NAO = [["sim", "Sim"], ["nao", "Não"]];
const FC_DESTINACAO = [["residencial", "Residencial"], ["comercial", "Comercial"], ["misto", "Misto"], ["industrial", "Industrial"]];
const FC_OPCOES = {
  pessoa_tipo: [["pessoa_juridica", "Pessoa jurídica"], ["pessoa_fisica", "Pessoa física"]],
  pessoa_papel: [["proprietario", "Proprietário"], ["incorporador", "Incorporador"], ["procurador", "Procurador"]],
  construcao_averbada: FC_SIM_NAO, tem_permuta: FC_SIM_NAO, tem_patrimonio_afetacao: FC_SIM_NAO, unidade_sub_rogada: FC_SIM_NAO,
  regime_construcao: [["administracao", "Administração (art. 48)"], ["empreitada", "Empreitada (art. 55)"]],
  destinacao_empreendimento: FC_DESTINACAO, unidade_destinacao: FC_DESTINACAO,
  forma_instrumento: [["escritura_publica", "Escritura pública"], ["instrumento_particular", "Instrumento particular"]],
  padrao_acabamento: [["Baixo", "Baixo"], ["Normal", "Normal"], ["Alto", "Alto"]],
  unidade_tem_vaga: FC_SIM_NAO,
  pessoa_estado_civil: [["solteiro", "Solteiro(a)"], ["casado", "Casado(a)"], ["uniao_estavel", "Em união estável"], ["divorciado", "Divorciado(a)"], ["separado", "Separado(a) judicialmente"], ["viuvo", "Viúvo(a)"]],
  pessoa_regime_bens: [["comunhao_parcial", "Comunhão parcial de bens"], ["comunhao_universal", "Comunhão universal de bens"], ["separacao_convencional", "Separação total de bens (pacto)"],
    ["separacao_obrigatoria", "Separação obrigatória de bens"], ["participacao_aquestos", "Participação final nos aquestos"]],
};
// marcadores das peças, calculados (não aparecem na ficha)
const FC_DERIVADOS = ["eh_incorporacao", "eh_instituicao", "tem_vagas", "pessoa_pj", "pessoa_pf", "prazo_carencia_existe"];
// rótulo de um valor de lista que não tem rótulo próprio em FC_OPCOES
const FC_ROTULOS = { incorporacao: "Incorporação", instituicao: "Instituição", proprietario: "Proprietário", administracao: "Administração", empreitada: "Empreitada" };
function fcOpcoesDoCampo(c) {
  if (FC_OPCOES[c.id]) return FC_OPCOES[c.id];
  if (c.formato === "sim_nao") return FC_SIM_NAO;
  if (Array.isArray(c.valores) && c.valores.length) return c.valores.map((v) => [v, FC_ROTULOS[v] || String(v).charAt(0).toUpperCase() + String(v).slice(1).replace(/_/g, " ")]);
  return null;
}
// campos que só valem em certos casos
function fcCampoAparece(id, valor) {
  const pj = valor("pessoa_tipo") === "pessoa_juridica", pf = valor("pessoa_tipo") === "pessoa_fisica";
  if (id === "pessoa_natureza_juridica") return !pf;
  if (["pessoa_nacionalidade", "pessoa_estado_civil", "pessoa_profissao", "pessoa_rg", "pessoa_feminino"].includes(id)) return !pj;
  if (id === "pessoa_regime_bens") return !pj && ["casado", "uniao_estavel"].includes(valor("pessoa_estado_civil"));
  if (/^conjuge_/.test(id)) return !pj && ["casado", "uniao_estavel"].includes(valor("pessoa_estado_civil"));
  if (/^representante_/.test(id)) return !pf;
  if (id === "pessoa_fracao_titularidade") return Number(valor("proprietarios_quantidade")) > 1;
  if (id === "md_forro") return valor("tem_forro") === "sim";
  return true;
}
function fcCampoDaUnidadeAparece(id, valor) {
  if (/^unidade_vaga_/.test(id)) return valor("unidade_tem_vaga") !== "nao";
  return true;
}
const FC_SECOES = [
  { k: "imovel", titulo: "Imóvel e registro", ids: ["nome_empreendimento", "cartorio_ri", "matricula_numero", "matricula_livro", "registro_aquisicao", "construcao_averbada", "endereco_imovel", "cep_imovel", "cidade_uf",
    "cadastro_municipal", "area_terreno", "descricao_terreno", "confrontacoes_terreno", "historico_vintenario_atos", "certidao_vintenaria_ref"] },
  { k: "obra", titulo: "Aprovação e edificação", ids: ["alvara_numero", "alvara_data", "orgao_aprovador", "area_aprovada", "habite_se_numero", "cno_numero", "numero_pavimentos", "numero_unidades",
    "destinacao_empreendimento", "area_coberta_padrao", "area_coberta_terreo", "area_coberta_superior", "area_descoberta_privativa", "area_comum_real", "area_comum_coberta", "area_real_global", "vagas_total", "confrontacoes_area_comum", "descricao_condominio", "partes_comuns"] },
  { k: "incorporacao", titulo: "Incorporação e custos", ids: ["regime_construcao", "prazo_carencia", "tem_permuta", "tem_patrimonio_afetacao", "padrao_acabamento", "projeto_padrao_nbr",
    "cub_sindicato", "cub_mes", "cub_valor", "cub_pct_materiais", "area_equivalente_global", "custo_basico_global", "custo_fundacoes", "custo_elevadores", "custo_outros_servicos",
    "emolumentos_cartoriais", "custo_projeto_arquitetonico", "custo_projeto_estrutural", "custo_projeto_instalacoes", "custo_projetos_especiais", "remuneracao_construtor", "remuneracao_incorporador",
    "custo_global", "custo_unitario", "vagas_area_comum", "vagas_acessorias_unidade"] },
  { k: "memorial", titulo: "Memorial descritivo da obra", ids: ["tem_escada", "tem_forro", "pe_direito_livre", "vao_livre_estrutura", "piso_capacidade_carga", "md_fundacoes",
    "md_impermeabilizacao", "md_estrutura", "md_laje_piso", "md_escada", "md_fechamento", "md_piso", "md_cobertura", "md_esquadrias", "md_acabamentos_internos", "md_forro", "md_eletrica",
    "md_hidraulica", "md_incendio", "md_pintura", "md_areas_externas", "equipamentos_descricao"] },
  { k: "titular", titulo: "Titular do imóvel", ids: ["proprietarios_quantidade", "pessoa_tipo", "pessoa_papel", "pessoa_nome", "pessoa_cpf_cnpj", "pessoa_natureza_juridica", "pessoa_registro_junta", "pessoa_feminino",
    "pessoa_nacionalidade", "pessoa_estado_civil", "pessoa_regime_bens", "pessoa_profissao", "pessoa_rg", "pessoa_fracao_titularidade", "pessoa_qualificacao", "pessoa_endereco",
    "representante_nome", "representante_cpf", "representante_residencia", "representante_nacionalidade", "representante_cargo", "representante_feminino", "conjuge_nome", "conjuge_feminino", "conjuge_cpf", "conjuge_rg"] },
  { k: "rt", titulo: "Responsável técnico", ids: ["rt_nome", "rt_registro", "rt_rrt_art", "rt_endereco"] },
  { k: "pecas", titulo: "Peças e protocolo", ids: ["forma_instrumento", "cidade_assinatura", "data_assinatura", "ata_hora", "total_folhas_nbr", "prenotacao_data", "prenotacao_prazo"] },
];
const FC_TEXTO_LONGO = ["md_fundacoes", "md_impermeabilizacao", "md_estrutura", "md_laje_piso", "md_escada", "md_fechamento", "md_piso", "md_cobertura", "md_esquadrias", "md_acabamentos_internos",
  "md_forro", "md_eletrica", "md_hidraulica", "md_incendio", "md_pintura", "md_areas_externas", "descricao_terreno", "confrontacoes_terreno", "confrontacoes_area_comum", "pessoa_qualificacao", "unidade_composicao", "unidade_confrontacoes",
  "descricao_condominio", "partes_comuns", "historico_vintenario_atos"];
const FC_NUMERICOS = ["area_m2", "numero_br", "fracao", "fracao_m2", "percentual", "moeda"];
const FC_FONTES = { voce: "", lido: "lido · confiança alta", lido_media: "lido · confiança média", projeto: "do projeto", cadastro: "do cadastro", escritorio: "do escritório", calculado: "calculado", modelo: "do serviço" };

// "Digite o nome…": mantém siglas (CEP, RRT) como estão
const fcDica = (rotulo) => /^Memorial — /.test(rotulo) ? "Descreva " + rotulo.replace(/^Memorial — /, "") : "Digite " + (/^[A-ZÀ-Ý]{2}/.test(rotulo) ? rotulo : rotulo.charAt(0).toLowerCase() + rotulo.slice(1));
const fcSemAcento = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const fcChave = (n) => fcSemAcento(n).replace(/\d+/g, (d) => String(parseInt(d, 10))).replace(/\s+/g, " ").trim();
const fcDigitos = (s) => String(s || "").replace(/\D/g, "");
const fcR = (x, casas) => { const f = Math.pow(10, casas); return Math.round(x * f) / f; };
const fcTem = (v) => v !== undefined && v !== null && v !== "" && !(typeof v === "number" && !Number.isFinite(v));
// "61,374" · "1.234,56" · "28,88%" · "R$ 2.123,23" → número
function fcLer(txt) {
  let t = String(txt == null ? "" : txt).replace(/R\$|%|m²|m2|\s/gi, "");
  if (!t) return null;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}
function fcFormatar(v, formato) {
  if (!fcTem(v)) return "";
  if (!FC_NUMERICOS.includes(formato)) return String(v);
  const n = Number(v);
  if (!Number.isFinite(n)) return String(v);
  const casas = { area_m2: [2, 4], numero_br: [0, 2], fracao: [5, 5], fracao_m2: [2, 5], percentual: [2, 5], moeda: [2, 2] }[formato] || [0, 4];
  return n.toLocaleString("pt-BR", { minimumFractionDigits: casas[0], maximumFractionDigits: casas[1] });
}
// o que o usuário digitou, no tipo do campo (número, texto); "" apaga
function fcValorDigitado(txt, formato) {
  const s = String(txt == null ? "" : txt).trim();
  if (!s) return "";
  if (FC_NUMERICOS.includes(formato)) { const n = fcLer(s); return n == null ? s : n; }
  return s;
}
function fcCamposDoModelo(modeloId) {
  const lista = typeof DC_CAMPOS !== "undefined" ? DC_CAMPOS : [];
  return lista.filter((c) => c.tipos.includes(modeloId) && c.id !== "tipo_servico" && !FC_DERIVADOS.includes(c.id));
}
// Os condomínios do serviço: cada item que recebeu um projeto (com as suas
// unidades) ou, sem isso, o serviço inteiro
function fcAlvos(doc) {
  const itens = ((doc && doc.itens) || []).filter((i) => i && i.id !== "geral");
  // imóvel com projeto lido, com leitura dos documentos ou com serviço que tem ficha
  const temModelo = (i) => typeof dcModeloDoItem === "function" && !!dcModeloDoItem(i);
  const leituras = (doc && doc.leituras) || {};
  const comProjeto = itens.filter((i) => i.projeto || leituras[i.id] || temModelo(i)).map((i) => ({ id: i.id, nome: i.nome }));
  return comProjeto.length && !(doc && doc.dados) ? comProjeto : [{ id: "servico", nome: "Serviço inteiro" }, ...comProjeto];
}
function fcOrigemDoAlvo(doc, alvo) {
  const d = doc || {};
  const itens = (d.itens || []).filter((i) => i && i.id !== "geral");
  const it = alvo !== "servico" ? itens.find((i) => i.id === alvo) : null;
  if (it && it.projeto) return { conj: it.projeto.conjunto || {}, unidades: (it.projeto.unidades || []).filter((u) => u && u.nome) };
  // a pasta de um imóvel não é ela mesma uma unidade: sem projeto lido, as unidades vêm da leitura
  if (it) return { conj: it.dados || {}, unidades: [] };
  const comDados = itens.filter((i) => i.dados);
  const us = (comDados.length ? comDados : itens).map((i) => ({ ...(i.dados || {}), nome: (i.dados && i.dados.nome) || i.nome }));
  return { conj: d.dados || {}, unidades: us };
}
// O que o VICKE já sabe: { conj: { id: { valor, fonte } }, unidades: [{ chave, campos }] }
function fcSugestoes({ doc, alvo, modeloId, cliente, escritorio }) {
  const { conj: c, unidades } = fcOrigemDoAlvo(doc, alvo);
  const S = {};
  const poe = (id, valor, fonte, zeroVale) => { if (fcTem(valor) && (zeroVale || !(typeof valor === "number" && !(valor > 0))) && !S[id]) S[id] = { valor, fonte }; };
  // a leitura dos documentos (projeto, alvará, matrícula) vem primeiro; a de
  // confiança baixa não vira sugestão: fica em "duvidas" até alguém conferir
  const L = ((doc && doc.leituras) || {})[alvo] || null;
  const fmtDe = (id) => { const x = (typeof DC_CAMPOS !== "undefined" ? DC_CAMPOS : []).find((k) => k.id === id); return x ? x.formato : "texto"; };
  const fonteLida = (x) => (x.confianca === "alta" ? "lido" : "lido_media");
  const duvidas = { conj: {}, unidades: {} };
  if (L) Object.entries(L.campos || {}).forEach(([id, x]) => {
    if (!x || !fcTem(x.valor)) return;
    if (x.confianca === "baixa") { duvidas.conj[id] = x; return; }
    poe(id, fcValorDigitado(x.valor, fmtDe(id)), fonteLida(x), true);
  });
  const lq = [c.lote && `Lote ${c.lote}`, c.quadra && `Quadra ${c.quadra}`].filter(Boolean).join(", ");
  poe("endereco_imovel", [c.endereco, lq, c.loteamento].filter(Boolean).join(", "), "projeto");
  poe("cidade_uf", [c.cidade, c.uf].filter(Boolean).join("/"), "projeto");
  poe("matricula_numero", c.matricula, "projeto");
  poe("area_terreno", Number(c.areaTerreno) || 0, "projeto");
  poe("area_coberta_padrao", Number(c.areaConstruidaTotal) || 0, "projeto");
  poe("area_aprovada", Number(c.areaConstruidaTotal) || 0, "projeto");
  const tit = fcSemAcento(c.titulo);
  poe("destinacao_empreendimento", /comerc|galp/.test(tit) ? "comercial" : /residenc|casa/.test(tit) ? "residencial" : "", "projeto");
  poe("rt_nome", c.autor, "projeto"); poe("rt_registro", c.registroAutor, "projeto"); poe("rt_rrt_art", c.rrt, "projeto");
  // titular: o proprietário do projeto; o cadastro do cliente completa
  // quando é a mesma pessoa (ou quando o projeto não trouxe o dono)
  const cl = cliente || {};
  const docTitular = fcDigitos((S.pessoa_cpf_cnpj && S.pessoa_cpf_cnpj.valor) || c.documentoProprietario);
  const nomeTitular = (S.pessoa_nome && S.pessoa_nome.valor) || c.proprietario;
  const mesmo = docTitular ? docTitular === fcDigitos(cl.cpfCnpj) : (!nomeTitular || fcChave(nomeTitular) === fcChave(cl.nome));
  poe("pessoa_nome", c.proprietario, "projeto"); poe("pessoa_cpf_cnpj", c.documentoProprietario, "projeto");
  if (mesmo) {
    poe("pessoa_nome", cl.nome, "cadastro"); poe("pessoa_cpf_cnpj", cl.cpfCnpj, "cadastro");
    const end = [[cl.logradouro, cl.numero].filter(Boolean).join(", nº "), cl.bairro, [cl.cidade, cl.estado].filter(Boolean).join("/"), cl.cep && `CEP ${cl.cep}`].filter(Boolean).join(", ");
    poe("pessoa_endereco", end, "cadastro");
  }
  const dig = fcDigitos(S.pessoa_cpf_cnpj && S.pessoa_cpf_cnpj.valor);
  poe("pessoa_tipo", dig.length === 14 ? "pessoa_juridica" : dig.length === 11 ? "pessoa_fisica" : "", S.pessoa_cpf_cnpj ? S.pessoa_cpf_cnpj.fonte : "cadastro");
  poe("pessoa_papel", modeloId === "incorporacao" ? "incorporador" : "proprietario", "modelo");
  if (S.pessoa_nome) poe("proprietarios_quantidade", 1, S.pessoa_nome.fonte);
  const es = escritorio || {};
  // assina-se na cidade do imóvel; sem ela, na do escritório
  if (S.cidade_uf && fcTem(S.cidade_uf.valor)) poe("cidade_assinatura", S.cidade_uf.valor, S.cidade_uf.fonte);
  poe("cidade_assinatura", [es.cidade, es.estado].filter(Boolean).join("/"), "escritorio");
  const dest = S.destinacao_empreendimento && S.destinacao_empreendimento.valor;
  const us = unidades.map((u) => {
    const U = {};
    const p = (id, v, f) => { if (fcTem(v) && !(typeof v === "number" && !(v > 0))) U[id] = { valor: v, fonte: f }; };
    p("unidade_designacao", String(u.nome || "").trim(), "projeto");
    p("unidade_area_coberta_padrao", Number(u.areaConstruida) || 0, "projeto");
    p("unidade_fracao_m2", Number(u.fracaoIdeal) || 0, "projeto");
    p("unidade_fracao_percentual", Number(u.fracaoPercentual) || 0, "projeto");
    if (dest) p("unidade_destinacao", dest, "projeto");
    return { chave: fcChave(u.nome), campos: U };
  });
  if (L && (L.unidades || []).length) {
    const lus = L.unidades.filter((lu) => lu && fcChave(lu.designacao));
    // nomes diferentes (Unidade 1 × Casa 1) mas a mesma quantidade: casa pela ordem
    const pelaOrdem = !lus.some((lu) => us.some((u) => u.chave === fcChave(lu.designacao))) && us.length === lus.length;
    lus.forEach((lu, i) => {
      let u = pelaOrdem ? us[i] : us.find((x) => x.chave === fcChave(lu.designacao));
      if (!u) { u = { chave: fcChave(lu.designacao), campos: {} }; us.push(u); }
      if (!u.campos.unidade_designacao) u.campos.unidade_designacao = { valor: String(lu.designacao).trim(), fonte: "lido" };
      Object.entries(lu.campos || {}).forEach(([id, x]) => {
        if (!x || !fcTem(x.valor)) return;
        if (x.confianca === "baixa") { (duvidas.unidades[u.chave] = duvidas.unidades[u.chave] || {})[id] = x; return; }
        const v = fcValorDigitado(x.valor, fmtDe(id));
        if (!fcTem(v) || (typeof v === "number" && !(v >= 0))) return;
        u.campos[id] = { valor: v, fonte: fonteLida(x) };
      });
    });
  }
  return { conj: S, unidades: us, duvidas };
}
// Frações em 5 casas que somam exatamente 1 (maiores restos)
function fcCoeficientes(pesos) {
  const tot = pesos.reduce((s, x) => s + x, 0);
  if (!(tot > 0)) return pesos.map(() => 0);
  const bruto = pesos.map((x) => (x / tot) * 1e5);
  const base = bruto.map(Math.floor);
  let sobra = 1e5 - base.reduce((s, x) => s + x, 0);
  bruto.map((x, i) => ({ i, r: x - base[i] })).sort((a, b) => b.r - a.r).forEach(({ i }) => { if (sobra > 0) { base[i]++; sobra--; } });
  return base.map((x) => x / 1e5);
}
// Junta o que foi gravado com as sugestões e faz as contas da NBR 12721
// para o que ainda está vazio
function fcMontar({ ficha, sugestoes, modeloId }) {
  const f = ficha || {};
  const gc = f.campos || {}, gu = f.unidades || {};
  const conj = {};
  Object.entries(sugestoes.conj || {}).forEach(([k, v]) => { conj[k] = v; });
  Object.entries(gc).forEach(([k, v]) => { if (fcTem(v)) conj[k] = { valor: v, fonte: "voce" }; });
  const chaves = (sugestoes.unidades || []).map((u) => u.chave);
  Object.keys(gu).forEach((k) => { if (!chaves.includes(k) && gu[k] && gu[k].unidade_designacao) chaves.push(k); });
  const unidades = chaves.map((ch) => {
    const s = (sugestoes.unidades || []).find((u) => u.chave === ch);
    const U = { ...((s && s.campos) || {}) };
    Object.entries(gu[ch] || {}).forEach(([k, v]) => { if (fcTem(v)) U[k] = { valor: v, fonte: "voce" }; });
    return { chave: ch, campos: U };
  });
  const val = (o, id) => (o[id] && fcTem(o[id].valor) ? o[id].valor : null);
  const num = (o, id) => { const v = val(o, id); return typeof v === "number" ? v : v == null ? null : fcLer(v); };
  const calc = (o, id, v) => { if (!o[id] && fcTem(v) && Number.isFinite(v)) o[id] = { valor: v, fonte: "calculado" }; };
  const terreno = num(conj, "area_terreno");
  // cada unidade vem numa linha própria (1 idêntica); sem permuta, nenhuma é sub-rogada
  const semPermuta = val(conj, "tem_permuta") === "nao";
  unidades.forEach((u, i) => {
    const U = u.campos;
    U.unidade_indice = { valor: i + 1, fonte: "calculado" };
    calc(U, "unidade_quantidade_identicas", 1);
    if (semPermuta && !U.unidade_sub_rogada) U.unidade_sub_rogada = { valor: "nao", fonte: "calculado" };
    const cob = num(U, "unidade_area_coberta_padrao");
    if (cob != null) calc(U, "unidade_area_privativa_total", fcR(cob + (num(U, "unidade_area_descoberta") || 0), 4));
    const lg = num(U, "unidade_vaga_largura"), cp = num(U, "unidade_vaga_comprimento");
    if (lg && cp) calc(U, "unidade_vaga_area", fcR(lg * cp, 2));
  });
  // as contas da NBR 12721 (as mesmas dos quadros): coeficiente, área comum
  // rateada, área total, equivalente e custo de cada unidade, e os globais
  if (typeof nbrCalcular === "function" && typeof nbrDadosDoMontado === "function" && unidades.length && unidades.every((u) => num(u.campos, "unidade_area_coberta_padrao") > 0)) {
    try {
      const q = nbrCalcular(nbrDadosDoMontado({ conj, unidades }, modeloId, fcLer));
      q.q2.forEach((r, i) => {
        const U = unidades[i].campos;
        calc(U, "unidade_coeficiente", r.c31); calc(U, "unidade_area_comum_rateada", r.c35); calc(U, "unidade_area_total", r.c37);
        if (modeloId === "incorporacao") { calc(U, "unidade_area_equivalente", r.c38); if (q.q3.cub) calc(U, "unidade_custo", q.q4[i].c41); }
      });
      if (num(conj, "area_comum_real") != null) calc(conj, "area_real_global", q.T2.c37);
      if (modeloId === "incorporacao") {
        calc(conj, "area_equivalente_global", q.T1.c18);
        if (q.q3.cub) { calc(conj, "custo_basico_global", q.q3.basico); calc(conj, "custo_global", q.q3.global); calc(conj, "custo_unitario", q.q3.unitario); }
      }
      if (typeof nbrFolhas === "function") calc(conj, "total_folhas_nbr", nbrFolhas(q, undefined, modeloId).length);
    } catch (e) { /* sem os quadros, ficam as contas abaixo */ }
  }
  // coeficiente: pela fração em m² do projeto ou, sem ela, pela área privativa
  if (unidades.length && unidades.every((u) => !u.campos.unidade_coeficiente)) {
    const porM2 = terreno && unidades.every((u) => num(u.campos, "unidade_fracao_m2"));
    const pesos = unidades.map((u) => (porM2 ? num(u.campos, "unidade_fracao_m2") : num(u.campos, "unidade_area_privativa_total") || 0));
    if (pesos.every((x) => x > 0)) fcCoeficientes(pesos).forEach((c, i) => calc(unidades[i].campos, "unidade_coeficiente", c));
  }
  const comum = num(conj, "area_comum_real");
  unidades.forEach((u) => {
    const U = u.campos;
    const co = num(U, "unidade_coeficiente");
    if (co != null) {
      calc(U, "unidade_fracao_percentual", fcR(co * 100, 5));
      if (terreno) calc(U, "unidade_fracao_m2", fcR(co * terreno, 5));
      if (comum != null) calc(U, "unidade_area_comum_rateada", fcR(co * comum, 4));
    }
    const pr = num(U, "unidade_area_privativa_total"), cr = num(U, "unidade_area_comum_rateada");
    if (pr != null && cr != null) calc(U, "unidade_area_total", fcR(pr + cr, 4));
  });
  if (unidades.length) calc(conj, "numero_unidades", unidades.length);
  if (unidades.length && unidades.every((u) => num(u.campos, "unidade_area_total") != null)) calc(conj, "area_real_global", fcR(unidades.reduce((s, u) => s + num(u.campos, "unidade_area_total"), 0), 4));
  // total de vagas: quando todas as unidades dizem se têm vaga
  if (unidades.length && unidades.every((u) => ["sim", "nao"].includes(val(u.campos, "unidade_tem_vaga")))) calc(conj, "vagas_total", unidades.filter((u) => val(u.campos, "unidade_tem_vaga") === "sim").length);
  // marcadores das peças
  const tv = (x) => ({ valor: x ? "sim" : "nao", fonte: "calculado" });
  conj.eh_incorporacao = tv(modeloId === "incorporacao"); conj.eh_instituicao = tv(modeloId === "instituicao");
  conj.pessoa_pj = tv(val(conj, "pessoa_tipo") === "pessoa_juridica"); conj.pessoa_pf = tv(val(conj, "pessoa_tipo") === "pessoa_fisica");
  conj.prazo_carencia_existe = tv(!!val(conj, "prazo_carencia"));
  conj.tem_vagas = tv(unidades.some((u) => val(u.campos, "unidade_tem_vaga") === "sim") || (num(conj, "vagas_total") || 0) > 0);
  if (num(conj, "proprietarios_quantidade") === 1) calc(conj, "pessoa_fracao_titularidade", 1);
  const eq = num(conj, "area_equivalente_global"), cub = num(conj, "cub_valor");
  if (modeloId === "incorporacao" && eq && cub) calc(conj, "custo_basico_global", fcR(eq * cub, 2));
  return { conj, unidades };
}
// O que falta e as regras do agente que dá para conferir com os dados
function fcConferir(montado, modeloId, opcoes) {
  const campos = fcCamposDoModelo(modeloId);
  const C = montado.conj, us = montado.unidades;
  const v = (id) => (C[id] && fcTem(C[id].valor) ? C[id].valor : null);
  const n = (id) => { const x = v(id); return x == null ? null : typeof x === "number" ? x : fcLer(x); };
  const nu = (u, id) => { const x = u.campos[id] && u.campos[id].valor; return x == null || x === "" ? null : typeof x === "number" ? x : fcLer(x); };
  const averbada = v("construcao_averbada");
  const dispensa = (id) => (id === "cno_numero" && averbada === "sim") || (id === "total_folhas_nbr");
  const faltam = campos.filter((c) => c.nivel !== "unidade" && c.obrigatorio && !dispensa(c.id) && fcCampoAparece(c.id, v) && v(c.id) == null).map((c) => ({ id: c.id, rotulo: c.rotulo }));
  const obrU = campos.filter((c) => c.nivel === "unidade" && c.obrigatorio && c.origem !== "calculado" && !/^unidade_(quantidade_identicas|sub_rogada|custo|area_equivalente)$/.test(c.id));
  us.forEach((u) => obrU.forEach((c) => { const vu = (id) => (u.campos[id] && fcTem(u.campos[id].valor) ? u.campos[id].valor : null);
    if (fcCampoDaUnidadeAparece(c.id, vu) && vu(c.id) == null) faltam.push({ id: c.id, rotulo: c.rotulo, unidade: (u.campos.unidade_designacao && u.campos.unidade_designacao.valor) || u.chave }); }));
  const R = [];
  const regra = (id, gravidade, texto, ok) => R.push({ id, gravidade, texto, ok });  // ok: true | false | null (sem dados)
  const m2 = (x) => fcFormatar(x, "area_m2");
  const coefs = us.map((u) => nu(u, "unidade_coeficiente"));
  if (us.length) {
    const soma = fcR(coefs.reduce((s, x) => s + (x || 0), 0), 5);
    regra("fracoes_somam_um", "bloqueia", coefs.some((x) => x == null) ? "As frações ideais (coeficientes) somam 1,00000." : `As frações ideais somam ${fcFormatar(soma, "fracao")}${Math.abs(soma - 1) < 1e-9 ? "." : " — têm de somar 1,00000."}`,
      coefs.some((x) => x == null) ? null : Math.abs(soma - 1) < 1e-9);
  }
  const fm2 = us.map((u) => nu(u, "unidade_fracao_m2"));
  if (us.length && n("area_terreno") != null && fm2.every((x) => x != null)) {
    const sm = fcR(fm2.reduce((s, x) => s + x, 0), 5), t = n("area_terreno");
    regra("fracoes_m2_somam_terreno", "bloqueia", Math.abs(sm - t) <= 0.001 ? "As frações em m² somam a área do terreno." : `As frações em m² somam ${fcFormatar(sm, "fracao_m2")} m², e o terreno tem ${m2(t)} m².`, Math.abs(sm - t) <= 0.001);
  }
  const qt = n("proprietarios_quantidade");
  if (qt != null && qt > 1) regra("titulares_assinam_todos", "alerta", `São ${qt} titulares: todos assinam o instrumento e a convenção. A ficha guarda por enquanto os dados de um; os demais entram na geração das peças.`, false);
  if (v("pessoa_tipo") === "pessoa_fisica" && ["casado", "uniao_estavel"].includes(v("pessoa_estado_civil"))) {
    const dispensa = v("pessoa_regime_bens") === "separacao_convencional";
    regra("conjuge_assina_quando_pf_casada", "bloqueia", dispensa ? "Separação total de bens: o cônjuge não precisa assinar." : "Titular casado(a): o cônjuge assina junto (nome e CPF do cônjuge).",
      dispensa || !!(v("conjuge_nome") && v("conjuge_cpf")));
  }
  const cob = n("area_coberta_padrao"), apr = n("area_aprovada");
  regra("area_coberta_igual_alvara", "bloqueia", cob != null && apr != null && Math.abs(cob - apr) > 0.005 ? `A área coberta (${m2(cob)} m²) é diferente da área aprovada (${m2(apr)} m²).` : "A área coberta é a mesma da área aprovada no alvará.",
    cob == null || apr == null ? null : Math.abs(cob - apr) <= 0.005);
  const priv = us.map((u) => nu(u, "unidade_area_privativa_total"));
  if (us.length && cob != null && priv.every((x) => x != null)) {
    const sp = priv.reduce((s, x) => s + x, 0), alvo = cob + (n("area_descoberta_privativa") || 0);
    regra("soma_areas_unidades", "bloqueia", Math.abs(sp - alvo) <= 0.01 ? "A soma das áreas privativas das unidades fecha com a área coberta." : `A soma das áreas privativas (${m2(sp)} m²) não fecha com a área coberta + descoberta (${m2(alvo)} m²).`, Math.abs(sp - alvo) <= 0.01);
  } else regra("soma_areas_unidades", "bloqueia", "A soma das áreas das unidades fecha com os totais.", null);
  const ter = n("area_terreno"), com = n("area_comum_real");
  if (n("numero_pavimentos") === 1 && ter != null && cob != null && com != null) {
    const s = cob + (n("area_descoberta_privativa") || 0) + com;
    regra("areas_fecham_com_terreno", "alerta", Math.abs(s - ter) <= 0.01 ? "Área privativa + área comum = área do terreno." : `Área privativa + área comum dá ${m2(s)} m², e o terreno tem ${m2(ter)} m². Confira se todo o terreno foi distribuído.`, Math.abs(s - ter) <= 0.01);
  }
  if (modeloId === "instituicao") {
    regra("construcao_averbada_antes", "alerta", averbada == null ? "A construção está averbada na matrícula (informe em Imóvel e registro)." : averbada === "sim" ? "A construção já está averbada na matrícula." : "A construção ainda não está averbada: o requerimento pede a averbação antes da instituição (com habite-se ou ocupe-se e CND de obra).", averbada == null ? null : averbada === "sim");
    if (averbada === "nao") regra("habite_se_e_cnd_obra", "bloqueia", "Para averbar a construção: número do habite-se (ou ocupe-se) e do CNO da obra.", !!(v("habite_se_numero") && v("cno_numero")));
  }
  const alv = v("alvara_numero");
  if (alv != null) regra("alvara_sem_separador_milhar", "alerta", /\d\.\d{3}/.test(String(alv)) ? "O número do alvará está com ponto de milhar; é número de documento, sem separador." : "O número do alvará está sem separador de milhar.", !/\d\.\d{3}/.test(String(alv)));
  const cid = v("cidade_uf");
  if (cid != null) regra("cidade_uf_so_cidade", "alerta", /\d|cep/i.test(String(cid)) ? "O campo Cidade/UF tem número ou CEP; deixe só cidade e estado." : "Cidade/UF só com cidade e estado.", !/\d|cep/i.test(String(cid)));
  const datas = campos.filter((c) => c.formato === "data" && v(c.id) != null && !/^\d{2}\/\d{2}\/\d{4}$/.test(String(v(c.id))));
  regra("formato_data_brasileiro", "bloqueia", datas.length ? `Data fora do formato dd/mm/aaaa: ${datas.map((c) => c.rotulo).join(", ")}.` : "Datas no formato dd/mm/aaaa.", !datas.length);
  // Confrontação de cada unidade pela área comum (exigência do RI: a frente da
  // unidade confronta com a área comum, que é quem confronta com a via). É
  // leitura de texto: só alerta.
  const semAc = (x) => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (us.length > 1) {
    const pelaVia = us.filter((u) => { const t = semAc(u.campos.unidade_confrontacoes && u.campos.unidade_confrontacoes.valor);
      return t && /\b(rua|avenida|av\.|alameda|travessa|via publica|logradouro|estrada|rodovia)\b/.test(t) && !/area (de uso )?comum|area comum/.test(t); });
    const comTexto = us.filter((u) => fcTem(u.campos.unidade_confrontacoes && u.campos.unidade_confrontacoes.valor));
    if (comTexto.length) regra("confrontacao_pela_area_comum", "alerta", pelaVia.length
      ? `Confrontação pela área comum: ${pelaVia.map((u) => (u.campos.unidade_designacao && u.campos.unidade_designacao.valor) || u.chave).join(", ")} ${pelaVia.length === 1 ? "confronta" : "confrontam"} com a via e não com a área comum. O cartório pede a frente de cada unidade pela área comum, que é quem confronta com a via.`
      : "As confrontações das unidades passam pela área comum.", !pelaVia.length);
  }
  // Prazo da prenotação (vem da nota de devolução): vencido bloqueia, perto de vencer alerta
  const pz = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(v("prenotacao_prazo") || ""));
  if (pz) {
    const hoje = (opcoes && opcoes.hoje) || new Date().toISOString().slice(0, 10);
    const dias = Math.round((Date.parse(`${pz[3]}-${pz[2]}-${pz[1]}`) - Date.parse(hoje)) / 86400000);
    regra("prenotacao_prazo_vivo", dias < 0 ? "bloqueia" : "alerta", dias < 0
      ? `O prazo da prenotação venceu em ${v("prenotacao_prazo")}: o título volta como protocolo novo, e o custo global deve ser atualizado pelo CUB mais recente.`
      : `Prazo da prenotação: ${v("prenotacao_prazo")} (faltam ${dias} ${dias === 1 ? "dia" : "dias"}).`, dias > 5);
  }
  // Vagas: as demarcadas em área comum vão no 3.8.3 da NBR; sem a quantidade, todas sairiam no 3.8.2
  const vt = n("vagas_total"), vc = n("vagas_area_comum");
  if (vt != null && vt > 0 && campos.some((c) => c.id === "vagas_area_comum")) {
    if (vc == null) regra("vagas_no_campo_correto", "alerta", `Quantas das ${vt} vagas ficam na área comum? Vaga demarcada em área comum entra no campo 3.8.3 da NBR; sem esse número, todas saem no 3.8.2 (acessório da unidade).`, false);
    else if (vc > vt) regra("vagas_no_campo_correto", "bloqueia", `As vagas em área comum (${vc}) passam do total de vagas (${vt}).`, false);
    else regra("vagas_no_campo_correto", "alerta", `Vagas: ${vt - vc} no 3.8.2 (acessório da unidade) e ${vc} no 3.8.3 (área comum).`, true);
  }
  if (modeloId === "incorporacao") {
    const eq = n("area_equivalente_global"), cub = n("cub_valor"), cb = n("custo_basico_global");
    if (eq && cub && cb) regra("custo_basico_pelo_cub", "bloqueia", "Custo básico global = área equivalente × CUB.", Math.abs(cb - fcR(eq * cub, 2)) <= fcR(0.005 * cub + 0.01, 2));   // a NBR usa a área equivalente sem arredondar
  }
  return { faltam, regras: R };
}
// ── Ficha: fim da parte pura ───────────────────────────────────

function FichaDoCondominio({ orc, cliente, escritorio, podeEditar, isMobile }) {
  const [doc, setDoc] = useState(() => (orc && orc.documentacao) || {});
  const [alvo, setAlvo] = useState(null);
  const [rasc, setRasc] = useState({ campos: {}, unidades: {} }); // o que foi digitado e ainda não gravado (texto)
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [abertas, setAbertas] = useState({ imovel: true });
  const [verConf, setVerConf] = useState(false);
  const [vendoPecas, setVendoPecas] = useState(false);
  const [lendoDocs, setLendoDocs] = useState(false);
  const [verDiag, setVerDiag] = useState(false);
  const iaOk = typeof useIaDisponivel === "function" ? useIaDisponivel() : false;
  useEffect(() => {
    let vivo = true;
    if (!orc || !orc.id || typeof api === "undefined" || !api.orcamentos || !api.orcamentos.get) return;
    Promise.resolve(api.orcamentos.get(orc.id)).then((o) => { if (vivo && o) setDoc(o.documentacao || {}); }).catch(() => {});
    return () => { vivo = false; };
  }, [orc && orc.id]);

  const sugerido = typeof dcModeloSugerido === "function" && typeof dcTextosDoServico === "function" ? dcModeloSugerido(dcTextosDoServico(orc)) : "";
  const alvos = fcAlvos(doc);
  const alvoId = alvos.some((a) => a.id === alvo) ? alvo : alvos[0].id;
  // o modelo vem do serviço escolhido no imóvel; sem ele, do checklist ou da proposta
  const itemAlvo = alvoId !== "servico" ? ((doc.itens || []).find((i) => i && i.id === alvoId) || null) : null;
  const doItem = itemAlvo && typeof dcModeloDoItem === "function" ? dcModeloDoItem(itemAlvo) : "";
  const semModelo = !!(itemAlvo && itemAlvo.servico && !doItem);
  const modeloId = doItem || (doc.modelo && doc.modelo.id) || sugerido || "instituicao";
  const modeloNome = ((typeof DC_MODELOS !== "undefined" ? DC_MODELOS : []).find((m) => m.id === modeloId) || {}).nome || "";
  const ficha = ((doc.fichas || {})[alvoId]) || {};
  const campos = fcCamposDoModelo(modeloId);
  const porId = {}; campos.forEach((c) => { porId[c.id] = c; });
  const sug = fcSugestoes({ doc, alvo: alvoId, modeloId, cliente, escritorio });
  // o montado já com o rascunho, para a conferência e as contas mudarem enquanto digita
  const fichaComRasc = {
    campos: { ...(ficha.campos || {}) }, unidades: { ...(ficha.unidades || {}) },
  };
  Object.entries(rasc.campos).forEach(([k, t]) => { fichaComRasc.campos[k] = fcValorDigitado(t, (porId[k] || {}).formato); });
  Object.entries(rasc.unidades).forEach(([ch, o]) => {
    fichaComRasc.unidades[ch] = { ...(fichaComRasc.unidades[ch] || {}) };
    Object.entries(o).forEach(([k, t]) => { fichaComRasc.unidades[ch][k] = fcValorDigitado(t, (porId[k] || {}).formato); });
  });
  const montado = fcMontar({ ficha: fichaComRasc, sugestoes: sug, modeloId });
  const conf = fcConferir(montado, modeloId);
  const mudou = Object.keys(rasc.campos).length + Object.keys(rasc.unidades).length > 0;
  const pode = !!podeEditar;

  const gravar = async () => {
    const campos2 = {}, unidades2 = {};
    Object.entries(rasc.campos).forEach(([k, t]) => { campos2[k] = fcValorDigitado(t, (porId[k] || {}).formato); });
    Object.entries(rasc.unidades).forEach(([ch, o]) => { unidades2[ch] = {}; Object.entries(o).forEach(([k, t]) => { unidades2[ch][k] = fcValorDigitado(t, (porId[k] || {}).formato); }); });
    setOcupado(true); setErro(""); setAviso("");
    try {
      const r = await api.orcamentos.documentacao(orc.id, { acao: "gravarFicha", alvo: alvoId, campos: campos2, unidades: unidades2 });
      setDoc((r && r.documentacao) || doc); setRasc({ campos: {}, unidades: {} }); setAviso("Ficha gravada.");
    } catch (e) { setErro((e && e.message) || "Não consegui gravar. Tente de novo."); }
    finally { setOcupado(false); }
  };
  const trocarAlvo = (id) => { if (mudou) { setErro("Grave ou descarte as mudanças antes de trocar de condomínio."); return; } setAlvo(id); setErro(""); setAviso(""); };

  const azul = typeof AZUL_VK !== "undefined" ? AZUL_VK : "#0474f4";
  const card = { background: "#fff", border: "1px solid rgba(38,36,33,0.12)", borderRadius: 14, padding: isMobile ? 12 : 16 };
  const btn = { background: "#fff", color: "#111827", border: "1px solid rgba(38,36,33,0.18)", borderRadius: 8, height: 32, padding: "0 12px",
    fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" };
  const btnP = { ...btn, background: "#111827", color: "#fff", border: "none" };
  const btnLink = { background: "none", border: "none", padding: "2px 4px", color: azul, fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" };
  const inp = { width: "100%", minHeight: 34, border: "1px solid rgba(38,36,33,0.18)", borderRadius: 8, padding: "6px 10px", fontSize: 13, fontFamily: "inherit", boxSizing: "border-box", background: "#fff" };

  // um campo: o valor gravado/sugerido, o que foi digitado e de onde veio
  const campo = (c, atual, digitado, mudar, duvida) => {
    const texto = digitado !== undefined ? digitado : fcFormatar(atual && atual.valor, c.formato);
    const fonte = digitado !== undefined ? "" : (atual && FC_FONTES[atual.fonte]) || "";
    const longo = FC_TEXTO_LONGO.includes(c.id);
    const ops = fcOpcoesDoCampo(c);
    const vazio = !String(texto || "").trim();
    const borda = c.obrigatorio && vazio ? "1px solid #f59e0b" : inp.border;
    return (
      <label key={c.id} data-vk-ficha-campo={c.id} style={{ display: "grid", gap: 4, gridColumn: longo && !isMobile ? "1 / -1" : "auto", minWidth: 0 }}>
        <span style={{ fontSize: 11.5, color: "#4b5563", display: "flex", gap: 6, alignItems: "baseline", flexWrap: "wrap" }}>
          {c.rotulo}{c.obrigatorio ? " *" : ""}
          {fonte && <span style={{ fontSize: 10.5, color: atual.fonte === "calculado" ? "#6b7280" : "#0369a1", background: atual.fonte === "calculado" ? "#f3f4f6" : "#e0f2fe", borderRadius: 999, padding: "0 6px" }}>{fonte}</span>}
        </span>
        {ops ? (
          <Selecao value={texto || ""} disabled={!pode} onChange={(ev) => mudar(ev.target.value)} style={{ ...inp, border: borda }}>
            <option value="">Selecione</option>
            {ops.map(([k, r]) => <option key={k} value={k}>{r}</option>)}
          </Selecao>
        ) : longo ? (
          <textarea value={texto} disabled={!pode} rows={3} placeholder={fcDica(c.rotulo)}
            onChange={(ev) => mudar(ev.target.value)} style={{ ...inp, border: borda, resize: "vertical", lineHeight: 1.45 }} />
        ) : (
          <input value={texto} disabled={!pode} inputMode={FC_NUMERICOS.includes(c.formato) ? "decimal" : undefined}
            placeholder={c.formato === "data" ? "dd/mm/aaaa" : fcDica(c.rotulo)}
            onChange={(ev) => mudar(ev.target.value)} style={{ ...inp, border: borda }} />
        )}
        {duvida && digitado === undefined && !(atual && atual.fonte === "voce") && (
          <span data-vk-ficha-duvida={c.id} style={{ fontSize: 11.5, color: "#b45309", lineHeight: 1.4, overflowWrap: "anywhere" }}>
            Lido com dúvida: «{duvida.valor}»{duvida.observacao ? ` — ${duvida.observacao}` : ""}.{" "}
            {pode && <button type="button" onClick={(ev) => { ev.preventDefault(); mudar(String(duvida.valor)); }}
              style={{ background: "none", border: "none", padding: 0, color: "#0474f4", fontWeight: 600, fontSize: 11.5, cursor: "pointer", fontFamily: "inherit" }}>Conferi, usar</button>}
          </span>
        )}
      </label>
    );
  };
  const mudaConj = (id) => (t) => setRasc((r) => ({ ...r, campos: { ...r.campos, [id]: t } }));
  const mudaUnid = (ch, id) => (t) => setRasc((r) => ({ ...r, unidades: { ...r.unidades, [ch]: { ...(r.unidades[ch] || {}), [id]: t } } }));
  const grade = { display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", gap: 10 };

  const usados = new Set(FC_SECOES.flatMap((s) => s.ids));
  const secoes = [...FC_SECOES, { k: "outros", titulo: "Outros dados", ids: campos.filter((c) => c.nivel !== "unidade" && !usados.has(c.id)).map((c) => c.id) }]
    .map((s) => ({ ...s, lista: s.ids.map((id) => porId[id]).filter(Boolean) })).filter((s) => s.lista.length);
  const valorConj = (id) => (montado.conj[id] && fcTem(montado.conj[id].valor) ? montado.conj[id].valor : null);
  const faltaNa = (lista) => conf.faltam.filter((f) => !f.unidade && lista.some((c) => c.id === f.id)).length;
  const ordemU = ["unidade_designacao", "unidade_destinacao", "unidade_area_coberta_padrao", "unidade_area_descoberta", "unidade_area_privativa_total", "unidade_area_comum_coberta_padrao",
    "unidade_area_comum_rateada", "unidade_area_total", "unidade_coeficiente", "unidade_fracao_percentual", "unidade_fracao_m2", "unidade_composicao", "unidade_confrontacoes", "unidade_tem_vaga"];
  const posU = (id) => { const i = ordemU.indexOf(id); return i < 0 ? 100 : i; };
  const camposUnid = campos.filter((c) => c.nivel === "unidade" && c.id !== "unidade_indice").map((c, i) => ({ c, i })).sort((x, y) => (posU(x.c.id) - posU(y.c.id)) || (x.i - y.i)).map(({ c }) => c);
  const bloqueios = conf.regras.filter((r) => r.ok === false && r.gravidade === "bloqueia").length;
  const alertas = conf.regras.filter((r) => r.ok === false && r.gravidade !== "bloqueia").length;

  if (semModelo) return (
    <div data-vk-ficha="1" style={{ display: "grid", gap: 12 }}>
      <div style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>Ficha do condomínio</div>
      {alvos.length > 1 && (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ fontSize: 12.5, color: "#4b5563" }}>Imóvel</span>
          <Selecao value={alvoId} onChange={(ev) => trocarAlvo(ev.target.value)} style={{ ...inp, width: isMobile ? "100%" : 260 }} data-vk-ficha-alvo="1">
            {alvos.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
          </Selecao>
        </div>
      )}
      <div data-vk-ficha-sem-modelo="1" style={{ ...card, fontSize: 13, color: "#4b5563", lineHeight: 1.5 }}>
        O serviço deste imóvel é <b style={{ color: "#111827" }}>{itemAlvo.servico.nome}</b>. A ficha e as peças prontas existem, por enquanto, para instituição de condomínio e incorporação imobiliária.
      </div>
    </div>
  );
  return (
    <div data-vk-ficha="1" style={{ display: "grid", gap: 12 }}>
      {vendoPecas && typeof ModalPecasCondominio === "function" && (
        <ModalPecasCondominio orc={orc} montado={montado} conf={conf} modeloId={modeloId} isMobile={isMobile} onClose={() => setVendoPecas(false)} />
      )}
      {lendoDocs && typeof LeituraDosDocumentos === "function" && (
        <LeituraDosDocumentos orc={orc} alvo={alvoId} nomeDoAlvo={(alvos.find((a) => a.id === alvoId) || {}).nome} modeloId={modeloId}
          unidadesEsperadas={((itemAlvo && itemAlvo.projeto && itemAlvo.projeto.unidades) || []).length} isMobile={isMobile}
          aoGravado={(d) => { if (d) setDoc(d); }} onClose={() => setLendoDocs(false)} />
      )}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, flexWrap: "wrap" }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>Ficha do condomínio</div>
          <div style={{ fontSize: 12, color: "#4b5563", marginTop: 2 }}>{modeloNome ? `${modeloNome} · ` : ""}os dados que vão para as peças. O VICKE sugere o que já sabe; confira e grave.</div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {pode && iaOk && typeof LeituraDosDocumentos === "function" && (
            <button type="button" data-vk-ficha-ler="1" style={btn} disabled={mudou} title={mudou ? "Grave a ficha antes de ler os documentos" : ""}
              onClick={() => setLendoDocs(true)}>Ler documentos com IA</button>
          )}
          {typeof ModalPecasCondominio === "function" && (
            <button type="button" data-vk-ficha-pecas="1" style={btn} disabled={mudou} title={mudou ? "Grave a ficha antes de gerar as peças" : ""}
              onClick={() => setVendoPecas(true)}>Gerar peças</button>
          )}
          {pode && mudou && <button type="button" data-vk-ficha-descartar="1" style={btn} disabled={ocupado} onClick={() => { setRasc({ campos: {}, unidades: {} }); setErro(""); }}>Descartar</button>}
          {pode && <button type="button" data-vk-ficha-gravar="1" style={btnP} disabled={!mudou || ocupado} onClick={gravar}>{ocupado ? "Gravando…" : "Gravar ficha"}</button>}
        </div>
      </div>
      {((doc.leituras || {})[alvoId]) && (() => {
        const L = doc.leituras[alvoId];
        const nDuv = Object.keys((sug.duvidas || {}).conj || {}).length + Object.values((sug.duvidas || {}).unidades || {}).reduce((s, o) => s + Object.keys(o).length, 0);
        return (
          <div data-vk-ficha-leitura="1" style={{ fontSize: 12, color: "#4b5563" }}>
            Documentos lidos em {String(L.em || "").slice(0, 10).split("-").reverse().join("/")}{(L.arquivos || []).length ? ` (${L.arquivos.map((a) => ({ projeto: "projeto", alvara: "alvará", matricula: "matrícula" }[a.tipo] || a.tipo)).join(", ")})` : ""}.
            {nDuv ? <span style={{ color: "#b45309" }}>{` ${nDuv} ${nDuv === 1 ? "dado lido com dúvida espera" : "dados lidos com dúvida esperam"} conferência.`}</span> : null}
            {L.diagnostico ? <>{" "}<button type="button" data-vk-ficha-ver-diagnostico="1" onClick={() => setVerDiag((v) => !v)}
              style={{ background: "none", border: "none", padding: 0, color: "#0474f4", fontWeight: 600, fontSize: 12, cursor: "pointer", fontFamily: "inherit" }}>{verDiag ? "Esconder o diagnóstico" : "Ver o diagnóstico"}</button></> : null}
            {verDiag && L.diagnostico && (
              <div data-vk-ficha-diagnostico="1" style={{ marginTop: 8, border: "1px solid #bfdbfe", background: "#f8fbff", borderRadius: 10, padding: "10px 12px", fontSize: 13, color: "#111827", lineHeight: 1.55, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                {L.diagnostico}
                <div style={{ fontSize: 11, color: "#6b7280", marginTop: 6, whiteSpace: "normal" }}>Aponta o que corrigir ou conferir; não garante o registro.</div>
              </div>
            )}
          </div>
        );
      })()}
      {alvos.length > 1 && (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ fontSize: 12.5, color: "#4b5563" }}>Condomínio</span>
          <Selecao value={alvoId} onChange={(ev) => trocarAlvo(ev.target.value)} style={{ ...inp, width: isMobile ? "100%" : 260 }} data-vk-ficha-alvo="1">
            {alvos.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
          </Selecao>
        </div>
      )}
      {erro && <div style={{ fontSize: 12.5, color: "#b91c1c" }}>{erro}</div>}
      {aviso && !mudou && <div style={{ fontSize: 12.5, color: "#047857" }}>{aviso}</div>}

      <div data-vk-ficha-conferencia="1" style={{ ...card, display: "grid", gap: 8, border: `1px solid ${bloqueios ? "#fca5a5" : conf.faltam.length || alertas ? "#fcd34d" : "#86efac"}` }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ fontSize: 13, color: "#111827" }}>
            <b>Conferência</b>{" · "}
            <span style={{ color: conf.faltam.length ? "#b45309" : "#047857" }}>{conf.faltam.length ? `faltam ${conf.faltam.length} ${conf.faltam.length === 1 ? "dado" : "dados"}` : "nenhum dado faltando"}</span>
            {" · "}<span style={{ color: bloqueios ? "#b91c1c" : alertas ? "#b45309" : "#047857" }}>{bloqueios ? `${bloqueios} ${bloqueios === 1 ? "regra não fecha" : "regras não fecham"}` : alertas ? `${alertas} ${alertas === 1 ? "alerta" : "alertas"}` : "regras ok"}</span>
          </div>
          <button type="button" data-vk-ficha-ver-conf="1" style={btnLink} onClick={() => setVerConf((x) => !x)}>{verConf ? "Esconder" : "Ver detalhes"}</button>
        </div>
        {verConf && (
          <div style={{ display: "grid", gap: 4, fontSize: 12.5, lineHeight: 1.45 }}>
            {conf.regras.map((r) => (
              <div key={r.id} data-vk-ficha-regra={r.id} style={{ display: "flex", gap: 8, color: r.ok === null ? "#6b7280" : r.ok ? "#047857" : r.gravidade === "bloqueia" ? "#b91c1c" : "#b45309" }}>
                <span style={{ width: 14, flexShrink: 0, textAlign: "center" }}>{r.ok === null ? "–" : r.ok ? "✓" : r.gravidade === "bloqueia" ? "✕" : "!"}</span>
                <span>{r.texto}{r.ok === null ? " (faltam dados para conferir)" : ""}</span>
              </div>
            ))}
            {conf.faltam.length > 0 && (
              <div style={{ color: "#b45309", marginTop: 4 }}>Faltam: {conf.faltam.slice(0, 40).map((f) => (f.unidade ? `${f.rotulo} (${f.unidade})` : f.rotulo)).join("; ")}{conf.faltam.length > 40 ? "…" : ""}</div>
            )}
          </div>
        )}
      </div>

      {secoes.map((s) => {
        const aberta = !!abertas[s.k];
        const falta = faltaNa(s.lista);
        return (
          <div key={s.k} data-vk-ficha-secao={s.k} style={card}>
            <button type="button" onClick={() => setAbertas((m) => ({ ...m, [s.k]: !m[s.k] }))}
              style={{ display: "flex", width: "100%", justifyContent: "space-between", alignItems: "center", gap: 8, background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: "inherit" }}>
              <span style={{ fontSize: 13.5, fontWeight: 700, color: "#111827", textAlign: "left" }}>{aberta ? "▾" : "▸"} {s.titulo}</span>
              <span style={{ fontSize: 11.5, color: falta ? "#b45309" : "#047857", whiteSpace: "nowrap" }}>{falta ? `faltam ${falta}` : "completo"}</span>
            </button>
            {aberta && <div style={{ ...grade, marginTop: 12 }}>{s.lista.filter((c) => fcCampoAparece(c.id, valorConj)).map((c) => campo(c, montado.conj[c.id], rasc.campos[c.id], mudaConj(c.id), ((sug.duvidas || {}).conj || {})[c.id]))}</div>}
          </div>
        );
      })}

      <div data-vk-ficha-unidades="1" style={card}>
        <div style={{ fontSize: 13.5, fontWeight: 700, color: "#111827", marginBottom: 4 }}>Unidades ({montado.unidades.length})</div>
        {montado.unidades.length === 0 && <div style={{ fontSize: 12.5, color: "#6b7280" }}>Sem unidades ainda: leia o projeto na aba Documentação ou crie os itens.</div>}
        {montado.unidades.map((u) => {
          const U = u.campos;
          const k = "u:" + u.chave;
          const aberta = !!abertas[k];
          const nome = (U.unidade_designacao && U.unidade_designacao.valor) || u.chave;
          const falta = conf.faltam.filter((f) => f.unidade === nome).length;
          return (
            <div key={u.chave} data-vk-ficha-unidade={u.chave} style={{ borderTop: "1px solid #f1f2f4", padding: "10px 0" }}>
              <button type="button" onClick={() => setAbertas((m) => ({ ...m, [k]: !m[k] }))}
                style={{ display: "flex", width: "100%", justifyContent: "space-between", gap: 8, alignItems: "baseline", flexWrap: "wrap", background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: "inherit", textAlign: "left" }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>{aberta ? "▾" : "▸"} {nome}</span>
                <span style={{ fontSize: 12, color: "#4b5563" }}>
                  {[U.unidade_area_total && `total ${fcFormatar(U.unidade_area_total.valor, "area_m2")} m²`, U.unidade_coeficiente && `fração ${fcFormatar(U.unidade_coeficiente.valor, "fracao")}`].filter(Boolean).join(" · ")}
                  {falta ? <span style={{ color: "#b45309" }}>{` · faltam ${falta}`}</span> : null}
                </span>
              </button>
              {aberta && <div style={{ ...grade, marginTop: 10 }}>{camposUnid.filter((c) => fcCampoDaUnidadeAparece(c.id, (id) => (U[id] ? U[id].valor : null))).map((c) => campo(c, U[c.id], (rasc.unidades[u.chave] || {})[c.id], mudaUnid(u.chave, c.id), (((sug.duvidas || {}).unidades || {})[u.chave] || {})[c.id]))}</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
