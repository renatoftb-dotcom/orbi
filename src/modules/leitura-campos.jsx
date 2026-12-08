// ═══════════════════════════════════════════════════════════════
// LEITURA DOS DOCUMENTOS POR CAMPOS (módulo de incorporação, fase 1)
// O projeto aprovado costuma ser uma prancha A0/A1 escaneada: uma imagem
// enorme, às vezes deitada. Mandada inteira, a IA a vê reduzida e não lê o
// carimbo. Aqui, no navegador:
//   1. tira a imagem de dentro do PDF (escaneado = um JPEG dentro do PDF);
//   2. manda uma miniatura → a IA diz a rotação e onde estão as regiões;
//   3. recorta cada região na resolução cheia, de pé, e manda os recortes,
//      o alvará e a matrícula com a lista fechada de campos;
//   4. grava a leitura no imóvel (valor, confiança e origem de cada campo).
// A ficha usa a leitura como sugestão; confiança baixa só depois de conferir.
// Nenhum script de terceiros: só canvas do próprio navegador.
// ═══════════════════════════════════════════════════════════════

// ── Leitura por campos: parte pura ─────────────────────────────
// onde procurar cada campo (vai para a IA junto com o rótulo)
const LC_ONDE = {
  cartorio_ri: "matrícula: cabeçalho do cartório", matricula_numero: "matrícula (número no alto) e alvará",
  descricao_terreno: "matrícula: o texto do imóvel, copiado letra a letra", endereco_imovel: "alvará, carimbo e matrícula",
  cep_imovel: "matrícula ou carimbo", cidade_uf: "matrícula", cadastro_municipal: "carimbo, alvará ou matrícula",
  area_terreno: "matrícula (confira com o carimbo e o quadro de áreas)", confrontacoes_terreno: "matrícula",
  construcao_averbada: "matrícula: há averbação (Av.) da construção desta edificação? sim ou nao",
  pessoa_fracao_titularidade: "matrícula: fração de cada titular, se houver mais de um",
  alvara_numero: "alvará: número, sem separador de milhar", alvara_data: "alvará: data em que foi dado/deferido",
  habite_se_numero: "habite-se, ocupe-se ou certificado de conclusão de obra, se vier: número e data", area_aprovada: "alvará e carimbo: área total a construir/aprovada",
  area_coberta_padrao: "carimbo ou quadro de áreas: área construída total (soma dos pavimentos)",
  area_descoberta_privativa: "quadro de áreas: área descoberta privativa somada", numero_pavimentos: "cortes e carimbo",
  numero_unidades: "alvará e implantação", destinacao_empreendimento: "alvará e carimbo: residencial, comercial, misto ou industrial",
  area_comum_real: "quadro de áreas: área de uso comum", vagas_total: "implantação: quantas vagas demarcadas",
  vagas_area_comum: "implantação: vagas demarcadas na área comum", vagas_acessorias_unidade: "implantação: vagas dentro da área privativa das unidades",
  confrontacoes_area_comum: "implantação: com o que a área comum confronta (via, lotes, unidades)",
  pessoa_nome: "carimbo (proprietário) e matrícula (titular atual)", pessoa_cpf_cnpj: "carimbo e matrícula",
  pessoa_tipo: "pessoa_fisica (CPF) ou pessoa_juridica (CNPJ)", rt_nome: "carimbo: responsável técnico",
  rt_registro: "carimbo: CAU ou CREA do responsável técnico", rt_rrt_art: "carimbo: número do RRT ou da ART",
  tem_forro: "cortes: há forro? sim ou nao", tem_escada: "cortes e plantas: há escada? sim ou nao", pe_direito_livre: "cortes: pé-direito",
  unidade_designacao: "implantação, plantas e quadro de áreas: nome de cada unidade", unidade_destinacao: "alvará e carimbo",
  unidade_area_coberta_padrao: "quadro de áreas e alvará: área construída da unidade", unidade_area_descoberta: "quadro de áreas: área descoberta privativa da unidade",
  unidade_composicao: "planta baixa da unidade: ambientes por pavimento (suíte só se a porta do banheiro abre no dormitório)",
  unidade_confrontacoes: "implantação: frente, laterais e fundos da unidade", unidade_tem_vaga: "implantação: a unidade tem vaga? sim ou nao",
  unidade_vaga_identificacao: "implantação: só o rótulo da vaga escrito na planta (ex.: VAGA 01), sem descrição nem medidas", unidade_vaga_largura: "implantação: largura da vaga (m)",
  unidade_vaga_comprimento: "implantação: comprimento da vaga (m)",
  pessoa_qualificacao: "contrato social, cartão CNPJ ou RG/CPF e certidão de casamento: a qualificação completa, como nas peças",
  pessoa_endereco: "cartão CNPJ (sede), comprovante/RG (residência) ou matrícula (a qualificação do adquirente no último registro de aquisição, ex.: R.10) ou escritura (a qualificação do comprador): o endereço completo, com rua, número, bairro, cidade/UF e CEP", pessoa_natureza_juridica: "contrato social, cartão CNPJ ou matrícula (a qualificação do adquirente no último registro de aquisição, ex.: R.10) ou escritura (a qualificação do comprador)",
  pessoa_nacionalidade: "documentos do titular pessoa física ou matrícula (a qualificação do adquirente no último registro de aquisição, ex.: R.10) ou escritura (a qualificação do comprador)", pessoa_estado_civil: "certidão de casamento, RG ou matrícula (a qualificação do adquirente no último registro de aquisição, ex.: R.10) ou escritura (a qualificação do comprador); com o regime e o cônjuge se casado", pessoa_regime_bens: "certidão de casamento ou matrícula (a qualificação do adquirente no último registro de aquisição, ex.: R.10) ou escritura (a qualificação do comprador)",
  pessoa_profissao: "documentos do titular pessoa física ou matrícula (a qualificação do adquirente no último registro de aquisição, ex.: R.10) ou escritura (a qualificação do comprador)", pessoa_rg: "RG ou CNH do titular, ou matrícula (a qualificação do adquirente no último registro de aquisição, ex.: R.10) ou escritura (a qualificação do comprador): número e órgão expedidor", pessoa_feminino: "documentos do titular ou matrícula (a qualificação do adquirente no último registro de aquisição, ex.: R.10) ou escritura (a qualificação do comprador): é mulher? sim ou nao (pelo nome e pelas concordâncias, ex.: brasileira, solteira)",
  conjuge_nome: "certidão de casamento ou matrícula (a qualificação do adquirente no último registro de aquisição, ex.: R.10) ou escritura (a qualificação do comprador)", conjuge_cpf: "documentos do cônjuge ou matrícula (a qualificação do adquirente no último registro de aquisição, ex.: R.10) ou escritura (a qualificação do comprador)", conjuge_rg: "documentos do cônjuge", conjuge_feminino: "certidão de casamento: o cônjuge é mulher? sim ou nao",
  representante_nome: "contrato social (administrador) ou procuração: quem assina", representante_cpf: "RG/CPF/CNH de quem assina",
  representante_residencia: "documentos de quem assina: residência e domicílio", rt_endereco: "RRT/ART: endereço do profissional",
  proprietarios_quantidade: "matrícula: quantos titulares do domínio", cno_numero: "CNO da obra (Receita Federal)",
  representante_nacionalidade: "documentos de quem assina: nacionalidade no gênero da pessoa (brasileira, brasileiro)",
  representante_cargo: "contrato social: cargo de quem assina, por extenso e em minúsculas (ex.: sócia única e administradora)",
  representante_feminino: "documentos de quem assina: é mulher? sim ou nao", pessoa_registro_junta: "contrato social ou cartão CNPJ: junta e NIRE (ex.: JUCESP sob o NIRE 00.000.000.000)",
  orgao_aprovador: "alvará: quem aprovou o projeto, só o órgão principal, sem a secretaria (ex.: Prefeitura Municipal de Cidade)",
  matricula_livro: "matrícula: número do livro (Registro Geral, em geral 2)",
  registro_aquisicao: "matrícula: o registro (R.n/matrícula) que transmitiu o imóvel ao titular atual e a data por extenso (ex.: R.3/12.345, de 07 de dezembro de 2023)",
  descricao_condominio: "projeto (implantação e plantas): um parágrafo que descreve o condomínio — quantas unidades e de que tipo, pavimentos de cada uma, os ambientes de cada pavimento (diga quais unidades diferem), as vagas e o acesso; frases completas, sem inventar",
  partes_comuns: "implantação e quadro de áreas: o que é de uso comum, numa frase que completa 'PARTES COMUNS, que serão, além daquelas definidas no artigo 3º da Lei nº 4.591/64:' — acessos, a área comum com o piso e a metragem, as vagas nela demarcadas (se houver), a infraestrutura externa; termine com 'e ainda tudo o mais que por sua natureza ou destino seja de uso e propriedade comum.' Só o que está desenhado ou escrito no projeto: 'entrada' ou 'acesso' é abertura, não portão — não cite portões, guaritas, interfones, lixeiras ou pavimentação que não estejam indicados; a calçada (passeio público) fica fora do lote e não é parte comum",
  md_incendio: "AVCB/CLCB ou projeto dos Bombeiros: as medidas de segurança contra incêndio exigidas (extintores, sinalização, iluminação de emergência, hidrantes, chuveiros automáticos, alarme), numa frase, sem número de processo",
  md_esquadrias: "tabela de esquadrias: as janelas e portas das unidades como a tabela indica (tipo, material, vidro, medidas); não inclua portões nem acessos do lote",
  md_areas_externas: "implantação: só o que está indicado nas áreas comuns descobertas (pisos, áreas permeáveis, muros); não deduza portões, guaritas ou equipamentos de 'entrada' ou 'acesso'; a calçada pública não entra",
  md_laje_piso: "cortes e memorial: laje entre pavimentos, se houver", md_escada: "cortes e memorial: estrutura e revestimento da escada, se houver",
  historico_vintenario_atos: "certidão vintenária e matrículas anteriores: um parágrafo por ato, em ordem cronológica, cobrindo pelo menos 20 anos, começando pela abertura da matrícula de origem; cada parágrafo começa 'Em DD.MM.AAAA, através do R.n/matrícula (ou Av.n/matrícula)' e resume o título, as partes com qualificação, o valor, guia, selo e protocolo, como na certidão; separe os parágrafos com uma linha em branco; não invente nada",
  certidao_vintenaria_ref: "certidão vintenária: complete a frase 'conforme Certidão de Filiação Vintenária expedida em …' com a data por extenso, o cartório e os protocolos (ex.: 15 de setembro de 2026 pelo Cartório de Registro de Imóveis de Cidade/UF, protocolo nº 000.000)",
  nome_empreendimento: "carimbo do projeto ou alvará: nome do condomínio/residencial/empreendimento, se constar (não invente)",
  area_comum_coberta: "quadro de áreas: área de uso comum COBERTA (construída); 0 se a área comum é só descoberta",
  area_coberta_terreo: "quadro de áreas: soma das áreas construídas do pavimento térreo de todas as unidades",
  area_coberta_superior: "quadro de áreas: soma das áreas construídas do pavimento superior de todas as unidades (vazio se térreas)",
  equipamentos_descricao: "memorial ou projeto: equipamentos (elevador, bombas, aquecimento); 'Não possui' se não houver",
};
// campos de documento do cliente que também se leem nos papéis
const LC_EXTRAS = ["nome_empreendimento", "alvara_numero", "alvara_data", "habite_se_numero", "pessoa_nome", "pessoa_cpf_cnpj", "pessoa_tipo", "rt_nome", "rt_registro", "rt_rrt_art",
  // dos documentos do titular, de quem assina e do RRT (quando vierem)
  "pessoa_qualificacao", "pessoa_endereco", "pessoa_natureza_juridica", "pessoa_nacionalidade", "pessoa_estado_civil", "pessoa_regime_bens", "pessoa_profissao", "pessoa_rg",
  "pessoa_feminino", "conjuge_nome", "conjuge_cpf", "conjuge_rg", "conjuge_feminino", "representante_nome", "representante_cpf", "representante_residencia", "rt_endereco",
  "proprietarios_quantidade", "cno_numero", "representante_nacionalidade", "representante_cargo", "representante_feminino", "pessoa_registro_junta", "orgao_aprovador",
  "historico_vintenario_atos", "certidao_vintenaria_ref"];
