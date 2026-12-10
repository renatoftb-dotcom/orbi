// ═══════════════════════════════════════════════════════════════
// ESPAÇO DOS IMÓVEIS (serviço de registro: instituição, incorporação…)
// Um lugar só para trabalhar: arrasta, cola ou escolhe os documentos e
// escreve o que precisa. A primeira mensagem já cria a pasta do imóvel
// (ou empreendimento) e tudo fica dentro dela: os arquivos vão para o
// documento certo do checklist, o diagnóstico lê projeto, alvará e
// matrícula, a IA preenche a ficha sozinha e as dúvidas se resolvem na
// conversa. Sem ficha e sem checklist para preencher à mão.
// Toda mudança vai pela rota da documentação (as mesmas regras de sempre).
// ═══════════════════════════════════════════════════════════════

// ── Espaço: parte pura ─────────────────────────────────────────
// o tipo do arquivo pelo nome → o documento do catálogo (a ordem importa:
// "RRT do projeto" é RRT, não projeto)
const EP_TIPOS = [
  { re: /\b(rrt|art)\b/, id: "art_rrt", curto: "RRT/ART" },
  { re: /habite|ocupe|conclusao de obra|certificado de conclusao|carta de habitacao/, id: "habite_se", curto: "Habite-se / Ocupe-se" },
  { re: /denominacao/, id: "certidao_denominacao", curto: "Certidão de denominação" },
  { re: /\bbci\b|cadastro imobiliario|boletim de cadastro/, id: "cadastro_imobiliario", curto: "Cadastro imobiliário" },
  { re: /licenca ambiental|cetesb|sedest|\biat\b/, id: "licenca_ambiental", curto: "Licença ambiental" },
  { re: /alvar/, id: "alvara_construcao", curto: "Alvará" },
  { re: /loteamento|matricula.?(mae|de origem)/, id: "matricula_mae_loteamento", curto: "Matrícula-mãe do loteamento" },
  { re: /matric/, id: "matricula_atualizada", curto: "Matrícula" },
  { re: /vintenari|filiacao/, id: "certidao_filiacao_vintenaria", curto: "Certidão vintenária" },
  { re: /escritura|traslado/, id: "titulo_aquisitivo", curto: "Escritura" },
  { re: /iptu/, id: "certidao_iptu", curto: "Certidão de IPTU" },
  { re: /venal/, id: "certidao_valor_venal", curto: "Valor venal" },
  { re: /numeracao|numero predial/, id: "certidao_numeracao_predial", curto: "Numeração predial" },
  { re: /\bcno\b|cnd.*obra|obra.*cnd/, id: "cnd_obra_rfb", curto: "CND de obra" },
  { re: /avcb|bombeiro/, id: "avcb", curto: "AVCB" },
  { re: /procura/, id: "procuracao", curto: "Procuração" },
  { re: /cnpj|contrato social|ctto social|estatuto|jucesp|junta comercial/, id: "docs_titular_pj", curto: "Documentos da empresa" },
  { re: /\b(cnh|rg|cpf)\b|casamento|nascimento|identidade|comprovante de (endereco|residencia)|comprovante endereco|conta de (luz|agua|energia)/, id: "docs_titular_pf", curto: "Documentos pessoais" },
  { re: /nbr|quadro de area|quadros de area/, id: "quadros_nbr_12721", curto: "Quadros NBR" },
  { re: /convenc/, id: "minuta_convencao", curto: "Convenção" },
  // o memorial que o cliente tem da aprovação do projeto (antes do memorial genérico)
  { re: /memorial.*(prefeitura|aprovad)|(prefeitura|aprovad).*memorial/, id: "memorial_descritivo_prefeitura", curto: "Memorial aprovado" },
  { re: /memorial/, id: "memorial_descritivo_geral", curto: "Memorial" },
  { re: /projeto|prancha|planta|implantacao|arquitet/, id: "projeto_aprovado", curto: "Projeto" },
];
const EP_LEITURA = { projeto: "projeto_aprovado", alvara: "alvara_construcao", matricula: "matricula_atualizada" };
const EP_OUTROS = "Outros documentos";
const epSemAcento = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const epNomeLimpo = (s) => epSemAcento(s).replace(/\.[a-z0-9]{2,4}$/, "").replace(/[^a-z0-9]+/g, " ").trim();
// { modeloId, nome, quem, fonte, obrigatorio, validadeDias, curto } — o documento do catálogo
function epClassificar(nomeArquivo) {
  const n = epNomeLimpo(nomeArquivo);
  const t = EP_TIPOS.find((x) => x.re.test(n));
  const cat = t && typeof DC_CATALOGO !== "undefined" ? DC_CATALOGO.find((d) => d.id === t.id) : null;
  if (!t || !cat) return { modeloId: "", nome: EP_OUTROS, quem: "cliente", fonte: "", obrigatorio: false, validadeDias: 0, curto: EP_OUTROS };
  return { modeloId: cat.id, nome: cat.nome, quem: cat.quem === "cliente" ? "cliente" : "escritorio", fonte: cat.quem === "cartorio_orgao" ? "cartorio" : "",
    obrigatorio: cat.obrigatorio !== false, validadeDias: cat.validadeDias || 0, curto: t.curto };
}
// o que a mensagem pede: diagnóstico, checklist, peças — ou conversa com a IA
function epIntencao(texto) {
  const t = epSemAcento(texto);
  if (!t.trim()) return "";
  if (/diagnost|analis|analise|\bleia\b|\bler\b.*(doc|projeto|prancha)|confer.*(projeto|document)/.test(t)) return "diagnostico";
  if (/check ?-?list|lista de doc|quais (os )?doc|montar (a )?lista/.test(t)) return "checklist";
  if (/quadros?( de areas?)?( da)? nbr|\bnbr\b|quadros? de areas?|planilha de areas?|12721|12\.721/.test(t)) return "quadros";
  if (/\bpecas\b|\bminutas?\b|gerar (os )?(documentos|requerimentos)/.test(t)) return "pecas";
  return "";
}
// A nota de devolução do cartório: pela mensagem ("nota de devolução",
// "o cartório exigiu…"), pelo nome do arquivo, ou pelo texto da nota colado
function epEhNota(texto, arquivos) {
  const t = epSemAcento(texto);
  if (/nota (de )?devolu|nota devolutiva|nota de exigenc|exigencias? do (cartorio|registro|ri)\b|cartorio (devolveu|exigiu|fez exigenc)|devolveu o titulo|titulo devolvido/.test(t)) return true;
  // o texto da nota colado inteiro: protocolo/prenotação e itens numerados
  if (t.length > 300 && /prenota|protocolo/.test(t) && /(^|\n)\s*(\d{1,2}|[a-h])[).\-–]\s/.test(t)) return true;
  return (arquivos || []).some((f) => /devolu|exigenc|nota devolutiva/.test(epSemAcento(f && f.name)));
}
// os arquivos para a leitura: o último de cada tipo (pelo documento ou pelo nome do arquivo)
function epArquivosParaLeitura(item) {
  const r = {};
  const quando = (a) => String((a && a.enviadoEm) || "");
  ((item && item.entradas) || []).forEach((e) => {
    (e.arquivos || []).forEach((a) => {
      const id = Object.values(EP_LEITURA).includes(e.modeloId) ? e.modeloId : epClassificar(a.nome).modeloId;
      const k = Object.keys(EP_LEITURA).find((x) => EP_LEITURA[x] === id);
      if (k && (!r[k] || quando(a) >= quando(r[k]))) r[k] = { url: a.url, nome: a.nome, enviadoEm: a.enviadoEm || "" };
    });
  });
  return r;
}
// o que já chegou e o que falta na pasta
function epResumo(item, leitura) {
  const es = (item && item.entradas) || [];
  const recebido = (e) => !!e.feito || (e.arquivos || []).length > 0;
  const arquivos = es.reduce((s, e) => s + (e.arquivos || []).length, 0);
  const doChecklist = es.filter((e) => e.modeloId && e.nome !== EP_OUTROS);
  return { arquivos, documentos: es.length, checklist: !!(item && item.modelo), total: es.length, recebidos: es.filter(recebido).length,
    diagnosticoEm: leitura && leitura.diagnostico ? String(leitura.em || "").slice(0, 10) : "", doChecklist: doChecklist.length };
}
function epFaltam(item) {
  const f = { cliente: [], cartorio: [], escritorio: [] };
  ((item && item.entradas) || []).forEach((e) => {
    if (e.feito || (e.arquivos || []).length) return;
    // o nome que já diz quando vale ("(se ainda não averbada)") não leva o "(se houver)"
    const nome = e.obrigatorio === false && !/\(se /.test(e.nome || "") ? `${e.nome} (se houver)` : e.nome;
    if (e.fonte === "cartorio") f.cartorio.push(nome); else if (e.quem === "cliente") f.cliente.push(nome); else f.escritorio.push(nome);
  });
  return f;
}
// os dados lidos com dúvida, para confirmar na conversa
function epDuvidas(leitura, rotulos) {
  const L = leitura || {}, R = rotulos || {};
  const lista = [];
  const poe = (x, unid) => { if (x && x.confianca === "baixa" && String(x.valor || "").trim()) lista.push(`${unid ? `${unid} — ` : ""}${R[x.id] || x.id}: ${x.valor}${x.observacao ? ` (${x.observacao})` : ""}`); };
  const campos = Array.isArray(L.campos) ? L.campos : Object.entries(L.campos || {}).map(([id, v]) => ({ id, ...v }));
  campos.forEach((x) => poe(x));
  (L.unidades || []).forEach((u) => { const cs = Array.isArray(u.campos) ? u.campos : Object.entries(u.campos || {}).map(([id, v]) => ({ id, ...v })); cs.forEach((x) => poe(x, u.designacao)); });
  return lista;
}
const epNomeProvisorio = (nome) => /^(imovel|pasta|empreendimento) \d+$|^nova pasta$/.test(epSemAcento(nome).trim());
function epNomeNovaPasta(existentes) {
  const usados = (existentes || []).map((n) => { const m = /^im[oó]vel (\d+)$/i.exec(String(n || "").trim()); return m ? Number(m[1]) : 0; });
  return `Imóvel ${Math.max(0, ...usados) + 1}`;
}
const epNovoId = () => "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const epTipoPeloNome = (nome) => (/\.pdf$/i.test(nome) ? "application/pdf" : /\.png$/i.test(nome) ? "image/png" : /\.webp$/i.test(nome) ? "image/webp" : "image/jpeg");
const epArquivoAceito = (f) => /^(application\/pdf|image\/(jpeg|png|webp))$/.test((f && f.type) || "") || /\.(pdf|jpe?g|png|webp)$/i.test((f && f.name) || "");
const EP_DIAG = "Diagnóstico\n";
// O que é preciso para elaborar as peças, como o agente de incorporação
// pede: os documentos (e o que cada um alimenta) e as decisões do cliente
const EP_PEDIDO_INI = "Para elaborar as peças";
const EP_PEDIDO_DOCS = [
  { chave: "matricula", ids: ["matricula_atualizada"], rotulo: "Matrícula atualizada, com negativa de ônus", para: "descrição do terreno, titulares e área" },
  { chave: "projeto", ids: ["projeto_aprovado"], rotulo: "Projeto aprovado, com o carimbo da Prefeitura", para: "áreas, unidades, plantas e vagas" },
  // instituição (obra pronta): o memorial da aprovação é a fonte do memorial de especificações
  { chave: "memorial_prefeitura", ids: ["memorial_descritivo_prefeitura"], rotulo: "Memorial descritivo aprovado na Prefeitura", para: "estrutura, cobertura e acabamentos do memorial de especificações", opcional: "se houver", modelos: ["instituicao"] },
  { chave: "alvara", ids: ["alvara_construcao"], rotulo: "Alvará de construção", para: "número, data e área aprovada", campos: ["alvara_numero", "alvara_data"] },
  { chave: "habite", ids: ["habite_se"], rotulo: "Habite-se", rotuloNaoRes: "Certificado de Conclusão de Obra (Ocupe-se)", para: "averbação da construção (no Paraná, Carta de Habitação)", modelos: ["instituicao"] },
  { chave: "cno", ids: ["cnd_obra_rfb"], rotulo: "CNO e CND da obra", para: "averbação da construção", modelos: ["instituicao"] },
  { chave: "rrt", ids: ["art_rrt"], rotulo: "RRT ou ART do responsável técnico", rotuloPorModelo: { instituicao: "RRT ou ART do responsável técnico (projeto e execução)" }, para: "nome, CAU/CREA e número do RRT nas peças", campos: ["rt_nome", "rt_registro", "rt_rrt_art"] },
  { chave: "titular", ids: ["docs_titular_pj", "docs_titular_pf"], rotulo: "Documentos do titular e de quem assina", para: "qualificação nas peças",
    detalhe: "empresa: contrato social com a última alteração, cartão CNPJ atual e RG/CPF do administrador; pessoa física: RG/CPF, certidão de casamento e comprovante de endereço atual; empresa no Paraná: certidão simplificada da Junta Comercial (até 30 dias)" },
  { chave: "escritura", ids: ["titulo_aquisitivo"], rotulo: "Escritura de aquisição do terreno", para: "título de propriedade e histórico vintenário", campos: ["registro_aquisicao"], modelos: ["incorporacao"], noProtocolo: "art. 32, alínea a" },
  // instituição (obra pronta): a matrícula atualizada basta; a escritura ajuda se a matrícula for antiga
  { chave: "escritura", ids: ["titulo_aquisitivo"], rotulo: "Escritura de aquisição do terreno", para: "título de propriedade", opcional: "na instituição, a matrícula basta", modelos: ["instituicao"] },
  // SP: emolumentos da especificação sobre terreno + custo global; a averbação da construção pede IPTU e valor venal
  { chave: "valor_venal", ids: ["certidao_valor_venal", "certidao_iptu"], rotulo: "Certidões de valor venal e negativa de IPTU", para: "base dos emolumentos e averbação da construção", modelos: ["instituicao"] },
  // Paraná: o que os cartórios pedem a mais
  { chave: "denominacao", ids: ["certidao_denominacao"], rotulo: "Certidão de inexistência de denominação do condomínio", para: "dos Registros de Imóveis da comarca", opcional: "exigida no Paraná", modelos: ["instituicao"] },
  { chave: "bci", ids: ["cadastro_imobiliario"], rotulo: "Boletim de cadastro imobiliário (BCI)", para: "cadastro do imóvel na Prefeitura", opcional: "exigido no Paraná", modelos: ["instituicao"] },
  { chave: "ambiental", ids: ["licenca_ambiental"], rotulo: "Licença ambiental", para: "quando a atividade ou o município exigir", opcional: "no Paraná, se exigida", modelos: ["instituicao"] },
  // a incorporação leva o histórico vintenário no pacote (peça 09): a certidão é necessária
  { chave: "vintenaria", ids: ["certidao_filiacao_vintenaria"], rotulo: "Certidão de filiação vintenária", para: "histórico vintenário dos títulos de domínio", modelos: ["incorporacao"], campos: ["historico_vintenario_atos", "certidao_vintenaria_ref"], noProtocolo: "art. 32, alínea c" },
  // instituição: sem vintenária — a lei não pede (art. 32 'c' é da incorporação); o domínio se prova pela matrícula
  { chave: "procuracao", ids: ["procuracao"], rotulo: "Procuração", para: "quando alguém assina por procuração", opcional: "se houver" },
];
// [campo(s), texto, "cliente" quando é o proprietário quem define — vai na lista exportada]
const EP_NOME_USO = [["nome_empreendimento", "destinacao_usos"], "Nome do condomínio e especificação de uso: destinação (residencial, comercial, misto…) e os usos permitidos nas unidades", "cliente"];
const EP_PERGUNTAS = {
  incorporacao: [
    EP_NOME_USO,
    ["regime_construcao", "Regime de construção: empreitada ou administração?", "cliente"],
    ["tem_patrimonio_afetacao", "Vai submeter ao patrimônio de afetação?", "cliente"],
    ["tem_permuta", "Alguma unidade será dada em pagamento do terreno (permuta)?", "cliente"],
    ["padrao_acabamento", "Padrão de acabamento: baixo, normal ou alto?"],
    ["projeto_padrao_nbr", "Projeto-padrão da NBR 12721 adotado?"],
    ["cub_valor", "CUB do mês: sindicato, mês de referência e valor por m²?"],
  ],
  // a forma do instrumento o escritório decide (fica nos dados das peças, não vai para o cliente)
  instituicao: [EP_NOME_USO, ["forma_instrumento", "O instrumento será por escritura pública ou instrumento particular?"]],
};
// os nomes dos documentos extras na leitura (a IA pede de novo por esse nome)
const EP_NOME_LEITURA = { art_rrt: "RRT", docs_titular_pj: "TITULAR", docs_titular_pf: "PESSOA", procuracao: "PROCURACAO", habite_se: "HABITESE",
  cnd_obra_rfb: "CNO", titulo_aquisitivo: "ESCRITURA", certidao_filiacao_vintenaria: "VINTENARIA", avcb: "AVCB" };
const epTem = (v) => v != null && String(v).trim() !== "";
function epIdDoArquivo(e, a) {
  const pelo = epClassificar(a && a.nome).modeloId;
  return e && e.modeloId && e.modeloId !== "" ? e.modeloId : pelo;
}
// { docs: [{ ...slot, ok, suprido }], perguntas: [{ campo, texto, ok }], faltamDocs, avisos, faltamPerguntas }
// o que libera as peças é ter as informações: um documento que não veio, mas cujos dados (campos) já estão
// na pasta (ex.: o registro de aquisição na matrícula), fica só como aviso — o cartório pode exigir no protocolo
// conj: os valores da ficha montada ({ campo: { valor } } ou { campo: valor })
function epPedidoParaPecas(item, modelo, conj) {
  const es = (item && item.entradas) || [];
  const recebidos = new Set();
  es.forEach((e) => (e.arquivos || []).forEach((a) => { recebidos.add(epIdDoArquivo(e, a)); recebidos.add(epClassificar(a.nome).modeloId); }));
  const C = conj || {};
  const valor = (k) => (C[k] && typeof C[k] === "object" && "valor" in C[k] ? C[k].valor : C[k]);
  const dest = String(valor("destinacao_empreendimento") || ""), usos = String(valor("destinacao_usos") || "");
  const naoResidencial = valor("tipo_edificacao") === "galpoes" || /comerc|industr|misto|armaz/.test(dest + " " + usos);
  const docs = EP_PEDIDO_DOCS.filter((d) => (!d.modelos || d.modelos.includes(modelo)) && (!d.soNaoResidencial || naoResidencial)).map((d0) => {
    const d = naoResidencial && d0.rotuloNaoRes ? { ...d0, rotulo: d0.rotuloNaoRes } : d0.rotuloPorModelo && d0.rotuloPorModelo[modelo] ? { ...d0, rotulo: d0.rotuloPorModelo[modelo] } : d0;
    const ok = d.ids.some((id) => recebidos.has(id));
    return { ...d, ok, suprido: !ok && !!(d.campos && d.campos.length) && d.campos.every((k) => epTem(valor(k))) };
  });
  const perguntas = (EP_PERGUNTAS[modelo] || []).map(([campos, texto, quem]) => {
    const l = Array.isArray(campos) ? campos : [campos];
    // o que o proprietário define só conta quando foi confirmado (digitado ou dito na conversa):
    // sugestão do VICKE (pelo título da pasta, lida do projeto) não marca
    const confirmado = (k) => (C[k] && typeof C[k] === "object" && "valor" in C[k] ? (!C[k].fonte || C[k].fonte === "voce") && epTem(C[k].valor) : epTem(C[k]));
    return { campo: l[0], campos: l, texto, cliente: quem === "cliente", ok: l.every((k) => (quem === "cliente" ? confirmado(k) : epTem(valor(k)))) };
  });
  return { docs, perguntas, faltamDocs: docs.filter((d) => !d.ok && !d.opcional && !d.suprido), avisos: docs.filter((d) => d.suprido), faltamPerguntas: perguntas.filter((p) => !p.ok) };
}
// "Gerar peças" com documento faltando: em vez de gerar, pede só os documentos que faltam
// O documento que o cartório exige no pacote (escritura e vintenária na
// incorporação — foram duas exigências reais): os dados nas peças não o
// substituem. Não impede gerar as peças, mas bloqueia o protocolo.
const epTextoDosAvisos = (ped) => {
  const av = (ped && ped.avisos) || [];
  const prot = av.filter((d) => d.noProtocolo), outros = av.filter((d) => !d.noProtocolo);
  return [prot.length ? `Antes de protocolar, junte: ${prot.map((d) => `${d.rotulo.toLowerCase()} (${d.noProtocolo})`).join("; ")}. O cartório exige o documento no pacote; os dados nas peças não o substituem.` : "",
    outros.length ? `Não recebi: ${outros.map((d) => d.rotulo.toLowerCase()).join("; ")}. Os dados já estão nos documentos da pasta, então não impede as peças — mas o cartório pode exigir no protocolo.` : ""].filter(Boolean).join("\n\n");
};
// Os documentos como achados da conferência (para o diagnóstico): o que falta
// para as peças e o que o cartório exige no pacote bloqueiam; o resto alerta.
function epAchadosDosDocumentos(ped) {
  if (!ped) return [];
  return [...(ped.faltamDocs || []).map((d) => ({ regra: "documento_obrigatorio", gravidade: "bloqueia", mensagem: `Falta o documento: ${d.rotulo} (${d.para}).` })),
    ...(ped.avisos || []).map((d) => (d.noProtocolo
      ? { regra: "documento_obrigatorio", gravidade: "bloqueia", mensagem: `Falta no pacote: ${d.rotulo} (${d.noProtocolo}). Os dados já estão na pasta, mas o cartório exige o documento.` }
      : { regra: "documento_recomendado", gravidade: "alerta", mensagem: `Não recebi: ${d.rotulo}. O cartório pode exigir no protocolo.` }))];
}
function epTextoDoPedido(nomeServico, ped) {
  const faltam = ped.docs.filter((d) => !d.ok && !d.suprido);
  const tem = ped.docs.filter((d) => d.ok);
  const linhas = faltam.map((d, i) => `${i + 1}. ${d.rotulo}${d.opcional ? ` (${d.opcional})` : ""} — ${d.para}${d.detalhe ? `. ${d.detalhe[0].toUpperCase()}${d.detalhe.slice(1)}` : ""}`);
  return [`${EP_PEDIDO_INI}${nomeServico ? ` da ${String(nomeServico).toLowerCase()}` : ""}, ainda preciso destes documentos. Pode arrastar todos de uma vez aqui, que eu coloco cada um no lugar:`,
    linhas.join("\n"),
    tem.length ? `Já recebi: ${tem.map((d) => d.rotulo.toLowerCase()).join("; ")}.` : "",
    epTextoDosAvisos(ped),
    "Assim que chegarem os obrigatórios, eu gero as peças."].filter(Boolean).join("\n\n");
}
function epTextoDoQueFalta(ped) {
  if (!ped) return "";
  if (!ped.faltamDocs.length) return [(ped.avisos || []).length ? "Já tenho tudo o que preciso para as peças. É só pedir para gerar." : "Já tenho todos os documentos para as peças. É só pedir para gerar.", epTextoDosAvisos(ped)].filter(Boolean).join("\n\n");
  return `Ainda faltam para as peças:\n• ${ped.faltamDocs.map((d) => d.rotulo).join("\n• ")}`;
}
// os documentos extras para a leitura (RRT, titular, escritura…): os mais úteis primeiro, até 8 e ~12 MB
function epOutrosParaLeitura(item, limiteBytes) {
  const ordem = ["art_rrt", "docs_titular_pj", "docs_titular_pf", "procuracao", "habite_se", "cnd_obra_rfb", "titulo_aquisitivo", "certidao_filiacao_vintenaria", "avcb"];
  const lista = [];
  ((item && item.entradas) || []).forEach((e) => (e.arquivos || []).forEach((a) => {
    const id = epIdDoArquivo(e, a);
    if (ordem.includes(id)) lista.push({ id, url: a.url, nome: a.nome, bytes: Number(a.bytes) || 0, enviadoEm: a.enviadoEm || "" });
  }));
  lista.sort((x, y) => (ordem.indexOf(x.id) - ordem.indexOf(y.id)) || String(y.enviadoEm).localeCompare(String(x.enviadoEm)));
  const lim = limiteBytes || 12 * 1024 * 1024;
  const out = []; let total = 0; const cont = {};
  for (const x of lista) {
    if (out.length >= 8 || total + x.bytes > lim) continue;
    total += x.bytes;
    cont[x.id] = (cont[x.id] || 0) + 1;
    const cat = typeof DC_CATALOGO !== "undefined" ? DC_CATALOGO.find((d) => d.id === x.id) : null;
    out.push({ ...x, rotulo: `${EP_NOME_LEITURA[x.id]}${cont[x.id] > 1 ? cont[x.id] : ""}`, legenda: `${cat ? cat.nome : x.id} (${x.nome})` });
  }
  return out;
}
// Precisa ler (de novo) os documentos? Sem leitura, ou com arquivo novo depois dela
function epPrecisaLer(item, leitura) {
  if (!leitura || !leitura.em) return true;
  const em = String(leitura.em);
  return ((item && item.entradas) || []).some((e) => (e.arquivos || []).some((a) => String(a.enviadoEm || "") > em));
}
// O que falta para as peças, separado: o que os documentos deveriam trazer e
// as decisões do escritório (que não estão em documento nenhum)
function epSepararFaltas(faltam, campos) {
  const org = {}; (campos || []).forEach((c) => { org[c.id] = c.origem; });
  const grupos = new Map();
  (faltam || []).forEach((x) => { const g = grupos.get(x.id) || { id: x.id, rotulo: x.rotulo, unidades: [] }; if (x.unidade) g.unidades.push(x.unidade); grupos.set(x.id, g); });
  const txt = (g) => (g.unidades.length ? `${g.rotulo} (${g.unidades.length > 3 ? `${g.unidades.length} unidades` : g.unidades.join(", ")})` : g.rotulo);
  const doc = [], resp = [];
  for (const g of grupos.values()) (org[g.id] === "escritorio" ? resp : doc).push(txt(g));
  return { doc, resp };
}
// Os documentos da pasta para a leitura, pelo tipo: o projeto, o alvará e a
// matrícula mais recentes e, dos demais, até alguns arquivos de cada tipo
const EP_TIPO_LEITURA = { projeto_aprovado: "projeto", matricula_atualizada: "matricula", alvara_construcao: "alvara", art_rrt: "rrt", docs_titular_pj: "titular",
  docs_titular_pf: "titular", procuracao: "titular", habite_se: "habite", cnd_obra_rfb: "cno", titulo_aquisitivo: "escritura", certidao_filiacao_vintenaria: "vintenaria", avcb: "avcb" };
const EP_MAX_POR_TIPO = { projeto: 1, alvara: 1, matricula: 3, rrt: 3, titular: 6, habite: 1, cno: 2, escritura: 2, vintenaria: 3, avcb: 1 };
function epDocsParaLeitura(item, limiteBytes) {
  const lim = limiteBytes || 9.5 * 1024 * 1024;
  const todos = [];
  ((item && item.entradas) || []).forEach((e) => (e.arquivos || []).forEach((a) => {
    const tipo = EP_TIPO_LEITURA[epIdDoArquivo(e, a)];
    if (tipo) todos.push({ tipo, url: a.url, nome: a.nome, bytes: Number(a.bytes) || 0, enviadoEm: a.enviadoEm || "", legenda: `${e.nome || ""} (${a.nome})` });
  }));
  todos.sort((x, y) => String(y.enviadoEm).localeCompare(String(x.enviadoEm)));
  const out = [], usados = {};
  for (const d of todos) {
    const u = usados[d.tipo] || { n: 0, bytes: 0 };
    if (u.n >= (EP_MAX_POR_TIPO[d.tipo] || 1)) continue;
    if (u.n > 0 && u.bytes + d.bytes > lim) continue;
    usados[d.tipo] = { n: u.n + 1, bytes: u.bytes + d.bytes };
    out.push(d);
  }
  return out;
}
// Arquivo acima de 10 MB (a certidão escaneada de 20 páginas, o projeto em alta)
// não passa no envio nem na leitura: o VICKE reduz antes — refaz as páginas em
// JPEG, do mais nítido ao mais leve, até caber. O projeto fica colorido e mais
// nítido (as cotas e as portas precisam ser lidas).
const EP_LIMITE_ARQUIVO = 10 * 1024 * 1024;
const EP_ALVO_ARQUIVO = 9.3 * 1024 * 1024;
function epPrecisaReduzir(f) {
  if (!f || !(f.size > EP_LIMITE_ARQUIVO)) return false;
  return /pdf$/i.test(f.type || "") || /\.pdf$/i.test(f.name || "") || /^image\/(jpeg|png|webp)$/i.test(f.type || "");
}
// [lado maior da página em px, qualidade do JPEG, colorido]
function epPassosDeReducao(ehProjeto) {
  return ehProjeto ? [[7000, 0.8, true], [5600, 0.72, true], [4600, 0.66, true], [3800, 0.6, true]]
    : [[2200, 0.75, false], [1800, 0.68, false], [1500, 0.6, false], [1200, 0.55, false]];
}
function epTamanho(bytes) { return `${(Number(bytes) / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`; }
// A lista de documentos para mandar por fora (WhatsApp, e-mail, PDF): tudo
// o que as peças pedem e alguém tem de providenciar — o proprietário ou o
// cartório/Prefeitura. O que o escritório produz fica de fora.
// ped: epPedidoParaPecas · modelo: "instituicao" | "incorporacao"
function epListaParaExportar(item, ped, modelo, servicoNome) {
  const it = item || {};
  const cat = typeof DC_CATALOGO !== "undefined" ? DC_CATALOGO : [];
  const quemDe = (id) => { const c = cat.find((x) => x.id === id); return c ? c.quem : "cliente"; };
  const recebidos = new Set();
  (it.entradas || []).forEach((e) => (e.arquivos || []).forEach((a) => { recebidos.add(epIdDoArquivo(e, a)); recebidos.add(epClassificar(a.nome).modeloId); }));
  const grupos = { cliente: [], cartorio_orgao: [] };
  const cobertos = new Set();
  ((ped && ped.docs) || []).forEach((d) => {
    d.ids.forEach((id) => cobertos.add(id));
    const g = quemDe(d.ids[0]) === "cartorio_orgao" ? "cartorio_orgao" : "cliente";
    grupos[g].push({ nome: d.rotulo, nota: d.opcional || "", para: d.detalhe || d.para || "", ok: !!d.ok });
  });
  // o que o catálogo do serviço pede e o quadro "para elaborar" não mostra
  const doModelo = typeof dcDocsDoModelo === "function" && modelo ? dcDocsDoModelo(modelo) : { gerais: [], porUnidade: [] };
  [...doModelo.gerais, ...doModelo.porUnidade].forEach((d) => {
    const q = quemDe(d.modeloId);
    if (q === "escritorio" || cobertos.has(d.modeloId)) return;
    cobertos.add(d.modeloId);
    grupos[q === "cartorio_orgao" ? "cartorio_orgao" : "cliente"].push({ nome: d.nome.replace(/\s*\((se [^)]*)\)\s*$/, ""), nota: d.obrigatorio ? (/\((se [^)]*)\)\s*$/.exec(d.nome) || [])[1] || "" : ((/\((se [^)]*)\)\s*$/.exec(d.nome) || [])[1] || "se houver"), para: d.para || "", ok: recebidos.has(d.modeloId) });
  });
  // o que o proprietário define (nome e uso do condomínio, forma do instrumento…)
  const infos = ((ped && ped.perguntas) || []).filter((p) => p.cliente).map((p) => ({ nome: p.texto, nota: "", para: "", ok: !!p.ok }));
  const titulo = `Documentos e informações para ${servicoNome ? servicoNome.toLowerCase() : "o serviço"}${it.nome ? " — " + it.nome : ""}`;
  return { titulo, grupos: [
    { titulo: "Informações que o proprietário define", itens: infos },
    { titulo: "Documentos com o proprietário", itens: grupos.cliente },
    { titulo: "Documentos no cartório de registro de imóveis ou na Prefeitura", itens: grupos.cartorio_orgao },
  ].filter((g) => g.itens.length) };
}
function epTextoDaLista(lista, dataBR) {
  const L = lista || { titulo: "", grupos: [] };
  const linhas = [L.titulo + (dataBR ? ` (${dataBR})` : ""), ""];
  L.grupos.forEach((g) => {
    linhas.push(g.titulo + ":");
    g.itens.forEach((i) => linhas.push(`${i.ok ? "✓" : "☐"} ${i.nome}${i.nota ? ` (${i.nota})` : ""}${i.para ? ` — ${i.para}` : ""}`));
    linhas.push("");
  });
  if (L.grupos.some((g) => g.itens.some((i) => i.ok))) linhas.push("✓ = já recebido ou definido");
  return linhas.join("\n").trim();
}
// ── Espaço: fim da parte pura ──────────────────────────────────