const LC_PULA = ["eh_incorporacao", "eh_instituicao", "tem_vagas", "pessoa_pj", "pessoa_pf", "prazo_carencia_existe", "tipo_servico", "unidade_indice"];
const lcDoc = (c) => ({ id: c.id, rotulo: c.rotulo, formato: c.formato, onde: LC_ONDE[c.id] || (c.origem === "matricula" ? "matrícula" : "prancha do projeto"),
  ...(Array.isArray(c.valores) ? { valores: c.valores } : {}) });
function lcCamposParaLer(modeloId) {
  return (typeof DC_CAMPOS !== "undefined" ? DC_CAMPOS : [])
    .filter((c) => c.tipos.includes(modeloId) && c.nivel !== "unidade" && !LC_PULA.includes(c.id)
      && (c.origem === "projeto" || c.origem === "matricula" || LC_EXTRAS.includes(c.id)))
    .map(lcDoc);
}
function lcCamposDaUnidade(modeloId) {
  return (typeof DC_CAMPOS !== "undefined" ? DC_CAMPOS : [])
    .filter((c) => c.tipos.includes(modeloId) && c.nivel === "unidade" && !LC_PULA.includes(c.id) && c.origem === "projeto")
    .map(lcDoc);
}
// A imagem de dentro de um PDF escaneado: o maior JPEG (stream que começa em
// FF D8 FF). Sem nenhum (PDF de desenho, vetorial) → null.
function lcJpegDoPdf(b) {
  if (!b || b.length < 16) return null;
  const n = b.length;
  const acha = (txt, de) => {
    const c0 = txt.charCodeAt(0);
    for (let i = de; i <= n - txt.length; i++) {
      if (b[i] !== c0) continue;
      let ok = true;
      for (let k = 1; k < txt.length; k++) if (b[i + k] !== txt.charCodeAt(k)) { ok = false; break; }
      if (ok) return i;
    }
    return -1;
  };
  let melhor = null;
  let i = 0;
  while (i < n) {
    const s = acha("stream", i);
    if (s < 0) break;
    let j = s + 6;
    if (b[j] === 0x0d) j++;
    if (b[j] === 0x0a) j++;
    const e = acha("endstream", j);
    if (b[j] === 0xff && b[j + 1] === 0xd8 && b[j + 2] === 0xff && e > j) {
      let fim = e;
      while (fim > j && (b[fim - 1] === 0x0a || b[fim - 1] === 0x0d || b[fim - 1] === 0x20)) fim--;
      if (!melhor || fim - j > melhor.fim - melhor.inicio) melhor = { inicio: j, fim };
    }
    i = e > 0 ? e + 9 : s + 6;
  }
  return melhor ? b.subarray(melhor.inicio, melhor.fim) : null;
}
// A caixa da região em pixels da imagem original, com folga
function lcCaixa(reg, W, H, folga) {
  const f = folga == null ? 0.03 : folga;
  const x0 = Math.max(0, (reg.x - f) * W), y0 = Math.max(0, (reg.y - f) * H);
  const x1 = Math.min(W, (reg.x + reg.w + f) * W), y1 = Math.min(H, (reg.y + reg.h + f) * H);
  return { sx: Math.round(x0), sy: Math.round(y0), sw: Math.max(1, Math.round(x1 - x0)), sh: Math.max(1, Math.round(y1 - y0)) };
}
// Região grande demais → pedaços com sobreposição (cada um vira uma imagem)
function lcPedacos(caixa, lim) {
  const L = lim || 2400;
  const nx = Math.max(1, Math.ceil(caixa.sw / L)), ny = Math.max(1, Math.ceil(caixa.sh / L));
  if (nx === 1 && ny === 1) return [caixa];
  const pw = caixa.sw / nx, ph = caixa.sh / ny, ox = nx > 1 ? pw * 0.08 : 0, oy = ny > 1 ? ph * 0.08 : 0;
  const out = [];
  for (let r = 0; r < ny; r++) for (let c = 0; c < nx; c++) {
    const sx = Math.max(caixa.sx, Math.round(caixa.sx + c * pw - ox)), sy = Math.max(caixa.sy, Math.round(caixa.sy + r * ph - oy));
    const ex = Math.min(caixa.sx + caixa.sw, Math.round(caixa.sx + (c + 1) * pw + ox)), ey = Math.min(caixa.sy + caixa.sh, Math.round(caixa.sy + (r + 1) * ph + oy));
    out.push({ sx, sy, sw: ex - sx, sh: ey - sy });
  }
  return out;
}
// A ordem do que vale mais para os campos; fachada e "outro" só se sobrar vaga
const LC_PRIORIDADE = { carimbo: 0, quadro_areas: 1, tabela: 2, implantacao: 3, planta_baixa: 4, corte: 5, situacao: 6, fachada: 7, outro: 8 };
// Os recortes a mandar: [{ caixa, legenda }], no máximo `max`
function lcRecortes(regioes, W, H, max) {
  const M = max || 22;
  const ordem = (regioes || []).slice().sort((a, b) => (LC_PRIORIDADE[a.tipo] ?? 9) - (LC_PRIORIDADE[b.tipo] ?? 9));
  const out = [];
  for (const r of ordem) {
    const ps = lcPedacos(lcCaixa(r, W, H));
    if (out.length + ps.length > M) { if (r.tipo === "fachada" || r.tipo === "outro") continue; if (out.length >= M) break; }
    const nome = { carimbo: "carimbo", quadro_areas: "quadro de áreas", tabela: "tabela", implantacao: "implantação", planta_baixa: "planta baixa",
      corte: "corte", situacao: "situação", fachada: "fachada", outro: "detalhe" }[r.tipo] || "detalhe";
    ps.slice(0, M - out.length).forEach((caixa, k) => out.push({ caixa,
      legenda: `${nome}${r.rotulo ? ` — ${r.rotulo}` : ""}${r.unidade ? ` (${r.unidade})` : ""}${ps.length > 1 ? ` · parte ${k + 1} de ${ps.length}` : ""}` }));
  }
  return out;
}
// A prancha inteira em pedaços (quando a IA não achou as regiões)
function lcGrade(W, H) {
  return lcPedacos({ sx: 0, sy: 0, sw: W, sh: H }, Math.max(W, H) / 3).map((caixa, k, l) => ({ caixa, legenda: `prancha · parte ${k + 1} de ${l.length}` }));
}
// ── Grade da prancha (como o agente do chat ampliava) ──
// Um retângulo na prancha DE PÉ (girada `rot` graus no sentido horário) →
// o mesmo retângulo na imagem como veio (W × H), para recortar.
function lcParaOriginal(r, W, H, rot) {
  if (rot === 90) return { sx: r.sy, sy: H - r.sx - r.sw, sw: r.sh, sh: r.sw };
  if (rot === 180) return { sx: W - r.sx - r.sw, sy: H - r.sy - r.sh, sw: r.sw, sh: r.sh };
  if (rot === 270) return { sx: W - r.sy - r.sh, sy: r.sx, sw: r.sh, sh: r.sw };
  return { sx: r.sx, sy: r.sy, sw: r.sw, sh: r.sh };
}
const lcColuna = (i) => (i < 26 ? String.fromCharCode(65 + i) : `${String.fromCharCode(64 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}`);
// Quadros A1, B1… (colunas da esquerda para a direita, linhas de cima para
// baixo, com a prancha de pé), cada um com até `lim` px na resolução cheia
function lcGradeGirada(W, H, rot, lim) {
  const L = lim || 1800;
  const deitado = rot === 90 || rot === 270;
  const Wr = deitado ? H : W, Hr = deitado ? W : H;
  const cols = Math.max(1, Math.ceil(Wr / L)), linhas = Math.max(1, Math.ceil(Hr / L));
  const pw = Wr / cols, ph = Hr / linhas, ox = pw * 0.04, oy = ph * 0.04;
  const quadros = [];
  for (let l = 0; l < linhas; l++) for (let c = 0; c < cols; c++) {
    const x0 = Math.max(0, Math.round(c * pw - ox)), y0 = Math.max(0, Math.round(l * ph - oy));
    const x1 = Math.min(Wr, Math.round((c + 1) * pw + ox)), y1 = Math.min(Hr, Math.round((l + 1) * ph + oy));
    const girada = { sx: x0, sy: y0, sw: x1 - x0, sh: y1 - y0 };
    quadros.push({ nome: `${lcColuna(c)}${l + 1}`, girada, caixa: lcParaOriginal(girada, W, H, rot) });
  }
  return { cols, linhas, Wr, Hr, pw, ph, quadros };
}
// As regiões que a IA achou na miniatura, nomeadas R1, R2… (sem pedaços:
// o detalhe fino vem dos quadros da grade)
function lcRegioesNomeadas(regioes, W, H, max) {
  const nomeT = { carimbo: "carimbo", quadro_areas: "quadro de áreas", tabela: "tabela", implantacao: "implantação", planta_baixa: "planta baixa",
    corte: "corte", situacao: "situação", fachada: "fachada", outro: "detalhe" };
  return (regioes || []).slice().sort((a, b) => (LC_PRIORIDADE[a.tipo] ?? 9) - (LC_PRIORIDADE[b.tipo] ?? 9)).slice(0, max || 12)
    .map((r, i) => ({ nome: `R${i + 1}`, caixa: lcCaixa(r, W, H), legenda: `${nomeT[r.tipo] || "detalhe"}${r.rotulo ? ` — ${r.rotulo}` : ""}${r.unidade ? ` (${r.unidade})` : ""}` }));
}
// Quantas leituras de cada confiança (para o resumo)
function lcResumo(leitura) {
  const L = leitura || {};
  const todos = [...(L.campos || []), ...((L.unidades || []).flatMap((u) => u.campos || []))];
  const r = { alta: 0, media: 0, baixa: 0, total: todos.length, unidades: (L.unidades || []).length };
  todos.forEach((x) => { if (r[x.confianca] != null) r[x.confianca]++; });
  return r;
}
// ── Leitura documento por documento (como o agente) ───────────
// Cada tipo de documento tem a sua leitura focada, todas ao mesmo tempo; o
// VICKE junta (cada dado da fonte que manda nele) e cruza os documentos —
// sem IA — achando as divergências que o cartório pega.
const LC_TIPOS_DOC = {
  projeto: { rotulo: "projeto aprovado (prancha com carimbo, quadro de áreas, plantas, implantação, cortes)", ids: ["pessoa_nome", "pessoa_cpf_cnpj", "pessoa_tipo", "rt_nome", "rt_registro", "rt_rrt_art",
    "nome_empreendimento", "alvara_numero", "endereco_imovel", "cadastro_municipal", "area_terreno"], projeto: true, unidades: true },
  // a matrícula qualifica o titular atual no último registro de aquisição (estado civil, profissão, endereço da época)
  matricula: { rotulo: "certidão de matrícula do Registro de Imóveis", ids: ["pessoa_nome", "pessoa_cpf_cnpj", "pessoa_tipo", "proprietarios_quantidade", "pessoa_fracao_titularidade",
    "pessoa_qualificacao", "pessoa_endereco", "pessoa_natureza_juridica", "pessoa_nacionalidade", "pessoa_estado_civil", "pessoa_regime_bens", "pessoa_profissao", "pessoa_rg", "pessoa_feminino", "conjuge_nome", "conjuge_cpf"], matricula: true },
  alvara: { rotulo: "alvará de construção (aprovação do projeto)", ids: ["alvara_numero", "alvara_data", "area_aprovada", "numero_unidades", "destinacao_empreendimento", "endereco_imovel", "cadastro_municipal",
    "pessoa_nome", "rt_nome", "rt_registro", "numero_pavimentos", "nome_empreendimento", "orgao_aprovador"], rapido: true,
    // o alvará costuma listar cada unidade com a área: serve quando a prancha não deixa ler
    unidadesIds: ["unidade_designacao", "unidade_area_coberta_padrao", "unidade_destinacao"] },
  rrt: { rotulo: "RRT/ART do responsável técnico", ids: ["rt_nome", "rt_registro", "rt_rrt_art", "rt_endereco"], rapido: true },
  titular: { rotulo: "documentos do titular e de quem assina (contrato social, cartão CNPJ, RG/CPF/CNH, certidão de casamento, procuração)", ids: ["pessoa_nome", "pessoa_cpf_cnpj", "pessoa_tipo",
    "pessoa_qualificacao", "pessoa_endereco", "pessoa_natureza_juridica", "pessoa_nacionalidade", "pessoa_estado_civil", "pessoa_regime_bens", "pessoa_profissao", "pessoa_rg", "pessoa_feminino",
    "conjuge_nome", "conjuge_cpf", "conjuge_rg", "conjuge_feminino", "representante_nome", "representante_cpf", "representante_residencia",
    "representante_nacionalidade", "representante_cargo", "representante_feminino", "pessoa_registro_junta"], rapido: true },
  habite: { rotulo: "habite-se, ocupe-se ou certificado de conclusão de obra", ids: ["habite_se_numero", "area_aprovada", "endereco_imovel"], rapido: true },
  cno: { rotulo: "CNO / CND da obra", ids: ["cno_numero"], rapido: true },
  // escritura: só a nota para o diagnóstico (os nomes ali são de titulares anteriores);
  // a vintenária dá o histórico dos títulos (a narrativa da peça)
  // da escritura vale só a qualificação do comprador (o titular atual); os vendedores são titulares anteriores
  escritura: { rotulo: "escritura de aquisição do terreno (titulares anteriores, cadeia dominial; o comprador é o titular atual)", ids: ["pessoa_qualificacao", "pessoa_endereco", "pessoa_natureza_juridica", "pessoa_nacionalidade", "pessoa_estado_civil", "pessoa_regime_bens", "pessoa_profissao", "pessoa_rg", "pessoa_feminino", "conjuge_nome", "conjuge_cpf"], rapido: true },
  // AVCB/CLCB: as medidas de segurança contra incêndio exigidas (vão para o memorial)
  avcb: { rotulo: "AVCB ou CLCB do Corpo de Bombeiros", ids: ["md_incendio"], rapido: true },
  vintenaria: { rotulo: "certidão vintenária / matrículas anteriores (cadeia dominial)", ids: ["historico_vintenario_atos", "certidao_vintenaria_ref"] },
};
// o documento do catálogo → o tipo da leitura
const LC_TIPO_DO_CATALOGO = { projeto_aprovado: "projeto", matricula_atualizada: "matricula", alvara_construcao: "alvara", art_rrt: "rrt", docs_titular_pj: "titular",
  docs_titular_pf: "titular", procuracao: "titular", habite_se: "habite", cnd_obra_rfb: "cno", titulo_aquisitivo: "escritura", certidao_filiacao_vintenaria: "vintenaria", avcb: "avcb" };