async function epCanvasEmJpeg(cv, qualidade, colorido) {
  let fonte = cv;
  if (!colorido) {
    const cinza = document.createElement("canvas");
    cinza.width = cv.width; cinza.height = cv.height;
    const g = cinza.getContext("2d");
    g.filter = "grayscale(1)";
    g.drawImage(cv, 0, 0);
    fonte = cinza;
  }
  return await new Promise((ok) => fonte.toBlob((b) => ok(b), "image/jpeg", qualidade));
}
async function epPdfReduzido(file, lado, qualidade, colorido) {
  if (typeof window === "undefined" || !window.pdfjsLib) throw new Error("O leitor de PDF ainda está carregando.");
  const JsPDF = typeof carregarJsPDF === "function" ? await carregarJsPDF() : (window.jspdf && window.jspdf.jsPDF);
  if (!JsPDF) throw new Error("A biblioteca de PDF não carregou.");
  const pdf = await window.pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
  let doc = null;
  for (let n = 1; n <= pdf.numPages; n++) {
    const pagina = await pdf.getPage(n);
    const v1 = pagina.getViewport({ scale: 1 });
    const esc = Math.min(4, lado / Math.max(v1.width, v1.height));
    const v = pagina.getViewport({ scale: esc });
    const cv = document.createElement("canvas");
    cv.width = Math.round(v.width); cv.height = Math.round(v.height);
    const ctx = cv.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cv.width, cv.height);
    await pagina.render({ canvasContext: ctx, viewport: v }).promise;
    const jpg = await epCanvasEmJpeg(cv, qualidade, colorido);
    const bytes = new Uint8Array(await jpg.arrayBuffer());
    const formato = [v1.width, v1.height], deitada = v1.width > v1.height ? "l" : "p";
    if (!doc) doc = new JsPDF({ unit: "pt", format: formato, orientation: deitada, compress: true });
    else doc.addPage(formato, deitada);
    doc.addImage(bytes, "JPEG", 0, 0, v1.width, v1.height);
    cv.width = 0; cv.height = 0;
  }
  return doc ? doc.output("blob") : null;
}
async function epImagemReduzida(file, lado, qualidade, colorido) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, falha) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => falha(new Error("imagem")); i.src = url; });
    const esc = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
    const cv = document.createElement("canvas");
    cv.width = Math.round(img.naturalWidth * esc); cv.height = Math.round(img.naturalHeight * esc);
    const ctx = cv.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cv.width, cv.height); ctx.drawImage(img, 0, 0, cv.width, cv.height);
    return await epCanvasEmJpeg(cv, qualidade, colorido);
  } finally { URL.revokeObjectURL(url); }
}
// Devolve o arquivo que cabe (o mesmo, se já cabia ou se não deu para reduzir)
// comoProjeto: reduz com a resolução das pranchas (o carimbo e os quadros legíveis)
async function epReduzirArquivo(file, comoProjeto) {
  if (!epPrecisaReduzir(file)) return file;
  const ehPdf = /pdf$/i.test(file.type || "") || /\.pdf$/i.test(file.name || "");
  const ehProjeto = !!comoProjeto || epClassificar(file.name).modeloId === "projeto_aprovado";
  for (const [lado, q, cor] of epPassosDeReducao(ehProjeto)) {
    const blob = ehPdf ? await epPdfReduzido(file, lado, q, cor) : await epImagemReduzida(file, lado, q, cor);
    if (blob && blob.size <= EP_ALVO_ARQUIVO) {
      const nome = ehPdf ? file.name : String(file.name || "imagem").replace(/\.(png|webp|jpe?g)$/i, "") + ".jpg";
      return new File([blob], nome, { type: ehPdf ? "application/pdf" : "image/jpeg" });
    }
  }
  return file;
}