// de onde vale cada dado (o primeiro que tiver); o resto vai pela ordem padrão
const LC_ORDEM_PADRAO = ["titular", "rrt", "alvara", "matricula", "habite", "cno", "projeto", "escritura", "vintenaria"];
const LC_PREFERE = {
  matricula: ["area_terreno", "descricao_terreno", "confrontacoes_terreno", "cartorio_ri", "matricula_numero", "cep_imovel", "cidade_uf", "construcao_averbada", "proprietarios_quantidade", "pessoa_fracao_titularidade", "endereco_imovel"],
  alvara: ["alvara_numero", "alvara_data", "area_aprovada", "cadastro_municipal"],
  projeto: ["nome_empreendimento", "numero_unidades", "numero_pavimentos", "destinacao_empreendimento"],
  rrt: ["rt_nome", "rt_registro", "rt_rrt_art", "rt_endereco"],
};
// o que se compara entre documentos (identificadores e números; texto longo não)
const LC_CRUZAR = ["area_terreno", "area_aprovada", "alvara_numero", "alvara_data", "rt_registro", "rt_rrt_art", "rt_nome", "pessoa_cpf_cnpj", "pessoa_nome", "cadastro_municipal", "matricula_numero",
  "cep_imovel", "numero_unidades", "numero_pavimentos", "habite_se_numero"];
function lcOrdemDe(id) {
  const pri = Object.keys(LC_PREFERE).filter((t) => LC_PREFERE[t].includes(id));
  return [...pri, ...LC_ORDEM_PADRAO.filter((t) => !pri.includes(t))];
}
// os campos que cada tipo de documento lê (dentro do modelo do serviço)
function lcCamposDoTipo(tipo, modeloId) {
  const T = LC_TIPOS_DOC[tipo];
  if (!T) return { campos: [], camposDaUnidade: [] };
  const todos = lcCamposParaLer(modeloId);
  const origem = {}; (typeof DC_CAMPOS !== "undefined" ? DC_CAMPOS : []).forEach((c) => { origem[c.id] = c.origem; });
  const campos = todos.filter((c) => T.ids.includes(c.id) || (T.projeto && origem[c.id] === "projeto") || (T.matricula && origem[c.id] === "matricula"));
  const cu = T.unidades ? lcCamposDaUnidade(modeloId) : T.unidadesIds ? lcCamposDaUnidade(modeloId).filter((c) => T.unidadesIds.includes(c.id)) : [];
  return { campos, camposDaUnidade: cu };
}
const lcSemAc = (v) => String(v == null ? "" : v).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
function lcNormal(id, v) {
  const t = lcSemAc(v).trim();
  if (/cpf|cnpj|registro|rrt|numero|cep|cadastro|matricula_numero|habite/.test(id) && !/^pessoa_nome|rt_nome/.test(id)) { const d = t.replace(/[^0-9a-z]/g, ""); return d.replace(/^0+/, ""); }
  if (/area|unidades|pavimentos/.test(id)) { const n = Number(t.replace(/[^0-9,.-]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".")); return Number.isFinite(n) ? n.toFixed(2) : t; }
  if (/data/.test(id)) { const m = /(\d{1,2})\D(\d{1,2})\D(\d{2,4})/.exec(t); return m ? `${+m[1]}/${+m[2]}/${m[3].length === 2 ? "20" + m[3] : m[3]}` : t; }
  return t.replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
}
// leituras: [{ tipo, arquivos: [nomes], leitura: { campos, unidades, observacoes, diagnostico, pasta } }]
// → { campos, unidades, divergencias, notas, pasta }
function lcJuntarLeituras(leituras) {
  const L = (leituras || []).filter((x) => x && x.leitura);
  const porCampo = {};
  L.forEach((x) => (x.leitura.campos || []).forEach((c) => {
    if (!c || !c.id || !String(c.valor || "").trim()) return;
    (porCampo[c.id] = porCampo[c.id] || []).push({ ...c, tipo: x.tipo });
  }));
  const campos = Object.entries(porCampo).map(([id, lista]) => {
    const ordem = lcOrdemDe(id);
    const pos = (c) => { const i = ordem.indexOf(c.tipo); return i < 0 ? 99 : i; };
    const bons = lista.filter((c) => c.confianca !== "baixa");
    const escolhido = (bons.length ? bons : lista).slice().sort((a, b) => pos(a) - pos(b))[0];
    const outras = lista.filter((c) => c !== escolhido).map((c) => `${c.tipo}: ${c.valor}`);
    return { id, valor: escolhido.valor, confianca: escolhido.confianca, fonte: escolhido.tipo, imagem: 0,
      observacao: [escolhido.observacao, outras.length ? `também em ${outras.join("; ")}` : ""].filter(Boolean).join(" · ").slice(0, 300) };
  });
  const divergencias = [];
  Object.entries(porCampo).forEach(([id, lista]) => {
    if (!LC_CRUZAR.includes(id) || lista.length < 2) return;
    const vals = new Map();
    lista.forEach((c) => { const k = lcNormal(id, c.valor); if (!vals.has(k)) vals.set(k, []); vals.get(k).push(c); });
    if (vals.size > 1) divergencias.push({ campo: id, valores: [...vals.values()].map((cs) => ({ valor: cs[0].valor, fontes: cs.map((c) => c.tipo) })) });
  });
  // unidades: as do projeto; o que a prancha não deixou ler (ou leu com dúvida) vem do alvará
  const proj = L.find((x) => x.tipo === "projeto");
  const alv = L.find((x) => x.tipo === "alvara");
  const chaveU = (n) => { const m = String(n || "").match(/\d+/); return m ? String(parseInt(m[0], 10)) : lcSemAc(n).trim(); };
  const uP = (proj && proj.leitura.unidades) || [], uA = (alv && alv.leitura.unidades) || [];
  const base = uP.length ? uP : uA;
  const unidades = base.map((u, i) => {
    const outra = (base === uP ? uA : []).find((a) => chaveU(a.designacao) === chaveU(u.designacao)) || (uA.length === uP.length && base === uP ? uA[i] : null);
    if (!outra) return u;
    const cs = (u.campos || []).filter((c) => c && String(c.valor || "").trim());
    (outra.campos || []).forEach((c) => {
      const tem = cs.find((x) => x.id === c.id);
      if (!tem) cs.push({ ...c, fonte: "alvara", observacao: [c.observacao, "do alvará"].filter(Boolean).join(" · ") });
      else if (tem.confianca === "baixa" && c.confianca !== "baixa") cs[cs.indexOf(tem)] = { ...c, fonte: "alvara", observacao: [c.observacao, `do alvará (projeto: ${tem.valor})`].filter(Boolean).join(" · ") };
    });
    return { ...u, campos: cs };
  });
  const notas = L.map((x) => ({ tipo: x.tipo, arquivos: x.arquivos || [], nota: String(x.leitura.diagnostico || "").trim(), observacoes: String(x.leitura.observacoes || "").trim() }));
  const pasta = (proj && proj.leitura.pasta) || ((L.find((x) => x.leitura.pasta) || {}).leitura || {}).pasta || "";
  return { campos, unidades, divergencias, notas, pasta };
}
// ── Leitura por campos: fim da parte pura ──────────────────────