const EP_ETAPAS = { nota: "Lendo a nota de devolução…", baixando: "Pegando os arquivos da pasta…", preparando: "Preparando a prancha…", regioes: "Achando o carimbo, os quadros e as plantas…",
  recortando: "Recortando as regiões…", lendo: "Lendo os documentos", diagnostico: "Fazendo o diagnóstico com o que foi lido…", fila: "Na fila da IA…", gravando: "Gravando a leitura…",
  guardando: "Guardando os arquivos…", checklist: "Montando o checklist…", pensando: "A IA está analisando…", executando: "Executando…" };

function EspacoDosImoveis({ orc, cliente, escritorio, podeEditar, isMobile }) {
  const [doc, setDoc] = useState(() => (typeof dcNormalizar === "function" ? dcNormalizar(orc && orc.documentacao) : { itens: [] }));
  const docRef = useRef(doc);
  const [sel, setSel] = useState(null);           // id da pasta aberta; "nova" = começar outra
  const [texto, setTexto] = useState("");
  const [anexos, setAnexos] = useState([]);       // File[] esperando o envio
  const [arrastando, setArrastando] = useState(false);
  const [trabalhos, setTrabalhos] = useState({}); // itemId → { etapa, rodada }
  const [, setVersao] = useState(0);              // a conversa mudou
  const [erro, setErro] = useState("");
  const [reduzindo, setReduzindo] = useState("");  // arquivos grandes sendo reduzidos
  const [verDocs, setVerDocs] = useState(false);
  const [conversaFechada, setConversaFechada] = useState({}); // itemId → true/false; sem valor: recolhida (abre ao chegar mensagem)
  const [renomeando, setRenomeando] = useState(null);
  const [pecas, setPecas] = useState(null);       // { montado, conf, modeloId }
  const [quadros, setQuadros] = useState(null);   // { montado, modeloId, nome }
  const [pedidoFechado, setPedidoFechado] = useState({}); // itemId → true/false (o cartão "Para elaborar as peças")
  const slotRef = useRef(null);
  const slotAlvo = useRef(null);
  const convRef = useRef({});                     // itemId → mensagens
  const cacheRef = useRef(new Map());             // url → File (o que foi mandado agora)
  const soLocalRef = useRef({});                  // itemId → [{ tipo, file }] (não subiu)
  const filaRef = useRef(Promise.resolve());
  const fileRef = useRef(null);
  const textoRef = useRef(null);
  const fimRef = useRef(null);
  const iaOk = typeof useIaDisponivel === "function" ? useIaDisponivel() : false;
  const pode = !!podeEditar;

  const usar = (d) => { const n = dcNormalizar(d); docRef.current = n; setDoc(n); return n; };
  useEffect(() => {
    let vivo = true;
    if (!orc || !orc.id || typeof api === "undefined" || !api.orcamentos || !api.orcamentos.get) return;
    Promise.resolve(api.orcamentos.get(orc.id)).then((o) => { if (vivo && o) usar(o.documentacao); }).catch(() => {});
    return () => { vivo = false; };
  }, [orc && orc.id]);
  const pastas = doc.itens.filter((i) => i.id !== DC_ID_GERAL);
  const itemDe = (id) => docRef.current.itens.find((i) => i.id === id) || null;
  // a conversa guardada no imóvel entra uma vez; depois vale a da tela
  pastas.forEach((p) => { if (!convRef.current[p.id]) convRef.current[p.id] = (Array.isArray(p.conversa) ? p.conversa : []).map((m) => ({ autor: m.autor, texto: m.texto })); });
  const abertaId = sel === "nova" ? null : (sel && pastas.some((p) => p.id === sel) ? sel : (pastas[pastas.length - 1] || {}).id || null);
  const aberta = abertaId ? pastas.find((p) => p.id === abertaId) : null;
  const msgs = abertaId ? (convRef.current[abertaId] || []) : [];
  const trab = abertaId ? trabalhos[abertaId] : null;
  useEffect(() => { if (fimRef.current && fimRef.current.scrollIntoView) fimRef.current.scrollIntoView({ block: "nearest" }); }, [abertaId, msgs.length, trab && trab.etapa]);

  // uma ação por vez no servidor (para uma não apagar a outra)
  const agir = (acao) => {
    const p = filaRef.current.then(async () => {
      const r = await api.orcamentos.documentacao(orc.id, acao);
      return usar(r && r.documentacao);
    });
    filaRef.current = p.catch(() => {});
    return p;
  };
  const trabalho = (id, t) => setTrabalhos((x) => { const n = { ...x }; if (t) n[id] = t; else delete n[id]; return n; });
  const guardarConversa = (id) => agir({ acao: "conversaItem", itemId: id, mensagens: (convRef.current[id] || []).filter((m) => !m.local).map((m) => ({ autor: m.autor === "voce" ? "voce" : "ia", texto: m.texto })) }).catch(() => {});
  const postar = (id, m, guardar) => {
    convRef.current[id] = [...(convRef.current[id] || []), m];
    // mensagem nova (sua ou do VICKE): a conversa abre para mostrar
    setConversaFechada((x) => (x[id] === false ? x : { ...x, [id]: false }));
    setVersao((v) => v + 1);
    if (guardar !== false) guardarConversa(id);
  };
  const trocarUltima = (id, f) => {
    const l = convRef.current[id] || [];
    convRef.current[id] = l.map((m, i) => (i === l.length - 1 ? f(m) : m));
    setVersao((v) => v + 1);
  };
  const rotulos = {}; (typeof DC_CAMPOS !== "undefined" ? DC_CAMPOS : []).forEach((c) => { rotulos[c.id] = c.rotulo; });
  const servicoDaProposta = typeof dcTextosDoServico === "function" ? dcTextosDoServico(orc).filter(Boolean).join(" · ").slice(0, 600) : "";
  const sugServ = typeof dcServicoSugerido === "function" && typeof dcTextosDoServico === "function" ? dcServicoSugerido(dcTextosDoServico(orc)) : "";

  // ── o que falta para as peças (documentos e decisões), com o que já foi lido e confirmado
  const conjDa = (id, modelo) => {
    try {
      return fcMontar({ ficha: ((docRef.current.fichas || {})[id]) || {}, sugestoes: fcSugestoes({ doc: docRef.current, alvo: id, modeloId: modelo, cliente: cliente || {}, escritorio: escritorio || {} }), modeloId: modelo }).conj || {};
    } catch (e) { return {}; }
  };
  const pedidoDa = (id) => {
    const it = itemDe(id);
    const modelo = it && typeof dcModeloDoItem === "function" ? dcModeloDoItem(it) : "";
    if (!modelo) return null;
    return { ...epPedidoParaPecas(it, modelo, conjDa(id, modelo)), modelo, servico: (it.servico && it.servico.nome) || "" };
  };
  const jaPediu = (id) => (convRef.current[id] || []).some((m) => m.autor !== "voce" && String(m.texto || "").startsWith(EP_PEDIDO_INI));
  // depois de receber arquivos: o que guardou, o que ainda falta e, com tudo, o diagnóstico
  const respostaDosArquivos = (id, linhas, comTexto) => {
    const it = itemDe(id);
    const ped = pedidoDa(id);
    const leitura = ((docRef.current.leituras || {})[id]) || null;
    const temProjeto = !!epArquivosParaLeitura(it).projeto;
    const pediu = ped && jaPediu(id);
    return [`Guardei na pasta:\n• ${linhas.join("\n• ")}`,
      pediu ? epTextoDoQueFalta(ped) : "",
      !comTexto && !pediu && temProjeto && !(leitura && leitura.diagnostico) ? "Quer que eu faça o diagnóstico agora? Leio os documentos e aponto o que o cartório deve exigir." : ""].filter(Boolean).join("\n\n");
  };

  // ── os arquivos vão para o documento do mesmo tipo, na pasta (ou no documento escolhido)
  const guardarArquivos = async (id, files, ids) => {
    const linhas = [];
    for (const f of files) {
      if (!epArquivoAceito(f)) { linhas.push(`${f.name}: não guardei — use PDF ou imagem (JPG, PNG, WEBP).`); continue; }
      const pelo = epClassificar(f.name);
      const alvoId = ids && ids.length ? (ids.includes(pelo.modeloId) ? pelo.modeloId : ids[0]) : "";
      const cat = alvoId && typeof DC_CATALOGO !== "undefined" ? DC_CATALOGO.find((x) => x.id === alvoId) : null;
      const d = cat ? { modeloId: cat.id, nome: cat.nome, quem: cat.quem === "cliente" ? "cliente" : "escritorio", fonte: cat.quem === "cartorio_orgao" ? "cartorio" : "",
        obrigatorio: cat.obrigatorio !== false, validadeDias: cat.validadeDias || 0, curto: (EP_TIPOS.find((x) => x.id === cat.id) || {}).curto || cat.nome } : pelo;
      const { curto, ...documento } = d;
      try {
        const arq = typeof enviarAnexo === "function" ? await enviarAnexo(f, "comprovante_pagamento") : null;
        if (!arq) throw new Error("O envio de arquivos não está disponível.");
        cacheRef.current.set(arq.url, f);
        await agir({ acao: "anexarNaPasta", itemId: id, documento, arquivo: arq });
        linhas.push(`${curto}: ${f.name}`);
      } catch (e) {
        const tipo = Object.keys(EP_LEITURA).find((k) => EP_LEITURA[k] === d.modeloId);
        if (tipo) (soLocalRef.current[id] = soLocalRef.current[id] || []).push({ tipo, file: f });
        linhas.push(`${f.name}: ${(e && e.message) || "não subiu"}${tipo ? " (uso na leitura enquanto esta página estiver aberta)" : ""}`);
      }
    }
    return linhas;
  };

  // ── diagnóstico: lê projeto, alvará e matrícula da pasta (como no chat)
  const diagnosticar = async (id) => {
    const it = itemDe(id);
    if (!it) return;
    if (!iaOk) { postar(id, { autor: "ia", texto: "A IA não está disponível agora para o diagnóstico." }); return; }
    const fontes = epArquivosParaLeitura(it);
    const locais = soLocalRef.current[id] || [];
    const local = (k) => { const x = [...locais].reverse().find((l) => l.tipo === k); return x ? x.file : null; };
    if (!fontes.projeto && !local("projeto")) {
      postar(id, { autor: "ia", texto: "Para o diagnóstico preciso do projeto aprovado (a prancha em PDF ou imagem). Arraste aqui, com o alvará e a matrícula se tiver." });
      return;
    }
    trabalho(id, { etapa: "baixando" });
    try {
      // cada documento da pasta, pelo tipo; o que acabou de ser mandado já está aqui
      const baixar = async (o) => {
        try {
          let f = cacheRef.current.get(o.url);
          if (!f) {
            const r = await buscarPapel(o.url, o.nome);
            if (!r.ok) return null;
            const b = await r.blob();
            f = new File([b], o.nome, { type: /^(application\/pdf|image\/)/.test(b.type) ? b.type : epTipoPeloNome(o.nome) });
          }
          return f.size > 10 * 1024 * 1024 && o.tipo !== "projeto" ? null : { tipo: o.tipo, file: f, legenda: o.legenda };
        } catch (e) { return null; }
      };
      const lista = epDocsParaLeitura(it);
      const baixados = (await Promise.all(lista.map(baixar))).filter(Boolean);
      locais.forEach((l) => { if (!baixados.some((b) => b.tipo === l.tipo && b.file === l.file)) baixados.unshift({ tipo: l.tipo, file: l.file, legenda: l.file.name }); });
      if (!baixados.some((b) => b.tipo === "projeto")) throw new Error("Não consegui abrir o projeto. Arraste o arquivo aqui de novo.");
      const modeloId = (typeof dcModeloDoItem === "function" && dcModeloDoItem(it)) || "instituicao";
      // a conferência do VICKE sobre o que acabou de ser lido (regras + documentos): vai pronta para a IA explicar
      const conferir = (lidoAgora) => {
        const doc2 = { ...docRef.current, leituras: { ...((docRef.current && docRef.current.leituras) || {}), [id]: lidoAgora } };
        const m = fcMontar({ ficha: ((docRef.current.fichas || {})[id]) || {}, sugestoes: fcSugestoes({ doc: doc2, alvo: id, modeloId, cliente: cliente || {}, escritorio: escritorio || {} }), modeloId });
        const regrasLidas = (fcConferir(m, modeloId).regras || []).filter((x) => x.ok === false).map((x) => ({ regra: x.id, gravidade: x.gravidade, mensagem: x.texto }));
        return [...regrasLidas, ...epAchadosDosDocumentos(pedidoDa(id))];
      };
      const r = await lcLerPasta({ orc, alvo: id, docs: baixados, modeloId, servico: (it.servico && it.servico.nome) || "", conferir,
        aoEtapa: (e, n) => setTrabalhos((x) => ({ ...x, [id]: { etapa: e, prog: n && typeof n === "object" ? n : (x[id] && x[id].prog) || null } })) });
      if (r.documentacao) usar(r.documentacao);
      const L = r.leitura || {};
      const atual = itemDe(id);
      if (L.pasta && atual && epNomeProvisorio(atual.nome)) await agir({ acao: "renomearItem", itemId: id, nome: L.pasta }).catch(() => {});
      const res = typeof lcResumo === "function" ? lcResumo(L) : { total: 0, alta: 0, media: 0, baixa: 0, unidades: 0 };
      const duv = epDuvidas(L, rotulos);
      // a conferência do VICKE (regras) sobre o que foi lido
      let regras = [];
      try {
        const m = fcMontar({ ficha: ((docRef.current.fichas || {})[id]) || {}, sugestoes: fcSugestoes({ doc: docRef.current, alvo: id, modeloId, cliente: cliente || {}, escritorio: escritorio || {} }), modeloId });
        regras = (fcConferir(m, modeloId).regras || []).filter((x) => x.ok === false);
      } catch (e) { /* sem conferência */ }
      const partes = [EP_DIAG + (L.diagnostico || "Sem diagnóstico.").trim(),
        `Li ${res.total} dados (${res.alta} com confiança alta, ${res.media} média, ${res.baixa} baixa)${res.unidades ? ` e ${res.unidades} ${res.unidades === 1 ? "unidade" : "unidades"}` : ""}. Os de confiança alta e média já entram nos dados das peças.`,
        duv.length ? `Li com dúvida — confirme ou corrija aqui na conversa:\n• ${duv.slice(0, 12).join("\n• ")}${duv.length > 12 ? `\n• e mais ${duv.length - 12}` : ""}` : "",
        regras.length ? `Conferência do VICKE:\n• ${regras.map((x) => `${x.gravidade === "bloqueia" ? "Corrigir" : "Atenção"}: ${x.texto}`).join("\n• ")}` : "",
        r.divergencias && r.divergencias.length ? `Divergências entre os documentos (o VICKE cruzou):\n• ${r.divergencias.map((d) => `${rotulos[d.campo] || d.campo}: ${d.valores.map((v) => `${v.valor} (${v.fontes.join(", ")})`).join(" × ")}`).join("\n• ")}` : "",
        L.observacoes ? `Observações da leitura: ${L.observacoes}` : "",
        "O diagnóstico aponta o que corrigir ou conferir; não garante o registro."].filter(Boolean);
      postar(id, { autor: "ia", texto: partes.join("\n\n") });
    } catch (e) {
      postar(id, { autor: "ia", texto: (e && e.message) || "Não consegui fazer o diagnóstico.", erro: true });
    } finally { trabalho(id, null); }
  };

  // ── checklist do serviço, dentro da pasta
  const montarChecklist = async (id) => {
    const it = itemDe(id);
    if (!it) return;
    const modelo = typeof dcModeloDoItem === "function" ? dcModeloDoItem(it) : "";
    if (!modelo) {
      postar(id, { autor: "ia", texto: it.servico ? `Para ${it.servico.nome.toLowerCase()} ainda não tenho checklist pronto. Diga aqui os documentos que eu incluo na pasta.`
        : "Qual é o serviço deste imóvel? Escolha acima (instituição, incorporação…) e peça o checklist de novo." });
      return;
    }
    trabalho(id, { etapa: "checklist" });
    try {
      const m = DC_MODELOS.find((x) => x.id === modelo) || { id: modelo, nome: modelo };
      const { gerais, porUnidade } = dcDocsDoModelo(modelo);
      await agir({ acao: "aplicarModelo", modelo, nomeModelo: m.nome, documentos: [...gerais, ...porUnidade], itemId: id });
      const it2 = itemDe(id);
      const r = epResumo(it2), f = epFaltam(it2);
      const bloco = (t, l) => (l.length ? `${t}:\n• ${l.join("\n• ")}` : "");
      postar(id, { autor: "ia", texto: [`Montei o checklist de ${m.nome.toLowerCase()}: ${r.total} documentos, ${r.recebidos} já na pasta.`,
        bloco("O cliente envia", f.cliente), bloco("Pedir ao cartório ou órgão", f.cartorio), bloco("O escritório produz", f.escritorio),
        "Arraste os documentos aqui que eu coloco cada um no lugar."].filter(Boolean).join("\n\n") });
    } catch (e) {
      postar(id, { autor: "ia", texto: (e && e.message) || "Não consegui montar o checklist.", erro: true });
    } finally { trabalho(id, null); }
  };

  // ── peças: monta com o que a IA leu e o que foi confirmado na conversa
  // antes das peças e dos quadros: lê os documentos se ainda não leu (ou se chegou arquivo novo)
  const lerSePreciso = async (id, oque) => {
    const it = itemDe(id);
    if (!epPrecisaLer(it, ((docRef.current.leituras || {})[id]) || null)) return true;
    postar(id, { autor: "ia", texto: `Antes de ${oque}, leio os documentos da pasta e preencho os dados sozinho.` });
    await diagnosticar(id);
    return !epPrecisaLer(itemDe(id), ((docRef.current.leituras || {})[id]) || null);
  };
  const abrirPecas = async (id, jaLeu) => {
    const it = itemDe(id);
    const modelo = it && typeof dcModeloDoItem === "function" ? dcModeloDoItem(it) : "";
    if (!modelo || typeof ModalPecasCondominio !== "function") {
      postar(id, { autor: "ia", texto: "As peças estão prontas para instituição de condomínio e incorporação. Escolha o serviço da pasta acima." });
      return;
    }
    const ped = pedidoDa(id);
    if (ped && ped.faltamDocs.length) {
      postar(id, { autor: "ia", texto: epTextoDoPedido(ped.servico, ped) });
      setPedidoFechado((x) => ({ ...x, [id]: false }));
      return;
    }
    if (!jaLeu && !(await lerSePreciso(id, "montar as peças"))) return;
    try {
      const montado = fcMontar({ ficha: ((docRef.current.fichas || {})[id]) || {}, sugestoes: fcSugestoes({ doc: docRef.current, alvo: id, modeloId: modelo, cliente: cliente || {}, escritorio: escritorio || {} }), modeloId: modelo });
      const conf = fcConferir(montado, modelo);
      const falta = conf.faltam || [];
      const bloq = (conf.regras || []).filter((x) => x.ok === false && x.gravidade === "bloqueia");
      const sep = epSepararFaltas(falta, typeof DC_CAMPOS !== "undefined" ? DC_CAMPOS : []);
      const lista = (l) => `• ${l.slice(0, 20).join("\n• ")}${l.length > 20 ? `\n• e mais ${l.length - 20}` : ""}`;
      postar(id, { autor: "ia", texto: [!falta.length ? "Abri as peças com todos os dados obrigatórios preenchidos." : "Abri as peças com o que os documentos trazem; o que falta sai marcado em amarelo.",
        sep.resp.length ? `Para completar, me responda aqui — são decisões do escritório, não estão nos documentos:\n${lista(sep.resp)}` : "",
        sep.doc.length ? `Não encontrei nos documentos (confira se estão legíveis, ou me diga aqui):\n${lista(sep.doc)}` : "",
        bloq.length ? `Antes de protocolar, corrija:\n• ${bloq.map((x) => x.texto).join("\n• ")}` : "",
        epTextoDosAvisos(ped)].filter(Boolean).join("\n\n") });
      setPecas({ montado, conf, modeloId: modelo });
    } catch (e) { postar(id, { autor: "ia", texto: (e && e.message) || "Não consegui montar as peças.", erro: true }); }
  };

  // ── quadros da NBR 12721: lê os documentos se ainda não leu, faz as contas e abre as folhas
  const DOCS_DO_QUADRO = ["projeto", "alvara", "matricula", "rrt"];
  const abrirQuadros = async (id, jaLeu) => {
    const it = itemDe(id);
    const modelo = it && typeof dcModeloDoItem === "function" ? dcModeloDoItem(it) : "";
    if (!modelo || typeof ModalQuadrosNBR !== "function") {
      postar(id, { autor: "ia", texto: "O quadro de áreas da NBR 12721 sai para incorporação e instituição de condomínio. Escolha o serviço da pasta acima." });
      return;
    }
    const ped = pedidoDa(id);
    const faltam = ped ? ped.docs.filter((x) => DOCS_DO_QUADRO.includes(x.chave) && !x.ok) : [];
    if (faltam.length) {
      postar(id, { autor: "ia", texto: `Para montar o quadro de áreas, ainda preciso destes documentos (pode arrastar aqui):\n${faltam.map((x, i) => `${i + 1}. ${x.rotulo} — ${x.para}`).join("\n")}` });
      return;
    }
    if (!jaLeu && !(await lerSePreciso(id, "montar os quadros"))) return;
    try {
      const montado = fcMontar({ ficha: ((docRef.current.fichas || {})[id]) || {}, sugestoes: fcSugestoes({ doc: docRef.current, alvo: id, modeloId: modelo, cliente: cliente || {}, escritorio: escritorio || {} }), modeloId: modelo });
      const q = nbrCalcular(nbrDadosDoMontado(montado, modelo, fcLer));
      const folhas = nbrFolhas(q, undefined, modelo).length;
      const ruins = q.conf.filter((x) => !x.ok);
      postar(id, { autor: "ia", texto: [`Montei os quadros da NBR 12721: ${folhas} folhas numeradas, com assinatura só na folha 1.`,
        `Área real global ${nbrN(q.T2.c37)} m² · área equivalente ${nbrN(q.T1.c18)} m² · coeficientes somam ${nbrN(q.T2.c31, 5)}${modelo === "incorporacao" && q.q3.cub ? ` · custo global R$ ${nbrN(q.q3.global)}` : ""}.`,
        ruins.length ? `Confira:\n• ${ruins.map((x) => x.texto).join("\n• ")}` : "",
        q.avisos.length ? `• ${q.avisos.join("\n• ")}` : "",
        q.faltas.length ? `Faltam estes dados (saem em amarelo) — me diga aqui que eu preencho:\n• ${q.faltas.join("\n• ")}` : ""].filter(Boolean).join("\n\n") });
      setQuadros({ montado, modeloId: modelo, nome: (it && it.nome) || "", alvo: id });
    } catch (e) { postar(id, { autor: "ia", texto: (e && e.message) || "Não consegui montar os quadros.", erro: true }); }
  };

  // ── conversa com a IA; o que ela decide fazer já é feito (tirar documento pede confirmação)
  const ESPECIAIS = ["diagnostico", "checklist", "pecas", "quadros"];
  const executarAcoes = async (id, acoes) => {
    const formatos = {}; (typeof DC_CAMPOS !== "undefined" ? DC_CAMPOS : []).forEach((c) => { formatos[c.id] = c.formato; });
    const lista = iaAcoesParaDocumentacao(acoes, id, formatos);
    let falhas = 0;
    for (const a of lista) { try { await agir(a); } catch (e) { falhas++; } }
    return falhas;
  };
  const conversar = async (id, pedido, historico) => {
    if (!iaOk) { postar(id, { autor: "ia", texto: "A IA não está disponível agora. Os arquivos ficam guardados na pasta." }); return; }
    trabalho(id, { etapa: "pensando" });
    try {
      const it = itemDe(id);
      const r = await api.ia.comandoImovel({ pedido, contexto: iaContextoDoImovel({ doc: docRef.current, item: it, servicoDaProposta }), historico });
      const x = (r && r.imovel) || {};
      const acoes = Array.isArray(x.acoes) ? x.acoes : [];
      const especiais = acoes.filter((a) => ESPECIAIS.includes(a.tipo));
      const confirmar = acoes.filter((a) => a.tipo === "removerDocumento");
      const auto = acoes.filter((a) => !ESPECIAIS.includes(a.tipo) && a.tipo !== "removerDocumento");
      let feito = "";
      if (auto.length) {
        trabalho(id, { etapa: "executando" });
        const falhas = await executarAcoes(id, auto);
        feito = falhas ? `Fiz ${auto.length - falhas} de ${auto.length}; ${falhas} não ${falhas === 1 ? "passou" : "passaram"}.` : `Feito: ${auto.map((a) => a.descricao).join("; ")}.`;
      }
      postar(id, { autor: "ia", texto: [x.mensagem, x.duvida, feito].filter(Boolean).join("\n\n") || "Sem resposta.",
        ...(confirmar.length ? { acoes: confirmar.map((a, i) => ({ ...a, chave: `c${Date.now()}_${i}`, marcada: true })) } : {}) });
      trabalho(id, null);
      for (const a of especiais) {
        if (a.tipo === "checklist") await montarChecklist(id);
        else if (a.tipo === "pecas") await abrirPecas(id);
        else if (a.tipo === "quadros") await abrirQuadros(id);
        else if (a.tipo === "diagnostico") await diagnosticar(id);
      }
    } catch (e) {
      postar(id, { autor: "ia", texto: (e && e.message) || "A IA não conseguiu responder.", erro: true }, false);
    } finally { trabalho(id, null); }
  };
  const confirmarAcoes = async (id, iMsg) => {
    const m = (convRef.current[id] || [])[iMsg];
    if (!m || !m.acoes) return;
    const escolhidas = m.acoes.filter((a) => a.marcada);
    convRef.current[id] = convRef.current[id].map((x, i) => (i === iMsg ? { ...x, acoes: undefined, resolvidas: true } : x));
    if (!escolhidas.length) { setVersao((v) => v + 1); return; }
    trabalho(id, { etapa: "executando" });
    const falhas = await executarAcoes(id, escolhidas);
    trabalho(id, null);
    postar(id, { autor: "ia", texto: falhas ? `Não consegui tirar ${falhas} ${falhas === 1 ? "documento" : "documentos"}.` : `Tirei: ${escolhidas.map((a) => a.descricao).join("; ")}.` });
  };

  // ── nota de devolução: lê as exigências, grava na pasta (com o prazo) e pede à
  // conversa que corrija o que dá pelos dados; o resto vira lista para o escritório
  const tratarNota = async (id, arquivos, texto) => {
    if (!iaOk) { postar(id, { autor: "ia", texto: "A IA não está disponível agora para ler a nota. O arquivo fica guardado na pasta." }); return; }
    trabalho(id, { etapa: "nota" });
    let nota = null;
    try {
      const soTexto = !arquivos.length || String(texto || "").length > 300;
      const r = await api.ia.notaDevolucao({ arquivos, texto: soTexto ? texto : "" });
      nota = r && r.nota;
    } catch (e) { trabalho(id, null); postar(id, { autor: "ia", texto: (e && e.message) || "Não consegui ler a nota de devolução.", erro: true }); return; }
    trabalho(id, null);
    const ex = (nota && nota.exigencias) || [];
    if (!ex.length) { postar(id, { autor: "ia", texto: "Não achei exigências nesta nota. Confira se é a nota de devolução do cartório; se for, cole aqui o texto das exigências." }); return; }
    try { await agir({ acao: "gravarNota", itemId: id, nota: { ...nota, arquivo: (arquivos[0] && arquivos[0].name) || "" } }); } catch (e) { /* a conversa segue mesmo sem gravar */ }
    // o prazo da prenotação vai para a ficha (aparece nas peças e no controle)
    const paraFicha = [["prenotacao_data", nota.dataPrenotacao], ["prenotacao_prazo", nota.prazo]].filter(([, v]) => v).map(([campo, valor]) => ({ tipo: "fichaCampo", campo, valor, descricao: campo }));
    if (paraFicha.length) { try { await executarAcoes(id, paraFicha); } catch (e) { /* segue */ } }
    const dias = (() => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(nota.prazo || ""); if (!m) return null; return Math.ceil((new Date(`${m[3]}-${m[2]}-${m[1]}T23:59:59`) - new Date()) / 86400000); })();
    const rotTipo = { dado: "corrigir dado", documento: "documento", peca: "peça", decisao: "decisão do escritório" };
    postar(id, { autor: "ia", texto: [
      `Li a nota de devolução${nota.protocolo ? ` — protocolo ${nota.protocolo}` : ""}${nota.dataNota ? `, de ${nota.dataNota}` : ""}${nota.serventia ? ` (${nota.serventia})` : ""}.`,
      nota.prazo ? `Prazo para cumprir: ${nota.prazo}${dias != null ? (dias >= 0 ? ` — faltam ${dias} ${dias === 1 ? "dia" : "dias"} corridos` : ` — venceu há ${-dias} dias: a prenotação caducou e o título volta como novo protocolo (o CUB pode ter de ser atualizado)`) : ""}.` : "Não achei o prazo na nota: confira a data da prenotação.",
      `${ex.length} ${ex.length === 1 ? "exigência" : "exigências"}:\n${ex.map((e, i) => `${e.item || i + 1}. [${rotTipo[e.tipo] || e.tipo}] ${e.resumo || e.texto}`).join("\n")}`,
      "Gravei a nota na pasta. Agora vou corrigir o que dá pelos dados da pasta e listar o que fica com o escritório."].join("\n\n") });
    // a correção: a conversa do imóvel, que já sabe mexer na ficha e no checklist
    const linhas = ex.map((e, i) => `${e.item || i + 1}. ${e.resumo}${e.texto && e.texto !== e.resumo ? ` (texto do cartório: ${String(e.texto).slice(0, 260)})` : ""}`);
    let pedido = `O cartório devolveu o título${nota.protocolo ? ` (protocolo ${nota.protocolo})` : ""} com estas exigências:\n${linhas.join("\n")}\n\n`
      + "Para cada uma: corrija agora o que for dado da ficha ou da unidade (fichaCampo / fichaUnidade) usando só o que já está na pasta; acrescente no checklist o documento que precisa ser juntado (addDocumento); "
      + "e responda em lista, exigência por exigência, o que você corrigiu, o que fica com o escritório (decisão ou documento a providenciar) e quais peças ou quadros precisam ser gerados de novo. Não invente dado que não está na pasta.";
    if (pedido.length > 3900) pedido = pedido.slice(0, 3900);
    const historico = (convRef.current[id] || []).filter((m) => !m.local).map((m) => ({ autor: m.autor === "voce" ? "voce" : "ia", texto: m.texto }));
    await conversar(id, pedido, historico);
    postar(id, { autor: "ia", texto: "Quando o que ficou com o escritório estiver resolvido, peça \"gerar as peças\" (e \"quadros\", se a nota pediu) e reenvie ao cartório só as que mudaram." });
  };

  // ── enviar: cria a pasta se preciso, guarda os arquivos e faz o que foi pedido
  const enviar = async (forcado) => {
    const t = String(forcado != null ? forcado : texto).trim();
    const files = forcado != null ? [] : anexos;
    if ((!t && !files.length) || !pode) return;
    if (abertaId && trabalhos[abertaId]) return;
    setErro("");
    let id = abertaId;
    try {
      if (!id) {
        id = epNovoId();
        const nome = epNomeNovaPasta(pastas.map((p) => p.nome));
        await agir({ acao: "addItens", nomes: [nome], id });
        if (!itemDe(id)) throw new Error("Não consegui criar a pasta. Tente de novo.");
        const serv = (typeof dcServicoSugerido === "function" && dcServicoSugerido([t])) || sugServ;
        const s = serv && typeof dcServico === "function" ? dcServico(serv) : null;
        if (s) await agir({ acao: "servicoDoItem", itemId: id, servico: s.id, nome: s.nome });
        convRef.current[id] = [];
        setSel(id);
      }
    } catch (e) { setErro((e && e.message) || "Não consegui criar a pasta."); return; }
    const historico = (convRef.current[id] || []).filter((m) => !m.local).map((m) => ({ autor: m.autor === "voce" ? "voce" : "ia", texto: m.texto }));
    postar(id, { autor: "voce", texto: [t, files.length ? `Arquivos: ${files.map((f) => f.name).join(", ")}` : ""].filter(Boolean).join("\n\n") }, false);
    if (forcado == null) { setTexto(""); setAnexos([]); }
    const ehNota = epEhNota(t, files);
    if (files.length) {
      trabalho(id, { etapa: "guardando" });
      const linhas = await guardarArquivos(id, files);
      trabalho(id, null);
      if (!ehNota) postar(id, { autor: "ia", texto: respostaDosArquivos(id, linhas, !!t) }, false);
    }
    if (ehNota) {
      const daNota = files.filter((f) => /devolu|exigenc|nota/.test(epSemAcento(f.name)));
      await tratarNota(id, daNota.length ? daNota : files, t);
      guardarConversa(id);
      return;
    }
    if (!t) { guardarConversa(id); return; }
    const intencao = epIntencao(t);
    if (intencao) guardarConversa(id);
    if (intencao === "diagnostico") await diagnosticar(id);
    else if (intencao === "checklist") await montarChecklist(id);
    else if (intencao === "pecas") await abrirPecas(id);
    else if (intencao === "quadros") await abrirQuadros(id);
    else await conversar(id, t, historico);
  };

  // ── arquivos: arrastar, colar, escolher
  // acima de 10 MB o arquivo é reduzido antes de ir (envio e leitura)
  const reduzirGrandes = async (fs) => {
    const grandes = fs.filter(epPrecisaReduzir);
    if (!grandes.length) return fs;
    setReduzindo(grandes.map((f) => `${f.name} (${epTamanho(f.size)})`).join(", "));
    const saida = [];
    for (const f of fs) {
      if (!epPrecisaReduzir(f)) { saida.push(f); continue; }
      let r = f;
      try { r = await epReduzirArquivo(f); } catch (e) { r = f; }
      if (r.size > EP_LIMITE_ARQUIVO) setErro(`Não consegui reduzir ${f.name} para menos de 10 MB. Separe as páginas ou digitalize com menos resolução.`);
      saida.push(r);
    }
    setReduzindo("");
    return saida;
  };
  const juntar = async (lista) => {
    const fs0 = Array.from(lista || []).filter(Boolean);
    if (!fs0.length) return;
    const fs = await reduzirGrandes(fs0);
    setAnexos((a) => [...a, ...fs].slice(0, 20));
    setTimeout(() => { if (textoRef.current) textoRef.current.focus(); }, 0);
  };
  useEffect(() => {
    if (!pode) return undefined;
    const colar = (ev) => {
      const fs = Array.from((ev.clipboardData && ev.clipboardData.files) || []);
      if (!fs.length) return;
      ev.preventDefault();
      juntar(fs.map((f, i) => (f.name && f.name !== "image.png" ? f : new File([f], `colado-${Date.now()}-${i + 1}.${(f.type.split("/")[1] || "png").replace("jpeg", "jpg")}`, { type: f.type }))));
    };
    document.addEventListener("paste", colar);
    return () => document.removeEventListener("paste", colar);
  }, [pode]);
  const abrirArquivo = async (a) => {
    const janela = window.open("", "_blank");
    try {
      const l = typeof linkDoPapel === "function" ? await linkDoPapel(a.url, a.nome) : a.url;
      if (janela) janela.location.href = l; else window.location.href = l;
    } catch (e) { if (janela) janela.close(); setErro((e && e.message) || "Não abriu o arquivo."); }
  };
  const confirmar = async (titulo, mensagem, botao) => (typeof dialogo !== "undefined" && dialogo.confirmar
    ? dialogo.confirmar({ titulo, mensagem, confirmar: botao || "Tirar", destrutivo: true }) : window.confirm(titulo));
  const tirarArquivo = async (it, e, a) => {
    if (!(await confirmar("Tirar este arquivo?", a.nome))) return;
    try { await agir({ acao: "removerArquivo", itemId: it.id, entradaId: e.id, arquivoId: a.id }); } catch (x) { setErro((x && x.message) || "Não consegui tirar."); }
  };
  const excluirPasta = async (it) => {
    if (!(await confirmar(`Excluir a pasta ${it.nome}?`, "Saem os documentos, os arquivos, a leitura e a conversa desta pasta.", "Excluir"))) return;
    try { await agir({ acao: "removerItem", itemId: it.id }); delete convRef.current[it.id]; setSel(null); setVerDocs(false); } catch (x) { setErro((x && x.message) || "Não consegui excluir."); }
  };
  // a lista de documentos para mandar por fora: copiar o texto ou baixar em PDF
  const [exportado, setExportado] = useState("");
  const listaDe = (it) => { const ped = pedidoDa(it.id); return epListaParaExportar(it, ped, ped && ped.modelo, ped && ped.servico); };
  const hojeBR = () => new Date().toLocaleDateString("pt-BR");
  const copiarLista = async (it) => {
    const txt = epTextoDaLista(listaDe(it), hojeBR());
    try { await navigator.clipboard.writeText(txt); }
    catch (e) {
      const ta = document.createElement("textarea"); ta.value = txt; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); } catch (x) { /* sem cópia */ } ta.remove();
    }
    setExportado("copiado"); setTimeout(() => setExportado(""), 2500);
  };
  const baixarListaPdf = async (it) => {
    try {
      setExportado("gerando");
      const JsPDF = await carregarJsPDF();
      const L = listaDe(it);
      const pdf = new JsPDF({ unit: "mm", format: "a4" });
      const M = 18, larg = 210 - 2 * M, fim = 297 - 18;
      let y = M;
      const pagina = (h) => { if (y + h > fim) { pdf.addPage(); y = M; } };
      const esc = (escritorio && escritorio.nome) || "";
      if (esc) { pdf.setFont("helvetica", "normal"); pdf.setFontSize(9); pdf.setTextColor(107, 114, 128); pdf.text(esc, M, y); y += 6; }
      pdf.setFont("helvetica", "bold"); pdf.setFontSize(14); pdf.setTextColor(17, 24, 39);
      pdf.splitTextToSize(L.titulo, larg).forEach((l) => { pdf.text(l, M, y); y += 6.5; });
      pdf.setFont("helvetica", "normal"); pdf.setFontSize(9); pdf.setTextColor(107, 114, 128); pdf.text(hojeBR(), M, y); y += 8;
      L.grupos.forEach((g) => {
        pagina(14);
        pdf.setFont("helvetica", "bold"); pdf.setFontSize(11); pdf.setTextColor(17, 24, 39); pdf.text(g.titulo, M, y); y += 6;
        g.itens.forEach((i) => {
          pdf.setFont("helvetica", "normal"); pdf.setFontSize(10.5);
          const nome = pdf.splitTextToSize(i.nome + (i.nota ? ` (${i.nota})` : ""), larg - 7);
          pdf.setFontSize(9); const para = i.para ? pdf.splitTextToSize(i.para, larg - 7) : [];
          pagina(nome.length * 5 + para.length * 4.2 + 3);
          pdf.setDrawColor(156, 163, 175); pdf.setLineWidth(0.3); pdf.rect(M, y - 3.2, 3.6, 3.6);
          if (i.ok) { pdf.setDrawColor(4, 120, 87); pdf.setLineWidth(0.6); pdf.line(M + 0.7, y - 1.4, M + 1.6, y - 0.2); pdf.line(M + 1.6, y - 0.2, M + 3.2, y - 2.8); }
          pdf.setFontSize(10.5); pdf.setTextColor(17, 24, 39); nome.forEach((l) => { pdf.text(l, M + 7, y); y += 5; });
          if (para.length) { pdf.setFontSize(9); pdf.setTextColor(107, 114, 128); para.forEach((l) => { pdf.text(l, M + 7, y - 0.6); y += 4.2; }); }
          y += 2;
        });
        y += 3;
      });
      if (L.grupos.some((g) => g.itens.some((i) => i.ok))) { pagina(6); pdf.setFontSize(9); pdf.setTextColor(107, 114, 128); pdf.text("Marcados: já recebidos ou definidos.", M, y); }
      // baixa pelo próprio link (o save do jsPDF perde o nome em alguns navegadores)
      const url = URL.createObjectURL(pdf.output("blob"));
      const a = document.createElement("a"); a.href = url; a.download = `Documentos - ${String(it.nome || "imovel").replace(/[\\/:*?"<>|]/g, " ")}.pdf`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
      setExportado("");
    } catch (e) { setExportado(""); setErro((e && e.message) || "Não consegui gerar o PDF."); }
  };
  const trocarServico = async (it, sid) => {
    const s = sid && typeof dcServico === "function" ? dcServico(sid) : null;
    try { await agir({ acao: "servicoDoItem", itemId: it.id, servico: s ? s.id : "", nome: s ? s.nome : "" }); }
    catch (x) { setErro((x && x.message) || "Não consegui gravar."); }
  };
  // arquivo escolhido para um documento do pedido (ex.: "inserir" no RRT)
  const receberNoSlot = async (slot, files) => {
    const id = abertaId;
    if (!id || !(files && files.length) || trabalhos[id]) return;
    const fs = await reduzirGrandes(Array.from(files || []));
    postar(id, { autor: "voce", texto: `${slot.rotulo}: ${fs.map((f) => f.name).join(", ")}` }, false);
    trabalho(id, { etapa: "guardando" });
    const linhas = await guardarArquivos(id, fs, slot.ids);
    trabalho(id, null);
    postar(id, { autor: "ia", texto: respostaDosArquivos(id, linhas, false) });
  };
  const renomear = async () => {
    const r = renomeando; if (!r || !String(r.nome).trim()) { setRenomeando(null); return; }
    try { await agir({ acao: "renomearItem", itemId: r.id, nome: String(r.nome).trim() }); setRenomeando(null); } catch (x) { setErro((x && x.message) || "Não consegui renomear."); }
  };

  // ── tela
  const azul = typeof AZUL_VK !== "undefined" ? AZUL_VK : "#0474f4";
  const card = { background: "#fff", border: "1px solid rgba(38,36,33,0.12)", borderRadius: 14, padding: isMobile ? 12 : 16 };
  const btn = { background: "#fff", color: "#111827", border: "1px solid rgba(38,36,33,0.18)", borderRadius: 8, height: 32, padding: "0 12px",
    fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" };
  const btnP = { ...btn, background: "#111827", color: "#fff", border: "none" };
  const btnLink = { background: "none", border: "none", padding: "2px 4px", color: azul, fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" };
  const leituraAberta = aberta ? ((doc.leituras || {})[aberta.id]) || null : null;
  const res = aberta ? epResumo(aberta, leituraAberta) : null;
  const ocupadaAberta = !!trab;
  const podeEnviar = !reduzindo && (pode && !ocupadaAberta && (String(texto).trim() || anexos.length));

  const etapaTexto = (t) => {
    if (!t) return "";
    const base = EP_ETAPAS[t.etapa] || "Trabalhando…";
    if (t.etapa === "lendo") return `${base}${t.prog && t.prog.total ? ` — ${t.prog.total} ${t.prog.total === 1 ? "tipo" : "tipos"} ao mesmo tempo, ${t.prog.prontos} ${t.prog.prontos === 1 ? "pronto" : "prontos"}` : ""}. Deixe esta página aberta.`;
    return base;
  };
  const bolha = (m, i) => {
    if (m.autor === "voce") return (
      <div key={i} data-vk-espaco-msg="voce" style={{ justifySelf: "end", maxWidth: "88%", background: "#111827", color: "#fff", borderRadius: "12px 12px 4px 12px", padding: "8px 11px", fontSize: 13, lineHeight: 1.45, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{m.texto}</div>
    );
    const diag = String(m.texto || "").startsWith(EP_DIAG);
    return (
      <div key={i} data-vk-espaco-msg={diag ? "diagnostico" : "ia"} style={{ justifySelf: "start", width: "100%", boxSizing: "border-box", background: diag ? "#f8fbff" : "#fff",
        border: `1px solid ${diag ? "#bfdbfe" : "#e5e7eb"}`, borderRadius: "12px 12px 12px 4px", padding: "9px 12px", display: "grid", gap: 6 }}>
        {diag && <div style={{ fontSize: 13, fontWeight: 700, color: "#111827" }}>Diagnóstico</div>}
        <div style={{ fontSize: 13, color: m.erro ? "#b91c1c" : "#111827", lineHeight: 1.55, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{diag ? m.texto.slice(EP_DIAG.length) : m.texto}</div>
        {m.acoes && (
          <div data-vk-espaco-confirmar="1" style={{ display: "grid", gap: 6 }}>
            {m.acoes.map((a) => (
              <label key={a.chave} style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 12.5, color: "#111827", background: "#fafafb", border: "1px solid #e5e7eb", borderRadius: 8, padding: "6px 8px", cursor: "pointer" }}>
                <input type="checkbox" checked={a.marcada} onChange={(ev) => { convRef.current[abertaId] = convRef.current[abertaId].map((x, k) => (k === i ? { ...x, acoes: x.acoes.map((y) => (y.chave === a.chave ? { ...y, marcada: ev.target.checked } : y)) } : x)); setVersao((v) => v + 1); }}
                  style={{ width: 15, height: 15, margin: "2px 0 0", accentColor: "#111827", flexShrink: 0 }} />
                <span style={{ minWidth: 0 }}>{a.descricao}</span>
              </label>
            ))}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" data-vk-espaco-confirmar-ok="1" style={btnP} disabled={ocupadaAberta} onClick={() => confirmarAcoes(abertaId, i)}>Tirar os marcados</button>
              <button type="button" style={btn} onClick={() => { convRef.current[abertaId] = convRef.current[abertaId].map((x, k) => (k === i ? { ...x, acoes: undefined } : x)); setVersao((v) => v + 1); }}>Deixar como está</button>
            </div>
          </div>
        )}
      </div>
    );
  };

  const listaDocs = (it) => (
    <div data-vk-espaco-docs={it.id} style={{ border: "1px solid #e5e7eb", borderRadius: 10, padding: "4px 10px", background: "#fff" }}>
      {it.entradas.length === 0 && <div style={{ fontSize: 12.5, color: "#6b7280", padding: "8px 0" }}>Nenhum documento ainda. Arraste os arquivos ou peça o checklist.</div>}
      {it.entradas.map((e) => {
        const ok = !!e.feito || e.arquivos.length > 0;
        return (
          <div key={e.id} data-vk-espaco-doc={e.modeloId || e.id} style={{ padding: "7px 0", borderTop: "1px solid #f1f2f4", fontSize: 12.5 }}>
            <div style={{ display: "flex", gap: 8, alignItems: "baseline" }}>
              <span style={{ color: ok ? "#047857" : "#9ca3af", fontWeight: 700, width: 14, flexShrink: 0 }}>{ok ? "✓" : "○"}</span>
              <span style={{ color: "#111827", minWidth: 0, flex: 1, overflowWrap: "anywhere" }}>{e.nome}{e.obrigatorio === false && !/\(se /.test(e.nome || "") ? <span style={{ color: "#9ca3af" }}> (se houver)</span> : null}</span>
              {!ok && <span style={{ fontSize: 11, color: "#6b7280", whiteSpace: "nowrap" }}>{e.fonte === "cartorio" ? "cartório" : e.quem === "cliente" ? "cliente" : "escritório"}</span>}
            </div>
            {e.arquivos.map((a) => (
              <div key={a.id} style={{ display: "flex", gap: 6, alignItems: "center", paddingLeft: 22, marginTop: 3 }}>
                <button type="button" style={{ ...btnLink, padding: 0, fontWeight: 500, fontSize: 12, textAlign: "left", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0, flex: 1 }} onClick={() => abrirArquivo(a)}>{a.nome}</button>
                {pode && <button type="button" aria-label="Tirar arquivo" title="Tirar arquivo" style={{ background: "none", border: "none", color: "#9ca3af", cursor: "pointer", fontSize: 15, lineHeight: 1 }} onClick={() => tirarArquivo(it, e, a)}>×</button>}
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );

  const ATALHOS = [["diagnostico", "Fazer diagnóstico"], ["checklist", "Montar checklist"], ["quadros", "Quadro de áreas"], ["falta", "O que falta?"], ["pecas", "Gerar peças"]];
  const TEXTO_ATALHO = { diagnostico: "Faça o diagnóstico", checklist: "Monte o checklist", quadros: "Monte o quadro de áreas da NBR", falta: "O que falta para protocolar?", pecas: "Gere as peças" };
  const compositor = (
    <div data-vk-espaco-compositor="1" style={{ display: "grid", gap: 8 }}>
      {reduzindo && (
        <div data-vk-espaco-reduzindo="1" style={{ fontSize: 12, color: "#4b5563" }}>Reduzindo {reduzindo} para caber em 10 MB…</div>
      )}
      {anexos.length > 0 && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {anexos.map((f, i) => (
            <span key={i} data-vk-espaco-anexo="1" style={{ display: "inline-flex", alignItems: "center", gap: 4, maxWidth: "100%", background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: 999, padding: "2px 4px 2px 10px", fontSize: 12, color: "#1e3a8a" }}>
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: isMobile ? 190 : 260 }}>{f.name}</span>
              <span style={{ color: "#6b7280", fontSize: 11 }}>{epClassificar(f.name).curto}</span>
              <button type="button" aria-label="Tirar" style={{ background: "none", border: "none", color: "#6b7280", cursor: "pointer", fontSize: 14, lineHeight: 1, padding: "0 4px" }} onClick={() => setAnexos((a) => a.filter((_, k) => k !== i))}>×</button>
            </span>
          ))}
        </div>
      )}
      <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
        <input ref={fileRef} type="file" multiple accept="application/pdf,image/jpeg,image/png,image/webp" style={{ display: "none" }} data-vk-espaco-input="1"
          onChange={(ev) => { const fs = Array.from(ev.target.files || []); ev.target.value = ""; juntar(fs); }} />
        <button type="button" data-vk-espaco-anexar="1" aria-label="Escolher arquivos" title="Escolher arquivos" disabled={!pode} onClick={() => fileRef.current && fileRef.current.click()}
          style={{ ...btn, height: 40, width: 40, padding: 0, fontSize: 18, flexShrink: 0 }}>+</button>
        <textarea ref={textoRef} data-vk-espaco-texto="1" rows={2} value={texto} disabled={!pode} onChange={(ev) => setTexto(ev.target.value)}
          onKeyDown={(ev) => { if (ev.key === "Enter" && !ev.shiftKey) { ev.preventDefault(); enviar(); } }}
          placeholder={aberta || isMobile ? "Digite sua mensagem" : "Digite o que precisa ou arraste os documentos do imóvel"}
          style={{ flex: 1, minWidth: 0, boxSizing: "border-box", border: "1px solid #d1d5db", borderRadius: 10, padding: "9px 11px", fontSize: 13.5, fontFamily: "inherit", resize: "vertical", lineHeight: 1.45, background: "#fff", minHeight: 40 }} />
        <button type="button" data-vk-espaco-enviar="1" disabled={!podeEnviar} onClick={() => enviar()}
          style={{ ...btnP, height: 40, background: podeEnviar ? azul : "#93c5fd", flexShrink: 0 }}>Enviar</button>
      </div>
    </div>
  );

  return (
    <div data-vk-espaco="1" style={{ display: "grid", gap: 12, position: "relative" }}
      onDragOver={(ev) => { if (!pode) return; ev.preventDefault(); if (!arrastando) setArrastando(true); }}
      onDragLeave={(ev) => { if (ev.currentTarget.contains(ev.relatedTarget)) return; setArrastando(false); }}
      onDrop={(ev) => { if (!pode) return; ev.preventDefault(); setArrastando(false); juntar(ev.dataTransfer && ev.dataTransfer.files); }}>
      {arrastando && (
        <div style={{ position: "absolute", inset: 0, zIndex: 5, border: `2px dashed ${azul}`, borderRadius: 14, background: "rgba(4,116,244,0.06)", display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none" }}>
          <span style={{ background: "#fff", color: azul, fontWeight: 700, fontSize: 14, padding: "8px 14px", borderRadius: 10, boxShadow: "0 4px 14px rgba(0,0,0,0.08)" }}>Solte os documentos aqui</span>
        </div>
      )}
      {/* as pastas */}
      <div data-vk-espaco-pastas="1" style={{ display: "flex", gap: 6, overflowX: "auto", flexWrap: isMobile ? "nowrap" : "wrap", paddingBottom: 2 }}>
        {pastas.map((p) => {
          const ativa = p.id === abertaId;
          return (
            <button key={p.id} type="button" data-vk-espaco-pasta={p.id} onClick={() => { setSel(p.id); setVerDocs(false); setRenomeando(null); }}
              style={{ ...btn, height: 34, borderRadius: 999, background: ativa ? "#111827" : "#fff", color: ativa ? "#fff" : "#111827", border: ativa ? "none" : btn.border, maxWidth: 240, overflow: "hidden", textOverflow: "ellipsis", flexShrink: 0 }}>
              {trabalhos[p.id] ? "● " : ""}{p.nome}
            </button>
          );
        })}
        {pode && (
          <button type="button" data-vk-espaco-nova="1" onClick={() => { setSel("nova"); setVerDocs(false); setTimeout(() => textoRef.current && textoRef.current.focus(), 0); }}
            style={{ ...btn, height: 34, borderRadius: 999, borderStyle: "dashed", color: sel === "nova" || !pastas.length ? azul : "#4b5563", flexShrink: 0 }}>+ Nova pasta</button>
        )}
      </div>
      {erro && <div data-vk-espaco-erro="1" style={{ fontSize: 12.5, color: "#b91c1c" }}>{erro}</div>}

      {!aberta && (
        <div style={{ ...card, display: "grid", gap: 12, padding: isMobile ? 14 : 22 }}>
          <div>
            <div style={{ fontSize: 15, fontWeight: 700, color: "#111827" }}>{pastas.length ? "Nova pasta" : "Comece por aqui"}</div>
            <div style={{ fontSize: 12.5, color: "#4b5563", marginTop: 4, lineHeight: 1.5 }}>
              Arraste, cole ou escolha os documentos do imóvel (projeto, alvará, matrícula…) e escreva o que precisa. A pasta é criada sozinha e tudo fica dentro dela: o diagnóstico, o checklist, os dados das peças e a conversa.</div>
          </div>
          <div onClick={() => pode && fileRef.current && fileRef.current.click()} data-vk-espaco-soltar="1"
            style={{ border: "1.5px dashed rgba(38,36,33,0.22)", borderRadius: 12, padding: isMobile ? "18px 12px" : "26px 16px", textAlign: "center", cursor: pode ? "pointer" : "default", background: "#fafafb" }}>
            <div style={{ fontSize: 13.5, fontWeight: 600, color: "#111827" }}>Solte os arquivos aqui</div>
            <div style={{ fontSize: 12, color: "#6b7280", marginTop: 3 }}>ou clique para escolher · também dá para colar (Ctrl+V)</div>
          </div>
          {compositor}
        </div>
      )}

      {aberta && (
        <div style={{ ...card, display: "grid", gap: 10 }}>
          {/* cabeçalho da pasta */}
          <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "flex-start" }}>
            <div style={{ minWidth: 0, flex: "1 1 240px" }}>
              {renomeando && renomeando.id === aberta.id ? (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <input autoFocus value={renomeando.nome} onChange={(ev) => setRenomeando({ ...renomeando, nome: ev.target.value })} placeholder="Digite o nome da pasta"
                    onKeyDown={(ev) => { if (ev.key === "Enter") renomear(); if (ev.key === "Escape") setRenomeando(null); }}
                    style={{ height: 32, border: "1px solid #d1d5db", borderRadius: 8, padding: "0 10px", fontSize: 13.5, fontFamily: "inherit", minWidth: 0, flex: "1 1 180px" }} />
                  <button type="button" style={btnP} onClick={renomear}>Gravar</button>
                  <button type="button" style={btn} onClick={() => setRenomeando(null)}>Cancelar</button>
                </div>
              ) : (
                <div style={{ display: "flex", gap: 6, alignItems: "baseline", flexWrap: "wrap" }}>
                  <span data-vk-espaco-titulo="1" style={{ fontSize: 15.5, fontWeight: 700, color: "#111827", overflowWrap: "anywhere" }}>{aberta.nome}</span>
                  {pode && <button type="button" style={{ ...btnLink, fontSize: 12 }} onClick={() => setRenomeando({ id: aberta.id, nome: aberta.nome })}>renomear</button>}
                  {pode && <button type="button" data-vk-espaco-excluir="1" disabled={ocupadaAberta} style={{ ...btnLink, fontSize: 12, color: "#b91c1c" }} onClick={() => excluirPasta(aberta)}>excluir</button>}
                </div>
              )}
              <div data-vk-espaco-resumo="1" style={{ fontSize: 12, color: "#4b5563", marginTop: 3, display: "flex", gap: 6, flexWrap: "wrap" }}>
                <span>{res.arquivos} {res.arquivos === 1 ? "arquivo" : "arquivos"}</span>
                {res.checklist && <span>· checklist {res.recebidos} de {res.total}</span>}
                <span>· {res.diagnosticoEm ? `diagnóstico em ${dcDataBR(res.diagnosticoEm)}` : "sem diagnóstico"}</span>
              </div>
            </div>
            {typeof DC_SERVICOS !== "undefined" && (
              <select data-vk-espaco-servico="1" value={(aberta.servico && aberta.servico.id) || ""} disabled={!pode || ocupadaAberta} onChange={(ev) => trocarServico(aberta, ev.target.value)}
                style={{ height: 32, border: "1px solid rgba(38,36,33,0.18)", borderRadius: 8, padding: "0 8px", fontSize: 12.5, fontFamily: "inherit", background: "#fff", color: "#111827", maxWidth: isMobile ? "100%" : 240 }}>
                <option value="">Serviço a executar…</option>
                {DC_SERVICOS.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
              </select>
            )}
          </div>
          {/* documentação: o que as peças pedem (com inserir) e todos os arquivos da pasta */}
          {(() => {
            const pedDoc = pedidoDa(aberta.id);
            const nOk = pedDoc ? pedDoc.docs.filter((d) => d.ok).length : res.arquivos;
            const completo = pedDoc ? !pedDoc.faltamDocs.length && !pedDoc.avisos.length : true;
            // ao entrar na pasta, a documentação vem aberta (o resto recolhido)
            const fechado = pedidoFechado[aberta.id] != null ? pedidoFechado[aberta.id] : false;
            return (
              <div data-vk-espaco-pedido={aberta.id} style={{ border: "1px solid #e5e7eb", background: "#f7f9fc", borderRadius: 10, padding: "8px 12px" }}>
                <button type="button" data-vk-espaco-pedido-abrir="1" onClick={() => setPedidoFechado((x) => ({ ...x, [aberta.id]: !fechado }))}
                  style={{ background: "none", border: "none", padding: 0, width: "100%", display: "flex", justifyContent: "space-between", gap: 8, cursor: "pointer", fontFamily: "inherit", textAlign: "left" }}>
                  <span style={{ fontSize: 13, fontWeight: 700, color: "#111827" }}>Documentação</span>
                  <span style={{ fontSize: 12, color: pedDoc && completo ? "#047857" : "#6b7280", whiteSpace: "nowrap" }}>{pedDoc ? `${nOk} de ${pedDoc.docs.length} documentos` : `${res.arquivos} ${res.arquivos === 1 ? "arquivo" : "arquivos"}`} {fechado ? "▸" : "▾"}</span>
                </button>
                {pedDoc && (
                  <div data-vk-espaco-exportar="1" style={{ display: "flex", gap: 4, alignItems: "center", flexWrap: "wrap", marginTop: 4, fontSize: 12, color: "#6b7280" }}>
                    <span>Exportar a lista:</span>
                    <button type="button" data-vk-espaco-copiar-lista="1" style={{ ...btnLink, fontSize: 12 }} onClick={() => copiarLista(aberta)}>copiar o texto</button>
                    <span>·</span>
                    <button type="button" data-vk-espaco-pdf-lista="1" disabled={exportado === "gerando"} style={{ ...btnLink, fontSize: 12 }} onClick={() => baixarListaPdf(aberta)}>{exportado === "gerando" ? "gerando…" : "baixar PDF"}</button>
                    {exportado === "copiado" && <span style={{ color: "#047857", fontWeight: 600 }}>copiado — é só colar no WhatsApp ou no e-mail</span>}
                  </div>
                )}
                {!fechado && (
                  <div style={{ display: "grid", gap: 2, marginTop: 6 }}>
                    {pedDoc && (
                      <>
                    {pedDoc.docs.map((d, i) => (
                          <div key={d.chave} data-vk-espaco-pedido-doc={d.chave} data-ok={d.ok ? "1" : d.suprido ? "aviso" : "0"} style={{ display: "flex", gap: 8, alignItems: "baseline", padding: "4px 0", borderTop: i ? "1px solid rgba(0,0,0,0.05)" : "none", fontSize: 12.5 }}>
                            <span style={{ color: d.ok ? "#047857" : d.suprido ? "#dc2626" : "#9ca3af", fontWeight: 700, width: 14, flexShrink: 0 }}>{d.ok ? "✓" : d.suprido ? "!" : "○"}</span>
                            <span style={{ flex: 1, minWidth: 0, color: "#111827" }}>
                              {d.rotulo}{d.opcional ? <span style={{ color: "#9ca3af" }}> ({d.opcional})</span> : null}
                              <span style={{ display: "block", fontSize: 11.5, color: d.suprido ? "#4b5563" : "#6b7280" }}>{d.suprido ? "os dados já estão na pasta: não impede as peças, mas o cartório pode exigir" : (d.detalhe || d.para)}</span>
                            </span>
                            {pode && <button type="button" data-vk-espaco-inserir={d.chave} disabled={ocupadaAberta} style={{ ...btnLink, fontSize: 12, whiteSpace: "nowrap" }}
                              onClick={() => { slotAlvo.current = d; if (slotRef.current) slotRef.current.click(); }}>{d.ok ? "mais um" : "inserir"}</button>}
                          </div>
                        ))}
                      </>
                    )}
                    {pedDoc && pedDoc.perguntas.some((p) => p.cliente) && (
                      <div data-vk-espaco-infos="1" style={{ borderTop: "1px solid rgba(0,0,0,0.08)", marginTop: 4, paddingTop: 6 }}>
                        <div style={{ fontSize: 11, fontWeight: 700, color: "#6b7280", textTransform: "uppercase", letterSpacing: 0.3 }}>Informações do proprietário</div>
                        {pedDoc.perguntas.filter((p) => p.cliente).map((p) => (
                          <div key={p.campo} data-vk-espaco-info={p.campo} data-ok={p.ok ? "1" : "0"} style={{ display: "flex", gap: 8, alignItems: "baseline", padding: "4px 0", fontSize: 12.5 }}>
                            <span style={{ color: p.ok ? "#047857" : "#9ca3af", fontWeight: 700, width: 14, flexShrink: 0 }}>{p.ok ? "✓" : "○"}</span>
                            <span style={{ flex: 1, minWidth: 0, color: "#111827" }}>{p.texto}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    <button type="button" data-vk-espaco-ver-docs="1" style={{ ...btnLink, fontSize: 12, padding: "6px 0 2px", textAlign: "left", justifySelf: "start" }} onClick={() => setVerDocs((v) => !v)}>
                      {verDocs ? "esconder os arquivos" : `ver todos os arquivos (${res.arquivos})`}</button>
                    {verDocs && listaDocs(aberta)}
                  </div>
                )}
              </div>
            );
          })()}
          {/* o que só o escritório informa (decisões, o que os documentos não trazem, memorial) */}
          {aberta.servico && /^(incorporacao|instituicao)$/.test(aberta.servico.id) && typeof DadosParaPecas === "function" && (
            <DadosParaPecas orc={orc} item={aberta} doc={doc} modeloId={aberta.servico.id} cliente={cliente} escritorio={escritorio} pode={pode && !ocupadaAberta}
              isMobile={isMobile} agir={agir} aoPronto={(k) => (k === "quadros" ? abrirQuadros(aberta.id) : abrirPecas(aberta.id))} />
          )}
          <input ref={slotRef} type="file" multiple accept="application/pdf,image/jpeg,image/png,image/webp" style={{ display: "none" }} data-vk-espaco-slot-input="1"
            onChange={(ev) => { const fs = Array.from(ev.target.files || []); ev.target.value = ""; const s = slotAlvo.current; slotAlvo.current = null; if (s) receberNoSlot(s, fs); }} />

          {/* a conversa (recolhível; abre sozinha quando o VICKE está trabalhando) */}
          {(() => {
            const fechada = !trab && (conversaFechada[aberta.id] != null ? !!conversaFechada[aberta.id] : true);
            return (
              <div data-vk-espaco-conversa-bloco={aberta.id} style={{ border: "1px solid #e5e7eb", background: "#fff", borderRadius: 10, padding: "8px 12px" }}>
                <button type="button" data-vk-espaco-conversa-abrir="1" onClick={() => setConversaFechada((x) => ({ ...x, [aberta.id]: !fechada }))}
                  style={{ background: "none", border: "none", padding: 0, width: "100%", display: "flex", justifyContent: "space-between", gap: 8, cursor: "pointer", fontFamily: "inherit", textAlign: "left" }}>
                  <span style={{ fontSize: 13, fontWeight: 700, color: "#111827" }}>Conversa</span>
                  <span style={{ fontSize: 12, color: "#4b5563", whiteSpace: "nowrap" }}>{trab ? "trabalhando…" : `${msgs.length} ${msgs.length === 1 ? "mensagem" : "mensagens"}`} {fechada ? "▸" : "▾"}</span>
                </button>
                {!fechada && (
          <div data-vk-espaco-conversa="1" style={{ display: "grid", gap: 8, marginTop: 8, maxHeight: isMobile ? "none" : 560, overflowY: isMobile ? "visible" : "auto", paddingRight: 2 }}>
            {msgs.length === 0 && <div style={{ fontSize: 12.5, color: "#6b7280", lineHeight: 1.5 }}>Arraste os documentos desta pasta ou peça o que precisa: diagnóstico, checklist, o que falta, as peças.</div>}
            {msgs.map(bolha)}
            {trab && <div data-vk-espaco-trabalhando={trab.etapa} style={{ fontSize: 12.5, color: "#1e3a8a", background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: 10, padding: "8px 11px", lineHeight: 1.5 }}>{etapaTexto(trab)}</div>}
            <div ref={fimRef} />
          </div>
                )}
              </div>
            );
          })()}

          {pode && (
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {ATALHOS.map(([k, r]) => (
                <button key={k} type="button" data-vk-espaco-atalho={k} disabled={ocupadaAberta} onClick={() => enviar(TEXTO_ATALHO[k])}
                  style={{ ...btn, height: 30, borderRadius: 999, fontWeight: 500, color: ocupadaAberta ? "#9ca3af" : "#111827" }}>{r}</button>
              ))}
            </div>
          )}
          {pode && compositor}
          <div style={{ fontSize: 11, color: "#9ca3af" }}>A IA pode errar: confira o diagnóstico e as peças antes de protocolar.</div>
        </div>
      )}
      {quadros && typeof ModalQuadrosNBR === "function" && (
        <ModalQuadrosNBR orc={orc} montado={quadros.montado} doc={pode ? docRef.current : null} alvo={quadros.alvo} cliente={cliente} escritorio={escritorio} modeloId={quadros.modeloId}
          nomePasta={quadros.nome} isMobile={isMobile} onClose={() => setQuadros(null)} aoGravar={(novo) => usar(novo)} />
      )}
      {pecas && typeof ModalPecasCondominio === "function" && (
        <ModalPecasCondominio orc={orc} montado={pecas.montado} conf={pecas.conf} modeloId={pecas.modeloId} isMobile={isMobile} onClose={() => setPecas(null)} />
      )}
    </div>
  );
}