// Desenha um pedaço da imagem, de pé (rotação em graus, horário), no máximo `lim` px
async function lcRecorteEmJpeg(fonte, caixa, rotacao, lim) {
  const L = lim || 1568;
  const esc = Math.min(1, L / Math.max(caixa.sw, caixa.sh));
  const dw = Math.max(1, Math.round(caixa.sw * esc)), dh = Math.max(1, Math.round(caixa.sh * esc));
  const deitado = rotacao === 90 || rotacao === 270;
  const cv = document.createElement("canvas");
  cv.width = deitado ? dh : dw; cv.height = deitado ? dw : dh;
  const ctx = cv.getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cv.width, cv.height);
  if (rotacao === 90) { ctx.translate(cv.width, 0); ctx.rotate(Math.PI / 2); }
  else if (rotacao === 180) { ctx.translate(cv.width, cv.height); ctx.rotate(Math.PI); }
  else if (rotacao === 270) { ctx.translate(0, cv.height); ctx.rotate(-Math.PI / 2); }
  ctx.drawImage(fonte, caixa.sx, caixa.sy, caixa.sw, caixa.sh, 0, 0, dw, dh);
  return await new Promise((ok, falha) => cv.toBlob((b) => (b ? ok(b) : falha(new Error("Não consegui recortar a prancha."))), "image/jpeg", 0.86));
}

// A visão geral de pé, reduzida, com a grade e os nomes dos quadros por cima
async function lcVisaoComGrade(fonte, W, H, rot, grade, lim) {
  const L = lim || 1568;
  const esc = Math.min(1, L / Math.max(W, H));
  const deitado = rot === 90 || rot === 270;
  const dw = Math.max(1, Math.round(W * esc)), dh = Math.max(1, Math.round(H * esc));
  const cv = document.createElement("canvas");
  cv.width = deitado ? dh : dw; cv.height = deitado ? dw : dh;
  const ctx = cv.getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.save();
  if (rot === 90) { ctx.translate(cv.width, 0); ctx.rotate(Math.PI / 2); }
  else if (rot === 180) { ctx.translate(cv.width, cv.height); ctx.rotate(Math.PI); }
  else if (rot === 270) { ctx.translate(0, cv.height); ctx.rotate(-Math.PI / 2); }
  ctx.drawImage(fonte, 0, 0, W, H, 0, 0, dw, dh);
  ctx.restore();
  const ex = cv.width / grade.Wr, ey = cv.height / grade.Hr;
  ctx.strokeStyle = "rgba(220,38,38,0.85)"; ctx.lineWidth = 2;
  for (let c = 1; c < grade.cols; c++) { const x = Math.round(c * grade.pw * ex); ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, cv.height); ctx.stroke(); }
  for (let l = 1; l < grade.linhas; l++) { const y = Math.round(l * grade.ph * ey); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(cv.width, y); ctx.stroke(); }
  ctx.font = "bold 22px sans-serif"; ctx.textBaseline = "top";
  for (const q of grade.quadros) {
    const x = Math.round(q.girada.sx * ex) + 4, y = Math.round(q.girada.sy * ey) + 4;
    const w = ctx.measureText(q.nome).width + 10;
    ctx.fillStyle = "rgba(255,255,255,0.9)"; ctx.fillRect(x, y, w, 28);
    ctx.fillStyle = "#b91c1c"; ctx.fillText(q.nome, x + 5, y + 3);
  }
  return await new Promise((ok, falha) => cv.toBlob((b) => (b ? ok(b) : falha(new Error("Não consegui montar a visão geral."))), "image/jpeg", 0.86));
}

// Lê projeto, alvará e matrícula como no chat (visão geral com grade, a IA
// amplia o que precisa em rodadas) e grava a leitura no imóvel.
// arquivos: { projeto: File, alvara?: File, matricula?: File }
// aoEtapa(etapa, rodada): preparando · regioes · recortando · lendo · fila · gravando
// A prancha em grade (visão geral + quadros ampliados + regiões), para projeto
// grande demais para ir inteiro → { imagem, visao, imagens, regioes, rotacao, observacao }
async function lcGradeDoProjeto(p, etapa) {
  let imagem = null;
  if ((p.type === "application/pdf" || /\.pdf$/i.test(p.name || ""))) {
    const bytes = new Uint8Array(await p.arrayBuffer());
    const jpg = lcJpegDoPdf(bytes);
    if (jpg) imagem = new Blob([jpg], { type: "image/jpeg" });
  } else if (/^image\//.test(p.type)) imagem = p;
  const imagens = [];
  let visao = null;
  let regioes = [], rotacao = 0, observacao = "";
  if (imagem) {
    let bmp;
    try { bmp = await createImageBitmap(imagem); }
    catch (e) { throw new Error("A prancha é grande demais para abrir neste aparelho. Tente pelo computador."); }
    const W = bmp.width, H = bmp.height;
    const mini = await lcRecorteEmJpeg(bmp, { sx: 0, sy: 0, sw: W, sh: H }, 0, 1568);
    etapa("regioes");
    const rg = await api.ia.regioesDoProjeto(mini, (pr) => { if (pr && pr.etapa === "fila") etapa("fila"); });
    const R = (rg && rg.regioes) || {};
    regioes = R.regioes || []; rotacao = R.rotacao || 0; observacao = R.observacao || "";
    etapa("recortando");
    // como no chat: a visão geral com a grade, e o que a IA pode ampliar —
    // cada quadro da grade na resolução cheia e as regiões que ela achou
    const grade = lcGradeGirada(W, H, rotacao, 1800);
    visao = await lcVisaoComGrade(bmp, W, H, rotacao, grade, 1568);
    for (const q of grade.quadros) imagens.push({ nome: q.nome, blob: await lcRecorteEmJpeg(bmp, q.caixa, rotacao, 1600), legenda: `quadro ${q.nome} da grade` });
    for (const r of lcRegioesNomeadas(regioes, W, H, 12)) imagens.push({ nome: r.nome, blob: await lcRecorteEmJpeg(bmp, r.caixa, rotacao, 1600), legenda: r.legenda });
    if (bmp.close) bmp.close();
  }
  return { imagem, visao, imagens, regioes, rotacao, observacao };
}

// Como o agente do chat: os documentos inteiros (PDF) numa chamada só. A grade
// com ampliações em rodadas fica para projeto grande demais para ir inteiro.
const LC_MODO = "documentos";
const LC_MAX_DOC = 9.5 * 1024 * 1024;
async function lcLerDocumentos({ orc, alvo, arquivos, modeloId, unidadesEsperadas, aoEtapa, modo }) {
  const arq = arquivos || {};
  const etapa = (e, n) => { try { if (typeof aoEtapa === "function") aoEtapa(e, n); } catch (x) { /* só a tela */ } };
  if (!arq.projeto) throw new Error("Falta o projeto.");
  etapa("preparando");
  const p = arq.projeto;
  const inteiro = (modo || LC_MODO) === "documentos" && p.size <= LC_MAX_DOC;
  const { imagem, visao, imagens, regioes, rotacao, observacao } = inteiro ? { imagem: null, visao: null, imagens: [], regioes: [], rotacao: 0, observacao: "" } : await lcGradeDoProjeto(p, etapa);
  etapa("lendo");
  const r = await api.ia.lerCampos({
    visao, imagens, projeto: imagem ? null : p, alvara: arq.alvara || null, matricula: arq.matricula || null, outros: arq.outros || [],
    campos: lcCamposParaLer(modeloId), camposDaUnidade: lcCamposDaUnidade(modeloId), unidadesEsperadas,
  }, (pr) => { if (pr && pr.etapa === "fila") etapa("fila"); else etapa("lendo", pr && pr.etapa === "rodada" ? pr.itens : 0); });
  const leitura = (r && r.leitura) || { campos: [], unidades: [], observacoes: "" };
  const arquivosLidos = [...["projeto", "alvara", "matricula"].filter((k) => arq[k]).map((k) => ({ tipo: k, nome: arq[k].name })),
    ...(arq.outros || []).filter((o) => o && o.file).map((o) => ({ tipo: String(o.nome || "outro").toLowerCase(), nome: o.file.name }))];
  etapa("gravando");
  const g = await api.orcamentos.documentacao(orc.id, { acao: "gravarLeitura", alvo, leitura: { ...leitura, arquivos: arquivosLidos, regioes } });
  return { leitura, regioes, rotacao, observacao, arquivos: arquivosLidos, recortes: imagens.length, documentacao: g && g.documentacao };
}

// Lê os documentos da pasta, um tipo por chamada e todas ao mesmo tempo, junta,
// cruza e faz o diagnóstico sobre os fatos. docs: [{ tipo, file, legenda }]
// aoEtapa("lendo", { prontos, total }) · ("diagnostico") · ("gravando")
async function lcLerPasta({ orc, alvo, docs, modeloId, servico, aoEtapa, conferir }) {
  const etapa = (e, n) => { try { if (typeof aoEtapa === "function") aoEtapa(e, n); } catch (x) { /* só a tela */ } };
  const grupos = {};
  (docs || []).forEach((d) => { if (d && d.file && LC_TIPOS_DOC[d.tipo]) (grupos[d.tipo] = grupos[d.tipo] || []).push(d); });
  if (!grupos.projeto) throw new Error("Falta o projeto.");
  // o projeto (o mais demorado) sai primeiro
  const tipos = Object.keys(grupos).sort((a, b) => (a === "projeto" ? -1 : b === "projeto" ? 1 : a === "matricula" ? -1 : b === "matricula" ? 1 : 0));
  let prontos = 0;
  const total = tipos.length;
  etapa("lendo", { prontos, total });
  let regioes = [];
  const lerTipo = async (tipo) => {
    const T = LC_TIPOS_DOC[tipo];
    const ds = grupos[tipo].slice(0, 6);
    const { campos, camposDaUnidade } = lcCamposDoTipo(tipo, modeloId);
    const foco = `${T.rotulo} — ${ds.map((d) => d.file.name).join(", ")}`;
    const base = { campos, camposDaUnidade, foco, rapido: !!T.rapido, visao: null, imagens: [] };
    let args;
    if (tipo === "projeto") {
      // prancha escaneada: a página inteira chega reduzida e ilegível para a IA —
      // vai a visão geral com os quadros ampliados (o quadro de áreas, as plantas);
      // projeto vetorial vai inteiro
      const p = ds[0].file;
      const g = await lcGradeDoProjeto(p, () => {});
      if (g.imagem) { regioes = g.regioes || []; args = { ...base, visao: g.visao, imagens: g.imagens, foco: "" }; }
      else args = { ...base, projeto: p };
    } else if (tipo === "alvara") args = { ...base, alvara: ds[0].file, outros: ds.slice(1).map((d, i) => ({ file: d.file, nome: `ALVARA${i + 2}`, legenda: d.legenda || "" })) };
    else if (tipo === "matricula") args = { ...base, matricula: ds[0].file, outros: ds.slice(1).map((d, i) => ({ file: d.file, nome: `MATRICULA${i + 2}`, legenda: d.legenda || "" })) };
    else args = { ...base, outros: ds.map((d, i) => ({ file: d.file, nome: `${tipo.toUpperCase()}${ds.length > 1 ? i + 1 : ""}`, legenda: d.legenda || d.file.name })) };
    try {
      const r = await api.ia.lerCampos(args, () => {});
      return { tipo, arquivos: ds.map((d) => d.file.name), leitura: (r && r.leitura) || null };
    } catch (e) {
      return { tipo, arquivos: ds.map((d) => d.file.name), leitura: null, erro: (e && e.message) || "não consegui ler" };
    } finally { prontos++; etapa("lendo", { prontos, total }); }
  };
  const lidas = await Promise.all(tipos.map(lerTipo));
  const proj = lidas.find((x) => x.tipo === "projeto");
  if (!proj || !proj.leitura) throw new Error(`Não consegui ler o projeto${proj && proj.erro ? `: ${proj.erro}` : "."} Tente de novo.`);
  const J = lcJuntarLeituras(lidas);
  // o parecer sobre os fatos (rápido: sem imagem)
  etapa("diagnostico");
  let diag = { diagnostico: "", pasta: "", perguntas: [] };
  try {
    const rotulos = {}; (typeof DC_CAMPOS !== "undefined" ? DC_CAMPOS : []).forEach((c) => { rotulos[c.id] = c.rotulo; });
    const fatos = { porDocumento: J.notas, dados: J.campos.map((c) => ({ campo: rotulos[c.id] || c.id, valor: c.valor, fonte: c.fonte, confianca: c.confianca })),
      unidades: J.unidades.map((u) => ({ unidade: u.designacao, dados: (u.campos || []).map((c) => ({ campo: rotulos[c.id] || c.id, valor: c.valor, confianca: c.confianca })) })),
      falhas: lidas.filter((x) => !x.leitura).map((x) => ({ tipo: x.tipo, erro: x.erro })) };
    // a conferência do VICKE (regras em código) sobre o que acabou de ser lido: vai pronta para a IA explicar
    let achados = [];
    if (typeof conferir === "function") {
      const mapa = (lista) => Object.fromEntries((lista || []).map((c) => [c.id, { valor: c.valor, confianca: c.confianca }]));
      try { achados = conferir({ campos: mapa(J.campos), unidades: J.unidades.map((u) => ({ designacao: u.designacao, campos: mapa(u.campos) })) }) || []; } catch (e) { achados = []; }
    }
    const r = await api.ia.diagnostico({ fatos, divergencias: J.divergencias.map((d) => ({ campo: rotulos[d.campo] || d.campo, valores: d.valores })), achados, modeloId, servico });
    diag = (r && r.diagnostico) || diag;
  } catch (e) { diag = { diagnostico: J.notas.map((n) => n.nota && `${n.tipo}: ${n.nota}`).filter(Boolean).join("\n"), pasta: "", perguntas: [] }; }
  // as observações de cada leitura (parciais, de um documento só) vão para o diagnóstico; aqui fica só o que falhou
  const leitura = { campos: J.campos, unidades: J.unidades, observacoes: lidas.filter((x) => !x.leitura).map((x) => `Não li ${x.tipo}: ${x.erro}`).join(" · ").slice(0, 1900),
    diagnostico: [diag.diagnostico, diag.perguntas && diag.perguntas.length ? `Perguntas para o escritório:\n• ${diag.perguntas.join("\n• ")}` : ""].filter(Boolean).join("\n\n"),
    pasta: diag.pasta || J.pasta };
  const arquivosLidos = lidas.flatMap((x) => x.arquivos.map((nome) => ({ tipo: x.tipo, nome })));
  etapa("gravando");
  const g = await api.orcamentos.documentacao(orc.id, { acao: "gravarLeitura", alvo, leitura: { ...leitura, arquivos: arquivosLidos, regioes } });
  return { leitura, divergencias: J.divergencias, perguntas: diag.perguntas || [], lidas, documentacao: g && g.documentacao };
}

function LeituraDosDocumentos({ orc, alvo, nomeDoAlvo, modeloId, unidadesEsperadas, isMobile, onClose, aoGravado }) {
  const [arq, setArq] = useState({ projeto: null, alvara: null, matricula: null });
  const [etapa, setEtapa] = useState("");
  const [erro, setErro] = useState("");
  const [result, setResult] = useState(null);   // { leitura, regioes, rotacao, observacao, arquivos }
  const [rodada, setRodada] = useState(0);
  const refs = { projeto: useRef(null), alvara: useRef(null), matricula: useRef(null) };
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);
  const ocupado = !!etapa && etapa !== "pronto";
  const ACEITA = "application/pdf,image/jpeg,image/png,image/webp";
  const ETAPAS = { preparando: "Preparando a prancha…", regioes: "Achando o carimbo, os quadros e as plantas…", recortando: "Recortando as regiões…",
    lendo: "Analisando os documentos (como no chat: vê a prancha, amplia o que precisa e confere)…", gravando: "Gravando a leitura…", fila: "Na fila da IA…" };

  const ler = async () => {
    if (!arq.projeto || ocupado) return;
    setErro(""); setResult(null);
    try {
      const r = await lcLerDocumentos({ orc, alvo, arquivos: arq, modeloId, unidadesEsperadas,
        aoEtapa: (e, n) => { setEtapa(e); if (n) setRodada(n); } });
      if (typeof aoGravado === "function") aoGravado(r.documentacao);
      setResult(r);
      setEtapa("pronto");
    } catch (e) {
      setErro((e && e.message) || "Não consegui ler os documentos.");
      setEtapa("");
    }
  };
  // o resultado em JSON, para comparar com o gabarito do caso
  const baixar = () => {
    if (!result) return;
    const dados = { geradoEm: new Date().toISOString(), orcamento: orc && orc.id, alvo, imovel: nomeDoAlvo || "", modelo: modeloId,
      arquivos: result.arquivos, rotacao: result.rotacao, regioes: result.regioes, observacao: result.observacao, recortes: result.recortes, leitura: result.leitura };
    const blob = new Blob([JSON.stringify(dados, null, 1)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `leitura-${String(nomeDoAlvo || alvo).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "imovel"}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  const azul = typeof AZUL_VK !== "undefined" ? AZUL_VK : "#0474f4";
  const btn = { background: "#fff", color: "#111827", border: "1px solid rgba(38,36,33,0.18)", borderRadius: 8, height: 34, padding: "0 12px",
    fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" };
  const btnP = { ...btn, background: "#111827", color: "#fff", border: "none" };
  const rotulos = {}; (typeof DC_CAMPOS !== "undefined" ? DC_CAMPOS : []).forEach((c) => { rotulos[c.id] = c.rotulo; });
  const selo = (cf) => ({ alta: ["#047857", "#d1fae5", "alta"], media: ["#92400e", "#fef3c7", "média"], baixa: ["#b91c1c", "#fee2e2", "baixa"] }[cf] || ["#6b7280", "#f3f4f6", cf]);
  const linha = (x) => {
    const [cor, fundo, nome] = selo(x.confianca);
    return (
      <div key={x.id} data-vk-leitura-campo={x.id} style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "minmax(0,220px) minmax(0,1fr) auto", gap: isMobile ? 2 : 10, padding: "6px 0", borderTop: "1px solid #f1f5f9", fontSize: 12.5 }}>
        <span style={{ color: "#4b5563" }}>{rotulos[x.id] || x.id}</span>
        <span style={{ color: "#111827", overflowWrap: "anywhere" }}>{x.valor}{x.observacao ? <span style={{ display: "block", color: "#9ca3af", fontSize: 11.5 }}>{x.observacao}</span> : null}</span>
        <span style={{ justifySelf: isMobile ? "start" : "end", fontSize: 10.5, fontWeight: 700, color: cor, background: fundo, borderRadius: 999, padding: "1px 8px", height: "fit-content" }}>{nome}</span>
      </div>
    );
  };
  const slot = (k, rotulo, obrig) => (
    <div key={k} data-vk-leitura-slot={k} style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", border: "1px dashed rgba(38,36,33,0.22)", borderRadius: 10, padding: "8px 10px", background: "#fafafb" }}>
      <input ref={refs[k]} type="file" accept={ACEITA} style={{ display: "none" }} data-vk-leitura-input={k}
        onChange={(ev) => { const f = (ev.target.files || [])[0]; ev.target.value = ""; if (f) setArq((a) => ({ ...a, [k]: f })); }} />
      <span style={{ fontSize: 12.5, fontWeight: 600, color: "#111827", minWidth: 90 }}>{rotulo}{obrig ? " *" : ""}</span>
      <span style={{ flex: "1 1 160px", minWidth: 0, fontSize: 12.5, color: arq[k] ? "#111827" : "#9ca3af", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{arq[k] ? arq[k].name : "nenhum arquivo"}</span>
      <button type="button" style={{ ...btn, height: 30 }} disabled={ocupado} onClick={() => refs[k].current && refs[k].current.click()}>{arq[k] ? "Trocar" : "Escolher"}</button>
      {arq[k] && !obrig && <button type="button" style={{ background: "none", border: "none", color: "#9ca3af", cursor: "pointer", fontSize: 16 }} disabled={ocupado} aria-label="Tirar" onClick={() => setArq((a) => ({ ...a, [k]: null }))}>×</button>}
    </div>
  );
  const res = result ? lcResumo(result.leitura) : null;
  return (
    <div data-vk-leitura="1" style={{ position: "fixed", inset: 0, zIndex: 9999, background: "rgba(17,24,39,0.45)", display: "flex", alignItems: isMobile ? "stretch" : "flex-start",
      justifyContent: "center", padding: isMobile ? 0 : "24px 16px", overflowY: "auto" }}>
      <div style={{ background: "#fff", width: "100%", maxWidth: 760, borderRadius: isMobile ? 0 : 14, boxShadow: "0 20px 50px rgba(0,0,0,0.2)", fontFamily: "'Inter', system-ui, sans-serif",
        padding: isMobile ? 16 : 20, display: "grid", gap: 12, alignContent: "start", minHeight: isMobile ? "100%" : "auto", boxSizing: "border-box" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: "#111827" }}>Ler documentos com IA</div>
            <div style={{ fontSize: 12, color: "#6b7280", marginTop: 2 }}>{nomeDoAlvo ? `${nomeDoAlvo} · ` : ""}a IA extrai os dados; a ficha mostra a confiança de cada um para você conferir.</div>
          </div>
          <button type="button" data-vk-leitura-fechar="1" style={btn} disabled={ocupado} onClick={onClose}>{result ? "Fechar" : "Cancelar"}</button>
        </div>
        {!result && (
          <div style={{ display: "grid", gap: 8 }}>
            {slot("projeto", "Projeto", true)}
            {slot("alvara", "Alvará", false)}
            {slot("matricula", "Matrícula", false)}
            <div style={{ fontSize: 11.5, color: "#6b7280", lineHeight: 1.5 }}>O projeto pode ser o PDF da prancha escaneada ou uma imagem. Alvará e matrícula ajudam a conferir números e a descrição do terreno.</div>
          </div>
        )}
        {ocupado && <div data-vk-leitura-etapa={etapa} style={{ fontSize: 13, color: "#111827", background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: 10, padding: "10px 12px", lineHeight: 1.5 }}>
          {ETAPAS[etapa] || "Lendo…"}{etapa === "lendo" && rodada ? <span style={{ display: "block", fontSize: 12, color: "#4b5563" }}>{`Rodada ${rodada}${rodada > 1 ? " — ampliando o que pediu" : " — visão geral e documentos"}. Leva de 2 a 5 minutos.`}</span> : null}</div>}
        {erro && <div data-vk-leitura-erro="1" style={{ fontSize: 12.5, color: "#b91c1c" }}>{erro}</div>}
        {!result && (
          <div><button type="button" data-vk-leitura-ler="1" style={{ ...btnP, background: arq.projeto && !ocupado ? azul : "#93c5fd" }} disabled={!arq.projeto || ocupado} onClick={ler}>Ler documentos</button></div>
        )}
        {result && (
          <div data-vk-leitura-resultado="1" style={{ display: "grid", gap: 10 }}>
            <div style={{ fontSize: 13, color: "#111827", lineHeight: 1.5 }}>
              Leitura gravada: <b>{res.total}</b> dados ({res.alta} com confiança alta, {res.media} média, {res.baixa} baixa){res.unidades ? `, ${res.unidades} ${res.unidades === 1 ? "unidade" : "unidades"}` : ""}.
              {" "}Os de confiança baixa aparecem na ficha como dúvida, para você conferir.
            </div>
            {result.leitura.diagnostico && (
              <div data-vk-leitura-diagnostico="1" style={{ border: "1px solid #bfdbfe", background: "#f8fbff", borderRadius: 10, padding: "10px 12px" }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#111827", marginBottom: 6 }}>Diagnóstico</div>
                <div style={{ fontSize: 13, color: "#111827", lineHeight: 1.55, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{result.leitura.diagnostico}</div>
                <div style={{ fontSize: 11, color: "#6b7280", marginTop: 6 }}>Aponta o que corrigir ou conferir; não garante o registro.</div>
              </div>
            )}
            {(result.leitura.observacoes || result.observacao) && <div style={{ fontSize: 12.5, color: "#b45309", lineHeight: 1.5 }}>{[result.observacao, result.leitura.observacoes].filter(Boolean).join(" · ")}</div>}
            <div style={{ maxHeight: isMobile ? "none" : 420, overflowY: isMobile ? "visible" : "auto", border: "1px solid #e5e7eb", borderRadius: 10, padding: "4px 10px" }}>
              {(result.leitura.campos || []).map(linha)}
              {(result.leitura.unidades || []).map((u) => (
                <div key={u.designacao} data-vk-leitura-unidade={u.designacao} style={{ marginTop: 8 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: "#111827", paddingTop: 6 }}>{u.designacao}</div>
                  {(u.campos || []).map(linha)}
                </div>
              ))}
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" data-vk-leitura-baixar="1" style={btn} onClick={baixar}>Baixar leitura (JSON)</button>
              <button type="button" style={btnP} onClick={onClose}>Ir para a ficha</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
